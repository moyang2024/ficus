import express from 'express'
import { authRouter } from './routes/auth'
import { shopsRouter } from './routes/shops'
import { requireAuth } from './middleware/auth'

export function createApp() {
  const app = express()
  app.use(express.json())
  app.get('/api/health', (_req, res) => res.json({ ok: true }))
  app.use('/api/auth', authRouter)
  app.use('/api/shops', requireAuth, shopsRouter)
  return app
}
