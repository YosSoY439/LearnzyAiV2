"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Lock,
  ShieldCheck,
  User,
} from "lucide-react";
import {
  API_URL,
  ApiClientError,
  authFetch,
  getStoredUser,
  getToken,
  roleHomePath,
  saveSession,
} from "@/lib/api";
import { LearnZyMascotFull } from "@/components/LearnZyMascot";
import { ThemeToggle } from "@/components/ThemeToggle";
import type { LoginResponse } from "@/lib/types";

const RETRY_DELAY_MS = 3000;
const MAX_COLD_START_RETRIES = 2;

function isTransientColdStartError(err: unknown): boolean {
  if (err instanceof ApiClientError) {
    return err.status === 502 || err.status === 503 || err.status === 504;
  }
  return err instanceof TypeError;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [slowNotice, setSlowNotice] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [serverStatus, setServerStatus] = useState<"warming" | "ready" | "degraded">("warming");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = getToken();
    const user = getStoredUser();
    if (token && user?.role) {
      router.replace(roleHomePath(user.role));
      return;
    }
    const presetUser = searchParams.get("username");
    if (presetUser) {
      setIdentifier(presetUser);
    }

    // Pre-warm Render Free-Tier gateway and downstream services while user enters credentials
    let active = true;
    let retryTimer: number | undefined;

    const wakeServices = async (allowRetry: boolean) => {
      try {
        const res = await fetch(`${API_URL}/health/services`, { cache: "no-store" });
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as { services?: { identity?: string } };
          if (!active) return;
          if (data?.services?.identity === "UP") {
            setServerStatus("ready");
            return;
          }
        }
        if (allowRetry) {
          retryTimer = window.setTimeout(() => void wakeServices(false), 4000);
        } else {
          setServerStatus("degraded");
        }
      } catch {
        if (!active) return;
        if (allowRetry) {
          retryTimer = window.setTimeout(() => void wakeServices(false), 4000);
        } else {
          setServerStatus("degraded");
        }
      }
    };

    void wakeServices(true);
    return () => {
      active = false;
      if (retryTimer !== undefined) {
        window.clearTimeout(retryTimer);
      }
    };
  }, [router, searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      setError("กรุณากรอกชื่อผู้ใช้หรืออีเมล และรหัสผ่านให้ครบถ้วน");
      return;
    }

    setSubmitting(true);
    setSlowNotice(false);
    setRetryCount(0);
    const slowTimer = window.setTimeout(() => setSlowNotice(true), 3500);

    try {
      let lastError: unknown;
      for (let attempt = 0; attempt <= MAX_COLD_START_RETRIES; attempt++) {
        if (attempt > 0) {
          setRetryCount(attempt);
          setSlowNotice(true);
          await new Promise((resolve) => window.setTimeout(resolve, RETRY_DELAY_MS));
        }
        try {
          const res = await authFetch<LoginResponse>("/auth/login", {
            method: "POST",
            body: JSON.stringify({
              identifier: identifier.trim(),
              password,
            }),
          });
          saveSession(res.token, res.user);
          router.replace(roleHomePath(res.user.role));
          return;
        } catch (err) {
          lastError = err;
          if (!isTransientColdStartError(err) || attempt === MAX_COLD_START_RETRIES) {
            throw err;
          }
        }
      }
      throw lastError;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถเข้าสู่ระบบได้ กรุณาตรวจสอบข้อมูลอีกครั้ง"
      );
    } finally {
      window.clearTimeout(slowTimer);
      setSubmitting(false);
      setSlowNotice(false);
      setRetryCount(0);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="absolute top-4 right-4 z-10 sm:top-6 sm:right-6">
        <ThemeToggle variant="surface" />
      </div>

      <div className="cosmo-shell animate-card-rise relative w-full max-w-md overflow-hidden rounded-3xl p-8 pl-10">
        {/* เส้นขอบกระดาษสมุดโน้ต (margin line) */}
        <span className="pointer-events-none absolute inset-y-0 left-5 w-px bg-rose-200/80" aria-hidden="true" />
        <div className="flex flex-col items-center text-center">
          <LearnZyMascotFull size={96} className="animate-mascot-float drop-shadow-sm" />
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
            LearnZy <span className="text-teal-600">V2</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            แพลตฟอร์มการเรียนรู้และผู้ช่วยสอน AI ประจำโรงเรียน
          </p>
        </div>

        <div className="mt-6 rounded-2xl border border-teal-100 bg-teal-50/70 px-4 py-3 text-xs leading-relaxed text-teal-900">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
            <p>
              นักเรียนใช้ชื่อผู้ใช้จากครู (เช่น{" "}
              <span className="font-mono font-semibold">mju01.69001</span>) ·
              ครูและผู้ดูแลระบบใช้อีเมล
            </p>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-center">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
              serverStatus === "ready"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-800"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                serverStatus === "ready" ? "bg-emerald-500" : "animate-pulse bg-amber-500"
              }`}
            />
            {serverStatus === "ready"
              ? "เซิร์ฟเวอร์พร้อมใช้งาน"
              : "กำลังปลุกเซิร์ฟเวอร์คลาวด์ (Free Tier)..."}
          </span>
        </div>

        {error ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="identifier"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              ชื่อผู้ใช้ หรือ อีเมล
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="identifier"
                type="text"
                autoComplete="username"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="mju01.69001 หรือ teacher@school.ac.th"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              รหัสผ่าน
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่านของคุณ"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-teal-600/20 transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? retryCount > 0
                ? `กำลังเชื่อมต่อใหม่ (${retryCount}/${MAX_COLD_START_RETRIES})...`
                : "กำลังตรวจสอบสิทธิ์..."
              : "เข้าสู่ระบบ"}
          </button>

          {submitting && slowNotice ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-center text-[11px] text-amber-800">
              กำลังปลุกเซิร์ฟเวอร์ครั้งแรก อาจใช้เวลา 20–50 วินาที กรุณารอสักครู่...
            </p>
          ) : null}
        </form>

        <p className="mt-6 text-center text-[11px] text-slate-400">
          ระบบปิดเฉพาะสมาชิกโรงเรียนที่ได้รับสิทธิ์จากผู้ดูแลหรือคุณครูเท่านั้น
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
          กำลังโหลดหน้าเข้าสู่ระบบ...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
