// src/modules/auth/auth.controller.js
import * as authService from "./auth.service.js";
import { isCloudinaryConfigured, uploadBufferToCloudinary } from "../../config/cloudinary.js";

function handleError(res, err) {
  const status = err.status || 500;
  const message = err.message || "Internal server error";
  return res.status(status).json({ error: message });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function register(req, res) {
  try {
    const { name, email, password, company } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: "name, email, and password are required" });
    }
    if (!name.trim() || name.trim().length < 2) {
      return res.status(400).json({ error: "Name must be at least 2 characters" });
    }
    if (!EMAIL_RE.test(email.trim())) {
      return res.status(400).json({ error: "Please enter a valid email address" });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }
    // SECURITY: role is intentionally NOT read from req.body. Self-registration
    // must never let a caller choose their own role (that would let anyone,
    // including a candidate, sign up as ADMIN). The service determines the
    // correct role server-side: first user of a new company becomes ADMIN,
    // anyone joining an existing company becomes RECRUITER. Elevated roles can
    // only be granted afterwards by an existing ADMIN via the team-invite /
    // update-role endpoints.
    const result = await authService.register({
      name: name.trim(), email: email.trim().toLowerCase(), password, company: company?.trim() || null,
    });
    res.status(201).json(result);
  } catch (err) {
    handleError(res, err);
  }
}

export async function login(req, res) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "email and password are required" });
    }
    const result = await authService.login({ email: email.trim().toLowerCase(), password });
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
}

export async function getMe(req, res) {
  try {
    const user = await authService.getMe(req.user.id);
    res.json(user);
  } catch (err) {
    handleError(res, err);
  }
}

export async function updateProfile(req, res) {
  try {
    const user = await authService.updateProfile(req.user.id, req.body);
    res.json(user);
  } catch (err) {
    handleError(res, err);
  }
}

export async function uploadAvatar(req, res) {
  try {
    if (!req.file?.buffer) {
      return res.status(400).json({ error: "avatar file is required" });
    }
    if (!isCloudinaryConfigured()) {
      return res.status(503).json({
        error: "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in .env.",
      });
    }
    const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
      folder: "hireos/avatars",
      transformation: [{ width: 400, height: 400, crop: "fill" }],
    });
    const user = await authService.updateProfile(req.user.id, { avatarUrl: uploaded.secure_url });
    res.json(user);
  } catch (err) {
    handleError(res, err);
  }
}

export async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "currentPassword and newPassword are required" });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: "New password must be at least 8 characters" });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ error: "New password must be different from the current password" });
    }
    const result = await authService.changePassword(req.user.id, { currentPassword, newPassword });
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
}

export async function forgotPassword(req, res) {
  try {
    const { email } = req.body;
    if (!email || !EMAIL_RE.test(email.trim())) {
      return res.status(400).json({ error: "Please enter a valid email address" });
    }
    const result = await authService.forgotPassword(email.trim().toLowerCase());
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
}

export async function resetPassword(req, res) {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) {
      return res.status(400).json({ error: "token and newPassword are required" });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }
    const result = await authService.resetPassword(token, newPassword);
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
}
