package th.ac.mju.itsci.learnzy.tutor.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.tutor.entity.BossBattle;

import java.util.List;
import java.util.Optional;

public interface BossBattleRepository extends JpaRepository<BossBattle, Long> {
    List<BossBattle> findBySchoolIdAndStudentIdOrderByCreatedAtDesc(Long schoolId, Long studentId);
    List<BossBattle> findBySchoolIdAndClassroomIdAndStudentIdOrderByCreatedAtDesc(Long schoolId, Long classroomId, Long studentId);
    Optional<BossBattle> findByIdAndSchoolIdAndStudentId(Long id, Long schoolId, Long studentId);
}
