# 我的收藏 / 我的黑名单页面 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新建「我的收藏」「我的黑名单」两个二级页面,从 mine 页菜单跳转进入,展示并对应用户收藏/黑名单餐厅列表,支持卡片级移除。

**Architecture:** 两个同构的 Component 页面,各自通过已有的 `/user/favorites`、`/user/blacklist` 端点拉取 `{ shops }` 列表,复用现有 `restaurant-card` 组件渲染;给 `restaurant-card` 新增 `mode='blacklist'`(右上角「移除」按钮 + `remove` 事件),收藏页直接复用现有 `mode='list'` + `favorite` 事件。mine 页菜单跳转收敛为通用 `/pages/<key>/<key>` 一行。

**Tech Stack:** 微信小程序原生(Component + WXML + SCSS + TS)、glass-easel 组件框架、`miniprogram-api-typings`。SCSS 变量与全局类见 [_theme.scss](../../ficus-mini/miniprogram/styles/_theme.scss) 与 [app.scss](../../ficus-mini/miniprogram/app.scss)。

**Spec:** [2026-06-26-mini-favorites-blacklist-design.md](../specs/2026-06-26-mini-favorites-blacklist-design.md)

---

## 测试基建说明(重要)

小程序端**无自动化测试运行器**(无 npm scripts、无 vitest/jest,TS 由微信开发者工具内置编译器编译)。因此本计划不采用「写失败测试 → 实现 → 转绿」的 TDD 微循环,而是:

- **类型/编译门禁**:每步在微信开发者工具中保存,确认编译器无报错(控制台无红色 TS/编译错误,编辑器无红色波浪线)。`tsconfig` 开启了 `strict` + `noUnusedLocals` + `noUnusedParameters`,未用变量/参数会报错。
- **行为验证**:在 Task 4 末尾集中做一次端到端手工验证清单(开发者工具模拟器 + 已登录态 + 已有收藏/黑名单数据)。
- **提交节奏**:每个 Task 结束一次 commit。

**前置条件(执行前确认):**
- 后端 `ficus-server` 本地可运行(收藏/黑名单数据来自它)。
- 开发者工具已登录(`wx.getStorageSync('token')` 非空),且数据库里该用户至少有一条收藏(用于收藏页非空验证)。可在 shop-detail 页点 ❤ 与「加入黑名单」造数据。

**全局可复用样式(直接用,勿重复定义):**
- `.page-flex`(flex column 100vh)、`.scroll-body`(flex:1 min-height:0)、`.scroll-pad`(padding 0 32rpx)——定义在 [app.scss](../../ficus-mini/miniprogram/app.scss)。
- `.cards` **不是**全局类(shop-list 自己定义了 `padding-bottom:40rpx`),新页面需各自声明。

---

## Task 1: restaurant-card 扩展 `mode='blacklist'` + `remove` 事件

**Files:**
- Modify: `ficus-mini/miniprogram/components/restaurant-card/restaurant-card.ts`
- Modify: `ficus-mini/miniprogram/components/restaurant-card/restaurant-card.wxml`
- Modify: `ficus-mini/miniprogram/components/restaurant-card/restaurant-card.scss`

- [ ] **Step 1: 给 restaurant-card.ts 新增 `onRemove` 方法**

在 [restaurant-card.ts](../../ficus-mini/miniprogram/components/restaurant-card/restaurant-card.ts) 的 `methods` 内,`onFavorite` 之后追加 `onRemove`。修改后的 `methods` 完整为:

```ts
  methods: {
    onDetail() {
      this.triggerEvent('detail', { id: this.data.shop.id })
    },
    onFavorite() {
      const shop = this.data.shop as Shop
      this.triggerEvent('favorite', { id: shop.id, favorited: !!shop.favorited })
    },
    onRemove() {
      const shop = this.data.shop as Shop
      this.triggerEvent('remove', { id: shop.id })
    },
  },
```

- [ ] **Step 2: 改 restaurant-card.wxml,在 `mode==='blacklist'` 时渲染「移除」按钮**

把 [restaurant-card.wxml](../../ficus-mini/miniprogram/components/restaurant-card/restaurant-card.wxml) 第 4 行(原 `card__fav` 那一行):

```xml
    <view class="card__fav {{shop.favorited?'is-on':''}}" catchtap="onFavorite">{{shop.favorited ? '❤' : '♡'}}</view>
```

替换为(`wx:if/wx:else` 分叉,`catchtap` 阻止冒泡到卡片 `onDetail`):

```xml
    <view wx:if="{{mode==='blacklist'}}" class="card__remove" catchtap="onRemove">移除</view>
    <view wx:else class="card__fav {{shop.favorited?'is-on':''}}" catchtap="onFavorite">{{shop.favorited ? '❤' : '♡'}}</view>
```

- [ ] **Step 3: 给 restaurant-card.scss 加 `.card__remove` 样式**

在 [restaurant-card.scss](../../ficus-mini/miniprogram/components/restaurant-card/restaurant-card.scss) 的 `.card` 块内、`&__fav { ... }` 之后追加(SCSS 嵌套在 `.card` 内,复用其 `&` 前缀;`$dur-fast`/`$ease-out` 来自文件顶部已 import 的 `_motion.scss`):

```scss
  &__remove {
    font-size: 26rpx; color: $text-sub;
    padding: 8rpx 20rpx; border-radius: 999rpx; background: $bg-page;
    transition: opacity $dur-fast $ease-out;
    &:active { opacity: 0.5; }
  }
```

- [ ] **Step 4: 编译门禁**

在微信开发者工具保存三个文件,确认控制台无编译错误、编辑器无红色波浪线。

- [ ] **Step 5: 回归验证(手工,开发者工具)**

`mode='list'`(shop-list)与 `mode='recommend'`(首页/推荐)未改动,随便进首页与附近餐厅页确认卡片 ❤ 仍正常、点击仍跳详情(回归无破坏即可)。

- [ ] **Step 6: Commit**

```bash
git add ficus-mini/miniprogram/components/restaurant-card/restaurant-card.ts ficus-mini/miniprogram/components/restaurant-card/restaurant-card.wxml ficus-mini/miniprogram/components/restaurant-card/restaurant-card.scss
git commit -m "feat(card): 新增 mode=blacklist 与 remove 事件(移除按钮)"
```

---

## Task 2: 新建「我的收藏」页

**Files:**
- Create: `ficus-mini/miniprogram/pages/favorites/favorites.json`
- Create: `ficus-mini/miniprogram/pages/favorites/favorites.wxml`
- Create: `ficus-mini/miniprogram/pages/favorites/favorites.scss`
- Create: `ficus-mini/miniprogram/pages/favorites/favorites.ts`

依赖:Task 1 完成(实际收藏页用 `mode='list'`,Task 1 之前也存在;但为统一节奏放在 Task 1 之后)。

- [ ] **Step 1: 创建 favorites.json(声明组件)**

```json
{
  "usingComponents": {
    "nav-bar": "/components/nav-bar/nav-bar",
    "restaurant-card": "/components/restaurant-card/restaurant-card",
    "empty-state": "/components/empty-state/empty-state"
  }
}
```

- [ ] **Step 2: 创建 favorites.wxml**

```xml
<view class="page-flex fav" style="padding-top:{{statusBarHeight}}px">
  <nav-bar title="我的收藏"></nav-bar>
  <scroll-view scroll-y class="scroll-body">
    <view class="scroll-pad">
      <view wx:if="{{loadStatus==='success'}}" class="cards">
        <restaurant-card wx:for="{{shops}}" wx:key="id" shop="{{item}}" mode="list"
                         bind:detail="onDetail" bind:favorite="onFavorite"/>
        <empty-state wx:if="{{shops.length===0}}" desc="还没有收藏的餐厅"/>
      </view>
      <empty-state wx:if="{{loadStatus==='error'}}" desc="网络开小差了" actionText="重试" bind:action="onRetry"/>
    </view>
  </scroll-view>
</view>
```

- [ ] **Step 3: 创建 favorites.scss**

```scss
@import '../../styles/theme';
.fav { box-sizing: border-box; }
.cards { padding-bottom: 40rpx; }
```

- [ ] **Step 4: 创建 favorites.ts**

```ts
import { request } from '../../utils/request'
import { safeTop } from '../../behaviors/safe-top'
import type { Shop, LoadStatus } from '../../types'

Component({
  behaviors: [safeTop],
  data: {
    shops: [] as Shop[],
    loadStatus: 'loading' as LoadStatus,
  },
  onLoad() {
    this.load()
  },
  methods: {
    load() {
      this.setData({ loadStatus: 'loading' })
      request<{ shops: Shop[] }>({ url: '/user/favorites' })
        .then((b) => this.setData({ shops: b.shops, loadStatus: 'success' }))
        .catch(() => this.setData({ loadStatus: 'error' }))
    },
    onDetail(e: WechatMiniprogram.CustomEvent) {
      wx.navigateTo({ url: `/pages/shop-detail/shop-detail?id=${e.detail.id}` })
    },
    onFavorite(e: WechatMiniprogram.CustomEvent) {
      const { id, favorited } = e.detail
      request({ url: `/user/favorites/${id}`, method: favorited ? 'DELETE' : 'POST' })
        .then(() => {
          const shops = this.data.shops.filter((s) => s.id !== id)
          this.setData({ shops })
        })
        .catch(() => {})
    },
    onRetry() {
      this.load()
    },
  },
})
```

- [ ] **Step 5: 编译门禁**

保存四个文件,微信开发者工具控制台无编译错误。`statusBarHeight` 由 `safeTop` behavior 注入,无需本地声明。

- [ ] **Step 6: Commit**

```bash
git add ficus-mini/miniprogram/pages/favorites/
git commit -m "feat(favorites): 新增我的收藏页(列表 + 取消收藏即移除)"
```

---

## Task 3: 新建「我的黑名单」页

**Files:**
- Create: `ficus-mini/miniprogram/pages/blacklist/blacklist.json`
- Create: `ficus-mini/miniprogram/pages/blacklist/blacklist.wxml`
- Create: `ficus-mini/miniprogram/pages/blacklist/blacklist.scss`
- Create: `ficus-mini/miniprogram/pages/blacklist/blacklist.ts`

依赖:Task 1 完成(用到 `mode='blacklist'` 与 `remove` 事件)。

- [ ] **Step 1: 创建 blacklist.json(声明组件)**

```json
{
  "usingComponents": {
    "nav-bar": "/components/nav-bar/nav-bar",
    "restaurant-card": "/components/restaurant-card/restaurant-card",
    "empty-state": "/components/empty-state/empty-state"
  }
}
```

- [ ] **Step 2: 创建 blacklist.wxml**

```xml
<view class="page-flex bl" style="padding-top:{{statusBarHeight}}px">
  <nav-bar title="我的黑名单"></nav-bar>
  <scroll-view scroll-y class="scroll-body">
    <view class="scroll-pad">
      <view wx:if="{{loadStatus==='success'}}" class="cards">
        <restaurant-card wx:for="{{shops}}" wx:key="id" shop="{{item}}" mode="blacklist"
                         bind:detail="onDetail" bind:remove="onRemove"/>
        <empty-state wx:if="{{shops.length===0}}" desc="黑名单是空的"/>
      </view>
      <empty-state wx:if="{{loadStatus==='error'}}" desc="网络开小差了" actionText="重试" bind:action="onRetry"/>
    </view>
  </scroll-view>
</view>
```

- [ ] **Step 3: 创建 blacklist.scss**

```scss
@import '../../styles/theme';
.bl { box-sizing: border-box; }
.cards { padding-bottom: 40rpx; }
```

- [ ] **Step 4: 创建 blacklist.ts**

```ts
import { request } from '../../utils/request'
import { safeTop } from '../../behaviors/safe-top'
import type { Shop, LoadStatus } from '../../types'

Component({
  behaviors: [safeTop],
  data: {
    shops: [] as Shop[],
    loadStatus: 'loading' as LoadStatus,
  },
  onLoad() {
    this.load()
  },
  methods: {
    load() {
      this.setData({ loadStatus: 'loading' })
      request<{ shops: Shop[] }>({ url: '/user/blacklist' })
        .then((b) => this.setData({ shops: b.shops, loadStatus: 'success' }))
        .catch(() => this.setData({ loadStatus: 'error' }))
    },
    onDetail(e: WechatMiniprogram.CustomEvent) {
      wx.navigateTo({ url: `/pages/shop-detail/shop-detail?id=${e.detail.id}` })
    },
    onRemove(e: WechatMiniprogram.CustomEvent) {
      const { id } = e.detail
      request({ url: `/user/blacklist/${id}`, method: 'DELETE' })
        .then(() => {
          const shops = this.data.shops.filter((s) => s.id !== id)
          this.setData({ shops })
        })
        .catch(() => {})
    },
    onRetry() {
      this.load()
    },
  },
})
```

- [ ] **Step 5: 编译门禁**

保存四个文件,微信开发者工具控制台无编译错误。

- [ ] **Step 6: Commit**

```bash
git add ficus-mini/miniprogram/pages/blacklist/
git commit -m "feat(blacklist): 新增我的黑名单页(列表 + 移除按钮)"
```

---

## Task 4: 注册页面 + mine 页跳转收敛

**Files:**
- Modify: `ficus-mini/miniprogram/app.json`
- Modify: `ficus-mini/miniprogram/pages/mine/mine.ts`

依赖:Task 2、Task 3 完成。

- [ ] **Step 1: app.json 注册两个新页面**

在 [app.json](../../ficus-mini/miniprogram/app.json) 的 `pages` 数组末尾(`"pages/privacy/privacy"` 之后)追加两行:

```json
    "pages/favorites/favorites",
    "pages/blacklist/blacklist"
```

修改后的 `pages` 完整为:

```json
  "pages": [
    "pages/home/home",
    "pages/health/health",
    "pages/mine/mine",
    "pages/shop-list/shop-list",
    "pages/shop-detail/shop-detail",
    "pages/preference/preference",
    "pages/health-profile/health-profile",
    "pages/agreement/agreement",
    "pages/privacy/privacy",
    "pages/favorites/favorites",
    "pages/blacklist/blacklist"
  ],
```

- [ ] **Step 2: 收敛 mine.ts 的 `onMenu` 跳转**

菜单四个 key(`favorites`/`blacklist`/`preference`/`health-profile`)对应的页面路径都是 `/pages/<key>/<key>`,因此 [mine.ts](../../ficus-mini/miniprogram/pages/mine/mine.ts) 的 `onMenu` 可去掉 favorites/blacklist 两个特判分支。把:

```ts
    onMenu(e: WechatMiniprogram.TouchEvent) {
      const key = e.currentTarget.dataset.key as string
      if (key === 'favorites') { wx.navigateTo({ url: '/pages/shop-list/shop-list?only_favorite=1' }); return }
      if (key === 'blacklist') { wx.navigateTo({ url: '/pages/shop-list/shop-list?only_blacklist=1' }); return }
      wx.navigateTo({ url: `/pages/${key}/${key}` })
    },
```

替换为:

```ts
    onMenu(e: WechatMiniprogram.TouchEvent) {
      const key = e.currentTarget.dataset.key as string
      wx.navigateTo({ url: `/pages/${key}/${key}` })
    },
```

- [ ] **Step 3: 编译门禁**

保存 app.json 与 mine.ts,微信开发者工具会重新编译,控制台无编译错误。

- [ ] **Step 4: 端到端手工验证清单(开发者工具模拟器)**

前置:已登录(token 非空);该用户已有 ≥1 条收藏与 ≥1 条黑名单数据(没有就去 shop-detail 点 ❤、「加入黑名单」造数据)。

收藏页:
- [ ] mine 页点「我的收藏」→ 进入收藏页,标题「我的收藏」,列表展示收藏的餐厅卡片(❤ 为实心)。
- [ ] 点某张卡片 → 进入 shop-detail,id 正确。
- [ ] 返回收藏页 → 点某卡片 ❤(取消收藏)→ 该卡片从列表消失,数量减一。
- [ ] 把所有收藏取消 → 空态「还没有收藏的餐厅」。
- [ ] 断开后端(停 ficus-server)再进页面 → error 态「网络开小差了」+「重试」,点重试恢复后端再点重试 → 列表回来。

黑名单页:
- [ ] mine 页点「我的黑名单」→ 进入黑名单页,标题「我的黑名单」,卡片右上角是「移除」按钮(非 ❤)。
- [ ] 点某张卡片 → 进入 shop-detail。
- [ ] 点某卡片「移除」→ 该卡片从列表消失,数量减一。
- [ ] 清空后 → 空态「黑名单是空的」。

回归:
- [ ] mine 页「口味偏好设置」「健康档案」入口仍正常(跳转到对应页)。
- [ ] 首页/附近餐厅页的 restaurant-card(❤ 切换、查看详情)无回归。

- [ ] **Step 5: Commit**

```bash
git add ficus-mini/miniprogram/app.json ficus-mini/miniprogram/pages/mine/mine.ts
git commit -m "feat(mine): 我的收藏/黑名单入口跳转新页面,移除失效的 shop-list 过滤跳转"
```

---

## Self-Review 记录

- **Spec 覆盖**:Spec 第 1 节(restaurant-card mode='blacklist')= Task 1;第 2 节(收藏页)= Task 2;第 3 节(黑名单页)= Task 3;第 4 节(mine 跳转)+ 第 5 节(app.json)= Task 4。全部覆盖。
- **类型一致性**:`onRemove` 在 Task 1(组件)定义、Task 3(页面)消费,签名一致(`{ id }`);`mode='blacklist'` 字符串在 Task 1 wxml 判断与 Task 3 wxml 传入一致;`Shop`/`LoadStatus` 从 `../../types` 引入,路径与 shop-list 一致。
- **无占位符**:所有代码块为完整可用内容,无 TBD/TODO。
- **顺带修复的 bug**:Task 4 Step 2 删除了 `only_blacklist=1` 失效跳转(Spec 背景所述)。
