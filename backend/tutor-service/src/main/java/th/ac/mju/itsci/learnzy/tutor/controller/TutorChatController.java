package th.ac.mju.itsci.learnzy.tutor.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.*;
import th.ac.mju.itsci.learnzy.tutor.security.TutorAuthHelper;
import th.ac.mju.itsci.learnzy.tutor.service.TutorChatService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/tutor")
public class TutorChatController {

    private final TutorAuthHelper authHelper;
    private final TutorChatService chatService;

    public TutorChatController(TutorAuthHelper authHelper, TutorChatService chatService) {
        this.authHelper = authHelper;
        this.chatService = chatService;
    }

    @GetMapping("/sessions")
    public List<ChatSessionView> listSessions(
            @RequestParam(required = false) Long classroomId,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return chatService.listSessions(actor, classroomId);
    }

    @PostMapping("/sessions")
    public ResponseEntity<ChatSessionView> createSession(
            @RequestBody CreateSessionRequest body,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return ResponseEntity.status(HttpStatus.CREATED).body(chatService.createSession(actor, body));
    }

    @DeleteMapping("/sessions/{id}")
    public Map<String, Object> deleteSession(
            @PathVariable Long id,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        chatService.deleteSession(actor, id);
        return Map.of("deleted", true, "id", id);
    }

    @GetMapping("/sessions/{id}/messages")
    public List<ChatMessageView> getSessionMessages(
            @PathVariable Long id,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return chatService.getSessionMessages(actor, id);
    }

    @PostMapping("/chat")
    public ChatResponse chat(
            @RequestBody ChatRequest body,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return chatService.chat(actor, body);
    }

    @PostMapping("/messages/{id}/feedback")
    public ChatMessageView submitFeedback(
            @PathVariable Long id,
            @RequestBody FeedbackRequest body,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return chatService.submitFeedback(actor, id, body);
    }

    @PostMapping("/messages/{id}/quiz-answer")
    public QuizAnswerResponse answerQuickQuiz(
            @PathVariable Long id,
            @RequestBody QuizAnswerRequest body,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return chatService.answerQuickQuiz(actor, id, body);
    }
}
