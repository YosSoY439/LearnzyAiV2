package th.ac.mju.itsci.learnzy.learning.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.*;
import th.ac.mju.itsci.learnzy.learning.entity.AiPersona;
import th.ac.mju.itsci.learnzy.learning.entity.Assignment;
import th.ac.mju.itsci.learnzy.learning.entity.Classroom;
import th.ac.mju.itsci.learnzy.learning.entity.Notification;
import th.ac.mju.itsci.learnzy.learning.exception.ApiException;
import th.ac.mju.itsci.learnzy.learning.repository.AiPersonaRepository;
import th.ac.mju.itsci.learnzy.learning.repository.AssignmentRepository;
import th.ac.mju.itsci.learnzy.learning.repository.ClassroomRepository;
import th.ac.mju.itsci.learnzy.learning.repository.CourseMaterialRepository;
import th.ac.mju.itsci.learnzy.learning.security.LearningAuthHelper;
import th.ac.mju.itsci.learnzy.learning.service.NotificationService;

import java.util.List;

@RestController
@RequestMapping("/api/learning/internal")
public class InternalLearningController {

    private final LearningAuthHelper authHelper;
    private final ClassroomRepository classroomRepository;
    private final AiPersonaRepository personaRepository;
    private final CourseMaterialRepository materialRepository;
    private final AssignmentRepository assignmentRepository;
    private final NotificationService notificationService;

    public InternalLearningController(
            LearningAuthHelper authHelper,
            ClassroomRepository classroomRepository,
            AiPersonaRepository personaRepository,
            CourseMaterialRepository materialRepository,
            AssignmentRepository assignmentRepository,
            NotificationService notificationService
    ) {
        this.authHelper = authHelper;
        this.classroomRepository = classroomRepository;
        this.personaRepository = personaRepository;
        this.materialRepository = materialRepository;
        this.assignmentRepository = assignmentRepository;
        this.notificationService = notificationService;
    }

    @GetMapping("/classrooms/{id}/context")
    public InternalClassroomContext getClassroomContext(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestParam(value = "assignmentId", required = false) Long assignmentId
    ) {
        authHelper.requireInternalGateway(request);

        Classroom classroom = classroomRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("CLASSROOM_NOT_FOUND", "Classroom not found"));

        AiPersona persona = null;
        if (classroom.getPersonaId() != null) {
            persona = personaRepository.findByIdAndSchoolId(classroom.getPersonaId(), classroom.getSchoolId())
                    .orElse(null);
        }

        List<InternalMaterialContext> materials = materialRepository
                .findBySchoolIdAndClassroomIdOrderByCreatedAtDesc(classroom.getSchoolId(), classroom.getId())
                .stream()
                .map(m -> new InternalMaterialContext(m.getId(), m.getTitle(), m.getExtractedText()))
                .toList();

        String assignmentTitle = null;
        String assignmentInstructions = null;
        if (assignmentId != null) {
            Assignment assignment = assignmentRepository
                    .findByIdAndSchoolIdAndClassroomId(assignmentId, classroom.getSchoolId(), classroom.getId())
                    .orElse(null);
            if (assignment != null) {
                assignmentTitle = assignment.getTitle();
                assignmentInstructions = assignment.getInstructions();
            }
        }

        return new InternalClassroomContext(
                classroom.getSchoolId(),
                classroom.getId(),
                classroom.getName(),
                classroom.getSubject(),
                classroom.getGradeLevel(),
                classroom.getTeacherId(),
                classroom.getLessonScope(),
                classroom.getLearningObjectives(),
                classroom.getCentralProblem(),
                classroom.getTeachingStyle(),
                classroom.getHintLevel(),
                classroom.getClassroomRules(),
                persona == null ? null : persona.getName(),
                persona == null ? null : persona.getPersonaStyle(),
                persona == null ? null : persona.getSystemInstruction(),
                persona == null ? null : persona.getAvatarKey(),
                materials,
                assignmentTitle,
                assignmentInstructions
        );
    }

    @PostMapping("/notifications")
    @Transactional
    public ResponseEntity<NotificationView> createInternalNotification(
            HttpServletRequest request,
            @RequestBody InternalNotificationRequest body
    ) {
        authHelper.requireInternalGateway(request);
        if (body == null || body.schoolId() == null || body.recipientUserId() == null
                || body.type() == null || body.type().isBlank()
                || body.title() == null || body.title().isBlank()) {
            throw ApiException.badRequest("INVALID_NOTIFICATION", "schoolId, recipientUserId, type, and title are required");
        }
        Notification saved = notificationService.create(
                body.schoolId(),
                body.recipientUserId(),
                body.type().trim(),
                body.title().trim(),
                body.body() == null ? null : body.body().trim(),
                body.linkPath() == null ? null : body.linkPath().trim()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(NotificationService.toView(saved));
    }
}
