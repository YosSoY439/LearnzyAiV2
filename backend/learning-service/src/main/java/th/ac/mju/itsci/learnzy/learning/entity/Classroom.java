package th.ac.mju.itsci.learnzy.learning.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "classrooms", schema = "learning")
public class Classroom {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "school_id", nullable = false)
    private Long schoolId;

    @Column(name = "term_id")
    private Long termId;

    @Column(name = "teacher_id", nullable = false)
    private Long teacherId;

    @Column(name = "teacher_name", nullable = false, length = 200)
    private String teacherName;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "subject", nullable = false, length = 160)
    private String subject;

    @Column(name = "grade_level", nullable = false, length = 80)
    private String gradeLevel;

    @Column(name = "join_code", nullable = false, unique = true, length = 32)
    private String joinCode;

    @Column(name = "locked", nullable = false)
    private boolean locked;

    @Column(name = "require_approval", nullable = false)
    private boolean requireApproval;

    @Column(name = "lesson_scope", columnDefinition = "TEXT")
    private String lessonScope;

    @Column(name = "learning_objectives", columnDefinition = "TEXT")
    private String learningObjectives;

    @Column(name = "central_problem", columnDefinition = "TEXT")
    private String centralProblem;

    @Column(name = "teaching_style", length = 120)
    private String teachingStyle;

    @Column(name = "hint_level", length = 80)
    private String hintLevel;

    @Column(name = "classroom_rules", columnDefinition = "TEXT")
    private String classroomRules;

    @Column(name = "persona_id")
    private Long personaId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) {
            createdAt = now;
        }
        if (updatedAt == null) {
            updatedAt = now;
        }
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getSchoolId() { return schoolId; }
    public void setSchoolId(Long schoolId) { this.schoolId = schoolId; }

    public Long getTermId() { return termId; }
    public void setTermId(Long termId) { this.termId = termId; }

    public Long getTeacherId() { return teacherId; }
    public void setTeacherId(Long teacherId) { this.teacherId = teacherId; }

    public String getTeacherName() { return teacherName; }
    public void setTeacherName(String teacherName) { this.teacherName = teacherName; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getSubject() { return subject; }
    public void setSubject(String subject) { this.subject = subject; }

    public String getGradeLevel() { return gradeLevel; }
    public void setGradeLevel(String gradeLevel) { this.gradeLevel = gradeLevel; }

    public String getJoinCode() { return joinCode; }
    public void setJoinCode(String joinCode) { this.joinCode = joinCode; }

    public boolean isLocked() { return locked; }
    public void setLocked(boolean locked) { this.locked = locked; }

    public boolean isRequireApproval() { return requireApproval; }
    public void setRequireApproval(boolean requireApproval) { this.requireApproval = requireApproval; }

    public String getLessonScope() { return lessonScope; }
    public void setLessonScope(String lessonScope) { this.lessonScope = lessonScope; }

    public String getLearningObjectives() { return learningObjectives; }
    public void setLearningObjectives(String learningObjectives) { this.learningObjectives = learningObjectives; }

    public String getCentralProblem() { return centralProblem; }
    public void setCentralProblem(String centralProblem) { this.centralProblem = centralProblem; }

    public String getTeachingStyle() { return teachingStyle; }
    public void setTeachingStyle(String teachingStyle) { this.teachingStyle = teachingStyle; }

    public String getHintLevel() { return hintLevel; }
    public void setHintLevel(String hintLevel) { this.hintLevel = hintLevel; }

    public String getClassroomRules() { return classroomRules; }
    public void setClassroomRules(String classroomRules) { this.classroomRules = classroomRules; }

    public Long getPersonaId() { return personaId; }
    public void setPersonaId(Long personaId) { this.personaId = personaId; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
