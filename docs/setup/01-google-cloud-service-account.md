# ตั้งค่า Google Cloud ให้แอปอ่าน/เขียน Google Sheet

ทำครั้งเดียว ใช้เวลาประมาณ 15–20 นาที ผลลัพธ์คือ "บัญชีของแอป" (service account) ที่มีสิทธิ์แก้ไข Sheet ของคุณได้แผ่นเดียว และค่า 3 ตัวใน `.env.local`

> **ความปลอดภัย:** ไฟล์ key (JSON) ที่ได้ในขั้น 4 เทียบเท่ารหัสผ่านที่เขียน Sheet ได้ ห้าม commit ห้ามวางในแชต และห้ามส่งให้ใคร

## 1. เลือกโปรเจกต์

1. เปิด https://console.cloud.google.com
2. ที่แถบบนสุด กดตัวเลือกโปรเจกต์ แล้วเลือกโปรเจกต์ที่สร้างไว้ตอนทำ Gemini API key (เช่น `intern-tracker`) หรือสร้างใหม่ก็ได้

## 2. เปิด Google Sheets API

1. เมนู ☰ → **APIs & Services** → **Library**
2. ค้นหา **Google Sheets API** → กด **Enable**

## 3. สร้าง service account

1. เมนู ☰ → **IAM & Admin** → **Service Accounts**
2. กด **Create service account**
3. Name: `intern-tracker-app` → กด **Create and continue**
4. หน้า "Grant this service account access to project" → **ไม่ต้องเลือก role** → กด **Continue** → **Done**
   (แอปไม่ต้องการสิทธิ์อะไรในโปรเจกต์ ต้องการแค่สิทธิ์ใน Sheet ซึ่งให้ในขั้น 6)

## 4. สร้าง key แบบ JSON

1. กดเข้าไปที่ service account ที่เพิ่งสร้าง → แท็บ **Keys**
2. **Add key** → **Create new key** → เลือก **JSON** → **Create**
3. เบราว์เซอร์จะดาวน์โหลดไฟล์ `.json` มา **อย่าวางไฟล์นี้ในโฟลเดอร์โปรเจกต์**
   (ถ้าขึ้นว่าองค์กรห้ามสร้าง key ให้บอกผม จะเปลี่ยนวิธี)

## 5. ใส่ค่าลง `.env.local`

เปิดไฟล์ JSON ด้วย VS Code หรือ Notepad แล้วคัดลอก 2 ค่าไปใส่ใน `InternTracker/.env.local`:

| ใน JSON | ใส่ในตัวแปร | ตัวอย่างรูปแบบ |
|---|---|---|
| `client_email` | `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `intern-tracker-app@xxxx.iam.gserviceaccount.com` |
| `private_key` | `GOOGLE_SERVICE_ACCOUNT_KEY` | `"-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"` |

- `private_key` ให้คัดลอก**ทั้งก้อนรวมเครื่องหมายคำพูด `"` หัวท้าย** และคง `\n` ไว้ตามเดิม ไม่ต้องแก้เป็นขึ้นบรรทัดใหม่
- ทุกค่าอยู่ในบรรทัดเดียวต่อท้าย `=`

แล้วใส่ ID ของ Sheet:

- เปิด Google Sheet ดู URL: `https://docs.google.com/spreadsheets/d/`**`ตรงนี้คือ ID`**`/edit...`
- คัดลอกส่วนระหว่าง `/d/` กับ `/edit` ใส่ใน `SPREADSHEET_ID=`

บันทึกไฟล์ (Ctrl+S) แล้ว**ลบไฟล์ JSON ที่ดาวน์โหลดมาทิ้ง** หรือย้ายไปเก็บที่ปลอดภัยนอกโปรเจกต์

## 6. แชร์ Sheet ให้ service account

1. เปิด Google Sheet → ปุ่ม **Share** มุมขวาบน
2. วางอีเมล `client_email` (อันที่ลงท้ายด้วย `iam.gserviceaccount.com`)
3. สิทธิ์: **Editor**
4. เอาติ๊ก **Notify people** ออก → กด **Share**

## 7. บอกผมว่าเสร็จแล้ว

ผมจะทดสอบด้วยการอ่านหัวตารางของ Sheet อย่างเดียว (ไม่เขียนอะไร) และจะไม่แสดงค่าลับใด ๆ บนจอ
