package th.ac.mju.itsci.learnzy.learning.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.learning.entity.CourseMaterial;

import java.util.List;
import java.util.Optional;

public interface CourseMaterialRepository extends JpaRepository<CourseMaterial, Long> {
    List<CourseMaterial> findBySchoolIdAndClassroomIdOrderByCreatedAtDesc(Long schoolId, Long classroomId);
    List<CourseMaterial> findBySchoolIdAndUnitId(Long schoolId, Long unitId);
    Optional<CourseMaterial> findByIdAndSchoolId(Long id, Long schoolId);
    long countBySchoolId(Long schoolId);
    long countBySchoolIdAndClassroomId(Long schoolId, Long classroomId);
}
