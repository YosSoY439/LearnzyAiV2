package th.ac.mju.itsci.learnzy.identity.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import th.ac.mju.itsci.learnzy.common.JwtTokenUtil;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TokenPayload;
import th.ac.mju.itsci.learnzy.identity.entity.AccountStatus;
import th.ac.mju.itsci.learnzy.identity.entity.School;
import th.ac.mju.itsci.learnzy.identity.entity.SchoolStatus;
import th.ac.mju.itsci.learnzy.identity.entity.UserAccount;
import th.ac.mju.itsci.learnzy.identity.exception.ApiException;
import th.ac.mju.itsci.learnzy.identity.repository.SchoolRepository;
import th.ac.mju.itsci.learnzy.identity.repository.UserAccountRepository;

import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Objects;

@Component
public class IdentityAuthHelper {

    private static final String PASSWORD_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserAccountRepository userAccountRepository;
    private final SchoolRepository schoolRepository;
    private final String authSecret;
    private final long ttlSeconds;

    public IdentityAuthHelper(
            UserAccountRepository userAccountRepository,
            SchoolRepository schoolRepository,
            @Value("${learnzy.auth.secret}") String authSecret,
            @Value("${learnzy.auth.ttl-seconds:86400}") long ttlSeconds
    ) {
        this.userAccountRepository = userAccountRepository;
        this.schoolRepository = schoolRepository;
        this.authSecret = authSecret;
        this.ttlSeconds = ttlSeconds;
    }

    public String issueTokenFor(UserAccount user) {
        return JwtTokenUtil.issueToken(
                user.getId(),
                user.getSchoolId(),
                user.getUsername(),
                user.getRole(),
                user.getTokenVersion(),
                authSecret,
                ttlSeconds
        );
    }

    public UserAccount requireAuth(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        if (header == null || !header.startsWith("Bearer ")) {
            throw ApiException.unauthorized("MISSING_TOKEN", "Authorization Bearer token is required");
        }
        String token = header.substring(7).trim();
        TokenPayload payload = JwtTokenUtil.verifyToken(token, authSecret)
                .orElseThrow(() -> ApiException.unauthorized("INVALID_TOKEN", "Invalid or expired token"));

        UserAccount user = userAccountRepository.findById(payload.userId())
                .orElseThrow(() -> ApiException.unauthorized("USER_NOT_FOUND", "Account no longer exists"));

        if (user.getTokenVersion() != payload.tokenVersion()) {
            throw ApiException.unauthorized("TOKEN_REVOKED", "Session has been revoked, please sign in again");
        }
        if (user.getStatus() != AccountStatus.ACTIVE) {
            throw ApiException.unauthorized("ACCOUNT_SUSPENDED", "Account is suspended");
        }

        if (user.getRole() != Role.SYSTEM_ADMIN) {
            if (user.getSchoolId() == null || !Objects.equals(user.getSchoolId(), payload.schoolId())) {
                throw ApiException.forbidden("INVALID_TENANT", "Invalid school tenant context");
            }
            School school = schoolRepository.findById(user.getSchoolId())
                    .orElseThrow(() -> ApiException.forbidden("SCHOOL_NOT_FOUND", "Associated school not found"));
            if (school.getStatus() != SchoolStatus.ACTIVE) {
                throw ApiException.forbidden("SCHOOL_SUSPENDED", "Your school is currently suspended");
            }
        }

        return user;
    }

    public UserAccount requireRole(HttpServletRequest request, Role... allowedRoles) {
        UserAccount actor = requireAuth(request);
        boolean matched = Arrays.stream(allowedRoles).anyMatch(r -> r == actor.getRole());
        if (!matched) {
            throw ApiException.forbidden("FORBIDDEN_ROLE", "You do not have permission for this resource");
        }
        return actor;
    }

    public School requireActorSchool(UserAccount actor) {
        if (actor.getSchoolId() == null) {
            throw ApiException.forbidden("MISSING_SCHOOL_CONTEXT", "School context is required");
        }
        School school = schoolRepository.findById(actor.getSchoolId())
                .orElseThrow(() -> ApiException.notFound("SCHOOL_NOT_FOUND", "School not found"));
        if (school.getStatus() != SchoolStatus.ACTIVE) {
            throw ApiException.forbidden("SCHOOL_SUSPENDED", "School is suspended");
        }
        return school;
    }

    public static String generateTempPassword(int length) {
        StringBuilder sb = new StringBuilder(length);
        for (int i = 0; i < length; i++) {
            sb.append(PASSWORD_CHARS.charAt(SECURE_RANDOM.nextInt(PASSWORD_CHARS.length())));
        }
        return sb.toString();
    }

    public static String normalizeNullable(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public static String normalizeLowerNullable(String value) {
        String normalized = normalizeNullable(value);
        return normalized == null ? null : normalized.toLowerCase(java.util.Locale.ROOT);
    }
}
