import express from 'express'
import { authRouter } from './routes/auth'
import { shopsRouter } from './routes/shops'
import { userRouter } from './routes/user'
import { healthRouter } from './routes/health'
import { trackRouter } from './routes/track'
import { requireAuth } from './middleware/auth'
import { errorHandler } from './middleware/error'

export function createApp() {
  const app = express()
  app.use(express.json())
  app.get('/api/health', (_req, res) => res.json({ ok: true }))
  app.use('/api/auth', authRouter)
  app.use('/api/shops', requireAuth, shopsRouter)
  app.use('/api/user', requireAuth, userRouter)
  app.use('/api/health', requireAuth, healthRouter)
  app.use('/api/track', requireAuth, trackRouter)
  app.use(errorHandler)
  return app
}
