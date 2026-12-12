package th.ac.mju.itsci.learnzy.identity.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "schools", schema = "identity")
public class School {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "school_code", nullable = false, unique = true, length = 32)
    private String schoolCode;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private SchoolStatus status = SchoolStatus.ACTIVE;

    @Column(name = "max_students", nullable = false)
    private int maxStudents = 500;

    @Column(name = "daily_message_limit", nullable = false)
    private int dailyMessageLimit = 5000;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
        if (status == null) {
            status = SchoolStatus.ACTIVE;
        }
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getSchoolCode() { return schoolCode; }
    public void setSchoolCode(String schoolCode) { this.schoolCode = schoolCode; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public SchoolStatus getStatus() { return status; }
    public void setStatus(SchoolStatus status) { this.status = status; }

    public int getMaxStudents() { return maxStudents; }
    public void setMaxStudents(int maxStudents) { this.maxStudents = maxStudents; }

    public int getDailyMessageLimit() { return dailyMessageLimit; }
    public void setDailyMessageLimit(int dailyMessageLimit) { this.dailyMessageLimit = dailyMessageLimit; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
