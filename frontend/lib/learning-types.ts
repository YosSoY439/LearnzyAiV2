export type MemberStatus = "APPROVED" | "PENDING" | "REJECTED";
export type AccessRequestStatus = "PENDING" | "APPROVED" | "REJECTED";
export type SubmissionStatus = "NOT_SUBMITTED" | "SUBMITTED" | "LATE" | "GRADED";

// ---- Personas ----
export interface PersonaRequest {
  name: string;
  personaStyle?: string | null;
  systemInstruction?: string | null;
  avatarEmoji?: string | null;
  avatarKey?: string | null;
  isDefault?: boolean | null;
}

export interface PersonaView {
  id: number;
  schoolId: number;
  teacherId: number | null;
  name: string;
  personaStyle: string | null;
  systemInstruction: string | null;
  avatarEmoji: string | null;
  avatarKey?: string | null;
  isDefault: boolean;
  createdAt: string;
}

// ---- Classrooms & Members ----
export interface ClassroomRequest {
  termId?: number | null;
  name: string;
  subject: string;
  gradeLevel: string;
  teacherName?: string | null;
  locked?: boolean | null;
  requireApproval?: boolean | null;
  lessonScope?: string | null;
  learningObjectives?: string | null;
  centralProblem?: string | null;
  teachingStyle?: string | null;
  hintLevel?: string | null;
  classroomRules?: string | null;
  personaId?: number | null;
}

export interface ClassroomLockRequest {
  locked?: boolean | null;
}

export interface JoinClassroomRequest {
  joinCode: string;
  studentName?: string | null;
  studentCode?: string | null;
}

export interface MemberSeed {
  userId: number;
  username?: string | null;
  displayName?: string | null;
  studentCode?: string | null;
}

export interface BulkAddMembersRequest {
  students: MemberSeed[];
}

export interface UpdateMemberStatusRequest {
  status: "APPROVED" | "REJECTED";
}

export interface ClassroomView {
  id: number;
  schoolId: number;
  termId: number | null;
  teacherId: number;
  teacherName: string | null;
  name: string;
  subject: string;
  gradeLevel: string;
  joinCode: string;
  locked: boolean;
  requireApproval: boolean;
  lessonScope: string | null;
  learningObjectives: string | null;
  centralProblem: string | null;
  teachingStyle: string | null;
  hintLevel: string | null;
  classroomRules: string | null;
  personaId: number | null;
  personaName: string | null;
  memberCount: number;
  pendingMemberCount: number;
  materialCount: number;
  assignmentCount: number;
  membershipStatus: MemberStatus | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClassroomMemberView {
  id: number;
  schoolId: number;
  classroomId: number;
  studentId: number;
  studentUsername: string;
  studentName: string;
  studentCode: string | null;
  status: MemberStatus;
  joinedAt: string;
}

export interface BulkAddMembersResponse {
  addedCount: number;
  existingCount: number;
  members: ClassroomMemberView[];
}

// ---- Lesson Units ----
export interface UnitRequest {
  title: string;
  description?: string | null;
  sortOrder?: number | null;
}

export interface UnitView {
  id: number;
  schoolId: number;
  classroomId: number;
  title: string;
  description: string | null;
  sortOrder: number;
  createdAt: string;
}

// ---- Course Materials & Access Requests ----
export interface UpdateMaterialRequest {
  title?: string | null;
  unitId?: number | null;
  clearUnit?: boolean | null;
  studentReadable?: boolean | null;
  studentDownloadable?: boolean | null;
}

export interface MaterialView {
  id: number;
  schoolId: number;
  classroomId: number;
  unitId: number | null;
  title: string;
  fileName: string;
  contentType: string;
  fileSize: number;
  pageCount: number;
  extractionMethod?: string | null;
  studentReadable: boolean;
  studentDownloadable: boolean;
  canRead: boolean;
  canDownload: boolean;
  accessRequestStatus: AccessRequestStatus | null;
  extractedTextPreview: string | null;
  uploadedBy: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialAccessRequestCreate {
  reason?: string | null;
  studentName?: string | null;
}

export interface MaterialAccessRequestReview {
  status: "APPROVED" | "REJECTED";
}

export interface MaterialAccessRequestView {
  id: number;
  schoolId: number;
  classroomId: number;
  materialId: number;
  materialTitle: string | null;
  studentId: number;
  studentName: string;
  reason: string | null;
  status: AccessRequestStatus;
  reviewedBy: number | null;
  createdAt: string;
  updatedAt: string;
}

// ---- Assignments & Submissions ----
export interface AssignmentRequest {
  unitId?: number | null;
  clearUnit?: boolean | null;
  title: string;
  instructions?: string | null;
  maxScore?: number | null;
  dueAt?: string | null;
  allowAiHint?: boolean | null;
}

export interface AssignmentView {
  id: number;
  schoolId: number;
  classroomId: number;
  unitId: number | null;
  title: string;
  instructions: string | null;
  maxScore: number;
  dueAt: string | null;
  allowAiHint: boolean;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubmitAssignmentJsonRequest {
  textAnswer?: string | null;
  studentName?: string | null;
}

export interface AiDraftFeedbackRequest {
  linkedRiskScore?: number | null;
}

export interface GradeSubmissionRequest {
  score: number;
  teacherFeedback?: string | null;
}

export interface SubmissionView {
  id: number | null;
  schoolId: number;
  assignmentId: number;
  classroomId: number;
  studentId: number;
  studentName: string;
  studentUsername: string;
  studentCode: string | null;
  textAnswer: string | null;
  fileName: string | null;
  fileContentType: string | null;
  hasFile: boolean;
  status: SubmissionStatus;
  score: number | null;
  maxScore: number | null;
  teacherFeedback: string | null;
  aiDraftFeedback: string | null;
  submittedAt: string | null;
  gradedAt: string | null;
  gradedBy: number | null;
}

// ---- Direct Classroom Chat ----
export interface ClassroomMessageJsonRequest {
  studentId?: number | null;
  message: string;
  senderName?: string | null;
}

export interface ClassroomMessageView {
  id: number;
  schoolId: number;
  classroomId: number;
  studentId: number;
  senderId: number;
  senderName: string;
  senderRole: string;
  message: string | null;
  attachmentName: string | null;
  attachmentContentType: string | null;
  hasAttachment: boolean;
  createdAt: string;
}

// ---- Notifications & School Overview ----
export interface NotificationView {
  id: number;
  schoolId: number;
  recipientUserId: number;
  type: string;
  title: string;
  body: string | null;
  linkPath: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface SchoolOverviewView {
  schoolId: number;
  totalClassrooms: number;
  activeClassrooms: number;
  lockedClassrooms: number;
  totalMembers: number;
  pendingMembers: number;
  totalAssignments: number;
  totalSubmissions: number;
  gradedSubmissions: number;
  totalMaterials: number;
  unreadAlertsCount: number;
  highRiskAlertsCount: number;
  classrooms: ClassroomView[];
}

// ---- Teacher & School Tutor Analytics / Oral Quiz ----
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
  progressByTopic?: Record<string, number> | null;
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
  studentName?: string | null;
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

export interface TutorQuickQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
}

export interface TutorCitation {
  materialId: number | null;
  title: string;
  snippet: string;
  score: number;
}

export interface TutorTranscriptMessage {
  id: number;
  schoolId: number;
  sessionId: number;
  classroomId: number;
  studentId: number;
  role: string;
  content: string;
  quickQuiz: TutorQuickQuiz | null;
  followUpPrompts: string[];
  citations: TutorCitation[];
  weakTopic: string | null;
  imageName: string | null;
  riskScore: number;
  riskLevel: string;
  riskReasons: string[];
  feedback: string | null;
  quizAnswered: boolean;
  quizCorrect: boolean | null;
  createdAt: string;
}
