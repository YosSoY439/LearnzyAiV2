package th.ac.mju.itsci.learnzy.common;

import java.time.Instant;
import java.util.UUID;

public record EventEnvelope(
        String eventId,
        String eventType,
        Long schoolId,
        String payloadJson,
        String occurredAt
) {
    public static EventEnvelope of(String eventType, Long schoolId, String payloadJson) {
        return new EventEnvelope(
                UUID.randomUUID().toString(),
                eventType,
                schoolId,
                payloadJson,
                Instant.now().toString()
        );
    }
}
