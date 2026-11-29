# InternTracker

A personal assistant for internship applications. Paste a job-posting link, its text, or a screenshot of a poster —
Gemini pulls out the company, deadline, program type, qualifications and more — you check the fields, and the row is
saved to your own Google Sheet. A dashboard shows what closes soon and where every application stands.

The UI is in Thai; the code and docs for developers are in English (setup guides are in Thai under `docs/setup/`).

## Why

Tracking internship applications in a spreadsheet works until there are dozens of them: every posting has to be read
and typed in by hand, deadlines are written in many formats (Thai Buddhist-era years, "15 ม.ค.", "November – December"),
and it is easy to miss one. InternTracker keeps the spreadsheet you already use, and removes the typing.

## Features

- **Add a posting four ways** — paste a link (the server fetches the page), paste the text, paste/drop a screenshot,
  or click the Chrome extension on any posting page (including ones behind a login).
- **AI extraction with guardrails** — Gemini answers in a strict JSON schema validated with Zod. It must return `null`
  instead of guessing; unclear fields are listed in `uncertainFields` and highlighted for review. Dates are normalised to
  ISO and Buddhist-era years converted. Nothing is saved until you confirm.
- **Google Sheets is the database** — the app reads and writes your existing sheet by header name, so you can keep editing
  it by hand. A hidden tab keeps each extraction (AI output vs. your final version) for measuring accuracy later.
- **Dashboard** — urgent "closing soon, not applied yet" cards, status counts, a searchable list; edit or delete any row.
- **Google Calendar** — closing-date and interview events with reminders in a dedicated calendar, updated or removed
  as the application changes (optional; uses the same service account).
- **Gmail sync** — every hour an Apps Script in the Sheet sends new emails to the app, which matches them to applications
  (company domain, HR address, or name), lets Gemini classify only the matched ones, moves statuses forward by fixed rules,
  and lists every change or "needs review" item on the dashboard. Gmail access is read-only.
- **Single-user login** — Google sign-in restricted to one allowed email; every page and API route is protected.
- **Free to run** — Gemini free tier, Google Sheets API, Vercel Hobby.

## Architecture

```mermaid
flowchart LR
  U["Phone / laptop"] -->|link, text or image| W

  subgraph V["Next.js 16 on Vercel"]
    P["proxy.ts<br/>login check"] --> W["Pages<br/>dashboard · add · edit"]
    W --> A["API routes<br/>/api/extract · /api/applications"]
  end

  A -->|fetch page, strip to text| WEB["Posting website"]
  A -->|prompt + JSON schema| G["Gemini<br/>(retry + fallback model)"]
  A -->|service account| S[("Google Sheet<br/>main tab + hidden log tabs")]
  P -.->|Auth.js, Google OAuth| O["Google sign-in"]
```

| Part | Where |
|---|---|
| Extraction prompt and schema | `src/lib/extract/prompt.ts`, `src/lib/schema.ts` |
| Gemini call, retry and fallback | `src/lib/extract/gemini.ts`, `src/lib/extract/fallback.ts` |
| Page fetching (with SSRF guard) | `src/lib/fetchPage.ts` |
| Sheet read/write, column mapping | `src/lib/sheets/` |
| API logic (framework-free, unit-tested) | `src/lib/api/handlers.ts` |
| Login | `src/auth.ts`, `src/proxy.ts`, `src/lib/access.ts` |

## Tech stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind CSS v4 · Zod v4 ·
`@google/genai` · `googleapis` · Auth.js v5 · Vitest

## Run it locally

Requirements: Node.js 20+, a Google account, a Google Sheet for your applications.

1. Install: `npm install`
2. Copy `.env.example` to `.env.local` and fill it in, following the guides in `docs/setup/`:
   1. `01-google-cloud-service-account.md` — service account that can edit your sheet (`GOOGLE_SERVICE_ACCOUNT_*`, `SPREADSHEET_ID`)
   2. `02-sheet-changes-for-gemini.md` — columns and dropdown values the app expects
   3. `03-google-login.md` — OAuth client for sign-in (`AUTH_*`, `ALLOWED_EMAIL`)
   4. `05-google-calendar.md` — optional calendar sync (`GOOGLE_CALENDAR_ID`)
   5. `06-apps-script.md` — optional Apps Script in the Sheet so direct Sheet edits update the calendar within seconds (`SYNC_SECRET`)
   6. `07-gmail-sync.md` — optional hourly Gmail sync (same Apps Script)
   7. `08-chrome-extension.md` — optional Chrome/Edge extension (load unpacked)
   8. Gemini key from [Google AI Studio](https://aistudio.google.com/apikey) (`GEMINI_API_KEY`, `GEMINI_MODEL`, optional `GEMINI_FALLBACK_MODEL`)
3. Prepare the sheet (adds missing columns and the hidden tabs; safe to run again): `npm run setup:sheet`
4. Start: `npm run dev` → http://localhost:3000

Checks: `npm test` · `npm run lint` · `npm run build`. Deploying: `docs/setup/04-deploy-vercel.md`.

## Privacy

- Posting text and screenshots are sent to the Gemini API to extract fields. On the **free tier, Google may use that
  content to improve its products** — only paste public job postings, not personal documents.
- Your applications live in your own Google Sheet; the app stores nothing else. Screenshots are not kept.
- Secrets stay in `.env.local` / Vercel environment variables and are never committed.

## Roadmap

- [x] Add postings from link, text or screenshot, with review before saving
- [x] Dashboard, edit and delete, single-user login
- [x] Google Calendar events for deadlines and interviews (kept in sync on save; `npm run sync:calendar` for existing rows)
- [x] Hourly Gmail sync (Apps Script → `/api/gmail/ingest`) that updates statuses from HR replies, read-only
- [x] Chrome extension (`extension/`, Manifest V3, `activeTab` only): one click on a posting page, works on sites that need login
- [ ] Measure extraction accuracy from the saved AI-vs-final log
