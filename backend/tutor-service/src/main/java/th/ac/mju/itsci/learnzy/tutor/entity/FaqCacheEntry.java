package th.ac.mju.itsci.learnzy.tutor.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "faq_cache_entries", schema = "tutor")
public class FaqCacheEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "school_id", nullable = false)
    private Long schoolId;

    @Column(name = "classroom_id", nullable = false)
    private Long classroomId;

    @Column(name = "normalized_question", nullable = false, length = 512)
    private String normalizedQuestion;

    @Column(name = "sample_question", nullable = false, columnDefinition = "TEXT")
    private String sampleQuestion;

    @Column(name = "cached_reply", nullable = false, columnDefinition = "TEXT")
    private String cachedReply;

    @Column(name = "follow_up_prompts_json", columnDefinition = "TEXT")
    private String followUpPromptsJson;

    @Column(name = "weak_topic", length = 200)
    private String weakTopic;

    @Column(name = "hit_count", nullable = false)
    private int hitCount = 1;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getSchoolId() { return schoolId; }
    public void setSchoolId(Long schoolId) { this.schoolId = schoolId; }
    public Long getClassroomId() { return classroomId; }
    public void setClassroomId(Long classroomId) { this.classroomId = classroomId; }
    public String getNormalizedQuestion() { return normalizedQuestion; }
    public void setNormalizedQuestion(String normalizedQuestion) { this.normalizedQuestion = normalizedQuestion; }
    public String getSampleQuestion() { return sampleQuestion; }
    public void setSampleQuestion(String sampleQuestion) { this.sampleQuestion = sampleQuestion; }
    public String getCachedReply() { return cachedReply; }
    public void setCachedReply(String cachedReply) { this.cachedReply = cachedReply; }
    public String getFollowUpPromptsJson() { return followUpPromptsJson; }
    public void setFollowUpPromptsJson(String followUpPromptsJson) { this.followUpPromptsJson = followUpPromptsJson; }
    public String getWeakTopic() { return weakTopic; }
    public void setWeakTopic(String weakTopic) { this.weakTopic = weakTopic; }
    public int getHitCount() { return hitCount; }
    public void setHitCount(int hitCount) { this.hitCount = hitCount; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
