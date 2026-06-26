# 设计:登录后获取微信昵称与头像(mine 页编辑)

- 日期:2026-06-26
- 状态:待实现
- 范围:跨端 —— `ficus-mini`(微信小程序 mine 页 + auth/request)+ `ficus-server`(新增资料更新接口 + 静态头像托管)
- 关联:补充 [2026-06-25-wx-code2session 设计](./2026-06-25-wx-code2session-design.md) 中曾列为「非目标」的昵称/头像采集

## 背景与平台约束

2022.10 之后微信小程序**不能在登录时静默拿到**真实头像与昵称:`wx.getUserProfile`/`wx.getUserInfo` 已被降级为返回「微信用户」+ 灰色默认头像。当前唯一合规的获取途径是**用户主动触发**:

- 头像:`<button open-type="chooseAvatar" bindchooseavatar>` → 回调 `e.detail.avatarUrl` 是 **临时路径**(`wxfile://…`,会过期)。
- 昵称:`<input type="nickname">` → 微信在用户聚焦时弹出昵称填充建议,且**仅在所在 `<form>` 的 `submit` 事件里**才能拿到填充后的值。

因此「进入首页登录时获取」无法做成 `onLaunch` 自动完成,必须做成用户主动点的入口。

## 现状

- **前端**:[app.ts](../../ficus-mini/miniprogram/app.ts) `onLaunch` 静默 `wx.login` → `/auth/login`,只把 token/userId/openid 存进 storage;[mine.ts:17](../../ficus-mini/miniprogram/pages/mine/mine.ts#L17) 昵称硬编码 `'测试用户'`/`'点击登录'`、头像恒为空;[mine.wxml:5](../../ficus-mini/miniprogram/pages/mine/mine.wxml#L5) 头像是 emoji 占位。无任何 chooseAvatar / nickname 输入代码。
- **后端**:`users` 表有 `nickname`/`avatar` 字段;login 写默认值(`'微信用户'`/空);`user` 路由只有 favorites/blacklist/preference/health-profile,**无资料更新接口**。

## 目标

1. 用户在「我的」页主动点击头像 / 填写昵称,把真实微信头像与昵称保存为自己的资料。
2. 头像落盘到后端、返回永久 URL,避免临时路径过期失效。
3. 不引入新依赖(base64 over JSON),复用现有 `request` 封装与 token 鉴权。
4. 不阻断核心流程(推荐/收藏/健康档案):资料完善是可选的。

## 非目标(YAGNI)

首页引导条 / 弹层、强制完善才能使用、头像内容审核、裁剪(只压缩不裁)、昵称敏感词过滤(微信 `nickname` 输入自带)、`GET /user/me`(用 login 返回 + 本地 storage 即可)、多设备资料同步、历史头像清理策略(仅更新时删除该用户的旧文件)。

## 设计

### 1. 后端 — 新增 `PUT /user/profile`(鉴权) — 改 [src/routes/user.ts](../../ficus-server/src/routes/user.ts)

**入参**(zod,字段均可选,只传哪个改哪个):

```ts
const profileSchema = z.object({
  nickname: z.string().trim().min(1).max(20).optional(),
  avatarBase64: z.string().optional(),
})
```

- `avatarBase64` 必须是 data URI:`^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$`;解码后字节大小 ≤ 500KB,否则 400 `INVALID`。
- 处理:
  - `nickname` 存在 → `UPDATE users SET nickname=? WHERE id=?`。
  - `avatarBase64` 存在 → 由 mime 决定扩展名(`png`/`jpg`/`webp`),先删除该用户旧头像 `data/avatars/<userId>.*`,再写入 `data/avatars/<userId>.<ext>`;`users.avatar = '/static/avatars/<userId>.<ext>'`。
- 两者都没有 → 400 `INVALID`(空更新无意义)。
- 返回 `{ ok, user }`(完整 user 行,含新 avatar URL)。

### 2. 后端 — 静态头像托管 + 目录就绪 — 改 [src/app.ts](../../ficus-server/src/app.ts) + [src/db/connection.ts](../../ficus-server/src/db/connection.ts) 或 [src/db/migrate.ts](../../ficus-server/src/db/migrate.ts)

- `app.use('/api/static/avatars', express.static(<repo>/ficus-server/data/avatars))`,**挂在所有 `requireAuth` 路由之前**(头像是公开资源,免鉴权)。URL 形如 `http://localhost:3000/api/static/avatars/<userId>.png`。
- 启动时 `mkdirSync('<repo>/ficus-server/data/avatars', { recursive: true })`,保证目录存在(放在 DB 初始化流程里)。
- 全局 `express.json({ limit: '2mb' })`(默认 100kb 装不下 base64;其他路由 body 很小,无副作用)。

### 3. 前端 — auth.ts 登录后多存资料 — 改 [utils/auth.ts](../../ficus-mini/miniprogram/utils/auth.ts)

`login()` 成功后,额外 `wx.setStorageSync('nickname', user.nickname)` / `wx.setStorageSync('avatar', user.avatar)`;`ensureLogin` 的已登录分支也补上从 storage 读这两个字段。`LoginResult` 增加 `nickname`、`avatar`。

### 4. 前端 — mine 页编辑资料 — 改 [mine.wxml](../../ficus-mini/miniprogram/pages/mine/mine.wxml) / [mine.ts](../../ficus-mini/miniprogram/pages/mine/mine.ts)

- **wxml** profile 区改为 `<form bindsubmit="onSave">`:
  - 头像:`<button open-type="chooseAvatar" bindchooseavatar="onChooseAvatar" class="profile__avatar-btn">` 内嵌 `<image class="profile__avatar" src="{{avatar ? apiBase + avatar : ''}}">`;wxss 把 button 重置为透明、无边框、圆形容器(`padding:0;background:transparent;border-radius:50%` 等,清掉 `button::after` 描边)。未设置头像时显示默认占位图。
  - 昵称:`<input type="nickname" name="nickname" class="profile__name-input" value="{{nickname}}" placeholder="点击填写昵称">`。
  - 保存:`<button form-type="submit" class="profile__save">保存</button>`(放在 form 内)。
- **ts**:
  - data 增加 `apiBase`(从 `config.ts` 的 `API_BASE` 注入)、`avatar`、`nickname`、`_pendingAvatarBase64`(待提交的 data URI)。
  - `onShow`:从 storage 读 `nickname`/`avatar` 展示。
  - `onChooseAvatar(e)`:`e.detail.avatarUrl`(临时路径)→ `wx.compressImage({ src, quality: 80 })` → `wx.getFileSystemManager().readFileSync(compressedPath, 'base64')` → 拼成 `data:image/<ext>;base64,<...>` → `setData({ avatar: <本地预览用临时路径或 dataURI>, _pendingAvatarBase64 })`。
  - `onSave(e)`:`nickname = e.detail.value.nickname`(来自 form submit);若昵称与头像都未变更则提示无变化;否则 `request PUT /user/profile { nickname, avatarBase64 }` → 成功后用返回的 `user` 更新 storage(`nickname`/`avatar`)与页面展示,清空 `_pendingAvatarBase64`,`wx.showToast('已保存')`;失败 toast 错误。

### 5. 数据流
```
login → user{nickname:'微信用户', avatar:''} → storage
mine onShow → 读 storage 展示(默认头像 + '微信用户')
点头像 → chooseAvatar → wx.compressImage → readFileSync base64 → 本地预览
填昵称(<input type=nickname>)→ 点「保存」(form submit)
  → PUT /user/profile {nickname, avatarBase64}
  → 后端:校验 → 落盘 data/avatars/<id>.<ext> + UPDATE users → {ok, user}
  → 前端:刷新 storage(nickname/avatar)+ 展示
后续 <image src="{{apiBase + avatar}}">
```

## 降级

不强制完善:用户不改则一直是默认值,核心功能不受影响。允许只改昵称或只改头像。chooseAvatar 取消、昵称留空(且没选头像)→ 不报错、保留旧值(后者后端返回 400,前端按"无变化"处理)。

## 测试策略(后端 TDD,vitest + supertest,内存库)

- `PUT /user/profile` 只改昵称 → 200,`user.nickname` 更新,`avatar` 不变。
- 带 `avatarBase64`(png) → 200,文件落盘 `data/avatars/<id>.png`,`GET /api/static/avatars/<id>.png` 返回 200 + image 内容,返回体 `user.avatar = '/static/avatars/<id>.png'`。
- 只改头像不改昵称 → 200。
- 昵称超长 / 空、`avatarBase64` 非 data URI / 超 500KB / 非白名单 mime、两者都缺 → 400 `INVALID`。
- 无 token → 401。
- 头像落盘测试会写真实文件,需在 `afterEach` 清理 `data/avatars/` 内容(或测试期把静态根指向 tmp 目录),避免文件残留串味。
- 前端 mine 页交互靠手动验证(开发者工具):点头像选图、填昵称、保存,观察后端落盘文件、`/api/static/...` 可访问、页面刷新展示。

## 风险与取舍

- **base64 膨胀**:头部压缩后 base64 约 10-50KB,2mb limit 足够;若用户绕过前端压缩传原图,后端 500KB 解码上限兜底拒绝。
- **头像公开可访问**:`/api/static/avatars/*` 不鉴权,理论上可被枚举(`<id>` 自增)。MVP 可接受;后续可改成带签名 / 随机文件名。
- **静态目录绝对路径**:Express `express.static` 需绝对路径,实现时用 `path.resolve(__dirname, '../../data/avatars')`(对应 `dist/db/`→`data/avatars`),注意 dev(tsx 直跑 `src/`)与 prod(`dist/`)两种 cwd 的兼容。
- **小程序合法域名**:开发者工具需勾「不校验合法域名」;正式上线需把后端域名 + 头像域名配进小程序后台 request/uploadFile 合法域名。
