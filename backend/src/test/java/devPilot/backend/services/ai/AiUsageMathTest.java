package devPilot.backend.services.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import devPilot.backend.services.indexing.IndexingService;

class AiUsageMathTest {

    @Test
    void placeholderKeysAreNotTreatedAsKeys() {
        assertFalse(AiModels.looksLikeKey(null));
        assertFalse(AiModels.looksLikeKey(""));
        assertFalse(AiModels.looksLikeKey("paste-your-groq-key-here"));
        assertFalse(AiModels.looksLikeKey("missing"));
        assertTrue(AiModels.looksLikeKey("gsk_abcdefghijklmnopqrstuvwxyz0123456789"));
    }

    @Test
    void percentagesAreRoundedAndSafe() {
        assertEquals(25.0, AiUsageService.round(AiUsageService.ratio(250, 1000)));
        assertEquals(0.0, AiUsageService.ratio(10, 0));
        assertEquals(33.3, AiUsageService.round(AiUsageService.ratio(1, 3)));
    }

    @Test
    void chunkEstimateFollowsChunkSize() {
        assertEquals(1, IndexingServiceAccess.estimate(0));
        assertEquals(1, IndexingServiceAccess.estimate(1000));
        assertEquals(8, IndexingServiceAccess.estimate(10_000)); // 10 000 / 1350 rounded up
    }

    /** IndexingService.estimateChunks is package-private in another package */
    static final class IndexingServiceAccess {
        static long estimate(long size) {
            try {
                var m = IndexingService.class.getDeclaredMethod("estimateChunks", long.class, int.class);
                m.setAccessible(true);
                return (long) m.invoke(null, size, 1500);
            } catch (ReflectiveOperationException ex) {
                throw new IllegalStateException(ex);
            }
        }
    }
}
