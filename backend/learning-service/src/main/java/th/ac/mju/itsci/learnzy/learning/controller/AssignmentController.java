package th.ac.mju.itsci.learnzy.learning.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.*;
import th.ac.mju.itsci.learnzy.learning.entity.*;
import th.ac.mju.itsci.learnzy.learning.exception.ApiException;
import th.ac.mju.itsci.learnzy.learning.repository.*;
import th.ac.mju.itsci.learnzy.learning.security.LearningAuthHelper;
import th.ac.mju.itsci.learnzy.learning.service.*;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/learning")
public class AssignmentController {

    private final LearningAuthHelper authHelper;
    private final ClassroomAccessService accessService;
    private final AssignmentRepository assignmentRepository;
    private final AssignmentSubmissionRepository submissionRepository;
    private final ClassroomMemberRepository memberRepository;
    private final LessonUnitRepository unitRepository;
    private final FileStorageService fileStorageService;
    private final TutorDraftClient tutorDraftClient;
    private final NotificationService notificationService;

    public AssignmentController(
            LearningAuthHelper authHelper,
            ClassroomAccessService accessService,
            AssignmentRepository assignmentRepository,
            AssignmentSubmissionRepository submissionRepository,
            ClassroomMemberRepository memberRepository,
            LessonUnitRepository unitRepository,
            FileStorageService fileStorageService,
            TutorDraftClient tutorDraftClient,
            NotificationService notificationService
    ) {
        this.authHelper = authHelper;
        this.accessService = accessService;
        this.assignmentRepository = assignmentRepository;
        this.submissionRepository = submissionRepository;
        this.memberRepository = memberRepository;
        this.unitRepository = unitRepository;
        this.fileStorageService = fileStorageService;
        this.tutorDraftClient = tutorDraftClient;
        this.notificationService = notificationService;
    }

    @GetMapping("/classrooms/{id}/assignments")
    public List<AssignmentView> listAssignments(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        accessService.requireClassroomAccess(id, actor, false);
        return assignmentRepository.findBySchoolIdAndClassroomIdOrderByCreatedAtAsc(actor.schoolId(), id)
                .stream()
                .map(AssignmentController::toAssignmentView)
                .toList();
    }

    @PostMapping("/classrooms/{id}/assignments")
    @Transactional
    public ResponseEntity<AssignmentView> createAssignment(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody AssignmentRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        accessService.requireManageClassroom(id, actor);
        if (body == null || body.title() == null || body.title().isBlank()) {
            throw ApiException.badRequest("INVALID_TITLE", "Assignment title is required");
        }
        double maxScore = body.maxScore() == null ? 100.0 : body.maxScore();
        if (maxScore <= 0) {
            throw ApiException.badRequest("INVALID_MAX_SCORE", "maxScore must be greater than 0");
        }
        if (body.unitId() != null) {
            unitRepository.findByIdAndSchoolIdAndClassroomId(body.unitId(), actor.schoolId(), id)
                    .orElseThrow(() -> ApiException.notFound("UNIT_NOT_FOUND", "Lesson unit not found in this classroom"));
        }

        Assignment assignment = new Assignment();
        assignment.setSchoolId(actor.schoolId());
        assignment.setClassroomId(id);
        assignment.setUnitId(body.unitId());
        assignment.setTitle(body.title().trim());
        assignment.setInstructions(body.instructions() == null ? null : body.instructions().trim());
        assignment.setMaxScore(maxScore);
        assignment.setDueAt(body.dueAt());
        assignment.setAllowAiHint(body.allowAiHint() == null || body.allowAiHint());
        assignment.setCreatedBy(actor.userId());

        return ResponseEntity.status(HttpStatus.CREATED).body(toAssignmentView(assignmentRepository.save(assignment)));
    }

    @PutMapping("/assignments/{id}")
    @Transactional
    public AssignmentView updateAssignment(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody AssignmentRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        Assignment assignment = assignmentRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("ASSIGNMENT_NOT_FOUND", "Assignment not found"));
        accessService.requireManageClassroom(assignment.getClassroomId(), actor);

        if (body != null) {
            if (body.title() != null && !body.title().isBlank()) {
                assignment.setTitle(body.title().trim());
            }
            if (body.instructions() != null) {
                assignment.setInstructions(body.instructions().trim());
            }
            if (body.maxScore() != null) {
                if (body.maxScore() <= 0) {
                    throw ApiException.badRequest("INVALID_MAX_SCORE", "maxScore must be greater than 0");
                }
                assignment.setMaxScore(body.maxScore());
            }
            if (body.dueAt() != null) {
                assignment.setDueAt(body.dueAt());
            }
            if (body.allowAiHint() != null) {
                assignment.setAllowAiHint(body.allowAiHint());
            }
            if (Boolean.TRUE.equals(body.clearUnit())) {
                assignment.setUnitId(null);
            } else if (body.unitId() != null) {
                unitRepository.findByIdAndSchoolIdAndClassroomId(body.unitId(), actor.schoolId(), assignment.getClassroomId())
                        .orElseThrow(() -> ApiException.notFound("UNIT_NOT_FOUND", "Lesson unit not found in this classroom"));
                assignment.setUnitId(body.unitId());
            }
        }
        return toAssignmentView(assignmentRepository.save(assignment));
    }

    @DeleteMapping("/assignments/{id}")
    @Transactional
    public Map<String, Object> deleteAssignment(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        Assignment assignment = assignmentRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("ASSIGNMENT_NOT_FOUND", "Assignment not found"));
        accessService.requireManageClassroom(assignment.getClassroomId(), actor);

        List<AssignmentSubmission> submissions = submissionRepository
                .findBySchoolIdAndAssignmentIdOrderBySubmittedAtAsc(actor.schoolId(), id);
        for (AssignmentSubmission s : submissions) {
            if (s.getFileKey() != null) {
                fileStorageService.delete(s.getFileKey());
            }
        }
        if (!submissions.isEmpty()) {
            submissionRepository.deleteAll(submissions);
        }
        assignmentRepository.delete(assignment);
        return Map.of("deleted", true, "id", id);
    }

    @GetMapping("/assignments/{id}/submissions")
    public List<SubmissionView> listSubmissions(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        Assignment assignment = assignmentRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("ASSIGNMENT_NOT_FOUND", "Assignment not found"));
        accessService.requireClassroomAccess(assignment.getClassroomId(), actor, false);

        if (actor.role() == Role.STUDENT) {
            ClassroomMember member = accessService.requireApprovedStudentMember(assignment.getClassroomId(), actor);
            return submissionRepository.findBySchoolIdAndAssignmentIdAndStudentId(actor.schoolId(), id, actor.userId())
                    .map(s -> List.of(toSubmissionView(s, assignment.getMaxScore(), member.getStudentCode())))
                    .orElseGet(List::of);
        }

        // TEACHER / SCHOOL_ADMIN: full roster combining approved members + existing submissions
        List<ClassroomMember> approvedMembers = memberRepository.findBySchoolIdAndClassroomIdAndStatusOrderByJoinedAtAsc(
                actor.schoolId(), assignment.getClassroomId(), MemberStatus.APPROVED
        );
        List<AssignmentSubmission> submissions = submissionRepository
                .findBySchoolIdAndAssignmentIdOrderBySubmittedAtAsc(actor.schoolId(), id);

        Map<Long, AssignmentSubmission> submissionByStudent = new HashMap<>();
        for (AssignmentSubmission s : submissions) {
            submissionByStudent.put(s.getStudentId(), s);
        }

        Set<Long> seenStudents = new HashSet<>();
        List<SubmissionView> roster = new ArrayList<>();
        for (ClassroomMember m : approvedMembers) {
            seenStudents.add(m.getStudentId());
            AssignmentSubmission sub = submissionByStudent.get(m.getStudentId());
            if (sub != null) {
                roster.add(toSubmissionView(sub, assignment.getMaxScore(), m.getStudentCode()));
            } else {
                roster.add(new SubmissionView(
                        null,
                        actor.schoolId(),
                        assignment.getId(),
                        assignment.getClassroomId(),
                        m.getStudentId(),
                        m.getStudentName(),
                        m.getStudentUsername(),
                        m.getStudentCode(),
                        null,
                        null,
                        null,
                        false,
                        "NOT_SUBMITTED",
                        null,
                        assignment.getMaxScore(),
                        null,
                        null,
                        null,
                        null,
                        null
                ));
            }
        }
        // Include any existing submissions whose student was later removed from roster
        for (AssignmentSubmission s : submissions) {
            if (!seenStudents.contains(s.getStudentId())) {
                roster.add(toSubmissionView(s, assignment.getMaxScore(), null));
            }
        }
        return roster;
    }

    @PostMapping(
            value = "/assignments/{id}/submit",
            consumes = {MediaType.MULTIPART_FORM_DATA_VALUE, MediaType.APPLICATION_FORM_URLENCODED_VALUE}
    )
    @Transactional
    public SubmissionView submitAssignmentForm(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestParam(value = "textAnswer", required = false) String textAnswer,
            @RequestParam(value = "studentName", required = false) String studentName,
            @RequestParam(value = "file", required = false) MultipartFile file
    ) {
        return handleSubmit(request, id, textAnswer, studentName, file);
    }

    @PostMapping(value = "/assignments/{id}/submit", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Transactional
    public SubmissionView submitAssignmentJson(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody SubmitAssignmentJsonRequest body
    ) {
        String textAnswer = body == null ? null : body.textAnswer();
        String studentName = body == null ? null : body.studentName();
        return handleSubmit(request, id, textAnswer, studentName, null);
    }

    private SubmissionView handleSubmit(
            HttpServletRequest request,
            Long assignmentId,
            String textAnswer,
            String studentName,
            MultipartFile file
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT);
        Assignment assignment = assignmentRepository.findByIdAndSchoolId(assignmentId, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("ASSIGNMENT_NOT_FOUND", "Assignment not found"));
        Classroom classroom = accessService.requireClassroom(assignment.getClassroomId(), actor.schoolId());
        ClassroomMember member = accessService.requireApprovedStudentMember(assignment.getClassroomId(), actor);

        Optional<AssignmentSubmission> existingOpt = submissionRepository
                .findBySchoolIdAndAssignmentIdAndStudentId(actor.schoolId(), assignmentId, actor.userId());

        if (existingOpt.isPresent() && existingOpt.get().getStatus() == SubmissionStatus.GRADED) {
            throw ApiException.conflict("SUBMISSION_ALREADY_GRADED", "Cannot edit a submission that has already been graded");
        }

        boolean hasText = textAnswer != null && !textAnswer.isBlank();
        boolean hasNewFile = file != null && !file.isEmpty();
        boolean hasExistingFile = existingOpt.isPresent() && existingOpt.get().getFileKey() != null;

        if (!hasText && !hasNewFile && !hasExistingFile) {
            throw ApiException.badRequest("EMPTY_SUBMISSION", "Please provide a textAnswer or attach a file");
        }

        AssignmentSubmission submission = existingOpt.orElseGet(AssignmentSubmission::new);
        String oldFileKey = submission.getFileKey();

        submission.setSchoolId(actor.schoolId());
        submission.setAssignmentId(assignmentId);
        submission.setClassroomId(assignment.getClassroomId());
        submission.setStudentId(actor.userId());
        submission.setStudentUsername(member.getStudentUsername());
        submission.setStudentName((studentName != null && !studentName.isBlank()) ? studentName.trim() : member.getStudentName());
        if (textAnswer != null) {
            submission.setTextAnswer(textAnswer.trim());
        }

        if (hasNewFile) {
            FileStorageService.StoredFile stored = fileStorageService.store(actor.schoolId(), "submissions", file);
            submission.setFileKey(stored.storageKey());
            submission.setFileName(stored.sanitizedFileName());
            submission.setFileContentType(stored.contentType());
        }

        Instant now = Instant.now();
        submission.setSubmittedAt(now);
        boolean isLate = assignment.getDueAt() != null && now.isAfter(assignment.getDueAt());
        submission.setStatus(isLate ? SubmissionStatus.LATE : SubmissionStatus.SUBMITTED);

        AssignmentSubmission saved = submissionRepository.save(submission);
        if (hasNewFile && oldFileKey != null && !oldFileKey.equals(saved.getFileKey())) {
            fileStorageService.delete(oldFileKey);
        }

        notificationService.create(
                actor.schoolId(),
                classroom.getTeacherId(),
                "ASSIGNMENT_SUBMITTED",
                "ส่งงานแล้ว: " + assignment.getTitle(),
                saved.getStudentName() + " ส่งงาน \"" + assignment.getTitle() + "\"" + (isLate ? " (ส่งช้า)" : ""),
                "/teacher/classrooms/" + classroom.getId()
        );
        return toSubmissionView(saved, assignment.getMaxScore(), member.getStudentCode());
    }

    @DeleteMapping("/assignments/{id}/submit")
    @Transactional
    public Map<String, Object> unsubmitAssignment(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT);
        Assignment assignment = assignmentRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("ASSIGNMENT_NOT_FOUND", "Assignment not found"));
        accessService.requireApprovedStudentMember(assignment.getClassroomId(), actor);

        AssignmentSubmission submission = submissionRepository
                .findBySchoolIdAndAssignmentIdAndStudentId(actor.schoolId(), id, actor.userId())
                .orElseThrow(() -> ApiException.notFound("SUBMISSION_NOT_FOUND", "No submission found to cancel"));
        if (submission.getStatus() == SubmissionStatus.GRADED) {
            throw ApiException.conflict("SUBMISSION_ALREADY_GRADED", "Cannot unsubmit an assignment that has already been graded");
        }
        String fileKey = submission.getFileKey();
        submissionRepository.delete(submission);
        if (fileKey != null) {
            fileStorageService.delete(fileKey);
        }
        return Map.of("unsubmitted", true, "assignmentId", id);
    }

    @GetMapping("/submissions/{id}/file")
    public ResponseEntity<byte[]> downloadSubmissionFile(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestParam(value = "inline", required = false, defaultValue = "false") boolean inline
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        AssignmentSubmission submission = submissionRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("SUBMISSION_NOT_FOUND", "Submission not found"));

        if (actor.role() == Role.STUDENT && !submission.getStudentId().equals(actor.userId())) {
            throw ApiException.forbidden("FORBIDDEN", "You can only access your own submission file");
        }
        if (submission.getFileKey() == null || submission.getFileKey().isBlank()) {
            throw ApiException.notFound("FILE_NOT_FOUND", "This submission has no attached file");
        }

        byte[] bytes = fileStorageService.load(submission.getFileKey());
        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(
                    submission.getFileContentType() == null ? "application/octet-stream" : submission.getFileContentType()
            );
        } catch (Exception ex) {
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, ClassroomAccessService.contentDispositionHeader(inline, submission.getFileName()))
                .header(HttpHeaders.CACHE_CONTROL, "private, no-store")
                .body(bytes);
    }

    @PostMapping("/submissions/{id}/ai-draft-feedback")
    @Transactional
    public SubmissionView generateAiDraftFeedback(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody(required = false) AiDraftFeedbackRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        AssignmentSubmission submission = submissionRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("SUBMISSION_NOT_FOUND", "Submission not found"));
        accessService.requireManageClassroom(submission.getClassroomId(), actor);
        Assignment assignment = assignmentRepository.findByIdAndSchoolId(submission.getAssignmentId(), actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("ASSIGNMENT_NOT_FOUND", "Assignment not found"));

        Integer riskScore = body == null ? null : body.linkedRiskScore();
        String draft = tutorDraftClient.generateDraftFeedback(
                actor.schoolId(),
                assignment.getTitle(),
                assignment.getInstructions(),
                submission.getTextAnswer(),
                assignment.getMaxScore(),
                riskScore
        );
        submission.setAiDraftFeedback(draft);
        AssignmentSubmission saved = submissionRepository.save(submission);
        String studentCode = memberRepository
                .findBySchoolIdAndClassroomIdAndStudentId(actor.schoolId(), submission.getClassroomId(), submission.getStudentId())
                .map(ClassroomMember::getStudentCode)
                .orElse(null);
        return toSubmissionView(saved, assignment.getMaxScore(), studentCode);
    }

    @PutMapping("/submissions/{id}/grade")
    @Transactional
    public SubmissionView gradeSubmission(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody GradeSubmissionRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        AssignmentSubmission submission = submissionRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("SUBMISSION_NOT_FOUND", "Submission not found"));
        accessService.requireManageClassroom(submission.getClassroomId(), actor);
        Assignment assignment = assignmentRepository.findByIdAndSchoolId(submission.getAssignmentId(), actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("ASSIGNMENT_NOT_FOUND", "Assignment not found"));

        if (body == null || body.score() == null) {
            throw ApiException.badRequest("INVALID_SCORE", "score is required");
        }
        double maxScore = assignment.getMaxScore() == null ? 100.0 : assignment.getMaxScore();
        if (body.score() < 0 || body.score() > maxScore) {
            throw ApiException.badRequest("INVALID_SCORE", "score must be between 0 and " + formatNumber(maxScore));
        }

        submission.setScore(body.score());
        submission.setTeacherFeedback(body.teacherFeedback() == null ? null : body.teacherFeedback().trim());
        submission.setStatus(SubmissionStatus.GRADED);
        submission.setGradedAt(Instant.now());
        submission.setGradedBy(actor.userId());

        AssignmentSubmission saved = submissionRepository.save(submission);
        notificationService.create(
                actor.schoolId(),
                saved.getStudentId(),
                "ASSIGNMENT_GRADED",
                "ตรวจงานแล้ว: " + assignment.getTitle(),
                "ได้คะแนน " + formatNumber(saved.getScore()) + " / " + formatNumber(maxScore),
                "/student/classrooms/" + saved.getClassroomId()
        );
        String studentCode = memberRepository
                .findBySchoolIdAndClassroomIdAndStudentId(actor.schoolId(), submission.getClassroomId(), submission.getStudentId())
                .map(ClassroomMember::getStudentCode)
                .orElse(null);
        return toSubmissionView(saved, maxScore, studentCode);
    }

    @GetMapping("/classrooms/{id}/grades/export")
    public ResponseEntity<byte[]> exportGradesCsv(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        accessService.requireClassroomAccess(id, actor, false);

        List<ClassroomMember> members = memberRepository.findBySchoolIdAndClassroomIdAndStatusOrderByJoinedAtAsc(
                actor.schoolId(), id, MemberStatus.APPROVED
        );
        List<Assignment> assignments = assignmentRepository.findBySchoolIdAndClassroomIdOrderByCreatedAtAsc(
                actor.schoolId(), id
        );
        List<AssignmentSubmission> allSubmissions = submissionRepository.findBySchoolIdAndClassroomId(actor.schoolId(), id);

        Map<Long, Map<Long, AssignmentSubmission>> subByStudentAndAssignment = new HashMap<>();
        for (AssignmentSubmission s : allSubmissions) {
            subByStudentAndAssignment
                    .computeIfAbsent(s.getStudentId(), k -> new HashMap<>())
                    .put(s.getAssignmentId(), s);
        }

        double maxTotal = assignments.stream()
                .mapToDouble(a -> a.getMaxScore() == null ? 0.0 : a.getMaxScore())
                .sum();

        StringBuilder csv = new StringBuilder();
        csv.append('\uFEFF'); // UTF-8 BOM for Thai Excel compatibility
        csv.append("StudentCode,StudentUsername,StudentName");
        for (Assignment a : assignments) {
            csv.append(',').append(csvEscape(a.getTitle() + " (" + formatNumber(a.getMaxScore()) + ")"));
        }
        csv.append(",TotalScore,MaxTotalScore,Percentage\r\n");

        for (ClassroomMember m : members) {
            csv.append(csvEscape(m.getStudentCode() == null ? "" : m.getStudentCode())).append(',');
            csv.append(csvEscape(m.getStudentUsername())).append(',');
            csv.append(csvEscape(m.getStudentName()));

            double total = 0.0;
            Map<Long, AssignmentSubmission> studentSubs = subByStudentAndAssignment.getOrDefault(m.getStudentId(), Map.of());
            for (Assignment a : assignments) {
                AssignmentSubmission sub = studentSubs.get(a.getId());
                if (sub != null && sub.getScore() != null) {
                    total += sub.getScore();
                    csv.append(',').append(formatNumber(sub.getScore()));
                } else if (sub != null) {
                    csv.append(',').append(sub.getStatus().name());
                } else {
                    csv.append(",0");
                }
            }
            double pct = maxTotal > 0 ? (total * 100.0 / maxTotal) : 0.0;
            csv.append(',').append(formatNumber(total));
            csv.append(',').append(formatNumber(maxTotal));
            csv.append(',').append(String.format(Locale.ROOT, "%.2f%%", pct));
            csv.append("\r\n");
        }

        byte[] bytes = csv.toString().getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, "text/csv; charset=UTF-8")
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"grades-classroom-" + id + ".csv\"")
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .body(bytes);
    }

    private static String csvEscape(String value) {
        if (value == null) return "";
        String v = value;
        if (!v.isEmpty()) {
            char first = v.charAt(0);
            if (first == '=' || first == '+' || first == '-' || first == '@') {
                v = "'" + v;
            }
        }
        if (v.contains(",") || v.contains("\"") || v.contains("\n") || v.contains("\r")) {
            return "\"" + v.replace("\"", "\"\"") + "\"";
        }
        return v;
    }

    private static String formatNumber(Double value) {
        if (value == null) return "0";
        if (Math.floor(value) == value) {
            return String.valueOf(value.longValue());
        }
        return String.format(Locale.ROOT, "%.2f", value);
    }

    public static AssignmentView toAssignmentView(Assignment a) {
        return new AssignmentView(
                a.getId(),
                a.getSchoolId(),
                a.getClassroomId(),
                a.getUnitId(),
                a.getTitle(),
                a.getInstructions(),
                a.getMaxScore(),
                a.getDueAt(),
                a.isAllowAiHint(),
                a.getCreatedBy(),
                a.getCreatedAt(),
                a.getUpdatedAt()
        );
    }

    public static SubmissionView toSubmissionView(AssignmentSubmission s, Double maxScore, String studentCode) {
        return new SubmissionView(
                s.getId(),
                s.getSchoolId(),
                s.getAssignmentId(),
                s.getClassroomId(),
                s.getStudentId(),
                s.getStudentName(),
                s.getStudentUsername(),
                studentCode,
                s.getTextAnswer(),
                s.getFileName(),
                s.getFileContentType(),
                s.getFileKey() != null && !s.getFileKey().isBlank(),
                s.getStatus().name(),
                s.getScore(),
                maxScore,
                s.getTeacherFeedback(),
                s.getAiDraftFeedback(),
                s.getSubmittedAt(),
                s.getGradedAt(),
                s.getGradedBy()
        );
    }
}
