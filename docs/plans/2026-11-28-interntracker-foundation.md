# InternTracker Foundation Implementation Plan (Stages 0–2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deployed, login-protected Next.js app where the user pastes posting text or a URL, Gemini extracts the fields, the user reviews and saves to their existing Google Sheet, and a mobile-friendly dashboard shows urgent deadlines and all applications.

**Architecture:** One Next.js (App Router, TypeScript) project on Vercel. API routes call Gemini (`@google/genai`) for extraction and Google Sheets (`googleapis`, service account) as the database. Pure logic (schema, dates, column mapping, urgency) lives in `src/lib` with Vitest tests; API routes take injected dependencies so they test without network.

**Tech Stack:** Next.js (latest stable via `create-next-app`), TypeScript, Tailwind, Zod v4, `@google/genai`, `googleapis`, `@mozilla/readability` + `linkedom`, Auth.js v5 (`next-auth@beta`), Vitest, GitHub Actions.

**Spec:** `docs/specs/2026-11-28-interntracker-design.md` (stages 0–2 of §11). Stages 3–5 (screenshot, extension, Calendar, Gmail sync) get their own plans.

## Global Constraints

- Free tiers only: Vercel Hobby, Gemini API free tier (AI Studio key), Google APIs. No paid service.
- Repo is public: never commit secrets, the real Spreadsheet ID, or real application data. All config via env; `.env.example` lists names only.
- Existing sheet `Intern Tracker` keeps its 9 headers in order: `บริษัท, ตำแหน่ง, ประเภท, วันปิดรับสมัคร, วันที่สมัคร, ช่องทางสมัคร, สถานะ, ลิงก์ประกาศ, หมายเหตุ`. App appends only `id, อีเมลติดต่อ, วันสัมภาษณ์`. Columns are found by header name, never by fixed position.
- Statuses exactly: `ยังไม่สมัคร, Applied, Pre-Screening, Interviewed, Offered, Rejected / Cancelled, No Response`.
- Apply channels exactly: `เว็บบริษัท, Email, JobsDB, LinkedIn, Google Form, อื่น ๆ` (strict dropdown; anything else → `อื่น ๆ`).
- Program types: `Summer, Co-op, Both, ไม่ระบุ` (AI `Unknown` → `ไม่ระบุ`, highlighted). Apply channels add `LINE`.
- AI must never guess: unspecified → `null` and listed in `uncertainFields`; year-less dates go to `notes`; Buddhist-era years converted to CE.
- Every page and API requires login with the single `ALLOWED_EMAIL`.
- System sheets (hidden): `_details` (extracted extras per id) and `_extractions` (eval log). Created by an idempotent setup script.
- Env names: `GEMINI_API_KEY, GEMINI_MODEL, SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_SERVICE_ACCOUNT_KEY, AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, ALLOWED_EMAIL`.
- Sheets auth decision (spec §12 leaves token handling to builder): Sheets uses a **service account** (sheet shared with its email) so the core app never depends on an expiring user refresh token. Gmail/Calendar OAuth comes in a later plan.

- Visual style per spec §6.7: white background only, black pill primary buttons, very rounded white/light-gray cards with hairline borders, Bento dashboard, the urgent-deadlines card is the only black card with big bold red (≤3d) / orange (≤7d) numbers, Gemini pastel gradient glow only on the AI input/extracting state, pastel status chips. All colors as CSS variables in `src/app/globals.css`.

## Work Split

The user does all setup/config by hand to learn the process; the executor writes code and gives a short plain-language note on what each new file does. Steps marked **[USER]** are instructions the executor hands to the user and then waits for the user to confirm before continuing:

- Task 4 Step 3: create Gemini API key in Google AI Studio, put in `.env.local`.
- Task 6 Step 3: Google Cloud project, enable Sheets API, service account + key, share sheet, `.env.local`, run `npm run setup:sheet`.
- Task 10 Step 3: OAuth consent screen + OAuth client, redirect URI, `.env.local`.
- Task 11 Steps 1–3: create GitHub repo and push, import to Vercel, set env vars, add production redirect URI, verify on phone.

## Review Focus

1. Posting with no deadline, a Buddhist-era date (`15 ม.ค. 2569`), or a year-less date → `applyClose` is `null` or correctly converted, never invented. (Task 2 `normalizeIsoDate` tests; Task 4 post-check test.)
2. URL that returns a login wall, empty JS shell, or HTTP error → user sees "paste the text instead", Gemini is not called. (Task 3 tests.)
3. Sheet edited by hand: headers reordered, blank rows, rows without `id` → list still maps correctly, blank rows skipped, missing ids assigned. (Task 5 mapping tests, Task 6 `ensureIds` test.)
4. Gemini error (429 quota, invalid JSON, schema mismatch) → clear error shown, nothing saved. (Task 4 tests, Task 7 route test.)
5. Saving a URL already in the sheet → warning, saved only on explicit confirm. (Task 7 route test.)

---

### Task 1: Scaffold repo, CI, env

**Files:**
- Create: Next.js project in `D:\Dev\Project\InternTracker` (keep existing `PROJECT_PLAN.md`, `docs/`)
- Create: `.env.example`, `vitest.config.ts`, `.github/workflows/ci.yml`, `src/lib/env.ts`, `tests/env.test.ts`
- Modify: `.gitignore`, `package.json`

**Interfaces:**
- Produces: `getEnv(): Env` in `src/lib/env.ts`, Zod-validated, throws listing missing names. `Env` has every Global Constraints env name as `string`; `GOOGLE_SERVICE_ACCOUNT_KEY` has literal `\n` replaced with newlines.

- [ ] **Step 1:** `git init`, then `npx create-next-app@latest . --ts --app --tailwind --eslint --src-dir --import-alias "@/*" --use-npm` (answer prompts so existing files are kept). Install: `npm i zod @google/genai googleapis @mozilla/readability linkedom next-auth@beta` and `npm i -D vitest @vitest/coverage-v8 tsx`.
- [ ] **Step 2:** Add scripts: `"test": "vitest run"`, `"setup:sheet": "tsx scripts/setup-sheet.ts"`. `vitest.config.ts` with `@` alias to `src`. Ensure `.gitignore` has `.env*` except `!.env.example`, and `*.pem`, `service-account*.json`.
- [ ] **Step 3: Write failing test** `tests/env.test.ts`:

```ts
it('throws naming missing vars', () => {
  expect(() => parseEnv({})).toThrow(/GEMINI_API_KEY/);
});
it('unescapes private key newlines', () => {
  const env = parseEnv({ ...fullEnv, GOOGLE_SERVICE_ACCOUNT_KEY: 'a\\nb' });
  expect(env.GOOGLE_SERVICE_ACCOUNT_KEY).toBe('a\nb');
});
```
(`parseEnv(source: Record<string,string|undefined>): Env` is exported alongside `getEnv()` which calls it with `process.env`; `fullEnv` is a test fixture with every name set.)

- [ ] **Step 4:** Run `npm test` → FAIL. Implement `src/lib/env.ts`. Run → PASS.
- [ ] **Step 5:** `.env.example` with every env name and empty value. `ci.yml`: on push/PR, Node LTS, `npm ci`, `npm run lint`, `npm test`, `npm run build` (build with dummy env values set in the workflow).
- [ ] **Step 6:** `npm run dev` shows the default page. Commit: `chore: scaffold Next.js app with CI and env validation`.

---

### Task 2: Extraction schema and date normalization

**Files:**
- Create: `src/lib/schema.ts`, `src/lib/dates.ts`
- Test: `tests/schema.test.ts`, `tests/dates.test.ts`

**Interfaces:**
- Produces:
  - `PostingExtractionSchema` (Zod) and `type PostingExtraction` with fields from PROJECT_PLAN §5.2 plus `applyEmail: string | null`: `company, position, track ("Software"|"AI"|"Data"|"IoT"|"Other"), programType ("Summer"|"Co-op"|"Both"|"Unknown"), duration, period, applyOpen, applyClose, qualifications: string[], location, compensation, requiredDocuments: string[], applyChannel, applyEmail, notes, uncertainFields: string[]`. Nullable strings are `string | null`.
  - `postingJsonSchema` = `z.toJSONSchema(PostingExtractionSchema)`.
  - `normalizeIsoDate(v: string | null): string | null` in `dates.ts`: accepts only `YYYY-MM-DD`; year > 2400 → subtract 543; invalid calendar date or other format → `null`.
  - `serialToIso(serial: number): string` and `todayIso(tz = 'Asia/Bangkok'): string`.
  - `daysBetween(fromIso: string, toIso: string): number`.

- [ ] **Step 1: Write failing tests**

```ts
expect(normalizeIsoDate('2026-01-15')).toBe('2026-01-15');
expect(normalizeIsoDate('2569-01-15')).toBe('2026-01-15');
expect(normalizeIsoDate('15/01/2026')).toBeNull();
expect(normalizeIsoDate('2026-02-30')).toBeNull();
expect(normalizeIsoDate(null)).toBeNull();
expect(serialToIso(46037)).toBe('2026-01-15');
expect(daysBetween('2026-01-12', '2026-01-15')).toBe(3);
expect(PostingExtractionSchema.safeParse({ ...validPosting, programType: 'Intern' }).success).toBe(false);
expect(PostingExtractionSchema.safeParse(validPosting).success).toBe(true);
```

- [ ] **Step 2:** Run `npm test` → FAIL. Implement. Run → PASS.
- [ ] **Step 3:** Commit `feat: add posting schema and date helpers`.

---

### Task 3: Fetch posting page as text

**Files:**
- Create: `src/lib/fetchPage.ts`
- Test: `tests/fetchPage.test.ts`

**Interfaces:**
- Produces: `fetchPageText(url: string, fetchImpl = fetch): Promise<FetchResult>` where
  `type FetchResult = { ok: true; text: string; title: string } | { ok: false; reason: 'invalid_url' | 'fetch_failed' | 'too_short' | 'login_wall' }`.
  Constants: `MIN_TEXT_LENGTH = 300`, `FETCH_TIMEOUT_MS = 10000`, `LOGIN_MARKERS = ['sign in', 'log in', 'login', 'เข้าสู่ระบบ', 'join now']`.
  Rules: only `http(s)` URLs; non-2xx or timeout → `fetch_failed`; parse with `linkedom` + `Readability`, fall back to body `textContent`; text under `MIN_TEXT_LENGTH` → `login_wall` if it contains a login marker, else `too_short`.

- [ ] **Step 1: Write failing tests** with a fake `fetchImpl`:

```ts
it('rejects non-http', async () => expect(await fetchPageText('file:///x')).toEqual({ ok: false, reason: 'invalid_url' }));
it('404 → fetch_failed', ...);
it('short page with "Sign in" → login_wall', ...);
it('short page without markers → too_short', ...);
it('article page → ok with text containing posting body', ...);
```

- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3:** Commit `feat: fetch posting pages with login-wall detection`.

---

### Task 4: Gemini extraction

**Files:**
- Create: `src/lib/extract/prompt.ts`, `src/lib/extract/extractPosting.ts`, `src/lib/extract/gemini.ts`
- Test: `tests/extractPosting.test.ts`

**Interfaces:**
- Consumes: `PostingExtractionSchema`, `postingJsonSchema`, `normalizeIsoDate` (Task 2).
- Produces:
  - `PROMPT_VERSION = 'v1'`, `buildPrompt(text: string, todayIso: string): string`. Prompt states the spec rules verbatim: no guessing, `null` + add field to `uncertainFields` when unspecified, year-less dates kept as text in `notes`, convert พ.ศ. to ค.ศ., dates as `YYYY-MM-DD`.
  - `type Generate = (prompt: string) => Promise<string>` (returns raw JSON text).
  - `makeGeminiGenerate(apiKey: string, model: string): Generate` in `gemini.ts`, using `@google/genai` `models.generateContent` with `responseMimeType: 'application/json'` and the JSON schema (`responseJsonSchema`; check current SDK param name).
  - `extractPosting(text: string, generate: Generate, todayIso: string): Promise<ExtractResult>` where
    `type ExtractResult = { ok: true; data: PostingExtraction; raw: string; promptVersion: string } | { ok: false; error: 'quota' | 'invalid_response' | 'ai_error'; message: string }`.
  - Post-check after Zod: run `normalizeIsoDate` on `applyOpen`/`applyClose`; any date that becomes `null` this way is added to `uncertainFields`.

- [ ] **Step 1: Write failing tests** with fake `generate`:

```ts
it('valid JSON → ok', async () => { const r = await extractPosting('x', async () => JSON.stringify(validPosting), '2026-11-28'); expect(r.ok).toBe(true); });
it('BE date converted', ...  applyClose '2569-01-15' → data.applyClose '2026-01-15');
it('malformed date → null + uncertain', ... applyClose '15 Jan' → null, uncertainFields contains 'applyClose');
it('non-JSON → invalid_response', ...);
it('schema mismatch → invalid_response', ...);
it('error with status 429 → quota', async () => { const r = await extractPosting('x', async () => { throw Object.assign(new Error('q'), { status: 429 }); }, '2026-11-28'); expect(r).toMatchObject({ ok: false, error: 'quota' }); });
```

- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3 [USER] + executor:** Manual check (user creates AI Studio key first): tiny script or route call with a real key on one Thai posting; confirm JSON parses. (Not committed with any posting text.)
- [ ] **Step 4:** Commit `feat: extract posting fields with Gemini`.

---

### Task 5: Sheet row mapping and field helpers (pure)

**Files:**
- Create: `src/lib/sheets/columns.ts`, `src/lib/applyChannel.ts`, `src/lib/contacts.ts`, `src/lib/status.ts`, `src/lib/mapExtraction.ts`
- Test: `tests/columns.test.ts`, `tests/applyChannel.test.ts`, `tests/contacts.test.ts`, `tests/mapExtraction.test.ts`

**Interfaces:**
- Produces:
  - `status.ts`: `STATUSES` (tuple, Global Constraints order), `type Status`. `APPLY_CHANNELS`, `type ApplyChannel`, `PROGRAM_TYPES = ['Summer','Co-op','Both']` (already in `src/lib/types.ts`).
  - `columns.ts`: `SHEET_NAME = 'Intern Tracker'`, `ORIGINAL_HEADERS` (9, in order), `ADDED_HEADERS = ['id','อีเมลติดต่อ','วันสัมภาษณ์']`, and
    ```ts
    type Application = {
      id: string; rowNumber: number;
      company: string; position: string; programType: string;
      applyClose: string | null; appliedDate: string | null;
      applyChannel: string; status: Status | ''; postingUrl: string; notes: string;
      contacts: string; interviewAt: string | null;
    };
    ```
    `headerIndex(headers: string[]): Record<keyof FieldMap, number>` (throws naming any missing header), `rowToApplication(row: unknown[], idx, rowNumber): Application | null` (null for fully blank rows; date cells are serial numbers → `serialToIso`), `applicationToRow(app: Partial<Application>, idx, width): (string|number|null)[]` (dates written as `YYYY-MM-DD` strings for USER_ENTERED).
  - `normalizeApplyChannel(raw: string | null, postingUrl?: string): ApplyChannel`: maps by keyword (`linkedin`→LinkedIn, `jobsdb`→JobsDB, `forms.gle`/`docs.google.com/forms`→Google Form, email-like→Email, company site→เว็บบริษัท), else `อื่น ๆ`.
  - `GENERIC_EMAIL_DOMAINS = ['gmail.com','googlemail.com','hotmail.com','outlook.com','live.com','yahoo.com','icloud.com']`, `JOB_BOARD_DOMAINS = ['linkedin.com','jobsdb.com','th.jobsdb.com','jobthai.com','indeed.com','glassdoor.com','facebook.com','instagram.com','forms.gle','docs.google.com']`.
    `suggestContacts(applyEmail: string | null, postingUrl: string | null): string`: email on generic domain → full address; email on other domain → that domain; else posting URL host (minus `www.`) if not a job board; else `''`.
  - `mapExtraction.ts`: `mapExtractionToApplication(e: PostingExtraction, postingUrl: string | null): Omit<Application,'id'|'rowNumber'>` with `programType` `Unknown`→`''` (user must pick before save; API rejects empty), `status: 'ยังไม่สมัคร'`, `contacts: suggestContacts(...)`, `applyChannel: normalizeApplyChannel(...)`, `notes: e.notes ?? ''`.

- [ ] **Step 1: Write failing tests**

```ts
it('maps by header name when columns reordered', () => { /* headers shuffled, row matches */ });
it('skips blank row', () => expect(rowToApplication(['', '', ''], idx, 5)).toBeNull());
it('throws when original header missing', () => expect(() => headerIndex(['บริษัท'])).toThrow(/ตำแหน่ง/));
expect(normalizeApplyChannel('Apply on LinkedIn')).toBe('LinkedIn');
expect(normalizeApplyChannel('ส่งทาง Line')).toBe('อื่น ๆ');
expect(suggestContacts('hr@scg.com', null)).toBe('scg.com');
expect(suggestContacts('somchai.hr@gmail.com', null)).toBe('somchai.hr@gmail.com');
expect(suggestContacts(null, 'https://www.agoda.com/careers/123')).toBe('agoda.com');
expect(suggestContacts(null, 'https://th.linkedin.com/jobs/1')).toBe('');
expect(mapExtractionToApplication({ ...validPosting, programType: 'Unknown' }, null)).toMatchObject({ programType: '', status: 'ยังไม่สมัคร' });
```

- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3:** Commit `feat: sheet row mapping and field normalizers`.

---

### Task 6: Sheets repository and setup script

**Files:**
- Create: `src/lib/sheets/client.ts`, `src/lib/sheets/applications.ts`, `src/lib/sheets/system.ts`, `scripts/setup-sheet.ts`
- Test: `tests/applications.test.ts`, `tests/setupSheet.test.ts`

**Interfaces:**
- Consumes: Task 5 mapping, `getEnv()`.
- Produces:
  - `getSheets(): sheets_v4.Sheets` (JWT from service account, scope `https://www.googleapis.com/auth/spreadsheets`).
  - `applications.ts` (all take optional `sheets` for tests):
    `listApplications(): Promise<Application[]>` (reads `SHEET_NAME` with `UNFORMATTED_VALUE` + `SERIAL_NUMBER`; calls `ensureIds`),
    `ensureIds(apps: Application[], idx: ReturnType<typeof headerIndex>, sheets): Promise<Application[]>` (writes `crypto.randomUUID()` into `id` for rows missing one, one batch update),
    `getApplication(id): Promise<Application | null>`,
    `findByUrl(url): Promise<Application | null>` (compare after trimming and dropping trailing `/` and query string),
    `appendApplication(app): Promise<Application>` (new id; `values.append` range `'Intern Tracker'!A:A`, `USER_ENTERED`, `INSERT_ROWS`),
    `updateApplication(id, patch: Partial<Application>): Promise<Application>` (writes only patched cells).
  - `system.ts`: `DETAILS_SHEET = '_details'` columns `id, json`; `EXTRACTIONS_SHEET = '_extractions'` columns `id, savedAt, sourceType, sourceText, aiJson, finalJson, model, promptVersion`; `MAX_CELL_CHARS = 45000` (truncate). `saveDetails(id, details: PostingExtraction)`, `getDetails(id): Promise<PostingExtraction | null>`, `logExtraction(entry)`.
  - `setupSheet(sheets, spreadsheetId): Promise<string[]>` (returns list of actions taken): adds missing `ADDED_HEADERS` after the last used header; leaves the ประเภท dropdown as `Summer, Co-op, Both`; creates hidden `_details`/`_extractions` with headers if missing. Second run returns `[]`. `scripts/setup-sheet.ts` calls it with real client and prints actions.

- [ ] **Step 1: Write failing tests** using an in-memory fake of the `sheets.spreadsheets` methods used:

```ts
it('ensureIds assigns ids only to rows without one', ...);
it('append writes original columns in place and id in added column', ...);
it('update writes only patched cells', ...);
it('findByUrl ignores trailing slash and query', ...);
it('setupSheet adds 3 headers and system sheets, second run is no-op', async () => { expect(await setupSheet(fake, 'x')).not.toEqual([]); expect(await setupSheet(fake, 'x')).toEqual([]); });
it('truncates sourceText to MAX_CELL_CHARS', ...);
```

- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3 [USER]:** Manual: create service account in Google Cloud, enable Sheets API, share the user's sheet with the service account email (Editor), fill `.env.local`, run `npm run setup:sheet`. Expected: actions printed; sheet has `id, อีเมลติดต่อ, วันสัมภาษณ์` after `หมายเหตุ` and two hidden sheets. Run again → no actions. If the sheet is a "Convert to table" table, confirm appended rows land inside it; if not, switch append to writing the first empty row in the table range.
- [ ] **Step 4:** Commit `feat: Google Sheets repository and idempotent setup script`.

---

### Task 7: API routes

**Files:**
- Create: `src/app/api/extract/route.ts`, `src/app/api/applications/route.ts`, `src/app/api/applications/[id]/route.ts`, `src/lib/api/handlers.ts`
- Test: `tests/handlers.test.ts`

**Interfaces:**
- Consumes: Tasks 3, 4, 5, 6.
- Produces (handlers take a `deps` object so tests inject fakes; route files wire real deps):
  - `POST /api/extract` body `{ kind: 'text', text: string } | { kind: 'url', url: string }` →
    200 `{ extraction: PostingExtraction, application: Omit<Application,'id'|'rowNumber'>, sourceText: string, raw: string, promptVersion: string }`;
    422 `{ error: 'fetch_failed'|'too_short'|'login_wall'|'invalid_url', message }` (message tells user to paste text instead; Gemini not called);
    502 `{ error: 'quota'|'invalid_response'|'ai_error', message }`;
    400 for empty text or text > 50,000 chars.
  - `POST /api/applications` body `{ application, extraction, sourceType: 'text'|'url', sourceText, raw, promptVersion, confirmDuplicate?: boolean }` →
    409 `{ error: 'duplicate', existing: Application }` when `findByUrl` hits and not confirmed; else 201 `Application` after `appendApplication`, `saveDetails`, `logExtraction` (finalJson = submitted application). Validate body with Zod; `status`, `applyChannel`, `programType` must be allowed values.
  - `GET /api/applications` → `Application[]`.
  - `GET /api/applications/[id]` → `{ application, details: PostingExtraction | null }` or 404.
  - `PATCH /api/applications/[id]` body `Partial<Application>` (validated, `id`/`rowNumber` ignored) → updated `Application`.

- [ ] **Step 1: Write failing tests**

```ts
it('url login wall → 422, generate not called', ...);
it('quota → 502 quota', ...);
it('text ok → 200 with mapped application status ยังไม่สมัคร', ...);
it('duplicate url → 409 then 201 with confirmDuplicate', ...);
it('invalid status in body → 400', ...);
it('save logs extraction with ai and final json', ...);
```

- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3:** Commit `feat: extract and applications API routes`.

---

### Task 8: Add-posting page

**Files:**
- Create: `src/app/add/page.tsx`, `src/components/ReviewForm.tsx`
- Test: `tests/reviewForm.test.ts` (pure helper only)

**Interfaces:**
- Consumes: `/api/extract`, `/api/applications` (Task 7), `STATUSES`, `APPLY_CHANNELS`, `PROGRAM_TYPES`.
- Produces: `fieldsToHighlight(e: PostingExtraction): Set<string>` in `src/components/reviewHelpers.ts` (union of `uncertainFields` and every top-level field that is `null` or empty array), mapping extraction field names to form fields (`applyClose`→วันปิดรับสมัคร etc.).

Page behavior: one textarea (text or URL; a single line starting with `http` is treated as URL), "สรุป" button, loading state, error messages from 422/502 shown in Thai. Review form edits the sheet fields (บริษัท, ตำแหน่ง, ประเภท, วันปิดรับสมัคร, ช่องทางสมัคร, ลิงก์ประกาศ, อีเมลติดต่อ, หมายเหตุ) plus read-only extracted extras (คุณสมบัติ, ค่าตอบแทน, เอกสารที่ต้องใช้, ระยะเวลา, ช่วงฝึก, สถานที่). Highlighted fields get a visible warning style and "ประกาศไม่ระบุ / AI ไม่แน่ใจ". Empty อีเมลติดต่อ shows no warning. On 409, show existing row and "บันทึกซ้ำ" button. After save, redirect to `/`. Layout works at 375px width.

- [ ] **Step 1: Write failing test** for `fieldsToHighlight`: `uncertainFields: ['applyClose']` plus `compensation: null` → set contains both.
- [ ] **Step 2:** Run → FAIL. Implement helper and page. Run → PASS.
- [ ] **Step 3:** Manual: `npm run dev`, paste 5 real postings (Thai + English, one with no deadline). Expected: rows appear in the sheet, highlighted fields correct, `_extractions` has 5 rows.
- [ ] **Step 4:** Commit `feat: add-posting page with review form`.

---

### Task 9: Dashboard and detail page

**Files:**
- Create: `src/lib/dashboard.ts`, `src/app/page.tsx`, `src/app/applications/[id]/page.tsx`, `src/components/ApplicationTable.tsx`
- Test: `tests/dashboard.test.ts`

**Interfaces:**
- Consumes: `listApplications`, `getApplication`, `getDetails`, `PATCH /api/applications/[id]`, `todayIso`, `daysBetween`.
- Produces: `selectUrgent(apps: Application[], today: string): UrgentItem[]` where `UrgentItem = { app: Application; daysLeft: number; level: 'red' | 'orange' | 'normal' }`. Includes only `status === 'ยังไม่สมัคร'`, non-null `applyClose`, `daysLeft >= 0`; sorted ascending; `red` ≤ 3 days, `orange` ≤ 7 (designer's call).
  `filterByStatus(apps, status: Status | 'all'): Application[]`.

Dashboard (server component reading Sheets directly): "ใกล้ปิดรับ (ยังไม่สมัคร)" box (hidden when empty), "ทั้งหมด" list with status filter, "+ เพิ่มประกาศ" button. Rows link to detail page. Detail page: edit all sheet fields (status dropdown, dates, contacts, notes), show extracted extras from `_details`, quick action "สมัครแล้ว" → PATCH `{ status: 'Applied', appliedDate: todayIso() }`. Mobile-first layout.

- [ ] **Step 1: Write failing tests**

```ts
it('excludes applied, past, and no-deadline rows', ...);
it('sorts by daysLeft and assigns levels', () => { /* 2 days → red, 6 → orange, 10 → normal */ });
it('deadline today → daysLeft 0, included', ...);
```

- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3:** Manual: edit a status directly in Google Sheets, reload dashboard → change visible. Use "สมัครแล้ว" → row leaves urgent box, sheet shows Applied + today.
- [ ] **Step 4:** Commit `feat: dashboard with urgent deadlines and detail editing`.

---

### Task 10: Login (single allowed email)

**Files:**
- Create: `src/auth.ts`, `src/middleware.ts`, `src/app/api/auth/[...nextauth]/route.ts`, `src/lib/allowlist.ts`
- Test: `tests/allowlist.test.ts`

**Interfaces:**
- Produces: `isAllowedEmail(email: string | null | undefined, allowed: string): boolean` (case-insensitive, trimmed; false for empty). Auth.js v5 with Google provider; `signIn` callback returns `isAllowedEmail(...)`. Middleware: every path except `/api/auth/*`, Next static assets, and `/favicon.ico` requires a session; unauthenticated page requests redirect to sign-in, API requests get 401 JSON.

- [ ] **Step 1: Write failing tests**: allowed match, case difference allowed, other email rejected, empty rejected.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3 [USER]:** Manual: create OAuth client (Web) in Google Cloud with redirect `http://localhost:3000/api/auth/callback/google`; login with own account works; another Google account is refused; `curl http://localhost:3000/api/applications` → 401.
- [ ] **Step 4:** Commit `feat: restrict app to a single Google account`.

---

### Task 11: Deploy and README

**Files:**
- Create/Modify: `README.md`

- [ ] **Step 1 [USER]:** Push repo to GitHub (public). Confirm CI green. Confirm `git log -p` contains no secret or real Spreadsheet ID (`git grep -n "<first 6 chars of real id>"` returns nothing).
- [ ] **Step 2 [USER]:** Import to Vercel, set all env vars, add production redirect URI `https://<app>.vercel.app/api/auth/callback/google` to the OAuth client.
- [ ] **Step 3 [USER]:** Verify on phone: login, add a posting by pasting text, see it on dashboard. Logged-out browser gets redirected; another account refused.
- [ ] **Step 4:** README: problem in 1–2 sentences, architecture diagram (spec §5), local setup (Google Cloud service account + sheet sharing, OAuth client, AI Studio key, `npm run setup:sheet`), privacy (what goes to Gemini, free-tier data note), roadmap (stages 3–5). Sample data only.
- [ ] **Step 5:** Commit `docs: README with setup and architecture`.
