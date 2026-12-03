#!/usr/bin/env node
// Procura leituras do Supabase que podem ser cortadas no limite de linhas sem aviso.
// Uso: node scripts/checar-limite-1000.mjs [pasta=src]   (sai com código 1 se achar RISCO)
// Para liberar um caso de propósito, escreva "limite-ok: <motivo>" num comentário na consulta ou na linha anterior.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

// Tabelas que nunca crescem muito (configuração, listas fixas). Ajuste por projeto.
const PEQUENAS = new Set((process.env.TABELAS_PEQUENAS ?? "settings,configuracoes,configuracao,goals,categories,categorias,brands,marcas,site_settings,store_settings,roles,user_roles,organizacoes").split(","));
const SEGURAS = [/\.range\(/, /\.limit\(/, /\.single\(/, /\.maybeSingle\(/, /head:\s*true/, /\.eq\(\s*["'`]id["'`]/, /limite-ok/, /[aA]llRows|lerTudo|lerEmPaginas|byIds/];
const DONO = /\.(eq|in|match)\(\s*["'`]\w*(_id|id|slug|code|sku|email|token|cnpj|cpf)["'`]/;
const ESCRITA = /\.(insert|update|upsert|delete)\(/;

const raiz = process.argv[2] ?? "src";
const arquivos = [];
(function andar(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (n === "node_modules" || n.startsWith(".")) continue;
    if (statSync(p).isDirectory()) andar(p);
    else if (/\.(ts|tsx|js|jsx)$/.test(n) && !/\.(test|spec)\./.test(n) && !/types\.ts$|\.gen\.ts$/.test(n)) arquivos.push(p);
  }
})(raiz);

const achados = [];
const conferir = [];
for (const arq of arquivos) {
  const txt = readFileSync(arq, "utf8");
  const re = /\.from\(\s*["'`]([\w.]+)["'`]\s*(?:as\s+\w+\s*)?\)/g;
  let m;
  while ((m = re.exec(txt))) {
    const tabela = m[1];
    if (PEQUENAS.has(tabela)) continue;
    // trecho da consulta: até o próximo .from( ou ";" fora de parênteses, no máximo 700 caracteres
    let fim = Math.min(txt.length, m.index + 700), prof = 0;
    for (let i = m.index; i < fim; i++) {
      const c = txt[i];
      if (c === "(") prof++;
      else if (c === ")") prof--;
      else if ((c === ";" && prof <= 0) || (i > m.index + 5 && txt.startsWith(".from(", i))) { fim = i; break; }
    }
    // comentário "limite-ok" na linha anterior também vale
    const ini = txt.lastIndexOf("\n", txt.lastIndexOf("\n", m.index - 1) - 1);
    const trecho = txt.slice(Math.max(ini, 0), fim);
    if (!/\.select\(/.test(trecho) || ESCRITA.test(trecho)) continue;
    if (SEGURAS.some((r) => r.test(trecho))) continue;
    const linha = txt.slice(0, m.index).split("\n").length;
    const onde = `${relative(process.cwd(), arq)}:${linha}  tabela "${tabela}"`;
    // Filtro por um dono (ex.: itens de UM pedido) costuma limitar bem: vai para "conferir", sem falhar.
    // Filtro por data, status ou is_demo NÃO limita: um ano de pedidos passa fácil de 1000.
    (DONO.test(trecho) ? conferir : achados).push(onde);
  }
}
if (conferir.length) {
  console.log(`Leituras filtradas por um dono, sem limite: conferir se o dono nunca passa de 1000 (${conferir.length}):`);
  for (const a of conferir) console.log("  " + a);
  console.log("");
}
if (achados.length) {
  console.log(`RISCO: leituras sem limite, cortadas quando a tabela crescer (${achados.length}):`);
  for (const a of achados) console.log("  " + a);
  console.log('\nCorrija com paginação (.range / lerTudo), contagem no banco (count/head) ou, se a tabela nunca cresce, comente "limite-ok: <motivo>".');
  process.exit(1);
}
console.log("Nenhuma leitura sem limite encontrada.");
