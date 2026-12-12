package th.ac.mju.itsci.learnzy.gateway;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import th.ac.mju.itsci.learnzy.common.ApiError;
import th.ac.mju.itsci.learnzy.common.JwtTokenUtil;
import th.ac.mju.itsci.learnzy.common.TenantHeaders;
import th.ac.mju.itsci.learnzy.common.TokenPayload;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class GatewaySecurityFilter extends OncePerRequestFilter {

    private static final Set<String> TRUSTED_HEADER_NAMES = Set.of(
            TenantHeaders.X_USER_ID.toLowerCase(Locale.ROOT),
            TenantHeaders.X_SCHOOL_ID.toLowerCase(Locale.ROOT),
            TenantHeaders.X_USER_ROLE.toLowerCase(Locale.ROOT),
            TenantHeaders.X_USERNAME.toLowerCase(Locale.ROOT),
            TenantHeaders.X_TOKEN_VERSION.toLowerCase(Locale.ROOT),
            TenantHeaders.X_GATEWAY_SECRET.toLowerCase(Locale.ROOT)
    );

    private final QuotaRateLimitService rateLimitService;
    private final ObjectMapper objectMapper;
    private final String authSecret;
    private final String gatewaySecret;
    private final int loginRpm;
    private final int apiRpm;

    public GatewaySecurityFilter(
            QuotaRateLimitService rateLimitService,
            ObjectMapper objectMapper,
            @Value("${learnzy.auth.secret}") String authSecret,
            @Value("${learnzy.gateway.secret}") String gatewaySecret,
            @Value("${learnzy.ratelimit.login-rpm:20}") int loginRpm,
            @Value("${learnzy.ratelimit.api-rpm:120}") int apiRpm
    ) {
        this.rateLimitService = rateLimitService;
        this.objectMapper = objectMapper;
        this.authSecret = authSecret;
        this.gatewaySecret = gatewaySecret;
        this.loginRpm = loginRpm;
        this.apiRpm = apiRpm;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String method = request.getMethod();
        String path = request.getRequestURI();

        if ("OPTIONS".equalsIgnoreCase(method)
                || "/actuator/health".equals(path)
                || ("GET".equalsIgnoreCase(method) && ("/api/health".equals(path) || "/api/health/services".equals(path)))
                || !path.startsWith("/api/")) {
            filterChain.doFilter(request, response);
            return;
        }

        // Block any external access to internal service-to-service endpoints
        if (path.contains("/internal/") || path.endsWith("/internal")) {
            writeError(response, 403, "FORBIDDEN", "Internal endpoints are not accessible via gateway");
            return;
        }

        // Public login endpoint: strip spoofed tenant headers and apply login rate limit
        if ("POST".equalsIgnoreCase(method) && "/api/auth/login".equals(path)) {
            if (!rateLimitService.allowRequest("login", resolveClientIp(request), loginRpm)) {
                writeError(response, 429, "RATE_LIMIT_EXCEEDED", "Too many login attempts. Please try again shortly.");
                return;
            }
            Map<String, String> injected = new LinkedHashMap<>();
            injected.put(TenantHeaders.X_GATEWAY_SECRET, gatewaySecret);
            filterChain.doFilter(new TrustedHeaderRequestWrapper(request, injected), response);
            return;
        }

        String token = extractBearerToken(request.getHeader("Authorization"));
        Optional<TokenPayload> verified = JwtTokenUtil.verifyToken(token, authSecret);
        if (verified.isEmpty()) {
            writeError(response, 401, "UNAUTHORIZED", "Missing or invalid authentication token");
            return;
        }

        TokenPayload payload = verified.get();
        String rateLimitSubject = "user:" + payload.userId();
        if (!rateLimitService.allowRequest("api", rateLimitSubject, apiRpm)) {
            writeError(response, 429, "RATE_LIMIT_EXCEEDED", "Rate limit exceeded. Please slow down.");
            return;
        }

        Map<String, String> trustedHeaders = new LinkedHashMap<>();
        trustedHeaders.put(TenantHeaders.X_USER_ID, String.valueOf(payload.userId()));
        if (payload.schoolId() != null) {
            trustedHeaders.put(TenantHeaders.X_SCHOOL_ID, String.valueOf(payload.schoolId()));
        }
        trustedHeaders.put(TenantHeaders.X_USER_ROLE, payload.role().name());
        trustedHeaders.put(TenantHeaders.X_USERNAME, payload.username());
        trustedHeaders.put(TenantHeaders.X_TOKEN_VERSION, String.valueOf(payload.tokenVersion()));
        trustedHeaders.put(TenantHeaders.X_GATEWAY_SECRET, gatewaySecret);

        filterChain.doFilter(new TrustedHeaderRequestWrapper(request, trustedHeaders), response);
    }

    private String extractBearerToken(String authorization) {
        if (authorization == null || !authorization.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return null;
        }
        String token = authorization.substring(7).trim();
        return token.isEmpty() ? null : token;
    }

    private String resolveClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        String remote = request.getRemoteAddr();
        return (remote == null || remote.isBlank()) ? "unknown" : remote;
    }

    private void writeError(HttpServletResponse response, int status, String code, String message) throws IOException {
        response.setStatus(status);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write(objectMapper.writeValueAsString(ApiError.of(status, code, message)));
    }

    /** Strips any client-supplied trusted tenant headers and replaces them with gateway-verified values. */
    static final class TrustedHeaderRequestWrapper extends HttpServletRequestWrapper {

        private final Map<String, String> injectedByLowerName = new LinkedHashMap<>();
        private final Map<String, String> injectedOriginalNames = new LinkedHashMap<>();

        TrustedHeaderRequestWrapper(HttpServletRequest request, Map<String, String> injectedHeaders) {
            super(request);
            injectedHeaders.forEach((name, value) -> {
                if (value != null) {
                    String lower = name.toLowerCase(Locale.ROOT);
                    injectedByLowerName.put(lower, value);
                    injectedOriginalNames.put(lower, name);
                }
            });
        }

        @Override
        public String getHeader(String name) {
            if (name == null) {
                return null;
            }
            String lower = name.toLowerCase(Locale.ROOT);
            if (TRUSTED_HEADER_NAMES.contains(lower)) {
                return injectedByLowerName.get(lower);
            }
            return super.getHeader(name);
        }

        @Override
        public Enumeration<String> getHeaders(String name) {
            if (name == null) {
                return Collections.emptyEnumeration();
            }
            String lower = name.toLowerCase(Locale.ROOT);
            if (TRUSTED_HEADER_NAMES.contains(lower)) {
                String value = injectedByLowerName.get(lower);
                return value == null ? Collections.emptyEnumeration() : Collections.enumeration(Collections.singletonList(value));
            }
            return super.getHeaders(name);
        }

        @Override
        public Enumeration<String> getHeaderNames() {
            Set<String> names = new LinkedHashSet<>();
            Enumeration<String> parentNames = super.getHeaderNames();
            if (parentNames != null) {
                while (parentNames.hasMoreElements()) {
                    String n = parentNames.nextElement();
                    if (!TRUSTED_HEADER_NAMES.contains(n.toLowerCase(Locale.ROOT))) {
                        names.add(n);
                    }
                }
            }
            names.addAll(injectedOriginalNames.values());
            return Collections.enumeration(names);
        }
    }
}
