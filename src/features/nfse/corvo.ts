// Regras puras da emissão de NFS-e pelo Corvo (https://github.com/corvo-technology/corvo-nfse).
// Sem rede e sem banco: o servidor e a tela usam as mesmas funções.

export type NfseStatus =
  | "queued"
  | "processing"
  | "authorized"
  | "rejected"
  | "retry_pending"
  | "reconciliation_required"
  | "manual_review"
  | "failed"
  | "cancelling"
  | "cancelled";

export const NFSE_STATUS: Record<NfseStatus, { label: string; tom: "ok" | "andamento" | "erro" | "neutro" }> = {
  queued: { label: "Na fila", tom: "andamento" },
  processing: { label: "Emitindo", tom: "andamento" },
  authorized: { label: "Emitida", tom: "ok" },
  rejected: { label: "Rejeitada", tom: "erro" },
  retry_pending: { label: "Tentando de novo", tom: "andamento" },
  reconciliation_required: { label: "Em conferência", tom: "andamento" },
  manual_review: { label: "Revisão manual", tom: "erro" },
  failed: { label: "Falhou", tom: "erro" },
  cancelling: { label: "Cancelando", tom: "andamento" },
  cancelled: { label: "Cancelada", tom: "neutro" },
};

/** Status que ainda vão mudar: a tela consulta o Corvo de novo. */
export function emAndamento(status: string) {
  return ["queued", "processing", "retry_pending", "reconciliation_required", "cancelling"].includes(status);
}

export function soDigitos(v: string | null | undefined) {
  return (v ?? "").replace(/\D/g, "");
}

function digitoCpf(d: string, n: number) {
  let s = 0;
  for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
  const r = (s * 10) % 11;
  return r === 10 ? 0 : r;
}

function digitoCnpj(d: string, n: number) {
  const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const s = pesos.reduce((a, p, i) => a + Number(d[i]) * p, 0);
  const r = s % 11;
  return r < 2 ? 0 : 11 - r;
}

/** CPF (11) ou CNPJ (14) com dígitos verificadores certos. */
export function documentoValido(v: string | null | undefined) {
  const d = soDigitos(v);
  if (/^(\d)\1+$/.test(d)) return false;
  if (d.length === 11) return digitoCpf(d, 9) === Number(d[9]) && digitoCpf(d, 10) === Number(d[10]);
  if (d.length === 14) return digitoCnpj(d, 12) === Number(d[12]) && digitoCnpj(d, 13) === Number(d[13]);
  return false;
}

export function formatarDocumento(v: string | null | undefined) {
  const d = soDigitos(v);
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return v ?? "";
}

export type PedidoEntrada = {
  saleId: string;
  cnpjEmissor: string;
  valor: number;
  competencia: string; // yyyy-mm-dd
  hoje: string; // yyyy-mm-dd, no fuso da empresa
  descricao: string;
  tomador: { nome: string; documento: string; email?: string | null };
  codigoServico?: string | null;
};

/** Monta o corpo do POST /v1/invoices. Lança Error com mensagem em português quando algo impede a emissão. */
export function montarPedido(e: PedidoEntrada) {
  const valor = Math.round(e.valor * 100) / 100;
  if (!(valor > 0)) throw new Error("Valor da nota precisa ser maior que zero.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.competencia)) throw new Error("Competência inválida.");
  // O Corvo recusa competência no futuro sem agendamento: usa hoje quando a venda vence depois.
  const competenceDate = e.competencia > e.hoje ? e.hoje : e.competencia;
  const descricao = e.descricao.trim();
  if (descricao.length < 3) throw new Error("Descreva o serviço.");
  if (!documentoValido(e.tomador.documento)) throw new Error("CPF ou CNPJ do cliente inválido. Corrija no cadastro do cliente.");
  if (!e.tomador.nome.trim()) throw new Error("Nome do cliente vazio.");
  const email = e.tomador.email?.trim() || null;
  return {
    companyTaxId: soDigitos(e.cnpjEmissor),
    amount: valor,
    competenceDate,
    externalId: e.saleId,
    service: {
      description: descricao.slice(0, 2000),
      ...(e.codigoServico ? { code: e.codigoServico } : {}),
    },
    customer: {
      name: e.tomador.nome.trim(),
      taxId: soDigitos(e.tomador.documento),
      ...(email ? { email } : {}),
    },
    email: Boolean(email),
  };
}
