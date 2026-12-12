package th.ac.mju.itsci.learnzy.tutor.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.tutor.entity.StudentProgress;

import java.util.List;
import java.util.Optional;

public interface StudentProgressRepository extends JpaRepository<StudentProgress, Long> {
    Optional<StudentProgress> findBySchoolIdAndClassroomIdAndStudentId(Long schoolId, Long classroomId, Long studentId);
    List<StudentProgress> findBySchoolIdAndStudentIdOrderByUpdatedAtDesc(Long schoolId, Long studentId);
    List<StudentProgress> findBySchoolIdAndClassroomIdOrderByXpDesc(Long schoolId, Long classroomId);
    List<StudentProgress> findBySchoolId(Long schoolId);
}
