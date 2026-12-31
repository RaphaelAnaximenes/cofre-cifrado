# Cofre cifrado

Guarda os dados de uma conta em um pacote cifrado, enviando enquanto lê, e registra tudo em uma auditoria que denuncia alterações.

**[Tente alterar a auditoria no navegador](https://raphaelanaximenes.github.io/#cofre)**

É um exemplo de estudo, com dados fictícios. Não há credencial, conta real nem integração com serviço externo.

## O problema

Um backup grande não cabe na memória, a conexão cai no meio e alguém pode mexer no histórico depois. O projeto trata os três casos.

| Problema | Solução | Onde |
|---|---|---|
| Pacote maior que a memória | Leitura, cifra e envio em fluxo, item por item | [`src/aplicacao/cofre.ts`](src/aplicacao/cofre.ts) |
| Conexão instável | Partes numeradas; só a que falhou é reenviada, com espera crescente | [`src/aplicacao/envio.ts`](src/aplicacao/envio.ts) |
| Pacote alterado ou cortado | AES-256-GCM em blocos, com ordem e fim autenticados | [`src/pacote/cifra.ts`](src/pacote/cifra.ts) |
| Histórico alterado | Cada registro guarda o hash do anterior, e o banco recusa alteração e exclusão | [`src/dominio/auditoria.ts`](src/dominio/auditoria.ts) |
| Exclusão por engano | Carência de 7 dias e bloqueio com motivo | [`src/dominio/retencao.ts`](src/dominio/retencao.ts) |

## Como rodar

Precisa do Node.js 24 ou mais novo. Não há dependência de produção.

```bash
npm install
npm run demo
npm test
npm run tipos
```

## Arquitetura

```
src/
├─ dominio/     regras puras: auditoria e retenção
├─ pacote/      formato e cifra do arquivo
├─ aplicacao/   casos de uso e portas (interfaces)
├─ infra/       adaptadores: SQLite, disco, memória e origem simulada
└─ cli.ts       demonstração
```

Os casos de uso só conhecem as portas. O repositório em memória e o SQLite passam pelo [mesmo contrato de testes](testes/repositorio.contrato.test.ts), então o teste rápido continua representando o banco de verdade.

## Limites

- O hash encadeado detecta alteração no meio do histórico. Quem controla o arquivo do banco ainda pode apagar os últimos registros ou refazer a cadeia inteira. Para impedir isso, o último hash precisa ficar guardado em outro lugar.
- Cada item é lido inteiro. O fluxo é entre itens, não dentro de um item gigante.
- A cifra usa primitivas do Node, mas o formato é próprio e não passou por auditoria externa. Para uso real, prefira um formato conhecido, como o [age](https://age-encryption.org).

Desenvolvido com apoio de IA (Claude Code).
