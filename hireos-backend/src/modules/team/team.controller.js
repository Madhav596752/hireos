// src/modules/team/team.controller.js
import * as teamService from "./team.service.js";

function handleError(res, err) {
  return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function listTeam(req, res) {
  try {
    const team = await teamService.listTeam(req.user.id);
    res.json(team);
  } catch (err) {
    handleError(res, err);
  }
}

export async function inviteMember(req, res) {
  try {
    const { name, email, role } = req.body;
    if (!name?.trim() || !email?.trim()) {
      return res.status(400).json({ error: "name and email are required" });
    }
    if (!EMAIL_RE.test(email.trim())) {
      return res.status(400).json({ error: "Please enter a valid email address" });
    }
    const VALID_ROLES = ["ADMIN", "HR", "RECRUITER"];
    if (role && !VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: `role must be one of: ${VALID_ROLES.join(", ")}` });
    }
    const member = await teamService.inviteMember(
      { name: name.trim(), email: email.trim().toLowerCase(), role },
      req.user.id
    );
    res.status(201).json(member);
  } catch (err) {
    handleError(res, err);
  }
}

export async function removeMember(req, res) {
  try {
    const result = await teamService.removeMember(req.params.id, req.user.id);
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
}

export async function resendInvite(req, res) {
  try {
    const result = await teamService.resendInvite(req.params.id, req.user.id);
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
}

export async function updateMemberRole(req, res) {
  try {
    const { role } = req.body;
    if (!role) return res.status(400).json({ error: "role is required" });
    const member = await teamService.updateMemberRole(req.params.id, role, req.user.id);
    res.json(member);
  } catch (err) {
    handleError(res, err);
  }
}
