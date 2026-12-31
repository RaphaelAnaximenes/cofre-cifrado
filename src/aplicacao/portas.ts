import type { Elo, Registro } from '../dominio/auditoria.ts'
import type { Pacote } from '../dominio/retencao.ts'

export type Item = { readonly nome: string; readonly conteudo: Buffer }

/** De onde vêm os dados. Entrega um item por vez, para não carregar a conta inteira na memória. */
export interface Origem {
  itens(conta: string): AsyncIterable<Item>
}

/** Para onde vai o pacote, em partes numeradas. Reenviar a mesma parte precisa ser seguro. */
export interface Destino {
  enviarParte(id: string, numero: number, dados: Buffer): Promise<void>
  concluir(id: string, partes: number): Promise<void>
  descartar(id: string): Promise<void>
  ler(id: string): AsyncIterable<Buffer>
}

export interface Repositorio {
  salvar(p: Pacote): void
  buscar(id: string): Pacote | undefined
  remover(id: string): void
  registrar(r: Registro): Elo
  auditoria(): Elo[]
}

export type Relogio = () => Date
export type Espera = (ms: number) => Promise<void>
