package th.ac.mju.itsci.learnzy.identity.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.identity.entity.AcademicTerm;
import th.ac.mju.itsci.learnzy.identity.entity.TermStatus;

import java.util.List;
import java.util.Optional;

public interface AcademicTermRepository extends JpaRepository<AcademicTerm, Long> {
    List<AcademicTerm> findBySchoolIdOrderByYearLabelDescTermNoDesc(Long schoolId);
    Optional<AcademicTerm> findByIdAndSchoolId(Long id, Long schoolId);
    boolean existsBySchoolIdAndYearLabelAndTermNo(Long schoolId, String yearLabel, int termNo);
    List<AcademicTerm> findBySchoolIdAndStatusOrderByYearLabelDescTermNoDesc(Long schoolId, TermStatus status);
}
