package th.ac.mju.itsci.learnzy.identity.dto;

import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.identity.entity.*;

import java.time.Instant;
import java.util.List;

public final class IdentityDtos {

    private IdentityDtos() {}

    // --- Common Views ---

    public record UserView(
            Long id,
            Long schoolId,
            String schoolCode,
            String schoolName,
            String username,
            String email,
            String studentCode,
            String displayName,
            String titlePrefix,
            Role role,
            String gradeLevel,
            String interests,
            AccountStatus status,
            Instant createdAt,
            String avatarUrl
    ) {
        public static UserView from(UserAccount u, School school) {
            return new UserView(
                    u.getId(),
                    u.getSchoolId(),
                    school != null ? school.getSchoolCode() : null,
                    school != null ? school.getName() : null,
                    u.getUsername(),
                    u.getEmail(),
                    u.getStudentCode(),
                    u.getDisplayName(),
                    u.getTitlePrefix(),
                    u.getRole(),
                    u.getGradeLevel(),
                    u.getInterests(),
                    u.getStatus(),
                    u.getCreatedAt(),
                    u.getAvatarUrl()
            );
        }
    }

    public record CreatedUserResponse(
            UserView user,
            String initialPassword
    ) {}

    public record PasswordResetResponse(
            Long userId,
            String username,
            String newPassword,
            String message
    ) {}

    public record MessageResponse(String message) {}

    public record DeletedResponse(boolean deleted, Long id) {}

    public record CurriculumPresetView(
            Long id,
            String presetKey,
            String subjectName,
            String gradeLevel,
            String lessonScope,
            String learningObjectives,
            String curriculumReference,
            Instant createdAt
    ) {
        public static CurriculumPresetView from(CurriculumPreset p) {
            return new CurriculumPresetView(
                    p.getId(),
                    p.getPresetKey(),
                    p.getSubjectName(),
                    p.getGradeLevel(),
                    p.getLessonScope(),
                    p.getLearningObjectives(),
                    p.getCurriculumReference(),
                    p.getCreatedAt()
            );
        }
    }

    public record AcademicTermView(
            Long id,
            Long schoolId,
            String yearLabel,
            int termNo,
            TermStatus status,
            Instant createdAt
    ) {
        public static AcademicTermView from(AcademicTerm t) {
            return new AcademicTermView(
                    t.getId(),
                    t.getSchoolId(),
                    t.getYearLabel(),
                    t.getTermNo(),
                    t.getStatus(),
                    t.getCreatedAt()
            );
        }
    }

    // --- Auth ---

    public record LoginRequest(String identifier, String password) {}

    public record LoginResponse(String token, UserView user) {}

    public record UpdateProfileRequest(
            String displayName,
            String titlePrefix,
            String gradeLevel,
            String interests
    ) {}

    public record UpdateAvatarRequest(String avatarUrl) {}

    public record ChangePasswordRequest(String currentPassword, String newPassword) {}

    public record ChangePasswordResponse(String token, String message) {}

    // --- System Admin ---

    public record CreateSchoolRequest(
            String schoolCode,
            String name,
            Integer maxStudents,
            Integer dailyMessageLimit
    ) {}

    public record UpdateSchoolRequest(
            String name,
            SchoolStatus status,
            Integer maxStudents,
            Integer dailyMessageLimit
    ) {}

    public record SchoolSummaryView(
            Long id,
            String schoolCode,
            String name,
            SchoolStatus status,
            int maxStudents,
            int dailyMessageLimit,
            Instant createdAt,
            long adminCount,
            long teacherCount,
            long studentCount
    ) {
        public static SchoolSummaryView from(School s, long adminCount, long teacherCount, long studentCount) {
            return new SchoolSummaryView(
                    s.getId(),
                    s.getSchoolCode(),
                    s.getName(),
                    s.getStatus(),
                    s.getMaxStudents(),
                    s.getDailyMessageLimit(),
                    s.getCreatedAt(),
                    adminCount,
                    teacherCount,
                    studentCount
            );
        }
    }

    public record CreateSchoolAdminRequest(
            String email,
            String username,
            String displayName,
            String titlePrefix,
            String password
    ) {}

    public record UpdateStatusRequest(AccountStatus status) {}

    public record ResetPasswordRequest(String newPassword) {}

    public record CurriculumPresetRequest(
            String presetKey,
            String subjectName,
            String gradeLevel,
            String lessonScope,
            String learningObjectives,
            String curriculumReference
    ) {}

    public record SystemStatsResponse(
            long totalSchools,
            long activeSchools,
            long totalSchoolAdmins,
            long totalTeachers,
            long totalStudents
    ) {}

    // --- School Admin ---

    public record UpdateSchoolInfoRequest(String name) {}

    public record CreateTermRequest(String yearLabel, Integer termNo, TermStatus status) {}

    public record UpdateTermRequest(String yearLabel, Integer termNo, TermStatus status) {}

    public record CreateSchoolUserRequest(
            Role role,
            String email,
            String username,
            String studentCode,
            String displayName,
            String titlePrefix,
            String gradeLevel,
            String password
    ) {}

    public record UpdateSchoolUserRequest(
            String displayName,
            String titlePrefix,
            String gradeLevel,
            String email,
            AccountStatus status
    ) {}

    public record CsvImportRequest(
            Role role,
            String csvText,
            String defaultPassword
    ) {}

    public record ProvisionedAccountItem(
            Long userId,
            String username,
            String studentCode,
            String email,
            String displayName,
            String gradeLevel,
            String titlePrefix,
            boolean created,
            String initialPassword
    ) {}

    public record CsvImportResponse(
            Role role,
            int totalProcessed,
            int createdCount,
            int existingCount,
            List<ProvisionedAccountItem> items
    ) {}

    public record SchoolStatsResponse(
            String schoolCode,
            String schoolName,
            int maxStudents,
            int dailyMessageLimit,
            long teacherCount,
            long studentCount,
            String activeTermLabel
    ) {}

    // --- Teacher Students ---

    public record StudentGenerateInput(
            String studentCode,
            String displayName,
            String gradeLevel
    ) {}

    public record GenerateStudentsRequest(
            List<StudentGenerateInput> students,
            String defaultPassword
    ) {}

    public record GenerateStudentsResponse(
            String schoolCode,
            int totalProcessed,
            int createdCount,
            int existingCount,
            List<ProvisionedAccountItem> students
    ) {}
}
