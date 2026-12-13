package th.ac.mju.itsci.learnzy.tutor.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import th.ac.mju.itsci.learnzy.common.MathTextSanitizer;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.Citation;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.DraftFeedbackRequest;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.LearningContext;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.QuickQuiz;
import th.ac.mju.itsci.learnzy.tutor.entity.ChatMessage;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;
import java.util.regex.Pattern;

@Service
public class GeminiTutorClient {

    private static final Logger log = LoggerFactory.getLogger(GeminiTutorClient.class);

    private static final Pattern SPOILER_LINE_PATTERN = Pattern.compile(
            "(?im)^.*(?:คำตอบสุดท้ายคือ|เฉลยคือ|ตอบข้อ\\s*[ก-งA-D1-4]|final answer is|the answer is\\s*\\d).*$"
    );
    private static final Pattern NUMERIC_GRADE_PATTERN = Pattern.compile(
            "(?i)(?:ได้คะแนน|ให้คะแนน|คะแนนที่ได้|score\\s*[:=])\\s*\\d+(?:\\.\\d+)?(?:\\s*/\\s*\\d+)?"
    );

    public record TutorReplyResult(
            String reply,
            QuickQuiz quickQuiz,
            List<String> followUpPrompts,
            String weakTopic
    ) {
    }

    private final String apiKey;
    private final String primaryModel;
    private final String fallbackModel;
    private final SocraticPromptBuilder promptBuilder;
    private final PiiScrubber piiScrubber;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public GeminiTutorClient(
            @Value("${learnzy.gemini.api-key:}") String apiKey,
            @Value("${learnzy.gemini.model:gemini-2.5-flash}") String primaryModel,
            @Value("${learnzy.gemini.fallback-model:gemini-2.0-flash}") String fallbackModel,
            SocraticPromptBuilder promptBuilder,
            PiiScrubber piiScrubber,
            ObjectMapper objectMapper
    ) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.primaryModel = primaryModel;
        this.fallbackModel = fallbackModel;
        this.promptBuilder = promptBuilder;
        this.piiScrubber = piiScrubber;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .build();
    }

    public TutorReplyResult generateSocraticReply(
            LearningContext context,
            List<ChatMessage> history,
            String userMessage,
            String studentName,
            String studentUsername,
            String studentInterests,
            String actionType,
            String imageBase64,
            String imageMimeType,
            List<Citation> citations,
            boolean shouldPivot,
            int nextTurnNumber,
            boolean storyMode
    ) {
        boolean includeQuickQuiz = "QUICK_QUIZ".equalsIgnoreCase(actionType)
                || (!shouldPivot && nextTurnNumber > 0 && nextTurnNumber % 2 == 0);

        String systemPrompt = promptBuilder.buildSystemPrompt(
                context, studentInterests, actionType, citations, shouldPivot, includeQuickQuiz, storyMode
        );
        String userPrompt = promptBuilder.buildConversationPrompt(
                history, userMessage, studentName, studentUsername
        );

        if (!apiKey.isBlank()) {
            Optional<TutorReplyResult> live = callGeminiStructured(
                    primaryModel, systemPrompt, userPrompt, imageBase64, imageMimeType, shouldPivot, includeQuickQuiz
            );
            if (live.isEmpty() && fallbackModel != null && !fallbackModel.isBlank() && !fallbackModel.equals(primaryModel)) {
                live = callGeminiStructured(
                        fallbackModel, systemPrompt, userPrompt, imageBase64, imageMimeType, shouldPivot, includeQuickQuiz
                );
            }
            if (live.isPresent()) {
                return live.get();
            }
        }

        return buildDeterministicFallback(
                context, userMessage, studentInterests, actionType, citations, shouldPivot, includeQuickQuiz, storyMode, nextTurnNumber
        );
    }

    /** Transcribes a page image via Gemini Vision. Returns empty string when no key is configured or on any failure. */
    public String transcribePage(String imageBase64, String mimeType) {
        if (apiKey.isBlank() || imageBase64 == null || imageBase64.isBlank()) {
            return "";
        }
        String clean = imageBase64.contains(",") ? imageBase64.substring(imageBase64.indexOf(',') + 1) : imageBase64;
        String mime = (mimeType != null && !mimeType.isBlank()) ? mimeType : "image/png";
        String prompt = "Transcribe all text in this image verbatim (Thai and mathematical notation included). "
                + "Output only the transcribed text, without commentary or markdown fences.";
        List<String> models = new ArrayList<>();
        models.add(primaryModel);
        if (fallbackModel != null && !fallbackModel.isBlank() && !fallbackModel.equals(primaryModel)) {
            models.add(fallbackModel);
        }
        for (String model : models) {
            try {
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("contents", List.of(Map.of("role", "user", "parts", List.of(
                        Map.of("text", prompt),
                        Map.of("inline_data", Map.of("mime_type", mime, "data", clean))
                )))); 
                body.put("generationConfig", Map.of("temperature", 0.0));
                String raw = invokeGeminiEndpoint(model, body);
                if (raw != null && !raw.isBlank()) {
                    return stripCodeFences(raw);
                }
            } catch (Exception ex) {
                log.warn("Gemini OCR call failed on model {}: {}", model, ex.getMessage());
            }
        }
        return "";
    }

    public String generateDraftFeedback(DraftFeedbackRequest req) {
        String scrubbedAnswer = piiScrubber.scrub(req.studentAnswer());
        String prompt = promptBuilder.buildDraftFeedbackPrompt(
                req.assignmentTitle(),
                req.instructions(),
                scrubbedAnswer,
                req.maxScore(),
                req.linkedRiskScore()
        );

        if (!apiKey.isBlank()) {
            Optional<String> live = callGeminiText(primaryModel, prompt);
            if (live.isEmpty() && fallbackModel != null && !fallbackModel.isBlank() && !fallbackModel.equals(primaryModel)) {
                live = callGeminiText(fallbackModel, prompt);
            }
            if (live.isPresent()) {
                return sanitizeDraftFeedback(live.get());
            }
        }

        return sanitizeDraftFeedback(buildFallbackDraftFeedback(req, scrubbedAnswer));
    }

    private Optional<TutorReplyResult> callGeminiStructured(
            String model,
            String systemPrompt,
            String userPrompt,
            String imageBase64,
            String imageMimeType,
            boolean shouldPivot,
            boolean includeQuickQuiz
    ) {
        try {
            List<Map<String, Object>> parts = new ArrayList<>();
            parts.add(Map.of("text", userPrompt));
            if (imageBase64 != null && !imageBase64.isBlank()) {
                String cleanBase64 = imageBase64.contains(",")
                        ? imageBase64.substring(imageBase64.indexOf(',') + 1)
                        : imageBase64;
                String mime = (imageMimeType != null && !imageMimeType.isBlank()) ? imageMimeType : "image/png";
                parts.add(Map.of("inline_data", Map.of("mime_type", mime, "data", cleanBase64)));
            }

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("system_instruction", Map.of("parts", List.of(Map.of("text", systemPrompt))));
            body.put("contents", List.of(Map.of("role", "user", "parts", parts)));
            body.put("generationConfig", Map.of(
                    "temperature", 0.4,
                    "responseMimeType", "application/json"
            ));

            String rawText = invokeGeminiEndpoint(model, body);
            if (rawText == null || rawText.isBlank()) {
                return Optional.empty();
            }

            String cleanedJson = stripCodeFences(rawText);
            JsonNode root = objectMapper.readTree(cleanedJson);
            String reply = root.path("reply").asString("");
            if (reply.isBlank()) {
                return Optional.empty();
            }

            reply = sanitizeTutorReply(reply, shouldPivot);
            QuickQuiz quiz = parseQuickQuiz(root.path("quickQuiz"));
            if (!includeQuickQuiz) {
                // Keep quiz only if model returned a valid one when requested or on QUIZ action
                if (shouldPivot) {
                    quiz = null;
                }
            }

            List<String> followUps = new ArrayList<>();
            JsonNode fuNode = root.path("followUpPrompts");
            if (fuNode.isArray()) {
                for (JsonNode n : fuNode) {
                    String s = n.asString("").trim();
                    if (!s.isBlank()) {
                        followUps.add(MathTextSanitizer.sanitize(s));
                    }
                }
            }
            if (followUps.isEmpty()) {
                followUps = defaultFollowUps(null);
            }

            String weakTopic = root.path("weakTopic").isNull() ? null : root.path("weakTopic").asString("").trim();
            if (weakTopic != null && weakTopic.isBlank()) {
                weakTopic = null;
            }

            return Optional.of(new TutorReplyResult(reply, quiz, followUps, weakTopic));
        } catch (Exception ex) {
            log.warn("Gemini structured call failed on model {}: {}", model, ex.getMessage());
            return Optional.empty();
        }
    }

    private Optional<String> callGeminiText(String model, String prompt) {
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", prompt)))));
            body.put("generationConfig", Map.of("temperature", 0.3));
            String rawText = invokeGeminiEndpoint(model, body);
            if (rawText == null || rawText.isBlank()) {
                return Optional.empty();
            }
            return Optional.of(rawText.trim());
        } catch (Exception ex) {
            log.warn("Gemini text call failed on model {}: {}", model, ex.getMessage());
            return Optional.empty();
        }
    }

    private String invokeGeminiEndpoint(String model, Map<String, Object> body) throws Exception {
        String url = "https://generativelanguage.googleapis.com/v1beta/models/"
                + model + ":generateContent?key=" + apiKey;
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(25))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException("Gemini HTTP " + response.statusCode());
        }
        JsonNode json = objectMapper.readTree(response.body());
        JsonNode candidates = json.path("candidates");
        if (!candidates.isArray() || candidates.isEmpty()) {
            return null;
        }
        JsonNode parts = candidates.get(0).path("content").path("parts");
        if (!parts.isArray() || parts.isEmpty()) {
            return null;
        }
        return parts.get(0).path("text").asString("");
    }

    private QuickQuiz parseQuickQuiz(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull() || !node.isObject()) {
            return null;
        }
        String question = MathTextSanitizer.sanitize(node.path("question").asString("").trim());
        if (question.isBlank()) {
            return null;
        }
        List<String> options = new ArrayList<>();
        JsonNode opts = node.path("options");
        if (opts.isArray()) {
            for (JsonNode o : opts) {
                String text = MathTextSanitizer.sanitize(o.asString("").trim());
                if (!text.isBlank()) {
                    options.add(text);
                }
            }
        }
        if (options.size() < 2) {
            return null;
        }
        int correctIndex = node.path("correctIndex").asInt(0);
        if (correctIndex < 0 || correctIndex >= options.size()) {
            correctIndex = 0;
        }
        String explanation = MathTextSanitizer.sanitize(node.path("explanation").asString("ลองทบทวนหลักการสำคัญจากบทเรียนอีกครั้ง").trim());
        String topic = node.path("topic").asString("หลักการสำคัญในบทเรียน").trim();
        return new QuickQuiz(question, options, correctIndex, explanation, topic);
    }

    private String sanitizeTutorReply(String raw, boolean shouldPivot) {
        String text = MathTextSanitizer.sanitize(raw).trim();
        text = SPOILER_LINE_PATTERN.matcher(text).replaceAll(
                "ลองแยกความสัมพันธ์ของตัวแปรทีละขั้นเพื่อให้ได้คำตอบด้วยตัวเองนะครับ"
        );
        if (!text.contains("==")) {
            text = "มาดู ==หลักการสำคัญ== ไปทีละขั้นกันนะครับ\n\n" + text;
        }
        if (!text.contains("> [คิดต่อ]")) {
            text = text + "\n\n> [คิดต่อ] จากข้อมูลที่โจทย์ให้มา ขั้นตอนแรกที่เราควรหยิบมาวิเคราะห์คือตัวแปรหรือเงื่อนไขใดครับ?";
        }
        if (shouldPivot && !text.contains("ไม่เฉลย") && !text.contains("ทีละขั้น")) {
            text = "ติวเตอร์จะช่วยไกด์ ==วิธีคิดทีละขั้น== แทนการบอกคำตอบสุดท้ายโดยตรงนะครับ\n\n" + text;
        }
        return text;
    }

    private String sanitizeDraftFeedback(String raw) {
        String cleaned = MathTextSanitizer.sanitize(piiScrubber.scrub(raw));
        cleaned = NUMERIC_GRADE_PATTERN.matcher(cleaned).replaceAll("[ครูเป็นผู้พิจารณาคะแนน]");
        return cleaned.trim();
    }

    private TutorReplyResult buildDeterministicFallback(
            LearningContext context,
            String userMessage,
            String studentInterests,
            String actionType,
            List<Citation> citations,
            boolean shouldPivot,
            boolean includeQuickQuiz,
            boolean storyMode,
            int nextTurnNumber
    ) {
        String topic = inferTopic(userMessage, context);
        String subject = (context != null && context.subject() != null && !context.subject().isBlank())
                ? context.subject()
                : "เนื้อหาหลักสูตร";
        String interestText = (studentInterests != null && !studentInterests.isBlank())
                ? piiScrubber.scrub(studentInterests.trim())
                : null;

        StringBuilder reply = new StringBuilder();
        if (shouldPivot) {
            reply.append("เข้าใจเลยครับว่าอยากรู้คำตอบเร็วๆ แต่กติกาของ LearnZy คือติวเตอร์จะไม่เฉลยคำตอบสุดท้ายตรงๆ เพื่อให้เราฝึก ==กระบวนการคิดวิเคราะห์== จนทำข้อสอบเองได้ครับ\n\n");
            reply.append("มาเริ่มแบบ ==แยกขั้นตอนย่อย== ในหัวข้อ ==").append(topic).append("== กันก่อน:\n");
            reply.append("1. ระบุว่าโจทย์กำหนด ==ข้อมูลตั้งต้น== อะไรมาให้บ้าง\n");
            reply.append("2. เลือก ==ความสัมพันธ์หรือกฎหลัก== ของวิชา").append(subject).append(" ที่เชื่อมโยงข้อมูลนั้นเข้ากับสิ่งที่โจทย์ถาม\n");
            if (interestText != null) {
                reply.append("3. ลองนึกภาพเหมือนเวลาวิเคราะห์เรื่อง ").append(interestText).append(" ที่ต้องวางแผนทีละจังหวะก่อนลงมือทำครับ\n");
            }
            reply.append("\n> [คิดต่อ] จากโจทย์นี้ ลองบอกครูได้ไหมครับว่าข้อมูลสำคัญ 2 อย่างแรกที่โจทย์ให้มาคืออะไร?");

            return new TutorReplyResult(
                    MathTextSanitizer.sanitize(reply.toString()),
                    null,
                    List.of(
                            "ช่วยแยกตัวแปรในโจทย์ทีละตัวให้ดูหน่อย",
                            "หลักการแรกที่ควรใช้กับเรื่อง " + topic + " คืออะไร",
                            "ขอลองตอบขั้นตอนที่ 1 ก่อนแล้วช่วยตรวจแนวคิดให้หน่อย"
                    ),
                    topic
            );
        }

        if (storyMode) {
            String hero = (context != null && context.avatarKey() != null && !context.avatarKey().isBlank())
                    ? context.avatarKey().trim()
                    : "นักผจญภัยน้อย";
            reply.append("[ตอนที่ ").append(Math.max(1, nextTurnNumber)).append(": นิทานผจญภัยของ ").append(hero).append("]\n");
            reply.append("ณ เมืองแห่งความรู้ ==ภารกิจผจญภัย== ของเรามาถึงด่านเรื่อง ==").append(topic)
                    .append("== แล้ว เส้นทางข้างหน้ามีให้เลือก 2 ทาง: ทางแรกคือสังเกตสิ่งที่โจทย์บอกก่อน ทางที่สองคือหาหลักการของวิชา")
                    .append(subject).append(" มาไขปริศนา\n\n");
        }

        if ("HINT_MORE".equalsIgnoreCase(actionType)) {
            reply.append("ได้เลยครับ ขอ ==คำใบ้เพิ่ม== อีกหนึ่งระดับสำหรับเรื่อง ==").append(topic).append("== (ยังไม่เฉลยคำตอบสุดท้ายนะครับ):\n");
            reply.append("- ลองเขียนสิ่งที่โจทย์ ==กำหนดให้== และสิ่งที่ ==ต้องการหา== แยกเป็น 2 คอลัมน์ก่อน\n");
            reply.append("- แล้วถามตัวเองว่ากฎหรือความสัมพันธ์ใดของวิชา").append(subject).append("เชื่อมสองคอลัมน์นี้เข้าด้วยกันได้\n");
        } else if ("ANALOGY_MORE".equalsIgnoreCase(actionType)) {
            reply.append("มาลองดู ==อุปมาเพิ่มเติม== ที่ใกล้ตัวขึ้นสำหรับเรื่อง ==").append(topic).append("== กันครับ:\n");
            if (interestText != null) {
                reply.append("ลองนึกถึงเรื่อง ").append(interestText)
                        .append(" เหมือนทีมที่ต้องวางแผนทีละบทบาท แต่ละปัจจัยในเรื่องนี้คือผู้เล่นที่ส่งผลต่อผลลัพธ์ของเกม และ ==กฎกติกา== คือหลักการของบทเรียน\n");
            } else {
                reply.append("ลองนึกถึงการจัดโต๊ะอาหาร: แต่ละปัจจัยคือจานแต่ละใบ และ ==กฎกติกา== คือหลักการที่บอกว่าต้องวางอย่างไรให้พอดี\n");
            }
            reply.append("จากนั้นลองจับคู่ว่าส่วนไหนของอุปมาตรงกับ ==ตัวแปรสำคัญ== ในโจทย์\n");
        } else if ("SIMPLER_EXPLAIN".equalsIgnoreCase(actionType)) {
            reply.append("ขออธิบายใหม่ให้ ==ง่ายขึ้น== ทีละขั้นสำหรับเรื่อง ==").append(topic).append("== นะครับ:\n");
            reply.append("ขั้นที่ 1: บอกให้ได้ก่อนว่าโจทย์อยากรู้อะไร\n");
            reply.append("ขั้นที่ 2: หยิบข้อมูลที่โจทย์ให้มาเรียงเป็นรายการสั้นๆ\n");
            reply.append("ขั้นที่ 3: เลือก ==หลักการหลัก== ของวิชา").append(subject).append(" ที่เชื่อมข้อมูลกับสิ่งที่ถามเข้าด้วยกัน\n");
        } else if ("HINT".equalsIgnoreCase(actionType)) {
            reply.append("ขอใบ้เบาๆ สำหรับเรื่อง ==").append(topic).append("== นะครับ:\n");
            reply.append("- เริ่มจากตรวจสอบ ==เงื่อนไขหลักของโจทย์== และหน่วยวัดให้สอดคล้องกันก่อน\n");
            reply.append("- จากนั้นเชื่อมโยงเข้ากับ ==หลักการแกนกลาง== ของวิชา").append(subject).append("\n");
        } else if ("SIMPLIFY".equalsIgnoreCase(actionType)) {
            reply.append("ลองมองเรื่อง ==").append(topic).append("== แบบเข้าใจง่ายใน 2 ขั้นนะครับ:\n");
            reply.append("1. เข้าใจ ==สาเหตุและผลลัพธ์== ว่าเมื่อเปลี่ยนปัจจัยหนึ่ง อีกค่าหนึ่งจะเปลี่ยนแปลงอย่างไร\n");
            reply.append("2. ฝึกเชื่อม ==นิยามพื้นฐาน== เข้ากับตัวอย่างใกล้ตัวก่อนลงมือคำนวณ\n");
        } else if ("REAL_LIFE".equalsIgnoreCase(actionType)) {
            reply.append("ในชีวิตจริง หลักการเรื่อง ==").append(topic).append("== ปรากฏอยู่รอบตัวเลยครับ เช่น การสังเกต ==ความสัมพันธ์ของระบบ== ในสถานการณ์ประจำวัน");
            if (interestText != null) {
                reply.append(" โดยเฉพาะถ้าเชื่อมกับเรื่อง ").append(interestText).append(" จะเห็นภาพชัดขึ้นว่าทุกองค์ประกอบส่งผลต่อกันอย่างไร");
            }
            reply.append("\n");
        } else {
            reply.append("คำถามดีมากครับ! ในวิชา").append(subject).append(" หัวข้อ ==").append(topic).append("== มี ==หลักการแกนกลาง== ที่ควรจับให้มั่นก่อนลงมือแก้โจทย์:\n");
            reply.append("- แยกแยะระหว่าง ==สิ่งที่โจทย์กำหนด== กับ ==สิ่งที่ต้องการหา== ให้ชัดเจน\n");
            reply.append("- ตรวจสอบแนวโน้มและเหตุผลเบื้องหลัง ไม่ใช่แค่จำสูตรอย่างเดียว (เช่น ΣF = ma หรือความสัมพันธ์เชิงสัดส่วน)\n");
        }

        if (interestText != null && !"REAL_LIFE".equalsIgnoreCase(actionType)) {
            reply.append("\nถ้าเทียบกับความสนใจเรื่อง ").append(interestText)
                    .append(" ก็เหมือนการวางกลยุทธ์ที่ต้องดู ==เงื่อนไขสำคัญ== ก่อนเลือกวิธีแก้เกมครับ\n");
        }

        if (citations != null && !citations.isEmpty()) {
            Citation top = citations.get(0);
            reply.append("\nอ้างอิงเสริมจากเอกสารครู (").append(top.title()).append("): ")
                    .append(top.snippet()).append("\n");
        }

        reply.append("\n> [คิดต่อ] ถ้าลองอธิบายหัวข้อ ").append(topic)
                .append(" ด้วยภาษาของตัวเองสั้นๆ 1 ประโยค คิดว่าจุดสำคัญที่สุดคืออะไรครับ?");

        QuickQuiz quiz = includeQuickQuiz ? buildFallbackQuiz(topic, subject) : null;
        return new TutorReplyResult(
                MathTextSanitizer.sanitize(reply.toString()),
                quiz,
                defaultFollowUps(topic),
                topic
        );
    }

    private QuickQuiz buildFallbackQuiz(String topic, String subject) {
        String q = "ข้อใดคือแนวทางที่ถูกต้องที่สุดเมื่อเริ่มวิเคราะห์โจทย์เรื่อง " + topic + " ในวิชา" + subject + "?";
        List<String> options = List.of(
                "ระบุข้อมูลที่โจทย์กำหนด ตรวจสอบหน่วย และเชื่อมโยงกับหลักการแกนกลางทีละขั้น",
                "เดาตัวเลขคำตอบก่อนแล้วค่อยหาเหตุผลมาสนับสนุนทีหลัง",
                "ข้ามการอ่านเงื่อนไขของโจทย์แล้วแทนค่าสูตรที่จำได้ทันที",
                "คัดลอกคำตอบสำเร็จรูปโดยไม่ตรวจสอบความสมเหตุสมผล"
        );
        String explanation = "การระบุข้อมูลตั้งต้นและเชื่อมโยงกับหลักการแกนกลางของเรื่อง " + topic
                + " ช่วยให้ตรวจสอบความถูกต้องของเหตุผลและลดความผิดพลาดได้ดีที่สุด";
        return new QuickQuiz(q, options, 0, explanation, topic);
    }

    private List<String> defaultFollowUps(String topic) {
        String label = (topic == null || topic.isBlank()) ? "บทเรียนนี้" : topic;
        return List.of(
                "ช่วยยกตัวอย่างเชื่อมโยงเรื่อง " + label + " กับชีวิตจริงหน่อย",
                "ขอคำใบ้ทีละขั้นสำหรับเรื่อง " + label,
                "ขอควิซสั้น 1 ข้อเพื่อเช็กความเข้าใจเรื่อง " + label
        );
    }

    private String inferTopic(String userMessage, LearningContext context) {
        String msg = userMessage == null ? "" : userMessage.toLowerCase(Locale.ROOT);
        if (msg.contains("นิวตัน") || msg.contains("แรง") || msg.contains("newton") || msg.contains("f=ma")) {
            return "กฎการเคลื่อนที่ของนิวตัน";
        }
        if (msg.contains("สมการ") || msg.contains("พหุนาม") || msg.contains("ฟังก์ชัน") || msg.contains("quadratic")) {
            return "สมการและฟังก์ชัน";
        }
        if (msg.contains("เซลล์") || msg.contains("สังเคราะห์แสง") || msg.contains("dna") || msg.contains("พันธุกรรม")) {
            return "โครงสร้างและกระบวนการของสิ่งมีชีวิต";
        }
        if (msg.contains("อัลกอริทึม") || msg.contains("python") || msg.contains("loop") || msg.contains("โค้ด")) {
            return "แนวคิดเชิงคำนวณและอัลกอริทึม";
        }
        if (msg.contains("โมล") || msg.contains("กรด") || msg.contains("เบส") || msg.contains("เคมี")) {
            return "ปริมาณสารสัมพันธ์และปฏิกิริยาเคมี";
        }
        if (context != null && context.assignmentTitle() != null && !context.assignmentTitle().isBlank()) {
            return context.assignmentTitle().trim();
        }
        if (context != null && context.lessonScope() != null && !context.lessonScope().isBlank()) {
            String scope = context.lessonScope().trim();
            return scope.length() > 60 ? scope.substring(0, 60) : scope;
        }
        if (context != null && context.subject() != null && !context.subject().isBlank()) {
            return "หลักการสำคัญวิชา" + context.subject().trim();
        }
        return "การวิเคราะห์โจทย์และการให้เหตุผล";
    }

    private String buildFallbackDraftFeedback(DraftFeedbackRequest req, String scrubbedAnswer) {
        String title = (req.assignmentTitle() != null && !req.assignmentTitle().isBlank())
                ? req.assignmentTitle()
                : "แบบฝึกหัด";
        int len = scrubbedAnswer == null ? 0 : scrubbedAnswer.trim().length();

        StringBuilder sb = new StringBuilder();
        sb.append("ร่างข้อเสนอแนะสำหรับงาน \"").append(title).append("\" (สำหรับครูตรวจสอบและปรับแก้ก่อนส่ง):\n\n");
        sb.append("1. จุดเด่นของคำตอบ:\n");
        if (len >= 60) {
            sb.append("- นักเรียนมีความพยายามอธิบายแนวคิดและลำดับขั้นตอนของคำตอบอย่างต่อเนื่อง\n");
        } else {
            sb.append("- นักเรียนส่งคำตอบตรงประเด็นเบื้องต้นและแสดงความตั้งใจในการเริ่มวิเคราะห์โจทย์\n");
        }
        sb.append("\n2. จุดที่ควรพัฒนาเพิ่ม:\n");
        if (len < 60) {
            sb.append("- ควรขยายเหตุผลรองรับและแสดงขั้นตอนการคิดให้ละเอียดมากขึ้น เพื่อยืนยันความเข้าใจในหลักการแกนกลาง\n");
        } else {
            sb.append("- ควรตรวจสอบการเชื่อมโยงหลักการสำคัญกับข้อสรุปสุดท้าย พร้อมทบทวนหน่วยหรือเงื่อนไขของโจทย์ให้ครบถ้วน\n");
        }
        sb.append("\n3. คำแนะนำขั้นถัดไป:\n");
        sb.append("- ลองทบทวนคำสำคัญในบทเรียนและฝึกอธิบายด้วยคำพูดของตัวเองอีกครั้งในคาบถัดไป");
        if (req.linkedRiskScore() != null && req.linkedRiskScore() >= 60) {
            sb.append("\n\n[หมายเหตุสำหรับครู]: พบคะแนนความเสี่ยงจากการใช้งาน AI ระดับสูง (")
                    .append(req.linkedRiskScore())
                    .append("/100) แนะนำให้ครูสอบถามความเข้าใจปากเปล่าสั้นๆ ประกอบการประเมิน");
        }
        return sb.toString();
    }

    private String stripCodeFences(String raw) {
        String trimmed = raw.trim();
        if (trimmed.startsWith("```")) {
            int firstNewline = trimmed.indexOf('\n');
            if (firstNewline > 0) {
                trimmed = trimmed.substring(firstNewline + 1);
            }
            if (trimmed.endsWith("```")) {
                trimmed = trimmed.substring(0, trimmed.length() - 3);
            }
        }
        return trimmed.trim();
    }
}
