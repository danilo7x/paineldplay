import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// shortcut: as tabelas e colunas da migration do CRM v4 ainda não estão em types.ts (gerado pela Lovable);
// troque `db` por `supabase` quando os tipos forem regenerados.
export const db = supabase as unknown as SupabaseClient;

export type ProjectLinks = {
  github_url: string | null;
  claude_chat_url: string | null;
  lovable_url: string | null;
  site_url: string | null;
};

export type ProjectDomain = {
  id: string;
  project_id: string;
  tipo: "dominio" | "hospedagem" | "sistema" | "subdominio";
  nome: string;
  vence_em: string | null;
  valor: number | null;
  pagador: "cliente" | "dplay";
  avisar_dias: number;
  renovado_em: string | null;
};

export const DOMAIN_TIPOS: Record<ProjectDomain["tipo"], string> = {
  dominio: "Domínio",
  hospedagem: "Hospedagem",
  sistema: "Sistema",
  subdominio: "Subdomínio",
};

/** Dias até a data (yyyy-mm-dd), contando no fuso local. Negativo = já venceu. */
export function diasAte(data: string, hoje = new Date()): number {
  const [y, m, d] = data.split("-").map(Number);
  const alvo = Date.UTC(y, m - 1, d);
  const base = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((alvo - base) / 86_400_000);
}

export function quandoVence(dias: number): string {
  if (dias < 0) return `venceu há ${-dias} ${-dias === 1 ? "dia" : "dias"}`;
  if (dias === 0) return "vence hoje";
  if (dias === 1) return "vence amanhã";
  return `vence em ${dias} dias`;
}
