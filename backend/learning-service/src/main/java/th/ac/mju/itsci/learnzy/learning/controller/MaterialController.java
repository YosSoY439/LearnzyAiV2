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
import th.ac.mju.itsci.learnzy.learning.repository.CourseMaterialRepository;
import th.ac.mju.itsci.learnzy.learning.repository.LessonUnitRepository;
import th.ac.mju.itsci.learnzy.learning.repository.MaterialAccessRequestRepository;
import th.ac.mju.itsci.learnzy.learning.security.LearningAuthHelper;
import th.ac.mju.itsci.learnzy.learning.service.*;

import java.util.*;

@RestController
@RequestMapping("/api/learning")
public class MaterialController {

    private final LearningAuthHelper authHelper;
    private final ClassroomAccessService accessService;
    private final CourseMaterialRepository materialRepository;
    private final LessonUnitRepository unitRepository;
    private final MaterialAccessRequestRepository accessRequestRepository;
    private final FileStorageService fileStorageService;
    private final MaterialTextExtractor textExtractor;
    private final NotificationService notificationService;

    public MaterialController(
            LearningAuthHelper authHelper,
            ClassroomAccessService accessService,
            CourseMaterialRepository materialRepository,
            LessonUnitRepository unitRepository,
            MaterialAccessRequestRepository accessRequestRepository,
            FileStorageService fileStorageService,
            MaterialTextExtractor textExtractor,
            NotificationService notificationService
    ) {
        this.authHelper = authHelper;
        this.accessService = accessService;
        this.materialRepository = materialRepository;
        this.unitRepository = unitRepository;
        this.accessRequestRepository = accessRequestRepository;
        this.fileStorageService = fileStorageService;
        this.textExtractor = textExtractor;
        this.notificationService = notificationService;
    }

    @GetMapping("/classrooms/{id}/materials")
    public List<MaterialView> listMaterials(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        accessService.requireClassroomAccess(id, actor, false);

        List<CourseMaterial> materials = materialRepository
                .findBySchoolIdAndClassroomIdOrderByCreatedAtDesc(actor.schoolId(), id);

        Map<Long, AccessRequestStatus> studentRequestStatus = new HashMap<>();
        if (actor.role() == Role.STUDENT) {
            List<MaterialAccessRequest> reqs = accessRequestRepository
                    .findBySchoolIdAndClassroomIdAndStudentIdOrderByCreatedAtDesc(actor.schoolId(), id, actor.userId());
            for (MaterialAccessRequest r : reqs) {
                studentRequestStatus.putIfAbsent(r.getMaterialId(), r.getStatus());
            }
        }

        return materials.stream()
                .map(m -> toView(m, actor, studentRequestStatus.get(m.getId())))
                .toList();
    }

    @PostMapping(value = "/classrooms/{id}/materials", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<MaterialView> uploadMaterial(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestPart("file") MultipartFile file,
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "unitId", required = false) Long unitId,
            @RequestParam(value = "studentReadable", required = false, defaultValue = "true") boolean studentReadable,
            @RequestParam(value = "studentDownloadable", required = false, defaultValue = "true") boolean studentDownloadable
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        accessService.requireManageClassroom(id, actor);

        if (unitId != null) {
            unitRepository.findByIdAndSchoolIdAndClassroomId(unitId, actor.schoolId(), id)
                    .orElseThrow(() -> ApiException.notFound("UNIT_NOT_FOUND", "Lesson unit not found in this classroom"));
        }

        FileStorageService.StoredFile stored = fileStorageService.store(actor.schoolId(), "materials", file);
        MaterialTextExtractor.ExtractionResult extraction = textExtractor.extract(
                stored.bytes(), stored.sanitizedFileName(), stored.contentType()
        );

        CourseMaterial material = new CourseMaterial();
        material.setSchoolId(actor.schoolId());
        material.setClassroomId(id);
        material.setUnitId(unitId);
        material.setTitle((title != null && !title.isBlank()) ? title.trim() : stored.sanitizedFileName());
        material.setFileName(stored.sanitizedFileName());
        material.setContentType(stored.contentType());
        material.setFileSize(stored.fileSize());
        material.setStorageKey(stored.storageKey());
        material.setExtractedText(extraction.extractedText());
        material.setPageCount(extraction.pageCount());
        material.setExtractionMethod(extraction.extractionMethod());
        material.setStudentReadable(studentReadable);
        material.setStudentDownloadable(studentDownloadable);
        material.setUploadedBy(actor.userId());

        CourseMaterial saved = materialRepository.save(material);
        return ResponseEntity.status(HttpStatus.CREATED).body(toView(saved, actor, null));
    }

    @PutMapping("/materials/{id}")
    @Transactional
    public MaterialView updateMaterial(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody UpdateMaterialRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        CourseMaterial material = materialRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("MATERIAL_NOT_FOUND", "Course material not found"));
        accessService.requireManageClassroom(material.getClassroomId(), actor);

        if (body != null) {
            if (body.title() != null && !body.title().isBlank()) {
                material.setTitle(body.title().trim());
            }
            if (Boolean.TRUE.equals(body.clearUnit())) {
                material.setUnitId(null);
            } else if (body.unitId() != null) {
                unitRepository.findByIdAndSchoolIdAndClassroomId(body.unitId(), actor.schoolId(), material.getClassroomId())
                        .orElseThrow(() -> ApiException.notFound("UNIT_NOT_FOUND", "Lesson unit not found in this classroom"));
                material.setUnitId(body.unitId());
            }
            if (body.studentReadable() != null) {
                material.setStudentReadable(body.studentReadable());
            }
            if (body.studentDownloadable() != null) {
                material.setStudentDownloadable(body.studentDownloadable());
            }
        }
        return toView(materialRepository.save(material), actor, null);
    }

    @PostMapping(value = "/materials/{id}/replace", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public MaterialView replaceMaterial(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestPart("file") MultipartFile file
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        CourseMaterial material = materialRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("MATERIAL_NOT_FOUND", "Course material not found"));
        accessService.requireManageClassroom(material.getClassroomId(), actor);

        String oldKey = material.getStorageKey();
        FileStorageService.StoredFile stored = fileStorageService.store(actor.schoolId(), "materials", file);
        MaterialTextExtractor.ExtractionResult extraction = textExtractor.extract(
                stored.bytes(), stored.sanitizedFileName(), stored.contentType()
        );

        material.setFileName(stored.sanitizedFileName());
        material.setContentType(stored.contentType());
        material.setFileSize(stored.fileSize());
        material.setStorageKey(stored.storageKey());
        material.setExtractedText(extraction.extractedText());
        material.setPageCount(extraction.pageCount());
        material.setExtractionMethod(extraction.extractionMethod());
        CourseMaterial saved = materialRepository.save(material);

        fileStorageService.delete(oldKey);
        return toView(saved, actor, null);
    }

    @PostMapping("/materials/{id}/reprocess")
    @Transactional
    public MaterialView reprocessMaterial(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        CourseMaterial material = materialRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("MATERIAL_NOT_FOUND", "Course material not found"));
        accessService.requireManageClassroom(material.getClassroomId(), actor);

        byte[] bytes = fileStorageService.load(material.getStorageKey());
        MaterialTextExtractor.ExtractionResult extraction = textExtractor.extract(
                bytes, material.getFileName(), material.getContentType()
        );
        material.setExtractedText(extraction.extractedText());
        material.setPageCount(extraction.pageCount());
        material.setExtractionMethod(extraction.extractionMethod());
        return toView(materialRepository.save(material), actor, null);
    }

    @DeleteMapping("/materials/{id}")
    @Transactional
    public Map<String, Object> deleteMaterial(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        CourseMaterial material = materialRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("MATERIAL_NOT_FOUND", "Course material not found"));
        accessService.requireManageClassroom(material.getClassroomId(), actor);

        String storageKey = material.getStorageKey();
        List<MaterialAccessRequest> reqs = accessRequestRepository.findBySchoolIdAndMaterialId(actor.schoolId(), id);
        if (!reqs.isEmpty()) {
            accessRequestRepository.deleteAll(reqs);
        }
        materialRepository.delete(material);
        fileStorageService.delete(storageKey);
        return Map.of("deleted", true, "id", id);
    }

    @GetMapping("/materials/{id}/download")
    public ResponseEntity<byte[]> downloadMaterial(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestParam(value = "inline", required = false, defaultValue = "false") boolean inline
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        CourseMaterial material = materialRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("MATERIAL_NOT_FOUND", "Course material not found"));

        if (actor.role() == Role.STUDENT) {
            accessService.requireApprovedStudentMember(material.getClassroomId(), actor);
            boolean hasApprovedRequest = accessRequestRepository.existsBySchoolIdAndMaterialIdAndStudentIdAndStatus(
                    actor.schoolId(), id, actor.userId(), AccessRequestStatus.APPROVED
            );
            boolean allowed = inline
                    ? (material.isStudentReadable() || material.isStudentDownloadable() || hasApprovedRequest)
                    : (material.isStudentDownloadable() || hasApprovedRequest);
            if (!allowed) {
                throw ApiException.forbidden("MATERIAL_ACCESS_DENIED", "You do not have permission to access this material");
            }
        }

        byte[] bytes = fileStorageService.load(material.getStorageKey());
        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(material.getContentType());
        } catch (Exception ex) {
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, ClassroomAccessService.contentDispositionHeader(inline, material.getFileName()))
                .header(HttpHeaders.CACHE_CONTROL, "private, max-age=300")
                .body(bytes);
    }

    @PostMapping("/materials/{id}/access-requests")
    @Transactional
    public ResponseEntity<MaterialAccessRequestView> createAccessRequest(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody(required = false) MaterialAccessRequestCreate body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.STUDENT);
        CourseMaterial material = materialRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("MATERIAL_NOT_FOUND", "Course material not found"));
        Classroom classroom = accessService.requireClassroom(material.getClassroomId(), actor.schoolId());
        ClassroomMember member = accessService.requireApprovedStudentMember(material.getClassroomId(), actor);

        if (accessRequestRepository.existsBySchoolIdAndMaterialIdAndStudentIdAndStatus(
                actor.schoolId(), id, actor.userId(), AccessRequestStatus.APPROVED)) {
            throw ApiException.conflict("ALREADY_APPROVED", "You already have approved access to this material");
        }
        if (accessRequestRepository.existsBySchoolIdAndMaterialIdAndStudentIdAndStatus(
                actor.schoolId(), id, actor.userId(), AccessRequestStatus.PENDING)) {
            throw ApiException.conflict("REQUEST_ALREADY_PENDING", "You already have a pending access request for this material");
        }

        MaterialAccessRequest req = new MaterialAccessRequest();
        req.setSchoolId(actor.schoolId());
        req.setClassroomId(material.getClassroomId());
        req.setMaterialId(id);
        req.setStudentId(actor.userId());
        String studentName = (body != null && body.studentName() != null && !body.studentName().isBlank())
                ? body.studentName().trim()
                : member.getStudentName();
        req.setStudentName(studentName);
        req.setReason(body == null || body.reason() == null ? null : body.reason().trim());
        req.setStatus(AccessRequestStatus.PENDING);

        MaterialAccessRequest saved = accessRequestRepository.save(req);
        notificationService.create(
                actor.schoolId(),
                classroom.getTeacherId(),
                "MATERIAL_ACCESS_REQUEST",
                "คำขอเปิดดูเอกสาร: " + material.getTitle(),
                studentName + " ขอสิทธิ์เข้าถึงเอกสาร \"" + material.getTitle() + "\"",
                "/teacher/classrooms/" + classroom.getId()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(toRequestView(saved, material.getTitle()));
    }

    @GetMapping("/classrooms/{id}/material-requests")
    public List<MaterialAccessRequestView> listMaterialRequests(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        accessService.requireClassroomAccess(id, actor, false);

        List<MaterialAccessRequest> reqs = (actor.role() == Role.STUDENT)
                ? accessRequestRepository.findBySchoolIdAndClassroomIdAndStudentIdOrderByCreatedAtDesc(actor.schoolId(), id, actor.userId())
                : accessRequestRepository.findBySchoolIdAndClassroomIdOrderByCreatedAtDesc(actor.schoolId(), id);

        Map<Long, String> titleByMaterialId = new HashMap<>();
        for (CourseMaterial m : materialRepository.findBySchoolIdAndClassroomIdOrderByCreatedAtDesc(actor.schoolId(), id)) {
            titleByMaterialId.put(m.getId(), m.getTitle());
        }
        return reqs.stream()
                .map(r -> toRequestView(r, titleByMaterialId.get(r.getMaterialId())))
                .toList();
    }

    @PutMapping("/material-requests/{reqId}")
    @Transactional
    public MaterialAccessRequestView reviewMaterialRequest(
            HttpServletRequest request,
            @PathVariable Long reqId,
            @RequestBody MaterialAccessRequestReview body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        MaterialAccessRequest accessReq = accessRequestRepository.findByIdAndSchoolId(reqId, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("ACCESS_REQUEST_NOT_FOUND", "Material access request not found"));
        accessService.requireManageClassroom(accessReq.getClassroomId(), actor);

        if (body == null || body.status() == null || body.status().isBlank()) {
            throw ApiException.badRequest("INVALID_STATUS", "status must be APPROVED or REJECTED");
        }
        AccessRequestStatus newStatus;
        try {
            newStatus = AccessRequestStatus.valueOf(body.status().trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw ApiException.badRequest("INVALID_STATUS", "status must be APPROVED or REJECTED");
        }
        if (newStatus != AccessRequestStatus.APPROVED && newStatus != AccessRequestStatus.REJECTED) {
            throw ApiException.badRequest("INVALID_STATUS", "status must be APPROVED or REJECTED");
        }

        accessReq.setStatus(newStatus);
        accessReq.setReviewedBy(actor.userId());
        MaterialAccessRequest saved = accessRequestRepository.save(accessReq);

        String materialTitle = materialRepository.findByIdAndSchoolId(saved.getMaterialId(), actor.schoolId())
                .map(CourseMaterial::getTitle)
                .orElse("เอกสารประกอบการเรียน");

        notificationService.create(
                actor.schoolId(),
                saved.getStudentId(),
                "MATERIAL_ACCESS_REVIEWED",
                newStatus == AccessRequestStatus.APPROVED
                        ? "อนุมัติสิทธิ์เอกสาร: " + materialTitle
                        : "ปฏิเสธคำขอเอกสาร: " + materialTitle,
                newStatus == AccessRequestStatus.APPROVED
                        ? "ครูอนุญาตให้คุณเปิดดู/ดาวน์โหลด \"" + materialTitle + "\" แล้ว"
                        : "คำขอเข้าถึงเอกสาร \"" + materialTitle + "\" ไม่ได้รับการอนุมัติ",
                "/student/classrooms/" + saved.getClassroomId()
        );
        return toRequestView(saved, materialTitle);
    }

    private MaterialView toView(CourseMaterial m, TrustedActor actor, AccessRequestStatus requestStatus) {
        boolean isStaff = actor.hasRole(Role.TEACHER, Role.SCHOOL_ADMIN);
        boolean approvedReq = requestStatus == AccessRequestStatus.APPROVED;
        boolean canRead = isStaff || m.isStudentReadable() || m.isStudentDownloadable() || approvedReq;
        boolean canDownload = isStaff || m.isStudentDownloadable() || approvedReq;

        String preview = null;
        if (canRead && m.getExtractedText() != null && !m.getExtractedText().isBlank()) {
            preview = m.getExtractedText().length() > 400
                    ? m.getExtractedText().substring(0, 400) + "..."
                    : m.getExtractedText();
        }
        return new MaterialView(
                m.getId(),
                m.getSchoolId(),
                m.getClassroomId(),
                m.getUnitId(),
                m.getTitle(),
                m.getFileName(),
                m.getContentType(),
                m.getFileSize(),
                m.getPageCount(),
                m.getExtractionMethod(),
                m.isStudentReadable(),
                m.isStudentDownloadable(),
                canRead,
                canDownload,
                requestStatus == null ? null : requestStatus.name(),
                preview,
                m.getUploadedBy(),
                m.getCreatedAt(),
                m.getUpdatedAt()
        );
    }

    private MaterialAccessRequestView toRequestView(MaterialAccessRequest r, String materialTitle) {
        return new MaterialAccessRequestView(
                r.getId(),
                r.getSchoolId(),
                r.getClassroomId(),
                r.getMaterialId(),
                materialTitle,
                r.getStudentId(),
                r.getStudentName(),
                r.getReason(),
                r.getStatus().name(),
                r.getReviewedBy(),
                r.getCreatedAt(),
                r.getUpdatedAt()
        );
    }
}
