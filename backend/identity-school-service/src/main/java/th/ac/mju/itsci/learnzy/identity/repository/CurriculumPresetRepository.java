package th.ac.mju.itsci.learnzy.identity.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.identity.entity.CurriculumPreset;

import java.util.List;
import java.util.Optional;

public interface CurriculumPresetRepository extends JpaRepository<CurriculumPreset, Long> {
    Optional<CurriculumPreset> findByPresetKeyIgnoreCase(String presetKey);
    boolean existsByPresetKeyIgnoreCase(String presetKey);
    List<CurriculumPreset> findAllByOrderBySubjectNameAscGradeLevelAsc();
}
