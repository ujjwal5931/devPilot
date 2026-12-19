package devPilot.backend.services.ai;

import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.openai.OpenAiChatModel;
import org.springframework.ai.openai.OpenAiChatOptions;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;

/**
 * Chat models for every provider that has an API key, so users can switch at any time without
 * restarting the server. Groq, Gemini and OpenRouter all offer an OpenAI-compatible API, so the
 * same Spring AI client works for all three; only the address, key and model name differ.
 * OpenRouter has many free models: one client is built per model the first time it is used.
 */
@Component
@Slf4j
public class AiModels {

    @Value("${app.ai.groq.api-key:}")
    private String groqKey;

    @Value("${app.ai.groq.base-url:https://api.groq.com/openai/v1}")
    private String groqBaseUrl;

    @Value("${app.ai.groq.model:openai/gpt-oss-120b}")
    private String groqModel;

    @Value("${app.ai.gemini.api-key:}")
    private String geminiKey;

    @Value("${app.ai.gemini.base-url:https://generativelanguage.googleapis.com/v1beta/openai}")
    private String geminiBaseUrl;

    @Value("${app.ai.gemini.model:gemini-3.5-flash-lite}")
    private String geminiModel;

    @Value("${app.ai.openrouter.api-key:}")
    private String openRouterKey;

    @Value("${app.ai.openrouter.base-url:https://openrouter.ai/api/v1}")
    private String openRouterBaseUrl;

    @Value("${app.ai.openrouter.model:openai/gpt-oss-20b:free}")
    private String openRouterModel;

    @Value("${app.ai.temperature:0.2}")
    private double temperature;

    /** "groq|openai/gpt-oss-120b" → client */
    private final Map<String, ChatModel> models = new ConcurrentHashMap<>();

    @PostConstruct
    void logProviders() {
        for (AiProvider provider : AiProvider.values()) {
            if (isConfigured(provider)) {
                log.info("AI provider ready: {} ({})", provider.displayName(), defaultModel(provider));
            } else {
                log.warn("{} has no API key, so it cannot be selected", provider.displayName());
            }
        }
    }

    public boolean isConfigured(AiProvider provider) {
        return looksLikeKey(key(provider));
    }

    /** The provider's model, or for OpenRouter the given free model (null = default). */
    public ChatModel model(AiProvider provider, String modelId) {
        if (!isConfigured(provider)) {
            return null;
        }
        String model = provider == AiProvider.OPENROUTER && modelId != null && !modelId.isBlank()
                ? modelId : defaultModel(provider);
        return models.computeIfAbsent(provider.id() + "|" + model, k -> build(provider, model));
    }

    public ChatModel model(AiProvider provider) {
        return model(provider, null);
    }

    private ChatModel build(AiProvider provider, String model) {
        OpenAiChatOptions options = OpenAiChatOptions.builder()
                .baseUrl(baseUrl(provider))
                .apiKey(key(provider).trim())
                .model(model)
                .temperature(temperature)
                .timeout(Duration.ofSeconds(60))
                // Retries are ours (AiQuota): the SDK's own retries can wait minutes without telling anyone
                .maxRetries(0)
                .build();
        return OpenAiChatModel.builder().options(options).build();
    }

    public String defaultModel(AiProvider provider) {
        return switch (provider) {
            case GROQ -> groqModel;
            case GEMINI -> geminiModel;
            case OPENROUTER -> openRouterModel;
        };
    }

    public String modelName(AiProvider provider) {
        return defaultModel(provider);
    }

    String key(AiProvider provider) {
        return switch (provider) {
            case GROQ -> groqKey;
            case GEMINI -> geminiKey;
            case OPENROUTER -> openRouterKey;
        };
    }

    private String baseUrl(AiProvider provider) {
        return switch (provider) {
            case GROQ -> groqBaseUrl;
            case GEMINI -> geminiBaseUrl;
            case OPENROUTER -> openRouterBaseUrl;
        };
    }

    /** True for a real-looking key, false for an empty value or a "paste your key here" placeholder. */
    static boolean looksLikeKey(String key) {
        if (key == null) {
            return false;
        }
        String clean = key.trim().toLowerCase(Locale.ROOT);
        return clean.length() >= 20 && !clean.contains("paste") && !clean.contains("your")
                && !clean.contains("missing") && !clean.contains(" ");
    }
}
