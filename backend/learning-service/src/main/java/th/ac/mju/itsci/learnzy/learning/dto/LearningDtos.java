package th.ac.mju.itsci.learnzy.learning.dto;

import java.time.Instant;
import java.util.List;

public final class LearningDtos {

    private LearningDtos() {
    }

    // ---- Personas ----
    public record PersonaRequest(
            String name,
            String personaStyle,
            String systemInstruction,
            String avatarEmoji,
            String avatarKey,
            Boolean isDefault
    ) {}

    public record PersonaView(
            Long id,
            Long schoolId,
            Long teacherId,
            String name,
            String personaStyle,
            String systemInstruction,
            String avatarEmoji,
            String avatarKey,
            boolean isDefault,
            Instant createdAt
    ) {}

    // ---- Classrooms & Members ----
    public record ClassroomRequest(
            Long termId,
            String name,
            String subject,
            String gradeLevel,
            String teacherName,
            Boolean locked,
            Boolean requireApproval,
            String lessonScope,
            String learningObjectives,
            String centralProblem,
            String teachingStyle,
            String hintLevel,
            String classroomRules,
            Long personaId
    ) {}

    public record ClassroomLockRequest(Boolean locked) {}

    public record JoinClassroomRequest(
            String joinCode,
            String studentName,
            String studentCode
    ) {}

    public record BulkAddMembersRequest(List<MemberSeed> students) {}

    public record MemberSeed(
            Long userId,
            String username,
            String displayName,
            String studentCode
    ) {}

    public record UpdateMemberStatusRequest(String status) {}

    public record ClassroomView(
            Long id,
            Long schoolId,
            Long termId,
            Long teacherId,
            String teacherName,
            String name,
            String subject,
            String gradeLevel,
            String joinCode,
            boolean locked,
            boolean requireApproval,
            String lessonScope,
            String learningObjectives,
            String centralProblem,
            String teachingStyle,
            String hintLevel,
            String classroomRules,
            Long personaId,
            String personaName,
            long memberCount,
            long pendingMemberCount,
            long materialCount,
            long assignmentCount,
            String membershipStatus,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record ClassroomMemberView(
            Long id,
            Long schoolId,
            Long classroomId,
            Long studentId,
            String studentUsername,
            String studentName,
            String studentCode,
            String status,
            Instant joinedAt
    ) {}

    public record BulkAddMembersResponse(
            int addedCount,
            int existingCount,
            List<ClassroomMemberView> members
    ) {}

    // ---- Lesson Units ----
    public record UnitRequest(
            String title,
            String description,
            Integer sortOrder
    ) {}

    public record UnitView(
            Long id,
            Long schoolId,
            Long classroomId,
            String title,
            String description,
            int sortOrder,
            Instant createdAt
    ) {}

    // ---- Course Materials & Access Requests ----
    public record UpdateMaterialRequest(
            String title,
            Long unitId,
            Boolean clearUnit,
            Boolean studentReadable,
            Boolean studentDownloadable
    ) {}

    public record MaterialView(
            Long id,
            Long schoolId,
            Long classroomId,
            Long unitId,
            String title,
            String fileName,
            String contentType,
            long fileSize,
            int pageCount,
            String extractionMethod,
            boolean studentReadable,
            boolean studentDownloadable,
            boolean canRead,
            boolean canDownload,
            String accessRequestStatus,
            String extractedTextPreview,
            Long uploadedBy,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record MaterialAccessRequestCreate(
            String reason,
            String studentName
    ) {}

    public record MaterialAccessRequestReview(String status) {}

    public record MaterialAccessRequestView(
            Long id,
            Long schoolId,
            Long classroomId,
            Long materialId,
            String materialTitle,
            Long studentId,
            String studentName,
            String reason,
            String status,
            Long reviewedBy,
            Instant createdAt,
            Instant updatedAt
    ) {}

    // ---- Assignments & Submissions ----
    public record AssignmentRequest(
            Long unitId,
            Boolean clearUnit,
            String title,
            String instructions,
            Double maxScore,
            Instant dueAt,
            Boolean allowAiHint
    ) {}

    public record AssignmentView(
            Long id,
            Long schoolId,
            Long classroomId,
            Long unitId,
            String title,
            String instructions,
            Double maxScore,
            Instant dueAt,
            boolean allowAiHint,
            Long createdBy,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record SubmitAssignmentJsonRequest(
            String textAnswer,
            String studentName
    ) {}

    public record AiDraftFeedbackRequest(Integer linkedRiskScore) {}

    public record GradeSubmissionRequest(
            Double score,
            String teacherFeedback
    ) {}

    public record SubmissionView(
            Long id,
            Long schoolId,
            Long assignmentId,
            Long classroomId,
            Long studentId,
            String studentName,
            String studentUsername,
            String studentCode,
            String textAnswer,
            String fileName,
            String fileContentType,
            boolean hasFile,
            String status,
            Double score,
            Double maxScore,
            String teacherFeedback,
            String aiDraftFeedback,
            Instant submittedAt,
            Instant gradedAt,
            Long gradedBy
    ) {}

    // ---- Direct Classroom Chat ----
    public record ClassroomMessageJsonRequest(
            Long studentId,
            String message,
            String senderName
    ) {}

    public record ClassroomMessageView(
            Long id,
            Long schoolId,
            Long classroomId,
            Long studentId,
            Long senderId,
            String senderName,
            String senderRole,
            String message,
            String attachmentName,
            String attachmentContentType,
            boolean hasAttachment,
            Instant createdAt
    ) {}

    // ---- Notifications & School Overview ----
    public record NotificationView(
            Long id,
            Long schoolId,
            Long recipientUserId,
            String type,
            String title,
            String body,
            String linkPath,
            boolean isRead,
            Instant createdAt
    ) {}

    public record SchoolOverviewView(
            Long schoolId,
            long totalClassrooms,
            long activeClassrooms,
            long lockedClassrooms,
            long totalMembers,
            long pendingMembers,
            long totalAssignments,
            long totalSubmissions,
            long gradedSubmissions,
            long totalMaterials,
            long unreadAlertsCount,
            long highRiskAlertsCount,
            List<ClassroomView> classrooms
    ) {}

    // ---- Internal Service DTOs ----
    public record InternalMaterialContext(
            Long id,
            String title,
            String extractedText
    ) {}

    public record InternalClassroomContext(
            Long schoolId,
            Long classroomId,
            String classroomName,
            String subject,
            String gradeLevel,
            Long teacherId,
            String lessonScope,
            String learningObjectives,
            String centralProblem,
            String teachingStyle,
            String hintLevel,
            String classroomRules,
            String personaName,
            String personaStyle,
            String personaInstruction,
            String avatarKey,
            List<InternalMaterialContext> materials,
            String assignmentTitle,
            String assignmentInstructions
    ) {}

    public record InternalNotificationRequest(
            Long schoolId,
            Long recipientUserId,
            String type,
            String title,
            String body,
            String linkPath
    ) {}
}
