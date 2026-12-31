export type Pacote = {
  readonly id: string
  readonly conta: string
  readonly criadoEm: Date
  readonly bytes: number
  readonly itens: number
  /** Motivo do bloqueio, quando o pacote precisa ser preservado. */
  readonly bloqueio?: string
}

export const CARENCIA_DIAS = 7
const DIA = 86_400_000

export type Decisao = { permitido: true } | { permitido: false; motivo: string }

/** O bloqueio vale mais que o prazo: um pacote bloqueado nunca é apagado. */
export function podeApagar(p: Pacote, agora: Date): Decisao {
  if (p.bloqueio) return { permitido: false, motivo: `Bloqueado: ${p.bloqueio}` }
  const faltam = Math.ceil((p.criadoEm.getTime() + CARENCIA_DIAS * DIA - agora.getTime()) / DIA)
  return faltam > 0 ? { permitido: false, motivo: `Em carência por mais ${faltam} dia(s)` } : { permitido: true }
}
