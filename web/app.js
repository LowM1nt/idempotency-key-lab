// Mesma lógica de src/idempotencia.js, adaptada para a demonstração no navegador.
const registros = new Map();
let pedidosCriados = 0;
let executadas = 0;
let repetidas = 0;
let conflitos = 0;

const campoChave = document.getElementById("chave");
const campoValor = document.getElementById("valor");
const log = document.getElementById("log");
const resumo = document.getElementById("resumo");

function linha(classe, texto) {
  const div = document.createElement("div");
  div.className = "linha-log " + classe;
  const ponto = document.createElement("span");
  ponto.className = "ponto";
  div.appendChild(ponto);
  div.appendChild(document.createTextNode(texto));
  log.prepend(div);
}

function atualizarResumo() {
  resumo.innerHTML =
    "Pedidos criados de verdade: <strong>" + pedidosCriados + "</strong>. " +
    "Respostas repetidas sem executar: <strong>" + repetidas + "</strong>. " +
    "Conflitos recusados: <strong>" + conflitos + "</strong>.";
}

document.getElementById("enviar").addEventListener("click", () => {
  const chave = campoChave.value.trim();
  const valor = Number(campoValor.value);
  if (!chave) {
    linha("bloqueada", "Informe uma chave de idempotência antes de enviar.");
    return;
  }
  const existente = registros.get(chave);
  if (existente && existente.valor !== valor) {
    conflitos += 1;
    linha("bloqueada", "Conflito 409: a chave " + chave + " já foi usada com o valor de R$ " + existente.valor + ". Nada foi executado.");
  } else if (existente) {
    repetidas += 1;
    linha("ok", "Resposta repetida: pedido " + existente.pedido + " devolvido da gravação, sem criar pedido novo.");
  } else {
    pedidosCriados += 1;
    executadas += 1;
    const pedido = 1000 + pedidosCriados;
    registros.set(chave, { valor, pedido });
    linha("ok", "Pedido " + pedido + " criado com a chave " + chave + " e gravado para novas tentativas.");
  }
  atualizarResumo();
});

document.getElementById("nova-chave").addEventListener("click", () => {
  campoChave.value = "compra-" + Math.floor(100 + Math.random() * 900);
  campoChave.focus();
});

atualizarResumo();
