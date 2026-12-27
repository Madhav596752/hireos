import test from "node:test";
import assert from "node:assert/strict";

// Ensure required env vars exist before importing app modules
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-key-with-at-least-32-chars";
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://test:test@localhost:5432/test";
process.env.USE_FLOWFORGE = process.env.USE_FLOWFORGE || "false";

const screeningController = await import("../src/modules/screening/screening.controller.js");

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
  };
}

test("baseline: screenResume rejects missing candidateId with 400", async () => {
  const res = mockRes();
  await screeningController.screenResume({ body: {}, user: { id: "u-1" } }, res);
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { error: "candidateId is required" });
});

test("baseline: screenResume rejects missing resume text and PDF with 400", async () => {
  const res = mockRes();
  await screeningController.screenResume({ body: { candidateId: "c-1" }, user: { id: "u-1" } }, res);
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { error: "No resume text or PDF provided" });
});

test("baseline: generateInterviewQuestions rejects missing jobTitle with 400", async () => {
  const res = mockRes();
  await screeningController.generateInterviewQuestions({ body: {}, user: { id: "u-1" } }, res);
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { error: "jobTitle is required" });
});
