import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/connection'
import type { AuthedRequest } from '../middleware/auth'

export const healthRouter = Router()

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const recordSchema = z.object({
  meal_type: z.enum(['breakfast', 'lunch', 'dinner']),
  food_name: z.string().min(1),
  calories: z.number().min(0),
  record_date: z.string().regex(DATE_RE),
})

healthRouter.get('/meal-records', (req: AuthedRequest, res) => {
  const date = (req.query.date as string) || new Date().toISOString().slice(0, 10)
  const rows = getDb().prepare('SELECT * FROM meal_records WHERE user_id = ? AND record_date = ? ORDER BY id').all(req.user!.id, date)
  res.json({ ok: true, records: rows })
})

healthRouter.post('/meal-records', (req: AuthedRequest, res) => {
  const p = recordSchema.safeParse(req.body)
  if (!p.success) return res.status(400).json({ ok: false, code: 'INVALID', msg: p.error.message })
  const info = getDb().prepare(
    'INSERT INTO meal_records (user_id, meal_type, food_name, calories, record_date) VALUES (?, ?, ?, ?, ?)'
  ).run(req.user!.id, p.data.meal_type, p.data.food_name, p.data.calories, p.data.record_date)
  const record = getDb().prepare('SELECT * FROM meal_records WHERE id = ?').get(info.lastInsertRowid)
  res.json({ ok: true, record })
})

healthRouter.delete('/meal-records/:id', (req: AuthedRequest, res) => {
  getDb().prepare('DELETE FROM meal_records WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user!.id)
  res.json({ ok: true })
})

healthRouter.get('/today', (req: AuthedRequest, res) => {
  const date = new Date().toISOString().slice(0, 10)
  const rows = getDb().prepare('SELECT calories FROM meal_records WHERE user_id = ? AND record_date = ?').all(req.user!.id, date) as { calories: number }[]
  const intake = rows.reduce((s, r) => s + r.calories, 0)
  const profile = getDb().prepare('SELECT calorie_target FROM health_profile WHERE user_id = ?').get(req.user!.id) as { calorie_target: number } | undefined
  const target = profile?.calorie_target ?? null
  res.json({ ok: true, date, intake: Math.round(intake), target, progress: target ? Math.round((intake / target) * 100) / 100 : null })
})
