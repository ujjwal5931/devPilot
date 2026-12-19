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

    /** One indexing (search) model. requestsToday/requestLimit are in {@code unit}. */
    public record EmbeddingUsage(
            String id,
            String provider,
            String model,
            boolean configured,
            boolean active,
            long requestsToday,
            long requestLimit,
            String unit,
            boolean resetsDaily,
            double percentUsed,
            boolean rateLimited,
            String privacyNote) {
    }

    public record AiUsageResponse(
            String activeProvider,
            List<ProviderUsage> providers,
            EmbeddingUsage embedding,
            List<EmbeddingUsage> embeddings,
            boolean canChangeEmbedding,
            Instant resetsAt) {
    }

    public record ChooseEmbeddingRequest(String provider) {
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
            int estimatedMinutes,
            long units,
            String unit) {
    }
}
