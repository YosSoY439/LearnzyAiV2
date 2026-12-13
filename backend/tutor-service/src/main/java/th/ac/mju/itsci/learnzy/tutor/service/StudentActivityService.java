package th.ac.mju.itsci.learnzy.tutor.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.ActivityHeartbeatRequest;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.StudentActivityView;
import th.ac.mju.itsci.learnzy.tutor.entity.StudentActivity;
import th.ac.mju.itsci.learnzy.tutor.exception.ApiException;
import th.ac.mju.itsci.learnzy.tutor.repository.StudentActivityRepository;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class StudentActivityService {

    static final int MAX_SECONDS_DELTA = 600;
    static final int MAX_COUNT_DELTA = 1000;
    static final int MAX_TOPICS = 50;

    private final StudentActivityRepository repository;
    private final LearningServiceClient learningServiceClient;
    private final ObjectMapper objectMapper;

    public StudentActivityService(
            StudentActivityRepository repository,
            LearningServiceClient learningServiceClient,
            ObjectMapper objectMapper
    ) {
        this.repository = repository;
        this.learningServiceClient = learningServiceClient;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public StudentActivityView heartbeat(TrustedActor actor, ActivityHeartbeatRequest req) {
        if (req == null || req.classroomId() == null) {
            throw ApiException.badRequest("CLASSROOM_REQUIRED", "classroomId is required");
        }
        learningServiceClient.requireClassroomInSchool(req.classroomId(), actor.schoolId(), null);
        StudentActivity a = getOrCreate(actor.schoolId(), req.classroomId(), actor.userId(), actor.username(),
                req.studentName() != null && !req.studentName().isBlank() ? req.studentName().trim() : actor.username());
        a.setActiveSeconds(a.getActiveSeconds() + clamp(req.activeSecondsDelta(), 0, MAX_SECONDS_DELTA));
        a.setPasteCount(a.getPasteCount() + (int) clamp(req.pasteDelta(), 0, MAX_COUNT_DELTA));
        a.setEditCount(a.getEditCount() + (int) clamp(req.editDelta(), 0, MAX_COUNT_DELTA));
        a.setDeleteCount(a.getDeleteCount() + (int) clamp(req.deleteDelta(), 0, MAX_COUNT_DELTA));
        a.setTabSwitchCount(a.getTabSwitchCount() + (int) clamp(req.tabSwitchDelta(), 0, MAX_COUNT_DELTA));
        a.setHintRequestCount(a.getHintRequestCount() + (int) clamp(req.hintDelta(), 0, MAX_COUNT_DELTA));
        a.setCheatAlertCount(a.getCheatAlertCount() + (int) clamp(req.cheatDelta(), 0, MAX_COUNT_DELTA));
        a.setSelfSolvedCount(a.getSelfSolvedCount() + (int) clamp(req.selfSolvedDelta(), 0, MAX_COUNT_DELTA));
        if (req.progressByTopic() != null && !req.progressByTopic().isEmpty()) {
            Map<String, Integer> merged = parseProgress(a.getProgressByTopicJson());
            for (Map.Entry<String, Integer> e : req.progressByTopic().entrySet()) {
                String topic = normalizeTopic(e.getKey());
                if (topic == null || e.getValue() == null) {
                    continue;
                }
                if (!merged.containsKey(topic) && merged.size() >= MAX_TOPICS) {
                    continue;
                }
                merged.put(topic, Math.max(0, Math.min(100, e.getValue())));
            }
            a.setProgressByTopicJson(objectMapper.writeValueAsString(merged));
        }
        return toView(repository.save(a));
    }

    public StudentActivityView getMine(TrustedActor actor, Long classroomId) {
        if (classroomId == null) {
            throw ApiException.badRequest("CLASSROOM_REQUIRED", "classroomId is required");
        }
        return repository.findBySchoolIdAndClassroomIdAndStudentId(actor.schoolId(), classroomId, actor.userId())
                .map(this::toView)
                .orElseGet(() -> new StudentActivityView(
                        classroomId, actor.userId(), actor.username(), actor.username(),
                        0, 0, 0, 0, 0, 0, 0, 0, Map.of(), null
                ));
    }

    /** Server-side signals recorded during chat turns and quiz answers. */
    @Transactional
    public void recordSignals(
            Long schoolId,
            Long classroomId,
            Long studentId,
            String username,
            String studentName,
            int hintDelta,
            int cheatDelta,
            int selfSolvedDelta,
            String topic,
            int topicProgressDelta
    ) {
        if (hintDelta == 0 && cheatDelta == 0 && selfSolvedDelta == 0 && (topic == null || topicProgressDelta == 0)) {
            return;
        }
        StudentActivity a = getOrCreate(schoolId, classroomId, studentId, username, studentName);
        a.setHintRequestCount(a.getHintRequestCount() + hintDelta);
        a.setCheatAlertCount(a.getCheatAlertCount() + cheatDelta);
        a.setSelfSolvedCount(a.getSelfSolvedCount() + selfSolvedDelta);
        String t = normalizeTopic(topic);
        if (t != null && topicProgressDelta != 0) {
            Map<String, Integer> progress = parseProgress(a.getProgressByTopicJson());
            if (progress.containsKey(t) || progress.size() < MAX_TOPICS) {
                int next = Math.max(0, Math.min(100, progress.getOrDefault(t, 0) + topicProgressDelta));
                progress.put(t, next);
                a.setProgressByTopicJson(objectMapper.writeValueAsString(progress));
            }
        }
        repository.save(a);
    }

    public StudentActivityView toView(StudentActivity a) {
        return new StudentActivityView(
                a.getClassroomId(),
                a.getStudentId(),
                a.getStudentUsername(),
                a.getStudentName(),
                a.getActiveSeconds(),
                a.getPasteCount(),
                a.getEditCount(),
                a.getDeleteCount(),
                a.getTabSwitchCount(),
                a.getHintRequestCount(),
                a.getCheatAlertCount(),
                a.getSelfSolvedCount(),
                parseProgress(a.getProgressByTopicJson()),
                a.getLastActiveAt()
        );
    }

    public Map<String, Integer> parseProgress(String json) {
        Map<String, Integer> result = new LinkedHashMap<>();
        if (json == null || json.isBlank()) {
            return result;
        }
        try {
            JsonNode node = objectMapper.readTree(json);
            if (node.isObject()) {
                for (Map.Entry<String, JsonNode> e : node.properties()) {
                    result.put(e.getKey(), Math.max(0, Math.min(100, e.getValue().asInt(0))));
                }
            }
        } catch (Exception ex) {
            return new LinkedHashMap<>();
        }
        return result;
    }

    private StudentActivity getOrCreate(Long schoolId, Long classroomId, Long studentId, String username, String name) {
        return repository.findBySchoolIdAndClassroomIdAndStudentId(schoolId, classroomId, studentId)
                .orElseGet(() -> {
                    StudentActivity created = new StudentActivity();
                    created.setSchoolId(schoolId);
                    created.setClassroomId(classroomId);
                    created.setStudentId(studentId);
                    created.setStudentUsername(truncate(username, 120));
                    created.setStudentName(truncate(name != null && !name.isBlank() ? name : username, 200));
                    return created;
                });
    }

    private static String normalizeTopic(String topic) {
        if (topic == null || topic.isBlank()) {
            return null;
        }
        return truncate(topic.trim(), 120);
    }

    private static long clamp(Number value, long min, long max) {
        if (value == null) {
            return 0;
        }
        return Math.max(min, Math.min(max, value.longValue()));
    }

    private static String truncate(String s, int max) {
        if (s == null) {
            return "";
        }
        return s.length() <= max ? s : s.substring(0, max);
    }
}
