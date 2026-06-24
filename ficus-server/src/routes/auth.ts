import { Router } from 'express'
import { getDb } from '../db/connection'
import { config } from '../config'

export const authRouter = Router()

authRouter.post('/login', (req, res) => {
  const code = (req.body?.code ?? 'guest') as string
  // dev 模式：openid 由 code 派生；生产应在此调用微信 code2session 换真实 openid
  // TODO(prod): 接入 wx code2session，替换下面 dev 逻辑
  if (!config.dev) {
    return res.status(501).json({ ok: false, code: 'NOT_IMPL', msg: '生产登录未接入' })
  }
  const openid = `dev_${code}`
  const db = getDb()
  db.prepare(
    `INSERT INTO users (openid, nickname, avatar) VALUES (?, ?, '')
     ON CONFLICT(openid) DO UPDATE SET openid = openid`
  ).run(openid, `测试用户_${code}`)
  const user = db.prepare('SELECT * FROM users WHERE openid = ?').get(openid)
  res.json({ ok: true, token: `dev_${(user as { id: number }).id}`, user })
})
