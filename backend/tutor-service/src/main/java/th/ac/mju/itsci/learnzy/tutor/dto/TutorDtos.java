package th.ac.mju.itsci.learnzy.tutor.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class TutorDtos {

    private TutorDtos() {
    }

    public record CreateSessionRequest(
            Long classroomId,
            Long unitId,
            Long assignmentId,
            String title,
            String mode,
            String studentName,
            Boolean storyMode
    ) {
    }

    public record ChatSessionView(
            Long id,
            Long schoolId,
            Long classroomId,
            Long unitId,
            Long assignmentId,
            Long studentId,
            String studentUsername,
            String studentName,
            String title,
            String mode,
            int turnCount,
            Instant createdAt,
            Instant updatedAt,
            boolean storyMode
    ) {
    }

    public record QuickQuiz(
            String question,
            List<String> options,
            int correctIndex,
            String explanation,
            String topic
    ) {
    }

    public record Citation(
            Long materialId,
            String title,
            String snippet,
            double score
    ) {
    }

    public record ChatMessageView(
            Long id,
            Long schoolId,
            Long sessionId,
            Long classroomId,
            Long studentId,
            String role,
            String content,
            QuickQuiz quickQuiz,
            List<String> followUpPrompts,
            List<Citation> citations,
            String weakTopic,
            String imageName,
            int riskScore,
            String riskLevel,
            List<String> riskReasons,
            String feedback,
            boolean quizAnswered,
            Boolean quizCorrect,
            Instant createdAt,
            boolean pivoted,
            String riskWarning,
            String imageDataUrl
    ) {
    }

    public record ChatRequest(
            Long sessionId,
            Long classroomId,
            Long unitId,
            Long assignmentId,
            String message,
            String actionType,
            String studentInterests,
            String studentName,
            String imageBase64,
            String imageMimeType,
            String imageName,
            Boolean pastedThisTurn,
            Integer pastedCharsThisTurn,
            Integer turnEditCount,
            Integer turnDurationSeconds,
            Integer turnTabSwitchCount,
            Integer turnAwaySeconds,
            Boolean storyMode
    ) {
    }

    public record ChatResponse(
            ChatSessionView session,
            ChatMessageView userMessage,
            ChatMessageView assistantMessage,
            StudentProgressView progress,
            String warning,
            boolean fromCache
    ) {
    }

    public record FeedbackRequest(String rating) {
    }

    public record QuizAnswerRequest(Integer selectedIndex) {
    }

    public record QuizAnswerResponse(
            boolean correct,
            int correctIndex,
            String explanation,
            int xpEarned,
            boolean reviewItemAdded,
            StudentProgressView progress
    ) {
    }

    public record StudentProgressView(
            Long id,
            Long schoolId,
            Long classroomId,
            Long studentId,
            String studentUsername,
            String studentName,
            int xp,
            int levelNo,
            int combo,
            int maxCombo,
            int totalQuizzes,
            int correctQuizzes,
            int bossWins,
            List<String> badges,
            Instant updatedAt
    ) {
    }

    public record CreateGoalRequest(Long classroomId, String title) {
    }

    public record UpdateGoalRequest(String title, Boolean completed) {
    }

    public record StudentGoalView(
            Long id,
            Long schoolId,
            Long classroomId,
            Long studentId,
            String title,
            boolean completed,
            Instant createdAt
    ) {
    }

    public record BossBattleQuestion(
            int index,
            String question,
            List<String> options,
            int correctIndex,
            String explanation,
            String topic
    ) {
    }

    public record StartBossBattleRequest(Long classroomId, String topic) {
    }

    public record BossBattleAnswerRequest(Integer questionIndex, Integer selectedIndex) {
    }

    public record BossBattleView(
            Long id,
            Long schoolId,
            Long classroomId,
            Long studentId,
            String topic,
            List<BossBattleQuestion> questions,
            int currentIndex,
            int correctCount,
            int totalQuestions,
            boolean won,
            boolean completed,
            int xpAwarded,
            Instant createdAt,
            Instant completedAt
    ) {
    }

    public record BossBattleAnswerResponse(
            boolean correct,
            int correctIndex,
            String explanation,
            boolean completed,
            boolean won,
            int xpEarned,
            BossBattleView battle,
            StudentProgressView progress
    ) {
    }

    public record ReviewItemView(
            Long id,
            Long schoolId,
            Long classroomId,
            Long studentId,
            String topic,
            String promptSnapshot,
            String explanation,
            int wrongCount,
            int correctStreak,
            boolean mastered,
            Instant lastPracticedAt,
            Instant createdAt
    ) {
    }

    public record PracticeReviewRequest(Boolean understood) {
    }

    public record PracticeReviewResponse(
            ReviewItemView item,
            int xpEarned,
            StudentProgressView progress
    ) {
    }

    public record WeakTopicStat(String topic, int wrongCount) {
    }

    public record StudentAnalyticsRow(
            Long studentId,
            String studentUsername,
            String studentName,
            int xp,
            int levelNo,
            int totalQuizzes,
            int correctQuizzes,
            int maxRiskScore,
            int highRiskTurns,
            int messageCount,
            long activeSeconds,
            int pasteCount,
            int editCount,
            int deleteCount,
            int tabSwitchCount,
            int hintRequestCount,
            int cheatAlertCount,
            int selfSolvedCount,
            Map<String, Integer> progressByTopic
    ) {
    }

    public record HighRiskLogEntry(
            Long messageId,
            Long sessionId,
            Long studentId,
            String studentUsername,
            String studentName,
            String content,
            int riskScore,
            String riskLevel,
            List<String> reasons,
            Instant createdAt
    ) {
    }

    public record ClassroomAnalyticsView(
            Long classroomId,
            long totalSessions,
            long totalMessages,
            double averageRiskScore,
            long highRiskCount,
            List<WeakTopicStat> weakTopics,
            List<StudentAnalyticsRow> students,
            List<HighRiskLogEntry> recentHighRiskLogs
    ) {
    }

    public record GenerateOralQuizRequest(
            Long classroomId,
            Long studentId,
            String studentName
    ) {
    }

    public record OralQuizQuestion(
            int order,
            String topic,
            String question,
            String scoringHint,
            String expectedKeyPoints
    ) {
    }

    public record OralQuizSetView(
            Long id,
            Long schoolId,
            Long classroomId,
            Long teacherId,
            Long studentId,
            String studentName,
            List<String> weakTopics,
            List<OralQuizQuestion> questions,
            Instant createdAt
    ) {
    }

    public record SchoolAnalyticsView(
            Long schoolId,
            long totalSessions,
            long totalMessages,
            long highRiskTurns,
            long totalReviewItems,
            long masteredReviewItems,
            long totalQuizzesAnswered,
            long correctQuizzesAnswered,
            double averageQuizAccuracy,
            long activeStudents
    ) {
    }

    public record DraftFeedbackRequest(
            Long schoolId,
            String assignmentTitle,
            String instructions,
            String studentAnswer,
            Double maxScore,
            Integer linkedRiskScore
    ) {
    }

    public record DraftFeedbackResponse(String draftFeedback) {
    }

    public record LearningMaterialSnippet(
            Long id,
            String title,
            String extractedText
    ) {
    }

    public record LearningContext(
            Long schoolId,
            Long classroomId,
            String classroomName,
            String subject,
            String gradeLevel,
            Long teacherId,
            String lessonScope,
            String learningObjectives,
            String centralProblem,
            String teachingStyle,
            String hintLevel,
            String classroomRules,
            String personaName,
            String personaStyle,
            String personaInstruction,
            List<LearningMaterialSnippet> materials,
            String assignmentTitle,
            String assignmentInstructions,
            String avatarKey
    ) {
    }

    public record StoryModeRequest(Boolean storyMode) {
    }

    public record ActivityHeartbeatRequest(
            Long classroomId,
            String studentName,
            Long activeSecondsDelta,
            Integer pasteDelta,
            Integer editDelta,
            Integer deleteDelta,
            Integer tabSwitchDelta,
            Integer hintDelta,
            Integer cheatDelta,
            Integer selfSolvedDelta,
            Map<String, Integer> progressByTopic
    ) {
    }

    public record StudentActivityView(
            Long classroomId,
            Long studentId,
            String studentUsername,
            String studentName,
            long activeSeconds,
            int pasteCount,
            int editCount,
            int deleteCount,
            int tabSwitchCount,
            int hintRequestCount,
            int cheatAlertCount,
            int selfSolvedCount,
            Map<String, Integer> progressByTopic,
            Instant lastActiveAt
    ) {
    }

    public record OcrPageRequest(String imageBase64, String mimeType, Integer pageNumber) {
    }

    public record OcrPageResponse(String text) {
    }
}
