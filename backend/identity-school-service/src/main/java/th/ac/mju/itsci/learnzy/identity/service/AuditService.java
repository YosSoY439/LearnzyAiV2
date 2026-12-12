package th.ac.mju.itsci.learnzy.identity.service;

import org.springframework.stereotype.Service;
import th.ac.mju.itsci.learnzy.identity.entity.AuditLog;
import th.ac.mju.itsci.learnzy.identity.entity.UserAccount;
import th.ac.mju.itsci.learnzy.identity.repository.AuditLogRepository;

@Service
public class AuditService {

    private final AuditLogRepository auditLogRepository;

    public AuditService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    public void log(Long schoolId, UserAccount actor, String action, String targetType, String targetId, String detail) {
        AuditLog log = new AuditLog();
        log.setSchoolId(schoolId);
        log.setActorUserId(actor != null ? actor.getId() : null);
        log.setActorUsername(actor != null ? actor.getUsername() : "system");
        log.setAction(action);
        log.setTargetType(targetType);
        log.setTargetId(targetId);
        log.setDetail(detail);
        auditLogRepository.save(log);
    }
}
