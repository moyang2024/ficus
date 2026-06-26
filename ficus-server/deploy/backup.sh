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
