package th.ac.mju.itsci.learnzy.learning.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.learning.entity.AccessRequestStatus;
import th.ac.mju.itsci.learnzy.learning.entity.MaterialAccessRequest;

import java.util.List;
import java.util.Optional;

public interface MaterialAccessRequestRepository extends JpaRepository<MaterialAccessRequest, Long> {
    List<MaterialAccessRequest> findBySchoolIdAndClassroomIdOrderByCreatedAtDesc(Long schoolId, Long classroomId);
    List<MaterialAccessRequest> findBySchoolIdAndClassroomIdAndStudentIdOrderByCreatedAtDesc(Long schoolId, Long classroomId, Long studentId);
    List<MaterialAccessRequest> findBySchoolIdAndMaterialId(Long schoolId, Long materialId);
    Optional<MaterialAccessRequest> findByIdAndSchoolId(Long id, Long schoolId);
    boolean existsBySchoolIdAndMaterialIdAndStudentIdAndStatus(Long schoolId, Long materialId, Long studentId, AccessRequestStatus status);
}
