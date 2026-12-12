package th.ac.mju.itsci.learnzy.tutor.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.tutor.entity.OralQuizSet;

import java.util.List;

public interface OralQuizSetRepository extends JpaRepository<OralQuizSet, Long> {
    List<OralQuizSet> findBySchoolIdOrderByCreatedAtDesc(Long schoolId);
    List<OralQuizSet> findBySchoolIdAndClassroomIdOrderByCreatedAtDesc(Long schoolId, Long classroomId);
}
