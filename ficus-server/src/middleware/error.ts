import type { ErrorRequestHandler } from 'express'

// 兜底：所有未捕获异常统一返回 500 + 友好文案（不外泄堆栈）
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error('[server error]', err)
  res.status(500).json({ ok: false, code: 'SERVER_ERROR', msg: '服务器开小差了，请稍后重试' })
}
