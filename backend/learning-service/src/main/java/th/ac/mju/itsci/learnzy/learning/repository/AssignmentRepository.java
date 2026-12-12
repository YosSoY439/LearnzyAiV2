package th.ac.mju.itsci.learnzy.learning.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.learning.entity.Assignment;

import java.util.List;
import java.util.Optional;

public interface AssignmentRepository extends JpaRepository<Assignment, Long> {
    List<Assignment> findBySchoolIdAndClassroomIdOrderByCreatedAtAsc(Long schoolId, Long classroomId);
    List<Assignment> findBySchoolIdAndUnitId(Long schoolId, Long unitId);
    Optional<Assignment> findByIdAndSchoolId(Long id, Long schoolId);
    Optional<Assignment> findByIdAndSchoolIdAndClassroomId(Long id, Long schoolId, Long classroomId);
    long countBySchoolId(Long schoolId);
    long countBySchoolIdAndClassroomId(Long schoolId, Long classroomId);
}
