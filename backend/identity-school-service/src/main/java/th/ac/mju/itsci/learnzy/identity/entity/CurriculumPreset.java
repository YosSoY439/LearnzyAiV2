package th.ac.mju.itsci.learnzy.identity.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "curriculum_presets", schema = "identity")
public class CurriculumPreset {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "preset_key", nullable = false, unique = true, length = 80)
    private String presetKey;

    @Column(name = "subject_name", nullable = false, length = 200)
    private String subjectName;

    @Column(name = "grade_level", nullable = false, length = 80)
    private String gradeLevel;

    @Column(name = "lesson_scope", columnDefinition = "TEXT")
    private String lessonScope;

    @Column(name = "learning_objectives", columnDefinition = "TEXT")
    private String learningObjectives;

    @Column(name = "curriculum_reference", length = 255)
    private String curriculumReference;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getPresetKey() { return presetKey; }
    public void setPresetKey(String presetKey) { this.presetKey = presetKey; }

    public String getSubjectName() { return subjectName; }
    public void setSubjectName(String subjectName) { this.subjectName = subjectName; }

    public String getGradeLevel() { return gradeLevel; }
    public void setGradeLevel(String gradeLevel) { this.gradeLevel = gradeLevel; }

    public String getLessonScope() { return lessonScope; }
    public void setLessonScope(String lessonScope) { this.lessonScope = lessonScope; }

    public String getLearningObjectives() { return learningObjectives; }
    public void setLearningObjectives(String learningObjectives) { this.learningObjectives = learningObjectives; }

    public String getCurriculumReference() { return curriculumReference; }
    public void setCurriculumReference(String curriculumReference) { this.curriculumReference = curriculumReference; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
