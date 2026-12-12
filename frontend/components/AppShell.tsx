"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  GraduationCap,
  KeyRound,
  LogOut,
  Shield,
  UserCircle2,
} from "lucide-react";
import {
  ApiClientError,
  authFetch,
  clearSession,
  getStoredUser,
  getToken,
  roleHomePath,
  roleLabelTh,
  saveSession,
  updateStoredUser,
} from "@/lib/api";
import type { AuthUser, ChangePasswordResponse, Role } from "@/lib/types";
import { useToast } from "./Providers";
import { NotificationBell } from "./NotificationBell";
import { Modal } from "./ui";

export function useRoleGuard(allowedRole: Role) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = getToken();
    const stored = getStoredUser();

    if (!token || !stored) {
      router.replace("/login");
      return;
    }
    if (stored.role !== allowedRole) {
      router.replace(roleHomePath(stored.role));
      return;
    }

    setUser(stored);
    setChecking(false);

    // Background session refresh so suspended/revoked tokens are caught cleanly
    authFetch<AuthUser>("/auth/me")
      .then((fresh) => {
        if (fresh.role !== allowedRole) {
          updateStoredUser(fresh);
          router.replace(roleHomePath(fresh.role));
          return;
        }
        updateStoredUser(fresh);
        setUser(fresh);
      })
      .catch((err) => {
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          clearSession();
          router.replace("/login");
        }
      });
  }, [allowedRole, router]);

  return { user, setUser, checking };
}

export interface ShellTabItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: string;
}

export function AppShell({
  user,
  onUserUpdated,
  title,
  subtitle,
  tabs,
  activeTab,
  onTabChange,
  children,
}: {
  user: AuthUser;
  onUserUpdated?: (next: AuthUser) => void;
  title: string;
  subtitle?: string;
  tabs?: ShellTabItem[];
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
  children: ReactNode;
}) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [profileOpen, setProfileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [displayName, setDisplayName] = useState(user.displayName);
  const [titlePrefix, setTitlePrefix] = useState(user.titlePrefix || "");
  const [gradeLevel, setGradeLevel] = useState(user.gradeLevel || "");
  const [interests, setInterests] = useState(user.interests || "");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setDisplayName(user.displayName);
    setTitlePrefix(user.titlePrefix || "");
    setGradeLevel(user.gradeLevel || "");
    setInterests(user.interests || "");
  }, [user]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await authFetch("/auth/logout", { method: "POST" });
    } catch {
      // Clear local session even if token already expired
    } finally {
      clearSession();
      setLoggingOut(false);
      router.replace("/login");
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await authFetch<AuthUser>("/auth/me", {
        method: "PUT",
        body: JSON.stringify({
          displayName: displayName.trim(),
          titlePrefix: titlePrefix.trim(),
          gradeLevel: gradeLevel.trim(),
          interests: interests.trim(),
        }),
      });
      updateStoredUser(updated);
      onUserUpdated?.(updated);
      pushToast("บันทึกข้อมูลโปรไฟล์เรียบร้อยแล้ว", "success");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกโปรไฟล์ได้",
        "error"
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      pushToast("รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      pushToast("ยืนยันรหัสผ่านใหม่ไม่ตรงกัน", "error");
      return;
    }
    setSavingPassword(true);
    try {
      const res = await authFetch<ChangePasswordResponse>("/auth/password", {
        method: "PUT",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res?.token) {
        saveSession(res.token, user);
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      pushToast("เปลี่ยนรหัสผ่านเรียบร้อยแล้ว", "success");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถเปลี่ยนรหัสผ่านได้",
        "error"
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const roleBadgeTone =
    user.role === "SYSTEM_ADMIN"
      ? "bg-amber-50 text-amber-800 ring-amber-200"
      : user.role === "SCHOOL_ADMIN"
        ? "bg-teal-50 text-teal-800 ring-teal-200"
        : user.role === "TEACHER"
          ? "bg-sky-50 text-sky-800 ring-sky-200"
          : "bg-emerald-50 text-emerald-800 ring-emerald-200";

  return (
    <div className="min-h-screen bg-[#f8faf9]">
      <header className="no-print sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900">
                  LearnZy <span className="text-teal-600">V2</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${roleBadgeTone}`}
                >
                  <Shield className="h-3 w-3" />
                  {roleLabelTh(user.role)}
                </span>
                {user.schoolName || user.schoolCode ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                    <Building2 className="h-3 w-3 text-slate-500" />
                    {user.schoolName || user.schoolCode}
                    {user.schoolCode && user.schoolName ? ` (${user.schoolCode})` : ""}
                  </span>
                ) : null}
              </div>
              <p className="truncate text-xs text-slate-500">{title}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <NotificationBell userRole={user.role} />
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <UserCircle2 className="h-4 w-4 text-teal-600" />
              <span className="hidden sm:inline">{user.displayName}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">ออกจากระบบ</span>
            </button>
          </div>
        </div>

        {tabs && tabs.length > 0 && onTabChange ? (
          <div className="mx-auto max-w-7xl overflow-x-auto px-4 sm:px-6">
            <nav className="flex gap-1 border-t border-slate-100 pt-1">
              {tabs.map((tab) => {
                const isActive = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onTabChange(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-medium transition ${
                      isActive
                        ? "border-teal-600 text-teal-700"
                        : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    {tab.badge ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        {tab.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </div>
        ) : null}
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {subtitle ? (
          <div className="no-print mb-6">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              {title}
            </h1>
            <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          </div>
        ) : null}
        {children}
      </main>

      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="โปรไฟล์และรหัสผ่าน"
        subtitle={`บัญชี: ${user.username}${user.email ? ` · ${user.email}` : ""}`}
        maxWidth="max-w-xl"
      >
        <div className="space-y-6">
          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <h4 className="text-sm font-semibold text-slate-900">ข้อมูลส่วนตัว</h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  คำนำหน้า (ไม่บังคับ)
                </label>
                <input
                  value={titlePrefix}
                  onChange={(e) => setTitlePrefix(e.target.value)}
                  placeholder="เช่น ครู, ดร., นาย"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  ชื่อที่แสดง
                </label>
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
            </div>
            {user.role === "STUDENT" ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    ระดับชั้น
                  </label>
                  <input
                    value={gradeLevel}
                    onChange={(e) => setGradeLevel(e.target.value)}
                    placeholder="เช่น ม.4/1"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    ความสนใจส่วนตัว
                  </label>
                  <input
                    value={interests}
                    onChange={(e) => setInterests(e.target.value)}
                    placeholder="เช่น หุ่นยนต์, กีฬา, ดนตรี"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                  />
                </div>
              </div>
            ) : null}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {savingProfile ? "กำลังบันทึก..." : "บันทึกข้อมูลส่วนตัว"}
              </button>
            </div>
          </form>

          <hr className="border-slate-100" />

          <form onSubmit={handleChangePassword} className="space-y-3.5">
            <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <KeyRound className="h-4 w-4 text-amber-600" />
              เปลี่ยนรหัสผ่าน
            </h4>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                รหัสผ่านปัจจุบัน
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  รหัสผ่านใหม่
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  ยืนยันรหัสผ่านใหม่
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPassword}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {savingPassword ? "กำลังอัปเดต..." : "อัปเดตรหัสผ่าน"}
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
