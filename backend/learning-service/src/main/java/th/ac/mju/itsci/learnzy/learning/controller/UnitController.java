package th.ac.mju.itsci.learnzy.learning.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.UnitRequest;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.UnitView;
import th.ac.mju.itsci.learnzy.learning.entity.Assignment;
import th.ac.mju.itsci.learnzy.learning.entity.CourseMaterial;
import th.ac.mju.itsci.learnzy.learning.entity.LessonUnit;
import th.ac.mju.itsci.learnzy.learning.exception.ApiException;
import th.ac.mju.itsci.learnzy.learning.repository.AssignmentRepository;
import th.ac.mju.itsci.learnzy.learning.repository.CourseMaterialRepository;
import th.ac.mju.itsci.learnzy.learning.repository.LessonUnitRepository;
import th.ac.mju.itsci.learnzy.learning.security.LearningAuthHelper;
import th.ac.mju.itsci.learnzy.learning.service.ClassroomAccessService;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/learning")
public class UnitController {

    private final LearningAuthHelper authHelper;
    private final ClassroomAccessService accessService;
    private final LessonUnitRepository unitRepository;
    private final CourseMaterialRepository materialRepository;
    private final AssignmentRepository assignmentRepository;

    public UnitController(
            LearningAuthHelper authHelper,
            ClassroomAccessService accessService,
            LessonUnitRepository unitRepository,
            CourseMaterialRepository materialRepository,
            AssignmentRepository assignmentRepository
    ) {
        this.authHelper = authHelper;
        this.accessService = accessService;
        this.unitRepository = unitRepository;
        this.materialRepository = materialRepository;
        this.assignmentRepository = assignmentRepository;
    }

    @GetMapping("/classrooms/{id}/units")
    public List<UnitView> listUnits(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN, Role.STUDENT);
        accessService.requireClassroomAccess(id, actor, false);
        return unitRepository.findBySchoolIdAndClassroomIdOrderBySortOrderAscIdAsc(actor.schoolId(), id)
                .stream()
                .map(UnitController::toView)
                .toList();
    }

    @PostMapping("/classrooms/{id}/units")
    @Transactional
    public ResponseEntity<UnitView> createUnit(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody UnitRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        accessService.requireManageClassroom(id, actor);
        if (body == null || body.title() == null || body.title().isBlank()) {
            throw ApiException.badRequest("INVALID_TITLE", "Unit title is required");
        }
        LessonUnit unit = new LessonUnit();
        unit.setSchoolId(actor.schoolId());
        unit.setClassroomId(id);
        unit.setTitle(body.title().trim());
        unit.setDescription(body.description() == null ? null : body.description().trim());
        unit.setSortOrder(body.sortOrder() == null ? 0 : body.sortOrder());
        return ResponseEntity.status(HttpStatus.CREATED).body(toView(unitRepository.save(unit)));
    }

    @PutMapping("/units/{unitId}")
    @Transactional
    public UnitView updateUnit(
            HttpServletRequest request,
            @PathVariable Long unitId,
            @RequestBody UnitRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        LessonUnit unit = unitRepository.findByIdAndSchoolId(unitId, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("UNIT_NOT_FOUND", "Lesson unit not found"));
        accessService.requireManageClassroom(unit.getClassroomId(), actor);

        if (body != null) {
            if (body.title() != null && !body.title().isBlank()) {
                unit.setTitle(body.title().trim());
            }
            if (body.description() != null) {
                unit.setDescription(body.description().trim());
            }
            if (body.sortOrder() != null) {
                unit.setSortOrder(body.sortOrder());
            }
        }
        return toView(unitRepository.save(unit));
    }

    @DeleteMapping("/units/{unitId}")
    @Transactional
    public Map<String, Object> deleteUnit(HttpServletRequest request, @PathVariable Long unitId) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        LessonUnit unit = unitRepository.findByIdAndSchoolId(unitId, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("UNIT_NOT_FOUND", "Lesson unit not found"));
        accessService.requireManageClassroom(unit.getClassroomId(), actor);

        for (CourseMaterial m : materialRepository.findBySchoolIdAndUnitId(actor.schoolId(), unitId)) {
            m.setUnitId(null);
            materialRepository.save(m);
        }
        for (Assignment a : assignmentRepository.findBySchoolIdAndUnitId(actor.schoolId(), unitId)) {
            a.setUnitId(null);
            assignmentRepository.save(a);
        }
        unitRepository.delete(unit);
        return Map.of("deleted", true, "id", unitId);
    }

    public static UnitView toView(LessonUnit u) {
        return new UnitView(
                u.getId(),
                u.getSchoolId(),
                u.getClassroomId(),
                u.getTitle(),
                u.getDescription(),
                u.getSortOrder(),
                u.getCreatedAt()
        );
    }
}
