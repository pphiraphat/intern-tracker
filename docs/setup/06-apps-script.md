# ตั้งค่า Apps Script ใน Sheet (แก้ Sheet → ปฏิทินเปลี่ยนเอง)

หลังตั้งค่านี้:

```
แก้ในเว็บ   ──▶  Sheet + ปฏิทิน (ทันที — เหมือนเดิม)
แก้ใน Sheet ──▶  ปฏิทิน (ภายในไม่กี่วินาที — ใหม่)
ปฏิทิน       ──▶  ใช้ดู/แจ้งเตือนอย่างเดียว
```

สคริปต์อยู่ในตัว Sheet เอง (Google รันให้ฟรี) ทุกครั้งที่คุณแก้ Sheet มันจะเรียกเว็บ InternTracker ว่า "ซิงก์ปฏิทินที"
เว็บตรวจรหัสลับ `SYNC_SECRET` ก่อน — ใครไม่มีรหัสเรียกไม่ได้

ต้องทำ `05-google-calendar.md` เสร็จก่อน และโค้ดล่าสุดต้อง deploy ขึ้น Vercel แล้ว
(สคริปต์เรียกได้แค่เว็บจริง — Google เข้าถึง localhost ในเครื่องคุณไม่ได้)

## 1. สร้างรหัสลับ แล้วใส่ใน Vercel

1. สุ่มรหัส (PowerShell):

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

2. Vercel → **Settings → Environment Variables** → เพิ่ม `SYNC_SECRET` = ค่าที่ได้ → Save
3. **Deployments → ⋯ → Redeploy**

(ใส่ใน `.env.local` ด้วยก็ได้ แต่ไม่จำเป็น — สคริปต์ไม่เรียก localhost)

## 2. วางสคริปต์ใน Sheet

1. เปิด Google Sheet "Intern tracker" → เมนู **ส่วนขยาย → Apps Script**
2. ตั้งชื่อโปรเจกต์ (มุมซ้ายบน) เป็น `InternTracker`
3. ลบโค้ดเดิมในไฟล์ `Code.gs` ทั้งหมด → วางเนื้อหาจากไฟล์ `apps-script/Code.gs` ใน repo นี้ → กด 💾 บันทึก

## 3. ใส่ค่าตั้งค่าในสคริปต์

1. แถบซ้าย ⚙️ **การตั้งค่าโปรเจกต์ (Project Settings)** → เลื่อนลงล่าง **คุณสมบัติของสคริปต์ (Script Properties)** → **เพิ่มคุณสมบัติ**
2. เพิ่ม 2 ค่า:

   | Property | Value |
   |---|---|
   | `SYNC_URL` | `https://intern-tracker-six-beta.vercel.app` (ไม่มี `/` ท้าย) |
   | `SYNC_SECRET` | ค่าเดียวกับที่ใส่ใน Vercel |

3. **บันทึกคุณสมบัติของสคริปต์**

## 4. ติดตั้งตัวดักการแก้ไข (ครั้งเดียว)

1. กลับไปหน้า **โปรแกรมแก้ไข (Editor)** (ไอคอน `< >`)
2. แถบด้านบน เลือกฟังก์ชัน **`setup`** → กด **▶ เรียกใช้ (Run)**
3. Google จะขอสิทธิ์ → **ตรวจสอบสิทธิ์** → เลือกบัญชีคุณ
   - ถ้าขึ้น "Google hasn't verified this app" → **Advanced → Go to InternTracker (unsafe)** — ปลอดภัย เพราะเป็นสคริปต์ของคุณเอง
   - สิทธิ์ที่ขอ: ดู/แก้ Sheet นี้, เชื่อมต่อบริการภายนอก (เรียกเว็บคุณ), จัดการตัวทริกเกอร์
4. ดู **บันทึกการดำเนินการ (Execution log)** ด้านล่าง ต้องขึ้น:

   ```
   Trigger installed. Test sync against https://… …
   ✓ {"checked":1,"updated":0,"removed":0,"failed":0}
   ```

## 5. ทดสอบ

- [ ] แก้วันปิดรับของ SCG ใน Sheet → รอ ~5–10 วินาที → เปิด Google Calendar → นัด `ปิดรับ: SCG` ย้ายตาม
- [ ] เปลี่ยนสถานะ SCG ใน Sheet เป็น Applied → นัดปิดรับหายไป → เปลี่ยนกลับ → นัดกลับมา
- [ ] ดูประวัติการทำงาน: Apps Script → แถบซ้าย ⏱ **การดำเนินการ (Executions)** → เห็น `onSheetChange` สถานะ "เสร็จสมบูรณ์"

## แก้ปัญหา

| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| `Set SYNC_URL …` / `Set SYNC_SECRET …` | ยังไม่ได้ใส่ Script Properties (ข้อ 3) หรือรหัสสั้นกว่า 24 ตัว |
| `✗ HTTP 401` | `SYNC_SECRET` ในสคริปต์กับใน Vercel ไม่ตรงกัน หรือ Vercel ยังไม่ Redeploy หลังใส่ |
| `✗ HTTP 503` | Vercel ยังไม่มี `GOOGLE_CALENDAR_ID` |
| `✗ HTTP 404` | `SYNC_URL` ผิด หรือโค้ดล่าสุดยังไม่ได้ deploy |
| แก้ Sheet แล้วไม่มี `onSheetChange` ใน Executions | ยังไม่ได้รัน `setup` (ข้อ 4) — รันซ้ำได้ ไม่สร้างทริกเกอร์ซ้ำ |

> เปลี่ยนรหัสลับเมื่อไร: แก้ทั้งใน Vercel (แล้ว Redeploy) และใน Script Properties ให้ตรงกัน
