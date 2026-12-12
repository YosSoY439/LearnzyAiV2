package th.ac.mju.itsci.learnzy.learning.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.learning.entity.LessonUnit;

import java.util.List;
import java.util.Optional;

public interface LessonUnitRepository extends JpaRepository<LessonUnit, Long> {
    List<LessonUnit> findBySchoolIdAndClassroomIdOrderBySortOrderAscIdAsc(Long schoolId, Long classroomId);
    Optional<LessonUnit> findByIdAndSchoolId(Long id, Long schoolId);
    Optional<LessonUnit> findByIdAndSchoolIdAndClassroomId(Long id, Long schoolId, Long classroomId);
}
