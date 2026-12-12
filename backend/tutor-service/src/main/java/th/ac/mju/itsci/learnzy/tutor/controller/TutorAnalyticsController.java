package th.ac.mju.itsci.learnzy.tutor.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.*;
import th.ac.mju.itsci.learnzy.tutor.security.TutorAuthHelper;
import th.ac.mju.itsci.learnzy.tutor.service.TutorAnalyticsService;

import java.util.List;

@RestController
@RequestMapping("/api/tutor")
public class TutorAnalyticsController {

    private final TutorAuthHelper authHelper;
    private final TutorAnalyticsService analyticsService;

    public TutorAnalyticsController(TutorAuthHelper authHelper, TutorAnalyticsService analyticsService) {
        this.authHelper = authHelper;
        this.analyticsService = analyticsService;
    }

    @GetMapping("/analytics/classroom/{classroomId}")
    public ClassroomAnalyticsView getClassroomAnalytics(
            @PathVariable Long classroomId,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        return analyticsService.getClassroomAnalytics(actor, classroomId);
    }

    @GetMapping("/analytics/classroom/{classroomId}/student/{studentId}/messages")
    public List<ChatMessageView> getStudentMessagesInClassroom(
            @PathVariable Long classroomId,
            @PathVariable Long studentId,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        return analyticsService.getStudentMessagesInClassroom(actor, classroomId, studentId);
    }

    @PostMapping("/oral-quiz/generate")
    public ResponseEntity<OralQuizSetView> generateOralQuiz(
            @RequestBody GenerateOralQuizRequest body,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER);
        return ResponseEntity.status(HttpStatus.CREATED).body(analyticsService.generateOralQuiz(actor, body));
    }

    @GetMapping("/oral-quiz")
    public List<OralQuizSetView> listOralQuizzes(
            @RequestParam(required = false) Long classroomId,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        return analyticsService.listOralQuizSets(actor, classroomId);
    }

    @GetMapping("/analytics/school")
    public SchoolAnalyticsView getSchoolAnalytics(HttpServletRequest request) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.SCHOOL_ADMIN);
        return analyticsService.getSchoolAnalytics(actor);
    }
}
