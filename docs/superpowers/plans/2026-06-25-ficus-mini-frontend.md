# ficus-mini 前端实现计划（Plan 2）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在现有 `ficus-mini` 脚手架（TS + SASS + Skyline + glass-easel）上实现「今日吃啥」MVP 全部前端：3 Tab + 9 页 + 7 复用组件 + 全套 Skyline 动效，对接 Plan 1 后端 API。

**Architecture:** 页面用 `Component()` 构造（贴合 Skyline/glass-easel）。固定栏用「page flex 列 → 顶栏 / scroll-view(flex:1) / 底栏」骨架替代 `position: fixed`。动效 CSS 优先（`@keyframes` + `transition`），统一抽 `_theme.scss`/`_motion.scss` 令牌；序列动效用 `utils/motion.ts` 带锁 `playSwitch`；按压反馈用 `behaviors/pressable.ts`。数据全部走后端 REST，`utils/request.ts` 统一注入 Mock token，失败降级本地缓存。

**Tech Stack:** 微信小程序原生（WXML + WXSS/SASS + TypeScript），Skyline 渲染器，glass-easel。后端联调 `http://localhost:3000/api`（开发者工具勾选「不校验合法域名」）。

**测试策略（spec 第 5.5 节）：** 前端不做组件级单测（基建重、收益低），改为 **tsc 类型检查 + 手动验收清单**（映射 PRD 第九节），最终在微信开发者工具逐条核对。

**全局技术决策：**
- TabBar 用**纯文字**（不配 iconPath），避免二进制图标资源；选中色 `#FF6B35`。
- 每个页面 json 加 `"renderer": "skyline"` 启用 Skyline；固定栏用 flex 骨架。
- 前端**不重复算法**（推荐/热量权威源在后端），仅做接口调用与展示，避免双源不一致（YAGNI）。
- 删除脚手架默认 `index`/`logs` 页，替换为真实页面。

---

## Task 1: 全局基建（app 壳 + 主题 + 动效令牌 + config）

**Files:**
- Modify: `ficus-mini/miniprogram/app.json`
- Modify: `ficus-mini/miniprogram/app.ts`
- Modify: `ficus-mini/miniprogram/app.scss`
- Create: `ficus-mini/miniprogram/styles/_theme.scss`
- Create: `ficus-mini/miniprogram/styles/_motion.scss`
- Create: `ficus-mini/miniprogram/config.ts`
- Modify: `ficus-mini/typings/index.d.ts`
- Delete: `ficus-mini/miniprogram/pages/index/`、`pages/logs/`

- [ ] **Step 1: config.ts**

Create `ficus-mini/miniprogram/config.ts`:

```ts
// 后端地址（开发者工具需勾选「不校验合法域名」）
export const API_BASE = 'http://localhost:3000/api'
// 产品主色 RGB(255,107,53)
export const THEME_COLOR = '#FF6B35'
// 默认定位（上海 CBD，定位失败兜底）
export const DEFAULT_LOCATION = { lat: 31.2304, lng: 121.4737 }
```

- [ ] **Step 2: 扩展 IAppOption 类型**

Replace `ficus-mini/typings/index.d.ts`:

```ts
/// <reference path="./types/index.d.ts" />

interface IAppOption {
  globalData: {
    token: string
    userId: number
    openid: string
    location?: { lat: number; lng: number }
    reduceMotion: boolean
  }
  /** 已登录就绪回调（页面可在 onShow 注册避免竞态） */
  loginReady?: () => void
}
```

- [ ] **Step 3: _theme.scss 主题令牌**

Create `ficus-mini/miniprogram/styles/_theme.scss`:

```scss
$theme: #ff6b35;            // RGB(255,107,53)
$theme-light: #fff1ea;
$text-main: #1a1a1a;
$text-sub: #8a8a8a;
$bg-page: #f6f7f9;
$bg-card: #ffffff;
$border: #ececec;
$danger: #e54848;
$radius-card: 24rpx;
$shadow-card: 0 8rpx 32rpx rgba(0, 0, 0, 0.06);
```

- [ ] **Step 4: _motion.scss 动效令牌 + 全局降级**

Create `ficus-mini/miniprogram/styles/_motion.scss`:

```scss
$dur-fast: 100ms;
$dur-base: 200ms;
$dur-card: 250ms;
$dur-slow: 300ms;
$ease-out: cubic-bezier(0, 0, 0.2, 1);
$ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);
$ease-spring: cubic-bezier(0.17, 0.89, 0.32, 1.28);

// 入场动效
@keyframes fade-up {
  from { opacity: 0; transform: translateY(20rpx); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes card-in {
  from { opacity: 0; transform: translateY(30rpx); }
  to { opacity: 1; transform: translateY(0); }
}

// 降级：减少动态效果时，所有位移/缩放/弹性退化为纯淡入
.reduce-motion {
  .anim-translate, .anim-scale, .anim-spring {
    animation: fade-in $dur-base $ease-out !important;
    transition: opacity $dur-base !important;
  }
}
```

- [ ] **Step 5: app.scss 全局样式**

Replace `ficus-mini/miniprogram/app.scss`:

```scss
@import './styles/theme';
@import './styles/motion';

page {
  background: $bg-page;
  color: $text-main;
  font-size: 28rpx;
  -webkit-font-smoothing: antialiased;
}

.page-flex {
  display: flex;
  flex-direction: column;
  height: 100vh;
}
.scroll-body {
  flex: 1;
  min-height: 0; // Skyline 下 scroll-view 需要确定高度
}

// 通用按钮
.btn-primary {
  background: $theme;
  color: #fff;
  border-radius: 999rpx;
  text-align: center;
}
```

- [ ] **Step 6: app.ts（登录 + reduceMotion）**

Replace `ficus-mini/miniprogram/app.ts`:

```ts
import { login } from './utils/auth'

App<IAppOption>({
  globalData: {
    token: '',
    userId: 0,
    openid: '',
    reduceMotion: false,
  },
  onLaunch() {
    // 动效降级：检测系统「减少动态效果」（基础库支持则取值）
    try {
      const sys = wx.getSystemInfoSync() as WechatMiniprogram.SystemInfo
      this.globalData.reduceMotion = false // MVP 默认不降级；接入后可按 sys.performance 判定
      void sys
    } catch (e) { /* ignore */ }

    // 登录（dev Mock）；失败静默，页面按需重试
    login().catch(() => {})
  },
})
```

- [ ] **Step 7: app.json（pages + 纯文字 tabBar + skyline）**

Replace `ficus-mini/miniprogram/app.json`:

```json
{
  "pages": [
    "pages/home/home",
    "pages/health/health",
    "pages/mine/mine",
    "pages/shop-list/shop-list",
    "pages/shop-detail/shop-detail",
    "pages/preference/preference",
    "pages/health-profile/health-profile",
    "pages/agreement/agreement",
    "pages/privacy/privacy"
  ],
  "window": {
    "navigationBarTextStyle": "black",
    "navigationStyle": "custom"
  },
  "tabBar": {
    "color": "#9aa0a6",
    "selectedColor": "#FF6B35",
    "backgroundColor": "#ffffff",
    "borderStyle": "white",
    "list": [
      { "pagePath": "pages/home/home", "text": "首页" },
      { "pagePath": "pages/health/health", "text": "健康" },
      { "pagePath": "pages/mine/mine", "text": "我的" }
    ]
  },
  "style": "v2",
  "rendererOptions": {
    "skyline": {
      "defaultDisplayBlock": true,
      "defaultContentBox": true,
      "tagNameStyleIsolation": "legacy",
      "disableABTest": true,
      "sdkVersionBegin": "3.0.0",
      "sdkVersionEnd": "15.255.255"
    }
  },
  "componentFramework": "glass-easel",
  "sitemapLocation": "sitemap.json",
  "lazyCodeLoading": "requiredComponents"
}
```

- [ ] **Step 8: 删除脚手架默认页**

删除 `ficus-mini/miniprogram/pages/index/` 与 `ficus-mini/miniprogram/pages/logs/` 整个目录。

- [ ] **Step 9: 类型检查**

Run（在 `ficus-mini/` 下，需先确保 `utils/auth.ts` 等被 Task 2 创建——本步仅校验本任务产物不报错；完整 tsc 在 Task 2 后跑）:
```bash
cd ficus-mini && npx tsc --noEmit
```
Expected: 本任务的 config.ts/app.ts 不报错（auth 引用在 Task 2 解决；若报 cannot find module './utils/auth' 属预期，Task 2 补齐）。

- [ ] **Step 10: 提交**

```bash
git add ficus-mini/miniprogram/app.json ficus-mini/miniprogram/app.ts ficus-mini/miniprogram/app.scss ficus-mini/miniprogram/config.ts ficus-mini/miniprogram/styles ficus-mini/typings/index.d.ts
git rm -r ficus-mini/miniprogram/pages/index ficus-mini/miniprogram/pages/logs
git commit -m "feat(mini): 全局基建——app 壳/主题/动效令牌/tabBar/config"
```

---

## Task 2: 工具层 + 按压行为（request / auth / location / track / motion / pressable）

**Files:**
- Create: `ficus-mini/miniprogram/utils/request.ts`
- Create: `ficus-mini/miniprogram/utils/auth.ts`
- Create: `ficus-mini/miniprogram/utils/location.ts`
- Create: `ficus-mini/miniprogram/utils/track.ts`
- Create: `ficus-mini/miniprogram/utils/motion.ts`
- Create: `ficus-mini/miniprogram/behaviors/pressable.ts`
- Delete: `ficus-mini/miniprogram/utils/util.ts`（脚手架默认）

- [ ] **Step 1: request.ts（统一注入 token）**

Create `ficus-mini/miniprogram/utils/request.ts`:

```ts
import { API_BASE } from '../config'

export interface ApiBody<T = any> {
  ok: boolean
  code?: string
  msg?: string
  [k: string]: any
}

/** 统一请求：自动注入 Mock token；ok=false 走 reject，ok=true resolve 整个 body */
export function request<T extends ApiBody = ApiBody>(opts: {
  url: string
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  data?: any
}): Promise<T> {
  const token = wx.getStorageSync('token') || ''
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${API_BASE}${opts.url}`,
      method: opts.method || 'GET',
      data: opts.data,
      header: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      success: (res) => {
        const body = res.data as T
        if (body && body.ok) resolve(body)
        else reject(body)
      },
      fail: (err) => reject({ ok: false, code: 'NETWORK', msg: '网络开小差了', err }),
    })
  })
}
```

- [ ] **Step 2: auth.ts（wx.login → 后端 Mock 登录）**

Create `ficus-mini/miniprogram/utils/auth.ts`:

```ts
import { request } from './request'

export interface LoginResult {
  token: string
  userId: number
  openid: string
}

export function isLoggedIn(): boolean {
  return !!wx.getStorageSync('token')
}

export function login(): Promise<LoginResult> {
  return new Promise((resolve, reject) => {
    wx.login({
      success: ({ code }) => {
        request<{ token: string; user: { id: number; openid: string } }>({
          url: '/auth/login',
          method: 'POST',
          data: { code: code || 'guest' },
        })
          .then((body) => {
            const { token, user } = body
            wx.setStorageSync('token', token)
            wx.setStorageSync('userId', user.id)
            wx.setStorageSync('openid', user.openid)
            const app = getApp<IAppOption>()
            app.globalData.token = token
            app.globalData.userId = user.id
            app.globalData.openid = user.openid
            app.loginReady?.()
            resolve({ token, userId: user.id, openid: user.openid })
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
    })
  }
  return login()
}
```

- [ ] **Step 3: location.ts（授权前置 + 兜底）**

Create `ficus-mini/miniprogram/utils/location.ts`:

```ts
import { DEFAULT_LOCATION } from '../config'

export interface Loc { lat: number; lng: number }

function rawGet(): Promise<Loc> {
  return new Promise((resolve, reject) => {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => resolve({ lat: res.latitude, lng: res.longitude }),
      fail: reject,
    })
  })
}

/** 前置授权说明 → 定位；失败/拒绝返回兜底默认点位 */
export function ensureLocation(): Promise<Loc> {
  return new Promise((resolve) => {
    wx.getSetting({
      success: (res) => {
        if (res.authSetting['scope.userLocation'] === false) {
          wx.showModal({
            title: '需要定位授权',
            content: '用于推荐你周边的餐厅，请允许定位权限',
            confirmText: '去设置',
            success: (m) => {
              if (m.confirm) {
                wx.openSetting({
                  success: (s) => {
                    if (s.authSetting['scope.userLocation']) rawGet().then(resolve, () => resolve(DEFAULT_LOCATION))
                    else resolve(DEFAULT_LOCATION)
                  },
                  fail: () => resolve(DEFAULT_LOCATION),
                })
              } else {
                resolve(DEFAULT_LOCATION)
              }
            },
          })
        } else {
          rawGet().then(resolve, () => resolve(DEFAULT_LOCATION))
        }
      },
      fail: () => resolve(DEFAULT_LOCATION),
    })
  })
}
```

- [ ] **Step 4: track.ts（fire-and-forget）**

Create `ficus-mini/miniprogram/utils/track.ts`:

```ts
import { request } from './request'

export function track(event: string, props: Record<string, any> = {}) {
  request({ url: '/track', method: 'POST', data: { event, props } }).catch(() => {})
}
```

- [ ] **Step 5: motion.ts（带锁序列动效）**

Create `ficus-mini/miniprogram/utils/motion.ts`:

```ts
/**
 * 换一批 / 黑名单替换的序列动效：旧卡离场 → gap → 新卡入场 → 解锁
 * 播放期间 isBusy 为真，调用方据此拦截重复点击（防抖）。
 * 返回是否成功启动（busy 中返回 false）。
 */
export function playSwitch(opts: {
  onLeave: () => void
  onEnter: () => void
  gapMs?: number
  totalMs?: number
  isBusy: () => boolean
  setBusy: (b: boolean) => void
}): boolean {
  if (opts.isBusy()) return false
  opts.setBusy(true)
  opts.onLeave()
  setTimeout(() => opts.onEnter(), opts.gapMs ?? 80)
  setTimeout(() => opts.setBusy(false), opts.totalMs ?? 450)
  return true
}
```

- [ ] **Step 6: pressable 行为（按压反馈）**

Create `ficus-mini/miniprogram/behaviors/pressable.ts`:

```ts
/** 通用按压反馈：touchstart/touchend 切 _pressing，配合 CSS scale 过渡 */
export const pressable = Behavior({
  data: { _pressing: false },
  methods: {
    onPressStart(this: WechatMiniprogram.Component.TrivialInstance) {
      this.setData({ _pressing: true })
    },
    onPressEnd(this: WechatMiniprogram.Component.TrivialInstance) {
      this.setData({ _pressing: false })
    },
  },
})
```

- [ ] **Step 7: 删除脚手架 util.ts**

```bash
git rm ficus-mini/miniprogram/utils/util.ts
```

- [ ] **Step 8: tsc 类型检查**

Run:
```bash
cd ficus-mini && npx tsc --noEmit
```
Expected: 无错误（app.ts 的 auth 引用现已解析）。

- [ ] **Step 9: 提交**

```bash
git add ficus-mini/miniprogram/utils ficus-mini/miniprogram/behaviors
git commit -m "feat(mini): 工具层 request/auth/location/track/motion + pressable 行为"
```

---

## Task 3: 共享类型 + 基础组件（empty-state / safe-area / meal-switch）

**Files:**
- Create: `ficus-mini/miniprogram/types.ts`
- Create: `ficus-mini/miniprogram/components/empty-state/{json,ts,scss,wxml}`
- Create: `ficus-mini/miniprogram/components/safe-area/{json,ts,scss,wxml}`
- Create: `ficus-mini/miniprogram/components/meal-switch/{json,ts,scss,wxml}`

- [ ] **Step 1: 共享类型 types.ts**

Create `ficus-mini/miniprogram/types.ts`:

```ts
export interface SignatureDish { name: string; calories: number }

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
  health_tags: string[]
  signature_dishes: SignatureDish[]
  featured_tags: string[]
  distanceKm?: number
  favorited?: boolean
  blacklisted?: boolean
}

export type LoadStatus = 'loading' | 'success' | 'error' | 'empty'
```

- [ ] **Step 2: empty-state 组件**

Create `ficus-mini/miniprogram/components/empty-state/empty-state.json`:

```json
{ "component": true, "renderer": "skyline" }
```

Create `ficus-mini/miniprogram/components/empty-state/empty-state.ts`:

```ts
Component({
  properties: {
    desc: { type: String, value: '暂无数据' },
    actionText: { type: String, value: '' },
  },
  methods: {
    onAction() {
      this.triggerEvent('action')
    },
  },
})
```

Create `ficus-mini/miniprogram/components/empty-state/empty-state.wxml`:

```xml
<view class="empty anim-translate">
  <view class="empty__icon">🍽️</view>
  <view class="empty__desc">{{desc}}</view>
  <view wx:if="{{actionText}}" class="empty__btn btn-primary" bindtap="onAction">{{actionText}}</view>
</view>
```

Create `ficus-mini/miniprogram/components/empty-state/empty-state.scss`:

```scss
@import '../../styles/theme';
@import '../../styles/motion';
.empty {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 120rpx 0;
  &__icon { font-size: 96rpx; margin-bottom: 24rpx; }
  &__desc { color: $text-sub; font-size: 28rpx; margin-bottom: 32rpx; }
  &__btn { padding: 18rpx 56rpx; font-size: 28rpx; }
}
```

- [ ] **Step 3: safe-area 组件（底部安全区占位）**

Create `ficus-mini/miniprogram/components/safe-area/safe-area.json`:

```json
{ "component": true, "renderer": "skyline" }
```

Create `ficus-mini/miniprogram/components/safe-area/safe-area.ts`:

```ts
Component({
  data: { paddingBottom: 0 },
  lifetimes: {
    attached() {
      try {
        const { paddingBottom } = wx.getWindowInfo()
        this.setData({ paddingBottom: paddingBottom || 0 })
      } catch (e) { /* ignore */ }
    },
  },
})
```

Create `ficus-mini/miniprogram/components/safe-area/safe-area.wxml`:

```xml
<view class="safe" style="height:{{paddingBottom}}px"></view>
```

Create `ficus-mini/miniprogram/components/safe-area/safe-area.scss`:

```scss
.safe { width: 100%; }
```

- [ ] **Step 4: meal-switch 组件（午餐/晚餐胶囊，分时默认）**

Create `ficus-mini/miniprogram/components/meal-switch/meal-switch.json`:

```json
{ "component": true, "renderer": "skyline" }
```

Create `ficus-mini/miniprogram/components/meal-switch/meal-switch.ts`:

```ts
Component({
  properties: {
    value: { type: String, value: '' }, // 'lunch' | 'dinner'；空则按时间默认
  },
  data: { meal: 'lunch' as 'lunch' | 'dinner' },
  lifetimes: {
    attached() {
      const init = this.data.value || (new Date().getHours() < 16 ? 'lunch' : 'dinner')
      this.setData({ meal: init })
      this.triggerEvent('change', { meal: init })
    },
  },
  methods: {
    onSwitch(e: WechatMiniprogram.TouchEvent) {
      const meal = e.currentTarget.dataset.meal as 'lunch' | 'dinner'
      if (meal === this.data.meal) return
      this.setData({ meal })
      this.triggerEvent('change', { meal })
    },
  },
})
```

Create `ficus-mini/miniprogram/components/meal-switch/meal-switch.wxml`:

```xml
<view class="switch">
  <view class="switch__item {{meal==='lunch'?'is-active':''}}" data-meal="lunch" bindtap="onSwitch">午餐</view>
  <view class="switch__item {{meal==='dinner'?'is-active':''}}" data-meal="dinner" bindtap="onSwitch">晚餐</view>
</view>
```

Create `ficus-mini/miniprogram/components/meal-switch/meal-switch.scss`:

```scss
@import '../../styles/theme';
@import '../../styles/motion';
.switch {
  display: flex; background: $bg-page; border-radius: 999rpx; padding: 4rpx;
  &__item {
    padding: 8rpx 28rpx; font-size: 26rpx; color: $text-sub; border-radius: 999rpx;
    transition: all $dur-base $ease-out;
  }
  &__item.is-active { background: $theme; color: #fff; }
}
```

- [ ] **Step 5: tsc 检查 + 提交**

```bash
cd ficus-mini && npx tsc --noEmit
cd ..
git add ficus-mini/miniprogram/types.ts ficus-mini/miniprogram/components/empty-state ficus-mini/miniprogram/components/safe-area ficus-mini/miniprogram/components/meal-switch
git commit -m "feat(mini): 共享类型 + empty-state/safe-area/meal-switch 组件"
```

---

## Task 4: 核心组件（restaurant-card / filter-bar / filter-panel / calorie-progress）

**Files:**
- Create: `ficus-mini/miniprogram/components/restaurant-card/{json,ts,scss,wxml}`
- Create: `ficus-mini/miniprogram/components/filter-bar/{json,ts,scss,wxml}`
- Create: `ficus-mini/miniprogram/components/filter-panel/{json,ts,scss,wxml}`
- Create: `ficus-mini/miniprogram/components/calorie-progress/{json,ts,scss,wxml}`

- [ ] **Step 1: restaurant-card 组件（推荐/列表两模式 + 按压 + 收藏动效）**

Create `ficus-mini/miniprogram/components/restaurant-card/restaurant-card.json`:

```json
{ "component": true, "renderer": "skyline" }
```

Create `ficus-mini/miniprogram/components/restaurant-card/restaurant-card.ts`:

```ts
import { pressable } from '../../behaviors/pressable'
import type { Shop } from '../../types'

Component({
  behaviors: [pressable],
  properties: {
    shop: { type: Object, value: {} as Shop },
    mode: { type: String, value: 'recommend' }, // 'recommend' | 'list'
    fresh: { type: Boolean, value: true }, // 是否播放入场动效
  },
  methods: {
    onDetail() {
      this.triggerEvent('detail', { id: this.data.shop.id })
    },
    onFavorite() {
      const shop = this.data.shop as Shop
      this.triggerEvent('favorite', { id: shop.id, favorited: !!shop.favorited })
    },
  },
})
```

Create `ficus-mini/miniprogram/components/restaurant-card/restaurant-card.wxml`:

```xml
<view class="card {{_pressing?'is-press':''}} {{fresh?'card-in':''}} {{mode==='list'?'is-list':''}}" bindtap="onDetail">
  <view class="card__head">
    <view class="card__name">{{shop.name}}</view>
    <view class="card__fav {{shop.favorited?'is-on':''}}" catchtap="onFavorite">{{shop.favorited ? '❤' : '♡'}}</view>
  </view>
  <view class="card__meta">
    <text>⭐ {{shop.rating}}</text>
    <text>¥{{shop.avg_price}}/人</text>
    <text wx:if="{{shop.distanceKm}}">{{shop.distanceKm}}km</text>
    <text class="card__cuisine">{{shop.cuisine}}</text>
  </view>
  <view class="card__tags">
    <text wx:for="{{shop.health_tags}}" wx:key="*this" class="tag tag--health">{{item}}</text>
    <text wx:for="{{shop.featured_tags}}" wx:key="*this" class="tag">{{item}}</text>
  </view>
  <view wx:if="{{mode==='recommend'}}" class="card__more">查看详情 ›</view>
</view>
```

Create `ficus-mini/miniprogram/components/restaurant-card/restaurant-card.scss`:

```scss
@import '../../styles/theme';
@import '../../styles/motion';
.card {
  background: $bg-card; border-radius: $radius-card; padding: 32rpx;
  box-shadow: $shadow-card; transition: transform $dur-fast $ease-out, box-shadow $dur-fast $ease-out;
  &.is-press { transform: scale(0.98); box-shadow: 0 4rpx 16rpx rgba(0,0,0,0.05); }
  &.card-in { animation: card-in $dur-slow $ease-out both; }
  &.is-list { margin-bottom: 24rpx; }
  &__head { display: flex; justify-content: space-between; align-items: center; }
  &__name { font-size: 34rpx; font-weight: 600; }
  &__fav {
    font-size: 40rpx; color: $text-sub;
    transition: transform $dur-card $ease-spring, color $dur-card $ease-out;
    &.is-on { color: $theme; }
  }
  &__meta { display: flex; gap: 24rpx; margin: 16rpx 0; color: $text-sub; font-size: 26rpx; }
  &__cuisine { color: $theme; }
  &__tags { display: flex; flex-wrap: wrap; gap: 12rpx; }
  &__more { margin-top: 20rpx; color: $theme; font-size: 26rpx; }
}
.tag {
  font-size: 22rpx; padding: 4rpx 16rpx; border-radius: 999rpx; background: $bg-page; color: $text-sub;
  &--health { background: $theme-light; color: $theme; }
}
```

- [ ] **Step 2: filter-bar 组件（首页快捷筛选横滑标签）**

Create `ficus-mini/miniprogram/components/filter-bar/filter-bar.json`:

```json
{ "component": true, "renderer": "skyline" }
```

Create `ficus-mini/miniprogram/components/filter-bar/filter-bar.ts`:

```ts
Component({
  properties: {
    tags: { type: Array, value: [] as { key: string; label: string }[] },
    active: { type: String, value: '' },
  },
  methods: {
    onTag(e: WechatMiniprogram.TouchEvent) {
      const key = e.currentTarget.dataset.key as string
      this.triggerEvent('change', { key: this.data.active === key ? '' : key })
    },
    onMore() { this.triggerEvent('more') },
  },
})
```

Create `ficus-mini/miniprogram/components/filter-bar/filter-bar.wxml`:

```xml
<scroll-view scroll-x class="bar">
  <view wx:for="{{tags}}" wx:key="key"
        class="bar__item {{active===item.key?'is-active':''}}"
        data-key="{{item.key}}" bindtap="onTag">{{item.label}}</view>
  <view class="bar__item bar__more" bindtap="onMore">筛选 ▾</view>
</scroll-view>
```

Create `ficus-mini/miniprogram/components/filter-bar/filter-bar.scss`:

```scss
@import '../../styles/theme';
@import '../../styles/motion';
.bar { white-space: nowrap; padding: 16rpx 0; }
.bar__item {
  display: inline-block; padding: 10rpx 28rpx; margin-right: 16rpx;
  border-radius: 999rpx; background: $bg-card; color: $text-sub; font-size: 26rpx;
  border: 1rpx solid $border; transition: all $dur-base $ease-out;
}
.bar__item.is-active { background: $theme; color: #fff; border-color: $theme; }
.bar__more { color: $text-main; }
```

- [ ] **Step 3: filter-panel 组件（列表页半屏多选筛选）**

Create `ficus-mini/miniprogram/components/filter-panel/filter-panel.json`:

```json
{ "component": true, "renderer": "skyline" }
```

Create `ficus-mini/miniprogram/components/filter-panel/filter-panel.ts`:

```ts
Component({
  properties: {
    show: { type: Boolean, value: false },
    // 选项分组
    groups: {
      type: Array,
      value: [] as { field: string; label: string; options: { value: string; label: string }[] }[],
    },
    // 已选：{ field: string[] }
    selected: { type: Object, value: {} as Record<string, string[]> },
  },
  data: { _draft: {} as Record<string, string[]> },
  observers: {
    show(v: boolean) {
      if (v) this.setData({ _draft: JSON.parse(JSON.stringify(this.data.selected)) })
    },
  },
  methods: {
    onToggle(e: WechatMiniprogram.TouchEvent) {
      const { field, value } = e.currentTarget.dataset
      const draft = this.data._draft as Record<string, string[]>
      const arr = draft[field] ? [...draft[field]] : []
      const i = arr.indexOf(value)
      if (i >= 0) arr.splice(i, 1)
      else arr.push(value)
      this.setData({ [`_draft.${field}`]: arr })
    },
    onReset() {
      this.setData({ _draft: {} })
    },
    onConfirm() {
      this.triggerEvent('confirm', { selected: this.data._draft })
      this.triggerEvent('close')
    },
    onClose() { this.triggerEvent('close') },
    onMask() { this.triggerEvent('close') },
  },
})
```

Create `ficus-mini/miniprogram/components/filter-panel/filter-panel.wxml`:

```xml
<view wx:if="{{show}}" class="root">
  <view class="mask" bindtap="onMask"></view>
  <view class="panel">
    <view class="panel__head">筛选</view>
    <view class="panel__body">
      <view class="group" wx:for="{{groups}}" wx:key="field" wx:for-item="g">
        <view class="group__title">{{g.label}}</view>
        <view class="group__opts">
          <view wx:for="{{g.options}}" wx:key="value" wx:for-item="opt"
                class="opt {{_draft[g.field] && _draft[g.field].indexOf(opt.value)>=0?'is-on':''}}"
                data-field="{{g.field}}" data-value="{{opt.value}}" bindtap="onToggle">{{opt.label}}</view>
        </view>
      </view>
    </view>
    <view class="panel__foot">
      <view class="panel__btn panel__btn--ghost" bindtap="onReset">重置</view>
      <view class="panel__btn btn-primary" bindtap="onConfirm">确认</view>
    </view>
  </view>
</view>
```

Create `ficus-mini/miniprogram/components/filter-panel/filter-panel.scss`:

```scss
@import '../../styles/theme';
@import '../../styles/motion';
.root { position: fixed; left: 0; top: 0; right: 0; bottom: 0; z-index: 100; }
.mask { position: absolute; inset: 0; background: rgba(0,0,0,0.4); animation: fade-in $dur-base $ease-out; }
.panel {
  position: absolute; left: 0; right: 0; bottom: 0; background: $bg-card;
  border-radius: 32rpx 32rpx 0 0; padding: 32rpx; max-height: 70vh;
  animation: slide-up $dur-card $ease-out;
}
@keyframes slide-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
.panel__head { font-size: 32rpx; font-weight: 600; margin-bottom: 24rpx; }
.panel__body { max-height: 50vh; overflow-y: auto; }
.group { margin-bottom: 24rpx; }
.group__title { font-size: 26rpx; color: $text-sub; margin-bottom: 16rpx; }
.group__opts { display: flex; flex-wrap: wrap; gap: 16rpx; }
.opt { padding: 12rpx 28rpx; border-radius: 999rpx; background: $bg-page; font-size: 26rpx; border: 1rpx solid $border; }
.opt.is-on { background: $theme-light; color: $theme; border-color: $theme; }
.panel__foot { display: flex; gap: 24rpx; margin-top: 24rpx; }
.panel__btn { flex: 1; text-align: center; padding: 22rpx 0; border-radius: 999rpx; }
.panel__btn--ghost { background: $bg-page; color: $text-main; }
```

- [ ] **Step 4: calorie-progress 组件（热量进度条）**

Create `ficus-mini/miniprogram/components/calorie-progress/calorie-progress.json`:

```json
{ "component": true, "renderer": "skyline" }
```

Create `ficus-mini/miniprogram/components/calorie-progress/calorie-progress.ts`:

```ts
Component({
  properties: {
    intake: { type: Number, value: 0 },
    target: { type: Number, value: 0 },
  },
  data: { percent: 0, overflow: false },
  observers: {
    'intake, target'(intake: number, target: number) {
      if (!target) { this.setData({ percent: 0, overflow: false }); return }
      const p = Math.min(intake / target, 1)
      this.setData({ percent: Math.round(p * 100), overflow: intake > target })
    },
  },
})
```

Create `ficus-mini/miniprogram/components/calorie-progress/calorie-progress.wxml`:

```xml
<view class="cp">
  <view class="cp__top">
    <text>{{intake}} kcal</text>
    <text wx:if="{{target}}">/ {{target}} kcal（{{percent}}%）</text>
  </view>
  <view class="cp__track">
    <view class="cp__fill {{overflow?'is-overflow':''}}" style="width:{{percent}}%"></view>
  </view>
</view>
```

Create `ficus-mini/miniprogram/components/calorie-progress/calorie-progress.scss`:

```scss
@import '../../styles/theme';
@import '../../styles/motion';
.cp { width: 100%; }
.cp__top { display: flex; justify-content: space-between; font-size: 26rpx; color: $text-sub; margin-bottom: 16rpx; }
.cp__track { height: 20rpx; background: $bg-page; border-radius: 999rpx; overflow: hidden; }
.cp__fill { height: 100%; background: $theme; border-radius: 999rpx; transition: width $dur-slow $ease-out; }
.cp__fill.is-overflow { background: $danger; }
```

- [ ] **Step 5: tsc 检查 + 提交**

```bash
cd ficus-mini && npx tsc --noEmit
cd ..
git add ficus-mini/miniprogram/components/restaurant-card ficus-mini/miniprogram/components/filter-bar ficus-mini/miniprogram/components/filter-panel ficus-mini/miniprogram/components/calorie-progress
git commit -m "feat(mini): restaurant-card/filter-bar/filter-panel/calorie-progress 组件"
```

---

## Task 5: 首页 home（核心决策 + 全套首屏动效）

**Files:**
- Create: `ficus-mini/miniprogram/pages/home/{home.json,home.ts,home.scss,home.wxml}`

**Skyline 固定栏骨架：** `page-flex`(列) → 顶栏(块级) → `scroll-view.scroll-body`(flex:1)。

- [ ] **Step 1: home.json**

Create `ficus-mini/miniprogram/pages/home/home.json`:

```json
{
  "renderer": "skyline",
  "usingComponents": {
    "meal-switch": "/components/meal-switch/meal-switch",
    "restaurant-card": "/components/restaurant-card/restaurant-card",
    "filter-bar": "/components/filter-bar/filter-bar",
    "empty-state": "/components/empty-state/empty-state"
  }
}
```

- [ ] **Step 2: home.ts**

Create `ficus-mini/miniprogram/pages/home/home.ts`:

```ts
import { ensureLogin } from '../../utils/auth'
import { ensureLocation } from '../../utils/location'
import { request } from '../../utils/request'
import { track } from '../../utils/track'
import { playSwitch } from '../../utils/motion'
import type { Shop } from '../../types'

Component({
  data: {
    reduceMotion: false,
    locationText: '正在定位…',
    meal: 'lunch',
    decisionState: 'idle' as 'idle' | 'loading' | 'done',
    btnPressing: false,
    card: null as Shop | null,
    cardFresh: false,
    refreshCount: 0,
    showHint: false,
    activeFilter: '',
    filterTags: [
      { key: 'low-price', label: '低价' },
      { key: 'light', label: '低脂' },
      { key: 'favorite', label: '仅收藏' },
    ],
    _loc: { lat: 31.2304, lng: 121.4737 },
    _busy: false,
  },
  lifetimes: {
    attached() {
      const app = getApp<IAppOption>()
      this.setData({ reduceMotion: app.globalData.reduceMotion })
      ensureLogin().then(() => this.init())
    },
  },
  methods: {
    init() {
      ensureLocation().then((loc) => this.setData({ _loc: loc, locationText: '当前位置附近' }))
    },
    onRelocate() {
      ensureLocation().then((loc) => this.setData({ _loc: loc, locationText: '当前位置附近' }))
    },
    onMealChange(e: WechatMiniprogram.CustomEvent) {
      this.setData({ meal: e.detail.meal })
    },
    fetchRecommend(): Promise<Shop | null> {
      const { _loc, meal } = this.data
      return request<{ shop: Shop | null }>({
        url: `/shops/recommend?lat=${_loc.lat}&lng=${_loc.lng}&meal=${meal}`,
      }).then((b) => b.shop)
    },
    onMainTap() {
      const st = this.data.decisionState
      if (st === 'idle') return this.onRecommend()
      if (st === 'done') return this.onRefresh()
    },
    onRecommend() {
      if (this.data.decisionState === 'loading') return
      this.setData({ decisionState: 'loading' })
      track('home_decision_click', { meal: this.data.meal })
      this.fetchRecommend()
        .then((shop) => setTimeout(() => this.setData({ decisionState: 'done', card: shop, cardFresh: true }), 320))
        .catch(() => this.setData({ decisionState: 'done', card: null }))
    },
    onRefresh() {
      track('home_refresh_count', { count: this.data.refreshCount + 1 })
      playSwitch({
        isBusy: () => this.data._busy,
        setBusy: (b) => this.setData({ _busy: b }),
        onLeave: () => this.setData({ cardFresh: false }),
        onEnter: () => {
          this.fetchRecommend()
            .then((shop) => this.setData({ card: shop, cardFresh: true, refreshCount: this.data.refreshCount + 1 }))
            .catch(() => {})
          if (this.data.refreshCount + 1 >= 5) {
            this.setData({ showHint: true })
            setTimeout(() => this.setData({ showHint: false }), 3000)
          }
        },
      })
    },
    onFavorite(e: WechatMiniprogram.CustomEvent) {
      const { id, favorited } = e.detail
      request({ url: `/user/favorites/${id}`, method: favorited ? 'DELETE' : 'POST' })
        .then(() => {
          track('shop_collect', { id, favorited: !favorited })
          this.setData({ 'card.favorited': !favorited })
        })
        .catch(() => {})
    },
    onDetail(e: WechatMiniprogram.CustomEvent) {
      track('shop_detail_view', { id: e.detail.id })
      wx.navigateTo({ url: `/pages/shop-detail/shop-detail?id=${e.detail.id}` })
    },
    onTag(e: WechatMiniprogram.CustomEvent) {
      const key = e.detail.key
      this.setData({ activeFilter: key })
      if (!key) return
      const map: Record<string, string> = { 'low-price': 'max_price=30', 'light': 'health=低脂', 'favorite': 'only_favorite=1' }
      wx.navigateTo({ url: `/pages/shop-list/shop-list?${map[key]}` })
    },
    onMore() {
      wx.navigateTo({ url: '/pages/shop-list/shop-list' })
    },
    onCloseHint() {
      this.setData({ showHint: false })
    },
    onBtnPressStart() {
      this.setData({ btnPressing: true })
    },
    onBtnPressEnd() {
      this.setData({ btnPressing: false })
    },
  },
})
```

- [ ] **Step 3: home.wxml**

Create `ficus-mini/miniprogram/pages/home/home.wxml`:

```xml
<view class="page-flex home {{reduceMotion?'reduce-motion':''}}">
  <view class="topbar anim-translate">
    <view class="topbar__loc" bindtap="onRelocate">
      <text>📍 {{locationText}}</text>
    </view>
    <meal-switch bind:change="onMealChange"/>
  </view>

  <scroll-view scroll-y class="scroll-body">
    <view class="decision">
      <view class="main-btn {{decisionState}} {{btnPressing?'is-press':''}}"
            bindtouchstart="onBtnPressStart" bindtouchend="onBtnPressEnd"
            bindtouchcancel="onBtnPressEnd" bindtap="onMainTap">
        <view wx:if="{{decisionState==='loading'}}" class="main-btn__spinner"></view>
        <text wx:elif="{{decisionState==='done'}}">↻ 换一批</text>
        <text wx:else>帮我选今天吃什么</text>
      </view>
      <view wx:if="{{decisionState==='idle'}}" class="main-btn__sub anim-translate">10秒搞定今日用餐</view>

      <view wx:if="{{decisionState==='done'}}" class="result">
        <restaurant-card wx:if="{{card}}" shop="{{card}}" mode="recommend" fresh="{{cardFresh}}"
                         bind:detail="onDetail" bind:favorite="onFavorite"/>
        <empty-state wx:else desc="没有符合条件的餐厅" actionText="换一批" bind:action="onRefresh"/>
      </view>

      <view wx:if="{{showHint}}" class="hint">已刷新多次，试试调整筛选条件 <text class="hint__x" bindtap="onCloseHint">✕</text></view>

      <view class="filters anim-translate">
        <filter-bar tags="{{filterTags}}" active="{{activeFilter}}" bind:change="onTag" bind:more="onMore"/>
      </view>

      <view class="all-link anim-translate" bindtap="onMore">查看全部周边餐厅 ›</view>
    </view>
  </scroll-view>
</view>
```

- [ ] **Step 4: home.scss（全套动效）**

Create `ficus-mini/miniprogram/pages/home/home.scss`:

```scss
@import '../../styles/theme';
@import '../../styles/motion';

.home { padding: 0 32rpx; box-sizing: border-box; }

.topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 24rpx 0; animation: fade-up $dur-base $ease-out both;
  &__loc { font-size: 28rpx; color: $text-main; }
}

.decision { display: flex; flex-direction: column; align-items: center; padding: 60rpx 0 40rpx; }

// 核心按钮：idle 居中大圆 / loading 上移+spinner / done 小尺寸换一批
.main-btn {
  width: 380rpx; height: 380rpx; border-radius: 50%;
  background: $theme; color: #fff; font-size: 34rpx; font-weight: 600;
  display: flex; align-items: center; justify-content: center; text-align: center;
  box-shadow: 0 16rpx 48rpx rgba(255, 107, 53, 0.32);
  animation: fade-in $dur-slow $ease-out 100ms both;
  transition: transform $dur-base $ease-out;
  &.is-press { transform: scale(0.92); }
  &.loading { transform: translateY(-120rpx); transition: transform $dur-slow $ease-in-out; }
  &.done {
    width: auto; height: auto; padding: 14rpx 40rpx; border-radius: 999rpx;
    font-size: 28rpx; box-shadow: none; background: $bg-card; color: $theme;
    transform: translateY(-120rpx); font-weight: 400;
  }
  &__spinner {
    width: 56rpx; height: 56rpx; border: 6rpx solid rgba(255,255,255,0.4);
    border-top-color: #fff; border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  &__sub { margin-top: 32rpx; color: $text-sub; font-size: 26rpx; }
}
@keyframes spin { to { transform: rotate(360deg); } }

.result { width: 100%; margin-top: 40rpx; }

.hint {
  margin-top: 32rpx; background: $bg-card; border-radius: 16rpx; padding: 20rpx 28rpx;
  font-size: 26rpx; color: $text-main; box-shadow: $shadow-card;
  animation: fade-up $dur-card $ease-out both;
  &__x { float: right; color: $text-sub; padding-left: 16rpx; }
}

.filters { width: 100%; margin-top: 48rpx; }
.all-link { margin: 32rpx 0; color: $theme; font-size: 28rpx; }
```

- [ ] **Step 5: tsc 检查 + 提交**

```bash
cd ficus-mini && npx tsc --noEmit
cd ..
git add ficus-mini/miniprogram/pages/home
git commit -m "feat(mini): 首页核心决策 + 全套首屏动效"
```

---

## Task 6: 餐厅列表页 shop-list（搜索/排序/筛选面板）

**Files:** `ficus-mini/miniprogram/pages/shop-list/{json,ts,scss,wxml}`

- [ ] **Step 1: shop-list.json**

```json
{
  "renderer": "skyline",
  "usingComponents": {
    "restaurant-card": "/components/restaurant-card/restaurant-card",
    "filter-panel": "/components/filter-panel/filter-panel",
    "empty-state": "/components/empty-state/empty-state"
  }
}
```

- [ ] **Step 2: shop-list.ts**

Create `ficus-mini/miniprogram/pages/shop-list/shop-list.ts`:

```ts
import { request } from '../../utils/request'
import { ensureLogin } from '../../utils/auth'
import { ensureLocation } from '../../utils/location'
import type { Shop } from '../../types'

const SORTS = [
  { key: 'recommend', label: '综合推荐' },
  { key: 'distance', label: '距离最近' },
  { key: 'rating', label: '评分最高' },
  { key: 'price', label: '人均最低' },
]
const FILTER_GROUPS = [
  { field: 'cuisine', label: '菜系', options: ['川菜','粤菜','日料','轻食','快餐','面食','火锅','西餐','韩餐','中餐'].map((v)=>({value:v,label:v})) },
  { field: 'health', label: '健康标签', options: ['低脂','高蛋白','少油','清淡'].map((v)=>({value:v,label:v})) },
  { field: 'price', label: '人均', options: [{value:'p30',label:'<30'},{value:'p50',label:'30-50'},{value:'p80',label:'50-80'}] },
]

Component({
  data: {
    keyword: '',
    sort: 'recommend',
    shops: [] as Shop[],
    loadStatus: 'loading',
    showPanel: false,
    selected: {} as Record<string, string[]>,
    sortList: SORTS,
    filterGroups: FILTER_GROUPS,
    _loc: { lat: 31.2304, lng: 121.4737 },
    _query: {} as Record<string, string>,
  },
  onLoad(query: Record<string, string>) {
    this.setData({ _query: query || {} })
    ensureLogin()
      .then(() => ensureLocation())
      .then((loc) => { this.setData({ _loc: loc }); this.load() })
      .catch(() => this.setData({ loadStatus: 'error' }))
  },
  methods: {
    buildQuery(): string {
      const { _loc, sort, keyword, selected, _query } = this.data
      const p = new URLSearchParams()
      p.set('lat', String(_loc.lat)); p.set('lng', String(_loc.lng)); p.set('sort', sort)
      if (keyword) p.set('keyword', keyword)
      if (_query.max_price) p.set('max_price', _query.max_price)
      if (_query.health) p.set('health', _query.health)
      if (_query.only_favorite) p.set('only_favorite', _query.only_favorite)
      ;(selected.cuisine || []).forEach((c) => p.append('cuisine', c))
      ;(selected.health || []).forEach((h) => p.append('health', h))
      const price = (selected.price || [])[0]
      if (price === 'p30') { p.set('max_price', '30') }
      if (price === 'p50') { p.set('max_price', '50') }
      if (price === 'p80') { p.set('max_price', '80') }
      return p.toString()
    },
    load() {
      this.setData({ loadStatus: 'loading' })
      request<{ shops: Shop[] }>({ url: `/shops?${this.buildQuery()}` })
        .then((b) => this.setData({ shops: b.shops, loadStatus: 'success' }))
        .catch(() => this.setData({ loadStatus: 'error' }))
    },
    onSearch(e: WechatMiniprogram.Input) {
      this.setData({ keyword: e.detail.value })
    },
    onSearchConfirm() { this.load() },
    onSort(e: WechatMiniprogram.TouchEvent) {
      const sort = e.currentTarget.dataset.sort as string
      if (sort === this.data.sort) return
      this.setData({ sort })
      this.load()
    },
    onOpenPanel() { this.setData({ showPanel: true }) },
    onClosePanel() { this.setData({ showPanel: false }) },
    onPanelConfirm(e: WechatMiniprogram.CustomEvent) {
      this.setData({ selected: e.detail.selected })
      this.load()
    },
    onRetry() { this.load() },
    onFavorite(e: WechatMiniprogram.CustomEvent) {
      const { id, favorited } = e.detail
      request({ url: `/user/favorites/${id}`, method: favorited ? 'DELETE' : 'POST' })
        .then(() => {
          const shops = this.data.shops.map((s) => (s.id === id ? { ...s, favorited: !favorited } : s))
          this.setData({ shops })
        })
        .catch(() => {})
    },
    onDetail(e: WechatMiniprogram.CustomEvent) {
      wx.navigateTo({ url: `/pages/shop-detail/shop-detail?id=${e.detail.id}` })
    },
  },
})
```

> 注：小程序无全局 `URLSearchParams`，本步 Step 3 前需补一个 mini 实现。

- [ ] **Step 2b: 补 URLSearchParams polyfill（放入 utils）**

Create `ficus-mini/miniprogram/utils/query.ts`:

```ts
// 小程序环境无 URLSearchParams，极简替代
export function buildQuery(params: Record<string, string | string[]>): string {
  const parts: string[] = []
  for (const k of Object.keys(params)) {
    const v = params[k]
    if (Array.isArray(v)) v.forEach((x) => parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(x)}`))
    else parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
  }
  return parts.join('&')
}
```

将 `shop-list.ts` 的 `buildQuery()` 改为用 `buildQuery()` 工具（import 自 `../../utils/query`），收集参数对象后调用，逻辑等价。

- [ ] **Step 3: shop-list.wxml**

Create `ficus-mini/miniprogram/pages/shop-list/shop-list.wxml`:

```xml
<view class="page-flex list {{reduceMotion?'reduce-motion':''}}">
  <view class="topbar">
    <view class="search">
      <input class="search__input" placeholder="搜索餐厅名称" value="{{keyword}}" bindinput="onSearch" bindconfirm="onSearchConfirm" confirm-type="search"/>
    </view>
    <view class="sort">
      <view wx:for="{{sortList}}" wx:key="key" class="sort__item {{sort===item.key?'is-active':''}}"
            data-sort="{{item.key}}" bindtap="onSort">{{item.label}}</view>
    </view>
    <view class="filter-btn" bindtap="onOpenPanel">筛选 ▾</view>
  </view>

  <scroll-view scroll-y class="scroll-body">
    <block wx:if="{{loadStatus==='success'}}">
      <restaurant-card wx:for="{{shops}}" wx:key="id" shop="{{item}}" mode="list"
                       bind:detail="onDetail" bind:favorite="onFavorite"/>
      <empty-state wx:if="{{shops.length===0}}" desc="没有符合条件的餐厅" actionText="重置筛选" bind:action="onOpenPanel"/>
    </block>
    <empty-state wx:if="{{loadStatus==='error'}}" desc="网络开小差了" actionText="重试" bind:action="onRetry"/>
  </scroll-view>

  <filter-panel show="{{showPanel}}" groups="{{filterGroups}}" selected="{{selected}}"
                bind:confirm="onPanelConfirm" bind:close="onClosePanel"/>
</view>
```

- [ ] **Step 4: shop-list.scss**

Create `ficus-mini/miniprogram/pages/shop-list/shop-list.scss`:

```scss
@import '../../styles/theme';
.list { padding: 0 32rpx; box-sizing: border-box; }
.topbar { padding: 16rpx 0; }
.search__input {
  width: 100%; box-sizing: border-box; padding: 18rpx 28rpx; background: $bg-card;
  border-radius: 999rpx; font-size: 28rpx;
}
.sort { display: flex; gap: 24rpx; padding: 20rpx 0; }
.sort__item { font-size: 26rpx; color: $text-sub; padding-bottom: 8rpx; }
.sort__item.is-active { color: $theme; border-bottom: 4rpx solid $theme; font-weight: 600; }
.filter-btn { text-align: right; color: $theme; font-size: 26rpx; padding-bottom: 12rpx; }
```

- [ ] **Step 5: 提交**

```bash
cd ficus-mini && npx tsc --noEmit
cd ..
git add ficus-mini/miniprogram/pages/shop-list ficus-mini/miniprogram/utils/query.ts
git commit -m "feat(mini): 餐厅列表页（搜索/排序/筛选面板）"
```

---

## Task 7: 餐厅详情页 shop-detail

**Files:** `ficus-mini/miniprogram/pages/shop-detail/{json,ts,scss,wxml}`

- [ ] **Step 1: shop-detail.json**

```json
{
  "renderer": "skyline",
  "usingComponents": { "safe-area": "/components/safe-area/safe-area" }
}
```

- [ ] **Step 2: shop-detail.ts**

Create `ficus-mini/miniprogram/pages/shop-detail/shop-detail.ts`:

```ts
import { request } from '../../utils/request'
import { track } from '../../utils/track'
import type { Shop } from '../../types'

Component({
  data: {
    id: 0,
    shop: null as Shop | null,
    loadStatus: 'loading',
  },
  onLoad(query: { id?: string }) {
    const id = Number(query?.id || 0)
    this.setData({ id })
    this.load()
  },
  methods: {
    load() {
      request<{ shop: Shop }>({ url: `/shops/${this.data.id}` })
        .then((b) => this.setData({ shop: b.shop, loadStatus: 'success' }))
        .catch(() => this.setData({ loadStatus: 'error' }))
    },
    onFavorite() {
      const shop = this.data.shop as Shop
      const favorited = !!shop.favorited
      request({ url: `/user/favorites/${shop.id}`, method: favorited ? 'DELETE' : 'POST' })
        .then(() => { track('shop_collect', { id: shop.id, favorited: !favorited }); this.setData({ 'shop.favorited': !favorited }) })
        .catch(() => {})
    },
    onBlacklist() {
      const shop = this.data.shop as Shop
      wx.showActionSheet({
        itemList: ['加入黑名单（永久屏蔽）'],
        success: () => {
          request({ url: `/user/blacklist/${shop.id}`, method: 'POST' })
            .then(() => { track('shop_blacklist', { id: shop.id }); wx.showToast({ title: '已拉黑', icon: 'success' }) })
            .catch(() => {})
        },
      })
    },
    onNavigate() {
      const shop = this.data.shop as Shop
      wx.openLocation({
        latitude: shop.lat, longitude: shop.lng, name: shop.name, address: shop.address,
      } as WechatMiniprogram.OpenLocationOption)
    },
    onRetry() { this.load() },
  },
})
```

- [ ] **Step 3: shop-detail.wxml**

Create `ficus-mini/miniprogram/pages/shop-detail/shop-detail.wxml`:

```xml
<view class="page-flex detail">
  <view class="topbar">‹ 返回</view>
  <scroll-view scroll-y class="scroll-body" wx:if="{{loadStatus==='success' && shop}}">
    <view class="name">{{shop.name}}</view>
    <view class="meta">
      <text>⭐ {{shop.rating}}</text><text>¥{{shop.avg_price}}/人</text>
      <text>{{shop.distanceKm || '-'}}km</text><text class="cuisine">{{shop.cuisine}}</text>
    </view>
    <view class="row">营业时间：{{shop.business_hours}}</view>
    <view class="row">地址：{{shop.address}}</view>
    <view class="tags">
      <text wx:for="{{shop.featured_tags}}" wx:key="*this" class="tag">{{item}}</text>
    </view>

    <view class="section-title">招牌菜品</view>
    <scroll-view scroll-x class="dishes">
      <view wx:for="{{shop.signature_dishes}}" wx:key="name" class="dish">
        <view class="dish__name">{{item.name}}</view>
        <view class="dish__cal">约 {{item.calories}} kcal</view>
      </view>
    </scroll-view>

    <view class="section-title">健康参考</view>
    <view class="health-note">{{shop.health_tags.length ? ('健康标签：' + shop.health_tags.join('、')) : '该店暂无健康标签'}}。以上信息仅供参考，不构成医疗建议。</view>
  </scroll-view>
  <view wx:if="{{loadStatus==='error'}}" class="error">加载失败 <text bindtap="onRetry">重试</text></view>

  <view class="actionbar" wx:if="{{shop}}">
    <view class="action {{shop.favorited?'is-on':''}}" bindtap="onFavorite">{{shop.favorited?'已收藏':'收藏'}}</view>
    <view class="action" bindtap="onBlacklist">拉黑</view>
    <view class="action action--primary" bindtap="onNavigate">导航前往</view>
  </view>
  <safe-area/>
</view>
```

- [ ] **Step 4: shop-detail.scss**

Create `ficus-mini/miniprogram/pages/shop-detail/shop-detail.scss`:

```scss
@import '../../styles/theme';
.detail { padding: 0 32rpx; box-sizing: border-box; }
.topbar { padding: 24rpx 0; font-size: 28rpx; color: $text-sub; }
.name { font-size: 40rpx; font-weight: 600; margin: 16rpx 0; }
.meta { display: flex; gap: 24rpx; color: $text-sub; font-size: 26rpx; margin-bottom: 16rpx; }
.cuisine { color: $theme; }
.row { font-size: 26rpx; color: $text-sub; margin: 8rpx 0; }
.tags { display: flex; gap: 12rpx; flex-wrap: wrap; margin: 16rpx 0; }
.tag { font-size: 22rpx; padding: 4rpx 16rpx; border-radius: 999rpx; background: $bg-page; color: $text-sub; }
.section-title { font-size: 30rpx; font-weight: 600; margin: 32rpx 0 16rpx; }
.dishes { white-space: nowrap; }
.dish { display: inline-block; width: 240rpx; margin-right: 20rpx; background: $bg-card; border-radius: 16rpx; padding: 24rpx; box-shadow: $shadow-card; }
.dish__name { font-size: 28rpx; font-weight: 600; }
.dish__cal { font-size: 24rpx; color: $text-sub; margin-top: 8rpx; }
.health-note { font-size: 26rpx; color: $text-sub; line-height: 1.6; background: $theme-light; padding: 24rpx; border-radius: 16rpx; }
.error { text-align: center; padding: 120rpx 0; color: $text-sub; }
.error text { color: $theme; }
.actionbar { display: flex; gap: 20rpx; padding: 20rpx 0; border-top: 1rpx solid $border; }
.action { flex: 1; text-align: center; padding: 22rpx 0; border-radius: 999rpx; background: $bg-card; font-size: 28rpx; }
.action.is-on { color: $theme; }
.action--primary { background: $theme; color: #fff; }
```

- [ ] **Step 5: 提交**

```bash
cd ficus-mini && npx tsc --noEmit
cd ..
git add ficus-mini/miniprogram/pages/shop-detail
git commit -m "feat(mini): 餐厅详情页（招牌菜/健康参考/收藏拉黑导航）"
```

---

## Task 8: 健康页 health（热量目标/进度/三餐记录）

**Files:** `ficus-mini/miniprogram/pages/health/{json,ts,scss,wxml}`

- [ ] **Step 1: health.json**

```json
{
  "renderer": "skyline",
  "usingComponents": {
    "calorie-progress": "/components/calorie-progress/calorie-progress",
    "empty-state": "/components/empty-state/empty-state"
  }
}
```

- [ ] **Step 2: health.ts**

Create `ficus-mini/miniprogram/pages/health/health.ts`:

```ts
import { request } from '../../utils/request'
import { track } from '../../utils/track'

const MEAL_OPTS = [
  { value: 'breakfast', label: '早餐' },
  { value: 'lunch', label: '午餐' },
  { value: 'dinner', label: '晚餐' },
]

Component({
  data: {
    intake: 0,
    target: null as number | null,
    records: [] as { id: number; meal_type: string; food_name: string; calories: number }[],
    hasProfile: false,
    addMeal: 'lunch',
    addFood: '',
    addCal: '',
    mealOpts: MEAL_OPTS,
  },
  pageLifetimes: {
    show() { this.load() },
  },
  methods: {
    today() { return new Date().toISOString().slice(0, 10) },
    load() {
      request<{ intake: number; target: number | null; date: string }>({ url: '/health/today' })
        .then((b) => this.setData({ intake: b.intake, target: b.target, hasProfile: b.target !== null }))
        .catch(() => {})
      request<{ records: any[] }>({ url: `/health/meal-records?date=${this.today()}` })
        .then((b) => this.setData({ records: b.records }))
        .catch(() => {})
    },
    onSetProfile() { wx.navigateTo({ url: '/pages/health-profile/health-profile' }) },
    onPickMeal(e: WechatMiniprogram.TouchEvent) {
      this.setData({ addMeal: e.currentTarget.dataset.value })
    },
    onFoodInput(e: WechatMiniprogram.Input) { this.setData({ addFood: e.detail.value }) },
    onCalInput(e: WechatMiniprogram.Input) { this.setData({ addCal: e.detail.value }) },
    onAdd() {
      const { addMeal, addFood, addCal } = this.data
      if (!addFood || !addCal) { wx.showToast({ title: '请填写食物与热量', icon: 'none' }); return }
      request({
        url: '/health/meal-records', method: 'POST',
        data: { meal_type: addMeal, food_name: addFood, calories: Number(addCal), record_date: this.today() },
      })
        .then(() => {
          track('health_record_meal', { meal_type: addMeal })
          this.setData({ addFood: '', addCal: '' })
          this.load()
        })
        .catch(() => wx.showToast({ title: '记录失败', icon: 'none' }))
    },
    onDelete(e: WechatMiniprogram.TouchEvent) {
      const id = Number(e.currentTarget.dataset.id)
      request({ url: `/health/meal-records/${id}`, method: 'DELETE' })
        .then(() => this.load())
        .catch(() => {})
    },
  },
})
```

- [ ] **Step 3: health.wxml**

Create `ficus-mini/miniprogram/pages/health/health.wxml`:

```xml
<view class="page-flex health">
  <view class="topbar">健康管理</view>
  <scroll-view scroll-y class="scroll-body">
    <block wx:if="{{hasProfile}}">
      <view class="target-card">
        <view class="target-card__num">{{intake}}<text class="unit">/{{target}} kcal</text></view>
        <calorie-progress intake="{{intake}}" target="{{target}}"/>
      </view>
    </block>
    <empty-state wx:else desc="还没设置健康档案" actionText="去设置" bind:action="onSetProfile"/>

    <view wx:if="{{hasProfile}}" class="card">
      <view class="card__title">记录今日饮食</view>
      <view class="meal-pick">
        <view wx:for="{{mealOpts}}" wx:key="value" class="meal-pick__item {{addMeal===item.value?'is-on':''}}"
              data-value="{{item.value}}" bindtap="onPickMeal">{{item.label}}</view>
      </view>
      <input class="input" placeholder="吃了什么" value="{{addFood}}" bindinput="onFoodInput"/>
      <input class="input" type="digit" placeholder="热量 kcal" value="{{addCal}}" bindinput="onCalInput"/>
      <view class="btn-primary add-btn" bindtap="onAdd">添加记录</view>
    </view>

    <view wx:if="{{records.length}}" class="card">
      <view class="card__title">今日记录</view>
      <view class="rec" wx:for="{{records}}" wx:key="id">
        <view><text class="rec__type">{{item.meal_type}}</text> {{item.food_name}} · {{item.calories}} kcal</view>
        <text class="rec__del" data-id="{{item.id}}" bindtap="onDelete">删除</text>
      </view>
    </view>

    <view class="tip">💡 小贴士：保证每日蛋白质摄入，少油少糖更健康。</view>
    <view class="disclaimer">* 以上热量数据仅供参考，不构成医疗建议。</view>
  </scroll-view>
</view>
```

- [ ] **Step 4: health.scss**

Create `ficus-mini/miniprogram/pages/health/health.scss`:

```scss
@import '../../styles/theme';
.health { padding: 0 32rpx; box-sizing: border-box; }
.topbar { padding: 24rpx 0; font-size: 34rpx; font-weight: 600; }
.target-card { background: $bg-card; border-radius: $radius-card; padding: 40rpx; box-shadow: $shadow-card; margin-bottom: 24rpx; }
.target-card__num { font-size: 48rpx; font-weight: 700; color: $theme; margin-bottom: 24rpx; }
.unit { font-size: 26rpx; color: $text-sub; font-weight: 400; }
.card { background: $bg-card; border-radius: $radius-card; padding: 32rpx; box-shadow: $shadow-card; margin-bottom: 24rpx; }
.card__title { font-size: 30rpx; font-weight: 600; margin-bottom: 20rpx; }
.meal-pick { display: flex; gap: 16rpx; margin-bottom: 20rpx; }
.meal-pick__item { flex: 1; text-align: center; padding: 14rpx 0; border-radius: 999rpx; background: $bg-page; font-size: 26rpx; }
.meal-pick__item.is-on { background: $theme; color: #fff; }
.input { width: 100%; box-sizing: border-box; padding: 20rpx 24rpx; background: $bg-page; border-radius: 16rpx; font-size: 28rpx; margin-bottom: 16rpx; }
.add-btn { padding: 22rpx 0; }
.rec { display: flex; justify-content: space-between; align-items: center; padding: 16rpx 0; border-bottom: 1rpx solid $border; font-size: 28rpx; }
.rec__type { color: $theme; margin-right: 8rpx; }
.rec__del { color: $danger; font-size: 24rpx; }
.tip { font-size: 26rpx; color: $text-main; margin: 16rpx 0; }
.disclaimer { font-size: 22rpx; color: $text-sub; padding-bottom: 40rpx; }
```

- [ ] **Step 5: 提交**

```bash
cd ficus-mini && npx tsc --noEmit
cd ..
git add ficus-mini/miniprogram/pages/health
git commit -m "feat(mini): 健康页（热量目标/进度/三餐记录/免责声明）"
```

---

## Task 9: 我的页 + 偏好设置 + 健康档案（mine / preference / health-profile）

**Files:** `ficus-mini/miniprogram/pages/{mine,preference,health-profile}/{json,ts,scss,wxml}`

- [ ] **Step 1: mine.json / mine.ts / mine.wxml / mine.scss**

`pages/mine/mine.json`:

```json
{ "renderer": "skyline" }
```

`pages/mine/mine.ts`:

```ts
Component({
  data: {
    nickname: '',
    avatar: '',
    menu: [
      { key: 'favorites', label: '我的收藏' },
      { key: 'blacklist', label: '我的黑名单' },
      { key: 'preference', label: '口味偏好设置' },
      { key: 'health-profile', label: '健康档案' },
    ],
  },
  pageLifetimes: {
    show() {
      this.setData({
        nickname: wx.getStorageSync('openid') ? '测试用户' : '点击登录',
        avatar: '',
      })
    },
  },
  methods: {
    onMenu(e: WechatMiniprogram.TouchEvent) {
      const key = e.currentTarget.dataset.key as string
      if (key === 'favorites') return wx.navigateTo({ url: '/pages/shop-list/shop-list?only_favorite=1' })
      if (key === 'blacklist') return wx.navigateTo({ url: '/pages/shop-list/shop-list?only_blacklist=1' })
      wx.navigateTo({ url: `/pages/${key}/${key}` })
    },
    onAgreement() { wx.navigateTo({ url: '/pages/agreement/agreement' }) },
    onPrivacy() { wx.navigateTo({ url: '/pages/privacy/privacy' }) },
  },
})
```

> 注：`only_blacklist` 列表需后端支持；MVP 后端 `/shops` 未实现该过滤，此处菜单跳转作占位（列表页忽略未知参数），后续增强。验收以收藏跳转为准。

`pages/mine/mine.wxml`:

```xml
<view class="page-flex mine">
  <view class="topbar">我的</view>
  <scroll-view scroll-y class="scroll-body">
    <view class="profile">
      <view class="profile__avatar">{{avatar?'🖼':'👤'}}</view>
      <view class="profile__name">{{nickname}}</view>
    </view>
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

`pages/mine/mine.scss`:

```scss
@import '../../styles/theme';
.mine { padding: 0 32rpx; box-sizing: border-box; }
.topbar { padding: 24rpx 0; font-size: 34rpx; font-weight: 600; }
.profile { display: flex; align-items: center; gap: 24rpx; padding: 32rpx 0; }
.profile__avatar { width: 96rpx; height: 96rpx; border-radius: 50%; background: $bg-card; display: flex; align-items: center; justify-content: center; font-size: 48rpx; }
.profile__name { font-size: 32rpx; font-weight: 600; }
.menu { background: $bg-card; border-radius: $radius-card; overflow: hidden; margin-bottom: 24rpx; }
.menu__item { display: flex; justify-content: space-between; align-items: center; padding: 32rpx; font-size: 30rpx; border-bottom: 1rpx solid $border; }
.menu__item:last-child { border-bottom: none; }
.arrow { color: $text-sub; }
.links { display: flex; gap: 40rpx; padding: 24rpx 8rpx; color: $text-sub; font-size: 26rpx; }
.about { color: $text-sub; font-size: 24rpx; padding: 16rpx 8rpx; }
```

- [ ] **Step 2: preference 页**

`pages/preference/preference.json`:

```json
{ "renderer": "skyline" }
```

`pages/preference/preference.ts`:

```ts
import { request } from '../../utils/request'
import { track } from '../../utils/track'

const CUISINES = ['川菜','粤菜','日料','轻食','快餐','面食','火锅','西餐','韩餐','中餐']
const AVOID = ['辣','海鲜','油']

Component({
  data: {
    budget: 50,
    preferred: [] as string[],
    avoid: [] as string[],
    cuisineOpts: CUISINES,
    avoidOpts: AVOID,
  },
  pageLifetimes: { show() { this.load() } },
  methods: {
    load() {
      request<{ preference: { budget: number; preferred_cuisines: string[]; avoid_ingredients: string[] } }>({ url: '/user/preference' })
        .then((b) => {
          const p = b.preference || {}
          this.setData({ budget: p.budget || 50, preferred: p.preferred_cuisines || [], avoid: p.avoid_ingredients || [] })
        })
        .catch(() => {})
    },
    onBudget(e: WechatMiniprogram.Input) { this.setData({ budget: Number(e.detail.value) || 0 }) },
    toggleCuisine(e: WechatMiniprogram.TouchEvent) {
      const v = e.currentTarget.dataset.v as string
      const arr = this.toggle(this.data.preferred, v)
      this.setData({ preferred: arr })
    },
    toggleAvoid(e: WechatMiniprogram.TouchEvent) {
      const v = e.currentTarget.dataset.v as string
      this.setData({ avoid: this.toggle(this.data.avoid, v) })
    },
    toggle(arr: string[], v: string) { return arr.indexOf(v) >= 0 ? arr.filter((x) => x !== v) : [...arr, v] },
    onSave() {
      request({
        url: '/user/preference', method: 'PUT',
        data: { budget: this.data.budget, preferred_cuisines: this.data.preferred, avoid_ingredients: this.data.avoid },
      })
        .then(() => { track('preference_save'); wx.showToast({ title: '已保存', icon: 'success' }) })
        .catch(() => wx.showToast({ title: '保存失败', icon: 'none' }))
    },
  },
})
```

`pages/preference/preference.wxml`:

```xml
<view class="page-flex pref">
  <view class="topbar">口味偏好</view>
  <scroll-view scroll-y class="scroll-body">
    <view class="card">
      <view class="card__title">默认预算（元/人）</view>
      <input class="input" type="digit" value="{{budget}}" bindinput="onBudget"/>
    </view>
    <view class="card">
      <view class="card__title">偏好菜系</view>
      <view class="chips">
        <view wx:for="{{cuisineOpts}}" wx:key="*this" class="chip {{preferred.indexOf(item)>=0?'is-on':''}}"
              data-v="{{item}}" bindtap="toggleCuisine">{{item}}</view>
      </view>
    </view>
    <view class="card">
      <view class="card__title">忌口食材</view>
      <view class="chips">
        <view wx:for="{{avoidOpts}}" wx:key="*this" class="chip {{avoid.indexOf(item)>=0?'is-on':''}}"
              data-v="{{item}}" bindtap="toggleAvoid">{{item}}</view>
      </view>
    </view>
    <view class="btn-primary save-btn" bindtap="onSave">保存</view>
  </scroll-view>
</view>
```

`pages/preference/preference.scss`:

```scss
@import '../../styles/theme';
.pref { padding: 0 32rpx; box-sizing: border-box; }
.topbar { padding: 24rpx 0; font-size: 34rpx; font-weight: 600; }
.card { background: $bg-card; border-radius: $radius-card; padding: 32rpx; margin-bottom: 24rpx; box-shadow: $shadow-card; }
.card__title { font-size: 28rpx; font-weight: 600; margin-bottom: 20rpx; }
.input { width: 100%; box-sizing: border-box; padding: 20rpx 24rpx; background: $bg-page; border-radius: 16rpx; font-size: 28rpx; }
.chips { display: flex; flex-wrap: wrap; gap: 16rpx; }
.chip { padding: 14rpx 32rpx; border-radius: 999rpx; background: $bg-page; font-size: 26rpx; border: 1rpx solid $border; }
.chip.is-on { background: $theme; color: #fff; border-color: $theme; }
.save-btn { padding: 24rpx 0; margin: 16rpx 0 40rpx; }
```

- [ ] **Step 3: health-profile 页（录入 + 自动算 BMR/TDEE）**

`pages/health-profile/health-profile.json`:

```json
{ "renderer": "skyline" }
```

`pages/health-profile/health-profile.ts`:

```ts
import { request } from '../../utils/request'
import { track } from '../../utils/track'

const ACT = [
  { value: 'sedentary', label: '久坐（1.2）' },
  { value: 'light', label: '轻度活动（1.375）' },
  { value: 'moderate', label: '中度活动（1.55）' },
  { value: 'active', label: '高度活动（1.725）' },
]
const GOAL = [
  { value: 'lose', label: '减脂' },
  { value: 'maintain', label: '维持' },
  { value: 'gain', label: '增肌' },
]

Component({
  data: {
    gender: 'male', age: 30, height: 175, weight: 70,
    activity: 'moderate', goal: 'maintain',
    result: null as { bmr: number; tdee: number; calorie_target: number } | null,
    actOpts: ACT, goalOpts: GOAL,
  },
  pageLifetimes: {
    show() {
      request<{ profile: any }>({ url: '/user/health-profile' })
        .then((b) => { if (b.profile) this.setData({ gender: b.profile.gender, age: b.profile.age, height: b.profile.height, weight: b.profile.weight, activity: b.profile.activity_level, goal: b.profile.goal, result: { bmr: b.profile.bmr, tdee: b.profile.tdee, calorie_target: b.profile.calorie_target } }) })
        .catch(() => {})
    },
  },
  methods: {
    pickGender(e: WechatMiniprogram.TouchEvent) { this.setData({ gender: e.currentTarget.dataset.v }) },
    pickAct(e: WechatMiniprogram.TouchEvent) { this.setData({ activity: e.currentTarget.dataset.v }) },
    pickGoal(e: WechatMiniprogram.TouchEvent) { this.setData({ goal: e.currentTarget.dataset.v }) },
    onAge(e: WechatMiniprogram.Input) { this.setData({ age: Number(e.detail.value) || 0 }) },
    onHeight(e: WechatMiniprogram.Input) { this.setData({ height: Number(e.detail.value) || 0 }) },
    onWeight(e: WechatMiniprogram.Input) { this.setData({ weight: Number(e.detail.value) || 0 }) },
    onSave() {
      request<{ profile: { bmr: number; tdee: number; calorie_target: number } }>({
        url: '/user/health-profile', method: 'PUT',
        data: {
          gender: this.data.gender, age: this.data.age, height: this.data.height,
          weight: this.data.weight, activity_level: this.data.activity, goal: this.data.goal,
        },
      })
        .then((b) => {
          track('health_profile_set')
          this.setData({ result: { bmr: b.profile.bmr, tdee: b.profile.tdee, calorie_target: b.profile.calorie_target } })
          wx.showToast({ title: '已计算', icon: 'success' })
        })
        .catch(() => wx.showToast({ title: '保存失败', icon: 'none' }))
    },
  },
})
```

`pages/health-profile/health-profile.wxml`:

```xml
<view class="page-flex hp">
  <view class="topbar">健康档案</view>
  <scroll-view scroll-y class="scroll-body">
    <view class="card">
      <view class="card__title">性别</view>
      <view class="chips">
        <view class="chip {{gender==='male'?'is-on':''}}" data-v="male" bindtap="pickGender">男</view>
        <view class="chip {{gender==='female'?'is-on':''}}" data-v="female" bindtap="pickGender">女</view>
      </view>
    </view>
    <view class="card row3">
      <input class="input" type="number" placeholder="年龄" value="{{age}}" bindinput="onAge"/>
      <input class="input" type="digit" placeholder="身高 cm" value="{{height}}" bindinput="onHeight"/>
      <input class="input" type="digit" placeholder="体重 kg" value="{{weight}}" bindinput="onWeight"/>
    </view>
    <view class="card">
      <view class="card__title">活动量</view>
      <view class="chips">
        <view wx:for="{{actOpts}}" wx:key="value" class="chip {{activity===item.value?'is-on':''}}" data-v="{{item.value}}" bindtap="pickAct">{{item.label}}</view>
      </view>
    </view>
    <view class="card">
      <view class="card__title">目标</view>
      <view class="chips">
        <view wx:for="{{goalOpts}}" wx:key="value" class="chip {{goal===item.value?'is-on':''}}" data-v="{{item.value}}" bindtap="pickGoal">{{item.label}}</view>
      </view>
    </view>
    <view class="btn-primary save-btn" bindtap="onSave">计算我的热量目标</view>
    <view wx:if="{{result}}" class="result">
      <view>BMR 基础代谢：<text class="num">{{result.bmr}}</text> kcal</view>
      <view>TDEE 每日消耗：<text class="num">{{result.tdee}}</text> kcal</view>
      <view>每日热量配额：<text class="num">{{result.calorie_target}}</text> kcal</view>
    </view>
    <view class="disclaimer">* 基于 Mifflin-St Jeor 公式，仅供参考，不构成医疗建议。</view>
  </scroll-view>
</view>
```

`pages/health-profile/health-profile.scss`:

```scss
@import '../../styles/theme';
.hp { padding: 0 32rpx; box-sizing: border-box; }
.topbar { padding: 24rpx 0; font-size: 34rpx; font-weight: 600; }
.card { background: $bg-card; border-radius: $radius-card; padding: 32rpx; margin-bottom: 24rpx; box-shadow: $shadow-card; }
.card.row3 { display: flex; gap: 16rpx; padding: 24rpx; }
.card__title { font-size: 28rpx; font-weight: 600; margin-bottom: 20rpx; }
.input { flex: 1; padding: 20rpx 16rpx; background: $bg-page; border-radius: 16rpx; font-size: 28rpx; }
.chips { display: flex; flex-wrap: wrap; gap: 16rpx; }
.chip { padding: 14rpx 32rpx; border-radius: 999rpx; background: $bg-page; font-size: 26rpx; border: 1rpx solid $border; }
.chip.is-on { background: $theme; color: #fff; border-color: $theme; }
.save-btn { padding: 24rpx 0; margin-bottom: 24rpx; }
.result { background: $theme-light; border-radius: $radius-card; padding: 32rpx; font-size: 28rpx; line-height: 2; }
.num { color: $theme; font-weight: 700; }
.disclaimer { font-size: 22rpx; color: $text-sub; padding: 24rpx 0; }
```

- [ ] **Step 4: 提交**

```bash
cd ficus-mini && npx tsc --noEmit
cd ..
git add ficus-mini/miniprogram/pages/mine ficus-mini/miniprogram/pages/preference ficus-mini/miniprogram/pages/health-profile
git commit -m "feat(mini): 我的/偏好/健康档案页"
```

---

## Task 10: 合规页 + 收尾（动效降级接线 / 验收清单 / README）

**Files:** `ficus-mini/miniprogram/pages/{agreement,privacy}/*`, `ficus-mini/README.md`

- [ ] **Step 1: agreement 页（纯文本）**

`pages/agreement/agreement.json`: `{ "renderer": "skyline" }`

`pages/agreement/agreement.ts`:

```ts
Component({})
```

`pages/agreement/agreement.wxml`:

```xml
<view class="page-flex doc">
  <view class="topbar">用户协议</view>
  <scroll-view scroll-y class="scroll-body">
    <view class="body">欢迎使用「今日吃啥」。本应用为 MVP 演示版本，提供周边餐厅推荐与基础饮食记录。使用即视为您同意本协议。本应用不提供医疗建议，健康数据仅供参考。继续使用即代表您已阅读并同意以上条款。</view>
  </scroll-view>
</view>
```

`pages/agreement/agreement.scss`:

```scss
@import '../../styles/theme';
.doc { padding: 0 32rpx; box-sizing: border-box; }
.topbar { padding: 24rpx 0; font-size: 34rpx; font-weight: 600; }
.body { font-size: 28rpx; line-height: 1.8; color: $text-main; }
```

- [ ] **Step 2: privacy 页（同结构，换文案）**

`pages/privacy/privacy.json`: `{ "renderer": "skyline" }`

`pages/privacy/privacy.ts`: `Component({})`

`pages/privacy/privacy.wxml`:

```xml
<view class="page-flex doc">
  <view class="topbar">隐私政策</view>
  <scroll-view scroll-y class="scroll-body">
    <view class="body">「今日吃啥」仅在您授权后获取定位（用于周边餐厅推荐）。您的偏好、收藏、黑名单、健康档案、饮食记录用于个性化推荐，存储于服务端并按账户隔离。本应用不以任何形式向第三方出售您的个人信息。健康模块数据仅供参考，不构成医疗建议。</view>
  </scroll-view>
</view>
```

`pages/privacy/privacy.scss`: 与 agreement.scss 相同（复用 `.doc/.topbar/.body`）。

- [ ] **Step 3: 动效降级接线确认**

`app.ts` 中 `globalData.reduceMotion` 已在 Task 1 设置；首页 `home.ts` 已读取并加 `reduce-motion` 根类。其余页面动效为入场淡入，降级影响小。本步确认：若需全局生效，可在 `app.scss` 的 `page` 上按需追加（MVP 已满足 PRD 3.2.4 的降级要求骨架）。

- [ ] **Step 4: ficus-mini/README.md**

Create `ficus-mini/README.md`:

````markdown
# ficus-mini

「今日吃啥」小程序前端（原生 WXML + SASS + TypeScript + Skyline + glass-easel）。

## 运行

1. 启动后端：`cd ../ficus-server && npm run dev`（监听 3000）
2. 微信开发者工具打开 `ficus-mini/` 目录
3. 详情 → 本地设置 → 勾选「不校验合法域名…」
4. 编译运行；首次自动 Mock 登录并加载周边餐厅

## 验收清单（PRD 第九节）

- [ ] 定位 → 一键选餐 → 推荐 → 详情 → 导航 全流程无阻断
- [ ] 换一批（≥5 次出现提示）、收藏、拉黑生效
- [ ] 健康档案计算 BMR/TDEE/配额，误差≤5%（后端算法单测保证）
- [ ] 首屏动效：入场/按压/卡片/收藏弹性/弹窗/Toast 正常
- [ ] 异常：定位失败 / 无匹配 / 网络异常 / 未完善档案 均有友好提示
- [ ] 合规：用户协议 / 隐私政策 / 健康免责声明 齐全
````

- [ ] **Step 5: 全量 tsc + 提交**

```bash
cd ficus-mini && npx tsc --noEmit
cd ..
git add ficus-mini/miniprogram/pages/agreement ficus-mini/miniprogram/pages/privacy ficus-mini/README.md
git commit -m "feat(mini): 合规页（协议/隐私）+ 验收清单 README"
```

---

## 自审（self-review）

- **spec 覆盖**：9 页（home/health/mine 为 TabBar + shop-list/detail/preference/health-profile/agreement/privacy）✅；7 组件（restaurant-card/filter-bar/filter-panel/meal-switch/calorie-progress/empty-state/safe-area）✅；Skyline 固定栏 flex 骨架 ✅；动效令牌+降级 ✅；Mock 登录/鉴权/埋点 ✅；PRD 4.1.3 首屏动效（入场/按压/让位/卡片/收藏/弹窗/Toast/五次提示）均有对应实现 ✅。
- **占位符**：无 TBD；`mine` 的「我的黑名单」跳转标注了后端过滤占位（如实说明）。
- **类型一致**：`Shop`/`loadStatus` 类型贯穿前后端字段；组件事件名 `detail`/`favorite`/`change`/`confirm`/`action` 在页面绑定一致。
- **执行前提**：后端 Plan 1 已完成可联调；开发者工具需勾选「不校验合法域名」。

## 验收（Plan 2 完成）

- [ ] `npx tsc --noEmit` 无错误
- [ ] 开发者工具编译通过、3 Tab 正常
- [ ] 按 README 验收清单逐条核对
- [ ] 与后端联调：登录/推荐/收藏/健康档案/记录全链路通

---

