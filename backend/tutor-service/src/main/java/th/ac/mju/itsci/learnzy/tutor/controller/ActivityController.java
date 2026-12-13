package th.ac.mju.itsci.learnzy.tutor.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.ActivityHeartbeatRequest;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.StudentActivityView;
import th.ac.mju.itsci.learnzy.tutor.security.TutorAuthHelper;
import th.ac.mju.itsci.learnzy.tutor.service.StudentActivityService;

@RestController
@RequestMapping("/api/tutor/activity")
public class ActivityController {

    private final TutorAuthHelper authHelper;
    private final StudentActivityService activityService;

    public ActivityController(TutorAuthHelper authHelper, StudentActivityService activityService) {
        this.authHelper = authHelper;
        this.activityService = activityService;
    }

    @PostMapping("/heartbeat")
    public StudentActivityView heartbeat(@RequestBody ActivityHeartbeatRequest body, HttpServletRequest request) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return activityService.heartbeat(actor, body);
    }

    @GetMapping("/me")
    public StudentActivityView me(@RequestParam Long classroomId, HttpServletRequest request) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return activityService.getMine(actor, classroomId);
    }
}
