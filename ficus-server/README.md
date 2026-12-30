# ficus-server

「今日吃啥」MVP 后端（Node.js + Express + TypeScript + SQLite）。零外部依赖，本地一键跑起。

## 启动

```bash
cd ficus-server
npm install
npm run dev      # tsx 热重载，监听 http://localhost:3000
```

首次启动自动建表 + 写入 40 家种子餐厅，数据库文件 `data/ficus.db`。

## 环境变量

| 变量 | dev 默认 | 生产 | 说明 |
|---|---|---|---|
| `WX_APPID` | `dev-appid` | 必填 | 微信小程序 AppID |
| `WX_SECRET` | `dev-secret` | 必填 | 微信小程序 AppSecret |
| `TOKEN_SECRET` | `dev-token-secret` | 必填 | HMAC 签名 token 用的密钥 |
| `NODE_ENV` | — | `production` | 设为 `production` 即切真实 code2session 并执行启动校验 |

生产模式（`NODE_ENV=production`）启动时若三者任一缺失会直接抛错阻止启动。

## 测试

```bash
npm test         # vitest，全量单测 + API 集成测试
```

## API 速览（前缀 /api）

| 方法 | 路径 | 鉴权 | 说明 |
|---|---|---|---|
| POST | /auth/login | 否 | Mock 登录 → {token, user} |
| GET | /shops/recommend | 是 | 单家推荐 |
| GET | /shops | 是 | 列表/筛选 |
| GET | /shops/:id | 是 | 详情 |
| GET/POST/DELETE | /user/favorites[/:id] | 是 | 收藏 |
| GET/POST/DELETE | /user/blacklist[/:id] | 是 | 黑名单 |
| GET/PUT | /user/preference | 是 | 口味偏好 |
| GET/PUT | /user/health-profile | 是 | 健康档案（自动算 BMR/TDEE） |
| GET/POST/DELETE | /health/meal-records[/:id] | 是 | 三餐记录 |
| GET | /health/today | 是 | 当日热量汇总 |
| POST | /track | 是 | 埋点 |

所有受保护接口需 header：`Authorization: Bearer dev_<userId>`。

## 冒烟脚本（curl）

```bash
# 登录拿 token
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{"code":"smoke"}' | node -e "process.stdin.on('data',d=>console.log(JSON.parse(d).token))")
# 推荐
curl -s "http://localhost:3000/api/shops/recommend?lat=31.2304&lng=121.4737&meal=lunch" -H "Authorization: Bearer $TOKEN"
# 列表
curl -s "http://localhost:3000/api/shops?lat=31.2304&lng=121.4737&sort=rating" -H "Authorization: Bearer $TOKEN"
# 健康档案
curl -s -X PUT http://localhost:3000/api/user/health-profile -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"gender":"male","age":30,"height":175,"weight":70,"activity_level":"moderate","goal":"maintain"}'
```

## 生产化清单（部署前）

- 按需迁移：单实例可用 SQLite（已开 WAL），多实例 / 高写入（埋点表）扛不住时再上 MySQL + Redis（接口/模型已对齐 SQLite）
- ~~接入真实微信 `code2session`（替换 `routes/auth.ts` 的 dev TODO）~~ ✅ 已接入
- 接入腾讯位置服务 API（替换种子为真实 POI）
- 全站 HTTPS + 域名备案 + 合法域名配置
- 敏感数据字段级加密（本地 SQLite 为明文，仅开发态）
