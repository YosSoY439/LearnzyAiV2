package th.ac.mju.itsci.learnzy.tutor.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.*;
import th.ac.mju.itsci.learnzy.tutor.security.TutorAuthHelper;
import th.ac.mju.itsci.learnzy.tutor.service.TutorChatService;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/tutor")
public class TutorChatController {

    private final TutorAuthHelper authHelper;
    private final TutorChatService chatService;
    private final ObjectMapper objectMapper;

    public TutorChatController(TutorAuthHelper authHelper, TutorChatService chatService, ObjectMapper objectMapper) {
        this.authHelper = authHelper;
        this.chatService = chatService;
        this.objectMapper = objectMapper;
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

    @PutMapping("/sessions/{id}/story-mode")
    public ChatSessionView updateStoryMode(
            @PathVariable Long id,
            @RequestBody StoryModeRequest body,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        return chatService.updateStoryMode(actor, id, body);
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

    @PostMapping(value = "/chat/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<StreamingResponseBody> chatStream(
            @RequestBody ChatRequest body,
            HttpServletRequest request
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT, Role.TEACHER, Role.SCHOOL_ADMIN);
        ChatResponse response = chatService.chat(actor, body);

        StreamingResponseBody stream = outputStream -> {
            Map<String, Object> meta = new LinkedHashMap<>();
            meta.put("session", response.session());
            meta.put("userMessage", response.userMessage());
            meta.put("warning", response.warning());
            writeSseEvent(outputStream, "meta", objectMapper.writeValueAsString(meta));

            String content = response.assistantMessage() != null && response.assistantMessage().content() != null
                    ? response.assistantMessage().content()
                    : "";
            for (String segment : splitIntoReadableChunks(content, 24)) {
                writeSseEvent(outputStream, "chunk", objectMapper.writeValueAsString(Map.of("delta", segment)));
            }

            writeSseEvent(outputStream, "done", objectMapper.writeValueAsString(response));
        };

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, "text/event-stream; charset=UTF-8")
                .header(HttpHeaders.CACHE_CONTROL, "no-cache")
                .header("X-Accel-Buffering", "no")
                .body(stream);
    }

    private void writeSseEvent(java.io.OutputStream out, String eventName, String jsonData) throws java.io.IOException {
        String payload = "event: " + eventName + "\ndata: " + jsonData + "\n\n";
        out.write(payload.getBytes(StandardCharsets.UTF_8));
        out.flush();
    }

    private List<String> splitIntoReadableChunks(String text, int targetSize) {
        if (text == null || text.isEmpty()) {
            return List.of();
        }
        List<String> chunks = new ArrayList<>();
        int idx = 0;
        int len = text.length();
        while (idx < len) {
            int end = Math.min(len, idx + targetSize);
            if (end < len) {
                int spacePos = text.lastIndexOf(' ', end);
                int nlPos = text.lastIndexOf('\n', end);
                int breakPos = Math.max(spacePos, nlPos);
                if (breakPos > idx + targetSize / 2) {
                    end = breakPos + 1;
                }
            }
            chunks.add(text.substring(idx, end));
            idx = end;
        }
        return chunks;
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
