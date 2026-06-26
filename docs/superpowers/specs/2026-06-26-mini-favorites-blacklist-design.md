# 设计:我的收藏 / 我的黑名单页面

- 日期:2026-06-26
- 状态:待实现
- 范围:`ficus-mini`(新增 2 个二级页面 + restaurant-card 扩展 + mine 页跳转修正),`ficus-server` 无改动
- 关联:mine 页菜单 [mine.ts:8-13](../../ficus-mini/miniprogram/pages/mine/mine.ts#L8-L13) 原有「我的收藏 / 我的黑名单」入口

## 背景

mine 页菜单已有「我的收藏」「我的黑名单」两项,但当前实现是跳到 shop-list 加 query 参数:

- 收藏 → `/pages/shop-list/shop-list?only_favorite=1`(可用:`/shops` 端点支持 `only_favorite` 过滤)
- 黑名单 → `/pages/shop-list/shop-list?only_blacklist=1`(**已坏**:[shop-list.ts:60](../../ficus-mini/miniprogram/pages/shop-list/shop-list.ts#L60) 只转发 `only_favorite`,且 `/shops` 端点不支持 `only_blacklist` 过滤,实际返回全量餐厅)

同时服务端已有专用端点 `GET /user/favorites`、`GET /user/blacklist`(返回 `{ shops: Shop[] }`)以及对应的 `DELETE /user/favorites/:shopId`、`DELETE /user/blacklist/:shopId`,只是前端没有独立页面去消费它们。

## 目标

1. 新建「我的收藏」「我的黑名单」两个独立二级页面,展示当前用户的收藏 / 拉黑餐厅列表。
2. 每个卡片可「移除」:收藏页取消收藏、黑名单页移出黑名单,移除后卡片即时从列表消失。
3. 点击卡片本体仍跳转 shop-detail(与 shop-list 一致)。
4. 顺手修复 mine 页黑名单跳转失效问题。
5. 不新增服务端代码,不引入新依赖。

## 非目标(YAGNI)

批量管理、多选删除、排序/筛选、收藏/黑名单分组、收藏备注、空态引导跳转(只给文案)、列表分页(当前数据量小,一次拉全量)。搜索框与排序栏(这是 shop-list 的能力,这两个页面不需要)。

## 设计

### 1. restaurant-card 扩展 `mode='blacklist'` — 改 [restaurant-card.ts](../../ficus-mini/miniprogram/components/restaurant-card/restaurant-card.ts) / [.wxml](../../ficus-mini/miniprogram/components/restaurant-card/restaurant-card.wxml) / [.scss](../../ficus-mini/miniprogram/components/restaurant-card/restaurant-card.scss)

现有 `mode` 取值:`'recommend'`(带页脚「查看详情」)、`'list'`(无页脚,右上角 ❤/♡ 切换,触发 `favorite` 事件)。新增 `'blacklist'`:

| mode | 右上角动作 | 触发事件 | 页脚 |
|---|---|---|---|
| `recommend`(不变) | ❤/♡ | `favorite` | 显示「查看详情 ›」 |
| `list`(不变,收藏页复用) | ❤/♡ | `favorite` | 隐藏 |
| `blacklist`(**新增**) | 「移除」文字按钮 | `remove`(**新增**) | 隐藏 |

- **wxml**:`card__head` 内的 `card__fav` 块用 `wx:if="{{mode==='blacklist'}}"` 分叉 —— blacklist 渲染 `<view class="card__remove" catchtap="onRemove">移除</view>`,其余维持原 `card__fav` ❤/♡。`catchtap` 阻止冒泡到卡片 `onDetail`。
- **ts**:新增 `onRemove()` 方法,`this.triggerEvent('remove', { id: this.data.shop.id })`。
- **scss**:`.card__remove { font-size: 26rpx; color: $text-sub; padding: 8rpx 16rpx; border-radius: 999rpx; background: $bg-page; }`,与 `card__fav` 同高对齐。`:active` 可加透明度反馈。

收藏页复用现有 `mode='list'` + `favorite` 事件,卡片本身零改动。

### 2. 新增「我的收藏」页 — `pages/favorites/favorites.{ts,wxml,scss,json}`

- **json**:`{ "usingComponents": { "nav-bar": "/components/nav-bar/nav-bar", "restaurant-card": "/components/restaurant-card/restaurant-card", "empty-state": "/components/empty-state/empty-state" } }`
- **wxml**:与 shop-list 列表结构同构 ——
  ```
  <view class="page-flex" style="padding-top:{{statusBarHeight}}px">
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
- **ts**:`behaviors:[safeTop]`;`data={ shops:[] as Shop[], loadStatus:'loading' as LoadStatus }`;`onLoad` 调 `request<{shops:Shop[]}>({ url:'/user/favorites' })` 填充。方法:
  - `onDetail(e)`:`wx.navigateTo({ url:'/pages/shop-detail/shop-detail?id='+e.detail.id })`
  - `onFavorite(e)`:`const {id,favorited}=e.detail` → `request({ url:'/user/favorites/'+id, method: favorited?'DELETE':'POST' })` → 成功后 `shops = this.data.shops.filter(s=>s.id!==id)`(`setData`)。注:本页只展示收藏项,取消收藏即从列表移除;理论上 `favorited` 恒为 true(走 DELETE 分支),但仍按通用写法保留三目,防御异常数据。
  - `onRetry()`:`this.load()`。`load()` 复用 onLoad 的请求,封装成方法。

### 3. 新增「我的黑名单」页 — `pages/blacklist/blacklist.{ts,wxml,scss,json}`

与收藏页同构,差异点:

- 标题「我的黑名单」。
- 请求 `url:'/user/blacklist'`。
- 卡片 `mode="blacklist"`,`bind:remove="onRemove"`(而非 `bind:favorite`)。
- `onRemove(e)`:`const {id}=e.detail` → `request({ url:'/user/blacklist/'+id, method:'DELETE' })` → `shops.filter(s=>s.id!==id)`。
- 空态文案「黑名单是空的」。

### 4. mine 页跳转修正 — 改 [mine.ts](../../ficus-mini/miniprogram/pages/mine/mine.ts)

`onMenu` 内:
- `key==='favorites'` → `wx.navigateTo({ url:'/pages/favorites/favorites' })`
- `key==='blacklist'` → `wx.navigateTo({ url:'/pages/blacklist/blacklist' })`

删除原 `only_favorite=1` / `only_blacklist=1` query 路由。`preference` / `health-profile` 分支不变。

### 5. 注册页面 — 改 [app.json](../../ficus-mini/miniprogram/app.json)

`pages` 数组追加 `"pages/favorites/favorites"`、`"pages/blacklist/blacklist"`。

## 数据流

```
mine「我的收藏」→ navigateTo favorites
  onLoad → GET /user/favorites → { shops } → 列表(mode=list,❤ 已亮)
  点卡片 → shop-detail
  点 ❤(取消收藏)→ DELETE /user/favorites/:id → 本地 filter 移除 → 列表少一项

mine「我的黑名单」→ navigateTo blacklist
  onLoad → GET /user/blacklist → { shops } → 列表(mode=blacklist,「移除」按钮)
  点卡片 → shop-detail
  点「移除」→ DELETE /user/blacklist/:id → 本地 filter 移除 → 列表少一项
```

## 测试策略

小程序端 Component 无单测基建(现有 vitest 测试都在 ficus-server)。服务端收藏链路(GET/POST/DELETE)与黑名单(POST/GET)已有测试覆盖(见 [tests/api/user.test.ts](../../ficus-server/tests/api/user.test.ts));黑名单 DELETE 本期前端会用但服务端暂无专门用例,属可接受既有覆盖缺口(端点代码极简,且不在本次改动范围)。本次以**手工验证**为主(微信开发者工具):

- 收藏页:空态文案、有数据列表、点 ❤ 后卡片消失且数量减少、点卡片进详情、返回不重复请求、断网 error 态 + 重试。
- 黑名单页:同上,「移除」按钮点击后卡片消失。
- restaurant-card:`mode='list'`(shop-list 收藏页)与 `mode='recommend'`(首页/推荐)回归不受影响,❤ 切换与 `favorite` 事件正常。
- mine 页两个入口分别进到正确页面。

## 风险与取舍

- **收藏页 onFavorite 语义**:shop-list 的 `onFavorite` 是原地翻转 `favorited` 标记(卡片留在列表),收藏页改为「移除」。同一事件两种处理,靠各页面 handler 决定,组件不变,可控。
- **mode 字符串扩展**:restaurant-card 用字符串 `mode` 而非枚举,新增 `'blacklist'` 不破坏旧值;若未来再加模式,注意 wxml `wx:if` 分叉可读性,必要时抽 wxs。
- **无分页**:`GET /user/favorites|blacklist` 当前返回全量,数据量小可接受;若日后收藏过百再考虑分页或懒加载。
