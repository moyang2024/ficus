# ficus-server 部署脚本 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 `ficus-server` 提供 Ubuntu 服务器上的安装、发版、备份脚本（systemd + Nginx + certbot + SQLite）。

**Architecture:** 服务器端脚本套件，放在 `ficus-server/deploy/`。`setup.sh` 一次性建好运行环境（用户/目录/systemd/Nginx/证书），`deploy.sh` 负责每次发版的 pull→build→热替换→探活→自动回滚，`backup.sh` 负责 SQLite 在线备份与滚动清理。应用代码零改动。

**Tech Stack:** Bash（`set -euo pipefail`）、systemd、Nginx、certbot、sqlite3、better-sqlite3、Node 20 LTS。

**Spec:** [docs/superpowers/specs/2026-06-26-ficus-server-deploy-design.md](../specs/2026-06-26-ficus-server-deploy-design.md)

---

## 关于「测试」的说明

Shell 部署脚本不适用经典单元测试框架。本计划采用务实等价物：

- **静态检查**：每个 `.sh` 跑 `shellcheck` 与 `bash -n`。
- **集成验证**：用 `mktemp -d` 造临时环境、跑脚本、断言产物（backup.sh 的滚动清理、deploy.sh 的 dist 切换/回滚分支均这样验证）。
- **配置校验**：`ficus.service` 用 `systemd-analyze verify`；`ficus.nginx.conf` 用 `nginx -t`。
- **端到端**：setup.sh 的端到端验证对应 spec 验收标准 1（真实 Ubuntu 服务器），不在本计划单步内做。

**验证环境：** 这些命令在 Linux 下运行。作者开发机为 Windows，请在 **WSL 或目标服务器**上执行验证步骤（`sudo apt install shellcheck` 安装静态检查器）。

## 文件结构

全部新增，位于 `ficus-server/deploy/`（`ficus-server/.gitignore` 为新建根级忽略文件）：

| 文件 | 责任 |
|---|---|
| `deploy/.env.example` | 环境变量模板（WX 凭据 / TOKEN_SECRET / DB_PATH） |
| `deploy/ficus.service` | systemd unit（路径写死，无需渲染） |
| `deploy/ficus.nginx.conf` | Nginx 反代站点配置 |
| `deploy/backup.sh` | SQLite `.backup` 在线备份 + 滚动保留 |
| `deploy/deploy.sh` | 发版：pull/ci/build/swap/restart/probe/回滚 |
| `deploy/setup.sh` | 首次安装编排（装依赖/建用户/clone/build/装 unit/装 nginx/签证书） |
| `deploy/README.md` | 运维手册（安装、发版、回滚、备份、排障） |
| `ficus-server/.gitignore` | 忽略 `deploy/.env`、`data/`、`dist/`、`node_modules/` |

---

## Task 1: 配置模板与 .gitignore

**Files:**
- Create: `ficus-server/.gitignore`
- Create: `ficus-server/deploy/.env.example`
- Create: `ficus-server/deploy/ficus.service`
- Create: `ficus-server/deploy/ficus.nginx.conf`

- [ ] **Step 1: 创建 `.gitignore`**

`ficus-server/.gitignore`：

```gitignore
node_modules/
dist/
data/
deploy/.env
*.log
```

- [ ] **Step 2: 创建 `.env.example`**

`ficus-server/deploy/.env.example`：

```bash
# 微信小程序凭据（生产必填）
WX_APPID=your-wx-appid
WX_SECRET=your-wx-secret

# HMAC token 签名密钥（生产必填；建议用 openssl rand -hex 32 生成）
TOKEN_SECRET=change-me-to-a-long-random-string

# 数据库文件路径（相对 WorkingDirectory=/opt/ficus-server）
DB_PATH=data/ficus.db

# 运行模式：生产必须为 production
NODE_ENV=production
PORT=3000
```

- [ ] **Step 3: 创建 systemd unit**

`ficus-server/deploy/ficus.service`（路径写死，setup.sh 直接拷贝，不渲染）：

```ini
[Unit]
Description=ficus-server (今日吃啥 backend)
After=network.target

[Service]
Type=simple
User=ficus
Group=ficus
WorkingDirectory=/opt/ficus-server
EnvironmentFile=/opt/ficus-server/deploy/.env
ExecStart=/usr/bin/node /opt/ficus-server/dist/index.js
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/opt/ficus-server/data

[Install]
WantedBy=multi-user.target
```

- [ ] **Step 4: 创建 Nginx 站点配置**

`ficus-server/deploy/ficus.nginx.conf`（certbot 之后会自动补 443 块与跳转）：

```nginx
server {
    listen 80;
    server_name _;

    client_max_body_size 1m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_http_version 1.1;
    }
}
```

- [ ] **Step 5: 校验配置**

Run（在装有 nginx 与 systemd 的 Linux 环境）:
```bash
cd ficus-server
systemd-analyze verify deploy/ficus.service && echo OK
# nginx -t 需要把文件放到 sites-available 或用 include 测试；此处仅语法目检，setup.sh 安装后会 nginx -t
```
Expected: `OK`（systemd-analyze 可能因本机无 /opt 路径告警，无 syntax error 即通过）

- [ ] **Step 6: Commit**

```bash
git add ficus-server/.gitignore ficus-server/deploy/.env.example ficus-server/deploy/ficus.service ficus-server/deploy/ficus.nginx.conf
git commit -m "feat(deploy): 部署配置模板 (.gitignore/.env.example/systemd/nginx)"
```

---

## Task 2: backup.sh（SQLite 在线备份 + 滚动保留）

**Files:**
- Create: `ficus-server/deploy/backup.sh`

- [ ] **Step 1: 写 backup.sh**

`ficus-server/deploy/backup.sh`：

```bash
#!/usr/bin/env bash
set -euo pipefail

DB_PATH="${DB_PATH:-/opt/ficus-server/data/ficus.db}"
BACKUP_DIR="${BACKUP_DIR:-/opt/ficus-server/data/backups}"
RETAIN_DAYS="${RETAIN_DAYS:-14}"

mkdir -p "$BACKUP_DIR"

stamp="$(date +%Y%m%d-%H%M%S)"
out="$BACKUP_DIR/ficus-$stamp.db"

# sqlite3 .backup 做在线一致性导出，避免拷到 WAL 写一半的状态
sqlite3 "$DB_PATH" ".backup '$out'"

gzip -f "$out"

# 滚动清理：删除超过 RETAIN_DAYS 天的备份
find "$BACKUP_DIR" -name 'ficus-*.db.gz' -mtime "+$RETAIN_DAYS" -delete

echo "backup ok: $out.gz"
```

- [ ] **Step 2: 赋可执行权限 + 静态检查**

Run:
```bash
cd ficus-server
chmod +x deploy/backup.sh
bash -n deploy/backup.sh && echo SYNTAX_OK
shellcheck deploy/backup.sh
```
Expected: `SYNTAX_OK`，shellcheck 无输出（0 退出）

- [ ] **Step 3: 集成验证 — 备份产出可打开**

Run（Linux/WSL，需 sqlite3）:
```bash
TMP=$(mktemp -d)
mkdir -p "$TMP/data"
sqlite3 "$TMP/data/ficus.db" "CREATE TABLE t(x); INSERT INTO t VALUES(1);"
DB_PATH="$TMP/data/ficus.db" BACKUP_DIR="$TMP/data/backups" ./deploy/backup.sh
# 断言：backups 下恰好一个 .db.gz，且解压后含表 t
ls "$TMP/data/backups"/*.db.gz | wc -l   # 期望 1
gunzip -c "$TMP/data/backups"/*.db.gz | sqlite3 ":memory:" "SELECT count(*) FROM t;"  # 期望 1
rm -rf "$TMP"
```
Expected: 两处计数均为 `1`

- [ ] **Step 4: 集成验证 — 滚动清理只留近 N 天**

Run:
```bash
TMP=$(mktemp -d); mkdir -p "$TMP/backups"
# 造 3 个 20 天前的备份 + 1 个今天的
touch -d "20 days ago" "$TMP/backups/ficus-old-1.db.gz" "$TMP/backups/ficus-old-2.db.gz"
touch "$TMP/backups/ficus-fresh.db.gz"
DB_PATH=/dev/null BACKUP_DIR="$TMP/backups" RETAIN_DAYS=14 bash -c '
  set -euo pipefail
  find "$0" -name "ficus-*.db.gz" -mtime "+${RETAIN_DAYS:-14}" -delete
' "$TMP/backups"
# 断言：只剩 fresh
ls "$TMP/backups"   # 期望仅 ficus-fresh.db.gz
rm -rf "$TMP"
```
Expected: 目录下只剩 `ficus-fresh.db.gz`（注：此处内联复现清理逻辑以隔离 `sqlite3 .backup` 对 `/dev/null` 的失败；backup.sh 内的真实清理行为与此一致）

- [ ] **Step 5: Commit**

```bash
git add ficus-server/deploy/backup.sh
git commit -m "feat(deploy): SQLite 在线备份脚本 backup.sh"
```

---

## Task 3: deploy.sh（发版 + 探活 + 自动回滚）

**Files:**
- Create: `ficus-server/deploy/deploy.sh`

设计要点：把 `swap_dist` / `rollback_dist` / `probe` / `restart_service` 写成可 source 的函数；末尾用 `BASH_SOURCE` guard，使脚本被 `source` 时不自动执行 `main`，便于单测。

- [ ] **Step 1: 写 deploy.sh**

`ficus-server/deploy/deploy.sh`：

```bash
#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/ficus-server}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-15}"
SERVICE="${SERVICE:-ficus}"

# 可被测试脚本 source 后覆盖
restart_service() { sudo systemctl restart "$SERVICE"; }

probe() {
  local elapsed=0
  while [ "$elapsed" -lt "$HEALTH_TIMEOUT" ]; do
    if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then return 0; fi
    sleep 1
    elapsed=$((elapsed + 1))
  done
  return 1
}

# 把 $1 切为 dist，旧 dist 挪到 dist.prev。cwd 应在 APP_DIR
swap_dist() {
  local new="$1"
  rm -rf dist.prev
  [ -d dist ] && mv dist dist.prev
  mv "$new" dist
}

# 回滚：dist.prev 恢复为 dist；失败产物另存 dist.failed.<ts>
rollback_dist() {
  local failed="dist.failed.$(date +%s)"
  [ -d dist ] && mv dist "$failed"
  if [ -d dist.prev ]; then
    mv dist.prev dist
    return 0
  fi
  return 1
}

main() {
  cd "$APP_DIR"

  BEFORE="$(git rev-parse --short HEAD)"
  BRANCH="$(git rev-parse --abbrev-ref HEAD)"
  echo "==> fetching origin ($BRANCH, was $BEFORE)"
  git fetch origin
  git reset --hard "origin/$BRANCH"

  # package-lock 变化则重装；首次部署 HEAD@{1} 不存在时也重装（无害）
  if ! git diff --quiet HEAD@{1} -- package-lock.json 2>/dev/null; then
    echo "==> package-lock changed, running npm ci"
    npm ci
  fi

  echo "==> building"
  rm -rf dist.new
  npm run build
  mv dist dist.new

  echo "==> swapping dist"
  swap_dist dist.new

  echo "==> restarting $SERVICE"
  restart_service

  echo "==> probing $HEALTH_URL (up to ${HEALTH_TIMEOUT}s)"
  if ! probe; then
    echo "!! health check failed; rolling back" >&2
    if rollback_dist; then
      restart_service
      echo "!! rolled back to dist.prev; service restarted" >&2
    else
      echo "!! no dist.prev to roll back to; service left in failed state" >&2
    fi
    journalctl -u "$SERVICE" -n 50 --no-pager >&2 || true
    exit 1
  fi

  AFTER="$(git rev-parse --short HEAD)"
  echo "==> deployed $BEFORE -> $AFTER (prev kept at dist.prev)"
  echo "==> logs: journalctl -u $SERVICE -f"
}

# 仅直接执行时跑 main；被 source 时不跑（便于单测函数）
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
```

- [ ] **Step 2: 赋可执行权限 + 静态检查**

Run:
```bash
cd ficus-server
chmod +x deploy/deploy.sh
bash -n deploy/deploy.sh && echo SYNTAX_OK
shellcheck deploy/deploy.sh
```
Expected: `SYNTAX_OK`，shellcheck 0 退出

- [ ] **Step 3: 单测 swap_dist（成功路径）**

Run（Linux/WSL）:
```bash
TMP=$(mktemp -d); cd "$TMP"
source /e/code/ficus/ficus-server/deploy/deploy.sh
mkdir dist.new && echo NEW > dist.new/x
mkdir dist && echo OLD > dist/y
swap_dist dist.new
# 断言：dist 含 NEW；dist.prev 含 OLD
test "$(cat dist/x)" = NEW && echo SWAP_NEW_OK
test "$(cat dist.prev/y)" = OLD && echo SWAP_PREV_OK
cd /; rm -rf "$TMP"
```
Expected: `SWAP_NEW_OK` 与 `SWAP_PREV_OK`（路径按实际仓库调整）

- [ ] **Step 4: 单测 rollback_dist（回滚路径）**

Run:
```bash
TMP=$(mktemp -d); cd "$TMP"
source /e/code/ficus/ficus-server/deploy/deploy.sh
mkdir dist && echo BAD > dist/x        # 当前坏版本
mkdir dist.prev && echo GOOD > dist.prev/y
rollback_dist
# 断言：dist 恢复成 GOOD；坏的挪到 dist.failed.*
test "$(cat dist/y)" = GOOD && echo ROLLBACK_OK
ls -d dist.failed.* >/dev/null && echo FAILED_ARCHIVED_OK
cd /; rm -rf "$TMP"
```
Expected: `ROLLBACK_OK` 与 `FAILED_ARCHIVED_OK`

- [ ] **Step 5: 集成验证 — 探活失败触发回滚（端到端，可选）**

在 staging 服务器上：把 `dist/index.js` 注入语法错误 → `./deploy.sh` → 期望脚本输出 `rolling back`、退出码非 0、`dist` 恢复为上一可用版本、`/api/health` 仍 200。对应 spec 验收标准 2。

- [ ] **Step 6: Commit**

```bash
git add ficus-server/deploy/deploy.sh
git commit -m "feat(deploy): 发版脚本 deploy.sh (含探活与自动回滚)"
```

---

## Task 4: setup.sh（首次安装编排）

**Files:**
- Create: `ficus-server/deploy/setup.sh`

幂等设计：可重复跑；`.env` 已存在则不覆盖；仓库已 clone 则不重 clone；构建与启动在 `.env` 三项 secrets 齐备后才执行。

- [ ] **Step 1: 写 setup.sh**

`ficus-server/deploy/setup.sh`：

```bash
#!/usr/bin/env bash
set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "ERROR: run as root (sudo ./setup.sh <repo-url>)"; exit 1; }

REPO_URL="${1:-}"
APP_DIR=/opt/ficus-server
DEPLOY_DIR="$APP_DIR/deploy"
SERVICE=ficus
RUN_USER=ficus
NODE_MAJOR=20

echo "==> installing system packages"
apt-get update -y
apt-get install -y curl ca-certificates gnupg git sqlite3 nginx ufw

if ! command -v node >/dev/null 2>&1; then
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y nodejs
fi
apt-get install -y certbot python3-certbot-nginx

echo "==> creating user $RUN_USER"
if ! id "$RUN_USER" >/dev/null 2>&1; then
  useradd --system --create-home --home-dir "$APP_DIR" --shell /usr/sbin/nologin "$RUN_USER"
fi

echo "==> provisioning $APP_DIR"
if [ ! -d "$APP_DIR/.git" ]; then
  [ -n "$REPO_URL" ] || { echo "ERROR: pass repo URL: ./setup.sh <git-url> (or pre-clone $APP_DIR)"; exit 1; }
  git clone "$REPO_URL" "$APP_DIR"
fi
mkdir -p "$APP_DIR/data"
chown -R "$RUN_USER:$RUN_USER" "$APP_DIR"

echo "==> .env"
if [ ! -f "$DEPLOY_DIR/.env" ]; then
  if [ -f "$DEPLOY_DIR/.env.example" ]; then
    cp "$DEPLOY_DIR/.env.example" "$DEPLOY_DIR/.env"
    chmod 600 "$DEPLOY_DIR/.env"
    chown "$RUN_USER:$RUN_USER" "$DEPLOY_DIR/.env"
    echo "WARN: created $DEPLOY_DIR/.env from example. Edit real secrets, then re-run setup."
  fi
fi

# 判定 secrets 是否齐备
secrets_ready=false
if [ -f "$DEPLOY_DIR/.env" ] \
   && grep -q '^WX_APPID=.' "$DEPLOY_DIR/.env" \
   && grep -q '^WX_SECRET=.' "$DEPLOY_DIR/.env" \
   && grep -q '^TOKEN_SECRET=.' "$DEPLOY_DIR/.env"; then
  secrets_ready=true
fi

if [ "$secrets_ready" = true ]; then
  echo "==> npm ci + build (as $RUN_USER)"
  sudo -u "$RUN_USER" -H bash -lc "cd '$APP_DIR' && npm ci && npm run build"
else
  echo "==> skip build (fill $DEPLOY_DIR/.env first)"
fi

echo "==> install systemd unit"
cp "$DEPLOY_DIR/ficus.service" /etc/systemd/system/ficus.service
systemctl daemon-reload
systemctl enable "$SERVICE" >/dev/null
if [ "$secrets_ready" = true ]; then
  systemctl restart "$SERVICE"
  sleep 1
  systemctl --no-pager status "$SERVICE" || true
fi

echo "==> install nginx site"
cp "$DEPLOY_DIR/ficus.nginx.conf" /etc/nginx/sites-available/ficus
ln -sf /etc/nginx/sites-available/ficus /etc/nginx/sites-enabled/ficus
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx
systemctl enable nginx >/dev/null

echo "==> firewall"
ufw allow OpenSSH || true
ufw allow 'Nginx Full' || true
ufw --force enable || true

echo "==> certbot (interactive)"
read -r -p "Domain pointing to this server (empty to skip HTTPS): " DOMAIN
if [ -n "$DOMAIN" ]; then
  read -r -p "Email for Let's Encrypt: " EMAIL
  certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect
else
  echo "INFO: skip certbot. Run later: certbot --nginx -d <domain>"
fi

echo "==> backup cron hint (run as $RUN_USER):"
echo "    sudo -u $RUN_USER crontab -e  ->  0 3 * * * $DEPLOY_DIR/backup.sh"

echo "==> DONE"
echo "    health: curl http://127.0.0.1/api/health"
echo "    logs:   journalctl -u $SERVICE -f"
```

- [ ] **Step 2: 赋可执行权限 + 静态检查**

Run:
```bash
cd ficus-server
chmod +x deploy/setup.sh
bash -n deploy/setup.sh && echo SYNTAX_OK
shellcheck deploy/setup.sh
```
Expected: `SYNTAX_OK`，shellcheck 0 退出（`read` 在非交互环境可能有 SC2162 提示，可接受或加 `# shellcheck disable=SC2162`）

- [ ] **Step 3: 端到端验证（对应 spec 验收标准 1）**

在全新 Ubuntu 22.04/24.04 服务器：root 跑 `sudo ./deploy/setup.sh <repo-url>`，填齐 `.env` 后重跑，`curl https://<域名>/api/health` 返回 `{"ok":true}`，`systemctl status ficus` 为 active。本步骤在真实服务器执行，不在开发机做。

- [ ] **Step 4: Commit**

```bash
git add ficus-server/deploy/setup.sh
git commit -m "feat(deploy): 首次安装脚本 setup.sh (systemd+nginx+certbot 编排)"
```

---

## Task 5: deploy/README.md 运维手册

**Files:**
- Create: `ficus-server/deploy/README.md`

- [ ] **Step 1: 写运维手册**

`ficus-server/deploy/README.md`（外层四反引号围栏，以容纳内层代码块）：

````markdown
# ficus-server 部署运维手册

## 前置条件
- Ubuntu 22.04 / 24.04，root 权限
- 已备案域名，A 记录指向服务器（签发 HTTPS 需要）
- 仓库的 git URL

## 首次安装
```bash
# 在服务器上（仓库可先 clone 到任意位置，进入 deploy 目录）
sudo ./deploy/setup.sh https://github.com/<org>/<repo>.git
# 按提示编辑 deploy/.env 填入真实 WX_APPID / WX_SECRET / TOKEN_SECRET
sudo ./deploy/setup.sh https://github.com/<org>/<repo>.git   # 二次跑：构建+启动+签证书
```

## 日常发版
```bash
ssh <user>@<server>
cd /opt/ficus-server && ./deploy/deploy.sh
```
探活失败会自动回滚到 `dist.prev`，退出码非 0。

## 手动回滚到上一版
```bash
cd /opt/ficus-server
mv dist "dist.failed.$(date +%s)"
mv dist.prev dist
sudo systemctl restart ficus
curl http://127.0.0.1:3000/api/health
```

## 备份
`backup.sh` 用 `sqlite3 .backup` 在线导出到 `data/backups/`，滚动保留 14 天。
```bash
sudo -u ficus crontab -e
# 写入：  0 3 * * * /opt/ficus-server/deploy/backup.sh
```

## 排障
- 服务日志：`journalctl -u ficus -f`
- 服务状态：`systemctl status ficus`
- 探活：`curl http://127.0.0.1:3000/api/health`
- Nginx 日志：`/var/log/nginx/error.log`
- 证书续期：`certbot renew --dry-run`（系统已带 certbot systemd timer 自动续）
- 数据库查看：`sqlite3 /opt/ficus-server/data/ficus.db`
````

- [ ] **Step 2: 校验**

Run:
```bash
test -f ficus-server/deploy/README.md && echo EXISTS
grep -q "日常发版" ficus-server/deploy/README.md && echo HAS_SECTIONS
```
Expected: `EXISTS` 与 `HAS_SECTIONS`

- [ ] **Step 3: Commit**

```bash
git add ficus-server/deploy/README.md
git commit -m "docs(deploy): 部署运维手册"
```

---

## Self-Review（计划与 spec 对齐检查）

**1. Spec coverage（对照 spec 章节 → 任务）**

| Spec 章节 | 覆盖任务 |
|---|---|
| §3 文件清单（6 文件 + .gitignore） | Task 1（配置+.gitignore）/ Task 2（backup）/ Task 3（deploy）/ Task 4（setup）/ Task 5（README） |
| §4 运行模型（ficus 用户、/opt、journald、127.0.0.1:3000） | Task 4 setup.sh + Task 1 ficus.service |
| §5 setup.sh 流程 12 步 | Task 4 Step 1（装依赖/建用户/clone/.env/构建/unit/nginx/firewall/certbot/cron 提示/完成） |
| §6 deploy.sh 流程 11 步 | Task 3 Step 1（BEFORE/fetch/reset/ci/build/swap/restart/probe/回滚/AFTER） |
| §7 backup.sh + 14 天滚动 | Task 2 |
| §8 安全（非 root、600 .env、nologin、仅 127.0.0.1） | Task 1 .env.example + Task 4 chmod 600 / nologin + Nginx 收口 |
| §10 验收标准 1（全新机 setup → health 200） | Task 4 Step 3 |
| §10 验收标准 2（deploy 回滚） | Task 3 Step 5 |
| §10 验收标准 3（backup 产出可打开） | Task 2 Step 3 |
| §10 验收标准 4（开机自启） | Task 4 `systemctl enable ficus` |

无遗漏章节。

**2. Placeholder scan**：无 TBD / TODO / "implement later"。所有代码块含完整代码。`<org>/<repo>` / `<user>@<server>` 为运维手册中需使用者替换的占位，属文档正常写法，已在文中以 `<>` 标注。

**3. Type consistency**：`swap_dist` / `rollback_dist` / `restart_service` / `probe` 在 Task 3 定义与单测引用一致；环境变量 `APP_DIR` / `DB_PATH` / `BACKUP_DIR` / `SERVICE` / `HEALTH_URL` 跨脚本命名一致；目录 `/opt/ficus-server`、用户 `ficus`、端口 `3000` 全计划统一。

**4. 范围**：单一子系统（部署脚本），无需拆分。

---

## Execution Handoff

计划已写完并落盘。执行方式二选一：

1. **Subagent-Driven（推荐）** — 每个 Task 派一个全新子代理执行，任务间审查，迭代快。
2. **Inline Execution** — 在当前会话按 executing-plans 批量执行，带检查点。

选哪种？

