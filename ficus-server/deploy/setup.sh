#!/usr/bin/env bash
# ficus-server 首次安装脚本（Ubuntu 22.04/24.04，root 执行，幂等可重跑）
# 用法：sudo ./setup.sh <git-url>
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
  # --home-dir 记录 home 为 APP_DIR（不创建目录，由 git clone 建）；npm 依赖 HOME 可写
  useradd --system --home-dir "$APP_DIR" --shell /usr/sbin/nologin "$RUN_USER"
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

# 判定 secrets 是否齐备：值非空 且 非占位符
secrets_ready=false
if [ -f "$DEPLOY_DIR/.env" ] \
   && grep -q '^WX_APPID=.' "$DEPLOY_DIR/.env" \
   && grep -q '^WX_SECRET=.' "$DEPLOY_DIR/.env" \
   && grep -q '^TOKEN_SECRET=.' "$DEPLOY_DIR/.env"; then
  if grep -qE '^WX_APPID=your-wx-appid$|^WX_SECRET=your-wx-secret$|^TOKEN_SECRET=change-me-to-a-long-random-string$' "$DEPLOY_DIR/.env"; then
    echo "WARN: $DEPLOY_DIR/.env 仍含占位符值，请填入真实凭据后重跑。"
  else
    secrets_ready=true
  fi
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

echo "==> sudoers: allow $RUN_USER to restart $SERVICE without password (for deploy.sh)"
cat > /etc/sudoers.d/ficus-deploy <<'SUDOERS'
ficus ALL=(root) NOPASSWD: /usr/bin/systemctl restart ficus
SUDOERS
chmod 440 /etc/sudoers.d/ficus-deploy
visudo -cf /etc/sudoers.d/ficus-deploy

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
  read -r -p "Email for Let's Encrypt (empty to skip for now): " EMAIL
  if [ -z "$EMAIL" ]; then
    echo "INFO: email empty, skip certbot. Run later: certbot --nginx -d $DOMAIN"
  else
    certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$EMAIL" --redirect
  fi
else
  echo "INFO: skip certbot. Run later: certbot --nginx -d <domain>"
fi

echo "==> backup cron hint (run as $RUN_USER):"
echo "    sudo -u $RUN_USER crontab -e  ->  0 3 * * * $DEPLOY_DIR/backup.sh"

echo "==> DONE"
echo "    health: curl http://127.0.0.1/api/health"
echo "    logs:   journalctl -u $SERVICE -f"
