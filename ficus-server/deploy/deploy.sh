#!/usr/bin/env bash
set -euo pipefail

# 前置依赖：ficus 用户需对 `systemctl restart ficus` 免密 sudo（见 setup.sh 的 sudoers 规则）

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
  if [ -d dist ]; then mv dist dist.prev; fi
  mv "$new" dist
}

# 回滚：dist.prev 恢复为 dist；失败产物另存 dist.failed.<ts>
rollback_dist() {
  local failed="dist.failed.$(date +%s)"
  if [ -d dist ]; then mv dist "$failed"; fi
  if [ -d dist.prev ]; then
    mv dist.prev dist
    return 0
  fi
  return 1
}

main() {
  cd "$APP_DIR"

  # 服务器上有本地改动则中止，避免 reset --hard 静默清掉临时热修
  if ! git diff --quiet || ! git diff --cached --quiet; then
    echo "!! aborting: server has local changes; reset --hard would discard them" >&2
    exit 1
  fi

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
  rm -rf dist dist.new   # 全新构建，避免 tsc 残留已删除源文件的产物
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
      echo "!! rolled back to dist.prev; service restarted (health NOT re-verified — check manually)" >&2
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
