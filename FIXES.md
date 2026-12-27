# HireOS — FIXES.md

This log records every bug found and fixed during the repair pass, explained in plain language.

> **Note on git commits:** This folder had no `.git` repository (it looks like a downloaded zip archive), so changes were applied directly in small ordered steps instead of initializing a new git repo unasked.

---

## 1. Backend Install Failed Due to Unused / Conflicting Dependencies
- **Files:** `hireos-backend/package.json`, `hireos-backend/src/config/cloudinary.js`, `hireos-backend/src/modules/screening/screening.controller.js`, `hireos-backend/src/modules/auth/auth.controller.js`
- **What broke:** Running a normal `npm install` or `npm ci` in `hireos-backend` failed with peer-dependency errors.
- **Why:**
  1. `resend` (not imported anywhere in the app) pulled in `@react-email/render`, which demands `react` and `react-dom` inside a Node backend.
  2. `multer-storage-cloudinary@4.0.0` requires `cloudinary@^1.21.0`, which conflicts with `cloudinary@^2.5.1`.
  3. `@google/generative-ai`, `ioredis`, `zod`, and `node-fetch` were unused or unnecessary (Node 18+ has built-in `fetch`).
- **How we fixed it:**
  - Removed the unused/conflicting packages from `hireos-backend/package.json`.
  - Replaced `multer-storage-cloudinary` with `multer.memoryStorage()` and a small `uploadBufferToCloudinary()` helper using Cloudinary v2 directly.
  - Updated `screening.controller.js` to parse uploaded PDF buffers straight from memory (no unnecessary Cloudinary upload + re-download round-trip), and only archive PDFs to Cloudinary when credentials are configured.
  - Updated `auth.controller.js` (`uploadAvatar`) to upload the buffer via Cloudinary v2 and return a clear `503` if Cloudinary is not configured.

## 2. Missing Company-Isolation Checks on Candidates, Screenings & Bulk Screen
- **Files:** `hireos-backend/src/modules/candidates/candidates.service.js`, `candidates.controller.js`, `bulk-screen.service.js`, `hireos-backend/src/modules/screening/screening.service.js`, `screening.controller.js`
- **What broke:** An authenticated user from Company A who knew a candidate or screening ID from Company B could read, modify, delete, or change the stage of that record.
- **Why:** `updateCandidate`, `updateStage`, `deleteCandidate`, `listScreenings`, and `getScreening` did not filter by company; `getCandidate` skipped its check when `candidate.job` was `null`; and `bulkImportAndScreen` checked for duplicate emails globally.
- **How we fixed it:** Passed `req.user.id` into all of these functions and enforced company-scope checks via the linked job's owner or the screening creator's company.

## 3. Minor Backend Bugs
- **Files:** `hireos-backend/src/modules/team/team.service.js`, `hireos-backend/src/modules/candidates/candidates.service.js`, `hireos-backend/src/modules/candidates/bulk-screen.service.js`
- **What broke / why:**
  1. `inviteMember` had an unreachable `return user;` after the real return statement.
  2. `bulkCreateCandidates` called `prisma.candidate.create()` and then ran an extra `findFirst({ where: { email } })` query instead of using the created row.
  3. `bulkImportAndScreen` passed `userId: userId || null` to `prisma.screening.create()`, even though `Screening.userId` is non-nullable in `schema.prisma`.
- **How we fixed it:** Removed the unreachable line, reused the `created` object directly, and required a valid `userId` in `bulkImportAndScreen`.

## 4. Incomplete `.env.example` and Stale `README.md`
- **Files:** `hireos-backend/.env.example`, `README.md`
- **What broke:** `.env.example` omitted `CLOUDINARY_*` and `SMTP_*` variables, and `README.md` documented a nonexistent `Messages` module, wrong `VITE_API_URL` (missing `/api`), and unused flags (`EMAIL_ENABLED`, `REDIS_ENABLED`).
- **How we fixed it:** Updated both files to match the actual codebase and env vars.

## 5. Keep-Alive Timer Prevented Clean Process Exit in Tests/Scripts
- **Files:** `hireos-backend/src/config/db.js`
- **What broke:** `setInterval(...)` keep-alive query kept Node's event loop alive even in non-server scripts or test runners.
- **How we fixed it:** Chained `.unref()` onto the interval so the HTTP server still keeps it running, while tests/CLI tools exit cleanly.

## 6. Added Core Flow Tests
- **Files:** `hireos-backend/tests/core-flow.test.js`, `hireos-backend/package.json`
- **What we added:** A zero-dependency Node test suite (`npm test` using `node --test`) covering JWT auth middleware, signup validation, job creation/update validation, candidate validation/stage/bulk-limit checks, resume screening validation, Cloudinary unconfigured behavior, and `bulkImportAndScreen` auth guard.

## 7. Retired Groq Model (`llama-3.3-70b-versatile` → `openai/gpt-oss-120b`)
- **Files:** `hireos-backend/src/modules/screening/screening.service.js`, `hireos-backend/src/modules/candidates/bulk-screen.service.js`, `hireos-backend/.env.example`
- **What broke:** Live end-to-end test returned HTTP `502` from `/api/screening/screen` with Groq error `model_not_found` for `llama-3.3-70b-versatile`.
- **Why:** That model is no longer available on the Groq account (listing `/openai/v1/models` confirmed `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`, etc.).
- **How we fixed it:** Switched all Groq chat calls to `process.env.GROQ_MODEL || "openai/gpt-oss-120b"` and documented `GROQ_MODEL` in `.env.example`.

## 8. Unified All Email Senders onto SMTP
- **Files:** `hireos-backend/src/config/mailer.js` (new), `auth.service.js`, `interviews.service.js`, `team.service.js`, `bulk-screen.service.js`, `.env.example`
- **What broke:** Password reset, team invites, and interview invites used Brevo HTTP API (`BREVO_API_KEY`), while `bulk-import-and-screen` used Nodemailer SMTP (`SMTP_*`). Setting only SMTP left 3 email flows silently skipped.
- **How we fixed it:** Created a shared `sendEmail()` helper using Nodemailer + SMTP in `src/config/mailer.js` and updated all 4 services to use it. Removed `BREVO_*` from `.env.example`.

## 9. Replaced Dashboard Demo Charts with Live DB Queries
- **Files:** `hireos-backend/src/modules/dashboard/dashboard.controller.js`, `hireos-frontend/src/pages/Dashboard.jsx`
- **What broke:** The Dashboard's AreaChart (`FUNNEL_DATA`) and PieChart (`SOURCE_DATA`) displayed static hardcoded data from `src/data/dummy.js` labeled "Demo data".
- **How we fixed it:** Computed real company-scoped `funnelData` (last 6 months of `applied`, `screened`, `interviewed`, `offered`) and `stageBreakdown` (real count & % per hiring stage) inside `GET /api/dashboard/stats`. Wired `Dashboard.jsx` to both fields with clean empty states and removed its `dummy.js` import.

## 10. Cleanup & Security Pass
- **Files:** `screening.controller.js`, `candidates.service.js`, `interviews.service.js`, `app.js`, `team.service.js`, deleted `config/redis.js`
- **Fixes applied:**
  1. Added company-isolation check (`getCandidate(candidateId, req.user.id)`) in `POST /api/screening/screen` (after input presence validation) so users cannot screen or overwrite another company's candidate.
  2. Added company-isolation check on `jobId` in `createCandidate` so users cannot link candidates to another company's job.
  3. Fixed `scheduleInterview` isolation when a candidate has no linked job (`jobId: null`).
  4. Added `authLimiter` to `/api/auth/forgot-password` and `/api/auth/reset-password` to prevent email spam / token brute-forcing.
  5. Masked unexpected `500` error messages in `app.js`'s global error handler so internal details are logged server-side only.
  6. Removed dead code: deleted unused `src/config/redis.js`, removed unused `semanticSearch()` in `candidates.service.js`, and cleaned up a stale Brevo comment in `team.service.js`.

## Remaining Warning (Not Yet Upgraded)
- `multer@1.4.5-lts.2` prints a deprecation warning during `npm install` (suggests upgrading to Multer 2.x). Left on 1.x to keep changes minimal until you confirm you want a major Multer upgrade.
