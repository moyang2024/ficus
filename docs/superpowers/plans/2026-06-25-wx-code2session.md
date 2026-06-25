# 微信 code2session 接入 + HMAC token 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `ficus-server` 生产登录从 501 占位换成真实微信 `code2session`,并把可猜的 `dev_<id>` token 换成 HMAC 签名 token,dev 模式保留 mock。

**Architecture:** 新增两个纯模块 `src/lib/wx.ts`(微信 API 调用 + 错误分类)与 `src/lib/token.ts`(HMAC 签名/校验);`config.ts` 增加凭证与生产启动校验;`routes/auth.ts` 与 `middleware/auth.ts` 改为依赖这两个模块。dev/生产共用同一套 token 格式与 login 行为,只在 openid 来源上分叉。零新依赖(Node 22 原生 `fetch` + `crypto`)。

**Tech Stack:** Node.js 22、Express 4、TypeScript 5、zod 3、better-sqlite3、vitest 2 + supertest。

**关联 spec:** [docs/superpowers/specs/2026-06-25-wx-code2session-design.md](../specs/2026-06-25-wx-code2session-design.md)

---

## 文件结构

| 文件 | 责任 | 动作 |
|---|---|---|
| `ficus-server/src/config.ts` | 集中配置 + 生产启动校验 | 修改 |
| `ficus-server/src/lib/token.ts` | HMAC 签名/校验 token | 新建 |
| `ficus-server/src/lib/wx.ts` | 调微信 `code2session` + `WxError` 分类 | 新建 |
| `ficus-server/src/middleware/auth.ts` | Bearer token → 校验 → 挂 `req.user` | 修改 |
| `ficus-server/src/routes/auth.ts` | login:dev/prod 换 openid + 发 token | 修改 |
| `ficus-server/tests/config.test.ts` | 启动校验单测 | 新建 |
| `ficus-server/tests/lib/token.test.ts` | sign/verify 单测 | 新建 |
| `ficus-server/tests/lib/wx.test.ts` | errcode 映射单测 | 新建 |
| `ficus-server/tests/api/helpers.ts` | `TEST_TOKEN` 改用 `signToken(1)` | 修改 |
| `ficus-server/tests/api/auth.test.ts` | 断言更新 + 生产分组(vi.mock wx) | 修改 |
| `ficus-server/README.md` | 清单勾选 + 环境变量说明 | 修改 |

任务按依赖排序,每个 task 结束时全量测试仍绿。命令默认在 `ficus-server/` 下执行;`npx vitest run <file>` 跑单文件,`npm test` 跑全量。

---

## Task 1: 配置层与生产启动校验

**Files:**
- Modify: `ficus-server/src/config.ts`
- Test: `ficus-server/tests/config.test.ts`(Create)

- [ ] **Step 1: 写失败测试**

创建 `ficus-server/tests/config.test.ts`:

```ts
import { describe, it, expect, afterEach, vi } from 'vitest'

const original = { ...process.env }

describe('config 启动校验', () => {
  afterEach(() => {
    process.env = { ...original }
  })

  it('生产模式缺凭证抛错', async () => {
    process.env.NODE_ENV = 'production'
    delete process.env.WX_APPID
    delete process.env.WX_SECRET
    delete process.env.TOKEN_SECRET
    vi.resetModules()
    await expect(import('../../src/config')).rejects.toThrow(/WX_APPID/)
  })

  it('生产模式凭证齐全不抛错且 dev=false', async () => {
    process.env.NODE_ENV = 'production'
    process.env.WX_APPID = 'real-appid'
    process.env.WX_SECRET = 'real-secret'
    process.env.TOKEN_SECRET = 'real-token-secret'
    vi.resetModules()
    const mod = await import('../../src/config')
    expect(mod.config.dev).toBe(false)
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `cd ficus-server && npx vitest run tests/config.test.ts`
Expected: FAIL(当前 config 无校验,第二个用例可能通过但第一个不抛错 → 失败)。

- [ ] **Step 3: 写实现**

把 `ficus-server/src/config.ts` 整体替换为:

```ts
export const config = {
  port: Number(process.env.PORT) || 3000,
  dev: process.env.NODE_ENV !== 'production', // dev 模式启用 Mock 登录
  dbPath: process.env.DB_PATH || 'data/ficus.db',
  wx: {
    appid: process.env.WX_APPID || 'dev-appid',
    secret: process.env.WX_SECRET || 'dev-secret',
  },
  tokenSecret: process.env.TOKEN_SECRET || 'dev-token-secret',
}

if (!config.dev) {
  const required = ['WX_APPID', 'WX_SECRET', 'TOKEN_SECRET'] as const
  const missing = required.filter((k) => !process.env[k])
  if (missing.length) {
    throw new Error(`生产环境缺少环境变量:${missing.join(', ')}`)
  }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `cd ficus-server && npx vitest run tests/config.test.ts`
Expected: PASS(2 用例全过)。

- [ ] **Step 5: 跑全量确认无回归**

Run: `cd ficus-server && npm test`
Expected: PASS(其余测试不受影响,dev 模式默认值不变)。

- [ ] **Step 6: 提交**

```bash
git add ficus-server/src/config.ts ficus-server/tests/config.test.ts
git commit -m "feat(server): config 增加微信凭证与生产启动校验"
```

## Task 2: Token 层(HMAC 签名/校验)

**Files:**
- Create: `ficus-server/src/lib/token.ts`
- Test: `ficus-server/tests/lib/token.test.ts`(Create)

- [ ] **Step 1: 写失败测试**

创建 `ficus-server/tests/lib/token.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest'
import { signToken, verifyToken } from '../../src/lib/token'
import { config } from '../../src/config'

describe('token', () => {
  const original = config.tokenSecret
  afterEach(() => {
    config.tokenSecret = original
  })

  it('sign/verify 往返', () => {
    const token = signToken(42)
    expect(token).toMatch(/^v1_42\.[0-9a-f]+$/)
    expect(verifyToken(token)).toBe(42)
  })

  it('格式非法返回 null', () => {
    expect(verifyToken('dev_1')).toBeNull()
    expect(verifyToken('garbage')).toBeNull()
    expect(verifyToken('v1_1')).toBeNull()
  })

  it('篡改 userId 返回 null', () => {
    const token = signToken(1)
    const sig = token.split('.')[1]
    expect(verifyToken(`v1_999.${sig}`)).toBeNull()
  })

  it('篡改签名返回 null', () => {
    const token = signToken(1)
    expect(verifyToken(`${token}deadbeef`)).toBeNull()
  })

  it('不同 secret 校验失败', () => {
    const token = signToken(1)
    config.tokenSecret = 'other-secret'
    expect(verifyToken(token)).toBeNull()
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `cd ficus-server && npx vitest run tests/lib/token.test.ts`
Expected: FAIL(`signToken`/`verifyToken` 未定义,无法导入)。

- [ ] **Step 3: 写实现**

创建 `ficus-server/src/lib/token.ts`:

```ts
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
```

- [ ] **Step 4: 跑测试确认通过**

Run: `cd ficus-server && npx vitest run tests/lib/token.test.ts`
Expected: PASS(5 用例全过)。

- [ ] **Step 5: 跑全量确认无回归**

Run: `cd ficus-server && npm test`
Expected: PASS。

- [ ] **Step 6: 提交**

```bash
git add ficus-server/src/lib/token.ts ficus-server/tests/lib/token.test.ts
git commit -m "feat(server): 新增 HMAC token 签名/校验模块"
```

## Task 3: 微信 code2session 调用层

**Files:**
- Create: `ficus-server/src/lib/wx.ts`
- Test: `ficus-server/tests/lib/wx.test.ts`(Create)

- [ ] **Step 1: 写失败测试**

创建 `ficus-server/tests/lib/wx.test.ts`:

```ts
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { code2Session, WxError } from '../../src/lib/wx'

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

describe('code2Session', () => {
  const fetchSpy = vi.spyOn(global, 'fetch')

  beforeEach(() => fetchSpy.mockReset())
  afterEach(() => fetchSpy.mockRestore())

  it('成功解析 openid + session_key', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ openid: 'oABC', session_key: 'sk', unionid: 'u1' }))
    const r = await code2Session('the-code')
    expect(r.openid).toBe('oABC')
    expect(r.session_key).toBe('sk')
    expect(r.unionid).toBe('u1')
    expect(fetchSpy.mock.calls[0][0]).toContain('js_code=the-code')
  })

  it('40029 → INVALID_CODE / 401', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ errcode: 40029, errmsg: 'invalid code' }))
    await expect(code2Session('bad')).rejects.toMatchObject({ code: 'INVALID_CODE', httpStatus: 401 })
  })

  it('45011 → RATE_LIMIT / 429', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ errcode: 45011, errmsg: 'rate limit' }))
    await expect(code2Session('x')).rejects.toMatchObject({ code: 'RATE_LIMIT', httpStatus: 429 })
  })

  it('40013 → WX_CONFIG / 500', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ errcode: 40013, errmsg: 'invalid appid' }))
    await expect(code2Session('x')).rejects.toMatchObject({ code: 'WX_CONFIG', httpStatus: 500 })
  })

  it('未知 errcode → WX_UPSTREAM / 502', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ errcode: -1, errmsg: 'system busy' }))
    await expect(code2Session('x')).rejects.toMatchObject({ code: 'WX_UPSTREAM', httpStatus: 502 })
  })

  it('网络异常 → WX_NETWORK / 503', async () => {
    fetchSpy.mockRejectedValue(new Error('network'))
    await expect(code2Session('x')).rejects.toMatchObject({ code: 'WX_NETWORK', httpStatus: 503 })
  })

  it('抛出的是 WxError 实例', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({ errcode: 40029, errmsg: 'invalid code' }))
    await expect(code2Session('x')).rejects.toBeInstanceOf(WxError)
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `cd ficus-server && npx vitest run tests/lib/wx.test.ts`
Expected: FAIL(`code2Session`/`WxError` 未定义)。

- [ ] **Step 3: 写实现**

创建 `ficus-server/src/lib/wx.ts`:

```ts
import { config } from '../config'

export class WxError extends Error {
  constructor(
    public code: string,
    public httpStatus: number,
    msg?: string,
  ) {
    super(msg || code)
    this.name = 'WxError'
  }
}

interface Code2SessionSuccess {
  openid: string
  session_key: string
  unionid?: string
}

function mapErrcode(errcode: number, errmsg: string): WxError {
  switch (errcode) {
    case 40029:
      return new WxError('INVALID_CODE', 401, '微信 code 无效或已过期')
    case 45011:
      return new WxError('RATE_LIMIT', 429, '登录过于频繁,请稍后再试')
    case 40013:
    case 40125:
      return new WxError('WX_CONFIG', 500, '微信凭证配置错误')
    default:
      return new WxError('WX_UPSTREAM', 502, `微信服务异常:${errmsg}`)
  }
}

/** 用 wx.login 拿到的 code 换 openid + session_key */
export async function code2Session(code: string): Promise<Code2SessionSuccess> {
  const url =
    `https://api.weixin.qq.com/sns/jscode2session` +
    `?appid=${encodeURIComponent(config.wx.appid)}` +
    `&secret=${encodeURIComponent(config.wx.secret)}` +
    `&js_code=${encodeURIComponent(code)}` +
    `&grant_type=authorization_code`

  let resp: Response
  try {
    resp = await fetch(url)
  } catch {
    throw new WxError('WX_NETWORK', 503, '微信网络请求失败')
  }

  const data = (await resp.json()) as Partial<Code2SessionSuccess> & { errcode?: number; errmsg?: string }
  if (typeof data.errcode === 'number' && data.errcode !== 0) {
    throw mapErrcode(data.errcode, data.errmsg || '')
  }
  if (!data.openid || !data.session_key) {
    throw new WxError('WX_UPSTREAM', 502, '微信返回数据异常')
  }
  return { openid: data.openid, session_key: data.session_key, unionid: data.unionid }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `cd ficus-server && npx vitest run tests/lib/wx.test.ts`
Expected: PASS(7 用例全过)。

- [ ] **Step 5: 跑全量确认无回归**

Run: `cd ficus-server && npm test`
Expected: PASS。

- [ ] **Step 6: 提交**

```bash
git add ficus-server/src/lib/wx.ts ficus-server/tests/lib/wx.test.ts
git commit -m "feat(server): 新增微信 code2session 调用与错误分类"
```

## Task 4: 鉴权中间件改用 verifyToken + 测试 helper 同步

> 此 task 把 middleware 从 `^dev_(\d+)$` 正则切到 `verifyToken`,同时把 `TEST_TOKEN` 改成 `signToken(1)`。两者必须同一次提交,否则受保护接口测试会 401。dev login 此刻仍发 `dev_<id>`,但没有任何测试用「dev login 产出的 token」去打受保护接口,故全量保持绿色。

**Files:**
- Modify: `ficus-server/src/middleware/auth.ts`
- Modify: `ficus-server/tests/api/helpers.ts:1-27`

- [ ] **Step 1: 改 middleware**

把 `ficus-server/src/middleware/auth.ts` 整体替换为:

```ts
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
```

- [ ] **Step 2: 改 helpers 的 TEST_TOKEN**

在 `ficus-server/tests/api/helpers.ts` 顶部 import 区追加:

```ts
import { signToken } from '../../src/lib/token'
```

并把第 27 行:

```ts
export const TEST_TOKEN = 'dev_1'
```

改为:

```ts
export const TEST_TOKEN = signToken(1)
```

- [ ] **Step 3: 跑全量确认通过**

Run: `cd ficus-server && npm test`
Expected: PASS。`tests/api/auth.test.ts` 仍绿(dev login 返回 `dev_<id>`,断言 `^dev_\d+$` 仍成立;受保护接口用新的 `signToken(1)` 通过 middleware)。

- [ ] **Step 4: 提交**

```bash
git add ficus-server/src/middleware/auth.ts ficus-server/tests/api/helpers.ts
git commit -m "refactor(server): 鉴权中间件改用 HMAC verifyToken"
```

## Task 5: 登录路由接入 code2session + 发 HMAC token

**Files:**
- Modify: `ficus-server/src/routes/auth.ts`
- Modify(test): `ficus-server/tests/api/auth.test.ts`(整体替换)

- [ ] **Step 1: 改测试(先红)**

把 `ficus-server/tests/api/auth.test.ts` 整体替换为:

```ts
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
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `cd ficus-server && npx vitest run tests/api/auth.test.ts`
Expected: FAIL(路由仍发 `dev_<id>` token,首条 `v1_` 断言不过;生产分支尚未实现)。

- [ ] **Step 3: 写实现**

把 `ficus-server/src/routes/auth.ts` 整体替换为:

```ts
import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/connection'
import { config } from '../config'
import { signToken } from '../lib/token'
import { code2Session, WxError } from '../lib/wx'

export const authRouter = Router()

const LoginBody = z.object({ code: z.string().min(1) })

authRouter.post('/login', async (req, res) => {
  const parsed = LoginBody.safeParse(req.body)
  let code: string
  if (parsed.success) {
    code = parsed.data.code
  } else if (config.dev) {
    code = 'guest'
  } else {
    return res.status(400).json({ ok: false, code: 'INVALID_CODE', msg: '缺少 code' })
  }

  let openid: string
  try {
    openid = config.dev ? `dev_${code}` : (await code2Session(code)).openid
  } catch (e) {
    if (e instanceof WxError) {
      return res.status(e.httpStatus).json({ ok: false, code: e.code, msg: e.message })
    }
    throw e
  }

  const db = getDb()
  db.prepare(
    `INSERT INTO users (openid, nickname, avatar) VALUES (?, '微信用户', '')
     ON CONFLICT(openid) DO UPDATE SET openid = openid`,
  ).run(openid)
  const user = db.prepare('SELECT * FROM users WHERE openid = ?').get(openid)
  res.json({ ok: true, token: signToken((user as { id: number }).id), user })
})
```

- [ ] **Step 4: 跑测试确认通过**

Run: `cd ficus-server && npx vitest run tests/api/auth.test.ts`
Expected: PASS(6 用例全过)。

- [ ] **Step 5: 跑全量确认无回归**

Run: `cd ficus-server && npm test`
Expected: PASS。

- [ ] **Step 6: 提交**

```bash
git add ficus-server/src/routes/auth.ts ficus-server/tests/api/auth.test.ts
git commit -m "feat(server): 登录接入微信 code2session 并签发 HMAC token"
```

## Task 6: 文档(README)

**Files:**
- Modify: `ficus-server/README.md`

- [ ] **Step 1: 勾选生产化清单**

在 `ficus-server/README.md` 把第 55 行:

```markdown
- 接入真实微信 `code2session`（替换 `routes/auth.ts` 的 dev TODO）
```

改为:

```markdown
- ~~接入真实微信 `code2session`（替换 `routes/auth.ts` 的 dev TODO）~~ ✅ 已接入
```

- [ ] **Step 2: 增补环境变量说明**

在「## 启动」小节代码块之后(第 13 行「首次启动…」之前)插入:

```markdown
## 环境变量

| 变量 | dev 默认 | 生产 | 说明 |
|---|---|---|---|
| `WX_APPID` | `dev-appid` | 必填 | 微信小程序 AppID |
| `WX_SECRET` | `dev-secret` | 必填 | 微信小程序 AppSecret |
| `TOKEN_SECRET` | `dev-token-secret` | 必填 | HMAC 签名 token 用的密钥 |
| `NODE_ENV` | — | `production` | 设为 `production` 即切真实 code2session 并执行启动校验 |

生产模式(`NODE_ENV=production`)启动时若三者任一缺失会直接抛错阻止启动。
```

- [ ] **Step 3: 提交**

```bash
git add ficus-server/README.md
git commit -m "docs(server): README 勾选 code2session 并补充环境变量"
```

---

## 收尾验证

- [ ] **Step 1: 全量测试**

Run: `cd ficus-server && npm test`
Expected: 全部 PASS(config / token / wx / api 全套)。

- [ ] **Step 2: 类型与产物构建**

Run: `cd ficus-server && npm run build`
Expected: tsc 无类型错误,产出 `dist/`。重点确认 `crypto` 的 `createHmac`/`timingSafeEqual`、`fetch` 的 `Response` 类型在 Node 22 下被正确识别(`@types/node ^22` 已在 devDependencies)。

- [ ] **Step 3: 本地冒烟(dev 模式)**

Run(分两个终端):

```bash
cd ficus-server && npm run dev
# 另一终端
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"code":"smoke"}' | node -e "process.stdin.on('data',d=>console.log(JSON.parse(d).token))")
curl -s "http://localhost:3000/api/shops/recommend?lat=31.2304&lng=121.4737&meal=lunch" -H "Authorization: Bearer $TOKEN"
```

Expected: token 形如 `v1_<id>.<hex>`;推荐接口返回 200 + JSON(确认新 token 通过 middleware)。

---

## 自检清单(实现完成后逐条对照 spec)

- [ ] `config.ts` 含 `wx.appid/wx.secret/tokenSecret`,生产启动校验生效
- [ ] `src/lib/token.ts` `signToken`/`verifyToken`,常数时间比较
- [ ] `src/lib/wx.ts` `code2Session` + `WxError`,errcode → httpStatus 映射齐全(40029/45011/40013/40125/其他/网络)
- [ ] `routes/auth.ts`:dev/生产 openid 分叉、zod 校验、`signToken`、`WxError` 映射、删 501、nickname='微信用户'
- [ ] `middleware/auth.ts`:`verifyToken` 替换正则
- [ ] 测试:token 往返/篡改、wx errcode 映射、auth dev+生产(login 成功/幂等/缺 code/INVALID_CODE)全过
- [ ] README 清单勾选 + 环境变量
- [ ] 未做(YAGNI):session_key 持久化、昵称头像采集、token 过期、unionid 合并
