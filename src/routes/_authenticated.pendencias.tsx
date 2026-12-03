import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { CheckCheck, Globe, ListChecks, Loader2, MessageCircle, Wallet } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { db } from "@/features/projects/extra";
import { avisarPendencias, linkWhatsapp, usePendencias, type Pendencia } from "@/features/shell/usePendencias";

export const Route = createFileRoute("/_authenticated/pendencias")({
  component: PendenciasPage,
});

const brl = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const ICONE = {
  mensalidade: { Icon: Wallet, cls: "bg-primary/15 text-primary" },
  dominio: { Icon: Globe, cls: "bg-amber-500/15 text-amber-300" },
  etapa: { Icon: ListChecks, cls: "bg-sky-500/15 text-sky-300" },
} as const;

function umAnoDepois(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y + 1}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function PendenciasPage() {
  const { user, isAdmin, isContador } = Route.useRouteContext();
  const { items, loading, reload } = usePendencias(user.id, { isAdmin, isContador });
  const [ocupado, setOcupado] = useState<string | null>(null);

  async function resolver(p: Pendencia) {
    setOcupado(p.id);
    let desfazer: (() => PromiseLike<{ error: unknown }>) | null = null;
    let erro: { message: string } | null = null;
    if (p.tipo === "mensalidade") {
      ({ error: erro } = await supabase.from("sales").update({ status: "pago" }).eq("id", p.refId));
      desfazer = () => supabase.from("sales").update({ status: "pendente" }).eq("id", p.refId);
    } else if (p.tipo === "etapa") {
      ({ error: erro } = await supabase.from("project_steps").update({ status: "concluido" }).eq("id", p.refId));
      desfazer = () => supabase.from("project_steps").update({ status: "em_andamento" }).eq("id", p.refId);
    } else {
      const { data } = await db.from("project_domains").select("vence_em").eq("id", p.refId).maybeSingle();
      const antes = (data as { vence_em: string | null } | null)?.vence_em;
      if (!antes) {
        setOcupado(null);
        return toast.error("Domínio sem data de vencimento");
      }
      ({ error: erro } = await db
        .from("project_domains")
        .update({ vence_em: umAnoDepois(antes), renovado_em: new Date().toISOString() })
        .eq("id", p.refId));
      desfazer = () => db.from("project_domains").update({ vence_em: antes, renovado_em: null }).eq("id", p.refId);
    }
    setOcupado(null);
    if (erro) return toast.error("Não foi possível salvar", { description: erro.message });
    const msg = p.tipo === "mensalidade" ? "Recebimento registrado" : p.tipo === "etapa" ? "Etapa concluída" : "Renovado por mais um ano";
    toast.success(msg, {
      action: desfazer
        ? {
            label: "Desfazer",
            onClick: async () => {
              await desfazer?.();
              avisarPendencias();
            },
          }
        : undefined,
    });
    avisarPendencias();
    reload();
  }

  function cobrar(p: Pendencia) {
    if (!p.fone) return toast.error("Cliente sem telefone cadastrado");
    const texto =
      p.tipo === "mensalidade"
        ? `Oi! Tudo bem? Passando para lembrar da mensalidade da DPlay${p.valor ? ` de ${brl(p.valor)}` : ""}. Se já pagou, pode desconsiderar. Qualquer dúvida, estou à disposição!`
        : `Oi! Tudo bem? O ${p.titulo} vence em breve. Vamos renovar para o site não sair do ar?`;
    window.open(linkWhatsapp(p.fone, texto), "_blank", "noopener,noreferrer");
  }

  const grupos = [
    { titulo: "Atrasadas", itens: items.filter((p) => p.dias < 0) },
    { titulo: "Hoje", itens: items.filter((p) => p.dias === 0) },
    { titulo: "Próximos dias", itens: items.filter((p) => p.dias > 0) },
  ].filter((g) => g.itens.length);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-3xl font-semibold">Pendências</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Mensalidades, vencimentos de domínio e etapas com prazo. Resolva daqui mesmo.
        </p>
      </header>

      {loading ? (
        <div className="flex justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : grupos.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
          <CheckCheck className="size-8 text-emerald-400" />
          <p className="text-base font-semibold">Tudo em dia</p>
          <p className="text-sm text-muted-foreground">Nenhuma pendência para hoje nem para os próximos dias.</p>
        </div>
      ) : (
        grupos.map((g) => (
          <section key={g.titulo} className="space-y-3">
            <h2 className={cn("text-lg font-semibold", g.titulo === "Atrasadas" && "text-rose-300")}>{g.titulo}</h2>
            {g.itens.map((p) => {
              const { Icon, cls } = ICONE[p.tipo];
              const podeCobrar = p.tipo !== "etapa";
              return (
                <div key={p.id} className="rounded-2xl border border-border bg-card p-4">
                  <Link to={p.link as never} className="flex items-center gap-3">
                    <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", cls)}>
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-bold">{p.titulo}</span>
                      <span className={cn("block text-sm font-semibold", p.atrasada ? "text-rose-300" : p.dias <= 1 ? "text-amber-300" : "text-muted-foreground")}>
                        {p.sub}
                      </span>
                    </span>
                  </Link>
                  <div className={cn("mt-3 grid gap-2", podeCobrar ? "grid-cols-2" : "grid-cols-1")}>
                    {podeCobrar && (
                      <Button variant="secondary" className="h-12 gap-2 text-base" onClick={() => cobrar(p)} disabled={!p.fone}>
                        <MessageCircle className="size-4" />
                        {p.tipo === "mensalidade" ? "Cobrar" : "Avisar cliente"}
                      </Button>
                    )}
                    <Button className="h-12 text-base" onClick={() => resolver(p)} disabled={ocupado === p.id}>
                      {ocupado === p.id && <Loader2 className="size-4 animate-spin" />}
                      {p.tipo === "mensalidade" ? "Recebi" : p.tipo === "etapa" ? "Concluir etapa" : "Renovei"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </section>
        ))
      )}
    </div>
  );
}
