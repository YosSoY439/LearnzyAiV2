package th.ac.mju.itsci.learnzy.identity.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import th.ac.mju.itsci.learnzy.common.PasswordUtil;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.identity.dto.IdentityDtos.*;
import th.ac.mju.itsci.learnzy.identity.entity.AccountStatus;
import th.ac.mju.itsci.learnzy.identity.entity.School;
import th.ac.mju.itsci.learnzy.identity.entity.UserAccount;
import th.ac.mju.itsci.learnzy.identity.exception.ApiException;
import th.ac.mju.itsci.learnzy.identity.repository.UserAccountRepository;
import th.ac.mju.itsci.learnzy.identity.security.IdentityAuthHelper;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Service
public class StudentProvisioningService {

    private final UserAccountRepository userAccountRepository;

    public StudentProvisioningService(UserAccountRepository userAccountRepository) {
        this.userAccountRepository = userAccountRepository;
    }

    @Transactional
    public List<ProvisionedAccountItem> smartUpsertStudents(
            School school,
            List<StudentGenerateInput> inputs,
            String defaultPassword
    ) {
        if (inputs == null || inputs.isEmpty()) {
            throw ApiException.badRequest("EMPTY_STUDENT_LIST", "At least one student entry is required");
        }
        String normalizedDefaultPw = IdentityAuthHelper.normalizeNullable(defaultPassword);
        if (normalizedDefaultPw != null && normalizedDefaultPw.length() < 6) {
            throw ApiException.badRequest("WEAK_PASSWORD", "Default password must be at least 6 characters");
        }

        long currentStudentCount = userAccountRepository.countBySchoolIdAndRole(school.getId(), Role.STUDENT);
        String prefix = school.getSchoolCode().toLowerCase(Locale.ROOT) + ".";
        List<ProvisionedAccountItem> results = new ArrayList<>();

        for (StudentGenerateInput input : inputs) {
            if (input == null) {
                continue;
            }
            String studentCode = IdentityAuthHelper.normalizeNullable(input.studentCode());
            if (studentCode == null) {
                throw ApiException.badRequest("INVALID_STUDENT_CODE", "studentCode is required for every student row");
            }
            String cleanCode = studentCode.replaceAll("\\s+", "");
            String username = (prefix + cleanCode).toLowerCase(Locale.ROOT);
            String displayName = IdentityAuthHelper.normalizeNullable(input.displayName());
            String gradeLevel = IdentityAuthHelper.normalizeNullable(input.gradeLevel());

            Optional<UserAccount> existingOpt = userAccountRepository
                    .findBySchoolIdAndStudentCodeIgnoreCase(school.getId(), cleanCode);
            if (existingOpt.isEmpty()) {
                existingOpt = userAccountRepository.findByUsernameIgnoreCase(username)
                        .filter(u -> school.getId().equals(u.getSchoolId()));
            }

            if (existingOpt.isPresent()) {
                // Smart Upsert: reuse existing student account WITHOUT overwriting their password
                UserAccount existing = existingOpt.get();
                results.add(new ProvisionedAccountItem(
                        existing.getId(),
                        existing.getUsername(),
                        existing.getStudentCode(),
                        existing.getEmail(),
                        existing.getDisplayName(),
                        existing.getGradeLevel(),
                        existing.getTitlePrefix(),
                        false,
                        null
                ));
                continue;
            }

            if (currentStudentCount >= school.getMaxStudents()) {
                throw ApiException.conflict(
                        "SCHOOL_STUDENT_QUOTA_EXCEEDED",
                        "School student quota limit (" + school.getMaxStudents() + ") reached"
                );
            }

            if (userAccountRepository.existsByUsernameIgnoreCase(username)) {
                throw ApiException.conflict("USERNAME_EXISTS", "Username already exists: " + username);
            }

            String rawPassword = normalizedDefaultPw != null
                    ? normalizedDefaultPw
                    : IdentityAuthHelper.generateTempPassword(8);

            UserAccount student = new UserAccount();
            student.setSchoolId(school.getId());
            student.setUsername(username);
            student.setStudentCode(cleanCode);
            student.setDisplayName(displayName != null ? displayName : cleanCode);
            student.setGradeLevel(gradeLevel);
            student.setRole(Role.STUDENT);
            student.setStatus(AccountStatus.ACTIVE);
            student.setPasswordHash(PasswordUtil.hashPassword(rawPassword));
            student = userAccountRepository.save(student);
            currentStudentCount++;

            results.add(new ProvisionedAccountItem(
                    student.getId(),
                    student.getUsername(),
                    student.getStudentCode(),
                    student.getEmail(),
                    student.getDisplayName(),
                    student.getGradeLevel(),
                    student.getTitlePrefix(),
                    true,
                    rawPassword
            ));
        }

        return results;
    }

    @Transactional
    public List<ProvisionedAccountItem> smartUpsertTeachersCsv(
            School school,
            List<String[]> rows,
            String defaultPassword
    ) {
        String normalizedDefaultPw = IdentityAuthHelper.normalizeNullable(defaultPassword);
        if (normalizedDefaultPw != null && normalizedDefaultPw.length() < 6) {
            throw ApiException.badRequest("WEAK_PASSWORD", "Default password must be at least 6 characters");
        }

        List<ProvisionedAccountItem> results = new ArrayList<>();
        for (String[] cols : rows) {
            String email = cols.length > 0 ? IdentityAuthHelper.normalizeLowerNullable(cols[0]) : null;
            String displayName = cols.length > 1 ? IdentityAuthHelper.normalizeNullable(cols[1]) : null;
            String titlePrefix = cols.length > 2 ? IdentityAuthHelper.normalizeNullable(cols[2]) : null;
            if (email == null) {
                throw ApiException.badRequest("INVALID_CSV_ROW", "Teacher CSV row requires email in column 1");
            }

            Optional<UserAccount> existingOpt = userAccountRepository.findByEmailIgnoreCase(email);
            if (existingOpt.isEmpty()) {
                existingOpt = userAccountRepository.findByUsernameIgnoreCase(email);
            }

            if (existingOpt.isPresent()) {
                UserAccount existing = existingOpt.get();
                if (!school.getId().equals(existing.getSchoolId())) {
                    throw ApiException.conflict("EMAIL_IN_OTHER_SCHOOL", "Email already belongs to another school: " + email);
                }
                results.add(new ProvisionedAccountItem(
                        existing.getId(),
                        existing.getUsername(),
                        existing.getStudentCode(),
                        existing.getEmail(),
                        existing.getDisplayName(),
                        existing.getGradeLevel(),
                        existing.getTitlePrefix(),
                        false,
                        null
                ));
                continue;
            }

            String rawPassword = normalizedDefaultPw != null
                    ? normalizedDefaultPw
                    : IdentityAuthHelper.generateTempPassword(10);

            UserAccount teacher = new UserAccount();
            teacher.setSchoolId(school.getId());
            teacher.setUsername(email);
            teacher.setEmail(email);
            teacher.setDisplayName(displayName != null ? displayName : email);
            teacher.setTitlePrefix(titlePrefix);
            teacher.setRole(Role.TEACHER);
            teacher.setStatus(AccountStatus.ACTIVE);
            teacher.setPasswordHash(PasswordUtil.hashPassword(rawPassword));
            teacher = userAccountRepository.save(teacher);

            results.add(new ProvisionedAccountItem(
                    teacher.getId(),
                    teacher.getUsername(),
                    teacher.getStudentCode(),
                    teacher.getEmail(),
                    teacher.getDisplayName(),
                    teacher.getGradeLevel(),
                    teacher.getTitlePrefix(),
                    true,
                    rawPassword
            ));
        }

        return results;
    }

    public List<String[]> parseCsvRows(String csvText) {
        if (csvText == null || csvText.isBlank()) {
            throw ApiException.badRequest("EMPTY_CSV", "csvText is required");
        }
        String[] lines = csvText.replace("\r\n", "\n").replace("\r", "\n").split("\n");
        List<String[]> rows = new ArrayList<>();
        boolean checkedHeader = false;
        for (String rawLine : lines) {
            String line = rawLine.trim();
            if (line.isEmpty()) {
                continue;
            }
            String[] parts = line.split(",", -1);
            for (int i = 0; i < parts.length; i++) {
                parts[i] = stripQuotes(parts[i].trim());
            }
            if (!checkedHeader) {
                checkedHeader = true;
                String firstLower = parts[0].toLowerCase(Locale.ROOT);
                if (firstLower.equals("studentcode")
                        || firstLower.equals("student_code")
                        || firstLower.equals("email")
                        || firstLower.equals("รหัสนักเรียน")
                        || firstLower.equals("อีเมล")) {
                    continue;
                }
            }
            rows.add(parts);
        }
        if (rows.isEmpty()) {
            throw ApiException.badRequest("EMPTY_CSV", "No data rows found in CSV");
        }
        return rows;
    }

    private String stripQuotes(String value) {
        if (value.length() >= 2 && value.startsWith("\"") && value.endsWith("\"")) {
            return value.substring(1, value.length() - 1).trim();
        }
        return value;
    }
}
