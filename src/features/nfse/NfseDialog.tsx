import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/features/projects/extra";
import { documentoValido, formatarDocumento, NFSE_STATUS, type NfseStatus } from "./corvo";
import { emitirNfse } from "./server";

const brl = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

type Venda = {
  id: string;
  client_id: string | null;
  cliente_nome: string;
  valor: number;
  data: string;
  competencia: string | null;
  project_id: string | null;
};

/** Confere os dados e emite a NFS-e de uma venda pelo Corvo. */
export function NfseDialog({ saleId, onClose, onDone }: { saleId: string | null; onClose: () => void; onDone?: () => void }) {
  const [venda, setVenda] = useState<Venda | null>(null);
  const [documento, setDocumento] = useState("");
  const [descricao, setDescricao] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!saleId) return;
    setVenda(null);
    (async () => {
      const { data } = await supabase
        .from("sales")
        .select("id, client_id, cliente_nome, valor, data, competencia, project_id")
        .eq("id", saleId)
        .maybeSingle();
      const v = data as Venda | null;
      if (!v) return;
      const [cli, proj] = await Promise.all([
        v.client_id ? db.from("clients").select("documento").eq("id", v.client_id).maybeSingle() : Promise.resolve({ data: null }),
        v.project_id ? supabase.from("projects").select("nome").eq("id", v.project_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      const mes = new Date(`${(v.competencia ?? v.data).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
      const nomeProj = (proj.data as { nome: string } | null)?.nome;
      setDocumento(formatarDocumento((cli.data as { documento: string | null } | null)?.documento ?? ""));
      setDescricao(`Serviços de tecnologia${nomeProj ? `: ${nomeProj}` : ""}, referente a ${mes}.`);
      setVenda(v);
    })();
  }, [saleId]);

  const docOk = documentoValido(documento);

  async function emitir() {
    if (!venda || !docOk) return;
    setEnviando(true);
    try {
      const n = (await emitirNfse({ data: { saleId: venda.id, descricao, documento } })) as { status: NfseStatus; erro: string | null };
      const st = NFSE_STATUS[n.status]?.label ?? n.status;
      if (n.erro) toast.error(`Nota ${st.toLowerCase()}`, { description: n.erro });
      else toast.success(`Nota enviada: ${st.toLowerCase()}`, { description: "Acompanhe em Notas fiscais. A Receita leva alguns segundos." });
      onDone?.();
      onClose();
    } catch (e) {
      toast.error("Não foi possível emitir", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialog open={!!saleId} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Emitir nota fiscal de serviço</DialogTitle>
          <DialogDescription>Confira antes: a nota vai para a Receita e não dá para apagar, só cancelar.</DialogDescription>
        </DialogHeader>
        {!venda ? (
          <div className="flex justify-center py-8 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-muted/40 p-4">
              <p className="text-base font-bold">{venda.cliente_nome}</p>
              <p className="text-sm text-muted-foreground">
                {brl(Number(venda.valor))} · competência{" "}
                {new Date(`${(venda.competencia ?? venda.data).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR")}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nf-doc">CPF ou CNPJ do cliente</Label>
              <Input
                id="nf-doc"
                inputMode="numeric"
                className="h-12 text-base"
                placeholder="00.000.000/0000-00"
                value={documento}
                onChange={(e) => setDocumento(e.target.value)}
                onBlur={() => setDocumento(formatarDocumento(documento))}
                aria-invalid={!!documento && !docOk}
              />
              {documento && !docOk && <p className="text-sm text-rose-300">Documento inválido. Confira os números.</p>}
              <p className="text-xs text-muted-foreground">Fica salvo no cadastro do cliente para as próximas notas.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nf-desc">Descrição do serviço</Label>
              <Textarea id="nf-desc" rows={3} className="text-base" maxLength={2000} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            </div>
          </div>
        )}
        <DialogFooter>
          <Button className="h-12 w-full sm:w-auto" onClick={emitir} disabled={!venda || !docOk || descricao.trim().length < 3 || enviando}>
            {enviando && <Loader2 className="size-4 animate-spin" />} Emitir nota
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
