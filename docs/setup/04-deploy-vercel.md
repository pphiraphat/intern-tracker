# Deploy ขึ้น Vercel (Task 11)

เป้าหมาย: เปิดแอปจากมือถือได้ที่ `https://<ชื่อแอป>.vercel.app` ฟรีทั้งหมด (GitHub ฟรี + Vercel Hobby)

ก่อนเริ่ม: ล็อกอินบน localhost ต้องใช้ได้แล้ว (ทำ `03-google-login.md` ครบ)

> **กฎเหล็ก:** ค่าลับ (key, secret, Spreadsheet ID) อยู่ใน `.env.local` กับหน้า Settings ของ Vercel เท่านั้น
> ห้ามอยู่ในโค้ด ห้ามอยู่ใน commit ห้ามส่งในแชต — `.gitignore` กัน `.env*` ไว้แล้ว

## 1. Commit โค้ด

ในโฟลเดอร์ `InternTracker` (PowerShell):

1. ลบไฟล์ว่างชื่อ `npm` ที่โผล่มาที่ root (น่าจะเกิดจากพิมพ์คำสั่งผิด ไม่ได้ใช้):

   ```powershell
   Remove-Item npm
   ```

2. ดูว่าจะ commit อะไรบ้าง — **ต้องไม่มี** `.env.local`, `*.pem`, `service-account*.json`:

   ```powershell
   git add -A
   git status
   ```

3. ถ้ารายการโอเค:

   ```powershell
   git commit -m "feat: InternTracker app (extract, dashboard, edit, login)"
   ```

> บอก Claude ก่อน commit ได้ — Claude ตรวจซ้ำให้ว่าไม่มีค่าลับติดไป (โดยไม่เปิดดูค่า)

## 2. สร้าง repo บน GitHub แล้ว push

1. https://github.com/new
   - Repository name: `intern-tracker`
   - **Public** (ใช้เป็น portfolio ได้ — ไม่มีค่าลับในโค้ด) หรือ Private ถ้ายังไม่อยากเปิด
   - **ไม่ต้อง** ติ๊ก Add README / .gitignore / license (มีอยู่แล้ว)
2. กด Create แล้วคัดลอกคำสั่งชุด "…or push an existing repository from the command line" มารัน หน้าตาประมาณนี้:

   ```powershell
   git remote add origin https://github.com/<username>/intern-tracker.git
   git branch -M main
   git push -u origin main
   ```

3. เปิดแท็บ **Actions** ของ repo → CI ต้องขึ้นเครื่องหมายถูกสีเขียว (lint + test + build)

## 3. Import เข้า Vercel

1. https://vercel.com/signup → **Continue with GitHub**
2. **Add New… → Project** → เลือก repo `intern-tracker` → **Import**
3. Framework Preset: Next.js (ขึ้นเอง) — ไม่ต้องแก้ Build settings
4. เปิด **Environment Variables** แล้วใส่ทีละตัว ค่าเดียวกับใน `.env.local`:

   | Name | หมายเหตุ |
   |---|---|
   | `GEMINI_API_KEY` | |
   | `GEMINI_MODEL` | |
   | `GEMINI_FALLBACK_MODEL` | |
   | `SPREADSHEET_ID` | |
   | `GOOGLE_SERVICE_ACCOUNT_EMAIL` | |
   | `GOOGLE_SERVICE_ACCOUNT_KEY` | วางทั้งก้อนรวม `-----BEGIN…` ถึง `…END PRIVATE KEY-----` แบบที่มี `\n` อยู่ในบรรทัดเดียวได้เลย ไม่ต้องใส่ `"` |
   | `AUTH_SECRET` | **สุ่มใหม่สำหรับเว็บจริง** ด้วยคำสั่งเดิม (อย่าใช้ค่าเดียวกับ localhost) |
   | `AUTH_GOOGLE_ID` | |
   | `AUTH_GOOGLE_SECRET` | |
   | `ALLOWED_EMAIL` | |
   | `SYNC_SECRET` | ไม่บังคับ — สำหรับ Apps Script ใน Sheet (`06-apps-script.md`) |
   | `GOOGLE_CALENDAR_ID` | ไม่บังคับ — ถ้าตั้งค่าปฏิทินแล้ว (`05-google-calendar.md`) |

   ทางลัด: คัดลอกเนื้อหาทั้งไฟล์ `.env.local` ไปวางในช่อง Key ช่องแรก Vercel จะแยกเป็นหลายตัวให้เอง จากนั้นแก้ `AUTH_SECRET` เป็นค่าใหม่

5. กด **Deploy** รอ 1–2 นาที → จะได้ URL เช่น `https://intern-tracker-xxxx.vercel.app` (คัดลอกไว้)

## 4. เพิ่ม URL เว็บจริงใน Google OAuth

ไม่ทำข้อนี้ ล็อกอินบนเว็บจริงจะขึ้น `redirect_uri_mismatch`

1. https://console.cloud.google.com → project เดิม → **Google Auth Platform → Clients** → คลิก `InternTracker web`
2. **Authorized JavaScript origins** → Add URI: `https://<ชื่อแอป>.vercel.app`
3. **Authorized redirect URIs** → Add URI: `https://<ชื่อแอป>.vercel.app/api/auth/callback/google`
4. Save (มีผลภายในไม่กี่นาที) — ของ localhost เก็บไว้เหมือนเดิม

> ใช้ URL หลักของโปรเจกต์ (Vercel → Project → Domains) ไม่ใช่ URL ยาวของแต่ละ deployment ที่มีเลขสุ่ม

## 5. ทดสอบบนมือถือ

- [ ] เปิด URL เว็บจริง → เด้งไปหน้าเข้าสู่ระบบ → ล็อกอินด้วยบัญชีของคุณ → เห็น Dashboard พร้อมข้อมูลจาก Sheet
- [ ] เพิ่มประกาศ 1 อัน (วางข้อความหรือแคปหน้าจอ) → บันทึก → ขึ้นใน Dashboard และใน Sheet
- [ ] กดรูปโปรไฟล์ → ออกจากระบบ → กลับไปหน้าเข้าสู่ระบบ
- [ ] เปิดหน้าต่างไม่ระบุตัวตน ไปที่ `https://<ชื่อแอป>.vercel.app/api/applications` → ต้องได้ `{"error":"unauthorized",...}`
- [ ] (ถ้าสะดวก) ลองบัญชีอื่น → ถูกปฏิเสธ

## ต่อจากนี้

- push ขึ้น `main` เมื่อไร Vercel deploy ใหม่ให้เอง
- แก้ค่าใน Environment Variables แล้วต้องกด **Redeploy** ถึงจะมีผล
- ปุ่ม "N" มุมจอเห็นเฉพาะตอน `npm run dev` — เว็บจริงไม่มี

## แก้ปัญหาที่เจอบ่อย

| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| `redirect_uri_mismatch` ตอนล็อกอิน | ยังไม่ได้ทำข้อ 4 หรือพิมพ์ URL ไม่ตรง (ต้องเป็น `https://` ไม่มี `/` ท้าย origin) |
| หน้า "ระบบล็อกอินยังตั้งค่าไม่ครบ" | ขาด `AUTH_SECRET` / `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` ใน Vercel → ใส่แล้ว Redeploy |
| ล็อกอินได้แต่ Dashboard ขึ้นแถบแดงอ่าน Sheet ไม่ได้ | `GOOGLE_SERVICE_ACCOUNT_KEY` วางไม่ครบ หรือ `SPREADSHEET_ID` ผิด |
| "บัญชีนี้ไม่มีสิทธิ์เข้าใช้" ทั้งที่เป็นบัญชีตัวเอง | `ALLOWED_EMAIL` ใน Vercel สะกดไม่ตรงกับอีเมลที่เลือกตอนล็อกอิน |
| Google ขึ้น "Access blocked" | บัญชีนั้นไม่ได้เป็น test user (Google Auth Platform → Audience → Test users) |
