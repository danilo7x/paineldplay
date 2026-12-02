import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/integrations/supabase/types";
import { montarIcs } from "@/lib/agenda-ics";

// Recebe o compromisso por POST de formulário (nada de dado de cliente na URL) e devolve o .ics.
// O iPhone abre a tela "Adicionar ao Calendário"; o aviso do próprio Calendário faz o papel de lembrete.
const Entrada = z
  .object({
    token: z.string().min(20),
    titulo: z.string().trim().min(1).max(200),
    inicio: z.string().datetime({ offset: true }).optional(),
    fim: z.string().datetime({ offset: true }).optional(),
    dia: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    local: z.string().max(300).optional(),
    descricao: z.string().max(2000).optional(),
  })
  .refine((v) => v.inicio || v.dia, "Informe a data");

export const Route = createFileRoute("/api/agenda")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const form = Object.fromEntries(
          [...(await request.formData()).entries()].filter(
            ([, v]) => typeof v === "string" && v !== "",
          ),
        );
        const parsed = Entrada.safeParse(form);
        if (!parsed.success) return new Response("Dados inválidos", { status: 400 });
        const { token, ...evento } = parsed.data;

        const SUPABASE_URL = process.env.SUPABASE_URL;
        const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
          return new Response("Supabase env missing", { status: 500 });
        }
        const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
          auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
        });
        const { data: claims, error } = await supabase.auth.getClaims(token);
        if (error || !claims?.claims?.sub)
          return new Response("Faça login de novo", { status: 401 });

        return new Response(montarIcs(evento, crypto.randomUUID()), {
          headers: {
            "content-type": "text/calendar; charset=utf-8",
            "content-disposition": 'inline; filename="compromisso.ics"',
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
