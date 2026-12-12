package th.ac.mju.itsci.learnzy.learning.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.learning.entity.AiPersona;

import java.util.List;
import java.util.Optional;

public interface AiPersonaRepository extends JpaRepository<AiPersona, Long> {
    List<AiPersona> findBySchoolIdOrderByIsDefaultDescCreatedAtDesc(Long schoolId);
    Optional<AiPersona> findByIdAndSchoolId(Long id, Long schoolId);
}
