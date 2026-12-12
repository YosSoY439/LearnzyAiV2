"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Save } from "lucide-react";
import { authFetch } from "@/lib/api";
import type { School } from "@/lib/types";
import { useToast } from "@/components/Providers";
import { StatusBadge } from "@/components/ui";

export function SchoolSettingsTab() {
  const qc = useQueryClient();
  const { pushToast } = useToast();
  const [name, setName] = useState("");

  const infoQuery = useQuery({
    queryKey: ["school", "info"],
    queryFn: () => authFetch<School>("/school/info"),
  });

  useEffect(() => {
    if (infoQuery.data?.name) {
      setName(infoQuery.data.name);
    }
  }, [infoQuery.data?.name]);

  const saveMutation = useMutation({
    mutationFn: () =>
      authFetch<School>("/school/info", {
        method: "PUT",
        body: JSON.stringify({ name: name.trim() }),
      }),
    onSuccess: () => {
      pushToast("บันทึกข้อมูลโรงเรียนเรียบร้อยแล้ว", "success");
      qc.invalidateQueries({ queryKey: ["school", "info"] });
      qc.invalidateQueries({ queryKey: ["school", "stats"] });
      qc.invalidateQueries({ queryKey: ["school", "audit-logs"] });
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "บันทึกข้อมูลโรงเรียนไม่สำเร็จ",
        "error"
      );
    },
  });

  if (infoQuery.isLoading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        กำลังโหลดข้อมูลโรงเรียน...
      </div>
    );
  }

  const school = infoQuery.data;
  if (!school) return null;

  return (
    <div className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              ข้อมูลและโควตาโรงเรียน
            </h2>
            <p className="text-xs text-slate-500">
              รหัสโรงเรียนและโควตากำหนดโดยผู้ดูแลระบบกลาง
            </p>
          </div>
        </div>
        <StatusBadge status={school.status} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveMutation.mutate();
        }}
        className="mt-5 space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              รหัสโรงเรียน (School Code)
            </label>
            <input
              disabled
              value={school.schoolCode}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-semibold text-slate-700"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              โควตาสูงสุดที่ได้รับ
            </label>
            <input
              disabled
              value={`นักเรียน ${school.maxStudents.toLocaleString()} คน · ${school.dailyMessageLimit.toLocaleString()} ข้อความ/วัน`}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            ชื่อโรงเรียน
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saveMutation.isPending ? "กำลังบันทึก..." : "บันทึกชื่อโรงเรียน"}
          </button>
        </div>
      </form>
    </div>
  );
}
