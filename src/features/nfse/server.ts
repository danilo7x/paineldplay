import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { montarPedido, soDigitos } from "./corvo";

// Segredos ficam só no servidor (Secrets da Lovable): CORVO_API_KEY e CORVO_CNPJ.
// CORVO_SERVICE_CODE é opcional (senão vale o código padrão cadastrado na empresa no Corvo).
function config() {
  const key = process.env.CORVO_API_KEY;
  const cnpj = process.env.CORVO_CNPJ;
  if (!key || !cnpj) throw new Error("Emissão de nota ainda não configurada: faltam CORVO_API_KEY e CORVO_CNPJ.");
  return {
    key,
    cnpj,
    base: (process.env.CORVO_BASE_URL || "https://api.corvo.tech/v1").replace(/\/$/, ""),
    servico: process.env.CORVO_SERVICE_CODE || null,
    ambiente: key.startsWith("corvo_live_") ? ("producao" as const) : ("teste" as const),
  };
}

async function corvo<T>(path: string, init: RequestInit & { idempotencyKey?: string } = {}): Promise<T> {
  const c = config();
  const res = await fetch(`${c.base}${path}`, {
    ...init,
    headers: {
      "x-api-key": c.key,
      "content-type": "application/json",
      ...(init.idempotencyKey ? { "Idempotency-Key": init.idempotencyKey } : {}),
    },
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await res.json().catch(() => null)) as { data?: T; code?: string; message?: string } | null;
  if (!res.ok) {
    const msg = body?.message || body?.code || `Corvo respondeu ${res.status}`;
    throw new Error(msg);
  }
  return body?.data as T;
}

type CorvoInvoice = {
  id: string;
  status: string;
  nfseNumber?: string | null;
  authorizedAt?: string | null;
  cancelledAt?: string | null;
  lastErrorMessage?: string | null;
};

// shortcut: tabela nfse e coluna clients.documento ainda não estão em types.ts; trocar pelo cliente tipado quando a Lovable regenerar.
const sem = (s: unknown) => s as SupabaseClient;

async function exigirFinanceiro(supabase: SupabaseClient, userId: string) {
  const [a, c] = await Promise.all([
    supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    supabase.rpc("has_role", { _user_id: userId, _role: "contador" }),
  ]);
  if (!a.data && !c.data) throw new Error("Só os sócios e a contadora emitem notas.");
}

function hojeNatal() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());
}

/** Atualiza a linha local com o que o Corvo diz da nota. Quando autorizada, marca a venda como NF emitida. */
async function gravar(supabase: SupabaseClient, id: string, inv: CorvoInvoice, saleId: string | null) {
  const patch = {
    status: inv.status,
    numero: inv.nfseNumber ?? null,
    emitida_em: inv.authorizedAt ?? null,
    cancelada_em: inv.cancelledAt ?? null,
    erro: ["rejected", "failed", "manual_review"].includes(inv.status) ? inv.lastErrorMessage ?? "Recusada" : null,
  };
  const { data, error } = await supabase.from("nfse").update(patch).eq("id", id).select("*").single();
  if (error) throw new Error(error.message);
  if (saleId && (inv.status === "authorized" || inv.status === "cancelled")) {
    const emitida = inv.status === "authorized";
    await supabase.from("sales").update({ nf_emitida: emitida, nf_numero: emitida ? inv.nfseNumber ?? null : null }).eq("id", saleId);
  }
  return data;
}

export const emitirNfse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      saleId: z.string().uuid(),
      descricao: z.string().trim().min(3).max(2000),
      documento: z.string().max(20),
    }),
  )
  .handler(async ({ data, context }) => {
    const supabase = sem(context.supabase);
    await exigirFinanceiro(supabase, context.userId);
    const c = config();

    const { data: venda, error } = await supabase
      .from("sales")
      .select("id, client_id, cliente_nome, cliente_email, valor, data, competencia, status")
      .eq("id", data.saleId)
      .single();
    if (error || !venda) throw new Error("Venda não encontrada.");
    if (venda.status === "cancelado") throw new Error("Venda cancelada não gera nota.");

    // Uma nota viva por venda: se já existe uma que não foi recusada nem cancelada, devolve ela.
    const { data: jaTem } = await supabase
      .from("nfse")
      .select("*")
      .eq("sale_id", venda.id)
      .not("status", "in", "(rejected,failed,cancelled)")
      .limit(1)
      .maybeSingle();
    if (jaTem) return jaTem;

    const cliente = venda.client_id
      ? (await supabase.from("clients").select("id, nome, email").eq("id", venda.client_id).maybeSingle()).data
      : null;
    const documento = soDigitos(data.documento);
    const pedido = montarPedido({
      saleId: venda.id,
      cnpjEmissor: c.cnpj,
      valor: Number(venda.valor),
      competencia: String(venda.competencia ?? venda.data).slice(0, 10),
      hoje: hojeNatal(),
      descricao: data.descricao,
      tomador: { nome: cliente?.nome ?? venda.cliente_nome, documento, email: cliente?.email ?? venda.cliente_email },
      codigoServico: c.servico,
    });
    // Guarda o CPF/CNPJ no cadastro para a próxima nota já vir preenchida.
    if (cliente) await supabase.from("clients").update({ documento }).eq("id", cliente.id);

    // Chave de idempotência por venda e tentativa: um clique repetido ou um timeout não geram nota em dobro,
    // mas depois de uma nota recusada ou cancelada a próxima tentativa é uma nota nova.
    const { count: encerradas } = await supabase
      .from("nfse")
      .select("id", { count: "exact", head: true })
      .eq("sale_id", venda.id)
      .not("corvo_id", "is", null)
      .in("status", ["rejected", "failed", "cancelled"]);
    const chave = `dplay-${venda.id}-${encerradas ?? 0}`;

    const { data: linha, error: errIns } = await supabase
      .from("nfse")
      .insert({
        sale_id: venda.id,
        client_id: cliente?.id ?? null,
        ambiente: c.ambiente,
        valor: pedido.amount,
        competencia: pedido.competenceDate,
        descricao: pedido.service.description,
        tomador_nome: pedido.customer.name,
        tomador_documento: documento,
        created_by: context.userId,
      })
      .select("id")
      .single();
    if (errIns || !linha) throw new Error(errIns?.message ?? "Não foi possível registrar a nota.");

    try {
      const inv = await corvo<CorvoInvoice>("/invoices", {
        method: "POST",
        body: JSON.stringify(pedido),
        idempotencyKey: chave,
      });
      await supabase.from("nfse").update({ corvo_id: inv.id }).eq("id", linha.id);
      return await gravar(supabase, linha.id, inv, venda.id);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Falha ao enviar ao Corvo";
      await supabase.from("nfse").update({ status: "failed", erro: msg }).eq("id", linha.id);
      throw new Error(msg);
    }
  });

export const atualizarNfse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const supabase = sem(context.supabase);
    await exigirFinanceiro(supabase, context.userId);
    const { data: n } = await supabase.from("nfse").select("id, corvo_id, sale_id").eq("id", data.id).single();
    if (!n?.corvo_id) throw new Error("Nota sem registro no Corvo.");
    const inv = await corvo<CorvoInvoice>(`/invoices/${encodeURIComponent(n.corvo_id)}`);
    return gravar(supabase, n.id, inv, n.sale_id);
  });

export const cancelarNfse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      motivo: z.enum(["issue_error", "service_not_provided", "other"]),
      justificativa: z.string().trim().min(15).max(255),
    }),
  )
  .handler(async ({ data, context }) => {
    const supabase = sem(context.supabase);
    await exigirFinanceiro(supabase, context.userId);
    const { data: n } = await supabase.from("nfse").select("id, corvo_id, sale_id").eq("id", data.id).single();
    if (!n?.corvo_id) throw new Error("Nota sem registro no Corvo.");
    const inv = await corvo<CorvoInvoice>(`/invoices/${encodeURIComponent(n.corvo_id)}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason: data.motivo, description: data.justificativa }),
    });
    return gravar(supabase, n.id, inv, n.sale_id);
  });

export const linkNfse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), formato: z.enum(["pdf", "xml"]) }))
  .handler(async ({ data, context }) => {
    const supabase = sem(context.supabase);
    await exigirFinanceiro(supabase, context.userId);
    const { data: n } = await supabase.from("nfse").select("corvo_id").eq("id", data.id).single();
    if (!n?.corvo_id) throw new Error("Nota sem registro no Corvo.");
    const r = await corvo<{ downloadUrl: string }>(`/invoices/${encodeURIComponent(n.corvo_id)}/download-url`, {
      method: "POST",
      body: JSON.stringify({ format: data.formato }),
    });
    return r.downloadUrl;
  });
