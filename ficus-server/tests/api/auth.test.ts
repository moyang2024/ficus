import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb } from './helpers'

vi.mock('../../src/lib/wx', () => ({
  code2Session: vi.fn(),
  WxError: class WxError extends Error {
    constructor(
      public code: string,
      public httpStatus: number,
      msg?: string,
    ) {
      super(msg || code)
      this.name = 'WxError'
    }
  },
}))

import { code2Session, WxError } from '../../src/lib/wx'
import { config } from '../../src/config'

const code2SessionMock = vi.mocked(code2Session)

async function withProd<T>(fn: () => Promise<T>): Promise<T> {
  const restore = config.dev
  config.dev = false
  try {
    return await fn()
  } finally {
    config.dev = restore
  }
}

describe('auth', () => {
  beforeEach(() => {
    setupTestDb()
    code2SessionMock.mockReset()
  })
  afterEach(teardownTestDb)

  it('dev 返回 HMAC token + user', async () => {
    const res = await request(createApp()).post('/api/auth/login').send({ code: 'abc' })
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.token).toMatch(/^v1_\d+\.[0-9a-f]+$/)
    expect(res.body.user.openid).toBe('dev_abc')
  })

  it('同 code 返回同 user(幂等)', async () => {
    const a = await request(createApp()).post('/api/auth/login').send({ code: 'xyz' })
    const b = await request(createApp()).post('/api/auth/login').send({ code: 'xyz' })
    expect(a.body.user.id).toBe(b.body.user.id)
  })

  it('dev 缺 code 降级为 guest', async () => {
    const res = await request(createApp()).post('/api/auth/login').send({})
    expect(res.status).toBe(200)
    expect(res.body.user.openid).toBe('dev_guest')
  })

  it('生产 code2Session 成功 → 用 openid 建用户并发 token', async () => {
    code2SessionMock.mockResolvedValue({ openid: 'wx-openid-1', session_key: 'sk' })
    await withProd(async () => {
      const res = await request(createApp()).post('/api/auth/login').send({ code: 'prod-code' })
      expect(res.status).toBe(200)
      expect(res.body.user.openid).toBe('wx-openid-1')
      expect(res.body.token).toMatch(/^v1_\d+\.[0-9a-f]+$/)
      expect(code2SessionMock).toHaveBeenCalledWith('prod-code')
    })
  })

  it('生产 code 无效 → 401 INVALID_CODE', async () => {
    code2SessionMock.mockRejectedValue(new WxError('INVALID_CODE', 401, '微信 code 无效或已过期'))
    await withProd(async () => {
      const res = await request(createApp()).post('/api/auth/login').send({ code: 'bad' })
      expect(res.status).toBe(401)
      expect(res.body.code).toBe('INVALID_CODE')
    })
  })

  it('生产缺 code → 400 INVALID_CODE', async () => {
    await withProd(async () => {
      const res = await request(createApp()).post('/api/auth/login').send({})
      expect(res.status).toBe(400)
      expect(res.body.code).toBe('INVALID_CODE')
    })
  })

  it('生产 code2Session 抛非 WxError → 500 SERVER_ERROR', async () => {
    code2SessionMock.mockRejectedValue(new Error('boom'))
    await withProd(async () => {
      const res = await request(createApp()).post('/api/auth/login').send({ code: 'x' })
      expect(res.status).toBe(500)
      expect(res.body).toMatchObject({ ok: false, code: 'SERVER_ERROR' })
    })
  })
})
