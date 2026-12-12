"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  ShieldCheck,
  Users,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import type { AuditLogItem, SystemStats } from "@/lib/types";
import { AppShell, useRoleGuard } from "@/components/AppShell";
import { AuditLogTable, StatCard } from "@/components/ui";
import { SchoolsTab } from "@/components/system-admin/SchoolsTab";
import { PresetsTab } from "@/components/system-admin/PresetsTab";

export default function SystemAdminPage() {
  const { user, setUser, checking } = useRoleGuard("SYSTEM_ADMIN");
  const [activeTab, setActiveTab] = useState<"schools" | "presets" | "audit">(
    "schools"
  );

  const statsQuery = useQuery({
    queryKey: ["sysadmin", "stats"],
    queryFn: () => authFetch<SystemStats>("/system-admin/stats"),
    enabled: Boolean(user),
  });

  const auditQuery = useQuery({
    queryKey: ["sysadmin", "audit-logs"],
    queryFn: () => authFetch<AuditLogItem[]>("/system-admin/audit-logs"),
    enabled: Boolean(user) && activeTab === "audit",
  });

  if (checking || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        กำลังตรวจสอบสิทธิ์ผู้ดูแลระบบกลาง...
      </div>
    );
  }

  const stats = statsQuery.data;

  return (
    <AppShell
      user={user}
      onUserUpdated={setUser}
      title="ศูนย์ควบคุมระบบกลาง (System Admin)"
      subtitle="จัดการโรงเรียน โควตาการใช้งาน ผู้ดูแลโรงเรียน คลังหลักสูตรกลาง และบันทึกความปลอดภัยทั้งระบบ"
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as "schools" | "presets" | "audit")}
      tabs={[
        {
          id: "schools",
          label: "โรงเรียนและแอดมิน",
          icon: <Building2 className="h-4 w-4" />,
        },
        {
          id: "presets",
          label: "คลังหลักสูตรกลาง",
          icon: <BookOpen className="h-4 w-4" />,
        },
        {
          id: "audit",
          label: "บันทึกตรวจสอบระบบ",
          icon: <ClipboardList className="h-4 w-4" />,
        },
      ]}
    >
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard
            label="โรงเรียนทั้งหมด"
            value={stats?.totalSchools ?? "-"}
            icon={<Building2 className="h-5 w-5" />}
            tone="slate"
          />
          <StatCard
            label="โรงเรียนที่เปิดใช้งาน"
            value={stats?.activeSchools ?? "-"}
            icon={<CheckCircle2 className="h-5 w-5" />}
            tone="teal"
          />
          <StatCard
            label="แอดมินโรงเรียน"
            value={stats?.totalSchoolAdmins ?? "-"}
            icon={<ShieldCheck className="h-5 w-5" />}
            tone="amber"
          />
          <StatCard
            label="คุณครูทั้งหมด"
            value={stats?.totalTeachers ?? "-"}
            icon={<Users className="h-5 w-5" />}
            tone="slate"
          />
          <StatCard
            label="นักเรียนทั้งหมด"
            value={stats?.totalStudents ?? "-"}
            icon={<GraduationCap className="h-5 w-5" />}
            tone="emerald"
          />
        </div>

        {activeTab === "schools" ? <SchoolsTab /> : null}
        {activeTab === "presets" ? <PresetsTab /> : null}
        {activeTab === "audit" ? (
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                บันทึกการตรวจสอบทั้งระบบ (100 รายการล่าสุด)
              </h2>
              <p className="text-xs text-slate-500">
                แสดงเหตุการณ์สำคัญจากทุกโรงเรียนและผู้ดูแลระบบกลาง
              </p>
            </div>
            <AuditLogTable
              logs={auditQuery.data ?? []}
              isLoading={auditQuery.isLoading}
              showSchoolColumn
            />
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
