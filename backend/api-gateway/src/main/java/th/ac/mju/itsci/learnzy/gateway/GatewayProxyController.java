package th.ac.mju.itsci.learnzy.gateway;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import th.ac.mju.itsci.learnzy.common.ApiError;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@RestController
public class GatewayProxyController {

    private static final Duration HEALTH_CHECK_TIMEOUT = Duration.ofSeconds(8);

    private static final Set<String> HOP_BY_HOP_HEADERS = Set.of(
            "connection",
            "keep-alive",
            "proxy-authenticate",
            "proxy-authorization",
            "te",
            "trailers",
            "transfer-encoding",
            "upgrade",
            "host",
            "content-length",
            "expect",
            "accept-encoding",
            "cdn-loop",
            "cf-ray",
            "cf-connecting-ip",
            "cf-ipcountry",
            "cf-visitor",
            "cf-ew-via",
            "true-client-ip",
            "x-forwarded-host",
            "x-forwarded-proto",
            "x-forwarded-port",
            "render-proxy-ttl",
            "x-request-start"
    );

    private final QuotaRateLimitService quotaRateLimitService;
    private final ObjectMapper objectMapper;
    private final String identityServiceUrl;
    private final String learningServiceUrl;
    private final String tutorServiceUrl;
    private final Duration requestTimeout;
    private final HttpClient httpClient;
    private final HttpClient healthHttpClient;

    public GatewayProxyController(
            QuotaRateLimitService quotaRateLimitService,
            ObjectMapper objectMapper,
            @Value("${learnzy.routes.identity:http://localhost:8081}") String identityServiceUrl,
            @Value("${learnzy.routes.learning:http://localhost:8082}") String learningServiceUrl,
            @Value("${learnzy.routes.tutor:http://localhost:8083}") String tutorServiceUrl,
            @Value("${learnzy.proxy.connect-timeout-ms:3000}") long connectTimeoutMs,
            @Value("${learnzy.proxy.request-timeout-ms:60000}") long requestTimeoutMs
    ) {
        this.quotaRateLimitService = quotaRateLimitService;
        this.objectMapper = objectMapper;
        this.identityServiceUrl = trimTrailingSlash(identityServiceUrl);
        this.learningServiceUrl = trimTrailingSlash(learningServiceUrl);
        this.tutorServiceUrl = trimTrailingSlash(tutorServiceUrl);
        this.requestTimeout = Duration.ofMillis(requestTimeoutMs);
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofMillis(connectTimeoutMs))
                .build();
        this.healthHttpClient = HttpClient.newBuilder()
                .connectTimeout(HEALTH_CHECK_TIMEOUT)
                .build();
    }

    @GetMapping("/api/health")
    public Map<String, Object> health() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", "UP");
        body.put("service", "api-gateway");
        body.put("redisMode", quotaRateLimitService.getRedisMode());
        return body;
    }

    @GetMapping("/api/health/services")
    public Map<String, Object> servicesHealth() {
        String identityStatus;
        String learningStatus;
        String tutorStatus;

        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            CompletableFuture<String> identityFuture = CompletableFuture.supplyAsync(
                    () -> checkServiceHealth(identityServiceUrl), executor);
            CompletableFuture<String> learningFuture = CompletableFuture.supplyAsync(
                    () -> checkServiceHealth(learningServiceUrl), executor);
            CompletableFuture<String> tutorFuture = CompletableFuture.supplyAsync(
                    () -> checkServiceHealth(tutorServiceUrl), executor);

            identityStatus = identityFuture.join();
            learningStatus = learningFuture.join();
            tutorStatus = tutorFuture.join();
        }

        Map<String, String> services = new LinkedHashMap<>();
        services.put("identity", identityStatus);
        services.put("learning", learningStatus);
        services.put("tutor", tutorStatus);

        boolean allUp = "UP".equals(identityStatus)
                && "UP".equals(learningStatus)
                && "UP".equals(tutorStatus);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", allUp ? "UP" : "DEGRADED");
        body.put("gateway", "UP");
        body.put("redisMode", quotaRateLimitService.getRedisMode());
        body.put("services", services);
        return body;
    }

    @RequestMapping({
            "/api/tutor/chat/stream",
            "/api/tutor/*/stream"
    })
    public ResponseEntity<StreamingResponseBody> proxyStream(HttpServletRequest request) throws IOException {
        RouteTarget target = resolveRoute(request.getRequestURI());
        HttpRequest outbound = buildOutboundRequest(request, target);

        try {
            HttpResponse<InputStream> upstream = httpClient.send(outbound, HttpResponse.BodyHandlers.ofInputStream());
            if (upstream.statusCode() >= 400) {
                byte[] errorBody;
                try (InputStream errorStream = upstream.body()) {
                    errorBody = errorStream.readAllBytes();
                }
                HttpHeaders errorHeaders = new HttpHeaders();
                upstream.headers().firstValue("content-type")
                        .ifPresent(ct -> errorHeaders.set(HttpHeaders.CONTENT_TYPE, ct));
                return ResponseEntity.status(upstream.statusCode())
                        .headers(errorHeaders)
                        .body(outputStream -> {
                            outputStream.write(errorBody);
                            outputStream.flush();
                        });
            }

            InputStream upstreamStream = upstream.body();
            HttpHeaders streamHeaders = new HttpHeaders();
            streamHeaders.set(HttpHeaders.CONTENT_TYPE, "text/event-stream; charset=UTF-8");
            streamHeaders.set(HttpHeaders.CACHE_CONTROL, "no-cache");
            streamHeaders.set("X-Accel-Buffering", "no");

            StreamingResponseBody streamingBody = outputStream -> {
                try {
                    byte[] buffer = new byte[1024];
                    int read;
                    while ((read = upstreamStream.read(buffer)) != -1) {
                        outputStream.write(buffer, 0, read);
                        outputStream.flush();
                    }
                } finally {
                    upstreamStream.close();
                }
            };

            return ResponseEntity.status(upstream.statusCode())
                    .headers(streamHeaders)
                    .body(streamingBody);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            byte[] errorBytes = objectMapper.writeValueAsBytes(
                    ApiError.of(503, "SERVICE_UNAVAILABLE", "Request interrupted while contacting " + target.serviceName())
            );
            return ResponseEntity.status(503)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(outputStream -> {
                        outputStream.write(errorBytes);
                        outputStream.flush();
                    });
        } catch (IOException ex) {
            byte[] errorBytes = objectMapper.writeValueAsBytes(
                    ApiError.of(503, "SERVICE_UNAVAILABLE", "Downstream service (" + target.serviceName() + ") is currently unavailable")
            );
            return ResponseEntity.status(503)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(outputStream -> {
                        outputStream.write(errorBytes);
                        outputStream.flush();
                    });
        }
    }

    @RequestMapping({
            "/api/auth/**",
            "/api/system-admin/**",
            "/api/school/**",
            "/api/teacher/students",
            "/api/teacher/students/**",
            "/api/learning",
            "/api/learning/**",
            "/api/tutor",
            "/api/tutor/**"
    })
    public ResponseEntity<?> proxy(HttpServletRequest request) throws IOException {
        RouteTarget target = resolveRoute(request.getRequestURI());
        HttpRequest outbound = buildOutboundRequest(request, target);

        try {
            HttpResponse<byte[]> upstream = httpClient.send(outbound, HttpResponse.BodyHandlers.ofByteArray());
            HttpHeaders responseHeaders = new HttpHeaders();
            upstream.headers().firstValue("content-type")
                    .ifPresent(ct -> responseHeaders.set(HttpHeaders.CONTENT_TYPE, ct));
            upstream.headers().firstValue("content-disposition")
                    .ifPresent(cd -> responseHeaders.set(HttpHeaders.CONTENT_DISPOSITION, cd));
            upstream.headers().firstValue("cache-control")
                    .ifPresent(cc -> responseHeaders.set(HttpHeaders.CACHE_CONTROL, cc));
            return ResponseEntity.status(upstream.statusCode())
                    .headers(responseHeaders)
                    .body(upstream.body());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return ResponseEntity.status(503)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(ApiError.of(503, "SERVICE_UNAVAILABLE", "Request interrupted while contacting " + target.serviceName()));
        } catch (IOException ex) {
            // Graceful Degraded Mode: return structured 503 JSON when downstream service is offline
            return ResponseEntity.status(503)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(ApiError.of(503, "SERVICE_UNAVAILABLE", "Downstream service (" + target.serviceName() + ") is currently unavailable"));
        }
    }

    private HttpRequest buildOutboundRequest(HttpServletRequest request, RouteTarget target) throws IOException {
        String query = request.getQueryString();
        String targetUri = target.baseUrl() + request.getRequestURI() + (query != null && !query.isBlank() ? "?" + query : "");

        byte[] bodyBytes = request.getInputStream().readAllBytes();
        HttpRequest.BodyPublisher bodyPublisher = bodyBytes.length > 0
                ? HttpRequest.BodyPublishers.ofByteArray(bodyBytes)
                : HttpRequest.BodyPublishers.noBody();

        HttpRequest.Builder outbound = HttpRequest.newBuilder()
                .uri(URI.create(targetUri))
                .timeout(requestTimeout)
                .method(request.getMethod(), bodyPublisher);

        Enumeration<String> headerNames = request.getHeaderNames();
        if (headerNames != null) {
            while (headerNames.hasMoreElements()) {
                String name = headerNames.nextElement();
                if (HOP_BY_HOP_HEADERS.contains(name.toLowerCase(Locale.ROOT))) {
                    continue;
                }
                Enumeration<String> values = request.getHeaders(name);
                while (values.hasMoreElements()) {
                    outbound.header(name, values.nextElement());
                }
            }
        }
        // Prevent downstream Render/Cloudflare proxies from returning compressed bytes without Content-Encoding forwarding
        outbound.header("Accept-Encoding", "identity");
        return outbound.build();
    }

    private String checkServiceHealth(String baseUrl) {
        if (baseUrl == null || baseUrl.isBlank()) {
            return "DOWN";
        }
        try {
            HttpRequest healthReq = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + "/actuator/health"))
                    .timeout(HEALTH_CHECK_TIMEOUT)
                    .GET()
                    .build();
            HttpResponse<String> response = healthHttpClient.send(healthReq, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                String body = response.body();
                if (body != null && body.toUpperCase(Locale.ROOT).contains("\"DOWN\"")) {
                    return "DOWN";
                }
                return "UP";
            }
            return "DOWN";
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return "DOWN";
        } catch (Exception ex) {
            return "DOWN";
        }
    }

    private RouteTarget resolveRoute(String path) {
        if (path.startsWith("/api/learning")) {
            return new RouteTarget("learning-service", learningServiceUrl);
        }
        if (path.startsWith("/api/tutor")) {
            return new RouteTarget("tutor-service", tutorServiceUrl);
        }
        return new RouteTarget("identity-school-service", identityServiceUrl);
    }

    private static String trimTrailingSlash(String url) {
        return url == null ? "" : url.trim().replaceAll("/+$", "");
    }

    private record RouteTarget(String serviceName, String baseUrl) {
    }
}
