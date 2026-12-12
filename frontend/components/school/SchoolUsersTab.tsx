"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FileSpreadsheet,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { authFetch, roleLabelTh } from "@/lib/api";
import type {
  AccountStatus,
  AuthUser,
  CreatedUserResponse,
  CsvImportResponse,
  PasswordResetResponse,
  Role,
} from "@/lib/types";
import { useToast } from "@/components/Providers";
import {
  CredentialQrSheet,
  EmptyState,
  Modal,
  StatusBadge,
} from "@/components/ui";

export function SchoolUsersTab() {
  const qc = useQueryClient();
  const { pushToast } = useToast();

  const [roleFilter, setRoleFilter] = useState<"ALL" | "TEACHER" | "STUDENT">(
    "ALL"
  );
  const [search, setSearch] = useState("");

  // Create / Edit User modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AuthUser | null>(null);
  const [role, setRole] = useState<Role>("TEACHER");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [studentCode, setStudentCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [titlePrefix, setTitlePrefix] = useState("");
  const [gradeLevel, setGradeLevel] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<AccountStatus>("ACTIVE");

  // Reset Password modal
  const [resetTarget, setResetTarget] = useState<AuthUser | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState("");

  // CSV Import modal & result
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvRole, setCsvRole] = useState<"STUDENT" | "TEACHER">("STUDENT");
  const [csvText, setCsvText] = useState("");
  const [csvDefaultPassword, setCsvDefaultPassword] = useState("");
  const [csvResult, setCsvResult] = useState<CsvImportResponse | null>(null);

  const [credentialBanner, setCredentialBanner] = useState<{
    label: string;
    username: string;
    password: string;
  } | null>(null);

  const usersQuery = useQuery({
    queryKey: ["school", "users"],
    queryFn: () => authFetch<AuthUser[]>("/school/users"),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["school", "users"] });
    qc.invalidateQueries({ queryKey: ["school", "stats"] });
    qc.invalidateQueries({ queryKey: ["school", "audit-logs"] });
  };

  const saveUserMutation = useMutation({
    mutationFn: async () => {
      if (editingUser) {
        return authFetch<AuthUser>(`/school/users/${editingUser.id}`, {
          method: "PUT",
          body: JSON.stringify({
            displayName: displayName.trim(),
            titlePrefix: titlePrefix.trim(),
            gradeLevel: gradeLevel.trim(),
            email: email.trim(),
            status,
          }),
        });
      }
      return authFetch<CreatedUserResponse>("/school/users", {
        method: "POST",
        body: JSON.stringify({
          role,
          email: email.trim() || null,
          username: username.trim() || null,
          studentCode: studentCode.trim() || null,
          displayName: displayName.trim(),
          titlePrefix: titlePrefix.trim() || null,
          gradeLevel: gradeLevel.trim() || null,
          password: password.trim() || null,
        }),
      });
    },
    onSuccess: (res) => {
      if (!editingUser && "initialPassword" in res) {
        setCredentialBanner({
          label: `สร้างบัญชี ${res.user.displayName} สำเร็จ`,
          username: res.user.email || res.user.username,
          password: res.initialPassword,
        });
      }
      pushToast(
        editingUser ? "อัปเดตข้อมูลผู้ใช้เรียบร้อยแล้ว" : "สร้างบัญชีผู้ใช้ใหม่เรียบร้อยแล้ว",
        "success"
      );
      setUserModalOpen(false);
      setEditingUser(null);
      refresh();
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "บันทึกข้อมูลผู้ใช้ไม่สำเร็จ",
        "error"
      );
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: (id: number) =>
      authFetch(`/school/users/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      pushToast("ลบบัญชีผู้ใช้เรียบร้อยแล้ว", "success");
      refresh();
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ลบบัญชีผู้ใช้ไม่สำเร็จ",
        "error"
      );
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () =>
      authFetch<PasswordResetResponse>(
        `/school/users/${resetTarget!.id}/reset-password`,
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
      refresh();
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "รีเซ็ตรหัสผ่านไม่สำเร็จ",
        "error"
      );
    },
  });

  const csvImportMutation = useMutation({
    mutationFn: () =>
      authFetch<CsvImportResponse>("/school/users/import-csv", {
        method: "POST",
        body: JSON.stringify({
          role: csvRole,
          csvText,
          defaultPassword: csvDefaultPassword.trim() || null,
        }),
      }),
    onSuccess: (res) => {
      setCsvResult(res);
      setCsvModalOpen(false);
      setCsvText("");
      pushToast(
        `นำเข้าสำเร็จ: สร้างใหม่ ${res.createdCount} คน · บัญชีเดิม ${res.existingCount} คน`,
        "success"
      );
      refresh();
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "นำเข้า CSV ไม่สำเร็จ",
        "error"
      );
    },
  });

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (usersQuery.data ?? []).filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q) ||
        (u.studentCode ?? "").toLowerCase().includes(q) ||
        (u.gradeLevel ?? "").toLowerCase().includes(q)
      );
    });
  }, [usersQuery.data, roleFilter, search]);

  const openCreateUser = (defaultRole: Role) => {
    setEditingUser(null);
    setRole(defaultRole);
    setEmail("");
    setUsername("");
    setStudentCode("");
    setDisplayName("");
    setTitlePrefix("");
    setGradeLevel("");
    setPassword("");
    setStatus("ACTIVE");
    setUserModalOpen(true);
  };

  const openEditUser = (u: AuthUser) => {
    setEditingUser(u);
    setRole(u.role);
    setEmail(u.email || "");
    setUsername(u.username);
    setStudentCode(u.studentCode || "");
    setDisplayName(u.displayName);
    setTitlePrefix(u.titlePrefix || "");
    setGradeLevel(u.gradeLevel || "");
    setPassword("");
    setStatus(u.status);
    setUserModalOpen(true);
  };

  return (
    <div className="space-y-5">
      {credentialBanner ? (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-amber-950">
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

      {csvResult ? (
        <div className="space-y-2">
          <div className="no-print flex items-center justify-between">
            <p className="text-xs font-semibold text-teal-800">
              ผลลัพธ์การนำเข้า CSV ({roleLabelTh(csvResult.role)}) — สร้างใหม่{" "}
              {csvResult.createdCount} คน · ดึงบัญชีเดิม {csvResult.existingCount}{" "}
              คน
            </p>
            <button
              type="button"
              onClick={() => setCsvResult(null)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              ซ่อนตารางผลลัพธ์
            </button>
          </div>
          <CredentialQrSheet
            items={csvResult.items}
            title={`รายการบัญชีจากการนำเข้า CSV (${roleLabelTh(csvResult.role)})`}
            subtitle={`สร้างใหม่ ${csvResult.createdCount} คน · บัญชีเดิม ${csvResult.existingCount} คน`}
            showQr={csvResult.role === "STUDENT"}
          />
        </div>
      ) : null}

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อ, username, อีเมล, รหัสนักเรียน..."
              className="w-64 rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs outline-none focus:border-teal-500"
            />
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs">
            {(
              [
                ["ALL", "ทั้งหมด"],
                ["TEACHER", "คุณครู"],
                ["STUDENT", "นักเรียน"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRoleFilter(key)}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  roleFilter === key
                    ? "bg-teal-600 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCsvModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
          >
            <FileSpreadsheet className="h-4 w-4" />
            นำเข้า CSV จำนวนมาก
          </button>
          <button
            type="button"
            onClick={() => openCreateUser("TEACHER")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <Plus className="h-4 w-4" />
            เพิ่มผู้ใช้
          </button>
        </div>
      </div>

      <div className="no-print">
        {usersQuery.isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            กำลังโหลดรายชื่อบุคลากรและนักเรียน...
          </div>
        ) : filteredUsers.length === 0 ? (
          <EmptyState
            title="ไม่พบบัญชีผู้ใช้ที่ตรงกับเงื่อนไข"
            description="เพิ่มคุณครูหรือนักเรียนรายคน หรือใช้นำเข้า CSV เพื่อสร้างบัญชีจำนวนมากพร้อมกัน"
            icon={<Users className="h-5 w-5" />}
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">ชื่อ-นามสกุล</th>
                    <th className="px-4 py-3">บทบาท</th>
                    <th className="px-4 py-3">Username / อีเมล</th>
                    <th className="px-4 py-3">ชั้นเรียน / รหัส</th>
                    <th className="px-4 py-3">สถานะ</th>
                    <th className="px-4 py-3 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {u.titlePrefix ? `${u.titlePrefix} ` : ""}
                        {u.displayName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            u.role === "TEACHER"
                              ? "bg-sky-50 text-sky-800"
                              : u.role === "STUDENT"
                                ? "bg-emerald-50 text-emerald-800"
                                : "bg-teal-50 text-teal-800"
                          }`}
                        >
                          {roleLabelTh(u.role)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-mono font-semibold text-slate-800">
                          {u.username}
                        </div>
                        {u.email ? (
                          <div className="text-slate-500">{u.email}</div>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                        {u.gradeLevel || u.studentCode || "-"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {u.role === "SCHOOL_ADMIN" ? (
                          <span className="text-[11px] text-slate-400">
                            จัดการโดยระบบกลาง
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditUser(u)}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              title="แก้ไขข้อมูล"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(u);
                                setResetPasswordInput("");
                              }}
                              className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-800 hover:bg-amber-100"
                              title="รีเซ็ตรหัสผ่าน"
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `ต้องการลบบัญชี "${u.displayName}" (${u.username}) ใช่หรือไม่?`
                                  )
                                ) {
                                  deleteUserMutation.mutate(u.id);
                                }
                              }}
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                              title="ลบบัญชี"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Create/Edit User Modal */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? "แก้ไขข้อมูลผู้ใช้" : "เพิ่มบุคลากรหรือนักเรียน"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveUserMutation.mutate();
          }}
          className="space-y-3.5"
        >
          {!editingUser ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                บทบาท
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                <option value="TEACHER">คุณครู (TEACHER)</option>
                <option value="STUDENT">นักเรียน (STUDENT)</option>
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                คำนำหน้า
              </label>
              <input
                value={titlePrefix}
                onChange={(e) => setTitlePrefix(e.target.value)}
                placeholder={role === "TEACHER" ? "ครู / อ." : "ด.ช. / น.ส."}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                ชื่อ-นามสกุล
              </label>
              <input
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
          </div>

          {role === "STUDENT" ? (
            <div className="grid grid-cols-2 gap-3">
              {!editingUser ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    รหัสนักเรียน
                  </label>
                  <input
                    required
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value)}
                    placeholder="เช่น 69001"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-teal-500"
                  />
                </div>
              ) : null}
              <div className={editingUser ? "col-span-2" : ""}>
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
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                อีเมลเข้าสู่ระบบ
              </label>
              <input
                type="email"
                required={role === "TEACHER" && !editingUser}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teacher@school.ac.th"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
          )}

          {!editingUser ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {role !== "STUDENT" ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Username (เว้นว่างให้สร้างอัตโนมัติ)
                  </label>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-teal-500"
                  />
                </div>
              ) : null}
              <div className={role === "STUDENT" ? "sm:col-span-2" : ""}>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  รหัสผ่านเริ่มต้น (เว้นว่างเพื่อสุ่ม)
                </label>
                <input
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="ปล่อยว่างให้ระบบสุ่ม"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-teal-500"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                สถานะบัญชี
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AccountStatus)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                <option value="ACTIVE">ACTIVE — ใช้งานปกติ</option>
                <option value="SUSPENDED">SUSPENDED — ระงับใช้งาน</option>
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saveUserMutation.isPending}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {saveUserMutation.isPending ? "กำลังบันทึก..." : "บันทึก"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="รีเซ็ตรหัสผ่าน"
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

      {/* Bulk CSV Import Modal */}
      <Modal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="นำเข้าบัญชีจำนวนมากด้วย CSV"
        subtitle="รองรับ Smart Upsert — บัญชีที่มีอยู่แล้วจะไม่ถูกรีเซ็ตรหัสผ่าน"
        maxWidth="max-w-xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            csvImportMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                ประเภทบัญชีที่นำเข้า
              </label>
              <select
                value={csvRole}
                onChange={(e) =>
                  setCsvRole(e.target.value as "STUDENT" | "TEACHER")
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                <option value="STUDENT">นักเรียน (STUDENT)</option>
                <option value="TEACHER">คุณครู (TEACHER)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                รหัสผ่านเริ่มต้นร่วมกัน (ไม่บังคับ)
              </label>
              <input
                type="text"
                value={csvDefaultPassword}
                onChange={(e) => setCsvDefaultPassword(e.target.value)}
                placeholder="ปล่อยว่างให้สุ่มรายคน"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {csvRole === "STUDENT"
                ? "รูปแบบ CSV นักเรียน: studentCode,displayName,gradeLevel (1 บรรทัดต่อ 1 คน)"
                : "รูปแบบ CSV คุณครู: email,displayName,titlePrefix (1 บรรทัดต่อ 1 คน)"}
            </label>
            <textarea
              required
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={
                csvRole === "STUDENT"
                  ? "69001,สมชาย รักเรียน,ม.4/1\n69002,สุดา พากเพียร,ม.4/1"
                  : "somchai@school.ac.th,สมชาย สอนดี,ครู\nsuda@school.ac.th,สุดา ใจงาม,อ."
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCsvModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={csvImportMutation.isPending}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {csvImportMutation.isPending ? "กำลังนำเข้า..." : "เริ่มนำเข้า CSV"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
