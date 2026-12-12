"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bot,
  FileQuestion,
  MessageSquare,
  Mic,
  Printer,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  Users,
  X,
} from "lucide-react";
import { authFetch, formatDateTimeTh } from "@/lib/api";
import type {
  ClassroomAnalyticsView,
  ClassroomMemberView,
  ClassroomView,
  OralQuizSetView,
  StudentAnalyticsRow,
  TutorTranscriptMessage,
} from "@/lib/learning-types";
import { useToast } from "@/components/Providers";
import { EmptyState, StatCard } from "@/components/ui";

function riskBadgeClass(score: number) {
  if (score >= 70) {
    return "bg-rose-100 text-rose-700 ring-1 ring-inset ring-rose-200";
  }
  if (score >= 40) {
    return "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200";
  }
  return "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200";
}

export function AnalyticsOralTab() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [selectedClassroomId, setSelectedClassroomId] = useState<number | null>(
    null
  );
  const [selectedOralStudentId, setSelectedOralStudentId] = useState<string>("");
  const [activeOralQuiz, setActiveOralQuiz] = useState<OralQuizSetView | null>(
    null
  );

  // Transcript drawer state
  const [transcriptStudent, setTranscriptStudent] = useState<{
    studentId: number;
    studentName: string;
    studentUsername?: string;
  } | null>(null);

  const classroomsQuery = useQuery({
    queryKey: ["learning", "classrooms"],
    queryFn: () => authFetch<ClassroomView[]>("/learning/classrooms"),
  });

  const classrooms = classroomsQuery.data ?? [];

  useEffect(() => {
    if (classrooms.length === 0) {
      setSelectedClassroomId(null);
      return;
    }
    if (
      selectedClassroomId == null ||
      !classrooms.some((c) => c.id === selectedClassroomId)
    ) {
      setSelectedClassroomId(classrooms[0].id);
    }
  }, [classrooms, selectedClassroomId]);

  const selectedClassroom = useMemo(
    () => classrooms.find((c) => c.id === selectedClassroomId) ?? null,
    [classrooms, selectedClassroomId]
  );

  const analyticsQuery = useQuery({
    queryKey: ["tutor", "analytics", "classroom", selectedClassroomId],
    queryFn: () =>
      authFetch<ClassroomAnalyticsView>(
        `/tutor/analytics/classroom/${selectedClassroomId}`
      ),
    enabled: selectedClassroomId != null,
  });

  const membersQuery = useQuery({
    queryKey: ["learning", "classrooms", selectedClassroomId, "members"],
    queryFn: () =>
      authFetch<ClassroomMemberView[]>(
        `/learning/classrooms/${selectedClassroomId}/members`
      ),
    enabled: selectedClassroomId != null,
  });

  const oralQuizzesQuery = useQuery({
    queryKey: ["tutor", "oral-quiz", selectedClassroomId],
    queryFn: () =>
      authFetch<OralQuizSetView[]>(
        `/tutor/oral-quiz?classroomId=${selectedClassroomId}`
      ),
    enabled: selectedClassroomId != null,
  });

  const transcriptQuery = useQuery({
    queryKey: [
      "tutor",
      "analytics",
      "classroom",
      selectedClassroomId,
      "student",
      transcriptStudent?.studentId,
      "messages",
    ],
    queryFn: () =>
      authFetch<TutorTranscriptMessage[]>(
        `/tutor/analytics/classroom/${selectedClassroomId}/student/${transcriptStudent!.studentId}/messages`
      ),
    enabled: selectedClassroomId != null && Boolean(transcriptStudent),
  });

  // Reset active oral quiz when switching classroom
  useEffect(() => {
    setActiveOralQuiz(null);
    setSelectedOralStudentId("");
    setTranscriptStudent(null);
  }, [selectedClassroomId]);

  useEffect(() => {
    const sets = oralQuizzesQuery.data ?? [];
    if (sets.length > 0 && !activeOralQuiz) {
      setActiveOralQuiz(sets[0]);
    }
  }, [oralQuizzesQuery.data, activeOralQuiz]);

  // Combined student list for oral quiz selector
  const selectableStudents = useMemo(() => {
    const map = new Map<
      number,
      { studentId: number; studentName: string; studentUsername: string }
    >();
    for (const m of membersQuery.data ?? []) {
      if (m.status === "APPROVED") {
        map.set(m.studentId, {
          studentId: m.studentId,
          studentName: m.studentName,
          studentUsername: m.studentUsername,
        });
      }
    }
    for (const s of analyticsQuery.data?.students ?? []) {
      if (!map.has(s.studentId)) {
        map.set(s.studentId, {
          studentId: s.studentId,
          studentName: s.studentName,
          studentUsername: s.studentUsername,
        });
      }
    }
    return Array.from(map.values());
  }, [membersQuery.data, analyticsQuery.data?.students]);

  useEffect(() => {
    if (selectableStudents.length > 0 && !selectedOralStudentId) {
      setSelectedOralStudentId(String(selectableStudents[0].studentId));
    }
  }, [selectableStudents, selectedOralStudentId]);

  // Map studentId -> unique high-risk reasons from recentHighRiskLogs
  const reasonsByStudent = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const log of analyticsQuery.data?.recentHighRiskLogs ?? []) {
      const existing = map.get(log.studentId) ?? [];
      for (const r of log.reasons ?? []) {
        if (!existing.includes(r)) existing.push(r);
      }
      map.set(log.studentId, existing);
    }
    return map;
  }, [analyticsQuery.data?.recentHighRiskLogs]);

  const generateOralMutation = useMutation({
    mutationFn: async () => {
      if (!selectedClassroomId || !selectedOralStudentId) {
        throw new Error("กรุณาเลือกนักเรียนก่อนสร้างชุดคำถามสอบปากเปล่า");
      }
      const studentId = Number(selectedOralStudentId);
      const stu = selectableStudents.find((s) => s.studentId === studentId);
      return authFetch<OralQuizSetView>("/tutor/oral-quiz/generate", {
        method: "POST",
        body: JSON.stringify({
          classroomId: selectedClassroomId,
          studentId,
          studentName: stu?.studentName ?? null,
        }),
      });
    },
    onSuccess: (created) => {
      setActiveOralQuiz(created);
      queryClient.invalidateQueries({
        queryKey: ["tutor", "oral-quiz", selectedClassroomId],
      });
      pushToast(
        `สร้างชุดคำถามสอบปากเปล่าสำหรับ ${created.studentName} เรียบร้อยแล้ว`,
        "success"
      );
    },
    onError: (err) => {
      pushToast(
        err instanceof Error
          ? err.message
          : "ไม่สามารถสร้างคำถามสอบปากเปล่าได้",
        "error"
      );
    },
  });

  const analytics = analyticsQuery.data;
  const maxWeakCount = useMemo(() => {
    const list = analytics?.weakTopics ?? [];
    return Math.max(1, ...list.map((w) => w.wrongCount));
  }, [analytics?.weakTopics]);

  return (
    <div className="space-y-6">
      {/* Top Classroom Selector */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              เลือกห้องเรียนเพื่อวิเคราะห์ผล
            </label>
            <select
              value={selectedClassroomId ?? ""}
              onChange={(e) =>
                setSelectedClassroomId(
                  e.target.value ? Number(e.target.value) : null
                )
              }
              className="min-w-[260px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-teal-500"
            >
              {classrooms.length === 0 ? (
                <option value="">ยังไม่มีห้องเรียน</option>
              ) : (
                classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.subject} · {c.gradeLevel})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            analyticsQuery.refetch();
            oralQuizzesQuery.refetch();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          รีเฟรชข้อมูล
        </button>
      </div>

      {!selectedClassroomId ? (
        <EmptyState
          title="ยังไม่มีห้องเรียนสำหรับวิเคราะห์ผล"
          description="สร้างห้องเรียนและให้นักเรียนเริ่มใช้งาน AI Tutor เพื่อดูรายงานวิเคราะห์จุดอ่อนและความเสี่ยง"
          icon={<BarChart3 className="h-5 w-5" />}
        />
      ) : (
        <>
          {/* KPI Summary Cards */}
          <div className="no-print grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="เซสชันติวทั้งหมด"
              value={analytics?.totalSessions ?? "-"}
              sub="จำนวนบทสนทนา AI Tutor"
              icon={<Bot className="h-5 w-5" />}
              tone="teal"
            />
            <StatCard
              label="ข้อความสนทนารวม"
              value={analytics?.totalMessages ?? "-"}
              sub="ข้อความถาม-ตอบทั้งหมดในห้อง"
              icon={<MessageSquare className="h-5 w-5" />}
              tone="slate"
            />
            <StatCard
              label="คะแนนความเสี่ยงเฉลี่ย"
              value={
                analytics
                  ? `${analytics.averageRiskScore.toFixed(1)} / 100`
                  : "-"
              }
              sub="วัดจากพฤติกรรมคัดลอก/ขอเฉลย"
              icon={<ShieldAlert className="h-5 w-5" />}
              tone="amber"
            />
            <StatCard
              label="ข้อความเสี่ยงสูง"
              value={analytics?.highRiskCount ?? "-"}
              sub="ควรติดตามตรวจสอบเพิ่มเติม"
              icon={<AlertTriangle className="h-5 w-5" />}
              tone="emerald"
            />
          </div>

          {/* Weak Topics Chart + Recent High-Risk Logs */}
          <div className="no-print grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <TrendingDown className="h-4 w-4 text-amber-600" />
                    หัวข้อที่นักเรียนมักเข้าใจคลาดเคลื่อน (Topic Weakness)
                  </h3>
                  <p className="text-xs text-slate-500">
                    จัดอันดับจากจำนวนครั้งที่นักเรียนตอบผิดหรือติดขัดในห้องเรียนนี้
                  </p>
                </div>
              </div>

              {analyticsQuery.isLoading ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  กำลังวิเคราะห์จุดอ่อนรายหัวข้อ...
                </p>
              ) : (analytics?.weakTopics ?? []).length === 0 ? (
                <div className="rounded-xl bg-slate-50 p-6 text-center text-xs text-slate-500">
                  ยังไม่มีข้อมูลจุดอ่อนรายหัวข้อ (จะปรากฏเมื่อนักเรียนตอบคำถาม Quick Quiz หรือฝึกทบทวนกับ AI Tutor)
                </div>
              ) : (
                <div className="space-y-3">
                  {(analytics?.weakTopics ?? []).map((item) => {
                    const pct = Math.max(
                      8,
                      Math.round((item.wrongCount / maxWeakCount) * 100)
                    );
                    return (
                      <div key={item.topic} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800">
                            {item.topic}
                          </span>
                          <span className="font-mono font-bold text-amber-700">
                            {item.wrongCount} ครั้ง
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6">
              <div className="mb-4">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  รายการเฝ้าระวังความเสี่ยงล่าสุด (High-Risk Logs)
                </h3>
                <p className="text-xs text-slate-500">
                  ข้อความที่ตรวจพบการคัดลอกวาง การเร่งขอเฉลยตรงๆ หรือสลับแท็บผิดปกติ
                </p>
              </div>

              {analyticsQuery.isLoading ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  กำลังโหลดรายการเฝ้าระวัง...
                </p>
              ) : (analytics?.recentHighRiskLogs ?? []).length === 0 ? (
                <div className="rounded-xl bg-emerald-50/60 p-6 text-center text-xs text-emerald-800">
                  ไม่พบรายการความเสี่ยงสูงในห้องเรียนนี้
                </div>
              ) : (
                <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {(analytics?.recentHighRiskLogs ?? []).map((log) => (
                    <div
                      key={log.messageId}
                      className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {log.studentName}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${riskBadgeClass(log.riskScore)}`}
                          >
                            Risk {log.riskScore} ({log.riskLevel})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setTranscriptStudent({
                                studentId: log.studentId,
                                studentName: log.studentName,
                                studentUsername: log.studentUsername,
                              })
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-teal-700 hover:bg-teal-50"
                          >
                            ดูแชต
                          </button>
                        </div>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-slate-700">
                        "{log.content}"
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
                        <div className="flex flex-wrap gap-1">
                          {(log.reasons ?? []).map((reason) => (
                            <span
                              key={reason}
                              className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-rose-700 ring-1 ring-rose-200"
                            >
                              {reason}
                            </span>
                          ))}
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {formatDateTimeTh(log.createdAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Per-Student Progress & Risk Table */}
          <div className="no-print rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Users className="h-4 w-4 text-teal-600" />
                  ความก้าวหน้าและคะแนนความเสี่ยงรายบุคคล
                </h3>
                <p className="text-xs text-slate-500">
                  กด "ดูแชต" เพื่อเปิดประวัติบทสนทนากับพี่ LZ ของนักเรียนแต่ละคนแบบเต็ม
                </p>
              </div>
            </div>

            {analyticsQuery.isLoading ? (
              <p className="py-8 text-center text-xs text-slate-500">
                กำลังโหลดตารางนักเรียน...
              </p>
            ) : (analytics?.students ?? []).length === 0 ? (
              <EmptyState
                title="ยังไม่มีกิจกรรมของนักเรียนในห้องนี้"
                description="เมื่อนักเรียนเริ่มสนทนากับพี่ LZ หรือทำ Quick Quiz ข้อมูลความก้าวหน้าจะแสดงในตารางนี้"
                icon={<Award className="h-5 w-5" />}
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3.5 py-2.5">นักเรียน</th>
                      <th className="px-3.5 py-2.5">เลเวล / XP</th>
                      <th className="px-3.5 py-2.5">ความแม่นยำ Quiz</th>
                      <th className="px-3.5 py-2.5">ข้อความ</th>
                      <th className="px-3.5 py-2.5">ความเสี่ยงสูงสุด & สัญญาณ</th>
                      <th className="px-3.5 py-2.5 text-right">การตรวจสอบ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(analytics?.students ?? []).map((stu: StudentAnalyticsRow) => {
                      const accuracy =
                        stu.totalQuizzes > 0
                          ? Math.round(
                              (stu.correctQuizzes * 100) / stu.totalQuizzes
                            )
                          : null;
                      const reasons = reasonsByStudent.get(stu.studentId) ?? [];
                      return (
                        <tr
                          key={stu.studentId}
                          className="hover:bg-slate-50/70"
                        >
                          <td className="px-3.5 py-3">
                            <p className="font-semibold text-slate-900">
                              {stu.studentName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              @{stu.studentUsername}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3">
                            <span className="rounded-full bg-teal-50 px-2 py-0.5 font-semibold text-teal-700">
                              Lv.{stu.levelNo}
                            </span>{" "}
                            <span className="font-mono text-slate-600">
                              {stu.xp} XP
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3">
                            {accuracy != null ? (
                              <span>
                                <strong>{accuracy}%</strong> (
                                {stu.correctQuizzes}/{stu.totalQuizzes})
                              </span>
                            ) : (
                              <span className="text-slate-400">ยังไม่ได้ทำ</span>
                            )}
                          </td>
                          <td className="px-3.5 py-3 font-mono text-slate-700">
                            {stu.messageCount}
                          </td>
                          <td className="px-3.5 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${riskBadgeClass(stu.maxRiskScore)}`}
                              >
                                {stu.maxRiskScore}/100
                              </span>
                              {stu.highRiskTurns > 0 ? (
                                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                  เสี่ยงสูง {stu.highRiskTurns} ครั้ง
                                </span>
                              ) : null}
                            </div>
                            {reasons.length > 0 ? (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {reasons.slice(0, 3).map((r) => (
                                  <span
                                    key={r}
                                    className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-700"
                                  >
                                    {r}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setTranscriptStudent({
                                    studentId: stu.studentId,
                                    studentName: stu.studentName,
                                    studentUsername: stu.studentUsername,
                                  })
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                              >
                                ดูแชต
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedOralStudentId(
                                    String(stu.studentId)
                                  );
                                }}
                                className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                              >
                                เลือกสอบปากเปล่า
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Oral Quiz Generator & Printable Sheet */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Generator Controls & Past Sets (no-print) */}
            <div className="no-print space-y-4 lg:col-span-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Mic className="h-4 w-4 text-teal-600" />
                  สร้างชุดคำถามสอบปากเปล่า AI
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  AI จะสร้างคำถามปลายเปิด 4 ข้อ พร้อมประเด็นคำตอบที่คาดหวังและเกณฑ์การให้คะแนน โดยเจาะจงตามจุดอ่อนของนักเรียนคนนั้น
                </p>

                <div className="mt-4 space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      เลือกนักเรียน
                    </label>
                    <select
                      value={selectedOralStudentId}
                      onChange={(e) => setSelectedOralStudentId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-teal-500"
                    >
                      {selectableStudents.length === 0 ? (
                        <option value="">ยังไม่มีนักเรียนในห้องนี้</option>
                      ) : (
                        selectableStudents.map((s) => (
                          <option key={s.studentId} value={s.studentId}>
                            {s.studentName} (@{s.studentUsername})
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={
                      !selectedOralStudentId || generateOralMutation.isPending
                    }
                    onClick={() => generateOralMutation.mutate()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    <Sparkles className="h-4 w-4" />
                    {generateOralMutation.isPending
                      ? "AI กำลังสร้างชุดคำถาม 4 ข้อ..."
                      : "สร้างชุดคำถามสอบปากเปล่า (4 ข้อ)"}
                  </button>
                </div>
              </div>

              {/* Past Oral Quiz Sets */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h4 className="text-xs font-bold text-slate-800">
                  ชุดคำถามที่เคยสร้างไว้ ({oralQuizzesQuery.data?.length ?? 0})
                </h4>
                <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
                  {(oralQuizzesQuery.data ?? []).length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500">
                      ยังไม่มีประวัติชุดคำถามในห้องเรียนนี้
                    </p>
                  ) : (
                    (oralQuizzesQuery.data ?? []).map((set) => {
                      const active = activeOralQuiz?.id === set.id;
                      return (
                        <button
                          key={set.id}
                          type="button"
                          onClick={() => setActiveOralQuiz(set)}
                          className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                            active
                              ? "border-teal-500 bg-teal-50/50"
                              : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <p className="font-bold text-slate-900">
                            {set.studentName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {set.questions.length} คำถาม ·{" "}
                            {formatDateTimeTh(set.createdAt)}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Active Oral Quiz Printable Sheet */}
            <div className="lg:col-span-8">
              {!activeOralQuiz ? (
                <div className="no-print">
                  <EmptyState
                    title="เลือกหรือสร้างชุดคำถามสอบปากเปล่า"
                    description="เลือกนักเรียนทางด้านซ้ายแล้วกดปุ่มสร้างคำถาม ระบบจะแสดงใบงานสอบปากเปล่าพร้อมปุ่มพิมพ์สำหรับคุณครู"
                    icon={<FileQuestion className="h-5 w-5" />}
                  />
                </div>
              ) : (
                <div className="print-sheet rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                        ใบประเมินสอบปากเปล่า (LearnZy V2 Oral Check Sheet)
                      </p>
                      <h3 className="mt-1 text-lg font-bold text-slate-900">
                        ผู้เข้าสอบ: {activeOralQuiz.studentName}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">
                        ห้องเรียน: {selectedClassroom?.name} (
                        {selectedClassroom?.subject} ·{" "}
                        {selectedClassroom?.gradeLevel}) · สร้างเมื่อ{" "}
                        {formatDateTimeTh(activeOralQuiz.createdAt)}
                      </p>
                      {(activeOralQuiz.weakTopics ?? []).length > 0 ? (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-500">
                            หัวข้อที่เน้นตรวจสอบ:
                          </span>
                          {activeOralQuiz.weakTopics.map((topic) => (
                            <span
                              key={topic}
                              className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200"
                            >
                              {topic}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="no-print inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Printer className="h-4 w-4" />
                      พิมพ์ใบสอบปากเปล่า
                    </button>
                  </div>

                  <div className="space-y-4">
                    {(activeOralQuiz.questions ?? []).map((q, idx) => (
                      <div
                        key={q.order ?? idx}
                        className="print-card rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-lg bg-teal-600 px-2.5 py-0.5 text-xs font-bold text-white">
                            คำถามข้อที่ {q.order || idx + 1}
                          </span>
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                            หัวข้อ: {q.topic}
                          </span>
                        </div>
                        <p className="mt-2.5 text-sm font-semibold leading-relaxed text-slate-900">
                          {q.question}
                        </p>
                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="rounded-xl border border-teal-200/70 bg-white p-3 text-xs">
                            <p className="font-bold text-teal-800">
                              ประเด็นคำตอบที่คาดหวัง (Expected Key Points)
                            </p>
                            <p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-700">
                              {q.expectedKeyPoints}
                            </p>
                          </div>
                          <div className="rounded-xl border border-amber-200/70 bg-white p-3 text-xs">
                            <p className="font-bold text-amber-800">
                              เกณฑ์การประเมิน / แนวให้คะแนน (Scoring Hint)
                            </p>
                            <p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-700">
                              {q.scoringHint}
                            </p>
                          </div>
                        </div>
                        <div className="hidden print-only mt-3 border-t border-dashed border-slate-300 pt-2 text-[11px] text-slate-600">
                          บันทึกคะแนนครูผู้ประเมิน: [ ] ผ่านดีมาก &nbsp; [ ]
                          ผ่านพอใช้ &nbsp; [ ] ควรทบทวนเพิ่มเติม
                          &nbsp;&nbsp;&nbsp; หมายเหตุ: ____________________________________
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Slide-over Drawer: Student AI Tutor Transcript */}
      {transcriptStudent ? (
        <div
          className="no-print fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-[1px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setTranscriptStudent(null);
          }}
        >
          <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  ประวัติแชต AI Tutor: {transcriptStudent.studentName}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedClassroom?.name}
                  {transcriptStudent.studentUsername
                    ? ` · @${transcriptStudent.studentUsername}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTranscriptStudent(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4">
              {transcriptQuery.isLoading ? (
                <p className="py-12 text-center text-xs text-slate-500">
                  กำลังโหลดประวัติการสนทนา...
                </p>
              ) : (transcriptQuery.data ?? []).length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-500">
                  นักเรียนยังไม่มีประวัติการสนทนากับ AI Tutor ในห้องเรียนนี้
                </p>
              ) : (
                (transcriptQuery.data ?? []).map((msg) => {
                  const isStudent = msg.role.toUpperCase() === "USER";
                  return (
                    <div
                      key={msg.id}
                      className={`rounded-2xl border p-3.5 text-xs ${
                        isStudent
                          ? "border-slate-200 bg-white"
                          : "border-teal-200/70 bg-teal-50/40"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-slate-800">
                          {isStudent
                            ? transcriptStudent.studentName
                            : "พี่ LZ (AI Tutor)"}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {msg.riskScore > 0 ? (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${riskBadgeClass(msg.riskScore)}`}
                            >
                              Risk {msg.riskScore} ({msg.riskLevel})
                            </span>
                          ) : null}
                          <span className="text-[10px] text-slate-400">
                            {formatDateTimeTh(msg.createdAt)}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-slate-800">
                        {msg.content}
                      </p>
                      {msg.weakTopic ? (
                        <p className="mt-1.5 text-[11px] text-amber-800">
                          จุดอ่อนที่พบ: <strong>{msg.weakTopic}</strong>
                        </p>
                      ) : null}
                      {(msg.riskReasons ?? []).length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {msg.riskReasons.map((reason) => (
                            <span
                              key={reason}
                              className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-medium text-rose-700 ring-1 ring-rose-200"
                            >
                              {reason}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
