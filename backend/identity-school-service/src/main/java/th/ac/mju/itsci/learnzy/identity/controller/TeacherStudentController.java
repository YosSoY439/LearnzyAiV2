package th.ac.mju.itsci.learnzy.identity.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;
import th.ac.mju.itsci.learnzy.common.PasswordUtil;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.identity.dto.IdentityDtos.*;
import th.ac.mju.itsci.learnzy.identity.entity.School;
import th.ac.mju.itsci.learnzy.identity.entity.UserAccount;
import th.ac.mju.itsci.learnzy.identity.exception.ApiException;
import th.ac.mju.itsci.learnzy.identity.repository.UserAccountRepository;
import th.ac.mju.itsci.learnzy.identity.security.IdentityAuthHelper;
import th.ac.mju.itsci.learnzy.identity.service.AuditService;
import th.ac.mju.itsci.learnzy.identity.service.StudentProvisioningService;

import java.util.List;

@RestController
@RequestMapping("/api/teacher/students")
public class TeacherStudentController {

    private final IdentityAuthHelper authHelper;
    private final UserAccountRepository userAccountRepository;
    private final StudentProvisioningService provisioningService;
    private final AuditService auditService;

    public TeacherStudentController(
            IdentityAuthHelper authHelper,
            UserAccountRepository userAccountRepository,
            StudentProvisioningService provisioningService,
            AuditService auditService
    ) {
        this.authHelper = authHelper;
        this.userAccountRepository = userAccountRepository;
        this.provisioningService = provisioningService;
        this.auditService = auditService;
    }

    @GetMapping
    public List<UserView> listStudents(HttpServletRequest request) {
        UserAccount actor = authHelper.requireRole(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        return userAccountRepository
                .findBySchoolIdAndRoleOrderByStudentCodeAscDisplayNameAsc(school.getId(), Role.STUDENT)
                .stream()
                .map(u -> UserView.from(u, school))
                .toList();
    }

    @PostMapping("/generate")
    public GenerateStudentsResponse generateStudents(
            HttpServletRequest request,
            @RequestBody GenerateStudentsRequest body
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        if (body == null) {
            throw ApiException.badRequest("INVALID_REQUEST", "Request body is required");
        }

        List<ProvisionedAccountItem> items = provisioningService.smartUpsertStudents(
                school,
                body.students(),
                body.defaultPassword()
        );
        int createdCount = (int) items.stream().filter(ProvisionedAccountItem::created).count();
        int existingCount = items.size() - createdCount;

        auditService.log(
                school.getId(),
                actor,
                "STUDENTS_GENERATED",
                "USER_BATCH",
                "STUDENT",
                "Smart upsert students total=" + items.size() + " created=" + createdCount + " reused=" + existingCount
        );

        return new GenerateStudentsResponse(
                school.getSchoolCode(),
                items.size(),
                createdCount,
                existingCount,
                items
        );
    }

    @PostMapping("/{id}/reset-password")
    public PasswordResetResponse resetStudentPassword(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody(required = false) ResetPasswordRequest body
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        UserAccount student = userAccountRepository.findByIdAndSchoolId(id, school.getId())
                .orElseThrow(() -> ApiException.notFound("STUDENT_NOT_FOUND", "Student not found in your school"));

        if (student.getRole() != Role.STUDENT) {
            throw ApiException.forbidden("FORBIDDEN_TARGET_ROLE", "Teachers can only reset passwords for STUDENT accounts");
        }

        String rawPassword = body == null ? null : IdentityAuthHelper.normalizeNullable(body.newPassword());
        if (rawPassword != null && rawPassword.length() < 6) {
            throw ApiException.badRequest("WEAK_PASSWORD", "Password must be at least 6 characters");
        }
        if (rawPassword == null) {
            rawPassword = IdentityAuthHelper.generateTempPassword(8);
        }

        student.setPasswordHash(PasswordUtil.hashPassword(rawPassword));
        student.incrementTokenVersion();
        userAccountRepository.save(student);

        auditService.log(
                school.getId(),
                actor,
                "STUDENT_PASSWORD_RESET",
                "USER",
                String.valueOf(student.getId()),
                "Reset password for student " + student.getUsername()
        );
        return new PasswordResetResponse(student.getId(), student.getUsername(), rawPassword, "Student password reset successfully");
    }
}
