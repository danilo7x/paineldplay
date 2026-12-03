import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Bell, ChevronRight, Globe, ListChecks, Megaphone, Wallet } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/lib/profile-context";
import { lerTudo } from "@/lib/ler-tudo";
import { cn } from "@/lib/utils";
import { PROJECT_STATUS_META, type ProjectStatus } from "@/features/projects/status";
import { FINAL_STAGES, stageLabel } from "@/features/leads/model";
import { usePendencias, type Pendencia } from "@/features/shell/usePendencias";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Inicio,
});

const brl = (n: number, cents = false) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  }).format(n);

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type Venda = { id: string; valor: number; data: string; status: string };
type Proj = { id: string; nome: string; cliente: string | null; status: ProjectStatus; feitas: number; total: number };
type Lead = { id: string; nome: string; empresa: string | null; etapa: string; data_lembrete: string | null };
type Metrica = { rotulo: string; valor: string; detalhe: string; cor?: string; to: string };

function Inicio() {
  const { user, isAdmin, isContador, isFinance, hasCommercial } = Route.useRouteContext();
  const { firstName } = useProfile();
  const { items: pendencias } = usePendencias(user.id, { isAdmin, isContador });
  const soFinanceiro = isContador && !isAdmin;
  const comercial = hasCommercial && !isAdmin;

  const [loading, setLoading] = useState(true);
  const [vendas, setVendas] = useState<Venda[]>([]);
  const [recorrente, setRecorrente] = useState({ total: 0, n: 0 });
  const [projetos, setProjetos] = useState<Proj[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [avisos, setAvisos] = useState<{ id: string; titulo: string; critico: boolean }[]>([]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const hoje = new Date();
      const inicio6 = iso(new Date(hoje.getFullYear(), hoje.getMonth() - 5, 1));
      const [vs, subs, ps, ls, av] = await Promise.all([
        isFinance
          ? lerTudo<Venda>((de, ate) =>
              supabase.from("sales").select("id, valor, data, status").gte("data", inicio6).order("id").range(de, ate),
            ).catch(() => [] as Venda[])
          : Promise.resolve([] as Venda[]),
        isFinance
          ? supabase.from("sale_subscriptions").select("valor_mensal").eq("status", "ativa").range(0, 999)
          : Promise.resolve({ data: [] as { valor_mensal: number }[] }),
        soFinanceiro
          ? Promise.resolve({ data: [] })
          : supabase
              .from("projects")
              .select("id, nome, cliente, status")
              .in("status", ["em_desenvolvimento", "em_manutencao"])
              .order("updated_at", { ascending: false })
              .range(0, 49),
        hasCommercial
          ? supabase
              .from("partner_leads")
              .select("id, nome, empresa, etapa, data_lembrete")
              .not("etapa", "in", `(${FINAL_STAGES.join(",")})`)
              .order("data_lembrete", { ascending: true, nullsFirst: false })
              .range(0, 199)
          : Promise.resolve({ data: [] }),
        supabase.from("notices").select("id, titulo, critico").order("created_at", { ascending: false }).range(0, 2),
      ]);
      if (!vivo) return;
      const lista = (ps.data ?? []) as Omit<Proj, "feitas" | "total">[];
      const ids = lista.map((p) => p.id);
      const steps = ids.length
        ? (((await supabase.from("project_steps").select("project_id, status").in("project_id", ids).range(0, 1999)).data ?? []) as {
            project_id: string;
            status: string;
          }[])
        : [];
      if (!vivo) return;
      setVendas(vs);
      const sb = (subs.data ?? []) as { valor_mensal: number }[];
      setRecorrente({ total: sb.reduce((a, s) => a + Number(s.valor_mensal), 0), n: sb.length });
      setProjetos(
        lista.map((p) => {
          const meus = steps.filter((s) => s.project_id === p.id);
          return { ...p, total: meus.length, feitas: meus.filter((s) => s.status === "concluido").length };
        }),
      );
      setLeads((ls.data ?? []) as Lead[]);
      setAvisos((av.data ?? []) as { id: string; titulo: string; critico: boolean }[]);
      setLoading(false);
    })();
    return () => {
      vivo = false;
    };
  }, [isFinance, soFinanceiro, hasCommercial]);

  const hoje = new Date();
  const hojeIso = iso(hoje);
  const mesIso = hojeIso.slice(0, 7);
  const doMes = vendas.filter((v) => v.data.startsWith(mesIso) && v.status !== "cancelado");
  const recebido = doMes.filter((v) => v.status === "pago").reduce((a, v) => a + Number(v.valor), 0);
  const previsto = doMes.reduce((a, v) => a + Number(v.valor), 0);
  const atrasadas = vendas.filter((v) => v.status === "pendente" && v.data < hojeIso);
  const atrasado = atrasadas.reduce((a, v) => a + Number(v.valor), 0);
  const aReceber = doMes.filter((v) => v.status === "pendente" && v.data >= hojeIso).reduce((a, v) => a + Number(v.valor), 0);

  const meses = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - 5 + i, 1);
    const k = iso(d).slice(0, 7);
    return {
      mes: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
      v: vendas.filter((v) => v.data.startsWith(k) && v.status === "pago").reduce((a, v) => a + Number(v.valor), 0),
      atual: i === 5,
    };
  });
  const maxMes = Math.max(1, ...meses.map((m) => m.v));

  const emCadencia = leads.filter((l) => l.etapa === "cadencia").length;
  const reunioes = leads.filter((l) => l.etapa === "reuniao").length;
  const lembretesHoje = leads.filter((l) => l.data_lembrete && l.data_lembrete.slice(0, 10) <= hojeIso);
  const etapasComigo = pendencias.filter((p) => p.tipo === "etapa").length;

  const metricas: Metrica[] = soFinanceiro
    ? [
        { rotulo: "A receber", valor: brl(aReceber), detalhe: "ainda neste mês", cor: "text-amber-300", to: "/faturamento" },
        { rotulo: "Atrasado", valor: brl(atrasado), detalhe: atrasadas.length ? `${atrasadas.length} cobrança(s)` : "tudo em dia", cor: atrasado ? "text-rose-300" : "text-emerald-300", to: "/pendencias" },
        { rotulo: "Recorrente", valor: brl(recorrente.total), detalhe: `${recorrente.n} mensalidades ativas`, to: "/faturamento" },
        { rotulo: "Previsto no mês", valor: brl(previsto), detalhe: `${doMes.length} lançamentos`, to: "/financeiro" },
      ]
    : isAdmin
      ? [
          { rotulo: "Receita recorrente", valor: brl(recorrente.total), detalhe: `por mês, ${recorrente.n} clientes`, to: "/faturamento" },
          { rotulo: "Projetos ativos", valor: String(projetos.length), detalhe: "em andamento e manutenção", to: "/projetos" },
          { rotulo: "Leads no funil", valor: String(leads.length), detalhe: `${emCadencia} em cadência`, to: "/leads" },
          { rotulo: "Atrasado", valor: brl(atrasado), detalhe: atrasadas.length ? `${atrasadas.length} cobrança(s)` : "tudo em dia", cor: atrasado ? "text-rose-300" : "text-emerald-300", to: "/pendencias" },
        ]
      : comercial
        ? [
            { rotulo: "Meus leads", valor: String(leads.length), detalhe: "no funil", to: "/leads" },
            { rotulo: "Em cadência", valor: String(emCadencia), detalhe: "mensagens em andamento", cor: "text-amber-300", to: "/leads/cadencia" },
            { rotulo: "Reuniões", valor: String(reunioes), detalhe: "de diagnóstico", to: "/leads/agenda" },
            { rotulo: "Para hoje", valor: String(lembretesHoje.length), detalhe: "contatos e lembretes", cor: lembretesHoje.length ? "text-amber-300" : undefined, to: "/leads/agenda" },
          ]
        : [
            { rotulo: "Meus projetos", valor: String(projetos.length), detalhe: "ativos", to: "/projetos" },
            { rotulo: "Etapas comigo", valor: String(etapasComigo), detalhe: "com prazo até 3 dias", cor: etapasComigo ? "text-amber-300" : undefined, to: "/pendencias" },
            { rotulo: "Avisos", valor: String(avisos.length), detalhe: "recentes", to: "/avisos" },
            { rotulo: "Pendências", valor: String(pendencias.length), detalhe: "hoje e próximos dias", to: "/pendencias" },
          ];

  const hojePend = pendencias.filter((p) => p.dias <= 0).length;
  const proxPend = pendencias.length - hojePend;
  const dataLonga = hoje.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const dataTxt = dataLonga.charAt(0).toUpperCase() + dataLonga.slice(1);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <p className="text-sm font-semibold text-muted-foreground">{dataTxt}</p>
        <h1 className="mt-1 text-3xl font-semibold md:text-4xl">Olá, {firstName}</h1>
      </header>

      {pendencias.length > 0 && (
        <Link
          to="/pendencias"
          className="flex min-h-14 items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-amber-200 transition hover:bg-amber-500/15"
        >
          <Bell className="size-5 shrink-0" />
          <span className="flex-1 text-[15px] font-bold">
            {hojePend > 0 ? `${hojePend} ${hojePend === 1 ? "pendência" : "pendências"} para hoje` : "Nada atrasado hoje"}
            {proxPend > 0 && ` e ${proxPend} nos próximos dias`}
          </span>
          <ChevronRight className="size-5 shrink-0" />
        </Link>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {isFinance && (
            <Link to="/faturamento" className="block rounded-3xl border border-border bg-card p-5 transition hover:border-primary/40 md:p-6">
              <p className="text-sm font-semibold text-muted-foreground">
                Faturamento de {hoje.toLocaleDateString("pt-BR", { month: "long" })}
              </p>
              {loading ? (
                <Skeleton className="mt-2 h-10 w-48" />
              ) : (
                <p className="mt-1 font-heading text-4xl font-bold tracking-tight">{brl(recebido, true)}</p>
              )}
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${previsto ? Math.min(100, (recebido / previsto) * 100) : 0}%` }} />
              </div>
              <p className="mt-2 text-sm text-muted-foreground">recebido de {brl(previsto, true)} previstos</p>
              <div className="mt-4 flex h-28 items-end gap-2.5" role="img" aria-label="Recebido nos últimos seis meses">
                {meses.map((m) => (
                  <div key={m.mes} className="flex flex-1 flex-col items-center gap-1.5">
                    <div
                      className={cn("w-full rounded-t-md rounded-b-sm", m.atual ? "bg-primary" : "bg-[#2a3858]")}
                      style={{ height: `${Math.max(6, Math.round((m.v / maxMes) * 84))}px` }}
                      title={brl(m.v)}
                    />
                    <span className="text-xs font-semibold capitalize text-muted-foreground">{m.mes}</span>
                  </div>
                ))}
              </div>
            </Link>
          )}

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {metricas.map((m) => (
              <Link
                key={m.rotulo}
                to={m.to as never}
                className="flex min-h-28 flex-col justify-between gap-1 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40"
              >
                <span className="text-[13px] font-bold text-muted-foreground">{m.rotulo}</span>
                {loading ? <Skeleton className="h-7 w-20" /> : <span className={cn("font-heading text-2xl font-bold", m.cor)}>{m.valor}</span>}
                <span className="text-xs text-muted-foreground">{m.detalhe}</span>
              </Link>
            ))}
          </div>

          {!soFinanceiro && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">{comercial ? "Próximos contatos" : "Projetos em andamento"}</h2>
                <Link to={comercial ? "/leads" : "/projetos"} className="text-sm font-semibold text-primary hover:underline">
                  Ver todos
                </Link>
              </div>
              {loading ? (
                <Skeleton className="h-20 w-full rounded-2xl" />
              ) : comercial ? (
                leads.length === 0 ? (
                  <Vazio texto="Nenhum lead aberto." />
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {leads.slice(0, 6).map((l) => {
                      const atras = l.data_lembrete && l.data_lembrete.slice(0, 10) <= hojeIso;
                      return (
                        <Link key={l.id} to="/leads/$id" params={{ id: l.id }} className="rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40">
                          <p className="truncate text-base font-bold">
                            {l.nome}
                            {l.empresa && <span className="font-semibold text-muted-foreground"> · {l.empresa}</span>}
                          </p>
                          <p className={cn("mt-1 text-sm font-semibold", atras ? "text-amber-300" : "text-muted-foreground")}>
                            {stageLabel(l.etapa)}
                            {l.data_lembrete && ` · ${new Date(l.data_lembrete.length === 10 ? `${l.data_lembrete}T12:00:00` : l.data_lembrete).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}`}
                          </p>
                        </Link>
                      );
                    })}
                  </div>
                )
              ) : projetos.length === 0 ? (
                <Vazio texto="Nenhum projeto em andamento." />
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {projetos.slice(0, 6).map((p) => {
                    const pct = p.total ? Math.round((p.feitas / p.total) * 100) : 0;
                    return (
                      <Link key={p.id} to="/projetos/$id" params={{ id: p.id }} className="space-y-2.5 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-base font-bold">{p.nome}</span>
                          <span className="shrink-0 text-sm font-bold text-primary">{pct}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                          <span className="truncate">{p.cliente ?? "Sem cliente"}</span>
                          <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", PROJECT_STATUS_META[p.status].className)}>
                            {PROJECT_STATUS_META[p.status].label}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Pendências</h2>
              <Link to="/pendencias" className="text-sm font-semibold text-primary hover:underline">
                Resolver
              </Link>
            </div>
            {pendencias.length === 0 ? (
              <Vazio texto="Tudo em dia." />
            ) : (
              <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                {pendencias.slice(0, 6).map((p) => (
                  <PendenciaLinha key={p.id} p={p} />
                ))}
              </div>
            )}
          </section>

          {avisos.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold">Avisos</h2>
              <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                {avisos.map((a) => (
                  <Link key={a.id} to="/avisos" className="flex min-h-14 items-center gap-3 px-4 py-3 transition hover:bg-accent/50">
                    <Megaphone className={cn("size-4 shrink-0", a.critico ? "text-rose-300" : "text-primary")} />
                    <span className="line-clamp-2 text-sm font-semibold">{a.titulo}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

const ICONES = { mensalidade: Wallet, dominio: Globe, etapa: ListChecks } as const;

function PendenciaLinha({ p }: { p: Pendencia }) {
  const Icon = ICONES[p.tipo];
  return (
    <Link to={p.link as never} className="flex min-h-16 items-center gap-3 px-4 py-3 transition hover:bg-accent/50">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-primary">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold">{p.titulo}</span>
        <span className={cn("block truncate text-xs font-semibold", p.atrasada ? "text-rose-300" : p.dias <= 1 ? "text-amber-300" : "text-muted-foreground")}>
          {p.sub}
        </span>
      </span>
    </Link>
  );
}

function Vazio({ texto }: { texto: string }) {
  return <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{texto}</p>;
}
