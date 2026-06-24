export const config = {
  port: Number(process.env.PORT) || 3000,
  dev: process.env.NODE_ENV !== 'production', // dev 模式启用 Mock 登录
  dbPath: process.env.DB_PATH || 'data/ficus.db',
}
