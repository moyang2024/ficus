# 设计:ficus-server 接入微信 code2session + HMAC token

- 日期:2026-06-25
- 状态:待实现
- 范围:`ficus-server` 后端认证链路(仅后端,不含小程序端改动)
- 关联:[README 生产化清单](../../ficus-server/README.md) 第 55 行「接入真实微信 `code2session`」

## 背景与现状

当前认证链路(见 [src/routes/auth.ts](../../ficus-server/src/routes/auth.ts)、[src/middleware/auth.ts](../../ficus-server/src/middleware/auth.ts)):

- 登录 `POST /api/auth/login` 在 dev 模式下用 `openid = dev_${code}` 派生身份,upsert `users` 表后返回 `token = dev_${user.id}`;**生产模式直接返回 501 `NOT_IMPL`**。
- 鉴权中间件用正则 `^dev_(\d+)$` 从无状态 token 里提取 userId 查库。任何人猜到 userId 即可伪造身份。

`config.ts` 只有 `port / dev / dbPath`,无微信凭证位;项目坚持零外部依赖(仅 express + zod + better-sqlite3,Node 22 运行时有原生 `fetch`)。测试栈为 vitest + supertest + 内存 SQLite。

## 目标

1. 生产模式调真实微信 `jscode2session`,用换回的 openid 建用户。
2. 用 HMAC 签名 token 替换可猜的 `dev_<id>`,堵住伪造漏洞,且不引入 sessions 表。
3. dev 模式保留 mock,本地与 CI 在无微信凭证下仍可跑通。
4. 微信调用可被测试 mock,不真打线上接口。

## 非目标(YAGNI)

- session_key 持久化(当前业务不需解密加密数据)。
- 昵称/头像采集(归后续独立的「更新资料」接口)。
- token 过期/刷新机制。
- unionid 跨小程序账号合并。

## 设计

### 1. 配置层 — `src/config.ts`

新增三个环境变量字段:

| 字段 | 环境变量 | dev 默认 | 生产 |
|---|---|---|---|
| `wx.appid` | `WX_APPID` | `'dev-appid'` | 必填 |
| `wx.secret` | `WX_SECRET` | `'dev-secret'` | 必填 |
| `tokenSecret` | `TOKEN_SECRET` | `'dev-token-secret'` | 必填 |

启动校验:生产(`config.dev === false`)三者任一为空 → 抛错阻止启动;dev 模式落默认值。

### 2. 微信调用层 — 新增 `src/lib/wx.ts`

```
class WxError extends Error { code: string; httpStatus: number }
code2Session(code: string): Promise<{ openid: string; session_key: string; unionid?: string }>
```

- 用原生 `fetch` 请求 `https://api.weixin.qq.com/sns/jscode2session?appid=&secret=&js_code=&grant_type=authorization_code`。
- 响应体含 `errcode` 且非 0 → 抛 `WxError`,映射如下:

  | errcode | code | httpStatus |
  |---|---|---|
  | `40029` invalid code | `INVALID_CODE` | 401 |
  | `45011` 频率限制 | `RATE_LIMIT` | 429 |
  | `40013` / `40125` 配置错误 | `WX_CONFIG` | 500 |
  | `-1` / 其他 | `WX_UPSTREAM` | 502 |

- `fetch` 网络异常 → 抛 `WxError('WX_NETWORK', 503)`。
- 独立模块,供测试 `vi.mock('../../src/lib/wx')`。

### 3. Token 层 — 新增 `src/lib/token.ts`

```
signToken(userId: number): string            // "v1_<userId>.<hmacHex>"
verifyToken(token: string): number | null    // 签名/格式非法返回 null
```

- HMAC-SHA256,key = `config.tokenSecret`,message = `String(userId)`,输出 hex。
- `verifyToken`:正则 `^v1_(\d+)\.([0-9a-f]+)$` 提取 userId 与签名,重算 HMAC,用 `crypto.timingSafeEqual` 常数时间比较;不一致或格式错返回 null。

### 4. 登录路由 — 改造 `src/routes/auth.ts`

dev/生产行为统一为「login 只换 openid → 发 HMAC token」:

- 入参:用 zod 校验 body;`code` 在**生产必填**(缺失或非 string → 400 `INVALID_CODE`),**dev 模式**缺失时降级为 `'guest'`(冒烟脚本传了 `code:"smoke"` 不受影响,降级仅为本地裸调用便利)。
- openid 来源:`config.dev ? \`dev_${code}\` : (await code2Session(code)).openid`。
- upsert users(沿用现有 `INSERT ... ON CONFLICT(openid) DO UPDATE`),`nickname` 统一默认 `'微信用户'`,`avatar` 走 schema 默认 `''`。**不再造 `测试用户_${code}`。**
- 发 token:`signToken(user.id)`(dev/生产一致)。
- 路由改 async;`try/catch` 捕获 `WxError` → 按其 `httpStatus` 与 `code` 返回 `{ ok:false, code, msg }`;其余异常透传给现有 `errorHandler` 兜底 500。
- 删除生产分支的 501 `NOT_IMPL`。

### 5. 鉴权中间件 — 改造 `src/middleware/auth.ts`

- 用 `userId = verifyToken(token)` 替换 `^dev_(\d+)$` 正则;返回 null → 401 `UNAUTHORIZED`。
- userId 非空 → 查 `users` 表,不存在仍 401;存在则挂 `req.user`(沿用现状)。

### 6. 数据流

```
小程序 wx.login → code
  → POST /api/auth/login {code}
  → (生产) code2Session → openid  |  (dev) openid = dev_<code>
  → upsert users (nickname = '微信用户')
  → signToken(user.id) → { token: "v1_<id>.<hmac>", user }
后续请求  Authorization: Bearer v1_<id>.<hmac>
  → middleware verifyToken → userId → 查库 → req.user
```

## 测试策略

vitest + supertest + 内存库(沿用 [tests/api/helpers.ts](../../ficus-server/tests/api/helpers.ts))。

- **`tests/api/helpers.ts`**:`TEST_TOKEN` 改为 `signToken(1)` 现场签发(导入真实 `signToken`,dev secret 自动生效),其余受保护接口测试零改动。
- **`tests/api/auth.test.ts`**:
  - 更新 dev 登录断言:token 匹配 `/^v1_\d+\.[0-9a-f]+$/`;openid 仍为 `dev_<code>`。
  - 新增生产分组(同文件 `vi.mock('../../src/lib/wx')`):
    - 成功:mock `code2Session` 返回 openid → 200,token 合法、`user.openid` 匹配。
    - 幂等:同 code 两次 → 同一 `user.id`。
    - code 无效:`code2Session` 抛 `WxError('INVALID_CODE', 401)` → 响应 401。
- **新增 `tests/lib/token.test.ts`**:`sign`/`verify` 往返、篡改 userId 或签名 → 返回 null、不同 secret 签出的 token 校验失败。
- **新增 `tests/lib/wx.test.ts`**(轻量):`vi.spyOn(global, 'fetch')` 验证典型 errcode → `WxError` 映射与成功路径解析 openid。

## 文档

- 更新 [README.md](../../ficus-server/README.md):生产化清单第 55 行勾掉本项;新增「环境变量」小节列出 `WX_APPID` / `WX_SECRET` / `TOKEN_SECRET` 及 dev 默认值。

## 风险与取舍

- **HMAC token 无过期**:可被长期持有,泄露后无法吊销。当前 MVP 可接受;后续可加过期 + refresh。
- **secret 管理**:`TOKEN_SECRET` 与 `WX_SECRET` 泄露后果严重,部署需走安全注入(不在本设计实现,但需在部署文档提示)。
- **微信接口可用性**:生产强依赖微信侧,`WxError` 已分类返回;前端需对 401/429/5xx 分别处理。
