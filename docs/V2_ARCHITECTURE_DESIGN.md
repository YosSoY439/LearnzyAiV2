# LearnZy V2 — Architecture Design (Lean Free-Tier Multi-School Microservices)

## 1. Design Principles
- **Closed 4-Role Multi-School SaaS:** `SYSTEM_ADMIN`, `SCHOOL_ADMIN`, `TEACHER`, `STUDENT`. No public self-registration, no Guest mode, no 5-digit PIN, and no PDPA/cookie banners.
- **Zero-Blocker Free-Tier Ready:** Runs locally with zero Docker (H2 PostgreSQL-compatibility mode + in-memory rate limit + local disk storage + deterministic Thai Socratic fallback) and scales cleanly onto **Vercel + Render + Supabase + Upstash + Cloudflare R2 + Gemini API** via environment variables.
- **High-Throughput Lean Runtime:** Spring Boot 4.2.0 + Java 21 Virtual Threads (`spring.threads.virtual.enabled=true`) + Next.js 16 + TanStack Query.
- **Strict Tenant & Schema Isolation:** Every school-scoped query is filtered by `school_id` derived from a gateway-verified JWT or verified `X-Gateway-Secret` headers. Each backend service owns an isolated PostgreSQL schema (`identity`, `learning`, `tutor`) managed by Flyway.

## 2. System Topology

```text
               [Next.js 16 Frontend :3000 / Vercel]
                                │
                    HTTPS REST + Bearer JWT
                                │
                                ▼
              [api-gateway :8080 / Render Web] ──► Upstash Redis REST
               • HS256 JWT verification              (or In-Memory fallback)
               • Strips spoofed X-* headers & injects verified TenantHeaders
               • Blocks external /api/*/internal/** requests (403)
               • Per-IP Login RPM & Per-User API RPM rate limits (429)
               • Preserves Content-Type & Content-Disposition (CSV/PDF/files)
               • Aggregated /api/health/services & 503 Graceful Degraded Mode
                                │
          ┌─────────────────────┼─────────────────────┐
          ▼                     ▼                     ▼
[:8081] identity-      [:8082] learning-     [:8083] tutor-
  school-service         service               service
  (schema: identity)     (schema: learning)    (schema: tutor)
  • Schools & Terms      • Classrooms & Units  • Socratic AI Tutor (Gemini)
  • 4-Role Users         • PDFBox Materials    • Hybrid RAG (top-2 citations)
  • Curriculum Presets   • Assignments & Grade • BehaviorRisk Engine (0-100)
  • Smart Upsert & CSV   • Direct Chat         • Quick Quiz & Review Deck
  • Audit Logs           • Notifications       • Boss Battle & Oral Exam
          │                     │   ▲                 │   ▲
          │                     │   └── internal ─────┘   │
          │                     │    (X-Gateway-Secret)   │
          ▼                     ▼                         ▼
    ┌──────────────────────────────────────────────────────────┐
    │   Supabase PostgreSQL (Single DB, 3 Flyway Schemas)      │
    │   (Local Dev fallback: per-service H2 PostgreSQL mode)   │
    └──────────────────────────────────────────────────────────┘
                                │                         │
                                ▼                         ▼
                     Cloudflare R2 (S3 SigV4)     Google Gemini API
                     (fallback: ./uploads/)       (fallback: Thai Socratic)
```

## 3. Modules (Phase 1–3 Complete)

| Module | Default Port / Type | Database Schema | Responsibility |
| --- | --- | --- | --- |
| `backend/common-core` | Java Library | — | `Role`, `TokenPayload`, `TenantHeaders`, `TrustedActor`, `TrustedAuthResolver`, `ApiError`, `EventEnvelope`, `PasswordUtil` (PBKDF2-HMAC-SHA256), `JwtTokenUtil` (HMAC-SHA256), `MathTextSanitizer` (LaTeX to Unicode math). |
| `backend/api-gateway` | `:8080` (`${PORT}`) | — | Single public entry point, CORS, JWT verification, trusted header injection, `/internal/**` external block, Upstash/in-memory rate limits, reverse proxy (25 MB multipart, 60s timeout), `/api/health` & `/api/health/services`. |
| `backend/identity-school-service` | `:8081` (`${PORT}`) | `identity` | Schools, multi-role user accounts, `tokenVersion` revocation, academic terms (`ACTIVE`/`READ_ONLY`/`HIDDEN`), curriculum presets, teacher Smart Upsert student generation, bulk CSV import, read-only lookup endpoints (`/api/auth/presets`, `/api/auth/terms`, `/api/auth/school-users`), and tenant-isolated audit logs. |
| `backend/learning-service` | `:8082` (`${PORT}`) | `learning` | AI personas, classrooms & enrollment approvals, lesson units, course materials with Apache PDFBox 3.0.4 extraction & Cloudflare R2 / local disk storage, material access requests, assignments, submissions, AI draft feedback, grading, UTF-8 BOM CSV grade export, direct student-teacher chat, notifications, and `/api/learning/internal/**` context/notification endpoints. |
| `backend/tutor-service` | `:8083` (`${PORT}`) | `tutor` | Socratic AI chat sessions with Gemini API + deterministic Thai fallback, Hybrid RAG over teacher materials, BehaviorRisk scoring & high-risk teacher alerting, Zero-PII scrubbing, Quick Quiz, spaced-repetition Review Deck, XP/Combo/Boss Battle, teacher classroom analytics, Oral Quiz generator, school AI analytics, and `/api/tutor/internal/draft-feedback`. |
| `frontend` | `:3000` (Vercel) | — | Next.js 16 + React 19 + Tailwind CSS 4 + TanStack Query role-based workspaces (`/login`, `/system-admin`, `/school`, `/teacher`, `/student`) with printable QR/credential sheets. |

## 4. Security Boundaries & Inter-Service Trust
- **Passwords:** PBKDF2WithHmacSHA256, 65,536 iterations, 256-bit derived key, 16-byte random salt, constant-time verification.
- **Student Usernames:** `<schoolCode.toLowerCase()>.<studentCode>` (e.g. `mju01.69001`), preventing student ID collisions across schools.
- **Token Revocation:** Logout, password change, or account suspension increments `token_version` or updates `status` in `identity-school-service`.
- **Trusted Headers (`TenantHeaders`):** `X-User-Id`, `X-School-Id`, `X-User-Role`, `X-Username`, `X-Token-Version`, `X-Gateway-Secret`. Any client-supplied `X-*` headers are stripped at `api-gateway`.
- **Internal Service Endpoints (`/api/*/internal/**`):**
  - Blocked externally at `api-gateway` with HTTP `403 FORBIDDEN`.
  - Authenticated between services (`learning-service` <-> `tutor-service`) via constant-time `X-Gateway-Secret` verification (`TrustedAuthResolver.hasValidGatewaySecret`).
- **Zero-PII AI Scrubbing:** Before any prompt is sent to Google Gemini, `tutor-service` masks student identifiers, email addresses, and phone numbers.

## 5. Free-Tier Production Deployment Architecture
- **Frontend:** Vercel Hobby Plan (`frontend/vercel.json` with `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`).
- **Backend (4 Containers):** Render Blueprint (`render.yaml`) running multi-stage `eclipse-temurin:21-jre-alpine` Docker images (non-root `learnzy` user, `-XX:+UseContainerSupport -XX:MaxRAMPercentage=75.0`, dynamic `$PORT` binding) with a shared `learnzy-shared-secrets` environment group.
- **Data & AI Services:** Supabase PostgreSQL (Transaction Pooler `:6543`), Upstash Redis REST, Cloudflare R2 (zero egress fees), and Google Gemini API. See [docs/DEPLOY_GUIDE.md](DEPLOY_GUIDE.md) for setup instructions.
