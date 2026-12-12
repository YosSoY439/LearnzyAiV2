package th.ac.mju.itsci.learnzy.identity.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.identity.entity.AuditLog;

import java.util.List;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {
    List<AuditLog> findTop100ByOrderByCreatedAtDescIdDesc();
    List<AuditLog> findTop100BySchoolIdOrderByCreatedAtDescIdDesc(Long schoolId);
}
