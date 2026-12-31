import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encadear, primeiroAdulterado, type Elo } from '../src/dominio/auditoria.ts'
import { podeApagar, type Pacote } from '../src/dominio/retencao.ts'

const cadeia = (n: number) => {
  const c: Elo[] = []
  for (let i = 0; i < n; i++) c.push(encadear(c.at(-1), { acao: 'abrir', alvo: `p${i}`, quando: '2026-01-01T00:00:00.000Z' }))
  return c
}

test('cadeia íntegra e cadeia vazia passam', () => {
  assert.equal(primeiroAdulterado(cadeia(5)), -1)
  assert.equal(primeiroAdulterado([]), -1)
})

test('aponta o registro alterado, removido ou fora de ordem', () => {
  const alterada = cadeia(5); alterada[2] = { ...alterada[2]!, alvo: 'outro' }
  assert.equal(primeiroAdulterado(alterada), 2)
  assert.equal(primeiroAdulterado(cadeia(5).toSpliced(1, 1)), 1)
  const c = cadeia(3)
  assert.equal(primeiroAdulterado([c[1]!, c[0]!, c[2]!]), 0)
})

const pacote: Pacote = { id: '1', conta: 'a@exemplo.test', criadoEm: new Date('2026-01-01T00:00:00Z'), bytes: 1, itens: 1 }

test('só apaga depois da carência', () => {
  assert.deepEqual(podeApagar(pacote, new Date('2026-01-02T00:00:00Z')), { permitido: false, motivo: 'Em carência por mais 6 dia(s)' })
  assert.deepEqual(podeApagar(pacote, new Date('2026-01-07T23:59:59Z')), { permitido: false, motivo: 'Em carência por mais 1 dia(s)' })
  assert.deepEqual(podeApagar(pacote, new Date('2026-01-08T00:00:00Z')), { permitido: true })
})

test('bloqueio impede apagar mesmo depois da carência', () => {
  assert.equal(podeApagar({ ...pacote, bloqueio: 'auditoria' }, new Date('2030-01-01')).permitido, false)
})
