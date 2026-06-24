# ficus-mini

「今日吃啥」小程序前端（原生 WXML + SASS + TypeScript + Skyline + glass-easel）。

## 运行

1. 启动后端：`cd ../ficus-server && npm run dev`（监听 3000）
2. 微信开发者工具打开 `ficus-mini/` 目录
3. 详情 → 本地设置 → 勾选「不校验合法域名…」
4. 编译运行；首次自动 Mock 登录并加载周边餐厅

## 类型检查

```bash
tsc --noEmit   # 需全局 typescript（或 npx）
```

## 验收清单（PRD 第九节）

- [ ] 定位 → 一键选餐 → 推荐 → 详情 → 导航 全流程无阻断
- [ ] 换一批（≥5 次出现提示）、收藏、拉黑生效
- [ ] 健康档案计算 BMR/TDEE/配额，误差≤5%（后端算法单测保证）
- [ ] 首屏动效：入场/按压/卡片/收藏弹性/弹窗/Toast 正常
- [ ] 异常：定位失败 / 无匹配 / 网络异常 / 未完善档案 均有友好提示
- [ ] 合规：用户协议 / 隐私政策 / 健康免责声明 齐全

## 目录

```
miniprogram/
├── app.{json,ts,scss}        # 全局壳 + tabBar + Skyline
├── config.ts                 # API 地址 / 主色 / 默认定位
├── styles/{_theme,_motion}.scss
├── utils/                    # request/auth/location/track/motion/query
├── behaviors/pressable.ts
├── components/               # restaurant-card / filter-bar / filter-panel
│                             # / meal-switch / calorie-progress / empty-state / safe-area
└── pages/                    # home / health / mine (Tab) + shop-list / shop-detail
                              # / preference / health-profile / agreement / privacy
```
