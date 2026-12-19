package devPilot.backend.services.ai.embedding;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.ai.document.Document;
import org.springframework.ai.embedding.BatchingStrategy;
import org.springframework.ai.embedding.Embedding;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.embedding.EmbeddingOptions;
import org.springframework.ai.embedding.EmbeddingRequest;
import org.springframework.ai.embedding.EmbeddingResponse;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import devPilot.backend.config.DatabaseSetup;
import devPilot.backend.entity.IndexStatus;
import devPilot.backend.exceptions.BadRequestException;
import devPilot.backend.repository.RepositoryRepository;
import devPilot.backend.services.ai.AiUsageService;
import lombok.extern.slf4j.Slf4j;

/**
 * Decides which model indexes code (Gemini, OpenRouter's free models or Voyage AI) and sends
 * every embedding request there. The choice is stored in the database (app_settings), so the
 * local backend and the deployed one always agree. It paces requests to stay inside each
 * provider's free rate limits and records usage for the quota meters.
 */
@Component
@Slf4j
public class EmbeddingRouter {

    private static final String KEY_PROVIDER = "embedding.provider";
    private static final String KEY_DIMENSIONS = "embedding.dimensions";

    private final JdbcTemplate jdbc;
    private final DatabaseSetup databaseSetup;
    private final RepositoryRepository repositoryRepository;
    private final AiUsageService usage;
    private final ObjectProvider<org.springframework.ai.google.genai.text.GoogleGenAiTextEmbeddingModel> geminiModel;
    private final devPilot.backend.services.ai.OpenRouterClient openRouter;

    @Value("${app.ai.embedding.default-provider:gemini}")
    private String defaultProvider;
    @Value("${app.ai.embedding.model-name:gemini-embedding-001}")
    private String geminiModelName;
    @Value("${app.ai.gemini.api-key:}")
    private String geminiKey;
    @Value("${app.ai.embedding.requests-per-minute:80}")
    private int geminiTextsPerMinute;

    @Value("${app.ai.openrouter.api-key:}")
    private String openRouterKey;
    @Value("${app.ai.openrouter.base-url:https://openrouter.ai/api/v1}")
    private String openRouterBaseUrl;
    @Value("${app.ai.openrouter.embedding-model:nvidia/nemotron-3-embed-1b:free}")
    private String openRouterModelName;
    @Value("${app.ai.openrouter.embedding-requests-per-minute:18}")
    private int openRouterRequestsPerMinute;

    @Value("${app.ai.voyage.api-key:}")
    private String voyageKey;
    @Value("${app.ai.voyage.base-url:https://api.voyageai.com/v1}")
    private String voyageBaseUrl;
    @Value("${app.ai.voyage.model:voyage-code-3}")
    private String voyageModelName;
    @Value("${app.ai.voyage.requests-per-minute:3}")
    private int voyageRequestsPerMinute;
    @Value("${app.ai.voyage.texts-per-request:20}")
    private int voyageTextsPerRequest;

    /** GitHub usernames allowed to change the search model; empty = anyone signed in. */
    @Value("${app.admin-github-users:}")
    private String adminUsers;

    private final Map<EmbeddingProvider, HttpEmbeddingModel> httpModels = new EnumMap<>(EmbeddingProvider.class);
    private final Map<EmbeddingProvider, Long> nextAllowedAt = new EnumMap<>(EmbeddingProvider.class);
    private volatile EmbeddingProvider active;
    /** The local and deployed backends share one database: re-read the choice now and then. */
    private volatile long activeReadAt;

    private final EmbeddingModel routingModel = new RoutingModel();

    public EmbeddingRouter(JdbcTemplate jdbc, DatabaseSetup databaseSetup, RepositoryRepository repositoryRepository,
            AiUsageService usage,
            ObjectProvider<org.springframework.ai.google.genai.text.GoogleGenAiTextEmbeddingModel> geminiModel,
            devPilot.backend.services.ai.OpenRouterClient openRouter) {
        this.openRouter = openRouter;
        this.jdbc = jdbc;
        this.databaseSetup = databaseSetup;
        this.repositoryRepository = repositoryRepository;
        this.usage = usage;
        this.geminiModel = geminiModel;
    }

    /** The EmbeddingModel the vector store uses; it always follows the active provider. */
    public EmbeddingModel model() {
        return routingModel;
    }

    // ------------------------------------------------------------------ settings

    public EmbeddingProvider active() {
        EmbeddingProvider current = active;
        if (current == null || System.currentTimeMillis() - activeReadAt > 30_000) {
            String stored = null;
            try {
                databaseSetup.createSettingsTable();
                stored = jdbc.query("SELECT value FROM app_settings WHERE key = ?",
                        rs -> rs.next() ? rs.getString(1) : null, KEY_PROVIDER);
            } catch (RuntimeException ex) {
                log.warn("Could not read the search model setting: {}", ex.getMessage());
            }
            EmbeddingProvider fromDb = EmbeddingProvider.from(stored);
            if (fromDb != null) {
                current = fromDb;
            } else if (current == null) {
                current = EmbeddingProvider.from(defaultProvider);
                if (current == null) {
                    current = EmbeddingProvider.GEMINI;
                }
            }
            active = current;
            activeReadAt = System.currentTimeMillis();
        }
        return current;
    }

    public boolean isConfigured(EmbeddingProvider provider) {
        return looksLikeKey(switch (provider) {
            case GEMINI -> geminiKey;
            case OPENROUTER -> openRouterKey;
            case VOYAGE -> voyageKey;
        });
    }

    public String modelName(EmbeddingProvider provider) {
        return switch (provider) {
            case GEMINI -> geminiModelName;
            case OPENROUTER -> resolvedOpenRouterModel();
            case VOYAGE -> voyageModelName;
        };
    }

    /** Free models come and go on OpenRouter: use the configured one if it exists, else the first free one. */
    private String resolvedOpenRouterModel() {
        List<String> free = isConfigured(EmbeddingProvider.OPENROUTER) ? openRouter.freeEmbeddingModels() : List.of();
        return free.isEmpty() || free.contains(openRouterModelName) ? openRouterModelName : free.get(0);
    }

    /** Texts sent in one request. */
    public int batchSize(EmbeddingProvider provider) {
        return switch (provider) {
            case GEMINI, OPENROUTER -> 64;
            case VOYAGE -> Math.max(1, voyageTextsPerRequest);
        };
    }

    /** Requests (Gemini: texts) allowed per minute by our pacing. */
    public int perMinute(EmbeddingProvider provider) {
        return switch (provider) {
            case GEMINI -> geminiTextsPerMinute;
            case OPENROUTER -> openRouterRequestsPerMinute;
            case VOYAGE -> voyageRequestsPerMinute;
        };
    }

    public boolean canChange(String githubUsername) {
        Set<String> admins = Arrays.stream(adminUsers.split(","))
                .map(s -> s.trim().toLowerCase(Locale.ROOT))
                .filter(s -> !s.isEmpty())
                .collect(Collectors.toSet());
        return admins.isEmpty() || (githubUsername != null && admins.contains(githubUsername.toLowerCase(Locale.ROOT)));
    }

    /**
     * Switch the model that indexes code. Vectors of different models cannot be mixed, so the
     * stored vectors are deleted and every repository needs to be indexed again.
     */
    public synchronized void switchTo(EmbeddingProvider provider, String githubUsername) {
        if (!canChange(githubUsername)) {
            throw new BadRequestException("Only the owner of this DevPilot can change the search model.");
        }
        if (provider == active()) {
            return;
        }
        if (!isConfigured(provider)) {
            throw new BadRequestException(provider.displayName() + " has no API key on this server. Add it to the backend settings first.");
        }
        if (!repositoryRepository.findByIndexStatus(IndexStatus.INDEXING).isEmpty()) {
            throw new BadRequestException("A repository is being indexed. Pause or cancel it before changing the search model.");
        }
        // One small request tells us the vector size and proves the key works
        int dimensions;
        try {
            dimensions = embedWith(provider, List.of("DevPilot search model check"), true).get(0).length;
        } catch (RuntimeException ex) {
            throw new BadRequestException("Could not reach " + provider.displayName() + ": "
                    + String.valueOf(ex.getMessage()).lines().findFirst().orElse("unknown error"));
        }
        save(KEY_PROVIDER, provider.id());
        save(KEY_DIMENSIONS, String.valueOf(dimensions));
        databaseSetup.prepareVectorTable(dimensions,
                "Search model changed to " + provider.displayName() + ". Index this repository again to chat.");
        // Old vectors of the same size (e.g. 1024 → 1024) are still from another model: remove them too
        jdbc.execute("TRUNCATE public.vector_store");
        jdbc.update("""
                UPDATE repositories SET index_status = 'PENDING', chunk_count = 0, files_processed = 0, files_total = 0,
                  indexed_at = NULL, current_file = NULL, error_message = ?
                WHERE index_status <> 'PENDING' OR chunk_count > 0
                """, "Search model changed to " + provider.displayName() + ". Index this repository again to chat.");
        active = provider;
        activeReadAt = System.currentTimeMillis();
        log.info("Search model switched to {} ({}, {} dimensions)", provider.displayName(), modelName(provider), dimensions);
    }

    private void save(String key, String value) {
        jdbc.update("INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
                key, value);
    }

    // ------------------------------------------------------------------ embedding

    /** Embeds texts with the given provider: in batches, paced, with usage recorded. */
    List<float[]> embedWith(EmbeddingProvider provider, List<String> texts, boolean query) {
        List<float[]> all = new ArrayList<>(texts.size());
        int size = batchSize(provider);
        for (int from = 0; from < texts.size(); from += size) {
            List<String> part = texts.subList(from, Math.min(texts.size(), from + size));
            pace(provider, provider == EmbeddingProvider.GEMINI ? part.size() : 1);
            long chars = part.stream().mapToLong(t -> t == null ? 0 : t.length()).sum();
            try {
                if (provider == EmbeddingProvider.GEMINI) {
                    var gemini = geminiModel.getIfAvailable();
                    if (gemini == null) {
                        throw new IllegalStateException("Gemini embeddings are not configured");
                    }
                    EmbeddingResponse response = gemini.call(new EmbeddingRequest(new ArrayList<>(part), null));
                    for (Embedding e : response.getResults()) {
                        all.add(e.getOutput());
                    }
                    usage.recordEmbeddings(provider.id(), part.size(), 1, chars / 4);
                } else {
                    HttpEmbeddingModel.Result result = http(provider).embedTexts(new ArrayList<>(part), query);
                    all.addAll(result.vectors());
                    usage.recordEmbeddings(provider.id(), part.size(), 1, result.tokens() > 0 ? result.tokens() : chars / 4);
                }
            } catch (RuntimeException ex) {
                usage.recordEmbeddingFailure(provider.id(), ex);
                throw ex;
            }
        }
        return all;
    }

    private synchronized HttpEmbeddingModel http(EmbeddingProvider provider) {
        return httpModels.computeIfAbsent(provider, p -> p == EmbeddingProvider.VOYAGE
                ? new HttpEmbeddingModel(voyageBaseUrl, voyageKey, voyageModelName, true)
                : new HttpEmbeddingModel(openRouterBaseUrl, openRouterKey, resolvedOpenRouterModel(), false));
    }

    /** Wait so that {@code units} more requests (Gemini: texts) stay under the per-minute limit. */
    private void pace(EmbeddingProvider provider, int units) {
        int perMinute = perMinute(provider);
        if (perMinute <= 0) {
            return;
        }
        long waitMs;
        synchronized (nextAllowedAt) {
            long now = System.currentTimeMillis();
            long start = Math.max(now, nextAllowedAt.getOrDefault(provider, 0L));
            nextAllowedAt.put(provider, start + (60_000L / perMinute) * units);
            waitMs = start - now;
        }
        if (waitMs > 0) {
            try {
                Thread.sleep(waitMs);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException("Interrupted while waiting for the embedding rate limit", ex);
            }
        }
    }

    static boolean looksLikeKey(String key) {
        if (key == null) {
            return false;
        }
        String clean = key.trim().toLowerCase(Locale.ROOT);
        return clean.length() >= 20 && !clean.contains("paste") && !clean.contains("your")
                && !clean.contains("missing") && !clean.contains(" ");
    }

    /** The vector store's view: always the active provider. Questions are marked as queries. */
    private class RoutingModel implements EmbeddingModel {

        @Override
        public EmbeddingResponse call(EmbeddingRequest request) {
            List<float[]> vectors = embedWith(active(), request.getInstructions(), false);
            List<Embedding> embeddings = new ArrayList<>();
            for (int i = 0; i < vectors.size(); i++) {
                embeddings.add(new Embedding(vectors.get(i), i));
            }
            return new EmbeddingResponse(embeddings);
        }

        @Override
        public float[] embed(String text) {
            return embedWith(active(), List.of(text), true).get(0);
        }

        @Override
        public float[] embed(Document document) {
            return embedWith(active(), List.of(document.getText()), false).get(0);
        }

        @Override
        public List<float[]> embed(List<Document> documents, EmbeddingOptions options, BatchingStrategy batchingStrategy) {
            List<String> texts = new ArrayList<>(documents.size());
            for (Document d : documents) {
                texts.add(d.getText());
            }
            return embedWith(active(), texts, false);
        }

        @Override
        public int dimensions() {
            String value = jdbc.query("SELECT value FROM app_settings WHERE key = ?",
                    rs -> rs.next() ? rs.getString(1) : null, KEY_DIMENSIONS);
            return value == null ? 768 : Integer.parseInt(value);
        }
    }
}
