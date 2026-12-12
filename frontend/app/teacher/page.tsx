"use client";

import { useState } from "react";
import {
  BarChart3,
  BookOpenCheck,
  ClipboardCheck,
  Layers,
  Users,
} from "lucide-react";
import { AppShell, useRoleGuard } from "@/components/AppShell";
import { StudentGeneratorTab } from "@/components/teacher/StudentGeneratorTab";
import { ClassroomsTab } from "@/components/teacher/ClassroomsTab";
import { AssignmentsGradingTab } from "@/components/teacher/AssignmentsGradingTab";
import { AnalyticsOralTab } from "@/components/teacher/AnalyticsOralTab";

type TeacherTab = "students" | "classrooms" | "assignments" | "analytics";

export default function TeacherPage() {
  const { user, setUser, checking } = useRoleGuard("TEACHER");
  const [activeTab, setActiveTab] = useState<TeacherTab>("classrooms");

  if (checking || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        กำลังตรวจสอบสิทธิ์คุณครู...
      </div>
    );
  }

  return (
    <AppShell
      user={user}
      onUserUpdated={setUser}
      title="พื้นที่ทำงานคุณครู (Teacher Workspace)"
      subtitle="จัดการห้องเรียน หน่วยการเรียนรู้ เอกสาร RAG มอบหมายและตรวจงานด้วย AI พร้อมวิเคราะห์จุดอ่อนและสร้างข้อสอบปากเปล่า"
      activeTab={activeTab}
      onTabChange={(id) => setActiveTab(id as TeacherTab)}
      tabs={[
        {
          id: "students",
          label: "บัญชีนักเรียน & QR",
          icon: <Users className="h-4 w-4" />,
        },
        {
          id: "classrooms",
          label: "ห้องเรียนและหน่วยเรียน",
          icon: <Layers className="h-4 w-4" />,
        },
        {
          id: "assignments",
          label: "มอบหมายและตรวจงาน",
          icon: <ClipboardCheck className="h-4 w-4" />,
        },
        {
          id: "analytics",
          label: "วิเคราะห์ผล & สอบปากเปล่า",
          icon: <BarChart3 className="h-4 w-4" />,
        },
      ]}
    >
      {activeTab === "students" ? (
        <StudentGeneratorTab schoolCode={user.schoolCode} />
      ) : null}

      {activeTab === "classrooms" ? <ClassroomsTab teacher={user} /> : null}

      {activeTab === "assignments" ? <AssignmentsGradingTab /> : null}

      {activeTab === "analytics" ? <AnalyticsOralTab /> : null}

      <div className="no-print mt-8 flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-500">
        <BookOpenCheck className="h-4 w-4 shrink-0 text-teal-600" />
        <span>
          LearnZy V2 พร้อมใช้งานครบวงจรภายใต้ขอบเขตโรงเรียน{" "}
          <strong className="text-slate-700">
            {user.schoolName || user.schoolCode}
          </strong>
        </span>
      </div>
    </AppShell>
  );
}
