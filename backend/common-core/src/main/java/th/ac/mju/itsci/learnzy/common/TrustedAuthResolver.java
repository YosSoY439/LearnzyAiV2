package th.ac.mju.itsci.learnzy.common;

import jakarta.servlet.http.HttpServletRequest;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Optional;

public final class TrustedAuthResolver {

    private TrustedAuthResolver() {
    }

    public static Optional<TrustedActor> resolve(
            HttpServletRequest request,
            String authSecret,
            String gatewaySecret
    ) {
        if (request == null) {
            return Optional.empty();
        }

        // Priority 1: Trust gateway-injected TenantHeaders ONLY when X-Gateway-Secret matches in constant time
        if (hasValidGatewaySecret(request, gatewaySecret)) {
            String userIdHeader = request.getHeader(TenantHeaders.X_USER_ID);
            String roleHeader = request.getHeader(TenantHeaders.X_USER_ROLE);
            if (userIdHeader != null && !userIdHeader.isBlank()
                    && roleHeader != null && !roleHeader.isBlank()) {
                try {
                    long userId = Long.parseLong(userIdHeader.trim());
                    Role role = Role.valueOf(roleHeader.trim());

                    Long schoolId = null;
                    String schoolIdHeader = request.getHeader(TenantHeaders.X_SCHOOL_ID);
                    if (schoolIdHeader != null && !schoolIdHeader.isBlank()) {
                        schoolId = Long.parseLong(schoolIdHeader.trim());
                    }

                    String usernameHeader = request.getHeader(TenantHeaders.X_USERNAME);
                    String username = usernameHeader == null ? "" : usernameHeader.trim();

                    int tokenVersion = 1;
                    String tokenVersionHeader = request.getHeader(TenantHeaders.X_TOKEN_VERSION);
                    if (tokenVersionHeader != null && !tokenVersionHeader.isBlank()) {
                        tokenVersion = Integer.parseInt(tokenVersionHeader.trim());
                    }

                    return Optional.of(new TrustedActor(userId, schoolId, role, username, tokenVersion));
                } catch (IllegalArgumentException ex) {
                    return Optional.empty();
                }
            }
        }

        // Priority 2: Direct JWT verification (unit/MockMvc tests or direct service calls without gateway)
        String authorization = request.getHeader("Authorization");
        if (authorization == null || !authorization.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return Optional.empty();
        }
        String token = authorization.substring(7).trim();
        if (token.isEmpty()) {
            return Optional.empty();
        }
        return JwtTokenUtil.verifyToken(token, authSecret)
                .map(payload -> new TrustedActor(
                        payload.userId(),
                        payload.schoolId(),
                        payload.role(),
                        payload.username(),
                        payload.tokenVersion()
                ));
    }

    public static boolean hasValidGatewaySecret(HttpServletRequest request, String gatewaySecret) {
        if (request == null || gatewaySecret == null || gatewaySecret.isBlank()) {
            return false;
        }
        String provided = request.getHeader(TenantHeaders.X_GATEWAY_SECRET);
        if (provided == null || provided.isBlank()) {
            return false;
        }
        return MessageDigest.isEqual(
                provided.getBytes(StandardCharsets.UTF_8),
                gatewaySecret.getBytes(StandardCharsets.UTF_8)
        );
    }
}
