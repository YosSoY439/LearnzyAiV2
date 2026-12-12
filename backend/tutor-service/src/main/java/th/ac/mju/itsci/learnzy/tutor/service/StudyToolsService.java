package th.ac.mju.itsci.learnzy.tutor.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.*;
import th.ac.mju.itsci.learnzy.tutor.entity.BossBattle;
import th.ac.mju.itsci.learnzy.tutor.entity.ReviewItem;
import th.ac.mju.itsci.learnzy.tutor.entity.StudentGoal;
import th.ac.mju.itsci.learnzy.tutor.entity.StudentProgress;
import th.ac.mju.itsci.learnzy.tutor.exception.ApiException;
import th.ac.mju.itsci.learnzy.tutor.repository.BossBattleRepository;
import th.ac.mju.itsci.learnzy.tutor.repository.ReviewItemRepository;
import th.ac.mju.itsci.learnzy.tutor.repository.StudentGoalRepository;
import th.ac.mju.itsci.learnzy.tutor.repository.StudentProgressRepository;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Service
public class StudyToolsService {

    private final StudentProgressRepository progressRepository;
    private final StudentGoalRepository goalRepository;
    private final BossBattleRepository bossBattleRepository;
    private final ReviewItemRepository reviewItemRepository;
    private final GamificationService gamificationService;
    private final LearningServiceClient learningServiceClient;
    private final ObjectMapper objectMapper;

    public StudyToolsService(
            StudentProgressRepository progressRepository,
            StudentGoalRepository goalRepository,
            BossBattleRepository bossBattleRepository,
            ReviewItemRepository reviewItemRepository,
            GamificationService gamificationService,
            LearningServiceClient learningServiceClient,
            ObjectMapper objectMapper
    ) {
        this.progressRepository = progressRepository;
        this.goalRepository = goalRepository;
        this.bossBattleRepository = bossBattleRepository;
        this.reviewItemRepository = reviewItemRepository;
        this.gamificationService = gamificationService;
        this.learningServiceClient = learningServiceClient;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public StudentProgressView getProgress(TrustedActor actor, Long classroomId) {
        if (classroomId != null) {
            StudentProgress progress = gamificationService.getOrCreateProgress(
                    actor.schoolId(), classroomId, actor.userId(), actor.username(), actor.username()
            );
            return gamificationService.toView(progress);
        }
        List<StudentProgress> list = progressRepository.findBySchoolIdAndStudentIdOrderByUpdatedAtDesc(
                actor.schoolId(), actor.userId()
        );
        if (list.isEmpty()) {
            return new StudentProgressView(
                    null, actor.schoolId(), null, actor.userId(), actor.username(), actor.username(),
                    0, 1, 0, 0, 0, 0, 0, List.of(), Instant.now()
            );
        }
        return gamificationService.toView(list.get(0));
    }

    public List<StudentGoalView> listGoals(TrustedActor actor, Long classroomId) {
        List<StudentGoal> goals = classroomId != null
                ? goalRepository.findBySchoolIdAndClassroomIdAndStudentIdOrderByCompletedAscCreatedAtDesc(
                        actor.schoolId(), classroomId, actor.userId())
                : goalRepository.findBySchoolIdAndStudentIdOrderByCompletedAscCreatedAtDesc(
                        actor.schoolId(), actor.userId());
        return goals.stream().map(this::toGoalView).toList();
    }

    @Transactional
    public StudentGoalView createGoal(TrustedActor actor, CreateGoalRequest req) {
        if (req == null || req.classroomId() == null) {
            throw ApiException.badRequest("CLASSROOM_REQUIRED", "classroomId is required");
        }
        if (req.title() == null || req.title().isBlank()) {
            throw ApiException.badRequest("TITLE_REQUIRED", "Goal title is required");
        }
        learningServiceClient.requireClassroomInSchool(req.classroomId(), actor.schoolId(), null);
        StudentGoal goal = new StudentGoal();
        goal.setSchoolId(actor.schoolId());
        goal.setClassroomId(req.classroomId());
        goal.setStudentId(actor.userId());
        goal.setTitle(req.title().trim().length() > 255 ? req.title().trim().substring(0, 255) : req.title().trim());
        goal.setCompleted(false);
        return toGoalView(goalRepository.save(goal));
    }

    @Transactional
    public StudentGoalView updateGoal(TrustedActor actor, Long goalId, UpdateGoalRequest req) {
        StudentGoal goal = goalRepository.findByIdAndSchoolIdAndStudentId(goalId, actor.schoolId(), actor.userId())
                .orElseThrow(() -> ApiException.notFound("GOAL_NOT_FOUND", "Goal not found"));
        if (req != null) {
            if (req.title() != null && !req.title().isBlank()) {
                String t = req.title().trim();
                goal.setTitle(t.length() > 255 ? t.substring(0, 255) : t);
            }
            if (req.completed() != null) {
                goal.setCompleted(req.completed());
            }
        }
        return toGoalView(goalRepository.save(goal));
    }

    @Transactional
    public void deleteGoal(TrustedActor actor, Long goalId) {
        StudentGoal goal = goalRepository.findByIdAndSchoolIdAndStudentId(goalId, actor.schoolId(), actor.userId())
                .orElseThrow(() -> ApiException.notFound("GOAL_NOT_FOUND", "Goal not found"));
        goalRepository.delete(goal);
    }

    @Transactional
    public BossBattleView startBossBattle(TrustedActor actor, StartBossBattleRequest req) {
        if (req == null || req.classroomId() == null) {
            throw ApiException.badRequest("CLASSROOM_REQUIRED", "classroomId is required");
        }
        learningServiceClient.requireClassroomInSchool(req.classroomId(), actor.schoolId(), null);
        String topic = (req.topic() != null && !req.topic().isBlank()) ? req.topic().trim() : null;
        if (topic == null) {
            List<ReviewItem> unmastered = reviewItemRepository
                    .findBySchoolIdAndClassroomIdAndStudentIdOrderByMasteredAscWrongCountDescCreatedAtDesc(
                            actor.schoolId(), req.classroomId(), actor.userId()
                    );
            if (!unmastered.isEmpty()) {
                topic = unmastered.get(0).getTopic();
            } else {
                topic = "การวิเคราะห์และประยุกต์หลักการสำคัญ";
            }
        }
        if (topic.length() > 200) {
            topic = topic.substring(0, 200);
        }

        List<BossBattleQuestion> questions = generateBossQuestions(topic);
        BossBattle battle = new BossBattle();
        battle.setSchoolId(actor.schoolId());
        battle.setClassroomId(req.classroomId());
        battle.setStudentId(actor.userId());
        battle.setTopic(topic);
        battle.setQuestionsJson(objectMapper.writeValueAsString(questions));
        battle.setCurrentIndex(0);
        battle.setCorrectCount(0);
        battle.setTotalQuestions(questions.size());
        battle.setWon(false);
        battle.setCompleted(false);
        battle.setXpAwarded(0);

        return toBossBattleView(bossBattleRepository.save(battle));
    }

    @Transactional
    public BossBattleAnswerResponse answerBossBattle(TrustedActor actor, Long battleId, BossBattleAnswerRequest req) {
        if (req == null || req.selectedIndex() == null) {
            throw ApiException.badRequest("SELECTED_INDEX_REQUIRED", "selectedIndex is required");
        }
        BossBattle battle = bossBattleRepository.findByIdAndSchoolIdAndStudentId(battleId, actor.schoolId(), actor.userId())
                .orElseThrow(() -> ApiException.notFound("BOSS_BATTLE_NOT_FOUND", "Boss battle not found"));
        if (battle.isCompleted()) {
            throw ApiException.conflict("BOSS_BATTLE_COMPLETED", "Boss battle is already completed");
        }

        List<BossBattleQuestion> questions = parseBossQuestions(battle.getQuestionsJson());
        int qIdx = req.questionIndex() != null ? req.questionIndex() : battle.getCurrentIndex();
        if (qIdx != battle.getCurrentIndex() || qIdx < 0 || qIdx >= questions.size()) {
            throw ApiException.badRequest("INVALID_QUESTION_INDEX", "Expected questionIndex=" + battle.getCurrentIndex());
        }

        BossBattleQuestion q = questions.get(qIdx);
        int selected = req.selectedIndex();
        if (selected < 0 || selected >= q.options().size()) {
            throw ApiException.badRequest("INVALID_OPTION_INDEX", "selectedIndex is out of range");
        }

        boolean correct = selected == q.correctIndex();
        if (correct) {
            battle.setCorrectCount(battle.getCorrectCount() + 1);
        }
        battle.setCurrentIndex(battle.getCurrentIndex() + 1);

        int xpEarned = 0;
        StudentProgress progress;
        if (battle.getCurrentIndex() >= battle.getTotalQuestions()) {
            battle.setCompleted(true);
            battle.setCompletedAt(Instant.now());
            int passThreshold = (int) Math.ceil(battle.getTotalQuestions() * 2.0 / 3.0);
            boolean won = battle.getCorrectCount() >= passThreshold;
            battle.setWon(won);
            xpEarned = won ? GamificationService.XP_PER_BOSS_WIN : GamificationService.XP_PER_BOSS_ATTEMPT;
            battle.setXpAwarded(xpEarned);
            progress = gamificationService.recordBossBattleCompletion(
                    actor.schoolId(), battle.getClassroomId(), actor.userId(),
                    actor.username(), actor.username(), won, xpEarned
            );
        } else {
            progress = gamificationService.getOrCreateProgress(
                    actor.schoolId(), battle.getClassroomId(), actor.userId(), actor.username(), actor.username()
            );
        }

        battle = bossBattleRepository.save(battle);
        return new BossBattleAnswerResponse(
                correct,
                q.correctIndex(),
                q.explanation(),
                battle.isCompleted(),
                battle.isWon(),
                xpEarned,
                toBossBattleView(battle),
                gamificationService.toView(progress)
        );
    }

    public List<BossBattleView> listBossBattleHistory(TrustedActor actor, Long classroomId) {
        List<BossBattle> list = classroomId != null
                ? bossBattleRepository.findBySchoolIdAndClassroomIdAndStudentIdOrderByCreatedAtDesc(
                        actor.schoolId(), classroomId, actor.userId())
                : bossBattleRepository.findBySchoolIdAndStudentIdOrderByCreatedAtDesc(
                        actor.schoolId(), actor.userId());
        return list.stream().map(this::toBossBattleView).toList();
    }

    public List<ReviewItemView> listReviewDeck(TrustedActor actor, Long classroomId) {
        List<ReviewItem> items = classroomId != null
                ? reviewItemRepository.findBySchoolIdAndClassroomIdAndStudentIdOrderByMasteredAscWrongCountDescCreatedAtDesc(
                        actor.schoolId(), classroomId, actor.userId())
                : reviewItemRepository.findBySchoolIdAndStudentIdOrderByMasteredAscWrongCountDescCreatedAtDesc(
                        actor.schoolId(), actor.userId());
        return items.stream().map(this::toReviewItemView).toList();
    }

    @Transactional
    public PracticeReviewResponse practiceReviewItem(TrustedActor actor, Long itemId, PracticeReviewRequest req) {
        if (req == null || req.understood() == null) {
            throw ApiException.badRequest("UNDERSTOOD_REQUIRED", "understood boolean is required");
        }
        ReviewItem item = reviewItemRepository.findByIdAndSchoolIdAndStudentId(itemId, actor.schoolId(), actor.userId())
                .orElseThrow(() -> ApiException.notFound("REVIEW_ITEM_NOT_FOUND", "Review item not found"));

        boolean wasMastered = item.isMastered();
        boolean newlyMastered = false;
        if (Boolean.TRUE.equals(req.understood())) {
            item.setCorrectStreak(item.getCorrectStreak() + 1);
            if (item.getCorrectStreak() >= 2) {
                item.setMastered(true);
                newlyMastered = !wasMastered;
            }
        } else {
            item.setWrongCount(item.getWrongCount() + 1);
            item.setCorrectStreak(0);
            item.setMastered(false);
        }
        item.setLastPracticedAt(Instant.now());
        item = reviewItemRepository.save(item);

        int xpEarned = 0;
        StudentProgress progress;
        if (Boolean.TRUE.equals(req.understood())) {
            xpEarned = GamificationService.XP_PER_REVIEW_PRACTICE
                    + (newlyMastered ? GamificationService.XP_PER_REVIEW_MASTERED_BONUS : 0);
            progress = gamificationService.recordReviewPractice(
                    actor.schoolId(), item.getClassroomId(), actor.userId(),
                    actor.username(), actor.username(), newlyMastered
            );
        } else {
            progress = gamificationService.getOrCreateProgress(
                    actor.schoolId(), item.getClassroomId(), actor.userId(), actor.username(), actor.username()
            );
        }

        return new PracticeReviewResponse(toReviewItemView(item), xpEarned, gamificationService.toView(progress));
    }

    private List<BossBattleQuestion> generateBossQuestions(String topic) {
        return List.of(
                new BossBattleQuestion(
                        0,
                        "[ด่านที่ 1/3 - พื้นฐาน] เมื่อต้องอธิบายหลักการของเรื่อง \"" + topic + "\" ข้อใดสะท้อนความเข้าใจแกนกลางได้แม่นยำที่สุด?",
                        List.of(
                                "สามารถระบุเงื่อนไขตั้งต้น ความสัมพันธ์ของตัวแปร และเหตุผลที่ทำให้เกิดผลลัพธ์ได้",
                                "ท่องจำเฉพาะตัวเลขคำตอบจากตัวอย่างเดิมโดยไม่ดูเงื่อนไขใหม่",
                                "เปลี่ยนโจทย์ให้ข้ามขั้นตอนการตรวจสอบหน่วยและสมมติฐาน",
                                "เลือกคำตอบจากความยาวของประโยคที่ดูซับซ้อนที่สุด"
                        ),
                        0,
                        "ความเข้าใจแท้จริงในเรื่อง " + topic + " ต้องเชื่อมโยงเงื่อนไขตั้งต้นกับความสัมพันธ์ของตัวแปรได้อย่างมีเหตุผล",
                        topic
                ),
                new BossBattleQuestion(
                        1,
                        "[ด่านที่ 2/3 - วิเคราะห์สถานการณ์] หากโจทย์เรื่อง \"" + topic + "\" เปลี่ยนตัวแปรสำคัญหนึ่งตัวเป็น 2 เท่า สิ่งแรกที่ควรทำคือข้อใด?",
                        List.of(
                                "เดาคำตอบทันทีว่าผลลัพธ์ต้องเท่าเดิมเสมอ",
                                "ตรวจสอบความสัมพันธ์ว่าตัวแปรนั้นแปรผันตรง แปรผกผัน หรือมีเงื่อนไขจำกัดอย่างไร",
                                "ข้ามการใช้หลักการเดิมเพราะตัวเลขเปลี่ยนไปจากในชีท",
                                "ขอเฉลยสุดท้ายโดยไม่ต้องเขียนขั้นตอนการวิเคราะห์"
                        ),
                        1,
                        "เมื่อตัวแปรเปลี่ยนแปลง ต้องวิเคราะห์รูปแบบความสัมพันธ์ของหลักการเรื่อง " + topic + " เพื่อคาดการณ์ผลลัพธ์อย่างถูกต้อง",
                        topic
                ),
                new BossBattleQuestion(
                        2,
                        "[ด่านที่ 3/3 - พิชิตบอส] ข้อใดคือวิธีตรวจสอบความสมเหตุสมผลของคำตอบสุดท้ายในเรื่อง \"" + topic + "\" ที่ดีที่สุด?",
                        List.of(
                                "ตรวจเทียบกับคำตอบของเพื่อนโดยไม่เช็กวิธีทำ",
                                "ส่งคำตอบทันทีเมื่อได้ตัวเลขออกมาโดยไม่ต้องดูหน่วย",
                                "ทวนย้อนกลับว่าคำตอบสอดคล้องกับเงื่อนไขโจทย์ หน่วยวัด และหลักการแกนกลางหรือไม่",
                                "ลบขั้นตอนการคิดทั้งหมดออกเพื่อไม่ให้เห็นความผิดพลาด"
                        ),
                        2,
                        "การตรวจสอบย้อนกลับกับเงื่อนไขโจทย์และหน่วยวัดเป็นหัวใจของการพิชิตโจทย์เรื่อง " + topic + " อย่างมั่นใจ",
                        topic
                )
        );
    }

    private StudentGoalView toGoalView(StudentGoal g) {
        return new StudentGoalView(
                g.getId(), g.getSchoolId(), g.getClassroomId(), g.getStudentId(),
                g.getTitle(), g.isCompleted(), g.getCreatedAt()
        );
    }

    private ReviewItemView toReviewItemView(ReviewItem r) {
        return new ReviewItemView(
                r.getId(), r.getSchoolId(), r.getClassroomId(), r.getStudentId(),
                r.getTopic(), r.getPromptSnapshot(), r.getExplanation(),
                r.getWrongCount(), r.getCorrectStreak(), r.isMastered(),
                r.getLastPracticedAt(), r.getCreatedAt()
        );
    }

    private BossBattleView toBossBattleView(BossBattle b) {
        return new BossBattleView(
                b.getId(), b.getSchoolId(), b.getClassroomId(), b.getStudentId(),
                b.getTopic(), parseBossQuestions(b.getQuestionsJson()),
                b.getCurrentIndex(), b.getCorrectCount(), b.getTotalQuestions(),
                b.isWon(), b.isCompleted(), b.getXpAwarded(),
                b.getCreatedAt(), b.getCompletedAt()
        );
    }

    private List<BossBattleQuestion> parseBossQuestions(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            JsonNode node = objectMapper.readTree(json);
            if (!node.isArray()) {
                return List.of();
            }
            List<BossBattleQuestion> list = new ArrayList<>();
            for (JsonNode n : node) {
                list.add(objectMapper.treeToValue(n, BossBattleQuestion.class));
            }
            return list;
        } catch (Exception ex) {
            return List.of();
        }
    }
}
