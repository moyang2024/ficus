import { describe, it, expect } from 'vitest'
import Database from 'better-sqlite3'
import { readFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { seedShops } from '../../src/db/seed'

const __dirname = dirname(fileURLToPath(import.meta.url))

function freshSeededDb() {
  const db = new Database(':memory:')
  db.exec(readFileSync(join(__dirname, '../../src/db/schema.sql'), 'utf8'))
  seedShops(db)
  return db
}

describe('seedShops', () => {
  it('inserts ~40 shops', () => {
    const db = freshSeededDb()
    const { c } = db.prepare('SELECT COUNT(*) AS c FROM shops').get() as { c: number }
    expect(c).toBeGreaterThanOrEqual(38)
    expect(c).toBeLessThanOrEqual(42)
    db.close()
  })
  it('covers multiple cuisines', () => {
    const db = freshSeededDb()
    const rows = db.prepare('SELECT DISTINCT cuisine FROM shops').all() as { cuisine: string }[]
    expect(rows.length).toBeGreaterThanOrEqual(6)
    db.close()
  })
  it('idempotent (second call does not duplicate)', () => {
    const db = freshSeededDb()
    seedShops(db)
    const { c } = db.prepare('SELECT COUNT(*) AS c FROM shops').get() as { c: number }
    expect(c).toBeLessThanOrEqual(42)
    db.close()
  })
})
