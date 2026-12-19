package devPilot.backend.dto;

import java.time.Instant;
import java.util.List;

/** What the AI settings panel shows. Every percentage is a rough estimate of today's free quota. */
public final class AiDtos {

    private AiDtos() {
    }

    public record ProviderUsage(
            String id,
            String name,
            String model,
            boolean configured,
            boolean active,
            long requestsToday,
            long requestLimit,
            long tokensToday,
            long tokenLimit,
            double percentUsed,
            double percentPerQuestion,
            double percentPerInterview,
            boolean rateLimited,
            boolean exactCount,
            List<ModelOption> models) {
    }

    public record ModelOption(String id, String name, Integer contextLength) {
    }

    public record EmbeddingUsage(
            String provider,
            String model,
            long requestsToday,
            long requestLimit,
            double percentUsed,
            boolean rateLimited) {
    }

    public record AiUsageResponse(
            String activeProvider,
            List<ProviderUsage> providers,
            EmbeddingUsage embedding,
            Instant resetsAt) {
    }

    public record ChooseProviderRequest(String provider, String model) {
    }

    /** Before indexing: how much of today's embedding quota a repository will roughly use. */
    public record IndexEstimate(
            int files,
            int estimatedChunks,
            double percentOfDaily,
            long remainingToday,
            boolean fitsToday,
            int estimatedMinutes) {
    }
}
