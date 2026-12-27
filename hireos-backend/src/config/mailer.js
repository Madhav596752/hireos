// src/config/mailer.js
import nodemailer from "nodemailer";

export function isSmtpConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

/**
 * Send an email via SMTP. Never throws — returns { sent: true } or { sent: false, reason }.
 */
export async function sendEmail({ to, subject, html, fromName = "HireOS Recruitment" }) {
  if (!isSmtpConfigured()) {
    console.warn("[Mailer] SMTP_USER / SMTP_PASS not set — skipping email to", to);
    return { sent: false, reason: "SMTP_USER / SMTP_PASS not configured" };
  }

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: `"${fromName}" <${process.env.SMTP_USER}>`,
      to,
      subject,
      html,
    });
    console.log(`[Mailer] Email sent to ${to} (${subject})`);
    return { sent: true };
  } catch (err) {
    console.error(`[Mailer] Failed to send email to ${to}:`, err.message);
    return { sent: false, reason: err.message };
  }
}
