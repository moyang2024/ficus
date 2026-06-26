# mine 页微信昵称头像采集 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让用户在「我的」页通过 `chooseAvatar` + `nickname` 输入主动完善微信头像与昵称,后端落盘头像并返回永久 URL。

**Architecture:** 后端新增 `PUT /user/profile`(base64 over JSON,零新依赖),头像存 `data/avatars/<id>.<ext>` 由 `/api/static/avatars/*` 免鉴权托管;前端 `mine` 页用 `<form>` 包 `chooseAvatar` 按钮与 `type=nickname` 输入,保存调资料接口。login 不变,资料完善可选、不阻断核心流程。

**Tech Stack:** ficus-server(Node 22/Express 4/TS/zod/better-sqlite3/vitest+supertest);ficus-mini(微信小程序 TS,无单测,手动验证)。

**关联 spec:** [docs/superpowers/specs/2026-06-26-mini-avatar-nickname-design.md](../specs/2026-06-26-mini-avatar-nickname-design.md)

---

## 文件结构

| 文件 | 责任 | 动作 |
|---|---|---|
| `ficus-server/src/db/migrate.ts` | 建表 + 建头像目录 | 修改 |
| `ficus-server/src/app.ts` | 静态头像托管 + body limit | 修改 |
| `ficus-server/src/routes/user.ts` | `PUT /user/profile` | 修改 |
| `ficus-server/tests/api/static.test.ts` | 静态托管单测 | 新建 |
| `ficus-server/tests/api/profile.test.ts` | 资料接口单测 | 新建 |
| `ficus-mini/miniprogram/utils/auth.ts` | login 后存 nickname/avatar | 修改 |
| `ficus-mini/miniprogram/pages/mine/mine.wxml` | 头像/昵称编辑 form | 修改 |
| `ficus-mini/miniprogram/pages/mine/mine.wxss` | 头像按钮样式重置 | 修改 |
| `ficus-mini/miniprogram/pages/mine/mine.ts` | onChooseAvatar/onSave 逻辑 | 修改 |

命令默认在 `ficus-server/` 下执行;`npx vitest run <file>` 跑单文件,`npm test` 跑全量。

## Task 1: 头像目录就绪 + 静态托管 + body limit

**Files:**
- Modify: `ficus-server/src/db/migrate.ts`
- Modify: `ficus-server/src/app.ts`
- Test: `ficus-server/tests/api/static.test.ts`(Create)

- [ ] **Step 1: 写失败测试**

创建 `ficus-server/tests/api/static.test.ts`:

```ts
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
```

- [ ] **Step 2: 跑测试确认失败**

Run: `cd ficus-server && npx vitest run tests/api/static.test.ts`
Expected: FAIL(静态路由未挂载 → 404;且 `data/avatars` 可能不存在导致 writeFileSync 报错)。

- [ ] **Step 3: 建头像目录 — 改 `migrate.ts`**

把 `ficus-server/src/db/migrate.ts` 整体替换为:

```ts
import { readFileSync, mkdirSync } from 'fs'
import { join, resolve } from 'path'
import type Database from 'better-sqlite3'

export function migrate(db: Database.Database) {
  // package.json type=commonjs，tsx 与 tsc 均提供 __dirname；schema.sql 与本文件同目录
  const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf8')
  db.exec(sql)
  // 头像落盘目录(data/avatars)，与 migrate 同生命周期建一次
  mkdirSync(resolve(__dirname, '../../data/avatars'), { recursive: true })
}
```

> 注:测试里 `setupTestDb` 走的是 `setDb(内存库)` 并不调 `migrate()`;故测试 `beforeEach` 用 `mkdirSync` 自行建目录,保证 writeFileSync 有处可写。生产路径则由 `migrate()` + `createApp()` 双保险建目录。

- [ ] **Step 4: 挂静态 + 调 body limit — 改 `app.ts`**

把 `ficus-server/src/app.ts` 整体替换为:

```ts
import express from 'express'
import { resolve } from 'path'
import { mkdirSync } from 'fs'
import { authRouter } from './routes/auth'
import { shopsRouter } from './routes/shops'
import { userRouter } from './routes/user'
import { healthRouter } from './routes/health'
import { trackRouter } from './routes/track'
import { requireAuth } from './middleware/auth'
import { errorHandler } from './middleware/error'

const AVATARS_DIR = resolve(__dirname, '../data/avatars')

export function createApp() {
  mkdirSync(AVATARS_DIR, { recursive: true })
  const app = express()
  app.use(express.json({ limit: '2mb' }))
  app.get('/api/health', (_req, res) => res.json({ ok: true }))
  // 头像静态托管(免鉴权,放在 requireAuth 路由之前)
  app.use('/api/static/avatars', express.static(AVATARS_DIR))
  app.use('/api/auth', authRouter)
  app.use('/api/shops', requireAuth, shopsRouter)
  app.use('/api/user', requireAuth, userRouter)
  app.use('/api/health', requireAuth, healthRouter)
  app.use('/api/track', requireAuth, trackRouter)
  app.use(errorHandler)
  return app
}
```

> `__dirname` 在 tsx(dev/src)与 tsc(prod/dist)下都由 CommonJS 提供;`../data/avatars` 从 `src/` 或 `dist/` 都解析到 `ficus-server/data/avatars`。`mkdirSync` 放 createApp 里(每次建 app 即测试也建),与 migrate 双保险。

- [ ] **Step 5: 跑测试确认通过**

Run: `cd ficus-server && npx vitest run tests/api/static.test.ts`
Expected: PASS(2 用例)。

- [ ] **Step 6: 跑全量确认无回归**

Run: `cd ficus-server && npm test`
Expected: PASS(body limit 从 100kb 调到 2mb 不影响现有用例)。

- [ ] **Step 7: 提交**

```bash
git add ficus-server/src/db/migrate.ts ficus-server/src/app.ts ficus-server/tests/api/static.test.ts
git commit -m "feat(server): 头像静态托管 + 目录就绪 + body limit 2mb"
```

## Task 2: `PUT /user/profile` 资料更新接口

**Files:**
- Modify: `ficus-server/src/routes/user.ts`(在 health-profile 路由之前插入)
- Test: `ficus-server/tests/api/profile.test.ts`(Create)

- [ ] **Step 1: 写失败测试**

创建 `ficus-server/tests/api/profile.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { rmSync, existsSync } from 'fs'
import { resolve } from 'path'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb, TEST_TOKEN } from './helpers'

const AVATARS_DIR = resolve(__dirname, '../../data/avatars')
const PNG_B64 = 'data:image/png;base64,iVBORw0KGgo=' // 4 字节 PNG 头的合法 base64

describe('PUT /api/user/profile', () => {
  beforeEach(() => setupTestDb())
  afterEach(() => {
    teardownTestDb()
    rmSync(AVATARS_DIR, { recursive: true, force: true })
  })

  it('只改昵称 → 200, nickname 更新, avatar 不变', async () => {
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
    const file = resolve(AVATARS_DIR, res.body.user.avatar.split('/').pop()!)
    expect(existsSync(file)).toBe(true)
    const img = await request(createApp()).get(res.body.user.avatar)
    expect(img.status).toBe(200)
  })

  it('只改头像不改昵称 → 200', async () => {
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
```

> 注:`TEST_TOKEN` 来自 helpers(`signToken(1)`),对应 `setupTestDb` 插入的 user id=1。`avatar` URL 形如 `/static/avatars/1.png`;Step 3 把静态挂载在 `/api/static/avatars`,而 `request(createApp()).get('/static/avatars/1.png')` 会命中 —— 因为 supertest 对 app 的请求路径是相对于 app 根,`/api/static/avatars` 路由匹配 `/static/avatars/1.png`?不匹配。**修正**:测试里静态 GET 应带 `/api` 前缀。把上面 `img` 那行改为:
```ts
    const img = await request(createApp()).get(`/api${res.body.user.avatar}`)
```
(avatar 字段值为 `/static/avatars/1.png`,前面拼 `/api` → `/api/static/avatars/1.png`,与 Task 1 挂载点一致。)

- [ ] **Step 2: 跑测试确认失败**

Run: `cd ficus-server && npx vitest run tests/api/profile.test.ts`
Expected: FAIL(404 —— 路由未实现)。

- [ ] **Step 3: 实现 — 改 `user.ts`**

在 `ficus-server/src/routes/user.ts` 顶部 import 区追加:

```ts
import { writeFileSync, rmSync, readdirSync } from 'fs'
import { resolve } from 'path'
```

并在「健康档案」段(`// 健康档案` 注释)**之前**插入:

```ts
// 资料更新(昵称 + 头像)
const AVATARS_DIR = resolve(__dirname, '../../data/avatars')
const MIME_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
const DATA_URI = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/

const profileSchema = z.object({
  nickname: z.string().trim().min(1).max(20).optional(),
  avatarBase64: z.string().optional(),
})

userRouter.put('/profile', (req: AuthedRequest, res) => {
  const p = profileSchema.safeParse(req.body)
  if (!p.success) return res.status(400).json({ ok: false, code: 'INVALID', msg: p.error.message })
  const { nickname, avatarBase64 } = p.data
  if (nickname === undefined && avatarBase64 === undefined) {
    return res.status(400).json({ ok: false, code: 'INVALID', msg: '无更新字段' })
  }

  if (avatarBase64) {
    const m = avatarBase64.match(DATA_URI)
    if (!m) return res.status(400).json({ ok: false, code: 'INVALID', msg: '头像格式非法' })
    const buf = Buffer.from(m[2], 'base64')
    if (buf.length > 500 * 1024) {
      return res.status(400).json({ ok: false, code: 'INVALID', msg: '头像过大(>500KB)' })
    }
    const ext = MIME_EXT[`image/${m[1]}`]
    // 删除该用户旧头像(不同扩展名)
    for (const f of readdirSync(AVATARS_DIR)) {
      if (f.startsWith(`${req.user!.id}.`)) rmSync(resolve(AVATARS_DIR, f))
    }
    writeFileSync(resolve(AVATARS_DIR, `${req.user!.id}.${ext}`), buf)
    getDb().prepare('UPDATE users SET avatar = ? WHERE id = ?')
      .run(`/static/avatars/${req.user!.id}.${ext}`, req.user!.id)
  }
  if (nickname) {
    getDb().prepare('UPDATE users SET nickname = ? WHERE id = ?').run(nickname, req.user!.id)
  }
  const user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id)
  res.json({ ok: true, user })
})
```

> `__dirname`:`user.ts` 在 `src/routes/` 或 `dist/routes/`,`../../data/avatars` → `ficus-server/data/avatars`。✓

- [ ] **Step 4: 跑测试确认通过**

Run: `cd ficus-server && npx vitest run tests/api/profile.test.ts`
Expected: PASS(7 用例)。

- [ ] **Step 5: 跑全量确认无回归**

Run: `cd ficus-server && npm test`
Expected: PASS。

- [ ] **Step 6: 提交**

```bash
git add ficus-server/src/routes/user.ts ficus-server/tests/api/profile.test.ts
git commit -m "feat(server): PUT /user/profile 更新昵称与头像"
```

## Task 3: 前端 — login 后存昵称/头像

> 前端无单测,改完用 `npm run dev` 起小程序,手动确认 storage 有值。

**Files:**
- Modify: `ficus-mini/miniprogram/utils/auth.ts`

- [ ] **Step 1: 改 `LoginResult` + `login` + `ensureLogin`**

把 `ficus-mini/miniprogram/utils/auth.ts` 整体替换为:

```ts
import { request } from './request'

export interface LoginResult {
  token: string
  userId: number
  openid: string
  nickname: string
  avatar: string
}

export function isLoggedIn(): boolean {
  return !!wx.getStorageSync('token')
}

export function login(): Promise<LoginResult> {
  return new Promise((resolve, reject) => {
    wx.login({
      success: ({ code }) => {
        request<{ token: string; user: { id: number; openid: string; nickname: string; avatar: string } }>({
          url: '/auth/login',
          method: 'POST',
          data: { code: code || 'guest' },
        })
          .then((body) => {
            const { token, user } = body
            wx.setStorageSync('token', token)
            wx.setStorageSync('userId', user.id)
            wx.setStorageSync('openid', user.openid)
            wx.setStorageSync('nickname', user.nickname)
            wx.setStorageSync('avatar', user.avatar)
            const app = getApp<IAppOption>()
            app.globalData.token = token
            app.globalData.userId = user.id
            app.globalData.openid = user.openid
            if (app.loginReady) app.loginReady()
            resolve({ token, userId: user.id, openid: user.openid, nickname: user.nickname, avatar: user.avatar })
          })
          .catch(reject)
      },
      fail: reject,
    })
  })
}

/** 页面 onShow 调用：未登录则触发登录，已登录直接 resolve */
export function ensureLogin(): Promise<LoginResult> {
  if (isLoggedIn()) {
    return Promise.resolve({
      token: wx.getStorageSync('token'),
      userId: wx.getStorageSync('userId'),
      openid: wx.getStorageSync('openid'),
      nickname: wx.getStorageSync('nickname'),
      avatar: wx.getStorageSync('avatar'),
    })
  }
  return login()
}
```

- [ ] **Step 2: 类型检查**

Run: `cd ficus-mini && npx tsc --noEmit`(若无 tsc 脚本,跳过,依赖开发者工具编译)。
Expected: 无类型错误。

- [ ] **Step 3: 手动验证**

起小程序(微信开发者工具打开 `ficus-mini`),确认登录后 Storage 里有 `nickname`(`'微信用户'`)和 `avatar`(`''`)。

- [ ] **Step 4: 提交**

```bash
git add ficus-mini/miniprogram/utils/auth.ts
git commit -m "feat(mini): login 后存储 nickname/avatar 到 storage"
```

## Task 4: 前端 — mine 页编辑资料

**Files:**
- Modify: `ficus-mini/miniprogram/pages/mine/mine.wxml`(整体替换)
- Modify: `ficus-mini/miniprogram/pages/mine/mine.ts`(整体替换)
- Modify: `ficus-mini/miniprogram/pages/mine/mine.wxss`(替换 `.profile*` 规则)

- [ ] **Step 1: 改 `mine.ts`**

把 `ficus-mini/miniprogram/pages/mine/mine.ts` 整体替换为:

```ts
import { safeTop } from '../../behaviors/safe-top'
import { request } from '../../utils/request'
import { API_BASE } from '../../config'

Component({
  behaviors: [safeTop],
  data: {
    nickname: '',
    avatar: '',
    apiBase: API_BASE,
    _pendingAvatarBase64: '',
    menu: [
      { key: 'favorites', label: '我的收藏' },
      { key: 'blacklist', label: '我的黑名单' },
      { key: 'preference', label: '口味偏好设置' },
      { key: 'health-profile', label: '健康档案' },
    ],
  },
  onShow() {
    this.setData({
      nickname: wx.getStorageSync('nickname') || '微信用户',
      avatar: wx.getStorageSync('avatar') || '',
      _pendingAvatarBase64: '',
    })
  },
  methods: {
    onChooseAvatar(e: WechatMiniprogram.CustomEvent) {
      const tempPath = ((e as any).detail.avatarUrl as string) || ''
      const ext = (tempPath.split('.').pop() || 'png').toLowerCase()
      const mime = ext === 'webp' ? 'image/webp' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png'
      wx.compressImage({
        src: tempPath,
        quality: 80,
        success: (c) => {
          wx.getFileSystemManager().readFile({
            filePath: c.tempFilePath,
            encoding: 'base64',
            success: (r) => this.setData({ _pendingAvatarBase64: `data:${mime};base64,${r.data}` }),
            fail: () => wx.showToast({ title: '读取头像失败', icon: 'none' }),
          })
        },
        fail: () => wx.showToast({ title: '压缩头像失败', icon: 'none' }),
      })
    },
    onSave(e: WechatMiniprogram.CustomEvent) {
      const nickname = (((e as any).detail.value || {}).nickname || '').trim()
      const avatarBase64 = this.data._pendingAvatarBase64
      const oldNickname = wx.getStorageSync('nickname') || '微信用户'
      const nicknameChanged = !!nickname && nickname !== oldNickname
      if (!nicknameChanged && !avatarBase64) {
        wx.showToast({ title: '无变化', icon: 'none' })
        return
      }
      const data: Record<string, string> = {}
      if (nicknameChanged) data.nickname = nickname
      if (avatarBase64) data.avatarBase64 = avatarBase64
      wx.showLoading({ title: '保存中' })
      request<{ user: { nickname: string; avatar: string } }>({ url: '/user/profile', method: 'PUT', data })
        .then((body) => {
          wx.hideLoading()
          wx.setStorageSync('nickname', body.user.nickname)
          wx.setStorageSync('avatar', body.user.avatar)
          this.setData({ nickname: body.user.nickname, avatar: body.user.avatar, _pendingAvatarBase64: '' })
          wx.showToast({ title: '已保存', icon: 'success' })
        })
        .catch((err: any) => {
          wx.hideLoading()
          wx.showToast({ title: (err && err.msg) || '保存失败', icon: 'none' })
        })
    },
    onMenu(e: WechatMiniprogram.TouchEvent) {
      const key = e.currentTarget.dataset.key as string
      if (key === 'favorites') { wx.navigateTo({ url: '/pages/shop-list/shop-list?only_favorite=1' }); return }
      if (key === 'blacklist') { wx.navigateTo({ url: '/pages/shop-list/shop-list?only_blacklist=1' }); return }
      wx.navigateTo({ url: `/pages/${key}/${key}` })
    },
    onAgreement() { wx.navigateTo({ url: '/pages/agreement/agreement' }) },
    onPrivacy() { wx.navigateTo({ url: '/pages/privacy/privacy' }) },
  },
})
```

- [ ] **Step 2: 改 `mine.wxml`**

把 `ficus-mini/miniprogram/pages/mine/mine.wxml` 整体替换为:

```xml
<view class="page-flex mine" style="padding-top:{{statusBarHeight}}px">
  <view class="topbar">我的</view>
  <scroll-view scroll-y class="scroll-body">
    <form bindsubmit="onSave">
      <view class="profile">
        <button class="profile__avatar-btn" open-type="chooseAvatar" bindchooseavatar="onChooseAvatar">
          <image wx:if="{{_pendingAvatarBase64 || avatar}}" class="profile__avatar"
            src="{{_pendingAvatarBase64 || (avatar ? apiBase + avatar : '')}}" mode="aspectFill"/>
          <view wx:else class="profile__avatar profile__avatar--default">👤</view>
        </button>
        <input class="profile__name" type="nickname" name="nickname" value="{{nickname}}"
          placeholder="点击填写昵称" maxlength="20"/>
        <button class="profile__save" form-type="submit">保存</button>
      </view>
    </form>
    <view class="menu">
      <view wx:for="{{menu}}" wx:key="key" class="menu__item" data-key="{{item.key}}" bindtap="onMenu">
        {{item.label}} <text class="arrow">›</text>
      </view>
    </view>
    <view class="links">
      <view bindtap="onAgreement">用户协议</view>
      <view bindtap="onPrivacy">隐私政策</view>
    </view>
    <view class="about">关于「今日吃啥」v1.0.0</view>
  </scroll-view>
</view>
```

- [ ] **Step 3: 改 `mine.wxss`**

先读 `ficus-mini/miniprogram/pages/mine/mine.wxss`。把现有 `.profile`、`.profile__avatar`、`.profile__name` 相关规则**替换**为下面这块(其余 `.topbar`/`.menu`/`.links`/`.about`/`.page-flex` 等规则保留不动):

```css
.profile { display: flex; flex-direction: column; align-items: center; gap: 16rpx; padding: 32rpx 0; }
.profile__avatar-btn {
  width: 140rpx; height: 140rpx; padding: 0; margin: 0;
  background: transparent; border: none; line-height: 1;
  border-radius: 50%; overflow: hidden;
}
.profile__avatar-btn::after { border: none; }
.profile__avatar { width: 140rpx; height: 140rpx; border-radius: 50%; display: block; }
.profile__avatar--default {
  width: 140rpx; height: 140rpx; border-radius: 50%;
  background: #f0f0f0; color: #bbb; font-size: 64rpx;
  display: flex; align-items: center; justify-content: center;
}
.profile__name {
  font-size: 32rpx; font-weight: 600; text-align: center;
  min-width: 240rpx; padding: 8rpx 24rpx; color: #333;
}
.profile__save {
  font-size: 26rpx; color: #FF6B35; background: transparent;
  padding: 0 24rpx; line-height: 2; border: none;
}
.profile__save::after { border: none; }
```

- [ ] **Step 4: 手动验证(开发者工具)**

确保后端 `npm run dev` 运行中(`data/avatars` 已由 Task 1 创建)。开发者工具打开 `ficus-mini`:
1. 进「我的」页 → 头像显示默认 👤、昵称显示「微信用户」。
2. 点头像 → 选图 → 头像预览更新。
3. 点昵称输入框 → 微信弹出昵称建议 → 填入。
4. 点「保存」→ toast「已保存」;后端 `data/avatars/<id>.png` 出现;刷新页面头像/昵称仍在。
5. 只改昵称(不点头像)保存 → 成功,头像不变。
6. 不改任何东西点保存 → toast「无变化」。

- [ ] **Step 5: 提交**

```bash
git add ficus-mini/miniprogram/pages/mine/mine.ts ficus-mini/miniprogram/pages/mine/mine.wxml ficus-mini/miniprogram/pages/mine/mine.wxss
git commit -m "feat(mini): mine 页 chooseAvatar + nickname 编辑资料"
```

## 收尾验证

- [ ] **Step 1: 后端全量测试**

Run: `cd ficus-server && npm test`
Expected: 全部 PASS(含 static、profile 新增用例)。

- [ ] **Step 2: 后端构建**

Run: `cd ficus-server && npm run build`
Expected: tsc 无错误。确认 `user.ts`/`app.ts`/`migrate.ts` 的 `__dirname` + `path.resolve` 在 dist 下仍解析到 `data/avatars`。

- [ ] **Step 3: 端到端(开发者工具 + 后端)**

`npm run dev` 起后端,开发者工具进 mine 页:选头像 + 填昵称 + 保存 → `data/avatars/<id>.<ext>` 落盘 → 重启小程序后头像/昵称仍正确展示(login 回灌 storage)。

---

## 自检清单(对照 spec)

- [ ] `PUT /user/profile` 入参(nickname/avatarBase64 可选)、zod 校验、空更新 400、500KB 上限、mime 白名单
- [ ] 头像落盘 `data/avatars/<id>.<ext>`,删旧、`/api/static/avatars/*` 免鉴权托管、avatar 字段 `/static/...`
- [ ] `data/avatars` 启动就绪(migrate + createApp 双保险)、`express.json` limit 2mb
- [ ] 前端 login 后存 nickname/avatar;mine 页 form + chooseAvatar + nickname input + 保存按钮
- [ ] 降级:不强制、默认值兜底、只改一项支持
- [ ] 测试:静态托管 2 例、profile 7 例、无 token 401、落盘文件 afterEach 清理
- [ ] 不做:首页引导、强制、审核、裁剪、敏感词、GET /user/me
