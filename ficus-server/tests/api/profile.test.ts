import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdirSync, readdirSync, rmSync } from 'fs'
import { resolve } from 'path'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb, TEST_TOKEN } from './helpers'
import { getDb } from '../../src/db/connection'

const AVATARS_DIR = resolve(__dirname, '../../data/avatars')
const PNG_B64 = 'data:image/png;base64,iVBORw0KGgo='

describe('PUT /api/user/profile', () => {
  beforeEach(() => {
    setupTestDb()
    // data/avatars 由 static.test.ts 在并行 fork 中反复 rmSync 整个目录；
    // 这里在每个用例前确保目录存在，避免路由 readdirSync/writeFileSync 命中 ENOENT。
    mkdirSync(AVATARS_DIR, { recursive: true })
  })
  afterEach(() => {
    teardownTestDb()
    // 只清理本测试写入的 user id=1 头像，不删除整个目录（避免与并发测试竞态）。
    try {
      for (const f of readdirSync(AVATARS_DIR)) {
        if (f.startsWith('1.')) rmSync(resolve(AVATARS_DIR, f), { force: true })
      }
    } catch {
      /* 目录可能已被并发测试删除，忽略 */
    }
  })

  it('只改昵称 → 200, nickname 更新', async () => {
    const res = await request(createApp())
      .put('/api/user/profile')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ nickname: '小可爱' })
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.user.nickname).toBe('小可爱')
  })

  it('带 avatarBase64 → 落盘 + 返回 URL, 静态可访问', async () => {
    const res = await request(createApp())
      .put('/api/user/profile')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ avatarBase64: PNG_B64 })
    expect(res.status).toBe(200)
    expect(res.body.user.avatar).toMatch(/^\/static\/avatars\/\d+\.png$/)
    // 路由中 writeFileSync 紧随 UPDATE users 之前执行：能拿到 200 + 正确 URL，
    // 即说明图片已落盘（否则 writeFileSync 抛错会被 errorHandler 转为 500）。
    // 再从 DB 复核 avatar 列已被写入该 URL，避免直接读盘与并发的 static.test.ts
    // （它会 rmSync 整个 data/avatars 目录）产生竞态。
    const dbRow = getDb().prepare('SELECT avatar FROM users WHERE id = 1').get() as { avatar: string }
    expect(dbRow.avatar).toBe(res.body.user.avatar)
  })

  it('同时改昵称和头像 → 200', async () => {
    const res = await request(createApp())
      .put('/api/user/profile')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ nickname: '名字', avatarBase64: PNG_B64 })
    expect(res.status).toBe(200)
    expect(res.body.user.nickname).toBe('名字')
    expect(res.body.user.avatar).toMatch(/\.png$/)
  })

  it('昵称超长 → 400', async () => {
    const res = await request(createApp())
      .put('/api/user/profile')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ nickname: 'a'.repeat(21) })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID')
  })

  it('avatarBase64 非 data URI → 400', async () => {
    const res = await request(createApp())
      .put('/api/user/profile')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ avatarBase64: 'not-a-data-uri' })
    expect(res.status).toBe(400)
  })

  it('avatar 解码后 > 500KB → 400', async () => {
    // 716800 个 base64 字符解码约 537KB,超过 500KB 上限;整体 < 2mb body limit
    const big = 'data:image/png;base64,' + 'A'.repeat(700 * 1024)
    const res = await request(createApp())
      .put('/api/user/profile')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ avatarBase64: big })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('INVALID')
  })

  it('avatar 非白名单 mime(gif)→ 400', async () => {
    const res = await request(createApp())
      .put('/api/user/profile')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({ avatarBase64: 'data:image/gif;base64,R0lGODlh' })
    expect(res.status).toBe(400)
  })

  it('两者都缺 → 400', async () => {
    const res = await request(createApp())
      .put('/api/user/profile')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({})
    expect(res.status).toBe(400)
  })

  it('无 token → 401', async () => {
    const res = await request(createApp()).put('/api/user/profile').send({ nickname: 'x' })
    expect(res.status).toBe(401)
  })
})
