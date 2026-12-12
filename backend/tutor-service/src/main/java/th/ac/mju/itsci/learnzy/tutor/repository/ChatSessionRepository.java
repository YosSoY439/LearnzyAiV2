package th.ac.mju.itsci.learnzy.tutor.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.tutor.entity.ChatSession;

import java.util.List;
import java.util.Optional;

public interface ChatSessionRepository extends JpaRepository<ChatSession, Long> {
    List<ChatSession> findBySchoolIdAndStudentIdOrderByUpdatedAtDesc(Long schoolId, Long studentId);
    List<ChatSession> findBySchoolIdAndStudentIdAndClassroomIdOrderByUpdatedAtDesc(Long schoolId, Long studentId, Long classroomId);
    Optional<ChatSession> findByIdAndSchoolId(Long id, Long schoolId);
    Optional<ChatSession> findByIdAndSchoolIdAndStudentId(Long id, Long schoolId, Long studentId);
    List<ChatSession> findBySchoolIdAndClassroomIdOrderByUpdatedAtDesc(Long schoolId, Long classroomId);
    long countBySchoolId(Long schoolId);
    long countBySchoolIdAndClassroomId(Long schoolId, Long classroomId);
}
