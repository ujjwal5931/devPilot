package devPilot.backend.services.ai.embedding;

import java.util.Locale;

/**
 * Models that can index code (turn chunks into vectors). Only one is active for the whole app,
 * because vectors from different models cannot be compared.
 */
public enum EmbeddingProvider {
    /** Free tier counts every embedded text; about 1,000 a day. */
    GEMINI("gemini", "Gemini", Quota.TEXTS_PER_DAY,
            "Google's free tier may use what you send to improve its products."),
    /** Free models: counts requests (shared with OpenRouter's free chat models); one request embeds a batch. */
    OPENROUTER("openrouter", "OpenRouter (free)", Quota.REQUESTS_PER_DAY,
            "Free endpoints may keep your code and use it for training. Fine for public repos; avoid for private ones."),
    /** A one-time allowance of free tokens per account. Code-tuned model. */
    VOYAGE("voyage", "Voyage AI", Quota.FREE_TOKENS,
            "Paid-tier style terms: your code is not used for training by default.");

    /** What the free limit counts. */
    public enum Quota { TEXTS_PER_DAY, REQUESTS_PER_DAY, FREE_TOKENS }

    private final String id;
    private final String displayName;
    private final Quota quota;
    private final String privacyNote;

    EmbeddingProvider(String id, String displayName, Quota quota, String privacyNote) {
        this.id = id;
        this.displayName = displayName;
        this.quota = quota;
        this.privacyNote = privacyNote;
    }

    public String id() {
        return id;
    }

    public String displayName() {
        return displayName;
    }

    public Quota quota() {
        return quota;
    }

    public String privacyNote() {
        return privacyNote;
    }

    public static EmbeddingProvider from(String value) {
        if (value == null) {
            return null;
        }
        String clean = value.trim().toLowerCase(Locale.ROOT);
        for (EmbeddingProvider p : values()) {
            if (p.id.equals(clean)) {
                return p;
            }
        }
        return null;
    }
}
