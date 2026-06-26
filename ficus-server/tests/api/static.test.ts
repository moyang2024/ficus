import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { writeFileSync, rmSync, mkdirSync } from 'fs'
import { resolve } from 'path'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb } from './helpers'

const AVATARS_DIR = resolve(__dirname, '../../data/avatars')

describe('静态头像托管', () => {
  beforeEach(() => {
    setupTestDb()
    rmSync(AVATARS_DIR, { recursive: true, force: true })
    mkdirSync(AVATARS_DIR, { recursive: true })
  })
  afterEach(() => {
    teardownTestDb()
    rmSync(AVATARS_DIR, { recursive: true, force: true })
  })

  it('GET /api/static/avatars/<file> 返回图片内容', async () => {
    writeFileSync(resolve(AVATARS_DIR, 't.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    const res = await request(createApp()).get('/api/static/avatars/t.png')
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/image\/png/)
  })

  it('不存在 → 404', async () => {
    const res = await request(createApp()).get('/api/static/avatars/nope.png')
    expect(res.status).toBe(404)
  })
})
