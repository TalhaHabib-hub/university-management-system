import nodemailer, { Transporter } from "nodemailer";
import { env } from "../config/env";
let tx: Transporter | null = null;
export const mailEnabled = () => !!(env.smtp.host && env.smtp.user);
export async function sendMail(
  to: string,
  subject: string,
  text: string,
  html?: string,
) {
  if (!mailEnabled()) {
    if (env.nodeEnv !== "test")
      console.log(`[mail disabled] to=${to} subject="${subject}"`);
    return { sent: false };
  }
  tx =
    tx ||
    nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: { user: env.smtp.user, pass: env.smtp.pass },
    });
  try {
    await tx.sendMail({ from: env.smtp.from, to, subject, text, html });
    return { sent: true };
  } catch (e: any) {
    console.error("mail error", e.message);
    return { sent: false, error: e.message };
  }
}
