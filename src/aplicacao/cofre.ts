import { randomUUID } from 'node:crypto'
import { podeApagar, type Pacote } from '../dominio/retencao.ts'
import { abrirItens, empacotar } from '../pacote/formato.ts'
import { cifrar, decifrar } from '../pacote/cifra.ts'
import { enviarEmPartes, type OpcoesEnvio } from './envio.ts'
import type { Destino, Item, Origem, Relogio, Repositorio } from './portas.ts'

type Dependencias = {
  origem: Origem
  destino: Destino
  repositorio: Repositorio
  relogio?: Relogio
  envio?: OpcoesEnvio
}

export class Cofre {
  readonly #d: Dependencias
  readonly #agora: Relogio

  constructor(d: Dependencias) {
    this.#d = d
    this.#agora = d.relogio ?? (() => new Date())
  }

  /** Lê, cifra e envia ao mesmo tempo. Se algo falhar, o pacote incompleto é descartado. */
  async guardar(conta: string, senha: string): Promise<Pacote> {
    const { origem, destino, repositorio, envio } = this.#d
    const id = randomUUID()
    let itens = 0
    const contados = async function* () {
      for await (const item of origem.itens(conta)) { itens++; yield item }
    }
    try {
      const bytes = await enviarEmPartes(id, cifrar(empacotar(contados()), senha), destino, envio)
      const pacote: Pacote = { id, conta, criadoEm: this.#agora(), bytes, itens }
      repositorio.salvar(pacote)
      this.#registrar('guardar', id)
      return pacote
    } catch (erro) {
      await destino.descartar(id)
      this.#registrar('falha', id)
      throw erro
    }
  }

  /** Abre o pacote em fluxo, sem gravar nada decifrado em disco. */
  async *abrir(id: string, senha: string): AsyncGenerator<Item> {
    this.#exigir(id)
    this.#registrar('abrir', id)
    yield* abrirItens(decifrar(this.#d.destino.ler(id), senha))
  }

  bloquear(id: string, motivo: string): void {
    if (!motivo.trim()) throw new Error('Informe o motivo do bloqueio')
    this.#d.repositorio.salvar({ ...this.#exigir(id), bloqueio: motivo })
    this.#registrar('bloquear', id)
  }

  async apagar(id: string): Promise<void> {
    const decisao = podeApagar(this.#exigir(id), this.#agora())
    if (!decisao.permitido) {
      this.#registrar('apagar-negado', id)
      throw new Error(decisao.motivo)
    }
    await this.#d.destino.descartar(id)
    this.#d.repositorio.remover(id)
    this.#registrar('apagar', id)
  }

  #exigir(id: string): Pacote {
    const p = this.#d.repositorio.buscar(id)
    if (!p) throw new Error('Pacote não encontrado')
    return p
  }

  #registrar(acao: string, alvo: string): void {
    this.#d.repositorio.registrar({ acao, alvo, quando: this.#agora().toISOString() })
  }
}
