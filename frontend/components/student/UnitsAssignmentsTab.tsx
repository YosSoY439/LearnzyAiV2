"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Bot,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  MessageCircle,
  Paperclip,
  QrCode,
  RefreshCw,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  authDownload,
  authFetch,
  authFetchBlob,
  authUpload,
  formatDateTimeTh,
  formatFileSize,
} from "@/lib/api";
import type {
  AssignmentView,
  ClassroomMemberView,
  ClassroomMessageView,
  ClassroomView,
  MaterialView,
  SubmissionStatus,
  SubmissionView,
  UnitView,
} from "@/lib/learning-types";
import type { TutorDeepLinkContext } from "@/lib/tutor-types";
import type { AuthUser } from "@/lib/types";
import {
  ChatImageLightbox,
  type LightboxImage,
} from "@/components/ChatImageLightbox";
import { QrScannerModal } from "@/components/QrScannerModal";
import { useToast } from "@/components/Providers";
import { EmptyState, Modal } from "@/components/ui";

type ClassroomSubTab = "materials" | "assignments" | "chat";

function isImageAsset(contentType?: string | null, fileName?: string | null): boolean {
  if (contentType && contentType.toLowerCase().startsWith("image/")) return true;
  if (fileName && /\.(png|jpe?g|webp|gif|bmp)$/i.test(fileName)) return true;
  return false;
}

function ExtractionMethodBadge({ method }: { method?: string | null }) {
  if (!method || method === "NONE") return null;
  const upper = method.toUpperCase();
  const styles: Record<string, { label: string; cls: string }> = {
    PDF_TEXT: {
      label: "PDF_TEXT",
      cls: "bg-sky-50 text-sky-800 ring-sky-200",
    },
    GEMINI_OCR: {
      label: "GEMINI_OCR",
      cls: "bg-violet-50 text-violet-800 ring-violet-200",
    },
    IMAGE_OCR: {
      label: "IMAGE_OCR",
      cls: "bg-indigo-50 text-indigo-800 ring-indigo-200",
    },
    PLAIN_TEXT: {
      label: "PLAIN_TEXT",
      cls: "bg-slate-100 text-slate-700 ring-slate-200",
    },
  };
  const cfg = styles[upper] ?? {
    label: upper,
    cls: "bg-slate-100 text-slate-700 ring-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ring-1 ring-inset ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

function SubmissionStatusBadge({ status }: { status: SubmissionStatus }) {
  switch (status) {
    case "GRADED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
          <CheckCircle2 className="h-3.5 w-3.5" />
          ตรวจแล้ว (GRADED)
        </span>
      );
    case "SUBMITTED":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700 ring-1 ring-inset ring-teal-200">
          ส่งแล้ว (SUBMITTED)
        </span>
      );
    case "LATE":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
          <Clock className="h-3.5 w-3.5" />
          ส่งช้า (LATE)
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
          ยังไม่ส่ง (NOT_SUBMITTED)
        </span>
      );
  }
}

export function UnitsAssignmentsTab({
  user,
  onAskTutorAboutAssignment,
  onClassroomsChanged,
}: {
  user: AuthUser;
  onAskTutorAboutAssignment: (ctx: TutorDeepLinkContext) => void;
  onClassroomsChanged?: () => void;
}) {
  const { pushToast } = useToast();

  // Join classroom state
  const [joinCode, setJoinCode] = useState("");
  const [prefilledFromUrl, setPrefilledFromUrl] = useState(false);
  const [joining, setJoining] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [cancellingClassroomId, setCancellingClassroomId] = useState<
    number | null
  >(null);

  // Classrooms state
  const [classrooms, setClassrooms] = useState<ClassroomView[]>([]);
  const [loadingClassrooms, setLoadingClassrooms] = useState(true);
  const [selectedClassroomId, setSelectedClassroomId] = useState<number | null>(
    null
  );
  const [subTab, setSubTab] = useState<ClassroomSubTab>("materials");

  // Classroom detail state
  const [units, setUnits] = useState<UnitView[]>([]);
  const [materials, setMaterials] = useState<MaterialView[]>([]);
  const [assignments, setAssignments] = useState<AssignmentView[]>([]);
  const [submissionsByAssignment, setSubmissionsByAssignment] = useState<
    Record<number, SubmissionView | null>
  >({});
  const [directMessages, setDirectMessages] = useState<ClassroomMessageView[]>(
    []
  );
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Material preview modal & Lightbox for images
  const [previewMaterial, setPreviewMaterial] = useState<{
    material: MaterialView;
    blobUrl: string;
    contentType: string;
  } | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<number | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    image: LightboxImage;
    downloadPath?: string;
    downloadName?: string;
  } | null>(null);
  const [loadingAttachmentKey, setLoadingAttachmentKey] = useState<string | null>(
    null
  );

  // Material access request modal
  const [accessReqMaterial, setAccessReqMaterial] =
    useState<MaterialView | null>(null);
  const [accessReqReason, setAccessReqReason] = useState("");
  const [submittingAccessReq, setSubmittingAccessReq] = useState(false);

  // Assignment submit/edit modal
  const [submitModalAssignment, setSubmitModalAssignment] =
    useState<AssignmentView | null>(null);
  const [submitTextAnswer, setSubmitTextAnswer] = useState("");
  const [submitFile, setSubmitFile] = useState<File | null>(null);
  const [submittingAssignment, setSubmittingAssignment] = useState(false);
  const [unsubmittingId, setUnsubmittingId] = useState<number | null>(null);

  // Direct chat composer
  const [chatText, setChatText] = useState("");
  const [chatFile, setChatFile] = useState<File | null>(null);
  const [sendingChat, setSendingChat] = useState(false);
  const chatFileInputRef = useRef<HTMLInputElement | null>(null);

  // Read ?joinCode= query param on load
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("joinCode");
    if (code && code.trim()) {
      setJoinCode(code.trim().toUpperCase().slice(0, 6));
      setPrefilledFromUrl(true);
    }
  }, []);

  // Revoke preview & lightbox blob URLs on cleanup
  useEffect(() => {
    return () => {
      if (previewMaterial?.blobUrl) {
        window.URL.revokeObjectURL(previewMaterial.blobUrl);
      }
    };
  }, [previewMaterial]);

  useEffect(() => {
    return () => {
      if (lightboxState?.image.src.startsWith("blob:")) {
        window.URL.revokeObjectURL(lightboxState.image.src);
      }
    };
  }, [lightboxState]);

  const closeLightbox = () => {
    if (lightboxState?.image.src.startsWith("blob:")) {
      window.URL.revokeObjectURL(lightboxState.image.src);
    }
    setLightboxState(null);
  };

  const loadClassrooms = useCallback(async () => {
    setLoadingClassrooms(true);
    try {
      const list = await authFetch<ClassroomView[]>("/learning/classrooms");
      setClassrooms(list);
      const approved = list.filter((c) => c.membershipStatus === "APPROVED");
      setSelectedClassroomId((prev) => {
        if (prev && approved.some((c) => c.id === prev)) return prev;
        return approved[0]?.id ?? null;
      });
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "โหลดรายการห้องเรียนไม่สำเร็จ",
        "error"
      );
    } finally {
      setLoadingClassrooms(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadClassrooms();
  }, [loadClassrooms]);

  const loadClassroomDetails = useCallback(
    async (classroomId: number) => {
      setLoadingDetails(true);
      try {
        const [unitList, materialList, assignmentList, msgList] =
          await Promise.all([
            authFetch<UnitView[]>(`/learning/classrooms/${classroomId}/units`),
            authFetch<MaterialView[]>(
              `/learning/classrooms/${classroomId}/materials`
            ),
            authFetch<AssignmentView[]>(
              `/learning/classrooms/${classroomId}/assignments`
            ),
            authFetch<ClassroomMessageView[]>(
              `/learning/classrooms/${classroomId}/messages`
            ),
          ]);
        setUnits(unitList);
        setMaterials(materialList);
        setAssignments(assignmentList);
        setDirectMessages(msgList);

        // Fetch student's own submission for each assignment
        const subEntries = await Promise.all(
          assignmentList.map(async (a) => {
            try {
              const subs = await authFetch<SubmissionView[]>(
                `/learning/assignments/${a.id}/submissions`
              );
              return [a.id, subs[0] ?? null] as const;
            } catch {
              return [a.id, null] as const;
            }
          })
        );
        setSubmissionsByAssignment(Object.fromEntries(subEntries));
      } catch (err) {
        pushToast(
          err instanceof Error
            ? err.message
            : "โหลดข้อมูลหน่วยเรียนและงานไม่สำเร็จ",
          "error"
        );
      } finally {
        setLoadingDetails(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    if (!selectedClassroomId) return;
    void loadClassroomDetails(selectedClassroomId);
  }, [selectedClassroomId, loadClassroomDetails]);

  const approvedClassrooms = useMemo(
    () => classrooms.filter((c) => c.membershipStatus === "APPROVED"),
    [classrooms]
  );
  const pendingClassrooms = useMemo(
    () => classrooms.filter((c) => c.membershipStatus === "PENDING"),
    [classrooms]
  );
  const selectedClassroom = useMemo(
    () => approvedClassrooms.find((c) => c.id === selectedClassroomId) ?? null,
    [approvedClassrooms, selectedClassroomId]
  );

  const unitMap = useMemo(() => {
    const m = new Map<number, UnitView>();
    for (const u of units) m.set(u.id, u);
    return m;
  }, [units]);

  // Join classroom helper (used by both manual form submit and QR scanner auto-join)
  const submitJoinCode = async (rawCode: string) => {
    const cleaned = rawCode.trim().toUpperCase();
    if (cleaned.length < 4) {
      pushToast("กรุณากรอกรหัสเข้าร่วมห้องเรียนให้ถูกต้อง", "error");
      return;
    }
    setJoining(true);
    try {
      const res = await authFetch<ClassroomMemberView>(
        "/learning/classrooms/join",
        {
          method: "POST",
          body: JSON.stringify({
            joinCode: cleaned,
            studentName: user.displayName,
            studentCode: user.studentCode ?? undefined,
          }),
        }
      );
      setJoinCode("");
      setPrefilledFromUrl(false);
      pushToast(
        res.status === "APPROVED"
          ? "เข้าร่วมห้องเรียนเรียบร้อยแล้ว!"
          : "ส่งคำขอเข้าร่วมห้องเรียนแล้ว กรุณารอคุณครูอนุมัติ",
        "success"
      );
      await loadClassrooms();
      onClassroomsChanged?.();
      if (res.status === "APPROVED") {
        setSelectedClassroomId(res.classroomId);
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "เข้าร่วมห้องเรียนไม่สำเร็จ",
        "error"
      );
    } finally {
      setJoining(false);
    }
  };

  // Join classroom submit
  const handleJoinClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitJoinCode(joinCode);
  };

  const handleQrDetected = (code: string) => {
    const cleaned = code.trim().toUpperCase();
    setQrOpen(false);
    setJoinCode(cleaned);
    void submitJoinCode(cleaned);
  };

  const handleCancelJoinRequest = async (classroomId: number) => {
    setCancellingClassroomId(classroomId);
    try {
      await authFetch(`/learning/classrooms/${classroomId}/join-request`, {
        method: "DELETE",
      });
      pushToast("ยกเลิกคำขอเข้าร่วมห้องเรียนแล้ว", "info");
      await loadClassrooms();
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ยกเลิกคำขอไม่สำเร็จ",
        "error"
      );
    } finally {
      setCancellingClassroomId(null);
    }
  };

  // Material inline view & Lightbox for images
  const handlePreviewMaterial = async (material: MaterialView) => {
    setLoadingPreviewId(material.id);
    try {
      const { blob, contentType } = await authFetchBlob(
        `/learning/materials/${material.id}/download?inline=true`
      );
      const blobUrl = window.URL.createObjectURL(blob);
      if (isImageAsset(contentType || material.contentType, material.fileName)) {
        if (lightboxState?.image.src.startsWith("blob:")) {
          window.URL.revokeObjectURL(lightboxState.image.src);
        }
        setLightboxState({
          image: {
            src: blobUrl,
            name: material.title || material.fileName,
          },
          downloadPath: material.canDownload
            ? `/learning/materials/${material.id}/download`
            : undefined,
          downloadName: material.fileName,
        });
      } else {
        if (previewMaterial?.blobUrl) {
          window.URL.revokeObjectURL(previewMaterial.blobUrl);
        }
        setPreviewMaterial({ material, blobUrl, contentType });
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถเปิดอ่านเอกสารได้",
        "error"
      );
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const handleOpenImageAttachment = async (
    key: string,
    path: string,
    fileName: string
  ) => {
    setLoadingAttachmentKey(key);
    try {
      const { blob } = await authFetchBlob(path);
      const blobUrl = window.URL.createObjectURL(blob);
      if (lightboxState?.image.src.startsWith("blob:")) {
        window.URL.revokeObjectURL(lightboxState.image.src);
      }
      setLightboxState({
        image: { src: blobUrl, name: fileName },
        downloadPath: path,
        downloadName: fileName,
      });
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถเปิดดูรูปภาพได้",
        "error"
      );
    } finally {
      setLoadingAttachmentKey(null);
    }
  };

  const handleDownloadMaterial = async (material: MaterialView) => {
    try {
      await authDownload(
        `/learning/materials/${material.id}/download`,
        material.fileName
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ดาวน์โหลดเอกสารไม่สำเร็จ",
        "error"
      );
    }
  };

  const handleSubmitAccessRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessReqMaterial || submittingAccessReq) return;
    setSubmittingAccessReq(true);
    try {
      await authFetch(`/learning/materials/${accessReqMaterial.id}/access-requests`, {
        method: "POST",
        body: JSON.stringify({
          reason: accessReqReason.trim() || "ขอเปิดอ่านเพื่อทบทวนบทเรียน",
          studentName: user.displayName,
        }),
      });
      pushToast("ส่งคำขอสิทธิ์เปิดอ่านเอกสารให้คุณครูแล้ว", "success");
      setAccessReqMaterial(null);
      setAccessReqReason("");
      if (selectedClassroomId) {
        await loadClassroomDetails(selectedClassroomId);
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ส่งคำขอสิทธิ์ไม่สำเร็จ",
        "error"
      );
    } finally {
      setSubmittingAccessReq(false);
    }
  };

  // Assignment submit / edit / cancel
  const openSubmitModal = (assignment: AssignmentView) => {
    const existing = submissionsByAssignment[assignment.id];
    setSubmitModalAssignment(assignment);
    setSubmitTextAnswer(existing?.textAnswer ?? "");
    setSubmitFile(null);
  };

  const handleSubmitAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitModalAssignment || submittingAssignment) return;
    const existing = submissionsByAssignment[submitModalAssignment.id];
    if (!submitTextAnswer.trim() && !submitFile && !existing?.hasFile) {
      pushToast("กรุณาพิมพ์คำตอบหรือแนบไฟล์งานก่อนส่ง", "error");
      return;
    }
    setSubmittingAssignment(true);
    try {
      const formData = new FormData();
      formData.append("textAnswer", submitTextAnswer.trim());
      formData.append("studentName", user.displayName);
      if (submitFile) {
        formData.append("file", submitFile);
      }
      const saved = await authUpload<SubmissionView>(
        `/learning/assignments/${submitModalAssignment.id}/submit`,
        formData
      );
      setSubmissionsByAssignment((prev) => ({
        ...prev,
        [submitModalAssignment.id]: saved,
      }));
      setSubmitModalAssignment(null);
      setSubmitTextAnswer("");
      setSubmitFile(null);
      pushToast(
        saved.status === "LATE"
          ? "ส่งงานเรียบร้อยแล้ว (ส่งหลังกำหนด)"
          : "ส่งงานเรียบร้อยแล้ว!",
        "success"
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ส่งงานไม่สำเร็จ",
        "error"
      );
    } finally {
      setSubmittingAssignment(false);
    }
  };

  const handleCancelSubmission = async (assignmentId: number) => {
    setUnsubmittingId(assignmentId);
    try {
      await authFetch(`/learning/assignments/${assignmentId}/submit`, {
        method: "DELETE",
      });
      setSubmissionsByAssignment((prev) => ({
        ...prev,
        [assignmentId]: null,
      }));
      pushToast("ยกเลิกการส่งงานเรียบร้อยแล้ว สามารถแก้ไขและส่งใหม่ได้", "info");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ยกเลิกการส่งงานไม่สำเร็จ",
        "error"
      );
    } finally {
      setUnsubmittingId(null);
    }
  };

  // Direct Chat with Teacher
  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassroomId || sendingChat) return;
    if (!chatText.trim() && !chatFile) return;

    setSendingChat(true);
    try {
      const formData = new FormData();
      if (chatText.trim()) {
        formData.append("message", chatText.trim());
      }
      formData.append("senderName", user.displayName);
      if (chatFile) {
        formData.append("file", chatFile);
      }
      const created = await authUpload<ClassroomMessageView>(
        `/learning/classrooms/${selectedClassroomId}/messages`,
        formData
      );
      setDirectMessages((prev) => [...prev, created]);
      setChatText("");
      setChatFile(null);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ส่งข้อความถึงคุณครูไม่สำเร็จ",
        "error"
      );
    } finally {
      setSendingChat(false);
    }
  };

  // Group materials by unit
  const groupedMaterials = useMemo(() => {
    const groups: {
      unitId: number | null;
      title: string;
      description: string | null;
      items: MaterialView[];
    }[] = [];

    for (const u of units) {
      groups.push({
        unitId: u.id,
        title: u.title,
        description: u.description,
        items: materials.filter((m) => m.unitId === u.id),
      });
    }
    const ungrouped = materials.filter(
      (m) => m.unitId === null || !unitMap.has(m.unitId)
    );
    if (ungrouped.length > 0 || groups.length === 0) {
      groups.push({
        unitId: null,
        title: "เอกสารประกอบการเรียนทั่วไป",
        description: null,
        items: ungrouped,
      });
    }
    return groups;
  }, [units, materials, unitMap]);

  return (
    <div className="space-y-6">
      {/* Join Classroom Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <KeyRound className="h-4 w-4 text-teal-600" />
              เข้าร่วมห้องเรียนใหม่ด้วยรหัส 6 หลัก
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              นำรหัสห้องเรียนที่ได้รับจากคุณครูมากรอกเพื่อเข้าถึงเอกสาร
              งานส่ง และห้องติวพี่ LZ ประจำวิชา
            </p>
            {prefilledFromUrl ? (
              <p className="mt-1 text-xs font-medium text-teal-700">
                พบโค้ดห้องเรียนจากลิงก์เชิญของคุณครูแล้ว กด “เข้าร่วมห้องเรียน”
                ได้เลย
              </p>
            ) : null}
          </div>

          <form
            onSubmit={handleJoinClassroom}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              value={joinCode}
              onChange={(e) =>
                setJoinCode(e.target.value.toUpperCase().slice(0, 8))
              }
              maxLength={8}
              placeholder="เช่น AB12CD"
              className="w-40 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-center font-mono text-sm font-bold tracking-widest text-slate-900 uppercase outline-none focus:border-teal-500 focus:bg-white sm:w-44"
            />
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              disabled={joining}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
            >
              <QrCode className="h-4 w-4 text-teal-600" />
              สแกน QR
            </button>
            <button
              type="submit"
              disabled={joining || !joinCode.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {joining ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              เข้าร่วมห้องเรียน
            </button>
          </form>
        </div>

        {/* Pending Join Requests */}
        {pendingClassrooms.length > 0 ? (
          <div className="mt-4 border-t border-slate-100 pt-3.5">
            <p className="mb-2 text-xs font-semibold text-amber-800">
              คำขอเข้าร่วมห้องเรียนที่รออนุมัติ ({pendingClassrooms.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {pendingClassrooms.map((c) => (
                <div
                  key={c.id}
                  className="inline-flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-amber-950">
                      {c.name}
                    </span>
                    <span className="ml-1.5 text-amber-700">
                      ({c.subject} · {c.teacherName || "คุณครู"})
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={cancellingClassroomId === c.id}
                    onClick={() => void handleCancelJoinRequest(c.id)}
                    className="rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-50"
                  >
                    {cancellingClassroomId === c.id
                      ? "กำลังยกเลิก..."
                      : "ยกเลิกคำขอ"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Approved Classroom Selector & Workspace */}
      {loadingClassrooms ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-teal-600" />
          กำลังโหลดห้องเรียนของคุณ...
        </div>
      ) : approvedClassrooms.length === 0 ? (
        <EmptyState
          title="คุณยังไม่ได้เป็นสมาชิกห้องเรียนใด"
          description="กรอกรหัสห้องเรียน 6 หลักด้านบนเพื่อเข้าร่วมห้องเรียนและดูหน่วยเรียน เอกสาร และงานที่ได้รับมอบหมาย"
          icon={<BookOpen className="h-6 w-6 text-teal-600" />}
        />
      ) : (
        <div className="space-y-4">
          {/* Classroom Cards Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {approvedClassrooms.map((c) => {
              const isSelected = c.id === selectedClassroomId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedClassroomId(c.id)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? "border-teal-500 bg-teal-50/50 ring-1 ring-teal-500/30"
                      : "border-slate-200 bg-white hover:border-teal-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="truncate text-sm font-bold text-slate-900">
                      {c.name}
                    </h3>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {c.gradeLevel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    วิชา{c.subject} · ครู{c.teacherName || "ประจำวิชา"}
                  </p>
                  <div className="mt-3 flex items-center gap-3 text-[11px] text-slate-500">
                    <span>เอกสาร {c.materialCount} ชิ้น</span>
                    <span>•</span>
                    <span>งาน {c.assignmentCount} รายการ</span>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedClassroom ? (
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
              {/* Classroom Sub-Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 pt-3">
                <div className="flex gap-1">
                  {(
                    [
                      {
                        id: "materials",
                        label: `หน่วยเรียนและเอกสาร (${materials.length})`,
                        icon: <FileText className="h-4 w-4" />,
                      },
                      {
                        id: "assignments",
                        label: `งานส่งและคะแนน (${assignments.length})`,
                        icon: <ClipboardList className="h-4 w-4" />,
                      },
                      {
                        id: "chat",
                        label: `แชตตรงกับคุณครู (${directMessages.length})`,
                        icon: <MessageCircle className="h-4 w-4" />,
                      },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSubTab(t.id)}
                      className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                        subTab === t.id
                          ? "border-teal-600 text-teal-700"
                          : "border-transparent text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {t.icon}
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void loadClassroomDetails(selectedClassroom.id)}
                  disabled={loadingDetails}
                  className="mb-2 inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingDetails ? "animate-spin" : ""}`}
                  />
                  รีเฟรช
                </button>
              </div>

              <div className="p-5">
                {loadingDetails ? (
                  <div className="flex items-center justify-center py-12 text-sm text-slate-400">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-teal-600" />
                    กำลังโหลดข้อมูลห้องเรียน...
                  </div>
                ) : null}

                {/* Sub-tab 1: Units & Materials */}
                {!loadingDetails && subTab === "materials" ? (
                  <div className="space-y-5">
                    {groupedMaterials.every((g) => g.items.length === 0) &&
                    units.length === 0 ? (
                      <EmptyState
                        title="ยังไม่มีหน่วยเรียนหรือเอกสารในห้องนี้"
                        description="เมื่อคุณครูอัปโหลดชีทเรียน สไลด์ หรือสร้างหน่วยการเรียนรู้ เอกสารจะแสดงที่นี่โดยอัตโนมัติ"
                        icon={<FileText className="h-5 w-5" />}
                      />
                    ) : (
                      groupedMaterials.map((group) => (
                        <div
                          key={group.unitId ?? "ungrouped"}
                          className="rounded-2xl border border-slate-200/90 bg-slate-50/40 p-4"
                        >
                          <div className="mb-3">
                            <h4 className="text-sm font-bold text-slate-900">
                              {group.title}
                            </h4>
                            {group.description ? (
                              <p className="mt-0.5 text-xs text-slate-500">
                                {group.description}
                              </p>
                            ) : null}
                          </div>

                          {group.items.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-4 text-xs text-slate-400">
                              ยังไม่มีเอกสารในหน่วยเรียนนี้
                            </p>
                          ) : (
                            <div className="space-y-2.5">
                              {group.items.map((m) => (
                                <div
                                  key={m.id}
                                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center"
                                >
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      {isImageAsset(m.contentType, m.fileName) ? (
                                        <ImageIcon className="h-4 w-4 shrink-0 text-teal-600" />
                                      ) : (
                                        <FileText className="h-4 w-4 shrink-0 text-teal-600" />
                                      )}
                                      <span className="truncate text-sm font-semibold text-slate-900">
                                        {m.title}
                                      </span>
                                      <ExtractionMethodBadge
                                        method={m.extractionMethod}
                                      />
                                      {!m.canRead ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                                          <Lock className="h-3 w-3" />
                                          จำกัดสิทธิ์เปิดอ่าน
                                        </span>
                                      ) : null}
                                    </div>
                                    <p className="text-xs text-slate-500">
                                      {m.fileName} · {formatFileSize(m.fileSize)}
                                      {m.pageCount > 0
                                        ? ` · ${m.pageCount} หน้า`
                                        : ""}
                                    </p>
                                    {m.canRead && m.extractedTextPreview ? (
                                      <p className="line-clamp-2 text-xs text-slate-500">
                                        {m.extractedTextPreview}
                                      </p>
                                    ) : null}
                                  </div>

                                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                                    {m.canRead ? (
                                      <button
                                        type="button"
                                        disabled={loadingPreviewId === m.id}
                                        onClick={() =>
                                          void handlePreviewMaterial(m)
                                        }
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                                      >
                                        <Eye className="h-3.5 w-3.5" />
                                        {loadingPreviewId === m.id
                                          ? "กำลังเปิด..."
                                          : "เปิดอ่าน"}
                                      </button>
                                    ) : null}

                                    {m.canDownload ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleDownloadMaterial(m)
                                        }
                                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                        ดาวน์โหลด
                                      </button>
                                    ) : null}

                                    {!m.canRead || !m.canDownload ? (
                                      m.accessRequestStatus === "PENDING" ? (
                                        <span className="rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                                          ส่งคำขอแล้ว (รอครูอนุมัติ)
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setAccessReqMaterial(m);
                                            setAccessReqReason("");
                                          }}
                                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600"
                                        >
                                          <Lock className="h-3.5 w-3.5" />
                                          ขอสิทธิ์เปิดอ่านเอกสาร
                                        </button>
                                      )
                                    ) : null}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                ) : null}

                {/* Sub-tab 2: Assignments & Submissions */}
                {!loadingDetails && subTab === "assignments" ? (
                  <div className="space-y-4">
                    {assignments.length === 0 ? (
                      <EmptyState
                        title="ยังไม่มีงานที่ได้รับมอบหมายในห้องนี้"
                        description="เมื่อคุณครูมอบหมายงานหรือแบบฝึกหัด รายการงานและปุ่มส่งงานจะปรากฏที่นี่"
                        icon={<ClipboardList className="h-5 w-5" />}
                      />
                    ) : (
                      assignments.map((a) => {
                        const sub = submissionsByAssignment[a.id] ?? null;
                        const status: SubmissionStatus =
                          sub?.status ?? "NOT_SUBMITTED";
                        const unit = a.unitId ? unitMap.get(a.unitId) : null;

                        return (
                          <div
                            key={a.id}
                            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="text-base font-bold text-slate-900">
                                    {a.title}
                                  </h4>
                                  <SubmissionStatusBadge status={status} />
                                  {unit ? (
                                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                                      หน่วย: {unit.title}
                                    </span>
                                  ) : null}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                                  <span>คะแนนเต็ม {a.maxScore} คะแนน</span>
                                  {a.dueAt ? (
                                    <span>
                                      • กำหนดส่ง: {formatDateTimeTh(a.dueAt)}
                                    </span>
                                  ) : null}
                                </div>
                              </div>

                              {/* Deep link to AI Tutor */}
                              {a.allowAiHint ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onAskTutorAboutAssignment({
                                      classroomId: selectedClassroom.id,
                                      unitId: a.unitId,
                                      assignmentId: a.id,
                                      assignmentTitle: a.title,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                                >
                                  <Bot className="h-4 w-4 text-teal-600" />
                                  ให้พี่ LZ ช่วยชวนคิดงานนี้
                                </button>
                              ) : null}
                            </div>

                            {a.instructions ? (
                              <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
                                {a.instructions}
                              </p>
                            ) : null}

                            {/* Submission details & Grade/Feedback */}
                            {sub ? (
                              <div className="mt-3.5 space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-700">
                                    งานที่คุณส่งไว้เมื่อ{" "}
                                    {formatDateTimeTh(sub.submittedAt)}
                                  </span>
                                  {sub.status === "GRADED" &&
                                  sub.score !== null ? (
                                    <span className="rounded-full bg-emerald-600 px-3 py-0.5 text-xs font-bold text-white">
                                      ได้คะแนน {sub.score} /{" "}
                                      {sub.maxScore ?? a.maxScore}
                                    </span>
                                  ) : null}
                                </div>

                                {sub.textAnswer ? (
                                  <p className="whitespace-pre-wrap rounded-lg bg-white p-2.5 text-slate-700 ring-1 ring-slate-200/70">
                                    {sub.textAnswer}
                                  </p>
                                ) : null}

                                {sub.hasFile && sub.id ? (
                                  <div className="flex flex-wrap items-center gap-2">
                                    {isImageAsset(
                                      sub.fileContentType,
                                      sub.fileName
                                    ) ? (
                                      <button
                                        type="button"
                                        disabled={
                                          loadingAttachmentKey === `sub-${sub.id}`
                                        }
                                        onClick={() =>
                                          void handleOpenImageAttachment(
                                            `sub-${sub.id}`,
                                            `/learning/submissions/${sub.id}/file`,
                                            sub.fileName || "submission-image"
                                          )
                                        }
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
                                      >
                                        <ImageIcon className="h-3.5 w-3.5" />
                                        {loadingAttachmentKey === `sub-${sub.id}`
                                          ? "กำลังเปิดรูป..."
                                          : "ดูรูปภาพที่ส่ง"}
                                      </button>
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void authDownload(
                                          `/learning/submissions/${sub.id}/file`,
                                          sub.fileName || "submission-file"
                                        ).catch((err) =>
                                          pushToast(
                                            err instanceof Error
                                              ? err.message
                                              : "ดาวน์โหลดไฟล์ไม่สำเร็จ",
                                            "error"
                                          )
                                        )
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-50"
                                    >
                                      <Paperclip className="h-3.5 w-3.5" />
                                      {sub.fileName || "ไฟล์ที่แนบไว้"}
                                    </button>
                                  </div>
                                ) : null}

                                {sub.teacherFeedback ? (
                                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-emerald-950">
                                    <p className="font-bold text-emerald-800">
                                      ข้อเสนอแนะจากคุณครู:
                                    </p>
                                    <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                                      {sub.teacherFeedback}
                                    </p>
                                  </div>
                                ) : null}
                              </div>
                            ) : null}

                            {/* Action Buttons */}
                            {status !== "GRADED" ? (
                              <div className="mt-4 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openSubmitModal(a)}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                                >
                                  <Upload className="h-3.5 w-3.5" />
                                  {sub ? "แก้ไขงานที่ส่ง" : "ส่งงานนี้"}
                                </button>

                                {sub ? (
                                  <button
                                    type="button"
                                    disabled={unsubmittingId === a.id}
                                    onClick={() =>
                                      void handleCancelSubmission(a.id)
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    {unsubmittingId === a.id
                                      ? "กำลังยกเลิก..."
                                      : "ยกเลิกการส่ง"}
                                  </button>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : null}

                {/* Sub-tab 3: Direct Chat with Teacher */}
                {!loadingDetails && subTab === "chat" ? (
                  <div className="flex flex-col space-y-4">
                    <div className="max-h-[420px] min-h-[280px] space-y-3 overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/60 p-4">
                      {directMessages.length === 0 ? (
                        <div className="flex h-56 flex-col items-center justify-center text-center text-xs text-slate-400">
                          <MessageCircle className="mb-2 h-6 w-6 text-slate-300" />
                          <p>
                            ยังไม่มีข้อความกับคุณครู{selectedClassroom.teacherName}
                          </p>
                          <p className="mt-0.5">
                            ส่งคำถามหรือแนบไฟล์ถึงคุณครูประจำวิชาได้ด้านล่าง
                          </p>
                        </div>
                      ) : (
                        directMessages.map((msg) => {
                          const isMe =
                            msg.senderRole.toUpperCase() === "STUDENT";
                          return (
                            <div
                              key={msg.id}
                              className={`flex ${
                                isMe ? "justify-end" : "justify-start"
                              }`}
                            >
                              <div
                                className={`max-w-[82%] space-y-1.5 rounded-2xl px-4 py-2.5 text-xs shadow-xs ${
                                  isMe
                                    ? "rounded-tr-sm bg-teal-600 text-white"
                                    : "rounded-tl-sm border border-slate-200 bg-white text-slate-800"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-3 text-[10px] opacity-80">
                                  <span className="font-semibold">
                                    {isMe
                                      ? "ฉัน"
                                      : `${msg.senderName} (คุณครู)`}
                                  </span>
                                  <span>{formatDateTimeTh(msg.createdAt)}</span>
                                </div>
                                {msg.message ? (
                                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                                    {msg.message}
                                  </p>
                                ) : null}
                                {msg.hasAttachment ? (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {isImageAsset(
                                      msg.attachmentContentType,
                                      msg.attachmentName
                                    ) ? (
                                      <button
                                        type="button"
                                        disabled={
                                          loadingAttachmentKey === `msg-${msg.id}`
                                        }
                                        onClick={() =>
                                          void handleOpenImageAttachment(
                                            `msg-${msg.id}`,
                                            `/learning/messages/${msg.id}/attachment`,
                                            msg.attachmentName || "attachment"
                                          )
                                        }
                                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium disabled:opacity-50 ${
                                          isMe
                                            ? "bg-white/20 text-white hover:bg-white/30"
                                            : "bg-teal-50 text-teal-800 hover:bg-teal-100"
                                        }`}
                                      >
                                        <ImageIcon className="h-3.5 w-3.5" />
                                        {loadingAttachmentKey === `msg-${msg.id}`
                                          ? "กำลังเปิด..."
                                          : "ดูรูปภาพ"}
                                      </button>
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void authDownload(
                                          `/learning/messages/${msg.id}/attachment`,
                                          msg.attachmentName || "attachment"
                                        ).catch((err) =>
                                          pushToast(
                                            err instanceof Error
                                              ? err.message
                                              : "ดาวน์โหลดไฟล์แนบไม่สำเร็จ",
                                            "error"
                                          )
                                        )
                                      }
                                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${
                                        isMe
                                          ? "bg-teal-700/80 text-white hover:bg-teal-700"
                                          : "bg-slate-100 text-teal-800 hover:bg-slate-200"
                                      }`}
                                    >
                                      <Download className="h-3.5 w-3.5" />
                                      {msg.attachmentName || "ดาวน์โหลดไฟล์แนบ"}
                                    </button>
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <form
                      onSubmit={handleSendDirectMessage}
                      className="space-y-2"
                    >
                      {chatFile ? (
                        <div className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs text-teal-900">
                          <Paperclip className="h-3.5 w-3.5" />
                          <span className="max-w-[220px] truncate font-medium">
                            {chatFile.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => setChatFile(null)}
                            className="text-teal-700 hover:text-rose-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : null}

                      <div className="flex items-center gap-2">
                        <input
                          ref={chatFileInputRef}
                          type="file"
                          onChange={(e) =>
                            setChatFile(e.target.files?.[0] ?? null)
                          }
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => chatFileInputRef.current?.click()}
                          title="แนบไฟล์"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-teal-700"
                        >
                          <Paperclip className="h-4 w-4" />
                        </button>
                        <input
                          value={chatText}
                          onChange={(e) => setChatText(e.target.value)}
                          placeholder="พิมพ์ข้อความถึงคุณครูประจำวิชา..."
                          className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm outline-none focus:border-teal-500"
                        />
                        <button
                          type="submit"
                          disabled={
                            sendingChat || (!chatText.trim() && !chatFile)
                          }
                          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-teal-600 px-4 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                        >
                          {sendingChat ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Send className="h-4 w-4" />
                          )}
                          ส่ง
                        </button>
                      </div>
                    </form>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Material Inline Preview Modal */}
      <Modal
        open={previewMaterial !== null}
        onClose={() => {
          if (previewMaterial?.blobUrl) {
            window.URL.revokeObjectURL(previewMaterial.blobUrl);
          }
          setPreviewMaterial(null);
        }}
        title={previewMaterial?.material.title ?? "เปิดอ่านเอกสาร"}
        subtitle={previewMaterial?.material.fileName}
        maxWidth="max-w-4xl"
      >
        {previewMaterial ? (
          <div className="space-y-3">
            {previewMaterial.contentType.startsWith("image/") ? (
              <img
                src={previewMaterial.blobUrl}
                alt={previewMaterial.material.title}
                className="mx-auto max-h-[65vh] rounded-xl border border-slate-200 object-contain"
              />
            ) : previewMaterial.contentType.includes("pdf") ||
              previewMaterial.contentType.startsWith("text/") ? (
              <iframe
                src={previewMaterial.blobUrl}
                title={previewMaterial.material.title}
                className="h-[65vh] w-full rounded-xl border border-slate-200 bg-slate-50"
              />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
                <p>
                  ไฟล์ประเภท {previewMaterial.contentType}{" "}
                  ไม่รองรับการแสดงตัวอย่างในเบราว์เซอร์โดยตรง
                </p>
                {previewMaterial.material.extractedTextPreview ? (
                  <p className="mt-3 whitespace-pre-wrap rounded-lg bg-white p-3 text-left text-slate-700 ring-1 ring-slate-200">
                    {previewMaterial.material.extractedTextPreview}
                  </p>
                ) : null}
              </div>
            )}
            <div className="flex justify-end gap-2">
              {previewMaterial.material.canDownload ? (
                <button
                  type="button"
                  onClick={() =>
                    void handleDownloadMaterial(previewMaterial.material)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  ดาวน์โหลดไฟล์
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Request Material Access Modal */}
      <Modal
        open={accessReqMaterial !== null}
        onClose={() => setAccessReqMaterial(null)}
        title="ขอสิทธิ์เปิดอ่านเอกสาร"
        subtitle={accessReqMaterial?.title}
      >
        <form onSubmit={handleSubmitAccessRequest} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              เหตุผลที่ขอเปิดอ่านเอกสาร (ไม่บังคับ)
            </label>
            <textarea
              rows={3}
              value={accessReqReason}
              onChange={(e) => setAccessReqReason(e.target.value)}
              placeholder="เช่น ขอเปิดดูสไลด์ประกอบเพื่อทบทวนก่อนสอบ"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAccessReqMaterial(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submittingAccessReq}
              className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
            >
              {submittingAccessReq ? "กำลังส่งคำขอ..." : "ส่งคำขอถึงคุณครู"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Submit / Edit Assignment Modal */}
      <Modal
        open={submitModalAssignment !== null}
        onClose={() => setSubmitModalAssignment(null)}
        title={
          submitModalAssignment &&
          submissionsByAssignment[submitModalAssignment.id]
            ? "แก้ไขงานที่ส่ง"
            : "ส่งงานที่ได้รับมอบหมาย"
        }
        subtitle={submitModalAssignment?.title}
        maxWidth="max-w-xl"
      >
        {submitModalAssignment ? (
          <form onSubmit={handleSubmitAssignment} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                คำตอบ / อธิบายวิธีทำ
              </label>
              <textarea
                rows={5}
                value={submitTextAnswer}
                onChange={(e) => setSubmitTextAnswer(e.target.value)}
                placeholder="พิมพ์คำตอบหรือสรุปแนวคิดของคุณที่นี่..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                แนบไฟล์ประกอบงาน (ไม่บังคับ — PDF, รูปภาพ, Word, ฯลฯ)
              </label>
              <input
                type="file"
                onChange={(e) => setSubmitFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-teal-700"
              />
              {submissionsByAssignment[submitModalAssignment.id]?.hasFile &&
              !submitFile ? (
                <p className="mt-1 text-[11px] text-slate-500">
                  ไฟล์เดิมที่แนบไว้:{" "}
                  {submissionsByAssignment[submitModalAssignment.id]?.fileName}{" "}
                  (เลือกไฟล์ใหม่หากต้องการแทนที่)
                </p>
              ) : null}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubmitModalAssignment(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={submittingAssignment}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {submittingAssignment ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {submittingAssignment ? "กำลังส่งงาน..." : "ยืนยันการส่งงาน"}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* QR Code Scanner Modal */}
      {qrOpen ? (
        <QrScannerModal
          onDetected={handleQrDetected}
          onClose={() => setQrOpen(false)}
        />
      ) : null}

      {/* Image Lightbox for Materials & Attachments */}
      <ChatImageLightbox
        image={lightboxState?.image ?? null}
        onClose={closeLightbox}
        onDownload={
          lightboxState?.downloadPath
            ? () =>
                void authDownload(
                  lightboxState.downloadPath!,
                  lightboxState.downloadName || "image"
                ).catch((err) =>
                  pushToast(
                    err instanceof Error
                      ? err.message
                      : "ดาวน์โหลดรูปภาพไม่สำเร็จ",
                    "error"
                  )
                )
            : undefined
        }
      />
    </div>
  );
}
