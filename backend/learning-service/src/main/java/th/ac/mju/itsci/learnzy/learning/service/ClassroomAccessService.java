package th.ac.mju.itsci.learnzy.learning.service;

import org.springframework.http.ContentDisposition;
import org.springframework.stereotype.Service;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.ClassroomView;
import th.ac.mju.itsci.learnzy.learning.entity.AiPersona;
import th.ac.mju.itsci.learnzy.learning.entity.Classroom;
import th.ac.mju.itsci.learnzy.learning.entity.ClassroomMember;
import th.ac.mju.itsci.learnzy.learning.entity.MemberStatus;
import th.ac.mju.itsci.learnzy.learning.exception.ApiException;
import th.ac.mju.itsci.learnzy.learning.repository.*;

import java.nio.charset.StandardCharsets;

@Service
public class ClassroomAccessService {

    private final ClassroomRepository classroomRepository;
    private final ClassroomMemberRepository memberRepository;
    private final CourseMaterialRepository materialRepository;
    private final AssignmentRepository assignmentRepository;
    private final AiPersonaRepository personaRepository;

    public ClassroomAccessService(
            ClassroomRepository classroomRepository,
            ClassroomMemberRepository memberRepository,
            CourseMaterialRepository materialRepository,
            AssignmentRepository assignmentRepository,
            AiPersonaRepository personaRepository
    ) {
        this.classroomRepository = classroomRepository;
        this.memberRepository = memberRepository;
        this.materialRepository = materialRepository;
        this.assignmentRepository = assignmentRepository;
        this.personaRepository = personaRepository;
    }

    public Classroom requireClassroom(Long classroomId, Long schoolId) {
        return classroomRepository.findByIdAndSchoolId(classroomId, schoolId)
                .orElseThrow(() -> ApiException.notFound("CLASSROOM_NOT_FOUND", "Classroom not found"));
    }

    public Classroom requireManageClassroom(Long classroomId, TrustedActor actor) {
        if (!actor.hasRole(Role.TEACHER, Role.SCHOOL_ADMIN)) {
            throw ApiException.forbidden("FORBIDDEN", "Only teachers or school admins can manage classrooms");
        }
        Classroom classroom = requireClassroom(classroomId, actor.schoolId());
        if (actor.role() == Role.TEACHER && !classroom.getTeacherId().equals(actor.userId())) {
            throw ApiException.forbidden("FORBIDDEN", "You can only manage your own classrooms");
        }
        return classroom;
    }

    public Classroom requireClassroomAccess(Long classroomId, TrustedActor actor, boolean allowPendingStudent) {
        Classroom classroom = requireClassroom(classroomId, actor.schoolId());
        if (actor.hasRole(Role.SCHOOL_ADMIN, Role.TEACHER)) {
            return classroom;
        }
        ClassroomMember member = memberRepository
                .findBySchoolIdAndClassroomIdAndStudentId(actor.schoolId(), classroomId, actor.userId())
                .orElseThrow(() -> ApiException.forbidden("NOT_A_MEMBER", "You are not a member of this classroom"));
        if (member.getStatus() == MemberStatus.APPROVED) {
            return classroom;
        }
        if (allowPendingStudent && member.getStatus() == MemberStatus.PENDING) {
            return classroom;
        }
        throw ApiException.forbidden("MEMBERSHIP_NOT_APPROVED", "Your classroom membership is not approved yet");
    }

    public ClassroomMember requireApprovedStudentMember(Long classroomId, TrustedActor actor) {
        requireClassroom(classroomId, actor.schoolId());
        ClassroomMember member = memberRepository
                .findBySchoolIdAndClassroomIdAndStudentId(actor.schoolId(), classroomId, actor.userId())
                .orElseThrow(() -> ApiException.forbidden("NOT_A_MEMBER", "You are not a member of this classroom"));
        if (member.getStatus() != MemberStatus.APPROVED) {
            throw ApiException.forbidden("MEMBERSHIP_NOT_APPROVED", "Your classroom membership is not approved yet");
        }
        return member;
    }

    public ClassroomView toView(Classroom c, String membershipStatus) {
        String personaName = null;
        if (c.getPersonaId() != null) {
            personaName = personaRepository.findByIdAndSchoolId(c.getPersonaId(), c.getSchoolId())
                    .map(AiPersona::getName)
                    .orElse(null);
        }
        long memberCount = memberRepository.countBySchoolIdAndClassroomIdAndStatus(c.getSchoolId(), c.getId(), MemberStatus.APPROVED);
        long pendingCount = memberRepository.countBySchoolIdAndClassroomIdAndStatus(c.getSchoolId(), c.getId(), MemberStatus.PENDING);
        long materialCount = materialRepository.countBySchoolIdAndClassroomId(c.getSchoolId(), c.getId());
        long assignmentCount = assignmentRepository.countBySchoolIdAndClassroomId(c.getSchoolId(), c.getId());

        return new ClassroomView(
                c.getId(),
                c.getSchoolId(),
                c.getTermId(),
                c.getTeacherId(),
                c.getTeacherName(),
                c.getName(),
                c.getSubject(),
                c.getGradeLevel(),
                c.getJoinCode(),
                c.isLocked(),
                c.isRequireApproval(),
                c.getLessonScope(),
                c.getLearningObjectives(),
                c.getCentralProblem(),
                c.getTeachingStyle(),
                c.getHintLevel(),
                c.getClassroomRules(),
                c.getPersonaId(),
                personaName,
                memberCount,
                pendingCount,
                materialCount,
                assignmentCount,
                membershipStatus,
                c.getCreatedAt(),
                c.getUpdatedAt()
        );
    }

    public static String contentDispositionHeader(boolean inline, String fileName) {
        String safe = (fileName == null || fileName.isBlank()) ? "file" : fileName;
        ContentDisposition disposition = (inline ? ContentDisposition.inline() : ContentDisposition.attachment())
                .filename(safe, StandardCharsets.UTF_8)
                .build();
        return disposition.toString();
    }
}
