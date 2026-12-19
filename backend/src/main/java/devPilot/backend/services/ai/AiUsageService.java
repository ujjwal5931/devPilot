package devPilot.backend.services.ai;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Counts AI requests and tokens per provider per day (table {@code ai_usage}) and compares them
 * with the free-tier limits from application.properties. Providers do not tell us exactly how
 * much quota is left, so every percentage here is a rough estimate.
 *
 * <p>Days follow Pacific time, because that is when Gemini's free quota resets.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AiUsageService {

    public static final String KIND_CHAT = "chat";
    public static final String KIND_EMBEDDING = "embedding";
    public static final String KIND_EMBEDDING_CALLS = "embedding_calls";
    public static final ZoneId QUOTA_ZONE = ZoneId.of("America/Los_Angeles");

    /** Average tokens per chat request until we have real numbers for today. */
    static final long DEFAULT_TOKENS_PER_REQUEST = 3000;

    private final JdbcTemplate jdbc;
    private final OpenRouterClient openRouter;

    @Value("${app.ai.limits.groq.requests-per-day:1000}")
    private long groqRequestsPerDay;

    @Value("${app.ai.limits.groq.tokens-per-day:200000}")
    private long groqTokensPerDay;

    @Value("${app.ai.limits.gemini.requests-per-day:1000}")
    private long geminiRequestsPerDay;

    @Value("${app.ai.limits.gemini.tokens-per-day:1000000}")
    private long geminiTokensPerDay;

    /** OpenRouter free models: 50 a day, or 1000 after buying 10 credits. The real value comes from the key. */
    @Value("${app.ai.limits.openrouter.requests-per-day:50}")
    private long openRouterRequestsPerDay;

    /** "groq:chat" → until when the provider refused requests (429). */
    private final Map<String, Instant> limitedUntil = new ConcurrentHashMap<>();

    // ------------------------------------------------------------------ recording

    public void recordChat(AiProvider provider, long tokens) {
        add(provider.id(), KIND_CHAT, 1, tokens);
    }

    /** Embedding usage of one request batch: texts embedded, API calls made, tokens. */
    public void recordEmbeddings(String providerId, int texts, int calls, long tokens) {
        add(providerId, KIND_EMBEDDING, texts, tokens);
        add(providerId, KIND_EMBEDDING_CALLS, calls, 0);
    }

    public void recordEmbeddingFailure(String providerId, Throwable ex) {
        if (!AiQuota.isRateLimit(ex)) {
            return;
        }
        Instant until = AiQuota.isDailyLimit(ex) ? nextReset() : Instant.now().plusSeconds(60);
        limitedUntil.put(providerId + ":" + KIND_EMBEDDING, until);
    }

    public void recordFailure(AiProvider provider, String kind, Throwable ex) {
        if (!AiQuota.isRateLimit(ex)) {
            return;
        }
        Instant until = AiQuota.isDailyLimit(ex) ? nextReset() : Instant.now().plusSeconds(60);
        limitedUntil.put(provider.id() + ":" + kind, until);
    }

    private void add(String provider, String kind, long requests, long tokens) {
        try {
            jdbc.update("""
                    INSERT INTO ai_usage (day, provider, kind, requests, tokens) VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT (day, provider, kind)
                    DO UPDATE SET requests = ai_usage.requests + EXCLUDED.requests,
                                  tokens = ai_usage.tokens + EXCLUDED.tokens
                    """, today(), provider, kind, requests, Math.max(0, tokens));
        } catch (RuntimeException ex) {
            // Usage numbers are a nice-to-have: never fail an AI call because of them
            log.warn("Could not record AI usage: {}", ex.getMessage());
        }
    }

    // ------------------------------------------------------------------ reading

    public record Counts(long requests, long tokens) {
    }

    public Counts today(AiProvider provider, String kind) {
        Counts local = localToday(provider, kind);
        if (provider == AiProvider.OPENROUTER && KIND_CHAT.equals(kind)) {
            Long used = openRouter.keyStatus().used();
            if (used != null && used > local.requests()) {
                return new Counts(used, local.tokens()); // OpenRouter's own count is exact
            }
        }
        return local;
    }

    private Counts localToday(AiProvider provider, String kind) {
        return today(provider.id(), kind);
    }

    /** Today's counts for any provider id (chat or embedding). */
    public Counts today(String providerId, String kind) {
        try {
            return jdbc.query("SELECT requests, tokens FROM ai_usage WHERE day = ? AND provider = ? AND kind = ?",
                    rs -> rs.next() ? new Counts(rs.getLong(1), rs.getLong(2)) : new Counts(0, 0),
                    today(), providerId, kind);
        } catch (RuntimeException ex) {
            return new Counts(0, 0);
        }
    }

    /** All-time counts, for one-time allowances like Voyage's free tokens. */
    public Counts total(String providerId, String kind) {
        try {
            return jdbc.query("SELECT coalesce(sum(requests), 0), coalesce(sum(tokens), 0) FROM ai_usage WHERE provider = ? AND kind = ?",
                    rs -> rs.next() ? new Counts(rs.getLong(1), rs.getLong(2)) : new Counts(0, 0),
                    providerId, kind);
        } catch (RuntimeException ex) {
            return new Counts(0, 0);
        }
    }

    public long requestLimit(AiProvider provider) {
        return switch (provider) {
            case GROQ -> groqRequestsPerDay;
            case GEMINI -> geminiRequestsPerDay;
            case OPENROUTER -> {
                Long limit = openRouter.keyStatus().limit();
                yield limit != null && limit > 0 ? limit : openRouterRequestsPerDay;
            }
        };
    }

    /** 0 = no daily token limit (OpenRouter free models only count requests) */
    public long tokenLimit(AiProvider provider) {
        return switch (provider) {
            case GROQ -> groqTokensPerDay;
            case GEMINI -> geminiTokensPerDay;
            case OPENROUTER -> 0;
        };
    }

    /** Share of today's chat quota used, 0-100. */
    public double chatPercent(AiProvider provider) {
        Counts c = today(provider, KIND_CHAT);
        double percent = Math.max(ratio(c.requests(), requestLimit(provider)), ratio(c.tokens(), tokenLimit(provider)));
        if (isLimited(provider, KIND_CHAT) && limitedUntil.get(provider.id() + ":" + KIND_CHAT).isAfter(Instant.now().plusSeconds(120))) {
            percent = 100; // daily limit reached
        }
        return round(Math.min(100, percent));
    }

    /** Rough share of today's quota that {@code calls} chat requests will use. */
    public double percentForCalls(AiProvider provider, int calls) {
        Counts c = today(provider, KIND_CHAT);
        long perRequest = c.requests() >= 3 ? Math.max(500, c.tokens() / c.requests()) : DEFAULT_TOKENS_PER_REQUEST;
        double percent = Math.max(ratio(calls, requestLimit(provider)), ratio(calls * perRequest, tokenLimit(provider)));
        return round(Math.min(100, percent));
    }

    public boolean isLimited(AiProvider provider, String kind) {
        return isLimited(provider.id(), kind);
    }

    public boolean isLimited(String providerId, String kind) {
        Instant until = limitedUntil.get(providerId + ":" + kind);
        return until != null && until.isAfter(Instant.now());
    }

    /** Limited until the daily reset (not just for a minute). */
    public boolean isLimitedForToday(String providerId, String kind) {
        Instant until = limitedUntil.get(providerId + ":" + kind);
        return until != null && until.isAfter(Instant.now().plusSeconds(120));
    }

    public Instant nextReset() {
        return ZonedDateTime.now(QUOTA_ZONE).toLocalDate().plusDays(1).atStartOfDay(QUOTA_ZONE).toInstant();
    }

    static LocalDate today() {
        return LocalDate.now(QUOTA_ZONE);
    }

    public static double ratio(double used, double limit) {
        return limit <= 0 ? 0 : used * 100.0 / limit;
    }

    public static double round(double value) {
        return Math.round(value * 10) / 10.0;
    }
}
