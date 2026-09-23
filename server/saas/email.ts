/**
 * Email service abstraction — console in dev, SMTP when configured
 */

export interface EmailMessage {
  to: string;
  subject: string;
  html?: string;
  text?: string;
}

export interface EmailProvider {
  send(msg: EmailMessage): Promise<{ ok: boolean; id?: string }>;
}

class ConsoleEmailProvider implements EmailProvider {
  async send(msg: EmailMessage) {
    console.log(`[Email] To: ${msg.to} | Subject: ${msg.subject}`);
    if (msg.text) console.log(msg.text.slice(0, 200));
    return { ok: true, id: `console-${Date.now()}` };
  }
}

class SmtpEmailProvider implements EmailProvider {
  async send(msg: EmailMessage) {
    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    const from = process.env.SMTP_FROM || "noreply@nexusflow.app";
    if (!host || !user || !pass) {
      return new ConsoleEmailProvider().send(msg);
    }
    try {
      // Optional dependency — install nodemailer for production SMTP
      const nodemailer = await import("nodemailer" as string).catch(() => null) as any;
      if (!nodemailer?.createTransport) {
        console.warn("[Email] nodemailer not installed — falling back to console");
        return new ConsoleEmailProvider().send(msg);
      }
      const transport = nodemailer.createTransport({ host, port, auth: { user, pass } });
      const info = await transport.sendMail({ from, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text });
      return { ok: true, id: info.messageId };
    } catch (e) {
      console.error("[Email] SMTP error:", e);
      return { ok: false };
    }
  }
}

let provider: EmailProvider | null = null;

export function getEmailProvider(): EmailProvider {
  if (!provider) {
    provider = process.env.SMTP_HOST ? new SmtpEmailProvider() : new ConsoleEmailProvider();
  }
  return provider;
}

export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  const site = process.env.SITE_URL || "http://localhost:5000";
  const url = resetUrl.startsWith("http") ? resetUrl : `${site}${resetUrl}`;
  return getEmailProvider().send({
    to,
    subject: "إعادة تعيين كلمة المرور — NexusFlow",
    html: `<p>اضغط الرابط لإعادة تعيين كلمة المرور (صالح ساعة واحدة):</p><p><a href="${url}">${url}</a></p>`,
    text: `أعد تعيين كلمة المرور: ${url}`,
  });
}

export async function sendTeamInviteEmail(to: string, tenantName: string, inviteUrl: string) {
  return getEmailProvider().send({
    to,
    subject: `دعوة للانضمام إلى ${tenantName} — NexusFlow`,
    html: `<p>تمت دعوتك للانضمام إلى مساحة <strong>${tenantName}</strong>.</p><p><a href="${inviteUrl}">قبول الدعوة</a></p>`,
    text: `دعوة للانضمام إلى ${tenantName}: ${inviteUrl}`,
  });
}
