import { Router } from 'express'
import { z } from 'zod'
import { writeFileSync, rmSync, readdirSync } from 'fs'
import { resolve } from 'path'
import { getDb } from '../db/connection'
import { computeHealthProfile } from '../lib/calorie'
import { rowToShop } from './shops'
import type { AuthedRequest } from '../middleware/auth'

export const userRouter = Router()

function prefRow(row: any) {
  return row
    ? { ...row, avoid_ingredients: JSON.parse(row.avoid_ingredients), preferred_cuisines: JSON.parse(row.preferred_cuisines) }
    : null
}

// 收藏
userRouter.get('/favorites', (req: AuthedRequest, res) => {
  const rows = getDb().prepare('SELECT s.* FROM user_favorites f JOIN shops s ON s.id = f.shop_id WHERE f.user_id = ?').all(req.user!.id)
  res.json({ ok: true, shops: rows.map(rowToShop) })
})
userRouter.post('/favorites/:shopId', (req: AuthedRequest, res) => {
  getDb().prepare('INSERT OR IGNORE INTO user_favorites (user_id, shop_id) VALUES (?, ?)').run(req.user!.id, Number(req.params.shopId))
  res.json({ ok: true })
})
userRouter.delete('/favorites/:shopId', (req: AuthedRequest, res) => {
  getDb().prepare('DELETE FROM user_favorites WHERE user_id = ? AND shop_id = ?').run(req.user!.id, Number(req.params.shopId))
  res.json({ ok: true })
})

// 黑名单
userRouter.get('/blacklist', (req: AuthedRequest, res) => {
  const rows = getDb().prepare('SELECT s.* FROM user_blacklist b JOIN shops s ON s.id = b.shop_id WHERE b.user_id = ?').all(req.user!.id)
  res.json({ ok: true, shops: rows.map(rowToShop) })
})
userRouter.post('/blacklist/:shopId', (req: AuthedRequest, res) => {
  getDb().prepare('INSERT OR IGNORE INTO user_blacklist (user_id, shop_id) VALUES (?, ?)').run(req.user!.id, Number(req.params.shopId))
  res.json({ ok: true })
})
userRouter.delete('/blacklist/:shopId', (req: AuthedRequest, res) => {
  getDb().prepare('DELETE FROM user_blacklist WHERE user_id = ? AND shop_id = ?').run(req.user!.id, Number(req.params.shopId))
  res.json({ ok: true })
})

// 口味偏好
const prefSchema = z.object({
  avoid_ingredients: z.array(z.string()),
  preferred_cuisines: z.array(z.string()),
  budget: z.number().positive(),
})
userRouter.get('/preference', (req: AuthedRequest, res) => {
  const row = getDb().prepare('SELECT * FROM preferences WHERE user_id = ?').get(req.user!.id)
  res.json({ ok: true, preference: prefRow(row) ?? { user_id: req.user!.id, avoid_ingredients: [], preferred_cuisines: [], budget: 50 } })
})
userRouter.put('/preference', (req: AuthedRequest, res) => {
  const p = prefSchema.safeParse(req.body)
  if (!p.success) return res.status(400).json({ ok: false, code: 'INVALID', msg: p.error.message })
  getDb().prepare(
    `INSERT INTO preferences (user_id, avoid_ingredients, preferred_cuisines, budget) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET avoid_ingredients=excluded.avoid_ingredients, preferred_cuisines=excluded.preferred_cuisines, budget=excluded.budget`
  ).run(req.user!.id, JSON.stringify(p.data.avoid_ingredients), JSON.stringify(p.data.preferred_cuisines), p.data.budget)
  res.json({ ok: true, preference: { user_id: req.user!.id, ...p.data } })
})

// 资料更新(昵称 + 头像)
const AVATARS_DIR = resolve(__dirname, '../../data/avatars')
const MIME_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
const DATA_URI = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/

const updateProfileSchema = z.object({
  nickname: z.string().trim().min(1).max(20).optional(),
  avatarBase64: z.string().optional(),
})

userRouter.put('/profile', (req: AuthedRequest, res) => {
  const p = updateProfileSchema.safeParse(req.body)
  if (!p.success) return res.status(400).json({ ok: false, code: 'INVALID', msg: p.error.message })
  const { nickname, avatarBase64 } = p.data
  if (nickname === undefined && avatarBase64 === undefined) {
    return res.status(400).json({ ok: false, code: 'INVALID', msg: '无更新字段' })
  }

  if (avatarBase64) {
    const m = avatarBase64.match(DATA_URI)
    if (!m) return res.status(400).json({ ok: false, code: 'INVALID', msg: '头像格式非法' })
    const buf = Buffer.from(m[2], 'base64')
    if (buf.length > 500 * 1024) {
      return res.status(400).json({ ok: false, code: 'INVALID', msg: '头像过大(>500KB)' })
    }
    const ext = MIME_EXT[`image/${m[1]}`]
    for (const f of readdirSync(AVATARS_DIR)) {
      if (f.startsWith(`${req.user!.id}.`)) rmSync(resolve(AVATARS_DIR, f))
    }
    writeFileSync(resolve(AVATARS_DIR, `${req.user!.id}.${ext}`), buf)
    getDb().prepare('UPDATE users SET avatar = ? WHERE id = ?')
      .run(`/static/avatars/${req.user!.id}.${ext}`, req.user!.id)
  }
  if (nickname) {
    getDb().prepare('UPDATE users SET nickname = ? WHERE id = ?').run(nickname, req.user!.id)
  }
  const user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id)
  res.json({ ok: true, user })
})

// 健康档案
const profileSchema = z.object({
  gender: z.enum(['male', 'female']),
  age: z.number().int().min(10).max(100),
  height: z.number().min(100).max(250),
  weight: z.number().min(30).max(200),
  activity_level: z.enum(['sedentary', 'light', 'moderate', 'active']),
  goal: z.enum(['lose', 'gain', 'maintain']),
})
userRouter.get('/health-profile', (req: AuthedRequest, res) => {
  const row = getDb().prepare('SELECT * FROM health_profile WHERE user_id = ?').get(req.user!.id)
  res.json({ ok: true, profile: row ?? null })
})
userRouter.put('/health-profile', (req: AuthedRequest, res) => {
  const p = profileSchema.safeParse(req.body)
  if (!p.success) return res.status(400).json({ ok: false, code: 'INVALID', msg: p.error.message })
  const { bmr, tdee, calorie_target } = computeHealthProfile(p.data)
  getDb().prepare(
    `INSERT INTO health_profile (user_id, gender, age, height, weight, activity_level, goal, bmr, tdee, calorie_target)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET gender=excluded.gender, age=excluded.age, height=excluded.height, weight=excluded.weight,
       activity_level=excluded.activity_level, goal=excluded.goal, bmr=excluded.bmr, tdee=excluded.tdee, calorie_target=excluded.calorie_target`
  ).run(req.user!.id, p.data.gender, p.data.age, p.data.height, p.data.weight, p.data.activity_level, p.data.goal, bmr, tdee, calorie_target)
  res.json({ ok: true, profile: { user_id: req.user!.id, ...p.data, bmr, tdee, calorie_target } })
})
