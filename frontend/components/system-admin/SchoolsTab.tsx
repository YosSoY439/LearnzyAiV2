"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  KeyRound,
  Pencil,
  Plus,
  Power,
  ShieldPlus,
  Users,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import type {
  AuthUser,
  CreatedUserResponse,
  PasswordResetResponse,
  School,
} from "@/lib/types";
import { useToast } from "@/components/Providers";
import { EmptyState, Modal, StatusBadge } from "@/components/ui";

export function SchoolsTab() {
  const qc = useQueryClient();
  const { pushToast } = useToast();

  const [selectedSchoolId, setSelectedSchoolId] = useState<number | null>(null);
  const [schoolModalOpen, setSchoolModalOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<School | null>(null);

  const [schoolCode, setSchoolCode] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [maxStudents, setMaxStudents] = useState(500);
  const [dailyMessageLimit, setDailyMessageLimit] = useState(5000);

  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminUsername, setAdminUsername] = useState("");
  const [adminDisplayName, setAdminDisplayName] = useState("");
  const [adminTitlePrefix, setAdminTitlePrefix] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState("");
  const [credentialBanner, setCredentialBanner] = useState<{
    label: string;
    username: string;
    password: string;
  } | null>(null);

  const schoolsQuery = useQuery({
    queryKey: ["sysadmin", "schools"],
    queryFn: () => authFetch<School[]>("/system-admin/schools"),
  });

  const schools = schoolsQuery.data ?? [];
  const selectedSchool =
    schools.find((s) => s.id === selectedSchoolId) ?? schools[0] ?? null;

  const adminsQuery = useQuery({
    queryKey: ["sysadmin", "school-admins", selectedSchool?.id],
    queryFn: () =>
      authFetch<AuthUser[]>(
        `/system-admin/schools/${selectedSchool!.id}/admins`
      ),
    enabled: Boolean(selectedSchool?.id),
  });

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ["sysadmin", "schools"] });
    qc.invalidateQueries({ queryKey: ["sysadmin", "stats"] });
    qc.invalidateQueries({ queryKey: ["sysadmin", "audit-logs"] });
    if (selectedSchool?.id) {
      qc.invalidateQueries({
        queryKey: ["sysadmin", "school-admins", selectedSchool.id],
      });
    }
  };

  const saveSchoolMutation = useMutation({
    mutationFn: async () => {
      if (editingSchool) {
        return authFetch<School>(`/system-admin/schools/${editingSchool.id}`, {
          method: "PUT",
          body: JSON.stringify({
            name: schoolName.trim(),
            status: editingSchool.status,
            maxStudents: Number(maxStudents),
            dailyMessageLimit: Number(dailyMessageLimit),
          }),
        });
      }
      return authFetch<School>("/system-admin/schools", {
        method: "POST",
        body: JSON.stringify({
          schoolCode: schoolCode.trim().toUpperCase(),
          name: schoolName.trim(),
          maxStudents: Number(maxStudents),
          dailyMessageLimit: Number(dailyMessageLimit),
        }),
      });
    },
    onSuccess: (created) => {
      pushToast(
        editingSchool
          ? "อัปเดตข้อมูลโรงเรียนเรียบร้อยแล้ว"
          : "สร้างโรงเรียนใหม่เรียบร้อยแล้ว",
        "success"
      );
      setSchoolModalOpen(false);
      setEditingSchool(null);
      setSelectedSchoolId(created.id);
      refreshAll();
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "บันทึกข้อมูลโรงเรียนไม่สำเร็จ",
        "error"
      );
    },
  });

  const toggleSchoolStatusMutation = useMutation({
    mutationFn: (school: School) =>
      authFetch<School>(`/system-admin/schools/${school.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: school.name,
          status: school.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
          maxStudents: school.maxStudents,
          dailyMessageLimit: school.dailyMessageLimit,
        }),
      }),
    onSuccess: (updated) => {
      pushToast(
        updated.status === "ACTIVE"
          ? `เปิดใช้งานโรงเรียน ${updated.name} แล้ว`
          : `ระงับการใช้งานโรงเรียน ${updated.name} แล้ว`,
        "success"
      );
      refreshAll();
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "เปลี่ยนสถานะโรงเรียนไม่สำเร็จ",
        "error"
      );
    },
  });

  const createAdminMutation = useMutation({
    mutationFn: () =>
      authFetch<CreatedUserResponse>(
        `/system-admin/schools/${selectedSchool!.id}/admins`,
        {
          method: "POST",
          body: JSON.stringify({
            email: adminEmail.trim(),
            username: adminUsername.trim() || null,
            displayName: adminDisplayName.trim(),
            titlePrefix: adminTitlePrefix.trim() || null,
            password: adminPassword.trim() || null,
          }),
        }
      ),
    onSuccess: (res) => {
      setAdminModalOpen(false);
      setAdminEmail("");
      setAdminUsername("");
      setAdminDisplayName("");
      setAdminTitlePrefix("");
      setAdminPassword("");
      setCredentialBanner({
        label: `สร้างแอดมินโรงเรียน ${res.user.displayName} สำเร็จ`,
        username: res.user.email || res.user.username,
        password: res.initialPassword,
      });
      pushToast("เพิ่มสิทธิ์ผู้ดูแลโรงเรียนเรียบร้อยแล้ว", "success");
      refreshAll();
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "สร้างผู้ดูแลโรงเรียนไม่สำเร็จ",
        "error"
      );
    },
  });

  const toggleAdminStatusMutation = useMutation({
    mutationFn: (admin: AuthUser) =>
      authFetch<AuthUser>(
        `/system-admin/schools/${selectedSchool!.id}/admins/${admin.id}/status`,
        {
          method: "PUT",
          body: JSON.stringify({
            status: admin.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
          }),
        }
      ),
    onSuccess: (updated) => {
      pushToast(
        updated.status === "ACTIVE"
          ? `เปิดใช้งานบัญชี ${updated.displayName} แล้ว`
          : `ระงับบัญชี ${updated.displayName} แล้ว (เพิกถอน Token ทันที)`,
        "success"
      );
      refreshAll();
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "เปลี่ยนสถานะบัญชีไม่สำเร็จ",
        "error"
      );
    },
  });

  const resetAdminPasswordMutation = useMutation({
    mutationFn: () =>
      authFetch<PasswordResetResponse>(
        `/system-admin/schools/${selectedSchool!.id}/admins/${resetTarget!.id}/reset-password`,
        {
          method: "POST",
          body: JSON.stringify({
            newPassword: resetPasswordInput.trim() || null,
          }),
        }
      ),
    onSuccess: (res) => {
      setCredentialBanner({
        label: `รีเซ็ตรหัสผ่านของ ${res.username} สำเร็จ`,
        username: res.username,
        password: res.newPassword,
      });
      setResetTarget(null);
      setResetPasswordInput("");
      pushToast("รีเซ็ตรหัสผ่านเรียบร้อยแล้ว", "success");
      refreshAll();
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "รีเซ็ตรหัสผ่านไม่สำเร็จ",
        "error"
      );
    },
  });

  const openCreateSchool = () => {
    setEditingSchool(null);
    setSchoolCode("");
    setSchoolName("");
    setMaxStudents(500);
    setDailyMessageLimit(5000);
    setSchoolModalOpen(true);
  };

  const openEditSchool = (school: School) => {
    setEditingSchool(school);
    setSchoolCode(school.schoolCode);
    setSchoolName(school.name);
    setMaxStudents(school.maxStudents);
    setDailyMessageLimit(school.dailyMessageLimit);
    setSchoolModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {credentialBanner ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-amber-950">
          <div>
            <p className="font-semibold">{credentialBanner.label}</p>
            <p className="mt-0.5 text-xs">
              บัญชีเข้าใช้:{" "}
              <span className="font-mono font-bold">
                {credentialBanner.username}
              </span>{" "}
              · รหัสผ่าน:{" "}
              <span className="rounded bg-white px-2 py-0.5 font-mono font-bold text-teal-800 ring-1 ring-amber-300">
                {credentialBanner.password}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCredentialBanner(null)}
            className="rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
          >
            รับทราบ
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Schools List */}
        <section className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                รายชื่อโรงเรียนในระบบ
              </h2>
              <p className="text-xs text-slate-500">
                เลือกโรงเรียนเพื่อจัดการสิทธิ์ผู้ดูแลโรงเรียนและโควตาการใช้งาน
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateSchool}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              เพิ่มโรงเรียน
            </button>
          </div>

          {schoolsQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              กำลังโหลดข้อมูลโรงเรียน...
            </div>
          ) : schools.length === 0 ? (
            <EmptyState
              title="ยังไม่มีโรงเรียนในระบบ"
              description="เริ่มต้นด้วยการสร้างโรงเรียนแรก แล้วกำหนดสิทธิ์ผู้ดูแลโรงเรียน (SCHOOL_ADMIN)"
              icon={<Building2 className="h-5 w-5" />}
            />
          ) : (
            <div className="space-y-2.5">
              {schools.map((school) => {
                const isSelected = selectedSchool?.id === school.id;
                return (
                  <div
                    key={school.id}
                    onClick={() => setSelectedSchoolId(school.id)}
                    className={`cursor-pointer rounded-2xl border bg-white p-4 transition ${
                      isSelected
                        ? "border-teal-500 ring-2 ring-teal-500/15"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                            {school.schoolCode}
                          </span>
                          <h3 className="truncate text-sm font-semibold text-slate-900">
                            {school.name}
                          </h3>
                          <StatusBadge status={school.status} />
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span>
                            โควตานักเรียน:{" "}
                            <strong className="text-slate-700">
                              {school.studentCount ?? 0} /{" "}
                              {school.maxStudents.toLocaleString()}
                            </strong>
                          </span>
                          <span>
                            ข้อความ/วัน:{" "}
                            <strong className="text-slate-700">
                              {school.dailyMessageLimit.toLocaleString()}
                            </strong>
                          </span>
                          {school.teacherCount !== undefined ? (
                            <span>ครู {school.teacherCount} คน</span>
                          ) : null}
                          {school.adminCount !== undefined ? (
                            <span>แอดมิน {school.adminCount} คน</span>
                          ) : null}
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openEditSchool(school)}
                          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          title="แก้ไขชื่อและโควตา"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSchoolStatusMutation.mutate(school)}
                          disabled={toggleSchoolStatusMutation.isPending}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                            school.status === "ACTIVE"
                              ? "border-rose-200 text-rose-700 hover:bg-rose-50"
                              : "border-teal-200 text-teal-700 hover:bg-teal-50"
                          }`}
                        >
                          <span className="inline-flex items-center gap-1">
                            <Power className="h-3.5 w-3.5" />
                            {school.status === "ACTIVE" ? "ระงับ" : "เปิดใช้"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: School Admin Grant Panel */}
        <section className="space-y-3 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <ShieldPlus className="h-4 w-4 text-teal-600" />
                  ผู้ดูแลโรงเรียน (School Admin)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {selectedSchool
                    ? `${selectedSchool.name} (${selectedSchool.schoolCode})`
                    : "เลือกโรงเรียนด้านซ้ายเพื่อจัดการผู้ดูแล"}
                </p>
              </div>
              {selectedSchool ? (
                <button
                  type="button"
                  onClick={() => setAdminModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-600"
                >
                  <Plus className="h-3.5 w-3.5" />
                  มอบสิทธิ์แอดมิน
                </button>
              ) : null}
            </div>

            {!selectedSchool ? (
              <div className="py-10 text-center text-xs text-slate-400">
                ยังไม่ได้เลือกโรงเรียน
              </div>
            ) : adminsQuery.isLoading ? (
              <div className="py-10 text-center text-xs text-slate-500">
                กำลังโหลดรายชื่อผู้ดูแลโรงเรียน...
              </div>
            ) : (adminsQuery.data ?? []).length === 0 ? (
              <div className="py-10 text-center">
                <Users className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-xs font-medium text-slate-600">
                  ยังไม่มีผู้ดูแลสำหรับโรงเรียนนี้
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  กดปุ่ม &ldquo;มอบสิทธิ์แอดมิน&rdquo; เพื่อสร้างบัญชี SCHOOL_ADMIN
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {(adminsQuery.data ?? []).map((admin) => (
                  <div
                    key={admin.id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {admin.titlePrefix ? `${admin.titlePrefix} ` : ""}
                          {admin.displayName}
                        </p>
                        <p className="truncate text-xs text-slate-600">
                          {admin.email || admin.username}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                          username: {admin.username}
                        </p>
                      </div>
                      <StatusBadge status={admin.status} />
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => toggleAdminStatusMutation.mutate(admin)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        {admin.status === "ACTIVE" ? "ระงับสิทธิ์" : "เปิดใช้งาน"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(admin);
                          setResetPasswordInput("");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                      >
                        <KeyRound className="h-3 w-3" />
                        รีเซ็ตรหัสผ่าน
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Create/Edit School Modal */}
      <Modal
        open={schoolModalOpen}
        onClose={() => setSchoolModalOpen(false)}
        title={editingSchool ? "แก้ไขข้อมูลโรงเรียน" : "เพิ่มโรงเรียนใหม่"}
        subtitle="รหัสโรงเรียนจะใช้เป็นคำนำหน้าชื่อผู้ใช้นักเรียน (เช่น mju01.69001)"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveSchoolMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              รหัสโรงเรียน (ภาษาอังกฤษ/ตัวเลข)
            </label>
            <input
              required
              disabled={Boolean(editingSchool)}
              value={schoolCode}
              onChange={(e) => setSchoolCode(e.target.value)}
              placeholder="เช่น MJU01"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm uppercase outline-none focus:border-teal-500 disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              ชื่อโรงเรียน
            </label>
            <input
              required
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="เช่น โรงเรียนสาธิตแม่โจ้"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                โควตานักเรียนสูงสุด (คน)
              </label>
              <input
                type="number"
                min={1}
                required
                value={maxStudents}
                onChange={(e) => setMaxStudents(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                จำกัดข้อความ/วัน
              </label>
              <input
                type="number"
                min={100}
                required
                value={dailyMessageLimit}
                onChange={(e) => setDailyMessageLimit(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSchoolModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saveSchoolMutation.isPending}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {saveSchoolMutation.isPending ? "กำลังบันทึก..." : "บันทึก"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Grant School Admin Modal */}
      <Modal
        open={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        title="มอบสิทธิ์ผู้ดูแลโรงเรียน"
        subtitle={
          selectedSchool
            ? `โรงเรียน: ${selectedSchool.name} (${selectedSchool.schoolCode})`
            : undefined
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createAdminMutation.mutate();
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              อีเมลสำหรับเข้าสู่ระบบ
            </label>
            <input
              type="email"
              required
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="admin@school.ac.th"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                คำนำหน้า
              </label>
              <input
                value={adminTitlePrefix}
                onChange={(e) => setAdminTitlePrefix(e.target.value)}
                placeholder="ผอ. / ดร."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                ชื่อ-นามสกุล
              </label>
              <input
                required
                value={adminDisplayName}
                onChange={(e) => setAdminDisplayName(e.target.value)}
                placeholder="สมชาย ใจดี"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Username (เว้นว่างให้สร้างอัตโนมัติ)
              </label>
              <input
                value={adminUsername}
                onChange={(e) => setAdminUsername(e.target.value)}
                placeholder="mju01.admin"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                รหัสผ่านเริ่มต้น (เว้นว่างเพื่อสุ่ม)
              </label>
              <input
                type="text"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="ปล่อยว่างเพื่อสุ่มอัตโนมัติ"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-teal-500"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAdminModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={createAdminMutation.isPending}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {createAdminMutation.isPending ? "กำลังสร้าง..." : "สร้างผู้ดูแลโรงเรียน"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Admin Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="รีเซ็ตรหัสผ่านผู้ดูแลโรงเรียน"
        subtitle={
          resetTarget
            ? `${resetTarget.displayName} (${resetTarget.email || resetTarget.username})`
            : undefined
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            resetAdminPasswordMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              รหัสผ่านใหม่ (เว้นว่างเพื่อให้ระบบสุ่มรหัสผ่านที่ปลอดภัย)
            </label>
            <input
              type="text"
              value={resetPasswordInput}
              onChange={(e) => setResetPasswordInput(e.target.value)}
              placeholder="ปล่อยว่างเพื่อสุ่มอัตโนมัติ"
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
              disabled={resetAdminPasswordMutation.isPending}
              className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {resetAdminPasswordMutation.isPending
                ? "กำลังรีเซ็ต..."
                : "ยืนยันรีเซ็ตรหัสผ่าน"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
