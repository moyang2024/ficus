import Database from 'better-sqlite3'
import { readFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { setDb, resetDb } from '../../src/db/connection'
import { seedShops } from '../../src/db/seed'

const __dirname = dirname(fileURLToPath(import.meta.url))
const schemaSql = readFileSync(join(__dirname, '../../src/db/schema.sql'), 'utf8')

/** 建内存库 + 种子餐厅 + 一个测试用户(id=1)，注入为单例 */
export function setupTestDb() {
  const db = new Database(':memory:')
  db.exec(schemaSql)
  seedShops(db)
  db.prepare('INSERT INTO users (openid, nickname, avatar) VALUES (?, ?, ?)')
    .run('dev_testcode', '测试用户', '')
  setDb(db)
  return db
}

export function teardownTestDb() {
  resetDb()
}

/** 对应插入的 user id=1；token 格式 dev_<id> */
export const TEST_TOKEN = 'dev_1'
