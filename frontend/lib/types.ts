export type Role = "SYSTEM_ADMIN" | "SCHOOL_ADMIN" | "TEACHER" | "STUDENT";

export type AccountStatus = "ACTIVE" | "SUSPENDED";

export type SchoolStatus = "ACTIVE" | "SUSPENDED";

export type AcademicTermStatus = "ACTIVE" | "READ_ONLY" | "HIDDEN";

export interface AuthUser {
  id: number;
  schoolId: number | null;
  schoolCode: string | null;
  schoolName: string | null;
  username: string;
  email: string | null;
  studentCode: string | null;
  displayName: string;
  titlePrefix: string | null;
  role: Role;
  gradeLevel: string | null;
  interests: string | null;
  status: AccountStatus;
  avatarUrl?: string | null;
  createdAt?: string;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

export interface ChangePasswordResponse {
  token?: string;
  message: string;
}

export interface CreatedUserResponse {
  user: AuthUser;
  initialPassword: string;
}

export interface PasswordResetResponse {
  userId: number;
  username: string;
  newPassword: string;
  message: string;
}

export interface SystemStats {
  totalSchools: number;
  activeSchools: number;
  totalSchoolAdmins: number;
  totalTeachers: number;
  totalStudents: number;
}

export interface School {
  id: number;
  schoolCode: string;
  name: string;
  status: SchoolStatus;
  maxStudents: number;
  dailyMessageLimit: number;
  createdAt?: string;
  adminCount?: number;
  teacherCount?: number;
  studentCount?: number;
}

export interface CurriculumPreset {
  id: number;
  presetKey: string;
  subjectName: string;
  gradeLevel: string;
  lessonScope: string | null;
  learningObjectives: string | null;
  curriculumReference: string | null;
  createdAt?: string;
}

export interface AuditLogItem {
  id: number;
  schoolId: number | null;
  actorUserId: number | null;
  actorUsername: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  detail: string | null;
  createdAt: string;
}

export interface SchoolStats {
  schoolCode: string;
  schoolName: string;
  maxStudents: number;
  dailyMessageLimit: number;
  teacherCount: number;
  studentCount: number;
  activeTermLabel: string | null;
}

export interface AcademicTerm {
  id: number;
  schoolId: number;
  yearLabel: string;
  termNo: number;
  status: AcademicTermStatus;
  createdAt?: string;
}

export interface ProvisionedAccountItem {
  userId: number;
  username: string;
  studentCode: string | null;
  email: string | null;
  displayName: string;
  gradeLevel: string | null;
  titlePrefix: string | null;
  created: boolean;
  initialPassword: string | null;
}

export interface GenerateStudentsResponse {
  schoolCode: string;
  totalProcessed: number;
  createdCount: number;
  existingCount: number;
  students: ProvisionedAccountItem[];
}

export interface CsvImportResponse {
  role: Role;
  totalProcessed: number;
  createdCount: number;
  existingCount: number;
  items: ProvisionedAccountItem[];
}
