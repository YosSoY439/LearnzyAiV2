package th.ac.mju.itsci.learnzy.tutor.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.tutor.entity.StudentGoal;

import java.util.List;
import java.util.Optional;

public interface StudentGoalRepository extends JpaRepository<StudentGoal, Long> {
    List<StudentGoal> findBySchoolIdAndStudentIdOrderByCompletedAscCreatedAtDesc(Long schoolId, Long studentId);
    List<StudentGoal> findBySchoolIdAndClassroomIdAndStudentIdOrderByCompletedAscCreatedAtDesc(Long schoolId, Long classroomId, Long studentId);
    Optional<StudentGoal> findByIdAndSchoolIdAndStudentId(Long id, Long schoolId, Long studentId);
}
