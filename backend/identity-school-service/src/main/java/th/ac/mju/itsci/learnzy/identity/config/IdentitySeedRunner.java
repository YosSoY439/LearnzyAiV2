package th.ac.mju.itsci.learnzy.identity.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import th.ac.mju.itsci.learnzy.common.PasswordUtil;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.identity.entity.AccountStatus;
import th.ac.mju.itsci.learnzy.identity.entity.CurriculumPreset;
import th.ac.mju.itsci.learnzy.identity.entity.UserAccount;
import th.ac.mju.itsci.learnzy.identity.repository.CurriculumPresetRepository;
import th.ac.mju.itsci.learnzy.identity.repository.UserAccountRepository;

import java.util.List;
import java.util.Locale;

@Component
public class IdentitySeedRunner implements ApplicationRunner {

    private final UserAccountRepository userAccountRepository;
    private final CurriculumPresetRepository curriculumPresetRepository;
    private final String sysadminEmail;
    private final String sysadminUsername;
    private final String sysadminPassword;

    public IdentitySeedRunner(
            UserAccountRepository userAccountRepository,
            CurriculumPresetRepository curriculumPresetRepository,
            @Value("${learnzy.seed.sysadmin-email:sysadmin@learnzy.local}") String sysadminEmail,
            @Value("${learnzy.seed.sysadmin-username:sysadmin}") String sysadminUsername,
            @Value("${learnzy.seed.sysadmin-password:Admin@1234}") String sysadminPassword
    ) {
        this.userAccountRepository = userAccountRepository;
        this.curriculumPresetRepository = curriculumPresetRepository;
        this.sysadminEmail = sysadminEmail;
        this.sysadminUsername = sysadminUsername;
        this.sysadminPassword = sysadminPassword;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        seedSystemAdmin();
        seedCurriculumPresets();
    }

    private void seedSystemAdmin() {
        String normalizedUsername = sysadminUsername.trim().toLowerCase(Locale.ROOT);
        String normalizedEmail = sysadminEmail.trim().toLowerCase(Locale.ROOT);
        boolean exists = userAccountRepository.existsByUsernameIgnoreCase(normalizedUsername)
                || userAccountRepository.existsByEmailIgnoreCase(normalizedEmail);
        if (exists) {
            return;
        }
        UserAccount admin = new UserAccount();
        admin.setSchoolId(null);
        admin.setUsername(normalizedUsername);
        admin.setEmail(normalizedEmail);
        admin.setPasswordHash(PasswordUtil.hashPassword(sysadminPassword));
        admin.setDisplayName("ผู้ดูแลระบบหลัก (System Admin)");
        admin.setRole(Role.SYSTEM_ADMIN);
        admin.setStatus(AccountStatus.ACTIVE);
        userAccountRepository.save(admin);
    }

    private void seedCurriculumPresets() {
        if (curriculumPresetRepository.count() > 0) {
            return;
        }
        List<CurriculumPreset> starters = List.of(
                buildPreset(
                        "physics-m4-m6",
                        "ฟิสิกส์",
                        "ม.4-ม.6",
                        "การเคลื่อนที่แนวตรง กฎการเคลื่อนที่ของนิวตัน งานและพลังงาน โมเมนตัม คลื่น แสง และไฟฟ้ากระแสตรง",
                        "อธิบายหลักการทางฟิสิกส์ วิเคราะห์สถานการณ์ปัญหา และคำนวณปริมาณที่เกี่ยวข้องได้อย่างถูกต้องตามแนวทางสืบเสาะ",
                        "หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พ.ศ. 2551 (ฉบับปรับปรุง พ.ศ. 2560) กลุ่มสาระวิทยาศาสตร์และเทคโนโลยี"
                ),
                buildPreset(
                        "math-m4-m6",
                        "คณิตศาสตร์",
                        "ม.4-ม.6",
                        "เซต ตรรกศาสตร์ จำนวนจริง ฟังก์ชัน เอกซ์โพเนนเชียลและลอการิทึม แคลคูลัสเบื้องต้น สถิติ และความน่าจะเป็น",
                        "ให้เหตุผลทางคณิตศาสตร์ เชื่อมโยงความรู้เพื่อแก้โจทย์ปัญหา และตีความผลลัพธ์เชิงปริมาณได้อย่างสมเหตุสมผล",
                        "หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พ.ศ. 2551 (ฉบับปรับปรุง พ.ศ. 2560) กลุ่มสาระคณิตศาสตร์"
                ),
                buildPreset(
                        "science-m1-m3",
                        "วิทยาศาสตร์",
                        "ม.1-ม.3",
                        "สารและสมบัติของสาร เซลล์สิ่งมีชีวิต แรงและการเคลื่อนที่ พลังงานความร้อน ไฟฟ้าเบื้องต้น และระบบนิเวศ",
                        "สังเกต ตั้งสมมติฐาน อธิบายปรากฏการณ์ทางธรรมชาติรอบตัว และประยุกต์ใช้กระบวนการทางวิทยาศาสตร์ในชีวิตประจำวัน",
                        "หลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน พ.ศ. 2551 (ฉบับปรับปรุง พ.ศ. 2560) กลุ่มสาระวิทยาศาสตร์และเทคโนโลยี"
                )
        );
        curriculumPresetRepository.saveAll(starters);
    }

    private CurriculumPreset buildPreset(
            String key,
            String subject,
            String grade,
            String scope,
            String objectives,
            String reference
    ) {
        CurriculumPreset p = new CurriculumPreset();
        p.setPresetKey(key);
        p.setSubjectName(subject);
        p.setGradeLevel(grade);
        p.setLessonScope(scope);
        p.setLearningObjectives(objectives);
        p.setCurriculumReference(reference);
        return p;
    }
}
