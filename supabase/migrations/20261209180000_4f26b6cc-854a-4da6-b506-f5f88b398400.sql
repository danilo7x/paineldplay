-- NFS-e pelo Corvo: CPF/CNPJ do cliente (tomador) e registro de cada nota emitida pelo CRM.

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS documento text CHECK (documento IS NULL OR documento ~ '^([0-9]{11}|[0-9]{14})$');

CREATE TABLE public.nfse (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid REFERENCES public.sales(id) ON DELETE SET NULL,
  client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL,
  corvo_id text UNIQUE,
  ambiente text NOT NULL DEFAULT 'teste' CHECK (ambiente IN ('teste','producao')),
  status text NOT NULL DEFAULT 'queued',
  numero text,
  valor numeric(12,2) NOT NULL CHECK (valor > 0),
  competencia date NOT NULL,
  descricao text NOT NULL CHECK (length(descricao) BETWEEN 1 AND 2000),
  tomador_nome text,
  tomador_documento text,
  erro text,
  emitida_em timestamptz,
  cancelada_em timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX nfse_sale_idx ON public.nfse(sale_id);
CREATE INDEX nfse_client_idx ON public.nfse(client_id);
CREATE INDEX nfse_created_idx ON public.nfse(created_at DESC);
CREATE TRIGGER trg_nfse_updated_at BEFORE UPDATE ON public.nfse
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
ALTER TABLE public.nfse ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.nfse TO authenticated;
-- Sócios e contadora: emitem, cancelam e veem. Ninguém apaga (nota fiscal é registro).
CREATE POLICY "nfse_select" ON public.nfse FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'contador'));
CREATE POLICY "nfse_insert" ON public.nfse FOR INSERT TO authenticated
  WITH CHECK ((public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'contador')) AND created_by = auth.uid());
CREATE POLICY "nfse_update" ON public.nfse FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'contador'))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'contador'));
