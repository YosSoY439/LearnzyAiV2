package th.ac.mju.itsci.learnzy.learning;

import com.sun.net.httpserver.HttpServer;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import th.ac.mju.itsci.learnzy.common.JwtTokenUtil;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TenantHeaders;
import th.ac.mju.itsci.learnzy.learning.service.FileStorageService;
import th.ac.mju.itsci.learnzy.learning.service.MaterialTextExtractor;
import th.ac.mju.itsci.learnzy.learning.service.TutorOcrClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class LearningServiceTests {

    private static final String AUTH_SECRET = "test-learning-auth-secret-2026-verify";
    private static final String GATEWAY_SECRET = "test-learning-gateway-secret-2026-verify";

    @TempDir
    static Path tempStorageDir;

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () ->
                "jdbc:h2:mem:learningtest;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1");
        registry.add("spring.datasource.username", () -> "sa");
        registry.add("spring.datasource.password", () -> "");
        registry.add("learnzy.storage.dir", () -> tempStorageDir.toAbsolutePath().toString());
        registry.add("learnzy.storage.r2.endpoint", () -> "");
        registry.add("learnzy.storage.r2.bucket", () -> "");
        registry.add("learnzy.storage.r2.access-key-id", () -> "");
        registry.add("learnzy.storage.r2.secret-access-key", () -> "");
        registry.add("learnzy.routes.tutor", () -> "http://127.0.0.1:19999"); // offline -> triggers fallback
        registry.add("learnzy.auth.secret", () -> AUTH_SECRET);
        registry.add("learnzy.gateway.secret", () -> GATEWAY_SECRET);
    }

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private FileStorageService fileStorageService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext).build();
    }

    @Test
    void personasAndClassroomJoinApproveAndMultiSchoolIsolation() throws Exception {
        String s1Admin = jwt(100L, 1L, Role.SCHOOL_ADMIN, "admin.s1");
        String s1Teacher = jwt(101L, 1L, Role.TEACHER, "teacher.s1");
        String s1Student1 = jwt(102L, 1L, Role.STUDENT, "s1.69001");
        String s1Student2 = jwt(103L, 1L, Role.STUDENT, "s1.69002");

        String s2Teacher = jwt(201L, 2L, Role.TEACHER, "teacher.s2");
        String s2Student = jwt(202L, 2L, Role.STUDENT, "s2.69001");

        // Spoofed gateway headers without valid secret must be rejected (401)
        mockMvc.perform(get("/api/learning/classrooms")
                        .header(TenantHeaders.X_USER_ID, "101")
                        .header(TenantHeaders.X_SCHOOL_ID, "1")
                        .header(TenantHeaders.X_USER_ROLE, "TEACHER")
                        .header(TenantHeaders.X_GATEWAY_SECRET, "wrong-secret"))
                .andExpect(status().isUnauthorized());

        // Valid gateway secret + headers works
        mockMvc.perform(get("/api/learning/classrooms")
                        .header(TenantHeaders.X_USER_ID, "101")
                        .header(TenantHeaders.X_SCHOOL_ID, "1")
                        .header(TenantHeaders.X_USER_ROLE, "TEACHER")
                        .header(TenantHeaders.X_USERNAME, "teacher.s1")
                        .header(TenantHeaders.X_GATEWAY_SECRET, GATEWAY_SECRET))
                .andExpect(status().isOk());

        // 1. Persona CRUD + student role guard
        mockMvc.perform(get("/api/learning/personas")
                        .header("Authorization", "Bearer " + s1Student1))
                .andExpect(status().isForbidden());

        MvcResult personaRes = mockMvc.perform(post("/api/learning/personas")
                        .header("Authorization", "Bearer " + s1Teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "name", "ครูฟิสิกส์อวกาศ",
                                "personaStyle", "SOCRATIC_FRIENDLY",
                                "systemInstruction", "เน้นการตั้งคำถามนำด้วยตัวอย่างอวกาศ",
                                "avatarEmoji", "🚀",
                                "isDefault", true
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("ครูฟิสิกส์อวกาศ"))
                .andExpect(jsonPath("$.avatarKey").value("calm"))
                .andReturn();
        long personaId = readJson(personaRes).get("id").asLong();

        mockMvc.perform(put("/api/learning/personas/" + personaId)
                        .header("Authorization", "Bearer " + s1Teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("personaStyle", "SOCRATIC_GUIDE", "avatarKey", "Explorer"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personaStyle").value("SOCRATIC_GUIDE"))
                .andExpect(jsonPath("$.avatarKey").value("explorer"));

        // School 2 cannot touch School 1 persona
        mockMvc.perform(put("/api/learning/personas/" + personaId)
                        .header("Authorization", "Bearer " + s2Teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("name", "Hacked"))))
                .andExpect(status().isNotFound());

        // 2. Create Classroom with requireApproval=true in School 1
        MvcResult clsRes = mockMvc.perform(post("/api/learning/classrooms")
                        .header("Authorization", "Bearer " + s1Teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "name", "ฟิสิกส์ ม.4/1",
                                "subject", "ฟิสิกส์",
                                "gradeLevel", "ม.4",
                                "teacherName", "ครูสมชาย",
                                "requireApproval", true,
                                "lessonScope", "กฎการเคลื่อนที่ของนิวตัน",
                                "learningObjectives", "วิเคราะห์แรงลัพธ์และกฎข้อ 2 ได้",
                                "personaId", personaId
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.joinCode").isNotEmpty())
                .andExpect(jsonPath("$.requireApproval").value(true))
                .andExpect(jsonPath("$.personaName").value("ครูฟิสิกส์อวกาศ"))
                .andReturn();
        JsonNode clsJson = readJson(clsRes);
        long classroomId = clsJson.get("id").asLong();
        String joinCode = clsJson.get("joinCode").asString();

        // School 2 student CANNOT join School 1 classroom even with valid joinCode!
        mockMvc.perform(post("/api/learning/classrooms/join")
                        .header("Authorization", "Bearer " + s2Student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("joinCode", joinCode, "studentName", "นักเรียนต่างโรงเรียน"))))
                .andExpect(status().isNotFound());

        // School 1 student 1 joins -> PENDING (because requireApproval=true)
        MvcResult joinPendingRes = mockMvc.perform(post("/api/learning/classrooms/join")
                        .header("Authorization", "Bearer " + s1Student1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("joinCode", joinCode, "studentName", "ด.ช.ต้นกล้า", "studentCode", "69001"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andReturn();
        assertThat(readJson(joinPendingRes).get("id").asLong()).isPositive();

        // Student 1 cancels pending join request
        mockMvc.perform(delete("/api/learning/classrooms/" + classroomId + "/join-request")
                        .header("Authorization", "Bearer " + s1Student1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cancelled").value(true));

        // Student 1 re-joins -> PENDING again
        MvcResult rejoinRes = mockMvc.perform(post("/api/learning/classrooms/join")
                        .header("Authorization", "Bearer " + s1Student1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("joinCode", joinCode, "studentName", "ด.ช.ต้นกล้า", "studentCode", "69001"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andReturn();
        long member1Id = readJson(rejoinRes).get("id").asLong();

        // Teacher approves Student 1
        mockMvc.perform(put("/api/learning/classrooms/" + classroomId + "/members/" + member1Id)
                        .header("Authorization", "Bearer " + s1Teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("status", "APPROVED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        // Verify Student 1 received CLASSROOM_JOIN_APPROVED notification
        mockMvc.perform(get("/api/learning/notifications")
                        .header("Authorization", "Bearer " + s1Student1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].type").value("CLASSROOM_JOIN_APPROVED"));

        // Teacher disables requireApproval, toggles lock on/off, Student 2 auto-joins APPROVED
        mockMvc.perform(put("/api/learning/classrooms/" + classroomId)
                        .header("Authorization", "Bearer " + s1Teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("requireApproval", false))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requireApproval").value(false));

        mockMvc.perform(put("/api/learning/classrooms/" + classroomId + "/lock")
                        .header("Authorization", "Bearer " + s1Teacher))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.locked").value(true));

        mockMvc.perform(put("/api/learning/classrooms/" + classroomId + "/lock")
                        .header("Authorization", "Bearer " + s1Teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("locked", false))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.locked").value(false));

        mockMvc.perform(post("/api/learning/classrooms/join")
                        .header("Authorization", "Bearer " + s1Student2)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("joinCode", joinCode, "studentName", "ด.ญ.มะลิ", "studentCode", "69002"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        // Teacher bulk-adds Student 2 (existing) + Student 3 (new)
        mockMvc.perform(post("/api/learning/classrooms/" + classroomId + "/members")
                        .header("Authorization", "Bearer " + s1Teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("students", List.of(
                                Map.of("userId", 103, "username", "s1.69002", "displayName", "ด.ญ.มะลิ", "studentCode", "69002"),
                                Map.of("userId", 104, "username", "s1.69003", "displayName", "ด.ช.ก้อง", "studentCode", "69003")
                        )))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.addedCount").value(1))
                .andExpect(jsonPath("$.existingCount").value(1));

        // School Admin sees School 1 classrooms; School 2 teacher cannot access School 1 classroom
        mockMvc.perform(get("/api/learning/classrooms")
                        .header("Authorization", "Bearer " + s1Admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(classroomId));

        mockMvc.perform(get("/api/learning/classrooms/" + classroomId)
                        .header("Authorization", "Bearer " + s2Teacher))
                .andExpect(status().isNotFound());

        // Delete persona succeeds cleanly without FK error
        mockMvc.perform(delete("/api/learning/personas/" + personaId)
                        .header("Authorization", "Bearer " + s1Teacher))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(true));
    }

    @Test
    void pdfBoxExtractionMaterialsPermissionsAndInternalContext() throws Exception {
        assertThat(fileStorageService.isR2Enabled()).isFalse();
        assertThat(FileStorageService.sanitizeFilename("../../secret/notes.txt")).isEqualTo("notes.txt");

        String teacher = jwt(301L, 3L, Role.TEACHER, "teacher.s3");
        String student = jwt(302L, 3L, Role.STUDENT, "s3.69001");
        String otherSchoolTeacher = jwt(401L, 4L, Role.TEACHER, "teacher.s4");

        long classroomId = createClassroom(teacher, "เคมี ม.5", "เคมี", "ม.5");
        bulkAddStudent(teacher, classroomId, 302L, "s3.69001", "ด.ญ.ฟ้าใส", "69001");

        // Create Lesson Unit
        MvcResult unitRes = mockMvc.perform(post("/api/learning/classrooms/" + classroomId + "/units")
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("title", "หน่วยที่ 1 ปริมาณสารสัมพันธ์", "description", "โมลและสูตรเคมี", "sortOrder", 1))))
                .andExpect(status().isCreated())
                .andReturn();
        long unitId = readJson(unitRes).get("id").asLong();

        // Reject disallowed extension (.exe)
        MockMultipartFile badFile = new MockMultipartFile("file", "virus.exe", "application/octet-stream", "MZ".getBytes());
        mockMvc.perform(multipart("/api/learning/classrooms/" + classroomId + "/materials")
                        .file(badFile)
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("UNSUPPORTED_FILE_TYPE"));

        // Upload real 2-page PDF via PDFBox with studentReadable=false, studentDownloadable=false
        byte[] pdfBytes = createSamplePdf(
                "Newton Second Law F = m * a",
                "Page two conservation of momentum"
        );
        MockMultipartFile pdfFile = new MockMultipartFile("file", "chapter1.pdf", "application/pdf", pdfBytes);

        MvcResult matRes = mockMvc.perform(multipart("/api/learning/classrooms/" + classroomId + "/materials")
                        .file(pdfFile)
                        .param("title", "สรุปบทที่ 1")
                        .param("unitId", String.valueOf(unitId))
                        .param("studentReadable", "false")
                        .param("studentDownloadable", "false")
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.pageCount").value(2))
                .andExpect(jsonPath("$.extractionMethod").value("PDF_TEXT"))
                .andExpect(jsonPath("$.extractedTextPreview").value(org.hamcrest.Matchers.containsString("[หน้า 1]")))
                .andExpect(jsonPath("$.extractedTextPreview").value(org.hamcrest.Matchers.containsString("Newton Second Law")))
                .andReturn();
        long materialId = readJson(matRes).get("id").asLong();

        // Teacher can download immediately; other school teacher gets 404
        mockMvc.perform(get("/api/learning/materials/" + materialId + "/download?inline=true")
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, org.hamcrest.Matchers.startsWith("inline")));

        mockMvc.perform(get("/api/learning/materials/" + materialId + "/download")
                        .header("Authorization", "Bearer " + otherSchoolTeacher))
                .andExpect(status().isNotFound());

        // Student gets 403 before access request is approved
        mockMvc.perform(get("/api/learning/materials/" + materialId + "/download")
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("MATERIAL_ACCESS_DENIED"));

        // Student requests access -> teacher approves -> student can now download!
        MvcResult reqRes = mockMvc.perform(post("/api/learning/materials/" + materialId + "/access-requests")
                        .header("Authorization", "Bearer " + student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("reason", "ขอเปิดอ่านทบทวนก่อนสอบครับ"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andReturn();
        long reqId = readJson(reqRes).get("id").asLong();

        mockMvc.perform(get("/api/learning/classrooms/" + classroomId + "/material-requests")
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(reqId));

        mockMvc.perform(put("/api/learning/material-requests/" + reqId)
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("status", "APPROVED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        mockMvc.perform(get("/api/learning/materials/" + materialId + "/download")
                        .header("Authorization", "Bearer " + student))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, org.hamcrest.Matchers.startsWith("attachment")));

        // Internal context endpoint rejects missing/wrong secret (403) and returns extracted PDF text with valid secret
        mockMvc.perform(get("/api/learning/internal/classrooms/" + classroomId + "/context"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/learning/internal/classrooms/" + classroomId + "/context")
                        .header(TenantHeaders.X_GATEWAY_SECRET, "invalid-secret"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/learning/internal/classrooms/" + classroomId + "/context")
                        .header(TenantHeaders.X_GATEWAY_SECRET, GATEWAY_SECRET))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.schoolId").value(3))
                .andExpect(jsonPath("$.classroomId").value(classroomId))
                .andExpect(jsonPath("$.materials[0].title").value("สรุปบทที่ 1"))
                .andExpect(jsonPath("$.materials[0].extractedText").value(org.hamcrest.Matchers.containsString("[หน้า 2]")));

        // Replace material with .md file & reprocess
        MockMultipartFile mdFile = new MockMultipartFile(
                "file", "summary.md", "text/markdown", "# โมลเคมี\n1 โมล = 6.02 x 10^23".getBytes(StandardCharsets.UTF_8)
        );
        mockMvc.perform(multipart("/api/learning/materials/" + materialId + "/replace")
                        .file(mdFile)
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fileName").value("summary.md"))
                .andExpect(jsonPath("$.extractionMethod").value("PLAIN_TEXT"))
                .andExpect(jsonPath("$.extractedTextPreview").value(org.hamcrest.Matchers.containsString("6.02")));

        mockMvc.perform(post("/api/learning/materials/" + materialId + "/reprocess")
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pageCount").value(1))
                .andExpect(jsonPath("$.extractionMethod").value("PLAIN_TEXT"));
    }

    @Test
    void personaAvatarKeyValidationAndClassroomContextPropagation() throws Exception {
        String teacher = jwt(601L, 6L, Role.TEACHER, "teacher.s6");

        // Invalid avatarKey on create -> 400 INVALID_AVATAR_KEY
        mockMvc.perform(post("/api/learning/personas")
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "name", "ครูมังกร",
                                "avatarKey", "dragon"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_AVATAR_KEY"));

        // Blank avatarKey falls back to "calm"
        MvcResult blankRes = mockMvc.perform(post("/api/learning/personas")
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "name", "ครูใจเย็น",
                                "avatarKey", "   "
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.avatarKey").value("calm"))
                .andReturn();
        long blankPersonaId = readJson(blankRes).get("id").asLong();

        // Mixed-case valid avatarKey normalizes to lowercase ("storyteller")
        MvcResult validRes = mockMvc.perform(post("/api/learning/personas")
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "name", "ครูนักเล่านิทาน",
                                "personaStyle", "STORYTELLER",
                                "systemInstruction", "เล่าเรื่องประกอบการสอน",
                                "avatarKey", "  StoryTeller "
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.avatarKey").value("storyteller"))
                .andReturn();
        long personaId = readJson(validRes).get("id").asLong();

        // Invalid avatarKey on update -> 400 INVALID_AVATAR_KEY
        mockMvc.perform(put("/api/learning/personas/" + personaId)
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("avatarKey", "unknown-key"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_AVATAR_KEY"));

        // Valid update to "mentor"
        mockMvc.perform(put("/api/learning/personas/" + personaId)
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("avatarKey", "MENTOR"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarKey").value("mentor"));

        // Blank update falls back to "calm"
        mockMvc.perform(put("/api/learning/personas/" + blankPersonaId)
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("avatarKey", ""))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarKey").value("calm"));

        // Create classroom bound to persona and verify InternalClassroomContext returns avatarKey
        MvcResult clsRes = mockMvc.perform(post("/api/learning/classrooms")
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "name", "ชีววิทยา ม.4",
                                "subject", "ชีววิทยา",
                                "gradeLevel", "ม.4",
                                "personaId", personaId
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long classroomId = readJson(clsRes).get("id").asLong();

        mockMvc.perform(get("/api/learning/internal/classrooms/" + classroomId + "/context")
                        .header(TenantHeaders.X_GATEWAY_SECRET, GATEWAY_SECRET))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personaName").value("ครูนักเล่านิทาน"))
                .andExpect(jsonPath("$.avatarKey").value("mentor"));
    }

    @Test
    void ocrExtractionFallbackOfflineAndMockedTutorOcrEndpoint() throws Exception {
        String teacher = jwt(701L, 7L, Role.TEACHER, "teacher.s7");
        long classroomId = createClassroom(teacher, "สังคมศึกษา ม.3", "สังคมศึกษา", "ม.3");

        // 1. Offline tutor-service fallback for scanned (blank) PDF & PNG image via MaterialController
        byte[] scannedPdf = createBlankPdf(2);
        MockMultipartFile scannedPdfFile = new MockMultipartFile("file", "scanned.pdf", "application/pdf", scannedPdf);
        mockMvc.perform(multipart("/api/learning/classrooms/" + classroomId + "/materials")
                        .file(scannedPdfFile)
                        .param("title", "ใบงานสแกน")
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.pageCount").value(2))
                .andExpect(jsonPath("$.extractionMethod").value("NONE"));

        byte[] pngBytes = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
        MockMultipartFile pngFile = new MockMultipartFile("file", "board.png", "image/png", pngBytes);
        mockMvc.perform(multipart("/api/learning/classrooms/" + classroomId + "/materials")
                        .file(pngFile)
                        .param("title", "รูปกระดาน")
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.pageCount").value(1))
                .andExpect(jsonPath("$.extractionMethod").value("NONE"));

        // 2. Mocked tutor-service HTTP server for OCR (scanned PDF, 6-page cap, and image OCR)
        AtomicInteger ocrCalls = new AtomicInteger(0);
        HttpServer mockTutor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockTutor.createContext("/api/tutor/internal/ocr-page", exchange -> {
            String secret = exchange.getRequestHeaders().getFirst(TenantHeaders.X_GATEWAY_SECRET);
            if (!GATEWAY_SECRET.equals(secret)) {
                exchange.sendResponseHeaders(403, -1);
                exchange.close();
                return;
            }
            ocrCalls.incrementAndGet();
            String reqBody = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            JsonNode reqJson = objectMapper.readTree(reqBody);
            int pageNum = reqJson.get("pageNumber").asInt();
            String mimeType = reqJson.get("mimeType").asString();
            String respJson = objectMapper.writeValueAsString(Map.of(
                    "text", "เนื้อหาจาก OCR (" + mimeType + ") หน้า " + pageNum
            ));
            byte[] respBytes = respJson.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, respBytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(respBytes);
            }
        });
        mockTutor.start();
        try {
            String baseUrl = "http://127.0.0.1:" + mockTutor.getAddress().getPort();
            TutorOcrClient ocrClient = new TutorOcrClient(baseUrl, GATEWAY_SECRET, objectMapper);
            MaterialTextExtractor extractor = new MaterialTextExtractor(ocrClient);

            // Scanned 2-page PDF -> GEMINI_OCR
            MaterialTextExtractor.ExtractionResult pdfOcr = extractor.extract(scannedPdf, "scanned.pdf", "application/pdf");
            assertThat(pdfOcr.extractionMethod()).isEqualTo("GEMINI_OCR");
            assertThat(pdfOcr.pageCount()).isEqualTo(2);
            assertThat(pdfOcr.extractedText()).contains("[หน้า 1]").contains("[หน้า 2]").contains("image/png");
            assertThat(ocrCalls.get()).isEqualTo(2);

            // Scanned 8-page PDF -> capped at 6 OCR pages
            ocrCalls.set(0);
            byte[] eightPageBlankPdf = createBlankPdf(8);
            MaterialTextExtractor.ExtractionResult cappedOcr = extractor.extract(eightPageBlankPdf, "long-scan.pdf", "application/pdf");
            assertThat(cappedOcr.extractionMethod()).isEqualTo("GEMINI_OCR");
            assertThat(cappedOcr.pageCount()).isEqualTo(8);
            assertThat(ocrCalls.get()).isEqualTo(6);

            // Image upload -> IMAGE_OCR
            ocrCalls.set(0);
            MaterialTextExtractor.ExtractionResult imgOcr = extractor.extract(pngBytes, "diagram.png", "image/png");
            assertThat(imgOcr.extractionMethod()).isEqualTo("IMAGE_OCR");
            assertThat(imgOcr.pageCount()).isEqualTo(1);
            assertThat(imgOcr.extractedText()).contains("เนื้อหาจาก OCR (image/png)");
            assertThat(ocrCalls.get()).isEqualTo(1);
        } finally {
            mockTutor.stop(0);
        }
    }

    @Test
    void assignmentsSubmissionsAiDraftFallbackGradingCsvExportDirectChatAndOverview() throws Exception {
        String schoolAdmin = jwt(500L, 5L, Role.SCHOOL_ADMIN, "admin.s5");
        String teacher = jwt(501L, 5L, Role.TEACHER, "teacher.s5");
        String student1 = jwt(502L, 5L, Role.STUDENT, "s5.69001");
        String student2 = jwt(503L, 5L, Role.STUDENT, "s5.69002");

        long classroomId = createClassroom(teacher, "คณิตศาสตร์ ม.4", "คณิตศาสตร์", "ม.4");
        bulkAddStudent(teacher, classroomId, 502L, "s5.69001", "ด.ช.นนท์", "69001");
        bulkAddStudent(teacher, classroomId, 503L, "s5.69002", "=SUM(A1:A2)", "69002"); // tests CSV formula escaping

        // Create assignment with past due date to verify LATE detection
        MvcResult asgRes = mockMvc.perform(post("/api/learning/classrooms/" + classroomId + "/assignments")
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "title", "แบบฝึกหัดฟังก์ชัน",
                                "instructions", "แสดงวิธีทำหาโดเมนและเรนจ์อย่างละเอียด",
                                "maxScore", 20.0,
                                "dueAt", Instant.now().minus(2, ChronoUnit.HOURS).toString()
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        long assignmentId = readJson(asgRes).get("id").asLong();

        // Student 1 submits with text + file attachment -> LATE
        MockMultipartFile workFile = new MockMultipartFile(
                "file", "solution.txt", "text/plain", "Domain = R, Range = [0, inf)".getBytes(StandardCharsets.UTF_8)
        );
        MvcResult subRes = mockMvc.perform(multipart("/api/learning/assignments/" + assignmentId + "/submit")
                        .file(workFile)
                        .param("textAnswer", "โดเมนคือจำนวนจริงทุกจำนวน และเรนจ์คือจำนวนจริงที่ไม่เป็นลบครับ")
                        .header("Authorization", "Bearer " + student1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("LATE"))
                .andExpect(jsonPath("$.hasFile").value(true))
                .andReturn();
        long submissionId = readJson(subRes).get("id").asLong();

        // Student 1 can download own submission file; Student 2 gets 403
        mockMvc.perform(get("/api/learning/submissions/" + submissionId + "/file")
                        .header("Authorization", "Bearer " + student1))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/learning/submissions/" + submissionId + "/file")
                        .header("Authorization", "Bearer " + student2))
                .andExpect(status().isForbidden());

        // Student 1 unsubmits before grading, then re-submits via JSON
        mockMvc.perform(delete("/api/learning/assignments/" + assignmentId + "/submit")
                        .header("Authorization", "Bearer " + student1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unsubmitted").value(true));

        MvcResult resubmitRes = mockMvc.perform(post("/api/learning/assignments/" + assignmentId + "/submit")
                        .header("Authorization", "Bearer " + student1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("textAnswer", "คำตอบฉบับปรับปรุง: โดเมนคือ R และเรนจ์คือ y >= 0 เนื่องจากกำลังสองไม่ติดลบ"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("LATE"))
                .andReturn();
        submissionId = readJson(resubmitRes).get("id").asLong();

        // Teacher gets full roster (1 LATE + 1 NOT_SUBMITTED); student gets only [own]
        mockMvc.perform(get("/api/learning/assignments/" + assignmentId + "/submissions")
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].status").value("LATE"))
                .andExpect(jsonPath("$[1].status").value("NOT_SUBMITTED"));

        mockMvc.perform(get("/api/learning/assignments/" + assignmentId + "/submissions")
                        .header("Authorization", "Bearer " + student1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));

        // AI draft feedback fallback (tutor-service offline -> structured Thai rubric with high-risk note)
        mockMvc.perform(post("/api/learning/submissions/" + submissionId + "/ai-draft-feedback")
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("linkedRiskScore", 78))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.aiDraftFeedback").value(org.hamcrest.Matchers.containsString("ร่างข้อเสนอแนะสำหรับครูผู้สอน")))
                .andExpect(jsonPath("$.aiDraftFeedback").value(org.hamcrest.Matchers.containsString("Risk Score: 78")));

        // Grade validation: score > maxScore -> 400
        mockMvc.perform(put("/api/learning/submissions/" + submissionId + "/grade")
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("score", 25.0, "teacherFeedback", "เกินคะแนนเต็ม"))))
                .andExpect(status().isBadRequest());

        // Grade valid score -> GRADED + student notified
        mockMvc.perform(put("/api/learning/submissions/" + submissionId + "/grade")
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("score", 18.5, "teacherFeedback", "อธิบายเหตุผลชัดเจนดีมาก"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("GRADED"))
                .andExpect(jsonPath("$.score").value(18.5));

        // After GRADED, student cannot edit or unsubmit (409)
        mockMvc.perform(post("/api/learning/assignments/" + assignmentId + "/submit")
                        .header("Authorization", "Bearer " + student1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("textAnswer", "แก้หลังตรวจ"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SUBMISSION_ALREADY_GRADED"));

        mockMvc.perform(delete("/api/learning/assignments/" + assignmentId + "/submit")
                        .header("Authorization", "Bearer " + student1))
                .andExpect(status().isConflict());

        // Export Grades CSV (UTF-8 BOM + Content-Disposition + formula escaping)
        MvcResult csvRes = mockMvc.perform(get("/api/learning/classrooms/" + classroomId + "/grades/export")
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"grades-classroom-" + classroomId + ".csv\""))
                .andReturn();
        String csvText = new String(csvRes.getResponse().getContentAsByteArray(), StandardCharsets.UTF_8);
        assertThat(csvText).startsWith("\uFEFFStudentCode,StudentUsername,StudentName");
        assertThat(csvText).contains("18.50");
        assertThat(csvText).contains("'=SUM(A1:A2)");

        // Direct Classroom Chat (Student multipart + Teacher JSON reply + attachment isolation)
        MockMultipartFile imgFile = new MockMultipartFile(
                "file", "question.png", "image/png", new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47}
        );
        MvcResult msg1Res = mockMvc.perform(multipart("/api/learning/classrooms/" + classroomId + "/messages")
                        .file(imgFile)
                        .param("message", "ครูครับ ข้อ 2 คิดยังไงครับ")
                        .header("Authorization", "Bearer " + student1))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.hasAttachment").value(true))
                .andReturn();
        long msg1Id = readJson(msg1Res).get("id").asLong();

        mockMvc.perform(post("/api/learning/classrooms/" + classroomId + "/messages")
                        .header("Authorization", "Bearer " + teacher)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("studentId", 502, "message", "ลองแยกตัวประกอบก่อนนะ"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.senderRole").value("TEACHER"));

        mockMvc.perform(get("/api/learning/classrooms/" + classroomId + "/messages")
                        .header("Authorization", "Bearer " + student1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));

        // Student 2 sees empty thread and gets 403 on Student 1's attachment
        mockMvc.perform(get("/api/learning/classrooms/" + classroomId + "/messages")
                        .header("Authorization", "Bearer " + student2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        mockMvc.perform(get("/api/learning/messages/" + msg1Id + "/attachment")
                        .header("Authorization", "Bearer " + student2))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/learning/messages/" + msg1Id + "/attachment")
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isOk());

        // Internal high-risk alert notification + School Overview + mark read
        mockMvc.perform(post("/api/learning/internal/notifications")
                        .header(TenantHeaders.X_GATEWAY_SECRET, GATEWAY_SECRET)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "schoolId", 5,
                                "recipientUserId", 501,
                                "type", "HIGH_RISK_ALERT",
                                "title", "แจ้งเตือนความเสี่ยงสูง",
                                "body", "นักเรียนขอเฉลยโดยตรงในห้องคณิตศาสตร์",
                                "linkPath", "/teacher/analytics"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("HIGH_RISK_ALERT"));

        mockMvc.perform(get("/api/learning/school/overview")
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/learning/school/overview")
                        .header("Authorization", "Bearer " + schoolAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.schoolId").value(5))
                .andExpect(jsonPath("$.totalClassrooms").value(1))
                .andExpect(jsonPath("$.totalAssignments").value(1))
                .andExpect(jsonPath("$.totalSubmissions").value(1))
                .andExpect(jsonPath("$.gradedSubmissions").value(1))
                .andExpect(jsonPath("$.highRiskAlertsCount").value(1));

        // Teacher marks all notifications read
        mockMvc.perform(put("/api/learning/notifications/read-all")
                        .header("Authorization", "Bearer " + teacher))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.updatedCount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(2)));
    }

    private long createClassroom(String teacherToken, String name, String subject, String grade) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/learning/classrooms")
                        .header("Authorization", "Bearer " + teacherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("name", name, "subject", subject, "gradeLevel", grade))))
                .andExpect(status().isCreated())
                .andReturn();
        return readJson(res).get("id").asLong();
    }

    private void bulkAddStudent(String teacherToken, long classroomId, long userId, String username, String displayName, String code) throws Exception {
        mockMvc.perform(post("/api/learning/classrooms/" + classroomId + "/members")
                        .header("Authorization", "Bearer " + teacherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("students", List.of(
                                Map.of("userId", userId, "username", username, "displayName", displayName, "studentCode", code)
                        )))))
                .andExpect(status().isOk());
    }

    private static byte[] createSamplePdf(String page1Text, String page2Text) throws Exception {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            PDType1Font font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            for (String text : List.of(page1Text, page2Text)) {
                PDPage page = new PDPage();
                doc.addPage(page);
                try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                    cs.beginText();
                    cs.setFont(font, 12);
                    cs.newLineAtOffset(50, 700);
                    cs.showText(text);
                    cs.endText();
                }
            }
            doc.save(baos);
            return baos.toByteArray();
        }
    }

    private static byte[] createBlankPdf(int pageCount) throws Exception {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            for (int i = 0; i < pageCount; i++) {
                doc.addPage(new PDPage());
            }
            doc.save(baos);
            return baos.toByteArray();
        }
    }

    private String jwt(long userId, Long schoolId, Role role, String username) {
        return JwtTokenUtil.issueToken(userId, schoolId, username, role, 1, AUTH_SECRET, 3600);
    }

    private String json(Object obj) throws Exception {
        return objectMapper.writeValueAsString(obj);
    }

    private JsonNode readJson(MvcResult res) throws Exception {
        return objectMapper.readTree(res.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }
}
