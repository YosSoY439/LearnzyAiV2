package th.ac.mju.itsci.learnzy.tutor.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.StudentProgressView;
import th.ac.mju.itsci.learnzy.tutor.entity.StudentProgress;
import th.ac.mju.itsci.learnzy.tutor.repository.StudentProgressRepository;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Service
public class GamificationService {

    public static final int XP_PER_CHAT_TURN = 10;
    public static final int XP_PER_QUIZ_CORRECT = 25;
    public static final int XP_PER_QUIZ_ATTEMPT = 5;
    public static final int XP_PER_REVIEW_PRACTICE = 15;
    public static final int XP_PER_REVIEW_MASTERED_BONUS = 20;
    public static final int XP_PER_BOSS_WIN = 100;
    public static final int XP_PER_BOSS_ATTEMPT = 20;

    private final StudentProgressRepository progressRepository;
    private final ObjectMapper objectMapper;

    public GamificationService(StudentProgressRepository progressRepository, ObjectMapper objectMapper) {
        this.progressRepository = progressRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public StudentProgress getOrCreateProgress(
            Long schoolId,
            Long classroomId,
            Long studentId,
            String studentUsername,
            String studentName
    ) {
        return progressRepository.findBySchoolIdAndClassroomIdAndStudentId(schoolId, classroomId, studentId)
                .map(existing -> {
                    if (studentName != null && !studentName.isBlank() && !studentName.equals(existing.getStudentName())) {
                        existing.setStudentName(studentName);
                        return progressRepository.save(existing);
                    }
                    return existing;
                })
                .orElseGet(() -> {
                    StudentProgress p = new StudentProgress();
                    p.setSchoolId(schoolId);
                    p.setClassroomId(classroomId);
                    p.setStudentId(studentId);
                    p.setStudentUsername(studentUsername != null && !studentUsername.isBlank() ? studentUsername : "student-" + studentId);
                    p.setStudentName(studentName != null && !studentName.isBlank() ? studentName : p.getStudentUsername());
                    p.setBadgesJson("[]");
                    return progressRepository.save(p);
                });
    }

    @Transactional
    public StudentProgress recordChatTurn(
            Long schoolId,
            Long classroomId,
            Long studentId,
            String studentUsername,
            String studentName,
            int riskScore
    ) {
        StudentProgress p = getOrCreateProgress(schoolId, classroomId, studentId, studentUsername, studentName);
        int earned = riskScore >= 60 ? 2 : XP_PER_CHAT_TURN;
        addXpAndRefresh(p, earned);
        addBadgeIfMissing(p, "FIRST_STEP");
        return progressRepository.save(p);
    }

    @Transactional
    public StudentProgress recordQuizResult(
            Long schoolId,
            Long classroomId,
            Long studentId,
            String studentUsername,
            String studentName,
            boolean correct
    ) {
        StudentProgress p = getOrCreateProgress(schoolId, classroomId, studentId, studentUsername, studentName);
        p.setTotalQuizzes(p.getTotalQuizzes() + 1);
        int earned;
        if (correct) {
            p.setCorrectQuizzes(p.getCorrectQuizzes() + 1);
            p.setCombo(p.getCombo() + 1);
            if (p.getCombo() > p.getMaxCombo()) {
                p.setMaxCombo(p.getCombo());
            }
            earned = XP_PER_QUIZ_CORRECT + Math.min(25, (p.getCombo() - 1) * 5);
            if (p.getCombo() >= 3) {
                addBadgeIfMissing(p, "COMBO_STREAK");
            }
            if (p.getCorrectQuizzes() >= 5) {
                addBadgeIfMissing(p, "QUIZ_SHARPSHOOTER");
            }
        } else {
            p.setCombo(0);
            earned = XP_PER_QUIZ_ATTEMPT;
        }
        addXpAndRefresh(p, earned);
        return progressRepository.save(p);
    }

    @Transactional
    public StudentProgress recordReviewPractice(
            Long schoolId,
            Long classroomId,
            Long studentId,
            String studentUsername,
            String studentName,
            boolean newlyMastered
    ) {
        StudentProgress p = getOrCreateProgress(schoolId, classroomId, studentId, studentUsername, studentName);
        int earned = XP_PER_REVIEW_PRACTICE + (newlyMastered ? XP_PER_REVIEW_MASTERED_BONUS : 0);
        addXpAndRefresh(p, earned);
        if (newlyMastered) {
            addBadgeIfMissing(p, "REVIEW_MASTER");
        }
        return progressRepository.save(p);
    }

    @Transactional
    public StudentProgress recordBossBattleCompletion(
            Long schoolId,
            Long classroomId,
            Long studentId,
            String studentUsername,
            String studentName,
            boolean won,
            int xpAwarded
    ) {
        StudentProgress p = getOrCreateProgress(schoolId, classroomId, studentId, studentUsername, studentName);
        if (won) {
            p.setBossWins(p.getBossWins() + 1);
            addBadgeIfMissing(p, "BOSS_SLAYER");
            if (p.getBossWins() >= 3) {
                addBadgeIfMissing(p, "BOSS_CHAMPION");
            }
        }
        addXpAndRefresh(p, xpAwarded);
        return progressRepository.save(p);
    }

    public StudentProgressView toView(StudentProgress p) {
        return new StudentProgressView(
                p.getId(),
                p.getSchoolId(),
                p.getClassroomId(),
                p.getStudentId(),
                p.getStudentUsername(),
                p.getStudentName(),
                p.getXp(),
                p.getLevelNo(),
                p.getCombo(),
                p.getMaxCombo(),
                p.getTotalQuizzes(),
                p.getCorrectQuizzes(),
                p.getBossWins(),
                readBadges(p.getBadgesJson()),
                p.getUpdatedAt()
        );
    }

    public List<String> readBadges(String badgesJson) {
        if (badgesJson == null || badgesJson.isBlank()) {
            return List.of();
        }
        try {
            JsonNode node = objectMapper.readTree(badgesJson);
            if (!node.isArray()) {
                return List.of();
            }
            List<String> list = new ArrayList<>();
            for (JsonNode item : node) {
                String val = item.asString("").trim();
                if (!val.isBlank()) {
                    list.add(val);
                }
            }
            return list;
        } catch (Exception ex) {
            return List.of();
        }
    }

    private void addXpAndRefresh(StudentProgress p, int xpDelta) {
        p.setXp(p.getXp() + Math.max(0, xpDelta));
        int newLevel = 1 + (p.getXp() / 100);
        p.setLevelNo(newLevel);
        if (newLevel >= 3) {
            addBadgeIfMissing(p, "RISING_SCHOLAR");
        }
    }

    private void addBadgeIfMissing(StudentProgress p, String badge) {
        Set<String> badges = new LinkedHashSet<>(readBadges(p.getBadgesJson()));
        if (badges.add(badge)) {
            p.setBadgesJson(objectMapper.writeValueAsString(new ArrayList<>(badges)));
        }
    }
}
