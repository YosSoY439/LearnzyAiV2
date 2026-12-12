package th.ac.mju.itsci.learnzy.learning.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.ClassroomView;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.NotificationView;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.SchoolOverviewView;
import th.ac.mju.itsci.learnzy.learning.entity.MemberStatus;
import th.ac.mju.itsci.learnzy.learning.entity.Notification;
import th.ac.mju.itsci.learnzy.learning.entity.SubmissionStatus;
import th.ac.mju.itsci.learnzy.learning.exception.ApiException;
import th.ac.mju.itsci.learnzy.learning.repository.*;
import th.ac.mju.itsci.learnzy.learning.security.LearningAuthHelper;
import th.ac.mju.itsci.learnzy.learning.service.ClassroomAccessService;
import th.ac.mju.itsci.learnzy.learning.service.NotificationService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/learning")
public class NotificationAndOverviewController {

    private final LearningAuthHelper authHelper;
    private final NotificationRepository notificationRepository;
    private final ClassroomRepository classroomRepository;
    private final ClassroomMemberRepository memberRepository;
    private final AssignmentRepository assignmentRepository;
    private final AssignmentSubmissionRepository submissionRepository;
    private final CourseMaterialRepository materialRepository;
    private final ClassroomAccessService accessService;

    public NotificationAndOverviewController(
            LearningAuthHelper authHelper,
            NotificationRepository notificationRepository,
            ClassroomRepository classroomRepository,
            ClassroomMemberRepository memberRepository,
            AssignmentRepository assignmentRepository,
            AssignmentSubmissionRepository submissionRepository,
            CourseMaterialRepository materialRepository,
            ClassroomAccessService accessService
    ) {
        this.authHelper = authHelper;
        this.notificationRepository = notificationRepository;
        this.classroomRepository = classroomRepository;
        this.memberRepository = memberRepository;
        this.assignmentRepository = assignmentRepository;
        this.submissionRepository = submissionRepository;
        this.materialRepository = materialRepository;
        this.accessService = accessService;
    }

    @GetMapping("/notifications")
    public List<NotificationView> listNotifications(HttpServletRequest request) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        return notificationRepository
                .findTop100BySchoolIdAndRecipientUserIdOrderByCreatedAtDesc(actor.schoolId(), actor.userId())
                .stream()
                .map(NotificationService::toView)
                .toList();
    }

    @PutMapping("/notifications/{id}/read")
    @Transactional
    public NotificationView markRead(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        Notification notification = notificationRepository
                .findByIdAndSchoolIdAndRecipientUserId(id, actor.schoolId(), actor.userId())
                .orElseThrow(() -> ApiException.notFound("NOTIFICATION_NOT_FOUND", "Notification not found"));
        notification.setRead(true);
        return NotificationService.toView(notificationRepository.save(notification));
    }

    @PutMapping("/notifications/read-all")
    @Transactional
    public Map<String, Object> markAllRead(HttpServletRequest request) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        List<Notification> unread = notificationRepository
                .findBySchoolIdAndRecipientUserIdAndIsReadFalse(actor.schoolId(), actor.userId());
        for (Notification n : unread) {
            n.setRead(true);
        }
        if (!unread.isEmpty()) {
            notificationRepository.saveAll(unread);
        }
        return Map.of("updatedCount", unread.size());
    }

    @GetMapping("/school/overview")
    public SchoolOverviewView schoolOverview(HttpServletRequest request) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.SCHOOL_ADMIN);
        Long schoolId = actor.schoolId();

        long totalClassrooms = classroomRepository.countBySchoolId(schoolId);
        long activeClassrooms = classroomRepository.countBySchoolIdAndLockedFalse(schoolId);
        long lockedClassrooms = totalClassrooms - activeClassrooms;
        long totalMembers = memberRepository.countBySchoolIdAndStatus(schoolId, MemberStatus.APPROVED);
        long pendingMembers = memberRepository.countBySchoolIdAndStatus(schoolId, MemberStatus.PENDING);
        long totalAssignments = assignmentRepository.countBySchoolId(schoolId);
        long totalSubmissions = submissionRepository.countBySchoolId(schoolId);
        long gradedSubmissions = submissionRepository.countBySchoolIdAndStatus(schoolId, SubmissionStatus.GRADED);
        long totalMaterials = materialRepository.countBySchoolId(schoolId);
        long unreadAlerts = notificationRepository.countBySchoolIdAndIsReadFalse(schoolId);
        long highRiskAlerts = notificationRepository.countBySchoolIdAndTypeAndIsReadFalse(schoolId, "HIGH_RISK_ALERT");

        List<ClassroomView> classrooms = classroomRepository.findBySchoolIdOrderByCreatedAtDesc(schoolId)
                .stream()
                .map(c -> accessService.toView(c, null))
                .toList();

        return new SchoolOverviewView(
                schoolId,
                totalClassrooms,
                activeClassrooms,
                lockedClassrooms,
                totalMembers,
                pendingMembers,
                totalAssignments,
                totalSubmissions,
                gradedSubmissions,
                totalMaterials,
                unreadAlerts,
                highRiskAlerts,
                classrooms
        );
    }
}
