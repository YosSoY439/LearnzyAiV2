"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Plus } from "lucide-react";
import { authFetch } from "@/lib/api";
import type { AcademicTerm, AcademicTermStatus } from "@/lib/types";
import { useToast } from "@/components/Providers";
import { EmptyState, Modal, TermStatusBadge } from "@/components/ui";

const TERM_STATUS_OPTIONS: {
  value: AcademicTermStatus;
  label: string;
  desc: string;
}[] = [
  { value: "ACTIVE", label: "ใช้งานปกติ", desc: "เปิดสอนและส่งงานได้เต็มรูปแบบ" },
  { value: "READ_ONLY", label: "อ่านย้อนหลัง", desc: "ดูสรุปและประวัติได้ แต่ปิดแก้ไข" },
  { value: "HIDDEN", label: "ซ่อนจากนักเรียน", desc: "เก็บถาวร ซ่อนจากหน้านักเรียน" },
];

export function AcademicTermsTab() {
  const qc = useQueryClient();
  const { pushToast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [yearLabel, setYearLabel] = useState("2569");
  const [termNo, setTermNo] = useState(1);
  const [status, setStatus] = useState<AcademicTermStatus>("ACTIVE");

  const termsQuery = useQuery({
    queryKey: ["school", "terms"],
    queryFn: () => authFetch<AcademicTerm[]>("/school/terms"),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["school", "terms"] });
    qc.invalidateQueries({ queryKey: ["school", "stats"] });
    qc.invalidateQueries({ queryKey: ["school", "audit-logs"] });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      authFetch<AcademicTerm>("/school/terms", {
        method: "POST",
        body: JSON.stringify({
          yearLabel: yearLabel.trim(),
          termNo: Number(termNo),
          status,
        }),
      }),
    onSuccess: () => {
      pushToast("เพิ่มภาคเรียนเรียบร้อยแล้ว", "success");
      setModalOpen(false);
      refresh();
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "สร้างภาคเรียนไม่สำเร็จ",
        "error"
      );
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({
      term,
      nextStatus,
    }: {
      term: AcademicTerm;
      nextStatus: AcademicTermStatus;
    }) =>
      authFetch<AcademicTerm>(`/school/terms/${term.id}`, {
        method: "PUT",
        body: JSON.stringify({
          yearLabel: term.yearLabel,
          termNo: term.termNo,
          status: nextStatus,
        }),
      }),
    onSuccess: (updated) => {
      pushToast(
        `เปลี่ยนสถานะภาคเรียน ${updated.termNo}/${updated.yearLabel} เป็น ${updated.status} แล้ว`,
        "success"
      );
      refresh();
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "เปลี่ยนสถานะภาคเรียนไม่สำเร็จ",
        "error"
      );
    },
  });

  const terms = termsQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            จัดการปีการศึกษาและภาคเรียน
          </h2>
          <p className="text-xs text-slate-500">
            ควบคุมสิทธิ์การเข้าถึงบทเรียนแต่ละเทอมได้ 3 สถานะ: ใช้งานปกติ · อ่านย้อนหลัง · ซ่อนจากนักเรียน
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Plus className="h-4 w-4" />
          เพิ่มภาคเรียน
        </button>
      </div>

      {termsQuery.isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          กำลังโหลดข้อมูลภาคเรียน...
        </div>
      ) : terms.length === 0 ? (
        <EmptyState
          title="ยังไม่มีภาคเรียนในโรงเรียน"
          description="เพิ่มปีการศึกษาและภาคเรียน เช่น 1/2569 เพื่อจัดระเบียบห้องเรียนและประวัติการเรียน"
          icon={<CalendarDays className="h-5 w-5" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {terms.map((term) => (
            <div
              key={term.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    ปีการศึกษา {term.yearLabel}
                  </p>
                  <h3 className="mt-0.5 text-lg font-bold text-slate-900">
                    ภาคเรียนที่ {term.termNo} / {term.yearLabel}
                  </h3>
                </div>
                <TermStatusBadge status={term.status} />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {TERM_STATUS_OPTIONS.map((opt) => {
                  const active = term.status === opt.value;
                  const activeClass =
                    opt.value === "ACTIVE"
                      ? "border-teal-500 bg-teal-50 text-teal-800"
                      : opt.value === "READ_ONLY"
                        ? "border-amber-500 bg-amber-50 text-amber-900"
                        : "border-slate-500 bg-slate-100 text-slate-900";
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={active || updateStatusMutation.isPending}
                      onClick={() =>
                        updateStatusMutation.mutate({
                          term,
                          nextStatus: opt.value,
                        })
                      }
                      className={`rounded-xl border px-2.5 py-2 text-left transition ${
                        active
                          ? activeClass
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <p className="text-xs font-semibold">{opt.label}</p>
                      <p className="mt-0.5 text-[10px] opacity-80">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="เพิ่มภาคเรียนใหม่"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                ปีการศึกษา (พ.ศ.)
              </label>
              <input
                required
                value={yearLabel}
                onChange={(e) => setYearLabel(e.target.value)}
                placeholder="2569"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                ภาคเรียนที่
              </label>
              <select
                value={termNo}
                onChange={(e) => setTermNo(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                <option value={1}>ภาคเรียนที่ 1</option>
                <option value={2}>ภาคเรียนที่ 2</option>
                <option value={3}>ภาคฤดูร้อน (3)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              สถานะเริ่มต้น
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as AcademicTermStatus)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            >
              <option value="ACTIVE">ACTIVE — ใช้งานปกติ</option>
              <option value="READ_ONLY">READ_ONLY — อ่านย้อนหลัง</option>
              <option value="HIDDEN">HIDDEN — ซ่อนจากนักเรียน</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {createMutation.isPending ? "กำลังสร้าง..." : "บันทึกภาคเรียน"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
