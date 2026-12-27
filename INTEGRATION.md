# FlowForge Integration (`INTEGRATION.md`)

HireOS supports optional asynchronous resume parsing through **FlowForge** using a single feature flag: `USE_FLOWFORGE`.

## Feature Flag

- **`USE_FLOWFORGE="false"`** *(default in `.env.example`)*:
  - HireOS behaves **exactly** as before.
  - Resumes are parsed inline inside `POST /api/screening/screen`.
  - No calls are made to FlowForge, no `resume_jobs` rows are created, and no job status UI is shown.
- **`USE_FLOWFORGE="true"`**:
  - `POST /api/screening/screen` saves a `ResumeJob` record with status `"queued"`, calls FlowForge `POST /jobs` (`type: "http_webhook"`, header `X-API-Key`, header `Idempotency-Key: resume-parse-<id>`), and immediately returns `202` with `{ resumeJobId, status: "queued", candidateId }`.
  - FlowForge calls back `POST /internal/jobs/parse-resume`, verified via HMAC-SHA256 (`X-FlowForge-Timestamp` and `X-FlowForge-Signature`) with a 5-minute replay window.
  - The webhook is **idempotent** (calling it twice for the same resume job creates no duplicate `Screening` rows) and reuses the exact same `runInlineResumeParsing` helper.
  - The UI displays the live status badge (`queued`, `processing`, `ready`, `failed`) by polling `GET /api/screening/jobs/:resumeJobId`.
- **Automatic fallback**: If `USE_FLOWFORGE="true"` but FlowForge is unreachable or returns an error when enqueueing, HireOS logs a warning and automatically runs the existing inline parsing path so the upload does not fail.

## Environment Variables (`hireos-backend/.env`)

```env
USE_FLOWFORGE="false"
FLOWFORGE_URL="http://localhost:8000"
FLOWFORGE_API_KEY="your_flowforge_api_key"
FLOWFORGE_WEBHOOK_SECRET="shared_hmac_secret"
PUBLIC_APP_URL="http://localhost:5000"
```

## How to Switch

1. **Turn ON:** Set `USE_FLOWFORGE="true"` plus `FLOWFORGE_URL`, `FLOWFORGE_API_KEY`, `FLOWFORGE_WEBHOOK_SECRET`, and `PUBLIC_APP_URL`, then restart `hireos-backend`.
2. **Turn OFF (instant rollback):** Set `USE_FLOWFORGE="false"` and restart `hireos-backend`.

## Single Flag Gate

The only place `USE_FLOWFORGE` is checked in code is `isFlowForgeEnabled()` inside `hireos-backend/src/config/flowforge.js`.
