export const config = {
  port: Number(process.env.PORT) || 3000,
  dev: process.env.NODE_ENV !== 'production', // dev 模式启用 Mock 登录
  dbPath: process.env.DB_PATH || 'data/ficus.db',
  wx: {
    appid: process.env.WX_APPID || 'dev-appid',
    secret: process.env.WX_SECRET || 'dev-secret',
  },
  tokenSecret: process.env.TOKEN_SECRET || 'dev-token-secret',
}

if (!config.dev) {
  const required = ['WX_APPID', 'WX_SECRET', 'TOKEN_SECRET'] as const
  const missing = required.filter((k) => !process.env[k])
  if (missing.length) {
    throw new Error(`生产环境缺少环境变量:${missing.join(', ')}`)
  }
}
