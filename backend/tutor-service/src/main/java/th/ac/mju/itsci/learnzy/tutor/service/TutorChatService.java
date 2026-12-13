package th.ac.mju.itsci.learnzy.tutor.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.*;
import th.ac.mju.itsci.learnzy.tutor.entity.ChatMessage;
import th.ac.mju.itsci.learnzy.tutor.entity.ChatSession;
import th.ac.mju.itsci.learnzy.tutor.entity.ReviewItem;
import th.ac.mju.itsci.learnzy.tutor.entity.StudentProgress;
import th.ac.mju.itsci.learnzy.tutor.exception.ApiException;
import th.ac.mju.itsci.learnzy.tutor.repository.ChatMessageRepository;
import th.ac.mju.itsci.learnzy.tutor.repository.ChatSessionRepository;
import th.ac.mju.itsci.learnzy.tutor.repository.ReviewItemRepository;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

@Service
public class TutorChatService {

    private static final int MAX_IMAGE_DATA_URL_CHARS = 250_000;

    private final ChatSessionRepository sessionRepository;
    private final ChatMessageRepository messageRepository;
    private final ReviewItemRepository reviewItemRepository;
    private final LearningServiceClient learningServiceClient;
    private final BehaviorRiskService behaviorRiskService;
    private final HybridRagService hybridRagService;
    private final GeminiTutorClient geminiTutorClient;
    private final GamificationService gamificationService;
    private final FaqCacheService faqCacheService;
    private final StudentActivityService activityService;
    private final ObjectMapper objectMapper;

    public TutorChatService(
            ChatSessionRepository sessionRepository,
            ChatMessageRepository messageRepository,
            ReviewItemRepository reviewItemRepository,
            LearningServiceClient learningServiceClient,
            BehaviorRiskService behaviorRiskService,
            HybridRagService hybridRagService,
            GeminiTutorClient geminiTutorClient,
            GamificationService gamificationService,
            FaqCacheService faqCacheService,
            StudentActivityService activityService,
            ObjectMapper objectMapper
    ) {
        this.sessionRepository = sessionRepository;
        this.messageRepository = messageRepository;
        this.reviewItemRepository = reviewItemRepository;
        this.learningServiceClient = learningServiceClient;
        this.behaviorRiskService = behaviorRiskService;
        this.hybridRagService = hybridRagService;
        this.geminiTutorClient = geminiTutorClient;
        this.gamificationService = gamificationService;
        this.faqCacheService = faqCacheService;
        this.activityService = activityService;
        this.objectMapper = objectMapper;
    }

    public List<ChatSessionView> listSessions(TrustedActor actor, Long classroomId) {
        List<ChatSession> sessions = classroomId != null
                ? sessionRepository.findBySchoolIdAndStudentIdAndClassroomIdOrderByUpdatedAtDesc(
                        actor.schoolId(), actor.userId(), classroomId)
                : sessionRepository.findBySchoolIdAndStudentIdOrderByUpdatedAtDesc(
                        actor.schoolId(), actor.userId());
        return sessions.stream().map(this::toSessionView).toList();
    }

    @Transactional
    public ChatSessionView createSession(TrustedActor actor, CreateSessionRequest req) {
        if (req == null || req.classroomId() == null) {
            throw ApiException.badRequest("CLASSROOM_REQUIRED", "classroomId is required");
        }
        learningServiceClient.requireClassroomInSchool(req.classroomId(), actor.schoolId(), req.assignmentId());
        ChatSession session = new ChatSession();
        session.setSchoolId(actor.schoolId());
        session.setClassroomId(req.classroomId());
        session.setUnitId(req.unitId());
        session.setAssignmentId(req.assignmentId());
        session.setStudentId(actor.userId());
        session.setStudentUsername(actor.username());
        session.setStudentName(resolveDisplayName(req.studentName(), actor.username()));
        session.setTitle(req.title() != null && !req.title().isBlank() ? truncate(req.title().trim(), 200) : "บทสนทนาติว AI ใหม่");
        session.setMode(req.mode() != null && !req.mode().isBlank() ? req.mode().trim().toUpperCase() : "SOCRATIC");
        session.setTurnCount(0);
        session.setStoryMode(Boolean.TRUE.equals(req.storyMode()));
        return toSessionView(sessionRepository.save(session));
    }

    @Transactional
    public ChatSessionView updateStoryMode(TrustedActor actor, Long sessionId, StoryModeRequest req) {
        if (req == null || req.storyMode() == null) {
            throw ApiException.badRequest("STORY_MODE_REQUIRED", "storyMode is required");
        }
        ChatSession session = sessionRepository.findByIdAndSchoolIdAndStudentId(sessionId, actor.schoolId(), actor.userId())
                .orElseThrow(() -> ApiException.notFound("SESSION_NOT_FOUND", "Chat session not found"));
        session.setStoryMode(req.storyMode());
        return toSessionView(sessionRepository.save(session));
    }

    @Transactional
    public void deleteSession(TrustedActor actor, Long sessionId) {
        ChatSession session = sessionRepository.findByIdAndSchoolIdAndStudentId(sessionId, actor.schoolId(), actor.userId())
                .orElseThrow(() -> ApiException.notFound("SESSION_NOT_FOUND", "Chat session not found"));
        sessionRepository.delete(session);
    }

    public List<ChatMessageView> getSessionMessages(TrustedActor actor, Long sessionId) {
        ChatSession session = sessionRepository.findByIdAndSchoolIdAndStudentId(sessionId, actor.schoolId(), actor.userId())
                .orElseThrow(() -> ApiException.notFound("SESSION_NOT_FOUND", "Chat session not found"));
        return messageRepository.findBySchoolIdAndSessionIdOrderByCreatedAtAsc(actor.schoolId(), session.getId())
                .stream()
                .map(this::toMessageView)
                .toList();
    }

    @Transactional
    public ChatResponse chat(TrustedActor actor, ChatRequest req) {
        if (req == null || req.message() == null || req.message().isBlank()) {
            throw ApiException.badRequest("MESSAGE_REQUIRED", "message is required");
        }

        ChatSession session;
        LearningContext context;
        if (req.sessionId() != null) {
            session = sessionRepository.findByIdAndSchoolIdAndStudentId(req.sessionId(), actor.schoolId(), actor.userId())
                    .orElseThrow(() -> ApiException.notFound("SESSION_NOT_FOUND", "Chat session not found"));
            Long effectiveAssignmentId = req.assignmentId() != null ? req.assignmentId() : session.getAssignmentId();
            context = learningServiceClient
                    .requireClassroomInSchool(session.getClassroomId(), actor.schoolId(), effectiveAssignmentId)
                    .orElse(null);
        } else {
            if (req.classroomId() == null) {
                throw ApiException.badRequest("CLASSROOM_REQUIRED", "classroomId is required when sessionId is omitted");
            }
            context = learningServiceClient
                    .requireClassroomInSchool(req.classroomId(), actor.schoolId(), req.assignmentId())
                    .orElse(null);
            session = new ChatSession();
            session.setSchoolId(actor.schoolId());
            session.setClassroomId(req.classroomId());
            session.setUnitId(req.unitId());
            session.setAssignmentId(req.assignmentId());
            session.setStudentId(actor.userId());
            session.setStudentUsername(actor.username());
            session.setStudentName(resolveDisplayName(req.studentName(), actor.username()));
            session.setTitle(truncate(req.message().trim(), 60));
            session.setMode("SOCRATIC");
            session.setTurnCount(0);
            session.setStoryMode(Boolean.TRUE.equals(req.storyMode()));
            session = sessionRepository.save(session);
        }
        if (req.storyMode() != null && req.storyMode() != session.isStoryMode()) {
            session.setStoryMode(req.storyMode());
        }
        final boolean storyMode = session.isStoryMode();
        final boolean hasImage = req.imageBase64() != null && !req.imageBase64().isBlank();

        if (req.studentName() != null && !req.studentName().isBlank() && !req.studentName().equals(session.getStudentName())) {
            session.setStudentName(truncate(req.studentName().trim(), 200));
        }

        List<ChatMessage> history = messageRepository.findBySchoolIdAndSessionIdOrderByCreatedAtAsc(
                actor.schoolId(), session.getId()
        );
        List<ChatMessage> recentClassroomUserMsgs = messageRepository
                .findTop50BySchoolIdAndClassroomIdAndRoleOrderByCreatedAtDesc(
                        actor.schoolId(), session.getClassroomId(), "USER"
                );

        BehaviorRiskService.RiskAssessment risk = behaviorRiskService.evaluate(
                req.message(),
                req.pastedThisTurn(),
                req.pastedCharsThisTurn(),
                req.turnEditCount(),
                req.turnDurationSeconds(),
                req.turnTabSwitchCount(),
                req.turnAwaySeconds(),
                actor.userId(),
                recentClassroomUserMsgs,
                context
        );

        List<Citation> citations = context != null
                ? hybridRagService.findRelevantCitations(req.message(), context.materials())
                : List.of();

        ChatMessage userMsg = new ChatMessage();
        userMsg.setSchoolId(actor.schoolId());
        userMsg.setSessionId(session.getId());
        userMsg.setClassroomId(session.getClassroomId());
        userMsg.setStudentId(actor.userId());
        userMsg.setRole("USER");
        userMsg.setContent(req.message().trim());
        userMsg.setImageName(req.imageName());
        userMsg.setImageDataUrl(toCompactImageDataUrl(req.imageBase64(), req.imageMimeType()));
        userMsg.setRiskScore(risk.riskScore());
        userMsg.setRiskLevel(risk.riskLevel());
        userMsg.setRiskReasonsJson(writeJson(risk.reasons()));
        userMsg = messageRepository.save(userMsg);

        int nextTurn = session.getTurnCount() + 1;
        Long effectiveAssignmentId = req.assignmentId() != null ? req.assignmentId() : session.getAssignmentId();
        boolean cacheEligible = faqCacheService.isCacheable(
                req.actionType(), storyMode, hasImage, risk.riskScore(), effectiveAssignmentId, req.message()
        );
        boolean fromCache = false;
        GeminiTutorClient.TutorReplyResult replyResult = null;
        if (cacheEligible) {
            var hit = faqCacheService.lookup(actor.schoolId(), session.getClassroomId(), req.message());
            if (hit.isPresent()) {
                FaqCacheService.CachedAnswer cached = hit.get();
                replyResult = new GeminiTutorClient.TutorReplyResult(
                        cached.reply(), null, cached.followUpPrompts(), cached.weakTopic()
                );
                fromCache = true;
            }
        }
        if (replyResult == null) {
            replyResult = geminiTutorClient.generateSocraticReply(
                    context,
                    history,
                    req.message().trim(),
                    session.getStudentName(),
                    session.getStudentUsername(),
                    req.studentInterests(),
                    req.actionType(),
                    req.imageBase64(),
                    req.imageMimeType(),
                    citations,
                    risk.shouldPivot(),
                    nextTurn,
                    storyMode
            );
            if (cacheEligible && !risk.shouldPivot() && replyResult.quickQuiz() == null) {
                faqCacheService.store(
                        actor.schoolId(), session.getClassroomId(), req.message(),
                        replyResult.reply(), replyResult.followUpPrompts(), replyResult.weakTopic()
                );
            }
        }

        ChatMessage assistantMsg = new ChatMessage();
        assistantMsg.setSchoolId(actor.schoolId());
        assistantMsg.setSessionId(session.getId());
        assistantMsg.setClassroomId(session.getClassroomId());
        assistantMsg.setStudentId(actor.userId());
        assistantMsg.setRole("ASSISTANT");
        assistantMsg.setContent(replyResult.reply());
        assistantMsg.setQuickQuizJson(replyResult.quickQuiz() != null ? writeJson(replyResult.quickQuiz()) : null);
        assistantMsg.setFollowUpPromptsJson(writeJson(replyResult.followUpPrompts()));
        assistantMsg.setCitationsJson(citations.isEmpty() ? null : writeJson(citations));
        assistantMsg.setWeakTopic(replyResult.weakTopic());
        assistantMsg.setRiskScore(0);
        assistantMsg.setRiskLevel("LOW");
        assistantMsg.setPivoted(risk.shouldPivot());
        assistantMsg.setRiskWarning(risk.warning());
        assistantMsg = messageRepository.save(assistantMsg);

        session.setTurnCount(nextTurn);
        session.setUpdatedAt(Instant.now());
        session = sessionRepository.save(session);

        StudentProgress progress = gamificationService.recordChatTurn(
                actor.schoolId(),
                session.getClassroomId(),
                actor.userId(),
                session.getStudentUsername(),
                session.getStudentName(),
                risk.riskScore()
        );

        String action = req.actionType() == null ? "" : req.actionType().trim().toUpperCase();
        boolean hintAction = "HINT".equals(action) || "HINT_MORE".equals(action);
        activityService.recordSignals(
                actor.schoolId(), session.getClassroomId(), actor.userId(),
                session.getStudentUsername(), session.getStudentName(),
                hintAction ? 1 : 0,
                risk.shouldPivot() ? 1 : 0,
                0,
                risk.shouldPivot() ? null : replyResult.weakTopic(),
                5
        );

        if (risk.riskScore() >= 60 && context != null && context.teacherId() != null) {
            String reasonSummary = risk.reasons().isEmpty() ? "HIGH_RISK" : String.join(", ", risk.reasons());
            learningServiceClient.notifyHighRiskAsync(
                    actor.schoolId(),
                    context.teacherId(),
                    session.getClassroomId(),
                    session.getStudentName(),
                    risk.riskScore(),
                    reasonSummary
            );
        }

        return new ChatResponse(
                toSessionView(session),
                toMessageView(userMsg),
                toMessageView(assistantMsg),
                gamificationService.toView(progress),
                risk.warning(),
                fromCache
        );
    }

    private String toCompactImageDataUrl(String imageBase64, String mimeType) {
        if (imageBase64 == null || imageBase64.isBlank() || imageBase64.length() > MAX_IMAGE_DATA_URL_CHARS) {
            return null;
        }
        String trimmed = imageBase64.trim();
        if (trimmed.startsWith("data:")) {
            return trimmed;
        }
        String mime = (mimeType != null && !mimeType.isBlank()) ? mimeType.trim() : "image/png";
        return "data:" + mime + ";base64," + trimmed;
    }

    @Transactional
    public ChatMessageView submitFeedback(TrustedActor actor, Long messageId, FeedbackRequest req) {
        if (req == null || req.rating() == null) {
            throw ApiException.badRequest("INVALID_RATING", "rating must be UP or DOWN");
        }
        String normalized = req.rating().trim().toUpperCase();
        if (!"UP".equals(normalized) && !"DOWN".equals(normalized)) {
            throw ApiException.badRequest("INVALID_RATING", "rating must be UP or DOWN");
        }

        ChatMessage message = messageRepository.findByIdAndSchoolId(messageId, actor.schoolId())
                .filter(m -> Objects.equals(m.getStudentId(), actor.userId()))
                .orElseThrow(() -> ApiException.notFound("MESSAGE_NOT_FOUND", "Chat message not found"));
        message.setFeedback(normalized);
        return toMessageView(messageRepository.save(message));
    }

    @Transactional
    public QuizAnswerResponse answerQuickQuiz(TrustedActor actor, Long messageId, QuizAnswerRequest req) {
        if (req == null || req.selectedIndex() == null) {
            throw ApiException.badRequest("SELECTED_INDEX_REQUIRED", "selectedIndex is required");
        }

        ChatMessage message = messageRepository.findByIdAndSchoolId(messageId, actor.schoolId())
                .filter(m -> Objects.equals(m.getStudentId(), actor.userId()))
                .orElseThrow(() -> ApiException.notFound("MESSAGE_NOT_FOUND", "Chat message not found"));

        QuickQuiz quiz = parseQuickQuiz(message.getQuickQuizJson());
        if (quiz == null) {
            throw ApiException.badRequest("NO_QUIZ_ON_MESSAGE", "This message does not contain a quick quiz");
        }
        if (message.isQuizAnswered()) {
            throw ApiException.conflict("QUIZ_ALREADY_ANSWERED", "This quick quiz has already been answered");
        }
        int selected = req.selectedIndex();
        if (selected < 0 || selected >= quiz.options().size()) {
            throw ApiException.badRequest("INVALID_OPTION_INDEX", "selectedIndex is out of range");
        }

        boolean correct = selected == quiz.correctIndex();
        message.setQuizAnswered(true);
        message.setQuizCorrect(correct);
        messageRepository.save(message);

        ChatSession session = sessionRepository.findByIdAndSchoolId(message.getSessionId(), actor.schoolId())
                .orElse(null);
        String studentUsername = session != null ? session.getStudentUsername() : actor.username();
        String studentName = session != null ? session.getStudentName() : actor.username();

        StudentProgress before = gamificationService.getOrCreateProgress(
                actor.schoolId(), message.getClassroomId(), actor.userId(), studentUsername, studentName
        );
        int xpBefore = before.getXp();
        StudentProgress after = gamificationService.recordQuizResult(
                actor.schoolId(), message.getClassroomId(), actor.userId(), studentUsername, studentName, correct
        );
        int xpEarned = Math.max(0, after.getXp() - xpBefore);

        String activityTopic = (quiz.topic() != null && !quiz.topic().isBlank())
                ? quiz.topic()
                : message.getWeakTopic();
        activityService.recordSignals(
                actor.schoolId(), message.getClassroomId(), actor.userId(), studentUsername, studentName,
                0, 0, correct ? 1 : 0, activityTopic, correct ? 20 : 0
        );

        boolean reviewItemAdded = false;
        if (!correct) {
            String topic = (quiz.topic() != null && !quiz.topic().isBlank())
                    ? truncate(quiz.topic().trim(), 200)
                    : (message.getWeakTopic() != null && !message.getWeakTopic().isBlank()
                            ? truncate(message.getWeakTopic().trim(), 200)
                            : "หัวข้อจากควิซในห้องเรียน");

            ReviewItem item = reviewItemRepository
                    .findBySchoolIdAndClassroomIdAndStudentIdAndTopic(
                            actor.schoolId(), message.getClassroomId(), actor.userId(), topic
                    )
                    .map(existing -> {
                        existing.setWrongCount(existing.getWrongCount() + 1);
                        existing.setCorrectStreak(0);
                        existing.setMastered(false);
                        existing.setPromptSnapshot(quiz.question());
                        existing.setExplanation(quiz.explanation());
                        return existing;
                    })
                    .orElseGet(() -> {
                        ReviewItem created = new ReviewItem();
                        created.setSchoolId(actor.schoolId());
                        created.setClassroomId(message.getClassroomId());
                        created.setStudentId(actor.userId());
                        created.setTopic(topic);
                        created.setPromptSnapshot(quiz.question());
                        created.setExplanation(quiz.explanation());
                        created.setWrongCount(1);
                        created.setCorrectStreak(0);
                        created.setMastered(false);
                        return created;
                    });
            reviewItemRepository.save(item);
            reviewItemAdded = true;
        }

        return new QuizAnswerResponse(
                correct,
                quiz.correctIndex(),
                quiz.explanation(),
                xpEarned,
                reviewItemAdded,
                gamificationService.toView(after)
        );
    }

    public ChatSessionView toSessionView(ChatSession s) {
        return new ChatSessionView(
                s.getId(),
                s.getSchoolId(),
                s.getClassroomId(),
                s.getUnitId(),
                s.getAssignmentId(),
                s.getStudentId(),
                s.getStudentUsername(),
                s.getStudentName(),
                s.getTitle(),
                s.getMode(),
                s.getTurnCount(),
                s.getCreatedAt(),
                s.getUpdatedAt(),
                s.isStoryMode()
        );
    }

    public ChatMessageView toMessageView(ChatMessage m) {
        return new ChatMessageView(
                m.getId(),
                m.getSchoolId(),
                m.getSessionId(),
                m.getClassroomId(),
                m.getStudentId(),
                m.getRole(),
                m.getContent(),
                parseQuickQuiz(m.getQuickQuizJson()),
                parseStringList(m.getFollowUpPromptsJson()),
                parseCitations(m.getCitationsJson()),
                m.getWeakTopic(),
                m.getImageName(),
                m.getRiskScore(),
                m.getRiskLevel(),
                parseStringList(m.getRiskReasonsJson()),
                m.getFeedback(),
                m.isQuizAnswered(),
                m.getQuizCorrect(),
                m.getCreatedAt(),
                m.isPivoted(),
                m.getRiskWarning(),
                m.getImageDataUrl()
        );
    }

    public List<String> parseStringList(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            JsonNode node = objectMapper.readTree(json);
            if (!node.isArray()) {
                return List.of();
            }
            List<String> list = new ArrayList<>();
            for (JsonNode n : node) {
                String s = n.asString("").trim();
                if (!s.isBlank()) {
                    list.add(s);
                }
            }
            return list;
        } catch (Exception ex) {
            return List.of();
        }
    }

    private QuickQuiz parseQuickQuiz(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return objectMapper.readValue(json, QuickQuiz.class);
        } catch (Exception ex) {
            return null;
        }
    }

    private List<Citation> parseCitations(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            JsonNode node = objectMapper.readTree(json);
            if (!node.isArray()) {
                return List.of();
            }
            List<Citation> list = new ArrayList<>();
            for (JsonNode n : node) {
                list.add(objectMapper.treeToValue(n, Citation.class));
            }
            return list;
        } catch (Exception ex) {
            return List.of();
        }
    }

    private String writeJson(Object obj) {
        if (obj == null) {
            return null;
        }
        return objectMapper.writeValueAsString(obj);
    }

    private String resolveDisplayName(String provided, String fallbackUsername) {
        if (provided != null && !provided.isBlank()) {
            return truncate(provided.trim(), 200);
        }
        return truncate(fallbackUsername, 200);
    }

    private String truncate(String s, int maxLen) {
        if (s == null) return "";
        return s.length() <= maxLen ? s : s.substring(0, maxLen);
    }
}
