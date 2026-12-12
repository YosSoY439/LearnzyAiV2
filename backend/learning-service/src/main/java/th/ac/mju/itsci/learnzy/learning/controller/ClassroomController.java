package th.ac.mju.itsci.learnzy.learning.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.*;
import th.ac.mju.itsci.learnzy.learning.entity.*;
import th.ac.mju.itsci.learnzy.learning.exception.ApiException;
import th.ac.mju.itsci.learnzy.learning.repository.*;
import th.ac.mju.itsci.learnzy.learning.security.LearningAuthHelper;
import th.ac.mju.itsci.learnzy.learning.service.ClassroomAccessService;
import th.ac.mju.itsci.learnzy.learning.service.FileStorageService;
import th.ac.mju.itsci.learnzy.learning.service.NotificationService;

import java.security.SecureRandom;
import java.util.*;

@RestController
@RequestMapping("/api/learning/classrooms")
public class ClassroomController {

    private static final String JOIN_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final LearningAuthHelper authHelper;
    private final ClassroomAccessService accessService;
    private final ClassroomRepository classroomRepository;
    private final ClassroomMemberRepository memberRepository;
    private final AiPersonaRepository personaRepository;
    private final CourseMaterialRepository materialRepository;
    private final AssignmentSubmissionRepository submissionRepository;
    private final ClassroomMessageRepository messageRepository;
    private final FileStorageService fileStorageService;
    private final NotificationService notificationService;

    public ClassroomController(
            LearningAuthHelper authHelper,
            ClassroomAccessService accessService,
            ClassroomRepository classroomRepository,
            ClassroomMemberRepository memberRepository,
            AiPersonaRepository personaRepository,
            CourseMaterialRepository materialRepository,
            AssignmentSubmissionRepository submissionRepository,
            ClassroomMessageRepository messageRepository,
            FileStorageService fileStorageService,
            NotificationService notificationService
    ) {
        this.authHelper = authHelper;
        this.accessService = accessService;
        this.classroomRepository = classroomRepository;
        this.memberRepository = memberRepository;
        this.personaRepository = personaRepository;
        this.materialRepository = materialRepository;
        this.submissionRepository = submissionRepository;
        this.messageRepository = messageRepository;
        this.fileStorageService = fileStorageService;
        this.notificationService = notificationService;
    }

    @GetMapping
    public List<ClassroomView> listClassrooms(HttpServletRequest request) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        if (actor.role() == Role.SCHOOL_ADMIN) {
            return classroomRepository.findBySchoolIdOrderByCreatedAtDesc(actor.schoolId())
                    .stream()
                    .map(c -> accessService.toView(c, null))
                    .toList();
        }
        if (actor.role() == Role.TEACHER) {
            return classroomRepository.findBySchoolIdAndTeacherIdOrderByCreatedAtDesc(actor.schoolId(), actor.userId())
                    .stream()
                    .map(c -> accessService.toView(c, null))
                    .toList();
        }
        // STUDENT: joined or pending classrooms
        List<ClassroomMember> memberships = memberRepository.findBySchoolIdAndStudentIdAndStatusIn(
                actor.schoolId(), actor.userId(), List.of(MemberStatus.APPROVED, MemberStatus.PENDING)
        );
        if (memberships.isEmpty()) {
            return List.of();
        }
        Map<Long, MemberStatus> statusByClassroom = new HashMap<>();
        for (ClassroomMember m : memberships) {
            statusByClassroom.put(m.getClassroomId(), m.getStatus());
        }
        return classroomRepository.findBySchoolIdAndIdInOrderByCreatedAtDesc(actor.schoolId(), statusByClassroom.keySet())
                .stream()
                .map(c -> accessService.toView(c, statusByClassroom.get(c.getId()).name()))
                .toList();
    }

    @PostMapping
    @Transactional
    public ResponseEntity<ClassroomView> createClassroom(
            HttpServletRequest request,
            @RequestBody ClassroomRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        if (body == null || isBlank(body.name()) || isBlank(body.subject()) || isBlank(body.gradeLevel())) {
            throw ApiException.badRequest("INVALID_CLASSROOM", "name, subject, and gradeLevel are required");
        }
        if (body.personaId() != null) {
            personaRepository.findByIdAndSchoolId(body.personaId(), actor.schoolId())
                    .orElseThrow(() -> ApiException.notFound("PERSONA_NOT_FOUND", "AI persona not found in school"));
        }

        Classroom classroom = new Classroom();
        classroom.setSchoolId(actor.schoolId());
        classroom.setTermId(body.termId());
        classroom.setTeacherId(actor.userId());
        classroom.setTeacherName(!isBlank(body.teacherName()) ? body.teacherName().trim() : fallbackName(actor.username()));
        classroom.setName(body.name().trim());
        classroom.setSubject(body.subject().trim());
        classroom.setGradeLevel(body.gradeLevel().trim());
        classroom.setJoinCode(generateUniqueJoinCode());
        classroom.setLocked(Boolean.TRUE.equals(body.locked()));
        classroom.setRequireApproval(Boolean.TRUE.equals(body.requireApproval()));
        classroom.setLessonScope(trimToNull(body.lessonScope()));
        classroom.setLearningObjectives(trimToNull(body.learningObjectives()));
        classroom.setCentralProblem(trimToNull(body.centralProblem()));
        classroom.setTeachingStyle(trimToNull(body.teachingStyle()));
        classroom.setHintLevel(trimToNull(body.hintLevel()));
        classroom.setClassroomRules(trimToNull(body.classroomRules()));
        classroom.setPersonaId(body.personaId());

        Classroom saved = classroomRepository.save(classroom);
        return ResponseEntity.status(HttpStatus.CREATED).body(accessService.toView(saved, null));
    }

    @GetMapping("/{id}")
    public ClassroomView getClassroom(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        Classroom classroom = accessService.requireClassroomAccess(id, actor, true);
        String membershipStatus = null;
        if (actor.role() == Role.STUDENT) {
            membershipStatus = memberRepository
                    .findBySchoolIdAndClassroomIdAndStudentId(actor.schoolId(), id, actor.userId())
                    .map(m -> m.getStatus().name())
                    .orElse(null);
        }
        return accessService.toView(classroom, membershipStatus);
    }

    @PutMapping("/{id}")
    @Transactional
    public ClassroomView updateClassroom(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody ClassroomRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        Classroom classroom = accessService.requireManageClassroom(id, actor);
        if (body != null) {
            if (body.termId() != null) classroom.setTermId(body.termId());
            if (!isBlank(body.name())) classroom.setName(body.name().trim());
            if (!isBlank(body.subject())) classroom.setSubject(body.subject().trim());
            if (!isBlank(body.gradeLevel())) classroom.setGradeLevel(body.gradeLevel().trim());
            if (!isBlank(body.teacherName())) classroom.setTeacherName(body.teacherName().trim());
            if (body.locked() != null) classroom.setLocked(body.locked());
            if (body.requireApproval() != null) classroom.setRequireApproval(body.requireApproval());
            if (body.lessonScope() != null) classroom.setLessonScope(trimToNull(body.lessonScope()));
            if (body.learningObjectives() != null) classroom.setLearningObjectives(trimToNull(body.learningObjectives()));
            if (body.centralProblem() != null) classroom.setCentralProblem(trimToNull(body.centralProblem()));
            if (body.teachingStyle() != null) classroom.setTeachingStyle(trimToNull(body.teachingStyle()));
            if (body.hintLevel() != null) classroom.setHintLevel(trimToNull(body.hintLevel()));
            if (body.classroomRules() != null) classroom.setClassroomRules(trimToNull(body.classroomRules()));
            if (body.personaId() != null) {
                if (body.personaId() <= 0) {
                    classroom.setPersonaId(null);
                } else {
                    personaRepository.findByIdAndSchoolId(body.personaId(), actor.schoolId())
                            .orElseThrow(() -> ApiException.notFound("PERSONA_NOT_FOUND", "AI persona not found in school"));
                    classroom.setPersonaId(body.personaId());
                }
            }
        }
        Classroom saved = classroomRepository.save(classroom);
        return accessService.toView(saved, null);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public Map<String, Object> deleteClassroom(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        Classroom classroom = accessService.requireManageClassroom(id, actor);

        // Clean up stored files associated with this classroom
        List<CourseMaterial> materials = materialRepository.findBySchoolIdAndClassroomIdOrderByCreatedAtDesc(actor.schoolId(), id);
        for (CourseMaterial m : materials) {
            fileStorageService.delete(m.getStorageKey());
        }
        List<AssignmentSubmission> submissions = submissionRepository.findBySchoolIdAndClassroomId(actor.schoolId(), id);
        for (AssignmentSubmission s : submissions) {
            if (s.getFileKey() != null) {
                fileStorageService.delete(s.getFileKey());
            }
        }
        List<ClassroomMessage> messages = messageRepository.findBySchoolIdAndClassroomIdOrderByCreatedAtAsc(actor.schoolId(), id);
        for (ClassroomMessage msg : messages) {
            if (msg.getAttachmentKey() != null) {
                fileStorageService.delete(msg.getAttachmentKey());
            }
        }

        classroomRepository.delete(classroom);
        return Map.of("deleted", true, "id", id);
    }

    @PutMapping("/{id}/lock")
    @Transactional
    public ClassroomView toggleOrSetLock(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody(required = false) ClassroomLockRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        Classroom classroom = accessService.requireManageClassroom(id, actor);
        boolean nextLocked = (body != null && body.locked() != null) ? body.locked() : !classroom.isLocked();
        classroom.setLocked(nextLocked);
        return accessService.toView(classroomRepository.save(classroom), null);
    }

    @PostMapping("/join")
    @Transactional
    public ResponseEntity<ClassroomMemberView> joinClassroom(
            HttpServletRequest request,
            @RequestBody JoinClassroomRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT);
        if (body == null || isBlank(body.joinCode())) {
            throw ApiException.badRequest("INVALID_JOIN_CODE", "joinCode is required");
        }
        String code = body.joinCode().trim().toUpperCase(Locale.ROOT);
        Classroom classroom = classroomRepository.findBySchoolIdAndJoinCodeIgnoreCase(actor.schoolId(), code)
                .orElseThrow(() -> ApiException.notFound("CLASSROOM_NOT_FOUND", "Invalid classroom join code"));

        MemberStatus targetStatus = (!classroom.isLocked() && !classroom.isRequireApproval())
                ? MemberStatus.APPROVED
                : MemberStatus.PENDING;

        Optional<ClassroomMember> existingOpt = memberRepository
                .findBySchoolIdAndClassroomIdAndStudentId(actor.schoolId(), classroom.getId(), actor.userId());

        ClassroomMember member;
        if (existingOpt.isPresent()) {
            member = existingOpt.get();
            if (member.getStatus() == MemberStatus.APPROVED) {
                throw ApiException.conflict("ALREADY_MEMBER", "You are already an approved member of this classroom");
            }
            if (member.getStatus() == MemberStatus.PENDING) {
                throw ApiException.conflict("JOIN_REQUEST_PENDING", "Your join request is already pending approval");
            }
            // Previously REJECTED -> allow re-applying
            member.setStatus(targetStatus);
            if (!isBlank(body.studentName())) {
                member.setStudentName(body.studentName().trim());
            }
            if (!isBlank(body.studentCode())) {
                member.setStudentCode(body.studentCode().trim());
            }
        } else {
            member = new ClassroomMember();
            member.setSchoolId(actor.schoolId());
            member.setClassroomId(classroom.getId());
            member.setStudentId(actor.userId());
            member.setStudentUsername(fallbackName(actor.username()));
            member.setStudentName(!isBlank(body.studentName()) ? body.studentName().trim() : fallbackName(actor.username()));
            member.setStudentCode(trimToNull(body.studentCode()));
            member.setStatus(targetStatus);
        }

        ClassroomMember saved = memberRepository.save(member);
        if (targetStatus == MemberStatus.PENDING) {
            notificationService.create(
                    actor.schoolId(),
                    classroom.getTeacherId(),
                    "JOIN_REQUEST",
                    "คำขอเข้าห้องเรียน: " + classroom.getName(),
                    saved.getStudentName() + " ขอเข้าร่วมห้องเรียน " + classroom.getName(),
                    "/teacher/classrooms/" + classroom.getId()
            );
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(toMemberView(saved));
    }

    @DeleteMapping("/{id}/join-request")
    @Transactional
    public Map<String, Object> cancelJoinRequest(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT);
        accessService.requireClassroom(id, actor.schoolId());
        ClassroomMember member = memberRepository
                .findBySchoolIdAndClassroomIdAndStudentId(actor.schoolId(), id, actor.userId())
                .orElseThrow(() -> ApiException.notFound("JOIN_REQUEST_NOT_FOUND", "No join request found for this classroom"));
        if (member.getStatus() != MemberStatus.PENDING) {
            throw ApiException.conflict("NOT_PENDING", "Only pending join requests can be cancelled");
        }
        memberRepository.delete(member);
        return Map.of("cancelled", true, "classroomId", id);
    }

    @GetMapping("/{id}/members")
    public List<ClassroomMemberView> listMembers(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        accessService.requireClassroomAccess(id, actor, false);
        return memberRepository.findBySchoolIdAndClassroomIdOrderByJoinedAtAsc(actor.schoolId(), id)
                .stream()
                .map(ClassroomController::toMemberView)
                .toList();
    }

    @PostMapping("/{id}/members")
    @Transactional
    public BulkAddMembersResponse bulkAddMembers(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody BulkAddMembersRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        accessService.requireManageClassroom(id, actor);
        if (body == null || body.students() == null || body.students().isEmpty()) {
            throw ApiException.badRequest("EMPTY_STUDENTS", "students list is required");
        }

        int addedCount = 0;
        int existingCount = 0;
        List<ClassroomMemberView> result = new ArrayList<>();

        for (MemberSeed seed : body.students()) {
            if (seed == null || seed.userId() == null) {
                continue;
            }
            Optional<ClassroomMember> existingOpt = memberRepository
                    .findBySchoolIdAndClassroomIdAndStudentId(actor.schoolId(), id, seed.userId());
            if (existingOpt.isPresent()) {
                ClassroomMember m = existingOpt.get();
                if (m.getStatus() == MemberStatus.APPROVED) {
                    existingCount++;
                } else {
                    m.setStatus(MemberStatus.APPROVED);
                    if (!isBlank(seed.displayName())) m.setStudentName(seed.displayName().trim());
                    if (!isBlank(seed.username())) m.setStudentUsername(seed.username().trim());
                    if (!isBlank(seed.studentCode())) m.setStudentCode(seed.studentCode().trim());
                    m = memberRepository.save(m);
                    addedCount++;
                }
                result.add(toMemberView(m));
            } else {
                ClassroomMember m = new ClassroomMember();
                m.setSchoolId(actor.schoolId());
                m.setClassroomId(id);
                m.setStudentId(seed.userId());
                String username = !isBlank(seed.username()) ? seed.username().trim() : "student-" + seed.userId();
                m.setStudentUsername(username);
                m.setStudentName(!isBlank(seed.displayName()) ? seed.displayName().trim() : username);
                m.setStudentCode(trimToNull(seed.studentCode()));
                m.setStatus(MemberStatus.APPROVED);
                ClassroomMember saved = memberRepository.save(m);
                addedCount++;
                result.add(toMemberView(saved));
            }
        }
        return new BulkAddMembersResponse(addedCount, existingCount, result);
    }

    @PutMapping("/{id}/members/{memberId}")
    @Transactional
    public ClassroomMemberView updateMemberStatus(
            HttpServletRequest request,
            @PathVariable Long id,
            @PathVariable Long memberId,
            @RequestBody UpdateMemberStatusRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        Classroom classroom = accessService.requireManageClassroom(id, actor);
        if (body == null || isBlank(body.status())) {
            throw ApiException.badRequest("INVALID_STATUS", "status must be APPROVED or REJECTED");
        }
        MemberStatus newStatus;
        try {
            newStatus = MemberStatus.valueOf(body.status().trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest("INVALID_STATUS", "status must be APPROVED or REJECTED");
        }
        if (newStatus != MemberStatus.APPROVED && newStatus != MemberStatus.REJECTED) {
            throw ApiException.badRequest("INVALID_STATUS", "status must be APPROVED or REJECTED");
        }

        ClassroomMember member = memberRepository.findByIdAndSchoolIdAndClassroomId(memberId, actor.schoolId(), id)
                .orElseThrow(() -> ApiException.notFound("MEMBER_NOT_FOUND", "Classroom member not found"));
        member.setStatus(newStatus);
        ClassroomMember saved = memberRepository.save(member);

        notificationService.create(
                actor.schoolId(),
                saved.getStudentId(),
                newStatus == MemberStatus.APPROVED ? "CLASSROOM_JOIN_APPROVED" : "CLASSROOM_JOIN_REJECTED",
                newStatus == MemberStatus.APPROVED
                        ? "อนุมัติเข้าห้องเรียน: " + classroom.getName()
                        : "ปฏิเสธคำขอเข้าห้องเรียน: " + classroom.getName(),
                newStatus == MemberStatus.APPROVED
                        ? "คุณได้รับอนุมัติให้เข้าร่วมห้องเรียน " + classroom.getName() + " แล้ว"
                        : "คำขอเข้าร่วมห้องเรียน " + classroom.getName() + " ไม่ได้รับการอนุมัติ",
                "/student/classrooms/" + classroom.getId()
        );
        return toMemberView(saved);
    }

    @DeleteMapping("/{id}/members/{memberId}")
    @Transactional
    public Map<String, Object> removeMember(
            HttpServletRequest request,
            @PathVariable Long id,
            @PathVariable Long memberId
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        accessService.requireManageClassroom(id, actor);
        ClassroomMember member = memberRepository.findByIdAndSchoolIdAndClassroomId(memberId, actor.schoolId(), id)
                .orElseThrow(() -> ApiException.notFound("MEMBER_NOT_FOUND", "Classroom member not found"));
        memberRepository.delete(member);
        return Map.of("deleted", true, "id", memberId);
    }

    private String generateUniqueJoinCode() {
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder sb = new StringBuilder(6);
            for (int i = 0; i < 6; i++) {
                sb.append(JOIN_CODE_CHARS.charAt(RANDOM.nextInt(JOIN_CODE_CHARS.length())));
            }
            String candidate = sb.toString();
            if (!classroomRepository.existsByJoinCodeIgnoreCase(candidate)) {
                return candidate;
            }
        }
        return UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String trimToNull(String value) {
        if (value == null) return null;
        String t = value.trim();
        return t.isEmpty() ? null : t;
    }

    private static String fallbackName(String username) {
        return isBlank(username) ? "user" : username.trim();
    }

    public static ClassroomMemberView toMemberView(ClassroomMember m) {
        return new ClassroomMemberView(
                m.getId(),
                m.getSchoolId(),
                m.getClassroomId(),
                m.getStudentId(),
                m.getStudentUsername(),
                m.getStudentName(),
                m.getStudentCode(),
                m.getStatus().name(),
                m.getJoinedAt()
        );
    }
}
