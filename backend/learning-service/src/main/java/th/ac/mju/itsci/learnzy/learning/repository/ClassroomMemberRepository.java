package th.ac.mju.itsci.learnzy.learning.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.learning.entity.ClassroomMember;
import th.ac.mju.itsci.learnzy.learning.entity.MemberStatus;

import java.util.List;
import java.util.Optional;

public interface ClassroomMemberRepository extends JpaRepository<ClassroomMember, Long> {
    List<ClassroomMember> findBySchoolIdAndClassroomIdOrderByJoinedAtAsc(Long schoolId, Long classroomId);
    List<ClassroomMember> findBySchoolIdAndClassroomIdAndStatusOrderByJoinedAtAsc(Long schoolId, Long classroomId, MemberStatus status);
    List<ClassroomMember> findBySchoolIdAndStudentIdAndStatusIn(Long schoolId, Long studentId, List<MemberStatus> statuses);
    Optional<ClassroomMember> findByIdAndSchoolIdAndClassroomId(Long id, Long schoolId, Long classroomId);
    Optional<ClassroomMember> findBySchoolIdAndClassroomIdAndStudentId(Long schoolId, Long classroomId, Long studentId);
    boolean existsBySchoolIdAndClassroomIdAndStudentIdAndStatus(Long schoolId, Long classroomId, Long studentId, MemberStatus status);
    long countBySchoolIdAndClassroomIdAndStatus(Long schoolId, Long classroomId, MemberStatus status);
    long countBySchoolIdAndStatus(Long schoolId, MemberStatus status);
}
