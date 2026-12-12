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
public class TutorDraftClient {

    private static final Logger log = LoggerFactory.getLogger(TutorDraftClient.class);

    private final String tutorBaseUrl;
    private final String gatewaySecret;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public TutorDraftClient(
            @Value("${learnzy.routes.tutor:http://localhost:8083}") String tutorBaseUrl,
            @Value("${learnzy.gateway.secret}") String gatewaySecret,
            ObjectMapper objectMapper
    ) {
        this.tutorBaseUrl = tutorBaseUrl == null ? "" : tutorBaseUrl.trim().replaceAll("/+$", "");
        this.gatewaySecret = gatewaySecret;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3))
                .build();
    }

    public String generateDraftFeedback(
            Long schoolId,
            String assignmentTitle,
            String instructions,
            String studentAnswer,
            Double maxScore,
            Integer linkedRiskScore
    ) {
        if (!tutorBaseUrl.isBlank()) {
            try {
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("schoolId", schoolId);
                body.put("assignmentTitle", assignmentTitle == null ? "" : assignmentTitle);
                body.put("instructions", instructions == null ? "" : instructions);
                body.put("studentAnswer", studentAnswer == null ? "" : studentAnswer);
                body.put("maxScore", maxScore == null ? 100.0 : maxScore);
                if (linkedRiskScore != null) {
                    body.put("linkedRiskScore", linkedRiskScore);
                }

                String jsonBody = objectMapper.writeValueAsString(body);
                HttpRequest request = HttpRequest.newBuilder()
                        .uri(URI.create(tutorBaseUrl + "/api/tutor/internal/draft-feedback"))
                        .timeout(Duration.ofSeconds(8))
                        .header("Content-Type", "application/json")
                        .header(TenantHeaders.X_GATEWAY_SECRET, gatewaySecret)
                        .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                        .build();

                HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
                if (response.statusCode() >= 200 && response.statusCode() < 300) {
                    JsonNode root = objectMapper.readTree(response.body());
                    if (root.hasNonNull("draftFeedback") && !root.get("draftFeedback").asString().isBlank()) {
                        return root.get("draftFeedback").asString();
                    }
                } else {
                    log.info("Tutor service returned HTTP {} for draft-feedback; using Thai rubric fallback", response.statusCode());
                }
            } catch (Exception ex) {
                log.info("Tutor service unavailable for draft-feedback ({}); using Thai rubric fallback", ex.getMessage());
            }
        }
        return buildFallbackThaiRubricDraft(assignmentTitle, studentAnswer, linkedRiskScore);
    }

    private String buildFallbackThaiRubricDraft(String assignmentTitle, String studentAnswer, Integer linkedRiskScore) {
        String title = (assignmentTitle == null || assignmentTitle.isBlank()) ? "งานที่มอบหมาย" : assignmentTitle.trim();
        String answer = studentAnswer == null ? "" : studentAnswer.trim();
        int answerLen = answer.length();

        StringBuilder sb = new StringBuilder();
        sb.append("【ร่างข้อเสนอแนะสำหรับครูผู้สอน — ").append(title).append("】\n");
        sb.append("1. จุดเด่นของคำตอบ:\n");
        if (answerLen >= 60) {
            sb.append("- นักเรียนมีการอธิบายแนวคิดและลำดับขั้นตอนมาพอสมควร (ความยาว ").append(answerLen).append(" ตัวอักษร)\n");
        } else if (answerLen > 0) {
            sb.append("- นักเรียนส่งคำตอบเบื้องต้นมาแล้ว ควรตรวจสอบไฟล์แนบหรือรายละเอียดเพิ่มเติมประกอบ\n");
        } else {
            sb.append("- นักเรียนไม่ได้พิมพ์คำตอบข้อความ (โปรดตรวจสอบไฟล์งานที่แนบมา)\n");
        }

        sb.append("2. ประเด็นที่ควรพัฒนาเพิ่มเติม:\n");
        sb.append("- ตรวจสอบความเชื่อมโยงระหว่างหลักการ/สูตรที่ใช้กับโจทย์ที่กำหนด\n");
        sb.append("- แนะนำให้นักเรียนแสดงเหตุผลและหน่วยของคำตอบให้ชัดเจนในทุกขั้นตอน\n");

        sb.append("3. คำถามชวนคิดเพื่อต่อยอดความเข้าใจ:\n");
        sb.append("- หากเงื่อนไขของโจทย์เปลี่ยนไป แนวคิดหรือคำตอบจะเปลี่ยนอย่างไร เพราะเหตุใด?\n");

        if (linkedRiskScore != null && linkedRiskScore >= 60) {
            sb.append("4. หมายเหตุด้านความเสี่ยงพฤติกรรมการเรียน (Risk Score: ").append(linkedRiskScore).append("):\n");
            sb.append("- พบสัญญาณความเสี่ยงระดับสูงจากประวัติการสนทนากับ AI ครูควรซักถามปากเปล่าสั้นๆ เพื่อยืนยันความเข้าใจของนักเรียน\n");
        }

        sb.append("\n(หมายเหตุ: ร่างนี้สร้างขึ้นเพื่อช่วยครูประเมินตามเกณฑ์เท่านั้น ครูผู้สอนเป็นผู้พิจารณาปรับแก้และให้คะแนนจริงด้วยตนเอง)");
        return sb.toString();
    }
}
