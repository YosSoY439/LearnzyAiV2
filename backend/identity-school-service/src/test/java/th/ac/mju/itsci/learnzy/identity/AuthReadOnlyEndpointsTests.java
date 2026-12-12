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
        "spring.datasource.url=jdbc:h2:mem:identityauthtest;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "learnzy.auth.secret=test-secret-key-for-auth-readonly-endpoints-2026",
        "learnzy.seed.sysadmin-password=Admin@1234"
})
class AuthReadOnlyEndpointsTests {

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
    void authReadOnlyEndpointsShouldEnforceRolesTermVisibilityAndSchoolIsolation() throws Exception {
        String sysAdminToken = login("sysadmin", "Admin@1234");
        long schoolAId = createSchool(sysAdminToken, "AUTH01", "โรงเรียนทดสอบ 1");
        long schoolBId = createSchool(sysAdminToken, "AUTH02", "โรงเรียนทดสอบ 2");

        createSchoolAdmin(sysAdminToken, schoolAId, "admin@auth01.ac.th", "ผอ.1", "AuthAdmin@1");
        createSchoolAdmin(sysAdminToken, schoolBId, "admin@auth02.ac.th", "ผอ.2", "AuthAdmin@2");
        String schoolAAdminToken = login("admin@auth01.ac.th", "AuthAdmin@1");
        String schoolBAdminToken = login("admin@auth02.ac.th", "AuthAdmin@2");

        createTerm(schoolAAdminToken, "2569", 1, "ACTIVE");
        createTerm(schoolAAdminToken, "2568", 2, "READ_ONLY");
        createTerm(schoolAAdminToken, "2568", 1, "HIDDEN");
        createTerm(schoolBAdminToken, "2569", 1, "ACTIVE");

        createSchoolTeacher(schoolAAdminToken, "teacher@auth01.ac.th", "ครูทดสอบ 1", "AuthTeach@1");
        createSchoolTeacher(schoolBAdminToken, "teacher@auth02.ac.th", "ครูทดสอบ 2", "AuthTeach@2");
        String teacherAToken = login("teacher@auth01.ac.th", "AuthTeach@1");

        MvcResult genRes = mockMvc.perform(post("/api/teacher/students/generate")
                        .header("Authorization", "Bearer " + teacherAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "defaultPassword", "AuthStu@1",
                                "students", List.of(
                                        Map.of("studentCode", "90001", "displayName", "นักเรียนที่ 1", "gradeLevel", "ม.4/1"),
                                        Map.of("studentCode", "90002", "displayName", "นักเรียนถูกระงับ", "gradeLevel", "ม.4/1")
                                )
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        long suspendedStudentId = objectMapper.readTree(genRes.getResponse().getContentAsString())
                .get("students").get(1).get("userId").asLong();

        // Suspend second student so /api/auth/school-users must exclude suspended users
        mockMvc.perform(put("/api/school/users/" + suspendedStudentId)
                        .header("Authorization", "Bearer " + schoolAAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("status", "SUSPENDED"))))
                .andExpect(status().isOk());

        String studentAToken = login("auth01.90001", "AuthStu@1");

        // 1. GET /api/auth/presets -> allowed for TEACHER, SCHOOL_ADMIN, SYSTEM_ADMIN; 403 for STUDENT; 401 unauthenticated
        mockMvc.perform(get("/api/auth/presets"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/auth/presets")
                        .header("Authorization", "Bearer " + studentAToken))
                .andExpect(status().isForbidden());

        for (String token : List.of(teacherAToken, schoolAAdminToken, sysAdminToken)) {
            MvcResult res = mockMvc.perform(get("/api/auth/presets")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andReturn();
            JsonNode presets = objectMapper.readTree(res.getResponse().getContentAsString());
            assertThat(presets.size()).isGreaterThanOrEqualTo(3);
            assertThat(presets.get(0).get("presetKey").asString()).isNotBlank();
            assertThat(presets.get(0).get("subjectName").asString()).isNotBlank();
        }

        // 2. GET /api/auth/terms -> SCHOOL_ADMIN sees all 3 (incl. HIDDEN); TEACHER & STUDENT see 2 (excl. HIDDEN); SYSTEM_ADMIN -> 403
        mockMvc.perform(get("/api/auth/terms")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isForbidden());

        MvcResult adminTermsRes = mockMvc.perform(get("/api/auth/terms")
                        .header("Authorization", "Bearer " + schoolAAdminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode adminTerms = objectMapper.readTree(adminTermsRes.getResponse().getContentAsString());
        assertThat(adminTerms.size()).isEqualTo(3);
        for (JsonNode t : adminTerms) {
            assertThat(t.get("schoolId").asLong()).isEqualTo(schoolAId);
        }

        for (String token : List.of(teacherAToken, studentAToken)) {
            MvcResult res = mockMvc.perform(get("/api/auth/terms")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andReturn();
            JsonNode terms = objectMapper.readTree(res.getResponse().getContentAsString());
            assertThat(terms.size()).isEqualTo(2);
            for (JsonNode t : terms) {
                assertThat(t.get("schoolId").asLong()).isEqualTo(schoolAId);
                assertThat(t.get("status").asString()).isNotEqualTo("HIDDEN");
            }
        }

        // 3. GET /api/auth/school-users -> TEACHER & SCHOOL_ADMIN get active users in own school (optional role filter); STUDENT/SYSTEM_ADMIN -> 403
        mockMvc.perform(get("/api/auth/school-users")
                        .header("Authorization", "Bearer " + studentAToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/auth/school-users")
                        .header("Authorization", "Bearer " + sysAdminToken))
                .andExpect(status().isForbidden());

        MvcResult teacherStudentsRes = mockMvc.perform(get("/api/auth/school-users")
                        .param("role", "STUDENT")
                        .header("Authorization", "Bearer " + teacherAToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode activeStudents = objectMapper.readTree(teacherStudentsRes.getResponse().getContentAsString());
        assertThat(activeStudents.size()).isEqualTo(1);
        assertThat(activeStudents.get(0).get("username").asString()).isEqualTo("auth01.90001");
        assertThat(activeStudents.get(0).get("status").asString()).isEqualTo("ACTIVE");
        assertThat(activeStudents.get(0).get("schoolId").asLong()).isEqualTo(schoolAId);

        MvcResult allActiveRes = mockMvc.perform(get("/api/auth/school-users")
                        .header("Authorization", "Bearer " + schoolAAdminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode allActive = objectMapper.readTree(allActiveRes.getResponse().getContentAsString());
        // 1 active school admin + 1 active teacher + 1 active student = 3 (suspended student & school B users excluded)
        assertThat(allActive.size()).isEqualTo(3);
        for (JsonNode u : allActive) {
            assertThat(u.get("schoolId").asLong()).isEqualTo(schoolAId);
            assertThat(u.get("status").asString()).isEqualTo("ACTIVE");
        }
    }

    private String login(String identifier, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("identifier", identifier, "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asString();
    }

    private long createSchool(String sysAdminToken, String code, String name) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/system-admin/schools")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "schoolCode", code,
                                "name", name,
                                "maxStudents", 100,
                                "dailyMessageLimit", 5000
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asLong();
    }

    private void createSchoolAdmin(String sysAdminToken, long schoolId, String email, String displayName, String password) throws Exception {
        mockMvc.perform(post("/api/system-admin/schools/" + schoolId + "/admins")
                        .header("Authorization", "Bearer " + sysAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "email", email,
                                "displayName", displayName,
                                "password", password
                        ))))
                .andExpect(status().isCreated());
    }

    private void createTerm(String schoolAdminToken, String yearLabel, int termNo, String status) throws Exception {
        mockMvc.perform(post("/api/school/terms")
                        .header("Authorization", "Bearer " + schoolAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "yearLabel", yearLabel,
                                "termNo", termNo,
                                "status", status
                        ))))
                .andExpect(status().isCreated());
    }

    private void createSchoolTeacher(String schoolAdminToken, String email, String displayName, String password) throws Exception {
        mockMvc.perform(post("/api/school/users")
                        .header("Authorization", "Bearer " + schoolAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "role", "TEACHER",
                                "email", email,
                                "displayName", displayName,
                                "titlePrefix", "ครู",
                                "password", password
                        ))))
                .andExpect(status().isCreated());
    }

    private String json(Object obj) throws Exception {
        return objectMapper.writeValueAsString(obj);
    }
}
