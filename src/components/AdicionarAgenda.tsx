import { CalendarPlus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { EventoAgenda } from "@/lib/agenda-ics";

/**
 * Manda o compromisso para o Calendário do celular (iPhone, Google) com aviso.
 * Envia por formulário numa aba nova: no web app do iPhone o arquivo abre por cima,
 * com "Adicionar", sem tirar a pessoa do painel.
 */
export function AdicionarAgenda(evento: EventoAgenda) {
  async function enviar() {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return toast.error("Sessão expirada. Entre de novo.");
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/api/agenda";
    form.target = "_blank";
    const campos: Record<string, string | null | undefined> = { token, ...evento };
    for (const [name, value] of Object.entries(campos)) {
      if (!value) continue;
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = value;
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
    form.remove();
  }

  return (
    <Button type="button" variant="secondary" size="sm" onClick={enviar} className="gap-1.5">
      <CalendarPlus className="size-4" /> Adicionar à agenda
    </Button>
  );
}
