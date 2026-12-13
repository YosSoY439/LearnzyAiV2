package th.ac.mju.itsci.learnzy.learning.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import th.ac.mju.itsci.learnzy.common.TenantHeaders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class TutorOcrClient {

    private static final Logger log = LoggerFactory.getLogger(TutorOcrClient.class);

    private final String tutorBaseUrl;
    private final String gatewaySecret;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public TutorOcrClient(
            @Value("${learnzy.routes.tutor:http://localhost:8083}") String tutorBaseUrl,
            @Value("${learnzy.gateway.secret}") String gatewaySecret,
            ObjectMapper objectMapper
    ) {
        this.tutorBaseUrl = tutorBaseUrl == null ? "" : tutorBaseUrl.trim().replaceAll("/+$", "");
        this.gatewaySecret = gatewaySecret;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    public String ocrPage(String imageBase64, String mimeType, int pageNumber) {
        if (tutorBaseUrl.isBlank() || imageBase64 == null || imageBase64.isBlank()) {
            return "";
        }
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("imageBase64", imageBase64);
            body.put("mimeType", (mimeType == null || mimeType.isBlank()) ? "image/png" : mimeType);
            body.put("pageNumber", pageNumber);

            String jsonBody = objectMapper.writeValueAsString(body);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(tutorBaseUrl + "/api/tutor/internal/ocr-page"))
                    .timeout(Duration.ofSeconds(25))
                    .header("Content-Type", "application/json")
                    .header(TenantHeaders.X_GATEWAY_SECRET, gatewaySecret)
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(response.body());
                if (root.hasNonNull("text")) {
                    return root.get("text").asString().trim();
                }
                return "";
            }
            log.info("Tutor OCR returned HTTP {} for page {}", response.statusCode(), pageNumber);
        } catch (Exception ex) {
            log.info("Tutor OCR unavailable for page {}: {}", pageNumber, ex.getMessage());
        }
        return "";
    }
}
