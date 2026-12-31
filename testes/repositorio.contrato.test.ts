import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import type { Repositorio } from '../src/aplicacao/portas.ts'
import { primeiroAdulterado } from '../src/dominio/auditoria.ts'
import type { Pacote } from '../src/dominio/retencao.ts'
import { RepositorioMemoria, RepositorioSqlite } from '../src/infra/repositorios.ts'

const pacote: Pacote = { id: 'p1', conta: 'a@exemplo.test', criadoEm: new Date('2026-01-01T10:00:00Z'), bytes: 10, itens: 2 }

/** O mesmo contrato vale para os dois: assim o teste rápido em memória continua confiável. */
const contrato: [string, () => Repositorio][] = [
  ['memória', () => new RepositorioMemoria()],
  ['SQLite', () => new RepositorioSqlite()],
]

for (const [nome, criar] of contrato) {
  describe(`repositório em ${nome}`, () => {
    test('salva, busca, atualiza e remove', () => {
      const r = criar()
      assert.equal(r.buscar('p1'), undefined)
      r.salvar(pacote)
      assert.deepEqual(r.buscar('p1'), pacote)
      r.salvar({ ...pacote, bloqueio: 'motivo' })
      assert.equal(r.buscar('p1')?.bloqueio, 'motivo')
      r.remover('p1')
      assert.equal(r.buscar('p1'), undefined)
    })

    test('a auditoria mantém a ordem e a cadeia', () => {
      const r = criar()
      for (const acao of ['guardar', 'abrir', 'apagar']) r.registrar({ acao, alvo: 'p1', quando: '2026-01-01T00:00:00.000Z' })
      assert.deepEqual(r.auditoria().map((e) => e.acao), ['guardar', 'abrir', 'apagar'])
      assert.equal(primeiroAdulterado(r.auditoria()), -1)
    })
  })
}

test('o banco recusa alterar ou apagar a auditoria', () => {
  const r = new RepositorioSqlite()
  r.registrar({ acao: 'guardar', alvo: 'p1', quando: '2026-01-01T00:00:00.000Z' })
  assert.throws(() => r.db.exec("UPDATE auditoria SET acao = 'x'"), /não aceita alteração/)
  assert.throws(() => r.db.exec('DELETE FROM auditoria'), /não aceita exclusão/)
})
