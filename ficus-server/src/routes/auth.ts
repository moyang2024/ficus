import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/connection'
import { config } from '../config'
import { signToken } from '../lib/token'
import { code2Session, WxError } from '../lib/wx'

export const authRouter = Router()

const LoginBody = z.object({ code: z.string().min(1) })

authRouter.post('/login', async (req, res, next) => {
  const parsed = LoginBody.safeParse(req.body)
  let code: string
  if (parsed.success) {
    code = parsed.data.code
  } else if (config.dev) {
    code = 'guest'
  } else {
    return res.status(400).json({ ok: false, code: 'INVALID_CODE', msg: '缺少 code' })
  }

  let openid: string
  try {
    openid = config.dev ? `dev_${code}` : (await code2Session(code)).openid
  } catch (e) {
    if (e instanceof WxError) {
      return res.status(e.httpStatus).json({ ok: false, code: e.code, msg: e.message })
    }
    return next(e)
  }

  const db = getDb()
  db.prepare(
    `INSERT INTO users (openid, nickname, avatar) VALUES (?, '微信用户', '')
     ON CONFLICT(openid) DO UPDATE SET openid = openid`,
  ).run(openid)
  const user = db.prepare('SELECT * FROM users WHERE openid = ?').get(openid)
  res.json({ ok: true, token: signToken((user as { id: number }).id), user })
})
