package th.ac.mju.itsci.learnzy.learning.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.learning.entity.ClassroomMessage;

import java.util.List;
import java.util.Optional;

public interface ClassroomMessageRepository extends JpaRepository<ClassroomMessage, Long> {
    List<ClassroomMessage> findBySchoolIdAndClassroomIdAndStudentIdOrderByCreatedAtAsc(Long schoolId, Long classroomId, Long studentId);
    List<ClassroomMessage> findBySchoolIdAndClassroomIdOrderByCreatedAtAsc(Long schoolId, Long classroomId);
    Optional<ClassroomMessage> findByIdAndSchoolId(Long id, Long schoolId);
}
