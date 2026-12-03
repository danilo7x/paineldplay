import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Loader2, MessageCircle, Phone, Trash2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { db } from "@/features/projects/extra";
import { PROJECT_STATUS_META, type ProjectStatus } from "@/features/projects/status";
import { canalLabel } from "@/features/leads/model";
import { FAROL_META, INDICACAO_META, type Farol, type IndicacaoStatus } from "@/features/sucesso/meta";

export const Route = createFileRoute("/_authenticated/clientes/$id")({
  component: ClienteDetalhe,
});

type Client = { id: string; nome: string; email: string | null; contato: string | null; observacoes: string | null; created_at: string };
type Proj = { id: string; nome: string; status: ProjectStatus; feitas: number; total: number; farol: Farol | null };
type Nota = { id: string; conteudo: string; autor_id: string | null; created_at: string };
type Sub = { id: string; valor_mensal: number; dia_cobranca: number | null; status: string };
type Venda = { id: string; valor: number; status: string; data: string; competencia: string | null };
type Lead = { id: string; canal_origem: string | null; origem: string | null; responsavel_id: string | null; valor_proposta: number | null; etapa: string };
type Indic = { id: string; empresa: string; status: IndicacaoStatus };

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);
const soDigitos = (s: string) => s.replace(/\D/g, "");

function ClienteDetalhe() {
  const { id } = Route.useParams();
  const { user, isAdmin, isContador, isFinance, hasCommercial } = Route.useRouteContext();
  const soFinanceiro = isContador && !isAdmin;

  const [client, setClient] = useState<Client | null>(null);
  const [loading, setLoading] = useState(true);
  const [projetos, setProjetos] = useState<Proj[]>([]);
  const [notas, setNotas] = useState<Nota[]>([]);
  const [nomes, setNomes] = useState<Map<string, string>>(new Map());
  const [subs, setSubs] = useState<Sub[]>([]);
  const [vendas, setVendas] = useState<Venda[]>([]);
  const [lead, setLead] = useState<Lead | null>(null);
  const [indic, setIndic] = useState<Indic[]>([]);
  const [rascunho, setRascunho] = useState("");
  const [salvando, setSalvando] = useState(false);

  async function carregarNotas() {
    // shortcut: mostra as 100 notas mais recentes; pagine se um cliente passar disso.
    const { data } = await db
      .from("client_notes")
      .select("id, conteudo, autor_id, created_at")
      .eq("client_id", id)
      .order("created_at", { ascending: false })
      .range(0, 99);
    setNotas((data ?? []) as Nota[]);
  }

  useEffect(() => {
    let vivo = true;
    (async () => {
      setLoading(true);
      const [cRes, pRes, perfis, sRes, vRes, lRes] = await Promise.all([
        supabase.from("clients").select("id, nome, email, contato, observacoes, created_at").eq("id", id).maybeSingle(),
        soFinanceiro
          ? Promise.resolve({ data: [] as { id: string; nome: string; status: ProjectStatus }[] })
          : supabase.from("projects").select("id, nome, status").eq("client_id", id).order("created_at").range(0, 99),
        supabase.from("profiles").select("id, nome, email").range(0, 199),
        isFinance
          ? supabase.from("sale_subscriptions").select("id, valor_mensal, dia_cobranca, status").eq("client_id", id).range(0, 49)
          : Promise.resolve({ data: [] }),
        isFinance
          ? supabase.from("sales").select("id, valor, status, data, competencia").eq("client_id", id).order("data", { ascending: false }).range(0, 11)
          : Promise.resolve({ data: [] }),
        soFinanceiro
          ? Promise.resolve({ data: null })
          : supabase.from("partner_leads").select("id, canal_origem, origem, responsavel_id, valor_proposta, etapa").eq("client_id", id).limit(1).maybeSingle(),
      ]);
      if (!vivo) return;
      if (cRes.error || !cRes.data) {
        setClient(null);
        setLoading(false);
        return;
      }
      const ps = (pRes.data ?? []) as { id: string; nome: string; status: ProjectStatus }[];
      const ids = ps.map((p) => p.id);
      const [stRes, csRes, inRes] = ids.length
        ? await Promise.all([
            // Etapas de poucos projetos de um cliente: bem abaixo do limite de linhas.
            supabase.from("project_steps").select("project_id, status").in("project_id", ids).range(0, 999),
            supabase.from("project_cs").select("project_id, farol").in("project_id", ids),
            supabase.from("project_cs_indicacoes").select("id, empresa, status").in("project_id", ids).range(0, 99),
          ])
        : [{ data: [] }, { data: [] }, { data: [] }];
      if (!vivo) return;
      const steps = (stRes.data ?? []) as { project_id: string; status: string }[];
      const farois = new Map(((csRes.data ?? []) as { project_id: string; farol: Farol | null }[]).map((c) => [c.project_id, c.farol]));
      setProjetos(
        ps.map((p) => {
          const meus = steps.filter((s) => s.project_id === p.id);
          return { ...p, total: meus.length, feitas: meus.filter((s) => s.status === "concluido").length, farol: farois.get(p.id) ?? null };
        }),
      );
      setIndic((inRes.data ?? []) as Indic[]);
      setClient(cRes.data as Client);
      setNomes(new Map(((perfis.data ?? []) as { id: string; nome: string | null; email: string | null }[]).map((p) => [p.id, p.nome ?? p.email ?? ""])));
      setSubs((sRes.data ?? []) as Sub[]);
      setVendas((vRes.data ?? []) as Venda[]);
      setLead((lRes.data ?? null) as Lead | null);
      if (!soFinanceiro) await carregarNotas();
      setLoading(false);
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function salvarNota() {
    const t = rascunho.trim();
    if (!t) return;
    setSalvando(true);
    const { error } = await db.from("client_notes").insert({ client_id: id, conteudo: t.slice(0, 5000), autor_id: user.id });
    setSalvando(false);
    if (error) return toast.error("Não foi possível salvar", { description: error.message });
    setRascunho("");
    carregarNotas();
  }

  async function apagarNota(n: Nota) {
    if (!confirm("Apagar esta anotação?")) return;
    const { error } = await db.from("client_notes").delete().eq("id", n.id);
    if (error) return toast.error("Erro", { description: error.message });
    carregarNotas();
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }
  if (!client) {
    return (
      <div className="py-16 text-center text-muted-foreground">
        Cliente indisponível.
        <div className="mt-4">
          <Button asChild variant="outline">
            <Link to="/clientes">Voltar</Link>
          </Button>
        </div>
      </div>
    );
  }

  const fone = client.contato ? soDigitos(client.contato) : "";
  const zap = fone ? `https://wa.me/${fone.length <= 11 ? `55${fone}` : fone}` : null;
  const abas = soFinanceiro
    ? ["mensalidade", "dados"]
    : ["projetos", ...(isAdmin || hasCommercial ? ["comercial"] : []), ...(isFinance ? ["mensalidade"] : []), "notas", "dados"];
  const ROTULO: Record<string, string> = { projetos: "Projetos", comercial: "Comercial", mensalidade: "Mensalidade", notas: "Notas", dados: "Dados" };
  const ativa = subs.find((s) => s.status === "ativa") ?? subs[0];

  return (
    <div className="space-y-5">
      <Link to="/clientes" className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Clientes
      </Link>

      <div className="flex items-center gap-4">
        <div className="grid size-14 shrink-0 place-items-center rounded-full bg-primary/15 text-lg font-bold text-primary">
          {client.nome.slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0">
          <h1 className="line-clamp-2 break-words text-2xl font-semibold leading-tight tracking-tight">{client.nome}</h1>
          <p className="text-sm text-muted-foreground">
            Cliente desde {new Date(client.created_at).toLocaleDateString("pt-BR", { month: "short", year: "numeric" })}
          </p>
        </div>
      </div>

      {fone && (
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          <Button asChild className="h-14 gap-2 bg-emerald-600 text-base hover:bg-emerald-500">
            <a href={zap ?? undefined} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-5" /> WhatsApp
            </a>
          </Button>
          <Button asChild variant="outline" className="h-14 gap-2 text-base">
            <a href={`tel:${fone}`}>
              <Phone className="size-5" /> Ligar
            </a>
          </Button>
        </div>
      )}

      <Tabs defaultValue={abas[0]}>
        <TabsList className="h-auto w-full justify-start overflow-x-auto rounded-full bg-card/60 [&>button]:min-h-10 [&>button]:shrink-0">
          {abas.map((a) => (
            <TabsTrigger key={a} value={a} className="rounded-full">
              {ROTULO[a]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="projetos" className="mt-4 space-y-3">
          {projetos.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Nenhum projeto que você possa ver.</p>
          ) : (
            projetos.map((p) => {
              const pct = p.total ? Math.round((p.feitas / p.total) * 100) : 0;
              return (
                <Link key={p.id} to="/projetos/$id" params={{ id: p.id }} className="block">
                  <Card className="rounded-xl border-border bg-card transition hover:border-primary/40">
                    <CardContent className="space-y-3 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="truncate text-base font-semibold">{p.nome}</p>
                        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", PROJECT_STATUS_META[p.status].className)}>
                          {PROJECT_STATUS_META[p.status].label}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {p.feitas} de {p.total} etapas
                        {p.farol && ` · satisfação ${FAROL_META[p.farol].label.toLowerCase()}`}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              );
            })
          )}
        </TabsContent>

        <TabsContent value="comercial" className="mt-4 space-y-3">
          <Card className="rounded-xl border-border bg-card">
            <CardContent className="space-y-2 p-4">
              <p className="text-base font-semibold">Como chegou</p>
              {lead ? (
                <>
                  <p className="text-sm text-muted-foreground">
                    {[canalLabel(lead.canal_origem), lead.origem].filter(Boolean).join(" · ") || "Origem não registrada"}
                    {lead.responsavel_id && nomes.get(lead.responsavel_id) && ` · prospectado por ${nomes.get(lead.responsavel_id)}`}
                  </p>
                  {lead.valor_proposta != null && (
                    <p className="text-sm">Proposta: {brl(Number(lead.valor_proposta))}</p>
                  )}
                  <Button asChild variant="outline" className="h-11">
                    <Link to="/leads/$id" params={{ id: lead.id }}>
                      Ver histórico do lead
                    </Link>
                  </Button>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Este cliente não veio de um lead do CRM.</p>
              )}
            </CardContent>
          </Card>
          <Card className="rounded-xl border-border bg-card">
            <CardContent className="space-y-2 p-4">
              <p className="text-base font-semibold">Indicações deste cliente</p>
              {indic.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma ainda. Registre na aba Sucesso do cliente do projeto.</p>
              ) : (
                indic.map((i) => (
                  <div key={i.id} className="flex min-h-11 items-center justify-between gap-3 border-t border-border pt-2">
                    <span className="truncate text-sm">{i.empresa}</span>
                    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs", INDICACAO_META[i.status].chip)}>
                      {INDICACAO_META[i.status].label}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="mensalidade" className="mt-4 space-y-3">
          <Card className="rounded-xl border-border bg-card">
            <CardContent className="space-y-2 p-4">
              {ativa ? (
                <p className="text-base font-semibold">
                  {brl(Number(ativa.valor_mensal))} por mês{ativa.dia_cobranca ? ` · vence todo dia ${ativa.dia_cobranca}` : ""}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">Sem mensalidade cadastrada.</p>
              )}
              {vendas.map((v) => (
                <div key={v.id} className="flex min-h-12 items-center justify-between gap-3 border-t border-border pt-2">
                  <span className="text-sm capitalize">
                    {new Date(`${(v.competencia ?? v.data).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
                  </span>
                  <span className="flex items-center gap-2 text-sm">
                    {brl(Number(v.valor))}
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs",
                        v.status === "pago" ? "bg-emerald-500/15 text-emerald-300" : v.status === "cancelado" ? "bg-muted text-muted-foreground" : "bg-amber-500/15 text-amber-300",
                      )}
                    >
                      {v.status === "pago" ? "Pago" : v.status === "cancelado" ? "Cancelado" : "Pendente"}
                    </span>
                  </span>
                </div>
              ))}
              <Button asChild variant="outline" className="h-11 w-full sm:w-auto">
                <Link to="/faturamento">Marcar recebimentos no faturamento</Link>
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notas" className="mt-4 space-y-3">
          <Card className="rounded-xl border-border bg-card">
            <CardContent className="space-y-3 p-4">
              <Textarea
                aria-label="Nova anotação"
                placeholder="Escreva uma anotação sobre o cliente"
                value={rascunho}
                maxLength={5000}
                rows={3}
                className="text-base"
                onChange={(e) => setRascunho(e.target.value)}
              />
              <Button className="h-12 w-full sm:w-auto" onClick={salvarNota} disabled={salvando || !rascunho.trim()}>
                {salvando && <Loader2 className="size-4 animate-spin" />} Salvar anotação
              </Button>
            </CardContent>
          </Card>
          {notas.map((n) => (
            <Card key={n.id} className="rounded-xl border-border bg-card">
              <CardContent className="flex items-start gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{n.conteudo}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {(n.autor_id && nomes.get(n.autor_id)) || "Alguém do time"} · {new Date(n.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                  </p>
                </div>
                {(isAdmin || n.autor_id === user.id) && (
                  <Button size="icon" variant="ghost" className="size-10 text-muted-foreground hover:text-destructive" aria-label="Apagar anotação" onClick={() => apagarNota(n)}>
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="dados" className="mt-4">
          <Card className="rounded-xl border-border bg-card">
            <CardContent className="divide-y divide-border p-0">
              {[
                ["WhatsApp ou telefone", client.contato],
                ["E-mail", client.email],
                ["Observações", client.observacoes],
              ].map(([rotulo, valor]) => (
                <div key={rotulo} className="px-4 py-3">
                  <p className="text-xs text-muted-foreground">{rotulo}</p>
                  <p className="whitespace-pre-wrap text-sm font-medium">{valor || "Não informado"}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
