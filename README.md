# Laboratório de Idempotência com Chave de Deduplicação

Projeto pessoal de estudo sobre idempotência em APIs: quando o cliente envia
um POST, a rede cai antes da resposta e ele tenta de novo, o servidor não
pode executar duas vezes. Com uma chave de idempotência, a nova tentativa
devolve a resposta gravada, sem criar um segundo pedido ou uma segunda
cobrança.

Demonstração interativa: https://lowm1nt.github.io/idempotency-key-lab/

## O que está implementado

- Mesma chave e mesmo corpo, já concluído: a resposta gravada é repetida,
  sem executar o trabalho de novo.
- Mesma chave com corpo diferente: conflito 409 (`corpo_diferente`), nada
  é executado.
- Mesma chave ainda em andamento: conflito 409 (`em_andamento`), para o
  cliente esperar e tentar de novo depois.
- Falha do executor libera a chave: nada fica gravado e a nova tentativa
  pode executar de verdade.
- Registros expiram depois do prazo configurado, 24 horas por padrão.
- A chave é isolada por cliente: dois clientes podem usar a mesma chave sem
  interferir um no outro.
- A impressão digital do corpo usa JSON estável, com as chaves ordenadas,
  então `{a: 1, b: 2}` e `{b: 2, a: 1}` contam como o mesmo corpo.
- Estatísticas de executadas, repetidas, conflitos e expiradas.
- Relógio injetável, para testar a expiração sem esperar de verdade.

A lógica fica em `src/idempotencia.js`, sem dependências. A página em `web/`
reproduz o mesmo comportamento no navegador, no padrão visual Releasy do
meu portal pessoal, com destaque em azul céu.

## Como rodar

Requer Node.js 18 ou mais recente. Não há dependências para instalar.

```bash
npm test          # 12 testes com o runner nativo do Node
npm run exemplo   # simula envio, nova tentativa e conflito
```

Para abrir a demonstração localmente, sirva a pasta `web/` com qualquer
servidor estático, por exemplo `npx serve web`.

## O que eu aprendi

A parte difícil da idempotência não é guardar a resposta, e sim decidir o
que fazer em cada combinação: corpo igual repete, corpo diferente conflita,
em andamento pede espera e falha libera. Também ficou claro que a chave
precisa ser isolada por cliente e ter prazo de validade, senão ela vira um
bloqueio eterno para operações legítimas com o mesmo nome. Em um sistema
real, o registro ficaria em um banco com escrita atômica, e não em memória
como neste laboratório.

## Licença

MIT. Veja o arquivo `LICENSE`.
