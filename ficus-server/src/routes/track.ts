import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/connection'
import type { AuthedRequest } from '../middleware/auth'

export const trackRouter = Router()

const eventSchema = z.object({
  event: z.string().min(1),
  props: z.record(z.any()).optional().default({}),
})

trackRouter.post('/', (req: AuthedRequest, res) => {
  const p = eventSchema.safeParse(req.body)
  if (!p.success) return res.status(400).json({ ok: false, code: 'INVALID', msg: p.error.message })
  getDb().prepare('INSERT INTO track_events (user_id, event, props) VALUES (?, ?, ?)')
    .run(req.user!.id, p.data.event, JSON.stringify(p.data.props ?? {}))
  res.json({ ok: true })
})
