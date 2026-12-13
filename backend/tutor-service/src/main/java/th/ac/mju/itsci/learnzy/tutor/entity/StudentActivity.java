package th.ac.mju.itsci.learnzy.tutor.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "student_activities", schema = "tutor")
public class StudentActivity {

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

    @Column(name = "active_seconds", nullable = false)
    private long activeSeconds = 0;

    @Column(name = "paste_count", nullable = false)
    private int pasteCount = 0;

    @Column(name = "edit_count", nullable = false)
    private int editCount = 0;

    @Column(name = "delete_count", nullable = false)
    private int deleteCount = 0;

    @Column(name = "tab_switch_count", nullable = false)
    private int tabSwitchCount = 0;

    @Column(name = "hint_request_count", nullable = false)
    private int hintRequestCount = 0;

    @Column(name = "cheat_alert_count", nullable = false)
    private int cheatAlertCount = 0;

    @Column(name = "self_solved_count", nullable = false)
    private int selfSolvedCount = 0;

    @Column(name = "progress_by_topic_json", columnDefinition = "TEXT")
    private String progressByTopicJson;

    @Column(name = "last_active_at", nullable = false)
    private Instant lastActiveAt;

    @PrePersist
    @PreUpdate
    void onTouch() {
        lastActiveAt = Instant.now();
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
    public long getActiveSeconds() { return activeSeconds; }
    public void setActiveSeconds(long activeSeconds) { this.activeSeconds = activeSeconds; }
    public int getPasteCount() { return pasteCount; }
    public void setPasteCount(int pasteCount) { this.pasteCount = pasteCount; }
    public int getEditCount() { return editCount; }
    public void setEditCount(int editCount) { this.editCount = editCount; }
    public int getDeleteCount() { return deleteCount; }
    public void setDeleteCount(int deleteCount) { this.deleteCount = deleteCount; }
    public int getTabSwitchCount() { return tabSwitchCount; }
    public void setTabSwitchCount(int tabSwitchCount) { this.tabSwitchCount = tabSwitchCount; }
    public int getHintRequestCount() { return hintRequestCount; }
    public void setHintRequestCount(int hintRequestCount) { this.hintRequestCount = hintRequestCount; }
    public int getCheatAlertCount() { return cheatAlertCount; }
    public void setCheatAlertCount(int cheatAlertCount) { this.cheatAlertCount = cheatAlertCount; }
    public int getSelfSolvedCount() { return selfSolvedCount; }
    public void setSelfSolvedCount(int selfSolvedCount) { this.selfSolvedCount = selfSolvedCount; }
    public String getProgressByTopicJson() { return progressByTopicJson; }
    public void setProgressByTopicJson(String progressByTopicJson) { this.progressByTopicJson = progressByTopicJson; }
    public Instant getLastActiveAt() { return lastActiveAt; }
    public void setLastActiveAt(Instant lastActiveAt) { this.lastActiveAt = lastActiveAt; }
}
