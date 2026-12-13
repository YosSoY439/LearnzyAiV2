package th.ac.mju.itsci.learnzy.gateway;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import th.ac.mju.itsci.learnzy.common.JwtTokenUtil;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TenantHeaders;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class ApiGatewayTests {

    private static final String TEST_AUTH_SECRET = "learnzy-v2-gateway-test-auth-secret-2026";
    private static final String TEST_GATEWAY_SECRET = "learnzy-v2-gateway-test-internal-secret";

    private static HttpServer mockIdentityServer;
    private static int mockIdentityPort;
    private static HttpServer mockTutorServer;
    private static int mockTutorPort;
    private static final Map<String, String> lastCapturedHeaders = new ConcurrentHashMap<>();

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private QuotaRateLimitService rateLimitService;

    @BeforeAll
    static void startMockDownstream() throws IOException {
        mockIdentityServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockIdentityPort = mockIdentityServer.getAddress().getPort();
        mockIdentityServer.createContext("/actuator/health", exchange -> {
            byte[] response = "{\"status\":\"UP\"}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(response);
            }
        });
        mockIdentityServer.createContext("/api/school/export-csv", exchange -> {
            byte[] csvBody = "\uFEFFstudentCode,score\n69001,95\n".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "text/csv; charset=utf-8");
            exchange.getResponseHeaders().add("Content-Disposition", "attachment; filename=\"grades-classroom-1.csv\"");
            exchange.getResponseHeaders().add("Cache-Control", "no-store");
            exchange.sendResponseHeaders(200, csvBody.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(csvBody);
            }
        });
        mockIdentityServer.createContext("/api/", exchange -> {
            lastCapturedHeaders.clear();
            exchange.getRequestHeaders().forEach((key, values) -> {
                if (values != null && !values.isEmpty()) {
                    lastCapturedHeaders.put(key.toLowerCase(), values.get(0));
                }
            });
            byte[] response = "{\"ok\":true}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(response);
            }
        });
        mockIdentityServer.start();

        mockTutorServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockTutorPort = mockTutorServer.getAddress().getPort();
        mockTutorServer.createContext("/api/tutor/chat/stream", exchange -> {
            lastCapturedHeaders.clear();
            exchange.getRequestHeaders().forEach((key, values) -> {
                if (values != null && !values.isEmpty()) {
                    lastCapturedHeaders.put(key.toLowerCase(), values.get(0));
                }
            });
            exchange.getResponseHeaders().add("Content-Type", "text/event-stream; charset=UTF-8");
            exchange.sendResponseHeaders(200, 0);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write("event: meta\ndata: {\"conversationId\":42}\n\n".getBytes(StandardCharsets.UTF_8));
                os.flush();
                os.write("event: chunk\ndata: {\"text\":\"สวัสดี LearnZy\"}\n\n".getBytes(StandardCharsets.UTF_8));
                os.flush();
                os.write("event: done\ndata: {\"finishReason\":\"stop\"}\n\n".getBytes(StandardCharsets.UTF_8));
                os.flush();
            }
        });
        mockTutorServer.start();
    }

    @AfterAll
    static void stopMockDownstream() {
        if (mockIdentityServer != null) {
            mockIdentityServer.stop(0);
        }
        if (mockTutorServer != null) {
            mockTutorServer.stop(0);
        }
    }

    @DynamicPropertySource
    static void overrideProperties(DynamicPropertyRegistry registry) {
        registry.add("learnzy.auth.secret", () -> TEST_AUTH_SECRET);
        registry.add("learnzy.gateway.secret", () -> TEST_GATEWAY_SECRET);
        registry.add("learnzy.routes.identity", () -> "http://127.0.0.1:" + mockIdentityPort);
        registry.add("learnzy.routes.learning", () -> "http://127.0.0.1:1"); // unreachable port for 503 test
        registry.add("learnzy.routes.tutor", () -> "http://127.0.0.1:" + mockTutorPort);
        registry.add("learnzy.redis.upstash-url", () -> "");
        registry.add("learnzy.redis.upstash-token", () -> "");
        registry.add("learnzy.ratelimit.api-rpm", () -> "3");
        registry.add("learnzy.ratelimit.login-rpm", () -> "2");
        registry.add("learnzy.proxy.connect-timeout-ms", () -> "500");
        registry.add("learnzy.proxy.request-timeout-ms", () -> "1500");
    }

    @BeforeEach
    void resetCounters() {
        rateLimitService.clearLocalCounters();
        lastCapturedHeaders.clear();
    }

    @Test
    void healthEndpointShouldBePublicAndReportInMemoryRedisMode() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("UP")))
                .andExpect(jsonPath("$.service", is("api-gateway")))
                .andExpect(jsonPath("$.redisMode", is("in-memory")));
    }

    @Test
    void healthServicesEndpointShouldBePublicAndAggregateDownstreamHealth() throws Exception {
        mockMvc.perform(get("/api/health/services"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("DEGRADED")))
                .andExpect(jsonPath("$.gateway", is("UP")))
                .andExpect(jsonPath("$.redisMode", is("in-memory")))
                .andExpect(jsonPath("$.services.identity", is("UP")))
                .andExpect(jsonPath("$.services.learning", is("DOWN")))
                .andExpect(jsonPath("$.services.tutor", is("DOWN")));
    }

    @Test
    void internalEndpointsShouldAlwaysBeBlockedWith403ViaGateway() throws Exception {
        String sysAdminToken = JwtTokenUtil.issueToken(
                1L, null, "sysadmin", Role.SYSTEM_ADMIN, 1, TEST_AUTH_SECRET, 3600
        );

        mockMvc.perform(get("/api/learning/internal/classrooms/1/context")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .header(TenantHeaders.X_GATEWAY_SECRET, TEST_GATEWAY_SECRET))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)))
                .andExpect(jsonPath("$.code", is("FORBIDDEN")))
                .andExpect(jsonPath("$.message", is("Internal endpoints are not accessible via gateway")));

        mockMvc.perform(post("/api/tutor/internal/draft-feedback"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)))
                .andExpect(jsonPath("$.code", is("FORBIDDEN")));
    }

    @Test
    void proxyShouldForwardContentDispositionCacheControlAndBinaryBodyIntact() throws Exception {
        String token = JwtTokenUtil.issueToken(
                15L, 2L, "teacher@mju01.ac.th", Role.TEACHER, 1, TEST_AUTH_SECRET, 3600
        );
        byte[] expectedBytes = "\uFEFFstudentCode,score\n69001,95\n".getBytes(StandardCharsets.UTF_8);

        mockMvc.perform(get("/api/school/export-csv")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "text/csv; charset=utf-8"))
                .andExpect(header().string("Content-Disposition", "attachment; filename=\"grades-classroom-1.csv\""))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(content().bytes(expectedBytes));
    }

    @Test
    void protectedEndpointShouldRejectMissingAndTamperedTokensWith401() throws Exception {
        mockMvc.perform(get("/api/school/info"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)))
                .andExpect(jsonPath("$.code", is("UNAUTHORIZED")));

        String validToken = JwtTokenUtil.issueToken(
                11L, 3L, "teacher@mju01.ac.th", Role.TEACHER, 1, TEST_AUTH_SECRET, 3600
        );
        String tampered = validToken.substring(0, validToken.length() - 4) + "AAAA";

        mockMvc.perform(get("/api/school/info")
                        .header("Authorization", "Bearer " + tampered))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code", is("UNAUTHORIZED")));
    }

    @Test
    void spoofedTenantHeadersShouldBeStrippedAndReplacedFromVerifiedJwt() throws Exception {
        String token = JwtTokenUtil.issueToken(
                99L, 12L, "mju01.69001", Role.STUDENT, 4, TEST_AUTH_SECRET, 3600
        );

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + token)
                        .header(TenantHeaders.X_SCHOOL_ID, "99999")
                        .header(TenantHeaders.X_USER_ROLE, "SYSTEM_ADMIN")
                        .header(TenantHeaders.X_USER_ID, "1")
                        .header(TenantHeaders.X_GATEWAY_SECRET, "fake-secret"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok", is(true)));

        assertEquals("99", lastCapturedHeaders.get(TenantHeaders.X_USER_ID.toLowerCase()));
        assertEquals("12", lastCapturedHeaders.get(TenantHeaders.X_SCHOOL_ID.toLowerCase()));
        assertEquals("STUDENT", lastCapturedHeaders.get(TenantHeaders.X_USER_ROLE.toLowerCase()));
        assertEquals("mju01.69001", lastCapturedHeaders.get(TenantHeaders.X_USERNAME.toLowerCase()));
        assertEquals("4", lastCapturedHeaders.get(TenantHeaders.X_TOKEN_VERSION.toLowerCase()));
        assertEquals(TEST_GATEWAY_SECRET, lastCapturedHeaders.get(TenantHeaders.X_GATEWAY_SECRET.toLowerCase()));

        // SYSTEM_ADMIN has null schoolId -> spoofed X-School-Id must be stripped completely
        String sysAdminToken = JwtTokenUtil.issueToken(
                1L, null, "sysadmin", Role.SYSTEM_ADMIN, 1, TEST_AUTH_SECRET, 3600
        );
        mockMvc.perform(get("/api/system-admin/stats")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .header(TenantHeaders.X_SCHOOL_ID, "777"))
                .andExpect(status().isOk());

        assertNull(lastCapturedHeaders.get(TenantHeaders.X_SCHOOL_ID.toLowerCase()));
        assertEquals("SYSTEM_ADMIN", lastCapturedHeaders.get(TenantHeaders.X_USER_ROLE.toLowerCase()));
    }

    @Test
    void shouldReturn429WhenApiRateLimitExceeded() throws Exception {
        String token = JwtTokenUtil.issueToken(
                55L, 4L, "admin@school4.ac.th", Role.SCHOOL_ADMIN, 1, TEST_AUTH_SECRET, 3600
        );

        for (int i = 0; i < 3; i++) {
            mockMvc.perform(get("/api/school/stats")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(get("/api/school/stats")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.status", is(429)))
                .andExpect(jsonPath("$.code", is("RATE_LIMIT_EXCEEDED")));
    }

    @Test
    void shouldReturn503GracefulDegradedModeWhenDownstreamUnreachable() throws Exception {
        String token = JwtTokenUtil.issueToken(
                77L, 4L, "mju01.69077", Role.STUDENT, 1, TEST_AUTH_SECRET, 3600
        );

        mockMvc.perform(get("/api/learning/courses")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.status", is(503)))
                .andExpect(jsonPath("$.code", is("SERVICE_UNAVAILABLE")));
    }

    @Test
    void proxyShouldForceIdentityAcceptEncodingAndStripCloudflareLoopHeaders() throws Exception {
        String token = JwtTokenUtil.issueToken(
                21L, 5L, "student@mju01.ac.th", Role.STUDENT, 1, TEST_AUTH_SECRET, 3600
        );

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + token)
                        .header("Accept-Encoding", "gzip, deflate, br")
                        .header("cdn-loop", "cloudflare; loops=1")
                        .header("cf-ray", "1234567890abcdef"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok", is(true)));

        assertEquals("identity", lastCapturedHeaders.get("accept-encoding"));
        assertNull(lastCapturedHeaders.get("cdn-loop"));
        assertNull(lastCapturedHeaders.get("cf-ray"));
    }

    @Test
    void proxyShouldStreamSseFramesWithFlushHeaders() throws Exception {
        String token = JwtTokenUtil.issueToken(
                22L, 5L, "student@mju01.ac.th", Role.STUDENT, 1, TEST_AUTH_SECRET, 3600
        );

        MvcResult asyncResult = mockMvc.perform(post("/api/tutor/chat/stream")
                        .header("Authorization", "Bearer " + token)
                        .header("Accept-Encoding", "gzip, br")
                        .header("cdn-loop", "cloudflare; loops=1")
                        .header("cf-ray", "stream-cf-ray-001")
                        .contentType("application/json")
                        .content("{\"message\":\"อธิบายกฎของนิวตัน\"}"))
                .andExpect(request().asyncStarted())
                .andReturn();

        MvcResult completed = mockMvc.perform(asyncDispatch(asyncResult))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", startsWith("text/event-stream")))
                .andExpect(header().string("X-Accel-Buffering", "no"))
                .andExpect(header().string("Cache-Control", containsString("no-cache")))
                .andReturn();

        String body = completed.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertTrue(body.contains("event: meta\ndata: {\"conversationId\":42}\n\n"));
        assertTrue(body.contains("event: chunk\ndata: {\"text\":\"สวัสดี LearnZy\"}\n\n"));
        assertTrue(body.contains("event: done\ndata: {\"finishReason\":\"stop\"}\n\n"));
        assertEquals("identity", lastCapturedHeaders.get("accept-encoding"));
        assertNull(lastCapturedHeaders.get("cdn-loop"));
        assertNull(lastCapturedHeaders.get("cf-ray"));
    }
}
