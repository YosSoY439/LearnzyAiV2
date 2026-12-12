package th.ac.mju.itsci.learnzy.learning.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import th.ac.mju.itsci.learnzy.learning.entity.Notification;

import java.util.List;
import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, Long> {
    List<Notification> findTop100BySchoolIdAndRecipientUserIdOrderByCreatedAtDesc(Long schoolId, Long recipientUserId);
    List<Notification> findBySchoolIdAndRecipientUserIdAndIsReadFalse(Long schoolId, Long recipientUserId);
    Optional<Notification> findByIdAndSchoolIdAndRecipientUserId(Long id, Long schoolId, Long recipientUserId);
    long countBySchoolIdAndIsReadFalse(Long schoolId);
    long countBySchoolIdAndTypeAndIsReadFalse(Long schoolId, String type);
}
