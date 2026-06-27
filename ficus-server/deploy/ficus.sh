#!/usr/bin/env bash
# ficus 后端一键部署脚本（单文件，Ubuntu 22.04/24.04）
# 覆盖全生命周期：install(一键首装) / deploy(发版+回滚) / backup(备份) / help
# 用法：sudo ./ficus.sh install <repo-url>  |  sudo -u ficus ./ficus.sh deploy|backup
set -euo pipefail

# ===== 常量 =====
MONO_DIR=/opt/ficus                # ficus monorepo clone 根
APP_DIR=/opt/ficus/ficus-server    # 后端应用目录
DEPLOY_DIR="$APP_DIR/deploy"
DATA_DIR="$APP_DIR/data"
DB_PATH="$DATA_DIR/ficus.db"
BACKUP_DIR="$DATA_DIR/backups"
SERVICE=ficus
RUN_USER=ficus
RUN_GROUP=ficus
NODE_MAJOR=20
HEALTH_URL="http://127.0.0.1:3000/api/health"
HEALTH_TIMEOUT=15
BACKUP_RETAIN_DAYS=14

# ===== 公共函数 =====
log()  { printf '\033[1;36m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!!\033[0m %s\n' "$*" >&2; }
die()  { warn "$*"; exit 1; }

# ===== install：一键首次部署 =====
cmd_install() {
  local repo_url="${1:-}"
  [ "$(id -u)" -eq 0 ] || die "install 需 root: sudo ./ficus.sh install <repo-url>"

  log "安装系统依赖"
  apt-get update -y
  apt-get install -y curl ca-certificates gnupg git sqlite3 nginx ufw
  if ! command -v node >/dev/null 2>&1; then
    curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
    apt-get install -y nodejs
  fi
  apt-get install -y certbot python3-certbot-nginx

  log "创建用户 $RUN_USER"
  if ! id "$RUN_USER" >/dev/null 2>&1; then
    useradd --system --home-dir "$MONO_DIR" --shell /usr/sbin/nologin "$RUN_USER"
  fi

  # 交互读取配置
  local domain email appid wx_secret token_secret
  # 仓库 URL 仅在尚未 clone 时需要（已预 clone 到 /opt/ficus 则跳过提问）
  if [ ! -d "$MONO_DIR/.git" ] && [ -z "$repo_url" ]; then
    read -r -p "ficus 仓库 URL: " repo_url
  fi
  read -r -p "域名(指向本机，留空跳过 HTTPS): " domain
  read -r -p "邮箱(Let's Encrypt，留空跳过): " email
  read -r -p "WX_APPID: " appid
  read -r -s -p "WX_SECRET(输入隐藏): " wx_secret; echo
  token_secret="$(openssl rand -hex 32 2>/dev/null || echo "change-me-$(date +%s)")"

  log "clone ficus 到 $MONO_DIR（已存在则跳过）"
  if [ ! -d "$MONO_DIR/.git" ]; then
    [ -n "$repo_url" ] || die "必须提供仓库 URL"
    git clone "$repo_url" "$MONO_DIR"
  fi
  mkdir -p "$DATA_DIR" "$BACKUP_DIR"
  chown -R "$RUN_USER:$RUN_GROUP" "$MONO_DIR"

  log "写 .env"
  cat > "$DEPLOY_DIR/.env" <<EOF
WX_APPID=$appid
WX_SECRET=$wx_secret
TOKEN_SECRET=$token_secret
DB_PATH=data/ficus.db
NODE_ENV=production
PORT=3000
EOF
  chmod 600 "$DEPLOY_DIR/.env"
  chown "$RUN_USER:$RUN_GROUP" "$DEPLOY_DIR/.env"

  local secrets_ready=false
  [ -n "$appid" ] && [ -n "$wx_secret" ] && secrets_ready=true

  if [ "$secrets_ready" = true ]; then
    log "npm ci + build (as $RUN_USER)"
    sudo -u "$RUN_USER" -H bash -lc "cd '$APP_DIR' && npm ci && npm run build"
  else
    warn "WX 凭据为空，跳过构建。填好 .env 后重跑: sudo ./ficus.sh install"
  fi

  log "装 systemd unit"
  cat > "/etc/systemd/system/${SERVICE}.service" <<EOF
[Unit]
Description=ficus-server (今日吃啥 backend)
After=network.target

[Service]
Type=simple
User=$RUN_USER
Group=$RUN_GROUP
WorkingDirectory=$APP_DIR
EnvironmentFile=$DEPLOY_DIR/.env
ExecStart=/usr/bin/node $APP_DIR/dist/index.js
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$DATA_DIR

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable "$SERVICE" >/dev/null
  if [ "$secrets_ready" = true ]; then
    systemctl restart "$SERVICE"
    sleep 1
    systemctl --no-pager status "$SERVICE" || true
  fi

  log "装 sudoers（$RUN_USER 免密 restart $SERVICE）"
  cat > /etc/sudoers.d/ficus-deploy <<EOF
$RUN_USER ALL=(root) NOPASSWD: /usr/bin/systemctl restart $SERVICE
EOF
  chmod 440 /etc/sudoers.d/ficus-deploy
  visudo -cf /etc/sudoers.d/ficus-deploy

  log "装 nginx site"
  cat > /etc/nginx/sites-available/ficus <<'EOF'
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
EOF
  ln -sf /etc/nginx/sites-available/ficus /etc/nginx/sites-enabled/ficus
  rm -f /etc/nginx/sites-enabled/default
  nginx -t
  systemctl reload nginx
  systemctl enable nginx >/dev/null

  log "防火墙"
  ufw allow OpenSSH || true
  ufw allow 'Nginx Full' || true
  ufw --force enable || true

  if [ -n "$domain" ] && [ -n "$email" ]; then
    log "签 HTTPS: $domain"
    certbot --nginx -d "$domain" --non-interactive --agree-tos -m "$email" --redirect
  else
    warn "跳过 certbot。之后: certbot --nginx -d <domain>"
  fi

  log "完成"
  echo "  health: curl $HEALTH_URL"
  echo "  logs:   journalctl -u $SERVICE -f"
  echo "  发版:   sudo -u $RUN_USER $DEPLOY_DIR/ficus.sh deploy"
  echo "  备份:   sudo -u $RUN_USER $DEPLOY_DIR/ficus.sh backup"
  if [ "$secrets_ready" = true ]; then
    curl -fsS "$HEALTH_URL" >/dev/null 2>&1 && echo "  ✅ /api/health 200" || warn "health 失败，查 journalctl -u $SERVICE"
  fi
}

# ===== deploy/rollback 共用 =====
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

# 把 $1 切为 dist，旧 dist 挪到 dist.prev（cwd 应在 APP_DIR）
swap_dist() {
  local new="$1"
  rm -rf dist.prev
  if [ -d dist ]; then mv dist dist.prev; fi
  mv "$new" dist
}

# 回滚：dist.prev 恢复为 dist；失败产物另存 dist.failed.<ts>
do_rollback() {
  local failed="dist.failed.$(date +%s)"
  if [ -d dist ]; then mv dist "$failed"; fi
  if [ -d dist.prev ]; then mv dist.prev dist; return 0; fi
  return 1
}

# ===== deploy：日常发版 + 自动回滚 =====
cmd_deploy() {
  cd "$APP_DIR"
  if ! git diff --quiet || ! git diff --cached --quiet; then
    die "服务器有本地改动，reset --hard 会丢弃它们；已中止"
  fi
  local before branch
  before="$(git rev-parse --short HEAD)"
  branch="$(git rev-parse --abbrev-ref HEAD)"
  log "fetch origin ($branch, was $before)"
  git fetch origin
  git reset --hard "origin/$branch"

  if ! git diff --quiet HEAD@{1} -- package-lock.json 2>/dev/null; then
    log "package-lock 变了，npm ci"
    npm ci
  fi

  log "构建"
  rm -rf dist dist.new
  npm run build
  mv dist dist.new

  log "切换 dist"
  swap_dist dist.new

  log "重启 $SERVICE"
  restart_service

  log "探活 $HEALTH_URL (最长 ${HEALTH_TIMEOUT}s)"
  if ! probe; then
    warn "探活失败，回滚"
    if do_rollback; then
      restart_service
      warn "已回滚到 dist.prev（健康未复查，手动确认）"
    else
      warn "无 dist.prev 可回滚"
    fi
    journalctl -u "$SERVICE" -n 50 --no-pager >&2 || true
    exit 1
  fi

  local after; after="$(git rev-parse --short HEAD)"
  log "部署完成 $before -> $after（上一版留 dist.prev）"
  echo "  日志: journalctl -u $SERVICE -f"
}

# ===== rollback：手动回滚到 dist.prev =====
cmd_rollback() {
  cd "$APP_DIR"
  [ -d dist.prev ] || die "没有 dist.prev，无法回滚"
  mv dist "dist.failed.$(date +%s)"
  mv dist.prev dist
  restart_service
  log "已回滚到 dist.prev 并重启；探活 $HEALTH_URL"
  curl -fsS "$HEALTH_URL" >/dev/null 2>&1 && echo "  ✅ /api/health 200" || warn "探活失败，查 journalctl -u $SERVICE"
}

# ===== backup：SQLite 在线备份 + 滚动清理 =====
cmd_backup() {
  mkdir -p "$BACKUP_DIR"
  local stamp out
  stamp="$(date +%Y%m%d-%H%M%S)"
  out="$BACKUP_DIR/ficus-$stamp.db"
  sqlite3 "$DB_PATH" ".backup '$out'"
  gzip -f "$out"
  find "$BACKUP_DIR" -name 'ficus-*.db.gz' -mtime "+$BACKUP_RETAIN_DAYS" -delete
  log "备份完成: $out.gz（保留 $BACKUP_RETAIN_DAYS 天）"
}

# ===== help：用法（取代 README）=====
cmd_help() {
  cat <<'EOF'
ficus 后端一键部署脚本

用法:
  sudo ./ficus.sh install [repo-url]    一键首次部署（装依赖/clone/配.env/构建/启动/签HTTPS）
  sudo -u ficus ./ficus.sh deploy       日常发版（pull/build/swap/探活/自动回滚）
  sudo -u ficus ./ficus.sh rollback     手动回滚到 dist.prev
  sudo -u ficus ./ficus.sh backup       SQLite 在线备份（14 天滚动）
  ./ficus.sh help                       本帮助

路径:
  仓库   /opt/ficus                        (monorepo)
  应用   /opt/ficus/ficus-server
  数据   /opt/ficus/ficus-server/data/ficus.db
  备份   /opt/ficus/ficus-server/data/backups/
  .env   /opt/ficus/ficus-server/deploy/.env  (chmod 600)

排障:
  日志  journalctl -u ficus -f
  探活  curl http://127.0.0.1:3000/api/health
  状态  systemctl status ficus

从备份恢复:
  sudo systemctl stop ficus
  cd /opt/ficus/ficus-server
  cp data/ficus.db "data/ficus.db.broken.$(date +%s)"
  gunzip -c data/backups/ficus-<时间戳>.db.gz > data/ficus.db
  chown ficus:ficus data/ficus.db
  sudo systemctl start ficus
EOF
}

# ===== 子命令分派（仅直接执行时；source 时跳过，便于单测函数）=====
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  case "${1:-help}" in
    install)  shift; cmd_install "$@" ;;
    deploy)   cmd_deploy ;;
    rollback) cmd_rollback ;;
    backup)   cmd_backup ;;
    help|*)   cmd_help ;;
  esac
fi
