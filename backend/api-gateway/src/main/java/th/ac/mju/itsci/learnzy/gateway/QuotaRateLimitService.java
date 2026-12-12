package th.ac.mju.itsci.learnzy.gateway;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class QuotaRateLimitService {

    private final String upstashUrl;
    private final String upstashToken;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    // shortcut: in-memory fallback is per-JVM instance; set UPSTASH_REDIS_REST_URL/TOKEN for multi-instance limits
    private final ConcurrentHashMap<String, WindowEntry> localCounters = new ConcurrentHashMap<>();

    public QuotaRateLimitService(
            @Value("${learnzy.redis.upstash-url:}") String upstashUrl,
            @Value("${learnzy.redis.upstash-token:}") String upstashToken,
            ObjectMapper objectMapper
    ) {
        this.upstashUrl = upstashUrl == null ? "" : upstashUrl.trim().replaceAll("/+$", "");
        this.upstashToken = upstashToken == null ? "" : upstashToken.trim();
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2))
                .build();
    }

    public String getRedisMode() {
        return isUpstashEnabled() ? "upstash" : "in-memory";
    }

    public boolean allowRequest(String bucket, String subject, int maxPerMinute) {
        if (maxPerMinute <= 0) {
            return true;
        }
        long epochMinute = Instant.now().getEpochSecond() / 60;
        String key = "rl:" + bucket + ":" + subject + ":" + epochMinute;
        long count = incrementAndGet(key, 65);
        return count <= maxPerMinute;
    }

    public boolean allowSchoolDailyQuota(Long schoolId, int dailyLimit) {
        if (schoolId == null || dailyLimit <= 0) {
            return true;
        }
        String day = LocalDate.now(ZoneOffset.UTC).toString();
        String key = "quota:school:" + schoolId + ":" + day;
        long count = incrementAndGet(key, 90_000);
        return count <= dailyLimit;
    }

    public void clearLocalCounters() {
        localCounters.clear();
    }

    private boolean isUpstashEnabled() {
        return !upstashUrl.isEmpty() && !upstashToken.isEmpty();
    }

    private long incrementAndGet(String key, long ttlSeconds) {
        if (isUpstashEnabled()) {
            Long remote = incrementUpstash(key, ttlSeconds);
            if (remote != null) {
                return remote;
            }
        }
        return incrementLocal(key, ttlSeconds);
    }

    private Long incrementUpstash(String key, long ttlSeconds) {
        try {
            String body = objectMapper.writeValueAsString(List.of(
                    List.of("INCR", key),
                    List.of("EXPIRE", key, ttlSeconds)
            ));
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(upstashUrl + "/pipeline"))
                    .timeout(Duration.ofSeconds(2))
                    .header("Authorization", "Bearer " + upstashToken)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(response.body());
                if (root.isArray() && root.size() > 0 && root.get(0).has("result")) {
                    return root.get(0).get("result").asLong();
                }
            }
        } catch (Exception ignored) {
            // Fall back to in-memory counter if Upstash is temporarily unreachable
        }
        return null;
    }

    private long incrementLocal(String key, long ttlSeconds) {
        long now = Instant.now().getEpochSecond();
        if (localCounters.size() > 5_000) {
            localCounters.entrySet().removeIf(e -> e.getValue().expiresAtEpochSec <= now);
        }
        WindowEntry entry = localCounters.compute(key, (k, existing) -> {
            if (existing == null || existing.expiresAtEpochSec <= now) {
                return new WindowEntry(now + ttlSeconds);
            }
            return existing;
        });
        return entry.count.incrementAndGet();
    }

    private static final class WindowEntry {
        final long expiresAtEpochSec;
        final AtomicInteger count = new AtomicInteger(0);

        WindowEntry(long expiresAtEpochSec) {
            this.expiresAtEpochSec = expiresAtEpochSec;
        }
    }
}
