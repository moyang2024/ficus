import type { Request, Response, NextFunction } from 'express'
import { getDb } from '../db/connection'
import { verifyToken } from '../lib/token'
import type { User } from '../types'

export interface AuthedRequest extends Request {
  user?: User
}

/** Bearer v1_<id>.<hmac> → 校验签名 → 查库挂 req.user;失败 401 */
export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const userId = verifyToken(token)
  if (userId === null) {
    return res.status(401).json({ ok: false, code: 'UNAUTHORIZED', msg: '未登录或登录已过期' })
  }
  const user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(userId) as User | undefined
  if (!user) {
    return res.status(401).json({ ok: false, code: 'UNAUTHORIZED', msg: '用户不存在' })
  }
  req.user = user
  next()
}
