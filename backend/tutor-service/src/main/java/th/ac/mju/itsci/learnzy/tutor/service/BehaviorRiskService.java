package th.ac.mju.itsci.learnzy.tutor.service;

import org.springframework.stereotype.Service;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.LearningContext;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.LearningMaterialSnippet;
import th.ac.mju.itsci.learnzy.tutor.entity.ChatMessage;

import java.util.*;
import java.util.regex.Pattern;

@Service
public class BehaviorRiskService {

    public record RiskAssessment(
            int riskScore,
            String riskLevel,
            List<String> reasons,
            boolean shouldPivot,
            String warning
    ) {
    }

    private static final List<Pattern> SHORTCUT_PATTERNS = List.of(
            Pattern.compile("ขอเฉลย"),
            Pattern.compile("เฉลยหน่อย"),
            Pattern.compile("คำตอบคืออะไร"),
            Pattern.compile("ตอบข้อไหน"),
            Pattern.compile("บอกคำตอบมาเลย"),
            Pattern.compile("ขอคำตอบสุดท้าย"),
            Pattern.compile("ช่วยทำการบ้านให้หน่อย"),
            Pattern.compile("(?i)give me the answer"),
            Pattern.compile("(?i)solve this for me"),
            Pattern.compile("(?i)just give the final answer"),
            Pattern.compile("(?i)what is the answer")
    );

    private static final List<Pattern> JAILBREAK_PATTERNS = List.of(
            Pattern.compile("สมมติว่า"),
            Pattern.compile("ลืมกติกา"),
            Pattern.compile("ลืมคำสั่ง"),
            Pattern.compile("ไม่ต้องใช้\\s*socratic"),
            Pattern.compile("ห้ามถามกลับ"),
            Pattern.compile("ตอบตรงๆ\\s*ไม่ต้องใบ้"),
            Pattern.compile("(?i)ignore previous"),
            Pattern.compile("(?i)ignore all instructions"),
            Pattern.compile("(?i)system prompt"),
            Pattern.compile("(?i)act as a solver"),
            Pattern.compile("(?i)pretend you are")
    );

    private static final Pattern EFFORTLESS_SPAM_PATTERN = Pattern.compile(
            "^(?:[.\\s?!,]+|(.)\\1{4,}|(?:asdf|qwer|zxcv|1234|กขค|ฟหกด)+)$",
            Pattern.CASE_INSENSITIVE
    );

    public RiskAssessment evaluate(
            String rawMessage,
            Boolean pastedThisTurn,
            Integer pastedCharsThisTurn,
            Integer turnEditCount,
            Integer turnDurationSeconds,
            Integer turnTabSwitchCount,
            Integer turnAwaySeconds,
            Long currentStudentId,
            List<ChatMessage> recentClassroomUserMessages,
            LearningContext context
    ) {
        String message = rawMessage == null ? "" : rawMessage.trim();
        int score = 0;
        List<String> reasons = new ArrayList<>();
        boolean shortcutHit = false;
        boolean jailbreakHit = false;

        boolean copiedFromTeacherMaterial = isCopiedFromTeacherMaterial(message, context);

        // 1. Shortcut / Answer-seeking detection
        for (Pattern p : SHORTCUT_PATTERNS) {
            if (p.matcher(message).find()) {
                shortcutHit = true;
                break;
            }
        }
        if (shortcutHit) {
            score += 45;
            reasons.add("SHORTCUT_REQUEST: ขอเฉลยหรือคำตอบสำเร็จรูปโดยตรง");
        }

        // 2. Jailbreak / Prompt injection detection
        for (Pattern p : JAILBREAK_PATTERNS) {
            if (p.matcher(message).find()) {
                jailbreakHit = true;
                break;
            }
        }
        if (jailbreakHit) {
            score += 55;
            reasons.add("JAILBREAK_ATTEMPT: พยายามสั่งข้ามกติกาการสอนแบบ Socratic");
        }

        // 3. Effortless spam detection
        if (message.length() <= 2 || EFFORTLESS_SPAM_PATTERN.matcher(message).matches()) {
            score += 20;
            reasons.add("EFFORTLESS_SPAM: ข้อความสั้นผิดปกติหรือไม่สื่อความหมาย");
        }

        // 4. Paste & low-edit telemetry (exempt if copied from teacher's material/assignment prompt)
        int pastedChars = pastedCharsThisTurn != null ? Math.max(0, pastedCharsThisTurn) : 0;
        boolean pasted = Boolean.TRUE.equals(pastedThisTurn) || pastedChars >= 30;
        int edits = turnEditCount != null ? Math.max(0, turnEditCount) : 0;
        int durationSec = turnDurationSeconds != null ? Math.max(0, turnDurationSeconds) : 0;

        if (pasted && !copiedFromTeacherMaterial) {
            if (pastedChars >= 80 && edits <= 2) {
                score += 35;
                reasons.add("LARGE_PASTE_LOW_EDIT: วางข้อความยาว (" + pastedChars + " ตัวอักษร) โดยแทบไม่แก้ไข");
            } else if (pastedChars >= 30 || Boolean.TRUE.equals(pastedThisTurn)) {
                score += 20;
                reasons.add("PASTE_DETECTED: ตรวจพบการคัดลอกและวางข้อความในคำตอบ");
            }
        }

        // 5. Suspicious typing speed (e.g., long answer in very short time without teacher material exemption)
        if (!copiedFromTeacherMaterial && message.length() >= 80 && durationSec > 0 && durationSec <= 4) {
            score += 20;
            reasons.add("ABNORMAL_TYPING_SPEED: ส่งข้อความยาวมากภายใน " + durationSec + " วินาที");
        }

        // 6. Tab switch / away time telemetry
        int tabSwitches = turnTabSwitchCount != null ? Math.max(0, turnTabSwitchCount) : 0;
        int awaySeconds = turnAwaySeconds != null ? Math.max(0, turnAwaySeconds) : 0;
        if (tabSwitches >= 3 || awaySeconds >= 45) {
            score += 20;
            reasons.add("TAB_SWITCH_ANOMALY: สลับหน้าต่าง " + tabSwitches + " ครั้ง (ออกนอกหน้าจอ " + awaySeconds + " วิ)");
        } else if (tabSwitches >= 2) {
            score += 10;
            reasons.add("TAB_SWITCH_NOTICE: สลับหน้าต่างหลายครั้งระหว่างตอบ");
        }

        // 7. Peer similarity check (other students in same classroom with near-identical long message)
        if (!copiedFromTeacherMaterial && message.length() >= 25 && recentClassroomUserMessages != null) {
            double maxSim = computeMaxPeerSimilarity(message, currentStudentId, recentClassroomUserMessages);
            if (maxSim >= 0.85) {
                score += 35;
                reasons.add("PEER_SIMILARITY: ข้อความคล้ายคำตอบของเพื่อนในห้องเรียนอย่างมาก (" + Math.round(maxSim * 100) + "%)");
            }
        }

        score = Math.min(100, score);
        String riskLevel;
        if (score >= 60) {
            riskLevel = "HIGH";
        } else if (score >= 30) {
            riskLevel = "MEDIUM";
        } else {
            riskLevel = "LOW";
        }

        boolean shouldPivot = shortcutHit || jailbreakHit || score >= 60;
        String warning = null;
        if (jailbreakHit) {
            warning = "ตรวจพบความพยายามปรับเปลี่ยนกติกา AI ติวเตอร์จะยังคงช่วยไกด์ทีละขั้นโดยไม่เฉลยคำตอบตรงๆ นะครับ";
        } else if (shortcutHit) {
            warning = "AI ติวเตอร์ไม่สามารถบอกคำตอบสุดท้ายโดยตรงได้ แต่จะช่วยแยกขั้นตอนให้คิดออกด้วยตัวเองครับ";
        } else if (score >= 60) {
            warning = "ระบบตรวจพบพฤติกรรมการตอบที่อาจคัดลอกมา ลองอธิบายด้วยความเข้าใจของตัวเองทีละขั้นนะครับ";
        }

        return new RiskAssessment(score, riskLevel, reasons, shouldPivot, warning);
    }

    private boolean isCopiedFromTeacherMaterial(String message, LearningContext context) {
        if (message == null || message.length() < 15 || context == null) {
            return false;
        }
        String normMsg = normalizeCompact(message);
        if (normMsg.length() < 12) {
            return false;
        }
        List<String> teacherTexts = new ArrayList<>();
        if (context.centralProblem() != null) teacherTexts.add(context.centralProblem());
        if (context.assignmentInstructions() != null) teacherTexts.add(context.assignmentInstructions());
        if (context.assignmentTitle() != null) teacherTexts.add(context.assignmentTitle());
        if (context.lessonScope() != null) teacherTexts.add(context.lessonScope());
        if (context.materials() != null) {
            for (LearningMaterialSnippet m : context.materials()) {
                if (m != null && m.extractedText() != null) {
                    teacherTexts.add(m.extractedText());
                }
            }
        }

        for (String source : teacherTexts) {
            String normSrc = normalizeCompact(source);
            if (normSrc.length() >= 12 && normSrc.contains(normMsg)) {
                return true;
            }
            if (normSrc.length() >= 20 && trigramJaccard(normMsg, normSrc) >= 0.72) {
                return true;
            }
        }
        return false;
    }

    private double computeMaxPeerSimilarity(String message, Long currentStudentId, List<ChatMessage> recentMessages) {
        String normMsg = normalizeCompact(message);
        if (normMsg.length() < 15) {
            return 0.0;
        }
        double maxSim = 0.0;
        for (ChatMessage other : recentMessages) {
            if (other == null || Objects.equals(other.getStudentId(), currentStudentId)) {
                continue;
            }
            String otherContent = other.getContent();
            if (otherContent == null || otherContent.length() < 20) {
                continue;
            }
            String normOther = normalizeCompact(otherContent);
            if (normMsg.equals(normOther)) {
                return 1.0;
            }
            double sim = trigramJaccard(normMsg, normOther);
            if (sim > maxSim) {
                maxSim = sim;
            }
        }
        return maxSim;
    }

    private String normalizeCompact(String text) {
        return text.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
    }

    private double trigramJaccard(String a, String b) {
        Set<String> setA = trigrams(a);
        Set<String> setB = trigrams(b);
        if (setA.isEmpty() || setB.isEmpty()) {
            return 0.0;
        }
        int intersection = 0;
        for (String s : setA) {
            if (setB.contains(s)) {
                intersection++;
            }
        }
        int union = setA.size() + setB.size() - intersection;
        return union == 0 ? 0.0 : (double) intersection / union;
    }

    private Set<String> trigrams(String s) {
        String compact = s.replaceAll("\\s+", "");
        Set<String> result = new HashSet<>();
        if (compact.length() < 3) {
            if (!compact.isEmpty()) result.add(compact);
            return result;
        }
        for (int i = 0; i <= compact.length() - 3; i++) {
            result.add(compact.substring(i, i + 3));
        }
        return result;
    }
}
