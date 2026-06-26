# ficus-server 部署脚本设计

- 日期：2026-06-26
- 状态：待评审
- 范围：`ficus-server` 后端在 Linux Ubuntu 服务器上的安装、日常发版、备份脚本

## 1. 背景

`ficus-server`（Node.js + Express + TypeScript + better-sqlite3）当前只面向本地开发，README「生产化清单」列了若干待办。本设计落地其中「部署」这一项：提供一套服务器端脚本，覆盖**首次安装、日常发版、数据备份**三个场景。

结论性约束（已与作者确认）：

- 数据库保留 **SQLite**，不上 MySQL + Redis。
- 进程管理用 **systemd**（单实例 SQLite，无需 PM2 的 cluster）。
- 反向代理用 **Nginx**，HTTPS 走 **Let's Encrypt / certbot**。
- 部署形态为**服务器端一键脚本**（SSH 登录跑 `deploy.sh`），不做 CI/CD。

## 2. 代码现状（设计必须尊重的事实）

- 启动入口 [src/index.ts](../../../ficus-server/src/index.ts) 在 `listen` 前自动执行 `migrate(db)` + `seedShops(db)`，二者幂等 → **无需单独迁移步骤**。
- `migrate` 读 `dist/db/schema.sql`，由 [scripts/copy-assets.js](../../../ficus-server/scripts/copy-assets.js) 在 `npm run build` 时拷入 → `dist/` 自包含，服务器构建即可。
- 健康端点 `GET /api/health` → `{ ok: true }`（[src/app.ts](../../../ficus-server/src/app.ts)）→ 作为部署后探活。
- 监听 `config.port`（默认 3000），数据文件 `data/ficus.db`，WAL 模式下伴生 `data/ficus.db-wal`、`data/ficus.db-shm`。
- 生产模式（`NODE_ENV=production`）启动时校验 `WX_APPID` / `WX_SECRET` / `TOKEN_SECRET`，缺一即抛错（[src/config.ts](../../../ficus-server/src/config.ts)）。

## 3. 产出文件清单

新增目录 `ficus-server/deploy/`，包含：

| 文件 | 用途 | 执行者 |
|---|---|---|
| `setup.sh` | 首次安装：装系统依赖、建用户、克隆仓库、首次构建、装 systemd unit、配 Nginx、签证书 | `root`，仅一次 |
| `deploy.sh` | 日常发版：拉代码 → 构建 → 热替换 dist → 重启 → 探活 → 失败回滚 | `ficus` 用户，每次发版 |
| `backup.sh` | SQLite 在线一致性备份，滚动保留 14 份 | cron，每日一次 |
| `ficus.service` | systemd unit 模板 | `setup.sh` 渲染后安装 |
| `ficus.nginx.conf` | Nginx 反代配置（443 → 127.0.0.1:3000） | `setup.sh` 安装 |
| `.env.example` | `WX_APPID` / `WX_SECRET` / `TOKEN_SECRET` / `DB_PATH` 模板 | 手动填后另存为 `.env` |

## 4. 运行模型

- **运行用户**：`ficus`，无登录 shell 的系统用户（`/usr/sbin/nologin`），home = `/opt/ficus-server`。
- **代码目录**：`/opt/ficus-server`（git 仓库，`ficus` 用户可读写）。
- **数据目录**：`/opt/ficus-server/data/`。SQLite 文件持久化于此；**不随 `git pull` 丢失**，是备份与跨机迁移的唯一有状态目录。
- **进程**：systemd 单元 `ficus.service`，启动命令 `node dist/index.js`，工作目录 `/opt/ficus-server`，通过 `EnvironmentFile=/opt/ficus-server/deploy/.env` 注入敏感配置。
- **监听**：应用仅监听 `127.0.0.1:3000`，不直接对外；由 Nginx 反代 80/443。
- **日志**：journald（`journalctl -u ficus -f`）。不另建文件日志，避免磁盘写满。
- **Node 版本**：Node 20 LTS，经 NodeSource APT 源安装。

## 5. `setup.sh` 流程（幂等，可重跑）

```
1. 前置检查：root 权限、Ubuntu（/etc/os-release）、git curl 已装
2. 装 Node 20 LTS（NodeSource）、nginx、certbot、python3-certbot-nginx、sqlite3
3. 建系统用户 ficus（--system --create-home --home /opt/ficus-server --shell /usr/sbin/nologin）
4. 仓库来源：`setup.sh` 第一个位置参数为 git 仓库 URL（如 `./setup.sh https://github.com/xxx/ficus.git`）。若 `/opt/ficus-server/.git` 已存在则跳过克隆；否则 `git clone <URL>` 到此目录；`chown -R ficus:ficus /opt/ficus-server`
5. 创建 /opt/ficus-server/data（若缺），chown ficus
6. 渲染 ficus.service → /etc/systemd/system/ficus.service（写入 dist/index.js、WorkingDirectory、EnvironmentFile、User=ficus、Restart=on-failure）
7. 渲染 deploy/.env（从 .env.example；若已存在 .env 则不覆盖），填入 WX_APPID/WX_SECRET/TOKEN_SECRET
8. 若 .env 三项齐备：
   a. sudo -u ficus npm ci
   b. sudo -u ficus npm run build
   c. systemctl daemon-reload && systemctl enable --now ficus
9. 安装 ficus.nginx.conf → /etc/nginx/sites-available/ficus，软链到 sites-enabled，移除 default
10. nginx -t && systemctl reload nginx
11. 交互式询问域名：若提供且 80 端口可达 → certbot --nginx -d <域名> --non-interactive --agree-tos -m <邮箱> --redirect；否则打印手动签发提示
12. 打印：服务状态、日志命令、备份 cron 安装提示、健康检查 URL
```

## 6. `deploy.sh` 流程（含自动回滚）

由 `ficus` 用户在 `/opt/ficus-server` 下执行：

```
1. set -euo pipefail；cd /opt/ficus-server
2. 记录 BEFORE=$(git rev-parse HEAD) 作为回滚锚点
3. BRANCH=$(git rev-parse --abbrev-ref HEAD) && git fetch origin && git reset --hard origin/$BRANCH   # 强制对齐远端，避免本地改动污染
4. 若 package-lock.json 有变化 → npm ci
5. rm -rf dist.new && npm run build && mv dist dist.new       # 产物先落 dist.new
6. 备份当前产物：rm -rf dist.prev && mv dist dist.prev
7. mv dist.new dist
8. systemctl restart ficus
9. 探活：循环最多 15s，curl -fsS http://127.0.0.1:3000/api/health
10. 探活失败：
    a. mv dist dist.failed.$(date +%s)  # 留尸检
    b. mv dist.prev dist
    c. systemctl restart ficus
    d. 再次探活（不重试回滚）
    e. echo 错误 + journalctl 提示 + 退出码 1
11. 探活成功：打印新 HEAD、上一版 HEAD（dist.prev 指向）、journalctl 提示
```

回滚策略只保留**一个** `dist.prev`（个人 MVP 够用），失败构建另存为 `dist.failed.<ts>` 便于事后排查。

## 7. `backup.sh` 与备份策略

- 工具：`sqlite3 /opt/ficus-server/data/ficus.db ".backup '/opt/ficus-server/data/backups/ficus-$(date +%Y%m%d-%H%M%S).db'"`
- `.backup` 在线导出，避免拷到 WAL 写一半的状态。
- 备份目录：`/opt/ficus-server/data/backups/`。
- 滚动保留：`find ... -mtime +14 -delete`（保留 14 天）。
- 安装：`setup.sh` 末尾打印一行 crontab 示例（`0 3 * * * /opt/ficus-server/deploy/backup.sh`），由用户确认后写入 `ficus` 用户 crontab；不自动改 crontab。
- **跨机/异地**本设计不覆盖，仅在文末「不做的事」中标注建议（如再 rclone 到对象存储）。

## 8. 安全考量

- 应用进程以非 root 的 `ficus` 用户运行。
- 应用仅监听 `127.0.0.1`，公网入口由 Nginx 收口。
- `.env` 权限 `chmod 600`，属主 `ficus`；`.env.example` 入库，`.env` 不入库。
- 微信 `WX_SECRET`、`TOKEN_SECRET` 经 `.env` 注入，不打日志、不进 git。
- README 第 69 行「敏感数据字段级加密」与本部署脚本无关（属应用层），不在本设计范围，仅在此声明以免混淆。

## 9. 明确不做的事（YAGNI）

- 不做 CI/CD（GitHub Actions 等）。
- 不做 PM2 / 多进程 cluster。
- 不做多版本 artifacts / 蓝绿部署；回滚仅保留一版 `dist.prev`。
- 不做 Prometheus / 告警接入（journald 足够排查）。
- 不做自动异地备份；仅本地滚动备份。
- 不做数据库字段级加密（应用层工作，另立任务）。
- 不动应用代码；本设计纯增脚本与配置模板。

## 10. 验收标准

1. 全新 Ubuntu 22.04/24.04 服务器上，root 跑一次 `setup.sh`，填齐 `.env`，服务启动后 `curl https://<域名>/api/health` 返回 `{ ok: true }`。
2. 推一个改动到远端后，`ficus` 用户跑 `deploy.sh`，新代码生效、`/api/health` 200；模拟构建产物损坏（如在 index.js 注入语法错），`deploy.sh` 自动回滚到上一版并退出码非 0。
3. 跑 `backup.sh`，`data/backups/` 出现带时间戳的 `.db` 文件，且该文件可被 `sqlite3` 打开、表结构与生产一致。
4. 服务器重启后 `ficus.service` 自动拉起。
