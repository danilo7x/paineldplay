import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { db, diasAte, quandoVence, DOMAIN_TIPOS, type ProjectDomain } from "@/features/projects/extra";

export type Pendencia = {
  id: string;
  tipo: "mensalidade" | "dominio" | "etapa";
  titulo: string;
  sub: string;
  atrasada: boolean;
  dias: number;
  link: string;
};

const brl = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

function isoLocal(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Mensalidades a receber, domínios perto de vencer e etapas com prazo, para o sino. */
export function usePendencias(userId: string, opts: { isAdmin: boolean; isContador: boolean }) {
  const [items, setItems] = useState<Pendencia[]>([]);

  useEffect(() => {
    let alive = true;
    async function load() {
      const hoje = new Date();
      const ate = (n: number) => isoLocal(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n));
      const verDinheiro = opts.isAdmin || opts.isContador;
      // Cada consulta tem limite próprio: o sino mostra só o que vence logo.
      const [vendas, dominios, etapas] = await Promise.all([
        verDinheiro
          ? supabase
              .from("sales")
              .select("id, cliente_nome, valor, data")
              .eq("status", "pendente")
              .lte("data", ate(5))
              .order("data")
              .range(0, 29)
          : Promise.resolve({ data: [] as { id: string; cliente_nome: string | null; valor: number; data: string }[] }),
        opts.isAdmin
          ? db
              .from("project_domains")
              .select("id, project_id, tipo, nome, vence_em, avisar_dias, pagador")
              .not("vence_em", "is", null)
              .lte("vence_em", ate(30))
              .order("vence_em")
              .range(0, 29)
          : Promise.resolve({ data: [] }),
        db
          .from("project_steps")
          .select("id, project_id, titulo, prazo, status")
          .eq("responsavel_id", userId)
          .neq("status", "concluido")
          .not("prazo", "is", null)
          .lte("prazo", ate(3))
          .order("prazo")
          .range(0, 29),
      ]);
      if (!alive) return;
      const out: Pendencia[] = [];
      for (const s of (vendas.data ?? []) as { id: string; cliente_nome: string | null; valor: number; data: string }[]) {
        const dias = diasAte(s.data);
        out.push({
          id: `v${s.id}`,
          tipo: "mensalidade",
          titulo: s.cliente_nome ?? "Mensalidade",
          sub: `Mensalidade ${brl(Number(s.valor))} · ${dias < 0 ? `atrasada ${-dias} ${dias === -1 ? "dia" : "dias"}` : quandoVence(dias)}`,
          atrasada: dias < 0,
          dias,
          link: "/faturamento",
        });
      }
      for (const d of (dominios.data ?? []) as Pick<ProjectDomain, "id" | "project_id" | "tipo" | "nome" | "vence_em" | "avisar_dias" | "pagador">[]) {
        const dias = diasAte(d.vence_em as string);
        if (dias > d.avisar_dias) continue;
        out.push({
          id: `d${d.id}`,
          tipo: "dominio",
          titulo: d.nome,
          sub: `${DOMAIN_TIPOS[d.tipo]} ${quandoVence(dias)} · paga: ${d.pagador === "dplay" ? "DPlay" : "cliente"}`,
          atrasada: dias < 0,
          dias,
          link: `/projetos/${d.project_id}?aba=tecnico`,
        });
      }
      for (const e of (etapas.data ?? []) as { id: string; project_id: string; titulo: string; prazo: string }[]) {
        const dias = diasAte(e.prazo);
        out.push({
          id: `e${e.id}`,
          tipo: "etapa",
          titulo: e.titulo,
          sub: `Etapa ${dias < 0 ? "atrasada" : dias === 0 ? "com prazo hoje" : `com prazo em ${dias} ${dias === 1 ? "dia" : "dias"}`}`,
          atrasada: dias < 0,
          dias,
          link: `/projetos/${e.project_id}`,
        });
      }
      out.sort((a, b) => a.dias - b.dias);
      setItems(out);
    }
    void load();
    const t = setInterval(load, 5 * 60_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [userId, opts.isAdmin, opts.isContador]);

  return items;
}
