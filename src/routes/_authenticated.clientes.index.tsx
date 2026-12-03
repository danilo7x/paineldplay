import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useAbrirNovo } from "@/hooks/use-abrir-novo";
import { lerTudo } from "@/lib/ler-tudo";
import { ChevronRight, Contact, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/clientes/")({
  component: ClientesPage,
});

type Client = {
  id: string;
  nome: string;
  email: string | null;
  contato: string | null;
  observacoes: string | null;
  created_by: string | null;
  created_at: string;
};

type SaleRow = { client_id: string | null; valor: number; status: string };

const brl = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);

function ClientesPage() {
  const { user, isFinance } = Route.useRouteContext();
  const [clients, setClients] = useState<Client[]>([]);
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [projectCounts, setProjectCounts] = useState<Map<string, number>>(new Map());
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [busca, setBusca] = useState("");
  useAbrirNovo(() => setOpen(true));

  async function fetchAll() {
    setLoading(true);
    const [cRes, sRes, pRes] = await Promise.all([
      supabase.from("clients").select("*").order("nome"),
      lerTudo<SaleRow>((de, ate) => supabase.from("sales").select("id, client_id, valor, status").order("id").range(de, ate)).then(
        (data) => ({ data }),
        () => ({ data: [] as SaleRow[] }),
      ),
      lerTudo<{ id: string; client_id: string | null }>((de, ate) =>
        supabase.from("projects").select("id, client_id").order("id").range(de, ate),
      ).then(
        (data) => ({ data }),
        () => ({ data: [] as { id: string; client_id: string | null }[] }),
      ),
    ]);
    if (cRes.error) toast.error("Erro ao carregar", { description: cRes.error.message });
    setClients((cRes.data ?? []) as Client[]);
    setSales((sRes.data ?? []) as SaleRow[]);
    const pc = new Map<string, number>();
    (pRes.data ?? []).forEach((p: { client_id: string | null }) => {
      if (!p.client_id) return;
      pc.set(p.client_id, (pc.get(p.client_id) ?? 0) + 1);
    });
    setProjectCounts(pc);
    setLoading(false);
  }

  useEffect(() => {
    fetchAll();
  }, []);

  const ltv = useMemo(() => {
    const m = new Map<string, { total: number; count: number }>();
    sales.forEach((s) => {
      if (!s.client_id || s.status === "cancelado") return;
      const cur = m.get(s.client_id) ?? { total: 0, count: 0 };
      cur.total += Number(s.valor);
      cur.count += 1;
      m.set(s.client_id, cur);
    });
    return m;
  }, [sales]);

  const filtered = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      [c.nome, c.email, c.contato].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [clients, busca]);

  async function remove(c: Client) {
    if (!isFinance) return toast.error("Somente admin/contadora podem excluir clientes.");
    if (!confirm(`Excluir cliente "${c.nome}"? Projetos e vendas ficarão sem cliente vinculado.`)) return;
    const { error } = await supabase.from("clients").delete().eq("id", c.id);
    if (error) return toast.error("Erro ao excluir", { description: error.message });
    toast.success("Cliente removido");
    fetchAll();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Clientes</h1>
          <p className="mt-1 text-sm text-muted-foreground">{clients.length} cadastrados</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="h-11 gap-2">
              <Plus className="size-4" /> Novo cliente
            </Button>
          </DialogTrigger>
          <ClientDialog
            userId={user.id}
            onSaved={() => {
              setOpen(false);
              fetchAll();
            }}
          />
        </Dialog>
      </header>

      <label className="flex h-14 items-center gap-3 rounded-2xl border border-border bg-card px-4 text-muted-foreground">
        <Search className="size-5 shrink-0" />
        <input
          type="search"
          aria-label="Buscar cliente"
          placeholder="Buscar por nome, e-mail ou telefone"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>

      {loading ? (
        <div className="flex justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
          <Contact className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {busca ? "Nenhum cliente encontrado." : "Nenhum cliente cadastrado ainda."}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((c) => {
            const stats = ltv.get(c.id);
            const projetos = projectCounts.get(c.id) ?? 0;
            const resumo = [
              `${projetos} ${projetos === 1 ? "projeto" : "projetos"}`,
              isFinance && stats ? `${brl(stats.total)} no total` : null,
              !isFinance && c.contato ? c.contato : null,
            ].filter(Boolean);
            return (
              <div key={c.id} className="relative flex items-center gap-3 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40">
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-muted text-base font-extrabold text-primary">
                  {c.nome.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    to="/clientes/$id"
                    params={{ id: c.id }}
                    className="line-clamp-2 block break-words text-base font-bold leading-snug after:absolute after:inset-0"
                  >
                    {c.nome}
                  </Link>
                  <p className="truncate text-sm text-muted-foreground">{resumo.join(" · ")}</p>
                </div>
                <div className="relative z-10 flex items-center">
                  <Button variant="ghost" size="icon" className="size-10" aria-label={`Editar ${c.nome}`} onClick={() => setEditing(c)}>
                    <Pencil className="size-4" />
                  </Button>
                  {isFinance && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="hidden size-10 text-rose-300 hover:text-rose-200 sm:inline-flex"
                      aria-label={`Excluir ${c.nome}`}
                      onClick={() => remove(c)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        {editing && (
          <ClientDialog
            userId={user.id}
            client={editing}
            onSaved={() => {
              setEditing(null);
              fetchAll();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function ClientDialog({
  userId,
  client,
  onSaved,
}: {
  userId: string;
  client?: Client;
  onSaved: () => void;
}) {
  const [nome, setNome] = useState(client?.nome ?? "");
  const [email, setEmail] = useState(client?.email ?? "");
  const [contato, setContato] = useState(client?.contato ?? "");
  const [observacoes, setObservacoes] = useState(client?.observacoes ?? "");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      nome: nome.trim(),
      email: email.trim() || null,
      contato: contato.trim() || null,
      observacoes: observacoes.trim() || null,
    };
    const res = client
      ? await supabase.from("clients").update(payload).eq("id", client.id)
      : await supabase.from("clients").insert({ ...payload, created_by: userId });
    setSaving(false);
    if (res.error) return toast.error("Não foi possível salvar", { description: res.error.message });
    toast.success(client ? "Cliente atualizado" : "Cliente cadastrado");
    onSaved();
  }

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>{client ? "Editar cliente" : "Novo cliente"}</DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="c-nome">Nome</Label>
          <Input id="c-nome" value={nome} onChange={(e) => setNome(e.target.value)} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="c-email">E-mail</Label>
            <Input
              id="c-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="c-contato">Contato</Label>
            <Input
              id="c-contato"
              value={contato}
              onChange={(e) => setContato(e.target.value)}
              placeholder="WhatsApp, telefone…"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="c-obs">Observações</Label>
          <Textarea
            id="c-obs"
            rows={3}
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button type="submit" disabled={saving} className="w-full gap-2">
            {saving && <Loader2 className="size-4 animate-spin" />}
            {client ? "Salvar alterações" : "Cadastrar cliente"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}