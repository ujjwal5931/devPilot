package devPilot.backend.services;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.ai.document.Document;

import devPilot.backend.services.ai.AiQuota;
import devPilot.backend.services.indexing.CodeChunker;
import devPilot.backend.services.indexing.CodeFileFilter;

class IndexingPiecesTest {

    @Test
    void chunksKeepLineNumbersAndCoverWholeFile() {
        CodeChunker chunker = new CodeChunker(400, new CodeFileFilter());
        StringBuilder file = new StringBuilder();
        int i = 1;
        while (i <= 100) {
            file.append("int line").append(i).append(" = ").append(i).append(";\n");
            i++;
        }
        List<Document> chunks = chunker.chunkFile("repo-1", "src/Main.java", file.toString());

        assertTrue(chunks.size() > 1);
        assertEquals(1, chunks.get(0).getMetadata().get("startLine"));
        Document last = chunks.get(chunks.size() - 1);
        assertTrue((int) last.getMetadata().get("endLine") >= 100);
        assertTrue(chunks.get(0).getText().startsWith("File: src/Main.java (lines 1-"));
        assertEquals("repo-1", chunks.get(0).getMetadata().get("repoId"));
    }

    @Test
    void emptyFileGivesNoChunks() {
        CodeChunker chunker = new CodeChunker(400, new CodeFileFilter());
        assertTrue(chunker.chunkFile("r", "a.txt", "   \n  ").isEmpty());
    }

    @Test
    void recognisesAiQuotaErrors() {
        RuntimeException perMinute = new RuntimeException("429 . You exceeded your current quota ... embed_content_free_tier_requests ... Please retry in 24.8s.");
        RuntimeException perDay = new RuntimeException("429 Quota exceeded for metric: EmbedContentRequestsPerDayPerProject");
        RuntimeException other = new RuntimeException("Connection reset");
        RuntimeException sqlWithNumbers = new RuntimeException("Batch insert failed: [0.0429, -0.1429, 3.4290] expected 768 dimensions, not 384");
        assertFalse(AiQuota.isRateLimit(sqlWithNumbers));
        assertFalse(AiQuota.isAuthError(new RuntimeException("value 0.401 out of range")));

        assertTrue(AiQuota.isRateLimit(perMinute));
        assertFalse(AiQuota.isDailyLimit(perMinute));
        assertTrue(AiQuota.isDailyLimit(perDay));
        assertFalse(AiQuota.isRateLimit(other));
        assertTrue(AiQuota.friendlyMessage(perMinute).contains("Wait a minute"));
        assertTrue(AiQuota.friendlyMessage(perDay).contains("daily limit"));
        assertTrue(AiQuota.isAuthError(new RuntimeException("401 Invalid API Key")));
    }

    @Test
    void extractsJsonFromModelReplies() {
        String fenced = "Sure!\n```json\n{\"score\": 7, \"summary\": \"Good {nested} text\"}\n```";
        assertEquals("{\"score\": 7, \"summary\": \"Good {nested} text\"}",
                devPilot.backend.services.interview.InterviewService.extractJson(fenced));
        assertEquals(null, devPilot.backend.services.interview.InterviewService.extractJson("no json here"));
    }

    @Test
    void retryWaitsAndSucceeds() {
        AiQuota quota = new AiQuota(6000);
        int[] calls = { 0 };
        String result = quota.withRetry(() -> {
            calls[0]++;
            if (calls[0] == 1) {
                throw new RuntimeException("429 quota exceeded, Please retry in 0.01s.");
            }
            return "ok";
        });
        assertEquals("ok", result);
        assertEquals(2, calls[0]);
    }
}
