package th.ac.mju.itsci.learnzy.tutor.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.tutor.entity.ReviewItem;

import java.util.List;
import java.util.Optional;

public interface ReviewItemRepository extends JpaRepository<ReviewItem, Long> {
    List<ReviewItem> findBySchoolIdAndStudentIdOrderByMasteredAscWrongCountDescCreatedAtDesc(Long schoolId, Long studentId);
    List<ReviewItem> findBySchoolIdAndClassroomIdAndStudentIdOrderByMasteredAscWrongCountDescCreatedAtDesc(Long schoolId, Long classroomId, Long studentId);
    List<ReviewItem> findBySchoolIdAndClassroomId(Long schoolId, Long classroomId);
    Optional<ReviewItem> findBySchoolIdAndClassroomIdAndStudentIdAndTopic(Long schoolId, Long classroomId, Long studentId, String topic);
    Optional<ReviewItem> findByIdAndSchoolIdAndStudentId(Long id, Long schoolId, Long studentId);
    long countBySchoolId(Long schoolId);
    long countBySchoolIdAndMasteredTrue(Long schoolId);
}
