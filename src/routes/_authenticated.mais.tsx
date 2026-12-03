import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, FileText, LogOut, StickyNote, UserRound } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { comercial, gestao, geral, workspace, type Item } from "@/features/shell/AppSidebar";

export const Route = createFileRoute("/_authenticated/mais")({
  component: MaisPage,
});

const pessoal: Item[] = [
  { title: "Notas", url: "/notas", icon: StickyNote },
  { title: "Arquivos", url: "/arquivos", icon: FileText },
  { title: "Perfil", url: "/perfil", icon: UserRound },
  { title: "Atividade", url: "/atividade", icon: Activity },
];

/** Tudo do CRM em blocos grandes, para o celular (no computador a barra lateral faz o mesmo papel). */
function MaisPage() {
  const { isAdmin, isFinance, hasCommercial } = Route.useRouteContext();
  const navigate = Route.useNavigate();
  const ver = (items: Item[]) =>
    items.filter((i) => (!i.adminOnly || isAdmin) && (!i.financeOnly || isFinance) && (!i.commercialOnly || hasCommercial));
  const grupos = [
    { titulo: "Dia a dia", itens: ver(workspace) },
    { titulo: "Comercial", itens: ver(comercial) },
    { titulo: "Gestão", itens: ver(gestao) },
    { titulo: "Time", itens: ver(geral) },
    { titulo: "Pessoal", itens: pessoal },
  ].filter((g) => g.itens.length);

  async function sair() {
    await supabase.auth.signOut();
    toast.success("Sessão encerrada");
    navigate({ to: "/", replace: true });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-semibold">Tudo do CRM</h1>
      {grupos.map((g) => (
        <section key={g.titulo} className="space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-widest text-muted-foreground">{g.titulo}</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {g.itens.map((i) => (
              <Link
                key={i.url}
                to={i.url as never}
                className="flex h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-card p-2 text-center text-[13px] font-bold leading-tight transition hover:border-primary/40 active:bg-accent"
              >
                <span className="grid size-9 place-items-center rounded-xl bg-muted text-primary">
                  <i.icon className="size-5" />
                </span>
                {i.title}
              </Link>
            ))}
          </div>
        </section>
      ))}
      <button
        type="button"
        onClick={sair}
        className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card text-base font-bold text-rose-300"
      >
        <LogOut className="size-5" /> Sair
      </button>
    </div>
  );
}
