import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { cifrar, decifrar } from '../src/pacote/cifra.ts'

const SENHA = 'senha-de-teste-longa'
async function* em(dados: Buffer, tamanho = dados.length || 1) {
  for (let i = 0; i < dados.length; i += tamanho) yield dados.subarray(i, i + tamanho)
}
const juntar = async (f: AsyncIterable<Buffer>) => Buffer.concat(await Array.fromAsync(f))

test('vai e volta em qualquer tamanho e divisão', async () => {
  for (const n of [0, 1, 65_535, 65_536, 65_537, 200_000]) {
    const dados = randomBytes(n)
    const cifrado = await juntar(cifrar(em(dados, 7_000), SENHA))
    assert.ok((await juntar(decifrar(em(cifrado, 1_000), SENHA))).equals(dados), `${n} bytes`)
  }
})

test('dois pacotes do mesmo conteúdo são diferentes', async () => {
  const dados = Buffer.from('igual')
  assert.ok(!(await juntar(cifrar(em(dados), SENHA))).equals(await juntar(cifrar(em(dados), SENHA))))
})

test('recusa senha errada, byte alterado, corte, sobra e blocos trocados', async () => {
  const dados = randomBytes(150_000)
  const cifrado = await juntar(cifrar(em(dados), SENHA))
  const abrir = (b: Buffer, s = SENHA) => juntar(decifrar(em(b), s))

  await assert.rejects(abrir(cifrado, 'outra-senha-longa'), /Senha errada/)
  const alterado = Buffer.from(cifrado); alterado[70_000]! ^= 1
  await assert.rejects(abrir(alterado), /alterado/)
  await assert.rejects(abrir(cifrado.subarray(0, -1)), /cortado/)
  await assert.rejects(abrir(Buffer.concat([cifrado, Buffer.from('x')])), /depois do fim/)

  const CAB = 30, BLOCO = 5 + 65_536 + 16
  const b = (i: number) => cifrado.subarray(CAB + i * BLOCO, CAB + (i + 1) * BLOCO)
  const cab = cifrado.subarray(0, CAB)
  await assert.rejects(abrir(Buffer.concat([cab, b(1), b(0), b(2)])), /alterado/)
  await assert.rejects(abrir(Buffer.concat([cab, b(0), b(1)])), /cortado/)
})

test('recusa senha curta e arquivo de outro formato', async () => {
  await assert.rejects(juntar(cifrar(em(Buffer.from('x')), 'curta')), /12 caracteres/)
  await assert.rejects(juntar(decifrar(em(Buffer.alloc(100)), SENHA)), /Formato desconhecido/)
})
