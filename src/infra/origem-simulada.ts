import type { Item, Origem } from '../aplicacao/portas.ts'

/** Conta fictícia e sempre igual, para demonstrar sem credencial nem dado real. */
export class OrigemSimulada implements Origem {
  readonly #quantidade: number
  constructor(quantidade = 50) { this.#quantidade = quantidade }

  async *itens(conta: string): AsyncGenerator<Item> {
    for (let i = 1; i <= this.#quantidade; i++) {
      yield {
        nome: `mensagens/${String(i).padStart(4, '0')}.txt`,
        conteudo: Buffer.from(`Para: ${conta}\nAssunto: Mensagem fictícia ${i}\n\n${'Texto de exemplo. '.repeat(i * 20)}`),
      }
    }
  }
}
