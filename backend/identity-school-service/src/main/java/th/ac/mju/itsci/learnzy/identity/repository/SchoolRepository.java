package th.ac.mju.itsci.learnzy.identity.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.identity.entity.School;
import th.ac.mju.itsci.learnzy.identity.entity.SchoolStatus;

import java.util.List;
import java.util.Optional;

public interface SchoolRepository extends JpaRepository<School, Long> {
    Optional<School> findBySchoolCodeIgnoreCase(String schoolCode);
    boolean existsBySchoolCodeIgnoreCase(String schoolCode);
    long countByStatus(SchoolStatus status);
    List<School> findAllByOrderByCreatedAtDescIdDesc();
}
