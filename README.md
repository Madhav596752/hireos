# HireOS — AI-Powered Recruitment Platform

HireOS is a multi-tenant recruitment management portal built with React, Express, Prisma/PostgreSQL, and Groq AI (`llama-3.3-70b-versatile`). Teams can manage jobs, track candidates across hiring stages, screen resumes with AI, and schedule interviews.

---

## Tech Stack

- **Frontend:** React 18, Vite 5, Tailwind CSS 3, shadcn/ui (Radix), React Router 6, Recharts
- **Backend:** Node.js 18+ (ESM), Express 4, Prisma 5, PostgreSQL (`pgvector` extension required by schema), JWT + `bcryptjs`
- **AI:** Groq SDK (`llama-3.3-70b-versatile`)
- **File Uploads:** Multer (in-memory) + `pdf-parse` + optional Cloudinary archival
- **Email:** Brevo HTTP API (password resets, team invites, interview invites) + Nodemailer SMTP (bulk-screen endpoint only)

---

## Prerequisites

- **Node.js 18+** and **npm 9+**
- **PostgreSQL** database with the **`pgvector`** extension enabled (e.g. Neon free tier)
- **Groq API key** from [console.groq.com](https://console.groq.com) (required for AI screening)
- Optional: **Brevo** API key + verified sender email (for transactional emails)
- Optional: **Cloudinary** account (for user avatars and archiving PDF resumes)
- Optional: **SMTP** credentials (only for `/api/candidates/bulk-import-and-screen`)

---

## Quick Setup

### 1. Backend

```bash
cd hireos-master/hireos-backend
npm install
cp .env.example .env
```

Edit `hireos-backend/.env` and set at minimum:
- `DATABASE_URL`
- `JWT_SECRET` (at least 32 random characters)
- `GROQ_API_KEY` (for AI screening)

Then generate the Prisma client, push the schema, optionally seed demo accounts, and start the server:

```bash
npm run db:generate
npm run db:push
npm run db:seed     # optional: creates maya@hireos.io, arjun@hireos.io, priya@hireos.io
npm run dev         # runs on http://localhost:5000
```

Health check: `GET http://localhost:5000/health` → `{ "status": "ok", ... }`

### 2. Frontend

Open a second terminal:

```bash
cd hireos-master/hireos-frontend
npm install
cp .env.example .env
npm run dev         # runs on http://localhost:5173
```

Make sure `hireos-frontend/.env` includes the `/api` suffix:

```env
VITE_API_URL=http://localhost:5000/api
```

---

## Scripts

### Backend (`hireos-backend/`)
| Command | Description |
| --- | --- |
| `npm run dev` | Start backend with `nodemon` |
| `npm start` | Start backend in production |
| `npm test` | Run core flow tests (`node --test`) |
| `npm run db:generate` | Generate Prisma client |
| `npm run db:push` | Push Prisma schema to PostgreSQL |
| `npm run db:migrate` | Create/run Prisma migrations |
| `npm run db:seed` | Seed demo company accounts |
| `npm run db:studio` | Open Prisma Studio |

### Frontend (`hireos-frontend/`)
| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server |
| `npm run build` | Production build |
| `npm run preview` | Preview production build |

---

## Main API Modules

| Prefix | Purpose |
| --- | --- |
| `/api/auth` | Register, login, profile, avatar upload, password change & reset |
| `/api/jobs` | Company-scoped job CRUD |
| `/api/candidates` | Company-scoped candidate CRUD, stage updates, CSV import, bulk-screen, recommendations |
| `/api/screening` | AI resume screening (PDF or text) and interview question generation |
| `/api/interviews` | Interview scheduling, listing, updating, deletion (+ Brevo email invites) |
| `/api/dashboard` | Company-scoped KPI stats and upcoming schedule |
| `/api/team` | List members, invite, resend invite, update role, remove |

---

## Known Limitations

- The Dashboard charts (Funnel, Source, Department, Time-to-Hire) currently render static demo data from `src/data/dummy.js` (labeled "Demo data").
- `NotificationPreference` and `Integration` exist in `prisma/schema.prisma`, but have no backend API endpoints yet.
- `src/config/redis.js` is not imported anywhere (caching is inactive).
- `POST /api/candidates/bulk-import-and-screen` runs AI scoring and emails sequentially inside the HTTP request.
