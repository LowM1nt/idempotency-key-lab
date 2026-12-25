import { criarGuardaIdempotencia } from "../src/idempotencia.js";

const guarda = criarGuardaIdempotencia();
let pedidosCriados = 0;

async function criarPedido() {
  pedidosCriados += 1;
  return { pedido: 1000 + pedidosCriados, status: "criado" };
}

const corpo = { produto: "teclado", valor: 250 };

// Primeira tentativa: executa.
const primeira = await guarda.executar({ cliente: "loja-a", chave: "compra-42", corpo }, criarPedido);
console.log("primeira:", primeira);

// A rede caiu antes da resposta e o cliente tentou de novo, com a mesma
// chave: a resposta gravada volta e nenhum pedido novo é criado.
const segunda = await guarda.executar({ cliente: "loja-a", chave: "compra-42", corpo }, criarPedido);
console.log("nova tentativa:", segunda);
console.log("pedidos criados de verdade:", pedidosCriados);

// Mesma chave com outro valor: conflito, nada executa.
try {
  await guarda.executar(
    { cliente: "loja-a", chave: "compra-42", corpo: { produto: "teclado", valor: 300 } },
    criarPedido,
  );
} catch (erro) {
  console.log("conflito:", erro.status, erro.codigo, "-", erro.message);
}

console.log("estatísticas:", guarda.estatisticas());
