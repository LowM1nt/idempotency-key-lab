// Laboratório de idempotência com chave de deduplicação.
//
// Problema: o cliente envia um POST, a rede cai antes da resposta e ele
// tenta de novo. Sem proteção, o servidor executa duas vezes (dois pedidos,
// duas cobranças). Com uma chave de idempotência, a segunda tentativa com a
// mesma chave e o mesmo corpo devolve a resposta gravada, sem executar de novo.
//
// Regras implementadas:
// - mesma chave + mesmo corpo, já concluído: repete a resposta gravada;
// - mesma chave + corpo diferente: conflito (409), nada é executado;
// - mesma chave ainda em andamento: conflito temporário (409 em andamento);
// - falha do executor libera a chave, para a nova tentativa poder executar;
// - registros expiram depois do prazo configurado (24 horas por padrão);
// - a chave é isolada por cliente: dois clientes podem usar a mesma chave.
//
// A impressão digital do corpo usa JSON estável (chaves ordenadas), para
// {a:1,b:2} e {b:2,a:1} contarem como o mesmo corpo.

export function jsonEstavel(valor) {
  if (valor === null || typeof valor !== "object") return JSON.stringify(valor);
  if (Array.isArray(valor)) return "[" + valor.map(jsonEstavel).join(",") + "]";
  const chaves = Object.keys(valor).sort();
  return "{" + chaves.map((c) => JSON.stringify(c) + ":" + jsonEstavel(valor[c])).join(",") + "}";
}

export class ConflitoIdempotencia extends Error {
  constructor(mensagem, codigo) {
    super(mensagem);
    this.name = "ConflitoIdempotencia";
    this.status = 409;
    this.codigo = codigo; // "corpo_diferente" ou "em_andamento"
  }
}

export function criarGuardaIdempotencia({ prazoMs = 24 * 60 * 60 * 1000, agora = () => Date.now() } = {}) {
  if (!(prazoMs > 0)) throw new Error("prazoMs precisa ser positivo");
  const registros = new Map(); // "cliente\nchave" -> registro
  const estatisticas = { executadas: 0, repetidas: 0, conflitos: 0, expiradas: 0 };

  function limparExpirados() {
    const limite = agora() - prazoMs;
    for (const [id, registro] of registros) {
      if (registro.estado === "concluida" && registro.concluidaEm <= limite) {
        registros.delete(id);
        estatisticas.expiradas += 1;
      }
    }
  }

  async function executar({ cliente = "padrao", chave, corpo }, executor) {
    if (!chave || typeof chave !== "string") throw new Error("chave de idempotência é obrigatória");
    if (typeof executor !== "function") throw new Error("executor precisa ser uma função");
    limparExpirados();
    const id = cliente + "\n" + chave;
    const impressao = jsonEstavel(corpo ?? null);
    const existente = registros.get(id);

    if (existente) {
      if (existente.impressao !== impressao) {
        estatisticas.conflitos += 1;
        throw new ConflitoIdempotencia(
          "A chave já foi usada com um corpo diferente.",
          "corpo_diferente",
        );
      }
      if (existente.estado === "em_andamento") {
        estatisticas.conflitos += 1;
        throw new ConflitoIdempotencia(
          "Uma requisição com esta chave ainda está em andamento.",
          "em_andamento",
        );
      }
      estatisticas.repetidas += 1;
      return { resposta: existente.resposta, repetida: true };
    }

    const registro = { impressao, estado: "em_andamento", resposta: null, concluidaEm: null };
    registros.set(id, registro);
    try {
      const resposta = await executor();
      registro.estado = "concluida";
      registro.resposta = resposta;
      registro.concluidaEm = agora();
      estatisticas.executadas += 1;
      return { resposta, repetida: false };
    } catch (erro) {
      // Falha não fica gravada: a nova tentativa com a mesma chave executa.
      registros.delete(id);
      throw erro;
    }
  }

  return {
    executar,
    estatisticas: () => ({ ...estatisticas, registrosAtivos: registros.size }),
  };
}
