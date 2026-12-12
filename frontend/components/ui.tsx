"use client";

import { useEffect, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import {
  Copy,
  Check,
  Printer,
  X,
  FileSearch,
  ShieldCheck,
  QrCode,
} from "lucide-react";
import { formatDateTimeTh } from "@/lib/api";
import type {
  AcademicTermStatus,
  AccountStatus,
  AuditLogItem,
  ProvisionedAccountItem,
} from "@/lib/types";

export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = "teal",
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: ReactNode;
  tone?: "teal" | "amber" | "slate" | "emerald";
}) {
  const toneClass =
    tone === "amber"
      ? "bg-amber-50 text-amber-700 border-amber-200/70"
      : tone === "emerald"
        ? "bg-emerald-50 text-emerald-700 border-emerald-200/70"
        : tone === "slate"
          ? "bg-slate-100 text-slate-700 border-slate-200/70"
          : "bg-teal-50 text-teal-700 border-teal-200/70";

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
          {sub ? <p className="mt-1 text-xs text-slate-500">{sub}</p> : null}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${toneClass}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

export function StatusBadge({ status }: { status: AccountStatus }) {
  if (status === "ACTIVE") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-700 ring-1 ring-inset ring-teal-200">
        <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
        ใช้งานปกติ
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
      <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
      ระงับใช้งาน
    </span>
  );
}

export function TermStatusBadge({ status }: { status: AcademicTermStatus }) {
  if (status === "ACTIVE") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-700 ring-1 ring-inset ring-teal-200">
        ใช้งานปกติ (ACTIVE)
      </span>
    );
  }
  if (status === "READ_ONLY") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
        อ่านย้อนหลัง (READ_ONLY)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
      ซ่อนจากนักเรียน (HIDDEN)
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            {subtitle ? (
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-400 shadow-xs ring-1 ring-slate-200/80">
        {icon ?? <FileSearch className="h-5 w-5" />}
      </div>
      <p className="text-sm font-semibold text-slate-700">{title}</p>
      <p className="mt-1 max-w-md text-xs text-slate-500">{description}</p>
    </div>
  );
}

export function AuditLogTable({
  logs,
  isLoading,
  showSchoolColumn = false,
}: {
  logs: AuditLogItem[];
  isLoading: boolean;
  showSchoolColumn?: boolean;
}) {
  if (isLoading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        กำลังโหลดบันทึกการตรวจสอบ...
      </div>
    );
  }
  if (!logs.length) {
    return (
      <EmptyState
        title="ยังไม่มีบันทึกการตรวจสอบ"
        description="กิจกรรมสำคัญ เช่น การสร้างบัญชี การเปลี่ยนสิทธิ์ และการรีเซ็ตรหัสผ่าน จะแสดงที่นี่โดยอัตโนมัติ"
        icon={<ShieldCheck className="h-5 w-5" />}
      />
    );
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3">เวลา</th>
              <th className="px-4 py-3">ผู้ดำเนินการ</th>
              <th className="px-4 py-3">กิจกรรม</th>
              {showSchoolColumn ? <th className="px-4 py-3">รหัสโรงเรียน</th> : null}
              <th className="px-4 py-3">เป้าหมาย</th>
              <th className="px-4 py-3">รายละเอียด</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-slate-50/70">
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                  {formatDateTimeTh(log.createdAt)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                  {log.actorUsername}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
                    {log.action}
                  </span>
                </td>
                {showSchoolColumn ? (
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                    {log.schoolId ? `#${log.schoolId}` : "ส่วนกลาง"}
                  </td>
                ) : null}
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                  {log.targetType ? `${log.targetType}${log.targetId ? ` #${log.targetId}` : ""}` : "-"}
                </td>
                <td className="max-w-md truncate px-4 py-3 text-xs text-slate-600" title={log.detail ?? ""}>
                  {log.detail || "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CredentialQrSheet({
  items,
  title = "ใบข้อมูลบัญชีเข้าสู่ระบบ LearnZy V2",
  subtitle,
  showQr = true,
}: {
  items: ProvisionedAccountItem[];
  title?: string;
  subtitle?: string;
  showQr?: boolean;
}) {
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!showQr || items.length === 0) return;
    let active = true;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    Promise.all(
      items.map(async (item) => {
        const loginUrl = `${origin}/login?username=${encodeURIComponent(item.username)}`;
        const dataUrl = await QRCode.toDataURL(loginUrl, {
          width: 148,
          margin: 1,
          color: { dark: "#0f172a", light: "#ffffff" },
        });
        return [item.username, dataUrl] as const;
      })
    ).then((entries) => {
      if (!active) return;
      setQrMap(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [items, showQr]);

  const handleCopyTsv = async () => {
    const header = "ชื่อ-นามสกุล\tระดับชั้น\tชื่อผู้ใช้ (Username)\tรหัสผ่านเริ่มต้น\tสถานะ";
    const rows = items.map((item) =>
      [
        item.displayName,
        item.gradeLevel || "-",
        item.username,
        item.initialPassword || "(ใช้รหัสผ่านเดิม)",
        item.created ? "สร้างใหม่" : "บัญชีเดิม",
      ].join("\t")
    );
    await navigator.clipboard.writeText([header, ...rows].join("\n"));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  if (!items.length) return null;

  return (
    <div className="print-sheet rounded-2xl border border-teal-200 bg-white p-5 shadow-xs">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            {subtitle ? <p className="text-xs text-slate-500">{subtitle}</p> : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyTsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-teal-600" />
                คัดลอกแล้ว
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                คัดลอกตาราง
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <Printer className="h-3.5 w-3.5" />
            พิมพ์ใบแจ้งบัญชี {showQr ? "+ QR" : ""}
          </button>
        </div>
      </div>

      <div className="hidden print-only mb-4 border-b border-slate-300 pb-3">
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        {subtitle ? <p className="text-xs text-slate-600">{subtitle}</p> : null}
      </div>

      {showQr ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div
              key={item.username}
              className="print-card flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
            >
              {qrMap[item.username] ? (
                <img
                  src={qrMap[item.username]}
                  alt={`QR ${item.username}`}
                  className="h-24 w-24 shrink-0 rounded-lg border border-slate-200 bg-white p-1"
                />
              ) : (
                <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs text-slate-400">
                  QR
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-1">
                  <p className="truncate font-semibold text-slate-900">
                    {item.displayName}
                  </p>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      item.created
                        ? "bg-teal-100 text-teal-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {item.created ? "สร้างใหม่" : "บัญชีเดิม"}
                  </span>
                </div>
                {item.gradeLevel ? (
                  <p className="text-[11px] text-slate-500">
                    ชั้นเรียน: {item.gradeLevel}
                  </p>
                ) : null}
                <div className="rounded-lg bg-white px-2 py-1 ring-1 ring-slate-200">
                  <p className="text-[10px] text-slate-500">ชื่อผู้ใช้ (Username)</p>
                  <p className="truncate font-mono text-xs font-semibold text-teal-800">
                    {item.username}
                  </p>
                </div>
                <div className="rounded-lg bg-white px-2 py-1 ring-1 ring-slate-200">
                  <p className="text-[10px] text-slate-500">รหัสผ่านเริ่มต้น</p>
                  <p className="truncate font-mono text-xs font-semibold text-slate-900">
                    {item.initialPassword || "ใช้รหัสผ่านเดิมของนักเรียน"}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2.5">ชื่อ-นามสกุล</th>
                <th className="px-3 py-2.5">ชื่อผู้ใช้</th>
                <th className="px-3 py-2.5">อีเมล / ชั้นเรียน</th>
                <th className="px-3 py-2.5">รหัสผ่านเริ่มต้น</th>
                <th className="px-3 py-2.5">สถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.username}>
                  <td className="px-3 py-2.5 font-medium text-slate-900">
                    {item.displayName}
                  </td>
                  <td className="px-3 py-2.5 font-mono font-semibold text-teal-800">
                    {item.username}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">
                    {item.email || item.gradeLevel || "-"}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-slate-900">
                    {item.initialPassword || "ใช้รหัสผ่านเดิม"}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        item.created
                          ? "bg-teal-50 text-teal-700"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {item.created ? "สร้างใหม่" : "บัญชีเดิม"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
