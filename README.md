# LearnZy V2 (Phase 1–3 Complete)

Lean Multi-School AI Learning Platform built with **Spring Boot 4.2.0 (Java 21 Virtual Threads)** + **Next.js 16 (TypeScript, Tailwind CSS 4, TanStack Query)** across 4 backend microservices and 1 unified frontend.

## Services Overview

| Service | Default Port | Health Endpoint | Responsibility |
| --- | --- | --- | --- |
| `frontend` | `:3000` | `http://localhost:3000` | Next.js 16 role workspaces (`/login`, `/system-admin`, `/school`, `/teacher`, `/student`) |
| `api-gateway` | `:8080` | `/api/health`, `/api/health/services` | Single entry point, CORS, JWT auth, trusted headers, Upstash/in-memory rate limit, `/internal/**` block |
| `identity-school-service` | `:8081` | `/actuator/health` | Schools, 4-role accounts, `tokenVersion` revocation, academic terms, curriculum presets, Smart Upsert, audit logs |
| `learning-service` | `:8082` | `/actuator/health` | Classrooms, units, PDF materials (PDFBox + R2/Local storage), assignments, grading, AI draft feedback, CSV export, chat, notifications |
| `tutor-service` | `:8083` | `/actuator/health` | Socratic AI Tutor (Gemini + Thai fallback), Hybrid RAG, BehaviorRisk engine, Zero-PII scrubbing, Quick Quiz, Review Deck, Boss Battle, Oral Exam |

## Quick Start (Zero Docker — Windows PowerShell)

1. **Optional:** Copy `.env.example` to `.env` to connect **Supabase PostgreSQL**, **Upstash Redis REST**, **Google Gemini API**, and **Cloudflare R2**. Leave external variables blank to run immediately with local H2 (PostgreSQL mode), in-memory rate limiting, local disk storage, and the deterministic Thai Socratic fallback.
2. **If port `8080` is already in use** (for example by Oracle `TNSLSNR`): add these two lines to `.env`:
   ```env
   GATEWAY_PORT=18080
   NEXT_PUBLIC_API_URL=http://localhost:18080/api
   ```
3. **Start all 5 services:**
   ```powershell
   .\dev-start.ps1
   ```
4. **Open & verify:**
   - Web UI: `http://localhost:3000`
   - API Gateway Health: `http://localhost:8080/api/health`
   - All Services Health: `http://localhost:8080/api/health/services`
   - Default System Admin: `sysadmin@learnzy.local` / `Admin@1234`

## Manual Commands

### Run Full Backend Test Suite (All 5 Gradle Modules)
```powershell
Set-Location backend
.\gradlew.bat cleanTest test --console=plain
```

### Run Backend Services Individually
```powershell
Set-Location backend
.\gradlew.bat :identity-school-service:bootRun --console=plain
.\gradlew.bat :learning-service:bootRun --console=plain
.\gradlew.bat :tutor-service:bootRun --console=plain
.\gradlew.bat :api-gateway:bootRun --console=plain
```

### Run Frontend Typecheck, Build, or Dev Server
```powershell
Set-Location frontend
npm ci
npx tsc --noEmit
npm run build
npm run dev
```

### Build Docker Containers Locally (Optional)
All backend Dockerfiles use `backend/` as the Docker build context:
```powershell
docker build -f backend/api-gateway/Dockerfile -t learnzy-gateway backend
docker build -f backend/identity-school-service/Dockerfile -t learnzy-identity backend
docker build -f backend/learning-service/Dockerfile -t learnzy-learning backend
docker build -f backend/tutor-service/Dockerfile -t learnzy-tutor backend
docker build -f frontend/Dockerfile -t learnzy-frontend frontend
```

## CI & Cloud Deployment
- **GitHub Actions CI:** [.github/workflows/ci.yml](.github/workflows/ci.yml) runs Java 21 Gradle tests (`backend`) and Node 22 TypeScript + Next.js build (`frontend`) on every push and pull request.
- **Render Blueprint:** [render.yaml](render.yaml) provisions all 4 backend microservices on Render Free Tier with shared secrets (`envVarGroups`).
- **Vercel Config:** [frontend/vercel.json](frontend/vercel.json) configures Next.js security headers.
- **Step-by-Step Deployment Guide (TH/EN):** [docs/DEPLOY_GUIDE.md](docs/DEPLOY_GUIDE.md)
- **Architecture Design:** [docs/V2_ARCHITECTURE_DESIGN.md](docs/V2_ARCHITECTURE_DESIGN.md)
