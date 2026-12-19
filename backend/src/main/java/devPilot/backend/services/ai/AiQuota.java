package devPilot.backend.services.ai;

import java.util.Locale;
import java.util.function.Supplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import lombok.extern.slf4j.Slf4j;

/**
 * Handles AI provider limits and turns their errors into readable messages.
 *
 * <p>With an API embedding model (e.g. Gemini's free tier counts every embedded chunk as one
 * request) set {@code app.ai.embedding.requests-per-minute} and we pace requests. When a provider
 * answers "429 ... retry in 24s" we wait that long and try again. The local embedding model
 * needs no pacing (value 0).
 */
@Component
@Slf4j
public class AiQuota {

    /** "429" as an HTTP status, not as digits inside a number like 0.0429 */
    private static final Pattern STATUS_429 = Pattern.compile("(?<![\\d.])429(?![\\d])");
    private static final Pattern STATUS_401 = Pattern.compile("(?<![\\d.])401(?![\\d])");
    private static final Pattern RETRY_SECONDS = Pattern.compile("retry in ([0-9.]+)s", Pattern.CASE_INSENSITIVE);
    private static final int MAX_RETRIES = 6;

    private final long millisPerRequest;
    private long nextAllowedAt = 0;

    public AiQuota(@Value("${app.ai.embedding.requests-per-minute:80}") int requestsPerMinute) {
        this.millisPerRequest = requestsPerMinute <= 0 ? 0 : 60_000L / requestsPerMinute;
    }

    /** Wait until {@code count} more embedding requests can be sent without passing the limit. */
    public synchronized void reserve(int count) {
        if (millisPerRequest == 0) {
            return;
        }
        long now = System.currentTimeMillis();
        long startAt = Math.max(now, nextAllowedAt);
        nextAllowedAt = startAt + millisPerRequest * count;
        sleep(startAt - now);
    }

    /** Run an AI call, waiting and retrying when the provider says the per-minute quota is used up. */
    public <T> T withRetry(Supplier<T> call) {
        int attempt = 0;
        while (true) {
            try {
                return call.get();
            } catch (RuntimeException ex) {
                attempt++;
                if (!isRateLimit(ex) || isDailyLimit(ex) || attempt > MAX_RETRIES) {
                    throw ex;
                }
                long waitMs = retryDelayMs(ex);
                log.warn("AI rate limit hit, waiting {} s (attempt {}/{}): {}", waitMs / 1000, attempt, MAX_RETRIES,
                        String.valueOf(ex.getMessage()).lines().findFirst().orElse(""));
                sleep(waitMs);
            }
        }
    }

    public void withRetry(Runnable call) {
        withRetry(() -> {
            call.run();
            return null;
        });
    }

    // ---------- helpers used by error handling ----------

    public static boolean isRateLimit(Throwable ex) {
        String text = fullMessage(ex);
        return STATUS_429.matcher(text).find() || text.contains("resource_exhausted")
                || text.contains("quota exceeded") || text.contains("exceeded your current quota")
                || text.contains("rate limit") || text.contains("rate_limit") || text.contains("too many requests");
    }

    public static boolean isAuthError(Throwable ex) {
        String text = fullMessage(ex);
        return STATUS_401.matcher(text).find() || text.contains("invalid api key") || text.contains("invalid_api_key")
                || text.contains("api key not valid") || text.contains("unauthorized");
    }

    public static boolean isDailyLimit(Throwable ex) {
        String text = fullMessage(ex);
        return text.contains("perday") || text.contains("per day") || text.contains("requests_per_day")
                || text.contains("tokens per day") || text.contains("(rpd)") || text.contains("(tpd)");
    }

    /** A short message the user can act on, instead of Google's long error text. */
    public static String friendlyMessage(Throwable ex) {
        if (isAuthError(ex)) {
            return "The AI API key is missing or invalid. Put your Groq key in GROQ_API_KEY in backend/.env and restart the backend.";
        }
        if (isDailyLimit(ex)) {
            return "The AI provider's free daily limit is used up. Try again tomorrow.";
        }
        if (isRateLimit(ex)) {
            return "The AI provider is rate-limiting requests right now. Wait a minute and try again.";
        }
        String message = ex.getMessage();
        return message == null || message.isBlank() ? "Something went wrong while talking to the AI provider." : message;
    }

    private static long retryDelayMs(Throwable ex) {
        Matcher matcher = RETRY_SECONDS.matcher(fullMessage(ex));
        if (matcher.find()) {
            double seconds = Double.parseDouble(matcher.group(1));
            return (long) (seconds * 1000) + 1000;
        }
        return 30_000;
    }

    private static String fullMessage(Throwable ex) {
        StringBuilder text = new StringBuilder();
        Throwable current = ex;
        int depth = 0;
        while (current != null && depth < 8) {
            if (current.getMessage() != null) {
                text.append(current.getMessage()).append(' ');
            }
            current = current.getCause();
            depth++;
        }
        return text.toString().toLowerCase(Locale.ROOT);
    }

    private static void sleep(long millis) {
        if (millis <= 0) {
            return;
        }
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for the AI provider", e);
        }
    }
}
