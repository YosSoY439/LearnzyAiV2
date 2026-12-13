"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  Flame,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Swords,
  Target,
  Trophy,
} from "lucide-react";
import { authFetch, formatDateTimeTh } from "@/lib/api";
import { triggerStudyCelebration } from "@/lib/backdropEvents";
import { playCorrectChime, playWrongTone } from "@/lib/studySounds";
import type { ClassroomView } from "@/lib/learning-types";
import {
  BADGE_META,
  badgeLabelTh,
  type PracticeReviewResponse,
  type ReviewItemView,
  type StudentProgressView,
} from "@/lib/tutor-types";
import { useToast } from "@/components/Providers";
import { EmptyState, StatCard } from "@/components/ui";

type DeckFilter = "ALL" | "NEEDS_REVIEW" | "MASTERED";

export function ReviewDeckTab({
  onGoToTutor,
  onProgressChange,
}: {
  onGoToTutor?: (classroomId?: number | null) => void;
  onProgressChange?: (progress: StudentProgressView) => void;
}) {
  const { pushToast } = useToast();
  const [classrooms, setClassrooms] = useState<ClassroomView[]>([]);
  const [selectedClassroomId, setSelectedClassroomId] = useState<number | "ALL">(
    "ALL"
  );
  const [progress, setProgress] = useState<StudentProgressView | null>(null);
  const [items, setItems] = useState<ReviewItemView[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<DeckFilter>("ALL");
  const [practicingId, setPracticingId] = useState<number | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<number, boolean>>({});

  const loadData = useCallback(
    async (classroomFilter: number | "ALL") => {
      setLoading(true);
      try {
        const query =
          classroomFilter === "ALL" ? "" : `?classroomId=${classroomFilter}`;
        const [classroomList, prog, deck] = await Promise.all([
          authFetch<ClassroomView[]>("/learning/classrooms"),
          authFetch<StudentProgressView>(`/tutor/progress${query}`),
          authFetch<ReviewItemView[]>(`/tutor/review-deck${query}`),
        ]);
        setClassrooms(
          classroomList.filter((c) => c.membershipStatus === "APPROVED")
        );
        setProgress(prog);
        setItems(deck);
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : "โหลดคลังทบทวนจุดอ่อนไม่สำเร็จ",
          "error"
        );
      } finally {
        setLoading(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    void loadData(selectedClassroomId);
  }, [selectedClassroomId, loadData]);

  const handlePractice = async (item: ReviewItemView, understood: boolean) => {
    if (practicingId !== null) return;
    setPracticingId(item.id);
    try {
      const res = await authFetch<PracticeReviewResponse>(
        `/tutor/review-deck/${item.id}/practice`,
        {
          method: "POST",
          body: JSON.stringify({ understood }),
        }
      );
      setItems((prev) =>
        prev.map((it) => (it.id === res.item.id ? res.item : it))
      );
      setProgress(res.progress);
      onProgressChange?.(res.progress);
      if (understood) {
        playCorrectChime();
        if (res.item.mastered) {
          triggerStudyCelebration("small");
        }
        if (res.item.mastered && !item.mastered) {
          pushToast(
            `ยอดเยี่ยม! ปิดจุดอ่อนเรื่อง "${res.item.topic}" สำเร็จ (+${res.xpEarned} XP)`,
            "success"
          );
        } else {
          pushToast(
            `เยี่ยมมาก! สะสมความเข้าใจต่อเนื่อง ${res.item.correctStreak}/2 (+${res.xpEarned} XP)`,
            "success"
          );
        }
      } else {
        playWrongTone();
        setRevealedIds((prev) => ({ ...prev, [item.id]: true }));
        pushToast(
          "เก็บไว้ทบทวนซ้ำให้อีกครั้งแล้ว ลองอ่านคำอธิบายแนวคิดด้านล่างนะ",
          "info"
        );
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "บันทึกผลการทบทวนไม่สำเร็จ",
        "error"
      );
    } finally {
      setPracticingId(null);
    }
  };

  const classroomNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of classrooms) {
      map.set(c.id, c.name);
    }
    return map;
  }, [classrooms]);

  const filteredItems = useMemo(() => {
    if (filter === "NEEDS_REVIEW") return items.filter((i) => !i.mastered);
    if (filter === "MASTERED") return items.filter((i) => i.mastered);
    return items;
  }, [items, filter]);

  const unmasteredCount = items.filter((i) => !i.mastered).length;
  const masteredCount = items.filter((i) => i.mastered).length;
  const xpIntoLevel = progress ? progress.xp % 100 : 0;
  const quizAccuracy =
    progress && progress.totalQuizzes > 0
      ? Math.round((progress.correctQuizzes / progress.totalQuizzes) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header & Classroom Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="text-xs font-semibold text-slate-600">
            กรองตามห้องเรียน:
          </label>
          <select
            value={selectedClassroomId}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedClassroomId(val === "ALL" ? "ALL" : Number(val));
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-teal-500"
          >
            <option value="ALL">ทุกห้องเรียนของฉัน</option>
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.subject})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => void loadData(selectedClassroomId)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
          />
          รีเฟรชข้อมูล
        </button>
      </div>

      {/* Gamification Progress Summary */}
      {progress ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="ระดับการเรียนรู้ (Level)"
              value={`Lv.${progress.levelNo}`}
              sub={`สะสม ${progress.xp} XP (อีก ${100 - xpIntoLevel} XP เลื่อนระดับ)`}
              icon={<Award className="h-5 w-5" />}
              tone="teal"
            />
            <StatCard
              label="คอมโบตอบควิซ (Combo)"
              value={`${progress.combo}x`}
              sub={`สถิติสูงสุด ${progress.maxCombo}x · แม่นยำ ${quizAccuracy}%`}
              icon={<Flame className="h-5 w-5" />}
              tone="amber"
            />
            <StatCard
              label="พิชิต Boss Battle"
              value={`${progress.bossWins} ครั้ง`}
              sub={`ตอบควิซถูก ${progress.correctQuizzes}/${progress.totalQuizzes} ข้อ`}
              icon={<Swords className="h-5 w-5" />}
              tone="emerald"
            />
            <StatCard
              label="ความคืบหน้าคลังจุดอ่อน"
              value={`${masteredCount}/${items.length}`}
              sub={
                unmasteredCount > 0
                  ? `เหลือต้องทบทวนอีก ${unmasteredCount} หัวข้อ`
                  : "ปิดจุดอ่อนครบทุกหัวข้อแล้ว"
              }
              icon={<Target className="h-5 w-5" />}
              tone="slate"
            />
          </div>

          {/* XP Progress Bar & Badges */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-500" />
                <h3 className="text-sm font-bold text-slate-900">
                  เหรียญความสำเร็จ (Badges) และแถบ XP
                </h3>
              </div>
              <span className="text-xs font-semibold text-teal-700">
                Level {progress.levelNo} · {xpIntoLevel}/100 XP
              </span>
            </div>
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-teal-500 to-emerald-500 transition-all"
                style={{ width: `${xpIntoLevel}%` }}
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {Object.keys(BADGE_META).map((code) => {
                const unlocked = progress.badges.includes(code);
                const meta = BADGE_META[code];
                return (
                  <div
                    key={code}
                    title={meta.desc}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${
                      unlocked
                        ? "bg-amber-50 text-amber-900 ring-amber-200"
                        : "bg-slate-50 text-slate-400 ring-slate-200/80"
                    }`}
                  >
                    <Sparkles
                      className={`h-3.5 w-3.5 ${
                        unlocked ? "text-amber-500" : "text-slate-300"
                      }`}
                    />
                    <span>{badgeLabelTh(code)}</span>
                  </div>
                );
              })}
              {progress.badges
                .filter((code) => !(code in BADGE_META))
                .map((code) => (
                  <div
                    key={code}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900 ring-1 ring-inset ring-amber-200"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    <span>{badgeLabelTh(code)}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* Review Deck Cards */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              การ์ดทบทวนจุดอ่อนส่วนตัว (Review Deck)
            </h3>
            <p className="text-xs text-slate-500">
              กด “เข้าใจแล้ว!” ติดต่อกัน 2 ครั้งเพื่อเปลี่ยนสถานะเป็นผ่านจุดอ่อน
              (Mastered) และรับโบนัส XP
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1 text-xs">
            {(
              [
                { id: "ALL", label: `ทั้งหมด (${items.length})` },
                { id: "NEEDS_REVIEW", label: `ต้องทบทวน (${unmasteredCount})` },
                { id: "MASTERED", label: `ผ่านแล้ว (${masteredCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  filter === tab.id
                    ? "bg-teal-600 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-teal-600" />
            กำลังโหลดการ์ดทบทวน...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="space-y-3">
            <EmptyState
              title={
                items.length === 0
                  ? "ยังไม่มีจุดอ่อนในคลังทบทวน"
                  : "ไม่มีการ์ดในหมวดหมู่นี้"
              }
              description={
                items.length === 0
                  ? "เมื่อคุณตอบ Quick Quiz ในห้องติวพี่ LZ ผิด ระบบจะเก็บหัวข้อนั้นมาสร้างเป็นการ์ดทบทวนเฉพาะจุดให้อัตโนมัติ"
                  : "ลองสลับตัวกรองด้านบนเพื่อดูการ์ดในหมวดอื่น"
              }
              icon={<Target className="h-5 w-5 text-teal-600" />}
            />
            {items.length === 0 && onGoToTutor ? (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() =>
                    onGoToTutor(
                      selectedClassroomId === "ALL"
                        ? null
                        : selectedClassroomId
                    )
                  }
                  className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  ไปฝึกทำ Quick Quiz กับพี่ LZ
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredItems.map((item) => {
              const isRevealed = Boolean(revealedIds[item.id]);
              const isBusy = practicingId === item.id;
              const classroomName = classroomNameMap.get(item.classroomId);

              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition ${
                    item.mastered
                      ? "border-emerald-200/90 bg-emerald-50/15"
                      : "border-slate-200"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        {classroomName ? (
                          <p className="text-[11px] font-medium text-teal-700">
                            {classroomName}
                          </p>
                        ) : null}
                        <h4 className="text-sm font-bold text-slate-900">
                          {item.topic}
                        </h4>
                      </div>
                      {item.mastered ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          เข้าใจแล้ว (Mastered)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                          สตรีค {item.correctStreak}/2 · พลาด {item.wrongCount}{" "}
                          ครั้ง
                        </span>
                      )}
                    </div>

                    {item.promptSnapshot ? (
                      <div className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          โจทย์ที่เคยพลาด
                        </p>
                        <p>{item.promptSnapshot}</p>
                      </div>
                    ) : null}

                    {item.explanation ? (
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedIds((prev) => ({
                              ...prev,
                              [item.id]: !prev[item.id],
                            }))
                          }
                          className="text-xs font-semibold text-teal-700 hover:underline"
                        >
                          {isRevealed
                            ? "ซ่อนคำอธิบายแนวคิด"
                            : "เปิดดูคำอธิบายแนวคิด"}
                        </button>
                        {isRevealed ? (
                          <div className="mt-2 rounded-xl border border-teal-100 bg-teal-50/50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
                            {item.explanation}
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    {item.lastPracticedAt ? (
                      <p className="text-[11px] text-slate-400">
                        ทบทวนล่าสุด: {formatDateTimeTh(item.lastPracticedAt)}
                      </p>
                    ) : null}
                  </div>

                  {/* Interactive Practice Toggle */}
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePractice(item, false)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      ยังไม่ชัวร์ ขอย้ำอีกที
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handlePractice(item, true)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      เข้าใจแล้ว!
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
