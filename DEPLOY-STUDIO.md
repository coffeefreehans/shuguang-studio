# 薯光 Rednote Studio — 生产部署备忘

- 地址：https://sg.followaigc.com（C 端 cloud 模式：注册/订阅/Stripe 支付全链路；原旧域名自动 301 重定向）
- 部署：`/opt/rednote`（docker compose，容器 `rednote-app-1`，chromium+xvfb，数据卷 `rednote-data:/data`）
- nginx：专属 vhost `sg.followaigc.com.conf`（无主站 OIDC 拦截，应用自有账号体系）
- 证书：letsencrypt `sg.followaigc.com`
- `RESEND_API_KEY` / `MAIL_FROM`：`support@followaigc.com` 发信（注册/找回密码验证码）

## 密钥与环境（`/opt/rednote/.env`，`chmod 600`，严禁写入仓库）

- `VITE_DEPLOYMENT_MODE=cloud`（构建期参数，改后需 `--build` 重建）
- `APP_ORIGIN=https://sg.followaigc.com`
- `ADMIN_PASSWORD=<在服务器 .env 中设置强密码并定期轮换>`
- `STRIPE_SECRET_KEY=<sk_live_... 从服务器 .env 注入>`
- `STRIPE_WEBHOOK_SECRET=<whsec_... 可选，建议配置以支持 /api/billing/stripe/webhook 异步兜底>`
- `RESEND_API_KEY=<从服务器 .env 注入>`

## 支付（Stripe Checkout 正式接入）

- 模式：Stripe Checkout 托管收银台（REST 直连，无 SDK）
  1. 回跳核验：支付成功回跳 `?stripe_success=1&session_id=...` 后，服务端调用 Stripe `/v1/checkout/sessions/{id}` 校验 `payment_status=paid`、币种与金额后履约（幂等）。
  2. Webhook 兜底：可选配置 `STRIPE_WEBHOOK_SECRET`，在 Stripe Dashboard 指向 `https://sg.followaigc.com/api/billing/stripe/webhook`（监听 `checkout.session.completed`），防止用户支付后未等待回跳直接关闭页面导致漏单。
- 定价（`src/domain/billing.ts`）：页面参考价 ¥39/月 · ¥99/季 · ¥299/年；Stripe USD 结算价 月付 `$5.90` / 季付 `$14.90` / 年付 `$44.90`

## 运维

```bash
cd /opt/rednote
docker compose ps && docker logs -f rednote-app-1
docker compose up -d --build        # 改代码/改 .env 构建参数后重建
docker compose restart              # 仅重启（数据在卷 rednote-data，安全）
```

注意：构建前若服务器磁盘偏满，先执行 `docker builder prune -af` 腾出空间。
