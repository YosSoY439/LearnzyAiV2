package th.ac.mju.itsci.learnzy.tutor.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import th.ac.mju.itsci.learnzy.tutor.entity.FaqCacheEntry;
import th.ac.mju.itsci.learnzy.tutor.repository.FaqCacheEntryRepository;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Locale;
import java.util.Optional;

/** Per-classroom cache of non-pivoted conceptual answers, keyed by a normalized question. */
@Service
public class FaqCacheService {

    static final int MAX_KEY_LENGTH = 512;
    static final int MIN_QUESTION_LENGTH = 12;

    private final FaqCacheEntryRepository repository;
    private final ObjectMapper objectMapper;

    public FaqCacheService(FaqCacheEntryRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    public record CachedAnswer(String reply, List<String> followUpPrompts, String weakTopic) {
    }

    public static String normalize(String question) {
        if (question == null) {
            return "";
        }
        String n = question.toLowerCase(Locale.ROOT).replaceAll("[\\s\\p{Punct}\\p{IsPunctuation}]+", "");
        return n.length() <= MAX_KEY_LENGTH ? n : n.substring(0, MAX_KEY_LENGTH);
    }

    public boolean isCacheable(
            String actionType,
            boolean storyMode,
            boolean hasImage,
            int riskScore,
            Long assignmentId,
            String question
    ) {
        boolean normalAction = actionType == null || actionType.isBlank() || "NORMAL".equalsIgnoreCase(actionType.trim());
        return normalAction
                && !storyMode
                && !hasImage
                && riskScore < 20
                && assignmentId == null
                && question != null
                && question.trim().length() >= MIN_QUESTION_LENGTH
                && !normalize(question).isEmpty();
    }

    @Transactional
    public Optional<CachedAnswer> lookup(Long schoolId, Long classroomId, String question) {
        String key = normalize(question);
        return repository.findBySchoolIdAndClassroomIdAndNormalizedQuestion(schoolId, classroomId, key)
                .map(entry -> {
                    entry.setHitCount(entry.getHitCount() + 1);
                    repository.save(entry);
                    return new CachedAnswer(
                            entry.getCachedReply(),
                            parseList(entry.getFollowUpPromptsJson()),
                            entry.getWeakTopic()
                    );
                });
    }

    @Transactional
    public void store(Long schoolId, Long classroomId, String question, String reply, List<String> followUps, String weakTopic) {
        String key = normalize(question);
        if (key.isEmpty() || reply == null || reply.isBlank()) {
            return;
        }
        if (repository.findBySchoolIdAndClassroomIdAndNormalizedQuestion(schoolId, classroomId, key).isPresent()) {
            return;
        }
        FaqCacheEntry entry = new FaqCacheEntry();
        entry.setSchoolId(schoolId);
        entry.setClassroomId(classroomId);
        entry.setNormalizedQuestion(key);
        entry.setSampleQuestion(question.trim());
        entry.setCachedReply(reply);
        entry.setFollowUpPromptsJson(followUps == null ? null : objectMapper.writeValueAsString(followUps));
        entry.setWeakTopic(weakTopic != null && weakTopic.length() > 200 ? weakTopic.substring(0, 200) : weakTopic);
        entry.setHitCount(1);
        repository.save(entry);
    }

    private List<String> parseList(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, objectMapper.getTypeFactory().constructCollectionType(List.class, String.class));
        } catch (Exception ex) {
            return List.of();
        }
    }
}
