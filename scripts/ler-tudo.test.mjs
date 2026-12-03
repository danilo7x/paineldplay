import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Compila o helper na hora para testar sem build.
const src = ts.transpileModule(readFileSync(new URL("../src/lib/ler-tudo.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
}).outputText;
const { lerTudo } = await import("data:text/javascript," + encodeURIComponent(src));

test("lê 2500 linhas em blocos de 1000", async () => {
  const linhas = Array.from({ length: 2500 }, (_, i) => i);
  const out = await lerTudo(async (de, ate) => ({ data: linhas.slice(de, ate + 1), error: null }));
  assert.equal(out.length, 2500);
  assert.equal(out[2499], 2499);
});

test("propaga erro", async () => {
  await assert.rejects(lerTudo(async () => ({ data: null, error: new Error("x") })));
});
