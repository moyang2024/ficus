# ficus-server 后端实现计划（Plan 1）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用 Node.js + Express + TypeScript + SQLite 实现「今日吃啥」MVP 后端 API，含 Mock 登录、餐厅推荐/热量算法、用户偏好/收藏/黑名单/健康档案/三餐记录/埋点，全部 TDD 且可独立 curl 验收。

**Architecture:** 分层 —— `db/`(SQLite) → `lib/`(纯函数算法: calorie/geo/recommend) → `cache/`(TTL Map) → `middleware/`(auth/error) → `routes/`(REST)。Express app 工厂与启动入口分离，便于 supertest 集成测试。算法为纯函数，单测保证推荐逻辑与热量误差≤5%。

**Tech Stack:** Node.js, Express 4, TypeScript 5, better-sqlite3, zod(校验), Vitest + supertest。端口 3000。

---

## 文件结构

```
ficus-server/
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── data/.gitkeep              # ficus.db 运行时生成（已 gitignore）
├── src/
│   ├── index.ts               # 启动入口
│   ├── app.ts                 # Express app 工厂（测试用）
│   ├── config.ts              # 配置
│   ├── types.ts               # 共享类型
│   ├── db/{connection,schema.sql,migrate,seed}.ts
│   ├── lib/{calorie,geo,recommend}.ts
│   ├── cache.ts
│   ├── middleware/{auth,error}.ts
│   └── routes/{auth,shops,user,health,track}.ts
└── tests/
    ├── lib/{calorie,geo,recommend,cache}.test.ts
    └── api/{auth,shops,user,health,track}.test.ts
```

---

## Task 1: 项目脚手架 + Express hello + Vitest

**Files:**
- Create: `ficus-server/package.json`
- Create: `ficus-server/tsconfig.json`
- Create: `ficus-server/vitest.config.ts`
- Create: `ficus-server/src/config.ts`
- Create: `ficus-server/src/app.ts`
- Create: `ficus-server/src/index.ts`
- Create: `ficus-server/tests/api/health.test.ts`
- Create: `ficus-server/data/.gitkeep`

- [ ] **Step 1: 初始化 package.json**

Create `ficus-server/package.json`:

```json
{
  "name": "ficus-server",
  "version": "1.0.0",
  "private": true,
  "type": "commonjs",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc -p tsconfig.json",
    "start": "node dist/index.js",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "better-sqlite3": "^11.3.0",
    "express": "^4.21.0",
    "zod": "^3.23.8"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.11",
    "@types/express": "^4.17.21",
    "@types/node": "^22.0.0",
    "@types/supertest": "^6.0.2",
    "supertest": "^7.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.6.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: tsconfig.json**

Create `ficus-server/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2021",
    "module": "CommonJS",
    "moduleResolution": "Node",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src/**/*.ts"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

- [ ] **Step 3: vitest.config.ts**

Create `ficus-server/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 10000,
  },
})
```

- [ ] **Step 4: config.ts**

Create `ficus-server/src/config.ts`:

```ts
export const config = {
  port: Number(process.env.PORT) || 3000,
  dev: process.env.NODE_ENV !== 'production', // dev 模式启用 Mock 登录
  dbPath: process.env.DB_PATH || 'data/ficus.db',
}
```

- [ ] **Step 5: app.ts（app 工厂 + 健康检查路由）**

Create `ficus-server/src/app.ts`:

```ts
import express from 'express'

export function createApp() {
  const app = express()
  app.use(express.json())
  app.get('/api/health', (_req, res) => res.json({ ok: true }))
  return app
}
```

- [ ] **Step 6: index.ts（启动入口）**

Create `ficus-server/src/index.ts`:

```ts
import { createApp } from './app'
import { config } from './config'

const app = createApp()
app.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(`ficus-server listening on http://localhost:${config.port}`)
})
```

- [ ] **Step 7: 占位 .gitkeep**

Create `ficus-server/data/.gitkeep` (空文件)。

- [ ] **Step 8: 写健康检查测试**

Create `ficus-server/tests/api/health.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app'

describe('GET /api/health', () => {
  it('returns ok', async () => {
    const res = await request(createApp()).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true })
  })
})
```

- [ ] **Step 9: 安装依赖并跑测试**

Run:
```bash
cd ficus-server && npm install
```
Expected: 安装成功，无错误。

Run:
```bash
npm test
```
Expected: 1 test passed (`GET /api/health returns ok`)。

- [ ] **Step 10: 提交**

```bash
cd .. && git add ficus-server/package.json ficus-server/tsconfig.json ficus-server/vitest.config.ts ficus-server/src ficus-server/tests ficus-server/data/.gitkeep
git commit -m "feat(server): 项目脚手架 + Express 健康检查 + Vitest"
```

---

## Task 2: SQLite 连接 + Schema + 迁移

**Files:**
- Create: `ficus-server/src/types.ts`
- Create: `ficus-server/src/db/connection.ts`
- Create: `ficus-server/src/db/schema.sql`
- Create: `ficus-server/src/db/migrate.ts`
- Test: `ficus-server/tests/db/migrate.test.ts`

- [ ] **Step 1: 共享类型**

Create `ficus-server/src/types.ts`:

```ts
export interface User {
  id: number
  openid: string
  nickname: string
  avatar: string
  created_at: string
}

export interface Shop {
  id: number
  name: string
  cuisine: string
  rating: number
  avg_price: number
  lat: number
  lng: number
  address: string
  business_hours: string
  health_tags: string[]      // 存 JSON 字符串，读取时 parse
  signature_dishes: SignatureDish[]
  featured_tags: string[]
}

export interface SignatureDish {
  name: string
  calories: number
}

export type MealType = 'breakfast' | 'lunch' | 'dinner'
export type Gender = 'male' | 'female'
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active'
export type Goal = 'lose' | 'gain' | 'maintain'

export interface Preference {
  user_id: number
  avoid_ingredients: string[]
  preferred_cuisines: string[]
  budget: number
}

export interface HealthProfile {
  user_id: number
  gender: Gender
  age: number
  height: number   // cm
  weight: number   // kg
  activity_level: ActivityLevel
  goal: Goal
  bmr: number
  tdee: number
  calorie_target: number
}

export interface MealRecord {
  id: number
  user_id: number
  meal_type: MealType
  food_name: string
  calories: number
  record_date: string  // YYYY-MM-DD
  created_at: string
}
```

- [ ] **Step 2: schema.sql**

Create `ficus-server/src/db/schema.sql`:

```sql
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  openid TEXT UNIQUE NOT NULL,
  nickname TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  cuisine TEXT NOT NULL,
  rating REAL NOT NULL,
  avg_price REAL NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  address TEXT NOT NULL,
  business_hours TEXT NOT NULL,
  health_tags TEXT NOT NULL DEFAULT '[]',
  signature_dishes TEXT NOT NULL DEFAULT '[]',
  featured_tags TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS user_favorites (
  user_id INTEGER NOT NULL,
  shop_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, shop_id)
);

CREATE TABLE IF NOT EXISTS user_blacklist (
  user_id INTEGER NOT NULL,
  shop_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, shop_id)
);

CREATE TABLE IF NOT EXISTS preferences (
  user_id INTEGER PRIMARY KEY,
  avoid_ingredients TEXT NOT NULL DEFAULT '[]',
  preferred_cuisines TEXT NOT NULL DEFAULT '[]',
  budget REAL NOT NULL DEFAULT 50
);

CREATE TABLE IF NOT EXISTS health_profile (
  user_id INTEGER PRIMARY KEY,
  gender TEXT NOT NULL,
  age INTEGER NOT NULL,
  height REAL NOT NULL,
  weight REAL NOT NULL,
  activity_level TEXT NOT NULL,
  goal TEXT NOT NULL,
  bmr REAL NOT NULL,
  tdee REAL NOT NULL,
  calorie_target REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS meal_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  meal_type TEXT NOT NULL,
  food_name TEXT NOT NULL,
  calories REAL NOT NULL,
  record_date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS track_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  event TEXT NOT NULL,
  props TEXT NOT NULL DEFAULT '{}',
  ts TEXT NOT NULL DEFAULT (datetime('now'))
);
```

- [ ] **Step 3: connection.ts（单例 + 内存模式开关）**

Create `ficus-server/src/db/connection.ts`:

```ts
import Database from 'better-sqlite3'
import { config } from '../config'

let dbInstance: Database.Database | null = null

export function getDb(): Database.Database {
  if (!dbInstance) {
    dbInstance = new Database(config.dbPath)
    dbInstance.pragma('journal_mode = WAL')
  }
  return dbInstance
}

/** 测试注入内存库 */
export function setDb(db: Database.Database) {
  dbInstance = db
}

/** 测试重置 */
export function resetDb() {
  if (dbInstance) dbInstance.close()
  dbInstance = null
}
```

- [ ] **Step 4: migrate.ts**

Create `ficus-server/src/db/migrate.ts`:

```ts
import { readFileSync } from 'fs'
import { join } from 'path'
import type Database from 'better-sqlite3'

export function migrate(db: Database.Database) {
  // package.json type=commonjs，tsx 与 tsc 均提供 __dirname；schema.sql 与本文件同目录
  const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf8')
  db.exec(sql)
}
```

> schema.sql 与 migrate 同目录；`tsc` 编译后 schema.sql 不会自动拷到 dist，故 Task 12 的 build 脚本会显式拷贝。

- [ ] **Step 5: 写迁移测试（内存库建表后可查 sqlite_master）**

Create `ficus-server/tests/db/migrate.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import Database from 'better-sqlite3'
import { readFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

function freshDb() {
  const db = new Database(':memory:')
  const sql = readFileSync(join(__dirname, '../../src/db/schema.sql'), 'utf8')
  db.exec(sql)
  return db
}

describe('schema migration', () => {
  it('creates all 8 tables', () => {
    const db = freshDb()
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all() as { name: string }[]
    const names = tables.map((t) => t.name)
    for (const t of [
      'users', 'shops', 'user_favorites', 'user_blacklist',
      'preferences', 'health_profile', 'meal_records', 'track_events',
    ]) {
      expect(names).toContain(t)
    }
    db.close()
  })
})
```

- [ ] **Step 6: 跑测试**

Run:
```bash
npm test
```
Expected: health.test 与 migrate.test 全部通过（2 个 describe）。

- [ ] **Step 7: 提交**

```bash
git add ficus-server/src/types.ts ficus-server/src/db ficus-server/tests/db
git commit -m "feat(server): SQLite 连接 + schema(8表) + 迁移"
```

---

## Task 3: 热量算法（Mifflin-St Jeor）— TDD

**Files:**
- Create: `ficus-server/src/lib/calorie.ts`
- Test: `ficus-server/tests/lib/calorie.test.ts`

- [ ] **Step 1: 写失败测试（已知数值）**

Create `ficus-server/tests/lib/calorie.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { calcBMR, calcTDEE, calcCalorieTarget, computeHealthProfile } from '../../src/lib/calorie'

describe('calcBMR (Mifflin-St Jeor)', () => {
  it('male: 70kg/175cm/30y', () => {
    // 10*70 + 6.25*175 - 5*30 + 5 = 1648.75
    expect(calcBMR('male', 70, 175, 30)).toBeCloseTo(1648.75, 2)
  })
  it('female: 60kg/165cm/28y', () => {
    // 10*60 + 6.25*165 - 5*28 - 161 = 1330.25
    expect(calcBMR('female', 60, 165, 28)).toBeCloseTo(1330.25, 2)
  })
})

describe('calcTDEE', () => {
  it('moderate factor 1.55', () => {
    expect(calcTDEE(1648.75, 'moderate')).toBeCloseTo(2555.56, 1)
  })
  it('light factor 1.375', () => {
    expect(calcTDEE(1330.25, 'light')).toBeCloseTo(1829.09, 1)
  })
})

describe('calcCalorieTarget', () => {
  it('maintain = tdee', () => {
    expect(calcCalorieTarget(2555.56, 'maintain')).toBeCloseTo(2555.56, 1)
  })
  it('lose = tdee*0.8', () => {
    expect(calcCalorieTarget(1829.09, 'lose')).toBeCloseTo(1463.27, 1)
  })
  it('gain = tdee*1.1', () => {
    expect(calcCalorieTarget(2000, 'gain')).toBeCloseTo(2200, 1)
  })
})

describe('computeHealthProfile', () => {
  it('returns bmr/tdee/target for male maintain', () => {
    const r = computeHealthProfile({ gender: 'male', age: 30, height: 175, weight: 70, activity_level: 'moderate', goal: 'maintain' })
    expect(r.bmr).toBeCloseTo(1648.75, 1)
    expect(r.tdee).toBeCloseTo(2555.56, 1)
    expect(r.calorie_target).toBeCloseTo(2555.56, 1)
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run:
```bash
npm test -- calorie
```
Expected: FAIL（`Cannot find module '../../src/lib/calorie'`）。

- [ ] **Step 3: 实现**

Create `ficus-server/src/lib/calorie.ts`:

```ts
import type { ActivityLevel, Gender, Goal } from '../types'

const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
}

const GOAL_FACTOR: Record<Goal, number> = {
  lose: 0.8,
  gain: 1.1,
  maintain: 1.0,
}

export function calcBMR(gender: Gender, weightKg: number, heightCm: number, age: number): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return gender === 'male' ? base + 5 : base - 161
}

export function calcTDEE(bmr: number, activityLevel: ActivityLevel): number {
  return bmr * ACTIVITY_FACTOR[activityLevel]
}

export function calcCalorieTarget(tdee: number, goal: Goal): number {
  return tdee * GOAL_FACTOR[goal]
}

export interface HealthInput {
  gender: Gender
  age: number
  height: number
  weight: number
  activity_level: ActivityLevel
  goal: Goal
}

export function computeHealthProfile(input: HealthInput) {
  const bmr = calcBMR(input.gender, input.weight, input.height, input.age)
  const tdee = calcTDEE(bmr, input.activity_level)
  const calorie_target = calcCalorieTarget(tdee, input.goal)
  return { bmr, tdee, calorie_target }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run:
```bash
npm test -- calorie
```
Expected: 全部 PASS（9 个 test）。

- [ ] **Step 5: 提交**

```bash
git add ficus-server/src/lib/calorie.ts ficus-server/tests/lib/calorie.test.ts
git commit -m "feat(server): Mifflin-St Jeor 热量算法 + 单测"
```

---

## Task 4: Haversine 距离 — TDD

**Files:**
- Create: `ficus-server/src/lib/geo.ts`
- Test: `ficus-server/tests/lib/geo.test.ts`

- [ ] **Step 1: 写失败测试**

Create `ficus-server/tests/lib/geo.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { haversineKm } from '../../src/lib/geo'

describe('haversineKm', () => {
  it('same point = 0', () => {
    expect(haversineKm(31.23, 121.47, 31.23, 121.47)).toBe(0)
  })
  it('1 degree longitude at equator ≈ 111km', () => {
    const d = haversineKm(0, 0, 0, 1)
    expect(d).toBeGreaterThan(100)
    expect(d).toBeLessThan(120)
  })
  it('Shanghai→Beijing ≈ 1067km', () => {
    const d = haversineKm(31.23, 121.47, 39.90, 116.40)
    expect(d).toBeGreaterThan(1000)
    expect(d).toBeLessThan(1150)
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run:
```bash
npm test -- geo
```
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现**

Create `ficus-server/src/lib/geo.ts`:

```ts
const R_KM = 6371
const toRad = (deg: number) => (deg * Math.PI) / 180

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R_KM * c
}
```

- [ ] **Step 4: 跑测试确认通过**

Run:
```bash
npm test -- geo
```
Expected: 3 PASS。

- [ ] **Step 5: 提交**

```bash
git add ficus-server/src/lib/geo.ts ficus-server/tests/lib/geo.test.ts
git commit -m "feat(server): Haversine 距离计算 + 单测"
```

---

## Task 5: TTL 内存缓存 — TDD

**Files:**
- Create: `ficus-server/src/cache.ts`
- Test: `ficus-server/tests/lib/cache.test.ts`

- [ ] **Step 1: 写失败测试**

Create `ficus-server/tests/lib/cache.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { TTLCache } from '../../src/cache'

describe('TTLCache', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('set/get within TTL', () => {
    const c = new TTLCache<string>(1000)
    c.set('k', 'v')
    expect(c.get('k')).toBe('v')
  })
  it('returns undefined after expiry', () => {
    const c = new TTLCache<string>(1000)
    c.set('k', 'v')
    vi.advanceTimersByTime(1001)
    expect(c.get('k')).toBeUndefined()
  })
  it('has/delete', () => {
    const c = new TTLCache<string>(1000)
    c.set('k', 'v')
    expect(c.has('k')).toBe(true)
    c.delete('k')
    expect(c.has('k')).toBe(false)
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run:
```bash
npm test -- cache
```
Expected: FAIL。

- [ ] **Step 3: 实现**

Create `ficus-server/src/cache.ts`:

```ts
interface Entry<V> {
  value: V
  expiresAt: number
}

export class TTLCache<V> {
  private store = new Map<string, Entry<V>>()
  constructor(private ttlMs: number) {}

  set(key: string, value: V): void {
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs })
  }

  get(key: string): V | undefined {
    const entry = this.store.get(key)
    if (!entry) return undefined
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key)
      return undefined
    }
    return entry.value
  }

  has(key: string): boolean {
    return this.get(key) !== undefined
  }

  delete(key: string): void {
    this.store.delete(key)
  }

  clear(): void {
    this.store.clear()
  }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run:
```bash
npm test -- cache
```
Expected: 3 PASS。

- [ ] **Step 5: 提交**

```bash
git add ficus-server/src/cache.ts ficus-server/tests/lib/cache.test.ts
git commit -m "feat(server): TTL 内存缓存（替代 Redis）"
```

---

## Task 6: 加权推荐算法 — TDD

**Files:**
- Create: `ficus-server/src/lib/recommend.ts`
- Test: `ficus-server/tests/lib/recommend.test.ts`

- [ ] **Step 1: 写失败测试**

Create `ficus-server/tests/lib/recommend.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { scoreShop, recommend } from '../../src/lib/recommend'
import type { Shop } from '../../src/types'

const baseShop = (over: Partial<Shop> = {}): Shop => ({
  id: 1, name: 'x', cuisine: '日料', rating: 5, avg_price: 50,
  lat: 0, lng: 0, address: '', business_hours: '',
  health_tags: [], signature_dishes: [], featured_tags: [],
  ...over,
})

const ctx = {
  userLat: 0, userLng: 0, budget: 50,
  preferredCuisines: ['日料'], avoidCuisines: [],
  blacklistShopIds: [], maxDistanceKm: 3,
}

describe('scoreShop', () => {
  it('perfect match → 1.0', () => {
    // 同坐标 dist=0 → distanceScore 1; preferred 命中 → 1; rating 5 → 1; exact budget → 1
    expect(scoreShop(baseShop(), ctx)).toBeCloseTo(1.0, 2)
  })
  it('partial match → 0.65', () => {
    // dist 0; preferred 空 → 0.5; rating 2.5 → 0.5; avg 75 vs budget 50 → 0.5
    const c = { ...ctx, preferredCuisines: [] }
    const s = baseShop({ rating: 2.5, avg_price: 75 })
    // 0.3*1 + 0.35*0.5 + 0.25*0.5 + 0.1*0.5 = 0.65
    expect(scoreShop(s, c)).toBeCloseTo(0.65, 2)
  })
})

describe('recommend filtering', () => {
  it('excludes blacklisted', () => {
    const shops = [baseShop({ id: 1 }), baseShop({ id: 2 })]
    const r = recommend(shops, { ...ctx, blacklistShopIds: [1] })
    expect(r?.id).toBe(2)
  })
  it('excludes avoid cuisines', () => {
    const shops = [baseShop({ id: 1, cuisine: '川菜' }), baseShop({ id: 2, cuisine: '日料' })]
    const r = recommend(shops, { ...ctx, avoidCuisines: ['川菜'] })
    expect(r?.id).toBe(2)
  })
  it('excludes over budget', () => {
    const shops = [baseShop({ id: 1, avg_price: 100 }), baseShop({ id: 2, avg_price: 40 })]
    const r = recommend(shops, ctx)
    expect(r?.id).toBe(2)
  })
  it('excludes too far', () => {
    // 同纬度经度差 0.1° ≈ 11km，超出 3km
    const shops = [baseShop({ id: 1, lng: 0.1 }), baseShop({ id: 2, lng: 0 })]
    const r = recommend(shops, ctx)
    expect(r?.id).toBe(2)
  })
  it('returns null when none match', () => {
    const shops = [baseShop({ id: 1, avg_price: 999 })]
    expect(recommend(shops, ctx)).toBeNull()
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run:
```bash
npm test -- recommend
```
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现**

Create `ficus-server/src/lib/recommend.ts`:

```ts
import type { Shop } from '../types'
import { haversineKm } from './geo'

export interface RecommendContext {
  userLat: number
  userLng: number
  budget: number
  preferredCuisines: string[]
  avoidCuisines: string[]
  blacklistShopIds: number[]
  maxDistanceKm?: number
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))

export function scoreShop(shop: Shop, ctx: RecommendContext): number {
  const maxDist = ctx.maxDistanceKm ?? 3
  const distKm = haversineKm(ctx.userLat, ctx.userLng, shop.lat, shop.lng)
  const distanceScore = clamp01(1 - distKm / maxDist)

  const preferenceScore = ctx.preferredCuisines.length === 0
    ? 0.5
    : ctx.preferredCuisines.includes(shop.cuisine) ? 1 : 0.3

  const ratingScore = clamp01(shop.rating / 5)

  const priceScore = ctx.budget > 0
    ? clamp01(1 - Math.abs(shop.avg_price - ctx.budget) / ctx.budget)
    : 0.5

  return 0.30 * distanceScore + 0.35 * preferenceScore + 0.25 * ratingScore + 0.10 * priceScore
}

export function recommend(shops: Shop[], ctx: RecommendContext): Shop | null {
  const maxDist = ctx.maxDistanceKm ?? 3
  const filtered = shops.filter((s) => {
    if (ctx.blacklistShopIds.includes(s.id)) return false
    if (ctx.avoidCuisines.includes(s.cuisine)) return false
    if (s.avg_price > ctx.budget) return false
    const d = haversineKm(ctx.userLat, ctx.userLng, s.lat, s.lng)
    return d <= maxDist
  })
  if (filtered.length === 0) return null

  const scored = filtered
    .map((shop) => ({ shop, score: scoreShop(shop, ctx) }))
    .sort((a, b) => b.score - a.score)

  const pool = scored.slice(0, 5)
  return pool[Math.floor(Math.random() * pool.length)].shop
}
```

- [ ] **Step 4: 跑测试确认通过**

Run:
```bash
npm test -- recommend
```
Expected: 7 PASS。

- [ ] **Step 5: 提交**

```bash
git add ficus-server/src/lib/recommend.ts ficus-server/tests/lib/recommend.test.ts
git commit -m "feat(server): 加权推荐算法（30/35/25/10）+ 过滤 + 单测"
```

---

## Task 7: 种子数据（~40 家仿真餐厅）

**Files:**
- Create: `ficus-server/src/db/seed.ts`
- Test: `ficus-server/tests/db/seed.test.ts`

- [ ] **Step 1: 写失败测试**

Create `ficus-server/tests/db/seed.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import Database from 'better-sqlite3'
import { readFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { seedShops } from '../../src/db/seed'

const __dirname = dirname(fileURLToPath(import.meta.url))

function freshSeededDb() {
  const db = new Database(':memory:')
  db.exec(readFileSync(join(__dirname, '../../src/db/schema.sql'), 'utf8'))
  seedShops(db)
  return db
}

describe('seedShops', () => {
  it('inserts ~40 shops', () => {
    const db = freshSeededDb()
    const { c } = db.prepare('SELECT COUNT(*) AS c FROM shops').get() as { c: number }
    expect(c).toBeGreaterThanOrEqual(38)
    expect(c).toBeLessThanOrEqual(42)
    db.close()
  })
  it('covers multiple cuisines', () => {
    const db = freshSeededDb()
    const rows = db.prepare('SELECT DISTINCT cuisine FROM shops').all() as { cuisine: string }[]
    expect(rows.length).toBeGreaterThanOrEqual(6)
    db.close()
  })
  it('idempotent (second call does not duplicate)', () => {
    const db = freshSeededDb()
    seedShops(db)
    const { c } = db.prepare('SELECT COUNT(*) AS c FROM shops').get() as { c: number }
    expect(c).toBeLessThanOrEqual(42)
    db.close()
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run:
```bash
npm test -- seed
```
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现（确定性伪随机，围绕上海 CBD）**

Create `ficus-server/src/db/seed.ts`:

```ts
import type Database from 'better-sqlite3'
import type { Shop, SignatureDish } from '../types'

// 简单 LCG，保证种子数据可复现
function makeRng(seed: number) {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
}

const CUISINES: { name: string; tags: string[]; dishes: SignatureDish[] }[] = [
  { name: '川菜', tags: ['重口'], dishes: [{ name: '麻婆豆腐', calories: 420 }, { name: '宫保鸡丁', calories: 480 }] },
  { name: '粤菜', tags: ['清淡', '低脂'], dishes: [{ name: '白切鸡', calories: 320 }, { name: '蒸鱼', calories: 280 }] },
  { name: '日料', tags: ['低脂', '高蛋白'], dishes: [{ name: '三文鱼刺身', calories: 250 }, { name: '鳗鱼饭', calories: 560 }] },
  { name: '轻食', tags: ['低脂', '高蛋白', '少油'], dishes: [{ name: '鸡胸沙拉', calories: 280 }, { name: '藜麦碗', calories: 320 }] },
  { name: '快餐', tags: ['出餐快'], dishes: [{ name: '牛肉饭', calories: 580 }, { name: '汉堡套餐', calories: 720 }] },
  { name: '面食', tags: ['饱腹'], dishes: [{ name: '牛肉面', calories: 520 }, { name: '炸酱面', calories: 480 }] },
  { name: '火锅', tags: ['重口'], dishes: [{ name: '麻辣锅底', calories: 300 }, { name: '肥牛卷', calories: 250 }] },
  { name: '西餐', tags: [], dishes: [{ name: '牛排', calories: 620 }, { name: '意面', calories: 540 }] },
  { name: '韩餐', tags: [], dishes: [{ name: '石锅拌饭', calories: 560 }, { name: '部队锅', calories: 600 }] },
  { name: '中餐', tags: ['家常'], dishes: [{ name: '番茄炒蛋', calories: 260 }, { name: '红烧肉', calories: 520 }] },
]

const FEATURED = ['出餐快', '环境好', '性价比高', '适合一人食', '健康轻负']

const BASE_LAT = 31.2304
const BASE_LNG = 121.4737

function genShops(count: number): Omit<Shop, 'id'>[] {
  const rng = makeRng(20260624)
  const shops: Omit<Shop, 'id'>[] = []
  for (let i = 0; i < count; i++) {
    const cui = CUISINES[Math.floor(rng() * CUISINES.length)]
    const dLat = (rng() - 0.5) * 0.04 // ±~2.2km
    const dLng = (rng() - 0.5) * 0.046
    const rating = Math.round((3.6 + rng() * 1.4) * 10) / 10
    const avg_price = Math.round(15 + rng() * 55) // 15-70 元，约 64% 在默认预算 50 内
    const featured = [FEATURED[Math.floor(rng() * FEATURED.length)]]
    shops.push({
      name: `${cui.name}·${['老', '小', '新', '味', '鲜'][i % 5]}${i + 1}号店`,
      cuisine: cui.name,
      rating,
      avg_price,
      lat: Math.round((BASE_LAT + dLat) * 1e4) / 1e4,
      lng: Math.round((BASE_LNG + dLng) * 1e4) / 1e4,
      address: '上海市浦东新区世纪大道',
      business_hours: '10:00-22:00',
      health_tags: cui.tags,
      signature_dishes: cui.dishes,
      featured_tags: featured,
    })
  }
  return shops
}

export function seedShops(db: Database.Database, count = 40) {
  const existing = (db.prepare('SELECT COUNT(*) AS c FROM shops').get() as { c: number }).c
  if (existing > 0) return // 幂等

  const insert = db.prepare(
    `INSERT INTO shops (name, cuisine, rating, avg_price, lat, lng, address, business_hours, health_tags, signature_dishes, featured_tags)
     VALUES (@name, @cuisine, @rating, @avg_price, @lat, @lng, @address, @business_hours, @health_tags, @signature_dishes, @featured_tags)`
  )
  for (const s of genShops(count)) {
    insert.run({
      ...s,
      health_tags: JSON.stringify(s.health_tags),
      signature_dishes: JSON.stringify(s.signature_dishes),
      featured_tags: JSON.stringify(s.featured_tags),
    })
  }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run:
```bash
npm test -- seed
```
Expected: 3 PASS。

- [ ] **Step 5: 提交**

```bash
git add ficus-server/src/db/seed.ts ficus-server/tests/db/seed.test.ts
git commit -m "feat(server): 种子数据（40家仿真餐厅，确定性生成）"
```

---

## Task 8: Mock 登录 + 鉴权中间件

**Files:**
- Create: `ficus-server/tests/api/helpers.ts`
- Create: `ficus-server/src/middleware/auth.ts`
- Create: `ficus-server/src/routes/auth.ts`
- Modify: `ficus-server/src/app.ts`
- Test: `ficus-server/tests/api/auth.test.ts`

- [ ] **Step 1: API 测试公共 helper**

Create `ficus-server/tests/api/helpers.ts`:

```ts
import Database from 'better-sqlite3'
import { readFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { setDb, resetDb } from '../../src/db/connection'
import { seedShops } from '../../src/db/seed'

const __dirname = dirname(fileURLToPath(import.meta.url))
const schemaSql = readFileSync(join(__dirname, '../../src/db/schema.sql'), 'utf8')

/** 建内存库 + 种子餐厅 + 一个测试用户(id=1)，注入为单例 */
export function setupTestDb() {
  const db = new Database(':memory:')
  db.exec(schemaSql)
  seedShops(db)
  db.prepare('INSERT INTO users (openid, nickname, avatar) VALUES (?, ?, ?)')
    .run('dev_testcode', '测试用户', '')
  setDb(db)
  return db
}

export function teardownTestDb() {
  resetDb()
}

/** 对应插入的 user id=1；token 格式 dev_<id> */
export const TEST_TOKEN = 'dev_1'
```

- [ ] **Step 2: 鉴权中间件**

Create `ficus-server/src/middleware/auth.ts`:

```ts
import type { Request, Response, NextFunction } from 'express'
import { getDb } from '../db/connection'
import type { User } from '../types'

export interface AuthedRequest extends Request {
  user?: User
}

/** Bearer dev_<id> → 加载用户挂到 req.user；失败 401 */
export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const m = token.match(/^dev_(\d+)$/)
  if (!m) {
    return res.status(401).json({ ok: false, code: 'UNAUTHORIZED', msg: '未登录或登录已过期' })
  }
  const user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(Number(m[1])) as User | undefined
  if (!user) {
    return res.status(401).json({ ok: false, code: 'UNAUTHORIZED', msg: '用户不存在' })
  }
  req.user = user
  next()
}
```

- [ ] **Step 3: 登录路由（dev Mock）**

Create `ficus-server/src/routes/auth.ts`:

```ts
import { Router } from 'express'
import { getDb } from '../db/connection'
import { config } from '../config'

export const authRouter = Router()

authRouter.post('/login', (req, res) => {
  const code = (req.body?.code ?? 'guest') as string
  // dev 模式：openid 由 code 派生；生产应在此调用微信 code2session 换真实 openid
  // TODO(prod): 接入 wx code2session，替换下面 dev 逻辑
  if (!config.dev) {
    return res.status(501).json({ ok: false, code: 'NOT_IMPL', msg: '生产登录未接入' })
  }
  const openid = `dev_${code}`
  const db = getDb()
  db.prepare(
    `INSERT INTO users (openid, nickname, avatar) VALUES (?, ?, '')
     ON CONFLICT(openid) DO UPDATE SET openid = openid`
  ).run(openid, `测试用户_${code}`)
  const user = db.prepare('SELECT * FROM users WHERE openid = ?').get(openid)
  res.json({ ok: true, token: `dev_${(user as { id: number }).id}`, user })
})
```

- [ ] **Step 4: app.ts 挂载 authRouter**

Replace `ficus-server/src/app.ts`:

```ts
import express from 'express'
import { authRouter } from './routes/auth'

export function createApp() {
  const app = express()
  app.use(express.json())
  app.get('/api/health', (_req, res) => res.json({ ok: true }))
  app.use('/api/auth', authRouter)
  return app
}
```

- [ ] **Step 5: 写测试**

Create `ficus-server/tests/api/auth.test.ts`:

```ts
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
```

- [ ] **Step 6: 跑测试确认通过**

Run:
```bash
npm test -- auth
```
Expected: auth + health 测试全 PASS。

- [ ] **Step 7: 提交**

```bash
git add ficus-server/tests/api/helpers.ts ficus-server/src/middleware/auth.ts ficus-server/src/routes/auth.ts ficus-server/src/app.ts ficus-server/tests/api/auth.test.ts
git commit -m "feat(server): Mock 登录 + Bearer 鉴权中间件"
```

---

## Task 9: 餐厅路由（recommend / list / detail）

**Files:**
- Create: `ficus-server/src/lib/diet.ts`
- Create: `ficus-server/src/routes/shops.ts`
- Modify: `ficus-server/src/app.ts`
- Test: `ficus-server/tests/api/shops.test.ts`

- [ ] **Step 1: 忌口→菜系映射工具**

Create `ficus-server/src/lib/diet.ts`:

```ts
// MVP 简化映射：忌口食材 → 需屏蔽的菜系
const INGREDIENT_TO_CUISINE: Record<string, string[]> = {
  辣: ['川菜', '火锅'],
  海鲜: ['日料', '粤菜'],
  油: ['快餐', '火锅'],
}

export function deriveAvoidCuisines(ingredients: string[]): string[] {
  const set = new Set<string>()
  for (const ing of ingredients) {
    for (const c of INGREDIENT_TO_CUISINE[ing] ?? []) set.add(c)
  }
  return [...set]
}
```

- [ ] **Step 2: 写测试（先于路由，覆盖核心行为）**

Create `ficus-server/tests/api/shops.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb, TEST_TOKEN } from './helpers'

const auth = (req: request.Test) => req.set('Authorization', `Bearer ${TEST_TOKEN}`)

describe('shops routes', () => {
  beforeEach(setupTestDb)
  afterEach(teardownTestDb)

  it('GET /api/shops/recommend returns a shop near Shanghai CBD', async () => {
    const res = await auth(request(createApp()).get('/api/shops/recommend').query({ lat: 31.2304, lng: 121.4737, meal: 'lunch' }))
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.shop).toBeTruthy()
    expect(res.body.shop.cuisine).toBeTruthy()
  })

  it('GET /api/shops returns a list', async () => {
    const res = await auth(request(createApp()).get('/api/shops').query({ lat: 31.2304, lng: 121.4737 }))
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.shops)).toBe(true)
    expect(res.body.shops.length).toBeGreaterThan(0)
    expect(res.body.shops[0]).toHaveProperty('distanceKm')
  })

  it('GET /api/shops filters by cuisine', async () => {
    const res = await auth(request(createApp()).get('/api/shops').query({ lat: 31.2304, lng: 121.4737, cuisine: '日料' }))
    expect(res.body.shops.length).toBeGreaterThan(0)
    expect(res.body.shops.every((s: any) => s.cuisine === '日料')).toBe(true)
  })

  it('GET /api/shops/:id returns detail with favorite flags', async () => {
    const list = await auth(request(createApp()).get('/api/shops').query({ lat: 31.2304, lng: 121.4737 }))
    const id = list.body.shops[0].id
    const res = await auth(request(createApp()).get(`/api/shops/${id}`))
    expect(res.status).toBe(200)
    expect(res.body.shop.id).toBe(id)
    expect(res.body.shop).toHaveProperty('favorited')
  })

  it('protected routes require auth', async () => {
    const res = await request(createApp()).get('/api/shops')
    expect(res.status).toBe(401)
  })
})
```

- [ ] **Step 3: 实现路由**

Create `ficus-server/src/routes/shops.ts`:

```ts
import { Router } from 'express'
import { getDb } from '../db/connection'
import { TTLCache } from '../cache'
import { haversineKm } from '../lib/geo'
import { recommend, scoreShop } from '../lib/recommend'
import { deriveAvoidCuisines } from '../lib/diet'
import type { Shop, Preference } from '../types'
import type { AuthedRequest } from '../middleware/auth'

export const shopsRouter = Router()

// 种子餐厅运行期不变，缓存原始列表 60s，避免重复 SELECT + JSON.parse。
// 注意：/recommend 故意不缓存（换一批需每次随机）；/list 不缓存（含可变的 favorited 标记）。
const shopsCache = new TTLCache<Shop[]>(60000)

export function rowToShop(row: any): Shop {
  return {
    ...row,
    health_tags: JSON.parse(row.health_tags || '[]'),
    signature_dishes: JSON.parse(row.signature_dishes || '[]'),
    featured_tags: JSON.parse(row.featured_tags || '[]'),
  }
}

function getUserPref(userId: number): Preference {
  const row = getDb().prepare('SELECT * FROM preferences WHERE user_id = ?').get(userId) as Preference | undefined
  return row ?? { user_id: userId, avoid_ingredients: [], preferred_cuisines: [], budget: 50 }
}

function getBlacklistIds(userId: number): number[] {
  const rows = getDb().prepare('SELECT shop_id FROM user_blacklist WHERE user_id = ?').all(userId) as { shop_id: number }[]
  return rows.map((r) => r.shop_id)
}

function getFavoriteIds(userId: number): Set<number> {
  const rows = getDb().prepare('SELECT shop_id FROM user_favorites WHERE user_id = ?').all(userId) as { shop_id: number }[]
  return new Set(rows.map((r) => r.shop_id))
}

function allShops(): Shop[] {
  const cached = shopsCache.get('all')
  if (cached) return cached
  const shops = (getDb().prepare('SELECT * FROM shops').all() as any[]).map(rowToShop)
  shopsCache.set('all', shops)
  return shops
}

/** GET /api/shops/recommend?lat&lng&meal */
shopsRouter.get('/recommend', (req: AuthedRequest, res) => {
  const lat = Number(req.query.lat)
  const lng = Number(req.query.lng)
  const pref = getUserPref(req.user!.id)
  const ctx = {
    userLat: lat, userLng: lng,
    budget: pref.budget,
    preferredCuisines: pref.preferred_cuisines,
    avoidCuisines: deriveAvoidCuisines(pref.avoid_ingredients),
    blacklistShopIds: getBlacklistIds(req.user!.id),
  }
  const shop = recommend(allShops(), ctx)
  res.json({ ok: true, shop: shop ?? null })
})

/** GET /api/shops?lat&lng&sort&cuisine&max_price&health&max_distance&keyword&only_favorite */
shopsRouter.get('/', (req: AuthedRequest, res) => {
  const lat = Number(req.query.lat)
  const lng = Number(req.query.lng)
  const sort = (req.query.sort as string) || 'recommend'
  const favIds = getFavoriteIds(req.user!.id)
  const pref = getUserPref(req.user!.id)

  let shops = allShops().map((s) => ({ ...s, distanceKm: round2(haversineKm(lat, lng, s.lat, s.lng)), favorited: favIds.has(s.id) }))

  const cuisine = req.query.cuisine as string | undefined
  if (cuisine) shops = shops.filter((s) => s.cuisine === cuisine)

  const maxPrice = req.query.max_price ? Number(req.query.max_price) : undefined
  if (maxPrice) shops = shops.filter((s) => s.avg_price <= maxPrice)

  const health = req.query.health as string | undefined
  if (health) shops = shops.filter((s) => s.health_tags.includes(health))

  const maxDistance = req.query.max_distance ? Number(req.query.max_distance) : undefined
  if (maxDistance) shops = shops.filter((s) => s.distanceKm <= maxDistance)

  const keyword = req.query.keyword as string | undefined
  if (keyword) shops = shops.filter((s) => s.name.includes(keyword))

  if (req.query.only_favorite === '1') shops = shops.filter((s) => s.favorited)

  const ctx = {
    userLat: lat, userLng: lng, budget: pref.budget,
    preferredCuisines: pref.preferred_cuisines, avoidCuisines: [], blacklistShopIds: [],
  }
  if (sort === 'distance') shops.sort((a, b) => a.distanceKm - b.distanceKm)
  else if (sort === 'rating') shops.sort((a, b) => b.rating - a.rating)
  else if (sort === 'price') shops.sort((a, b) => a.avg_price - b.avg_price)
  else shops.sort((a, b) => scoreShop(b, ctx) - scoreShop(a, ctx))

  res.json({ ok: true, shops })
})

/** GET /api/shops/:id */
shopsRouter.get('/:id', (req: AuthedRequest, res) => {
  const row = getDb().prepare('SELECT * FROM shops WHERE id = ?').get(Number(req.params.id))
  if (!row) return res.status(404).json({ ok: false, code: 'NOT_FOUND', msg: '餐厅不存在' })
  const shop = rowToShop(row)
  const favIds = getFavoriteIds(req.user!.id)
  const blIds = new Set(getBlacklistIds(req.user!.id))
  res.json({
    ok: true,
    shop: { ...shop, favorited: favIds.has(shop.id), blacklisted: blIds.has(shop.id) },
  })
})

function round2(n: number) { return Math.round(n * 100) / 100 }
```

- [ ] **Step 4: app.ts 挂载（受 requireAuth 保护）**

Replace `ficus-server/src/app.ts`:

```ts
import express from 'express'
import { authRouter } from './routes/auth'
import { shopsRouter } from './routes/shops'
import { requireAuth } from './middleware/auth'

export function createApp() {
  const app = express()
  app.use(express.json())
  app.get('/api/health', (_req, res) => res.json({ ok: true }))
  app.use('/api/auth', authRouter)
  app.use('/api/shops', requireAuth, shopsRouter)
  return app
}
```

- [ ] **Step 5: 跑测试确认通过**

Run:
```bash
npm test -- shops
```
Expected: shops + auth + health 测试全 PASS。

> 若 `recommend` 测试偶发失败（无餐厅在 3km 内）：种子围绕 31.2304/121.4737 生成 ±2.2km，必有命中；若失败检查 lat/lng 参数传递。

- [ ] **Step 6: 提交**

```bash
git add ficus-server/src/lib/diet.ts ficus-server/src/routes/shops.ts ficus-server/src/app.ts ficus-server/tests/api/shops.test.ts
git commit -m "feat(server): 餐厅推荐/列表/详情路由 + 鉴权保护"
```

---

## Task 10: 用户路由（收藏 / 黑名单 / 偏好 / 健康档案）

**Files:**
- Create: `ficus-server/src/routes/user.ts`
- Modify: `ficus-server/src/app.ts`
- Test: `ficus-server/tests/api/user.test.ts`

- [ ] **Step 1: 写测试**

Create `ficus-server/tests/api/user.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb, TEST_TOKEN } from './helpers'

const auth = (req: request.Test) => req.set('Authorization', `Bearer ${TEST_TOKEN}`)

describe('user routes', () => {
  beforeEach(setupTestDb)
  afterEach(teardownTestDb)

  it('favorite add/list/remove', async () => {
    const shop = await auth(request(createApp()).get('/api/shops/1'))
    const id = shop.body.shop.id
    await auth(request(createApp()).post(`/api/user/favorites/${id}`)).expect(200)
    const list1 = await auth(request(createApp()).get('/api/user/favorites'))
    expect(list1.body.shops.some((s: any) => s.id === id)).toBe(true)
    await auth(request(createApp()).delete(`/api/user/favorites/${id}`)).expect(200)
    const list2 = await auth(request(createApp()).get('/api/user/favorites'))
    expect(list2.body.shops.some((s: any) => s.id === id)).toBe(false)
  })

  it('blacklist add/list', async () => {
    await auth(request(createApp()).post('/api/user/blacklist/1')).expect(200)
    const list = await auth(request(createApp()).get('/api/user/blacklist'))
    expect(list.body.shops.some((s: any) => s.id === 1)).toBe(true)
  })

  it('preference put/get', async () => {
    await auth(request(createApp()).put('/api/user/preference'))
      .send({ avoid_ingredients: ['辣'], preferred_cuisines: ['日料'], budget: 60 })
      .expect(200)
    const get = await auth(request(createApp()).get('/api/user/preference'))
    expect(get.body.preference.budget).toBe(60)
    expect(get.body.preference.preferred_cuisines).toContain('日料')
  })

  it('health-profile put computes bmr/tdee/target', async () => {
    const res = await auth(request(createApp()).put('/api/user/health-profile'))
      .send({ gender: 'male', age: 30, height: 175, weight: 70, activity_level: 'moderate', goal: 'maintain' })
      .expect(200)
    expect(res.body.profile.tdee).toBeCloseTo(2555.56, 1)
    expect(res.body.profile.calorie_target).toBeCloseTo(2555.56, 1)
    const get = await auth(request(createApp()).get('/api/user/health-profile'))
    expect(get.body.profile.tdee).toBeCloseTo(2555.56, 1)
  })

  it('invalid health-profile returns 400', async () => {
    const res = await auth(request(createApp()).put('/api/user/health-profile')).send({ gender: 'x' })
    expect(res.status).toBe(400)
  })
})
```

- [ ] **Step 2: 实现路由（safeParse 校验，不抛错）**

Create `ficus-server/src/routes/user.ts`:

```ts
import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/connection'
import { computeHealthProfile } from '../lib/calorie'
import { rowToShop } from './shops'
import type { AuthedRequest } from '../middleware/auth'

export const userRouter = Router()

function prefRow(row: any) {
  return row
    ? { ...row, avoid_ingredients: JSON.parse(row.avoid_ingredients), preferred_cuisines: JSON.parse(row.preferred_cuisines) }
    : null
}

// 收藏
userRouter.get('/favorites', (req: AuthedRequest, res) => {
  const rows = getDb().prepare('SELECT s.* FROM user_favorites f JOIN shops s ON s.id = f.shop_id WHERE f.user_id = ?').all(req.user!.id)
  res.json({ ok: true, shops: rows.map(rowToShop) })
})
userRouter.post('/favorites/:shopId', (req: AuthedRequest, res) => {
  getDb().prepare('INSERT OR IGNORE INTO user_favorites (user_id, shop_id) VALUES (?, ?)').run(req.user!.id, Number(req.params.shopId))
  res.json({ ok: true })
})
userRouter.delete('/favorites/:shopId', (req: AuthedRequest, res) => {
  getDb().prepare('DELETE FROM user_favorites WHERE user_id = ? AND shop_id = ?').run(req.user!.id, Number(req.params.shopId))
  res.json({ ok: true })
})

// 黑名单
userRouter.get('/blacklist', (req: AuthedRequest, res) => {
  const rows = getDb().prepare('SELECT s.* FROM user_blacklist b JOIN shops s ON s.id = b.shop_id WHERE b.user_id = ?').all(req.user!.id)
  res.json({ ok: true, shops: rows.map(rowToShop) })
})
userRouter.post('/blacklist/:shopId', (req: AuthedRequest, res) => {
  getDb().prepare('INSERT OR IGNORE INTO user_blacklist (user_id, shop_id) VALUES (?, ?)').run(req.user!.id, Number(req.params.shopId))
  res.json({ ok: true })
})
userRouter.delete('/blacklist/:shopId', (req: AuthedRequest, res) => {
  getDb().prepare('DELETE FROM user_blacklist WHERE user_id = ? AND shop_id = ?').run(req.user!.id, Number(req.params.shopId))
  res.json({ ok: true })
})

// 口味偏好
const prefSchema = z.object({
  avoid_ingredients: z.array(z.string()),
  preferred_cuisines: z.array(z.string()),
  budget: z.number().positive(),
})
userRouter.get('/preference', (req: AuthedRequest, res) => {
  const row = getDb().prepare('SELECT * FROM preferences WHERE user_id = ?').get(req.user!.id)
  res.json({ ok: true, preference: prefRow(row) ?? { user_id: req.user!.id, avoid_ingredients: [], preferred_cuisines: [], budget: 50 } })
})
userRouter.put('/preference', (req: AuthedRequest, res) => {
  const p = prefSchema.safeParse(req.body)
  if (!p.success) return res.status(400).json({ ok: false, code: 'INVALID', msg: p.error.message })
  getDb().prepare(
    `INSERT INTO preferences (user_id, avoid_ingredients, preferred_cuisines, budget) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET avoid_ingredients=excluded.avoid_ingredients, preferred_cuisines=excluded.preferred_cuisines, budget=excluded.budget`
  ).run(req.user!.id, JSON.stringify(p.data.avoid_ingredients), JSON.stringify(p.data.preferred_cuisines), p.data.budget)
  res.json({ ok: true, preference: { user_id: req.user!.id, ...p.data } })
})

// 健康档案
const profileSchema = z.object({
  gender: z.enum(['male', 'female']),
  age: z.number().int().min(10).max(100),
  height: z.number().min(100).max(250),
  weight: z.number().min(30).max(200),
  activity_level: z.enum(['sedentary', 'light', 'moderate', 'active']),
  goal: z.enum(['lose', 'gain', 'maintain']),
})
userRouter.get('/health-profile', (req: AuthedRequest, res) => {
  const row = getDb().prepare('SELECT * FROM health_profile WHERE user_id = ?').get(req.user!.id)
  res.json({ ok: true, profile: row ?? null })
})
userRouter.put('/health-profile', (req: AuthedRequest, res) => {
  const p = profileSchema.safeParse(req.body)
  if (!p.success) return res.status(400).json({ ok: false, code: 'INVALID', msg: p.error.message })
  const { bmr, tdee, calorie_target } = computeHealthProfile(p.data)
  getDb().prepare(
    `INSERT INTO health_profile (user_id, gender, age, height, weight, activity_level, goal, bmr, tdee, calorie_target)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET gender=excluded.gender, age=excluded.age, height=excluded.height, weight=excluded.weight,
       activity_level=excluded.activity_level, goal=excluded.goal, bmr=excluded.bmr, tdee=excluded.tdee, calorie_target=excluded.calorie_target`
  ).run(req.user!.id, p.data.gender, p.data.age, p.data.height, p.data.weight, p.data.activity_level, p.data.goal, bmr, tdee, calorie_target)
  res.json({ ok: true, profile: { user_id: req.user!.id, ...p.data, bmr, tdee, calorie_target } })
})
```

- [ ] **Step 3: app.ts 挂载 userRouter**

Replace `ficus-server/src/app.ts`:

```ts
import express from 'express'
import { authRouter } from './routes/auth'
import { shopsRouter } from './routes/shops'
import { userRouter } from './routes/user'
import { requireAuth } from './middleware/auth'

export function createApp() {
  const app = express()
  app.use(express.json())
  app.get('/api/health', (_req, res) => res.json({ ok: true }))
  app.use('/api/auth', authRouter)
  app.use('/api/shops', requireAuth, shopsRouter)
  app.use('/api/user', requireAuth, userRouter)
  return app
}
```

- [ ] **Step 4: 跑测试确认通过**

Run:
```bash
npm test -- user
```
Expected: user + 之前所有测试全 PASS。

- [ ] **Step 5: 提交**

```bash
git add ficus-server/src/routes/user.ts ficus-server/src/app.ts ficus-server/tests/api/user.test.ts
git commit -m "feat(server): 收藏/黑名单/偏好/健康档案路由"
```

---

## Task 11: 健康路由（三餐记录 / 当日汇总）

**Files:**
- Create: `ficus-server/src/routes/health.ts`
- Modify: `ficus-server/src/app.ts`
- Test: `ficus-server/tests/api/health.test.ts`

- [ ] **Step 1: 写测试**

Create `ficus-server/tests/api/health.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb, TEST_TOKEN } from './helpers'

const auth = (req: request.Test) => req.set('Authorization', `Bearer ${TEST_TOKEN}`)
const today = new Date().toISOString().slice(0, 10)

describe('health routes', () => {
  beforeEach(setupTestDb)
  afterEach(teardownTestDb)

  it('meal-record create/list/delete', async () => {
    const created = await auth(request(createApp()).post('/api/health/meal-records'))
      .send({ meal_type: 'lunch', food_name: '鸡胸沙拉', calories: 280, record_date: today })
      .expect(200)
    expect(created.body.record.calories).toBe(280)

    const list = await auth(request(createApp()).get('/api/health/meal-records').query({ date: today }))
    expect(list.body.records.some((r: any) => r.id === created.body.record.id)).toBe(true)

    await auth(request(createApp()).delete(`/api/health/meal-records/${created.body.record.id}`)).expect(200)
    const list2 = await auth(request(createApp()).get('/api/health/meal-records').query({ date: today }))
    expect(list2.body.records.some((r: any) => r.id === created.body.record.id)).toBe(false)
  })

  it('invalid record returns 400', async () => {
    const res = await auth(request(createApp()).post('/api/health/meal-records')).send({ meal_type: 'x' })
    expect(res.status).toBe(400)
  })

  it('today: target null without profile, set after profile', async () => {
    const before = await auth(request(createApp()).get('/api/health/today'))
    expect(before.body.target).toBeNull()
    await auth(request(createApp()).put('/api/user/health-profile'))
      .send({ gender: 'male', age: 30, height: 175, weight: 70, activity_level: 'moderate', goal: 'maintain' })
    await auth(request(createApp()).post('/api/health/meal-records'))
      .send({ meal_type: 'lunch', food_name: '饭', calories: 500, record_date: today })
    const after = await auth(request(createApp()).get('/api/health/today'))
    expect(after.body.target).toBeCloseTo(2555.56, 1)
    expect(after.body.intake).toBe(500)
    expect(after.body.progress).toBeGreaterThan(0)
  })
})
```

- [ ] **Step 2: 实现路由**

Create `ficus-server/src/routes/health.ts`:

```ts
import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/connection'
import type { AuthedRequest } from '../middleware/auth'

export const healthRouter = Router()

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const recordSchema = z.object({
  meal_type: z.enum(['breakfast', 'lunch', 'dinner']),
  food_name: z.string().min(1),
  calories: z.number().min(0),
  record_date: z.string().regex(DATE_RE),
})

healthRouter.get('/meal-records', (req: AuthedRequest, res) => {
  const date = (req.query.date as string) || new Date().toISOString().slice(0, 10)
  const rows = getDb().prepare('SELECT * FROM meal_records WHERE user_id = ? AND record_date = ? ORDER BY id').all(req.user!.id, date)
  res.json({ ok: true, records: rows })
})

healthRouter.post('/meal-records', (req: AuthedRequest, res) => {
  const p = recordSchema.safeParse(req.body)
  if (!p.success) return res.status(400).json({ ok: false, code: 'INVALID', msg: p.error.message })
  const info = getDb().prepare(
    'INSERT INTO meal_records (user_id, meal_type, food_name, calories, record_date) VALUES (?, ?, ?, ?, ?)'
  ).run(req.user!.id, p.data.meal_type, p.data.food_name, p.data.calories, p.data.record_date)
  const record = getDb().prepare('SELECT * FROM meal_records WHERE id = ?').get(info.lastInsertRowid)
  res.json({ ok: true, record })
})

healthRouter.delete('/meal-records/:id', (req: AuthedRequest, res) => {
  getDb().prepare('DELETE FROM meal_records WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user!.id)
  res.json({ ok: true })
})

healthRouter.get('/today', (req: AuthedRequest, res) => {
  const date = new Date().toISOString().slice(0, 10)
  const rows = getDb().prepare('SELECT calories FROM meal_records WHERE user_id = ? AND record_date = ?').all(req.user!.id, date) as { calories: number }[]
  const intake = rows.reduce((s, r) => s + r.calories, 0)
  const profile = getDb().prepare('SELECT calorie_target FROM health_profile WHERE user_id = ?').get(req.user!.id) as { calorie_target: number } | undefined
  const target = profile?.calorie_target ?? null
  res.json({ ok: true, date, intake: Math.round(intake), target, progress: target ? Math.round((intake / target) * 100) / 100 : null })
})
```

- [ ] **Step 3: app.ts 挂载 healthRouter**

在 `ficus-server/src/app.ts` 的 `createApp` 中，`userRouter` 挂载行之后追加：

```ts
import { healthRouter } from './routes/health'
// ...
  app.use('/api/health', requireAuth, healthRouter)
```
（即文件顶部加 import，函数体内加挂载行。）

- [ ] **Step 4: 跑测试确认通过**

Run:
```bash
npm test -- health
```
Expected: health + 之前所有测试全 PASS。

- [ ] **Step 5: 提交**

```bash
git add ficus-server/src/routes/health.ts ficus-server/src/app.ts ficus-server/tests/api/health.test.ts
git commit -m "feat(server): 三餐记录 + 当日热量汇总路由"
```

---

## Task 12: 埋点路由 + 错误中间件 + 全量装配 + 启动引导 + README

**Files:**
- Create: `ficus-server/src/routes/track.ts`
- Create: `ficus-server/src/middleware/error.ts`
- Modify: `ficus-server/src/app.ts`（最终全量装配）
- Modify: `ficus-server/src/index.ts`（启动时 migrate + seed）
- Create: `ficus-server/scripts/copy-assets.js`
- Modify: `ficus-server/package.json`（build 脚本）
- Create: `ficus-server/README.md`
- Test: `ficus-server/tests/api/track.test.ts`

- [ ] **Step 1: 埋点路由 + 测试**

Create `ficus-server/src/routes/track.ts`:

```ts
import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/connection'
import type { AuthedRequest } from '../middleware/auth'

export const trackRouter = Router()

const eventSchema = z.object({
  event: z.string().min(1),
  props: z.record(z.any()).optional().default({}),
})

trackRouter.post('/', (req: AuthedRequest, res) => {
  const p = eventSchema.safeParse(req.body)
  if (!p.success) return res.status(400).json({ ok: false, code: 'INVALID', msg: p.error.message })
  getDb().prepare('INSERT INTO track_events (user_id, event, props) VALUES (?, ?, ?)')
    .run(req.user!.id, p.data.event, JSON.stringify(p.data.props ?? {}))
  res.json({ ok: true })
})
```

Create `ficus-server/tests/api/track.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import request from 'supertest'
import { createApp } from '../../src/app'
import { setupTestDb, teardownTestDb, TEST_TOKEN } from './helpers'
import { getDb } from '../../src/db/connection'

const auth = (req: request.Test) => req.set('Authorization', `Bearer ${TEST_TOKEN}`)

describe('track route', () => {
  beforeEach(setupTestDb)
  afterEach(teardownTestDb)

  it('stores an event', async () => {
    await auth(request(createApp()).post('/api/track'))
      .send({ event: 'home_decision_click', props: { meal: 'lunch' } })
      .expect(200)
    const row = getDb().prepare('SELECT * FROM track_events WHERE event = ?').get('home_decision_click') as any
    expect(row).toBeTruthy()
    expect(JSON.parse(row.props).meal).toBe('lunch')
  })

  it('rejects empty event with 400', async () => {
    const res = await auth(request(createApp()).post('/api/track')).send({ event: '' })
    expect(res.status).toBe(400)
  })
})
```

- [ ] **Step 2: 错误中间件**

Create `ficus-server/src/middleware/error.ts`:

```ts
import type { ErrorRequestHandler } from 'express'

// 兜底：所有未捕获异常统一返回 500 + 友好文案（不外泄堆栈）
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error('[server error]', err)
  res.status(500).json({ ok: false, code: 'SERVER_ERROR', msg: '服务器开小差了，请稍后重试' })
}
```

- [ ] **Step 3: app.ts 全量装配（最终版）**

Replace `ficus-server/src/app.ts`:

```ts
import express from 'express'
import { authRouter } from './routes/auth'
import { shopsRouter } from './routes/shops'
import { userRouter } from './routes/user'
import { healthRouter } from './routes/health'
import { trackRouter } from './routes/track'
import { requireAuth } from './middleware/auth'
import { errorHandler } from './middleware/error'

export function createApp() {
  const app = express()
  app.use(express.json())
  app.get('/api/health', (_req, res) => res.json({ ok: true }))
  app.use('/api/auth', authRouter)
  app.use('/api/shops', requireAuth, shopsRouter)
  app.use('/api/user', requireAuth, userRouter)
  app.use('/api/health', requireAuth, healthRouter)
  app.use('/api/track', requireAuth, trackRouter)
  app.use(errorHandler)
  return app
}
```

- [ ] **Step 4: index.ts 启动引导（建表 + 种子）**

Replace `ficus-server/src/index.ts`:

```ts
import { createApp } from './app'
import { config } from './config'
import { getDb } from './db/connection'
import { migrate } from './db/migrate'
import { seedShops } from './db/seed'

// 启动即建表 + 写种子（幂等）
const db = getDb()
migrate(db)
seedShops(db)

createApp().listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(`ficus-server listening on http://localhost:${config.port}`)
})
```

- [ ] **Step 5: build 拷贝资源脚本**

Create `ficus-server/scripts/copy-assets.js`:

```js
// tsc 不会拷贝 .sql，构建后手动放到 dist/db/，使 migrate() 能在 dist 下读到
const fs = require('fs')
const path = require('path')
fs.mkdirSync(path.join('dist', 'db'), { recursive: true })
fs.copyFileSync(path.join('src', 'db', 'schema.sql'), path.join('dist', 'db', 'schema.sql'))
console.log('copied schema.sql -> dist/db/schema.sql')
```

修改 `ficus-server/package.json` 的 `scripts.build`：

```json
"build": "tsc -p tsconfig.json && node scripts/copy-assets.js",
```

- [ ] **Step 6: README**

Create `ficus-server/README.md`:

````markdown
# ficus-server

「今日吃啥」MVP 后端（Node.js + Express + TypeScript + SQLite）。零外部依赖，本地一键跑起。

## 启动

```bash
cd ficus-server
npm install
npm run dev      # tsx 热重载，监听 http://localhost:3000
```

首次启动自动建表 + 写入 40 家种子餐厅，数据库文件 `data/ficus.db`。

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

- 后端切回 MySQL + Redis（接口/模型已对齐 SQLite）
- 接入真实微信 `code2session`（替换 `routes/auth.ts` 的 dev TODO）
- 接入腾讯位置服务 API（替换种子为真实 POI）
- 全站 HTTPS + 域名备案 + 合法域名配置
- 敏感数据字段级加密（本地 SQLite 为明文，仅开发态）
````

- [ ] **Step 7: 跑全量测试**

Run:
```bash
npm test
```
Expected: 全部测试 PASS（health / migrate / seed / calorie / geo / cache / recommend / auth / shops / user / health / track）。

- [ ] **Step 8: 手动冒烟**

Run（另开终端）:
```bash
npm run dev
```
按 README 的 curl 冒烟脚本执行，确认 login/recommend/list/health-profile 均返回 `{ok:true,...}`。

- [ ] **Step 9: 提交**

```bash
git add ficus-server/src/routes/track.ts ficus-server/src/middleware/error.ts ficus-server/src/app.ts ficus-server/src/index.ts ficus-server/scripts ficus-server/package.json ficus-server/README.md ficus-server/tests/api/track.test.ts
git commit -m "feat(server): 埋点路由 + 错误中间件 + 全量装配 + 启动引导 + README"
```

---

## 验收（Plan 1 完成）

- [ ] `npm test` 全绿
- [ ] `npm run dev` 起服务，curl 冒烟通过
- [ ] 8 张表已建，40 家种子餐厅入库
- [ ] 推荐算法、热量算法（误差≤5%）有单测保证
- [ ] 所有受保护接口 401 鉴权生效

Plan 1 产出可独立运行、可测试的后端 API，为 Plan 2（前端）提供完整接口契约。

---

