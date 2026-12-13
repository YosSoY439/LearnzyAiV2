package th.ac.mju.itsci.learnzy.learning.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import th.ac.mju.itsci.learnzy.common.Role;
import th.ac.mju.itsci.learnzy.common.TrustedActor;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.PersonaRequest;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.PersonaView;
import th.ac.mju.itsci.learnzy.learning.entity.AiPersona;
import th.ac.mju.itsci.learnzy.learning.entity.Classroom;
import th.ac.mju.itsci.learnzy.learning.exception.ApiException;
import th.ac.mju.itsci.learnzy.learning.repository.AiPersonaRepository;
import th.ac.mju.itsci.learnzy.learning.repository.ClassroomRepository;
import th.ac.mju.itsci.learnzy.learning.security.LearningAuthHelper;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/learning/personas")
public class PersonaController {

    public static final String DEFAULT_AVATAR_KEY = "calm";
    public static final Set<String> VALID_AVATAR_KEYS = Set.of(
            "calm", "experimenter", "explorer", "gamer",
            "logic", "mentor", "positive", "storyteller"
    );

    private final LearningAuthHelper authHelper;
    private final AiPersonaRepository personaRepository;
    private final ClassroomRepository classroomRepository;

    public PersonaController(
            LearningAuthHelper authHelper,
            AiPersonaRepository personaRepository,
            ClassroomRepository classroomRepository
    ) {
        this.authHelper = authHelper;
        this.personaRepository = personaRepository;
        this.classroomRepository = classroomRepository;
    }

    @GetMapping
    public List<PersonaView> listPersonas(HttpServletRequest request) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        return personaRepository.findBySchoolIdOrderByIsDefaultDescCreatedAtDesc(actor.schoolId())
                .stream()
                .map(PersonaController::toView)
                .toList();
    }

    @PostMapping
    @Transactional
    public ResponseEntity<PersonaView> createPersona(
            HttpServletRequest request,
            @RequestBody PersonaRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        if (body == null || body.name() == null || body.name().isBlank()) {
            throw ApiException.badRequest("INVALID_NAME", "Persona name is required");
        }

        AiPersona persona = new AiPersona();
        persona.setSchoolId(actor.schoolId());
        persona.setTeacherId(actor.userId());
        persona.setName(body.name().trim());
        persona.setPersonaStyle(trimToNull(body.personaStyle()));
        persona.setSystemInstruction(trimToNull(body.systemInstruction()));
        persona.setAvatarEmoji(trimToNull(body.avatarEmoji()));
        persona.setAvatarKey(normalizeAvatarKey(body.avatarKey()));
        persona.setDefault(Boolean.TRUE.equals(body.isDefault()));

        AiPersona saved = personaRepository.save(persona);
        return ResponseEntity.status(HttpStatus.CREATED).body(toView(saved));
    }

    @PutMapping("/{id}")
    @Transactional
    public PersonaView updatePersona(
            HttpServletRequest request,
            @PathVariable Long id,
            @RequestBody PersonaRequest body
    ) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        AiPersona persona = personaRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("PERSONA_NOT_FOUND", "AI persona not found"));
        enforceOwnership(actor, persona);

        if (body != null) {
            if (body.name() != null && !body.name().isBlank()) {
                persona.setName(body.name().trim());
            }
            if (body.personaStyle() != null) {
                persona.setPersonaStyle(trimToNull(body.personaStyle()));
            }
            if (body.systemInstruction() != null) {
                persona.setSystemInstruction(trimToNull(body.systemInstruction()));
            }
            if (body.avatarEmoji() != null) {
                persona.setAvatarEmoji(trimToNull(body.avatarEmoji()));
            }
            if (body.avatarKey() != null) {
                persona.setAvatarKey(normalizeAvatarKey(body.avatarKey()));
            }
            if (body.isDefault() != null) {
                persona.setDefault(body.isDefault());
            }
        }
        return toView(personaRepository.save(persona));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public Map<String, Object> deletePersona(HttpServletRequest request, @PathVariable Long id) {
        TrustedActor actor = authHelper.requireSchoolActor(request, Role.TEACHER, Role.SCHOOL_ADMIN);
        AiPersona persona = personaRepository.findByIdAndSchoolId(id, actor.schoolId())
                .orElseThrow(() -> ApiException.notFound("PERSONA_NOT_FOUND", "AI persona not found"));
        enforceOwnership(actor, persona);

        List<Classroom> linked = classroomRepository.findBySchoolIdAndPersonaId(actor.schoolId(), id);
        for (Classroom c : linked) {
            c.setPersonaId(null);
            classroomRepository.save(c);
        }
        personaRepository.delete(persona);
        return Map.of("deleted", true, "id", id);
    }

    private void enforceOwnership(TrustedActor actor, AiPersona persona) {
        if (actor.role() == Role.SCHOOL_ADMIN) {
            return;
        }
        if (persona.getTeacherId() == null || !persona.getTeacherId().equals(actor.userId())) {
            throw ApiException.forbidden("FORBIDDEN", "You can only modify your own AI personas");
        }
    }

    public static String normalizeAvatarKey(String raw) {
        if (raw == null || raw.isBlank()) {
            return DEFAULT_AVATAR_KEY;
        }
        String normalized = raw.trim().toLowerCase(Locale.ROOT);
        if (!VALID_AVATAR_KEYS.contains(normalized)) {
            throw ApiException.badRequest(
                    "INVALID_AVATAR_KEY",
                    "Invalid avatarKey '" + raw.trim() + "'. Valid keys: " + String.join(", ", VALID_AVATAR_KEYS)
            );
        }
        return normalized;
    }

    private static String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public static PersonaView toView(AiPersona p) {
        return new PersonaView(
                p.getId(),
                p.getSchoolId(),
                p.getTeacherId(),
                p.getName(),
                p.getPersonaStyle(),
                p.getSystemInstruction(),
                p.getAvatarEmoji(),
                p.getAvatarKey() == null || p.getAvatarKey().isBlank() ? DEFAULT_AVATAR_KEY : p.getAvatarKey(),
                p.isDefault(),
                p.getCreatedAt()
        );
    }
}
