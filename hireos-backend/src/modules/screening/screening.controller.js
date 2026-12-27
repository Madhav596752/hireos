// src/modules/screening/screening.controller.js
import * as screeningService from "./screening.service.js";
import { getCandidate } from "../candidates/candidates.service.js";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { isCloudinaryConfigured, uploadBufferToCloudinary } from "../../config/cloudinary.js";
import prisma from "../../config/db.js";

function handleError(res, err) {
  console.error("[Screening Error]", err);
  return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
}

/**
 * POST /api/screening/screen
 * Accepts: multipart/form-data with { resume (PDF), jobDescription, candidateId, jobId }
 */
export async function screenResume(req, res) {
  try {
    const { candidateId, jobId, jobDescription } = req.body;

    if (!candidateId) return res.status(400).json({ error: "candidateId is required" });

    let resumeText = req.body.resumeText || "";
    if (!resumeText && !req.file?.buffer) {
      return res.status(400).json({ error: "No resume text or PDF provided" });
    }

    // Security: verify candidate belongs to requester's company before screening or updating
    await getCandidate(candidateId, req.user.id);

    let resumeUrl = null;

    // Parse uploaded PDF directly from memory buffer (no unnecessary Cloudinary round-trip)
    if (req.file?.buffer) {
      try {
        const data = await pdfParse(req.file.buffer);
        resumeText = data.text?.trim();
        if (!resumeText) {
          return res.status(400).json({
            error: "PDF mein text nahi mila. Scanned/image PDF hai toh plain text paste karo.",
          });
        }
      } catch (pdfErr) {
        console.error("[PDF Parse Error]", pdfErr.message);
        return res.status(400).json({
          error:
            "PDF read nahi ho saka (corrupt ya password protected ho sakta hai). Dusra PDF try karo ya resume text directly paste karo.",
        });
      }

      // Optionally archive the PDF in Cloudinary if configured
      if (isCloudinaryConfigured()) {
        try {
          const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
            folder: "hireos/resumes",
            resource_type: "raw",
          });
          resumeUrl = uploaded?.secure_url || null;
        } catch (uploadErr) {
          console.warn("[Cloudinary] Resume upload skipped:", uploadErr.message);
        }
      }
    }

    if (!resumeText) {
      return res.status(400).json({ error: "No resume text or PDF provided" });
    }

    const result = await screeningService.screenResume({
      resumeText,
      jobDescription,
      candidateId,
      jobId,
      userId: req.user.id,
    });

    if (resumeUrl) {
      await prisma.candidate.update({
        where: { id: candidateId },
        data: { resumeUrl },
      });
    }

    res.status(201).json(resumeUrl ? { ...result, resumeUrl } : result);
  } catch (err) {
    handleError(res, err);
  }
}

export async function generateInterviewQuestions(req, res) {
  try {
    const { jobTitle, skills, experienceSummary } = req.body;
    if (!jobTitle) return res.status(400).json({ error: "jobTitle is required" });

    const questions = await screeningService.generateInterviewQuestions({
      jobTitle,
      skills: skills || [],
      experienceSummary: experienceSummary || "",
    });
    res.json({ questions });
  } catch (err) {
    handleError(res, err);
  }
}

export async function listScreenings(req, res) {
  try {
    const screenings = await screeningService.listScreenings(req.params.candidateId, req.user.id);
    res.json(screenings);
  } catch (err) {
    handleError(res, err);
  }
}

export async function getScreening(req, res) {
  try {
    const screening = await screeningService.getScreening(req.params.id, req.user.id);
    res.json(screening);
  } catch (err) {
    handleError(res, err);
  }
}