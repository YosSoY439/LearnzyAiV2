"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { authFetch } from "@/lib/api";
import type { CurriculumPreset } from "@/lib/types";
import { useToast } from "@/components/Providers";
import { EmptyState, Modal } from "@/components/ui";

export function PresetsTab() {
  const qc = useQueryClient();
  const { pushToast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CurriculumPreset | null>(null);
  const [presetKey, setPresetKey] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [gradeLevel, setGradeLevel] = useState("");
  const [lessonScope, setLessonScope] = useState("");
  const [learningObjectives, setLearningObjectives] = useState("");
  const [curriculumReference, setCurriculumReference] = useState("");

  const presetsQuery = useQuery({
    queryKey: ["sysadmin", "presets"],
    queryFn: () =>
      authFetch<CurriculumPreset[]>("/system-admin/curriculum-presets"),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        presetKey: presetKey.trim(),
        subjectName: subjectName.trim(),
        gradeLevel: gradeLevel.trim(),
        lessonScope: lessonScope.trim(),
        learningObjectives: learningObjectives.trim(),
        curriculumReference: curriculumReference.trim(),
      };
      if (editing) {
        return authFetch<CurriculumPreset>(
          `/system-admin/curriculum-presets/${editing.id}`,
          { method: "PUT", body: JSON.stringify(payload) }
        );
      }
      return authFetch<CurriculumPreset>("/system-admin/curriculum-presets", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      pushToast(
        editing ? "อัปเดตชุดหลักสูตรกลางแล้ว" : "เพิ่มชุดหลักสูตรกลางแล้ว",
        "success"
      );
      setModalOpen(false);
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["sysadmin", "presets"] });
      qc.invalidateQueries({ queryKey: ["sysadmin", "audit-logs"] });
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "บันทึกชุดหลักสูตรไม่สำเร็จ",
        "error"
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      authFetch(`/system-admin/curriculum-presets/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      pushToast("ลบชุดหลักสูตรกลางเรียบร้อยแล้ว", "success");
      qc.invalidateQueries({ queryKey: ["sysadmin", "presets"] });
      qc.invalidateQueries({ queryKey: ["sysadmin", "audit-logs"] });
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ลบชุดหลักสูตรไม่สำเร็จ",
        "error"
      );
    },
  });

  const openCreate = () => {
    setEditing(null);
    setPresetKey("");
    setSubjectName("");
    setGradeLevel("");
    setLessonScope("");
    setLearningObjectives("");
    setCurriculumReference("");
    setModalOpen(true);
  };

  const openEdit = (p: CurriculumPreset) => {
    setEditing(p);
    setPresetKey(p.presetKey);
    setSubjectName(p.subjectName);
    setGradeLevel(p.gradeLevel);
    setLessonScope(p.lessonScope ?? "");
    setLearningObjectives(p.learningObjectives ?? "");
    setCurriculumReference(p.curriculumReference ?? "");
    setModalOpen(true);
  };

  const presets = presetsQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            คลังหลักสูตรกลาง (Global Curriculum Presets)
          </h2>
          <p className="text-xs text-slate-500">
            แม่แบบขอบเขตบทเรียนและมาตรฐานการเรียนรู้สำหรับให้ครูทุกโรงเรียนนำไปใช้งานได้ทันที
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Plus className="h-4 w-4" />
          เพิ่มชุดหลักสูตร
        </button>
      </div>

      {presetsQuery.isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          กำลังโหลดคลังหลักสูตรกลาง...
        </div>
      ) : presets.length === 0 ? (
        <EmptyState
          title="ยังไม่มีชุดหลักสูตรกลาง"
          description="เพิ่มชุดหลักสูตรแม่แบบเพื่อให้โรงเรียนต่าง ๆ นำไปใช้ในห้องเรียน AI"
          icon={<BookOpen className="h-5 w-5" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {presets.map((preset) => (
            <div
              key={preset.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-lg bg-teal-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-800">
                    {preset.presetKey}
                  </span>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                    {preset.gradeLevel}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-bold text-slate-900">
                  {preset.subjectName}
                </h3>
                {preset.lessonScope ? (
                  <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-600">
                    {preset.lessonScope}
                  </p>
                ) : null}
                {preset.learningObjectives ? (
                  <p className="mt-2 line-clamp-2 text-[11px] text-slate-500">
                    <strong>จุดประสงค์:</strong> {preset.learningObjectives}
                  </p>
                ) : null}
                {preset.curriculumReference ? (
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    อ้างอิง: {preset.curriculumReference}
                  </p>
                ) : null}
              </div>

              <div className="mt-4 flex justify-end gap-1.5 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => openEdit(preset)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  แก้ไข
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`ต้องการลบหลักสูตร "${preset.subjectName}" ใช่หรือไม่?`)) {
                      deleteMutation.mutate(preset.id);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  ลบ
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "แก้ไขชุดหลักสูตรกลาง" : "เพิ่มชุดหลักสูตรกลาง"}
        maxWidth="max-w-xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-3.5"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                รหัสชุดหลักสูตร (Preset Key)
              </label>
              <input
                required
                value={presetKey}
                onChange={(e) => setPresetKey(e.target.value)}
                placeholder="เช่น physics-m4-m6"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                ระดับชั้น
              </label>
              <input
                required
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                placeholder="เช่น ม.4–ม.6"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              ชื่อรายวิชา / ชุดหลักสูตร
            </label>
            <input
              required
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="เช่น ฟิสิกส์ ม.ปลาย"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              ขอบเขตเนื้อหา
            </label>
            <textarea
              required
              rows={3}
              value={lessonScope}
              onChange={(e) => setLessonScope(e.target.value)}
              placeholder="อธิบายหัวข้อหลักของหลักสูตรนี้"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              จุดประสงค์การเรียนรู้
            </label>
            <textarea
              rows={2}
              value={learningObjectives}
              onChange={(e) => setLearningObjectives(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              อ้างอิงหลักสูตร (เช่น แกนกลาง 2551 / สสวท.)
            </label>
            <input
              value={curriculumReference}
              onChange={(e) => setCurriculumReference(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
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
              disabled={saveMutation.isPending}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {saveMutation.isPending ? "กำลังบันทึก..." : "บันทึกหลักสูตร"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
