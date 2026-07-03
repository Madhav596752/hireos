// src/modules/auth/auth.service.js
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import prisma from "../../config/db.js";
import { signToken } from "../../middleware/auth.js";

const RESET_TOKEN_EXPIRES_IN = "15m";

async function sendPasswordResetEmail({ email, name, resetUrl }) {
  if (!process.env.BREVO_API_KEY) {
    console.warn("[Mailer] BREVO_API_KEY not set — skipping password reset email.");
    return;
  }

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden">
      <div style="background:#6366f1;padding:24px 32px">
        <h1 style="color:#fff;margin:0;font-size:22px">Reset your password</h1>
      </div>
      <div style="padding:32px">
        <p style="font-size:16px;color:#374151">Hi <strong>${name}</strong>,</p>
        <p style="color:#6b7280">We received a request to reset your HireOS password. Click the button below to choose a new one. This link expires in 15 minutes.</p>
        <p style="text-align:center;margin:28px 0">
          <a href="${resetUrl}" style="background:#6366f1;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:bold;display:inline-block">Reset password</a>
        </p>
        <p style="color:#9ca3af;font-size:13px">If you didn't request this, you can safely ignore this email — your password won't change.</p>
      </div>
      <div style="background:#f9fafb;padding:16px 32px;text-align:center">
        <p style="color:#9ca3af;font-size:12px;margin:0">This is an automated message from HireOS. Please do not reply.</p>
      </div>
    </div>
  `;

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": process.env.BREVO_API_KEY,
      },
      body: JSON.stringify({
        sender: { name: "HireOS Recruitment", email: process.env.BREVO_SENDER_EMAIL },
        to: [{ email, name }],
        subject: "Reset your HireOS password",
        htmlContent: html,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(JSON.stringify(err));
    }
    console.log(`[Mailer] Password reset email sent to ${email}`);
  } catch (err) {
    console.error("[Mailer] Failed to send password reset email:", err.message);
  }
}

export async function register({ name, email, password, company }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw { status: 409, message: "Email already in use" };

  // SECURITY: role is always derived server-side and is never accepted from
  // the client. Note that ADMIN is NOT scoped by company anywhere else in
  // this codebase (jobs/candidates/dashboard queries skip the company filter
  // entirely for ADMIN) — so an ADMIN account can see every tenant's data.
  // Because of that, ADMIN must only ever be auto-granted when the caller
  // supplied a real company name AND is genuinely the first person to
  // register under it. A blank/missing company can never auto-grant ADMIN
  // (that would hand out global access to anyone who just skips the field).
  // Anyone joining an existing company, or registering without a company at
  // all, defaults to RECRUITER. Elevated roles beyond that can only be
  // granted afterwards by an existing ADMIN (see team.service.js
  // updateMemberRole, which itself only allows ADMIN to grant/revoke ADMIN).
  const isNewWorkspace = !!company && (await prisma.user.count({ where: { company } })) === 0;
  const finalRole = isNewWorkspace ? "ADMIN" : "RECRUITER";

  const hashed = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { name, email, password: hashed, company, role: finalRole },
    select: { id: true, name: true, email: true, role: true, company: true, avatarUrl: true },
  });

  const token = signToken({ id: user.id, email: user.email, role: user.role, name: user.name });
  return { user, token };
}

export async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw { status: 401, message: "Invalid credentials" };

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) throw { status: 401, message: "Invalid credentials" };

  const token = signToken({ id: user.id, email: user.email, role: user.role, name: user.name });
  const { password: _, ...safeUser } = user;
  return { user: safeUser, token };
}

export async function getMe(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, company: true, avatarUrl: true, createdAt: true },
  });
  if (!user) throw { status: 404, message: "User not found" };
  return user;
}

export async function updateProfile(userId, data) {
  const { name, company, avatarUrl } = data;
  return prisma.user.update({
    where: { id: userId },
    data: { name, company, avatarUrl },
    select: { id: true, name: true, email: true, role: true, company: true, avatarUrl: true },
  });
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const valid = await bcrypt.compare(currentPassword, user.password);
  if (!valid) throw { status: 400, message: "Current password is incorrect" };

  const hashed = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({ where: { id: userId }, data: { password: hashed } });
  return { message: "Password updated" };
}

// ── Forgot / reset password ────────────────────────────────────────────────
// Uses a short-lived JWT (15 min) as the reset token instead of a DB table —
// no schema migration required. The token is scoped with type:"password_reset"
// so it can never be reused as a normal login/session token.
export async function forgotPassword(email) {
  const user = await prisma.user.findUnique({ where: { email } });

  // Always behave the same whether or not the email exists, so we don't leak
  // which emails are registered.
  if (user) {
    const resetToken = jwt.sign(
      { id: user.id, type: "password_reset" },
      process.env.JWT_SECRET,
      { expiresIn: RESET_TOKEN_EXPIRES_IN },
    );
    const resetUrl = `${process.env.FRONTEND_URL || "http://localhost:5173"}/reset-password?token=${resetToken}`;
    await sendPasswordResetEmail({ email: user.email, name: user.name, resetUrl });
  }

  return { message: "If an account exists for that email, a reset link has been sent." };
}

export async function resetPassword(token, newPassword) {
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      throw { status: 400, message: "Reset link has expired. Please request a new one." };
    }
    throw { status: 400, message: "Invalid or expired reset link." };
  }
  if (payload.type !== "password_reset") {
    throw { status: 400, message: "Invalid reset link." };
  }

  const hashed = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({ where: { id: payload.id }, data: { password: hashed } });
  return { message: "Password has been reset. You can now sign in." };
}
