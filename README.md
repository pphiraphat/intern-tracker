<div align="center">

<img src="src/app/icon.svg" width="64" alt="InternTracker logo" />

# InternTracker

**A personal assistant for internship applications** · ผู้ช่วยส่วนตัวสำหรับสมัครฝึกงาน

Paste a posting → AI fills in the details → it lands in your own Google Sheet.<br />
Your calendar reminds you before it closes, and HR replies update the status on their own.

[▶ Interactive "How it works"](https://intern-tracker-six-beta.vercel.app/how-it-works) · [Setup guide](SETUP.md)

![Next.js](https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_API-8E75B2?logo=googlegemini&logoColor=white)
![Free tiers](https://img.shields.io/badge/runs_on-free_tiers-555)

<img src="assets/tour.webp" alt="A tour of InternTracker" width="900" />

</div>

**What it does**

- **Add a posting** from a link, its text, a screenshot, or one click in the browser extension — Gemini fills in the fields, you review.
- **Dashboard** with closing-soon countdowns, recent changes and every application.
- **Google Calendar** reminders that follow the Sheet, even when you edit the Sheet by hand.
- **Gmail sync** — HR replies move the status forward on their own (read-only access).
- Works for **job applications** too: statuses and AI instructions live in a few small files ([how](SETUP.md#5-use-it-for-job-applications-not-only-internships)).

The UI is in Thai; code and docs are in English.

## See it in action

### Add a posting
Paste the posting; the AI fills the form and flags anything unclear (**ต้องตรวจ**) before you save.

<img src="assets/demo-add.webp" alt="Pasting a posting, the AI filling the form, saving" width="900" />

### One click from any job site
The Chrome / Edge extension sends the posting you're reading — even on LinkedIn or JobsDB — straight to the add page.

<img src="assets/demo-extension.webp" alt="Clicking the extension on a careers page; the add page fills in by itself" width="900" />

### Dashboard
Days left in red and orange, updates from Gmail to acknowledge, and the full list with filters.

<img src="assets/demo-dashboard.webp" alt="Acknowledging an update, filtering the list" width="900" />

### Edit or delete
Every field, including the AI's details. The status badge follows the dropdown; delete asks first.

<img src="assets/demo-edit.webp" alt="Changing the status and the delete confirmation" width="900" />

### On your phone

<p align="center">
  <img src="assets/demo-mobile.webp" alt="The dashboard on a phone" width="320" />
</p>

## How it works

<img src="assets/architecture.svg" alt="Animated architecture: data moving between the services" width="100%" />

**[▶ Open the interactive version](https://intern-tracker-six-beta.vercel.app/how-it-works)** — pick a flow, press play.

- **Google Sheets is the database** — your existing sheet, matched by column name, still editable by hand.
- **Gemini never guesses** — strict JSON schema, Zod validation, unclear fields flagged for review.
- **Apps Script runs the schedule** — Sheet-edit and hourly Gmail triggers call two secret-protected webhooks.

<details>
<summary><b>Step-by-step flows</b> (adding a posting · Gmail sync · Sheet edit → calendar)</summary>

<img src="assets/flow-add.webp" alt="Adding a posting, step by step" width="900" />
<img src="assets/flow-gmail.webp" alt="Gmail sync, step by step" width="900" />
<img src="assets/flow-sheet.webp" alt="A Sheet edit updating the calendar, step by step" width="900" />

</details>

<details>
<summary><b>Code map and design choices</b></summary>

| Part | Where |
|---|---|
| Extraction prompt, schema, date safety nets | `src/lib/extract/`, `src/lib/schema.ts` |
| Gemini retry + fallback model with a time budget | `src/lib/extract/fallback.ts`, `gemini.ts` |
| Page fetching (SSRF guard) | `src/lib/fetchPage.ts` |
| Sheet read/write, setup | `src/lib/sheets/` |
| Calendar events, Sheet ↔ Calendar reconcile | `src/lib/calendar/` |
| Gmail matching, classification, status rules | `src/lib/gmail/` |
| Login (Auth.js, one allowed email) | `src/auth.ts`, `src/proxy.ts`, `src/lib/access.ts` |
| Apps Script · browser extension | `apps-script/` · `extension/` |

- **The Sheet stays the source of truth** — calendar sync compares fingerprints and only touches events that changed.
- **Untrusted input stays untrusted** — an email matched only by company name never changes data on its own; page
  fetching blocks internal addresses; formulas can't be injected into the Sheet.
- **Tested** — 225 unit tests (Vitest) with an in-memory Sheet; framework-free API handlers.

Stack: Next.js 16 · React 19 · TypeScript · Tailwind CSS v4 · Zod v4 · `@google/genai` · `googleapis` · Auth.js v5 ·
Apps Script · Chrome Manifest V3 · Vitest

</details>

## Get started

```bash
git clone https://github.com/pphiraphat/intern-tracker.git && cd intern-tracker
npm install && cp .env.example .env.local   # fill it in: SETUP.md § 2
npm run setup:sheet && npm run dev
```

Full guide — local, deploy to Vercel, calendar, Gmail sync, extension: **[SETUP.md](SETUP.md)**

## Privacy

Postings, screenshots and the HR emails that match your applications are sent to the Gemini API — on the free tier
Google may use them to improve its products. Other emails never leave the app. Your data stays in your own Sheet and
Calendar.

<sub>Service logos belong to their owners and only name what this app connects to (from
[SVG Logos](https://github.com/gilbarbara/logos) CC0, [theSVG](https://github.com/glincker/thesvg) MIT,
[Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme) MIT).</sub>
