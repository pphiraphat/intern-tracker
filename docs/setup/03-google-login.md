# ตั้งค่าล็อกอินด้วย Google (Task 10)

แอปจะให้เข้าได้เฉพาะบัญชี Google ของคุณบัญชีเดียว (`ALLOWED_EMAIL`)
ยังไม่ตั้งค่า = ทุกหน้าจะเด้งไปหน้า `/login` และ API ตอบ 401 (ปลอดภัยไว้ก่อน)

ใช้ Google Cloud project เดิม (ที่สร้าง service account ไว้) ได้เลย ฟรี ไม่ต้องผูกบัตร

## 1. หน้าขอความยินยอม (OAuth consent screen)

1. เปิด https://console.cloud.google.com → เลือก project เดิมด้านบน
2. เมนู **APIs & Services → OAuth consent screen** (บางทีชื่อ **Google Auth Platform**) → **Get started**
3. กรอก:
   - App name: `InternTracker`
   - User support email: อีเมลของคุณ
   - Audience: **External**
   - Contact email: อีเมลของคุณ
4. กด Create
5. ไปที่ **Audience** → ปล่อยเป็น **Testing** → **Test users → Add users** → ใส่อีเมล Gmail ของคุณ → Save
   (โหมด Testing ใช้ได้เฉพาะ test users — ดีแล้ว เพราะแอปนี้ของคุณคนเดียว)

## 2. สร้าง OAuth Client

1. เมนู **Clients** (หรือ **Credentials → Create credentials → OAuth client ID**)
2. Application type: **Web application**, Name: `InternTracker web`
3. **Authorized JavaScript origins** → Add URI: `http://localhost:3000`
4. **Authorized redirect URIs** → Add URI: `http://localhost:3000/api/auth/callback/google`
5. กด Create → จะเห็น **Client ID** และ **Client secret** (คัดลอกไว้ อย่าส่งในแชต)

> ตอน deploy ขึ้น Vercel (Task 11) จะต้องกลับมาเพิ่ม URI ของเว็บจริงอีกชุด

## 3. ใส่ค่าใน `.env.local`

เปิด `.env.local` แล้วเติม 4 บรรทัดนี้:

```
AUTH_GOOGLE_ID=<Client ID>
AUTH_GOOGLE_SECRET=<Client secret>
ALLOWED_EMAIL=<อีเมล Gmail ของคุณ>
AUTH_SECRET=<สุ่มใหม่ ดูด้านล่าง>
```

สร้าง `AUTH_SECRET` (สุ่ม 32 ไบต์) ด้วยคำสั่งนี้ใน PowerShell แล้วคัดลอกผลไปใส่:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

## 4. รีสตาร์ท dev server

กด `Ctrl+C` ในหน้าต่างที่รัน แล้วรัน `npm.cmd run dev` ใหม่ (ค่า env อ่านตอนเริ่มเท่านั้น)

## 5. ทดสอบ

- [ ] เปิด http://localhost:3000 → เด้งไปหน้าเข้าสู่ระบบ → กด "เข้าสู่ระบบด้วย Google" → เลือกบัญชีของคุณ → กลับมาหน้า Dashboard
- [ ] ออกจากระบบ (เมนูบนขวา) → กลับไปหน้าเข้าสู่ระบบ
- [ ] ลองบัญชี Google อื่น → ขึ้น "บัญชีนี้ไม่มีสิทธิ์เข้าใช้" (ถ้าบัญชีนั้นไม่ใช่ test user Google จะบล็อกเองก่อน — ก็ถือว่าผ่าน)
- [ ] เปิดหน้าต่างไม่ระบุตัวตน (incognito) ไปที่ http://localhost:3000/api/applications → ต้องได้ `{"error":"unauthorized",...}`
