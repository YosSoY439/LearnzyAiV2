package th.ac.mju.itsci.learnzy.gateway;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import th.ac.mju.itsci.learnzy.common.JwtTokenUtil;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TenantHeaders;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ApiGatewayMultipartProxyTests {

    private static final String TEST_AUTH_SECRET = "learnzy-v2-gateway-multipart-auth-secret-2026";
    private static final String TEST_GATEWAY_SECRET = "learnzy-v2-gateway-multipart-internal-secret";

    private static HttpServer mockLearningServer;
    private static int mockLearningPort;
    private static final AtomicReference<byte[]> capturedBody = new AtomicReference<>();
    private static final AtomicReference<String> capturedContentType = new AtomicReference<>();
    private static final AtomicReference<String> capturedGatewaySecret = new AtomicReference<>();

    @LocalServerPort
    private int gatewayPort;

    @BeforeAll
    static void startMockLearning() throws IOException {
        mockLearningServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockLearningPort = mockLearningServer.getAddress().getPort();
        mockLearningServer.createContext("/api/learning/", exchange -> {
            capturedBody.set(exchange.getRequestBody().readAllBytes());
            capturedContentType.set(exchange.getRequestHeaders().getFirst("Content-Type"));
            capturedGatewaySecret.set(exchange.getRequestHeaders().getFirst(TenantHeaders.X_GATEWAY_SECRET));
            byte[] response = "{\"uploaded\":true}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(201, response.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(response);
            }
        });
        mockLearningServer.start();
    }

    @AfterAll
    static void stopMockLearning() {
        if (mockLearningServer != null) {
            mockLearningServer.stop(0);
        }
    }

    @DynamicPropertySource
    static void overrideProperties(DynamicPropertyRegistry registry) {
        registry.add("learnzy.auth.secret", () -> TEST_AUTH_SECRET);
        registry.add("learnzy.gateway.secret", () -> TEST_GATEWAY_SECRET);
        registry.add("learnzy.routes.learning", () -> "http://127.0.0.1:" + mockLearningPort);
        registry.add("learnzy.redis.upstash-url", () -> "");
        registry.add("learnzy.redis.upstash-token", () -> "");
    }

    @Test
    void rawMultipartFormDataShouldStreamThroughRealTomcatToDownstreamIntact() throws Exception {
        String teacherToken = JwtTokenUtil.issueToken(
                22L, 5L, "teacher@mju01.ac.th", Role.TEACHER, 1, TEST_AUTH_SECRET, 3600
        );
        String boundary = "----LearnZyMultipartBoundary2026";
        String multipartPayload = "--" + boundary + "\r\n"
                + "Content-Disposition: form-data; name=\"title\"\r\n\r\n"
                + "บทที่ 1 แรงและการเคลื่อนที่\r\n"
                + "--" + boundary + "\r\n"
                + "Content-Disposition: form-data; name=\"file\"; filename=\"lesson1.txt\"\r\n"
                + "Content-Type: text/plain; charset=utf-8\r\n\r\n"
                + "กฎของนิวตันข้อที่ 2: ΣF = ma\r\n"
                + "--" + boundary + "--\r\n";
        byte[] payloadBytes = multipartPayload.getBytes(StandardCharsets.UTF_8);
        String contentType = "multipart/form-data; boundary=" + boundary;

        HttpClient client = HttpClient.newHttpClient();
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("http://127.0.0.1:" + gatewayPort + "/api/learning/classrooms/1/materials"))
                .header("Authorization", "Bearer " + teacherToken)
                .header("Content-Type", contentType)
                .POST(HttpRequest.BodyPublishers.ofByteArray(payloadBytes))
                .build();

        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());

        assertEquals(201, response.statusCode());
        assertEquals("{\"uploaded\":true}", response.body());
        assertEquals(contentType, capturedContentType.get());
        assertEquals(TEST_GATEWAY_SECRET, capturedGatewaySecret.get());
        assertArrayEquals(payloadBytes, capturedBody.get(), "Raw multipart body must not be drained by gateway Tomcat");
    }
}
