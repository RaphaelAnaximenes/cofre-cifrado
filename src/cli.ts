import { randomBytes } from 'node:crypto'
import { Cofre } from './aplicacao/cofre.ts'
import { primeiroAdulterado } from './dominio/auditoria.ts'
import { DestinoDisco } from './infra/destinos.ts'
import { OrigemSimulada } from './infra/origem-simulada.ts'
import { RepositorioSqlite } from './infra/repositorios.ts'

const repositorio = new RepositorioSqlite()
const cofre = new Cofre({
  origem: new OrigemSimulada(200),
  destino: new DestinoDisco('saida'),
  repositorio,
  envio: { tamanhoParte: 256 * 1024 },
})
const senha = randomBytes(18).toString('base64url')

const pacote = await cofre.guardar('pessoa@exemplo.test', senha)
console.log(`Guardado: ${pacote.itens} itens, ${(pacote.bytes / 1024).toFixed(0)} KB cifrados`)

let conferidos = 0
for await (const _ of cofre.abrir(pacote.id, senha)) conferidos++
console.log(`Aberto e conferido: ${conferidos} itens`)

await cofre.apagar(pacote.id).catch((e: Error) => console.log(`Apagar agora: negado. ${e.message}`))

const cadeia = repositorio.auditoria()
console.log(`Auditoria: ${cadeia.map((e) => e.acao).join(' > ')} (${primeiroAdulterado(cadeia) === -1 ? 'íntegra' : 'ADULTERADA'})`)
