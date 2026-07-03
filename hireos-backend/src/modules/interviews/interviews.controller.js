// src/modules/interviews/interviews.controller.js
import * as interviewsService from "./interviews.service.js";

function handleError(res, err) {
  console.error("[Interviews Error]", err);
  return res.status(err.status || 500).json({ error: err.message || "Internal server error" });
}

const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i;

/** POST /api/interviews */
export async function scheduleInterview(req, res) {
  try {
    const { candidateId, title, date, duration, type, notes, meetingUrl } = req.body;
    if (!candidateId) return res.status(400).json({ error: "candidateId is required" });
    if (!title?.trim())       return res.status(400).json({ error: "title is required" });
    if (!date)        return res.status(400).json({ error: "date is required" });

    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({ error: "Please provide a valid date" });
    }
    if (parsedDate < new Date(Date.now() - 60 * 1000)) {
      return res.status(400).json({ error: "Interview date/time cannot be in the past" });
    }
    if (duration !== undefined && (isNaN(+duration) || +duration <= 0)) {
      return res.status(400).json({ error: "Duration must be a positive number of minutes" });
    }
    if (meetingUrl && !URL_RE.test(meetingUrl.trim())) {
      return res.status(400).json({ error: "Please provide a valid meeting URL (starting with http:// or https://)" });
    }

    const interview = await interviewsService.scheduleInterview(
      { candidateId, title, date, duration, type, notes, meetingUrl },
      req.user.id
    );
    res.status(201).json(interview);
  } catch (err) {
    handleError(res, err);
  }
}

/** GET /api/interviews */
export async function listInterviews(req, res) {
  try {
    const { candidateId, status } = req.query;
    const interviews = await interviewsService.listInterviews({
      recruiterId: req.user.id,
      candidateId,
      status,
    });
    res.json(interviews);
  } catch (err) {
    handleError(res, err);
  }
}

/** GET /api/interviews/:id */
export async function getInterview(req, res) {
  try {
    const interview = await interviewsService.getInterview(req.params.id, req.user.id);
    res.json(interview);
  } catch (err) {
    handleError(res, err);
  }
}

/** PATCH /api/interviews/:id */
export async function updateInterview(req, res) {
  try {
    const { title, date, duration, meetingUrl, status } = req.body;
    if (title !== undefined && !title.trim()) {
      return res.status(400).json({ error: "title cannot be empty" });
    }
    if (date !== undefined) {
      const parsedDate = new Date(date);
      if (isNaN(parsedDate.getTime())) {
        return res.status(400).json({ error: "Please provide a valid date" });
      }
    }
    if (duration !== undefined && (isNaN(+duration) || +duration <= 0)) {
      return res.status(400).json({ error: "Duration must be a positive number of minutes" });
    }
    if (meetingUrl && !URL_RE.test(meetingUrl.trim())) {
      return res.status(400).json({ error: "Please provide a valid meeting URL (starting with http:// or https://)" });
    }
    const VALID_STATUSES = ["scheduled", "completed", "cancelled"];
    if (status && !VALID_STATUSES.includes(String(status).toLowerCase())) {
      return res.status(400).json({ error: `status must be one of: ${VALID_STATUSES.join(", ")}` });
    }
    const interview = await interviewsService.updateInterview(
      req.params.id,
      req.body,
      req.user.id
    );
    res.json(interview);
  } catch (err) {
    handleError(res, err);
  }
}

/** DELETE /api/interviews/:id */
export async function deleteInterview(req, res) {
  try {
    const result = await interviewsService.deleteInterview(req.params.id, req.user.id);
    res.json(result);
  } catch (err) {
    handleError(res, err);
  }
}
