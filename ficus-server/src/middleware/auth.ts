import type { Request, Response, NextFunction } from 'express'
import { getDb } from '../db/connection'
import type { User } from '../types'

export interface AuthedRequest extends Request {
  user?: User
}

/** Bearer dev_<id> → 加载用户挂到 req.user；失败 401 */
export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const m = token.match(/^dev_(\d+)$/)
  if (!m) {
    return res.status(401).json({ ok: false, code: 'UNAUTHORIZED', msg: '未登录或登录已过期' })
  }
  const user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(Number(m[1])) as User | undefined
  if (!user) {
    return res.status(401).json({ ok: false, code: 'UNAUTHORIZED', msg: '用户不存在' })
  }
  req.user = user
  next()
}
