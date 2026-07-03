// src/modules/team/team.service.js
import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import prisma from "../../config/db.js";

const INVITE_TOKEN_EXPIRES_IN = "3d";

// Generates a short, readable temporary password (e.g. "Tiger-4821") instead
// of an unusable 48-char hex string, so it can be emailed and typed in by
// hand as a fallback login method if the "set password" link doesn't work
// for the recipient (e.g. FRONTEND_URL misconfigured, corporate email
// link-scanners, etc).
const TEMP_PASSWORD_WORDS = [
  "Tiger", "River", "Comet", "Maple", "Ember", "Falcon", "Harbor", "Willow",
  "Amber", "Cobalt", "Sierra", "Nectar", "Orbit", "Quartz", "Solstice", "Vega",
];
function generateTempPassword() {
  const word = TEMP_PASSWORD_WORDS[crypto.randomInt(TEMP_PASSWORD_WORDS.length)];
  const digits = crypto.randomInt(1000, 9999);
  return `${word}-${digits}!`; // meets 8-char min + letters + numbers policy
}

async function sendInviteEmail({ email, name, inviterName, company, setPasswordUrl, loginUrl, tempPassword }) {
  if (!process.env.BREVO_API_KEY) {
    console.warn("[Mailer] BREVO_API_KEY not set — skipping team invite email.");
    return { sent: false, reason: "BREVO_API_KEY not configured" };
  }

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden">
      <div style="background:#6366f1;padding:24px 32px">
        <h1 style="color:#fff;margin:0;font-size:22px">You've been invited to HireOS</h1>
      </div>
      <div style="padding:32px">
        <p style="font-size:16px;color:#374151">Hi <strong>${name}</strong>,</p>
        <p style="color:#6b7280">${inviterName} has invited you to join ${company || "their workspace"} on HireOS. Click below to set your own password and get started.</p>
        <p style="text-align:center;margin:28px 0">
          <a href="${setPasswordUrl}" style="background:#6366f1;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:bold;display:inline-block">Accept invite</a>
        </p>
        <p style="color:#9ca3af;font-size:13px">This invite link expires in 3 days.</p>
        <hr style="border:none;border-top:1px solid #e5e7eb;margin:28px 0" />
        <p style="color:#6b7280;font-size:14px">If the button above doesn't work, you can also sign in directly:</p>
        <p style="font-size:14px;color:#374151;background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:12px 16px">
          Sign-in page: <a href="${loginUrl}">${loginUrl}</a><br/>
          Email: <strong>${email}</strong><br/>
          Temporary password: <strong>${tempPassword}</strong>
        </p>
        <p style="color:#9ca3af;font-size:13px">Please change this password from Settings as soon as you sign in.</p>
      </div>
    </div>
  `;

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": process.env.BREVO_API_KEY },
      body: JSON.stringify({
        sender: { name: "HireOS Recruitment", email: process.env.BREVO_SENDER_EMAIL },
        to: [{ email, name }],
        subject: "You've been invited to HireOS",
        htmlContent: html,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err?.message || JSON.stringify(err));
    }
    console.log(`[Mailer] Invite email sent to ${email}`);
    return { sent: true };
  } catch (err) {
    // SECURITY/UX: previously this error was only logged and silently
    // swallowed, so the invite would appear to "succeed" in the UI even

    // when Brevo rejected the send (e.g. unverified sender, trial-account
    // recipient restrictions, daily limit hit). We now surface this back
    // to inviteMember() so the admin isn't left guessing.
    console.error("[Mailer] Failed to send invite email:", err.message);
    return { sent: false, reason: err.message };
  }
}

export async function listTeam(requesterId) {
  const requester = await prisma.user.findUnique({ where: { id: requesterId }, select: { company: true, role: true } });
  if (!requester) throw { status: 404, message: "User not found" };

  // No platform-wide super-admin role exists in this app — ADMIN is scoped
  // to their own company's team, exactly like HR/RECRUITER. A user with no
  // company at all only sees themselves.
  const where = requester.company
    ? { company: requester.company }
    : { id: requesterId };

  return prisma.user.findMany({
    where,
    select: { id: true, name: true, email: true, role: true, avatarUrl: true, status: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
}

export async function inviteMember({ name, email, role }, inviterId) {
  const inviter = await prisma.user.findUnique({ where: { id: inviterId } });
  if (!inviter) throw { status: 404, message: "User not found" };

  // SECURITY: only an ADMIN may grant the ADMIN role to a new invite. HR is
  // allowed to invite (route uses hrAndAbove) but can only hand out HR /
  // RECRUITER, never ADMIN — otherwise HR could mint themselves a co-admin.
  if (role === "ADMIN" && inviter.role !== "ADMIN") {
    throw { status: 403, message: "Only an admin can invite someone as Admin" };
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw { status: 409, message: "A user with this email already exists" };

  // Previously this generated an unreadable 48-char hex string that was
  // NEVER told to anyone — the invite link was the only way in, and if that
  // link failed (e.g. FRONTEND_URL misconfigured, corporate link scanners,
  // an expired 3-day token) the invited person had no way to log in at all.
  // Now we generate a short, readable temp password and email it directly
  // as a fallback sign-in method alongside the link.
  const tempPassword = generateTempPassword();
  const hashed = await bcrypt.hash(tempPassword, 10);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      password: hashed,
      role: role || "RECRUITER",
      company: inviter.company,
      status: "invited",
      invitedBy: inviter.id,
    },
    select: { id: true, name: true, email: true, role: true, avatarUrl: true, status: true, createdAt: true },
  });

  const inviteToken = jwt.sign({ id: user.id, type: "password_reset" }, process.env.JWT_SECRET, {
    expiresIn: INVITE_TOKEN_EXPIRES_IN,
  });
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
  const setPasswordUrl = `${frontendUrl}/reset-password?token=${inviteToken}`;
  const loginUrl = `${frontendUrl}/login`;

  const emailResult = await sendInviteEmail({
    email: user.email,
    name: user.name,
    inviterName: inviter.name,
    company: inviter.company,
    setPasswordUrl,
    loginUrl,
    tempPassword,
  });

  // The team member is always created even if the email fails to send —
  // that part isn't the point of failure. But without this, an admin on a
  // restrictive Brevo trial plan would have no way to know the email never
  // went out, and no way to get the invite link to the person manually.
  return {
    ...user,
    emailSent: emailResult.sent,
    ...(emailResult.sent ? {} : { setPasswordUrl, tempPassword, emailError: emailResult.reason }),
  };

  return user;
}

export async function resendInvite(memberId, requesterId) {
  const requester = await prisma.user.findUnique({ where: { id: requesterId } });
  if (!requester) throw { status: 404, message: "User not found" };

  const member = await prisma.user.findUnique({ where: { id: memberId } });
  if (!member) throw { status: 404, message: "Team member not found" };

  if (member.company !== requester.company) {
    throw { status: 403, message: "Not authorised" };
  }
  if (member.status !== "invited") {
    throw { status: 400, message: "This member has already accepted their invite" };
  }

  // Regenerate both the temp password and the reset token — the old ones
  // (from a link that didn't work, or an expired 3-day token) stop working.
  const tempPassword = generateTempPassword();
  const hashed = await bcrypt.hash(tempPassword, 10);
  await prisma.user.update({ where: { id: memberId }, data: { password: hashed } });

  const inviteToken = jwt.sign({ id: member.id, type: "password_reset" }, process.env.JWT_SECRET, {
    expiresIn: INVITE_TOKEN_EXPIRES_IN,
  });
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
  const setPasswordUrl = `${frontendUrl}/reset-password?token=${inviteToken}`;
  const loginUrl = `${frontendUrl}/login`;

  const emailResult = await sendInviteEmail({
    email: member.email,
    name: member.name,
    inviterName: requester.name,
    company: requester.company,
    setPasswordUrl,
    loginUrl,
    tempPassword,
  });

  return {
    id: member.id,
    email: member.email,
    emailSent: emailResult.sent,
    ...(emailResult.sent ? {} : { setPasswordUrl, tempPassword, emailError: emailResult.reason }),
  };
}

export async function removeMember(memberId, requesterId) {
  if (memberId === requesterId) throw { status: 400, message: "You can't remove yourself" };

  const requester = await prisma.user.findUnique({ where: { id: requesterId } });
  if (!requester) throw { status: 404, message: "User not found" };

  const member = await prisma.user.findUnique({ where: { id: memberId } });
  if (!member) throw { status: 404, message: "Team member not found" };

  // No platform super-admin role exists here — ADMIN can only manage
  // members within their own company, same as HR.
  if (member.company !== requester.company) {
    throw { status: 403, message: "Not authorised" };
  }

  await prisma.user.delete({ where: { id: memberId } });
  return { message: "Team member removed" };
}

export async function updateMemberRole(memberId, role, requesterId) {
  const VALID_ROLES = ["ADMIN", "HR", "RECRUITER"];
  if (!VALID_ROLES.includes(role)) throw { status: 400, message: `role must be one of: ${VALID_ROLES.join(", ")}` };

  const requester = await prisma.user.findUnique({ where: { id: requesterId } });
  if (!requester) throw { status: 404, message: "User not found" };

  const member = await prisma.user.findUnique({ where: { id: memberId } });
  if (!member) throw { status: 404, message: "Team member not found" };
  // No platform super-admin role exists here — ADMIN can only manage
  // members within their own company, same as HR.
  if (member.company !== requester.company) {
    throw { status: 403, message: "Not authorised" };
  }

  // SECURITY: granting or revoking the ADMIN role is an ADMIN-only action.
  // Without this, an HR user (who also passes the hrAndAbove route guard)
  // could promote any teammate to ADMIN and inherit full, cross-company
  // access.
  if ((role === "ADMIN" || member.role === "ADMIN") && requester.role !== "ADMIN") {
    throw { status: 403, message: "Only an admin can grant or change the Admin role" };
  }

  // SECURITY: don't allow changing your own role through this endpoint,
  // matching the existing self-removal guard in removeMember().
  if (memberId === requesterId) {
    throw { status: 400, message: "You can't change your own role" };
  }

  return prisma.user.update({
    where: { id: memberId },
    data: { role },
    select: { id: true, name: true, email: true, role: true, avatarUrl: true, status: true, createdAt: true },
  });
}
