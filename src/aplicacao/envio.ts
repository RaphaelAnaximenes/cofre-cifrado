import type { Destino, Espera } from './portas.ts'

export type OpcoesEnvio = { tamanhoParte?: number; tentativas?: number; espera?: Espera }

const dormir: Espera = (ms) => new Promise((r) => setTimeout(r, ms))

/** Junta o fluxo em partes de tamanho fixo e repete só a parte que falhou, com espera crescente. */
export async function enviarEmPartes(
  id: string,
  fluxo: AsyncIterable<Buffer>,
  destino: Destino,
  { tamanhoParte = 5 * 1024 * 1024, tentativas = 5, espera = dormir }: OpcoesEnvio = {},
): Promise<number> {
  let pendentes: Buffer[] = []
  let acumulado = 0
  let numero = 0
  let total = 0

  const enviar = async (dados: Buffer) => {
    numero++
    for (let t = 1; ; t++) {
      try {
        await destino.enviarParte(id, numero, dados)
        total += dados.length
        return
      } catch (erro) {
        if (t >= tentativas) throw new Error(`Parte ${numero} falhou após ${t} tentativas`, { cause: erro })
        await espera(250 * 2 ** (t - 1))
      }
    }
  }

  for await (const pedaco of fluxo) {
    pendentes.push(pedaco)
    acumulado += pedaco.length
    if (acumulado < tamanhoParte) continue
    let junto = Buffer.concat(pendentes)
    while (junto.length >= tamanhoParte) {
      await enviar(junto.subarray(0, tamanhoParte))
      junto = junto.subarray(tamanhoParte)
    }
    pendentes = junto.length ? [junto] : []
    acumulado = junto.length
  }
  if (acumulado) await enviar(Buffer.concat(pendentes))
  await destino.concluir(id, numero)
  return total
}
