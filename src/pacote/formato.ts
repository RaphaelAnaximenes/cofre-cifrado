import type { Item } from '../aplicacao/portas.ts'
import { Leitor } from './leitor.ts'

const LIMITE_NOME = 4096
const u32 = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b }

/** Cada item vira: tamanho do nome, nome, tamanho do conteúdo, conteúdo. */
export async function* empacotar(itens: AsyncIterable<Item>): AsyncGenerator<Buffer> {
  for await (const { nome, conteudo } of itens) {
    const n = Buffer.from(nome, 'utf8')
    if (!n.length || n.length > LIMITE_NOME) throw new Error('Nome de item inválido')
    yield Buffer.concat([u32(n.length), n, u32(conteudo.length)])
    yield conteudo
  }
}

export async function* abrirItens(fluxo: AsyncIterable<Buffer>): AsyncGenerator<Item> {
  const leitor = new Leitor(fluxo)
  const exigir = async (n: number) => {
    const b = await leitor.exatos(n)
    if (!b && n > 0) throw new Error('Pacote cortado')
    return b ?? Buffer.alloc(0)
  }
  for (;;) {
    const cabecalho = await leitor.exatos(4)
    if (!cabecalho) return
    const nome = (await exigir(cabecalho.readUInt32BE())).toString('utf8')
    const conteudo = await exigir((await exigir(4)).readUInt32BE())
    yield { nome, conteudo }
  }
}
