package th.ac.mju.itsci.learnzy.learning.service;

import org.springframework.stereotype.Service;
import th.ac.mju.itsci.learnzy.learning.dto.LearningDtos.NotificationView;
import th.ac.mju.itsci.learnzy.learning.entity.Notification;
import th.ac.mju.itsci.learnzy.learning.repository.NotificationRepository;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    public Notification create(Long schoolId, Long recipientUserId, String type, String title, String body, String linkPath) {
        Notification notification = new Notification();
        notification.setSchoolId(schoolId);
        notification.setRecipientUserId(recipientUserId);
        notification.setType(type);
        notification.setTitle(title);
        notification.setBody(body);
        notification.setLinkPath(linkPath);
        notification.setRead(false);
        return notificationRepository.save(notification);
    }

    public static NotificationView toView(Notification n) {
        return new NotificationView(
                n.getId(),
                n.getSchoolId(),
                n.getRecipientUserId(),
                n.getType(),
                n.getTitle(),
                n.getBody(),
                n.getLinkPath(),
                n.isRead(),
                n.getCreatedAt()
        );
    }
}
