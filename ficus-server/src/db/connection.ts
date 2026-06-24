import Database from 'better-sqlite3'
import { config } from '../config'

let dbInstance: Database.Database | null = null

export function getDb(): Database.Database {
  if (!dbInstance) {
    dbInstance = new Database(config.dbPath)
    dbInstance.pragma('journal_mode = WAL')
  }
  return dbInstance
}

/** 测试注入内存库 */
export function setDb(db: Database.Database) {
  dbInstance = db
}

/** 测试重置 */
export function resetDb() {
  if (dbInstance) dbInstance.close()
  dbInstance = null
}
