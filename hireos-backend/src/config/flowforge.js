// src/config/flowforge.js
import crypto from "crypto";

/**
 * Single feature-flag check for FlowForge async resume parsing.
 * Default is strictly false — must be explicitly set to "true".
 */
export function isFlowForgeEnabled() {
  return process.env.USE_FLOWFORGE === "true";
}

/**
 * Verify FlowForge HMAC-SHA256 webhook signature and reject stale timestamps (> 5 min).
 */
export function verifyFlowForgeSignature({
  rawBody,
  timestamp,
  signature,
  secret = process.env.FLOWFORGE_WEBHOOK_SECRET,
  nowSeconds = Math.floor(Date.now() / 1000),
}) {
  if (!secret) {
    return { ok: false, reason: "FLOWFORGE_WEBHOOK_SECRET not configured" };
  }
  if (!timestamp || !signature) {
    return { ok: false, reason: "Missing X-FlowForge-Timestamp or X-FlowForge-Signature" };
  }

  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > 300) {
    return { ok: false, reason: "Webhook timestamp is invalid or older than 5 minutes" };
  }

  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : String(rawBody ?? "");
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${bodyStr}`)
    .digest("hex");

  const provided = String(signature).replace(/^sha256=/i, "").trim();
  const expectedBuf = Buffer.from(expected, "hex");
  const providedBuf = Buffer.from(provided, "hex");

  if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return { ok: false, reason: "Invalid FlowForge HMAC signature" };
  }

  return { ok: true };
}

/**
 * Enqueue a resume-parsing webhook job on FlowForge.
 * Throws if FlowForge is unreachable or returns a non-2xx status.
 */
export async function enqueueResumeParseJob(resumeJobId) {
  const baseUrl = (process.env.FLOWFORGE_URL || "").replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error("FLOWFORGE_URL is not configured");
  }

  const callbackBase = (process.env.PUBLIC_APP_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/+$/, "");
  const webhookUrl = `${callbackBase}/internal/jobs/parse-resume`;

  const res = await fetch(`${baseUrl}/jobs`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": process.env.FLOWFORGE_API_KEY || "",
      "Idempotency-Key": `resume-parse-${resumeJobId}`,
    },
    body: JSON.stringify({
      type: "http_webhook",
      payload: {
        url: webhookUrl,
        method: "POST",
        body: { resumeJobId },
      },
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`FlowForge returned HTTP ${res.status}${text ? `: ${text}` : ""}`);
  }

  return res.json().catch(() => ({}));
}
