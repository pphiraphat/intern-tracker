<div align="center">

<img src="src/app/icon.svg" width="72" alt="InternTracker logo" />

# InternTracker

**A personal assistant for internship applications** — ผู้ช่วยส่วนตัวสำหรับสมัครฝึกงาน

Paste a posting, a link or a screenshot → AI fills in the details → you review → it lands in your own Google Sheet,
your calendar reminds you before it closes, and replies from HR update the status on their own.

[▶ **Interactive "How it works"**](https://intern-tracker-six-beta.vercel.app/how-it-works) &nbsp;·&nbsp;
[**Setup guide**](SETUP.md) &nbsp;·&nbsp;
[Features](#features) &nbsp;·&nbsp;
[Architecture](#architecture)

![Next.js](https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_API-8E75B2?logo=googlegemini&logoColor=white)
![Google Sheets](https://img.shields.io/badge/Google_Sheets-34A853?logo=googlesheets&logoColor=white)
![Tests](https://img.shields.io/badge/tests-225_passing-2ea44f)
![Cost](https://img.shields.io/badge/runs_on-free_tiers-555)

<img src="assets/tour.gif" alt="A tour of InternTracker: dashboard, adding a posting, editing, mobile and the how-it-works page" width="900" />

</div>

## Why

Tracking internship applications in a spreadsheet works until there are dozens of them. Every posting has to be read
and typed in by hand, deadlines come in every format (Thai Buddhist-era years, "15 ม.ค.", "November – December"), and
HR replies get buried in Gmail. InternTracker keeps the spreadsheet you already use and does the typing, the reminding
and the inbox-watching for you.

> **Not only internships.** Statuses, categories and the AI instructions live in a few small files — point them at
> full-time or part-time jobs and it works as a job-application tracker. See [SETUP.md § 5](SETUP.md#5-use-it-for-job-applications-not-only-internships).

The interface is in Thai (ภาษาไทย); code, docs and this README are in English.

## Features

### 1 · Add a posting — paste a link, the text, or a screenshot

Gemini reads the posting and fills a strict schema. It is told **never to guess**: anything not stated comes back empty,
anything unclear is highlighted (**ต้องตรวจ**) for you to confirm. Dates are normalised (Buddhist-era years converted),
and a month-only application period ("November – December") becomes the next closing date — flagged. Nothing is saved
until you press save; the same link is never saved twice.

<img src="assets/demo-add.gif" alt="Pasting a posting, the AI filling the review form, saving" width="900" />

### 2 · One click from any job site — Chrome / Edge extension

On LinkedIn, JobsDB, a company careers page or a Facebook post: click the button, and the add page opens with the
posting's text and link and starts the summary. It reads only the posting itself (not menus or "similar jobs"), only in
the tab you click.

<img src="assets/demo-extension.gif" alt="Clicking the extension on a careers page; the add page fills in by itself" width="900" />

### 3 · Dashboard — what closes soon, what changed, everything else

**ใกล้ปิดรับ** counts down the days for postings you haven't applied to. **อัปเดตใหม่** lists what Gmail sync changed
(acknowledge with ✓, undo available). The full list filters by status and program type; click a row to edit it.

<img src="assets/demo-dashboard.gif" alt="Acknowledging an update and undoing it, filtering the list by status and type" width="900" />

### 4 · Edit everything — or delete

Every column plus the AI-extracted details (qualifications, period, location, allowance…). The status badge follows the
dropdown live; delete asks first and suggests "Rejected / Cancelled" instead.

<img src="assets/demo-edit.gif" alt="Changing the status, the badge updating, the delete confirmation" width="900" />

### 5 · On your phone

The same app, laid out for a phone — check deadlines and add postings on the go.

<img src="assets/demo-mobile.gif" alt="The dashboard on a phone: scrolling and the menu" width="300" />

### 6 · Gmail sync — HR replies update the status

Every hour an Apps Script inside your Sheet sends new emails to the app (**read-only** Gmail access). Each one is matched
to an application by the company's domain, an HR address, or its name; only matched emails are sent to Gemini to classify
(confirmation, test, interview, offer, rejection). Statuses move **forward only** by fixed rules, an interview date is set
only when the email states it clearly, and anything unclear — or matched by name alone — waits for your review.

<img src="assets/flow-gmail.gif" alt="Gmail sync, step by step" width="900" />

### 7 · Google Calendar that follows your Sheet

Closing dates and interviews become events with reminders. Change a date **in the app or directly in the Sheet** and the
event moves within seconds; apply, and the deadline reminder disappears. Only events that actually changed are touched,
so nothing is ever duplicated.

<img src="assets/flow-sheet.gif" alt="Editing the Sheet updates the calendar, step by step" width="900" />

## Architecture

<img src="assets/architecture.svg" alt="Animated architecture: data moving between You, the extension, Gmail, InternTracker, Apps Script, Gemini, Google Sheet and Google Calendar" width="100%" />

**[▶ Open the interactive version](https://intern-tracker-six-beta.vercel.app/how-it-works)** — pick a flow, press play,
step through it.

<details>
<summary><b>Adding a posting, step by step</b></summary>

<img src="assets/flow-add.gif" alt="Adding a posting, step by step" width="900" />

</details>

- **Google Sheets is the database.** The app reads and writes your existing sheet by header name, so you can keep editing
  it by hand. Hidden tabs keep each AI answer next to what you saved (for measuring accuracy), calendar fingerprints, and
  the Gmail log.
- **Next.js API routes are the backend** — framework-free handlers (`src/lib/api/`) that are unit-tested with an
  in-memory Sheet.
- **Apps Script is the scheduler** — an "on change" trigger and an hourly trigger call two webhooks protected by a shared
  secret (constant-time compare). Everything else requires the single allowed Google account.

| Part | Where |
|---|---|
| Extraction prompt, schema, date safety net | `src/lib/extract/`, `src/lib/schema.ts` |
| Gemini retry + fallback model with a time budget | `src/lib/extract/fallback.ts`, `gemini.ts` |
| Page fetching (SSRF guard) | `src/lib/fetchPage.ts` |
| Sheet read/write, setup | `src/lib/sheets/` |
| Calendar events and Sheet ↔ Calendar reconcile | `src/lib/calendar/` |
| Gmail matching, classification, status rules | `src/lib/gmail/` |
| Login (Auth.js, one allowed email) | `src/auth.ts`, `src/proxy.ts`, `src/lib/access.ts` |
| Apps Script · Chrome extension | `apps-script/` · `extension/` |

### Design choices worth a look

- **Never guess, always flag.** The prompt forbids guessing, the answer is validated with Zod, and code-level safety nets
  (date normalisation, application-period fallback) mark their results for review.
- **The Sheet stays the source of truth.** Calendar sync compares fingerprints instead of trusting events; a failed event
  is retried on the next check.
- **Untrusted input is treated as such.** Emails matched only by a company name never change data on their own; page
  fetching blocks internal addresses; webhooks need a secret; formulas can't be injected into the Sheet.
- **Free to run.** Gemini free tier, Google APIs, Vercel Hobby, Apps Script — no paid service.

## Tech stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind CSS v4 · Zod v4 · `@google/genai` ·
`googleapis` (Sheets, Calendar) · Auth.js v5 · Google Apps Script · Chrome Manifest V3 · Vitest (225 tests)

## Get started

Follow **[SETUP.md](SETUP.md)** — run it locally, deploy your own copy to Vercel, and turn on the optional calendar,
Gmail sync and extension. Short version:

```bash
git clone https://github.com/pphiraphat/intern-tracker.git && cd intern-tracker
npm install && cp .env.example .env.local   # then fill .env.local (SETUP.md § 2)
npm run setup:sheet && npm run dev
```

## Privacy

- Posting text and screenshots, and HR emails that match one of your applications (subject + the first ~3,000
  characters), are sent to the Gemini API. **On the free tier Google may use that content to improve its products** —
  don't paste personal documents.
- Emails that match no application never leave the app; Gmail access is read-only.
- Your data lives in your own Google Sheet and Calendar; the app keeps nothing else. Screenshots aren't stored.

## Roadmap

- [x] Add postings from a link, text, screenshot or the browser extension, with review before saving
- [x] Dashboard, edit and delete, single-user login, phone layout
- [x] Google Calendar, kept in sync with Sheet edits
- [x] Hourly Gmail sync that moves statuses forward
- [ ] Measure extraction accuracy per field from the saved AI-vs-final log

Logos in the diagrams belong to their owners and only name the services this app connects to
(sources: [SVG Logos](https://github.com/gilbarbara/logos) CC0, [theSVG](https://github.com/glincker/thesvg) MIT,
[Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme) MIT).
