import { test } from "node:test";
import assert from "node:assert/strict";
import { calcular, comIcms, liquidoDoFixo, precoLiquido } from "./icms.ts";

test("preço líquido = custo × peso ÷ CMV (confere com preco_referencia da tabela)", () => {
  assert.equal(precoLiquido(1.8, 4, 0.35), 20.57);
  assert.equal(precoLiquido(105.11, 0.6, 0.35), 180.19);
});

test("acréscimo de importados (+20%) entra antes do arredondamento; sem acréscimo nada muda", () => {
  assert.equal(precoLiquido(1.8, 4, 0.35, 0.2), 24.69);
  assert.equal(precoLiquido(1.8, 4, 0.35, 0), 20.57);
  assert.equal(comIcms(precoLiquido(1.8, 4, 0.35, 0.2), 4), 25.72);
});

test("dentro do PR: alíquota interna cheia, inclusive importado", () => {
  assert.equal(calcular({ uf: "PR", contribuinte: true, destinacao: "uso" }, false).aliqFixDoor, 19.5);
  assert.equal(calcular({ uf: "PR", contribuinte: true, destinacao: "uso" }, true).aliqFixDoor, 19.5);
});

test("fora do PR, contribuinte: interestadual 12% (Sul/Sudeste exceto ES) ou 7%", () => {
  assert.equal(calcular({ uf: "SP", contribuinte: true, destinacao: "ativo" }, false).aliqFixDoor, 12);
  assert.equal(calcular({ uf: "BA", contribuinte: true, destinacao: "uso" }, false).aliqFixDoor, 7);
  assert.equal(calcular({ uf: "ES", contribuinte: true, destinacao: "uso" }, false).aliqFixDoor, 7);
});

test("importado fora do PR: 4%", () => {
  const c = calcular({ uf: "SP", contribuinte: true, destinacao: "uso" }, true);
  assert.equal(c.aliqFixDoor, 4);
  assert.equal(c.difalPor, "cliente");
});

test("não contribuinte: FixDoor embute a alíquota interna do destino (DIFAL por conta dela)", () => {
  const c = calcular({ uf: "RJ", contribuinte: false, destinacao: "uso" }, false);
  assert.equal(c.aliqFixDoor, 22);
  assert.equal(c.aliqNF, 12);
  assert.equal(c.difalPor, "fixdoor");
});

test("revenda com IE: só interestadual, sem DIFAL", () => {
  const c = calcular({ uf: "MG", contribuinte: true, destinacao: "revenda" }, false);
  assert.deepEqual(c, { aliqFixDoor: 12, aliqNF: 12, difal: 0, difalPor: null });
});

test("ICMS por dentro", () => {
  assert.equal(comIcms(100, 12), 113.64);
  assert.equal(comIcms(20.57, 19.5), 25.55);
});

import { tituloComNumero } from "./rd.ts";
test("título do card no padrão da equipe", () => {
  assert.equal(tituloComNumero("A.L. BRAZ ALIMENTOS LTDA  ", "fixdoor", "5701"), "A.L. BRAZ ALIMENTOS LTDA | N° 5701 🟧");
  assert.equal(tituloComNumero("SIGMA WOOD LTDA | Nº 5681 🟧", "maxdock", 1923), "SIGMA WOOD LTDA | Nº 5681 🟧 | N° 1923 🟦");
  assert.equal(tituloComNumero("PRECISAO | N°5695 🟧", "fixdoor", "5695"), "PRECISAO | N°5695 🟧");
  assert.equal(tituloComNumero("X | N° 56950 🟧", "fixdoor", "5695"), "X | N° 56950 🟧 | N° 5695 🟧");
});

test("título: zeros à esquerda contam como o mesmo número", () => {
  assert.equal(tituloComNumero("NUTRIPOLLO | N°0510 🟧", "fixdoor", "510"), "NUTRIPOLLO | N°0510 🟧");
});

import { ncmLimpo } from "./tipi.ts";
test("NCM normalizado para 8 dígitos", () => {
  assert.equal(ncmLimpo("8543.70.99.01"), "85437099");
  assert.equal(ncmLimpo("8538.90.10"), "85389010");
});

import { pesoMola } from "./mola.ts";
test("peso da mola confere com a calculadora DOCO", () => {
  assert.equal(pesoMola(95.25, 8.5, 1439), 24.58);
  assert.equal(pesoMola(133, 9, 1295), 32.06);
  assert.equal(pesoMola(152.4, 9, 1117), 31.43);
});

test("preço fixo (já com ICMS): o líquido sai dele pela alíquota e volta ao fixo com o ICMS", () => {
  assert.equal(liquidoDoFixo(950, 12), 836);
  assert.equal(liquidoDoFixo(950, 19.5), 764.75);
  assert.equal(liquidoDoFixo(1890, 4), 1814.4);
  assert.equal(comIcms(liquidoDoFixo(950, 12), 12), 950);
  assert.equal(liquidoDoFixo(950, 100), null);
});
