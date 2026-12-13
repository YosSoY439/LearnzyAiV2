"use client";

import { useState } from "react";
import {
  BookMarked,
  CheckCircle2,
  HelpCircle,
  Image as ImageIcon,
  Lightbulb,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  Wand2,
  XCircle,
} from "lucide-react";
import { authFetch, formatDateTimeTh } from "@/lib/api";
import { triggerStudyCelebration } from "@/lib/backdropEvents";
import {
  playComboChime,
  playCorrectChime,
  playWrongTone,
} from "@/lib/studySounds";
import type {
  ActionType,
  ChatMessageView,
  CitationView,
  QuizAnswerResponse,
} from "@/lib/tutor-types";
import type { LightboxImage } from "@/components/ChatImageLightbox";
import { LearnZyMascotAvatar } from "@/components/LearnZyMascot";
import { useToast } from "@/components/Providers";
import { RichMarkdown } from "@/components/RichMarkdown";

const OPTION_LETTERS = ["ก", "ข", "ค", "ง", "จ"];

const SCAFFOLD_CHIPS: {
  action: ActionType;
  label: string;
  prompt: string;
  tone: string;
}[] = [
  {
    action: "HINT_MORE",
    label: "ขอคำใบ้เพิ่ม",
    prompt: "ขอคำใบ้เพิ่มอีกนิดได้ไหมครับ/ค่ะ",
    tone: "border-amber-200 bg-amber-50/80 text-amber-900 hover:bg-amber-100/80",
  },
  {
    action: "ANALOGY_MORE",
    label: "ขอยกตัวอย่างใกล้ตัวเพิ่ม",
    prompt: "ขอยกตัวอย่างใกล้ตัวเพิ่มเพื่อให้เห็นภาพชัดขึ้นหน่อยครับ/ค่ะ",
    tone: "border-sky-200 bg-sky-50/80 text-sky-900 hover:bg-sky-100/80",
  },
  {
    action: "SIMPLER_EXPLAIN",
    label: "อธิบายใหม่ง่ายกว่านี้",
    prompt: "ช่วยอธิบายใหม่แบบง่ายกว่านี้อีกนิดได้ไหมครับ/ค่ะ",
    tone: "border-teal-200 bg-teal-50/80 text-teal-900 hover:bg-teal-100/80",
  },
];

export function stripSocraticMarkupForSpeech(raw: string): string {
  return raw
    .replace(/==([^=\n]+)==/g, "$1")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^>\s*\[คิดต่อ\]\s*/gim, "คำถามชวนคิดต่อ: ")
    .replace(/^>\s*/gm, "")
    .replace(/^#{1,4}\s+/gm, "")
    .trim();
}

export function SocraticMessage({
  message,
  isLatestAssistant = false,
  isStreaming = false,
  disabled = false,
  personaAvatarAsset = null,
  personaName = null,
  onFeedbackUpdated,
  onQuizAnswered,
  onScaffoldAction,
  onFollowUpClick,
  onOpenImage,
  ttsSupported = false,
  isSpeaking = false,
  onToggleSpeak,
}: {
  message: ChatMessageView;
  isLatestAssistant?: boolean;
  isStreaming?: boolean;
  disabled?: boolean;
  personaAvatarAsset?: string | null;
  personaName?: string | null;
  onFeedbackUpdated?: (updated: ChatMessageView) => void;
  onQuizAnswered?: (messageId: number, res: QuizAnswerResponse) => void;
  onScaffoldAction?: (action: ActionType, prompt: string) => void;
  onFollowUpClick?: (prompt: string) => void;
  onOpenImage?: (image: LightboxImage) => void;
  ttsSupported?: boolean;
  isSpeaking?: boolean;
  onToggleSpeak?: (message: ChatMessageView) => void;
}) {
  const { pushToast } = useToast();
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [selectedQuizIdx, setSelectedQuizIdx] = useState<number | null>(null);
  const [quizResult, setQuizResult] = useState<QuizAnswerResponse | null>(null);
  const [expandedCitation, setExpandedCitation] = useState<CitationView | null>(
    null
  );

  const isUser = message.role.toUpperCase() === "USER";

  const handleFeedback = async (rating: "UP" | "DOWN") => {
    if (submittingFeedback || isStreaming || message.id <= 0) return;
    setSubmittingFeedback(true);
    try {
      const updated = await authFetch<ChatMessageView>(
        `/tutor/messages/${message.id}/feedback`,
        {
          method: "POST",
          body: JSON.stringify({ rating }),
        }
      );
      onFeedbackUpdated?.(updated);
      pushToast(
        rating === "UP"
          ? "ขอบคุณสำหรับกำลังใจให้พี่ LZ"
          : "รับทราบแล้ว พี่ LZ จะปรับคำอธิบายให้เข้าใจง่ายขึ้น",
        "info"
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ส่งความเห็นไม่สำเร็จ",
        "error"
      );
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const handleQuizOptionClick = async (idx: number) => {
    if (
      submittingQuiz ||
      message.quizAnswered ||
      quizResult ||
      isStreaming ||
      message.id <= 0
    ) {
      return;
    }
    setSelectedQuizIdx(idx);
    setSubmittingQuiz(true);
    try {
      const res = await authFetch<QuizAnswerResponse>(
        `/tutor/messages/${message.id}/quiz-answer`,
        {
          method: "POST",
          body: JSON.stringify({ selectedIndex: idx }),
        }
      );
      setQuizResult(res);
      onQuizAnswered?.(message.id, res);
      if (res.correct) {
        const newCombo = res.progress?.combo ?? 1;
        if (newCombo >= 2) {
          playComboChime(newCombo);
        } else {
          playCorrectChime();
        }
        triggerStudyCelebration("small");
        pushToast(`ตอบถูก! ได้รับ +${res.xpEarned} XP`, "success");
      } else {
        playWrongTone();
        if (res.reviewItemAdded) {
          pushToast(
            "บันทึกหัวข้อนี้ลงคลังทบทวนจุดอ่อนให้แล้ว ลองอ่านคำอธิบายกันนะ",
            "info"
          );
        }
      }
    } catch (err) {
      setSelectedQuizIdx(null);
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถส่งคำตอบควิซได้",
        "error"
      );
    } finally {
      setSubmittingQuiz(false);
    }
  };

  if (isUser) {
    const imgSrc = message.imageDataUrl || null;
    const imgName = message.imageName || "รูปโจทย์";

    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-teal-600 px-4 py-3 text-sm leading-relaxed text-white shadow-xs sm:max-w-[75%]">
          {imgSrc ? (
            <button
              type="button"
              onClick={() =>
                onOpenImage?.({
                  src: imgSrc,
                  name: imgName,
                  messageId: message.id > 0 ? message.id : undefined,
                })
              }
              title="คลิกเพื่อดูรูปขนาดเต็ม"
              className="group mb-2.5 block overflow-hidden rounded-xl bg-teal-700/60 ring-1 ring-white/25 transition hover:ring-white/60"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imgSrc}
                alt={imgName}
                className="max-h-48 w-full max-w-[260px] object-cover transition duration-200 group-hover:scale-[1.02]"
              />
              <span className="flex items-center justify-between gap-2 bg-teal-800/75 px-2.5 py-1 text-[11px] text-teal-50">
                <span className="inline-flex min-w-0 items-center gap-1 truncate">
                  <ImageIcon className="h-3 w-3 shrink-0" />
                  <span className="truncate">{imgName}</span>
                </span>
                <span className="shrink-0 text-[10px] opacity-85">ขยายดู</span>
              </span>
            </button>
          ) : message.imageName ? (
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-teal-700/80 px-2.5 py-1 text-xs text-teal-50">
              <ImageIcon className="h-3.5 w-3.5 shrink-0" />
              <span>แนบรูปโจทย์: {message.imageName}</span>
            </div>
          ) : null}

          <p className="whitespace-pre-wrap break-words">{message.content}</p>
          <p className="mt-1.5 text-right text-[10px] text-teal-100/90">
            {formatDateTimeTh(message.createdAt)}
          </p>
        </div>
      </div>
    );
  }

  const quiz = message.quickQuiz;
  const quizLocked = message.quizAnswered || quizResult !== null;
  const resolvedCorrect =
    quizResult !== null ? quizResult.correct : message.quizCorrect;
  const resolvedCorrectIndex =
    quizResult !== null ? quizResult.correctIndex : quiz?.correctIndex;

  const showScaffolding =
    isLatestAssistant &&
    !isStreaming &&
    (Boolean(onScaffoldAction) ||
      (Boolean(onFollowUpClick) &&
        message.followUpPrompts &&
        message.followUpPrompts.length > 0));

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="w-full max-w-[94%] space-y-3 rounded-2xl rounded-tl-sm border border-slate-200/90 bg-white p-4 shadow-xs sm:max-w-[85%]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {personaAvatarAsset ? (
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-teal-50 ring-1 ring-teal-200/80">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={personaAvatarAsset}
                  alt={personaName || "พี่ LZ"}
                  className="h-full w-full object-cover"
                />
              </span>
            ) : (
              <LearnZyMascotAvatar size={28} />
            )}
            <span className="text-xs font-bold text-slate-800">
              {personaName ? `${personaName} (พี่ LZ)` : "พี่ LZ ติวเตอร์ชวนคิด"}
            </span>
            {message.pivoted ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900 ring-1 ring-inset ring-amber-300">
                <RefreshCw className="h-3 w-3 text-amber-700" />
                สุ่มปรับโจทย์ใหม่
              </span>
            ) : null}
            {message.weakTopic ? (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                หัวข้อ: {message.weakTopic}
              </span>
            ) : null}
          </div>
          <span className="text-[10px] text-slate-400">
            {isStreaming ? "กำลังพิมพ์คำอธิบาย..." : formatDateTimeTh(message.createdAt)}
          </span>
        </div>

        {/* V1 Yellow Anti-Cheat Risk Banner */}
        {message.riskWarning ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-yellow-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950 shadow-xs">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-amber-900">
                  แจ้งเตือนการเรียนรู้แบบชวนคิด
                </span>
                {message.pivoted ? (
                  <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                    สุ่มปรับโจทย์ใหม่
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-amber-900">{message.riskWarning}</p>
            </div>
          </div>
        ) : null}

        {/* Rich Markdown Socratic Content */}
        <div className="min-w-0 break-words">
          <RichMarkdown content={message.content || ""} />
          {isStreaming ? (
            <span
              className="mt-1 inline-block h-4 w-2 animate-pulse rounded-xs bg-teal-500 align-middle"
              aria-hidden="true"
            />
          ) : null}
        </div>

        {/* Inline Quick Quiz Card */}
        {!isStreaming && quiz && quiz.options && quiz.options.length > 0 ? (
          <div className="rounded-xl border border-teal-200/80 bg-teal-50/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-teal-800">
                <HelpCircle className="h-4 w-4 text-teal-600" />
                <span>Quick Quiz เช็กความเข้าใจ</span>
              </div>
              {quiz.topic ? (
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-teal-700 ring-1 ring-teal-200">
                  {quiz.topic}
                </span>
              ) : null}
            </div>

            <p className="mt-2 text-sm font-semibold text-slate-900">
              {quiz.question}
            </p>

            <div className="mt-2.5 grid grid-cols-1 gap-2">
              {quiz.options.map((opt, idx) => {
                const isSelected = selectedQuizIdx === idx;
                const isCorrectOpt =
                  quizLocked && resolvedCorrectIndex === idx;
                const isWrongSelected =
                  quizLocked && isSelected && resolvedCorrect === false;

                let btnClass =
                  "border-slate-200 bg-white text-slate-700 hover:border-teal-400 hover:bg-teal-50/60";
                if (quizLocked) {
                  if (isCorrectOpt) {
                    btnClass =
                      "border-emerald-400 bg-emerald-50 text-emerald-900 font-medium";
                  } else if (isWrongSelected) {
                    btnClass =
                      "animate-quiz-shake border-rose-300 bg-rose-50 text-rose-900";
                  } else {
                    btnClass =
                      "border-slate-200 bg-slate-50/70 text-slate-500";
                  }
                } else if (isSelected) {
                  btnClass = "border-teal-500 bg-teal-50 text-teal-900";
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={quizLocked || submittingQuiz}
                    onClick={() => handleQuizOptionClick(idx)}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition disabled:cursor-default ${btnClass}`}
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-700">
                      {OPTION_LETTERS[idx] ?? idx + 1}
                    </span>
                    <span className="flex-1 leading-relaxed">{opt}</span>
                    {isCorrectOpt ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : null}
                    {isWrongSelected ? (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {quizLocked ? (
              <div
                className={`mt-3 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
                  resolvedCorrect
                    ? "border-emerald-200 bg-emerald-50/90 text-emerald-900"
                    : "border-amber-200 bg-amber-50/90 text-amber-950"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                  <span>
                    {resolvedCorrect
                      ? "เยี่ยมมาก! ตอบถูกต้อง"
                      : "ยังไม่ตรงนะ ลองดูเหตุผลด้านล่างได้เลย"}
                  </span>
                  {quizResult ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-teal-700 ring-1 ring-teal-200">
                      <Sparkles className="h-3 w-3 text-amber-500" />+
                      {quizResult.xpEarned} XP
                    </span>
                  ) : null}
                </div>
                {quizResult?.explanation || quiz.explanation ? (
                  <p className="mt-1">
                    {quizResult?.explanation || quiz.explanation}
                  </p>
                ) : null}
                {quizResult?.reviewItemAdded ? (
                  <p className="mt-1.5 font-medium text-amber-800">
                    • บันทึกหัวข้อนี้เข้าสู่ “คลังทบทวนจุดอ่อน (Review Deck)”
                    เรียบร้อยแล้ว
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Teacher Material Citations */}
        {!isStreaming && message.citations && message.citations.length > 0 ? (
          <div className="border-t border-slate-100 pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                <BookMarked className="h-3.5 w-3.5" />
                อ้างอิงเอกสารครู:
              </span>
              {message.citations.map((cit, i) => {
                const isOpen =
                  expandedCitation?.materialId === cit.materialId &&
                  expandedCitation?.snippet === cit.snippet;
                return (
                  <button
                    key={`${cit.materialId}-${i}`}
                    type="button"
                    onClick={() => setExpandedCitation(isOpen ? null : cit)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                      isOpen
                        ? "bg-teal-100 text-teal-800 ring-1 ring-teal-300"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                    }`}
                  >
                    <span>{cit.title}</span>
                  </button>
                );
              })}
            </div>
            {expandedCitation ? (
              <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">
                  {expandedCitation.title}
                </p>
                <p className="mt-1 leading-relaxed">
                  {expandedCitation.snippet}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Footer actions: Feedback + TTS */}
        {!isStreaming ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-400">
                คำอธิบายนี้ช่วยได้ไหม?
              </span>
              <button
                type="button"
                disabled={submittingFeedback}
                onClick={() => handleFeedback("UP")}
                aria-label="ถูกใจคำอธิบายนี้"
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition ${
                  message.feedback === "UP"
                    ? "bg-teal-50 font-semibold text-teal-700 ring-1 ring-teal-200"
                    : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                }`}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                <span>เข้าใจง่าย</span>
              </button>
              <button
                type="button"
                disabled={submittingFeedback}
                onClick={() => handleFeedback("DOWN")}
                aria-label="อยากให้อธิบายเพิ่มเติม"
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition ${
                  message.feedback === "DOWN"
                    ? "bg-amber-50 font-semibold text-amber-800 ring-1 ring-amber-200"
                    : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                }`}
              >
                <ThumbsDown className="h-3.5 w-3.5" />
                <span>ยังงงอยู่</span>
              </button>
            </div>

            {onToggleSpeak ? (
              <button
                type="button"
                disabled={!ttsSupported}
                onClick={() => onToggleSpeak(message)}
                title={
                  ttsSupported
                    ? isSpeaking
                      ? "หยุดอ่านออกเสียง"
                      : "ฟังเสียงพี่ LZ อ่านคำอธิบาย"
                    : "เบราว์เซอร์นี้ไม่รองรับการอ่านออกเสียง"
                }
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  isSpeaking
                    ? "bg-teal-600 font-medium text-white"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                }`}
              >
                {isSpeaking ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5" />
                    <span>หยุดฟัง</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>ฟังเสียง</span>
                  </>
                )}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* V1 Per-turn Scaffolding Chips + Follow-up Prompts below the LATEST assistant message */}
      {showScaffolding ? (
        <div className="w-full max-w-[94%] space-y-2 pl-1 sm:max-w-[85%]">
          {onScaffoldAction ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {SCAFFOLD_CHIPS.map((chip) => (
                <button
                  key={chip.action}
                  type="button"
                  disabled={disabled}
                  onClick={() => onScaffoldAction(chip.action, chip.prompt)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold shadow-2xs transition disabled:opacity-50 ${chip.tone}`}
                >
                  {chip.action === "HINT_MORE" ? (
                    <Lightbulb className="h-3.5 w-3.5" />
                  ) : chip.action === "ANALOGY_MORE" ? (
                    <Sparkles className="h-3.5 w-3.5" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  <span>{chip.label}</span>
                </button>
              ))}
            </div>
          ) : null}

          {onFollowUpClick &&
          message.followUpPrompts &&
          message.followUpPrompts.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-400">
                ชวนถามต่อ:
              </span>
              {message.followUpPrompts.map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={disabled}
                  onClick={() => onFollowUpClick(prompt)}
                  className="cosmo-action-chip rounded-full px-3 py-1 text-[11px] font-medium disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
