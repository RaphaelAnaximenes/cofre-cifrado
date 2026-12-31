import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Cofre } from '../src/aplicacao/cofre.ts'
import { DestinoDisco, DestinoMemoria } from '../src/infra/destinos.ts'
import { OrigemSimulada } from '../src/infra/origem-simulada.ts'
import { RepositorioMemoria } from '../src/infra/repositorios.ts'

const SENHA = 'senha-de-teste-longa'
const montar = (destino = new DestinoMemoria()) => {
  const esperas: number[] = []
  let agora = new Date('2026-01-01T00:00:00Z')
  const repositorio = new RepositorioMemoria()
  const cofre = new Cofre({
    origem: new OrigemSimulada(20), destino, repositorio, relogio: () => agora,
    envio: { tamanhoParte: 10_000, tentativas: 4, espera: async (ms) => { esperas.push(ms) } },
  })
  return { cofre, destino, repositorio, esperas, avancar: (dias: number) => { agora = new Date(agora.getTime() + dias * 86_400_000) } }
}

test('guarda e abre os mesmos itens', async () => {
  const { cofre, destino } = montar()
  const p = await cofre.guardar('a@exemplo.test', SENHA)
  const originais = await Array.fromAsync(new OrigemSimulada(20).itens('a@exemplo.test'))
  assert.deepEqual(await Array.fromAsync(cofre.abrir(p.id, SENHA)), originais)
  assert.equal(p.itens, 20)
  assert.equal(p.bytes, [...destino.partes.get(p.id)!.values()].reduce((s, b) => s + b.length, 0))
})

test('nada fica legível no destino', async () => {
  const { cofre, destino } = montar()
  const p = await cofre.guardar('a@exemplo.test', SENHA)
  assert.equal(Buffer.concat([...destino.partes.get(p.id)!.values()]).includes('exemplo'), false)
})

test('queda de conexão repete só a parte, com espera crescente', async () => {
  const { cofre, destino, esperas } = montar()
  destino.falhas = 3
  const p = await cofre.guardar('a@exemplo.test', SENHA)
  assert.deepEqual(esperas, [250, 500, 1000])
  assert.equal((await Array.fromAsync(cofre.abrir(p.id, SENHA))).length, 20)
})

test('falha definitiva descarta o pacote incompleto e fica na auditoria', async () => {
  const { cofre, destino, repositorio } = montar()
  destino.falhas = 99
  await assert.rejects(cofre.guardar('a@exemplo.test', SENHA), /Parte 1 falhou após 4 tentativas/)
  assert.equal(destino.partes.size, 0)
  assert.deepEqual(repositorio.auditoria().map((e) => e.acao), ['falha'])
})

test('carência e bloqueio protegem o pacote', async () => {
  const { cofre, repositorio, avancar } = montar()
  const p = await cofre.guardar('a@exemplo.test', SENHA)
  await assert.rejects(cofre.apagar(p.id), /carência/)
  avancar(8)
  cofre.bloquear(p.id, 'pedido do jurídico')
  await assert.rejects(cofre.apagar(p.id), /Bloqueado/)
  assert.ok(repositorio.buscar(p.id))

  const q = await cofre.guardar('b@exemplo.test', SENHA)
  avancar(8)
  await cofre.apagar(q.id)
  assert.equal(repositorio.buscar(q.id), undefined)
})

test('no disco, a pasta só recebe o nome final quando termina', async () => {
  const raiz = await mkdtemp(join(tmpdir(), 'cofre-'))
  try {
    const cofre = new Cofre({ origem: new OrigemSimulada(20), destino: new DestinoDisco(raiz), repositorio: new RepositorioMemoria(), envio: { tamanhoParte: 10_000 } })
    const p = await cofre.guardar('a@exemplo.test', SENHA)
    assert.deepEqual(await readdir(raiz), [p.id])
    assert.equal((await Array.fromAsync(cofre.abrir(p.id, SENHA))).length, 20)
  } finally {
    await rm(raiz, { recursive: true, force: true })
  }
})
