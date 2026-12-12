package th.ac.mju.itsci.learnzy.learning.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.learning.entity.Classroom;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ClassroomRepository extends JpaRepository<Classroom, Long> {
    List<Classroom> findBySchoolIdOrderByCreatedAtDesc(Long schoolId);
    List<Classroom> findBySchoolIdAndTeacherIdOrderByCreatedAtDesc(Long schoolId, Long teacherId);
    List<Classroom> findBySchoolIdAndIdInOrderByCreatedAtDesc(Long schoolId, Collection<Long> ids);
    List<Classroom> findBySchoolIdAndPersonaId(Long schoolId, Long personaId);
    Optional<Classroom> findByIdAndSchoolId(Long id, Long schoolId);
    Optional<Classroom> findBySchoolIdAndJoinCodeIgnoreCase(Long schoolId, String joinCode);
    boolean existsByJoinCodeIgnoreCase(String joinCode);
    long countBySchoolId(Long schoolId);
    long countBySchoolIdAndLockedFalse(Long schoolId);
}
