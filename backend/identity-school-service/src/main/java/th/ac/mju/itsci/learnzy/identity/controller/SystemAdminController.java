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

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/system-admin")
public class SystemAdminController {

    private static final Pattern SCHOOL_CODE_PATTERN = Pattern.compile("^[A-Za-z0-9_-]{2,32}$");

    private final IdentityAuthHelper authHelper;
    private final SchoolRepository schoolRepository;
    private final UserAccountRepository userAccountRepository;
    private final CurriculumPresetRepository curriculumPresetRepository;
    private final AuditLogRepository auditLogRepository;
    private final AuditService auditService;

    public SystemAdminController(
            IdentityAuthHelper authHelper,
            SchoolRepository schoolRepository,
            UserAccountRepository userAccountRepository,
            CurriculumPresetRepository curriculumPresetRepository,
            AuditLogRepository auditLogRepository,
            AuditService auditService
    ) {
        this.authHelper = authHelper;
        this.schoolRepository = schoolRepository;
        this.userAccountRepository = userAccountRepository;
        this.curriculumPresetRepository = curriculumPresetRepository;
        this.auditLogRepository = auditLogRepository;
        this.auditService = auditService;
    }

    // --- Schools ---

    @GetMapping("/schools")
    public List<SchoolSummaryView> listSchools(HttpServletRequest request) {
        authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        return schoolRepository.findAllByOrderByCreatedAtDescIdDesc().stream()
                .map(this::toSchoolSummary)
                .toList();
    }

    @PostMapping("/schools")
    @ResponseStatus(HttpStatus.CREATED)
    public SchoolSummaryView createSchool(HttpServletRequest request, @RequestBody CreateSchoolRequest body) {
        UserAccount actor = authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        if (body == null) {
            throw ApiException.badRequest("INVALID_REQUEST", "Request body is required");
        }
        String rawCode = IdentityAuthHelper.normalizeNullable(body.schoolCode());
        String name = IdentityAuthHelper.normalizeNullable(body.name());
        if (rawCode == null || !SCHOOL_CODE_PATTERN.matcher(rawCode).matches()) {
            throw ApiException.badRequest("INVALID_SCHOOL_CODE", "schoolCode must be 2-32 alphanumeric characters (A-Z, 0-9, -, _)");
        }
        if (name == null) {
            throw ApiException.badRequest("INVALID_SCHOOL_NAME", "School name is required");
        }

        String schoolCode = rawCode.toUpperCase(Locale.ROOT);
        if (schoolRepository.existsBySchoolCodeIgnoreCase(schoolCode)) {
            throw ApiException.conflict("SCHOOL_CODE_EXISTS", "School code already exists: " + schoolCode);
        }

        int maxStudents = body.maxStudents() != null ? body.maxStudents() : 500;
        int dailyMessageLimit = body.dailyMessageLimit() != null ? body.dailyMessageLimit() : 5000;
        if (maxStudents <= 0 || dailyMessageLimit <= 0) {
            throw ApiException.badRequest("INVALID_QUOTA", "maxStudents and dailyMessageLimit must be positive");
        }

        School school = new School();
        school.setSchoolCode(schoolCode);
        school.setName(name);
        school.setStatus(SchoolStatus.ACTIVE);
        school.setMaxStudents(maxStudents);
        school.setDailyMessageLimit(dailyMessageLimit);
        school = schoolRepository.save(school);

        auditService.log(
                school.getId(),
                actor,
                "SCHOOL_CREATED",
                "SCHOOL",
                String.valueOf(school.getId()),
                "Created school " + school.getSchoolCode() + " (" + school.getName() + ")"
        );
        return toSchoolSummary(school);
    }

    @PutMapping("/schools/{id}")
    public SchoolSummaryView updateSchool(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody UpdateSchoolRequest body
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        School school = schoolRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("SCHOOL_NOT_FOUND", "School not found"));

        SchoolStatus previousStatus = school.getStatus();
        if (body != null) {
            if (body.name() != null) {
                String trimmed = body.name().trim();
                if (trimmed.isEmpty()) {
                    throw ApiException.badRequest("INVALID_SCHOOL_NAME", "School name cannot be blank");
                }
                school.setName(trimmed);
            }
            if (body.status() != null) {
                school.setStatus(body.status());
            }
            if (body.maxStudents() != null) {
                if (body.maxStudents() <= 0) {
                    throw ApiException.badRequest("INVALID_QUOTA", "maxStudents must be positive");
                }
                school.setMaxStudents(body.maxStudents());
            }
            if (body.dailyMessageLimit() != null) {
                if (body.dailyMessageLimit() <= 0) {
                    throw ApiException.badRequest("INVALID_QUOTA", "dailyMessageLimit must be positive");
                }
                school.setDailyMessageLimit(body.dailyMessageLimit());
            }
        }
        school = schoolRepository.save(school);

        String action = (school.getStatus() == SchoolStatus.SUSPENDED && previousStatus != SchoolStatus.SUSPENDED)
                ? "SCHOOL_SUSPENDED"
                : "SCHOOL_UPDATED";
        auditService.log(
                school.getId(),
                actor,
                action,
                "SCHOOL",
                String.valueOf(school.getId()),
                "Updated school " + school.getSchoolCode() + " status=" + school.getStatus()
                        + " maxStudents=" + school.getMaxStudents()
                        + " dailyMessageLimit=" + school.getDailyMessageLimit()
        );
        return toSchoolSummary(school);
    }

    // --- School Admins ---

    @GetMapping("/schools/{id}/admins")
    public List<UserView> listSchoolAdmins(HttpServletRequest request, @PathVariable Long id) {
        authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        School school = schoolRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("SCHOOL_NOT_FOUND", "School not found"));
        return userAccountRepository.findBySchoolIdAndRoleOrderByCreatedAtDescIdDesc(school.getId(), Role.SCHOOL_ADMIN)
                .stream()
                .map(u -> UserView.from(u, school))
                .toList();
    }

    @PostMapping("/schools/{id}/admins")
    @ResponseStatus(HttpStatus.CREATED)
    public CreatedUserResponse createSchoolAdmin(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody CreateSchoolAdminRequest body
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        School school = schoolRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("SCHOOL_NOT_FOUND", "School not found"));
        if (body == null) {
            throw ApiException.badRequest("INVALID_REQUEST", "Request body is required");
        }

        String email = IdentityAuthHelper.normalizeLowerNullable(body.email());
        String username = IdentityAuthHelper.normalizeLowerNullable(body.username());
        if (username == null) {
            username = email;
        }
        if (username == null) {
            throw ApiException.badRequest("MISSING_IDENTIFIER", "email or username is required");
        }
        String displayName = IdentityAuthHelper.normalizeNullable(body.displayName());
        if (displayName == null) {
            throw ApiException.badRequest("INVALID_DISPLAY_NAME", "displayName is required");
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
            rawPassword = IdentityAuthHelper.generateTempPassword(10);
        }

        UserAccount admin = new UserAccount();
        admin.setSchoolId(school.getId());
        admin.setUsername(username);
        admin.setEmail(email);
        admin.setDisplayName(displayName);
        admin.setTitlePrefix(IdentityAuthHelper.normalizeNullable(body.titlePrefix()));
        admin.setRole(Role.SCHOOL_ADMIN);
        admin.setStatus(AccountStatus.ACTIVE);
        admin.setPasswordHash(PasswordUtil.hashPassword(rawPassword));
        admin = userAccountRepository.save(admin);

        auditService.log(
                school.getId(),
                actor,
                "SCHOOL_ADMIN_GRANTED",
                "USER",
                String.valueOf(admin.getId()),
                "Granted SCHOOL_ADMIN to " + admin.getUsername() + " for school " + school.getSchoolCode()
        );
        return new CreatedUserResponse(UserView.from(admin, school), rawPassword);
    }

    @PutMapping("/schools/{id}/admins/{userId}/status")
    public UserView updateSchoolAdminStatus(
            HttpServletRequest request,
            @PathVariable Long id,
            @PathVariable Long userId,
            @RequestBody UpdateStatusRequest body
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        School school = schoolRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("SCHOOL_NOT_FOUND", "School not found"));
        UserAccount admin = userAccountRepository.findByIdAndSchoolId(userId, id)
                .orElseThrow(() -> ApiException.notFound("ADMIN_NOT_FOUND", "School admin not found in this school"));
        if (admin.getRole() != Role.SCHOOL_ADMIN) {
            throw ApiException.badRequest("NOT_SCHOOL_ADMIN", "Target user is not a SCHOOL_ADMIN");
        }
        if (body == null || body.status() == null) {
            throw ApiException.badRequest("MISSING_STATUS", "status (ACTIVE or SUSPENDED) is required");
        }

        admin.setStatus(body.status());
        if (body.status() == AccountStatus.SUSPENDED) {
            admin.incrementTokenVersion();
        }
        admin = userAccountRepository.save(admin);

        auditService.log(
                school.getId(),
                actor,
                "SCHOOL_ADMIN_STATUS_CHANGED",
                "USER",
                String.valueOf(admin.getId()),
                "Set SCHOOL_ADMIN " + admin.getUsername() + " status=" + admin.getStatus()
        );
        return UserView.from(admin, school);
    }

    @PostMapping("/schools/{id}/admins/{userId}/reset-password")
    public PasswordResetResponse resetSchoolAdminPassword(
            HttpServletRequest request,
            @PathVariable Long id,
            @PathVariable Long userId,
            @RequestBody(required = false) ResetPasswordRequest body
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        School school = schoolRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("SCHOOL_NOT_FOUND", "School not found"));
        UserAccount admin = userAccountRepository.findByIdAndSchoolId(userId, id)
                .orElseThrow(() -> ApiException.notFound("ADMIN_NOT_FOUND", "School admin not found in this school"));
        if (admin.getRole() != Role.SCHOOL_ADMIN) {
            throw ApiException.badRequest("NOT_SCHOOL_ADMIN", "Target user is not a SCHOOL_ADMIN");
        }

        String rawPassword = body == null ? null : IdentityAuthHelper.normalizeNullable(body.newPassword());
        if (rawPassword != null && rawPassword.length() < 6) {
            throw ApiException.badRequest("WEAK_PASSWORD", "Password must be at least 6 characters");
        }
        if (rawPassword == null) {
            rawPassword = IdentityAuthHelper.generateTempPassword(10);
        }

        admin.setPasswordHash(PasswordUtil.hashPassword(rawPassword));
        admin.incrementTokenVersion();
        userAccountRepository.save(admin);

        auditService.log(
                school.getId(),
                actor,
                "PASSWORD_RESET",
                "USER",
                String.valueOf(admin.getId()),
                "Reset password for SCHOOL_ADMIN " + admin.getUsername()
        );
        return new PasswordResetResponse(admin.getId(), admin.getUsername(), rawPassword, "Password reset successfully");
    }

    // --- Curriculum Presets ---

    @GetMapping("/curriculum-presets")
    public List<CurriculumPreset> listCurriculumPresets(HttpServletRequest request) {
        authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        return curriculumPresetRepository.findAllByOrderBySubjectNameAscGradeLevelAsc();
    }

    @PostMapping("/curriculum-presets")
    @ResponseStatus(HttpStatus.CREATED)
    public CurriculumPreset createCurriculumPreset(
            HttpServletRequest request,
            @RequestBody CurriculumPresetRequest body
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        if (body == null) {
            throw ApiException.badRequest("INVALID_REQUEST", "Request body is required");
        }
        String presetKey = IdentityAuthHelper.normalizeLowerNullable(body.presetKey());
        String subjectName = IdentityAuthHelper.normalizeNullable(body.subjectName());
        String gradeLevel = IdentityAuthHelper.normalizeNullable(body.gradeLevel());
        if (presetKey == null || subjectName == null || gradeLevel == null) {
            throw ApiException.badRequest("MISSING_FIELDS", "presetKey, subjectName, and gradeLevel are required");
        }
        if (curriculumPresetRepository.existsByPresetKeyIgnoreCase(presetKey)) {
            throw ApiException.conflict("PRESET_KEY_EXISTS", "Preset key already exists: " + presetKey);
        }

        CurriculumPreset preset = new CurriculumPreset();
        preset.setPresetKey(presetKey);
        preset.setSubjectName(subjectName);
        preset.setGradeLevel(gradeLevel);
        preset.setLessonScope(IdentityAuthHelper.normalizeNullable(body.lessonScope()));
        preset.setLearningObjectives(IdentityAuthHelper.normalizeNullable(body.learningObjectives()));
        preset.setCurriculumReference(IdentityAuthHelper.normalizeNullable(body.curriculumReference()));
        preset = curriculumPresetRepository.save(preset);

        auditService.log(
                null,
                actor,
                "CURRICULUM_PRESET_CREATED",
                "CURRICULUM_PRESET",
                String.valueOf(preset.getId()),
                "Created curriculum preset " + preset.getPresetKey()
        );
        return preset;
    }

    @PutMapping("/curriculum-presets/{id}")
    public CurriculumPreset updateCurriculumPreset(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody CurriculumPresetRequest body
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        CurriculumPreset preset = curriculumPresetRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("PRESET_NOT_FOUND", "Curriculum preset not found"));
        if (body != null) {
            if (body.presetKey() != null) {
                String newKey = IdentityAuthHelper.normalizeLowerNullable(body.presetKey());
                if (newKey == null) {
                    throw ApiException.badRequest("INVALID_PRESET_KEY", "presetKey cannot be blank");
                }
                if (!newKey.equalsIgnoreCase(preset.getPresetKey())
                        && curriculumPresetRepository.existsByPresetKeyIgnoreCase(newKey)) {
                    throw ApiException.conflict("PRESET_KEY_EXISTS", "Preset key already exists: " + newKey);
                }
                preset.setPresetKey(newKey);
            }
            if (body.subjectName() != null) {
                String val = IdentityAuthHelper.normalizeNullable(body.subjectName());
                if (val == null) {
                    throw ApiException.badRequest("INVALID_SUBJECT_NAME", "subjectName cannot be blank");
                }
                preset.setSubjectName(val);
            }
            if (body.gradeLevel() != null) {
                String val = IdentityAuthHelper.normalizeNullable(body.gradeLevel());
                if (val == null) {
                    throw ApiException.badRequest("INVALID_GRADE_LEVEL", "gradeLevel cannot be blank");
                }
                preset.setGradeLevel(val);
            }
            if (body.lessonScope() != null) {
                preset.setLessonScope(IdentityAuthHelper.normalizeNullable(body.lessonScope()));
            }
            if (body.learningObjectives() != null) {
                preset.setLearningObjectives(IdentityAuthHelper.normalizeNullable(body.learningObjectives()));
            }
            if (body.curriculumReference() != null) {
                preset.setCurriculumReference(IdentityAuthHelper.normalizeNullable(body.curriculumReference()));
            }
        }
        preset = curriculumPresetRepository.save(preset);
        auditService.log(
                null,
                actor,
                "CURRICULUM_PRESET_UPDATED",
                "CURRICULUM_PRESET",
                String.valueOf(preset.getId()),
                "Updated curriculum preset " + preset.getPresetKey()
        );
        return preset;
    }

    @DeleteMapping("/curriculum-presets/{id}")
    public DeletedResponse deleteCurriculumPreset(HttpServletRequest request, @PathVariable Long id) {
        UserAccount actor = authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        CurriculumPreset preset = curriculumPresetRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("PRESET_NOT_FOUND", "Curriculum preset not found"));
        curriculumPresetRepository.delete(preset);
        auditService.log(
                null,
                actor,
                "CURRICULUM_PRESET_DELETED",
                "CURRICULUM_PRESET",
                String.valueOf(id),
                "Deleted curriculum preset " + preset.getPresetKey()
        );
        return new DeletedResponse(true, id);
    }

    // --- Stats & Audit Logs ---

    @GetMapping("/stats")
    public SystemStatsResponse getStats(HttpServletRequest request) {
        authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        return new SystemStatsResponse(
                schoolRepository.count(),
                schoolRepository.countByStatus(SchoolStatus.ACTIVE),
                userAccountRepository.countByRole(Role.SCHOOL_ADMIN),
                userAccountRepository.countByRole(Role.TEACHER),
                userAccountRepository.countByRole(Role.STUDENT)
        );
    }

    @GetMapping("/audit-logs")
    public List<AuditLog> getAuditLogs(HttpServletRequest request) {
        authHelper.requireRole(request, Role.SYSTEM_ADMIN);
        return auditLogRepository.findTop100ByOrderByCreatedAtDescIdDesc();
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
