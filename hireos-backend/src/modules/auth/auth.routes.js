// src/modules/auth/auth.routes.js
import { Router } from "express";
import * as authController from "./auth.controller.js";
import { authenticate } from "../../middleware/auth.js";
import { uploadAvatar } from "../../config/cloudinary.js";

const router = Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/forgot-password", authController.forgotPassword);
router.post("/reset-password", authController.resetPassword);
router.get("/me", authenticate, authController.getMe);
router.patch("/me", authenticate, authController.updateProfile);
router.post("/me/avatar", authenticate, uploadAvatar.single("avatar"), authController.uploadAvatar);
router.post("/change-password", authenticate, authController.changePassword);

export default router;
