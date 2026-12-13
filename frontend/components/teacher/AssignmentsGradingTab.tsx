"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Maximize2,
  Paperclip,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  authDownload,
  authFetch,
  authFetchBlob,
  formatDateTimeTh,
} from "@/lib/api";
import type {
  AssignmentRequest,
  AssignmentView,
  ClassroomView,
  SubmissionStatus,
  SubmissionView,
  TutorTranscriptMessage,
  UnitView,
} from "@/lib/learning-types";
import {
  ChatImageLightbox,
  type LightboxImage,
} from "@/components/ChatImageLightbox";
import { useToast } from "@/components/Providers";
import { EmptyState, Modal } from "@/components/ui";

function isImageAttachment(
  fileName?: string | null,
  contentType?: string | null
): boolean {
  if (contentType && contentType.toLowerCase().startsWith("image/")) {
    return true;
  }
  if (!fileName) return false;
  return /\.(png|jpe?g|webp)$/i.test(fileName.trim());
}

function submissionStatusBadge(status: SubmissionStatus) {
  switch (status) {
    case "GRADED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700 ring-1 ring-inset ring-teal-200">
          <CheckCircle2 className="h-3 w-3" />
          ตรวจแล้ว (GRADED)
        </span>
      );
    case "SUBMITTED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200">
          <Clock className="h-3 w-3" />
          ส่งแล้ว (SUBMITTED)
        </span>
      );
    case "LATE":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
          <AlertTriangle className="h-3 w-3" />
          ส่งช้า (LATE)
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
          ยังไม่ส่ง (NOT_SUBMITTED)
        </span>
      );
  }
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AssignmentsGradingTab() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [selectedClassroomId, setSelectedClassroomId] = useState<number | null>(
    null
  );
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<
    number | null
  >(null);
  const [statusFilter, setStatusFilter] = useState<SubmissionStatus | "ALL">(
    "ALL"
  );

  // Assignment create/edit modal
  const [assignmentModalOpen, setAssignmentModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] =
    useState<AssignmentView | null>(null);
  const [assignmentForm, setAssignmentForm] = useState({
    title: "",
    unitId: "",
    instructions: "",
    maxScore: "100",
    dueAt: "",
    allowAiHint: true,
  });

  // 2-Column Grading Modal
  const [gradingSubmission, setGradingSubmission] =
    useState<SubmissionView | null>(null);
  const [gradeScore, setGradeScore] = useState("");
  const [gradeFeedback, setGradeFeedback] = useState("");
  const [exportingCsv, setExportingCsv] = useState(false);

  // Inline attachment preview in Grading Modal
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<string>("");
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Fullscreen image lightbox state
  const [lightboxState, setLightboxState] = useState<{
    image: LightboxImage;
    submissionId: number;
    ownsObjectUrl: boolean;
  } | null>(null);
  const [loadingLightboxId, setLoadingLightboxId] = useState<number | null>(
    null
  );

  const classroomsQuery = useQuery({
    queryKey: ["learning", "classrooms"],
    queryFn: () => authFetch<ClassroomView[]>("/learning/classrooms"),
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

  const unitsQuery = useQuery({
    queryKey: ["learning", "classrooms", selectedClassroomId, "units"],
    queryFn: () =>
      authFetch<UnitView[]>(
        `/learning/classrooms/${selectedClassroomId}/units`
      ),
    enabled: selectedClassroomId != null,
  });

  const assignmentsQuery = useQuery({
    queryKey: ["learning", "classrooms", selectedClassroomId, "assignments"],
    queryFn: () =>
      authFetch<AssignmentView[]>(
        `/learning/classrooms/${selectedClassroomId}/assignments`
      ),
    enabled: selectedClassroomId != null,
  });

  const assignments = assignmentsQuery.data ?? [];

  useEffect(() => {
    if (assignments.length === 0) {
      setSelectedAssignmentId(null);
      return;
    }
    if (
      selectedAssignmentId == null ||
      !assignments.some((a) => a.id === selectedAssignmentId)
    ) {
      setSelectedAssignmentId(assignments[0].id);
    }
  }, [assignments, selectedAssignmentId]);

  const selectedAssignment = useMemo(
    () => assignments.find((a) => a.id === selectedAssignmentId) ?? null,
    [assignments, selectedAssignmentId]
  );

  const submissionsQuery = useQuery({
    queryKey: ["learning", "assignments", selectedAssignmentId, "submissions"],
    queryFn: () =>
      authFetch<SubmissionView[]>(
        `/learning/assignments/${selectedAssignmentId}/submissions`
      ),
    enabled: selectedAssignmentId != null,
  });

  const tutorMessagesQuery = useQuery({
    queryKey: [
      "tutor",
      "analytics",
      "classroom",
      gradingSubmission?.classroomId,
      "student",
      gradingSubmission?.studentId,
      "messages",
    ],
    queryFn: async () => {
      if (!gradingSubmission) return [] as TutorTranscriptMessage[];
      return authFetch<TutorTranscriptMessage[]>(
        `/tutor/analytics/classroom/${gradingSubmission.classroomId}/student/${gradingSubmission.studentId}/messages`
      );
    },
    enabled: Boolean(gradingSubmission),
  });

  // Clean up object URL when modal closes or submission changes
  useEffect(() => {
    return () => {
      if (previewUrl) {
        window.URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (lightboxState?.ownsObjectUrl) {
        window.URL.revokeObjectURL(lightboxState.image.src);
      }
    };
  }, [lightboxState]);

  const closeLightbox = () => {
    if (lightboxState?.ownsObjectUrl) {
      window.URL.revokeObjectURL(lightboxState.image.src);
    }
    setLightboxState(null);
  };

  const openImageLightbox = async (
    sub: SubmissionView,
    existingUrl?: string | null
  ) => {
    if (!sub.id) return;
    if (existingUrl) {
      if (lightboxState?.ownsObjectUrl) {
        window.URL.revokeObjectURL(lightboxState.image.src);
      }
      setLightboxState({
        image: {
          src: existingUrl,
          name: sub.fileName || "รูปภาพที่ส่ง",
        },
        submissionId: sub.id,
        ownsObjectUrl: false,
      });
      return;
    }
    setLoadingLightboxId(sub.id);
    try {
      const { blob } = await authFetchBlob(
        `/learning/submissions/${sub.id}/file?inline=true`
      );
      const url = window.URL.createObjectURL(blob);
      if (lightboxState?.ownsObjectUrl) {
        window.URL.revokeObjectURL(lightboxState.image.src);
      }
      setLightboxState({
        image: {
          src: url,
          name: sub.fileName || "รูปภาพที่ส่ง",
        },
        submissionId: sub.id,
        ownsObjectUrl: true,
      });
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถเปิดรูปภาพได้",
        "error"
      );
    } finally {
      setLoadingLightboxId(null);
    }
  };

  const handleLightboxDownload = async (image: LightboxImage) => {
    if (!lightboxState) return;
    try {
      await authDownload(
        `/learning/submissions/${lightboxState.submissionId}/file`,
        image.name || "submission-image"
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ดาวน์โหลดรูปภาพไม่สำเร็จ",
        "error"
      );
    }
  };

  const openGradingModal = (sub: SubmissionView) => {
    closeLightbox();
    if (previewUrl) {
      window.URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setPreviewType("");
    }
    setGradingSubmission(sub);
    setGradeScore(sub.score != null ? String(sub.score) : "");
    setGradeFeedback(sub.teacherFeedback || sub.aiDraftFeedback || "");
  };

  const closeGradingModal = () => {
    closeLightbox();
    if (previewUrl) {
      window.URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setPreviewType("");
    }
    setGradingSubmission(null);
  };

  const loadSubmissionPreview = async (subId: number) => {
    setLoadingPreview(true);
    try {
      if (previewUrl) window.URL.revokeObjectURL(previewUrl);
      const { blob, contentType } = await authFetchBlob(
        `/learning/submissions/${subId}/file?inline=true`
      );
      const url = window.URL.createObjectURL(blob);
      setPreviewUrl(url);
      setPreviewType(contentType);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถเปิดตัวอย่างไฟล์ได้",
        "error"
      );
    } finally {
      setLoadingPreview(false);
    }
  };

  // ---- Mutations ----
  const saveAssignmentMutation = useMutation({
    mutationFn: async () => {
      const dueIso = assignmentForm.dueAt
        ? new Date(assignmentForm.dueAt).toISOString()
        : null;
      const payload: AssignmentRequest = {
        title: assignmentForm.title.trim(),
        instructions: assignmentForm.instructions.trim() || null,
        maxScore: Number(assignmentForm.maxScore) || 100,
        dueAt: dueIso,
        allowAiHint: assignmentForm.allowAiHint,
        unitId: assignmentForm.unitId ? Number(assignmentForm.unitId) : null,
        clearUnit: editingAssignment ? !assignmentForm.unitId : undefined,
      };
      if (editingAssignment) {
        return authFetch<AssignmentView>(
          `/learning/assignments/${editingAssignment.id}`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );
      }
      return authFetch<AssignmentView>(
        `/learning/classrooms/${selectedClassroomId}/assignments`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      );
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "assignments"],
      });
      queryClient.invalidateQueries({ queryKey: ["learning", "classrooms"] });
      setSelectedAssignmentId(saved.id);
      setAssignmentModalOpen(false);
      setEditingAssignment(null);
      pushToast(
        editingAssignment
          ? "อัปเดตใบงานเรียบร้อยแล้ว"
          : "สร้างใบงานใหม่เรียบร้อยแล้ว",
        "success"
      );
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกใบงานได้",
        "error"
      );
    },
  });

  const deleteAssignmentMutation = useMutation({
    mutationFn: (id: number) =>
      authFetch(`/learning/assignments/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["learning", "classrooms", selectedClassroomId, "assignments"],
      });
      queryClient.invalidateQueries({ queryKey: ["learning", "classrooms"] });
      pushToast("ลบใบงานเรียบร้อยแล้ว", "info");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถลบใบงานได้",
        "error"
      );
    },
  });

  const tutorMessages = tutorMessagesQuery.data ?? [];
  const maxStudentRiskScore = useMemo(() => {
    return tutorMessages.reduce((acc, m) => Math.max(acc, m.riskScore || 0), 0);
  }, [tutorMessages]);

  const highRiskMessages = useMemo(
    () =>
      tutorMessages.filter(
        (m) =>
          m.riskScore >= 50 ||
          m.riskLevel === "HIGH" ||
          (m.riskReasons && m.riskReasons.length > 0)
      ),
    [tutorMessages]
  );

  const aiDraftMutation = useMutation({
    mutationFn: (submissionId: number) =>
      authFetch<SubmissionView>(
        `/learning/submissions/${submissionId}/ai-draft-feedback`,
        {
          method: "POST",
          body: JSON.stringify({
            linkedRiskScore:
              maxStudentRiskScore > 0 ? maxStudentRiskScore : null,
          }),
        }
      ),
    onSuccess: (updated) => {
      setGradingSubmission(updated);
      if (updated.aiDraftFeedback) {
        setGradeFeedback(updated.aiDraftFeedback);
      }
      queryClient.invalidateQueries({
        queryKey: [
          "learning",
          "assignments",
          selectedAssignmentId,
          "submissions",
        ],
      });
      pushToast("AI ร่างข้อเสนอแนะเรียบร้อยแล้ว สามารถปรับแก้ก่อนบันทึกได้", "success");
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถให้ AI ร่างข้อเสนอแนะได้",
        "error"
      );
    },
  });

  const gradeMutation = useMutation({
    mutationFn: async () => {
      if (!gradingSubmission?.id) {
        throw new Error("นักเรียนยังไม่ได้ส่งงาน");
      }
      const numericScore = Number(gradeScore);
      if (Number.isNaN(numericScore)) {
        throw new Error("กรุณากรอกคะแนนเป็นตัวเลข");
      }
      return authFetch<SubmissionView>(
        `/learning/submissions/${gradingSubmission.id}/grade`,
        {
          method: "PUT",
          body: JSON.stringify({
            score: numericScore,
            teacherFeedback: gradeFeedback.trim(),
          }),
        }
      );
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({
        queryKey: [
          "learning",
          "assignments",
          selectedAssignmentId,
          "submissions",
        ],
      });
      setGradingSubmission(updated);
      pushToast(
        `บันทึกคะแนน ${updated.score} / ${updated.maxScore ?? selectedAssignment?.maxScore ?? 100} เรียบร้อยแล้ว`,
        "success"
      );
      closeGradingModal();
    },
    onError: (err) => {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกคะแนนได้",
        "error"
      );
    },
  });

  const handleExportCsv = async () => {
    if (!selectedClassroomId) return;
    setExportingCsv(true);
    try {
      await authDownload(
        `/learning/classrooms/${selectedClassroomId}/grades/export`,
        `grades-classroom-${selectedClassroomId}.csv`
      );
      pushToast("ส่งออกไฟล์คะแนน CSV เรียบร้อยแล้ว", "success");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ส่งออกไฟล์ CSV ไม่สำเร็จ",
        "error"
      );
    } finally {
      setExportingCsv(false);
    }
  };

  const submissions = submissionsQuery.data ?? [];
  const statusCounts = useMemo(() => {
    const counts = {
      ALL: submissions.length,
      GRADED: 0,
      SUBMITTED: 0,
      LATE: 0,
      NOT_SUBMITTED: 0,
    };
    for (const s of submissions) {
      counts[s.status] = (counts[s.status] || 0) + 1;
    }
    return counts;
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    if (statusFilter === "ALL") return submissions;
    return submissions.filter((s) => s.status === statusFilter);
  }, [submissions, statusFilter]);

  const unitMap = useMemo(() => {
    const map = new Map<number, UnitView>();
    for (const u of unitsQuery.data ?? []) map.set(u.id, u);
    return map;
  }, [unitsQuery.data]);

  return (
    <div className="space-y-5">
      {/* Top Bar: Classroom selector + Export CSV + Create Assignment */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              เลือกห้องเรียน
            </label>
            <select
              value={selectedClassroomId ?? ""}
              onChange={(e) =>
                setSelectedClassroomId(
                  e.target.value ? Number(e.target.value) : null
                )
              }
              className="min-w-[240px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-teal-500"
            >
              {classrooms.length === 0 ? (
                <option value="">ยังไม่มีห้องเรียน</option>
              ) : (
                classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.subject} · {c.gradeLevel})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!selectedClassroomId || exportingCsv}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            {exportingCsv ? "กำลังส่งออก..." : "ส่งออกคะแนน CSV"}
          </button>
          <button
            type="button"
            disabled={!selectedClassroomId}
            onClick={() => {
              setEditingAssignment(null);
              setAssignmentForm({
                title: "",
                unitId: "",
                instructions: "",
                maxScore: "100",
                dueAt: "",
                allowAiHint: true,
              });
              setAssignmentModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            สร้างใบงานใหม่
          </button>
        </div>
      </div>

      {!selectedClassroomId ? (
        <EmptyState
          title="ยังไม่มีห้องเรียน"
          description="กรุณาสร้างห้องเรียนในแท็บ 'ห้องเรียนและหน่วยเรียน' ก่อนมอบหมายงาน"
          icon={<ClipboardCheck className="h-5 w-5" />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Assignment List */}
          <div className="space-y-2.5 lg:col-span-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              รายการใบงาน ({assignments.length})
            </h3>
            {assignmentsQuery.isLoading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                กำลังโหลดรายการใบงาน...
              </div>
            ) : assignments.length === 0 ? (
              <EmptyState
                title="ยังไม่มีใบงานในห้องนี้"
                description="กดปุ่ม 'สร้างใบงานใหม่' เพื่อมอบหมายแบบฝึกหัดและกำหนดคะแนนเต็ม"
                icon={<FileText className="h-5 w-5" />}
              />
            ) : (
              assignments.map((a) => {
                const active = a.id === selectedAssignmentId;
                const unit = a.unitId ? unitMap.get(a.unitId) : undefined;
                return (
                  <div
                    key={a.id}
                    onClick={() => setSelectedAssignmentId(a.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        setSelectedAssignmentId(a.id);
                      }
                    }}
                    className={`cursor-pointer rounded-2xl border p-4 transition ${
                      active
                        ? "border-teal-500 bg-teal-50/40 shadow-xs ring-1 ring-teal-500/20"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          {a.title}
                        </p>
                        {unit ? (
                          <span className="mt-1 inline-block rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                            {unit.title}
                          </span>
                        ) : null}
                      </div>
                      <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        {a.maxScore} คะแนน
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3.5 w-3.5" />
                        {a.dueAt
                          ? `กำหนดส่ง ${formatDateTimeTh(a.dueAt)}`
                          : "ไม่จำกัดวันส่ง"}
                      </span>
                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAssignment(a);
                            setAssignmentForm({
                              title: a.title,
                              unitId: a.unitId ? String(a.unitId) : "",
                              instructions: a.instructions || "",
                              maxScore: String(a.maxScore),
                              dueAt: toDatetimeLocalValue(a.dueAt),
                              allowAiHint: a.allowAiHint,
                            });
                            setAssignmentModalOpen(true);
                          }}
                          className="rounded-lg p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                          title="แก้ไขใบงาน"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `ยืนยันการลบใบงาน "${a.title}" พร้อมข้อมูลการส่งงานทั้งหมด?`
                              )
                            ) {
                              deleteAssignmentMutation.mutate(a.id);
                            }
                          }}
                          className="rounded-lg p-1 text-rose-500 hover:bg-rose-100"
                          title="ลบใบงาน"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right: Submission Tracker */}
          <div className="lg:col-span-8">
            {!selectedAssignment ? (
              <EmptyState
                title="เลือกใบงานเพื่อดูสถานะการส่งและตรวจให้คะแนน"
                description="ระบบจะแสดงรายชื่อนักเรียนทุกคนในห้องพร้อมสถานะ ส่งแล้ว / ส่งช้า / ตรวจแล้ว / ยังไม่ส่ง"
                icon={<ClipboardCheck className="h-5 w-5" />}
              />
            ) : (
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="border-b border-slate-100 pb-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {selectedAssignment.title}
                      </h3>
                      <p className="mt-1 whitespace-pre-wrap text-xs text-slate-600">
                        {selectedAssignment.instructions || "ไม่มีคำชี้แจงเพิ่มเติม"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className="rounded-full bg-teal-50 px-2.5 py-1 font-semibold text-teal-700">
                        เต็ม {selectedAssignment.maxScore} คะแนน
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 font-medium ${
                          selectedAssignment.allowAiHint
                            ? "bg-indigo-50 text-indigo-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {selectedAssignment.allowAiHint
                          ? "เปิดใช้ AI ใบ้แนวคิด"
                          : "ปิด AI ใบ้แนวคิด"}
                      </span>
                    </div>
                  </div>

                  {/* Status Filter Pills */}
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "ALL", label: `ทั้งหมด (${statusCounts.ALL})` },
                        {
                          id: "SUBMITTED",
                          label: `ส่งแล้ว (${statusCounts.SUBMITTED})`,
                        },
                        { id: "LATE", label: `ส่งช้า (${statusCounts.LATE})` },
                        {
                          id: "GRADED",
                          label: `ตรวจแล้ว (${statusCounts.GRADED})`,
                        },
                        {
                          id: "NOT_SUBMITTED",
                          label: `ยังไม่ส่ง (${statusCounts.NOT_SUBMITTED})`,
                        },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setStatusFilter(f.id)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          statusFilter === f.id
                            ? "bg-teal-600 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {submissionsQuery.isLoading ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    กำลังโหลดรายการส่งงาน...
                  </div>
                ) : filteredSubmissions.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    ไม่พบรายการส่งงานตามตัวกรองที่เลือก
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                      <thead className="bg-slate-50 font-semibold text-slate-600">
                        <tr>
                          <th className="px-3.5 py-2.5">นักเรียน</th>
                          <th className="px-3.5 py-2.5">สถานะ</th>
                          <th className="px-3.5 py-2.5">เวลาที่ส่ง</th>
                          <th className="px-3.5 py-2.5">ไฟล์แนบ</th>
                          <th className="px-3.5 py-2.5">คะแนน</th>
                          <th className="px-3.5 py-2.5 text-right">ดำเนินการ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredSubmissions.map((sub) => (
                          <tr
                            key={`${sub.assignmentId}-${sub.studentId}`}
                            className="hover:bg-slate-50/70"
                          >
                            <td className="px-3.5 py-3">
                              <p className="font-semibold text-slate-900">
                                {sub.studentName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {sub.studentCode || `@${sub.studentUsername}`}
                              </p>
                            </td>
                            <td className="px-3.5 py-3">
                              {submissionStatusBadge(sub.status)}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-3 text-slate-500">
                              {sub.submittedAt
                                ? formatDateTimeTh(sub.submittedAt)
                                : "-"}
                            </td>
                            <td className="px-3.5 py-3">
                              {sub.hasFile ? (
                                sub.id != null &&
                                isImageAttachment(
                                  sub.fileName,
                                  sub.fileContentType
                                ) ? (
                                  <button
                                    type="button"
                                    disabled={loadingLightboxId === sub.id}
                                    onClick={() => openImageLightbox(sub)}
                                    className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800 ring-1 ring-inset ring-teal-200 transition hover:bg-teal-100 disabled:opacity-60"
                                    title="คลิกเพื่อดูรูปภาพเต็มจอ"
                                  >
                                    <ImageIcon className="h-3 w-3 shrink-0" />
                                    <span className="max-w-[160px] truncate">
                                      {loadingLightboxId === sub.id
                                        ? "กำลังเปิดรูป..."
                                        : sub.fileName}
                                    </span>
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                                    <Paperclip className="h-3 w-3" />
                                    {sub.fileName}
                                  </span>
                                )
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-3 font-semibold text-slate-900">
                              {sub.score != null
                                ? `${sub.score} / ${sub.maxScore ?? selectedAssignment.maxScore}`
                                : `- / ${selectedAssignment.maxScore}`}
                            </td>
                            <td className="px-3.5 py-3 text-right">
                              {sub.id != null ? (
                                <button
                                  type="button"
                                  onClick={() => openGradingModal(sub)}
                                  className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                                >
                                  <ClipboardCheck className="h-3.5 w-3.5" />
                                  {sub.status === "GRADED"
                                    ? "ดู / แก้ไขคะแนน"
                                    : "ตรวจงาน"}
                                </button>
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  รอส่งงาน
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Assignment */}
      <Modal
        open={assignmentModalOpen}
        onClose={() => setAssignmentModalOpen(false)}
        title={editingAssignment ? "แก้ไขใบงาน" : "สร้างใบงานใหม่"}
        maxWidth="max-w-lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveAssignmentMutation.mutate();
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              หัวข้อใบงาน *
            </label>
            <input
              required
              value={assignmentForm.title}
              onChange={(e) =>
                setAssignmentForm({ ...assignmentForm, title: e.target.value })
              }
              placeholder="เช่น แบบฝึกหัดที่ 1 การวิเคราะห์สมการ"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                หน่วยการเรียนรู้
              </label>
              <select
                value={assignmentForm.unitId}
                onChange={(e) =>
                  setAssignmentForm({
                    ...assignmentForm,
                    unitId: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                <option value="">ไม่ระบุหน่วย</option>
                {(unitsQuery.data ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                คะแนนเต็ม *
              </label>
              <input
                type="number"
                required
                min={1}
                step="0.5"
                value={assignmentForm.maxScore}
                onChange={(e) =>
                  setAssignmentForm({
                    ...assignmentForm,
                    maxScore: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              กำหนดส่ง (ไม่บังคับ)
            </label>
            <input
              type="datetime-local"
              value={assignmentForm.dueAt}
              onChange={(e) =>
                setAssignmentForm({ ...assignmentForm, dueAt: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              คำชี้แจง / โจทย์ใบงาน
            </label>
            <textarea
              rows={4}
              value={assignmentForm.instructions}
              onChange={(e) =>
                setAssignmentForm({
                  ...assignmentForm,
                  instructions: e.target.value,
                })
              }
              placeholder="อธิบายสิ่งที่ให้นักเรียนทำและเกณฑ์การให้คะแนน..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-teal-500"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={assignmentForm.allowAiHint}
              onChange={(e) =>
                setAssignmentForm({
                  ...assignmentForm,
                  allowAiHint: e.target.checked,
                })
              }
            />
            อนุญาตให้นักเรียนขอคำใบ้จาก AI Tutor สำหรับใบงานนี้
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAssignmentModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saveAssignmentMutation.isPending}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {saveAssignmentMutation.isPending ? "กำลังบันทึก..." : "บันทึก"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: 2-Column Grading Workspace */}
      <Modal
        open={Boolean(gradingSubmission)}
        onClose={closeGradingModal}
        title={`ตรวจงาน: ${gradingSubmission?.studentName ?? ""}`}
        subtitle={
          selectedAssignment
            ? `${selectedAssignment.title} · คะแนนเต็ม ${selectedAssignment.maxScore}`
            : undefined
        }
        maxWidth="max-w-6xl"
      >
        {gradingSubmission ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT COLUMN: Student Work & Attachment Preview */}
            <div className="space-y-4 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  {submissionStatusBadge(gradingSubmission.status)}
                  <span className="text-slate-500">
                    ส่งเมื่อ {formatDateTimeTh(gradingSubmission.submittedAt)}
                  </span>
                </div>
                {gradingSubmission.studentCode ? (
                  <span className="font-mono text-slate-600">
                    รหัส {gradingSubmission.studentCode}
                  </span>
                ) : null}
              </div>

              <div>
                <h4 className="mb-1.5 text-xs font-bold text-slate-700">
                  คำตอบที่นักเรียนส่ง (Text Answer)
                </h4>
                <div className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-800">
                  {gradingSubmission.textAnswer || "(นักเรียนไม่ได้พิมพ์ข้อความคำตอบ)"}
                </div>
              </div>

              {/* Attachment download & inline preview */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <Paperclip className="h-4 w-4 text-teal-600" />
                    <span>
                      {gradingSubmission.hasFile
                        ? gradingSubmission.fileName
                        : "ไม่มีไฟล์แนบ"}
                    </span>
                  </div>
                  {gradingSubmission.hasFile && gradingSubmission.id != null ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={loadingPreview}
                        onClick={() =>
                          loadSubmissionPreview(gradingSubmission.id!)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {loadingPreview ? "กำลังโหลด..." : "ดูตัวอย่าง"}
                      </button>
                      {isImageAttachment(
                        gradingSubmission.fileName,
                        gradingSubmission.fileContentType
                      ) ? (
                        <button
                          type="button"
                          disabled={loadingLightboxId === gradingSubmission.id}
                          onClick={() =>
                            openImageLightbox(
                              gradingSubmission,
                              previewUrl && previewType.startsWith("image/")
                                ? previewUrl
                                : null
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-60"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                          {loadingLightboxId === gradingSubmission.id
                            ? "กำลังเปิด..."
                            : "ดูรูปเต็มจอ"}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await authDownload(
                              `/learning/submissions/${gradingSubmission.id}/file`,
                              gradingSubmission.fileName || "submission-file"
                            );
                          } catch (err) {
                            pushToast(
                              err instanceof Error
                                ? err.message
                                : "ดาวน์โหลดไฟล์ไม่สำเร็จ",
                              "error"
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                        ดาวน์โหลด
                      </button>
                    </div>
                  ) : null}
                </div>

                {previewUrl ? (
                  <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {previewType.startsWith("image/") ||
                    isImageAttachment(
                      gradingSubmission.fileName,
                      gradingSubmission.fileContentType
                    ) ? (
                      <button
                        type="button"
                        onClick={() =>
                          openImageLightbox(gradingSubmission, previewUrl)
                        }
                        className="group relative block w-full cursor-zoom-in bg-slate-950/5 text-left"
                        title="คลิกเพื่อขยายดูรูปภาพเต็มจอ"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={previewUrl}
                          alt={
                            gradingSubmission.fileName || "attachment preview"
                          }
                          className="max-h-72 w-full object-contain transition group-hover:opacity-95"
                        />
                        <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs">
                          <Maximize2 className="h-3 w-3" />
                          คลิกเพื่อขยายเต็มจอ
                        </span>
                      </button>
                    ) : previewType === "application/pdf" ? (
                      <iframe
                        src={previewUrl}
                        title="PDF Preview"
                        className="h-80 w-full"
                      />
                    ) : (
                      <div className="p-3 text-center text-xs text-slate-500">
                        ไฟล์ประเภท {previewType} ไม่รองรับการแสดงตัวอย่างในเบราว์เซอร์ กรุณากดดาวน์โหลดเพื่อเปิดดู
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </div>

            {/* RIGHT COLUMN: AI Tutor Transcript + Risk Warnings + AI Draft + Grading Form */}
            <div className="space-y-4 lg:col-span-6">
              {/* AI Tutor Transcript & Risk Panel */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Bot className="h-4 w-4 text-teal-600" />
                    ประวัติการคุยกับ AI Tutor & สัญญาณความเสี่ยง
                  </h4>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      maxStudentRiskScore >= 70
                        ? "bg-rose-100 text-rose-700"
                        : maxStudentRiskScore >= 40
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    ความเสี่ยงสูงสุด: {maxStudentRiskScore}/100
                  </span>
                </div>

                {highRiskMessages.length > 0 ? (
                  <div className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50/80 p-2.5 text-[11px] text-rose-900">
                    <p className="flex items-center gap-1 font-bold">
                      <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                      พบสัญญาณที่ควรตรวจสอบ ({highRiskMessages.length} ข้อความ)
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {Array.from(
                        new Set(
                          highRiskMessages.flatMap((m) => m.riskReasons ?? [])
                        )
                      ).map((reason) => (
                        <span
                          key={reason}
                          className="rounded-md bg-white px-2 py-0.5 text-[10px] font-medium text-rose-700 ring-1 ring-rose-200"
                        >
                          {reason}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="mt-3 max-h-56 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3">
                  {tutorMessagesQuery.isLoading ? (
                    <p className="py-6 text-center text-xs text-slate-500">
                      กำลังโหลดประวัติแชต AI Tutor...
                    </p>
                  ) : tutorMessages.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500">
                      นักเรียนยังไม่มีประวัติการสนทนากับ AI Tutor ในห้องเรียนนี้
                    </p>
                  ) : (
                    tutorMessages.map((msg) => {
                      const isStudent = msg.role.toUpperCase() === "USER";
                      return (
                        <div
                          key={msg.id}
                          className={`rounded-xl p-2.5 text-xs ${
                            isStudent
                              ? "border border-slate-200 bg-slate-50"
                              : "border border-teal-100 bg-teal-50/40"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                            <span className="font-bold text-slate-700">
                              {isStudent ? "นักเรียน" : "พี่ LZ (AI Tutor)"}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {msg.riskScore > 0 ? (
                                <span
                                  className={`rounded-full px-1.5 py-0.5 font-semibold ${
                                    msg.riskScore >= 70
                                      ? "bg-rose-100 text-rose-700"
                                      : msg.riskScore >= 40
                                        ? "bg-amber-100 text-amber-800"
                                        : "bg-slate-200 text-slate-700"
                                  }`}
                                >
                                  Risk {msg.riskScore} ({msg.riskLevel})
                                </span>
                              ) : null}
                              <span className="text-slate-400">
                                {formatDateTimeTh(msg.createdAt)}
                              </span>
                            </div>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-800">
                            {msg.content}
                          </p>
                          {msg.riskReasons && msg.riskReasons.length > 0 ? (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {msg.riskReasons.map((r) => (
                                <span
                                  key={r}
                                  className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-700"
                                >
                                  {r}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* AI Draft Feedback + Grading Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  gradeMutation.mutate();
                }}
                className="space-y-3.5 rounded-xl border border-teal-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900">
                    ให้คะแนนและข้อเสนอแนะ
                  </h4>
                  <button
                    type="button"
                    disabled={
                      !gradingSubmission.id || aiDraftMutation.isPending
                    }
                    onClick={() => aiDraftMutation.mutate(gradingSubmission.id!)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {aiDraftMutation.isPending
                      ? "กำลังให้ AI ร่าง..."
                      : "ให้ AI ช่วยร่างข้อเสนอแนะ"}
                  </button>
                </div>

                {gradingSubmission.aiDraftFeedback ? (
                  <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-2.5 text-[11px] text-indigo-900">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        ร่างข้อเสนอแนะจาก AI ล่าสุด:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setGradeFeedback(
                            gradingSubmission.aiDraftFeedback || ""
                          )
                        }
                        className="font-semibold text-indigo-700 underline"
                      >
                        นำไปใส่ในช่องข้อเสนอแนะ
                      </button>
                    </div>
                    <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-indigo-800">
                      {gradingSubmission.aiDraftFeedback}
                    </p>
                  </div>
                ) : null}

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    คะแนนที่ได้ (เต็ม{" "}
                    {gradingSubmission.maxScore ??
                      selectedAssignment?.maxScore ??
                      100}
                    ) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={
                      gradingSubmission.maxScore ??
                      selectedAssignment?.maxScore ??
                      100
                    }
                    step="0.5"
                    value={gradeScore}
                    onChange={(e) => setGradeScore(e.target.value)}
                    placeholder="กรอกคะแนน"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    ข้อเสนอแนะจากคุณครู (Teacher Feedback)
                  </label>
                  <textarea
                    rows={5}
                    value={gradeFeedback}
                    onChange={(e) => setGradeFeedback(e.target.value)}
                    placeholder="เขียนคำชม จุดที่ควรปรับปรุง หรือคำแนะนำเพิ่มเติม..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs leading-relaxed outline-none focus:border-teal-500"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={closeGradingModal}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    ปิด
                  </button>
                  <button
                    type="submit"
                    disabled={gradeMutation.isPending}
                    className="rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    {gradeMutation.isPending
                      ? "กำลังบันทึก..."
                      : "บันทึกผลตรวจงาน"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        ) : null}
      </Modal>

      <ChatImageLightbox
        image={lightboxState?.image ?? null}
        onClose={closeLightbox}
        onDownload={handleLightboxDownload}
      />
    </div>
  );
}
