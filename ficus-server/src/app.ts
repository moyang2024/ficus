import express from 'express'
import { resolve } from 'path'
import { mkdirSync } from 'fs'
import { authRouter } from './routes/auth'
import { shopsRouter } from './routes/shops'
import { userRouter } from './routes/user'
import { healthRouter } from './routes/health'
import { trackRouter } from './routes/track'
import { requireAuth } from './middleware/auth'
import { errorHandler } from './middleware/error'

const AVATARS_DIR = resolve(__dirname, '../data/avatars')

export function createApp() {
  mkdirSync(AVATARS_DIR, { recursive: true })
  const app = express()
  app.use(express.json({ limit: '2mb' }))
  app.get('/api/health', (_req, res) => res.json({ ok: true }))
  // 头像静态托管(免鉴权,放在 requireAuth 路由之前)
  app.use('/api/static/avatars', express.static(AVATARS_DIR))
  app.use('/api/auth', authRouter)
  app.use('/api/shops', requireAuth, shopsRouter)
  app.use('/api/user', requireAuth, userRouter)
  app.use('/api/health', requireAuth, healthRouter)
  app.use('/api/track', requireAuth, trackRouter)
  app.use(errorHandler)
  return app
}
