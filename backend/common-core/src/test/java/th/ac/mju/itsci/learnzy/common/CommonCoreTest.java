package th.ac.mju.itsci.learnzy.common;

import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class CommonCoreTest {

    private static final String TEST_SECRET = "learnzy-v2-unit-test-secret-key-2026-strong";
    private static final String TEST_GATEWAY_SECRET = "learnzy-v2-unit-test-gateway-secret-2026";

    @Test
    void passwordHashAndVerifyShouldWorkWithRandomSalts() {
        String hash1 = PasswordUtil.hashPassword("Secret@1234");
        String hash2 = PasswordUtil.hashPassword("Secret@1234");

        assertNotEquals(hash1, hash2);
        assertTrue(PasswordUtil.verifyPassword("Secret@1234", hash1));
        assertTrue(PasswordUtil.verifyPassword("Secret@1234", hash2));
        assertFalse(PasswordUtil.verifyPassword("WrongPass", hash1));
        assertFalse(PasswordUtil.verifyPassword("Secret@1234", "malformed-hash"));
        assertFalse(PasswordUtil.verifyPassword(null, hash1));
    }

    @Test
    void jwtIssueAndVerifyValidTokenAndNullableSchoolId() {
        String studentToken = JwtTokenUtil.issueToken(
                42L, 7L, "mju01.69001", Role.STUDENT, 3, TEST_SECRET, 3600
        );
        Optional<TokenPayload> parsedStudent = JwtTokenUtil.verifyToken(studentToken, TEST_SECRET);
        assertTrue(parsedStudent.isPresent());
        assertEquals(42L, parsedStudent.get().userId());
        assertEquals(7L, parsedStudent.get().schoolId());
        assertEquals("mju01.69001", parsedStudent.get().username());
        assertEquals(Role.STUDENT, parsedStudent.get().role());
        assertEquals(3, parsedStudent.get().tokenVersion());

        String sysAdminToken = JwtTokenUtil.issueToken(
                1L, null, "sysadmin", Role.SYSTEM_ADMIN, 1, TEST_SECRET, 3600
        );
        Optional<TokenPayload> parsedAdmin = JwtTokenUtil.verifyToken(sysAdminToken, TEST_SECRET);
        assertTrue(parsedAdmin.isPresent());
        assertNull(parsedAdmin.get().schoolId());
        assertEquals(Role.SYSTEM_ADMIN, parsedAdmin.get().role());
    }

    @Test
    void jwtShouldRejectExpiredAndTamperedTokens() {
        String expired = JwtTokenUtil.issueToken(
                5L, 2L, "teacher1", Role.TEACHER, 1, TEST_SECRET, -10
        );
        assertTrue(JwtTokenUtil.verifyToken(expired, TEST_SECRET).isEmpty());

        String valid = JwtTokenUtil.issueToken(
                5L, 2L, "teacher1", Role.TEACHER, 1, TEST_SECRET, 3600
        );
        assertTrue(JwtTokenUtil.verifyToken(valid, "wrong-secret").isEmpty());

        // Tamper payload to escalate role to SYSTEM_ADMIN while keeping original signature
        String[] parts = valid.split("\\.");
        String tamperedPayload = Base64.getUrlEncoder().withoutPadding().encodeToString(
                "{\"userId\":5,\"schoolId\":null,\"username\":\"teacher1\",\"role\":\"SYSTEM_ADMIN\",\"tokenVersion\":1,\"exp\":4102444800}"
                        .getBytes(StandardCharsets.UTF_8)
        );
        String tampered = parts[0] + "." + tamperedPayload + "." + parts[2];
        assertTrue(JwtTokenUtil.verifyToken(tampered, TEST_SECRET).isEmpty());
    }

    @Test
    void apiErrorAndEventEnvelopeFactoriesShouldPopulateMetadata() {
        ApiError error = ApiError.of(401, "UNAUTHORIZED", "Invalid token");
        assertEquals(401, error.status());
        assertEquals("UNAUTHORIZED", error.code());
        assertEquals("Invalid token", error.message());
        assertNotNull(error.timestamp());
        assertFalse(error.timestamp().isBlank());

        EventEnvelope event = EventEnvelope.of("SCHOOL_CREATED", 10L, "{\"schoolCode\":\"MJU01\"}");
        assertNotNull(event.eventId());
        assertEquals("SCHOOL_CREATED", event.eventType());
        assertEquals(10L, event.schoolId());
        assertEquals("{\"schoolCode\":\"MJU01\"}", event.payloadJson());
        assertNotNull(event.occurredAt());
    }

    @Test
    void trustedAuthResolverShouldTrustVerifiedGatewayHeaders() {
        HttpServletRequest req = mockRequest(Map.of(
                TenantHeaders.X_GATEWAY_SECRET, TEST_GATEWAY_SECRET,
                TenantHeaders.X_USER_ID, "105",
                TenantHeaders.X_SCHOOL_ID, "9",
                TenantHeaders.X_USER_ROLE, "TEACHER",
                TenantHeaders.X_USERNAME, "teacher@mju01.ac.th",
                TenantHeaders.X_TOKEN_VERSION, "4"
        ));

        assertTrue(TrustedAuthResolver.hasValidGatewaySecret(req, TEST_GATEWAY_SECRET));
        assertFalse(TrustedAuthResolver.hasValidGatewaySecret(req, "wrong-secret"));

        Optional<TrustedActor> resolved = TrustedAuthResolver.resolve(req, TEST_SECRET, TEST_GATEWAY_SECRET);
        assertTrue(resolved.isPresent());
        TrustedActor actor = resolved.get();
        assertEquals(105L, actor.userId());
        assertEquals(9L, actor.schoolId());
        assertEquals(Role.TEACHER, actor.role());
        assertEquals("teacher@mju01.ac.th", actor.username());
        assertEquals(4, actor.tokenVersion());
        assertTrue(actor.hasRole(Role.TEACHER, Role.SCHOOL_ADMIN));
        assertFalse(actor.hasRole(Role.STUDENT, Role.SYSTEM_ADMIN));
    }

    @Test
    void trustedAuthResolverShouldNeverTrustSpoofedHeadersWithoutValidGatewaySecret() {
        HttpServletRequest spoofedNoSecret = mockRequest(Map.of(
                TenantHeaders.X_USER_ID, "1",
                TenantHeaders.X_USER_ROLE, "SYSTEM_ADMIN",
                TenantHeaders.X_USERNAME, "spoofed"
        ));
        assertFalse(TrustedAuthResolver.hasValidGatewaySecret(spoofedNoSecret, TEST_GATEWAY_SECRET));
        assertTrue(TrustedAuthResolver.resolve(spoofedNoSecret, TEST_SECRET, TEST_GATEWAY_SECRET).isEmpty());

        HttpServletRequest spoofedWrongSecret = mockRequest(Map.of(
                TenantHeaders.X_GATEWAY_SECRET, "invalid-gateway-secret",
                TenantHeaders.X_USER_ID, "1",
                TenantHeaders.X_USER_ROLE, "SYSTEM_ADMIN"
        ));
        assertFalse(TrustedAuthResolver.hasValidGatewaySecret(spoofedWrongSecret, TEST_GATEWAY_SECRET));
        assertTrue(TrustedAuthResolver.resolve(spoofedWrongSecret, TEST_SECRET, TEST_GATEWAY_SECRET).isEmpty());

        // When spoofed headers exist with wrong gateway secret AND a real Bearer token is present,
        // Priority 2 must resolve strictly from the verified JWT (never from spoofed headers).
        String studentJwt = JwtTokenUtil.issueToken(
                88L, 12L, "mju01.69088", Role.STUDENT, 2, TEST_SECRET, 3600
        );
        HttpServletRequest spoofedWithRealJwt = mockRequest(Map.of(
                TenantHeaders.X_GATEWAY_SECRET, "wrong-secret",
                TenantHeaders.X_USER_ID, "1",
                TenantHeaders.X_SCHOOL_ID, "999",
                TenantHeaders.X_USER_ROLE, "SYSTEM_ADMIN",
                "Authorization", "Bearer " + studentJwt
        ));
        Optional<TrustedActor> resolved = TrustedAuthResolver.resolve(spoofedWithRealJwt, TEST_SECRET, TEST_GATEWAY_SECRET);
        assertTrue(resolved.isPresent());
        assertEquals(88L, resolved.get().userId());
        assertEquals(12L, resolved.get().schoolId());
        assertEquals(Role.STUDENT, resolved.get().role());
        assertEquals("mju01.69088", resolved.get().username());
        assertEquals(2, resolved.get().tokenVersion());
    }

    @Test
    void trustedAuthResolverShouldFallbackToBearerJwtForDirectCalls() {
        String token = JwtTokenUtil.issueToken(
                20L, null, "sysadmin", Role.SYSTEM_ADMIN, 1, TEST_SECRET, 3600
        );
        HttpServletRequest req = mockRequest(Map.of("Authorization", "Bearer " + token));

        Optional<TrustedActor> resolved = TrustedAuthResolver.resolve(req, TEST_SECRET, TEST_GATEWAY_SECRET);
        assertTrue(resolved.isPresent());
        assertEquals(20L, resolved.get().userId());
        assertNull(resolved.get().schoolId());
        assertEquals(Role.SYSTEM_ADMIN, resolved.get().role());
        assertEquals("sysadmin", resolved.get().username());
        assertTrue(resolved.get().hasRole(Role.SYSTEM_ADMIN));
    }

    @Test
    void mathTextSanitizerShouldConvertLatexToUnicodeAndPreserveCodeBlocks() {
        String input = "กฎของนิวตัน $\\sum F = ma$ และแรงเสียดทาน $\\mu_s N$, $\\mu_k N$ "
                + "พร้อม $\\frac{\\sqrt{x^2 + y^3}}{2} \\times \\theta$ "
                + "และโค้ด `let x_1 = $a^2 + b^2$;`\n"
                + "```python\nvalue_s = \"\\\\frac{1}{2} $x^2$\"\n```";

        String sanitized = MathTextSanitizer.sanitize(input);

        assertTrue(sanitized.contains("ΣF = ma"), sanitized);
        assertTrue(sanitized.contains("μₛ N"), sanitized);
        assertTrue(sanitized.contains("μₖ N"), sanitized);
        assertTrue(sanitized.contains("(√(x² + y³))/2 × θ"), sanitized);
        assertTrue(sanitized.contains("`let x_1 = $a^2 + b^2$;`"), sanitized);
        assertTrue(sanitized.contains("```python\nvalue_s = \"\\\\frac{1}{2} $x^2$\"\n```"), sanitized);
        assertEquals("", MathTextSanitizer.sanitize(null));
    }

    private static HttpServletRequest mockRequest(Map<String, String> headers) {
        Map<String, String> lowerHeaders = new HashMap<>();
        headers.forEach((k, v) -> lowerHeaders.put(k.toLowerCase(Locale.ROOT), v));
        return (HttpServletRequest) Proxy.newProxyInstance(
                HttpServletRequest.class.getClassLoader(),
                new Class<?>[]{HttpServletRequest.class},
                (proxy, method, args) -> {
                    if ("getHeader".equals(method.getName()) && args != null && args.length == 1 && args[0] instanceof String name) {
                        return lowerHeaders.get(name.toLowerCase(Locale.ROOT));
                    }
                    return null;
                }
        );
    }
}
