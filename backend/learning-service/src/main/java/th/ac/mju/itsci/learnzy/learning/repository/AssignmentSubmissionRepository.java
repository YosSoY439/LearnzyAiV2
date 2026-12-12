package th.ac.mju.itsci.learnzy.learning.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.learning.entity.AssignmentSubmission;
import th.ac.mju.itsci.learnzy.learning.entity.SubmissionStatus;

import java.util.List;
import java.util.Optional;

public interface AssignmentSubmissionRepository extends JpaRepository<AssignmentSubmission, Long> {
    List<AssignmentSubmission> findBySchoolIdAndAssignmentIdOrderBySubmittedAtAsc(Long schoolId, Long assignmentId);
    List<AssignmentSubmission> findBySchoolIdAndClassroomId(Long schoolId, Long classroomId);
    Optional<AssignmentSubmission> findByIdAndSchoolId(Long id, Long schoolId);
    Optional<AssignmentSubmission> findBySchoolIdAndAssignmentIdAndStudentId(Long schoolId, Long assignmentId, Long studentId);
    long countBySchoolId(Long schoolId);
    long countBySchoolIdAndStatus(Long schoolId, SubmissionStatus status);
}
