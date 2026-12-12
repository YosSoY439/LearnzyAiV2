package th.ac.mju.itsci.learnzy.tutor.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.*;
import th.ac.mju.itsci.learnzy.tutor.security.TutorAuthHelper;
import th.ac.mju.itsci.learnzy.tutor.service.StudyToolsService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/tutor")
public class TutorStudyController {

    private final TutorAuthHelper authHelper;
    private final StudyToolsService studyToolsService;

    public TutorStudyController(TutorAuthHelper authHelper, StudyToolsService studyToolsService) {
        this.authHelper = authHelper;
        this.studyToolsService = studyToolsService;
    }

    @GetMapping("/progress")
    public StudentProgressView getProgress(
            @RequestParam(required = false) Long classroomId,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return studyToolsService.getProgress(actor, classroomId);
    }

    @GetMapping("/goals")
    public List<StudentGoalView> listGoals(
            @RequestParam(required = false) Long classroomId,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return studyToolsService.listGoals(actor, classroomId);
    }

    @PostMapping("/goals")
    public ResponseEntity<StudentGoalView> createGoal(
            @RequestBody CreateGoalRequest body,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return ResponseEntity.status(HttpStatus.CREATED).body(studyToolsService.createGoal(actor, body));
    }

    @PutMapping("/goals/{id}")
    public StudentGoalView updateGoal(
            @PathVariable Long id,
            @RequestBody UpdateGoalRequest body,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return studyToolsService.updateGoal(actor, id, body);
    }

    @DeleteMapping("/goals/{id}")
    public Map<String, Object> deleteGoal(
            @PathVariable Long id,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        studyToolsService.deleteGoal(actor, id);
        return Map.of("deleted", true, "id", id);
    }

    @PostMapping("/boss-battle/start")
    public ResponseEntity<BossBattleView> startBossBattle(
            @RequestBody StartBossBattleRequest body,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return ResponseEntity.status(HttpStatus.CREATED).body(studyToolsService.startBossBattle(actor, body));
    }

    @PostMapping("/boss-battle/{id}/answer")
    public BossBattleAnswerResponse answerBossBattle(
            @PathVariable Long id,
            @RequestBody BossBattleAnswerRequest body,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return studyToolsService.answerBossBattle(actor, id, body);
    }

    @GetMapping("/boss-battle/history")
    public List<BossBattleView> listBossBattleHistory(
            @RequestParam(required = false) Long classroomId,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return studyToolsService.listBossBattleHistory(actor, classroomId);
    }

    @GetMapping("/review-deck")
    public List<ReviewItemView> listReviewDeck(
            @RequestParam(required = false) Long classroomId,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return studyToolsService.listReviewDeck(actor, classroomId);
    }

    @PostMapping("/review-deck/{id}/practice")
    public PracticeReviewResponse practiceReviewItem(
            @PathVariable Long id,
            @RequestBody PracticeReviewRequest body,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return studyToolsService.practiceReviewItem(actor, id, body);
    }
}
