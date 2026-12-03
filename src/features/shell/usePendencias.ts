import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { db, diasAte, quandoVence, DOMAIN_TIPOS, type ProjectDomain } from "@/features/projects/extra";

export type Pendencia = {
  id: string;
  tipo: "mensalidade" | "dominio" | "etapa";
  /** Id da linha no banco (venda, domínio ou etapa). */
  refId: string;
  titulo: string;
  sub: string;
  atrasada: boolean;
  dias: number;
  link: string;
  /** Telefone para o botão Cobrar ou Avisar cliente. */
  fone: string | null;
  valor?: number;
};

const brl = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

function isoLocal(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function linkWhatsapp(fone: string, texto: string) {
  const n = fone.replace(/\D/g, "");
  const num = n.length <= 11 ? `55${n}` : n;
  return `https://wa.me/${num}?text=${encodeURIComponent(texto)}`;
}

type Venda = { id: string; cliente_nome: string | null; cliente_contato: string | null; client_id: string | null; valor: number; data: string };
type Dom = Pick<ProjectDomain, "id" | "project_id" | "tipo" | "nome" | "vence_em" | "avisar_dias" | "pagador">;
type Etapa = { id: string; project_id: string; titulo: string; prazo: string };

/** Mensalidades a receber, domínios perto de vencer e etapas com prazo: o que o sino e a tela Pendências mostram. */
export function usePendencias(userId: string, opts: { isAdmin: boolean; isContador: boolean }) {
  const [items, setItems] = useState<Pendencia[]>([]);
  const [loading, setLoading] = useState(true);
  const verDinheiro = opts.isAdmin || opts.isContador;

  const load = useCallback(async () => {
    const hoje = new Date();
    const ate = (n: number) => isoLocal(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n));
    // Cada consulta tem limite próprio: aqui só entra o que vence logo.
    const [vendas, dominios, etapas] = await Promise.all([
      verDinheiro
        ? supabase
            .from("sales")
            .select("id, cliente_nome, cliente_contato, client_id, valor, data")
            .eq("status", "pendente")
            .lte("data", ate(7))
            .order("data")
            .range(0, 49)
        : Promise.resolve({ data: [] as Venda[] }),
      opts.isAdmin
        ? db
            .from("project_domains")
            .select("id, project_id, tipo, nome, vence_em, avisar_dias, pagador")
            .not("vence_em", "is", null)
            .lte("vence_em", ate(120))
            .order("vence_em")
            .range(0, 49)
        : Promise.resolve({ data: [] as Dom[] }),
      db
        .from("project_steps")
        .select("id, project_id, titulo, prazo, status")
        .eq("responsavel_id", userId)
        .neq("status", "concluido")
        .not("prazo", "is", null)
        .lte("prazo", ate(3))
        .order("prazo")
        .range(0, 49),
    ]);
    const vs = (vendas.data ?? []) as Venda[];
    const ds = ((dominios.data ?? []) as Dom[]).filter((d) => diasAte(d.vence_em as string) <= d.avisar_dias);
    const es = (etapas.data ?? []) as Etapa[];

    // Telefones: da venda ou do cadastro do cliente; para domínio, do cliente do projeto.
    const projIds = [...new Set([...ds.map((d) => d.project_id), ...es.map((e) => e.project_id)])];
    const projs = projIds.length
      ? (((await supabase.from("projects").select("id, nome, client_id").in("id", projIds)).data ?? []) as {
          id: string;
          nome: string;
          client_id: string | null;
        }[])
      : [];
    const projMap = new Map(projs.map((p) => [p.id, p]));
    const clientIds = [...new Set([...vs.map((v) => v.client_id), ...projs.map((p) => p.client_id)].filter(Boolean))] as string[];
    const clientes = clientIds.length
      ? (((await supabase.from("clients").select("id, nome, contato").in("id", clientIds)).data ?? []) as {
          id: string;
          nome: string;
          contato: string | null;
        }[])
      : [];
    const cliMap = new Map(clientes.map((c) => [c.id, c]));

    const out: Pendencia[] = [];
    for (const s of vs) {
      const dias = diasAte(s.data);
      out.push({
        id: `v${s.id}`,
        tipo: "mensalidade",
        refId: s.id,
        titulo: s.cliente_nome ?? (s.client_id ? cliMap.get(s.client_id)?.nome : null) ?? "Mensalidade",
        sub: `Mensalidade ${brl(Number(s.valor))} · ${dias < 0 ? `atrasada ${-dias} ${dias === -1 ? "dia" : "dias"}` : quandoVence(dias)}`,
        atrasada: dias < 0,
        dias,
        link: "/faturamento",
        fone: s.cliente_contato || (s.client_id ? cliMap.get(s.client_id)?.contato ?? null : null),
        valor: Number(s.valor),
      });
    }
    for (const d of ds) {
      const dias = diasAte(d.vence_em as string);
      const p = projMap.get(d.project_id);
      out.push({
        id: `d${d.id}`,
        tipo: "dominio",
        refId: d.id,
        titulo: d.nome,
        sub: `${DOMAIN_TIPOS[d.tipo]} ${quandoVence(dias)} · paga: ${d.pagador === "dplay" ? "DPlay" : "cliente"}`,
        atrasada: dias < 0,
        dias,
        link: `/projetos/${d.project_id}?aba=tecnico`,
        fone: p?.client_id ? cliMap.get(p.client_id)?.contato ?? null : null,
      });
    }
    for (const e of es) {
      const dias = diasAte(e.prazo);
      const p = projMap.get(e.project_id);
      out.push({
        id: `e${e.id}`,
        tipo: "etapa",
        refId: e.id,
        titulo: e.titulo,
        sub: `${p?.nome ? p.nome + " · " : ""}${dias < 0 ? "etapa atrasada" : dias === 0 ? "prazo hoje" : `prazo em ${dias} ${dias === 1 ? "dia" : "dias"}`}`,
        atrasada: dias < 0,
        dias,
        link: `/projetos/${e.project_id}`,
        fone: null,
      });
    }
    out.sort((a, b) => a.dias - b.dias);
    setItems(out);
    setLoading(false);
  }, [userId, opts.isAdmin, verDinheiro]);

  useEffect(() => {
    void load();
    const t = setInterval(load, 5 * 60_000);
    const onFocus = () => void load();
    const onChange = () => void load();
    window.addEventListener("focus", onFocus);
    window.addEventListener("dplay:pendencias", onChange);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("dplay:pendencias", onChange);
    };
  }, [load]);

  return { items, loading, reload: load };
}

/** Avisa o sino e as outras telas que uma pendência mudou. */
export function avisarPendencias() {
  window.dispatchEvent(new Event("dplay:pendencias"));
}
