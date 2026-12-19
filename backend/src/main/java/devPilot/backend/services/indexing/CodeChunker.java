package devPilot.backend.services.indexing;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.ai.document.Document;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import devPilot.backend.services.ai.RagSettings;

/**
 * Splits a source file into chunks of whole lines.
 *
 * <p>Each chunk remembers its start and end line, so chat answers can link to
 * the exact lines on GitHub. Chunks overlap by a few lines so a function that sits
 * on a boundary is still found.
 */
@Component
public class CodeChunker {

    private static final int OVERLAP_LINES = 4;

    private final int maxChars;
    private final CodeFileFilter fileFilter;

    public CodeChunker(
            @Value("${app.indexing.chunk-size:2400}") int maxChars,
            CodeFileFilter fileFilter) {
        this.maxChars = Math.max(400, maxChars);
        this.fileFilter = fileFilter;
    }

    public List<Document> chunkFile(String repoId, String filePath, String content) {
        List<Document> chunks = new ArrayList<>();
        if (content == null || content.isBlank()) {
            return chunks;
        }

        String language = fileFilter.detectLanguage(filePath);
        String[] lines = content.split("\n", -1);

        int start = 0;
        int chunkIndex = 0;
        while (start < lines.length) {
            int end = start;
            int size = 0;
            // Add lines until the chunk is full (always take at least one line)
            while (end < lines.length && (end == start || size + lines[end].length() + 1 <= maxChars)) {
                size += lines[end].length() + 1;
                end++;
            }

            String body = joinLines(lines, start, end);
            if (!body.isBlank()) {
                int startLine = start + 1;
                int endLine = end;
                chunks.add(makeChunk(repoId, filePath, language, chunkIndex, startLine, endLine, body));
                chunkIndex++;
            }

            if (end >= lines.length) {
                break;
            }
            start = Math.max(start + 1, end - OVERLAP_LINES);
        }
        return chunks;
    }

    private static Document makeChunk(
            String repoId,
            String filePath,
            String language,
            int chunkIndex,
            int startLine,
            int endLine,
            String body) {
        Map<String, Object> metadata = new HashMap<>();
        metadata.put(RagSettings.METADATA_REPO_ID, repoId);
        metadata.put("filePath", filePath);
        metadata.put("language", language);
        metadata.put("chunkIndex", chunkIndex);
        metadata.put("startLine", startLine);
        metadata.put("endLine", endLine);

        String text = "File: " + filePath + " (lines " + startLine + "-" + endLine + ")\n" + body;
        return new Document(text, metadata);
    }

    private static String joinLines(String[] lines, int from, int to) {
        StringBuilder sb = new StringBuilder();
        for (int i = from; i < to; i++) {
            sb.append(lines[i]);
            if (i < to - 1) {
                sb.append('\n');
            }
        }
        return sb.toString();
    }
}
