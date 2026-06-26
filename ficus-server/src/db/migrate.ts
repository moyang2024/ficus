import { readFileSync, mkdirSync } from 'fs'
import { join, resolve } from 'path'
import type Database from 'better-sqlite3'

export function migrate(db: Database.Database) {
  // package.json type=commonjs，tsx 与 tsc 均提供 __dirname；schema.sql 与本文件同目录
  const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf8')
  db.exec(sql)
  // 头像落盘目录(data/avatars)，与 migrate 同生命周期建一次
  mkdirSync(resolve(__dirname, '../../data/avatars'), { recursive: true })
}
