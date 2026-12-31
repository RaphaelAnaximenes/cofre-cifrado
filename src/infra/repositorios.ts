import { DatabaseSync } from 'node:sqlite'
import type { Repositorio } from '../aplicacao/portas.ts'
import { encadear, type Elo, type Registro } from '../dominio/auditoria.ts'
import type { Pacote } from '../dominio/retencao.ts'

export class RepositorioMemoria implements Repositorio {
  readonly #pacotes = new Map<string, Pacote>()
  readonly #elos: Elo[] = []

  salvar(p: Pacote) { this.#pacotes.set(p.id, p) }
  buscar(id: string) { return this.#pacotes.get(id) }
  remover(id: string) { this.#pacotes.delete(id) }
  registrar(r: Registro) {
    const elo = encadear(this.#elos.at(-1), r)
    this.#elos.push(elo)
    return elo
  }
  auditoria() { return [...this.#elos] }
}

type LinhaPacote = { id: string; conta: string; criado_em: string; bytes: number; itens: number; bloqueio: string | null }

export class RepositorioSqlite implements Repositorio {
  readonly db: DatabaseSync

  constructor(caminho = ':memory:') {
    this.db = new DatabaseSync(caminho)
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS pacotes (
        id TEXT PRIMARY KEY, conta TEXT NOT NULL, criado_em TEXT NOT NULL,
        bytes INTEGER NOT NULL, itens INTEGER NOT NULL, bloqueio TEXT
      ) STRICT;
      CREATE TABLE IF NOT EXISTS auditoria (
        n INTEGER PRIMARY KEY AUTOINCREMENT, acao TEXT NOT NULL, alvo TEXT NOT NULL,
        quando TEXT NOT NULL, anterior TEXT NOT NULL UNIQUE, hash TEXT NOT NULL UNIQUE
      ) STRICT;
      CREATE TRIGGER IF NOT EXISTS auditoria_sem_update BEFORE UPDATE ON auditoria
        BEGIN SELECT RAISE(ABORT, 'A auditoria não aceita alteração'); END;
      CREATE TRIGGER IF NOT EXISTS auditoria_sem_delete BEFORE DELETE ON auditoria
        BEGIN SELECT RAISE(ABORT, 'A auditoria não aceita exclusão'); END;
    `)
  }

  salvar(p: Pacote) {
    this.db.prepare(`INSERT INTO pacotes VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET bloqueio = excluded.bloqueio`)
      .run(p.id, p.conta, p.criadoEm.toISOString(), p.bytes, p.itens, p.bloqueio ?? null)
  }

  buscar(id: string): Pacote | undefined {
    const l = this.db.prepare('SELECT * FROM pacotes WHERE id = ?').get(id) as LinhaPacote | undefined
    if (!l) return undefined
    const base = { id: l.id, conta: l.conta, criadoEm: new Date(l.criado_em), bytes: l.bytes, itens: l.itens }
    return l.bloqueio === null ? base : { ...base, bloqueio: l.bloqueio }
  }

  remover(id: string) { this.db.prepare('DELETE FROM pacotes WHERE id = ?').run(id) }

  registrar(r: Registro): Elo {
    const colunas = 'acao, alvo, quando, anterior, hash'
    const ultimo = this.db.prepare(`SELECT ${colunas} FROM auditoria ORDER BY n DESC LIMIT 1`).get() as Elo | undefined
    const e = encadear(ultimo, r)
    this.db.prepare(`INSERT INTO auditoria (${colunas}) VALUES (?, ?, ?, ?, ?)`).run(e.acao, e.alvo, e.quando, e.anterior, e.hash)
    return e
  }

  auditoria(): Elo[] {
    const linhas = this.db.prepare('SELECT acao, alvo, quando, anterior, hash FROM auditoria ORDER BY n').all()
    return linhas.map((l) => ({ ...l }) as Elo)
  }
}
