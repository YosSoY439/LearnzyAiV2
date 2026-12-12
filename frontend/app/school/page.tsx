"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardList,
  GraduationCap,
  MessageSquare,
  Users,
} from "lucide-react";
import { authFetch } from "@/lib/api";
import type { AuditLogItem, SchoolStats } from "@/lib/types";
import { AppShell, useRoleGuard } from "@/components/AppShell";
import { AuditLogTable, StatCard } from "@/components/ui";
import { SchoolUsersTab } from "@/components/school/SchoolUsersTab";
import { AcademicTermsTab } from "@/components/school/AcademicTermsTab";
import { SchoolSettingsTab } from "@/components/school/SchoolSettingsTab";
import { SchoolOverviewTab } from "@/components/school/SchoolOverviewTab";

type SchoolTab = "overview" | "users" | "terms" | "settings" | "audit";

export default function SchoolAdminPage() {
  const { user, setUser, checking } = useRoleGuard("SCHOOL_ADMIN");
  const [activeTab, setActiveTab] = useState<SchoolTab>("overview");

  const statsQuery = useQuery({
    queryKey: ["school", "stats"],
    queryFn: () => authFetch<SchoolStats>("/school/stats"),
    enabled: Boolean(user),
  });

  const auditQuery = useQuery({
    queryKey: ["school", "audit-logs"],
    queryFn: () => authFetch<AuditLogItem[]>("/school/audit-logs"),
    enabled: Boolean(user) && activeTab === "audit",
  });

  if (checking || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        กำลังตรวจสอบสิทธิ์ผู้ดูแลโรงเรียน...
      </div>
    );
  }

  const stats = statsQuery.data;

  return (
    <AppShell
      user={user}
      onUserUpdated={setUser}
      title={
        stats
          ? `จัดการโรงเรียน: ${stats.schoolName}`
          : "ศูนย์จัดการโรงเรียน (School Admin)"
      }
      subtitle="บริหารบัญชีครูและนักเรียน นำเข้า CSV ตั้งค่าภาคเรียน และติดตามบันทึกการใช้งานภายในโรงเรียน"
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as SchoolTab)}
      tabs={[
        {
          id: "overview",
          label: "ภาพรวมห้องเรียน & AI",
          icon: <BarChart3 className="h-4 w-4" />,
        },
        {
          id: "users",
          label: "ผู้ใช้ & นำเข้า CSV",
          icon: <Users className="h-4 w-4" />,
        },
        {
          id: "terms",
          label: "ปีการศึกษา / เทอม",
          icon: <CalendarDays className="h-4 w-4" />,
        },
        {
          id: "settings",
          label: "ข้อมูลโรงเรียน",
          icon: <Building2 className="h-4 w-4" />,
        },
        {
          id: "audit",
          label: "บันทึกตรวจสอบโรงเรียน",
          icon: <ClipboardList className="h-4 w-4" />,
        },
      ]}
    >
      <div className="space-y-6">
        <div className="no-print grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            label="คุณครูในโรงเรียน"
            value={stats?.teacherCount ?? "-"}
            sub={stats ? `รหัสโรงเรียน ${stats.schoolCode}` : undefined}
            icon={<Users className="h-5 w-5" />}
            tone="slate"
          />
          <StatCard
            label="นักเรียน / โควตา"
            value={
              stats
                ? `${stats.studentCount} / ${stats.maxStudents.toLocaleString()}`
                : "-"
            }
            sub="จำกัดตามโควตาโรงเรียน"
            icon={<GraduationCap className="h-5 w-5" />}
            tone="teal"
          />
          <StatCard
            label="ภาคเรียนปัจจุบัน"
            value={stats?.activeTermLabel || "ยังไม่กำหนด"}
            sub="สถานะ ACTIVE"
            icon={<CalendarDays className="h-5 w-5" />}
            tone="amber"
          />
          <StatCard
            label="โควตาข้อความ AI / วัน"
            value={stats ? stats.dailyMessageLimit.toLocaleString() : "-"}
            sub="ใช้ร่วมกันทั้งโรงเรียน"
            icon={<MessageSquare className="h-5 w-5" />}
            tone="emerald"
          />
        </div>

        {activeTab === "overview" ? <SchoolOverviewTab /> : null}
        {activeTab === "users" ? <SchoolUsersTab /> : null}
        {activeTab === "terms" ? <AcademicTermsTab /> : null}
        {activeTab === "settings" ? <SchoolSettingsTab /> : null}
        {activeTab === "audit" ? (
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                บันทึกการตรวจสอบภายในโรงเรียน
              </h2>
              <p className="text-xs text-slate-500">
                แสดงเฉพาะกิจกรรมที่เกิดขึ้นในขอบเขตโรงเรียนของคุณเท่านั้น
              </p>
            </div>
            <AuditLogTable
              logs={auditQuery.data ?? []}
              isLoading={auditQuery.isLoading}
            />
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
