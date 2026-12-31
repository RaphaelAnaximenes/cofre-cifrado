import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Destino } from '../aplicacao/portas.ts'

const nomeParte = (n: number) => String(n).padStart(6, '0')

/** As partes ficam numa pasta temporária, que só ganha o nome final quando o envio termina. */
export class DestinoDisco implements Destino {
  readonly #raiz: string
  constructor(raiz: string) { this.#raiz = raiz }

  async enviarParte(id: string, numero: number, dados: Buffer) {
    const pasta = join(this.#raiz, `${id}.parcial`)
    await mkdir(pasta, { recursive: true })
    await writeFile(join(pasta, nomeParte(numero)), dados)
  }

  async concluir(id: string, partes: number) {
    const pasta = join(this.#raiz, `${id}.parcial`)
    if ((await readdir(pasta)).length !== partes) throw new Error('Quantidade de partes não confere')
    await rename(pasta, join(this.#raiz, id))
  }

  async descartar(id: string) {
    for (const nome of [id, `${id}.parcial`]) await rm(join(this.#raiz, nome), { recursive: true, force: true })
  }

  async *ler(id: string) {
    const pasta = join(this.#raiz, id)
    for (const parte of (await readdir(pasta)).sort()) yield await readFile(join(pasta, parte))
  }
}

/** Para testes: guarda na memória e pode simular quedas de conexão. */
export class DestinoMemoria implements Destino {
  readonly partes = new Map<string, Map<number, Buffer>>()
  readonly concluidos = new Set<string>()
  falhas = 0

  async enviarParte(id: string, numero: number, dados: Buffer) {
    if (this.falhas > 0) { this.falhas--; throw new Error('Conexão perdida') }
    const p = this.partes.get(id) ?? new Map<number, Buffer>()
    p.set(numero, Buffer.from(dados))
    this.partes.set(id, p)
  }
  async concluir(id: string) { this.concluidos.add(id) }
  async descartar(id: string) { this.partes.delete(id); this.concluidos.delete(id) }
  async *ler(id: string) {
    for (const [, dados] of [...(this.partes.get(id) ?? [])].sort(([a], [b]) => a - b)) yield dados
  }
}
