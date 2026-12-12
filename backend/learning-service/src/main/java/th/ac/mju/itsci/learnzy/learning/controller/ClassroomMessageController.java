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
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.ClassroomMessageJsonRequest;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.ClassroomMessageView;
import th.ac.mju.itsci.learnzy.learning.entity.Classroom;
import th.ac.mju.itsci.learnzy.learning.entity.ClassroomMember;
import th.ac.mju.itsci.learnzy.learning.entity.ClassroomMessage;
import th.ac.mju.itsci.learnzy.learning.exception.ApiException;
import th.ac.mju.itsci.learnzy.learning.repository.ClassroomMemberRepository;
import th.ac.mju.itsci.learnzy.learning.repository.ClassroomMessageRepository;
import th.ac.mju.itsci.learnzy.learning.security.LearningAuthHelper;
import th.ac.mju.itsci.learnzy.learning.service.ClassroomAccessService;
import th.ac.mju.itsci.learnzy.learning.service.FileStorageService;
import th.ac.mju.itsci.learnzy.learning.service.NotificationService;

import java.util.List;

@RestController
@RequestMapping("/api/learning")
public class ClassroomMessageController {

    private final LearningAuthHelper authHelper;
    private final ClassroomAccessService accessService;
    private final ClassroomMessageRepository messageRepository;
    private final ClassroomMemberRepository memberRepository;
    private final FileStorageService fileStorageService;
    private final NotificationService notificationService;

    public ClassroomMessageController(
            LearningAuthHelper authHelper,
            ClassroomAccessService accessService,
            ClassroomMessageRepository messageRepository,
            ClassroomMemberRepository memberRepository,
            FileStorageService fileStorageService,
            NotificationService notificationService
    ) {
        this.authHelper = authHelper;
        this.accessService = accessService;
        this.messageRepository = messageRepository;
        this.memberRepository = memberRepository;
        this.fileStorageService = fileStorageService;
        this.notificationService = notificationService;
    }

    @GetMapping("/classrooms/{id}/messages")
    public List<ClassroomMessageView> listMessages(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestParam(value = "studentId", required = false) Long studentId
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        accessService.requireClassroomAccess(id, actor, false);

        List<ClassroomMessage> messages;
        if (actor.role() == Role.STUDENT) {
            messages = messageRepository.findBySchoolIdAndClassroomIdAndStudentIdOrderByCreatedAtAsc(
                    actor.schoolId(), id, actor.userId()
            );
        } else if (studentId != null) {
            messages = messageRepository.findBySchoolIdAndClassroomIdAndStudentIdOrderByCreatedAtAsc(
                    actor.schoolId(), id, studentId
            );
        } else {
            messages = messageRepository.findBySchoolIdAndClassroomIdOrderByCreatedAtAsc(actor.schoolId(), id);
        }
        return messages.stream().map(ClassroomMessageController::toView).toList();
    }

    @PostMapping(value = "/classrooms/{id}/messages", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Transactional
    public ResponseEntity<ClassroomMessageView> sendJsonMessage(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody ClassroomMessageJsonRequest body
    ) {
        Long studentId = body == null ? null : body.studentId();
        String messageText = body == null ? null : body.message();
        String senderName = body == null ? null : body.senderName();
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(handleSendMessage(request, id, studentId, messageText, senderName, null));
    }

    @PostMapping(
            value = "/classrooms/{id}/messages",
            consumes = {MediaType.MULTIPART_FORM_DATA_VALUE, MediaType.APPLICATION_FORM_URLENCODED_VALUE}
    )
    @Transactional
    public ResponseEntity<ClassroomMessageView> sendMultipartMessage(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestParam(value = "studentId", required = false) Long studentId,
            @RequestParam(value = "message", required = false) String messageText,
            @RequestParam(value = "senderName", required = false) String senderName,
            @RequestParam(value = "file", required = false) MultipartFile file
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(handleSendMessage(request, id, studentId, messageText, senderName, file));
    }

    private ClassroomMessageView handleSendMessage(
            HttpServletRequest request,
            Long classroomId,
            Long requestedStudentId,
            String messageText,
            String senderName,
            MultipartFile file
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        Classroom classroom = accessService.requireClassroomAccess(classroomId, actor, false);

        boolean hasMessage = messageText != null && !messageText.isBlank();
        boolean hasFile = file != null && !file.isEmpty();
        if (!hasMessage && !hasFile) {
            throw ApiException.badRequest("EMPTY_MESSAGE", "Message text or attachment file is required");
        }

        long targetStudentId;
        String resolvedSenderName;
        long notificationRecipientId;

        if (actor.role() == Role.STUDENT) {
            ClassroomMember member = accessService.requireApprovedStudentMember(classroomId, actor);
            targetStudentId = actor.userId();
            resolvedSenderName = (senderName != null && !senderName.isBlank()) ? senderName.trim() : member.getStudentName();
            notificationRecipientId = classroom.getTeacherId();
        } else {
            if (requestedStudentId == null) {
                throw ApiException.badRequest("STUDENT_ID_REQUIRED", "studentId is required when teacher sends a direct message");
            }
            memberRepository.findBySchoolIdAndClassroomIdAndStudentId(actor.schoolId(), classroomId, requestedStudentId)
                    .orElseThrow(() -> ApiException.notFound("MEMBER_NOT_FOUND", "Student is not enrolled in this classroom"));
            targetStudentId = requestedStudentId;
            resolvedSenderName = (senderName != null && !senderName.isBlank())
                    ? senderName.trim()
                    : (classroom.getTeacherName() != null ? classroom.getTeacherName() : actor.username());
            notificationRecipientId = targetStudentId;
        }

        ClassroomMessage msg = new ClassroomMessage();
        msg.setSchoolId(actor.schoolId());
        msg.setClassroomId(classroomId);
        msg.setStudentId(targetStudentId);
        msg.setSenderId(actor.userId());
        msg.setSenderName(resolvedSenderName);
        msg.setSenderRole(actor.role().name());
        msg.setMessage(hasMessage ? messageText.trim() : null);

        if (hasFile) {
            FileStorageService.StoredFile stored = fileStorageService.store(actor.schoolId(), "messages", file);
            msg.setAttachmentKey(stored.storageKey());
            msg.setAttachmentName(stored.sanitizedFileName());
            msg.setAttachmentContentType(stored.contentType());
        }

        ClassroomMessage saved = messageRepository.save(msg);

        String preview = hasMessage
                ? (messageText.trim().length() > 120 ? messageText.trim().substring(0, 120) + "..." : messageText.trim())
                : "ส่งไฟล์แนบ: " + saved.getAttachmentName();
        notificationService.create(
                actor.schoolId(),
                notificationRecipientId,
                "CLASSROOM_MESSAGE",
                "ข้อความใหม่จาก " + resolvedSenderName,
                preview,
                (actor.role() == Role.STUDENT ? "/teacher/classrooms/" : "/student/classrooms/") + classroomId
        );
        return toView(saved);
    }

    @GetMapping("/messages/{msgId}/attachment")
    public ResponseEntity<byte[]> downloadAttachment(
            HttpServletRequest request,
            @PathVariable Long msgId,
            @RequestParam(value = "inline", required = false, defaultValue = "false") boolean inline
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        ClassroomMessage msg = messageRepository.findByIdAndSchoolId(msgId, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("MESSAGE_NOT_FOUND", "Classroom message not found"));

        if (actor.role() == Role.STUDENT && !msg.getStudentId().equals(actor.userId())) {
            throw ApiException.forbidden("FORBIDDEN", "You can only access attachments from your own direct chat thread");
        }
        if (msg.getAttachmentKey() == null || msg.getAttachmentKey().isBlank()) {
            throw ApiException.notFound("ATTACHMENT_NOT_FOUND", "This message has no attachment");
        }

        byte[] bytes = fileStorageService.load(msg.getAttachmentKey());
        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(
                    msg.getAttachmentContentType() == null ? "application/octet-stream" : msg.getAttachmentContentType()
            );
        } catch (Exception ex) {
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, ClassroomAccessService.contentDispositionHeader(inline, msg.getAttachmentName()))
                .header(HttpHeaders.CACHE_CONTROL, "private, no-store")
                .body(bytes);
    }

    public static ClassroomMessageView toView(ClassroomMessage m) {
        return new ClassroomMessageView(
                m.getId(),
                m.getSchoolId(),
                m.getClassroomId(),
                m.getStudentId(),
                m.getSenderId(),
                m.getSenderName(),
                m.getSenderRole(),
                m.getMessage(),
                m.getAttachmentName(),
                m.getAttachmentContentType(),
                m.getAttachmentKey() != null && !m.getAttachmentKey().isBlank(),
                m.getCreatedAt()
        );
    }
}
