# 「今日吃啥」微信小程序 MVP — 设计文档（Spec）

**来源 PRD**：`「今日吃啥」微信小程序 MVP 正式版 PRD（稳定版）.md`（V1.0，2026-06-24）
**设计日期**：2026-06-24
**状态**：已与需求方逐节确认，待最终评审

---

## 0. 关键决策（brainstorming 阶段已确认）

| 决策点 | 选定方案 | 说明 |
|---|---|---|
| 实现范围 | **全栈**（前端 + 后端） | 前端 7 页 + Express 后端，餐厅数据用种子数据 |
| 运行环境 | **零依赖**：SQLite + 进程内缓存 | 替代 MySQL/Redis，数据模型与接口保持一致，后续可平滑切回；用户本地只需 Node 运行时 |
| 用户鉴权 | **开发态 Mock 登录** | 前端传 code，后端 dev 模式直接返回固定测试用户 + token；真实 `code2session` 留接口位与 TODO |
| 小程序渲染器 | **WebView** | 2026-06-25 由 Skyline 切换为 WebView；详见下方「决策变更」 |

> **决策变更（2026-06-25）**：渲染器由 brainstorming 阶段选定的 **Skyline** 改为 **WebView**。
> 切换成本极低——实现时即采用「页面级 Flex 布局 + CSS `@keyframes`/`transition`」，二者均为 WebView 原生能力，无需改页面结构与动效逻辑；反而更贴合 PRD 原本面向 WebView 的技术写法（WXSS 动画 + `position: fixed` + 原生 tabBar），并消除了「未设线上最低基础库则回退 WebView」的提示。代码层只移除了 `renderer:skyline` / `rendererOptions.skyline` 并将 `skylineRenderEnable` 置 false。

> **对 PRD 技术方案的明确偏离（已确认）**：
> 1. 数据库 SQLite 替代 MySQL、进程内 Map 替代 Redis（接口/模型一致，验收体验一致）。
> 2. 动效采用 CSS 声明式（`@keyframes` + `transition`）为主，**基本不用** PRD 提到的 `wx.createAnimation`（命令式 API，CSS 声明式代码更少、行为更可预测）。
> 3. 保留脚手架的 TypeScript + SASS（编译产物即原生 JS + WXSS，与 PRD「原生框架」不冲突）。

---

## 1. 整体架构与仓库结构

Monorepo 双端结构，在 `e:\code\ficus\` 下：

```
ficus/
├── 「今日吃啥」…PRD.md          # 原始 PRD（不动）
├── ficus-mini/                  # 小程序端（已有脚手架，TS+SASS+WebView）
│   └── miniprogram/
│       ├── app.json/ts/scss     # 全局配置、主题、TabBar
│       ├── styles/              # 主题变量(_theme)、动效令牌(_motion)、全局 mixin
│       ├── utils/               # request / auth / location / track / motion / algorithm
│       ├── behaviors/           # pressable（按压反馈）
│       ├── components/          # restaurant-card / filter-bar / filter-panel / meal-switch /
│       │                        # calorie-progress / empty-state / safe-area
│       └── pages/               # home / shop-list / shop-detail / health / mine /
│                                # preference / health-profile / agreement / privacy
└── ficus-server/                # 后端（新建，Node.js + Express + TS + SQLite）
    ├── src/
    │   ├── index.ts             # Express 入口
    │   ├── db/                  # SQLite 初始化 + schema + seed 种子数据
    │   ├── routes/              # auth / shops / user / health / track
    │   ├── services/            # recommend（加权推荐）/ calorie（Mifflin-St Jeor）/ geo（Haversine）
    │   ├── middleware/          # auth（Bearer token 校验）/ error
    │   └── cache.ts             # 进程内缓存（Map + TTL，替代 Redis）
    ├── data/ficus.db            # SQLite 文件（运行时自动生成，gitignore）
    └── package.json
```

**技术栈定稿：**

| 层 | 技术 |
|---|---|
| 小程序 | 原生 WXML + WXSS(**SASS**) + **TypeScript** + **WebView** + glass-easel |
| 后端 | Node.js + Express + TypeScript |
| 数据库 | **SQLite**（`better-sqlite3`，同步 API、零配置） |
| 缓存 | 进程内 `Map`（带 TTL，替代 Redis） |
| 鉴权 | 开发态 Mock 登录 |
| 餐厅数据 | 后端 seed 种子数据（约 40 家仿真中餐厅） |
| 导航 | `wx.openLocation`（开微信原生地图，无需 Key） |
| 定位 | `wx.getLocation`（开发者工具模拟） |
| 测试 | Vitest（算法单测 + API 测试） |

**前后端通信：** 小程序经统一 `utils/request.ts` 调用后端 REST API（JSON）。开发态在微信开发者工具勾选「不校验合法域名」联调 `http://localhost:3000`。

**本地优先与权威源：** 收藏/黑名单/口味偏好/健康档案统一走后端持久化（按用户隔离，真实可验收），前端在接口失败时降级用本地缓存兜底；推荐/热量等纯计算逻辑前端保留一份 TS 实现（离线可算、详情页秒算），**后端为权威源**。

---

## 2. 数据模型与 API

### 2.1 SQLite 数据表（7 + 1 张）

```sql
users              id, openid(unique), nickname, avatar, created_at
shops              id, name, cuisine, rating, avg_price, lat, lng,
                   address, business_hours, health_tags(json),
                   signature_dishes(json), featured_tags(json)
user_favorites     user_id, shop_id, created_at          -- 联合主键
user_blacklist     user_id, shop_id, created_at          -- 联合主键
preferences        user_id(PK), avoid_ingredients(json), preferred_cuisines(json), budget
health_profile     user_id(PK), gender, age, height, weight,
                   activity_level, goal, bmr, tdee, calorie_target
meal_records       id, user_id, meal_type(早/午/晚), food_name,
                   calories, record_date, created_at
track_events       id, user_id, event, props(json), ts    -- 埋点
```

`health_tags`（低脂/高蛋白/少油…）、`signature_dishes`（招牌菜含估算热量）、`featured_tags`（出餐快/环境好…）用 JSON 字段存，SQLite 原生支持 JSON 函数。

### 2.2 REST API（统一前缀 `/api`，除 login 外需 `Authorization: Bearer <token>`）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/auth/login` | Mock 登录，传 `{code}` → 返回 `{token, user}` |
| GET | `/shops/recommend` | **核心**：传 lat/lng/meal → 单家推荐餐厅（算法 + 用户过滤） |
| GET | `/shops` | 列表/筛选：lat/lng/排序/菜系/价格/健康标签/距离/关键词/仅收藏 |
| GET | `/shops/:id` | 餐厅详情 |
| GET/POST/DELETE | `/user/favorites[/:shopId]` | 收藏增删查 |
| GET/POST/DELETE | `/user/blacklist[/:shopId]` | 黑名单增删查 |
| GET/PUT | `/user/preference` | 口味偏好（忌口/偏好菜系/预算） |
| GET/PUT | `/user/health-profile` | 健康档案，PUT 时服务端算 BMR/TDEE/配额回写 |
| GET/POST/DELETE | `/health/meal-records[/:id]` | 三餐记录，按 record_date 过滤 |
| GET | `/health/today` | 当日摄入汇总 + 目标 + 进度占比 |
| POST | `/track` | 埋点上报（PRD 第六节 7 事件） |

### 2.3 核心算法（前后端各一份，后端权威）

**推荐加权（PRD 7.5）：**

```
score = 距离 30% + 用户偏好 35% + 评分 25% + 价格匹配 10%
过滤：黑名单 ∩ 忌口对应菜系 ∩ 超预算 → 剔除
余集按 score 降序，取 top-5 池随机择一输出（保留新鲜感、避免每次同一家）
```
距离用 Haversine 算真实公里数；各维度归一化到 0–1 再加权。

**热量（Mifflin-St Jeor）：**

```
男 BMR = 10×kg + 6.25×cm − 5×age + 5
女 BMR = 10×kg + 6.25×cm − 5×age − 161
TDEE = BMR × 活动系数（久坐 1.2 / 轻度 1.375 / 中度 1.55 / 高度 1.725）
目标配额：减脂 ×0.8 | 增肌 ×1.1 | 维持 ×1.0
```

---

## 3. 页面与组件

### 3.1 TabBar（原生，3 入口 · PRD 3.1）

```
首页(pages/home)  |  健康(pages/health)  |  我的(pages/mine)
```
选中态 `#FF6B35`，未选中浅灰；图标本地 PNG（选中/未选中各一套）。

### 3.2 页面清单

| 页面 | 路径 | 类型 | 关键内容 |
|---|---|---|---|
| 首页 | `pages/home` | TabBar | 定位餐段栏、核心决策按钮、推荐卡片、快捷筛选标签、查看全部入口 |
| 餐厅列表 | `pages/shop-list` | navigate | 搜索框、排序栏、筛选面板、餐厅滚动列表 |
| 餐厅详情 | `pages/shop-detail` | navigate | 基础信息、招牌菜横滑、健康参考、底部操作栏（收藏/拉黑/导航） |
| 健康 | `pages/health` | TabBar | 热量目标卡、进度条、三餐记录、健康小贴士、免责声明 |
| 我的 | `pages/mine` | TabBar | 用户信息、功能列表（收藏/黑名单/偏好/档案）、合规入口 |
| 偏好设置 | `pages/preference` | navigate | 忌口食材、偏好菜系、默认预算 |
| 健康档案 | `pages/health-profile` | navigate | 性别/年龄/身高/体重/活动量/目标 → 自动算 BMR/TDEE |
| 用户协议 | `pages/agreement` | navigate | 协议全文（合规） |
| 隐私政策 | `pages/privacy` | navigate | 隐私全文（合规） |

### 3.3 复用组件

`restaurant-card`（推荐/列表两模式）、`filter-bar`（首页快捷标签横滑）、`filter-panel`（列表页半屏筛选）、`meal-switch`（午/晚餐胶囊）、`calorie-progress`（热量进度）、`empty-state`（统一异常/空状态）、`safe-area`（底部安全区）。

### 3.4 固定栏布局（关键）

固定栏用**页面级 Flex 布局**（顶栏/底栏作为 `scroll-view` 的兄弟节点，自然不滚动）。该写法在 WebView 与 Skyline 下都成立，且比 `position: fixed` 更干净：

```
page (display:flex; flex-direction:column; height:100vh)
├── 顶部栏      ← 普通块级，不滚动
├── scroll-view ← flex:1，承载可滚动内容
└── 底部栏      ← 普通块级，不滚动
```
所有含固定栏的页面统一此骨架。

---

## 4. 动效落地方案（WebView）

**核心原则：CSS 优先**（`@keyframes` + `transition`），WebView 对二者支持完整。所有时长/缓动抽成 SCSS 动效令牌，与 PRD 第 4.1.4 参数表 1:1，DRY 且可一处改降级。

### 4.1 动效令牌（`styles/_motion.scss`）

```scss
$dur-fast: 100ms;   $dur-base: 200ms;   $dur-card: 250ms;   $dur-slow: 300ms;
$ease-out: cubic-bezier(0,0,.2,1);
$ease-in-out: cubic-bezier(.4,0,.2,1);
$ease-spring: cubic-bezier(.17,.89,.32,1.28);   // 收藏弹性
$theme: #FF6B35;
```
全局降级：根节点 `class="reduce-motion"` + `app.globalData.reduceMotion`。

### 4.2 PRD 动效 → CSS 实现映射

| PRD 动效（4.1.3） | 实现 | 触发方式 |
|---|---|---|
| 页面入场（定位栏/按钮/筛选/底部） | `@keyframes` 淡入+位移 + `animation-delay` 错峰 | 页面 `onShow`/首渲置 `entered=true` |
| 按钮待机呼吸（可选） | `@keyframes` 阴影呼吸 3s 循环 | 常驻 class |
| 按钮按压 scale .92 | `transition` transform+底色 | `bindtouchstart/end` 切 `pressing` |
| 按钮让位上移 120rpx + 加载圈 | `transition` transform + 图标淡入 | 置 `loading=true` |
| 卡片首次入场 | `@keyframes` 上浮淡入 300ms | 数据就绪置 `cardShown=true` |
| 换一批切换（旧出左/新入右） | 旧卡 `transition` 左移淡出 → 80ms 后新卡 `@keyframes` 右入 | 见 4.3 时序机 |
| 卡片按压 scale .98 | `transition` | touchstart/end |
| 收藏弹性（scale1.3 回弹+填色） | `transition` transform `$ease-spring` + 颜色 | 切 `favorited` |
| 黑名单面板（遮罩淡入/面板上滑） | `transition` opacity/transform | 切 `panelOpen` |
| 筛选标签/弹窗切换 | `transition` 底/字/边框色 + 面板上下滑 | 切 `selected`/`open` |
| Toast 上浮淡入停 1.5s 淡出 | `@keyframes` + `animation-fill-mode` | 全局 toast 状态 |
| 异常空状态依次入场 | 子元素 `@keyframes` + 递增 `animation-delay` | 置 `shown=true` |
| 五次刷新提示滑入/3s 收起 | `transition` translateY | 计数≥5 置 `showHint=true` + setTimeout |

> `wx.createAnimation`（PRD 3.2.3）基本不用——命令式 API，CSS 声明式代码更少、行为更可预测。

### 4.3 序列动效时序机（换一批 / 黑名单）

封装带锁状态机，杜绝动画期间重复点击（PRD 要求防抖）：

```
状态：idle → playing → idle
进入 playing：置锁 + 播旧卡离场 → setTimeout(80ms) 换数据+播新卡入场
           → setTimeout(总时长) 解锁
playing 期间所有点击/换一批直接 return（防抖）
```
封装为 `utils/motion.ts` 的 `playSwitch()`，首页换一批和黑名单替换复用。

### 4.4 按压反馈统一模式

`behaviors/pressable.ts`：`bindtouchstart/end/cancel` → 切 data 标志位 → class 驱动 `transition`，按钮/卡片引入即用。

### 4.5 动效降级（PRD 3.2.4 必须实现）

启动检测 `wx.getSystemInfoSync()` + 系统层「减少动态效果」→ 写 `app.globalData.reduceMotion=true` → 根节点加 `class="reduce-motion"`，全局 SCSS 把位移/缩放/弹性降级为纯淡入：

```scss
.reduce-motion {
  .anim-translate, .anim-scale, .anim-spring {
    animation: none !important;
    transition: opacity $dur-base !important;
  }
}
```

---

## 5. 异常处理、埋点、性能、合规与测试

### 5.1 异常处理（PRD 3.3 / 8.3）

每页一个 `loadStatus` 状态机：`loading → success | error | empty`。`empty-state` 组件按 variant 渲染「文案 + 可操作按钮」：

| 场景 | 文案 | 主操作 |
|---|---|---|
| 定位失败 | 定位失败，请检查授权 | [重新定位] [手动选位] |
| 无匹配餐厅 | 没有符合条件的餐厅 | [调整筛选] [换一批] |
| 网络异常 | 网络开小差了 | [重试] |
| 未登录/token失效 | 请重新登录 | [重新登录]（Mock 登录） |
| 健康档案未完善 | 还没设置健康档案 | [去设置] |

`utils/request.ts` 拦截网络/HTTP 错误 → 结构化 `{ok, code, msg}` → 页面切 `error` 态。定位授权前置 `wx.showModal` 说明再调 `wx.getLocation`（合规 8.3.1）。

### 5.2 埋点（PRD 第六节）

前端 `utils/track.ts`：`track(event, props)` **fire-and-forget** POST `/api/track`，不阻塞 UI、失败静默。事件：`home_decision_click` / `home_refresh_count` / `shop_collect` / `shop_blacklist` / `shop_detail_view` / `health_profile_set` / `health_record_meal`。后端落 `track_events` 表。

### 5.3 性能（PRD 8.1）

- 餐厅列表/推荐结果进内存缓存（TTL，按 lat/lng + 筛选 key），命中秒回
- 种子数据 ~40 家，查询亚毫秒
- `lazyCodeLoading: requiredComponents` 已开；列表按需渲染

### 5.4 合规（PRD 8.3）

| 项 | 落地 |
|---|---|
| 授权前置说明 | 定位/用户信息授权前弹 `wx.showModal` 说明用途 |
| 用户协议/隐私政策 | `pages/agreement`、`pages/privacy` 全文页，我的页可进入 |
| 健康免责声明 | 健康页底部 + 详情页健康参考区标「仅供参考，不构成医疗建议」 |
| 数据加密存储 | **本地 SQLite 为开发态明文**；生产 checklist（HTTPS + 字段级加密）写入 README，不在本地 MVP 过度实现 |

> 诚实声明：本地 MVP 用明文 SQLite 文件，真正的加密存储是部署环节，已列入「生产化清单」，不假装已实现。

### 5.5 测试策略

| 层 | 方案 |
|---|---|
| **算法单测（必做）** | 推荐加权 + Mifflin-St Jeor，纯函数，Vitest 用例。对应验收「热量误差≤5%」，用已知身高体重断言 BMR/TDEE/配额 |
| **后端 API 测试** | Vitest + supertest 跑内存 SQLite，覆盖推荐/收藏/档案/记录核心链路 smoke |
| **前端** | 微信组件单测基建重、收益低，改为**手动验收清单**——逐条映射 PRD 第九节 6 条，README 给检查步骤 |

### 5.6 对 PRD 第九节验收标准的覆盖

核心链路跑通 / 筛选偏好黑名单生效 / 热量误差≤5%（算法单测保证）/ 动效交互降级 / 异常全覆盖 / 合规可上线（协议 + 隐私 + 免责声明齐）——全部覆盖。

---

## 6. 启动与验收方式

**后端：** `cd ficus-server && npm install && npm run dev` → 监听 `http://localhost:3000`，首次启动自动建表 + 写入种子数据。
**前端：** 微信开发者工具打开 `ficus-mini/`，勾选「不校验合法域名」，编译运行。
**验收：** 跑算法单测 + API 测试；按 README 手动验收清单在开发者工具逐条核对 PRD 第九节。

---

## 7. 生产化清单（MVP 之外，部署前处理）

- [ ] 后端切回 MySQL + Redis（接口/模型已对齐）
- [ ] 接入真实微信 `code2session`（替换 Mock 登录的 TODO）
- [ ] 接入腾讯位置服务 API（替换种子数据为真实 POI 检索）
- [ ] 全站 HTTPS + 域名备案 + 小程序后台配置合法域名
- [ ] 敏感数据字段级加密存储
- [ ] 埋点接微信官方自定义分析（或保留自建）
