package th.ac.mju.itsci.learnzy.tutor.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.tutor.entity.ChatMessage;

import java.util.List;
import java.util.Optional;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {
    List<ChatMessage> findBySchoolIdAndSessionIdOrderByCreatedAtAsc(Long schoolId, Long sessionId);
    Optional<ChatMessage> findByIdAndSchoolId(Long id, Long schoolId);
    List<ChatMessage> findBySchoolIdAndClassroomIdOrderByCreatedAtAsc(Long schoolId, Long classroomId);
    List<ChatMessage> findBySchoolIdAndClassroomIdAndStudentIdOrderByCreatedAtAsc(Long schoolId, Long classroomId, Long studentId);
    List<ChatMessage> findTop50BySchoolIdAndClassroomIdAndRoleOrderByCreatedAtDesc(Long schoolId, Long classroomId, String role);
    List<ChatMessage> findTop20BySchoolIdAndClassroomIdAndRiskScoreGreaterThanEqualOrderByCreatedAtDesc(Long schoolId, Long classroomId, int minRiskScore);
    long countBySchoolId(Long schoolId);
    long countBySchoolIdAndRiskScoreGreaterThanEqual(Long schoolId, int minRiskScore);
    long countBySchoolIdAndQuizAnsweredTrue(Long schoolId);
    long countBySchoolIdAndQuizAnsweredTrueAndQuizCorrectTrue(Long schoolId);
}
