export type ActionType =
  | "NORMAL"
  | "PRACTICE"
  | "QUICK_QUIZ"
  | "ASK_QUESTION"
  | "HINT_MORE"
  | "ANALOGY_MORE"
  | "SIMPLER_EXPLAIN";

export type TutorActionType = ActionType;

export interface CreateSessionRequest {
  classroomId: number;
  unitId?: number | null;
  assignmentId?: number | null;
  title?: string | null;
  mode?: string | null;
  studentName?: string | null;
  storyMode?: boolean | null;
}

export interface ChatSessionView {
  id: number;
  schoolId: number;
  classroomId: number;
  unitId: number | null;
  assignmentId: number | null;
  studentId: number;
  studentUsername: string;
  studentName: string;
  title: string;
  mode: string;
  turnCount: number;
  createdAt: string;
  updatedAt: string;
  storyMode?: boolean;
}

export interface QuickQuizView {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string | null;
}

export type QuickQuiz = QuickQuizView;

export interface CitationView {
  materialId: number;
  title: string;
  snippet: string;
  score: number;
}

export type Citation = CitationView;

export interface ChatMessageView {
  id: number;
  schoolId: number;
  sessionId: number;
  classroomId: number;
  studentId: number;
  role: "USER" | "ASSISTANT" | string;
  content: string;
  quickQuiz: QuickQuizView | null;
  followUpPrompts: string[];
  citations: CitationView[];
  weakTopic: string | null;
  imageName: string | null;
  riskScore: number;
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | string;
  riskReasons: string[];
  feedback: "UP" | "DOWN" | null;
  quizAnswered: boolean;
  quizCorrect: boolean | null;
  createdAt: string;
  pivoted?: boolean;
  riskWarning?: string | null;
  imageDataUrl?: string | null;
}

export interface ChatRequest {
  sessionId?: number | null;
  classroomId?: number | null;
  unitId?: number | null;
  assignmentId?: number | null;
  message: string;
  actionType?: ActionType | string | null;
  studentInterests?: string | null;
  studentName?: string | null;
  imageBase64?: string | null;
  imageMimeType?: string | null;
  imageName?: string | null;
  pastedThisTurn?: boolean;
  pastedCharsThisTurn?: number;
  turnEditCount?: number;
  turnDurationSeconds?: number;
  turnTabSwitchCount?: number;
  turnAwaySeconds?: number;
  storyMode?: boolean | null;
}

export interface StudentProgressView {
  id: number | null;
  schoolId: number;
  classroomId: number | null;
  studentId: number;
  studentUsername: string;
  studentName: string;
  xp: number;
  levelNo: number;
  combo: number;
  maxCombo: number;
  totalQuizzes: number;
  correctQuizzes: number;
  bossWins: number;
  badges: string[];
  updatedAt: string;
}

export interface ChatResponse {
  session: ChatSessionView;
  userMessage: ChatMessageView;
  assistantMessage: ChatMessageView;
  progress: StudentProgressView;
  warning: string | null;
  fromCache?: boolean;
}

export interface StoryModeRequest {
  storyMode: boolean;
}

export interface ActivityHeartbeatRequest {
  classroomId: number;
  studentName?: string | null;
  activeSecondsDelta?: number | null;
  pasteDelta?: number | null;
  editDelta?: number | null;
  deleteDelta?: number | null;
  tabSwitchDelta?: number | null;
  hintDelta?: number | null;
  cheatDelta?: number | null;
  selfSolvedDelta?: number | null;
  progressByTopic?: Record<string, number> | null;
}

export interface StudentActivityView {
  classroomId: number;
  studentId: number;
  studentUsername?: string;
  studentName?: string;
  activeSeconds: number;
  pasteCount: number;
  editCount: number;
  deleteCount: number;
  tabSwitchCount: number;
  hintRequestCount: number;
  cheatAlertCount: number;
  selfSolvedCount: number;
  progressByTopic: Record<string, number>;
  lastActiveAt?: string | null;
}

export interface FeedbackRequest {
  rating: "UP" | "DOWN";
}

export interface QuizAnswerRequest {
  selectedIndex: number;
}

export interface QuizAnswerResponse {
  correct: boolean;
  correctIndex: number;
  explanation: string;
  xpEarned: number;
  reviewItemAdded: boolean;
  progress: StudentProgressView;
}

export interface CreateGoalRequest {
  classroomId: number;
  title: string;
}

export interface UpdateGoalRequest {
  title?: string;
  completed?: boolean;
}

export interface StudentGoalView {
  id: number;
  schoolId: number;
  classroomId: number;
  studentId: number;
  title: string;
  completed: boolean;
  createdAt: string;
}

export interface BossBattleQuestion {
  index: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
}

export interface StartBossBattleRequest {
  classroomId: number;
  topic?: string | null;
}

export interface BossBattleAnswerRequest {
  questionIndex: number;
  selectedIndex: number;
}

export interface BossBattleView {
  id: number;
  schoolId: number;
  classroomId: number;
  studentId: number;
  topic: string;
  questions: BossBattleQuestion[];
  currentIndex: number;
  correctCount: number;
  totalQuestions: number;
  won: boolean;
  completed: boolean;
  xpAwarded: number;
  createdAt: string;
  completedAt: string | null;
}

export interface BossBattleAnswerResponse {
  correct: boolean;
  correctIndex: number;
  explanation: string;
  completed: boolean;
  won: boolean;
  xpEarned: number;
  battle: BossBattleView;
  progress: StudentProgressView;
}

export interface ReviewItemView {
  id: number;
  schoolId: number;
  classroomId: number;
  studentId: number;
  topic: string;
  promptSnapshot: string | null;
  explanation: string | null;
  wrongCount: number;
  correctStreak: number;
  mastered: boolean;
  lastPracticedAt: string | null;
  createdAt: string;
}

export interface PracticeReviewRequest {
  understood: boolean;
}

export interface PracticeReviewResponse {
  item: ReviewItemView;
  xpEarned: number;
  progress: StudentProgressView;
}

export interface WeakTopicStat {
  topic: string;
  wrongCount: number;
}

export interface StudentAnalyticsRow {
  studentId: number;
  studentUsername: string;
  studentName: string;
  xp: number;
  levelNo: number;
  totalQuizzes: number;
  correctQuizzes: number;
  maxRiskScore: number;
  highRiskTurns: number;
  messageCount: number;
  activeSeconds?: number;
  pasteCount?: number;
  editCount?: number;
  deleteCount?: number;
  tabSwitchCount?: number;
  hintRequestCount?: number;
  cheatAlertCount?: number;
  selfSolvedCount?: number;
  progressByTopic?: Record<string, number>;
}

export interface HighRiskLogEntry {
  messageId: number;
  sessionId: number;
  studentId: number;
  studentUsername: string;
  studentName: string;
  content: string;
  riskScore: number;
  riskLevel: string;
  reasons: string[];
  createdAt: string;
}

export interface ClassroomAnalyticsView {
  classroomId: number;
  totalSessions: number;
  totalMessages: number;
  averageRiskScore: number;
  highRiskCount: number;
  weakTopics: WeakTopicStat[];
  students: StudentAnalyticsRow[];
  recentHighRiskLogs: HighRiskLogEntry[];
}

export interface GenerateOralQuizRequest {
  classroomId: number;
  studentId: number;
  studentName?: string;
}

export interface OralQuizQuestion {
  order: number;
  topic: string;
  question: string;
  scoringHint: string;
  expectedKeyPoints: string;
}

export interface OralQuizSetView {
  id: number;
  schoolId: number;
  classroomId: number;
  teacherId: number;
  studentId: number;
  studentName: string;
  weakTopics: string[];
  questions: OralQuizQuestion[];
  createdAt: string;
}

export interface SchoolAnalyticsView {
  schoolId: number;
  totalSessions: number;
  totalMessages: number;
  highRiskTurns: number;
  totalReviewItems: number;
  masteredReviewItems: number;
  totalQuizzesAnswered: number;
  correctQuizzesAnswered: number;
  averageQuizAccuracy: number;
  activeStudents: number;
}

export interface TutorDeepLinkContext {
  classroomId: number;
  unitId?: number | null;
  assignmentId?: number | null;
  assignmentTitle?: string | null;
  initialPrompt?: string | null;
}

export const BADGE_META: Record<string, { label: string; desc: string }> = {
  FIRST_STEP: {
    label: "ก้าวแรกนักคิด",
    desc: "เริ่มต้นเรียนรู้กับพี่ LZ สำเร็จ",
  },
  COMBO_STREAK: {
    label: "คอมโบต่อเนื่อง 3+",
    desc: "ตอบควิซถูกต้องติดต่อกัน 3 ครั้งขึ้นไป",
  },
  QUIZ_SHARPSHOOTER: {
    label: "แม่นยำควิซไว",
    desc: "ตอบ Quick Quiz ถูกครบ 5 ข้อขึ้นไป",
  },
  REVIEW_MASTER: {
    label: "ปิดจุดอ่อนสำเร็จ",
    desc: "ฝึกทบทวนจนผ่านจุดอ่อนใน Review Deck",
  },
  BOSS_SLAYER: {
    label: "ผู้พิชิตบอส",
    desc: "ชนะด่าน Boss Battle ครั้งแรก",
  },
  BOSS_CHAMPION: {
    label: "แชมป์ปราบบอส",
    desc: "ชนะ Boss Battle ครบ 3 ครั้งขึ้นไป",
  },
  RISING_SCHOLAR: {
    label: "นักเรียนรู้ดาวรุ่ง",
    desc: "เลื่อนถึงระดับ Level 3 ขึ้นไป",
  },
};

export function badgeLabelTh(code: string): string {
  return BADGE_META[code]?.label ?? code;
}
