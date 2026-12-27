import test from "node:test";
import assert from "node:assert/strict";

// Ensure required env vars exist before importing app modules (no real DB is hit)
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-key-with-at-least-32-chars";
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://test:test@localhost:5432/test";

const { authenticate, signToken } = await import("../src/middleware/auth.js");
const { isCloudinaryConfigured, uploadResume, uploadAvatar } = await import("../src/config/cloudinary.js");
const { isSmtpConfigured, sendEmail } = await import("../src/config/mailer.js");
const authController = await import("../src/modules/auth/auth.controller.js");
const jobsController = await import("../src/modules/jobs/jobs.controller.js");
const candidatesController = await import("../src/modules/candidates/candidates.controller.js");
const screeningController = await import("../src/modules/screening/screening.controller.js");
const { bulkImportAndScreen } = await import("../src/modules/candidates/bulk-screen.service.js");

function mockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
  return res;
}

// ── Auth middleware ──────────────────────────────────────────────────────────
test("signToken + authenticate accepts a valid Bearer token", () => {
  const token = signToken({ id: "u-1", email: "a@b.com", role: "ADMIN", name: "Alice" });
  const req = { headers: { authorization: `Bearer ${token}` } };
  const res = mockRes();
  let calledNext = false;

  authenticate(req, res, () => {
    calledNext = true;
  });

  assert.equal(calledNext, true);
  assert.equal(req.user.id, "u-1");
  assert.equal(req.user.role, "ADMIN");
});

test("authenticate rejects missing Authorization header with 401", () => {
  const req = { headers: {} };
  const res = mockRes();
  let calledNext = false;

  authenticate(req, res, () => {
    calledNext = true;
  });

  assert.equal(calledNext, false);
  assert.equal(res.statusCode, 401);
});

// ── Sign up validation ───────────────────────────────────────────────────────
test("register rejects invalid email and short password", async () => {
  const badEmailRes = mockRes();
  await authController.register(
    { body: { name: "Alice", email: "not-an-email", password: "password123" } },
    badEmailRes
  );
  assert.equal(badEmailRes.statusCode, 400);

  const shortPwRes = mockRes();
  await authController.register(
    { body: { name: "Alice", email: "alice@example.com", password: "123" } },
    shortPwRes
  );
  assert.equal(shortPwRes.statusCode, 400);
});

// ── Job posting validation ───────────────────────────────────────────────────
test("createJob rejects missing required fields", async () => {
  const res = mockRes();
  await jobsController.createJob({ body: { title: "Engineer" }, user: { id: "u-1" } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /required/i);
});

test("updateJob rejects invalid status", async () => {
  const res = mockRes();
  await jobsController.updateJob(
    { params: { id: "j-1" }, body: { status: "INVALID_STATUS" }, user: { id: "u-1", role: "ADMIN" } },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /status must be one of/i);
});

// ── Candidates validation ────────────────────────────────────────────────────
test("createCandidate rejects missing or invalid fields", async () => {
  const res = mockRes();
  await candidatesController.createCandidate(
    { body: { name: "Bob", email: "bad-email", appliedFor: "Dev" }, user: { id: "u-1" } },
    res
  );
  assert.equal(res.statusCode, 400);
});

test("updateStage rejects invalid hiring stage", async () => {
  const res = mockRes();
  await candidatesController.updateStage(
    { params: { id: "c-1" }, body: { stage: "UNKNOWN" }, user: { id: "u-1" } },
    res
  );
  assert.equal(res.statusCode, 400);
});

test("bulkImportCandidates enforces 500-row limit", async () => {
  const rows = Array.from({ length: 501 }, (_, i) => ({
    name: `User ${i}`,
    email: `user${i}@example.com`,
  }));
  const res = mockRes();
  await candidatesController.bulkImportCandidates({ body: { candidates: rows }, user: { id: "u-1" } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /500/);
});

// ── Resume screening validation & upload helper ──────────────────────────────
test("screenResume rejects missing candidateId and missing resume", async () => {
  const noCandRes = mockRes();
  await screeningController.screenResume({ body: {}, user: { id: "u-1" } }, noCandRes);
  assert.equal(noCandRes.statusCode, 400);

  const noResumeRes = mockRes();
  await screeningController.screenResume(
    { body: { candidateId: "c-1" }, user: { id: "u-1" } },
    noResumeRes
  );
  assert.equal(noResumeRes.statusCode, 400);
  assert.match(noResumeRes.body.error, /no resume/i);
});

test("cloudinary helpers report unconfigured cleanly without crashing", () => {
  delete process.env.CLOUDINARY_CLOUD_NAME;
  delete process.env.CLOUDINARY_API_KEY;
  delete process.env.CLOUDINARY_API_SECRET;
  assert.equal(isCloudinaryConfigured(), false);
  assert.ok(uploadResume);
  assert.ok(uploadAvatar);
});

test("bulkImportAndScreen rejects missing userId", async () => {
  await assert.rejects(
    () => bulkImportAndScreen({ rows: [{ name: "Test", email: "t@example.com" }] }),
    (err) => err.status === 401
  );
});

test("mailer skips cleanly when SMTP creds are missing", async () => {
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  assert.equal(isSmtpConfigured(), false);
  const res = await sendEmail({ to: "a@example.com", subject: "Hi", html: "<p>Hi</p>" });
  assert.equal(res.sent, false);
});
