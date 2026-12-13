package th.ac.mju.itsci.learnzy.tutor.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "chat_messages", schema = "tutor")
public class ChatMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "school_id", nullable = false)
    private Long schoolId;

    @Column(name = "session_id", nullable = false)
    private Long sessionId;

    @Column(name = "classroom_id", nullable = false)
    private Long classroomId;

    @Column(name = "student_id", nullable = false)
    private Long studentId;

    @Column(name = "role", nullable = false, length = 20)
    private String role;

    @Column(name = "content", nullable = false, columnDefinition = "TEXT")
    private String content;

    @Column(name = "quick_quiz_json", columnDefinition = "TEXT")
    private String quickQuizJson;

    @Column(name = "follow_up_prompts_json", columnDefinition = "TEXT")
    private String followUpPromptsJson;

    @Column(name = "citations_json", columnDefinition = "TEXT")
    private String citationsJson;

    @Column(name = "weak_topic", length = 200)
    private String weakTopic;

    @Column(name = "image_name", length = 255)
    private String imageName;

    @Column(name = "risk_score", nullable = false)
    private int riskScore = 0;

    @Column(name = "risk_level", nullable = false, length = 20)
    private String riskLevel = "LOW";

    @Column(name = "risk_reasons_json", columnDefinition = "TEXT")
    private String riskReasonsJson;

    @Column(name = "feedback", length = 16)
    private String feedback;

    @Column(name = "quiz_answered", nullable = false)
    private boolean quizAnswered = false;

    @Column(name = "quiz_correct")
    private Boolean quizCorrect;

    @Column(name = "pivoted", nullable = false)
    private boolean pivoted = false;

    @Column(name = "risk_warning", columnDefinition = "TEXT")
    private String riskWarning;

    @Column(name = "image_data_url", columnDefinition = "TEXT")
    private String imageDataUrl;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
        if (riskLevel == null || riskLevel.isBlank()) {
            riskLevel = "LOW";
        }
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getSchoolId() { return schoolId; }
    public void setSchoolId(Long schoolId) { this.schoolId = schoolId; }

    public Long getSessionId() { return sessionId; }
    public void setSessionId(Long sessionId) { this.sessionId = sessionId; }

    public Long getClassroomId() { return classroomId; }
    public void setClassroomId(Long classroomId) { this.classroomId = classroomId; }

    public Long getStudentId() { return studentId; }
    public void setStudentId(Long studentId) { this.studentId = studentId; }

    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }

    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }

    public String getQuickQuizJson() { return quickQuizJson; }
    public void setQuickQuizJson(String quickQuizJson) { this.quickQuizJson = quickQuizJson; }

    public String getFollowUpPromptsJson() { return followUpPromptsJson; }
    public void setFollowUpPromptsJson(String followUpPromptsJson) { this.followUpPromptsJson = followUpPromptsJson; }

    public String getCitationsJson() { return citationsJson; }
    public void setCitationsJson(String citationsJson) { this.citationsJson = citationsJson; }

    public String getWeakTopic() { return weakTopic; }
    public void setWeakTopic(String weakTopic) { this.weakTopic = weakTopic; }

    public String getImageName() { return imageName; }
    public void setImageName(String imageName) { this.imageName = imageName; }

    public int getRiskScore() { return riskScore; }
    public void setRiskScore(int riskScore) { this.riskScore = riskScore; }

    public String getRiskLevel() { return riskLevel; }
    public void setRiskLevel(String riskLevel) { this.riskLevel = riskLevel; }

    public String getRiskReasonsJson() { return riskReasonsJson; }
    public void setRiskReasonsJson(String riskReasonsJson) { this.riskReasonsJson = riskReasonsJson; }

    public String getFeedback() { return feedback; }
    public void setFeedback(String feedback) { this.feedback = feedback; }

    public boolean isQuizAnswered() { return quizAnswered; }
    public void setQuizAnswered(boolean quizAnswered) { this.quizAnswered = quizAnswered; }

    public Boolean getQuizCorrect() { return quizCorrect; }
    public void setQuizCorrect(Boolean quizCorrect) { this.quizCorrect = quizCorrect; }

    public boolean isPivoted() { return pivoted; }
    public void setPivoted(boolean pivoted) { this.pivoted = pivoted; }

    public String getRiskWarning() { return riskWarning; }
    public void setRiskWarning(String riskWarning) { this.riskWarning = riskWarning; }

    public String getImageDataUrl() { return imageDataUrl; }
    public void setImageDataUrl(String imageDataUrl) { this.imageDataUrl = imageDataUrl; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
