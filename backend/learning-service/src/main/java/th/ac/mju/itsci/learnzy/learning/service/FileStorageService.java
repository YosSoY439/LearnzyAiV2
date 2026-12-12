package th.ac.mju.itsci.learnzy.learning.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import th.ac.mju.itsci.learnzy.learning.exception.ApiException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class FileStorageService {

    private static final Logger log = LoggerFactory.getLogger(FileStorageService.class);
    private static final long MAX_FILE_BYTES = 25L * 1024 * 1024;
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of("pdf", "png", "jpg", "jpeg", "webp", "txt", "md");
    private static final Map<String, String> EXTENSION_CONTENT_TYPES = Map.of(
            "pdf", "application/pdf",
            "png", "image/png",
            "jpg", "image/jpeg",
            "jpeg", "image/jpeg",
            "webp", "image/webp",
            "txt", "text/plain; charset=UTF-8",
            "md", "text/markdown; charset=UTF-8"
    );
    private static final DateTimeFormatter AMZ_DATE_FMT = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'")
            .withZone(ZoneOffset.UTC);
    private static final DateTimeFormatter DATE_STAMP_FMT = DateTimeFormatter.ofPattern("yyyyMMdd")
            .withZone(ZoneOffset.UTC);

    private final Path localRoot;
    private final String r2Endpoint;
    private final String r2Bucket;
    private final String r2AccessKeyId;
    private final String r2SecretAccessKey;
    private final String r2Region;
    private final boolean r2Enabled;
    private final HttpClient httpClient;

    public FileStorageService(
            @Value("${learnzy.storage.dir:./uploads/learnzy-v2}") String storageDir,
            @Value("${learnzy.storage.r2.endpoint:}") String r2Endpoint,
            @Value("${learnzy.storage.r2.bucket:}") String r2Bucket,
            @Value("${learnzy.storage.r2.access-key-id:}") String r2AccessKeyId,
            @Value("${learnzy.storage.r2.secret-access-key:}") String r2SecretAccessKey,
            @Value("${learnzy.storage.r2.region:auto}") String r2Region
    ) {
        this.localRoot = Paths.get(storageDir).toAbsolutePath().normalize();
        this.r2Endpoint = r2Endpoint == null ? "" : r2Endpoint.trim().replaceAll("/+$", "");
        this.r2Bucket = r2Bucket == null ? "" : r2Bucket.trim();
        this.r2AccessKeyId = r2AccessKeyId == null ? "" : r2AccessKeyId.trim();
        this.r2SecretAccessKey = r2SecretAccessKey == null ? "" : r2SecretAccessKey.trim();
        this.r2Region = (r2Region == null || r2Region.isBlank()) ? "auto" : r2Region.trim();
        this.r2Enabled = !this.r2Endpoint.isBlank()
                && !this.r2Bucket.isBlank()
                && !this.r2AccessKeyId.isBlank()
                && !this.r2SecretAccessKey.isBlank();
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public boolean isR2Enabled() {
        return r2Enabled;
    }

    public StoredFile store(Long schoolId, String category, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw ApiException.badRequest("EMPTY_FILE", "Uploaded file is required and cannot be empty");
        }
        if (file.getSize() > MAX_FILE_BYTES) {
            throw ApiException.badRequest("FILE_TOO_LARGE", "File size exceeds 25MB limit");
        }
        String sanitizedName = sanitizeFilename(file.getOriginalFilename());
        String ext = extractExtension(sanitizedName);
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw ApiException.badRequest(
                    "UNSUPPORTED_FILE_TYPE",
                    "Unsupported file extension '." + ext + "'. Allowed: pdf, png, jpg, jpeg, webp, txt, md"
            );
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw ApiException.badRequest("FILE_READ_ERROR", "Unable to read uploaded file");
        }
        if (bytes.length == 0) {
            throw ApiException.badRequest("EMPTY_FILE", "Uploaded file is empty");
        }
        if (bytes.length > MAX_FILE_BYTES) {
            throw ApiException.badRequest("FILE_TOO_LARGE", "File size exceeds 25MB limit");
        }

        String safeCategory = category == null ? "files" : category.replaceAll("[^a-zA-Z0-9_-]", "");
        if (safeCategory.isBlank()) {
            safeCategory = "files";
        }
        String storageKey = "school-" + schoolId + "/" + safeCategory + "/" + UUID.randomUUID() + "." + ext;
        String contentType = resolveContentType(file.getContentType(), ext);

        if (r2Enabled) {
            putToR2(storageKey, bytes, contentType);
        } else {
            putToLocal(storageKey, bytes);
        }
        return new StoredFile(storageKey, sanitizedName, contentType, bytes.length, bytes);
    }

    public byte[] load(String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            throw ApiException.notFound("FILE_NOT_FOUND", "Stored file key is missing");
        }
        if (r2Enabled) {
            return getFromR2(storageKey);
        }
        return getFromLocal(storageKey);
    }

    public void delete(String storageKey) {
        if (storageKey == null || storageKey.isBlank()) {
            return;
        }
        try {
            if (r2Enabled) {
                deleteFromR2(storageKey);
            } else {
                deleteFromLocal(storageKey);
            }
        } catch (Exception ex) {
            log.warn("Failed to delete storage object {}: {}", storageKey, ex.getMessage());
        }
    }

    public static String sanitizeFilename(String originalFilename) {
        if (originalFilename == null || originalFilename.isBlank()) {
            return "file.txt";
        }
        String normalized = originalFilename.replace('\\', '/');
        int lastSlash = normalized.lastIndexOf('/');
        String base = lastSlash >= 0 ? normalized.substring(lastSlash + 1) : normalized;
        base = base.replace("..", "");
        // Remove control chars and filesystem-unsafe symbols while preserving Thai & Unicode letters
        base = base.replaceAll("[\\p{Cntrl}<>:\"|?*]", "").trim();
        if (base.isEmpty()) {
            return "file.txt";
        }
        if (base.length() > 180) {
            int dot = base.lastIndexOf('.');
            if (dot > 0 && dot > base.length() - 12) {
                String ext = base.substring(dot);
                base = base.substring(0, 180 - ext.length()) + ext;
            } else {
                base = base.substring(0, 180);
            }
        }
        return base;
    }

    public static String extractExtension(String filename) {
        int dot = filename.lastIndexOf('.');
        if (dot < 0 || dot == filename.length() - 1) {
            return "";
        }
        return filename.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private String resolveContentType(String supplied, String ext) {
        String defaultType = EXTENSION_CONTENT_TYPES.getOrDefault(ext, "application/octet-stream");
        if (supplied == null || supplied.isBlank() || supplied.equalsIgnoreCase("application/octet-stream")) {
            return defaultType;
        }
        return supplied;
    }

    // ---- Local Disk Fallback ----
    private Path resolveLocalPath(String storageKey) {
        Path resolved = localRoot.resolve(storageKey).normalize();
        if (!resolved.startsWith(localRoot)) {
            throw ApiException.badRequest("INVALID_STORAGE_KEY", "Invalid storage path");
        }
        return resolved;
    }

    private void putToLocal(String storageKey, byte[] bytes) {
        try {
            Path target = resolveLocalPath(storageKey);
            Files.createDirectories(target.getParent());
            Files.write(target, bytes);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to write file to local storage", ex);
        }
    }

    private byte[] getFromLocal(String storageKey) {
        Path target = resolveLocalPath(storageKey);
        if (!Files.exists(target)) {
            throw ApiException.notFound("FILE_NOT_FOUND", "Stored file was not found");
        }
        try {
            return Files.readAllBytes(target);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to read file from local storage", ex);
        }
    }

    private void deleteFromLocal(String storageKey) throws IOException {
        Path target = resolveLocalPath(storageKey);
        Files.deleteIfExists(target);
    }

    // ---- Cloudflare R2 S3-compatible (AWS SigV4) ----
    private void putToR2(String storageKey, byte[] bytes, String contentType) {
        HttpResponse<byte[]> response = sendSignedR2Request("PUT", storageKey, bytes, contentType);
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException("R2 PUT failed with HTTP " + response.statusCode());
        }
    }

    private byte[] getFromR2(String storageKey) {
        HttpResponse<byte[]> response = sendSignedR2Request("GET", storageKey, new byte[0], null);
        if (response.statusCode() == 404) {
            throw ApiException.notFound("FILE_NOT_FOUND", "Stored file was not found in R2");
        }
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException("R2 GET failed with HTTP " + response.statusCode());
        }
        return response.body();
    }

    private void deleteFromR2(String storageKey) {
        HttpResponse<byte[]> response = sendSignedR2Request("DELETE", storageKey, new byte[0], null);
        if (response.statusCode() >= 400 && response.statusCode() != 404) {
            log.warn("R2 DELETE returned HTTP {} for key {}", response.statusCode(), storageKey);
        }
    }

    private HttpResponse<byte[]> sendSignedR2Request(String method, String storageKey, byte[] payload, String contentType) {
        try {
            String encodedPath = encodeS3Path("/" + r2Bucket + "/" + storageKey);
            URI uri = URI.create(r2Endpoint + encodedPath);
            String host = uri.getPort() > 0 ? uri.getHost() + ":" + uri.getPort() : uri.getHost();

            Instant now = Instant.now();
            String amzDate = AMZ_DATE_FMT.format(now);
            String dateStamp = DATE_STAMP_FMT.format(now);
            String payloadHash = sha256Hex(payload);

            String canonicalHeaders = "host:" + host + "\n"
                    + "x-amz-content-sha256:" + payloadHash + "\n"
                    + "x-amz-date:" + amzDate + "\n";
            String signedHeaders = "host;x-amz-content-sha256;x-amz-date";

            String canonicalRequest = method + "\n"
                    + encodedPath + "\n"
                    + "\n"
                    + canonicalHeaders + "\n"
                    + signedHeaders + "\n"
                    + payloadHash;

            String credentialScope = dateStamp + "/" + r2Region + "/s3/aws4_request";
            String stringToSign = "AWS4-HMAC-SHA256\n"
                    + amzDate + "\n"
                    + credentialScope + "\n"
                    + sha256Hex(canonicalRequest.getBytes(StandardCharsets.UTF_8));

            byte[] signingKey = deriveSigningKey(r2SecretAccessKey, dateStamp, r2Region, "s3");
            String signature = toHex(hmacSha256(signingKey, stringToSign));

            String authorization = "AWS4-HMAC-SHA256 Credential=" + r2AccessKeyId + "/" + credentialScope
                    + ", SignedHeaders=" + signedHeaders
                    + ", Signature=" + signature;

            HttpRequest.Builder reqBuilder = HttpRequest.newBuilder()
                    .uri(uri)
                    .timeout(Duration.ofSeconds(30))
                    .header("x-amz-date", amzDate)
                    .header("x-amz-content-sha256", payloadHash)
                    .header("Authorization", authorization);

            if (contentType != null && !contentType.isBlank()) {
                reqBuilder.header("Content-Type", contentType);
            }

            if ("PUT".equals(method)) {
                reqBuilder.PUT(HttpRequest.BodyPublishers.ofByteArray(payload));
            } else if ("DELETE".equals(method)) {
                reqBuilder.DELETE();
            } else {
                reqBuilder.GET();
            }

            return httpClient.send(reqBuilder.build(), HttpResponse.BodyHandlers.ofByteArray());
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Cloudflare R2 request failed: " + ex.getMessage(), ex);
        }
    }

    private static String encodeS3Path(String path) {
        String[] segments = path.split("/", -1);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < segments.length; i++) {
            if (i > 0) {
                sb.append('/');
            }
            sb.append(URLEncoder.encode(segments[i], StandardCharsets.UTF_8)
                    .replace("+", "%20")
                    .replace("%7E", "~"));
        }
        return sb.toString();
    }

    private static byte[] deriveSigningKey(String secretKey, String dateStamp, String region, String service) throws Exception {
        byte[] kDate = hmacSha256(("AWS4" + secretKey).getBytes(StandardCharsets.UTF_8), dateStamp);
        byte[] kRegion = hmacSha256(kDate, region);
        byte[] kService = hmacSha256(kRegion, service);
        return hmacSha256(kService, "aws4_request");
    }

    private static byte[] hmacSha256(byte[] key, String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
    }

    private static String sha256Hex(byte[] data) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        return toHex(digest.digest(data));
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    public record StoredFile(
            String storageKey,
            String sanitizedFileName,
            String contentType,
            long fileSize,
            byte[] bytes
    ) {}
}
