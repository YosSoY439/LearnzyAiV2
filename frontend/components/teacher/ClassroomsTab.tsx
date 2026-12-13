"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import {
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderOpen,
  Layers,
  Lock,
  MessageSquare,
  Paperclip,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from "lucide-react";
import {
  authDownload,
  authFetch,
  authUpload,
  formatDateTimeTh,
  formatFileSize,
} from "@/lib/api";
import type {
  BulkAddMembersResponse,
  ClassroomMemberView,
  ClassroomMessageView,
  ClassroomRequest,
  ClassroomView,
  MaterialAccessRequestView,
  MaterialView,
  PersonaRequest,
  PersonaView,
  UnitRequest,
  UnitView,
  UpdateMaterialRequest,
} from "@/lib/learning-types";
import type { AcademicTerm, AuthUser, CurriculumPreset } from "@/lib/types";
import {
  PERSONA_PRESETS,
  getPersonaAsset,
  getPersonaPreset,
} from "@/lib/personas";
import { useToast } from "@/components/Providers";
import { EmptyState, Modal } from "@/components/ui";

type DetailSection = "overview" | "members" | "units" | "materials" | "chat";

function extractionMethodBadge(method?: string | null) {
  const key = (method || "NONE").trim().toUpperCase();
  switch (key) {
    case "PDF_TEXT":
      return (
        <span className="inline-flex items-center rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200">
          สกัด PDF
        </span>
      );
    case "GEMINI_OCR":
      return (
        <span className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-200">
          Gemini OCR
        </span>
      );
    case "IMAGE_OCR":
      return (
        <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
          OCR รูปภาพ
        </span>
      );
    case "PLAIN_TEXT":
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
          ข้อความ
        </span>
      );
    case "NONE":
      return (
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
          ไฟล์แนบ
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
          {method}
        </span>
      );
  }
}

const EMPTY_CLASSROOM_FORM = {
  termId: "",
  name: "",
  subject: "",
  gradeLevel: "",
  locked: false,
  requireApproval: false,
  lessonScope: "",
  learningObjectives: "",
  centralProblem: "",
  teachingStyle: "Socratic (ชวนคิดและตั้งคำถามทีละขั้น)",
  hintLevel: "ปานกลาง (ชี้แนะแนวทางโดยไม่เฉลยตรงๆ)",
  classroomRules: "",
  personaId: "",
};

const EMPTY_PERSONA_FORM = {
  name: "",
  avatarEmoji: "🦉",
  avatarKey: "",
  personaStyle: "",
  systemInstruction: "",
  isDefault: false,
};

export function ClassroomsTab({ teacher }: { teacher: AuthUser }) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [selectedClassroomId, setSelectedClassroomId] = useState<number | null>(
    null
  );
  const [detailSection, setDetailSection] = useState<DetailSection>("overview");
  const [classroomSearch, setClassroomSearch] = useState("");

  // Classroom create/edit modal
  const [classroomModalOpen, setClassroomModalOpen] = useState(false);
  const [editingClassroom, setEditingClassroom] =
    useState<ClassroomView | null>(null);
  const [classroomForm, setClassroomForm] = useState(EMPTY_CLASSROOM_FORM);
  const [selectedPresetId, setSelectedPresetId] = useState("");

  // QR modal
  const [qrClassroom, setQrClassroom] = useState<ClassroomView | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copiedCode, setCopiedCode] = useState(false);

  // Persona manager modal
  const [personaModalOpen, setPersonaModalOpen] = useState(false);
  const [editingPersona, setEditingPersona] = useState<PersonaView | null>(null);
  const [personaForm, setPersonaForm] = useState(EMPTY_PERSONA_FORM);

  // Bulk add students modal
  const [bulkAddOpen, setBulkAddOpen] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);

  // Unit modal
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<UnitView | null>(null);
  const [unitForm, setUnitForm] = useState({
    title: "",
    description: "",
    sortOrder: "1",
  });

  // Material upload / edit modal
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadForm, setUploadForm] = useState({
    title: "",
    unitId: "",
    studentReadable: true,
    studentDownloadable: true,
  });
  const [editingMaterial, setEditingMaterial] = useState<MaterialView | null>(
    null
  );
  const [editMaterialForm, setEditMaterialForm] = useState({
    title: "",
    unitId: "",
    studentReadable: true,
    studentDownloadable: true,
  });
  const [previewMaterialId, setPreviewMaterialId] = useState<number | null>(
    null
  );
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<number | null>(null);

  // Direct chat state
  const [chatStudentId, setChatStudentId] = useState<number | null>(null);
  const [chatStudentSearch, setChatStudentSearch] = useState("");
  const [chatText, setChatText] = useState("");
  const [chatFile, setChatFile] = useState<File | null>(null);
  const chatFileRef = useRef<HTMLInputElement>(null);

  // ---- Core Queries ----
  const classroomsQuery = useQuery({
    queryKey: ["learning", "classrooms"],
    queryFn: () => authFetch<ClassroomView[]>("/learning/classrooms"),
  });

  const presetsQuery = useQuery({
    queryKey: ["auth", "presets"],
    queryFn: () => authFetch<CurriculumPreset[]>("/auth/presets"),
  });

  const termsQuery = useQuery({
    queryKey: ["auth", "terms"],
    queryFn: () => authFetch<AcademicTerm[]>("/auth/terms"),
  });

  const personasQuery = useQuery({
    queryKey: ["learning", "personas"],
    queryFn: () => authFetch<PersonaView[]>("/learning/personas"),
  });

  const schoolStudentsQuery = useQuery({
    queryKey: ["auth", "school-users", "STUDENT"],
    queryFn: () => authFetch<AuthUser[]>("/auth/school-users?role=STUDENT"),
    enabled: bulkAddOpen,
  });

  const classrooms = classroomsQuery.data ?? [];

  useEffect(() => {
    if (classrooms.length === 0) {
      setSelectedClassroomId(null);
      return;
    }
    if (
      selectedClassroomId == null ||
      !classrooms.some((c) => c.id === selectedClassroomId)
    ) {
      setSelectedClassroomId(classrooms[0].id);
    }
  }, [classrooms, selectedClassroomId]);

  const selectedClassroom = useMemo(
    () => classrooms.find((c) => c.id === selectedClassroomId) ?? null,
    [classrooms, selectedClassroomId]
  );

  // ---- Per-Classroom Detail Queries ----
  const membersQuery = useQuery({
    queryKey: ["learning", "classrooms", selectedClassroomId, "members"],
    queryFn: () =>
      authFetch<ClassroomMemberView[]>(
        `/learning/classrooms/${selectedClassroomId}/members`
      ),
    enabled: selectedClassroomId != null,
  });

  const unitsQuery = useQuery({
    queryKey: ["learning", "classrooms", selectedClassroomId, "units"],
    queryFn: () =>
      authFetch<UnitView[]>(
        `/learning/classrooms/${selectedClassroomId}/units`
      ),
    enabled: selectedClassroomId != null,
  });

  const materialsQuery = useQuery({
    queryKey: ["learning", "classrooms", selectedClassroomId, "materials"],
    queryFn: () =>
      authFetch<MaterialView[]>(
        `/learning/classrooms/${selectedClassroomId}/materials`
      ),
    enabled: selectedClassroomId != null,
  });

  const materialRequestsQuery = useQuery({
    queryKey: [
      "learning",
      "classrooms",
      selectedClassroomId,
      "material-requests",
    ],
    queryFn: () =>
      authFetch<MaterialAccessRequestView[]>(
        `/learning/classrooms/${selectedClassroomId}/material-requests`
      ),
    enabled: selectedClassroomId != null,
  });

  const approvedMembers = useMemo(
    () => (membersQuery.data ?? []).filter((m) => m.status === "APPROVED"),
    [membersQuery.data]
  );

  const pendingMembers = useMemo(
    () => (membersQuery.data ?? []).filter((m) => m.status === "PENDING"),
    [membersQuery.data]
  );

  useEffect(() => {
    if (detailSection !== "chat") return;
    if (approvedMembers.length === 0) {
      setChatStudentId(null);
      return;
    }
    if (
      chatStudentId == null ||
      !approvedMembers.some((m) => m.studentId === chatStudentId)
    ) {
      setChatStudentId(approvedMembers[0].studentId);
    }
  }, [detailSection, approvedMembers, chatStudentId]);

  const messagesQuery = useQuery({
    queryKey: [
      "learning",
      "classrooms",
      selectedClassroomId,
      "messages",
      chatStudentId,
    ],
    queryFn: () =>
      authFetch<ClassroomMessageView[]>(
        `/learning/classrooms/${selectedClassroomId}/messages?studentId=${chatStudentId}`
      ),
    enabled:
      selectedClassroomId != null &&
      detailSection === "chat" &&
      chatStudentId != null,
    refetchInterval: detailSection === "chat" ? 15_000 : false,
  });

  // ---- QR Code Effect ----
  useEffect(() => {
    if (!qrClassroom) {
      setQrDataUrl("");
      return;
    }
    let active = true;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const joinUrl = `${origin}/student?joinCode=${encodeURIComponent(qrClassroom.joinCode)}`;
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [qrClassroom]);

  // ---- Mutations ----
  const saveClassroomMutation = useMutation({
    mutationFn: async () => {
      const payload: ClassroomRequest = {
        termId: classroomForm.termId ? Number(classroomForm.termId) : null,
        name: classroomForm.name.trim(),
        subject: classroomForm.subject.trim(),
        gradeLevel: classroomForm.gradeLevel.trim(),
        teacherName: teacher.displayName,
        locked: classroomForm.locked,
        requireApproval: classroomForm.requireApproval,
        lessonScope: classroomForm.lessonScope.trim() || null,
        learningObjectives: classroomForm.learningObjectives.trim() || null,
        centralProblem: classroomForm.centralProblem.trim() || null,
        teachingStyle: classroomForm.teachingStyle.trim() || null,
        hintLevel: classroomForm.hintLevel.trim() || null,
        classroomRules: classroomForm.classroomRules.trim() || null,
        personaId: classroomForm.personaId
          ? Number(classroomForm.personaId)
          : editingClassroom
            ? 0
            : null,
      };
      if (editingClassroom) {
        return authFetch<ClassroomView>(
          `/learning/classrooms/${editingClassroom.id}`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );
      }
      return authFetch<ClassroomView>("/learning/classrooms", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["learning", "classrooms"] });
      setSelectedClassroomId(saved.id);
      setClassroomModalOpen(false);
      setEditingClassroom(null);
      pushToast(
        editingClassroom
          ? "บันทึกการแก้ไขห้องเรียนเรียบร้อยแล้ว"
          : "สร้างห้องเรียนใหม่เรียบร้อยแล้ว",
        "success"
      );
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกห้องเรียนได้",
        "error"
      );
    },
  });

  const deleteClassroomMutation = useMutation({
    mutationFn: (id: number) =>
      authFetch(`/learning/classrooms/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["learning", "classrooms"] });
      pushToast("ลบห้องเรียนเรียบร้อยแล้ว", "success");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถลบห้องเรียนได้",
        "error"
      );
    },
  });

  const toggleLockMutation = useMutation({
    mutationFn: ({ id, locked }: { id: number; locked: boolean }) =>
      authFetch<ClassroomView>(`/learning/classrooms/${id}/lock`, {
        method: "PUT",
        body: JSON.stringify({ locked }),
      }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["learning", "classrooms"] });
      pushToast(
        updated.locked ? "ล็อกห้องเรียนแล้ว" : "ปลดล็อกห้องเรียนแล้ว",
        "info"
      );
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถเปลี่ยนสถานะล็อกได้",
        "error"
      );
    },
  });

  // Personas mutations
  const savePersonaMutation = useMutation({
    mutationFn: async () => {
      const payload: PersonaRequest = {
        name: personaForm.name.trim(),
        avatarEmoji: personaForm.avatarEmoji.trim() || "🦉",
        avatarKey: personaForm.avatarKey.trim() || null,
        personaStyle: personaForm.personaStyle.trim() || null,
        systemInstruction: personaForm.systemInstruction.trim() || null,
        isDefault: personaForm.isDefault,
      };
      if (editingPersona) {
        return authFetch<PersonaView>(
          `/learning/personas/${editingPersona.id}`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );
      }
      return authFetch<PersonaView>("/learning/personas", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["learning", "personas"] });
      setEditingPersona(null);
      setPersonaForm(EMPTY_PERSONA_FORM);
      pushToast("บันทึก AI Persona เรียบร้อยแล้ว", "success");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถบันทึก AI Persona ได้",
        "error"
      );
    },
  });

  const deletePersonaMutation = useMutation({
    mutationFn: (id: number) =>
      authFetch(`/learning/personas/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["learning", "personas"] });
      queryClient.invalidateQueries({ queryKey: ["learning", "classrooms"] });
      pushToast("ลบ AI Persona แล้ว", "success");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถลบ AI Persona ได้",
        "error"
      );
    },
  });

  // Members mutations
  const bulkAddMembersMutation = useMutation({
    mutationFn: async () => {
      if (!selectedClassroomId) return null;
      const allStudents = schoolStudentsQuery.data ?? [];
      const chosen = allStudents.filter((s) =>
        selectedStudentIds.includes(s.id)
      );
      return authFetch<BulkAddMembersResponse>(
        `/learning/classrooms/${selectedClassroomId}/members`,
        {
          method: "POST",
          body: JSON.stringify({
            students: chosen.map((s) => ({
              userId: s.id,
              username: s.username,
              displayName: s.displayName,
              studentCode: s.studentCode,
            })),
          }),
        }
      );
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "members"],
      });
      queryClient.invalidateQueries({ queryKey: ["learning", "classrooms"] });
      setBulkAddOpen(false);
      setSelectedStudentIds([]);
      if (res) {
        pushToast(
          `เพิ่มนักเรียนเข้าห้องเรียนแล้ว ${res.addedCount} คน (อยู่ในห้องแล้ว ${res.existingCount} คน)`,
          "success"
        );
      }
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถเพิ่มนักเรียนได้",
        "error"
      );
    },
  });

  const reviewMemberMutation = useMutation({
    mutationFn: ({
      memberId,
      status,
    }: {
      memberId: number;
      status: "APPROVED" | "REJECTED";
    }) =>
      authFetch<ClassroomMemberView>(
        `/learning/classrooms/${selectedClassroomId}/members/${memberId}`,
        {
          method: "PUT",
          body: JSON.stringify({ status }),
        }
      ),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "members"],
      });
      queryClient.invalidateQueries({ queryKey: ["learning", "classrooms"] });
      pushToast(
        vars.status === "APPROVED"
          ? "อนุมัตินักเรียนเข้าห้องเรียนแล้ว"
          : "ปฏิเสธคำขอเข้าห้องเรียนแล้ว",
        "success"
      );
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถอัปเดตสถานะได้",
        "error"
      );
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (memberId: number) =>
      authFetch(
        `/learning/classrooms/${selectedClassroomId}/members/${memberId}`,
        { method: "DELETE" }
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "members"],
      });
      queryClient.invalidateQueries({ queryKey: ["learning", "classrooms"] });
      pushToast("นำนักเรียนออกจากห้องเรียนแล้ว", "info");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถนำสมาชิกออกได้",
        "error"
      );
    },
  });

  // Units mutations
  const saveUnitMutation = useMutation({
    mutationFn: async () => {
      const payload: UnitRequest = {
        title: unitForm.title.trim(),
        description: unitForm.description.trim() || null,
        sortOrder: Number(unitForm.sortOrder) || 0,
      };
      if (editingUnit) {
        return authFetch<UnitView>(`/learning/units/${editingUnit.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      }
      return authFetch<UnitView>(
        `/learning/classrooms/${selectedClassroomId}/units`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "units"],
      });
      setUnitModalOpen(false);
      setEditingUnit(null);
      pushToast("บันทึกหน่วยการเรียนรู้เรียบร้อยแล้ว", "success");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกหน่วยเรียนได้",
        "error"
      );
    },
  });

  const deleteUnitMutation = useMutation({
    mutationFn: (unitId: number) =>
      authFetch(`/learning/units/${unitId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "units"],
      });
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "materials"],
      });
      pushToast("ลบหน่วยการเรียนรู้แล้ว", "info");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถลบหน่วยเรียนได้",
        "error"
      );
    },
  });

  // Materials mutations
  const uploadMaterialMutation = useMutation({
    mutationFn: async () => {
      if (!selectedClassroomId || !uploadFile) {
        throw new Error("กรุณาเลือกไฟล์เอกสาร");
      }
      const fd = new FormData();
      fd.append("file", uploadFile);
      if (uploadForm.title.trim()) fd.append("title", uploadForm.title.trim());
      if (uploadForm.unitId) fd.append("unitId", uploadForm.unitId);
      fd.append("studentReadable", String(uploadForm.studentReadable));
      fd.append("studentDownloadable", String(uploadForm.studentDownloadable));
      return authUpload<MaterialView>(
        `/learning/classrooms/${selectedClassroomId}/materials`,
        fd
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "materials"],
      });
      queryClient.invalidateQueries({ queryKey: ["learning", "classrooms"] });
      setUploadModalOpen(false);
      setUploadFile(null);
      setUploadForm({
        title: "",
        unitId: "",
        studentReadable: true,
        studentDownloadable: true,
      });
      pushToast("อัปโหลดเอกสารและสกัดข้อความสำหรับ AI เรียบร้อยแล้ว", "success");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถอัปโหลดเอกสารได้",
        "error"
      );
    },
  });

  const updateMaterialMutation = useMutation({
    mutationFn: ({
      materialId,
      payload,
    }: {
      materialId: number;
      payload: UpdateMaterialRequest;
    }) =>
      authFetch<MaterialView>(`/learning/materials/${materialId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "materials"],
      });
      setEditingMaterial(null);
      pushToast("อัปเดตข้อมูลเอกสารแล้ว", "success");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถอัปเดตเอกสารได้",
        "error"
      );
    },
  });

  const replaceMaterialMutation = useMutation({
    mutationFn: ({ materialId, file }: { materialId: number; file: File }) => {
      const fd = new FormData();
      fd.append("file", file);
      return authUpload<MaterialView>(
        `/learning/materials/${materialId}/replace`,
        fd
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "materials"],
      });
      pushToast("แทนที่ไฟล์เอกสารและสกัดข้อความใหม่เรียบร้อยแล้ว", "success");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถแทนที่ไฟล์ได้",
        "error"
      );
    },
  });

  const reprocessMaterialMutation = useMutation({
    mutationFn: (materialId: number) =>
      authFetch<MaterialView>(`/learning/materials/${materialId}/reprocess`, {
        method: "POST",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "materials"],
      });
      pushToast("ประมวลผลข้อความเอกสารใหม่เรียบร้อยแล้ว", "success");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถประมวลผลใหม่ได้",
        "error"
      );
    },
  });

  const deleteMaterialMutation = useMutation({
    mutationFn: (materialId: number) =>
      authFetch(`/learning/materials/${materialId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "materials"],
      });
      queryClient.invalidateQueries({ queryKey: ["learning", "classrooms"] });
      pushToast("ลบเอกสารเรียบร้อยแล้ว", "info");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถลบเอกสารได้",
        "error"
      );
    },
  });

  const reviewAccessReqMutation = useMutation({
    mutationFn: ({
      reqId,
      status,
    }: {
      reqId: number;
      status: "APPROVED" | "REJECTED";
    }) =>
      authFetch<MaterialAccessRequestView>(
        `/learning/material-requests/${reqId}`,
        {
          method: "PUT",
          body: JSON.stringify({ status }),
        }
      ),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({
        queryKey: [
          "learning",
          "classrooms",
          selectedClassroomId,
          "material-requests",
        ],
      });
      pushToast(
        vars.status === "APPROVED"
          ? "อนุมัติสิทธิ์เข้าถึงเอกสารแล้ว"
          : "ปฏิเสธคำขอเข้าถึงเอกสารแล้ว",
        "success"
      );
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถดำเนินการคำขอได้",
        "error"
      );
    },
  });

  // Direct chat mutation
  const sendMessageMutation = useMutation({
    mutationFn: async () => {
      if (!selectedClassroomId || !chatStudentId) return null;
      if (!chatText.trim() && !chatFile) return null;
      if (chatFile) {
        const fd = new FormData();
        fd.append("studentId", String(chatStudentId));
        if (chatText.trim()) fd.append("message", chatText.trim());
        fd.append("senderName", teacher.displayName);
        fd.append("file", chatFile);
        return authUpload<ClassroomMessageView>(
          `/learning/classrooms/${selectedClassroomId}/messages`,
          fd
        );
      }
      return authFetch<ClassroomMessageView>(
        `/learning/classrooms/${selectedClassroomId}/messages`,
        {
          method: "POST",
          body: JSON.stringify({
            studentId: chatStudentId,
            message: chatText.trim(),
            senderName: teacher.displayName,
          }),
        }
      );
    },
    onSuccess: () => {
      setChatText("");
      setChatFile(null);
      if (chatFileRef.current) chatFileRef.current.value = "";
      queryClient.invalidateQueries({
        queryKey: [
          "learning",
          "classrooms",
          selectedClassroomId,
          "messages",
          chatStudentId,
        ],
      });
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถส่งข้อความได้",
        "error"
      );
    },
  });

  // ---- Helpers ----
  const openCreateClassroom = () => {
    const activeTerm = (termsQuery.data ?? []).find(
      (t) => t.status === "ACTIVE"
    );
    const defaultPersona = (personasQuery.data ?? []).find((p) => p.isDefault);
    setEditingClassroom(null);
    setSelectedPresetId("");
    setClassroomForm({
      ...EMPTY_CLASSROOM_FORM,
      termId: activeTerm ? String(activeTerm.id) : "",
      personaId: defaultPersona ? String(defaultPersona.id) : "",
    });
    setClassroomModalOpen(true);
  };

  const openEditClassroom = (c: ClassroomView) => {
    setEditingClassroom(c);
    setSelectedPresetId("");
    setClassroomForm({
      termId: c.termId ? String(c.termId) : "",
      name: c.name,
      subject: c.subject,
      gradeLevel: c.gradeLevel,
      locked: c.locked,
      requireApproval: c.requireApproval,
      lessonScope: c.lessonScope || "",
      learningObjectives: c.learningObjectives || "",
      centralProblem: c.centralProblem || "",
      teachingStyle: c.teachingStyle || "",
      hintLevel: c.hintLevel || "",
      classroomRules: c.classroomRules || "",
      personaId: c.personaId ? String(c.personaId) : "",
    });
    setClassroomModalOpen(true);
  };

  const applyPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const preset = (presetsQuery.data ?? []).find(
      (p) => String(p.id) === presetId
    );
    if (!preset) return;
    setClassroomForm((prev) => ({
      ...prev,
      name:
        prev.name.trim() || `${preset.subjectName} (${preset.gradeLevel})`,
      subject: preset.subjectName,
      gradeLevel: preset.gradeLevel,
      lessonScope: preset.lessonScope || prev.lessonScope,
      learningObjectives: preset.learningObjectives || prev.learningObjectives,
    }));
    pushToast(`นำเข้าหลักสูตร "${preset.subjectName}" เรียบร้อยแล้ว`, "info");
  };

  const filteredClassrooms = useMemo(() => {
    const q = classroomSearch.trim().toLowerCase();
    if (!q) return classrooms;
    return classrooms.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        c.gradeLevel.toLowerCase().includes(q) ||
        c.joinCode.toLowerCase().includes(q)
    );
  }, [classrooms, classroomSearch]);

  const termMap = useMemo(() => {
    const map = new Map<number, AcademicTerm>();
    for (const t of termsQuery.data ?? []) {
      map.set(t.id, t);
    }
    return map;
  }, [termsQuery.data]);

  const unitMap = useMemo(() => {
    const map = new Map<number, UnitView>();
    for (const u of unitsQuery.data ?? []) {
      map.set(u.id, u);
    }
    return map;
  }, [unitsQuery.data]);

  const personaMap = useMemo(() => {
    const map = new Map<number, PersonaView>();
    for (const p of personasQuery.data ?? []) {
      map.set(p.id, p);
    }
    return map;
  }, [personasQuery.data]);

  const selectedClassroomPersona = useMemo(() => {
    if (!selectedClassroom?.personaId) return null;
    return personaMap.get(selectedClassroom.personaId) ?? null;
  }, [selectedClassroom?.personaId, personaMap]);

  const selectedClassroomPersonaAsset = getPersonaAsset(
    selectedClassroomPersona?.avatarKey
  );

  const approvedMemberIdSet = useMemo(
    () => new Set(approvedMembers.map((m) => m.studentId)),
    [approvedMembers]
  );

  const filteredSchoolStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return (schoolStudentsQuery.data ?? []).filter((s) => {
      if (!q) return true;
      return (
        s.displayName.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        (s.studentCode || "").toLowerCase().includes(q) ||
        (s.gradeLevel || "").toLowerCase().includes(q)
      );
    });
  }, [schoolStudentsQuery.data, studentSearch]);

  const pendingMaterialRequests = useMemo(
    () =>
      (materialRequestsQuery.data ?? []).filter((r) => r.status === "PENDING"),
    [materialRequestsQuery.data]
  );

  const filteredChatStudents = useMemo(() => {
    const q = chatStudentSearch.trim().toLowerCase();
    if (!q) return approvedMembers;
    return approvedMembers.filter(
      (m) =>
        m.studentName.toLowerCase().includes(q) ||
        m.studentUsername.toLowerCase().includes(q) ||
        (m.studentCode || "").toLowerCase().includes(q)
    );
  }, [approvedMembers, chatStudentSearch]);

  const handleCopyJoinCode = async (code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedCode(true);
    pushToast(`คัดลอกรหัสเข้าห้อง ${code} แล้ว`, "success");
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyJoinLink = async (code: string) => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    await navigator.clipboard.writeText(
      `${origin}/student?joinCode=${encodeURIComponent(code)}`
    );
    pushToast("คัดลอกลิงก์เข้าห้องเรียนแล้ว", "success");
  };

  const handleDownloadMaterial = async (m: MaterialView) => {
    try {
      await authDownload(`/learning/materials/${m.id}/download`, m.fileName);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ดาวน์โหลดเอกสารไม่สำเร็จ",
        "error"
      );
    }
  };

  const handleDownloadAttachment = async (msg: ClassroomMessageView) => {
    try {
      await authDownload(
        `/learning/messages/${msg.id}/attachment`,
        msg.attachmentName || `attachment-${msg.id}`
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ดาวน์โหลดไฟล์แนบไม่สำเร็จ",
        "error"
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Hidden input for replacing a material file */}
      <input
        ref={replaceInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && replaceTargetId != null) {
            replaceMaterialMutation.mutate({
              materialId: replaceTargetId,
              file,
            });
          }
          e.target.value = "";
          setReplaceTargetId(null);
        }}
      />

      {/* Top Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            จัดการห้องเรียน หน่วยการเรียนรู้ เอกสาร และ AI Persona
          </h2>
          <p className="text-xs text-slate-500">
            ตั้งค่าขอบเขตเนื้อหาและแนวการสอนให้พี่ LZ ประจำแต่ละห้องเรียน พร้อมจัดการสมาชิกและแชตตรงกับนักเรียน
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingPersona(null);
              setPersonaForm(EMPTY_PERSONA_FORM);
              setPersonaModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Bot className="h-4 w-4 text-teal-600" />
            จัดการ AI Persona ({personasQuery.data?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={openCreateClassroom}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <Plus className="h-4 w-4" />
            สร้างห้องเรียนใหม่
          </button>
        </div>
      </div>

      {/* Main Master-Detail Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Classroom List */}
        <div className="no-print space-y-3 lg:col-span-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={classroomSearch}
              onChange={(e) => setClassroomSearch(e.target.value)}
              placeholder="ค้นหาชื่อห้อง วิชา หรือรหัสเข้าห้อง..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs outline-none focus:border-teal-500"
            />
          </div>

          {classroomsQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              กำลังโหลดรายการห้องเรียน...
            </div>
          ) : filteredClassrooms.length === 0 ? (
            <EmptyState
              title="ยังไม่มีห้องเรียน"
              description="กดปุ่ม 'สร้างห้องเรียนใหม่' เพื่อสร้างห้องเรียนแรกและนำเข้าหลักสูตรกลางได้ในคลิกเดียว"
              icon={<Layers className="h-5 w-5" />}
            />
          ) : (
            <div className="space-y-2.5">
              {filteredClassrooms.map((c) => {
                const active = c.id === selectedClassroomId;
                const term = c.termId ? termMap.get(c.termId) : undefined;
                const assignedPersona = c.personaId
                  ? personaMap.get(c.personaId)
                  : undefined;
                const assignedPersonaAsset = getPersonaAsset(
                  assignedPersona?.avatarKey
                );
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedClassroomId(c.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      active
                        ? "border-teal-500 bg-teal-50/40 shadow-xs ring-1 ring-teal-500/20"
                        : "border-slate-200/90 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {assignedPersonaAsset ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={assignedPersonaAsset}
                            alt={c.personaName || assignedPersona?.name || "AI Persona"}
                            className="h-9 w-9 shrink-0 rounded-full border border-indigo-200 bg-indigo-50/60 object-contain p-0.5"
                          />
                        ) : null}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {c.name}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-slate-600">
                            {c.subject} · {c.gradeLevel}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          c.locked
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {c.locked ? "ล็อก" : "เปิดรับ"}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-semibold text-teal-800">
                        {c.joinCode}
                      </span>
                      {term ? (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                          เทอม {term.termNo}/{term.yearLabel}
                        </span>
                      ) : null}
                      {c.personaName ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                          {assignedPersonaAsset ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={assignedPersonaAsset}
                              alt={c.personaName}
                              className="h-3.5 w-3.5 rounded-full bg-white object-contain"
                            />
                          ) : (
                            <Bot className="h-3 w-3" />
                          )}
                          <span className="max-w-[110px] truncate">
                            {c.personaName}
                          </span>
                        </span>
                      ) : null}
                      {c.pendingMemberCount > 0 ? (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 font-semibold text-rose-700">
                          รออนุมัติ {c.pendingMemberCount}
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-2.5 flex items-center gap-3 text-[11px] text-slate-500">
                      <span>นักเรียน {c.memberCount}</span>
                      <span>· เอกสาร {c.materialCount}</span>
                      <span>· งาน {c.assignmentCount}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Classroom Workspace */}
        <div className="lg:col-span-8">
          {!selectedClassroom ? (
            <EmptyState
              title="เลือกห้องเรียนเพื่อจัดการรายละเอียด"
              description="คุณสามารถจัดการสมาชิก หน่วยการเรียนรู้ เอกสารประกอบการเรียน และแชตกับนักเรียนได้จากหน้านี้"
              icon={<BookOpen className="h-5 w-5" />}
            />
          ) : (
            <div className="space-y-4">
              {/* Classroom Header Banner */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-900">
                        {selectedClassroom.name}
                      </h3>
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700 ring-1 ring-inset ring-teal-200">
                        {selectedClassroom.subject} ·{" "}
                        {selectedClassroom.gradeLevel}
                      </span>
                      {selectedClassroom.personaName ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-200">
                          {selectedClassroomPersonaAsset ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={selectedClassroomPersonaAsset}
                              alt={selectedClassroom.personaName}
                              className="h-5 w-5 rounded-full bg-white object-contain ring-1 ring-indigo-200"
                            />
                          ) : selectedClassroomPersona?.avatarEmoji ? (
                            <span className="text-sm leading-none">
                              {selectedClassroomPersona.avatarEmoji}
                            </span>
                          ) : (
                            <Bot className="h-3 w-3" />
                          )}
                          {selectedClassroom.personaName}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span>รหัสเข้าห้อง:</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyJoinCode(selectedClassroom.joinCode)
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-teal-800 hover:bg-slate-200"
                      >
                        {selectedClassroom.joinCode}
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrClassroom(selectedClassroom)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <QrCode className="h-3.5 w-3.5 text-teal-600" />
                        QR เข้าห้อง
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={toggleLockMutation.isPending}
                      onClick={() =>
                        toggleLockMutation.mutate({
                          id: selectedClassroom.id,
                          locked: !selectedClassroom.locked,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        selectedClassroom.locked
                          ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {selectedClassroom.locked ? (
                        <>
                          <Unlock className="h-3.5 w-3.5" />
                          ปลดล็อกห้อง
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          ล็อกห้อง
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditClassroom(selectedClassroom)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      แก้ไขห้อง
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            `ยืนยันการลบห้องเรียน "${selectedClassroom.name}" พร้อมเอกสารและงานทั้งหมด?`
                          )
                        ) {
                          deleteClassroomMutation.mutate(selectedClassroom.id);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      ลบ
                    </button>
                  </div>
                </div>

                {/* Inner Sub-navigation */}
                <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                  {(
                    [
                      {
                        id: "overview",
                        label: "ตั้งค่าการสอน & AI",
                        icon: <Settings2 className="h-3.5 w-3.5" />,
                      },
                      {
                        id: "members",
                        label: `สมาชิก (${selectedClassroom.memberCount})`,
                        icon: <Users className="h-3.5 w-3.5" />,
                        badge:
                          pendingMembers.length > 0
                            ? `${pendingMembers.length} รอ`
                            : undefined,
                      },
                      {
                        id: "units",
                        label: `หน่วยการเรียนรู้ (${unitsQuery.data?.length ?? 0})`,
                        icon: <Layers className="h-3.5 w-3.5" />,
                      },
                      {
                        id: "materials",
                        label: `เอกสาร (${materialsQuery.data?.length ?? selectedClassroom.materialCount})`,
                        icon: <FolderOpen className="h-3.5 w-3.5" />,
                        badge:
                          pendingMaterialRequests.length > 0
                            ? `${pendingMaterialRequests.length} คำขอ`
                            : undefined,
                      },
                      {
                        id: "chat",
                        label: "แชตตรงครู-นักเรียน",
                        icon: <MessageSquare className="h-3.5 w-3.5" />,
                      },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setDetailSection(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        detailSection === item.id
                          ? "bg-teal-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {item.icon}
                      {item.label}
                      {"badge" in item && item.badge ? (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                            detailSection === item.id
                              ? "bg-white/20 text-white"
                              : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>

              {/* Section: Overview / Pedagogy */}
              {detailSection === "overview" ? (
                <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs md:grid-cols-2">
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        ขอบเขตเนื้อหา (Lesson Scope)
                      </p>
                      <p className="mt-1 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs text-slate-800">
                        {selectedClassroom.lessonScope || "ยังไม่ได้กำหนด"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        จุดประสงค์การเรียนรู้ (Learning Objectives)
                      </p>
                      <p className="mt-1 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs text-slate-800">
                        {selectedClassroom.learningObjectives ||
                          "ยังไม่ได้กำหนด"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        ปัญหาตั้งต้น / คำถามสำคัญ (Central Problem)
                      </p>
                      <p className="mt-1 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs text-slate-800">
                        {selectedClassroom.centralProblem || "ยังไม่ได้กำหนด"}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        รูปแบบการสอนของ AI (Teaching Style)
                      </p>
                      <p className="mt-1 rounded-xl bg-slate-50 p-3 text-xs text-slate-800">
                        {selectedClassroom.teachingStyle || "Socratic (ค่าเริ่มต้น)"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        ระดับการใบ้คำตอบ (Hint Level)
                      </p>
                      <p className="mt-1 rounded-xl bg-slate-50 p-3 text-xs text-slate-800">
                        {selectedClassroom.hintLevel || "ปานกลาง"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        กติกาห้องเรียนและข้อจำกัด AI (Classroom Rules)
                      </p>
                      <p className="mt-1 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs text-slate-800">
                        {selectedClassroom.classroomRules || "ยังไม่ได้กำหนด"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1 text-xs">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700">
                        การรับเข้าห้อง:{" "}
                        <strong>
                          {selectedClassroom.requireApproval
                            ? "ต้องให้ครูอนุมัติ"
                            : "เข้าได้ทันทีด้วยรหัส"}
                        </strong>
                      </span>
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700">
                        สร้างเมื่อ:{" "}
                        {formatDateTimeTh(selectedClassroom.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Section: Members */}
              {detailSection === "members" ? (
                <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">
                        รายชื่อนักเรียนในห้องเรียน
                      </h4>
                      <p className="text-xs text-slate-500">
                        อนุมัติคำขอเข้าร่วม หรือเพิ่มนักเรียนจากบัญชีของโรงเรียนเป็นกลุ่มได้ทันที
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStudentSearch("");
                        setSelectedStudentIds([]);
                        setBulkAddOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      เพิ่มนักเรียนจากโรงเรียน
                    </button>
                  </div>

                  {pendingMembers.length > 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                      <h5 className="mb-2.5 text-xs font-bold text-amber-900">
                        คำขอเข้าร่วมที่รออนุมัติ ({pendingMembers.length})
                      </h5>
                      <div className="space-y-2">
                        {pendingMembers.map((m) => (
                          <div
                            key={m.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-white px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-slate-900">
                                {m.studentName}{" "}
                                {m.studentCode ? `(${m.studentCode})` : ""}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                @{m.studentUsername} · ขอเข้าร่วมเมื่อ{" "}
                                {formatDateTimeTh(m.joinedAt)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={reviewMemberMutation.isPending}
                                onClick={() =>
                                  reviewMemberMutation.mutate({
                                    memberId: m.id,
                                    status: "APPROVED",
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                อนุมัติ
                              </button>
                              <button
                                type="button"
                                disabled={reviewMemberMutation.isPending}
                                onClick={() =>
                                  reviewMemberMutation.mutate({
                                    memberId: m.id,
                                    status: "REJECTED",
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                ปฏิเสธ
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {membersQuery.isLoading ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      กำลังโหลดรายชื่อสมาชิก...
                    </div>
                  ) : approvedMembers.length === 0 ? (
                    <EmptyState
                      title="ยังไม่มีนักเรียนในห้องเรียนนี้"
                      description="แชร์รหัสเข้าห้อง / QR Code ให้นักเรียน หรือกดปุ่ม 'เพิ่มนักเรียนจากโรงเรียน'"
                      icon={<Users className="h-5 w-5" />}
                    />
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                        <thead className="bg-slate-50 font-semibold text-slate-600">
                          <tr>
                            <th className="px-3.5 py-2.5">รหัสนักเรียน</th>
                            <th className="px-3.5 py-2.5">ชื่อ-นามสกุล</th>
                            <th className="px-3.5 py-2.5">ชื่อผู้ใช้</th>
                            <th className="px-3.5 py-2.5">วันที่เข้าร่วม</th>
                            <th className="px-3.5 py-2.5 text-right">จัดการ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {approvedMembers.map((m) => (
                            <tr key={m.id} className="hover:bg-slate-50/70">
                              <td className="px-3.5 py-2.5 font-mono text-slate-600">
                                {m.studentCode || "-"}
                              </td>
                              <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                                {m.studentName}
                              </td>
                              <td className="px-3.5 py-2.5 font-mono text-slate-600">
                                {m.studentUsername}
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-500">
                                {formatDateTimeTh(m.joinedAt)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setChatStudentId(m.studentId);
                                      setDetailSection("chat");
                                    }}
                                    className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-teal-700 hover:bg-teal-50"
                                  >
                                    แชต
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (
                                        window.confirm(
                                          `นำ ${m.studentName} ออกจากห้องเรียน?`
                                        )
                                      ) {
                                        removeMemberMutation.mutate(m.id);
                                      }
                                    }}
                                    className="rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                                  >
                                    นำออก
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : null}

              {/* Section: Lesson Units */}
              {detailSection === "units" ? (
                <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">
                        หน่วยการเรียนรู้ (Lesson Units)
                      </h4>
                      <p className="text-xs text-slate-500">
                        จัดลำดับบทเรียนเพื่อผูกเอกสารและใบงานให้เป็นระบบ
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUnit(null);
                        setUnitForm({
                          title: "",
                          description: "",
                          sortOrder: String((unitsQuery.data?.length ?? 0) + 1),
                        });
                        setUnitModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      เพิ่มหน่วยการเรียนรู้
                    </button>
                  </div>

                  {unitsQuery.isLoading ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      กำลังโหลดหน่วยการเรียนรู้...
                    </div>
                  ) : (unitsQuery.data ?? []).length === 0 ? (
                    <EmptyState
                      title="ยังไม่มีหน่วยการเรียนรู้"
                      description="เพิ่มหน่วยการเรียนรู้ เช่น หน่วยที่ 1 พื้นฐานความรู้ เพื่อจัดกลุ่มเอกสารและใบงาน"
                      icon={<Layers className="h-5 w-5" />}
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {(unitsQuery.data ?? []).map((u) => (
                        <div
                          key={u.id}
                          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="rounded-lg bg-teal-100 px-2 py-0.5 text-[11px] font-bold text-teal-800">
                                ลำดับ {u.sortOrder}
                              </span>
                              <p className="text-sm font-semibold text-slate-900">
                                {u.title}
                              </p>
                            </div>
                            {u.description ? (
                              <p className="mt-1.5 text-xs text-slate-600">
                                {u.description}
                              </p>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUnit(u);
                                setUnitForm({
                                  title: u.title,
                                  description: u.description || "",
                                  sortOrder: String(u.sortOrder),
                                });
                                setUnitModalOpen(true);
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              แก้ไข
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `ลบหน่วยการเรียนรู้ "${u.title}"?`
                                  )
                                ) {
                                  deleteUnitMutation.mutate(u.id);
                                }
                              }}
                              className="rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              ลบ
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {/* Section: Course Materials & Access Requests */}
              {detailSection === "materials" ? (
                <div className="space-y-4">
                  <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          เอกสารประกอบการเรียน (RAG Knowledge Base)
                        </h4>
                        <p className="text-xs text-slate-500">
                          อัปโหลด PDF, TXT, DOCX หรือสไลด์ เพื่อให้พี่ LZ ใช้อ้างอิงคำตอบและกำหนดสิทธิ์การอ่าน/ดาวน์โหลดของนักเรียน
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadFile(null);
                          setUploadForm({
                            title: "",
                            unitId: "",
                            studentReadable: true,
                            studentDownloadable: true,
                          });
                          setUploadModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        อัปโหลดเอกสาร
                      </button>
                    </div>

                    {materialsQuery.isLoading ? (
                      <div className="py-8 text-center text-xs text-slate-500">
                        กำลังโหลดรายการเอกสาร...
                      </div>
                    ) : (materialsQuery.data ?? []).length === 0 ? (
                      <EmptyState
                        title="ยังไม่มีเอกสารประกอบการเรียน"
                        description="อัปโหลดไฟล์ PDF หรือข้อความบทเรียนเพื่อให้ AI Tutor ใช้เป็นแหล่งอ้างอิงหลักของห้องนี้"
                        icon={<FileText className="h-5 w-5" />}
                      />
                    ) : (
                      <div className="space-y-3">
                        {(materialsQuery.data ?? []).map((m) => {
                          const unit = m.unitId
                            ? unitMap.get(m.unitId)
                            : undefined;
                          const isExpanded = previewMaterialId === m.id;
                          return (
                            <div
                              key={m.id}
                              className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <FileText className="h-4 w-4 shrink-0 text-teal-600" />
                                    <p className="text-sm font-semibold text-slate-900">
                                      {m.title}
                                    </p>
                                    {unit ? (
                                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                                        {unit.title}
                                      </span>
                                    ) : null}
                                    {extractionMethodBadge(m.extractionMethod)}
                                  </div>
                                  <p className="mt-1 text-[11px] text-slate-500">
                                    {m.fileName} · {formatFileSize(m.fileSize)}
                                    {m.pageCount > 0
                                      ? ` · ${m.pageCount} หน้า`
                                      : ""}{" "}
                                    · อัปเดต {formatDateTimeTh(m.updatedAt)}
                                  </p>
                                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateMaterialMutation.mutate({
                                          materialId: m.id,
                                          payload: {
                                            studentReadable: !m.studentReadable,
                                          },
                                        })
                                      }
                                      className={`rounded-full px-2.5 py-0.5 font-medium ring-1 ring-inset transition ${
                                        m.studentReadable
                                          ? "bg-teal-50 text-teal-700 ring-teal-200"
                                          : "bg-slate-100 text-slate-500 ring-slate-200"
                                      }`}
                                    >
                                      {m.studentReadable
                                        ? "นักเรียนอ่านได้"
                                        : "ปิดการอ่าน"}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateMaterialMutation.mutate({
                                          materialId: m.id,
                                          payload: {
                                            studentDownloadable:
                                              !m.studentDownloadable,
                                          },
                                        })
                                      }
                                      className={`rounded-full px-2.5 py-0.5 font-medium ring-1 ring-inset transition ${
                                        m.studentDownloadable
                                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                          : "bg-slate-100 text-slate-500 ring-slate-200"
                                      }`}
                                    >
                                      {m.studentDownloadable
                                        ? "นักเรียนดาวน์โหลดได้"
                                        : "ปิดดาวน์โหลด"}
                                    </button>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewMaterialId(
                                        isExpanded ? null : m.id
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                    title="ดูข้อความที่สกัดได้"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    ตัวอย่าง
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadMaterial(m)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    ดาวน์โหลด
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMaterial(m);
                                      setEditMaterialForm({
                                        title: m.title,
                                        unitId: m.unitId
                                          ? String(m.unitId)
                                          : "",
                                        studentReadable: m.studentReadable,
                                        studentDownloadable:
                                          m.studentDownloadable,
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                    แก้ไข
                                  </button>
                                  <button
                                    type="button"
                                    disabled={replaceMaterialMutation.isPending}
                                    onClick={() => {
                                      setReplaceTargetId(m.id);
                                      replaceInputRef.current?.click();
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    <Upload className="h-3.5 w-3.5" />
                                    แทนที่ไฟล์
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      reprocessMaterialMutation.isPending
                                    }
                                    onClick={() =>
                                      reprocessMaterialMutation.mutate(m.id)
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                    title="สกัดข้อความสำหรับ AI ใหม่"
                                  >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    สกัดใหม่
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (
                                        window.confirm(
                                          `ยืนยันการลบเอกสาร "${m.title}"?`
                                        )
                                      ) {
                                        deleteMaterialMutation.mutate(m.id);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    ลบ
                                  </button>
                                </div>
                              </div>

                              {isExpanded ? (
                                <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                                  <p className="mb-1 font-semibold text-slate-500">
                                    ตัวอย่างข้อความที่สกัดเข้าคลังความรู้ AI:
                                  </p>
                                  <p className="whitespace-pre-wrap leading-relaxed">
                                    {m.extractedTextPreview ||
                                      "(ไม่มีข้อความที่สกัดได้จากไฟล์นี้)"}
                                  </p>
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Student Material Access Requests */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h4 className="text-sm font-bold text-slate-900">
                      คำขอสิทธิ์เปิดดู/ดาวน์โหลดเอกสารจากนักเรียน (
                      {materialRequestsQuery.data?.length ?? 0})
                    </h4>
                    <p className="mt-0.5 text-xs text-slate-500">
                      เมื่อนักเรียนส่งคำขอเข้าถึงเอกสารที่ปิดสิทธิ์ไว้ รายการจะแสดงที่นี่เพื่อให้ครูอนุมัติหรือปฏิเสธ
                    </p>
                    {(materialRequestsQuery.data ?? []).length === 0 ? (
                      <p className="mt-3 rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                        ยังไม่มีคำขอสิทธิ์เอกสารในห้องเรียนนี้
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2">
                        {(materialRequestsQuery.data ?? []).map((req) => (
                          <div
                            key={req.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-slate-900">
                                {req.studentName} · ขอเข้าถึง "
                                {req.materialTitle || `เอกสาร #${req.materialId}`}
                                "
                              </p>
                              {req.reason ? (
                                <p className="mt-0.5 text-slate-600">
                                  เหตุผล: {req.reason}
                                </p>
                              ) : null}
                              <p className="mt-0.5 text-[11px] text-slate-400">
                                {formatDateTimeTh(req.createdAt)}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {req.status === "PENDING" ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={reviewAccessReqMutation.isPending}
                                    onClick={() =>
                                      reviewAccessReqMutation.mutate({
                                        reqId: req.id,
                                        status: "APPROVED",
                                      })
                                    }
                                    className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                                  >
                                    อนุมัติ
                                  </button>
                                  <button
                                    type="button"
                                    disabled={reviewAccessReqMutation.isPending}
                                    onClick={() =>
                                      reviewAccessReqMutation.mutate({
                                        reqId: req.id,
                                        status: "REJECTED",
                                      })
                                    }
                                    className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                                  >
                                    ปฏิเสธ
                                  </button>
                                </>
                              ) : (
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                    req.status === "APPROVED"
                                      ? "bg-teal-50 text-teal-700"
                                      : "bg-rose-50 text-rose-700"
                                  }`}
                                >
                                  {req.status === "APPROVED"
                                    ? "อนุมัติแล้ว"
                                    : "ปฏิเสธแล้ว"}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : null}

              {/* Section: Direct Teacher-Student Classroom Chat */}
              {detailSection === "chat" ? (
                <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs md:grid-cols-12">
                  {/* Student Thread Picker */}
                  <div className="border-b border-slate-200 md:col-span-4 md:border-r md:border-b-0">
                    <div className="border-b border-slate-100 p-3">
                      <div className="relative">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          value={chatStudentSearch}
                          onChange={(e) => setChatStudentSearch(e.target.value)}
                          placeholder="ค้นหานักเรียน..."
                          className="w-full rounded-lg border border-slate-200 py-1.5 pr-2.5 pl-8 text-xs outline-none focus:border-teal-500"
                        />
                      </div>
                    </div>
                    <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100">
                      {filteredChatStudents.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-500">
                          ไม่มีนักเรียนที่อนุมัติแล้วในห้องนี้
                        </div>
                      ) : (
                        filteredChatStudents.map((m) => (
                          <button
                            key={m.studentId}
                            type="button"
                            onClick={() => setChatStudentId(m.studentId)}
                            className={`flex w-full items-center justify-between px-3.5 py-3 text-left text-xs transition ${
                              chatStudentId === m.studentId
                                ? "bg-teal-50 text-teal-900"
                                : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold">
                                {m.studentName}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {m.studentCode || `@${m.studentUsername}`}
                              </p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Conversation Area */}
                  <div className="flex h-[520px] flex-col md:col-span-8">
                    {!chatStudentId ? (
                      <div className="flex flex-1 items-center justify-center p-6 text-xs text-slate-500">
                        เลือกนักเรียนทางซ้ายเพื่อเริ่มแชตโดยตรง
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              {approvedMembers.find(
                                (m) => m.studentId === chatStudentId
                              )?.studentName || "นักเรียน"}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              แชตส่วนตัวในห้องเรียน {selectedClassroom.name}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => messagesQuery.refetch()}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
                            title="รีเฟรชข้อความ"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/60 p-4">
                          {messagesQuery.isLoading ? (
                            <p className="text-center text-xs text-slate-500">
                              กำลังโหลดข้อความ...
                            </p>
                          ) : (messagesQuery.data ?? []).length === 0 ? (
                            <p className="py-12 text-center text-xs text-slate-500">
                              ยังไม่มีข้อความในห้องสนทนานี้ ส่งข้อความแรกเพื่อทักทายนักเรียนได้เลย
                            </p>
                          ) : (
                            (messagesQuery.data ?? []).map((msg) => {
                              const isTeacherMsg =
                                msg.senderRole !== "STUDENT";
                              return (
                                <div
                                  key={msg.id}
                                  className={`flex ${
                                    isTeacherMsg
                                      ? "justify-end"
                                      : "justify-start"
                                  }`}
                                >
                                  <div
                                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs ${
                                      isTeacherMsg
                                        ? "bg-teal-600 text-white"
                                        : "border border-slate-200 bg-white text-slate-800"
                                    }`}
                                  >
                                    <p
                                      className={`mb-1 text-[10px] font-semibold ${
                                        isTeacherMsg
                                          ? "text-teal-100"
                                          : "text-slate-500"
                                      }`}
                                    >
                                      {msg.senderName} ·{" "}
                                      {formatDateTimeTh(msg.createdAt)}
                                    </p>
                                    {msg.message ? (
                                      <p className="whitespace-pre-wrap leading-relaxed">
                                        {msg.message}
                                      </p>
                                    ) : null}
                                    {msg.hasAttachment ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDownloadAttachment(msg)
                                        }
                                        className={`mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                                          isTeacherMsg
                                            ? "bg-white/15 text-white hover:bg-white/25"
                                            : "bg-slate-100 text-teal-700 hover:bg-slate-200"
                                        }`}
                                      >
                                        <Paperclip className="h-3 w-3" />
                                        {msg.attachmentName || "ดาวน์โหลดไฟล์แนบ"}
                                      </button>
                                    ) : null}
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            sendMessageMutation.mutate();
                          }}
                          className="border-t border-slate-200 bg-white p-3"
                        >
                          {chatFile ? (
                            <div className="mb-2 flex items-center justify-between rounded-lg bg-teal-50 px-3 py-1.5 text-xs text-teal-800">
                              <span className="truncate">
                                แนบไฟล์: {chatFile.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setChatFile(null);
                                  if (chatFileRef.current)
                                    chatFileRef.current.value = "";
                                }}
                                className="text-teal-700 hover:text-rose-600"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : null}
                          <div className="flex items-center gap-2">
                            <input
                              ref={chatFileRef}
                              type="file"
                              className="hidden"
                              onChange={(e) =>
                                setChatFile(e.target.files?.[0] ?? null)
                              }
                            />
                            <button
                              type="button"
                              onClick={() => chatFileRef.current?.click()}
                              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
                              title="แนบไฟล์"
                            >
                              <Paperclip className="h-4 w-4" />
                            </button>
                            <input
                              value={chatText}
                              onChange={(e) => setChatText(e.target.value)}
                              placeholder="พิมพ์ข้อความถึงนักเรียน..."
                              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
                            />
                            <button
                              type="submit"
                              disabled={
                                sendMessageMutation.isPending ||
                                (!chatText.trim() && !chatFile)
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                            >
                              <Send className="h-3.5 w-3.5" />
                              ส่ง
                            </button>
                          </div>
                        </form>
                      </>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Modal: Create / Edit Classroom */}
      <Modal
        open={classroomModalOpen}
        onClose={() => setClassroomModalOpen(false)}
        title={editingClassroom ? "แก้ไขข้อมูลห้องเรียน" : "สร้างห้องเรียนใหม่"}
        subtitle="กำหนดรายวิชา ภาคเรียน ขอบเขตเนื้อหา และแนวทางการสอนของติวเตอร์ AI ประจำห้อง"
        maxWidth="max-w-2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveClassroomMutation.mutate();
          }}
          className="space-y-4"
        >
          {/* 1-click Curriculum Preset import */}
          {(presetsQuery.data ?? []).length > 0 ? (
            <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3.5">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-teal-900">
                <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                นำเข้าจากชุดหลักสูตรกลาง (1-Click Import)
              </label>
              <select
                value={selectedPresetId}
                onChange={(e) => applyPreset(e.target.value)}
                className="w-full rounded-xl border border-teal-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
              >
                <option value="">-- เลือกชุดหลักสูตรกลางเพื่อกรอกอัตโนมัติ --</option>
                {(presetsQuery.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.subjectName} ({p.gradeLevel})
                    {p.curriculumReference ? ` — ${p.curriculumReference}` : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                ชื่อห้องเรียน *
              </label>
              <input
                required
                value={classroomForm.name}
                onChange={(e) =>
                  setClassroomForm({ ...classroomForm, name: e.target.value })
                }
                placeholder="เช่น คณิตศาสตร์ ม.4/1"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                ภาคเรียน (Academic Term)
              </label>
              <select
                value={classroomForm.termId}
                onChange={(e) =>
                  setClassroomForm({ ...classroomForm, termId: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                <option value="">ไม่ระบุภาคเรียน</option>
                {(termsQuery.data ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    เทอม {t.termNo}/{t.yearLabel} ({t.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                รายวิชา *
              </label>
              <input
                required
                value={classroomForm.subject}
                onChange={(e) =>
                  setClassroomForm({
                    ...classroomForm,
                    subject: e.target.value,
                  })
                }
                placeholder="เช่น วิทยาศาสตร์, คณิตศาสตร์"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                ระดับชั้น *
              </label>
              <input
                required
                value={classroomForm.gradeLevel}
                onChange={(e) =>
                  setClassroomForm({
                    ...classroomForm,
                    gradeLevel: e.target.value,
                  })
                }
                placeholder="เช่น ม.4"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                AI Persona ประจำห้อง
              </label>
              <select
                value={classroomForm.personaId}
                onChange={(e) =>
                  setClassroomForm({
                    ...classroomForm,
                    personaId: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                <option value="">ค่าเริ่มต้น (พี่ LZ มาตรฐาน)</option>
                {(personasQuery.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.avatarEmoji || "🦉"} {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end gap-4 pb-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={classroomForm.requireApproval}
                  onChange={(e) =>
                    setClassroomForm({
                      ...classroomForm,
                      requireApproval: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-teal-600"
                />
                ต้องอนุมัติก่อนเข้าห้อง
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={classroomForm.locked}
                  onChange={(e) =>
                    setClassroomForm({
                      ...classroomForm,
                      locked: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-teal-600"
                />
                ล็อกห้องเรียน
              </label>
            </div>
          </div>

          <hr className="border-slate-100" />
          <p className="text-xs font-bold text-slate-700">
            การตั้งค่าแนวทางการสอนของ AI (Pedagogy Settings)
          </p>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              ขอบเขตเนื้อหา (Lesson Scope)
            </label>
            <textarea
              rows={2}
              value={classroomForm.lessonScope}
              onChange={(e) =>
                setClassroomForm({
                  ...classroomForm,
                  lessonScope: e.target.value,
                })
              }
              placeholder="ระบุหัวข้อที่ครอบคลุมในรายวิชานี้..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              จุดประสงค์การเรียนรู้ (Learning Objectives)
            </label>
            <textarea
              rows={2}
              value={classroomForm.learningObjectives}
              onChange={(e) =>
                setClassroomForm({
                  ...classroomForm,
                  learningObjectives: e.target.value,
                })
              }
              placeholder="นักเรียนสามารถอธิบาย วิเคราะห์ และแก้โจทย์..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              ปัญหาตั้งต้น / โจทย์หลัก (Central Problem)
            </label>
            <textarea
              rows={2}
              value={classroomForm.centralProblem}
              onChange={(e) =>
                setClassroomForm({
                  ...classroomForm,
                  centralProblem: e.target.value,
                })
              }
              placeholder="คำถามกระตุ้นการคิดหลักประจำห้องเรียน..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                รูปแบบการสอน (Teaching Style)
              </label>
              <input
                value={classroomForm.teachingStyle}
                onChange={(e) =>
                  setClassroomForm({
                    ...classroomForm,
                    teachingStyle: e.target.value,
                  })
                }
                placeholder="เช่น Socratic, เน้นยกตัวอย่างในชีวิตจริง"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                ระดับการใบ้คำตอบ (Hint Level)
              </label>
              <select
                value={classroomForm.hintLevel}
                onChange={(e) =>
                  setClassroomForm({
                    ...classroomForm,
                    hintLevel: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
              >
                <option value="น้อย (ตั้งคำถามนำเท่านั้น ไม่เฉลย)">
                  น้อย (ตั้งคำถามนำเท่านั้น ไม่เฉลย)
                </option>
                <option value="ปานกลาง (ชี้แนะแนวทางโดยไม่เฉลยตรงๆ)">
                  ปานกลาง (ชี้แนะแนวทางโดยไม่เฉลยตรงๆ)
                </option>
                <option value="มาก (อธิบายตัวอย่างเทียบเคียงทีละขั้น)">
                  มาก (อธิบายตัวอย่างเทียบเคียงทีละขั้น)
                </option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              กติกาห้องเรียนและข้อจำกัด AI (Classroom Rules)
            </label>
            <textarea
              rows={2}
              value={classroomForm.classroomRules}
              onChange={(e) =>
                setClassroomForm({
                  ...classroomForm,
                  classroomRules: e.target.value,
                })
              }
              placeholder="เช่น ห้ามเฉลยคำตอบการบ้านโดยตรง ให้ถามเช็กความเข้าใจก่อนเสมอ"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setClassroomModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saveClassroomMutation.isPending}
              className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {saveClassroomMutation.isPending
                ? "กำลังบันทึก..."
                : editingClassroom
                  ? "บันทึกการแก้ไข"
                  : "สร้างห้องเรียน"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable QR Join Sheet (visible only when printing while QR modal is open) */}
      {qrClassroom && qrDataUrl ? (
        <div className="hidden print-only print-sheet p-8 text-center">
          <h2 className="text-2xl font-bold text-slate-900">
            เข้าห้องเรียน LearnZy V2
          </h2>
          <p className="mt-1 text-base text-slate-700">
            {qrClassroom.name} ({qrClassroom.subject} · {qrClassroom.gradeLevel})
          </p>
          <div className="my-6 flex justify-center">
            <img
              src={qrDataUrl}
              alt={`QR ${qrClassroom.joinCode}`}
              className="h-64 w-64 rounded-2xl border border-slate-300 p-2"
            />
          </div>
          <p className="text-sm text-slate-600">รหัสเข้าห้องเรียน 6 หลัก</p>
          <p className="mt-1 font-mono text-4xl font-extrabold tracking-[0.25em] text-slate-900">
            {qrClassroom.joinCode}
          </p>
        </div>
      ) : null}

      {/* Modal: Join Code & QR */}
      <Modal
        open={Boolean(qrClassroom)}
        onClose={() => setQrClassroom(null)}
        title={`รหัสเข้าห้องเรียน: ${qrClassroom?.name ?? ""}`}
        subtitle="ให้นักเรียนสแกน QR Code หรือนำรหัส 6 หลักไปกรอกในหน้านักเรียน"
        maxWidth="max-w-md"
      >
        {qrClassroom ? (
          <div className="flex flex-col items-center space-y-4 text-center">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR ${qrClassroom.joinCode}`}
                  className="h-56 w-56"
                />
              ) : (
                <div className="flex h-56 w-56 items-center justify-center text-xs text-slate-400">
                  กำลังสร้าง QR Code...
                </div>
              )}
            </div>
            <div className="w-full rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">รหัสเข้าห้องเรียน 6 หลัก</p>
              <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.25em] text-teal-700">
                {qrClassroom.joinCode}
              </p>
            </div>
            <div className="flex w-full flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyJoinCode(qrClassroom.joinCode)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copiedCode ? (
                  <Check className="h-3.5 w-3.5 text-teal-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                คัดลอกรหัส
              </button>
              <button
                type="button"
                onClick={() => handleCopyJoinLink(qrClassroom.joinCode)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                คัดลอกลิงก์
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
              >
                <Printer className="h-3.5 w-3.5" />
                พิมพ์
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Modal: AI Personas Manager */}
      <Modal
        open={personaModalOpen}
        onClose={() => setPersonaModalOpen(false)}
        title="จัดการบุคลิกติวเตอร์ AI (AI Personas)"
        subtitle="สร้างหรือปรับแต่งน้ำเสียงและคำสั่งพื้นฐานของพี่ LZ เพื่อนำไปผูกกับแต่ละห้องเรียน"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              savePersonaMutation.mutate();
            }}
            className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-800">
                {editingPersona
                  ? `แก้ไข Persona: ${editingPersona.name}`
                  : "เพิ่ม AI Persona ใหม่"}
              </h4>
              {editingPersona ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPersona(null);
                    setPersonaForm(EMPTY_PERSONA_FORM);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  ยกเลิกการแก้ไข
                </button>
              ) : null}
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="block text-[11px] font-semibold text-slate-700">
                  เลือกรูปตัวละคร AI Tutor (8-Persona Avatar)
                </label>
                {personaForm.avatarKey ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPersonaForm({ ...personaForm, avatarKey: "" })
                    }
                    className="text-[11px] font-medium text-slate-500 hover:text-rose-600"
                  >
                    ล้างรูปตัวละคร
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PERSONA_PRESETS.map((preset) => {
                  const selected =
                    personaForm.avatarKey.trim().toLowerCase() === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() =>
                        setPersonaForm({
                          ...personaForm,
                          avatarKey: preset.key,
                        })
                      }
                      className={`flex flex-col items-center rounded-xl border p-2.5 text-center transition ${
                        selected
                          ? "border-teal-500 bg-teal-50/80 shadow-2xs ring-1 ring-teal-500/30"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={preset.asset}
                        alt={preset.label}
                        className="h-11 w-11 rounded-full bg-white object-contain p-0.5 ring-1 ring-slate-200"
                      />
                      <span className="mt-1.5 text-[11px] font-bold text-slate-900">
                        {preset.label}
                      </span>
                      <span className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-500">
                        {preset.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  อิโมจิสำรอง
                </label>
                <input
                  value={personaForm.avatarEmoji}
                  onChange={(e) =>
                    setPersonaForm({
                      ...personaForm,
                      avatarEmoji: e.target.value,
                    })
                  }
                  placeholder="🦉"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-center text-sm outline-none focus:border-teal-500"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  ชื่อ Persona *
                </label>
                <input
                  required
                  value={personaForm.name}
                  onChange={(e) =>
                    setPersonaForm({ ...personaForm, name: e.target.value })
                  }
                  placeholder="เช่น พี่ LZ สายวิทย์ช่างสงสัย"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                สไตล์การสื่อสาร (Persona Style)
              </label>
              <input
                value={personaForm.personaStyle}
                onChange={(e) =>
                  setPersonaForm({
                    ...personaForm,
                    personaStyle: e.target.value,
                  })
                }
                placeholder="เช่น เป็นกันเอง ให้กำลังใจ ใช้ภาษาเข้าใจง่าย"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">
                คำสั่งเพิ่มเติม (System Instruction)
              </label>
              <textarea
                rows={2}
                value={personaForm.systemInstruction}
                onChange={(e) =>
                  setPersonaForm({
                    ...personaForm,
                    systemInstruction: e.target.value,
                  })
                }
                placeholder="ระบุข้อกำหนดการตอบของ AI เช่น ยกตัวอย่างเชื่อมโยงกับการทดลอง..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-500"
              />
            </div>
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={personaForm.isDefault}
                  onChange={(e) =>
                    setPersonaForm({
                      ...personaForm,
                      isDefault: e.target.checked,
                    })
                  }
                />
                ตั้งเป็นค่าเริ่มต้น
              </label>
              <button
                type="submit"
                disabled={savePersonaMutation.isPending}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {savePersonaMutation.isPending
                  ? "กำลังบันทึก..."
                  : editingPersona
                    ? "อัปเดต Persona"
                    : "สร้าง Persona"}
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {(personasQuery.data ?? []).length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                ยังไม่มี AI Persona ที่สร้างไว้
              </p>
            ) : (
              (personasQuery.data ?? []).map((p) => {
                const avatarAsset = getPersonaAsset(p.avatarKey);
                const preset = getPersonaPreset(p.avatarKey);
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      {avatarAsset ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={avatarAsset}
                          alt={p.name}
                          className="h-11 w-11 shrink-0 rounded-full border border-slate-200 bg-white object-contain p-0.5"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-lg">
                          {p.avatarEmoji || "🦉"}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-bold text-slate-900">{p.name}</p>
                          {preset ? (
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                              {preset.label}
                            </span>
                          ) : null}
                          {p.isDefault ? (
                            <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
                              ค่าเริ่มต้น
                            </span>
                          ) : null}
                        </div>
                        {p.personaStyle ? (
                          <p className="mt-1 text-slate-600">
                            สไตล์: {p.personaStyle}
                          </p>
                        ) : null}
                        {p.systemInstruction ? (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {p.systemInstruction}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPersona(p);
                          setPersonaForm({
                            name: p.name,
                            avatarEmoji: p.avatarEmoji || "🦉",
                            avatarKey: p.avatarKey || "",
                            personaStyle: p.personaStyle || "",
                            systemInstruction: p.systemInstruction || "",
                            isDefault: p.isDefault,
                          });
                        }}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        แก้ไข
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`ลบ AI Persona "${p.name}"?`)) {
                            deletePersonaMutation.mutate(p.id);
                          }
                        }}
                        className="rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
                      >
                        ลบ
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      {/* Modal: Bulk Add Students */}
      <Modal
        open={bulkAddOpen}
        onClose={() => setBulkAddOpen(false)}
        title="เพิ่มนักเรียนจากรายชื่อโรงเรียน"
        subtitle={`เลือกนักเรียนที่ต้องการเพิ่มเข้าห้อง "${selectedClassroom?.name ?? ""}"`}
        maxWidth="max-w-xl"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="ค้นหาชื่อ รหัสนักเรียน หรือระดับชั้น..."
                className="w-full rounded-xl border border-slate-200 py-2 pr-3 pl-8 text-xs outline-none focus:border-teal-500"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const selectable = filteredSchoolStudents
                  .filter((s) => !approvedMemberIdSet.has(s.id))
                  .map((s) => s.id);
                setSelectedStudentIds(selectable);
              }}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              เลือกทั้งหมดที่แสดง
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
            {schoolStudentsQuery.isLoading ? (
              <div className="p-6 text-center text-xs text-slate-500">
                กำลังโหลดรายชื่อนักเรียนในโรงเรียน...
              </div>
            ) : filteredSchoolStudents.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                ไม่พบรายชื่อนักเรียนที่ตรงกับคำค้นหา
              </div>
            ) : (
              filteredSchoolStudents.map((s) => {
                const alreadyIn = approvedMemberIdSet.has(s.id);
                const checked = selectedStudentIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs ${
                      alreadyIn ? "bg-slate-50 opacity-60" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        disabled={alreadyIn}
                        checked={alreadyIn || checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedStudentIds((prev) => [...prev, s.id]);
                          } else {
                            setSelectedStudentIds((prev) =>
                              prev.filter((id) => id !== s.id)
                            );
                          }
                        }}
                      />
                      <div>
                        <p className="font-semibold text-slate-900">
                          {s.displayName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          @{s.username}
                          {s.studentCode ? ` · รหัส ${s.studentCode}` : ""}
                          {s.gradeLevel ? ` · ${s.gradeLevel}` : ""}
                        </p>
                      </div>
                    </div>
                    {alreadyIn ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
                        <UserCheck className="h-3 w-3" />
                        อยู่ในห้องแล้ว
                      </span>
                    ) : null}
                  </label>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            <p className="text-xs text-slate-500">
              เลือกแล้ว {selectedStudentIds.length} คน
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBulkAddOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={
                  selectedStudentIds.length === 0 ||
                  bulkAddMembersMutation.isPending
                }
                onClick={() => bulkAddMembersMutation.mutate()}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {bulkAddMembersMutation.isPending
                  ? "กำลังเพิ่ม..."
                  : `เพิ่ม ${selectedStudentIds.length} คนเข้าห้อง`}
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal: Unit Create / Edit */}
      <Modal
        open={unitModalOpen}
        onClose={() => setUnitModalOpen(false)}
        title={
          editingUnit ? "แก้ไขหน่วยการเรียนรู้" : "เพิ่มหน่วยการเรียนรู้ใหม่"
        }
        maxWidth="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveUnitMutation.mutate();
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              ชื่อหน่วยการเรียนรู้ *
            </label>
            <input
              required
              value={unitForm.title}
              onChange={(e) =>
                setUnitForm({ ...unitForm, title: e.target.value })
              }
              placeholder="เช่น หน่วยที่ 1 เซตและตรรกศาสตร์"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              ลำดับการแสดงผล
            </label>
            <input
              type="number"
              min={0}
              value={unitForm.sortOrder}
              onChange={(e) =>
                setUnitForm({ ...unitForm, sortOrder: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              คำอธิบายหน่วยเรียน
            </label>
            <textarea
              rows={3}
              value={unitForm.description}
              onChange={(e) =>
                setUnitForm({ ...unitForm, description: e.target.value })
              }
              placeholder="สรุปหัวข้อย่อยในหน่วยนี้..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUnitModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saveUnitMutation.isPending}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {saveUnitMutation.isPending ? "กำลังบันทึก..." : "บันทึก"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Upload Material */}
      <Modal
        open={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        title="อัปโหลดเอกสารประกอบการเรียน"
        subtitle="รองรับ PDF, TXT, MD, DOCX ระบบจะสกัดข้อความอัตโนมัติเพื่อให้พี่ LZ ใช้อ้างอิง"
        maxWidth="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            uploadMaterialMutation.mutate();
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              เลือกไฟล์ *
            </label>
            <input
              type="file"
              required
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setUploadFile(file);
                if (file && !uploadForm.title.trim()) {
                  setUploadForm((prev) => ({
                    ...prev,
                    title: file.name.replace(/\.[^.]+$/, ""),
                  }));
                }
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-teal-700"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              ชื่อเอกสาร
            </label>
            <input
              value={uploadForm.title}
              onChange={(e) =>
                setUploadForm({ ...uploadForm, title: e.target.value })
              }
              placeholder="เช่น สไลด์บทที่ 1 พื้นฐานพลังงาน"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              ผูกกับหน่วยการเรียนรู้
            </label>
            <select
              value={uploadForm.unitId}
              onChange={(e) =>
                setUploadForm({ ...uploadForm, unitId: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            >
              <option value="">ไม่ผูกกับหน่วยใด</option>
              {(unitsQuery.data ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={uploadForm.studentReadable}
                onChange={(e) =>
                  setUploadForm({
                    ...uploadForm,
                    studentReadable: e.target.checked,
                  })
                }
              />
              อนุญาตให้นักเรียนเปิดอ่าน
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={uploadForm.studentDownloadable}
                onChange={(e) =>
                  setUploadForm({
                    ...uploadForm,
                    studentDownloadable: e.target.checked,
                  })
                }
              />
              อนุญาตให้นักเรียนดาวน์โหลด
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUploadModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={!uploadFile || uploadMaterialMutation.isPending}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {uploadMaterialMutation.isPending
                ? "กำลังอัปโหลด..."
                : "อัปโหลดเอกสาร"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Edit Material Metadata */}
      <Modal
        open={Boolean(editingMaterial)}
        onClose={() => setEditingMaterial(null)}
        title="แก้ไขข้อมูลและสิทธิ์เอกสาร"
        maxWidth="max-w-md"
      >
        {editingMaterial ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMaterialMutation.mutate({
                materialId: editingMaterial.id,
                payload: {
                  title: editMaterialForm.title.trim(),
                  unitId: editMaterialForm.unitId
                    ? Number(editMaterialForm.unitId)
                    : null,
                  clearUnit: !editMaterialForm.unitId,
                  studentReadable: editMaterialForm.studentReadable,
                  studentDownloadable: editMaterialForm.studentDownloadable,
                },
              });
            }}
            className="space-y-3.5"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                ชื่อเอกสาร *
              </label>
              <input
                required
                value={editMaterialForm.title}
                onChange={(e) =>
                  setEditMaterialForm({
                    ...editMaterialForm,
                    title: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                หน่วยการเรียนรู้
              </label>
              <select
                value={editMaterialForm.unitId}
                onChange={(e) =>
                  setEditMaterialForm({
                    ...editMaterialForm,
                    unitId: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                <option value="">ไม่ผูกกับหน่วยใด</option>
                {(unitsQuery.data ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={editMaterialForm.studentReadable}
                  onChange={(e) =>
                    setEditMaterialForm({
                      ...editMaterialForm,
                      studentReadable: e.target.checked,
                    })
                  }
                />
                นักเรียนเปิดอ่านได้
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={editMaterialForm.studentDownloadable}
                  onChange={(e) =>
                    setEditMaterialForm({
                      ...editMaterialForm,
                      studentDownloadable: e.target.checked,
                    })
                  }
                />
                นักเรียนดาวน์โหลดได้
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMaterial(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={updateMaterialMutation.isPending}
                className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                บันทึก
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
