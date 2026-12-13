package th.ac.mju.itsci.learnzy.tutor.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.*;
import th.ac.mju.itsci.learnzy.tutor.entity.*;
import th.ac.mju.itsci.learnzy.tutor.exception.ApiException;
import th.ac.mju.itsci.learnzy.tutor.repository.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.*;

@Service
public class TutorAnalyticsService {

    private final ChatSessionRepository sessionRepository;
    private final ChatMessageRepository messageRepository;
    private final ReviewItemRepository reviewItemRepository;
    private final StudentProgressRepository progressRepository;
    private final OralQuizSetRepository oralQuizSetRepository;
    private final LearningServiceClient learningServiceClient;
    private final TutorChatService tutorChatService;
    private final StudentActivityRepository activityRepository;
    private final StudentActivityService activityService;
    private final ObjectMapper objectMapper;

    public TutorAnalyticsService(
            ChatSessionRepository sessionRepository,
            ChatMessageRepository messageRepository,
            ReviewItemRepository reviewItemRepository,
            StudentProgressRepository progressRepository,
            OralQuizSetRepository oralQuizSetRepository,
            LearningServiceClient learningServiceClient,
            TutorChatService tutorChatService,
            StudentActivityRepository activityRepository,
            StudentActivityService activityService,
            ObjectMapper objectMapper
    ) {
        this.sessionRepository = sessionRepository;
        this.messageRepository = messageRepository;
        this.reviewItemRepository = reviewItemRepository;
        this.progressRepository = progressRepository;
        this.oralQuizSetRepository = oralQuizSetRepository;
        this.learningServiceClient = learningServiceClient;
        this.tutorChatService = tutorChatService;
        this.activityRepository = activityRepository;
        this.activityService = activityService;
        this.objectMapper = objectMapper;
    }

    public ClassroomAnalyticsView getClassroomAnalytics(TrustedActor actor, Long classroomId) {
        Long schoolId = actor.schoolId();
        learningServiceClient.requireClassroomInSchool(classroomId, schoolId, null);
        List<ChatSession> sessions = sessionRepository.findBySchoolIdAndClassroomIdOrderByUpdatedAtDesc(schoolId, classroomId);
        List<ChatMessage> messages = messageRepository.findBySchoolIdAndClassroomIdOrderByCreatedAtAsc(schoolId, classroomId);
        List<ReviewItem> reviewItems = reviewItemRepository.findBySchoolIdAndClassroomId(schoolId, classroomId);
        List<StudentProgress> progresses = progressRepository.findBySchoolIdAndClassroomIdOrderByXpDesc(schoolId, classroomId);

        Map<Long, String> usernameByStudent = new HashMap<>();
        Map<Long, String> nameByStudent = new HashMap<>();
        for (ChatSession s : sessions) {
            usernameByStudent.putIfAbsent(s.getStudentId(), s.getStudentUsername());
            nameByStudent.putIfAbsent(s.getStudentId(), s.getStudentName());
        }
        for (StudentProgress p : progresses) {
            usernameByStudent.put(p.getStudentId(), p.getStudentUsername());
            nameByStudent.put(p.getStudentId(), p.getStudentName());
        }

        long userMsgCount = 0;
        long riskSum = 0;
        long highRiskCount = 0;
        Map<Long, Integer> maxRiskByStudent = new HashMap<>();
        Map<Long, Integer> highRiskTurnsByStudent = new HashMap<>();
        Map<Long, Integer> msgCountByStudent = new HashMap<>();
        Map<String, Integer> weakTopicCounts = new HashMap<>();

        for (ChatMessage m : messages) {
            msgCountByStudent.merge(m.getStudentId(), 1, Integer::sum);
            if ("USER".equalsIgnoreCase(m.getRole())) {
                userMsgCount++;
                riskSum += m.getRiskScore();
                maxRiskByStudent.merge(m.getStudentId(), m.getRiskScore(), Math::max);
                if (m.getRiskScore() >= 60) {
                    highRiskCount++;
                    highRiskTurnsByStudent.merge(m.getStudentId(), 1, Integer::sum);
                }
            }
            if (m.getWeakTopic() != null && !m.getWeakTopic().isBlank() && Boolean.FALSE.equals(m.getQuizCorrect())) {
                weakTopicCounts.merge(m.getWeakTopic().trim(), 1, Integer::sum);
            }
        }

        for (ReviewItem item : reviewItems) {
            if (!item.isMastered() || item.getWrongCount() > 0) {
                weakTopicCounts.merge(item.getTopic(), Math.max(1, item.getWrongCount()), Integer::sum);
            }
        }

        List<WeakTopicStat> weakTopics = weakTopicCounts.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .limit(10)
                .map(e -> new WeakTopicStat(e.getKey(), e.getValue()))
                .toList();

        Map<Long, StudentProgress> progressByStudent = new LinkedHashMap<>();
        for (StudentProgress p : progresses) {
            progressByStudent.put(p.getStudentId(), p);
        }
        Set<Long> allStudentIds = new LinkedHashSet<>();
        Map<Long, StudentActivity> activityByStudent = new HashMap<>();
        for (StudentActivity act : activityRepository.findBySchoolIdAndClassroomId(schoolId, classroomId)) {
            activityByStudent.put(act.getStudentId(), act);
            usernameByStudent.putIfAbsent(act.getStudentId(), act.getStudentUsername());
            nameByStudent.putIfAbsent(act.getStudentId(), act.getStudentName());
        }
        allStudentIds.addAll(activityByStudent.keySet());
        allStudentIds.addAll(progressByStudent.keySet());
        allStudentIds.addAll(usernameByStudent.keySet());
        allStudentIds.addAll(msgCountByStudent.keySet());

        List<StudentAnalyticsRow> studentRows = new ArrayList<>();
        for (Long sid : allStudentIds) {
            StudentProgress p = progressByStudent.get(sid);
            StudentActivity act = activityByStudent.get(sid);
            studentRows.add(new StudentAnalyticsRow(
                    sid,
                    usernameByStudent.getOrDefault(sid, "student-" + sid),
                    nameByStudent.getOrDefault(sid, usernameByStudent.getOrDefault(sid, "student-" + sid)),
                    p != null ? p.getXp() : 0,
                    p != null ? p.getLevelNo() : 1,
                    p != null ? p.getTotalQuizzes() : 0,
                    p != null ? p.getCorrectQuizzes() : 0,
                    maxRiskByStudent.getOrDefault(sid, 0),
                    highRiskTurnsByStudent.getOrDefault(sid, 0),
                    msgCountByStudent.getOrDefault(sid, 0),
                    act != null ? act.getActiveSeconds() : 0L,
                    act != null ? act.getPasteCount() : 0,
                    act != null ? act.getEditCount() : 0,
                    act != null ? act.getDeleteCount() : 0,
                    act != null ? act.getTabSwitchCount() : 0,
                    act != null ? act.getHintRequestCount() : 0,
                    act != null ? act.getCheatAlertCount() : 0,
                    act != null ? act.getSelfSolvedCount() : 0,
                    act != null ? activityService.parseProgress(act.getProgressByTopicJson()) : Map.of()
            ));
        }
        studentRows.sort(Comparator.comparingInt(StudentAnalyticsRow::maxRiskScore).reversed()
                .thenComparing(Comparator.comparingInt(StudentAnalyticsRow::xp).reversed()));

        List<ChatMessage> highRiskMsgs = messageRepository
                .findTop20BySchoolIdAndClassroomIdAndRiskScoreGreaterThanEqualOrderByCreatedAtDesc(schoolId, classroomId, 60);
        List<HighRiskLogEntry> recentHighRiskLogs = highRiskMsgs.stream()
                .map(m -> new HighRiskLogEntry(
                        m.getId(),
                        m.getSessionId(),
                        m.getStudentId(),
                        usernameByStudent.getOrDefault(m.getStudentId(), "student-" + m.getStudentId()),
                        nameByStudent.getOrDefault(m.getStudentId(), "student-" + m.getStudentId()),
                        m.getContent(),
                        m.getRiskScore(),
                        m.getRiskLevel(),
                        tutorChatService.parseStringList(m.getRiskReasonsJson()),
                        m.getCreatedAt()
                ))
                .toList();

        double averageRiskScore = userMsgCount == 0
                ? 0.0
                : Math.round(((double) riskSum / userMsgCount) * 100.0) / 100.0;

        return new ClassroomAnalyticsView(
                classroomId,
                sessions.size(),
                messages.size(),
                averageRiskScore,
                highRiskCount,
                weakTopics,
                studentRows,
                recentHighRiskLogs
        );
    }

    public List<ChatMessageView> getStudentMessagesInClassroom(TrustedActor actor, Long classroomId, Long studentId) {
        learningServiceClient.requireClassroomInSchool(classroomId, actor.schoolId(), null);
        return messageRepository
                .findBySchoolIdAndClassroomIdAndStudentIdOrderByCreatedAtAsc(actor.schoolId(), classroomId, studentId)
                .stream()
                .map(tutorChatService::toMessageView)
                .toList();
    }

    @Transactional
    public OralQuizSetView generateOralQuiz(TrustedActor actor, GenerateOralQuizRequest req) {
        if (req == null || req.classroomId() == null || req.studentId() == null) {
            throw ApiException.badRequest("CLASSROOM_AND_STUDENT_REQUIRED", "classroomId and studentId are required");
        }
        Long schoolId = actor.schoolId();
        learningServiceClient.requireClassroomInSchool(req.classroomId(), schoolId, null);
        List<ReviewItem> items = reviewItemRepository
                .findBySchoolIdAndClassroomIdAndStudentIdOrderByMasteredAscWrongCountDescCreatedAtDesc(
                        schoolId, req.classroomId(), req.studentId()
                );

        LinkedHashSet<String> topicSet = new LinkedHashSet<>();
        for (ReviewItem item : items) {
            if (item.getTopic() != null && !item.getTopic().isBlank()) {
                topicSet.add(item.getTopic().trim());
            }
        }
        if (topicSet.size() < 4) {
            List<ChatMessage> studentMsgs = messageRepository.findBySchoolIdAndClassroomIdAndStudentIdOrderByCreatedAtAsc(
                    schoolId, req.classroomId(), req.studentId()
            );
            for (ChatMessage m : studentMsgs) {
                if (m.getWeakTopic() != null && !m.getWeakTopic().isBlank()) {
                    topicSet.add(m.getWeakTopic().trim());
                }
            }
        }
        if (topicSet.isEmpty()) {
            topicSet.add("หลักการแกนกลางของบทเรียน");
            topicSet.add("การแยกตัวแปรและเงื่อนไขโจทย์");
            topicSet.add("การตรวจสอบความสมเหตุสมผลของคำตอบ");
            topicSet.add("การประยุกต์ใช้ความรู้ในสถานการณ์ใหม่");
        }

        List<String> weakTopics = new ArrayList<>(topicSet);
        List<OralQuizQuestion> questions = buildFourOralQuestions(weakTopics);

        String resolvedName = (req.studentName() != null && !req.studentName().isBlank())
                ? req.studentName().trim()
                : progressRepository.findBySchoolIdAndClassroomIdAndStudentId(schoolId, req.classroomId(), req.studentId())
                        .map(StudentProgress::getStudentName)
                        .orElse("นักเรียน #" + req.studentId());

        OralQuizSet set = new OralQuizSet();
        set.setSchoolId(schoolId);
        set.setClassroomId(req.classroomId());
        set.setTeacherId(actor.userId());
        set.setStudentId(req.studentId());
        set.setStudentName(resolvedName.length() > 200 ? resolvedName.substring(0, 200) : resolvedName);
        set.setWeakTopicsJson(objectMapper.writeValueAsString(weakTopics));
        set.setQuestionsJson(objectMapper.writeValueAsString(questions));

        return toOralQuizSetView(oralQuizSetRepository.save(set));
    }

    public List<OralQuizSetView> listOralQuizSets(TrustedActor actor, Long classroomId) {
        if (classroomId != null) {
            learningServiceClient.requireClassroomInSchool(classroomId, actor.schoolId(), null);
        }
        List<OralQuizSet> sets = classroomId != null
                ? oralQuizSetRepository.findBySchoolIdAndClassroomIdOrderByCreatedAtDesc(actor.schoolId(), classroomId)
                : oralQuizSetRepository.findBySchoolIdOrderByCreatedAtDesc(actor.schoolId());
        return sets.stream().map(this::toOralQuizSetView).toList();
    }

    public SchoolAnalyticsView getSchoolAnalytics(TrustedActor actor) {
        Long schoolId = actor.schoolId();
        long totalSessions = sessionRepository.countBySchoolId(schoolId);
        long totalMessages = messageRepository.countBySchoolId(schoolId);
        long highRiskTurns = messageRepository.countBySchoolIdAndRiskScoreGreaterThanEqual(schoolId, 60);
        long totalReviewItems = reviewItemRepository.countBySchoolId(schoolId);
        long masteredReviewItems = reviewItemRepository.countBySchoolIdAndMasteredTrue(schoolId);
        long totalQuizzes = messageRepository.countBySchoolIdAndQuizAnsweredTrue(schoolId);
        long correctQuizzes = messageRepository.countBySchoolIdAndQuizAnsweredTrueAndQuizCorrectTrue(schoolId);
        double avgQuizAccuracy = totalQuizzes == 0
                ? 0.0
                : Math.round(((double) correctQuizzes * 100.0 / totalQuizzes) * 100.0) / 100.0;

        long activeStudents = progressRepository.findBySchoolId(schoolId).stream()
                .map(StudentProgress::getStudentId)
                .distinct()
                .count();

        return new SchoolAnalyticsView(
                schoolId,
                totalSessions,
                totalMessages,
                highRiskTurns,
                totalReviewItems,
                masteredReviewItems,
                totalQuizzes,
                correctQuizzes,
                avgQuizAccuracy,
                activeStudents
        );
    }

    private List<OralQuizQuestion> buildFourOralQuestions(List<String> topics) {
        String t1 = topics.get(0);
        String t2 = topics.size() > 1 ? topics.get(1) : t1;
        String t3 = topics.size() > 2 ? topics.get(2) : t1;
        String t4 = topics.size() > 3 ? topics.get(3) : t2;

        return List.of(
                new OralQuizQuestion(
                        1,
                        t1,
                        "ช่วยอธิบายหัวใจสำคัญของเรื่อง \"" + t1 + "\" ด้วยภาษาของตัวเองสั้นๆ โดยไม่ต้องท่องจำจากชีท",
                        "ให้คะแนนเต็มเมื่อนักเรียนอธิบายความหมายและเหตุผลเบื้องหลังได้ถูกต้องด้วยคำพูดของตัวเอง ไม่ท่องจำคำตอบเดิม",
                        "ระบุนิยามหลัก, เชื่อมโยงเหตุและผล, ไม่สับสนตัวแปรสำคัญ"
                ),
                new OralQuizQuestion(
                        2,
                        t2,
                        "ถ้าครูเปลี่ยนตัวเลขหรือเงื่อนไขตั้งต้นในโจทย์เรื่อง \"" + t2 + "\" ขั้นตอนแรกที่หนูจะทำคืออะไร และเพราะเหตุใด?",
                        "สังเกตว่านักเรียนเริ่มจากการวิเคราะห์เงื่อนไขและเลือกหลักการได้เองหรือไม่ แทนการแทนค่าสูตรทันที",
                        "ระบุข้อมูลตั้งต้น, เลือกหลักการ/สูตรที่เหมาะกับเงื่อนไขใหม่, อธิบายเหตุผลได้"
                ),
                new OralQuizQuestion(
                        3,
                        t3,
                        "ในเรื่อง \"" + t3 + "\" จุดไหนที่คนมักเข้าใจผิดหรือทำพลาดบ่อย และหนูมีวิธีเช็กคำตอบของตัวเองอย่างไร?",
                        "ประเมินทักษะการตรวจสอบย้อนกลับ (Metacognition) และการรู้เท่าทันข้อผิดพลาดที่เคยเกิดขึ้น",
                        "ชี้จุดพลาดสำคัญได้ (เช่น หน่วย, เครื่องหมาย, เงื่อนไข), อธิบายวิธีตรวจทานคำตอบได้"
                ),
                new OralQuizQuestion(
                        4,
                        t4,
                        "ลองยกตัวอย่างสถานการณ์จริงนอกห้องเรียน 1 ตัวอย่างที่ใช้หลักการเรื่อง \"" + t4 + "\" พร้อมอธิบายสั้นๆ",
                        "ให้คะแนนสูงเมื่อนักเรียนเชื่อมโยงหลักการกับชีวิตจริงได้ตรงประเด็นและสอดคล้องกับวิชาการ",
                        "ตัวอย่างสอดคล้องจริง, อธิบายได้ว่าหลักการในบทเรียนทำงานอย่างไรในตัวอย่างนั้น"
                )
        );
    }

    private OralQuizSetView toOralQuizSetView(OralQuizSet set) {
        return new OralQuizSetView(
                set.getId(),
                set.getSchoolId(),
                set.getClassroomId(),
                set.getTeacherId(),
                set.getStudentId(),
                set.getStudentName(),
                tutorChatService.parseStringList(set.getWeakTopicsJson()),
                parseOralQuestions(set.getQuestionsJson()),
                set.getCreatedAt()
        );
    }

    private List<OralQuizQuestion> parseOralQuestions(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            JsonNode node = objectMapper.readTree(json);
            if (!node.isArray()) {
                return List.of();
            }
            List<OralQuizQuestion> list = new ArrayList<>();
            for (JsonNode n : node) {
                list.add(objectMapper.treeToValue(n, OralQuizQuestion.class));
            }
            return list;
        } catch (Exception ex) {
            return List.of();
        }
    }
}
