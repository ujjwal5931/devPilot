package devPilot.backend.services.ai;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import lombok.extern.slf4j.Slf4j;

/**
 * OpenRouter extras: the list of free models (ids ending in ":free") and the key's real free-model
 * request count for today. Both are cached for a short time.
 */
@Component
@Slf4j
public class OpenRouterClient {

    public record FreeModel(String id, String name, Integer contextLength) {
    }

    /** used/limit for free models today, as OpenRouter reports them (null when unknown) */
    public record KeyStatus(Long used, Long limit, Long remaining) {
    }

    private static final ParameterizedTypeReference<Map<String, Object>> MAP = new ParameterizedTypeReference<>() {
    };

    private final RestClient http;
    private final AiModels models;

    private List<FreeModel> cachedModels = List.of();
    private Instant modelsFetchedAt = Instant.EPOCH;
    private KeyStatus cachedStatus = new KeyStatus(null, null, null);
    private Instant statusFetchedAt = Instant.EPOCH;

    public OpenRouterClient(AiModels models,
            @Value("${app.ai.openrouter.base-url:https://openrouter.ai/api/v1}") String baseUrl) {
        this.models = models;
        this.http = RestClient.builder().baseUrl(baseUrl).defaultHeader("X-Title", "DevPilot").build();
    }

    /** Free chat models, best known ones first. Empty when OpenRouter cannot be reached. */
    public synchronized List<FreeModel> freeModels() {
        if (!cachedModels.isEmpty() && modelsFetchedAt.isAfter(Instant.now().minusSeconds(3600))) {
            return cachedModels;
        }
        try {
            Map<String, Object> body = http.get().uri("/models").retrieve().body(MAP);
            List<FreeModel> found = new ArrayList<>();
            if (body != null && body.get("data") instanceof List<?> list) {
                for (Object item : list) {
                    if (item instanceof Map<?, ?> m && String.valueOf(m.get("id")).endsWith(":free")) {
                        Object ctx = m.get("context_length");
                        found.add(new FreeModel(String.valueOf(m.get("id")), String.valueOf(m.get("name")),
                                ctx instanceof Number n ? n.intValue() : null));
                    }
                }
            }
            found.sort(Comparator.comparing((FreeModel f) -> -(f.contextLength() == null ? 0 : f.contextLength()))
                    .thenComparing(FreeModel::id));
            if (!found.isEmpty()) {
                cachedModels = found;
                modelsFetchedAt = Instant.now();
            }
        } catch (RuntimeException ex) {
            log.warn("Could not load OpenRouter models: {}", ex.getMessage());
        }
        return cachedModels;
    }

    private List<String> cachedEmbeddingModels = List.of();
    private Instant embeddingModelsFetchedAt = Instant.EPOCH;

    /** Free embedding models (ids ending in ":free"), from GET /embeddings/models. Cached for an hour. */
    public synchronized List<String> freeEmbeddingModels() {
        if (!cachedEmbeddingModels.isEmpty() && embeddingModelsFetchedAt.isAfter(Instant.now().minusSeconds(3600))) {
            return cachedEmbeddingModels;
        }
        try {
            Map<String, Object> body = http.get().uri("/embeddings/models").retrieve().body(MAP);
            List<String> found = new ArrayList<>();
            if (body != null && body.get("data") instanceof List<?> list) {
                for (Object item : list) {
                    if (item instanceof Map<?, ?> m && String.valueOf(m.get("id")).endsWith(":free")) {
                        found.add(String.valueOf(m.get("id")));
                    }
                }
            }
            if (!found.isEmpty()) {
                cachedEmbeddingModels = found;
                embeddingModelsFetchedAt = Instant.now();
            }
        } catch (RuntimeException ex) {
            log.warn("Could not load OpenRouter embedding models: {}", ex.getMessage());
        }
        return cachedEmbeddingModels;
    }

    /** Today's free-model requests for this key (GET /key). Cached for 30 seconds. */
    public synchronized KeyStatus keyStatus() {
        if (!models.isConfigured(AiProvider.OPENROUTER)) {
            return new KeyStatus(null, null, null);
        }
        if (statusFetchedAt.isAfter(Instant.now().minusSeconds(30))) {
            return cachedStatus;
        }
        try {
            Map<String, Object> body = http.get().uri("/key")
                    .header("Authorization", "Bearer " + models.key(AiProvider.OPENROUTER).trim())
                    .retrieve().body(MAP);
            Object data = body == null ? null : body.get("data");
            if (data instanceof Map<?, ?> d && d.get("free_model_daily_requests") instanceof Map<?, ?> free) {
                cachedStatus = new KeyStatus(number(free.get("used")), number(free.get("limit")), number(free.get("remaining")));
            }
        } catch (RuntimeException ex) {
            log.debug("Could not read OpenRouter key status: {}", ex.getMessage());
        }
        statusFetchedAt = Instant.now();
        return cachedStatus;
    }

    private static Long number(Object value) {
        return value instanceof Number n ? n.longValue() : null;
    }
}
