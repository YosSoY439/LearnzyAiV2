package th.ac.mju.itsci.learnzy.common;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;

public final class JwtTokenUtil {

    private static final String HMAC_ALG = "HmacSHA256";
    private static final String HEADER_JSON = "{\"alg\":\"HS256\",\"typ\":\"JWT\"}";
    private static final Base64.Encoder URL_ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder URL_DECODER = Base64.getUrlDecoder();
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private JwtTokenUtil() {
    }

    public static String issueToken(
            Long userId,
            Long schoolId,
            String username,
            Role role,
            int tokenVersion,
            String secret,
            long ttlSeconds
    ) {
        if (userId == null || username == null || username.isBlank() || role == null) {
            throw new IllegalArgumentException("userId, username, and role are required");
        }
        if (secret == null || secret.isBlank()) {
            throw new IllegalArgumentException("JWT secret must not be blank");
        }
        long exp = Instant.now().getEpochSecond() + ttlSeconds;
        TokenPayload payload = new TokenPayload(userId, schoolId, username, role, tokenVersion, exp);
        String headerPart = URL_ENCODER.encodeToString(HEADER_JSON.getBytes(StandardCharsets.UTF_8));
        String payloadPart = URL_ENCODER.encodeToString(
                OBJECT_MAPPER.writeValueAsBytes(payload)
        );
        String signingInput = headerPart + "." + payloadPart;
        String sigPart = URL_ENCODER.encodeToString(sign(signingInput, secret));
        return signingInput + "." + sigPart;
    }

    public static Optional<TokenPayload> verifyToken(String token, String secret) {
        if (token == null || token.isBlank() || secret == null || secret.isBlank()) {
            return Optional.empty();
        }
        String[] parts = token.split("\\.");
        if (parts.length != 3) {
            return Optional.empty();
        }
        try {
            byte[] providedSig = URL_DECODER.decode(parts[2]);
            byte[] expectedSig = sign(parts[0] + "." + parts[1], secret);
            if (!MessageDigest.isEqual(expectedSig, providedSig)) {
                return Optional.empty();
            }

            JsonNode header = OBJECT_MAPPER.readTree(URL_DECODER.decode(parts[0]));
            if (!"HS256".equals(header.path("alg").asString())) {
                return Optional.empty();
            }

            TokenPayload payload = OBJECT_MAPPER.readValue(URL_DECODER.decode(parts[1]), TokenPayload.class);
            if (payload == null
                    || payload.userId() == null
                    || payload.username() == null
                    || payload.username().isBlank()
                    || payload.role() == null) {
                return Optional.empty();
            }
            if (payload.exp() <= Instant.now().getEpochSecond()) {
                return Optional.empty();
            }
            return Optional.of(payload);
        } catch (Exception ex) {
            return Optional.empty();
        }
    }

    private static byte[] sign(String data, String secret) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALG);
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), HMAC_ALG));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("HMAC-SHA256 signing failed", ex);
        }
    }
}
