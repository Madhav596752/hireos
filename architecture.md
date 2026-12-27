# HireOS — Architecture Guide (`architecture.md`)

> Written in simple words so you can explain every piece of HireOS clearly in an interview — even without memorizing jargon.

---

## 1. Big Picture: How HireOS Fits Together

Think of HireOS like a restaurant:
- **React Frontend (`hireos-frontend`)** = the **dining room & menu** (what HR users see and click).
- **Express Backend (`hireos-backend`)** = the **waiter & kitchen manager** (checks who you are, validates your request, talks to services).
- **PostgreSQL on Neon + Prisma** = the **notebook / filing cabinet** where jobs, candidates, users, interviews, and AI reports live permanently.
- **Groq AI (`openai/gpt-oss-120b`)** = the **smart assistant** that reads resumes and scores them.
- **Cloudinary** = the **cloud locker** for storing avatar images and archiving PDF resumes.
- **Gmail SMTP (Nodemailer)** = the **postal service** that delivers invites and reset emails.

```mermaid
flowchart LR
    U["HR User (Browser)"] --> FE["React + Vite Frontend (:5173)"]
    FE -- "HTTP + JWT Bearer Token" --> BE["Express API Backend (:5000)"]
    BE -- "Prisma ORM" --> DB["PostgreSQL (Neon + pgvector)"]
    BE -- "groq-sdk" --> AI["Groq AI (openai/gpt-oss-120b)"]
    BE -- "upload_stream (v2)" --> CL["Cloudinary Storage"]
    BE -- "Nodemailer SMTP" --> EM["Gmail SMTP Server"]
```

---

## 2. Folder Structure (Quick Map)

```text
hireos-master/
├── hireos-backend/
│   ├── prisma/
│   │   ├── schema.prisma      # Database tables & relationships
│   │   └── seed.js            # Demo company + 3 demo users
│   ├── src/
│   │   ├── app.js             # Express entry point, CORS, Helmet, rate limits, routes
│   │   ├── config/
│   │   │   ├── db.js          # Prisma client + retry + keep-alive query
│   │   │   ├── cloudinary.js  # Multer memory storage + Cloudinary v2 upload helper
│   │   │   └── mailer.js      # Shared Nodemailer SMTP email sender
│   │   ├── middleware/
│   │   │   ├── auth.js        # Verifies JWT token
│   │   │   └── rbac.js        # Re-checks user role from DB on every request
│   │   └── modules/
│   │       ├── auth/          # Register, login, profile, avatar, password reset
│   │       ├── jobs/          # Create, list, edit, delete jobs
│   │       ├── candidates/    # CRUD, stages, CSV import, bulk AI screen, recommendations
│   │       ├── screening/     # AI resume scoring & interview question generation
│   │       ├── interviews/    # Schedule, edit, list, delete interviews + email invites
│   │       ├── dashboard/     # KPI counts & schedule overview
│   │       └── team/          # List, invite, resend invite, role change, remove
│   └── tests/
│       └── core-flow.test.js  # Automated unit tests (node --test)
└── hireos-frontend/
    └── src/
        ├── api/               # Thin wrappers around fetch() (client.js)
        ├── context/           # AuthContext.jsx (stores user & token in localStorage)
        ├── components/        # Reusable shadcn/ui & layout components
        └── pages/             # Dashboard, Jobs, Candidates, ResumeScreening, Scheduler, Settings
```

---

## 3. How Authentication & Authorization Work

**Two separate questions:**
1. **Authentication ("Who are you?")** → Checked by `auth.js` using a **JWT (JSON Web Token)**.
2. **Authorization ("Are you allowed to do this?")** → Checked by `rbac.js` by checking the user's **live role** (`ADMIN`, `HR`, `RECRUITER`) **in the database**.

```mermaid
flowchart TD
    A["User enters email + password"] --> B["POST /api/auth/login"]
    B --> C["bcrypt.compare() checks password hash in DB"]
    C -- "Wrong" --> D["401 Invalid credentials"]
    C -- "Match" --> E["Server signs JWT (expires in 1d)"]
    E --> F["Frontend stores token in localStorage"]
    F --> G["Later request sends Authorization: Bearer <token>"]
    G --> H["authenticate middleware verifies signature & expiry"]
    H -- "Invalid / expired" --> I["401 -> Frontend redirects to /login"]
    H -- "Valid" --> J["rbac middleware fetches live role from DB"]
    J -- "Role allowed" --> K["Controller runs"]
    J -- "Role too low" --> L["403 Forbidden"]
```

**Why re-check the role in the DB instead of trusting the JWT?**
Because a JWT stays valid until it expires (`1d`). If an Admin demotes or removes a user right now, re-checking the DB makes that change take effect on their **very next request**.

**Why is the first signup for a new company `ADMIN`?**
In `auth.service.js`, the server **never** trusts a `role` sent from the frontend. If you provide a company name that doesn't exist yet, you become `ADMIN`. Everyone joining an existing company (or leaving company blank) starts as `RECRUITER`.

---

## 4. How Forgot / Reset Password Works

```mermaid
flowchart LR
    A["User enters email on /forgot-password"] --> B["POST /api/auth/forgot-password"]
    B --> C{"Email exists?"}
    C -- "Yes" --> D["Sign 15-min JWT with type: password_reset"]
    D --> E["Send link via Gmail SMTP (mailer.js)"]
    C -- "No" --> F["Skip email, return same generic message"]
    E --> F
    F --> G["User clicks link -> /reset-password?token=..."]
    G --> H["POST /api/auth/reset-password hashes & saves new password"]
```

**Interview talking point:** Returning the *exact same message* whether the email exists or not prevents **user enumeration** (attackers guessing which emails have accounts).

---

## 5. How Files Work: PDF Resume Screening & Cloudinary

Previously, uploads went through `multer-storage-cloudinary` (which conflicted with Cloudinary v2) and **re-downloaded** the PDF just to parse text. Now it is cleaner and faster:

```mermaid
flowchart TD
    A["HR selects PDF resume (<=10MB) on /app/screening"] --> B["POST /api/screening/screen (multipart/form-data)"]
    B --> C["Multer memoryStorage keeps PDF in RAM (req.file.buffer)"]
    C --> D["pdf-parse extracts plain text directly from buffer"]
    D -- "No text (scanned image PDF)" --> E["400: Ask user to paste plain text"]
    D -- "Text extracted" --> F{"Cloudinary configured?"}
    F -- "Yes" --> G["uploadBufferToCloudinary() archives PDF (raw)"]
    F -- "No" --> H["Skip archive, continue screening"]
    G --> I["Send resume text + job description to Groq AI"]
    H --> I
    I --> J["Parse JSON: matchScore, skills, insights, 5 questions"]
    J --> K["Save Screening + update Candidate (stage = SCREENED)"]
```

**For avatars (`/api/auth/me/avatar`):**
Multer checks file type (`jpg/jpeg/png/webp`, max `5MB`) → keeps buffer in memory → `cloudinary.uploader.upload_stream()` resizes to `400×400` → returns `secure_url` → saved in `users.avatarUrl`. If Cloudinary isn't set, returns a clear `503`.

---

## 6. How Company Isolation (Multi-Tenancy) Works

Multiple companies share one PostgreSQL database. Every query scopes data to the logged-in user's `company`:

```mermaid
flowchart LR
    R["Authenticated Request (req.user.id)"] --> U["Look up requester.company"]
    U --> J["Jobs: owner.company == requester.company"]
    U --> C["Candidates: job.owner.company == requester.company OR screening.user.company == requester.company"]
    U --> I["Interviews: recruiter.company == requester.company"]
    U --> T["Team: user.company == requester.company"]
```

---

## 7. How Email Sending Works (Unified SMTP)

All 4 email flows now go through **one** helper (`src/config/mailer.js`):
1. Forgot/reset password (`auth.service.js`)
2. Team invite & resend invite (`team.service.js`)
3. Interview invite & reschedule (`interviews.service.js`)
4. Bulk-screen shortlist email (`bulk-screen.service.js`)

```mermaid
flowchart LR
    A1["Password Reset"] --> M["sendEmail() in config/mailer.js"]
    A2["Team Invite"] --> M
    A3["Interview Invite"] --> M
    A4["Bulk Shortlist"] --> M
    M --> S["Nodemailer -> smtp.gmail.com:587"]
    S -- "Success" --> OK["{ sent: true }"]
    S -- "Error / Missing creds" --> F["{ sent: false, reason } (never crashes app)"]
```

---

## 8. Database Schema Summary

```mermaid
erDiagram
    User ||--o{ Job : "owns"
    User ||--o{ Screening : "runs"
    User ||--o{ Interview : "schedules"
    Job ||--o{ Candidate : "receives"
    Candidate ||--o{ Screening : "has"
    Candidate ||--o{ Interview : "attends"
    User ||--o| NotificationPreference : "has"
    User ||--o{ Integration : "connects"
```

- **Note for honesty in interviews:** `NotificationPreference`, `Integration`, and `Candidate.embedding` (`pgvector`) exist in the schema, but their backend routes/embedding generator are **not built yet**. The Dashboard charts also display static demo data labeled **"Demo data"**.
