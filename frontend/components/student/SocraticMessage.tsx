"use client";

import { useState, type ReactNode } from "react";
import {
  BookMarked,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { authFetch, formatDateTimeTh } from "@/lib/api";
import type {
  ChatMessageView,
  CitationView,
  QuizAnswerResponse,
} from "@/lib/tutor-types";
import { useToast } from "@/components/Providers";

const HIGHLIGHT_PILL_STYLES = [
  "bg-teal-50 text-teal-800 ring-teal-200/80",
  "bg-amber-50 text-amber-800 ring-amber-200/80",
  "bg-sky-50 text-sky-800 ring-sky-200/80",
  "bg-violet-50 text-violet-800 ring-violet-200/80",
];

const OPTION_LETTERS = ["ก", "ข", "ค", "ง", "จ"];

function renderInlineFormatting(
  text: string,
  highlightCounter: { current: number },
  keyPrefix: string
): ReactNode[] {
  // Match ==highlight== or **bold**
  const tokenRegex = /(==[^=\n]+==|\*\*[^*\n]+\*\*)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith("==") && part.endsWith("==") && part.length > 4) {
      const inner = part.slice(2, -2).trim();
      const styleIdx = highlightCounter.current % HIGHLIGHT_PILL_STYLES.length;
      highlightCounter.current += 1;
      return (
        <span
          key={`${keyPrefix}-hl-${idx}`}
          className={`mx-0.5 inline-flex items-center rounded-md px-1.5 py-0.5 text-[0.92em] font-semibold ring-1 ring-inset ${HIGHLIGHT_PILL_STYLES[styleIdx]}`}
        >
          {inner}
        </span>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      const inner = part.slice(2, -2);
      return (
        <strong
          key={`${keyPrefix}-b-${idx}`}
          className="font-semibold text-slate-900"
        >
          {inner}
        </strong>
      );
    }
    return <span key={`${keyPrefix}-t-${idx}`}>{part}</span>;
  });
}

interface ParsedBlock {
  type: "paragraph" | "callout";
  lines: string[];
}

function parseSocraticContent(raw: string): ParsedBlock[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const blocks: ParsedBlock[] = [];
  let currentBlock: ParsedBlock | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    const isThinkCallout =
      /^>\s*\[คิดต่อ\]/i.test(trimmed) ||
      (currentBlock?.type === "callout" && trimmed.startsWith(">"));

    if (isThinkCallout) {
      const cleaned = trimmed
        .replace(/^>\s*\[คิดต่อ\]\s*:?\s*/i, "")
        .replace(/^>\s*/, "")
        .trim();
      if (currentBlock?.type === "callout") {
        if (cleaned) currentBlock.lines.push(cleaned);
      } else {
        currentBlock = { type: "callout", lines: cleaned ? [cleaned] : [] };
        blocks.push(currentBlock);
      }
      continue;
    }

    if (!trimmed) {
      currentBlock = null;
      continue;
    }

    if (currentBlock?.type === "paragraph") {
      currentBlock.lines.push(line);
    } else {
      currentBlock = { type: "paragraph", lines: [line] };
      blocks.push(currentBlock);
    }
  }

  return blocks;
}

export function stripSocraticMarkupForSpeech(raw: string): string {
  return raw
    .replace(/==([^=\n]+)==/g, "$1")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/^>\s*\[คิดต่อ\]\s*/gim, "คำถามชวนคิดต่อ: ")
    .replace(/^>\s*/gm, "")
    .trim();
}

export function SocraticMessage({
  message,
  onFeedbackUpdated,
  onQuizAnswered,
  ttsSupported = false,
  isSpeaking = false,
  onToggleSpeak,
}: {
  message: ChatMessageView;
  onFeedbackUpdated?: (updated: ChatMessageView) => void;
  onQuizAnswered?: (messageId: number, res: QuizAnswerResponse) => void;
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
  const highlightCounter = { current: 0 };
  const blocks = parseSocraticContent(message.content || "");

  const handleFeedback = async (rating: "UP" | "DOWN") => {
    if (submittingFeedback) return;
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
    if (submittingQuiz || message.quizAnswered || quizResult) return;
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
        pushToast(`ตอบถูก! ได้รับ +${res.xpEarned} XP`, "success");
      } else if (res.reviewItemAdded) {
        pushToast(
          "บันทึกหัวข้อนี้ลงคลังทบทวนจุดอ่อนให้แล้ว ลองอ่านคำอธิบายกันนะ",
          "info"
        );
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
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-teal-600 px-4 py-3 text-sm leading-relaxed text-white shadow-xs sm:max-w-[75%]">
          {message.imageName ? (
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-teal-700/80 px-2.5 py-1 text-xs text-teal-50">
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

  return (
    <div className="flex justify-start">
      <div className="w-full max-w-[92%] space-y-3 rounded-2xl rounded-tl-sm border border-slate-200/90 bg-white p-4 shadow-xs sm:max-w-[84%]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-teal-600 text-[11px] font-bold text-white">
              LZ
            </span>
            <span className="text-xs font-semibold text-slate-800">
              พี่ LZ ติวเตอร์ชวนคิด
            </span>
            {message.weakTopic ? (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                หัวข้อ: {message.weakTopic}
              </span>
            ) : null}
          </div>
          <span className="text-[10px] text-slate-400">
            {formatDateTimeTh(message.createdAt)}
          </span>
        </div>

        {/* Parsed Socratic content */}
        <div className="space-y-2.5 text-sm leading-relaxed text-slate-700">
          {blocks.map((block, bIdx) => {
            if (block.type === "callout") {
              return (
                <div
                  key={`b-${bIdx}`}
                  className="rounded-xl border border-amber-200/90 bg-amber-50/85 px-3.5 py-3 text-amber-950"
                >
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-amber-800">
                    <Lightbulb className="h-4 w-4 text-amber-600" />
                    <span>ชวนคิดต่อ</span>
                  </div>
                  <div className="space-y-1 text-sm leading-relaxed">
                    {block.lines.map((line, lIdx) => (
                      <p key={`c-${bIdx}-${lIdx}`} className="break-words">
                        {renderInlineFormatting(
                          line,
                          highlightCounter,
                          `c-${bIdx}-${lIdx}`
                        )}
                      </p>
                    ))}
                  </div>
                </div>
              );
            }

            return (
              <div key={`b-${bIdx}`} className="space-y-1">
                {block.lines.map((line, lIdx) => (
                  <p
                    key={`p-${bIdx}-${lIdx}`}
                    className="whitespace-pre-wrap break-words"
                  >
                    {renderInlineFormatting(
                      line,
                      highlightCounter,
                      `p-${bIdx}-${lIdx}`
                    )}
                  </p>
                ))}
              </div>
            );
          })}
        </div>

        {/* Inline Quick Quiz Card */}
        {quiz && quiz.options && quiz.options.length > 0 ? (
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
                      "border-rose-300 bg-rose-50 text-rose-900";
                  } else {
                    btnClass =
                      "border-slate-200 bg-slate-50/70 text-slate-500";
                  }
                } else if (isSelected) {
                  btnClass =
                    "border-teal-500 bg-teal-50 text-teal-900";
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
                {(quizResult?.explanation || quiz.explanation) ? (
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
        {message.citations && message.citations.length > 0 ? (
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
                    onClick={() =>
                      setExpandedCitation(isOpen ? null : cit)
                    }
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400">คำอธิบายนี้ช่วยได้ไหม?</span>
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
      </div>
    </div>
  );
}
