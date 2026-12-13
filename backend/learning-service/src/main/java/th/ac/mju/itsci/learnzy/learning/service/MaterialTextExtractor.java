package th.ac.mju.itsci.learnzy.learning.service;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Locale;

@Service
public class MaterialTextExtractor {

    private static final Logger log = LoggerFactory.getLogger(MaterialTextExtractor.class);
    private static final int MAX_EXTRACTED_CHARS = 250_000;
    private static final int MIN_PDF_NON_WHITESPACE_CHARS = 40;
    private static final int MAX_OCR_PAGES = 6;
    private static final float OCR_RENDER_DPI = 120f;

    public static final String METHOD_PDF_TEXT = "PDF_TEXT";
    public static final String METHOD_GEMINI_OCR = "GEMINI_OCR";
    public static final String METHOD_PLAIN_TEXT = "PLAIN_TEXT";
    public static final String METHOD_IMAGE_OCR = "IMAGE_OCR";
    public static final String METHOD_NONE = "NONE";

    private final TutorOcrClient tutorOcrClient;

    public MaterialTextExtractor(TutorOcrClient tutorOcrClient) {
        this.tutorOcrClient = tutorOcrClient;
    }

    public ExtractionResult extract(byte[] bytes, String fileName, String contentType) {
        if (bytes == null || bytes.length == 0) {
            return new ExtractionResult("", 0, METHOD_NONE);
        }
        String ext = FileStorageService.extractExtension(fileName == null ? "" : fileName);
        String ct = contentType == null ? "" : contentType.toLowerCase(Locale.ROOT);

        if ("pdf".equals(ext) || ct.contains("pdf")) {
            return extractPdf(bytes);
        }
        if ("txt".equals(ext) || "md".equals(ext) || ct.startsWith("text/")) {
            String text = new String(bytes, StandardCharsets.UTF_8);
            if (text.startsWith("\uFEFF")) {
                text = text.substring(1);
            }
            text = text.trim();
            if (text.length() > MAX_EXTRACTED_CHARS) {
                text = text.substring(0, MAX_EXTRACTED_CHARS);
            }
            return new ExtractionResult(text, 1, METHOD_PLAIN_TEXT);
        }
        if ("png".equals(ext) || "jpg".equals(ext) || "jpeg".equals(ext) || "webp".equals(ext) || ct.startsWith("image/")) {
            return extractImage(bytes, ext, ct);
        }
        return new ExtractionResult("", 0, METHOD_NONE);
    }

    private ExtractionResult extractImage(byte[] bytes, String ext, String ct) {
        String mimeType = resolveImageMimeType(ext, ct);
        String base64 = Base64.getEncoder().encodeToString(bytes);
        String ocrText = tutorOcrClient.ocrPage(base64, mimeType, 1);
        if (ocrText != null && !ocrText.isBlank()) {
            String trimmed = ocrText.trim();
            if (trimmed.length() > MAX_EXTRACTED_CHARS) {
                trimmed = trimmed.substring(0, MAX_EXTRACTED_CHARS);
            }
            return new ExtractionResult(trimmed, 1, METHOD_IMAGE_OCR);
        }
        return new ExtractionResult("", 1, METHOD_NONE);
    }

    private ExtractionResult extractPdf(byte[] bytes) {
        try (PDDocument doc = Loader.loadPDF(bytes)) {
            int pages = doc.getNumberOfPages();
            if (pages <= 0) {
                return new ExtractionResult("", 0, METHOD_NONE);
            }
            PDFTextStripper stripper = new PDFTextStripper();
            StringBuilder sb = new StringBuilder();
            int nonWhitespaceChars = 0;

            for (int page = 1; page <= pages; page++) {
                stripper.setStartPage(page);
                stripper.setEndPage(page);
                String pageText = stripper.getText(doc);
                if (pageText != null && !pageText.isBlank()) {
                    String trimmedPage = pageText.trim();
                    nonWhitespaceChars += countNonWhitespace(trimmedPage);
                    if (!sb.isEmpty()) {
                        sb.append("\n\n");
                    }
                    sb.append("[หน้า ").append(page).append("]\n").append(trimmedPage);
                    if (sb.length() >= MAX_EXTRACTED_CHARS) {
                        sb.setLength(MAX_EXTRACTED_CHARS);
                        break;
                    }
                }
            }

            if (nonWhitespaceChars >= MIN_PDF_NON_WHITESPACE_CHARS) {
                return new ExtractionResult(sb.toString(), pages, METHOD_PDF_TEXT);
            }

            // Scanned or image-heavy PDF (< 40 non-whitespace chars): render up to 6 pages at 120 DPI for OCR
            String ocrText = extractPdfViaOcr(doc, pages);
            if (!ocrText.isBlank()) {
                return new ExtractionResult(ocrText, pages, METHOD_GEMINI_OCR);
            }
            if (nonWhitespaceChars > 0) {
                return new ExtractionResult(sb.toString(), pages, METHOD_PDF_TEXT);
            }
            return new ExtractionResult("", pages, METHOD_NONE);
        } catch (Exception ex) {
            log.warn("PDF text extraction fallback triggered: {}", ex.getMessage());
            return new ExtractionResult("", 0, METHOD_NONE);
        }
    }

    private String extractPdfViaOcr(PDDocument doc, int totalPages) {
        int pagesToOcr = Math.min(totalPages, MAX_OCR_PAGES);
        PDFRenderer renderer = new PDFRenderer(doc);
        StringBuilder ocrSb = new StringBuilder();

        for (int pageIdx = 0; pageIdx < pagesToOcr; pageIdx++) {
            try {
                BufferedImage image = renderer.renderImageWithDPI(pageIdx, OCR_RENDER_DPI);
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                ImageIO.write(image, "png", baos);
                String base64 = Base64.getEncoder().encodeToString(baos.toByteArray());
                String pageText = tutorOcrClient.ocrPage(base64, "image/png", pageIdx + 1);
                if (pageText != null && !pageText.isBlank()) {
                    if (!ocrSb.isEmpty()) {
                        ocrSb.append("\n\n");
                    }
                    ocrSb.append("[หน้า ").append(pageIdx + 1).append("]\n").append(pageText.trim());
                    if (ocrSb.length() >= MAX_EXTRACTED_CHARS) {
                        ocrSb.setLength(MAX_EXTRACTED_CHARS);
                        break;
                    }
                }
            } catch (Exception ex) {
                log.warn("PDF page {} OCR render/call failed: {}", pageIdx + 1, ex.getMessage());
            }
        }
        return ocrSb.toString();
    }

    private static int countNonWhitespace(String text) {
        int count = 0;
        for (int i = 0; i < text.length(); i++) {
            if (!Character.isWhitespace(text.charAt(i))) {
                count++;
            }
        }
        return count;
    }

    private static String resolveImageMimeType(String ext, String ct) {
        if (ct != null && ct.startsWith("image/")) {
            return ct;
        }
        return switch (ext) {
            case "jpg", "jpeg" -> "image/jpeg";
            case "webp" -> "image/webp";
            default -> "image/png";
        };
    }

    public record ExtractionResult(String extractedText, int pageCount, String extractionMethod) {
        public ExtractionResult(String extractedText, int pageCount) {
            this(extractedText, pageCount, METHOD_NONE);
        }
    }
}
