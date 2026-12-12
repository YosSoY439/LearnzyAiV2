package th.ac.mju.itsci.learnzy.tutor.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "student_progress", schema = "tutor")
public class StudentProgress {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "school_id", nullable = false)
    private Long schoolId;

    @Column(name = "classroom_id", nullable = false)
    private Long classroomId;

    @Column(name = "student_id", nullable = false)
    private Long studentId;

    @Column(name = "student_username", nullable = false, length = 120)
    private String studentUsername;

    @Column(name = "student_name", nullable = false, length = 200)
    private String studentName;

    @Column(name = "xp", nullable = false)
    private int xp = 0;

    @Column(name = "level_no", nullable = false)
    private int levelNo = 1;

    @Column(name = "combo", nullable = false)
    private int combo = 0;

    @Column(name = "max_combo", nullable = false)
    private int maxCombo = 0;

    @Column(name = "total_quizzes", nullable = false)
    private int totalQuizzes = 0;

    @Column(name = "correct_quizzes", nullable = false)
    private int correctQuizzes = 0;

    @Column(name = "boss_wins", nullable = false)
    private int bossWins = 0;

    @Column(name = "badges_json", columnDefinition = "TEXT")
    private String badgesJson;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    void onTouch() {
        updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getSchoolId() { return schoolId; }
    public void setSchoolId(Long schoolId) { this.schoolId = schoolId; }

    public Long getClassroomId() { return classroomId; }
    public void setClassroomId(Long classroomId) { this.classroomId = classroomId; }

    public Long getStudentId() { return studentId; }
    public void setStudentId(Long studentId) { this.studentId = studentId; }

    public String getStudentUsername() { return studentUsername; }
    public void setStudentUsername(String studentUsername) { this.studentUsername = studentUsername; }

    public String getStudentName() { return studentName; }
    public void setStudentName(String studentName) { this.studentName = studentName; }

    public int getXp() { return xp; }
    public void setXp(int xp) { this.xp = xp; }

    public int getLevelNo() { return levelNo; }
    public void setLevelNo(int levelNo) { this.levelNo = levelNo; }

    public int getCombo() { return combo; }
    public void setCombo(int combo) { this.combo = combo; }

    public int getMaxCombo() { return maxCombo; }
    public void setMaxCombo(int maxCombo) { this.maxCombo = maxCombo; }

    public int getTotalQuizzes() { return totalQuizzes; }
    public void setTotalQuizzes(int totalQuizzes) { this.totalQuizzes = totalQuizzes; }

    public int getCorrectQuizzes() { return correctQuizzes; }
    public void setCorrectQuizzes(int correctQuizzes) { this.correctQuizzes = correctQuizzes; }

    public int getBossWins() { return bossWins; }
    public void setBossWins(int bossWins) { this.bossWins = bossWins; }

    public String getBadgesJson() { return badgesJson; }
    public void setBadgesJson(String badgesJson) { this.badgesJson = badgesJson; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
