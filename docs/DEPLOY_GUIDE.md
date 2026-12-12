# LearnZy V2 — Free-Tier Cloud Deployment Guide (คู่มือ Deploy บนคลาวด์แบบฟรี 100%)

คู่มือนี้สรุปขั้นตอนการนำ **LearnZy V2** ขึ้นระบบจริงบน Free Tier ทั้งหมด **โดยไม่ต้องเสียค่าบริการรายเดือน** ประกอบด้วย 6 ส่วน:
This guide walks through deploying **LearnZy V2** end-to-end on 100% Free-Tier cloud infrastructure:

| Layer | Provider (Free Tier) | Usage in LearnZy V2 |
| --- | --- | --- |
| **Database** | **Supabase** (PostgreSQL) | Single DB split into 3 Flyway schemas (`identity`, `learning`, `tutor`) |
| **Rate Limit Cache** | **Upstash** (Redis REST) | Gateway login & API RPM rate limiting *(optional — has in-memory fallback)* |
| **File Storage** | **Cloudflare R2** (S3 API) | Teacher PDFs, student submissions & chat attachments *(optional — has local fallback)* |
| **AI Tutor Engine** | **Google AI Studio** (Gemini) | Socratic Tutor, Oral Exam & Draft Feedback *(optional — has Thai Socratic fallback)* |
| **Backend (4 Services)** | **Render** (Blueprint Docker) | `learnzy-gateway`, `learnzy-identity`, `learnzy-learning`, `learnzy-tutor` |
| **Frontend** | **Vercel** (Next.js 16) | Web UI (`frontend/`) with security headers (`vercel.json`) |

---

## Prerequisites / สิ่งที่ต้องเตรียมก่อนเริ่ม

1. อัปโหลดโฟลเดอร์ `learnzy-v2/` ขึ้น **GitHub Repository** (ต้องมี `render.yaml`, `backend/`, `frontend/` อยู่ที่ root ของ repository)
2. สมัครบัญชีฟรีบน **GitHub**, **Supabase**, **Upstash**, **Cloudflare**, **Google AI Studio**, **Render**, และ **Vercel**

---

## Step 1: Supabase PostgreSQL (ฐานข้อมูลหลัก)

1. เข้า [Supabase Dashboard](https://supabase.com/dashboard) → กด **New Project**
   - ตั้งชื่อโปรเจกต์ เช่น `learnzy-v2`
   - เลือก Region: **Southeast Asia (Singapore) — `ap-southeast-1`** (ใกล้ประเทศไทยที่สุด)
   - ตั้ง **Database Password** ที่ปลอดภัยและจดเก็บไว้
2. เมื่อโปรเจกต์พร้อมแล้ว ไปที่ **Connect** (ด้านบน) → เลือกแท็บ **Transaction pooler** (Port **`6543`**)
3. นำค่ามาสร้างตัวแปร 3 ตัวสำหรับ Render:
   ```env
   SUPABASE_DB_URL=jdbc:postgresql://aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?prepareThreshold=0&sslmode=require
   SUPABASE_DB_USER=postgres.<YOUR_PROJECT_REF>
   SUPABASE_DB_PASSWORD=<YOUR_DB_PASSWORD>
   ```
   > **Important / สำคัญมาก:** ต้องใส่ `?prepareThreshold=0&sslmode=require` ต่อท้าย `SUPABASE_DB_URL` เสมอเมื่อใช้ Supabase Transaction Pooler (`:6543`) เพื่อป้องกันปัญหา prepared statement conflict กับ PgBouncer และไม่ต้องสร้างตารางเอง เพราะ Flyway ของแต่ละ Service จะสร้าง schema `identity`, `learning`, และ `tutor` ให้อัตโนมัติเมื่อเปิดระบบครั้งแรก

---

## Step 2: Upstash Redis REST (Rate Limiting — Optional)

1. เข้า [Upstash Console](https://console.upstash.com/) → **Create Database**
   - Type: **Regional**, Region: **Singapore (`ap-southeast-1`)**
2. เปิดหน้า Database → เลื่อนลงไปหัวข้อ **REST API** แล้วคัดลอก 2 ค่า:
   ```env
   UPSTASH_REDIS_REST_URL=https://<your-endpoint>.upstash.io
   UPSTASH_REDIS_REST_TOKEN=<your-rest-token>
   ```
   > หากข้ามขั้นตอนนี้ `api-gateway` จะสลับไปใช้ **In-Memory Rate Limiter** ให้อัตโนมัติ

---

## Step 3: Cloudflare R2 (คลังเก็บไฟล์ PDF และงานส่ง — Optional)

1. เข้า [Cloudflare Dashboard](https://dash.cloudflare.com/) → เมนู **R2 Object Storage** → กด **Create bucket**
   - ตั้งชื่อ Bucket เช่น `learnzy-materials`
   - Location hint: **Asia-Pacific (APAC)**
2. ไปที่ **R2 Overview** → **Manage R2 API Tokens** → **Create API Token**
   - Permission: **Object Read & Write**
   - Specify bucket: เลือก `learnzy-materials`
3. จดค่าทั้ง 5 ตัว (สามารถดู Account ID จาก URL ของ Cloudflare Dashboard):
   ```env
   R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   R2_BUCKET=learnzy-materials
   R2_ACCESS_KEY_ID=<ACCESS_KEY_ID>
   R2_SECRET_ACCESS_KEY=<SECRET_ACCESS_KEY>
   R2_REGION=auto
   ```
   > **หมายเหตุ:** บน Render Free Tier ดิสก์ภายใน Container จะถูกล้างเมื่อ Container รีสตาร์ท จึงแนะนำให้ตั้งค่า Cloudflare R2 เพื่อให้ไฟล์ PDF และงานส่งนักเรียนไม่สูญหาย

---

## Step 4: Google Gemini API Key (สมอง AI พี่ LZ — Optional)

1. เข้า [Google AI Studio](https://aistudio.google.com/apikey) → กด **Create API Key**
2. เก็บค่าไว้ใช้ใน Render:
   ```env
   GEMINI_API_KEY=<YOUR_GEMINI_API_KEY>
   GEMINI_MODEL=gemini-2.5-flash
   GEMINI_FALLBACK_MODEL=gemini-2.0-flash
   ```
   > หากปล่อย `GEMINI_API_KEY` ว่างไว้ `tutor-service` จะยังทำงานได้ด้วย **Deterministic Thai Socratic Fallback Engine**

---

## Step 5: Deploy 4 Backend Services on Render via Blueprint (`render.yaml`)

1. เข้า [Render Dashboard](https://dashboard.render.com/) → กด **New +** → เลือก **Blueprint**
2. เชื่อมต่อ GitHub Repository ที่มี `render.yaml` ของ `learnzy-v2`
3. Render จะอ่าน `render.yaml` และแสดงรายการที่จะสร้างอัตโนมัติ:
   - **Environment Group:** `learnzy-shared-secrets` (`LEARNZY_AUTH_SECRET` และ `LEARNZY_GATEWAY_SECRET` จะถูก **auto-generate** ให้เหมือนกันทั้ง 4 services)
   - **4 Web Services (Free Plan, Docker, Region Singapore):**
     1. `learnzy-gateway` (`./backend/api-gateway/Dockerfile`, health: `/api/health`)
     2. `learnzy-identity` (`./backend/identity-school-service/Dockerfile`, health: `/actuator/health`)
     3. `learnzy-learning` (`./backend/learning-service/Dockerfile`, health: `/actuator/health`)
     4. `learnzy-tutor` (`./backend/tutor-service/Dockerfile`, health: `/actuator/health`)
4. กรอกค่า Environment Variables ที่เป็น `sync: false` ในหน้าจอ Blueprint หรือใน Render Dashboard หลังสร้างเสร็จ:
   - **ใน Env Group `learnzy-shared-secrets`:**
     - `SUPABASE_DB_URL`, `SUPABASE_DB_USER`, `SUPABASE_DB_PASSWORD`
   - **ใน `learnzy-gateway`:**
     - `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` *(optional)*
     - `LEARNZY_CORS_ORIGINS` *(ใส่ URL ของ Vercel หลังทำ Step 6 เสร็จ)*
   - **ใน `learnzy-identity`:**
     - `LEARNZY_SYSADMIN_PASSWORD` *(ตั้งรหัสผ่าน System Admin ที่แข็งแรง แนะนำ ≥ 12 ตัวอักษร)*
   - **ใน `learnzy-learning`:**
     - `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` *(optional)*
   - **ใน `learnzy-tutor`:**
     - `GEMINI_API_KEY` *(optional)*
5. **ตรวจสอบ URL ระหว่าง Service (สำคัญมากสำหรับ Render Free Tier):**
   - เมื่อ Render สร้างบริการทั้ง 4 เสร็จ ให้ดู Public URL จริงของแต่ละ Service (เช่น `https://learnzy-identity.onrender.com` หรือหากชื่อซ้ำ Render จะเติม suffix เช่น `https://learnzy-identity-ab12.onrender.com`)
   - หากมี suffix ต่อท้าย ให้เข้าไปอัปเดตตัวแปรต่อไปนี้ให้ตรงกับ URL จริง:
     - ใน `learnzy-gateway`: `IDENTITY_SERVICE_URL`, `LEARNING_SERVICE_URL`, `TUTOR_SERVICE_URL`
     - ใน `learnzy-learning`: `TUTOR_SERVICE_URL`
     - ใน `learnzy-tutor`: `LEARNING_SERVICE_URL`
6. รอให้ทั้ง 4 services build และขึ้นสถานะ **Live** (ครั้งแรกอาจใช้เวลา ~3–5 นาทีในการ build Gradle ภายใน Docker)

---

## Step 6: Deploy Next.js Frontend on Vercel

1. เข้า [Vercel Dashboard](https://vercel.com/new) → กด **Add New → Project** → เลือก GitHub Repository ของ `learnzy-v2`
2. ตั้งค่าโปรเจกต์:
   - **Framework Preset:** `Next.js`
   - **Root Directory:** คลิก Edit แล้วเลือก **`frontend`** *(สำคัญมาก)*
   - Vercel จะอ่าน security headers จาก `frontend/vercel.json` ให้อัตโนมัติ
3. เพิ่ม Environment Variable 1 ตัว:
   ```env
   NEXT_PUBLIC_API_URL=https://<YOUR_GATEWAY_SERVICE>.onrender.com/api
   ```
   *(ตัวอย่าง: `https://learnzy-gateway.onrender.com/api` — ไม่ต้องมี `/` ปิดท้าย)*
4. กด **Deploy** และรอจนได้ URL ของหน้าเว็บ เช่น `https://learnzy-v2.vercel.app`
5. **กลับไปที่ Render Dashboard → `learnzy-gateway` → Environment:**
   - อัปเดต `LEARNZY_CORS_ORIGINS` เป็น URL ของ Vercel:
     ```env
     LEARNZY_CORS_ORIGINS=https://learnzy-v2.vercel.app
     ```
   - กด **Save Changes** เพื่อให้ Gateway รีสตาร์ทและอนุญาต CORS จากโดเมน Vercel

---

## Step 7: Verify Deployment (ตรวจสอบหลังขึ้นระบบ)

### 7.1 ตรวจสอบ Health ของทั้งระบบผ่าน API Gateway
> **หมายเหตุ (Render Free Tier Cold Start):** หาก Service ว่างเกิน 15 นาที Render จะพักเครื่องไว้ การเรียกครั้งแรกอาจใช้เวลา ~30–50 วินาทีในการปลุกแต่ละ Service แนะนำให้ลองเปิด `/actuator/health` ของแต่ละ service ก่อน 1 ครั้ง แล้วค่อยเรียก `/api/health/services`

```powershell
# 1. ตรวจสอบ Gateway
Invoke-RestMethod "https://<YOUR_GATEWAY>.onrender.com/api/health"

# 2. ตรวจสอบสถานะ Microservices ทั้ง 4 ตัวพร้อมกัน
Invoke-RestMethod "https://<YOUR_GATEWAY>.onrender.com/api/health/services"
```

ผลลัพธ์ที่ถูกต้องจาก `/api/health/services`:
```json
{
  "status": "UP",
  "gateway": "UP",
  "redisMode": "upstash-rest",
  "services": {
    "identity": "UP",
    "learning": "UP",
    "tutor": "UP"
  }
}
```

### 7.2 ตรวจสอบ End-to-End ผ่านหน้าเว็บ
1. เปิด `https://<YOUR_VERCEL_APP>.vercel.app/login`
2. ล็อกอินด้วยบัญชี System Admin (`sysadmin` / รหัสผ่านที่ตั้งใน `LEARNZY_SYSADMIN_PASSWORD`)
3. สร้างโรงเรียนแรก → สร้าง School Admin → สร้างภาคเรียน (`ACTIVE`) → สร้าง Teacher → สร้างห้องเรียน + ทดลอง Smart Upsert นักเรียน → ล็อกอินเป็นนักเรียนและทดสอบห้องติวพี่ LZ
4. ตรวจสอบ Security Headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`) ใน Browser DevTools → Network Tab

---

## Step 8: Troubleshooting / การแก้ปัญหาที่พบบ่อย

| Symptom / อาการ | Cause & Fix / สาเหตุและวิธีแก้ |
| --- | --- |
| **HTTP `503 SERVICE_UNAVAILABLE`** | Render Free Service ปลายทางกำลัง Cold Start หรือ `*_SERVICE_URL` มี suffix ไม่ตรงกับ URL จริง — ตรวจสอบ URL ใน Render Dashboard และลองเรียกใหม่หลังรอ 30 วินาที |
| **Browser CORS Error** | `LEARNZY_CORS_ORIGINS` บน `learnzy-gateway` ไม่ตรงกับ URL ของ Vercel (ตรวจว่าไม่มี `/` ปิดท้าย และใช้ `https://`) |
| **Flyway / PostgreSQL `prepared statement already exists`** | ลืมใส่ `?prepareThreshold=0&sslmode=require` ใน `SUPABASE_DB_URL` เมื่อใช้พอร์ต `6543` |
| **HTTP `403` เมื่อ `learning-service` ↔ `tutor-service` คุยกัน** | `LEARNZY_GATEWAY_SECRET` ไม่ตรงกันระหว่าง service — ตรวจสอบว่าทุก service ผูกกับ Env Group `learnzy-shared-secrets` เดียวกัน |
| **Local Dev พอร์ต `8080` ชน (Windows)** | เพิ่ม `GATEWAY_PORT=18080` และ `NEXT_PUBLIC_API_URL=http://localhost:18080/api` ใน `.env` แล้วรัน `.\dev-start.ps1` ใหม่ |
