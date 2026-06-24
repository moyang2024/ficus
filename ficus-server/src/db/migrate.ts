import { readFileSync } from 'fs'
import { join } from 'path'
import type Database from 'better-sqlite3'

export function migrate(db: Database.Database) {
  // package.json type=commonjs，tsx 与 tsc 均提供 __dirname；schema.sql 与本文件同目录
  const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf8')
  db.exec(sql)
}
