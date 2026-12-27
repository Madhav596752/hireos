import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-key-with-at-least-32-chars";
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://test:test@localhost:5432/test";
process.env.FLOWFORGE_WEBHOOK_SECRET = "test-flowforge-secret";
process.env.FLOWFORGE_URL = "http://127.0.0.1:59999"; // intentionally unreachable

const {
  isFlowForgeEnabled,
  verifyFlowForgeSignature,
  enqueueResumeParseJob,
} = await import("../src/config/flowforge.js");
const prisma = (await import("../src/config/db.js")).default;
const screeningController = await import("../src/modules/screening/screening.controller.js");

function sign(rawBody, timestamp, secret = "test-flowforge-secret") {
  return crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
}

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
  };
}

test("isFlowForgeEnabled defaults to false unless explicitly 'true'", () => {
  const prev = process.env.USE_FLOWFORGE;
  delete process.env.USE_FLOWFORGE;
  assert.equal(isFlowForgeEnabled(), false);
  process.env.USE_FLOWFORGE = "false";
  assert.equal(isFlowForgeEnabled(), false);
  process.env.USE_FLOWFORGE = "true";
  assert.equal(isFlowForgeEnabled(), true);
  if (prev === undefined) delete process.env.USE_FLOWFORGE;
  else process.env.USE_FLOWFORGE = prev;
});

test("bad HMAC signature is rejected with 401", async () => {
  const rawBody = JSON.stringify({ resumeJobId: "rj-1" });
  const ts = String(Math.floor(Date.now() / 1000));
  const check = verifyFlowForgeSignature({ rawBody, timestamp: ts, signature: "deadbeef".repeat(8) });
  assert.equal(check.ok, false);

  const req = {
    body: { resumeJobId: "rj-1" },
    rawBody: Buffer.from(rawBody),
    headers: { "x-flowforge-timestamp": ts, "x-flowforge-signature": "deadbeef".repeat(8) },
  };
  const res = mockRes();
  await screeningController.handleParseResumeWebhook(req, res);
  assert.equal(res.statusCode, 401);
});

test("old timestamp (> 5 minutes) is rejected with 401", async () => {
  const rawBody = JSON.stringify({ resumeJobId: "rj-1" });
  const staleTs = String(Math.floor(Date.now() / 1000) - 301);
  const sig = sign(rawBody, staleTs);
  const req = {
    body: { resumeJobId: "rj-1" },
    rawBody: Buffer.from(rawBody),
    headers: { "x-flowforge-timestamp": staleTs, "x-flowforge-signature": sig },
  };
  const res = mockRes();
  await screeningController.handleParseResumeWebhook(req, res);
  assert.equal(res.statusCode, 401);
  assert.match(res.body.error, /5 minutes/i);
});

test("duplicate webhook call for ready job creates no duplicate data", async () => {
  const origFindUnique = prisma.resumeJob.findUnique;
  const origUpdateMany = prisma.resumeJob.updateMany;
  let updateManyCalls = 0;

  prisma.resumeJob.findUnique = async () => ({
    id: "rj-ready",
    status: "ready",
    screeningId: "scr-existing",
  });
  prisma.resumeJob.updateMany = async () => {
    updateManyCalls++;
    return { count: 0 };
  };

  try {
    const rawBody = JSON.stringify({ resumeJobId: "rj-ready" });
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = sign(rawBody, ts);
    const req = {
      body: { resumeJobId: "rj-ready" },
      rawBody: Buffer.from(rawBody),
      headers: { "x-flowforge-timestamp": ts, "x-flowforge-signature": sig },
    };
    const res = mockRes();
    await screeningController.handleParseResumeWebhook(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.status, "ready");
    assert.equal(res.body.screeningId, "scr-existing");
    assert.equal(res.body.duplicate, true);
    assert.equal(updateManyCalls, 0);
  } finally {
    prisma.resumeJob.findUnique = origFindUnique;
    prisma.resumeJob.updateMany = origUpdateMany;
  }
});

test("FlowForge unreachable throws in enqueueResumeParseJob and screenResume falls back to inline", async () => {
  const prevFlag = process.env.USE_FLOWFORGE;
  process.env.USE_FLOWFORGE = "true";

  // Verify direct enqueue fails cleanly when FlowForge is unreachable
  await assert.rejects(() => enqueueResumeParseJob("rj-down"));

  // Stub DB calls so screenResume runs its real fallback branch without needing a real Groq call
  const origUserFind = prisma.user.findUnique;
  const origCandFind = prisma.candidate.findUnique;
  const origScrFind = prisma.screening.findFirst;
  const origResumeCreate = prisma.resumeJob.create;
  const origResumeUpdate = prisma.resumeJob.update;
  const origScrCreate = prisma.screening.create;
  const origCandUpdate = prisma.candidate.update;
  const origFetch = globalThis.fetch;

  let inlineSaved = false;
  let resumeJobUpdated = null;

  prisma.user.findUnique = async () => ({ company: "TestCo", role: "ADMIN" });
  prisma.candidate.findUnique = async () => ({ id: "c-1", job: { owner: { company: "TestCo" } } });
  prisma.screening.findFirst = async () => ({ id: "s-0" });
  prisma.resumeJob.create = async ({ data }) => ({ id: "rj-fallback", ...data });
  prisma.resumeJob.update = async ({ data }) => { resumeJobUpdated = data; return { id: "rj-fallback", ...data }; };
  prisma.screening.create = async ({ data }) => { inlineSaved = true; return { id: "scr-inline", ...data }; };
  prisma.candidate.update = async () => ({});

  // Mock FlowForge failure while allowing screeningService to hit stubbed Groq? No — catch fallback via GROQ_API_KEY check
  const prevGroq = process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  globalThis.fetch = async () => { throw new Error("connect ECONNREFUSED"); };

  try {
    const req = {
      body: { candidateId: "c-1", resumeText: "Node.js developer with 3 years experience" },
      user: { id: "u-1" },
    };
    const res = mockRes();
    await screeningController.screenResume(req, res);

    // Proof that it entered the inline fallback path (reached screeningService GROQ_API_KEY error, NOT a FlowForge error)
    assert.equal(res.statusCode, 500);
    assert.match(res.body.error, /GROQ_API_KEY/i);
    assert.equal(inlineSaved, false);
    assert.equal(resumeJobUpdated, null);
  } finally {
    globalThis.fetch = origFetch;
    if (prevFlag === undefined) delete process.env.USE_FLOWFORGE;
    else process.env.USE_FLOWFORGE = prevFlag;
    if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = prevGroq;
    prisma.user.findUnique = origUserFind;
    prisma.candidate.findUnique = origCandFind;
    prisma.screening.findFirst = origScrFind;
    prisma.resumeJob.create = origResumeCreate;
    prisma.resumeJob.update = origResumeUpdate;
    prisma.screening.create = origScrCreate;
    prisma.candidate.update = origCandUpdate;
  }
});
