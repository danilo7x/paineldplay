import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const src = ts.transpileModule(readFileSync(new URL("../src/features/nfse/corvo.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const m = await import("data:text/javascript," + encodeURIComponent(src));

const base = {
  saleId: "s1",
  cnpjEmissor: "11.222.333/0001-81",
  valor: 350,
  competencia: "2026-12-01",
  hoje: "2026-12-09",
  descricao: "Mensalidade de dezembro: manutenção do sistema",
  tomador: { nome: "Decore Piscinas", documento: "11.222.333/0001-81", email: "a@b.com" },
};

test("valida CPF e CNPJ", () => {
  assert.equal(m.documentoValido("529.982.247-25"), true);
  assert.equal(m.documentoValido("529.982.247-24"), false);
  assert.equal(m.documentoValido("11222333000181"), true);
  assert.equal(m.documentoValido("11222333000180"), false);
  assert.equal(m.documentoValido("111.111.111-11"), false);
  assert.equal(m.documentoValido("123"), false);
});

test("monta o pedido com dígitos limpos e e-mail", () => {
  const p = m.montarPedido(base);
  assert.equal(p.companyTaxId, "11222333000181");
  assert.equal(p.customer.taxId, "11222333000181");
  assert.equal(p.amount, 350);
  assert.equal(p.competenceDate, "2026-12-01");
  assert.equal(p.email, true);
  assert.equal(p.externalId, "s1");
});

test("competência futura vira hoje", () => {
  assert.equal(m.montarPedido({ ...base, competencia: "2026-12-20" }).competenceDate, "2026-12-09");
});

test("recusa documento inválido e valor zero", () => {
  assert.throws(() => m.montarPedido({ ...base, tomador: { ...base.tomador, documento: "123" } }), /CPF ou CNPJ/);
  assert.throws(() => m.montarPedido({ ...base, valor: 0 }), /maior que zero/);
});
