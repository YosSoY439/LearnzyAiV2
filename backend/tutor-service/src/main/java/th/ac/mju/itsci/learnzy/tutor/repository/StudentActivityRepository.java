package th.ac.mju.itsci.learnzy.tutor.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.tutor.entity.StudentActivity;

import java.util.List;
import java.util.Optional;

public interface StudentActivityRepository extends JpaRepository<StudentActivity, Long> {
    Optional<StudentActivity> findBySchoolIdAndClassroomIdAndStudentId(Long schoolId, Long classroomId, Long studentId);
    List<StudentActivity> findBySchoolIdAndClassroomId(Long schoolId, Long classroomId);
}
