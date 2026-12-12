package th.ac.mju.itsci.learnzy.tutor.service;

import org.springframework.stereotype.Component;

import java.util.regex.Pattern;

@Component
public class PiiScrubber {

    public static final String STUDENT_PLACEHOLDER = "{{STUDENT_NAME}}";

    private static final Pattern EMAIL_PATTERN = Pattern.compile(
            "[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}"
    );
    private static final Pattern PHONE_PATTERN = Pattern.compile(
            "(?<!\\d)(?:\\+?66|0)[\\s.-]?\\d{1,2}[\\s.-]?\\d{3}[\\s.-]?\\d{4}(?!\\d)"
    );
    private static final Pattern THAI_ID_PATTERN = Pattern.compile(
            "(?<!\\d)\\d{1}[\\s-]?\\d{4}[\\s-]?\\d{5}[\\s-]?\\d{2}[\\s-]?\\d{1}(?!\\d)"
    );
    private static final Pattern LINE_ID_PATTERN = Pattern.compile(
            "(?i)(line\\s*id\\s*[:=]?\\s*)[@a-zA-Z0-9._-]{3,}"
    );

    public String scrub(String input, String studentName, String studentUsername) {
        if (input == null || input.isEmpty()) {
            return "";
        }
        String text = input;

        if (studentName != null && !studentName.isBlank()) {
            String trimmed = studentName.trim();
            text = text.replace(trimmed, STUDENT_PLACEHOLDER);
            // Also scrub individual name parts (length >= 3) after stripping Thai titles
            String stripped = trimmed.replaceAll("^(ด\\.ช\\.|ด\\.ญ\\.|นาย|นางสาว|นาง)\\s*", "").trim();
            if (stripped.length() >= 3) {
                text = text.replace(stripped, STUDENT_PLACEHOLDER);
                for (String token : stripped.split("\\s+")) {
                    if (token.length() >= 3) {
                        text = text.replace(token, STUDENT_PLACEHOLDER);
                    }
                }
            }
        }
        if (studentUsername != null && studentUsername.trim().length() >= 4) {
            text = text.replace(studentUsername.trim(), STUDENT_PLACEHOLDER);
        }

        text = EMAIL_PATTERN.matcher(text).replaceAll("[EMAIL_MASKED]");
        text = THAI_ID_PATTERN.matcher(text).replaceAll("[ID_MASKED]");
        text = PHONE_PATTERN.matcher(text).replaceAll("[PHONE_MASKED]");
        text = LINE_ID_PATTERN.matcher(text).replaceAll("$1[LINE_MASKED]");
        return text;
    }

    public String scrub(String input) {
        return scrub(input, null, null);
    }
}
