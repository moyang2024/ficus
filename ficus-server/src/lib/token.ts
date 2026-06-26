import { createHmac, timingSafeEqual } from 'crypto'
import { config } from '../config'

const VERSION = 'v1'

/** 签发 HMAC token:`v1_<userId>.<hmacHex>` */
export function signToken(userId: number): string {
  const payload = String(userId)
  const sig = createHmac('sha256', config.tokenSecret).update(payload).digest('hex')
  return `${VERSION}_${payload}.${sig}`
}

/** 校验签名,合法返回 userId,否则 null */
export function verifyToken(token: string): number | null {
  const m = token.match(/^v1_(\d+)\.([0-9a-f]+)$/)
  if (!m) return null
  const payload = m[1]
  const sig = m[2]
  const expected = createHmac('sha256', config.tokenSecret).update(payload).digest('hex')
  const a = Buffer.from(sig, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length) return null
  if (!timingSafeEqual(a, b)) return null
  return Number(payload)
}
