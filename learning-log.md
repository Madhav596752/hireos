# HireOS — Learning & Debugging Log (`learning-log.md`)

> Every real bug we hit while reviving HireOS — what happened, why it broke, how we fixed it, and what I learned.

---

### Entry 1 — Read-Only Audit Before Touching Code
- **What we did:** Inspected folder structure, `package.json` files, `.env.example`, Prisma schema, and every backend route before modifying anything.
- **Lesson learned:** Never blindly run upgrades on an old repo. Always audit first and write down what currently exists (`CURRENT_BEHAVIOUR.md`) so you can tell if a fix broke something.

### Entry 2 — Broken `npm install` (Peer Dependency Conflicts)
- **Symptom:** `npm ci` failed with `ERESOLVE` errors asking for `react` inside a Node.js backend, and expecting `cloudinary@^1.21.0`.
- **Root cause:**
  - `resend` (unused!) depended on `@react-email/render`, which requires React peer deps.
  - `multer-storage-cloudinary@4.0.0` only supports Cloudinary v1, not v2.
- **Fix:** Removed unused packages (`resend`, `@google/generative-ai`, `ioredis`, `node-fetch`, `zod`), replaced `multer-storage-cloudinary` with `multer.memoryStorage()` + Cloudinary v2 `upload_stream()`.
- **Lesson learned:** Remove unused dependencies early. Reading the `ERESOLVE` message tells you *exactly* which package caused the chain.

### Entry 3 — Avoiding Unnecessary Cloud Round-Trips for PDFs
- **Symptom:** Resume screening uploaded a PDF to Cloudinary and then immediately re-downloaded it over HTTP just to run `pdf-parse`.
- **Fix:** Parse `req.file.buffer` directly in RAM first; only upload to Cloudinary afterward for archiving if credentials are set.
- **Lesson learned:** Don't send bytes out over the network and back when you already have them in memory.

### Entry 4 — Multi-Tenant Company Isolation Gaps
- **Symptom:** Some candidate & screening endpoints (`updateCandidate`, `updateStage`, `deleteCandidate`, `listScreenings`, `getScreening`, `bulkImportAndScreen`) did not enforce company scoping.
- **Fix:** Passed `req.user.id` into those service functions and verified the record belongs to the requester's company (via linked job owner or screening creator).
- **Lesson learned:** Always check **every** single endpoint (read, update, delete, list) for tenant isolation — not just `list`.

### Entry 5 — `setInterval` Hanging Node Tests
- **Symptom:** `db.js` had a 4-minute keep-alive `setInterval` for Neon cold starts, which keeps Node's event loop alive even when running unit tests or scripts.
- **Fix:** Chained `.unref()` onto the interval.
- **Lesson learned:** In Node.js, background timers that shouldn't keep a process alive by themselves should use `.unref()`.

### Entry 6 — Retired AI Model Caught Only by Live Testing
- **Symptom:** Everything passed syntax checks and unit tests, but the live end-to-end test returned HTTP `502` from Groq: `llama-3.3-70b-versatile` → `model_not_found`.
- **Fix:** Queried Groq's `/openai/v1/models` endpoint, confirmed `openai/gpt-oss-120b` is available, made the model configurable via `process.env.GROQ_MODEL`, and re-ran the full end-to-end test (`matchScore: 90`, `5` questions, `PASSED`).
- **Lesson learned:** Unit tests don't catch external API changes. Always run a real smoke test against live services, and put model names in `.env` so they're easy to swap.

### Entry 7 — Split Email Providers (Brevo vs SMTP)
- **Symptom:** User configured Gmail SMTP (`SMTP_*`), which verified cleanly — but password reset, team invites, and interview invites still checked `BREVO_API_KEY`, so 3 out of 4 email flows wouldn't send.
- **Fix:** Built one shared `src/config/mailer.js` helper using Nodemailer + SMTP, switched all 4 modules to it, and sent a real test email (`{ sent: true }`).
- **Lesson learned:** Keep one shared utility for cross-cutting concerns (like email) instead of duplicating HTTP/SMTP code inside 4 different services.

### Entry 8 — Secret Hygiene Check
- **What we did:** Scanned all source files, tests, docs, and `.env.example` files after configuration to confirm zero real emails, passwords, API keys, or DB URLs leaked into code.
- **Result:** `0 matches found in code/docs/examples.`
- **Lesson learned:** Keep secrets strictly in `.env` (gitignored) and use `.env.example` with placeholders only. Remember to replace placeholder `JWT_SECRET` before deploying.
