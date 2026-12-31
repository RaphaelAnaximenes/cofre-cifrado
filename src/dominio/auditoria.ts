import { createHash } from 'node:crypto'

export type Registro = {
  readonly acao: string
  readonly alvo: string
  readonly quando: string
}

export type Elo = Registro & { readonly anterior: string; readonly hash: string }

export const INICIO = '0'.repeat(64)

const calcular = (anterior: string, r: Registro) =>
  createHash('sha256').update(JSON.stringify([anterior, r.acao, r.alvo, r.quando])).digest('hex')

/** Cada registro guarda o hash do anterior. Mudar um registro antigo quebra todos os seguintes. */
export function encadear(ultimo: Elo | undefined, r: Registro): Elo {
  const anterior = ultimo?.hash ?? INICIO
  return { acao: r.acao, alvo: r.alvo, quando: r.quando, anterior, hash: calcular(anterior, r) }
}

/** Devolve a posição do primeiro registro adulterado, ou -1 se a cadeia está íntegra. */
export function primeiroAdulterado(cadeia: readonly Elo[]): number {
  let anterior = INICIO
  for (const [i, elo] of cadeia.entries()) {
    if (elo.anterior !== anterior || elo.hash !== calcular(anterior, elo)) return i
    anterior = elo.hash
  }
  return -1
}
