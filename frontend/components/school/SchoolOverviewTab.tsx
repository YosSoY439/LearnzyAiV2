"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Layers,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  Sparkles,
  Unlock,
  Users,
} from "lucide-react";
import { authFetch, formatDateTimeTh } from "@/lib/api";
import type {
  SchoolAnalyticsView,
  SchoolOverviewView,
} from "@/lib/learning-types";
import { EmptyState, StatCard } from "@/components/ui";

export function SchoolOverviewTab() {
  const [search, setSearch] = useState("");

  const overviewQuery = useQuery({
    queryKey: ["learning", "school", "overview"],
    queryFn: () => authFetch<SchoolOverviewView>("/learning/school/overview"),
  });

  const analyticsQuery = useQuery({
    queryKey: ["tutor", "analytics", "school"],
    queryFn: () => authFetch<SchoolAnalyticsView>("/tutor/analytics/school"),
  });

  const overview = overviewQuery.data;
  const analytics = analyticsQuery.data;

  const filteredClassrooms = useMemo(() => {
    const list = overview?.classrooms ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        c.gradeLevel.toLowerCase().includes(q) ||
        (c.teacherName || "").toLowerCase().includes(q) ||
        c.joinCode.toLowerCase().includes(q)
    );
  }, [overview?.classrooms, search]);

  const gradedPct =
    overview && overview.totalSubmissions > 0
      ? Math.round((overview.gradedSubmissions * 100) / overview.totalSubmissions)
      : 0;

  const masteredPct =
    analytics && analytics.totalReviewItems > 0
      ? Math.round(
          (analytics.masteredReviewItems * 100) / analytics.totalReviewItems
        )
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            ภาพรวมห้องเรียน การส่งงาน และการใช้งาน AI Tutor ทั้งโรงเรียน
          </h2>
          <p className="text-xs text-slate-500">
            รวมสถิติจากระบบจัดการการเรียนรู้ (Learning Service) และระบบวิเคราะห์ติวเตอร์ AI (Tutor Service)
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            overviewQuery.refetch();
            analyticsQuery.refetch();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          รีเฟรชข้อมูล
        </button>
      </div>

      {/* Learning Overview Cards */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
          สรุประบบห้องเรียนและใบงาน
        </h3>
        {overviewQuery.isError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            ไม่สามารถโหลดข้อมูลภาพรวมห้องเรียนได้:{" "}
            {overviewQuery.error instanceof Error
              ? overviewQuery.error.message
              : "เกิดข้อผิดพลาด"}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="ห้องเรียนทั้งหมด"
              value={overview?.totalClassrooms ?? "-"}
              sub={
                overview
                  ? `เปิดรับ ${overview.activeClassrooms} · ล็อก ${overview.lockedClassrooms}`
                  : undefined
              }
              icon={<Layers className="h-5 w-5" />}
              tone="teal"
            />
            <StatCard
              label="สมาชิกในห้องเรียน"
              value={overview?.totalMembers ?? "-"}
              sub={
                overview
                  ? `รออนุมัติ ${overview.pendingMembers} คำขอ`
                  : undefined
              }
              icon={<Users className="h-5 w-5" />}
              tone="slate"
            />
            <StatCard
              label="ใบงานและการตรวจงาน"
              value={overview?.totalAssignments ?? "-"}
              sub={
                overview
                  ? `ส่งแล้ว ${overview.totalSubmissions} · ตรวจแล้ว ${overview.gradedSubmissions} (${gradedPct}%)`
                  : undefined
              }
              icon={<ClipboardCheck className="h-5 w-5" />}
              tone="emerald"
            />
            <StatCard
              label="เอกสาร RAG & แจ้งเตือนเสี่ยงสูง"
              value={overview?.totalMaterials ?? "-"}
              sub={
                overview
                  ? `แจ้งเตือนเสี่ยงสูง ${overview.highRiskAlertsCount} · ยังไม่อ่าน ${overview.unreadAlertsCount}`
                  : undefined
              }
              icon={<FileText className="h-5 w-5" />}
              tone="amber"
            />
          </div>
        )}
      </div>

      {/* AI Tutor Analytics Cards */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
          สรุปการใช้งาน AI Tutor และความก้าวหน้าการเรียนรู้
        </h3>
        {analyticsQuery.isError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            ไม่สามารถโหลดข้อมูลวิเคราะห์ AI Tutor ได้:{" "}
            {analyticsQuery.error instanceof Error
              ? analyticsQuery.error.message
              : "เกิดข้อผิดพลาด"}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="เซสชัน AI Tutor"
              value={analytics?.totalSessions ?? "-"}
              sub={
                analytics
                  ? `นักเรียนที่ใช้งานจริง ${analytics.activeStudents} คน`
                  : undefined
              }
              icon={<Bot className="h-5 w-5" />}
              tone="teal"
            />
            <StatCard
              label="ข้อความสนทนารวม"
              value={analytics?.totalMessages ?? "-"}
              sub="ข้อความถาม-ตอบทั้งหมดในโรงเรียน"
              icon={<MessageSquare className="h-5 w-5" />}
              tone="slate"
            />
            <StatCard
              label="ความแม่นยำ Quick Quiz"
              value={
                analytics
                  ? `${analytics.averageQuizAccuracy.toFixed(1)}%`
                  : "-"
              }
              sub={
                analytics
                  ? `ตอบถูก ${analytics.correctQuizzesAnswered}/${analytics.totalQuizzesAnswered} ข้อ · ทบทวนผ่าน ${masteredPct}%`
                  : undefined
              }
              icon={<Sparkles className="h-5 w-5" />}
              tone="emerald"
            />
            <StatCard
              label="ข้อความเสี่ยงสูง (High Risk)"
              value={analytics?.highRiskTurns ?? "-"}
              sub={
                analytics
                  ? `รายการทบทวนจุดอ่อน ${analytics.masteredReviewItems}/${analytics.totalReviewItems}`
                  : undefined
              }
              icon={<AlertTriangle className="h-5 w-5" />}
              tone="amber"
            />
          </div>
        )}
      </div>

      {/* Classrooms Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              รายชื่อห้องเรียนทั้งหมดในโรงเรียน (
              {overview?.classrooms.length ?? 0})
            </h3>
            <p className="text-xs text-slate-500">
              ตรวจสอบสถานะห้องเรียน ครูผู้สอน จำนวนสมาชิก เอกสาร และใบงานแต่ละห้อง
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อห้อง วิชา ครู หรือรหัสเข้าห้อง..."
              className="w-full rounded-xl border border-slate-200 py-2 pr-3 pl-8 text-xs outline-none focus:border-teal-500"
            />
          </div>
        </div>

        {overviewQuery.isLoading ? (
          <div className="py-10 text-center text-xs text-slate-500">
            กำลังโหลดรายการห้องเรียน...
          </div>
        ) : filteredClassrooms.length === 0 ? (
          <EmptyState
            title="ยังไม่มีห้องเรียนในโรงเรียน"
            description="เมื่อคุณครูสร้างห้องเรียน รายชื่อและสถิติของทุกห้องจะแสดงในตารางนี้โดยอัตโนมัติ"
            icon={<Layers className="h-5 w-5" />}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">ห้องเรียน / รายวิชา</th>
                  <th className="px-4 py-3">ครูผู้สอน</th>
                  <th className="px-4 py-3">รหัสเข้าห้อง</th>
                  <th className="px-4 py-3">สถานะ</th>
                  <th className="px-4 py-3 text-right">นักเรียน</th>
                  <th className="px-4 py-3 text-right">เอกสาร</th>
                  <th className="px-4 py-3 text-right">ใบงาน</th>
                  <th className="px-4 py-3">สร้างเมื่อ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClassrooms.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{c.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {c.subject} · {c.gradeLevel}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {c.teacherName || `ครู #${c.teacherId}`}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-semibold text-teal-800">
                        {c.joinCode}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {c.locked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                          <Lock className="h-3 w-3" />
                          ล็อกอยู่
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                          <Unlock className="h-3 w-3" />
                          เปิดรับ
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">
                      {c.memberCount}
                      {c.pendingMemberCount > 0 ? (
                        <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">
                          +{c.pendingMemberCount}
                        </span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700">
                      {c.materialCount}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-slate-700">
                      {c.assignmentCount}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                      {formatDateTimeTh(c.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Small summary strip */}
      {overview && analytics ? (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-teal-200/70 bg-teal-50/50 px-4 py-3 text-xs text-teal-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" />
          <span>
            ระบบภาพรวมโรงเรียนซิงค์ข้อมูลเรียบร้อย: ห้องเรียนเปิดใช้งาน{" "}
            <strong>{overview.activeClassrooms}</strong> ห้อง · นักเรียนใช้งาน AI{" "}
            <strong>{analytics.activeStudents}</strong> คน · ตรวจงานแล้ว{" "}
            <strong>{gradedPct}%</strong>
          </span>
        </div>
      ) : null}
    </div>
  );
}
