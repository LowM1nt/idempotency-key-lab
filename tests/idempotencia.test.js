import { test } from "node:test";
import assert from "node:assert/strict";
import { criarGuardaIdempotencia, jsonEstavel, ConflitoIdempotencia } from "../src/idempotencia.js";

test("primeira chamada executa e devolve a resposta", async () => {
  const guarda = criarGuardaIdempotencia();
  let vezes = 0;
  const r = await guarda.executar({ chave: "k1", corpo: { valor: 50 } }, async () => {
    vezes += 1;
    return { pedido: 101 };
  });
  assert.equal(vezes, 1);
  assert.equal(r.repetida, false);
  assert.deepEqual(r.resposta, { pedido: 101 });
});

test("nova tentativa com mesma chave e mesmo corpo repete sem executar", async () => {
  const guarda = criarGuardaIdempotencia();
  let vezes = 0;
  const executor = async () => ({ pedido: ++vezes });
  const primeira = await guarda.executar({ chave: "k1", corpo: { valor: 50 } }, executor);
  const segunda = await guarda.executar({ chave: "k1", corpo: { valor: 50 } }, executor);
  assert.equal(vezes, 1);
  assert.equal(segunda.repetida, true);
  assert.deepEqual(segunda.resposta, primeira.resposta);
});

test("ordem das chaves do corpo não muda a impressão digital", async () => {
  assert.equal(jsonEstavel({ a: 1, b: { c: 2, d: 3 } }), jsonEstavel({ b: { d: 3, c: 2 }, a: 1 }));
  const guarda = criarGuardaIdempotencia();
  await guarda.executar({ chave: "k1", corpo: { a: 1, b: 2 } }, async () => "ok");
  const r = await guarda.executar({ chave: "k1", corpo: { b: 2, a: 1 } }, async () => "outro");
  assert.equal(r.repetida, true);
  assert.equal(r.resposta, "ok");
});

test("mesma chave com corpo diferente gera conflito 409", async () => {
  const guarda = criarGuardaIdempotencia();
  await guarda.executar({ chave: "k1", corpo: { valor: 50 } }, async () => "ok");
  await assert.rejects(
    guarda.executar({ chave: "k1", corpo: { valor: 80 } }, async () => "nunca"),
    (erro) => erro instanceof ConflitoIdempotencia && erro.status === 409 && erro.codigo === "corpo_diferente",
  );
});

test("chamada concorrente com a mesma chave recebe conflito em andamento", async () => {
  const guarda = criarGuardaIdempotencia();
  let liberar;
  const lenta = guarda.executar({ chave: "k1", corpo: {} }, () => new Promise((res) => { liberar = res; }));
  await assert.rejects(
    guarda.executar({ chave: "k1", corpo: {} }, async () => "nunca"),
    (erro) => erro.codigo === "em_andamento",
  );
  liberar("pronto");
  const r = await lenta;
  assert.equal(r.resposta, "pronto");
});

test("falha do executor libera a chave para nova tentativa", async () => {
  const guarda = criarGuardaIdempotencia();
  await assert.rejects(
    guarda.executar({ chave: "k1", corpo: {} }, async () => { throw new Error("banco fora"); }),
    /banco fora/,
  );
  const r = await guarda.executar({ chave: "k1", corpo: {} }, async () => "recuperou");
  assert.equal(r.repetida, false);
  assert.equal(r.resposta, "recuperou");
});

test("registro expirado permite executar de novo com a mesma chave", async () => {
  let tempo = 1000;
  const guarda = criarGuardaIdempotencia({ prazoMs: 5000, agora: () => tempo });
  let vezes = 0;
  const executor = async () => ++vezes;
  await guarda.executar({ chave: "k1", corpo: {} }, executor);
  tempo += 5001;
  const r = await guarda.executar({ chave: "k1", corpo: {} }, executor);
  assert.equal(r.repetida, false);
  assert.equal(r.resposta, 2);
});

test("clientes diferentes podem usar a mesma chave", async () => {
  const guarda = criarGuardaIdempotencia();
  const a = await guarda.executar({ cliente: "loja-a", chave: "k1", corpo: { valor: 10 } }, async () => "A");
  const b = await guarda.executar({ cliente: "loja-b", chave: "k1", corpo: { valor: 99 } }, async () => "B");
  assert.equal(a.resposta, "A");
  assert.equal(b.resposta, "B");
  assert.equal(b.repetida, false);
});

test("chave ausente é recusada", async () => {
  const guarda = criarGuardaIdempotencia();
  await assert.rejects(guarda.executar({ corpo: {} }, async () => "ok"), /obrigatória/);
});

test("estatísticas contam executadas, repetidas e conflitos", async () => {
  const guarda = criarGuardaIdempotencia();
  await guarda.executar({ chave: "k1", corpo: { v: 1 } }, async () => "ok");
  await guarda.executar({ chave: "k1", corpo: { v: 1 } }, async () => "ok");
  await assert.rejects(guarda.executar({ chave: "k1", corpo: { v: 2 } }, async () => "ok"));
  const s = guarda.estatisticas();
  assert.equal(s.executadas, 1);
  assert.equal(s.repetidas, 1);
  assert.equal(s.conflitos, 1);
  assert.equal(s.registrosAtivos, 1);
});

test("prazo inválido é recusado na criação", () => {
  assert.throws(() => criarGuardaIdempotencia({ prazoMs: 0 }), /positivo/);
});

test("corpo ausente e corpo nulo contam como o mesmo corpo", async () => {
  const guarda = criarGuardaIdempotencia();
  await guarda.executar({ chave: "k1" }, async () => "ok");
  const r = await guarda.executar({ chave: "k1", corpo: null }, async () => "outro");
  assert.equal(r.repetida, true);
});
