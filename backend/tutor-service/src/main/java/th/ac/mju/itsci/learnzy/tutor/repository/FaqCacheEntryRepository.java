package th.ac.mju.itsci.learnzy.tutor.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.tutor.entity.FaqCacheEntry;

import java.util.Optional;

public interface FaqCacheEntryRepository extends JpaRepository<FaqCacheEntry, Long> {
    Optional<FaqCacheEntry> findBySchoolIdAndClassroomIdAndNormalizedQuestion(Long schoolId, Long classroomId, String normalizedQuestion);
}
