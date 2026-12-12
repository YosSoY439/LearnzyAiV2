package th.ac.mju.itsci.learnzy.learning.service;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

@Service
public class MaterialTextExtractor {

    private static final Logger log = LoggerFactory.getLogger(MaterialTextExtractor.class);
    private static final int MAX_EXTRACTED_CHARS = 250_000;

    public ExtractionResult extract(byte[] bytes, String fileName, String contentType) {
        if (bytes == null || bytes.length == 0) {
            return new ExtractionResult("", 0);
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
            return new ExtractionResult(text, 1);
        }
        if ("png".equals(ext) || "jpg".equals(ext) || "jpeg".equals(ext) || "webp".equals(ext) || ct.startsWith("image/")) {
            return new ExtractionResult("", 1);
        }
        return new ExtractionResult("", 0);
    }

    private ExtractionResult extractPdf(byte[] bytes) {
        try (PDDocument doc = Loader.loadPDF(bytes)) {
            int pages = doc.getNumberOfPages();
            if (pages <= 0) {
                return new ExtractionResult("", 0);
            }
            PDFTextStripper stripper = new PDFTextStripper();
            StringBuilder sb = new StringBuilder();
            for (int page = 1; page <= pages; page++) {
                stripper.setStartPage(page);
                stripper.setEndPage(page);
                String pageText = stripper.getText(doc);
                if (pageText != null && !pageText.isBlank()) {
                    if (!sb.isEmpty()) {
                        sb.append("\n\n");
                    }
                    sb.append("[หน้า ").append(page).append("]\n").append(pageText.trim());
                    if (sb.length() >= MAX_EXTRACTED_CHARS) {
                        sb.setLength(MAX_EXTRACTED_CHARS);
                        break;
                    }
                }
            }
            return new ExtractionResult(sb.toString(), pages);
        } catch (Exception ex) {
            log.warn("PDF text extraction fallback triggered: {}", ex.getMessage());
            return new ExtractionResult("", 0);
        }
    }

    public record ExtractionResult(String extractedText, int pageCount) {}
}
