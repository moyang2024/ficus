import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb } from './helpers'

describe('auth', () => {
  beforeEach(setupTestDb)
  afterEach(teardownTestDb)

  it('POST /api/auth/login returns token + user', async () => {
    const res = await request(createApp()).post('/api/auth/login').send({ code: 'abc' })
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.token).toMatch(/^dev_\d+$/)
    expect(res.body.user).toBeTruthy()
    expect(res.body.user.openid).toBe('dev_abc')
  })

  it('same code returns same user (idempotent)', async () => {
    const a = await request(createApp()).post('/api/auth/login').send({ code: 'xyz' })
    const b = await request(createApp()).post('/api/auth/login').send({ code: 'xyz' })
    expect(a.body.user.id).toBe(b.body.user.id)
  })
})
