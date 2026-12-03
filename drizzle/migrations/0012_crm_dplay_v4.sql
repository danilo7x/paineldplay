-- CRM DPlay v4: links do projeto, domínios e hospedagem, notas do cliente,
-- pedidos de suporte, prazo e responsável nas etapas, e cliente visível para quem prospectou.

-- 1) Links do projeto
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS github_url text,
  ADD COLUMN IF NOT EXISTS claude_chat_url text,
  ADD COLUMN IF NOT EXISTS lovable_url text,
  ADD COLUMN IF NOT EXISTS site_url text;

-- 2) Prazo e responsável nas etapas
ALTER TABLE public.project_steps
  ADD COLUMN IF NOT EXISTS prazo date,
  ADD COLUMN IF NOT EXISTS responsavel_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- 3) Domínios e hospedagem (vários por projeto)
CREATE TABLE public.project_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  tipo text NOT NULL DEFAULT 'dominio' CHECK (tipo IN ('dominio','hospedagem','sistema','subdominio')),
  nome text NOT NULL CHECK (length(nome) BETWEEN 1 AND 200),
  vence_em date,
  valor numeric(12,2),
  pagador text NOT NULL DEFAULT 'cliente' CHECK (pagador IN ('cliente','dplay')),
  avisar_dias int NOT NULL DEFAULT 15 CHECK (avisar_dias BETWEEN 0 AND 120),
  renovado_em timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX project_domains_project_idx ON public.project_domains(project_id);
CREATE INDEX project_domains_vence_idx ON public.project_domains(vence_em);
CREATE TRIGGER trg_project_domains_updated_at BEFORE UPDATE ON public.project_domains
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
ALTER TABLE public.project_domains ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_domains TO authenticated;
CREATE POLICY "project_domains_select" ON public.project_domains FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.is_project_member(auth.uid(), project_id));
CREATE POLICY "project_domains_admin_all" ON public.project_domains FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 4) Pedidos de suporte do cliente
CREATE TABLE public.project_support (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  titulo text NOT NULL CHECK (length(titulo) BETWEEN 1 AND 300),
  resolvido_em timestamptz,
  autor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX project_support_project_idx ON public.project_support(project_id);
ALTER TABLE public.project_support ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_support TO authenticated;
CREATE POLICY "project_support_select" ON public.project_support FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.is_project_member(auth.uid(), project_id));
CREATE POLICY "project_support_insert" ON public.project_support FOR INSERT TO authenticated
  WITH CHECK ((public.has_role(auth.uid(), 'admin') OR public.is_project_member(auth.uid(), project_id)) AND autor_id = auth.uid());
CREATE POLICY "project_support_update" ON public.project_support FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.is_project_member(auth.uid(), project_id))
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.is_project_member(auth.uid(), project_id));
CREATE POLICY "project_support_delete" ON public.project_support FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR autor_id = auth.uid());

-- 5) Quem pode ver um cliente (sem a contadora, que não tem notas)
CREATE OR REPLACE FUNCTION public.can_see_client(_user_id uuid, _client_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'admin')
    OR EXISTS (SELECT 1 FROM public.projects p JOIN public.project_members pm ON pm.project_id = p.id
               WHERE p.client_id = _client_id AND pm.user_id = _user_id)
    OR EXISTS (SELECT 1 FROM public.partner_leads l
               WHERE l.client_id = _client_id AND l.responsavel_id = _user_id);
$$;
REVOKE EXECUTE ON FUNCTION public.can_see_client(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_see_client(uuid, uuid) TO authenticated;

-- 6) Notas do cliente
CREATE TABLE public.client_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  conteudo text NOT NULL CHECK (length(conteudo) BETWEEN 1 AND 5000),
  autor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX client_notes_client_idx ON public.client_notes(client_id, created_at DESC);
ALTER TABLE public.client_notes ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.client_notes TO authenticated;
CREATE POLICY "client_notes_select" ON public.client_notes FOR SELECT TO authenticated
  USING (public.can_see_client(auth.uid(), client_id));
CREATE POLICY "client_notes_insert" ON public.client_notes FOR INSERT TO authenticated
  WITH CHECK (public.can_see_client(auth.uid(), client_id) AND autor_id = auth.uid());
CREATE POLICY "client_notes_delete" ON public.client_notes FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR autor_id = auth.uid());

-- 7) Quem prospectou o cliente também o vê (Gabriel)
DROP POLICY IF EXISTS "clients_select" ON public.clients;
CREATE POLICY "clients_select" ON public.clients FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'contador')
    OR created_by = auth.uid()
    OR public.can_see_client(auth.uid(), id)
  );
