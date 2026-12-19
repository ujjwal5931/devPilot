package devPilot.backend.services.ai.embedding;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import devPilot.backend.services.ai.AiProvider;
import devPilot.backend.services.ai.AiUsageService;
import devPilot.backend.services.ai.AiUsageService.Counts;
import lombok.RequiredArgsConstructor;

/**
 * How much of each indexing model's free allowance is used, and what indexing a repository will
 * roughly cost. Each provider counts differently: Gemini per text per day, OpenRouter per request
 * per day (shared with its free chat models), Voyage in tokens from a one-time allowance.
 */
@Component
@RequiredArgsConstructor
public class EmbeddingQuota {

    /** About 1,500 characters per chunk plus the "File: …" header. */
    static final int TOKENS_PER_CHUNK = 400;

    private final EmbeddingRouter router;
    private final AiUsageService usage;

    @Value("${app.ai.limits.embedding.requests-per-day:1000}")
    private long geminiTextsPerDay;

    @Value("${app.ai.limits.voyage.free-tokens:200000000}")
    private long voyageFreeTokens;

    public record Usage(long used, long limit, double percent, String unit, boolean resetsDaily, boolean limited) {
    }

    public record Estimate(long units, double percent, long remaining, boolean fits, int minutes, String unit) {
    }

    public Usage usage(EmbeddingProvider provider) {
        long used;
        long limit;
        String unit;
        boolean daily = true;
        switch (provider) {
            case GEMINI -> {
                used = usage.today(provider.id(), AiUsageService.KIND_EMBEDDING).requests();
                limit = geminiTextsPerDay;
                unit = "chunks today";
            }
            case OPENROUTER -> {
                long fromKey = usage.today(AiProvider.OPENROUTER, AiUsageService.KIND_CHAT).requests();
                long local = usage.today(AiProvider.OPENROUTER.id(), AiUsageService.KIND_CHAT).requests()
                        + usage.today(provider.id(), AiUsageService.KIND_EMBEDDING_CALLS).requests();
                used = Math.max(fromKey, local);
                limit = usage.requestLimit(AiProvider.OPENROUTER);
                unit = "free requests today (shared with chat)";
            }
            default -> {
                Counts total = usage.total(provider.id(), AiUsageService.KIND_EMBEDDING);
                used = total.tokens();
                limit = voyageFreeTokens;
                unit = "free tokens (one-time)";
                daily = false;
            }
        }
        boolean limited = usage.isLimited(provider.id(), AiUsageService.KIND_EMBEDDING);
        double percent = usage.isLimitedForToday(provider.id(), AiUsageService.KIND_EMBEDDING)
                ? 100 : AiUsageService.round(Math.min(100, AiUsageService.ratio(used, limit)));
        return new Usage(used, limit, percent, unit, daily, limited);
    }

    /** What indexing about {@code chunks} chunks costs with the active model. */
    public Estimate estimate(long chunks) {
        EmbeddingProvider provider = router.active();
        Usage current = usage(provider);
        long units = switch (provider) {
            case GEMINI -> chunks;
            case OPENROUTER -> ceil(chunks, router.batchSize(provider));
            case VOYAGE -> chunks * TOKENS_PER_CHUNK;
        };
        long requests = provider == EmbeddingProvider.GEMINI ? chunks : ceil(chunks, router.batchSize(provider));
        int perMinute = Math.max(1, router.perMinute(provider));
        int minutes = (int) Math.max(1, ceil(requests, perMinute));
        long remaining = Math.max(0, current.limit() - current.used());
        double percent = current.limit() <= 0 ? 0 : AiUsageService.round(units * 100.0 / current.limit());
        return new Estimate(units, percent, remaining, units <= remaining, minutes, current.unit());
    }

    static long ceil(long a, long b) {
        return b <= 0 ? a : (a + b - 1) / b;
    }
}
