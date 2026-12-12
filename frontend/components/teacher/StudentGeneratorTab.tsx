"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  KeyRound,
  Search,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import type {
  AuthUser,
  GenerateStudentsResponse,
  PasswordResetResponse,
} from "@/lib/types";
import { useToast } from "@/components/Providers";
import {
  CredentialQrSheet,
  EmptyState,
  Modal,
  StatusBadge,
} from "@/components/ui";

interface ParsedStudentInput {
  studentCode: string;
  displayName: string;
  gradeLevel: string;
}

function parseStudentLines(raw: string): ParsedStudentInput[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      const parts = line.split(/[,\t]/).map((s) => s.trim());
      return {
        studentCode: parts[0] || "",
        displayName: parts[1] || parts[0] || "",
        gradeLevel: parts[2] || "",
      };
    })
    .filter(
      (row) =>
        row.studentCode.length > 0 &&
        row.studentCode.toLowerCase() !== "studentcode" &&
        row.studentCode !== "รหัสนักเรียน"
    );
}

export function StudentGeneratorTab({ schoolCode }: { schoolCode?: string | null }) {
  const qc = useQueryClient();
  const { pushToast } = useToast();

  const [rawList, setRawList] = useState("");
  const [defaultPassword, setDefaultPassword] = useState("");
  const [quickCode, setQuickCode] = useState("");
  const [quickName, setQuickName] = useState("");
  const [quickGrade, setQuickGrade] = useState("");

  const [generatedResult, setGeneratedResult] =
    useState<GenerateStudentsResponse | null>(null);

  const [search, setSearch] = useState("");
  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState("");
  const [resetResult, setResetResult] = useState<PasswordResetResponse | null>(
    null
  );

  const studentsQuery = useQuery({
    queryKey: ["teacher", "students"],
    queryFn: () => authFetch<AuthUser[]>("/teacher/students"),
  });

  const parsedPreview = useMemo(() => parseStudentLines(rawList), [rawList]);

  const generateMutation = useMutation({
    mutationFn: () =>
      authFetch<GenerateStudentsResponse>("/teacher/students/generate", {
        method: "POST",
        body: JSON.stringify({
          students: parsedPreview,
          defaultPassword: defaultPassword.trim() || null,
        }),
      }),
    onSuccess: (res) => {
      setGeneratedResult(res);
      setRawList("");
      pushToast(
        `สร้างใหม่ ${res.createdCount} คน · ดึงบัญชีเดิม ${res.existingCount} คน`,
        "success"
      );
      qc.invalidateQueries({ queryKey: ["teacher", "students"] });
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถสร้างบัญชีนักเรียนได้",
        "error"
      );
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () =>
      authFetch<PasswordResetResponse>(
        `/teacher/students/${resetTarget!.id}/reset-password`,
        {
          method: "POST",
          body: JSON.stringify({
            newPassword: resetPasswordInput.trim() || null,
          }),
        }
      ),
    onSuccess: (res) => {
      setResetResult(res);
      setResetTarget(null);
      setResetPasswordInput("");
      pushToast(`รีเซ็ตรหัสผ่านของ ${res.username} เรียบร้อยแล้ว`, "success");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "รีเซ็ตรหัสผ่านไม่สำเร็จ",
        "error"
      );
    },
  });

  const handleAppendQuickStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCode.trim() || !quickName.trim()) return;
    const line = [quickCode.trim(), quickName.trim(), quickGrade.trim()]
      .filter((v, idx) => idx < 2 || v.length > 0)
      .join(", ");
    setRawList((prev) => (prev.trim() ? `${prev.trim()}\n${line}` : line));
    setQuickCode("");
    setQuickName("");
    setQuickGrade("");
  };

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (studentsQuery.data ?? []).filter((s) => {
      if (!q) return true;
      return (
        s.displayName.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        (s.studentCode ?? "").toLowerCase().includes(q) ||
        (s.gradeLevel ?? "").toLowerCase().includes(q)
      );
    });
  }, [studentsQuery.data, search]);

  return (
    <div className="space-y-6">
      {resetResult ? (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-amber-950">
          <div>
            <p className="font-semibold">
              รีเซ็ตรหัสผ่านนักเรียน {resetResult.username} สำเร็จ
            </p>
            <p className="mt-0.5 text-xs">
              รหัสผ่านใหม่:{" "}
              <span className="rounded bg-white px-2 py-0.5 font-mono font-bold text-teal-800 ring-1 ring-amber-300">
                {resetResult.newPassword}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setResetResult(null)}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
          >
            ปิดข้อความ
          </button>
        </div>
      ) : null}

      {/* Smart Upsert Student Generator */}
      <section className="no-print rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <UserPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                สร้างบัญชีนักเรียนอัตโนมัติ (Smart Upsert) + ใบ QR เข้าสู่ระบบ
              </h2>
              <p className="text-xs text-slate-500">
                ระบบจะสร้างชื่อผู้ใช้รูปแบบ{" "}
                <span className="font-mono font-semibold text-teal-700">
                  {(schoolCode || "school").toLowerCase()}.รหัสนักเรียน
                </span>{" "}
                หากมีบัญชีเดิมอยู่แล้วจะดึงบัญชีเดิมโดยไม่ทับรหัสผ่านของนักเรียน
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-700">
            <Sparkles className="h-3.5 w-3.5" />
            พร้อมพิมพ์แจกทันที
          </span>
        </div>

        {/* Quick single-student add */}
        <form
          onSubmit={handleAppendQuickStudent}
          className="mt-4 grid grid-cols-1 gap-2.5 rounded-xl bg-slate-50 p-3.5 sm:grid-cols-12"
        >
          <input
            value={quickCode}
            onChange={(e) => setQuickCode(e.target.value)}
            placeholder="รหัสนักเรียน เช่น 69001"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-teal-500 sm:col-span-3"
          />
          <input
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            placeholder="ชื่อ-นามสกุล เช่น กิตติ รักเรียน"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 sm:col-span-5"
          />
          <input
            value={quickGrade}
            onChange={(e) => setQuickGrade(e.target.value)}
            placeholder="ชั้นเรียน เช่น ม.4/1"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500 sm:col-span-2"
          />
          <button
            type="submit"
            className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 sm:col-span-2"
          >
            + เพิ่มลงรายการ
          </button>
        </form>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              วางรายชื่อนักเรียน (รูปแบบ: รหัสนักเรียน, ชื่อ-นามสกุล, ระดับชั้น — รองรับวางจาก Excel/CSV)
            </label>
            <textarea
              rows={5}
              value={rawList}
              onChange={(e) => setRawList(e.target.value)}
              placeholder={"69001, สมชาย รักเรียน, ม.4/1\n69002, สุดา พากเพียร, ม.4/1\n69003, พีระ มุ่งมั่น, ม.4/1"}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-xs outline-none focus:border-teal-500"
            />
          </div>
          <div className="flex flex-col justify-between gap-3 lg:col-span-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                รหัสผ่านเริ่มต้น (ไม่บังคับ)
              </label>
              <input
                type="text"
                value={defaultPassword}
                onChange={(e) => setDefaultPassword(e.target.value)}
                placeholder="เว้นว่างเพื่อให้ระบบสุ่มรายคน"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-xs outline-none focus:border-teal-500"
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                ตรวจพบรายชื่อพร้อมสร้าง:{" "}
                <strong className="text-teal-700">
                  {parsedPreview.length} คน
                </strong>
              </p>
            </div>
            <button
              type="button"
              disabled={parsedPreview.length === 0 || generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
              className="w-full rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {generateMutation.isPending
                ? "กำลังสร้างบัญชีและจัดเตรียม QR..."
                : `สร้าง / ดึงบัญชีนักเรียน (${parsedPreview.length} คน)`}
            </button>
          </div>
        </div>
      </section>

      {/* Generated Printable QR & Credential Sheet */}
      {generatedResult ? (
        <section className="space-y-3">
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-200 bg-teal-50 px-5 py-3 text-sm font-semibold text-teal-900">
            <span>
              สร้างใหม่ {generatedResult.createdCount} คน · ดึงบัญชีเดิม{" "}
              {generatedResult.existingCount} คน (ทั้งหมด{" "}
              {generatedResult.totalProcessed} คน)
            </span>
            <button
              type="button"
              onClick={() => setGeneratedResult(null)}
              className="text-xs font-medium text-teal-700 underline hover:text-teal-900"
            >
              ซ่อนใบแจ้งบัญชี
            </button>
          </div>

          <CredentialQrSheet
            items={generatedResult.students}
            title={`ใบข้อมูลบัญชีนักเรียน LearnZy V2 (${generatedResult.schoolCode})`}
            subtitle={`สร้างใหม่ ${generatedResult.createdCount} คน · ดึงบัญชีเดิม ${generatedResult.existingCount} คน — สแกน QR เพื่อกรอกชื่อผู้ใช้อัตโนมัติ`}
            showQr
          />
        </section>
      ) : null}

      {/* School Students Directory */}
      <section className="no-print space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              รายชื่อนักเรียนในโรงเรียน ({studentsQuery.data?.length ?? 0} คน)
            </h2>
            <p className="text-xs text-slate-500">
              ค้นหาและช่วยรีเซ็ตรหัสผ่านให้นักเรียนได้ทันทีในคลิกเดียว
            </p>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อ, รหัสนักเรียน, ชั้นเรียน..."
              className="w-64 rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs outline-none focus:border-teal-500"
            />
          </div>
        </div>

        {studentsQuery.isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            กำลังโหลดรายชื่อนักเรียน...
          </div>
        ) : filteredStudents.length === 0 ? (
          <EmptyState
            title="ยังไม่มีบัญชีนักเรียน"
            description="วางรายชื่อนักเรียนด้านบนเพื่อสร้างบัญชีและพิมพ์ใบ QR แจกเข้าห้องเรียนได้เลย"
            icon={<Users className="h-5 w-5" />}
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">ชื่อผู้ใช้ (Username)</th>
                    <th className="px-4 py-3">รหัสนักเรียน</th>
                    <th className="px-4 py-3">ชื่อ-นามสกุล</th>
                    <th className="px-4 py-3">ระดับชั้น</th>
                    <th className="px-4 py-3">สถานะ</th>
                    <th className="px-4 py-3 text-right">รีเซ็ตรหัสผ่าน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredStudents.map((student) => (
                    <tr key={student.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-teal-800">
                        {student.username}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                        {student.studentCode || "-"}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {student.displayName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                        {student.gradeLevel || "-"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge status={student.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(student);
                            setResetPasswordInput("");
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          รีเซ็ตรหัสผ่าน
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="รีเซ็ตรหัสผ่านนักเรียน"
        subtitle={
          resetTarget
            ? `${resetTarget.displayName} (${resetTarget.username})`
            : undefined
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            resetPasswordMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              รหัสผ่านใหม่ (เว้นว่างให้ระบบสุ่มอัตโนมัติ)
            </label>
            <input
              type="text"
              value={resetPasswordInput}
              onChange={(e) => setResetPasswordInput(e.target.value)}
              placeholder="ปล่อยว่างเพื่อสุ่มรหัสผ่านใหม่"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={resetPasswordMutation.isPending}
              className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {resetPasswordMutation.isPending
                ? "กำลังรีเซ็ต..."
                : "ยืนยันรีเซ็ตรหัสผ่าน"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
