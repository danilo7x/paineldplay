import { createFileRoute, redirect } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { FileText, Loader2, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { db } from "@/features/projects/extra";
import { emAndamento, formatarDocumento, NFSE_STATUS, type NfseStatus } from "@/features/nfse/corvo";
import { atualizarNfse, cancelarNfse, linkNfse } from "@/features/nfse/server";

export const Route = createFileRoute("/_authenticated/notas-fiscais")({
  beforeLoad: ({ context }) => {
    if (!context.isFinance) throw redirect({ to: "/dashboard" });
  },
  component: NotasFiscaisPage,
});

type Nota = {
  id: string;
  status: NfseStatus;
  numero: string | null;
  valor: number;
  competencia: string;
  descricao: string;
  tomador_nome: string | null;
  tomador_documento: string | null;
  erro: string | null;
  ambiente: "teste" | "producao";
  corvo_id: string | null;
  created_at: string;
};

const brl = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
const TOM = {
  ok: "bg-emerald-500/15 text-emerald-300",
  andamento: "bg-sky-500/15 text-sky-300",
  erro: "bg-rose-500/15 text-rose-300",
  neutro: "bg-muted text-muted-foreground",
};

function NotasFiscaisPage() {
  const [notas, setNotas] = useState<Nota[] | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [cancelando, setCancelando] = useState<Nota | null>(null);

  const carregar = useCallback(async () => {
    // shortcut: mostra as 200 notas mais recentes; paginar quando passar disso.
    const { data, error } = await db.from("nfse").select("*").order("created_at", { ascending: false }).range(0, 199);
    if (error) toast.error("Não foi possível carregar as notas", { description: error.message });
    setNotas((data ?? []) as Nota[]);
    return (data ?? []) as Nota[];
  }, []);

  const atualizar = useCallback(
    async (n: Nota, silencioso = false) => {
      setOcupado(n.id);
      try {
        await atualizarNfse({ data: { id: n.id } });
        await carregar();
      } catch (e) {
        if (!silencioso) toast.error("Não foi possível consultar", { description: e instanceof Error ? e.message : String(e) });
      } finally {
        setOcupado(null);
      }
    },
    [carregar],
  );

  // Ao abrir, consulta o Corvo para as notas que ainda estão a caminho.
  useEffect(() => {
    carregar().then((lista) => {
      for (const n of lista.filter((x) => x.corvo_id && emAndamento(x.status)).slice(0, 10)) void atualizar(n, true);
    });
  }, [carregar, atualizar]);

  async function baixar(n: Nota, formato: "pdf" | "xml") {
    setOcupado(n.id);
    try {
      const url = await linkNfse({ data: { id: n.id, formato } });
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      toast.error("Arquivo indisponível", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header>
        <h1 className="text-3xl font-semibold">Notas fiscais</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          NFS-e emitidas pelo CRM através do Corvo. Para emitir, use o botão "Emitir NFS-e" em cada venda do Faturamento.
        </p>
      </header>

      {notas === null ? (
        <div className="flex justify-center py-16 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : notas.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
          <FileText className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Nenhuma nota emitida pelo CRM ainda.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notas.map((n) => {
            const st = NFSE_STATUS[n.status] ?? { label: n.status, tom: "neutro" as const };
            return (
              <div key={n.id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words text-base font-bold">{n.tomador_nome}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatarDocumento(n.tomador_documento)} · {new Date(`${n.competencia}T12:00:00`).toLocaleDateString("pt-BR")}
                      {n.numero && ` · nº ${n.numero}`}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-base font-bold">{brl(Number(n.valor))}</p>
                    <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", TOM[st.tom])}>{st.label}</span>
                    {n.ambiente === "teste" && <p className="mt-1 text-[11px] font-bold text-amber-300">TESTE, sem valor fiscal</p>}
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{n.descricao}</p>
                {n.erro && <p className="mt-2 rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{n.erro}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {n.status === "authorized" && (
                    <>
                      <Button className="h-11" onClick={() => baixar(n, "pdf")} disabled={ocupado === n.id}>
                        PDF
                      </Button>
                      <Button variant="secondary" className="h-11" onClick={() => baixar(n, "xml")} disabled={ocupado === n.id}>
                        XML
                      </Button>
                      <Button variant="ghost" className="h-11 text-rose-300" onClick={() => setCancelando(n)}>
                        Cancelar nota
                      </Button>
                    </>
                  )}
                  {n.corvo_id && (emAndamento(n.status) || n.status === "manual_review") && (
                    <Button variant="secondary" className="h-11 gap-2" onClick={() => atualizar(n)} disabled={ocupado === n.id}>
                      {ocupado === n.id ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Atualizar status
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CancelarDialog nota={cancelando} onClose={() => setCancelando(null)} onDone={carregar} />
    </div>
  );
}

function CancelarDialog({ nota, onClose, onDone }: { nota: Nota | null; onClose: () => void; onDone: () => void }) {
  const [motivo, setMotivo] = useState<"issue_error" | "service_not_provided" | "other">("issue_error");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function cancelar() {
    if (!nota) return;
    setEnviando(true);
    try {
      await cancelarNfse({ data: { id: nota.id, motivo, justificativa: texto } });
      toast.success("Cancelamento enviado à Receita");
      setTexto("");
      onDone();
      onClose();
    } catch (e) {
      toast.error("Não foi possível cancelar", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialog open={!!nota} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar nota {nota?.numero ? `nº ${nota.numero}` : ""}</DialogTitle>
          <DialogDescription>O cancelamento vai para a Receita e não pode ser desfeito.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Motivo</Label>
            <Select value={motivo} onValueChange={(v) => setMotivo(v as typeof motivo)}>
              <SelectTrigger className="h-12">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="issue_error">Erro na emissão</SelectItem>
                <SelectItem value="service_not_provided">Serviço não prestado</SelectItem>
                <SelectItem value="other">Outro</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nf-just">Justificativa (mínimo 15 letras)</Label>
            <Textarea id="nf-just" rows={3} maxLength={255} value={texto} onChange={(e) => setTexto(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="destructive" className="h-12 w-full sm:w-auto" onClick={cancelar} disabled={enviando || texto.trim().length < 15}>
            {enviando && <Loader2 className="size-4 animate-spin" />} Cancelar nota
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
