package th.ac.mju.itsci.learnzy.identity;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:identitytest;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "learnzy.auth.secret=test-secret-key-for-identity-school-service-2026",
        "learnzy.seed.sysadmin-password=Admin@1234"
})
class IdentitySchoolServiceTests {

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private ObjectMapper objectMapper;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext).build();
    }

    @Test
    void fullMultiSchoolIdentityWorkflowAndTenantIsolation() throws Exception {
        // 1. Seeded SYSTEM_ADMIN login (via username and email) & starter curriculum presets
        String sysAdminToken = login("sysadmin", "Admin@1234");
        String sysAdminTokenViaEmail = login("sysadmin@learnzy.local", "Admin@1234");
        assertThat(sysAdminTokenViaEmail).isNotBlank();

        MvcResult presetsRes = mockMvc.perform(get("/api/system-admin/curriculum-presets")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode presets = objectMapper.readTree(presetsRes.getResponse().getContentAsString());
        assertThat(presets.size()).isGreaterThanOrEqualTo(3);

        // Create, update, and delete a custom curriculum preset
        MvcResult createdPresetRes = mockMvc.perform(post("/api/system-admin/curriculum-presets")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "presetKey", "chemistry-m5",
                                "subjectName", "เคมี",
                                "gradeLevel", "ม.5",
                                "lessonScope", "ปริมาณสารสัมพันธ์และแก๊ส",
                                "learningObjectives", "คำนวณโมลและความเข้มข้นได้"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.presetKey").value("chemistry-m5"))
                .andReturn();
        long presetId = objectMapper.readTree(createdPresetRes.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(put("/api/system-admin/curriculum-presets/" + presetId)
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("gradeLevel", "ม.5-ม.6"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.gradeLevel").value("ม.5-ม.6"));

        mockMvc.perform(delete("/api/system-admin/curriculum-presets/" + presetId)
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(true));

        // 2. Create 2 schools: MJU01 (tight maxStudents=3 for quota test) and CMU02
        long mjuSchoolId = createSchool(sysAdminToken, "MJU01", "โรงเรียนสาธิตแม่โจ้", 3, 5000);
        long cmuSchoolId = createSchool(sysAdminToken, "CMU02", "โรงเรียนสาธิตเชียงใหม่", 50, 8000);

        // Grant SCHOOL_ADMIN to each school
        JsonNode mjuAdminCreated = createSchoolAdmin(sysAdminToken, mjuSchoolId, "admin@mju01.ac.th", "ผอ.แม่โจ้", "MjuAdmin@1");
        long mjuAdminId = mjuAdminCreated.get("user").get("id").asLong();
        JsonNode cmuAdminCreated = createSchoolAdmin(sysAdminToken, cmuSchoolId, "admin@cmu02.ac.th", "ผอ.เชียงใหม่", "CmuAdmin@1");
        long cmuAdminId = cmuAdminCreated.get("user").get("id").asLong();
        assertThat(cmuAdminId).isPositive();

        // Login as MJU01 admin, then suspend & verify token is immediately revoked (401)
        String mjuAdminOldToken = login("admin@mju01.ac.th", "MjuAdmin@1");
        mockMvc.perform(get("/api/school/info")
                        .header("Authorization", "Bearer " + mjuAdminOldToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.schoolCode").value("MJU01"));

        mockMvc.perform(put("/api/system-admin/schools/" + mjuSchoolId + "/admins/" + mjuAdminId + "/status")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("status", "SUSPENDED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUSPENDED"));

        mockMvc.perform(get("/api/school/info")
                        .header("Authorization", "Bearer " + mjuAdminOldToken))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("TOKEN_REVOKED"));

        // Re-activate MJU01 admin & login fresh
        mockMvc.perform(put("/api/system-admin/schools/" + mjuSchoolId + "/admins/" + mjuAdminId + "/status")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("status", "ACTIVE"))))
                .andExpect(status().isOk());

        String mjuAdminToken = login("admin@mju01.ac.th", "MjuAdmin@1");
        String cmuAdminToken = login("admin@cmu02.ac.th", "CmuAdmin@1");

        // 3. Academic Terms: all 3 statuses (ACTIVE, READ_ONLY, HIDDEN)
        long mjuTermId = createTerm(mjuAdminToken, "2569", 1, "ACTIVE");
        long cmuTermId = createTerm(cmuAdminToken, "2569", 1, "ACTIVE");

        mockMvc.perform(put("/api/school/terms/" + mjuTermId)
                        .header("Authorization", "Bearer " + mjuAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("status", "READ_ONLY"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("READ_ONLY"));

        mockMvc.perform(put("/api/school/terms/" + mjuTermId)
                        .header("Authorization", "Bearer " + mjuAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("status", "HIDDEN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("HIDDEN"));

        mockMvc.perform(put("/api/school/terms/" + mjuTermId)
                        .header("Authorization", "Bearer " + mjuAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("status", "ACTIVE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        mockMvc.perform(get("/api/school/stats")
                        .header("Authorization", "Bearer " + mjuAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.schoolCode").value("MJU01"))
                .andExpect(jsonPath("$.activeTermLabel").value("2569/1"));

        // 4. Create teachers in MJU01 and CMU02
        long mjuTeacherId = createSchoolTeacher(mjuAdminToken, "teacher1@mju01.ac.th", "ครูสมชาย", "Teacher@1");
        long cmuTeacherId = createSchoolTeacher(cmuAdminToken, "teacher1@cmu02.ac.th", "ครูสมหญิง", "Teacher@2");
        assertThat(mjuTeacherId).isPositive();

        // Cross-school tenant isolation: MJU01 admin CANNOT modify/delete/reset CMU02 user or CMU02 term
        mockMvc.perform(put("/api/school/users/" + cmuTeacherId)
                        .header("Authorization", "Bearer " + mjuAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("displayName", "Hacked"))))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/school/users/" + cmuTeacherId)
                        .header("Authorization", "Bearer " + mjuAdminToken))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/school/users/" + cmuTeacherId + "/reset-password")
                        .header("Authorization", "Bearer " + mjuAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("newPassword", "Hacked@123"))))
                .andExpect(status().isNotFound());

        mockMvc.perform(put("/api/school/terms/" + cmuTermId)
                        .header("Authorization", "Bearer " + mjuAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("status", "HIDDEN"))))
                .andExpect(status().isNotFound());

        // MJU01 audit logs must NEVER leak CMU02 records
        MvcResult mjuLogsRes = mockMvc.perform(get("/api/school/audit-logs")
                        .header("Authorization", "Bearer " + mjuAdminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode mjuLogs = objectMapper.readTree(mjuLogsRes.getResponse().getContentAsString());
        assertThat(mjuLogs.size()).isGreaterThan(0);
        for (JsonNode entry : mjuLogs) {
            assertThat(entry.get("schoolId").asLong()).isEqualTo(mjuSchoolId);
        }

        // 5. Teacher Generate Student Users — Smart Upsert & zero cross-school Student ID collision
        String mjuTeacherToken = login("teacher1@mju01.ac.th", "Teacher@1");
        String cmuTeacherToken = login("teacher1@cmu02.ac.th", "Teacher@2");

        // Role guard checks: teacher/student cannot access system-admin or school-admin routes
        mockMvc.perform(get("/api/system-admin/schools"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/system-admin/schools")
                        .header("Authorization", "Bearer " + mjuTeacherToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/school/users")
                        .header("Authorization", "Bearer " + mjuTeacherToken))
                .andExpect(status().isForbidden());

        // First generate in MJU01: creates mju01.69001
        MvcResult gen1Res = mockMvc.perform(post("/api/teacher/students/generate")
                        .header("Authorization", "Bearer " + mjuTeacherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "defaultPassword", "Init@1234",
                                "students", List.of(
                                        Map.of("studentCode", "69001", "displayName", "ด.ช.ต้นกล้า", "gradeLevel", "ม.4/1")
                                )
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdCount").value(1))
                .andExpect(jsonPath("$.existingCount").value(0))
                .andExpect(jsonPath("$.students[0].username").value("mju01.69001"))
                .andExpect(jsonPath("$.students[0].created").value(true))
                .andExpect(jsonPath("$.students[0].initialPassword").value("Init@1234"))
                .andReturn();
        long mjuStudent1Id = objectMapper.readTree(gen1Res.getResponse().getContentAsString())
                .get("students").get(0).get("userId").asLong();

        // Student mju01.69001 logs in, updates profile, and changes password to Custom@999
        String studentToken = login("mju01.69001", "Init@1234");
        mockMvc.perform(get("/api/teacher/students")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/auth/me")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("interests", "ฟิสิกส์อวกาศ, หุ่นยนต์"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.interests").value("ฟิสิกส์อวกาศ, หุ่นยนต์"));

        MvcResult pwChangeRes = mockMvc.perform(put("/api/auth/password")
                        .header("Authorization", "Bearer " + studentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("currentPassword", "Init@1234", "newPassword", "Custom@999"))))
                .andExpect(status().isOk())
                .andReturn();
        String refreshedStudentToken = objectMapper.readTree(pwChangeRes.getResponse().getContentAsString())
                .get("token").asString();

        // Old token before password change is revoked
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + studentToken))
                .andExpect(status().isUnauthorized());

        // Second generate in MJU01 with 69001 (existing) + 69002 (new) -> Smart Upsert preserves 69001's password!
        mockMvc.perform(post("/api/teacher/students/generate")
                        .header("Authorization", "Bearer " + mjuTeacherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "defaultPassword", "ShouldNotOverwrite",
                                "students", List.of(
                                        Map.of("studentCode", "69001", "displayName", "ด.ช.ต้นกล้า", "gradeLevel", "ม.4/1"),
                                        Map.of("studentCode", "69002", "displayName", "ด.ญ.มะลิ", "gradeLevel", "ม.4/1")
                                )
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdCount").value(1))
                .andExpect(jsonPath("$.existingCount").value(1))
                .andExpect(jsonPath("$.students[0].username").value("mju01.69001"))
                .andExpect(jsonPath("$.students[0].created").value(false))
                .andExpect(jsonPath("$.students[0].initialPassword").isEmpty())
                .andExpect(jsonPath("$.students[1].username").value("mju01.69002"))
                .andExpect(jsonPath("$.students[1].created").value(true));

        // Verify mju01.69001 still logs in with Custom@999 (NOT overwritten!)
        String stillValidLogin = login("mju01.69001", "Custom@999");
        assertThat(stillValidLogin).isNotBlank();

        // Logout revokes student token
        mockMvc.perform(post("/api/auth/logout")
                        .header("Authorization", "Bearer " + refreshedStudentToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + refreshedStudentToken))
                .andExpect(status().isUnauthorized());

        // CMU02 independently generates studentCode 69001 -> cmu02.69001 with ZERO Student ID collision!
        MvcResult cmuGenRes = mockMvc.perform(post("/api/teacher/students/generate")
                        .header("Authorization", "Bearer " + cmuTeacherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "defaultPassword", "CmuStu@123",
                                "students", List.of(
                                        Map.of("studentCode", "69001", "displayName", "นักเรียนเชียงใหม่", "gradeLevel", "ม.5/2")
                                )
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdCount").value(1))
                .andExpect(jsonPath("$.students[0].username").value("cmu02.69001"))
                .andReturn();
        long cmuStudent1Id = objectMapper.readTree(cmuGenRes.getResponse().getContentAsString())
                .get("students").get(0).get("userId").asLong();

        // Teacher in MJU01 cannot reset password of CMU02 student (404) or MJU01 teacher (403)
        mockMvc.perform(post("/api/teacher/students/" + cmuStudent1Id + "/reset-password")
                        .header("Authorization", "Bearer " + mjuTeacherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("newPassword", "Reset@123"))))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/teacher/students/" + mjuTeacherId + "/reset-password")
                        .header("Authorization", "Bearer " + mjuTeacherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("newPassword", "Reset@123"))))
                .andExpect(status().isForbidden());

        // Teacher in MJU01 CAN reset password of own school's student
        mockMvc.perform(post("/api/teacher/students/" + mjuStudent1Id + "/reset-password")
                        .header("Authorization", "Bearer " + mjuTeacherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("newPassword", "TeacherReset@1"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.newPassword").value("TeacherReset@1"));
        assertThat(login("mju01.69001", "TeacherReset@1")).isNotBlank();

        // 6. Bulk CSV Import in MJU01 (Students: reuses 69001 + creates 69003 -> reaches maxStudents=3 cap!)
        String studentCsv = """
                studentCode,displayName,gradeLevel
                69001,ด.ช.ต้นกล้า,ม.4/1
                69003,ด.ช.ก้อง,ม.4/2
                """;
        mockMvc.perform(post("/api/school/users/import-csv")
                        .header("Authorization", "Bearer " + mjuAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "role", "STUDENT",
                                "csvText", studentCsv,
                                "defaultPassword", "CsvPass@1"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdCount").value(1))
                .andExpect(jsonPath("$.existingCount").value(1))
                .andExpect(jsonPath("$.items[1].username").value("mju01.69003"));

        // Verify CSV student login works
        assertThat(login("mju01.69003", "CsvPass@1")).isNotBlank();

        // Bulk CSV Import for TEACHER (reuses teacher1@mju01.ac.th + creates teacher2@mju01.ac.th)
        String teacherCsv = """
                email,displayName,titlePrefix
                teacher1@mju01.ac.th,ครูสมชาย,ครู
                teacher2@mju01.ac.th,ครูดารา,อาจารย์
                """;
        mockMvc.perform(post("/api/school/users/import-csv")
                        .header("Authorization", "Bearer " + mjuAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "role", "TEACHER",
                                "csvText", teacherCsv,
                                "defaultPassword", "CsvTeach@1"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.createdCount").value(1))
                .andExpect(jsonPath("$.existingCount").value(1))
                .andExpect(jsonPath("$.items[1].username").value("teacher2@mju01.ac.th"));
        assertThat(login("teacher2@mju01.ac.th", "CsvTeach@1")).isNotBlank();

        // 7. Enforce maxStudents=3 quota cap (4th student in MJU01 must fail with 409)
        mockMvc.perform(post("/api/teacher/students/generate")
                        .header("Authorization", "Bearer " + mjuTeacherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "students", List.of(
                                        Map.of("studentCode", "69004", "displayName", "เกินโควตา", "gradeLevel", "ม.4/2")
                                )
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SCHOOL_STUDENT_QUOTA_EXCEEDED"));

        mockMvc.perform(post("/api/school/users")
                        .header("Authorization", "Bearer " + mjuAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "role", "STUDENT",
                                "studentCode", "69004",
                                "displayName", "เกินโควตา"
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SCHOOL_STUDENT_QUOTA_EXCEEDED"));

        // 8. System Admin resets MJU01 admin password -> revokes old token & new password works
        mockMvc.perform(post("/api/system-admin/schools/" + mjuSchoolId + "/admins/" + mjuAdminId + "/reset-password")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("newPassword", "SysReset@99"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.newPassword").value("SysReset@99"));
        mockMvc.perform(get("/api/school/info")
                        .header("Authorization", "Bearer " + mjuAdminToken))
                .andExpect(status().isUnauthorized());
        assertThat(login("admin@mju01.ac.th", "SysReset@99")).isNotBlank();

        // 9. System Admin stats, audit logs, and suspending CMU02 blocks CMU02 admin immediately
        mockMvc.perform(get("/api/system-admin/stats")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalSchools").value(2))
                .andExpect(jsonPath("$.activeSchools").value(2))
                .andExpect(jsonPath("$.totalSchoolAdmins").value(2))
                .andExpect(jsonPath("$.totalTeachers").value(3))
                .andExpect(jsonPath("$.totalStudents").value(4));

        MvcResult sysLogsRes = mockMvc.perform(get("/api/system-admin/audit-logs")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(objectMapper.readTree(sysLogsRes.getResponse().getContentAsString()).size())
                .isGreaterThanOrEqualTo(5);

        mockMvc.perform(put("/api/system-admin/schools/" + cmuSchoolId)
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("status", "SUSPENDED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUSPENDED"));

        mockMvc.perform(get("/api/school/info")
                        .header("Authorization", "Bearer " + cmuAdminToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SCHOOL_SUSPENDED"));
    }

    @Test
    void updateAvatarShouldPersistValidateAndClear() throws Exception {
        // Requires authentication
        mockMvc.perform(put("/api/auth/avatar")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("avatarUrl", "data:image/png;base64,iVBORw0KGgo="))))
                .andExpect(status().isUnauthorized());

        String sysAdminToken = login("sysadmin", "Admin@1234");
        String pngAvatar = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
        String upperCaseWebpAvatar = "DATA:IMAGE/WEBP;BASE64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";

        // Set valid PNG avatar and verify persistence on GET /api/auth/me
        mockMvc.perform(put("/api/auth/avatar")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("avatarUrl", pngAvatar))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").value(pngAvatar));

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").value(pngAvatar));

        // Case-insensitive WEBP prefix is accepted
        mockMvc.perform(put("/api/auth/avatar")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("avatarUrl", "  " + upperCaseWebpAvatar + "  "))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").value(upperCaseWebpAvatar));

        // Reject invalid scheme / disallowed MIME types with 400 INVALID_AVATAR
        for (String invalid : List.of(
                "https://example.com/avatar.png",
                "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
                "data:text/html;base64,PHNjcmlwdD48L3NjcmlwdD4=",
                "not-a-data-url"
        )) {
            mockMvc.perform(put("/api/auth/avatar")
                            .header("Authorization", "Bearer " + sysAdminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("avatarUrl", invalid))))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_AVATAR"));
        }

        // Reject oversized (> 350,000 chars) data URL with 400 INVALID_AVATAR
        String oversized = "data:image/jpeg;base64," + "A".repeat(350_000);
        mockMvc.perform(put("/api/auth/avatar")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("avatarUrl", oversized))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_AVATAR"));

        // Blank clears avatarUrl to null and persists on GET /api/auth/me
        mockMvc.perform(put("/api/auth/avatar")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("avatarUrl", "   "))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").doesNotExist());

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").doesNotExist());
    }

    private String login(String identifier, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("identifier", identifier, "password", password))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asString();
    }

    private long createSchool(String sysAdminToken, String code, String name, int maxStudents, int dailyLimit) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/system-admin/schools")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "schoolCode", code,
                                "name", name,
                                "maxStudents", maxStudents,
                                "dailyMessageLimit", dailyLimit
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.schoolCode").value(code))
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private JsonNode createSchoolAdmin(String sysAdminToken, long schoolId, String email, String displayName, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/system-admin/schools/" + schoolId + "/admins")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "email", email,
                                "displayName", displayName,
                                "password", password
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.role").value("SCHOOL_ADMIN"))
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    private long createTerm(String schoolAdminToken, String yearLabel, int termNo, String status) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/school/terms")
                        .header("Authorization", "Bearer " + schoolAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "yearLabel", yearLabel,
                                "termNo", termNo,
                                "status", status
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private long createSchoolTeacher(String schoolAdminToken, String email, String displayName, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/school/users")
                        .header("Authorization", "Bearer " + schoolAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "role", "TEACHER",
                                "email", email,
                                "displayName", displayName,
                                "titlePrefix", "ครู",
                                "password", password
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.role").value("TEACHER"))
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("user").get("id").asLong();
    }

    private String json(Object obj) throws Exception {
        return objectMapper.writeValueAsString(obj);
    }
}
