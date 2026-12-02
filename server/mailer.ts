import * as tls from "node:tls";
import * as net from "node:net";

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
}

export interface MailSendResult {
  ok: boolean;
  provider: "resend" | "cloud-mail" | "smtp" | "dev-mock";
  messageId?: string;
  devCode?: string;
  error?: string;
}

/** 默认发件邮箱地址 */
export const DEFAULT_SENDER = "薯光 Rednote Studio <support@followaigc.com>";

export type VerificationMailType = "reset" | "register";

/**
 * 构造富有品牌感的 HTML 验证码邮件内容
 */
export function buildVerificationEmailHtml(
  code: string,
  recipientEmail: string,
  type: VerificationMailType = "reset",
): string {
  const isRegister = type === "register";
  const pageTitle = isRegister
    ? "注册验证码 - 薯光 Rednote Studio"
    : "找回密码验证码 - 薯光 Rednote Studio";
  const heading = isRegister ? "注册账号邮箱验证" : "重置密码身份验证";
  const description = isRegister
    ? `您好，邮箱 <strong style="color: #0f172a;">${recipientEmail}</strong> 正在申请注册薯光账号。请在注册窗口中输入下方 6 位数字验证码以完成验证：`
    : `您好，账号 <strong style="color: #0f172a;">${recipientEmail}</strong> 正在申请找回登录密码。请在验证窗口中输入下方 6 位数字验证码：`;
  const ignoreTip = isRegister
    ? "2. 若非您本人操作，可能有人误输入了您的邮箱，您可以安全忽略此邮件，不会创建任何账号。"
    : "2. 若非您本人操作，可能有人误输入了您的邮箱，您可以安全忽略此邮件，当前密码不会发生变更。";

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${pageTitle}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f6f7fb; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #1e293b;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f6f7fb; padding: 40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 540px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.06); border: 1px solid #e2e8f0;">
          <!-- 顶部品牌红条 -->
          <tr>
            <td style="height: 6px; background: linear-gradient(90deg, #ff2442, #ff5b73);"></td>
          </tr>
          <!-- 头部 Logo 与标题 -->
          <tr>
            <td style="padding: 36px 40px 20px;">
              <table border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="width: 42px; height: 42px; background: linear-gradient(135deg, #ff2442, #e0122e); border-radius: 10px; text-align: center; vertical-align: middle; color: #ffffff; font-size: 22px; font-weight: 800;">
                    薯
                  </td>
                  <td style="padding-left: 14px;">
                    <div style="font-size: 18px; font-weight: 700; color: #0f172a; line-height: 1.2;">薯光 · Rednote Studio</div>
                    <div style="font-size: 12px; color: #64748b; margin-top: 2px;">小红书 AI 内容运营台 · 账号安全中心</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- 主体内容 -->
          <tr>
            <td style="padding: 10px 40px 30px;">
              <h2 style="font-size: 20px; font-weight: 700; color: #0f172a; margin: 0 0 12px;">${heading}</h2>
              <p style="font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 24px;">
                ${description}
              </p>
              <!-- 验证码大卡片 -->
              <div style="background-color: #fff1f2; border: 1px dashed #fecdd3; border-radius: 12px; padding: 22px 20px; text-align: center; margin-bottom: 24px;">
                <div style="font-size: 34px; font-weight: 800; letter-spacing: 10px; color: #ff2442; font-family: 'SF Mono', Consolas, Monaco, monospace;">
                  ${code}
                </div>
                <div style="font-size: 12px; color: #9f1239; margin-top: 8px; font-weight: 500;">
                  ⏱ 有效期 10 分钟 · 仅可使用一次
                </div>
              </div>
              <div style="background-color: #f8fafc; border-radius: 8px; padding: 14px 16px; border-left: 3px solid #ff2442; font-size: 13px; color: #64748b; line-height: 1.6;">
                <strong>安全须知：</strong><br>
                1. 请勿将验证码泄露给任何第三方。<br>
                ${ignoreTip}
              </div>
            </td>
          </tr>
          <!-- 底部署名 -->
          <tr>
            <td style="padding: 24px 40px; background-color: #fafbfd; border-top: 1px solid #f1f5f9; font-size: 12px; color: #94a3b8; line-height: 1.5;">
              <p style="margin: 0;">此邮件为系统自动发出，发件邮箱：<a href="mailto:support@followaigc.com" style="color: #ff2442; text-decoration: none;">support@followaigc.com</a></p>
              <p style="margin: 4px 0 0;">© ${new Date().getFullYear()} Rednote Studio (薯光). All rights reserved.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * 发送验证码邮件（注册验证 / 找回密码）
 * 发件人固定或优先使用 support@followaigc.com
 */
export async function sendVerificationEmail(
  toEmail: string,
  code: string,
  type: VerificationMailType = "reset",
): Promise<MailSendResult> {
  const from = process.env.MAIL_FROM || DEFAULT_SENDER;
  const isRegister = type === "register";
  const subject = isRegister
    ? `【薯光 Rednote】注册验证码：${code}`
    : `【薯光 Rednote】找回密码验证码：${code}`;
  const html = buildVerificationEmailHtml(code, toEmail, type);
  const text = isRegister
    ? `【薯光 Rednote Studio】您的注册验证码是：${code}，10分钟内有效。如非本人操作请忽略。`
    : `【薯光 Rednote Studio】您的找回密码验证码是：${code}，10分钟内有效。如非本人操作请忽略。`;

  return sendEmail({
    to: toEmail,
    from,
    subject,
    html,
    text,
  }, code);
}

/**
 * 通用邮件发送核心分发器
 */
export async function sendEmail(
  options: SendMailOptions,
  codeForDevMock?: string,
): Promise<MailSendResult> {
  const { to, from = DEFAULT_SENDER, subject, html, text } = options;

  // 1. 优先匹配 Resend API（与 cloud-mail 官方发送链路一致）
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (resendApiKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(5000),
        headers: {
          "Authorization": `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject,
          html,
          text,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        console.log(`[Mailer:Resend] 邮件已通过 Resend 发送至 ${to}, ID: ${data?.id}`);
        return { ok: true, provider: "resend", messageId: data?.id };
      } else {
        console.error(`[Mailer:Resend] 发送失败:`, data);
        // 如果 Resend 失败，继续尝试其他通道或降级
      }
    } catch (err) {
      console.error(`[Mailer:Resend] 请求异常:`, err);
    }
  }

  // 2. 尝试 Cloud-Mail Worker API (如果部署了独立的 cloud-mail 实例)
  const cloudMailUrl = process.env.CLOUD_MAIL_URL?.trim();
  const cloudMailToken = process.env.CLOUD_MAIL_TOKEN?.trim();
  if (cloudMailUrl) {
    try {
      const url = cloudMailUrl.replace(/\/+$/, "") + "/api/mail/send";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (cloudMailToken) {
        headers["Authorization"] = `Bearer ${cloudMailToken}`;
      }
      const res = await fetch(url, {
        method: "POST",
        signal: AbortSignal.timeout(3000),
        headers,
        body: JSON.stringify({
          from,
          to,
          subject,
          content: html,
          isHtml: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && (data?.code === 200 || data?.ok || data?.id)) {
        console.log(`[Mailer:CloudMail] 邮件已通过 Cloud-Mail 实例发送至 ${to}`);
        return { ok: true, provider: "cloud-mail", messageId: data?.id || "cloud-mail" };
      }
    } catch (err) {
      console.error(`[Mailer:CloudMail] 请求异常:`, err);
    }
  }

  // 3. 尝试传统 SMTP (自建服务器或邮局)
  const smtpHost = process.env.SMTP_HOST?.trim();
  if (smtpHost) {
    try {
      const result = await sendViaSmtp({
        host: smtpHost,
        port: Number(process.env.SMTP_PORT) || 465,
        secure: process.env.SMTP_SECURE === "true" || (Number(process.env.SMTP_PORT) === 465),
        user: process.env.SMTP_USER || "support@followaigc.com",
        pass: process.env.SMTP_PASS || "",
        from,
        to,
        subject,
        html,
        text: text || "",
      });
      if (result.ok) {
        console.log(`[Mailer:SMTP] 邮件已通过 SMTP (${smtpHost}) 发送至 ${to}`);
        return { ok: true, provider: "smtp" };
      }
    } catch (err) {
      console.error(`[Mailer:SMTP] SMTP 发送失败:`, err);
    }
  }

  // 4. 开发/自测降级模式：在控制台输出醒目标识，并返回 devCode
  console.log(`
┌─────────────────────────────────────────────────────────────┐
│  📧 [MAILER:DEV] 薯光安全中心模拟发送                        │
│  发件人: ${from.padEnd(50)} │
│  收件人: ${to.padEnd(50)} │
│  主  题: ${subject.padEnd(50)} │
│  验证码: 【${(codeForDevMock || "").padEnd(6)}】 (10分钟内有效)                     │
│  提  示: 配置 RESEND_API_KEY 或 SMTP_* 可开启真实外部投递   │
└─────────────────────────────────────────────────────────────┘
  `);

  return {
    ok: true,
    provider: "dev-mock",
    devCode: codeForDevMock,
  };
}

/**
 * 轻量级原生 Node.js SMTP 客户端（无需安装臃肿的第三方包）
 */
function sendViaSmtp(cfg: {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const socket = cfg.secure
      ? tls.connect({ host: cfg.host, port: cfg.port, rejectUnauthorized: false })
      : net.connect({ host: cfg.host, port: cfg.port });

    let step = 0;
    let buffer = "";

    const timer = setTimeout(() => {
      socket.destroy();
      resolve({ ok: false, error: "SMTP 连接超时 (15s)" });
    }, 15000);

    function cleanup() {
      clearTimeout(timer);
      socket.destroy();
    }

    function extractEmail(str: string): string {
      const m = str.match(/<([^>]+)>/);
      return m ? m[1] : str.trim();
    }

    socket.on("error", (err) => {
      cleanup();
      resolve({ ok: false, error: err.message });
    });

    socket.on("data", (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split("\r\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.trim()) continue;
        const code = parseInt(line.substring(0, 3), 10);

        if (step === 0 && (code === 220)) {
          step = 1;
          socket.write(`EHLO localhost\r\n`);
        } else if (step === 1 && (code === 250)) {
          step = 2;
          socket.write("AUTH LOGIN\r\n");
        } else if (step === 2 && (code === 334)) {
          step = 3;
          socket.write(Buffer.from(cfg.user).toString("base64") + "\r\n");
        } else if (step === 3 && (code === 334)) {
          step = 4;
          socket.write(Buffer.from(cfg.pass).toString("base64") + "\r\n");
        } else if (step === 4 && (code === 235)) {
          step = 5;
          socket.write(`MAIL FROM:<${extractEmail(cfg.from)}>\r\n`);
        } else if (step === 5 && (code === 250)) {
          step = 6;
          socket.write(`RCPT TO:<${extractEmail(cfg.to)}>\r\n`);
        } else if (step === 6 && (code === 250)) {
          step = 7;
          socket.write("DATA\r\n");
        } else if (step === 7 && (code === 354)) {
          step = 8;
          const mime = [
            `From: ${cfg.from}`,
            `To: ${cfg.to}`,
            `Subject: =?UTF-8?B?${Buffer.from(cfg.subject).toString("base64")}?=`,
            "MIME-Version: 1.0",
            "Content-Type: text/html; charset=UTF-8",
            "",
            cfg.html,
            "",
            ".\r\n",
          ].join("\r\n");
          socket.write(mime);
        } else if (step === 8 && (code === 250)) {
          step = 9;
          socket.write("QUIT\r\n");
          cleanup();
          resolve({ ok: true });
          return;
        } else if (code >= 400) {
          cleanup();
          resolve({ ok: false, error: `SMTP 错误 (${code}): ${line}` });
          return;
        }
      }
    });
  });
}
