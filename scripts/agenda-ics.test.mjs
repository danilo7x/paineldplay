// node --experimental-strip-types --test scripts/agenda-ics.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarIcs } from "../src/lib/agenda-ics.ts";

const agora = new Date("2026-12-02T12:00:00Z");

test("compromisso com horário: UTC, 1h de duração padrão e aviso 15 min antes", () => {
  const ics = montarIcs(
    { titulo: "Reunião, Bianca; proposta", inicio: "2026-12-03T17:30:00+00:00" },
    "x",
    agora,
  );
  assert.match(ics, /DTSTART:20261203T173000Z\r\n/);
  assert.match(ics, /DTEND:20261203T183000Z\r\n/);
  assert.match(ics, /SUMMARY:Reunião\\, Bianca\\; proposta\r\n/);
  assert.match(ics, /TRIGGER:-PT15M/);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
});

test("lembrete de dia inteiro: termina no dia seguinte (virada de mês) e avisa às 9h", () => {
  const ics = montarIcs(
    { titulo: "Mandar mensagem", dia: "2026-12-31", descricao: "linha 1\nlinha 2" },
    "x",
    agora,
  );
  assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\n/);
  assert.match(ics, /DTEND;VALUE=DATE:20270101\r\n/);
  assert.match(ics, /TRIGGER:PT9H/);
  assert.match(ics, /DESCRIPTION:linha 1\\nlinha 2\r\n/);
  assert.doesNotMatch(ics, /LOCATION/);
});
