#!/usr/bin/env bash
# Rednote Studio 一键部署脚本（Linux / macOS）
# 用法：PORT=8787 ./deploy.sh
set -euo pipefail

PORT="${PORT:-8787}"
cd "$(dirname "$0")"

echo "==> 检查 Node.js"
command -v node >/dev/null 2>&1 || { echo "未找到 node，请先安装 Node.js 20+"; exit 1; }
node --version

echo "==> 安装依赖"
npm install --no-audit --no-fund

echo "==> 构建（前端 + 后端单文件）"
npm run build

echo "==> 启动服务 http://localhost:${PORT}"
REDNOTE_PORT="${PORT}" \
REDNOTE_DB_PATH="$(pwd)/data/rednote.db" \
exec node dist-server/server.js
