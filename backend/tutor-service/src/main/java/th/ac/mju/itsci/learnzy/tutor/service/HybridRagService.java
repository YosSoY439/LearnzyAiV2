package th.ac.mju.itsci.learnzy.tutor.service;

import org.springframework.stereotype.Service;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.Citation;
import th.ac.mju.itsci.learnzy.tutor.dto.TutorDtos.LearningMaterialSnippet;

import java.util.*;

@Service
public class HybridRagService {

    private static final int CHUNK_SIZE = 420;
    private static final int CHUNK_OVERLAP = 80;
    private static final double RELEVANCE_THRESHOLD = 0.18;
    private static final int MAX_CITATIONS = 2;

    private static final Set<String> STOP_WORDS = Set.of(
            "the", "and", "for", "with", "that", "this", "from", "what", "how", "why", "are", "was", "were",
            "การ", "ความ", "ของ", "และ", "หรือ", "คือ", "อะไร", "ช่วย", "หน่อย", "ครับ", "ค่ะ", "นะ", "ที่", "ใน", "ได้", "ไม่"
    );

    public List<Citation> findRelevantCitations(String userMessage, List<LearningMaterialSnippet> materials) {
        if (userMessage == null || userMessage.isBlank() || materials == null || materials.isEmpty()) {
            return List.of();
        }
        Set<String> queryTokens = extractTokens(userMessage);
        Set<String> queryBigrams = extractBigrams(userMessage);
        if (queryTokens.isEmpty() && queryBigrams.isEmpty()) {
            return List.of();
        }

        List<Citation> candidates = new ArrayList<>();
        for (LearningMaterialSnippet material : materials) {
            if (material == null || material.extractedText() == null || material.extractedText().isBlank()) {
                continue;
            }
            String bestChunk = null;
            double bestScore = 0.0;

            for (String chunk : chunkText(material.extractedText())) {
                double score = scoreChunk(queryTokens, queryBigrams, chunk, material.title());
                if (score > bestScore) {
                    bestScore = score;
                    bestChunk = chunk;
                }
            }

            if (bestChunk != null && bestScore >= RELEVANCE_THRESHOLD) {
                String snippet = bestChunk.length() > 260
                        ? bestChunk.substring(0, 257).trim() + "..."
                        : bestChunk.trim();
                double rounded = Math.round(bestScore * 100.0) / 100.0;
                candidates.add(new Citation(material.id(), material.title(), snippet, rounded));
            }
        }

        candidates.sort(Comparator.comparingDouble(Citation::score).reversed());
        return candidates.size() <= MAX_CITATIONS
                ? candidates
                : new ArrayList<>(candidates.subList(0, MAX_CITATIONS));
    }

    public List<String> chunkText(String text) {
        if (text == null || text.isBlank()) {
            return List.of();
        }
        String normalized = text.replaceAll("\\s+", " ").trim();
        if (normalized.length() <= CHUNK_SIZE) {
            return List.of(normalized);
        }
        List<String> chunks = new ArrayList<>();
        int start = 0;
        while (start < normalized.length()) {
            int end = Math.min(start + CHUNK_SIZE, normalized.length());
            if (end < normalized.length()) {
                int space = normalized.lastIndexOf(' ', end);
                if (space > start + CHUNK_SIZE / 2) {
                    end = space;
                }
            }
            chunks.add(normalized.substring(start, end).trim());
            if (end >= normalized.length()) {
                break;
            }
            start = Math.max(start + 1, end - CHUNK_OVERLAP);
        }
        return chunks;
    }

    private double scoreChunk(Set<String> queryTokens, Set<String> queryBigrams, String chunk, String title) {
        String combined = (title != null ? title + " " : "") + chunk;
        Set<String> chunkTokens = extractTokens(combined);
        Set<String> chunkBigrams = extractBigrams(combined);

        double tokenScore = 0.0;
        if (!queryTokens.isEmpty()) {
            int hits = 0;
            String lowerCombined = combined.toLowerCase(Locale.ROOT);
            for (String token : queryTokens) {
                if (chunkTokens.contains(token) || (token.length() >= 3 && lowerCombined.contains(token))) {
                    hits++;
                }
            }
            tokenScore = (double) hits / queryTokens.size();
        }

        double bigramScore = 0.0;
        if (!queryBigrams.isEmpty() && !chunkBigrams.isEmpty()) {
            int hits = 0;
            for (String bg : queryBigrams) {
                if (chunkBigrams.contains(bg)) {
                    hits++;
                }
            }
            bigramScore = (double) hits / queryBigrams.size();
        }

        return (0.65 * tokenScore) + (0.35 * bigramScore);
    }

    private Set<String> extractTokens(String text) {
        String lower = text.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9\\u0E00-\\u0E7F\\s]", " ");
        Set<String> tokens = new HashSet<>();
        for (String part : lower.split("\\s+")) {
            if (part.length() >= 2 && !STOP_WORDS.contains(part)) {
                tokens.add(part);
            }
        }
        return tokens;
    }

    private Set<String> extractBigrams(String text) {
        String compact = text.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9\\u0E00-\\u0E7F]", "");
        Set<String> bigrams = new HashSet<>();
        if (compact.length() < 3) {
            return bigrams;
        }
        // Use character trigrams for Thai/English robust substring matching without a Thai segmenter
        int n = 3;
        for (int i = 0; i <= compact.length() - n; i++) {
            bigrams.add(compact.substring(i, i + n));
        }
        return bigrams;
    }
}
