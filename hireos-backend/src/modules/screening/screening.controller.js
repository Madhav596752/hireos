// src/modules/screening/screening.controller.js
import * as screeningService from "./screening.service.js";
import { getCandidate } from "../candidates/candidates.service.js";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { isCloudinaryConfigured, uploadBufferToCloudinary } from "../../config/cloudinary.js";
import {
  isFlowForgeEnabled,
  enqueueResumeParseJob,
  verifyFlowForgeSignature,
} from "../../config/flowforge.js";
import prisma from "../../config/db.js";

function handleError(res, err) {
  console.error("[Screening Error]", err);
  return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
}

/**
 * Shared inline parsing + persistence helper (reused by both the default path,
 * FlowForge enqueue fallback, and the internal FlowForge webhook).
 */
export async function runInlineResumeParsing({
  resumeText,
  resumeUrl,
  jobDescription,
  candidateId,
  jobId,
  userId,
}) {
  const result = await screeningService.screenResume({
    resumeText,
    jobDescription,
    candidateId,
    jobId,
    userId,
  });

  if (resumeUrl) {
    await prisma.candidate.update({
      where: { id: candidateId },
      data: { resumeUrl },
    });
  }

  return resumeUrl ? { ...result, resumeUrl } : result;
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

    // Single feature-flag gate: when USE_FLOWFORGE=true, enqueue async job;
    // on enqueue failure, log warning and fall back to inline parsing.
    if (isFlowForgeEnabled()) {
      const resumeJob = await prisma.resumeJob.create({
        data: {
          candidateId,
          jobId: jobId || null,
          userId: req.user.id,
          jobDescription: jobDescription || null,
          resumeText,
          resumeUrl,
          status: "queued",
        },
      });

      try {
        await enqueueResumeParseJob(resumeJob.id);
        return res.status(202).json({
          resumeJobId: resumeJob.id,
          status: "queued",
          candidateId,
          ...(resumeUrl ? { resumeUrl } : {}),
        });
      } catch (enqueueErr) {
        console.warn("[FlowForge] Enqueue failed, falling back to inline parsing:", enqueueErr.message);
        const fallbackResult = await runInlineResumeParsing({
          resumeText,
          resumeUrl,
          jobDescription,
          candidateId,
          jobId,
          userId: req.user.id,
        });
        await prisma.resumeJob.update({
          where: { id: resumeJob.id },
          data: { status: "ready", screeningId: fallbackResult.id },
        });
        return res.status(201).json(fallbackResult);
      }
    }

    const result = await runInlineResumeParsing({
      resumeText,
      resumeUrl,
      jobDescription,
      candidateId,
      jobId,
      userId: req.user.id,
    });

    res.status(201).json(result);
  } catch (err) {
    handleError(res, err);
  }
}

/**
 * GET /api/screening/jobs/:resumeJobId
 * Returns status for an async FlowForge resume job (and screening result when ready).
 */
export async function getResumeJobStatus(req, res) {
  try {
    const job = await prisma.resumeJob.findUnique({ where: { id: req.params.resumeJobId } });
    if (!job) return res.status(404).json({ error: "Resume job not found" });

    await getCandidate(job.candidateId, req.user.id);

    let screening = null;
    if (job.status === "ready" && job.screeningId) {
      screening = await screeningService.getScreening(job.screeningId, req.user.id);
    }

    res.json({
      resumeJobId: job.id,
      candidateId: job.candidateId,
      status: job.status,
      error: job.error,
      screeningId: job.screeningId,
      screening,
    });
  } catch (err) {
    handleError(res, err);
  }
}

/**
 * POST /internal/jobs/parse-resume
 * FlowForge webhook callback. Protected by HMAC signature + 5-minute timestamp check.
 * Idempotent: duplicate calls for an already-ready job create no duplicate data.
 */
export async function handleParseResumeWebhook(req, res) {
  try {
    const check = verifyFlowForgeSignature({
      rawBody: req.rawBody ?? JSON.stringify(req.body || {}),
      timestamp: req.headers["x-flowforge-timestamp"],
      signature: req.headers["x-flowforge-signature"],
    });
    if (!check.ok) {
      return res.status(401).json({ error: check.reason });
    }

    const { resumeJobId } = req.body || {};
    if (!resumeJobId) {
      return res.status(400).json({ error: "resumeJobId is required" });
    }

    const job = await prisma.resumeJob.findUnique({ where: { id: resumeJobId } });
    if (!job) {
      return res.status(404).json({ error: "Resume job not found" });
    }

    // Idempotency: if already completed, return without re-parsing or duplicating
    if (job.status === "ready" && job.screeningId) {
      return res.status(200).json({ status: "ready", screeningId: job.screeningId, duplicate: true });
    }

    // Atomic claim so concurrent duplicate deliveries don't both parse
    const claimed = await prisma.resumeJob.updateMany({
      where: { id: resumeJobId, status: { in: ["queued", "failed"] } },
      data: { status: "processing", error: null },
    });
    if (claimed.count === 0) {
      const current = await prisma.resumeJob.findUnique({ where: { id: resumeJobId } });
      return res.status(200).json({
        status: current?.status || "processing",
        screeningId: current?.screeningId || null,
        duplicate: true,
      });
    }

    try {
      const result = await runInlineResumeParsing({
        resumeText: job.resumeText,
        resumeUrl: job.resumeUrl,
        jobDescription: job.jobDescription,
        candidateId: job.candidateId,
        jobId: job.jobId,
        userId: job.userId,
      });

      await prisma.resumeJob.update({
        where: { id: resumeJobId },
        data: { status: "ready", screeningId: result.id },
      });

      return res.status(200).json({ status: "ready", screeningId: result.id });
    } catch (parseErr) {
      await prisma.resumeJob.update({
        where: { id: resumeJobId },
        data: { status: "failed", error: parseErr.message || "Parsing failed" },
      });
      return res.status(500).json({ status: "failed", error: parseErr.message || "Parsing failed" });
    }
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