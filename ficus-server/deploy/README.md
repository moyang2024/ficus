# ficus-server 部署运维手册

Ubuntu 服务器上的安装、发版、备份说明。脚本位于本目录（`ficus-server/deploy/`）。

## 前置条件

- Ubuntu 22.04 / 24.04，root 权限
- 已备案域名，A 记录指向服务器（签发 HTTPS 需要）
- 仓库的 git URL

## 首次安装

```bash
# 在服务器上，仓库先 clone 到任意位置，进入 deploy 目录
sudo ./setup.sh https://github.com/<org>/<repo>.git
# 按提示编辑 deploy/.env 填入真实 WX_APPID / WX_SECRET / TOKEN_SECRET
sudo ./setup.sh https://github.com/<org>/<repo>.git   # 二次跑：构建 + 启动 + 签证书
```

`setup.sh` 会完成：装 Node 20/Nginx/certbot/sqlite3 → 建 `ficus` 用户 → clone 仓库 → 配 `.env` → 构建 → 装 systemd unit → 写 sudoers（让 `ficus` 免密 `systemctl restart ficus`）→ 装 Nginx 站点 → 配防火墙 → 签 HTTPS 证书。幂等，可重跑。

## 日常发版

以 `ficus` 身份运行（`ficus` 已被 setup.sh 配好 sudoers 免密重启服务；它本身是 nologin，用 `sudo -u` 切身份即可，无需登录 shell）：

```bash
ssh <admin>@<server>
sudo -u ficus /opt/ficus-server/deploy/deploy.sh
```

`deploy.sh` 流程：拉代码 → 构建 → 热替换 `dist` → 重启 → 探活 `/api/health`。**探活失败会自动回滚到 `dist.prev`**，退出码非 0。

## 手动回滚到上一版

```bash
cd /opt/ficus-server
mv dist "dist.failed.$(date +%s)"
mv dist.prev dist
sudo systemctl restart ficus
curl http://127.0.0.1:3000/api/health
```

## 备份

`backup.sh` 用 `sqlite3 .backup` 在线导出到 `data/backups/`，滚动保留 14 天（WAL 安全，不会拷到写一半的状态）。

```bash
# 装定时任务（以 ficus 用户身份）
sudo -u ficus crontab -e
# 写入：  0 3 * * * /opt/ficus-server/deploy/backup.sh
```

## 从备份恢复

```bash
sudo systemctl stop ficus
cd /opt/ficus-server
cp data/ficus.db "data/ficus.db.broken.$(date +%s)"   # 先留一份当前的，便于事后排查
gunzip -c data/backups/ficus-<时间戳>.db.gz > data/ficus.db
chown ficus:ficus data/ficus.db
sudo systemctl start ficus
curl http://127.0.0.1:3000/api/health
```

## 排障

- 服务日志：`journalctl -u ficus -f`
- 服务状态：`systemctl status ficus`
- 探活：`curl http://127.0.0.1:3000/api/health`
- Nginx 日志：`/var/log/nginx/error.log`
- 证书续期：`certbot renew --dry-run`（系统已带 certbot 的 systemd timer 自动续）
- 数据库查看：`sqlite3 /opt/ficus-server/data/ficus.db`

## 关键路径

| 路径 | 说明 |
|---|---|
| `/opt/ficus-server` | 代码仓库（git） |
| `/opt/ficus-server/data/ficus.db` | SQLite 数据文件（持久化、备份目标） |
| `/opt/ficus-server/deploy/.env` | 微信凭据 / TOKEN_SECRET（chmod 600，不入库） |
| `/opt/ficus-server/dist` | 当前运行的构建产物 |
| `/opt/ficus-server/dist.prev` | 上一版产物（自动回滚源） |
