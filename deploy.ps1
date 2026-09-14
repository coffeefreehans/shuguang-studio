# Rednote Studio 一键部署脚本（Windows PowerShell）
# 用法：
#   .\deploy.ps1                # 前台运行，Ctrl+C 停止
#   .\deploy.ps1 -Detach        # 后台运行
#   .\deploy.ps1 -Port 9000     # 指定端口
param(
  [int]$Port = 8787,
  [switch]$Detach
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

Write-Host "==> 检查 Node.js" -ForegroundColor Cyan
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) { throw "未找到 node，请先安装 Node.js 20+" }
Write-Host "    Node $(node --version)"

Write-Host "==> 安装依赖" -ForegroundColor Cyan
npm install --no-audit --no-fund

Write-Host "==> 构建（前端 + 后端单文件）" -ForegroundColor Cyan
npm run build

if ($Detach) {
  $dataDir = Join-Path $root "data"
  New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
  $outLog = Join-Path $dataDir "server.log"
  $errLog = Join-Path $dataDir "server.err.log"
  $env:REDNOTE_PORT = "$Port"
  $env:REDNOTE_DB_PATH = Join-Path $dataDir "rednote.db"
  Start-Process -FilePath "node" -ArgumentList "dist-server/server.js" `
    -WorkingDirectory $root `
    -RedirectStandardOutput $outLog -RedirectStandardError $errLog `
    -WindowStyle Hidden
  Write-Host "==> 已在后台启动" -ForegroundColor Green
  Write-Host "    访问地址: http://localhost:$Port"
  Write-Host "    日志:     $outLog"
  Write-Host "    停止:     Get-Process node | Stop-Process  （或结束对应 PID）"
} else {
  Write-Host "==> 启动服务" -ForegroundColor Cyan
  Write-Host "    访问地址: http://localhost:$Port （按 Ctrl+C 停止）" -ForegroundColor Green
  $env:REDNOTE_PORT = "$Port"
  $env:REDNOTE_DB_PATH = Join-Path $root "data\rednote.db"
  node dist-server/server.js
}
