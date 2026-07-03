// src/modules/team/team.routes.js
import { Router } from "express";
import * as teamController from "./team.controller.js";
import { authenticate } from "../../middleware/auth.js";
import { hrAndAbove } from "../../middleware/rbac.js";

const router = Router();

router.use(authenticate);

router.get("/", teamController.listTeam);
router.post("/invite", hrAndAbove, teamController.inviteMember);
router.post("/:id/resend-invite", hrAndAbove, teamController.resendInvite);
router.patch("/:id/role", hrAndAbove, teamController.updateMemberRole);
router.delete("/:id", hrAndAbove, teamController.removeMember);

export default router;
