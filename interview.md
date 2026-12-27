# HireOS — Interview Prep Guide (`interview.md`)

> Short, honest, beginner-friendly revision notes for explaining your internship project in interviews.

---

## 1. How to Introduce HireOS

### 30-Second Pitch
> "HireOS is a full-stack AI recruitment portal built with React, Node.js/Express, Prisma, PostgreSQL, and Groq AI. HR teams can post jobs, track candidates through a hiring pipeline, upload or paste resumes to get an AI match score and tailored interview questions, and schedule interviews with automatic email invites."

### 2-Minute Walkthrough (Order to Speak In)
1. **Problem:** Recruiters waste hours manually reading PDFs and juggling spreadsheets.
2. **Solution:** One multi-tenant workspace with RBAC (`ADMIN`, `HR`, `RECRUITER`), pipeline stages (`NEW` → `SCREENED` → `INTERVIEW` → `OFFER` → `HIRED` / `REJECTED`), AI resume scoring, and interview scheduling.
3. **Architecture:** React + Vite frontend → Express REST API (JWT + live RBAC) → Neon PostgreSQL via Prisma → Groq LLM (`openai/gpt-oss-120b`) + Cloudinary (files) + Gmail SMTP (emails).
4. **Hardest lesson:** Debugging real-world integration issues — peer-dependency conflicts, a retired AI model name, split email providers, and multi-tenant data isolation bugs.

---

## 2. How Real Users Use HireOS

| User Role | What They Do Day-to-Day | Permissions |
| --- | --- | --- |
| **Company Admin (`ADMIN`)** | Signs up the company, invites HR & Recruiters, promotes/removes members, manages all jobs/candidates in their company. | Full access inside **their own** company |
| **HR (`HR`)** | Posts/edits jobs, invites Recruiters/HR, deletes candidates, screens resumes, schedules interviews. | Cannot promote/remove `ADMIN` or change own role |
| **Recruiter (`RECRUITER`)** | Adds candidates, imports CSVs, screens resumes, moves stages, schedules interviews, views jobs. | Cannot edit/delete jobs, delete candidates, or manage team |
| **Candidate (external)** | Doesn't log in — receives email invites for interviews or shortlist notifications. | Email only |

---

## 3. Real Problems Users Hit & How We Solve Them

| Real-World Problem | What Happened | How We Solved / Approach It |
| --- | --- | --- |
| **Scanned/image PDF uploaded** | `pdf-parse` returns empty text because there is no text layer. | Return a clear `400` asking the user to paste plain text. *(Next step: add OCR like Tesseract.)* |
| **AI returns invalid JSON or wraps it in markdown** | LLMs sometimes add ```` ```json ```` fences or extra text. | Strip markdown fences, then safely slice between first `{` and last `}` using `indexOf` (avoids slow ReDoS regexes). |
| **AI model retired / renamed** | `llama-3.3-70b-versatile` started returning `404 model_not_found`. | Made the model configurable via `GROQ_MODEL` env var defaulting to `openai/gpt-oss-120b` (verified against Groq's `/models` endpoint). |
| **Duplicate or disappearing manual candidates** | Manual candidates had no `jobId`, so company-scoped filters hid them! | Wrapped `createCandidate` in a Prisma transaction that also creates a lightweight `Screening` marker linked to the user's company. |
| **Cross-company data leak risk** | Some update/delete/screening routes didn't check `company`. | Reused `getCandidate(id, requesterId)` and added company checks to `listScreenings`, `getScreening`, and `bulkImportAndScreen`. |
| **Email delivery fails silently** | Previously, 3 flows used Brevo API and 1 used SMTP; when Brevo key was empty, emails didn't send. | Unified all 4 email flows onto one `sendEmail()` helper using Nodemailer + SMTP, returning `{ sent, reason }` instead of crashing. |
| **Bulk screening times out** | `POST /api/candidates/bulk-import-and-screen` runs AI + emails in a loop inside a single HTTP request (~2–8 sec/row). | **Honest interview answer:** "Right now it's synchronous. To scale it, I'd move it to a background queue (e.g. BullMQ + Redis), return `202 Accepted` with a job ID, and let the UI poll progress." |
| **Free-tier Postgres cold start** | Neon sleeps when idle; first query can fail or lag. | `db.js` retries connection 5 times on startup and sends a keep-alive `SELECT 1` every 4 minutes (with `.unref()` so tests exit cleanly). |
| **Demoted user keeps old access** | JWT still says `ADMIN` until it expires. | `rbac.js` re-queries `users.role` in PostgreSQL on every protected request. |

---

## 4. Top 15 Interview Q&A (Short Answers)

1. **Why JWT instead of sessions?**
   JWT is stateless — the server verifies the signature with `JWT_SECRET` without storing session objects in RAM or Redis. We still check `role` in the DB inside `rbac.js` so role changes apply immediately.
2. **How do you store passwords safely?**
   Hashed with `bcryptjs` (salt rounds = `10`). Plaintext passwords are never stored or returned.
3. **Why did you remove `multer-storage-cloudinary`?**
   It requires `cloudinary@^1.x`, which broke `npm install` alongside `cloudinary@^2.x`. Switching to `multer.memoryStorage()` + `upload_stream()` fixed the install and let `pdf-parse` read PDFs directly from memory without downloading them back.
4. **Why Groq AI?**
   Very fast inference, OpenAI-compatible SDK, and free-tier access for prototyping resume scoring and structured JSON output.
5. **What happens if `GROQ_API_KEY` hits a rate limit (`429`)?**
   `screening.service.js` catches `429` and returns a clear user-friendly message instead of crashing.
6. **How do you handle CORS & security basics?**
   `helmet` headers, explicit CORS origin allow-list (`localhost:5173`, Netlify URL, `FRONTEND_URL`), `express-rate-limit` (`500/15m` global, `30/15m` on login/register), `no-store` cache headers on `/api`, and bcrypt password hashing.
7. **How do you prevent someone from signing up as `ADMIN`?**
   The server ignores any `role` field in `req.body`. Only the first user of a new named company becomes `ADMIN`; everyone else starts as `RECRUITER`.
8. **Why do you use Prisma?**
   Type-safe queries, easy relational includes, clean schema (`schema.prisma`), and automatic SQL parameterization (prevents SQL injection).
9. **What is the biggest bottleneck in your app right now?**
   `bulk-import-and-screen` runs sequentially inside an HTTP request. Next improvement: background worker queue + Redis + retries.
10. **Are your Dashboard charts real data?**
    The KPI cards (Total Applicants, Active Interviews, Hires this Quarter, Open Jobs) and Recent Activity are **real DB queries**. The 4 Recharts graphs use static demo data labeled "Demo data" — honest to mention!
11. **How did you test your project?**
    Automated unit tests (`npm test` via Node's built-in `node --test`, 12/12 passing) for auth middleware, input validation, upload guards, and mailer fallback — plus a live end-to-end smoke test against Neon PostgreSQL, Groq AI, and Gmail SMTP.
12. **What is `pgvector` doing in `schema.prisma`?**
    It adds a `vector(768)` column on `Candidate` prepared for future semantic search, though the route and embedding generator aren't wired up yet.
13. **Why did `npm install` fail before?**
    Two conflicts: unused `resend` pulled in React peer deps, and `multer-storage-cloudinary` conflicted with Cloudinary v2. Removing unused deps and using memory storage fixed it cleanly.
14. **How does the frontend know when a token expires?**
    In `src/api/client.js`, any non-auth endpoint returning `401` clears `localStorage` and redirects to `/login`.
15. **What would you improve next with 2 more weeks?**
    1) Background queue (BullMQ + Redis) for bulk AI screening & emails,
    2) Real DB aggregations for dashboard charts,
    3) Replace deprecated `multer@1.x` with `2.x`,
    4) Add OCR for scanned PDFs,
    5) Add real integration tests with a test database.
