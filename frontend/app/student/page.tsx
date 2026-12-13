"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
} from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  BookOpen,
  BookOpenText,
  Bot,
  Building2,
  Flame,
  ImagePlus,
  KeyRound,
  LogOut,
  Menu,
  MessageSquarePlus,
  Save,
  Sparkles,
  Swords,
  Target,
  Trash2,
  Trophy,
  UserCircle2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  authFetch,
  clearSession,
  saveSession,
  updateStoredUser,
} from "@/lib/api";
import { setBackdropSubject } from "@/lib/backdropEvents";
import {
  isSoundEnabled,
  playCorrectChime,
  setSoundEnabled,
  subscribeSoundPref,
} from "@/lib/studySounds";
import type { ClassroomView } from "@/lib/learning-types";
import type {
  StudentActivityView,
  StudentProgressView,
  TutorDeepLinkContext,
} from "@/lib/tutor-types";
import type { AuthUser, ChangePasswordResponse } from "@/lib/types";
import { useRoleGuard } from "@/components/AppShell";
import { LearnZyMascotAvatar } from "@/components/LearnZyMascot";
import { NotificationBell } from "@/components/NotificationBell";
import { useToast } from "@/components/Providers";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Modal } from "@/components/ui";
import { ReviewDeckTab } from "@/components/student/ReviewDeckTab";
import { TutorChatTab } from "@/components/student/TutorChatTab";
import { UnitsAssignmentsTab } from "@/components/student/UnitsAssignmentsTab";

type StudentTab = "tutor" | "units" | "review" | "profile";

const AVATAR_MAX_CHARS = 300 * 1024;
const AVATAR_ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp"];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพนี้ได้"));
    img.src = src;
  });
}

async function fileToAvatarDataUrl(file: File): Promise<string> {
  if (!AVATAR_ALLOWED_TYPES.includes(file.type)) {
    throw new Error("รองรับเฉพาะไฟล์ PNG, JPEG หรือ WEBP เท่านั้น");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error("ไม่สามารถอ่านไฟล์รูปภาพนี้ได้");
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    for (const size of [256, 192, 128, 96]) {
      const target = Math.min(size, side);
      const canvas = document.createElement("canvas");
      canvas.width = target;
      canvas.height = target;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("เบราว์เซอร์ไม่รองรับการประมวลผลรูปภาพ");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, target, target);
      ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);
      for (const quality of [0.85, 0.7, 0.55]) {
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length <= AVATAR_MAX_CHARS) return dataUrl;
      }
    }
    throw new Error(
      "รูปภาพมีขนาดใหญ่เกินไป (ต้องไม่เกิน 300KB) กรุณาเลือกรูปอื่น"
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function StudentAvatar({
  user,
  size = 44,
}: {
  user: AuthUser;
  size?: number;
}) {
  if (user.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatarUrl}
        alt={user.displayName}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-2xl object-cover ring-2 ring-teal-200/80"
      />
    );
  }
  return (
    <span
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-2xl bg-teal-600 text-base font-extrabold text-white shadow-xs"
    >
      {(user.displayName || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}

function formatStudyTimeTh(seconds: number): string {
  if (!seconds || seconds <= 0) return "0 นาที";
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins} นาที`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} ชม. ${rem} นาที` : `${hrs} ชม.`;
}

export default function StudentPage() {
  const router = useRouter();
  const { user, setUser, checking } = useRoleGuard("STUDENT");
  const { pushToast } = useToast();

  // Workspace tab & mobile sidebar drawer
  const [activeTab, setActiveTab] = useState<StudentTab>("tutor");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Deep-link & cross-component triggers
  const [tutorDeepLink, setTutorDeepLink] =
    useState<TutorDeepLinkContext | null>(null);
  const [newChatTrigger, setNewChatTrigger] = useState(0);
  const [bossBattleTrigger, setBossBattleTrigger] = useState(0);

  // Shared sidebar telemetry state
  const [classrooms, setClassrooms] = useState<ClassroomView[]>([]);
  const [selectedClassroomId, setSelectedClassroomId] = useState<number | null>(
    null
  );
  const [progress, setProgress] = useState<StudentProgressView | null>(null);
  const [activity, setActivity] = useState<StudentActivityView | null>(null);
  const [sessionsCount, setSessionsCount] = useState(0);
  const [storyMode, setStoryMode] = useState(false);

  // Sound FX state
  const soundOn = useSyncExternalStore(
    subscribeSoundPref,
    isSoundEnabled,
    () => true
  );

  // Profile / Avatar / Password form state
  const [displayName, setDisplayName] = useState("");
  const [gradeLevel, setGradeLevel] = useState("");
  const [interests, setInterests] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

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

  const loadSidebarClassrooms = useCallback(async () => {
    try {
      const list = await authFetch<ClassroomView[]>("/learning/classrooms");
      const approved = list.filter((c) => c.membershipStatus === "APPROVED");
      setClassrooms(approved);
      setSelectedClassroomId((prev) =>
        prev && approved.some((c) => c.id === prev)
          ? prev
          : approved[0]?.id ?? null
      );
    } catch {
      // TutorChatTab / UnitsAssignmentsTab will report load errors if needed
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void loadSidebarClassrooms();
  }, [user, loadSidebarClassrooms]);

  // Keep StudyBackdrop synced even when switching classrooms from sidebar
  const selectedClassroom = useMemo(
    () => classrooms.find((c) => c.id === selectedClassroomId) ?? null,
    [classrooms, selectedClassroomId]
  );

  useEffect(() => {
    setBackdropSubject(selectedClassroom?.subject ?? null);
  }, [selectedClassroom?.subject]);

  // Keep sidebar progress & activity fresh when selectedClassroomId changes
  useEffect(() => {
    if (!selectedClassroomId) return;
    let cancelled = false;
    Promise.all([
      authFetch<StudentProgressView>(
        `/tutor/progress?classroomId=${selectedClassroomId}`
      ).catch(() => null),
      authFetch<StudentActivityView>(
        `/tutor/activity/me?classroomId=${selectedClassroomId}`
      ).catch(() => null),
    ]).then(([prog, act]) => {
      if (cancelled) return;
      if (prog) setProgress(prog);
      if (act) setActivity(act);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedClassroomId]);

  const handleClassroomChangeFromTutor = useCallback(
    (cid: number | null, list: ClassroomView[]) => {
      setClassrooms(list);
      setSelectedClassroomId(cid);
    },
    []
  );

  if (checking || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        กำลังโหลดหน้าหลักนักเรียน...
      </div>
    );
  }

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

  const toggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    if (next) playCorrectChime();
  };

  const saveAvatar = async (avatarUrl: string | null) => {
    setSavingAvatar(true);
    try {
      const updated = await authFetch<AuthUser>("/auth/avatar", {
        method: "PUT",
        body: JSON.stringify({ avatarUrl }),
      });
      const next: AuthUser = {
        ...user,
        ...updated,
        avatarUrl: updated?.avatarUrl ?? null,
      };
      updateStoredUser(next);
      setUser(next);
      pushToast(
        avatarUrl ? "อัปเดตรูปโปรไฟล์เรียบร้อยแล้ว" : "ลบรูปโปรไฟล์แล้ว",
        "success"
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกรูปโปรไฟล์ได้",
        "error"
      );
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleAvatarPicked = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      await saveAvatar(dataUrl);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถประมวลผลรูปภาพได้",
        "error"
      );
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
          titlePrefix: user.titlePrefix ?? "",
          gradeLevel: gradeLevel.trim(),
          interests: interests.trim(),
        }),
      });
      const merged: AuthUser = { ...user, ...updated };
      updateStoredUser(merged);
      setUser(merged);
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
    setSelectedClassroomId(ctx.classroomId);
    setActiveTab("tutor");
  };

  // Sidebar derived telemetry
  const topicEntries = Object.entries(activity?.progressByTopic ?? {});
  const topicProgressPct =
    topicEntries.length > 0
      ? Math.round(
          topicEntries.reduce((acc, [, pct]) => acc + Number(pct || 0), 0) /
            topicEntries.length
        )
      : 0;
  const combo = progress?.combo ?? 0;
  const unlockedBadges = progress?.badges?.length ?? 0;
  const levelNo = progress?.levelNo ?? 1;
  const totalXp = progress?.xp ?? 0;
  const xpIntoLevel = totalXp % 100;

  const tabs: { id: StudentTab; label: string; icon: React.ReactNode }[] = [
    { id: "tutor", label: "ห้องติวพี่ LZ", icon: <Bot className="h-4 w-4" /> },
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
  ];

  const renderSidebarContent = (isDrawer: boolean) => (
    <div className="flex h-full flex-col justify-between gap-4 overflow-y-auto p-4">
      <div className="space-y-4">
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <LearnZyMascotAvatar size={40} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-base font-extrabold tracking-tight text-slate-900">
                  LearnZy <span className="text-teal-600">V2</span>
                </span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  นักเรียน
                </span>
              </div>
              {user.schoolName || user.schoolCode ? (
                <p className="flex items-center gap-1 truncate text-[11px] text-slate-500">
                  <Building2 className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {user.schoolName || user.schoolCode}
                  </span>
                </p>
              ) : null}
            </div>
          </div>

          {isDrawer ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
              aria-label="ปิดเมนูด้านข้าง"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {/* Student Identity Card (clickable avatar -> Profile/Avatar modal) */}
        <button
          type="button"
          onClick={() => {
            setProfileModalOpen(true);
            if (isDrawer) setMobileMenuOpen(false);
          }}
          title="คลิกเพื่อแก้ไขโปรไฟล์และรูปประจำตัว"
          className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/75 p-3 text-left transition hover:border-teal-300 hover:bg-teal-50/40"
        >
          <StudentAvatar user={user} size={46} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-slate-900">
              {user.displayName}
            </p>
            <p className="truncate text-xs text-slate-500">
              {user.gradeLevel ? `ชั้น ${user.gradeLevel}` : "ยังไม่ระบุระดับชั้น"}
              {user.studentCode ? ` · ${user.studentCode}` : ""}
            </p>
            <p className="mt-0.5 text-[10px] font-semibold text-teal-700">
              แตะเพื่อเปลี่ยนรูป / โปรไฟล์
            </p>
          </div>
        </button>

        {/* Active Classroom Selector */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
            ห้องเรียนที่กำลังเรียน
          </label>
          {classrooms.length > 0 ? (
            <select
              value={selectedClassroomId ?? ""}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                setSelectedClassroomId(nextId);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-teal-500"
            >
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.subject})
                </option>
              ))}
            </select>
          ) : (
            <button
              type="button"
              onClick={() => {
                setActiveTab("units");
                if (isDrawer) setMobileMenuOpen(false);
              }}
              className="w-full rounded-xl border border-dashed border-teal-300 bg-teal-50/60 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100/70"
            >
              + เข้าร่วมห้องเรียนด้วยโค้ด / QR
            </button>
          )}
        </div>

        {/* Gamification & Topic Progress Panel */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          {/* Glowing Combo Badge */}
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold transition ${
                combo > 0
                  ? "bg-amber-400 text-amber-950 shadow-[0_0_16px_rgba(251,191,36,0.55)] ring-1 ring-amber-300"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              <Flame
                className={`h-3.5 w-3.5 ${combo > 0 ? "animate-bounce" : ""}`}
              />
              {combo > 0 ? `${combo}x Combo ต่อเนื่อง!` : "Combo ต่อเนื่อง!"}
            </span>
            {activity && activity.activeSeconds > 0 ? (
              <span className="text-[10px] font-medium text-slate-500">
                เรียนแล้ว {formatStudyTimeTh(activity.activeSeconds)}
              </span>
            ) : null}
          </div>

          {/* Badges (X/6 เหรียญ) & Level / XP */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1 font-bold text-amber-800">
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                {unlockedBadges}/6 เหรียญ
              </span>
              <span className="inline-flex items-center gap-1 font-bold text-teal-800">
                <Award className="h-3.5 w-3.5 text-teal-600" />
                ขั้น {levelNo} · {totalXp} XP
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all duration-300"
                style={{ width: `${xpIntoLevel}%` }}
              />
            </div>
          </div>

          {/* Topic Progress Bar (% from StudentActivityView) */}
          <div className="space-y-1.5 border-t border-slate-100 pt-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-600">
                ความเข้าใจรายหัวข้อ
              </span>
              <span className="font-extrabold text-teal-700">
                {topicProgressPct}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-500 to-teal-500 transition-all duration-300"
                style={{ width: `${topicProgressPct}%` }}
              />
            </div>
            {topicEntries.length > 0 ? (
              <div className="flex flex-wrap gap-1 pt-1">
                {topicEntries.slice(0, 3).map(([topic, pct]) => (
                  <span
                    key={topic}
                    className="max-w-full truncate rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 ring-1 ring-sky-200/70"
                  >
                    {topic}: {pct}%
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-slate-400">
                ตอบคำถามกับพี่ LZ เพื่อสะสมความคืบหน้า
              </p>
            )}
          </div>
        </div>

        {/* V1-Style Quick Actions */}
        <div className="space-y-2">
          {/* Story Mode Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !storyMode;
              setStoryMode(next);
              setActiveTab("tutor");
              if (isDrawer) setMobileMenuOpen(false);
            }}
            aria-pressed={storyMode}
            className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
              storyMode
                ? "border-violet-300 bg-violet-100 text-violet-900 shadow-2xs"
                : "border-slate-200 bg-white text-slate-700 hover:border-violet-300 hover:bg-violet-50/60"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <BookOpenText className="h-4 w-4 text-violet-600" />
              <span>Story Mode</span>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                storyMode
                  ? "bg-violet-600 text-white"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {storyMode ? "เปิดอยู่" : "ปิด"}
            </span>
          </button>

          {/* Boss Battle Quick Button */}
          <button
            type="button"
            onClick={() => {
              setActiveTab("tutor");
              setBossBattleTrigger((n) => n + 1);
              if (isDrawer) setMobileMenuOpen(false);
            }}
            className="flex w-full items-center justify-between gap-2 rounded-xl bg-amber-500 px-3 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-amber-600"
          >
            <span className="inline-flex items-center gap-2">
              <Swords className="h-4 w-4" />
              <span>ท้าดวลบอสประจำบท</span>
            </span>
            <Sparkles className="h-3.5 w-3.5 opacity-90" />
          </button>

          {/* Materials & Assignments Quick Button */}
          <button
            type="button"
            onClick={() => {
              setActiveTab("units");
              if (isDrawer) setMobileMenuOpen(false);
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
              activeTab === "units"
                ? "border-teal-400 bg-teal-50 text-teal-900"
                : "border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/50"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-teal-600" />
              <span>เอกสารเสริม &amp; งานส่ง</span>
            </span>
          </button>

          {/* Start New Chat + Session Count */}
          <button
            type="button"
            onClick={() => {
              setActiveTab("tutor");
              setNewChatTrigger((n) => n + 1);
              if (isDrawer) setMobileMenuOpen(false);
            }}
            className="flex w-full items-center justify-between gap-2 rounded-xl bg-teal-600 px-3 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-teal-700"
          >
            <span className="inline-flex items-center gap-2">
              <MessageSquarePlus className="h-4 w-4" />
              <span>เริ่มแชตใหม่</span>
            </span>
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
              {sessionsCount} แชต
            </span>
          </button>
        </div>
      </div>

      {/* Bottom Utilities: Sound FX + ThemeToggle + Logout */}
      <div className="space-y-2 border-t border-slate-200/80 pt-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={soundOn}
            title={soundOn ? "ปิดเสียงเอฟเฟกต์" : "เปิดเสียงเอฟเฟกต์"}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {soundOn ? (
              <>
                <Volume2 className="h-4 w-4 text-teal-600" />
                <span>เสียง: เปิด</span>
              </>
            ) : (
              <>
                <VolumeX className="h-4 w-4 text-slate-400" />
                <span>เสียง: ปิด</span>
              </>
            )}
          </button>
          <ThemeToggle variant="surface" />
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          disabled={loggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
        >
          <LogOut className="h-4 w-4" />
          <span>{loggingOut ? "กำลังออกจากระบบ..." : "ออกจากระบบ"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      {/* Persistent Desktop Left Sidebar */}
      <aside className="cosmo-sidebar-glass no-print hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-72 lg:shrink-0 lg:flex-col lg:border-r">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Responsive Slide-over Sidebar Drawer */}
      {mobileMenuOpen ? (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex bg-slate-950/60 backdrop-blur-xs lg:hidden"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="cosmo-sidebar-glass h-full w-80 max-w-[85vw] shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Main Workspace Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Workspace Header + 4 Multi-Tab Navigation */}
        <header className="no-print sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
                aria-label="เปิดเมนูด้านข้าง"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-extrabold text-slate-900 sm:text-base">
                  สวัสดี {user.displayName}
                </h1>
                <p className="hidden truncate text-xs text-slate-500 sm:block">
                  ศูนย์กลางการเรียนรู้ LearnZy V2 — ติวชวนคิดกับพี่ LZ ส่งงาน และปิดจุดอ่อนในที่เดียว
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <NotificationBell userRole={user.role} />
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 lg:hidden"
              >
                <StudentAvatar user={user} size={26} />
              </button>
            </div>
          </div>

          <div className="mx-auto max-w-7xl overflow-x-auto px-4 sm:px-6">
            <nav className="no-scrollbar flex gap-1 border-t border-slate-100 pt-1">
              {tabs.map((tab) => {
                const isActive = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition sm:text-sm ${
                      isActive
                        ? "border-teal-600 text-teal-700"
                        : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </header>

        {/* Active Workspace Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
          {/* Keep TutorChatTab mounted so SSE streams, active session & heartbeat survive tab switches */}
          <div className={activeTab === "tutor" ? "block" : "hidden"}>
            <TutorChatTab
              user={user}
              deepLinkContext={tutorDeepLink}
              onClearDeepLink={() => setTutorDeepLink(null)}
              onGoToUnits={() => setActiveTab("units")}
              externalClassroomId={selectedClassroomId}
              onClassroomChange={handleClassroomChangeFromTutor}
              storyMode={storyMode}
              onStoryModeChange={setStoryMode}
              onProgressChange={setProgress}
              onActivityChange={setActivity}
              onSessionsCountChange={setSessionsCount}
              newChatTrigger={newChatTrigger}
              bossBattleTrigger={bossBattleTrigger}
            />
          </div>

          {activeTab === "units" ? (
            <UnitsAssignmentsTab
              user={user}
              onAskTutorAboutAssignment={handleAskTutorAboutAssignment}
              onClassroomsChanged={() => void loadSidebarClassrooms()}
            />
          ) : null}

          {activeTab === "review" ? (
            <ReviewDeckTab
              onGoToTutor={(classroomId) => {
                if (classroomId) {
                  setTutorDeepLink({ classroomId });
                  setSelectedClassroomId(classroomId);
                }
                setActiveTab("tutor");
              }}
              onProgressChange={setProgress}
            />
          ) : null}

          {activeTab === "profile" ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Student Profile & Avatar Upload Card */}
              <div className="space-y-4 lg:col-span-4">
                <div className="cosmo-card rounded-2xl p-6">
                  <div className="flex items-center gap-3.5">
                    <StudentAvatar user={user} size={56} />
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-slate-900">
                        {user.displayName}
                      </h2>
                      <p className="font-mono text-xs text-teal-700">
                        {user.username}
                      </p>
                    </div>
                  </div>

                  {/* Avatar upload controls (PUT /api/auth/avatar) */}
                  <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                    <p className="text-xs font-semibold text-slate-800">
                      รูปโปรไฟล์ของฉัน
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      PNG, JPEG หรือ WEBP (ย่อขนาดอัตโนมัติไม่เกิน 300KB)
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={savingAvatar}
                        onClick={() => avatarInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <ImagePlus className="h-3.5 w-3.5 text-teal-600" />
                        {savingAvatar ? "กำลังอัปโหลด..." : "เปลี่ยนรูปโปรไฟล์"}
                      </button>
                      {user.avatarUrl ? (
                        <button
                          type="button"
                          disabled={savingAvatar}
                          onClick={() => void saveAvatar(null)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          ลบรูป
                        </button>
                      ) : null}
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
                  className="cosmo-card rounded-2xl p-6"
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
                  className="cosmo-card rounded-2xl p-6"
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
        </main>
      </div>

      {/* Shared hidden avatar file input */}
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleAvatarPicked}
        className="hidden"
      />

      {/* Quick Profile & Avatar Modal (opened from Left Sidebar avatar click) */}
      <Modal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title="โปรไฟล์และรูปประจำตัว"
        subtitle={`บัญชี: ${user.username}${user.email ? ` · ${user.email}` : ""}`}
        maxWidth="max-w-lg"
      >
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <StudentAvatar user={user} size={64} />
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-semibold text-slate-900">
                รูปโปรไฟล์
              </h4>
              <p className="mt-0.5 text-[11px] text-slate-500">
                PNG, JPEG หรือ WEBP · ระบบจะย่อรูปให้อัตโนมัติ (ไม่เกิน 300KB)
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={savingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <ImagePlus className="h-3.5 w-3.5 text-teal-600" />
                  {savingAvatar ? "กำลังอัปโหลด..." : "เลือกรูปภาพ"}
                </button>
                {user.avatarUrl ? (
                  <button
                    type="button"
                    disabled={savingAvatar}
                    onClick={() => void saveAvatar(null)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    ลบรูป
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <hr className="border-slate-100" />

          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setProfileModalOpen(false);
                  setActiveTab("profile");
                }}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                เปลี่ยนรหัสผ่าน / ดูข้อมูลทั้งหมด →
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {savingProfile ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
