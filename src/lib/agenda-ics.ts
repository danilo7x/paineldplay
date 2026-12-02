/** Compromisso para virar arquivo .ics (Calendário do iPhone, Google Agenda, Outlook). */
export type EventoAgenda = {
  titulo: string;
  /** Com horário: ISO (ex.: partner_events.inicio). */
  inicio?: string;
  fim?: string | null;
  /** Dia inteiro: "AAAA-MM-DD" (ex.: lembrete de lead, prazo de tarefa). */
  dia?: string;
  local?: string | null;
  descricao?: string | null;
};

const escapar = (t: string) =>
  t.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const emUtc = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
const semTraco = (dia: string) => dia.replace(/-/g, "");
function diaSeguinte(dia: string) {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

// shortcut: linhas longas não são dobradas em 75 bytes (RFC 5545); iPhone e Google aceitam, dobrar se algum app recusar.
export function montarIcs(e: EventoAgenda, uid: string, agora = new Date()): string {
  const quando = e.dia
    ? [`DTSTART;VALUE=DATE:${semTraco(e.dia)}`, `DTEND;VALUE=DATE:${diaSeguinte(e.dia)}`]
    : [
        `DTSTART:${emUtc(e.inicio!)}`,
        `DTEND:${emUtc(e.fim ?? new Date(new Date(e.inicio!).getTime() + 60 * 60_000).toISOString())}`,
      ];
  // Dia inteiro avisa às 9h do dia; com horário, 15 minutos antes.
  const aviso = e.dia ? "PT9H" : "-PT15M";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//DPlay Solutions//CRM//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}@dplay`,
    `DTSTAMP:${emUtc(agora.toISOString())}`,
    ...quando,
    `SUMMARY:${escapar(e.titulo)}`,
    e.local ? `LOCATION:${escapar(e.local)}` : null,
    e.descricao ? `DESCRIPTION:${escapar(e.descricao)}` : null,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapar(e.titulo)}`,
    `TRIGGER:${aviso}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .filter((l) => l !== null)
    .join("\r\n");
}
