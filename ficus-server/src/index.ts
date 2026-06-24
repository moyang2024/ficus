import { createApp } from './app'
import { config } from './config'
import { getDb } from './db/connection'
import { migrate } from './db/migrate'
import { seedShops } from './db/seed'

// 启动即建表 + 写种子（幂等）
const db = getDb()
migrate(db)
seedShops(db)

createApp().listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(`ficus-server listening on http://localhost:${config.port}`)
})
