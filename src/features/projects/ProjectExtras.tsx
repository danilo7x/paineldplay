import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, ExternalLink, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  db,
  diasAte,
  DOMAIN_TIPOS,
  quandoVence,
  type ProjectDomain,
  type ProjectLinks,
} from "./extra";

const brl = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

function safeHref(url: string) {
  const u = url.trim();
  return /^https?:\/\//i.test(u) ? u : `https://${u}`;
}

/* ------------------------------ Técnico ------------------------------ */

const LINKS: { key: keyof ProjectLinks; label: string; placeholder: string }[] = [
  { key: "github_url", label: "Repositório no GitHub", placeholder: "github.com/danilo7x/projeto" },
  { key: "claude_chat_url", label: "Chat do Claude", placeholder: "claude.ai/chat/..." },
  { key: "lovable_url", label: "Projeto na Lovable", placeholder: "lovable.dev/projects/..." },
  { key: "site_url", label: "Site publicado", placeholder: "cliente.com.br" },
];

export function TecnicoTab({
  projectId,
  links,
  isAdmin,
  canEdit,
  onLinksChange,
}: {
  projectId: string;
  links: ProjectLinks;
  isAdmin: boolean;
  canEdit: boolean;
  onLinksChange: (l: ProjectLinks) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(links);
  const [saving, setSaving] = useState(false);
  const [domains, setDomains] = useState<ProjectDomain[] | null>(null);
  const [newDomain, setNewDomain] = useState(false);

  async function loadDomains() {
    // Poucos por projeto: o filtro pelo projeto já limita.
    const { data, error } = await db
      .from("project_domains")
      .select("*")
      .eq("project_id", projectId)
      .order("vence_em", { nullsFirst: false });
    if (error) {
      toast.error("Não foi possível carregar domínios", { description: error.message });
      setDomains([]);
      return;
    }
    setDomains((data ?? []) as ProjectDomain[]);
  }

  useEffect(() => {
    loadDomains();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  async function saveLinks() {
    setSaving(true);
    const clean = Object.fromEntries(
      LINKS.map(({ key }) => [key, draft[key]?.trim() || null]),
    ) as ProjectLinks;
    const { error } = await db.from("projects").update(clean).eq("id", projectId);
    setSaving(false);
    if (error) return toast.error("Erro ao salvar", { description: error.message });
    onLinksChange(clean);
    setEditing(false);
    toast.success("Links salvos");
  }

  async function renew(d: ProjectDomain) {
    const next = prompt("Nova data de vencimento (dd/mm/aaaa)", "");
    if (!next) return;
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(next.trim());
    if (!m) return toast.error("Use o formato dd/mm/aaaa");
    const { error } = await db
      .from("project_domains")
      .update({ vence_em: `${m[3]}-${m[2]}-${m[1]}`, renovado_em: new Date().toISOString() })
      .eq("id", d.id);
    if (error) return toast.error("Erro", { description: error.message });
    toast.success("Renovação registrada");
    loadDomains();
  }

  async function removeDomain(d: ProjectDomain) {
    if (!confirm(`Remover ${d.nome}?`)) return;
    const { error } = await db.from("project_domains").delete().eq("id", d.id);
    if (error) return toast.error("Erro", { description: error.message });
    loadDomains();
  }

  return (
    <div className="space-y-4">
      <Card className="rounded-xl border-border bg-card/50">
        <CardContent className="space-y-1 p-4 sm:p-6">
          <div className="flex items-center justify-between pb-2">
            <h2 className="text-base font-semibold">Links</h2>
            {canEdit && (
              <Button
                size="sm"
                variant="outline"
                className="h-10"
                onClick={() => {
                  setDraft(links);
                  setEditing(true);
                }}
              >
                Editar links
              </Button>
            )}
          </div>
          {LINKS.map(({ key, label }) => {
            const v = links[key];
            return (
              <div key={key} className="flex min-h-14 items-center gap-3 border-t border-border py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  {v ? (
                    <a
                      href={safeHref(v)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 truncate text-sm font-medium text-primary hover:underline"
                    >
                      <span className="truncate">{v.replace(/^https?:\/\//, "")}</span>
                      <ExternalLink className="size-3.5 shrink-0" />
                    </a>
                  ) : (
                    <p className="text-sm text-muted-foreground">Não cadastrado</p>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card className="rounded-xl border-border bg-card/50">
        <CardContent className="space-y-1 p-4 sm:p-6">
          <div className="flex items-center justify-between pb-2">
            <h2 className="text-base font-semibold">Domínios e hospedagem</h2>
            {isAdmin && (
              <Button size="sm" variant="outline" className="h-10 gap-2" onClick={() => setNewDomain(true)}>
                <Plus className="size-4" /> Adicionar
              </Button>
            )}
          </div>
          {domains === null ? (
            <div className="flex justify-center py-6 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : domains.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nenhum cadastrado.</p>
          ) : (
            domains.map((d) => {
              const dias = d.vence_em ? diasAte(d.vence_em) : null;
              const alerta = dias !== null && dias <= d.avisar_dias;
              return (
                <div key={d.id} className="flex min-h-16 items-center gap-3 border-t border-border py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{d.nome}</p>
                    <p
                      className={cn(
                        "text-xs",
                        dias !== null && dias < 0
                          ? "text-red-400"
                          : alerta
                            ? "text-amber-400"
                            : "text-muted-foreground",
                      )}
                    >
                      {DOMAIN_TIPOS[d.tipo]}
                      {dias !== null && ` · ${quandoVence(dias)}`}
                      {` · paga: ${d.pagador === "dplay" ? "DPlay" : "cliente"}`}
                      {isAdmin && d.valor != null && ` · ${brl(Number(d.valor))}`}
                    </p>
                  </div>
                  {isAdmin && (
                    <>
                      <Button size="icon" variant="ghost" className="size-10" title="Renovei" onClick={() => renew(d)}>
                        <RefreshCw className="size-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-10 text-muted-foreground hover:text-destructive"
                        title="Remover"
                        onClick={() => removeDomain(d)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Links do projeto</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {LINKS.map(({ key, label, placeholder }) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={key}>{label}</Label>
                <Input
                  id={key}
                  type="url"
                  inputMode="url"
                  placeholder={placeholder}
                  className="h-12"
                  value={draft[key] ?? ""}
                  onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button className="h-12 w-full sm:w-auto" onClick={saveLinks} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />} Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NewDomainDialog
        projectId={projectId}
        open={newDomain}
        onOpenChange={setNewDomain}
        onCreated={() => {
          setNewDomain(false);
          loadDomains();
        }}
      />
    </div>
  );
}

function NewDomainDialog({
  projectId,
  open,
  onOpenChange,
  onCreated,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated: () => void;
}) {
  const [tipo, setTipo] = useState<ProjectDomain["tipo"]>("dominio");
  const [nome, setNome] = useState("");
  const [vence, setVence] = useState("");
  const [valor, setValor] = useState("");
  const [pagador, setPagador] = useState<ProjectDomain["pagador"]>("cliente");
  const [avisar, setAvisar] = useState("15");
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!nome.trim()) return toast.error("Informe o endereço");
    const v = valor.trim() ? Number(valor.replace(/\./g, "").replace(",", ".")) : null;
    if (v !== null && !Number.isFinite(v)) return toast.error("Valor inválido");
    setSaving(true);
    const { data: auth } = await db.auth.getUser();
    const { error } = await db.from("project_domains").insert({
      project_id: projectId,
      tipo,
      nome: nome.trim(),
      vence_em: vence || null,
      valor: v,
      pagador,
      avisar_dias: Number(avisar),
      created_by: auth.user?.id ?? null,
    });
    setSaving(false);
    if (error) return toast.error("Erro ao salvar", { description: error.message });
    setNome("");
    setVence("");
    setValor("");
    toast.success("Salvo. O sino avisa antes de vencer.");
    onCreated();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Domínio ou hospedagem</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>O que vence</Label>
              <Select value={tipo} onValueChange={(v) => setTipo(v as ProjectDomain["tipo"])}>
                <SelectTrigger className="h-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(DOMAIN_TIPOS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Quem paga</Label>
              <Select value={pagador} onValueChange={(v) => setPagador(v as ProjectDomain["pagador"])}>
                <SelectTrigger className="h-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cliente">Cliente</SelectItem>
                  <SelectItem value="dplay">DPlay</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dom-nome">Endereço</Label>
            <Input
              id="dom-nome"
              className="h-12"
              placeholder="ex.: loja.cliente.com.br"
              value={nome}
              maxLength={200}
              onChange={(e) => setNome(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="dom-vence">Vence em</Label>
              <Input id="dom-vence" type="date" className="h-12" value={vence} onChange={(e) => setVence(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dom-valor">Renovação (R$)</Label>
              <Input
                id="dom-valor"
                inputMode="decimal"
                className="h-12"
                placeholder="0,00"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Me avisar antes</Label>
            <Select value={avisar} onValueChange={setAvisar}>
              <SelectTrigger className="h-12">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["30", "15", "7"].map((d) => (
                  <SelectItem key={d} value={d}>
                    {d} dias
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button className="h-12 w-full sm:w-auto" onClick={save} disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />} Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------ Suporte ------------------------------ */

type Support = { id: string; titulo: string; resolvido_em: string | null; autor_id: string | null; created_at: string };

export function SuporteTab({
  projectId,
  canEdit,
  currentUserId,
}: {
  projectId: string;
  canEdit: boolean;
  currentUserId: string;
}) {
  const [items, setItems] = useState<Support[] | null>(null);
  const [titulo, setTitulo] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    // shortcut: só os 200 pedidos mais recentes do projeto; pagine se algum projeto passar disso.
    const { data, error } = await db
      .from("project_support")
      .select("id, titulo, resolvido_em, autor_id, created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .range(0, 199);
    if (error) toast.error("Não foi possível carregar", { description: error.message });
    setItems((data ?? []) as Support[]);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  async function add() {
    const t = titulo.trim();
    if (!t) return;
    setSaving(true);
    const { error } = await db
      .from("project_support")
      .insert({ project_id: projectId, titulo: t.slice(0, 300), autor_id: currentUserId });
    setSaving(false);
    if (error) return toast.error("Erro", { description: error.message });
    setTitulo("");
    load();
  }

  async function toggle(s: Support) {
    const { error } = await db
      .from("project_support")
      .update({ resolvido_em: s.resolvido_em ? null : new Date().toISOString() })
      .eq("id", s.id);
    if (error) return toast.error("Erro", { description: error.message });
    load();
  }

  const abertos = items?.filter((s) => !s.resolvido_em).length ?? 0;

  return (
    <Card className="rounded-xl border-border bg-card/50">
      <CardContent className="space-y-3 p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Pedidos do cliente</h2>
          <span className="text-xs text-muted-foreground">
            {abertos} {abertos === 1 ? "aberto" : "abertos"}
          </span>
        </div>
        {canEdit && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <Input
              className="h-12"
              placeholder="O que o cliente pediu?"
              aria-label="Novo pedido do cliente"
              value={titulo}
              maxLength={300}
              onChange={(e) => setTitulo(e.target.value)}
            />
            <Button type="submit" className="h-12" disabled={saving || !titulo.trim()}>
              Adicionar
            </Button>
          </form>
        )}
        {items === null ? (
          <div className="flex justify-center py-6 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nenhum pedido ainda.</p>
        ) : (
          items.map((s) => (
            <div key={s.id} className="flex min-h-14 items-center gap-3 border-t border-border py-2">
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm font-medium", s.resolvido_em && "text-muted-foreground line-through")}>
                  {s.titulo}
                </p>
                <p className="text-xs text-muted-foreground">
                  Pedido em {new Date(s.created_at).toLocaleDateString("pt-BR")}
                </p>
              </div>
              {canEdit && (
                <Button
                  variant={s.resolvido_em ? "outline" : "default"}
                  className="h-11"
                  onClick={() => toggle(s)}
                >
                  {s.resolvido_em ? (
                    <>
                      <Check className="size-4" /> Feito
                    </>
                  ) : (
                    "Resolvi"
                  )}
                </Button>
              )}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------- Editar etapa ------------------------- */

export type StepEditable = {
  id: string;
  titulo: string;
  prazo?: string | null;
  responsavel_id?: string | null;
};

export function StepEditDialog({
  step,
  people,
  onClose,
  onSaved,
}: {
  step: StepEditable | null;
  people: { id: string; nome: string | null; email: string | null }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [titulo, setTitulo] = useState("");
  const [prazo, setPrazo] = useState("");
  const [resp, setResp] = useState("none");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!step) return;
    setTitulo(step.titulo);
    setPrazo(step.prazo ?? "");
    setResp(step.responsavel_id ?? "none");
  }, [step]);

  async function save() {
    if (!step || !titulo.trim()) return;
    setSaving(true);
    const { error } = await db
      .from("project_steps")
      .update({ titulo: titulo.trim(), prazo: prazo || null, responsavel_id: resp === "none" ? null : resp })
      .eq("id", step.id);
    setSaving(false);
    if (error) return toast.error("Erro ao salvar", { description: error.message });
    onSaved();
  }

  return (
    <Dialog open={!!step} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar etapa</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="step-titulo">Nome da etapa</Label>
            <Input id="step-titulo" className="h-12" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="step-prazo">Prazo</Label>
              <Input id="step-prazo" type="date" className="h-12" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Responsável</Label>
              <Select value={resp} onValueChange={setResp}>
                <SelectTrigger className="h-12">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Ninguém</SelectItem>
                  {people.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nome ?? p.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button className="h-12 w-full sm:w-auto" onClick={save} disabled={saving || !titulo.trim()}>
            {saving && <Loader2 className="size-4 animate-spin" />} Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
