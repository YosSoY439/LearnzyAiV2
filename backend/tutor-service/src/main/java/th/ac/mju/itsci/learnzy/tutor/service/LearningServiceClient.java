package th.ac.mju.itsci.learnzy.tutor.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import th.ac.mju.itsci.learnzy.common.TenantHeaders;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.LearningContext;
import th.ac.mju.itsci.learnzy.tutor.exception.ApiException;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;

@Service
public class LearningServiceClient {

    private static final Logger log = LoggerFactory.getLogger(LearningServiceClient.class);

    public enum LookupStatus {
        FOUND,
        NOT_FOUND,
        UNAVAILABLE
    }

    public record ContextLookup(LookupStatus status, LearningContext context) {
        public static ContextLookup found(LearningContext ctx) {
            return new ContextLookup(LookupStatus.FOUND, ctx);
        }

        public static ContextLookup notFound() {
            return new ContextLookup(LookupStatus.NOT_FOUND, null);
        }

        public static ContextLookup unavailable() {
            return new ContextLookup(LookupStatus.UNAVAILABLE, null);
        }
    }

    private final String learningServiceUrl;
    private final String gatewaySecret;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public LearningServiceClient(
            @Value("${learnzy.routes.learning:http://localhost:8082}") String learningServiceUrl,
            @Value("${learnzy.gateway.secret}") String gatewaySecret,
            ObjectMapper objectMapper
    ) {
        this.learningServiceUrl = learningServiceUrl.endsWith("/")
                ? learningServiceUrl.substring(0, learningServiceUrl.length() - 1)
                : learningServiceUrl;
        this.gatewaySecret = gatewaySecret;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2))
                .build();
    }

    public ContextLookup lookupClassroomContext(Long classroomId, Long assignmentId) {
        if (classroomId == null) {
            return ContextLookup.notFound();
        }
        try {
            String url = learningServiceUrl + "/api/learning/internal/classrooms/" + classroomId + "/context";
            if (assignmentId != null) {
                url += "?assignmentId=" + assignmentId;
            }
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(3))
                    .header(TenantHeaders.X_GATEWAY_SECRET, gatewaySecret)
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 404) {
                return ContextLookup.notFound();
            }
            if (response.statusCode() >= 200 && response.statusCode() < 300
                    && response.body() != null && !response.body().isBlank()) {
                LearningContext ctx = objectMapper.readValue(response.body(), LearningContext.class);
                if (ctx != null) {
                    return ContextLookup.found(ctx);
                }
            }
        } catch (Exception ex) {
            log.debug("Learning service context unavailable for classroom {}: {}", classroomId, ex.getMessage());
        }
        return ContextLookup.unavailable();
    }

    /**
     * Verifies classroom exists and belongs to actorSchoolId when learning-service is reachable.
     * Throws 404 on NOT_FOUND or cross-school schoolId mismatch; returns Optional.empty() only when learning-service is unavailable.
     */
    public Optional<LearningContext> requireClassroomInSchool(Long classroomId, Long actorSchoolId, Long assignmentId) {
        ContextLookup lookup = lookupClassroomContext(classroomId, assignmentId);
        if (lookup.status() == LookupStatus.NOT_FOUND) {
            throw ApiException.notFound("CLASSROOM_NOT_FOUND", "Classroom not found");
        }
        if (lookup.status() == LookupStatus.FOUND) {
            LearningContext ctx = lookup.context();
            if (ctx.schoolId() != null && !Objects.equals(ctx.schoolId(), actorSchoolId)) {
                throw ApiException.notFound("CLASSROOM_NOT_FOUND", "Classroom not found in your school");
            }
            return Optional.of(ctx);
        }
        return Optional.empty();
    }

    public Optional<LearningContext> fetchClassroomContext(Long classroomId, Long assignmentId) {
        ContextLookup lookup = lookupClassroomContext(classroomId, assignmentId);
        return lookup.status() == LookupStatus.FOUND ? Optional.ofNullable(lookup.context()) : Optional.empty();
    }

    public void notifyHighRiskAsync(
            Long schoolId,
            Long teacherId,
            Long classroomId,
            String studentName,
            int riskScore,
            String reasonSummary
    ) {
        if (schoolId == null || teacherId == null) {
            return;
        }
        CompletableFuture.runAsync(() -> {
            try {
                Map<String, Object> payload = new LinkedHashMap<>();
                payload.put("schoolId", schoolId);
                payload.put("recipientUserId", teacherId);
                payload.put("type", "HIGH_RISK_ALERT");
                payload.put("title", "แจ้งเตือนความเสี่ยง AI Tutor (" + riskScore + "/100)");
                payload.put("body", "นักเรียน " + studentName + " มีคะแนนความเสี่ยง " + riskScore + " (" + reasonSummary + ")");
                payload.put("linkPath", "/teacher?classroomId=" + classroomId + "&tab=analytics");

                HttpRequest request = HttpRequest.newBuilder()
                        .uri(URI.create(learningServiceUrl + "/api/learning/internal/notifications"))
                        .timeout(Duration.ofSeconds(3))
                        .header("Content-Type", "application/json")
                        .header(TenantHeaders.X_GATEWAY_SECRET, gatewaySecret)
                        .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(payload)))
                        .build();

                httpClient.send(request, HttpResponse.BodyHandlers.discarding());
            } catch (Exception ex) {
                log.debug("High-risk notification delivery skipped (learning-service unreachable): {}", ex.getMessage());
            }
        });
    }
}
