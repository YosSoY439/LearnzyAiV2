package th.ac.mju.itsci.learnzy.identity.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;
import th.ac.mju.itsci.learnzy.common.PasswordUtil;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.identity.dto.IdentityDtos.*;
import th.ac.mju.itsci.learnzy.identity.entity.AcademicTerm;
import th.ac.mju.itsci.learnzy.identity.entity.AccountStatus;
import th.ac.mju.itsci.learnzy.identity.entity.School;
import th.ac.mju.itsci.learnzy.identity.entity.SchoolStatus;
import th.ac.mju.itsci.learnzy.identity.entity.TermStatus;
import th.ac.mju.itsci.learnzy.identity.entity.UserAccount;
import th.ac.mju.itsci.learnzy.identity.exception.ApiException;
import th.ac.mju.itsci.learnzy.identity.repository.AcademicTermRepository;
import th.ac.mju.itsci.learnzy.identity.repository.CurriculumPresetRepository;
import th.ac.mju.itsci.learnzy.identity.repository.SchoolRepository;
import th.ac.mju.itsci.learnzy.identity.repository.UserAccountRepository;
import th.ac.mju.itsci.learnzy.identity.security.IdentityAuthHelper;

import java.util.List;
import java.util.Locale;
import java.util.Optional;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final int MAX_AVATAR_URL_LENGTH = 350_000;
    private static final List<String> ALLOWED_AVATAR_PREFIXES = List.of(
            "data:image/png;base64,",
            "data:image/jpeg;base64,",
            "data:image/jpg;base64,",
            "data:image/webp;base64,"
    );

    private final UserAccountRepository userAccountRepository;
    private final SchoolRepository schoolRepository;
    private final CurriculumPresetRepository curriculumPresetRepository;
    private final AcademicTermRepository academicTermRepository;
    private final IdentityAuthHelper authHelper;

    public AuthController(
            UserAccountRepository userAccountRepository,
            SchoolRepository schoolRepository,
            CurriculumPresetRepository curriculumPresetRepository,
            AcademicTermRepository academicTermRepository,
            IdentityAuthHelper authHelper
    ) {
        this.userAccountRepository = userAccountRepository;
        this.schoolRepository = schoolRepository;
        this.curriculumPresetRepository = curriculumPresetRepository;
        this.academicTermRepository = academicTermRepository;
        this.authHelper = authHelper;
    }

    @PostMapping("/login")
    public LoginResponse login(@RequestBody LoginRequest request) {
        String identifier = request == null ? null : IdentityAuthHelper.normalizeNullable(request.identifier());
        String password = request == null ? null : request.password();
        if (identifier == null || password == null || password.isEmpty()) {
            throw ApiException.badRequest("MISSING_CREDENTIALS", "Identifier and password are required");
        }

        Optional<UserAccount> userOpt = userAccountRepository.findByUsernameIgnoreCase(identifier);
        if (userOpt.isEmpty()) {
            userOpt = userAccountRepository.findByEmailIgnoreCase(identifier);
        }

        UserAccount user = userOpt.orElseThrow(
                () -> ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid username/email or password")
        );

        if (!PasswordUtil.verifyPassword(password, user.getPasswordHash())) {
            throw ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid username/email or password");
        }

        if (user.getStatus() != AccountStatus.ACTIVE) {
            throw ApiException.forbidden("ACCOUNT_SUSPENDED", "This account has been suspended");
        }

        School school = null;
        if (user.getRole() != Role.SYSTEM_ADMIN) {
            if (user.getSchoolId() == null) {
                throw ApiException.forbidden("MISSING_SCHOOL", "Account is not assigned to a school");
            }
            school = schoolRepository.findById(user.getSchoolId())
                    .orElseThrow(() -> ApiException.forbidden("SCHOOL_NOT_FOUND", "Associated school not found"));
            if (school.getStatus() != SchoolStatus.ACTIVE) {
                throw ApiException.forbidden("SCHOOL_SUSPENDED", "Your school is currently suspended");
            }
        }

        String token = authHelper.issueTokenFor(user);
        return new LoginResponse(token, UserView.from(user, school));
    }

    @PostMapping("/logout")
    public MessageResponse logout(HttpServletRequest request) {
        UserAccount user = authHelper.requireAuth(request);
        user.incrementTokenVersion();
        userAccountRepository.save(user);
        return new MessageResponse("Logged out successfully");
    }

    @GetMapping("/me")
    public UserView getMe(HttpServletRequest request) {
        UserAccount user = authHelper.requireAuth(request);
        School school = user.getSchoolId() == null ? null : schoolRepository.findById(user.getSchoolId()).orElse(null);
        return UserView.from(user, school);
    }

    @PutMapping("/me")
    public UserView updateMe(HttpServletRequest request, @RequestBody UpdateProfileRequest body) {
        UserAccount user = authHelper.requireAuth(request);
        if (body != null) {
            if (body.displayName() != null) {
                String trimmed = body.displayName().trim();
                if (trimmed.isEmpty()) {
                    throw ApiException.badRequest("INVALID_DISPLAY_NAME", "displayName cannot be blank");
                }
                user.setDisplayName(trimmed);
            }
            if (body.titlePrefix() != null) {
                user.setTitlePrefix(IdentityAuthHelper.normalizeNullable(body.titlePrefix()));
            }
            if (body.gradeLevel() != null) {
                user.setGradeLevel(IdentityAuthHelper.normalizeNullable(body.gradeLevel()));
            }
            if (body.interests() != null) {
                user.setInterests(IdentityAuthHelper.normalizeNullable(body.interests()));
            }
            user = userAccountRepository.save(user);
        }
        School school = user.getSchoolId() == null ? null : schoolRepository.findById(user.getSchoolId()).orElse(null);
        return UserView.from(user, school);
    }

    @PutMapping("/avatar")
    public UserView updateAvatar(HttpServletRequest request, @RequestBody(required = false) UpdateAvatarRequest body) {
        UserAccount user = authHelper.requireAuth(request);
        String raw = body == null ? null : body.avatarUrl();
        if (raw == null || raw.isBlank()) {
            user.setAvatarUrl(null);
        } else {
            String trimmed = raw.trim();
            String lower = trimmed.toLowerCase(Locale.ROOT);
            boolean validPrefix = ALLOWED_AVATAR_PREFIXES.stream().anyMatch(lower::startsWith);
            if (!validPrefix || trimmed.length() > MAX_AVATAR_URL_LENGTH) {
                throw ApiException.badRequest(
                        "INVALID_AVATAR",
                        "Avatar must be a PNG, JPEG, JPG, or WEBP base64 data URL within 350,000 characters"
                );
            }
            user.setAvatarUrl(trimmed);
        }
        user = userAccountRepository.save(user);
        School school = user.getSchoolId() == null ? null : schoolRepository.findById(user.getSchoolId()).orElse(null);
        return UserView.from(user, school);
    }

    @PutMapping("/password")
    public ChangePasswordResponse changePassword(HttpServletRequest request, @RequestBody ChangePasswordRequest body) {
        UserAccount user = authHelper.requireAuth(request);
        if (body == null || body.currentPassword() == null || body.newPassword() == null) {
            throw ApiException.badRequest("MISSING_PASSWORD_FIELDS", "currentPassword and newPassword are required");
        }
        if (!PasswordUtil.verifyPassword(body.currentPassword(), user.getPasswordHash())) {
            throw ApiException.badRequest("INVALID_CURRENT_PASSWORD", "Current password is incorrect");
        }
        if (body.newPassword().length() < 6) {
            throw ApiException.badRequest("WEAK_PASSWORD", "New password must be at least 6 characters");
        }

        user.setPasswordHash(PasswordUtil.hashPassword(body.newPassword()));
        user.incrementTokenVersion();
        user = userAccountRepository.save(user);

        String freshToken = authHelper.issueTokenFor(user);
        return new ChangePasswordResponse(freshToken, "Password updated successfully");
    }

    @GetMapping("/presets")
    public List<CurriculumPresetView> listPresets(HttpServletRequest request) {
        authHelper.requireRole(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.SYSTEM_ADMIN);
        return curriculumPresetRepository.findAllByOrderBySubjectNameAscGradeLevelAsc()
                .stream()
                .map(CurriculumPresetView::from)
                .toList();
    }

    @GetMapping("/terms")
    public List<AcademicTermView> listTerms(HttpServletRequest request) {
        UserAccount actor = authHelper.requireRole(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        School school = authHelper.requireActorSchool(actor);
        List<AcademicTerm> terms = academicTermRepository.findBySchoolIdOrderByYearLabelDescTermNoDesc(school.getId());
        return terms.stream()
                .filter(term -> actor.getRole() == Role.SCHOOL_ADMIN || term.getStatus() != TermStatus.HIDDEN)
                .map(AcademicTermView::from)
                .toList();
    }

    @GetMapping("/school-users")
    public List<UserView> listSchoolUsers(
            HttpServletRequest request,
            @RequestParam(required = false) Role role
    ) {
        UserAccount actor = authHelper.requireRole(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        School school = authHelper.requireActorSchool(actor);
        List<UserAccount> users = (role != null)
                ? userAccountRepository.findBySchoolIdAndRoleOrderByStudentCodeAscDisplayNameAsc(school.getId(), role)
                : userAccountRepository.findBySchoolIdOrderByRoleAscDisplayNameAsc(school.getId());
        return users.stream()
                .filter(u -> u.getStatus() == AccountStatus.ACTIVE)
                .map(u -> UserView.from(u, school))
                .toList();
    }
}
