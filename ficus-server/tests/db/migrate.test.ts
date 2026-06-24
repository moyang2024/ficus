import { describe, it, expect } from 'vitest'
import Database from 'better-sqlite3'
import { readFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

function freshDb() {
  const db = new Database(':memory:')
  const sql = readFileSync(join(__dirname, '../../src/db/schema.sql'), 'utf8')
  db.exec(sql)
  return db
}

describe('schema migration', () => {
  it('creates all 8 tables', () => {
    const db = freshDb()
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all() as { name: string }[]
    const names = tables.map((t) => t.name)
    for (const t of [
      'users', 'shops', 'user_favorites', 'user_blacklist',
      'preferences', 'health_profile', 'meal_records', 'track_events',
    ]) {
      expect(names).toContain(t)
    }
    db.close()
  })
})
