"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  Bot,
  KeyRound,
  Save,
  Sparkles,
  Target,
  UserCircle2,
} from "lucide-react";
import { authFetch, saveSession, updateStoredUser } from "@/lib/api";
import type { TutorDeepLinkContext } from "@/lib/tutor-types";
import type { AuthUser, ChangePasswordResponse } from "@/lib/types";
import { AppShell, useRoleGuard } from "@/components/AppShell";
import { useToast } from "@/components/Providers";
import { ReviewDeckTab } from "@/components/student/ReviewDeckTab";
import { TutorChatTab } from "@/components/student/TutorChatTab";
import { UnitsAssignmentsTab } from "@/components/student/UnitsAssignmentsTab";

type StudentTab = "tutor" | "units" | "review" | "profile";

export default function StudentPage() {
  const { user, setUser, checking } = useRoleGuard("STUDENT");
  const { pushToast } = useToast();
  const [activeTab, setActiveTab] = useState<StudentTab>("tutor");
  const [tutorDeepLink, setTutorDeepLink] =
    useState<TutorDeepLinkContext | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [gradeLevel, setGradeLevel] = useState("");
  const [interests, setInterests] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Switch automatically to Units tab when arriving with ?joinCode=
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("joinCode")) {
      setActiveTab("units");
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setGradeLevel(user.gradeLevel || "");
    setInterests(user.interests || "");
  }, [user]);

  if (checking || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        กำลังโหลดหน้าหลักนักเรียน...
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await authFetch<AuthUser>("/auth/me", {
        method: "PUT",
        body: JSON.stringify({
          displayName: displayName.trim(),
          titlePrefix: user.titlePrefix ?? "",
          gradeLevel: gradeLevel.trim(),
          interests: interests.trim(),
        }),
      });
      updateStoredUser(updated);
      setUser(updated);
      pushToast("บันทึกโปรไฟล์และความสนใจส่วนตัวแล้ว", "success");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "บันทึกข้อมูลไม่สำเร็จ",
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

  const handleAskTutorAboutAssignment = (ctx: TutorDeepLinkContext) => {
    setTutorDeepLink(ctx);
    setActiveTab("tutor");
  };

  return (
    <AppShell
      user={user}
      onUserUpdated={setUser}
      title={`สวัสดี ${user.displayName}`}
      subtitle="ศูนย์กลางการเรียนรู้ของนักเรียน LearnZy V2 — ติวชวนคิดกับพี่ LZ ส่งงาน และปิดจุดอ่อนในที่เดียว"
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as StudentTab)}
      tabs={[
        {
          id: "tutor",
          label: "ห้องติวพี่ LZ",
          icon: <Bot className="h-4 w-4" />,
        },
        {
          id: "units",
          label: "หน่วยเรียนและงานส่ง",
          icon: <BookOpen className="h-4 w-4" />,
        },
        {
          id: "review",
          label: "คลังทบทวนจุดอ่อน",
          icon: <Target className="h-4 w-4" />,
        },
        {
          id: "profile",
          label: "โปรไฟล์และรหัสผ่าน",
          icon: <UserCircle2 className="h-4 w-4" />,
        },
      ]}
    >
      {activeTab === "tutor" ? (
        <TutorChatTab
          user={user}
          deepLinkContext={tutorDeepLink}
          onClearDeepLink={() => setTutorDeepLink(null)}
          onGoToUnits={() => setActiveTab("units")}
        />
      ) : null}

      {activeTab === "units" ? (
        <UnitsAssignmentsTab
          user={user}
          onAskTutorAboutAssignment={handleAskTutorAboutAssignment}
        />
      ) : null}

      {activeTab === "review" ? (
        <ReviewDeckTab
          onGoToTutor={(classroomId) => {
            if (classroomId) {
              setTutorDeepLink({ classroomId });
            }
            setActiveTab("tutor");
          }}
        />
      ) : null}

      {activeTab === "profile" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Student Profile Card */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-lg font-bold text-white">
                  {user.displayName.slice(0, 1)}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-slate-900">
                    {user.displayName}
                  </h2>
                  <p className="font-mono text-xs text-teal-700">
                    {user.username}
                  </p>
                </div>
              </div>

              <dl className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-500">โรงเรียน</dt>
                  <dd className="font-medium text-slate-900">
                    {user.schoolName || user.schoolCode || "-"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">รหัสนักเรียน</dt>
                  <dd className="font-mono font-medium text-slate-900">
                    {user.studentCode || "-"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">ระดับชั้น</dt>
                  <dd className="font-medium text-slate-900">
                    {user.gradeLevel || "ยังไม่ระบุ"}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 rounded-xl bg-teal-50/80 p-3 text-xs leading-relaxed text-teal-900">
                <div className="flex items-start gap-2">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  <span>
                    แนะนำให้เปลี่ยนรหัสผ่านเริ่มต้นที่ได้รับจากคุณครูเป็นรหัสผ่านส่วนตัวของคุณ
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Interests & Password Editors */}
          <div className="space-y-6 lg:col-span-8">
            <form
              onSubmit={handleSaveProfile}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <h3 className="text-base font-semibold text-slate-900">
                ข้อมูลส่วนตัวและความสนใจของฉัน
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                พี่ LZ จะนำความสนใจเหล่านี้ไปช่วยเปรียบเทียบเวลาอธิบายบทเรียนในห้องติว
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    ชื่อที่แสดง
                  </label>
                  <input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    ระดับชั้น
                  </label>
                  <input
                    value={gradeLevel}
                    onChange={(e) => setGradeLevel(e.target.value)}
                    placeholder="เช่น ม.4/1"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="mt-4">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  ความสนใจส่วนตัว / งานอดิเรก
                </label>
                <textarea
                  rows={3}
                  value={interests}
                  onChange={(e) => setInterests(e.target.value)}
                  placeholder="เช่น ฟุตบอล, เกมวางแผน, ดนตรี, การถ่ายภาพ, หุ่นยนต์"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {savingProfile ? "กำลังบันทึก..." : "บันทึกข้อมูลส่วนตัว"}
                </button>
              </div>
            </form>

            <form
              onSubmit={handleChangePassword}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <KeyRound className="h-4 w-4 text-amber-600" />
                เปลี่ยนรหัสผ่าน
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                ใช้รหัสผ่านที่จำได้ง่ายสำหรับคุณแต่เดาได้ยาก อย่างน้อย 6 ตัวอักษร
              </p>

              <div className="mt-4 space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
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
                    <label className="mb-1 block text-xs font-medium text-slate-700">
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
                    <label className="mb-1 block text-xs font-medium text-slate-700">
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
              </div>

              <div className="mt-4 flex justify-end">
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
        </div>
      ) : null}
    </AppShell>
  );
}
