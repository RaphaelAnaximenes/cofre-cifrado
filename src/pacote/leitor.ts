/** Lê quantidades exatas de bytes de um fluxo dividido em pedaços de qualquer tamanho. */
export class Leitor {
  readonly #fonte: AsyncIterator<Buffer>
  #sobra: Buffer = Buffer.alloc(0)

  constructor(fluxo: AsyncIterable<Buffer>) {
    this.#fonte = fluxo[Symbol.asyncIterator]()
  }

  /** Devolve undefined só quando o fluxo acaba exatamente antes do pedido. */
  async exatos(n: number): Promise<Buffer | undefined> {
    const partes = [this.#sobra]
    let tenho = this.#sobra.length
    while (tenho < n) {
      const { value, done } = await this.#fonte.next()
      if (done) {
        if (tenho === 0) return undefined
        throw new Error('Pacote cortado')
      }
      partes.push(value)
      tenho += value.length
    }
    const junto = Buffer.concat(partes)
    this.#sobra = junto.subarray(n)
    return junto.subarray(0, n)
  }
}
