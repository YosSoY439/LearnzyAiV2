"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  Bot,
  CheckCircle2,
  Circle,
  Flame,
  ImagePlus,
  ListChecks,
  Loader2,
  MessageSquarePlus,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { authFetch, formatDateTimeTh } from "@/lib/api";
import type {
  AssignmentView,
  ClassroomView,
  UnitView,
} from "@/lib/learning-types";
import type {
  BossBattleAnswerResponse,
  BossBattleView,
  ChatMessageView,
  ChatRequest,
  ChatResponse,
  ChatSessionView,
  QuizAnswerResponse,
  StudentGoalView,
  StudentProgressView,
  TutorActionType,
  TutorDeepLinkContext,
} from "@/lib/tutor-types";
import type { AuthUser } from "@/lib/types";
import { useToast } from "@/components/Providers";
import { EmptyState, Modal } from "@/components/ui";
import {
  SocraticMessage,
  stripSocraticMarkupForSpeech,
} from "./SocraticMessage";

interface BrowserSpeechRecognitionEvent {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const OPTION_LETTERS = ["ก", "ข", "ค", "ง", "จ"];

export function TutorChatTab({
  user,
  deepLinkContext,
  onClearDeepLink,
  onGoToUnits,
}: {
  user: AuthUser;
  deepLinkContext?: TutorDeepLinkContext | null;
  onClearDeepLink?: () => void;
  onGoToUnits?: () => void;
}) {
  const { pushToast } = useToast();

  // Classrooms & context
  const [classrooms, setClassrooms] = useState<ClassroomView[]>([]);
  const [loadingClassrooms, setLoadingClassrooms] = useState(true);
  const [selectedClassroomId, setSelectedClassroomId] = useState<number | null>(
    null
  );
  const [units, setUnits] = useState<UnitView[]>([]);
  const [assignments, setAssignments] = useState<AssignmentView[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<number | null>(null);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<
    number | null
  >(null);
  const [assignmentBannerTitle, setAssignmentBannerTitle] = useState<
    string | null
  >(null);

  // Gamification & sessions
  const [progress, setProgress] = useState<StudentProgressView | null>(null);
  const [sessions, setSessions] = useState<ChatSessionView[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // Composer state
  const [input, setInput] = useState("");
  const [selectedAction, setSelectedAction] = useState<TutorActionType | null>(
    null
  );
  const [sending, setSending] = useState(false);
  const [turnWarning, setTurnWarning] = useState<string | null>(null);

  // Image attachment state
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Voice Mode (STT + TTS)
  const [sttSupported, setSttSupported] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<number | null>(
    null
  );
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  // Non-intrusive behavior telemetry refs
  const turnStartRef = useRef<number | null>(null);
  const pastedThisTurnRef = useRef(false);
  const pastedCharsRef = useRef(0);
  const editCountRef = useRef(0);
  const tabSwitchCountRef = useRef(0);
  const awaySecondsRef = useRef(0);
  const hiddenAtRef = useRef<number | null>(null);

  // Boss Battle Modal state
  const [bossOpen, setBossOpen] = useState(false);
  const [bossHistory, setBossHistory] = useState<BossBattleView[]>([]);
  const [loadingBossHistory, setLoadingBossHistory] = useState(false);
  const [bossTopicInput, setBossTopicInput] = useState("");
  const [startingBoss, setStartingBoss] = useState(false);
  const [activeBattle, setActiveBattle] = useState<BossBattleView | null>(null);
  const [answeringBoss, setAnsweringBoss] = useState(false);
  const [lastBossFeedback, setLastBossFeedback] =
    useState<BossBattleAnswerResponse | null>(null);

  // Learning Goals Modal state
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [goals, setGoals] = useState<StudentGoalView[]>([]);
  const [loadingGoals, setLoadingGoals] = useState(false);
  const [newGoalTitle, setNewGoalTitle] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<number | null>(null);
  const [editingGoalTitle, setEditingGoalTitle] = useState("");

  const deepLinkRef = useRef<TutorDeepLinkContext | null | undefined>(
    deepLinkContext
  );
  deepLinkRef.current = deepLinkContext;

  const resetTelemetry = useCallback(() => {
    turnStartRef.current = null;
    pastedThisTurnRef.current = false;
    pastedCharsRef.current = 0;
    editCountRef.current = 0;
    tabSwitchCountRef.current = 0;
    awaySecondsRef.current = 0;
    hiddenAtRef.current = null;
  }, []);

  // Detect Web Speech API capabilities
  useEffect(() => {
    setSttSupported(getSpeechRecognitionCtor() !== null);
    setTtsSupported(
      typeof window !== "undefined" && "speechSynthesis" in window
    );
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Track visibilitychange for non-intrusive telemetry
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
        tabSwitchCountRef.current += 1;
      } else if (hiddenAtRef.current !== null) {
        const deltaSec = Math.max(
          0,
          Math.round((Date.now() - hiddenAtRef.current) / 1000)
        );
        awaySecondsRef.current += deltaSec;
        hiddenAtRef.current = null;
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  // Load approved classrooms
  const loadClassrooms = useCallback(async () => {
    setLoadingClassrooms(true);
    try {
      const list = await authFetch<ClassroomView[]>("/learning/classrooms");
      const approved = list.filter((c) => c.membershipStatus === "APPROVED");
      setClassrooms(approved);
      setSelectedClassroomId((prev) => {
        const dlCid = deepLinkRef.current?.classroomId;
        if (dlCid && approved.some((c) => c.id === dlCid)) {
          return dlCid;
        }
        if (prev && approved.some((c) => c.id === prev)) return prev;
        return approved[0]?.id ?? null;
      });
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "โหลดรายชื่อห้องเรียนไม่สำเร็จ",
        "error"
      );
    } finally {
      setLoadingClassrooms(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadClassrooms();
  }, [loadClassrooms]);

  // Apply external deep-link context from UnitsAssignmentsTab
  useEffect(() => {
    if (!deepLinkContext) return;
    setSelectedClassroomId(deepLinkContext.classroomId);
    setSelectedUnitId(deepLinkContext.unitId ?? null);
    setSelectedAssignmentId(deepLinkContext.assignmentId ?? null);
    setAssignmentBannerTitle(deepLinkContext.assignmentTitle ?? null);
    setActiveSessionId(null);
    setMessages([]);
    setTurnWarning(null);
    if (deepLinkContext.initialPrompt) {
      setInput(deepLinkContext.initialPrompt);
    } else if (deepLinkContext.assignmentTitle) {
      setInput(
        `ช่วยชวนคิดแนวทางการทำงาน "${deepLinkContext.assignmentTitle}" ทีละขั้นหน่อยได้ไหมครับ/ค่ะ`
      );
    }
    window.setTimeout(() => textareaRef.current?.focus(), 100);
  }, [deepLinkContext]);

  // Load classroom-scoped units, assignments, progress, sessions, goals
  const loadClassroomData = useCallback(
    async (classroomId: number) => {
      setLoadingSessions(true);
      try {
        const [unitList, assignList, prog, sessList, goalList] =
          await Promise.all([
            authFetch<UnitView[]>(`/learning/classrooms/${classroomId}/units`),
            authFetch<AssignmentView[]>(
              `/learning/classrooms/${classroomId}/assignments`
            ),
            authFetch<StudentProgressView>(
              `/tutor/progress?classroomId=${classroomId}`
            ),
            authFetch<ChatSessionView[]>(
              `/tutor/sessions?classroomId=${classroomId}`
            ),
            authFetch<StudentGoalView[]>(
              `/tutor/goals?classroomId=${classroomId}`
            ),
          ]);
        setUnits(unitList);
        setAssignments(assignList);
        setProgress(prog);
        setSessions(sessList);
        setGoals(goalList);

        // Auto-select latest session only if not arriving with a deep link
        if (!deepLinkRef.current && sessList.length > 0) {
          setActiveSessionId((prev) =>
            prev && sessList.some((s) => s.id === prev) ? prev : sessList[0].id
          );
        } else if (sessList.length === 0) {
          setActiveSessionId(null);
          setMessages([]);
        }
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : "โหลดข้อมูลห้องติวไม่สำเร็จ",
          "error"
        );
      } finally {
        setLoadingSessions(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    if (!selectedClassroomId) return;
    void loadClassroomData(selectedClassroomId);
  }, [selectedClassroomId, loadClassroomData]);

  // Load messages when activeSessionId changes
  useEffect(() => {
    if (!activeSessionId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setLoadingMessages(true);
    authFetch<ChatMessageView[]>(`/tutor/sessions/${activeSessionId}/messages`)
      .then((list) => {
        if (!cancelled) {
          setMessages(list);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          pushToast(
            err instanceof Error ? err.message : "โหลดประวัติข้อความไม่สำเร็จ",
            "error"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSessionId, pushToast]);

  // Auto-scroll to bottom when messages update
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  const selectedClassroom = useMemo(
    () => classrooms.find((c) => c.id === selectedClassroomId) ?? null,
    [classrooms, selectedClassroomId]
  );

  const latestFollowUps = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (
        m.role.toUpperCase() === "ASSISTANT" &&
        m.followUpPrompts &&
        m.followUpPrompts.length > 0
      ) {
        return m.followUpPrompts;
      }
    }
    return [];
  }, [messages]);

  const handleNewChat = async () => {
    if (!selectedClassroomId) return;
    try {
      const created = await authFetch<ChatSessionView>("/tutor/sessions", {
        method: "POST",
        body: JSON.stringify({
          classroomId: selectedClassroomId,
          unitId: selectedUnitId,
          assignmentId: selectedAssignmentId,
          title: assignmentBannerTitle
            ? `ชวนคิด: ${assignmentBannerTitle}`
            : "บทสนทนาติวพี่ LZ ใหม่",
          mode: "SOCRATIC",
          studentName: user.displayName,
        }),
      });
      setSessions((prev) => [created, ...prev]);
      setActiveSessionId(created.id);
      setMessages([]);
      setTurnWarning(null);
      resetTelemetry();
      textareaRef.current?.focus();
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "สร้างห้องสนทนาใหม่ไม่สำเร็จ",
        "error"
      );
    }
  };

  const handleDeleteSession = async (sessionId: number) => {
    try {
      await authFetch(`/tutor/sessions/${sessionId}`, { method: "DELETE" });
      setSessions((prev) => {
        const next = prev.filter((s) => s.id !== sessionId);
        if (activeSessionId === sessionId) {
          setActiveSessionId(next[0]?.id ?? null);
          if (next.length === 0) setMessages([]);
        }
        return next;
      });
      pushToast("ลบบทสนทนาเรียบร้อยแล้ว", "info");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ลบบทสนทนาไม่สำเร็จ",
        "error"
      );
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      pushToast("กรุณาเลือกไฟล์รูปภาพเท่านั้น", "error");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      pushToast("ขนาดรูปภาพต้องไม่เกิน 5 MB", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = dataUrl.indexOf(",");
      const rawBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      setImagePreview(dataUrl);
      setImageBase64(rawBase64);
      setImageMimeType(file.type || "image/png");
      setImageName(file.name);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const clearImage = () => {
    setImagePreview(null);
    setImageBase64(null);
    setImageMimeType(null);
    setImageName(null);
  };

  const sendMessage = async (
    overrideText?: string,
    overrideAction?: TutorActionType | null
  ) => {
    if (!selectedClassroomId || sending) return;
    const text = (overrideText ?? input).trim();
    if (!text) return;

    const actionToSend =
      overrideAction !== undefined ? overrideAction : selectedAction;

    const durationSec = turnStartRef.current
      ? Math.max(1, Math.round((Date.now() - turnStartRef.current) / 1000))
      : 1;

    const payload: ChatRequest = {
      sessionId: activeSessionId,
      classroomId: selectedClassroomId,
      unitId: selectedUnitId,
      assignmentId: selectedAssignmentId,
      message: text,
      actionType: actionToSend ?? undefined,
      studentInterests: user.interests || undefined,
      studentName: user.displayName,
      imageBase64: imageBase64 ?? undefined,
      imageMimeType: imageMimeType ?? undefined,
      imageName: imageName ?? undefined,
      pastedThisTurn: pastedThisTurnRef.current,
      pastedCharsThisTurn: pastedCharsRef.current,
      turnEditCount: editCountRef.current,
      turnDurationSeconds: durationSec,
      turnTabSwitchCount: tabSwitchCountRef.current,
      turnAwaySeconds: awaySecondsRef.current,
    };

    setSending(true);
    setTurnWarning(null);
    try {
      const res = await authFetch<ChatResponse>("/tutor/chat", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setActiveSessionId(res.session.id);
      setSessions((prev) => {
        const exists = prev.some((s) => s.id === res.session.id);
        if (exists) {
          return [
            res.session,
            ...prev.filter((s) => s.id !== res.session.id),
          ];
        }
        return [res.session, ...prev];
      });
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
      setProgress(res.progress);
      if (res.warning) {
        setTurnWarning(res.warning);
      }
      setInput("");
      setSelectedAction(null);
      clearImage();
      resetTelemetry();
      if (deepLinkContext) {
        onClearDeepLink?.();
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ไม่สามารถส่งข้อความถึงพี่ LZ ได้",
        "error"
      );
    } finally {
      setSending(false);
    }
  };

  const handleQuickAction = (action: TutorActionType) => {
    if (input.trim()) {
      setSelectedAction((prev) => (prev === action ? null : action));
      return;
    }
    if (action === "PRACTICE") {
      void sendMessage(
        "อยากลองทำโจทย์ฝึกคิดทีละขั้นในบทเรียนนี้ครับ/ค่ะ",
        "PRACTICE"
      );
    } else if (action === "QUICK_QUIZ") {
      void sendMessage(
        "ช่วยออก Quick Quiz เช็กความเข้าใจในเรื่องนี้ให้หน่อยครับ/ค่ะ",
        "QUICK_QUIZ"
      );
    } else {
      setSelectedAction("ASK_QUESTION");
      textareaRef.current?.focus();
    }
  };

  const handleToggleVoiceInput = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      pushToast(
        "เบราว์เซอร์นี้ไม่รองรับการรับเสียงพูด (แนะนำ Chrome หรือ Edge)",
        "info"
      );
      return;
    }
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const recognition = new Ctor();
    recognition.lang = "th-TH";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0]?.transcript ?? "";
      }
      if (transcript.trim()) {
        if (!turnStartRef.current) turnStartRef.current = Date.now();
        editCountRef.current += 1;
        setInput((prev) =>
          prev.trim() ? `${prev.trim()} ${transcript.trim()}` : transcript.trim()
        );
      }
    };
    recognition.onerror = () => {
      setListening(false);
      pushToast("ไม่สามารถรับเสียงได้ กรุณาตรวจสอบสิทธิ์ไมโครโฟน", "error");
    };
    recognition.onend = () => {
      setListening(false);
    };
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleToggleSpeak = (msg: ChatMessageView) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      pushToast("เบราว์เซอร์นี้ไม่รองรับการอ่านออกเสียง", "info");
      return;
    }
    if (speakingMessageId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleanText = stripSocraticMarkupForSpeech(msg.content);
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = "th-TH";
    const voices = window.speechSynthesis.getVoices();
    const thaiVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith("th")
    );
    if (thaiVoice) {
      utterance.voice = thaiVoice;
    }
    utterance.onend = () => setSpeakingMessageId(null);
    utterance.onerror = () => setSpeakingMessageId(null);
    setSpeakingMessageId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleFeedbackUpdated = (updated: ChatMessageView) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === updated.id ? updated : m))
    );
  };

  const handleQuizAnswered = (messageId: number, res: QuizAnswerResponse) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, quizAnswered: true, quizCorrect: res.correct }
          : m
      )
    );
    setProgress(res.progress);
  };

  // Boss Battle handlers
  const openBossBattleModal = async () => {
    if (!selectedClassroomId) return;
    setBossOpen(true);
    setActiveBattle(null);
    setLastBossFeedback(null);
    setLoadingBossHistory(true);
    try {
      const history = await authFetch<BossBattleView[]>(
        `/tutor/boss-battle/history?classroomId=${selectedClassroomId}`
      );
      setBossHistory(history);
      const ongoing = history.find((b) => !b.completed);
      if (ongoing) {
        setActiveBattle(ongoing);
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "โหลดประวัติ Boss Battle ไม่สำเร็จ",
        "error"
      );
    } finally {
      setLoadingBossHistory(false);
    }
  };

  const handleStartBossBattle = async () => {
    if (!selectedClassroomId || startingBoss) return;
    setStartingBoss(true);
    setLastBossFeedback(null);
    try {
      const battle = await authFetch<BossBattleView>(
        "/tutor/boss-battle/start",
        {
          method: "POST",
          body: JSON.stringify({
            classroomId: selectedClassroomId,
            topic: bossTopicInput.trim() || null,
          }),
        }
      );
      setActiveBattle(battle);
      setBossHistory((prev) => [battle, ...prev]);
      setBossTopicInput("");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "เริ่มด่าน Boss Battle ไม่สำเร็จ",
        "error"
      );
    } finally {
      setStartingBoss(false);
    }
  };

  const handleAnswerBoss = async (selectedIdx: number) => {
    if (!activeBattle || activeBattle.completed || answeringBoss) return;
    setAnsweringBoss(true);
    try {
      const res = await authFetch<BossBattleAnswerResponse>(
        `/tutor/boss-battle/${activeBattle.id}/answer`,
        {
          method: "POST",
          body: JSON.stringify({
            questionIndex: activeBattle.currentIndex,
            selectedIndex: selectedIdx,
          }),
        }
      );
      setLastBossFeedback(res);
      setActiveBattle(res.battle);
      setProgress(res.progress);
      setBossHistory((prev) =>
        prev.map((b) => (b.id === res.battle.id ? res.battle : b))
      );
      if (res.completed) {
        pushToast(
          res.won
            ? `พิชิตบอสสำเร็จ! ได้รับ +${res.xpEarned} XP`
            : `จบรอบท้าดวลบอสแล้ว ได้รับ +${res.xpEarned} XP ลองใหม่ได้เสมอ`,
          res.won ? "success" : "info"
        );
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ส่งคำตอบ Boss Battle ไม่สำเร็จ",
        "error"
      );
    } finally {
      setAnsweringBoss(false);
    }
  };

  // Learning Goals handlers
  const openGoalsModal = async () => {
    if (!selectedClassroomId) return;
    setGoalsOpen(true);
    setLoadingGoals(true);
    try {
      const list = await authFetch<StudentGoalView[]>(
        `/tutor/goals?classroomId=${selectedClassroomId}`
      );
      setGoals(list);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "โหลดเป้าหมายการเรียนไม่สำเร็จ",
        "error"
      );
    } finally {
      setLoadingGoals(false);
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassroomId || !newGoalTitle.trim() || savingGoal) return;
    setSavingGoal(true);
    try {
      const created = await authFetch<StudentGoalView>("/tutor/goals", {
        method: "POST",
        body: JSON.stringify({
          classroomId: selectedClassroomId,
          title: newGoalTitle.trim(),
        }),
      });
      setGoals((prev) => [created, ...prev]);
      setNewGoalTitle("");
      pushToast("เพิ่มเป้าหมายการเรียนแล้ว", "success");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "เพิ่มเป้าหมายไม่สำเร็จ",
        "error"
      );
    } finally {
      setSavingGoal(false);
    }
  };

  const handleToggleGoal = async (goal: StudentGoalView) => {
    try {
      const updated = await authFetch<StudentGoalView>(
        `/tutor/goals/${goal.id}`,
        {
          method: "PUT",
          body: JSON.stringify({ completed: !goal.completed }),
        }
      );
      setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "อัปเดตเป้าหมายไม่สำเร็จ",
        "error"
      );
    }
  };

  const handleSaveGoalTitle = async (goalId: number) => {
    const trimmed = editingGoalTitle.trim();
    if (!trimmed) {
      setEditingGoalId(null);
      return;
    }
    try {
      const updated = await authFetch<StudentGoalView>(
        `/tutor/goals/${goalId}`,
        {
          method: "PUT",
          body: JSON.stringify({ title: trimmed }),
        }
      );
      setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      setEditingGoalId(null);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "แก้ไขชื่อเป้าหมายไม่สำเร็จ",
        "error"
      );
    }
  };

  const handleDeleteGoal = async (goalId: number) => {
    try {
      await authFetch(`/tutor/goals/${goalId}`, { method: "DELETE" });
      setGoals((prev) => prev.filter((g) => g.id !== goalId));
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "ลบเป้าหมายไม่สำเร็จ",
        "error"
      );
    }
  };

  if (loadingClassrooms) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-teal-600" />
        กำลังโหลดห้องติวพี่ LZ...
      </div>
    );
  }

  if (classrooms.length === 0) {
    return (
      <div className="space-y-4">
        <EmptyState
          title="ยังไม่มีห้องเรียนที่ได้รับการอนุมัติ"
          description="กรุณาเข้าร่วมห้องเรียนด้วยรหัส 6 หลักในแท็บ 'หน่วยเรียนและงานส่ง' ก่อนเริ่มใช้งานห้องติวพี่ LZ"
          icon={<Bot className="h-6 w-6 text-teal-600" />}
        />
        {onGoToUnits ? (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={onGoToUnits}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
            >
              <BookOpen className="h-4 w-4" />
              ไปที่หน้าเข้าร่วมห้องเรียน
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  const xpIntoLevel = progress ? progress.xp % 100 : 0;
  const completedGoalsCount = goals.filter((g) => g.completed).length;

  return (
    <div className="space-y-4">
      {/* Top Bar: Classroom selector + XP/Level/Combo pill + Boss Battle & Goals */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="text-xs font-semibold text-slate-600">
              ห้องเรียน:
            </label>
            <select
              value={selectedClassroomId ?? ""}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                setSelectedClassroomId(nextId);
                setSelectedUnitId(null);
                setSelectedAssignmentId(null);
                setAssignmentBannerTitle(null);
                setActiveSessionId(null);
                setMessages([]);
                onClearDeepLink?.();
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-teal-500"
            >
              {classrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.subject} · {c.gradeLevel})
                </option>
              ))}
            </select>

            {units.length > 0 ? (
              <select
                value={selectedUnitId ?? ""}
                onChange={(e) =>
                  setSelectedUnitId(
                    e.target.value ? Number(e.target.value) : null
                  )
                }
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 outline-none focus:border-teal-500"
              >
                <option value="">ทุกหน่วยเรียน</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    หน่วย: {u.title}
                  </option>
                ))}
              </select>
            ) : null}

            {assignments.length > 0 ? (
              <select
                value={selectedAssignmentId ?? ""}
                onChange={(e) => {
                  const nextAid = e.target.value
                    ? Number(e.target.value)
                    : null;
                  setSelectedAssignmentId(nextAid);
                  const found = assignments.find((a) => a.id === nextAid);
                  setAssignmentBannerTitle(found?.title ?? null);
                }}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 outline-none focus:border-teal-500"
              >
                <option value="">ไม่ผูกงานเฉพาะเจาะจง</option>
                {assignments.map((a) => (
                  <option key={a.id} value={a.id}>
                    งาน: {a.title}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          {/* Gamification Pill + Study Tools */}
          <div className="flex flex-wrap items-center gap-2">
            {progress ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-teal-200/80 bg-teal-50/70 px-3 py-1.5 text-xs">
                <div className="flex items-center gap-1 font-bold text-teal-800">
                  <Award className="h-4 w-4 text-teal-600" />
                  <span>Lv.{progress.levelNo}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="h-1.5 w-16 overflow-hidden rounded-full bg-teal-200/70">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-all"
                      style={{ width: `${xpIntoLevel}%` }}
                    />
                  </div>
                  <span className="font-semibold text-teal-900">
                    {progress.xp} XP
                  </span>
                </div>
                {progress.combo > 0 ? (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                    <Flame className="h-3 w-3 text-amber-600" />
                    {progress.combo}x
                  </span>
                ) : null}
              </div>
            ) : null}

            <button
              type="button"
              onClick={openGoalsModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-teal-300 hover:bg-teal-50/50 hover:text-teal-800"
            >
              <ListChecks className="h-4 w-4 text-teal-600" />
              <span>เป้าหมาย</span>
              {goals.length > 0 ? (
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                  {completedGoalsCount}/{goals.length}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={openBossBattleModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-amber-600"
            >
              <Swords className="h-4 w-4" />
              <span>Boss Battle</span>
            </button>
          </div>
        </div>

        {/* Assignment / Classroom Context Banner */}
        {assignmentBannerTitle ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2 text-xs text-teal-900">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-teal-600" />
              <span>
                กำลังเชื่อมบริบทงาน:{" "}
                <strong className="font-semibold">
                  {assignmentBannerTitle}
                </strong>{" "}
                — พี่ LZ จะช่วยชวนคิดทีละขั้นโดยไม่เฉลยลัด
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedAssignmentId(null);
                setAssignmentBannerTitle(null);
                onClearDeepLink?.();
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-teal-700 hover:bg-teal-100"
            >
              <X className="h-3.5 w-3.5" />
              ล้างบริบทงาน
            </button>
          </div>
        ) : selectedClassroom?.lessonScope ? (
          <p className="mt-2.5 truncate text-xs text-slate-500">
            ขอบเขตบทเรียน: {selectedClassroom.lessonScope}
            {selectedClassroom.personaName
              ? ` · บุคลิกติวเตอร์: ${selectedClassroom.personaName}`
              : ""}
          </p>
        ) : null}
      </div>

      {/* Main Split Layout: Sessions Sidebar + Chat Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Session Sidebar */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs lg:col-span-3">
          <div className="flex items-center justify-between gap-2 pb-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              บทสนทนาของฉัน
            </h3>
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              แชตใหม่
            </button>
          </div>

          {loadingSessions ? (
            <p className="py-6 text-center text-xs text-slate-400">
              กำลังโหลด...
            </p>
          ) : sessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-6 text-center text-xs text-slate-500">
              ยังไม่มีประวัติแชตในห้องนี้ พิมพ์คำถามด้านขวาเพื่อเริ่มต้นได้เลย
            </div>
          ) : (
            <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1 lg:max-h-[560px]">
              {sessions.map((s) => {
                const isActive = s.id === activeSessionId;
                return (
                  <div
                    key={s.id}
                    className={`group flex items-start justify-between gap-2 rounded-xl border p-2.5 transition ${
                      isActive
                        ? "border-teal-300 bg-teal-50/70"
                        : "border-transparent bg-slate-50/70 hover:border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSessionId(s.id);
                        setTurnWarning(null);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p
                        className={`truncate text-xs font-semibold ${
                          isActive ? "text-teal-900" : "text-slate-800"
                        }`}
                      >
                        {s.title}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        {s.turnCount} รอบ · {formatDateTimeTh(s.updatedAt)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSession(s.id)}
                      title="ลบบทสนทนา"
                      className="rounded-lg p-1 text-slate-400 opacity-70 hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Chat Area */}
        <section className="flex min-h-[560px] flex-col rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-9">
          {/* Messages Scroll Area */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {loadingMessages ? (
              <div className="flex h-64 items-center justify-center text-sm text-slate-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-teal-600" />
                กำลังโหลดบทสนทนา...
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full min-h-[320px] flex-col items-center justify-center text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 ring-1 ring-teal-200">
                  <Bot className="h-7 w-7" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">
                  สวัสดี {user.displayName}! พร้อมชวนคิดกับพี่ LZ แล้ว
                </h3>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  ถามคำถาม แนบรูปโจทย์ หรือเลือกโหมดฝึกคิดด้านล่างได้เลย
                  พี่ LZ จะช่วยไกด์ทีละขั้นและเชื่อมโยงกับชีทเรียนของครู
                  {user.interests
                    ? ` (พร้อมเปรียบเทียบกับความสนใจ: ${user.interests})`
                    : ""}
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {[
                    "ช่วยสรุปหลักการสำคัญของบทเรียนนี้แบบเข้าใจง่ายหน่อย",
                    "อยากลองทำโจทย์ฝึกคิดทีละขั้น",
                    "ขอ Quick Quiz 1 ข้อเพื่อเช็กพื้นฐานหน่อย",
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <SocraticMessage
                    key={msg.id}
                    message={msg}
                    onFeedbackUpdated={handleFeedbackUpdated}
                    onQuizAnswered={handleQuizAnswered}
                    ttsSupported={ttsSupported}
                    isSpeaking={speakingMessageId === msg.id}
                    onToggleSpeak={handleToggleSpeak}
                  />
                ))}
                {sending ? (
                  <div className="flex justify-start">
                    <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                      <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                      <span>พี่ LZ กำลังเรียบเรียงคำอธิบายชวนคิด...</span>
                    </div>
                  </div>
                ) : null}
                <div ref={chatEndRef} />
              </>
            )}
          </div>

          {/* Soft Warning Banner if returned by behavior risk */}
          {turnWarning ? (
            <div className="mx-4 mb-2 flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{turnWarning}</span>
              </div>
              <button
                type="button"
                onClick={() => setTurnWarning(null)}
                className="text-amber-600 hover:text-amber-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {/* Composer Footer */}
          <div className="border-t border-slate-100 bg-slate-50/70 p-3.5 sm:p-4">
            {/* Follow-up Prompts from Latest AI Turn */}
            {latestFollowUps.length > 0 ? (
              <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-400">
                  ชวนถามต่อ:
                </span>
                {latestFollowUps.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={sending}
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-full border border-teal-200 bg-white px-3 py-1 text-[11px] font-medium text-teal-800 transition hover:bg-teal-50 disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            ) : null}

            {/* Quick Action Chips */}
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              {(
                [
                  {
                    action: "PRACTICE" as const,
                    label: "ลองทำโจทย์",
                  },
                  {
                    action: "QUICK_QUIZ" as const,
                    label: "ทวนความเข้าใจ",
                  },
                  {
                    action: "ASK_QUESTION" as const,
                    label: "ถามคำถาม",
                  },
                ] satisfies { action: TutorActionType; label: string }[]
              ).map((chip) => {
                const active = selectedAction === chip.action;
                return (
                  <button
                    key={chip.action}
                    type="button"
                    disabled={sending}
                    onClick={() => handleQuickAction(chip.action)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                      active
                        ? "bg-teal-600 text-white shadow-xs"
                        : "border border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:text-teal-700"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {/* Image Attachment Preview */}
            {imagePreview && imageName ? (
              <div className="mb-2.5 inline-flex items-center gap-2.5 rounded-xl border border-teal-200 bg-white p-2 pr-3">
                <img
                  src={imagePreview}
                  alt={imageName}
                  className="h-12 w-12 rounded-lg object-cover ring-1 ring-slate-200"
                />
                <div className="min-w-0">
                  <p className="max-w-[200px] truncate text-xs font-semibold text-slate-800">
                    {imageName}
                  </p>
                  <p className="text-[10px] text-teal-700">
                    แนบรูปโจทย์พร้อมส่งแล้ว
                  </p>
                </div>
                <button
                  type="button"
                  onClick={clearImage}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label="ลบรูปที่แนบ"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : null}

            {/* Input Row */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              className="flex items-end gap-2"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageSelect}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={sending}
                title="แนบรูปโจทย์"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-teal-700 disabled:opacity-50"
              >
                <ImagePlus className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleToggleVoiceInput}
                disabled={sending || !sttSupported}
                title={
                  sttSupported
                    ? listening
                      ? "หยุดรับเสียงพูด"
                      : "พูดคำถามด้วยเสียง (ภาษาไทย)"
                    : "เบราว์เซอร์นี้ไม่รองรับการรับเสียงพูด"
                }
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  listening
                    ? "animate-pulse border-rose-300 bg-rose-50 text-rose-600"
                    : "border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-teal-700"
                }`}
              >
                {listening ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>

              <textarea
                ref={textareaRef}
                rows={2}
                value={input}
                onChange={(e) => {
                  if (!turnStartRef.current) {
                    turnStartRef.current = Date.now();
                  }
                  editCountRef.current += 1;
                  setInput(e.target.value);
                }}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text");
                  if (pasted) {
                    pastedThisTurnRef.current = true;
                    pastedCharsRef.current += pasted.length;
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={
                  listening
                    ? "กำลังฟังเสียงของคุณ..."
                    : "พิมพ์คำถาม หรืออธิบายวิธีคิดของคุณให้พี่ LZ ช่วยชวนคิดต่อ (Enter เพื่อส่ง)"
                }
                className="max-h-36 min-h-[42px] flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-500"
              />

              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-teal-600 px-4 text-xs font-semibold text-white shadow-xs hover:bg-teal-700 disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">ส่ง</span>
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* Boss Battle Modal */}
      <Modal
        open={bossOpen}
        onClose={() => setBossOpen(false)}
        title="Boss Battle ท้าดวลปิดจุดอ่อน"
        subtitle="ตอบถูกอย่างน้อย 2 ใน 3 ด่านเพื่อพิชิตบอสและรับโบนัส +100 XP"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-5">
          {activeBattle ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-amber-800">
                    หัวข้อบอส: {activeBattle.topic}
                  </p>
                  <p className="mt-0.5 text-[11px] text-amber-700">
                    ตอบถูก {activeBattle.correctCount} /{" "}
                    {activeBattle.totalQuestions} ข้อ
                  </p>
                </div>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
                  {activeBattle.completed
                    ? activeBattle.won
                      ? "พิชิตบอสแล้ว!"
                      : "จบรอบแล้ว"
                    : `ด่านที่ ${activeBattle.currentIndex + 1} / ${activeBattle.totalQuestions}`}
                </span>
              </div>

              {lastBossFeedback ? (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                    lastBossFeedback.correct
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-rose-200 bg-rose-50 text-rose-900"
                  }`}
                >
                  <p className="font-bold">
                    {lastBossFeedback.correct
                      ? "ตอบถูก! สร้างดาเมจให้บอสสำเร็จ"
                      : "ยังไม่ตรงนะ มาดูคำอธิบายกัน"}
                  </p>
                  <p className="mt-1">{lastBossFeedback.explanation}</p>
                </div>
              ) : null}

              {!activeBattle.completed &&
              activeBattle.questions[activeBattle.currentIndex] ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-sm font-semibold text-slate-900">
                    {
                      activeBattle.questions[activeBattle.currentIndex]
                        .question
                    }
                  </p>
                  <div className="mt-3 space-y-2">
                    {activeBattle.questions[
                      activeBattle.currentIndex
                    ].options.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={answeringBoss}
                        onClick={() => void handleAnswerBoss(idx)}
                        className="flex w-full items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left text-xs text-slate-800 transition hover:border-amber-400 hover:bg-amber-50/70 disabled:opacity-50"
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white text-[11px] font-bold text-amber-800 ring-1 ring-slate-200">
                          {OPTION_LETTERS[idx] ?? idx + 1}
                        </span>
                        <span className="leading-relaxed">{opt}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-5 text-center">
                  <Trophy
                    className={`mx-auto h-10 w-10 ${
                      activeBattle.won ? "text-amber-500" : "text-slate-400"
                    }`}
                  />
                  <h4 className="mt-2 text-base font-bold text-slate-900">
                    {activeBattle.won
                      ? "ยอดเยี่ยม! คุณพิชิตบอสสำเร็จ"
                      : "เกือบแล้ว! ลองทบทวนแล้วมาท้าดวลใหม่นะ"}
                  </h4>
                  <p className="mt-1 text-xs text-slate-600">
                    คะแนน {activeBattle.correctCount}/
                    {activeBattle.totalQuestions} · ได้รับ +
                    {activeBattle.xpAwarded} XP
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveBattle(null);
                      setLastBossFeedback(null);
                    }}
                    className="mt-4 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    เริ่มด่านบอสใหม่
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  หัวข้อที่อยากท้าดวล (เว้นว่างเพื่อให้ระบบเลือกจากจุดอ่อนอัตโนมัติ)
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={bossTopicInput}
                    onChange={(e) => setBossTopicInput(e.target.value)}
                    placeholder="เช่น กฎของนิวตัน, สมการกำลังสอง, โครงสร้างเซลล์"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    disabled={startingBoss}
                    onClick={() => void handleStartBossBattle()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                  >
                    <Swords className="h-4 w-4" />
                    {startingBoss ? "กำลังสร้างบอส..." : "เริ่มท้าดวลบอส"}
                  </button>
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-xs font-bold text-slate-600">
                  ประวัติ Boss Battle ล่าสุด
                </h4>
                {loadingBossHistory ? (
                  <p className="py-4 text-center text-xs text-slate-400">
                    กำลังโหลดประวัติ...
                  </p>
                ) : bossHistory.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
                    ยังไม่เคยลงสนาม Boss Battle ในห้องเรียนนี้
                  </p>
                ) : (
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {bossHistory.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {b.topic}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {formatDateTimeTh(b.createdAt)} · ถูก{" "}
                            {b.correctCount}/{b.totalQuestions} ข้อ
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {b.completed ? (
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                b.won
                                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {b.won
                                ? `ชนะ (+${b.xpAwarded} XP)`
                                : `ลองใหม่ (+${b.xpAwarded} XP)`}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveBattle(b)}
                              className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-600"
                            >
                              เล่นต่อ
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Learning Goals Checklist Modal */}
      <Modal
        open={goalsOpen}
        onClose={() => setGoalsOpen(false)}
        title="เช็กลิสต์เป้าหมายการเรียน"
        subtitle={
          selectedClassroom
            ? `ห้องเรียน: ${selectedClassroom.name}`
            : undefined
        }
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <form onSubmit={handleCreateGoal} className="flex gap-2">
            <input
              value={newGoalTitle}
              onChange={(e) => setNewGoalTitle(e.target.value)}
              placeholder="เช่น เข้าใจกฎข้อที่ 2 ของนิวตันให้คล่องก่อนสอบ"
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
            <button
              type="submit"
              disabled={savingGoal || !newGoalTitle.trim()}
              className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              เพิ่ม
            </button>
          </form>

          {loadingGoals ? (
            <p className="py-6 text-center text-xs text-slate-400">
              กำลังโหลดเป้าหมาย...
            </p>
          ) : goals.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-400">
              ยังไม่มีเป้าหมายในห้องนี้ ลองตั้งเป้าหมายเล็กๆ สำหรับวันนี้ดูสิ!
            </p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {goals.map((g) => (
                <li
                  key={g.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5"
                >
                  {editingGoalId === g.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveGoalTitle(g.id);
                      }}
                      className="flex flex-1 items-center gap-2"
                    >
                      <input
                        autoFocus
                        value={editingGoalTitle}
                        onChange={(e) => setEditingGoalTitle(e.target.value)}
                        onBlur={() => void handleSaveGoalTitle(g.id)}
                        className="flex-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs outline-none"
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleToggleGoal(g)}
                      onDoubleClick={() => {
                        setEditingGoalId(g.id);
                        setEditingGoalTitle(g.title);
                      }}
                      title="คลิกเพื่อติ๊กสำเร็จ / ดับเบิลคลิกเพื่อแก้ไข"
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      {g.completed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <span
                        className={`truncate text-sm ${
                          g.completed
                            ? "text-slate-400 line-through"
                            : "font-medium text-slate-800"
                        }`}
                      >
                        {g.title}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDeleteGoal(g.id)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label="ลบเป้าหมาย"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>
    </div>
  );
}
