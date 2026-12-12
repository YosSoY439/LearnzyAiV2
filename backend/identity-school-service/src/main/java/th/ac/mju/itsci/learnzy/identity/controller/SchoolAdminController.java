package th.ac.mju.itsci.learnzy.identity.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import th.ac.mju.itsci.learnzy.common.PasswordUtil;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.identity.dto.IdentityDtos.*;
import th.ac.mju.itsci.learnzy.identity.entity.*;
import th.ac.mju.itsci.learnzy.identity.exception.ApiException;
import th.ac.mju.itsci.learnzy.identity.repository.*;
import th.ac.mju.itsci.learnzy.identity.security.IdentityAuthHelper;
import th.ac.mju.itsci.learnzy.identity.service.AuditService;
import th.ac.mju.itsci.learnzy.identity.service.StudentProvisioningService;

import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping("/api/school")
public class SchoolAdminController {

    private final IdentityAuthHelper authHelper;
    private final SchoolRepository schoolRepository;
    private final AcademicTermRepository academicTermRepository;
    private final UserAccountRepository userAccountRepository;
    private final AuditLogRepository auditLogRepository;
    private final AuditService auditService;
    private final StudentProvisioningService provisioningService;

    public SchoolAdminController(
            IdentityAuthHelper authHelper,
            SchoolRepository schoolRepository,
            AcademicTermRepository academicTermRepository,
            UserAccountRepository userAccountRepository,
            AuditLogRepository auditLogRepository,
            AuditService auditService,
            StudentProvisioningService provisioningService
    ) {
        this.authHelper = authHelper;
        this.schoolRepository = schoolRepository;
        this.academicTermRepository = academicTermRepository;
        this.userAccountRepository = userAccountRepository;
        this.auditLogRepository = auditLogRepository;
        this.auditService = auditService;
        this.provisioningService = provisioningService;
    }

    // --- School Info ---

    @GetMapping("/info")
    public SchoolSummaryView getInfo(HttpServletRequest request) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        return toSchoolSummary(school);
    }

    @PutMapping("/info")
    public SchoolSummaryView updateInfo(HttpServletRequest request, @RequestBody UpdateSchoolInfoRequest body) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        String name = body == null ? null : IdentityAuthHelper.normalizeNullable(body.name());
        if (name == null) {
            throw ApiException.badRequest("INVALID_SCHOOL_NAME", "School name is required");
        }
        school.setName(name);
        school = schoolRepository.save(school);

        auditService.log(
                school.getId(),
                actor,
                "SCHOOL_INFO_UPDATED",
                "SCHOOL",
                String.valueOf(school.getId()),
                "Updated school name to " + school.getName()
        );
        return toSchoolSummary(school);
    }

    // --- Academic Terms ---

    @GetMapping("/terms")
    public List<AcademicTerm> listTerms(HttpServletRequest request) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        return academicTermRepository.findBySchoolIdOrderByYearLabelDescTermNoDesc(school.getId());
    }

    @PostMapping("/terms")
    @ResponseStatus(HttpStatus.CREATED)
    public AcademicTerm createTerm(HttpServletRequest request, @RequestBody CreateTermRequest body) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        if (body == null) {
            throw ApiException.badRequest("INVALID_REQUEST", "Request body is required");
        }
        String yearLabel = IdentityAuthHelper.normalizeNullable(body.yearLabel());
        if (yearLabel == null || body.termNo() == null || body.termNo() < 1) {
            throw ApiException.badRequest("INVALID_TERM", "yearLabel and positive termNo are required");
        }
        if (academicTermRepository.existsBySchoolIdAndYearLabelAndTermNo(school.getId(), yearLabel, body.termNo())) {
            throw ApiException.conflict("TERM_EXISTS", "Academic term " + yearLabel + "/" + body.termNo() + " already exists");
        }

        AcademicTerm term = new AcademicTerm();
        term.setSchoolId(school.getId());
        term.setYearLabel(yearLabel);
        term.setTermNo(body.termNo());
        term.setStatus(body.status() != null ? body.status() : TermStatus.ACTIVE);
        term = academicTermRepository.save(term);

        auditService.log(
                school.getId(),
                actor,
                "TERM_CREATED",
                "ACADEMIC_TERM",
                String.valueOf(term.getId()),
                "Created term " + term.getYearLabel() + "/" + term.getTermNo() + " status=" + term.getStatus()
        );
        return term;
    }

    @PutMapping("/terms/{id}")
    public AcademicTerm updateTerm(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody UpdateTermRequest body
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        AcademicTerm term = academicTermRepository.findByIdAndSchoolId(id, school.getId())
                .orElseThrow(() -> ApiException.notFound("TERM_NOT_FOUND", "Academic term not found in this school"));

        if (body != null) {
            String nextYear = body.yearLabel() != null
                    ? IdentityAuthHelper.normalizeNullable(body.yearLabel())
                    : term.getYearLabel();
            int nextTermNo = body.termNo() != null ? body.termNo() : term.getTermNo();
            if (nextYear == null || nextTermNo < 1) {
                throw ApiException.badRequest("INVALID_TERM", "yearLabel and positive termNo are required");
            }
            boolean keyChanged = !nextYear.equals(term.getYearLabel()) || nextTermNo != term.getTermNo();
            if (keyChanged && academicTermRepository.existsBySchoolIdAndYearLabelAndTermNo(school.getId(), nextYear, nextTermNo)) {
                throw ApiException.conflict("TERM_EXISTS", "Academic term " + nextYear + "/" + nextTermNo + " already exists");
            }
            term.setYearLabel(nextYear);
            term.setTermNo(nextTermNo);
            if (body.status() != null) {
                term.setStatus(body.status());
            }
        }
        term = academicTermRepository.save(term);

        auditService.log(
                school.getId(),
                actor,
                "TERM_UPDATED",
                "ACADEMIC_TERM",
                String.valueOf(term.getId()),
                "Updated term " + term.getYearLabel() + "/" + term.getTermNo() + " status=" + term.getStatus()
        );
        return term;
    }

    // --- School Users ---

    @GetMapping("/users")
    public List<UserView> listUsers(
            HttpServletRequest request,
            @RequestParam(required = false) Role role
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        List<UserAccount> users = (role != null)
                ? userAccountRepository.findBySchoolIdAndRoleOrderByStudentCodeAscDisplayNameAsc(school.getId(), role)
                : userAccountRepository.findBySchoolIdOrderByRoleAscDisplayNameAsc(school.getId());
        return users.stream().map(u -> UserView.from(u, school)).toList();
    }

    @PostMapping("/users")
    @ResponseStatus(HttpStatus.CREATED)
    public CreatedUserResponse createUser(HttpServletRequest request, @RequestBody CreateSchoolUserRequest body) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        if (body == null || body.role() == null) {
            throw ApiException.badRequest("MISSING_ROLE", "role (TEACHER or STUDENT) is required");
        }
        if (body.role() != Role.TEACHER && body.role() != Role.STUDENT) {
            throw ApiException.forbidden("FORBIDDEN_TARGET_ROLE", "School Admin can only create TEACHER or STUDENT accounts");
        }

        String displayName = IdentityAuthHelper.normalizeNullable(body.displayName());
        if (displayName == null) {
            throw ApiException.badRequest("INVALID_DISPLAY_NAME", "displayName is required");
        }

        String email = IdentityAuthHelper.normalizeLowerNullable(body.email());
        String studentCode = IdentityAuthHelper.normalizeNullable(body.studentCode());
        String username = IdentityAuthHelper.normalizeLowerNullable(body.username());

        if (body.role() == Role.STUDENT) {
            long currentStudents = userAccountRepository.countBySchoolIdAndRole(school.getId(), Role.STUDENT);
            if (currentStudents >= school.getMaxStudents()) {
                throw ApiException.conflict(
                        "SCHOOL_STUDENT_QUOTA_EXCEEDED",
                        "School student quota limit (" + school.getMaxStudents() + ") reached"
                );
            }
            if (studentCode != null) {
                studentCode = studentCode.replaceAll("\\s+", "");
                if (userAccountRepository.findBySchoolIdAndStudentCodeIgnoreCase(school.getId(), studentCode).isPresent()) {
                    throw ApiException.conflict("STUDENT_CODE_EXISTS", "Student code already exists in this school: " + studentCode);
                }
                if (username == null) {
                    username = (school.getSchoolCode() + "." + studentCode).toLowerCase(Locale.ROOT);
                }
            }
            if (username == null) {
                throw ApiException.badRequest("MISSING_STUDENT_CODE", "studentCode or username is required for STUDENT");
            }
        } else {
            if (username == null) {
                username = email;
            }
            if (username == null) {
                throw ApiException.badRequest("MISSING_EMAIL", "email or username is required for TEACHER");
            }
        }

        if (userAccountRepository.existsByUsernameIgnoreCase(username)) {
            throw ApiException.conflict("USERNAME_EXISTS", "Username already exists: " + username);
        }
        if (email != null && userAccountRepository.existsByEmailIgnoreCase(email)) {
            throw ApiException.conflict("EMAIL_EXISTS", "Email already exists: " + email);
        }

        String rawPassword = IdentityAuthHelper.normalizeNullable(body.password());
        if (rawPassword != null && rawPassword.length() < 6) {
            throw ApiException.badRequest("WEAK_PASSWORD", "Password must be at least 6 characters");
        }
        if (rawPassword == null) {
            rawPassword = IdentityAuthHelper.generateTempPassword(8);
        }

        UserAccount user = new UserAccount();
        user.setSchoolId(school.getId());
        user.setRole(body.role());
        user.setUsername(username);
        user.setEmail(email);
        user.setStudentCode(body.role() == Role.STUDENT ? studentCode : null);
        user.setDisplayName(displayName);
        user.setTitlePrefix(IdentityAuthHelper.normalizeNullable(body.titlePrefix()));
        user.setGradeLevel(IdentityAuthHelper.normalizeNullable(body.gradeLevel()));
        user.setStatus(AccountStatus.ACTIVE);
        user.setPasswordHash(PasswordUtil.hashPassword(rawPassword));
        user = userAccountRepository.save(user);

        auditService.log(
                school.getId(),
                actor,
                "USER_CREATED",
                "USER",
                String.valueOf(user.getId()),
                "Created " + user.getRole() + " " + user.getUsername()
        );
        return new CreatedUserResponse(UserView.from(user, school), rawPassword);
    }

    @PutMapping("/users/{id}")
    public UserView updateUser(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody UpdateSchoolUserRequest body
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        UserAccount target = userAccountRepository.findByIdAndSchoolId(id, school.getId())
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found in this school"));

        if (target.getRole() == Role.SYSTEM_ADMIN || target.getRole() == Role.SCHOOL_ADMIN) {
            throw ApiException.forbidden("FORBIDDEN_TARGET_USER", "Cannot modify administrator accounts from this endpoint");
        }

        if (body != null) {
            if (body.displayName() != null) {
                String val = IdentityAuthHelper.normalizeNullable(body.displayName());
                if (val == null) {
                    throw ApiException.badRequest("INVALID_DISPLAY_NAME", "displayName cannot be blank");
                }
                target.setDisplayName(val);
            }
            if (body.titlePrefix() != null) {
                target.setTitlePrefix(IdentityAuthHelper.normalizeNullable(body.titlePrefix()));
            }
            if (body.gradeLevel() != null) {
                target.setGradeLevel(IdentityAuthHelper.normalizeNullable(body.gradeLevel()));
            }
            if (body.email() != null) {
                String nextEmail = IdentityAuthHelper.normalizeLowerNullable(body.email());
                if (nextEmail != null
                        && !nextEmail.equalsIgnoreCase(target.getEmail())
                        && userAccountRepository.existsByEmailIgnoreCase(nextEmail)) {
                    throw ApiException.conflict("EMAIL_EXISTS", "Email already exists: " + nextEmail);
                }
                target.setEmail(nextEmail);
            }
            if (body.status() != null) {
                target.setStatus(body.status());
                if (body.status() == AccountStatus.SUSPENDED) {
                    target.incrementTokenVersion();
                }
            }
        }
        target = userAccountRepository.save(target);

        auditService.log(
                school.getId(),
                actor,
                "USER_UPDATED",
                "USER",
                String.valueOf(target.getId()),
                "Updated " + target.getRole() + " " + target.getUsername() + " status=" + target.getStatus()
        );
        return UserView.from(target, school);
    }

    @DeleteMapping("/users/{id}")
    public DeletedResponse deleteUser(HttpServletRequest request, @PathVariable Long id) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        UserAccount target = userAccountRepository.findByIdAndSchoolId(id, school.getId())
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found in this school"));

        if (target.getId().equals(actor.getId())
                || target.getRole() == Role.SCHOOL_ADMIN
                || target.getRole() == Role.SYSTEM_ADMIN) {
            throw ApiException.forbidden("FORBIDDEN_DELETE", "Cannot delete administrator accounts");
        }

        String deletedUsername = target.getUsername();
        Role deletedRole = target.getRole();
        userAccountRepository.delete(target);

        auditService.log(
                school.getId(),
                actor,
                "USER_DELETED",
                "USER",
                String.valueOf(id),
                "Deleted " + deletedRole + " " + deletedUsername
        );
        return new DeletedResponse(true, id);
    }

    @PostMapping("/users/{id}/reset-password")
    public PasswordResetResponse resetUserPassword(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody(required = false) ResetPasswordRequest body
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        UserAccount target = userAccountRepository.findByIdAndSchoolId(id, school.getId())
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found in this school"));

        if (target.getRole() == Role.SYSTEM_ADMIN || target.getRole() == Role.SCHOOL_ADMIN) {
            throw ApiException.forbidden("FORBIDDEN_PASSWORD_RESET", "Cannot reset administrator password from this endpoint");
        }

        String rawPassword = body == null ? null : IdentityAuthHelper.normalizeNullable(body.newPassword());
        if (rawPassword != null && rawPassword.length() < 6) {
            throw ApiException.badRequest("WEAK_PASSWORD", "Password must be at least 6 characters");
        }
        if (rawPassword == null) {
            rawPassword = IdentityAuthHelper.generateTempPassword(8);
        }

        target.setPasswordHash(PasswordUtil.hashPassword(rawPassword));
        target.incrementTokenVersion();
        userAccountRepository.save(target);

        auditService.log(
                school.getId(),
                actor,
                "PASSWORD_RESET",
                "USER",
                String.valueOf(target.getId()),
                "Reset password for " + target.getRole() + " " + target.getUsername()
        );
        return new PasswordResetResponse(target.getId(), target.getUsername(), rawPassword, "Password reset successfully");
    }

    @PostMapping("/users/import-csv")
    public CsvImportResponse importCsv(HttpServletRequest request, @RequestBody CsvImportRequest body) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        if (body == null || body.role() == null) {
            throw ApiException.badRequest("MISSING_ROLE", "role (STUDENT or TEACHER) is required");
        }
        if (body.role() != Role.STUDENT && body.role() != Role.TEACHER) {
            throw ApiException.forbidden("FORBIDDEN_IMPORT_ROLE", "CSV import supports STUDENT or TEACHER only");
        }

        List<String[]> rows = provisioningService.parseCsvRows(body.csvText());
        List<ProvisionedAccountItem> items;
        if (body.role() == Role.STUDENT) {
            List<StudentGenerateInput> inputs = rows.stream()
                    .map(cols -> new StudentGenerateInput(
                            cols.length > 0 ? cols[0] : null,
                            cols.length > 1 ? cols[1] : null,
                            cols.length > 2 ? cols[2] : null
                    ))
                    .toList();
            items = provisioningService.smartUpsertStudents(school, inputs, body.defaultPassword());
        } else {
            items = provisioningService.smartUpsertTeachersCsv(school, rows, body.defaultPassword());
        }

        int createdCount = (int) items.stream().filter(ProvisionedAccountItem::created).count();
        int existingCount = items.size() - createdCount;

        auditService.log(
                school.getId(),
                actor,
                "USERS_IMPORTED_CSV",
                "USER_BATCH",
                body.role().name(),
                "CSV import role=" + body.role() + " total=" + items.size()
                        + " created=" + createdCount + " reused=" + existingCount
        );

        return new CsvImportResponse(body.role(), items.size(), createdCount, existingCount, items);
    }

    // --- Stats & Audit Logs ---

    @GetMapping("/stats")
    public SchoolStatsResponse getStats(HttpServletRequest request) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);

        long teacherCount = userAccountRepository.countBySchoolIdAndRole(school.getId(), Role.TEACHER);
        long studentCount = userAccountRepository.countBySchoolIdAndRole(school.getId(), Role.STUDENT);
        String activeTermLabel = academicTermRepository
                .findBySchoolIdAndStatusOrderByYearLabelDescTermNoDesc(school.getId(), TermStatus.ACTIVE)
                .stream()
                .findFirst()
                .map(t -> t.getYearLabel() + "/" + t.getTermNo())
                .orElse(null);

        return new SchoolStatsResponse(
                school.getSchoolCode(),
                school.getName(),
                school.getMaxStudents(),
                school.getDailyMessageLimit(),
                teacherCount,
                studentCount,
                activeTermLabel
        );
    }

    @GetMapping("/audit-logs")
    public List<AuditLog> getAuditLogs(HttpServletRequest request) {
        UserAccount actor = authHelper.requireRole(request, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        return auditLogRepository.findTop100BySchoolIdOrderByCreatedAtDescIdDesc(school.getId());
    }

    private SchoolSummaryView toSchoolSummary(School school) {
        return SchoolSummaryView.from(
                school,
                userAccountRepository.countBySchoolIdAndRole(school.getId(), Role.SCHOOL_ADMIN),
                userAccountRepository.countBySchoolIdAndRole(school.getId(), Role.TEACHER),
                userAccountRepository.countBySchoolIdAndRole(school.getId(), Role.STUDENT)
        );
    }
}
