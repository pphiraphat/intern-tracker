# Setup guide

Everything you need to run your own InternTracker — on your computer, or deployed for your phone.
Every service used here has a free tier; no credit card is needed.

- [1. What you need](#1-what-you-need)
- [2. Run it locally](#2-run-it-locally)
  - [2.1 Get the code](#21-get-the-code)
  - [2.2 Google Sheet](#22-google-sheet)
  - [2.3 Google Cloud: service account](#23-google-cloud-service-account)
  - [2.4 Gemini API key](#24-gemini-api-key)
  - [2.5 Google sign-in](#25-google-sign-in)
  - [2.6 `.env.local`](#26-envlocal)
  - [2.7 Start](#27-start)
- [3. Deploy to Vercel](#3-deploy-to-vercel)
- [4. Optional features](#4-optional-features)
  - [4.1 Google Calendar](#41-google-calendar)
  - [4.2 Apps Script: Sheet edits → calendar, hourly Gmail sync](#42-apps-script-sheet-edits--calendar-hourly-gmail-sync)
  - [4.3 Chrome / Edge extension](#43-chrome--edge-extension)
- [5. Use it for job applications (not only internships)](#5-use-it-for-job-applications-not-only-internships)
- [6. Regenerate the README media](#6-regenerate-the-readme-media)
- [7. Troubleshooting](#7-troubleshooting)

---

## 1. What you need

- **Node.js 20 or newer** and **git**
- A **Google account** (Sheets, Calendar, Gmail and the sign-in all use it)
- About 30 minutes for the first setup

> **Secrets stay out of git.** Everything private goes into `.env.local` (ignored by git) or your Vercel project settings.
> Never commit keys, and never paste them into issues or chats.

## 2. Run it locally

### 2.1 Get the code

```bash
git clone https://github.com/pphiraphat/intern-tracker.git
cd intern-tracker
npm install
cp .env.example .env.local      # Windows PowerShell: Copy-Item .env.example .env.local
```

### 2.2 Google Sheet

1. Create a new Google Sheet (any name).
2. Copy its ID from the URL: `https://docs.google.com/spreadsheets/d/`**`<SPREADSHEET_ID>`**`/edit` → `SPREADSHEET_ID` in `.env.local`.

You don't need to create columns: `npm run setup:sheet` (step 2.7) creates a tab named **Intern Tracker** with these headers,
plus hidden system tabs. Columns are matched by header name, so you can reorder them later.

| Header | Meaning |
|---|---|
| บริษัท | company |
| ตำแหน่ง | position (may stay empty) |
| ประเภท | program type: `Summer`, `Co-op`, `Both`, `ไม่ระบุ` (not stated) |
| วันปิดรับสมัคร | closing date |
| วันที่สมัคร | date applied |
| ช่องทางสมัคร | channel: `เว็บบริษัท` (company site), `Email`, `JobsDB`, `LinkedIn`, `LINE`, `Google Form`, `อื่น ๆ` (other) |
| สถานะ | status: `ยังไม่สมัคร` (not applied yet), `Applied`, `Pre-Screening`, `Interviewed`, `Offered`, `Rejected / Cancelled`, `No Response` |
| ลิงก์ประกาศ | posting link |
| หมายเหตุ | notes |
| id | set by the app |
| อีเมลติดต่อ | contact: company domain (`scg.com`) or an HR address — used to match emails |
| วันสัมภาษณ์ | interview date (and time) |

Optional, for nicer manual editing: add dropdowns (**Data → Data validation → Dropdown**) to ประเภท, ช่องทางสมัคร and สถานะ with
the values above (exact spelling), and **Is valid date** to the three date columns (double-click shows a date picker).

### 2.3 Google Cloud: service account

The app reads and writes the Sheet as a *service account* (a robot Google account) — no personal password is stored.

1. Open [console.cloud.google.com](https://console.cloud.google.com) → create a project (free).
2. **APIs & Services → Library** → enable **Google Sheets API** (and **Google Calendar API** if you'll use 4.1).
3. **IAM & Admin → Service Accounts → Create service account** → any name → *Done* (no roles needed).
4. Open it → **Keys → Add key → Create new key → JSON**. A file downloads. From it, copy:
   - `client_email` → `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `private_key` → `GOOGLE_SERVICE_ACCOUNT_KEY` — keep the `\n`s, one line, in double quotes:
     `GOOGLE_SERVICE_ACCOUNT_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"`
   Then delete the JSON file (or keep it outside the project).
5. In your Google Sheet → **Share** → add the service account's `client_email` as **Editor** (untick "Notify").
   Keep **General access: Restricted** — the app doesn't need link sharing.

### 2.4 Gemini API key

1. [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → **Create API key**.
2. `GEMINI_API_KEY` = the key, `GEMINI_MODEL` = a Flash-Lite model listed in AI Studio (this project uses
   `gemini-3.5-flash-lite`; use a pinned name, not a `-latest` alias). Optional `GEMINI_FALLBACK_MODEL` = another model
   used when the first one is busy.

> On the free tier Google may use what you send to improve its products. Only public postings and the matched HR
> emails are sent (see the README's Privacy section).

### 2.5 Google sign-in

Only one Google account (yours) can open the app.

1. Google Cloud → **APIs & Services → OAuth consent screen** (Google Auth Platform) → *Get started*:
   app name `InternTracker`, your email, Audience **External** → Create.
2. **Audience** → keep **Testing** → **Test users → Add users** → your Gmail address.
3. **Clients → Create client → Web application**:
   - Authorized JavaScript origins: `http://localhost:3000`
   - Authorized redirect URIs: `http://localhost:3000/api/auth/callback/google`
4. Copy **Client ID** → `AUTH_GOOGLE_ID`, **Client secret** → `AUTH_GOOGLE_SECRET`.
5. `ALLOWED_EMAIL` = your Gmail address.
6. `AUTH_SECRET` = a random value:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```

### 2.6 `.env.local`

| Variable | Required | From |
|---|---|---|
| `SPREADSHEET_ID` | ✓ | 2.2 |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_KEY` | ✓ | 2.3 |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | ✓ | 2.4 |
| `GEMINI_FALLBACK_MODEL` | | 2.4 |
| `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `ALLOWED_EMAIL` | ✓ | 2.5 |
| `GOOGLE_CALENDAR_ID` | | 4.1 |
| `SYNC_SECRET` | | 4.2 |
| `APP_URL` | | your deployed URL — makes calendar events link back to the app |

### 2.7 Start

```bash
npm run setup:sheet     # creates the tab, headers and hidden tabs (safe to run again)
npm run dev             # http://localhost:3000 → sign in with Google
```

Checks: `npm test` · `npm run lint` · `npm run build`

## 3. Deploy to Vercel

1. Push your copy to GitHub (check `git status` first — `.env.local` must not appear).
2. [vercel.com](https://vercel.com) → **Add New → Project** → import the repo → open **Environment Variables** and add every
   variable from your `.env.local` (pasting the whole file into the first Key field splits it for you).
   Use a **new** `AUTH_SECRET` for production.
3. **Deploy** → note the URL, e.g. `https://intern-tracker-xxxx.vercel.app`.
4. Google Cloud → your OAuth client → add
   - JavaScript origin: `https://<your-app>.vercel.app`
   - Redirect URI: `https://<your-app>.vercel.app/api/auth/callback/google`
5. Open the URL on your phone and sign in. Logged-out visitors are sent to the login page; API calls get `401`.

Every push to `main` redeploys. After changing an environment variable, use **Deployments → ⋯ → Redeploy**.

## 4. Optional features

### 4.1 Google Calendar

Adds an all-day **closing-date** event (reminders 3 days and 1 day before, removed once you apply) and an **interview**
event (1 hour, reminders a day and an hour before).

1. Enable **Google Calendar API** in the same Google Cloud project as the service account.
2. [calendar.google.com](https://calendar.google.com) → **Other calendars → + → Create new calendar** → `InternTracker`.
3. Its **Settings and sharing** → **Share with specific people** → the service account email → **Make changes to events**.
   Don't make the calendar public.
4. **Integrate calendar → Calendar ID** (`…@group.calendar.google.com`) → `GOOGLE_CALENDAR_ID` (local + Vercel).
5. Create events for existing rows: `npm run sync:calendar` (safe to re-run).

Edits made in the app update the calendar at once. Edits made directly in the Sheet are picked up when the dashboard
opens — or within seconds with 4.2.

### 4.2 Apps Script: Sheet edits → calendar, hourly Gmail sync

A small script inside your Sheet (Google runs it for free) does two things:

- **On every Sheet edit** → asks the app to sync the calendar (`POST /api/calendar/sync`).
- **Every hour** → reads new emails (**read-only**) and sends them to the app (`POST /api/gmail/ingest`). The app matches
  each email to an application (company domain, HR address, or name), lets Gemini classify only the matched ones, moves
  the status forward by fixed rules, and lists every change on the dashboard. Unmatched emails never reach Gemini.

The script can't sign in like a person, so it uses a shared secret. It only works with the **deployed** app (Google can't
reach your localhost).

1. Generate a secret (24+ characters) → `SYNC_SECRET` in Vercel → **Redeploy**:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

2. In the Sheet: **Extensions → Apps Script**. Replace `Code.gs` with [`apps-script/Code.gs`](apps-script/Code.gs).
3. **Project Settings** → tick **Show "appsscript.json" manifest file** → replace it with
   [`apps-script/appsscript.json`](apps-script/appsscript.json). This limits Gmail access to **read-only**.
4. **Project Settings → Script Properties**: `SYNC_URL` = `https://<your-app>.vercel.app` (no trailing slash),
   `SYNC_SECRET` = the same secret.
5. Editor → select **`setup`** → **Run** → allow. The Gmail permission must read *"View your email messages and settings"*
   (not send/delete — if it does, the manifest wasn't saved). The log ends with `✓ calendar: …`.
6. Run **`checkGmail`** once (it looks back 3 days). Afterwards both triggers run on their own
   (**Triggers** page shows `onSheetChange` and `checkGmail`).

Fill **อีเมลติดต่อ** for each application: only matches by domain or address change a status automatically; a match by
company name alone is shown as "ต้องตรวจ" (needs review).

### 4.3 Chrome / Edge extension

One click on any posting page — including ones behind a login (LinkedIn, JobsDB) — opens the add page with that page's
text and link and starts the summary. It reads only the tab you click, only when you click.

1. `chrome://extensions` (Edge: `edge://extensions`) → turn on **Developer mode** → **Load unpacked** → select the
   [`extension/`](extension) folder → pin the InternTracker button.
2. Right-click the button → **Options** → your app's address (`https://<your-app>.vercel.app` or `http://localhost:3000`).

Using your own domain (not `*.vercel.app`)? Add it to `host_permissions` in `extension/manifest.json` and to the check in
`extension/options.js`, then **Reload** the extension.

## 5. Use it for job applications (not only internships)

The app isn't tied to internships — only some labels and the AI instructions are:

| To change | Where |
|---|---|
| Statuses, program types, apply channels (keep them identical to the Sheet's dropdowns) | `src/lib/types.ts` |
| What the AI extracts and how (e.g. "full-time / contract" instead of Summer / Co-op) | `src/lib/schema.ts`, `src/lib/extract/prompt.ts` |
| How HR emails are classified, and the status rules | `src/lib/gmail/classify.ts`, `src/lib/gmail/decide.ts` |
| Thai UI text | the components in `src/components/` |

Each of these has unit tests in `tests/` — run `npm test` after editing.

## 6. Regenerate the README media

Screenshots and clips use the dev-only `/demo` pages (made-up companies, no real data; they return 404 outside
`npm run dev`).

```bash
npm run dev                                 # in another terminal; set devIndicators: false in next.config.ts to hide the "N" button
npx tsx scripts/record-demos.ts             # assets/demo-*.webp + assets/video/demo-*.mp4 (real UI at 2x, API answered with sample data)
python scripts/webp-to-gif.py               # assets/*.gif from the .webp files (what the README shows)
python scripts/make-flow-svg.py             # assets/architecture.svg
python scripts/make-animations.py <frames> # assets/flow-*.webp + tour.webp from /how-it-works?flow=…&step=… screenshots
```

Requires Google Chrome, ffmpeg and Python with Pillow.

GitHub only plays videos in a README from its own attachment links: drag an `.mp4` from `assets/video/` into any
comment box on github.com, copy the `https://github.com/user-attachments/assets/…` link it gives (without posting),
and put that link on its own line in the README.

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| Dashboard: "อ่านข้อมูลจาก Google Sheet ไม่สำเร็จ" | Sheet not shared with the service account, wrong `SPREADSHEET_ID`, or the private key lost its `\n`s |
| `redirect_uri_mismatch` on sign-in | Add the exact origin and redirect URI (2.5 / 3.4); no trailing slash on the origin |
| "บัญชีนี้ไม่มีสิทธิ์เข้าใช้" (not allowed) | `ALLOWED_EMAIL` differs from the account you chose, or it isn't a test user |
| Gemini busy / quota messages | Free-tier limits — wait a minute, or set `GEMINI_FALLBACK_MODEL` |
| `sync:calendar` → `Not Found` | Wrong Calendar ID, or the calendar isn't shared with the service account |
| `sync:calendar` → API "has not been used" | Enable Google Calendar API in the service account's project |
| Apps Script log `HTTP 401` / `503` / `404` | Secret mismatch / `GOOGLE_CALENDAR_ID` missing on Vercel / old deployment or wrong `SYNC_URL` |
| Gmail sync `matched: 0` | Fill อีเมลติดต่อ (domain or HR address) for that application |
