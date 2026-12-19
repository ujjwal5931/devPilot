package devPilot.backend.services.ai;

import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import devPilot.backend.entity.User;
import devPilot.backend.exceptions.BadRequestException;
import devPilot.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;

/** Picks the chat model for a user: the provider they chose, or the default one. */
@Component
@RequiredArgsConstructor
public class AiRouter {

    private final AiModels models;
    private final AiUsageService usage;
    private final UserRepository userRepository;
    private final OpenRouterClient openRouter;

    @Value("${app.ai.default-provider:groq}")
    private String defaultProvider;

    /** The provider this user's next AI call will use. */
    public AiProvider providerFor(UUID userId) {
        AiProvider chosen = userRepository.findById(userId)
                .map(User::getAiProvider)
                .map(AiProvider::from)
                .orElse(null);
        if (chosen != null && models.isConfigured(chosen)) {
            return chosen;
        }
        AiProvider fallback = AiProvider.from(defaultProvider);
        if (fallback != null && models.isConfigured(fallback)) {
            return fallback;
        }
        for (AiProvider provider : AiProvider.values()) {
            if (models.isConfigured(provider)) {
                return provider;
            }
        }
        return chosen != null ? chosen : (fallback != null ? fallback : AiProvider.GROQ);
    }

    /** A chat model that also records usage. Fails with a clear message when no key is set. */
    public MeteredChatModel chatModel(UUID userId) {
        AiProvider provider = providerFor(userId);
        if (!models.isConfigured(provider)) {
            throw new BadRequestException("No AI key is set up. Add GROQ_API_KEY or GEMINI_API_KEY to the backend settings.");
        }
        return new MeteredChatModel(models.model(provider, modelFor(userId, provider)), provider, usage);
    }

    /** The model id this user's calls go to (OpenRouter: the free model they picked). */
    public String modelFor(UUID userId, AiProvider provider) {
        if (provider != AiProvider.OPENROUTER) {
            return models.defaultModel(provider);
        }
        String chosen = userRepository.findById(userId).map(User::getAiModel).orElse(null);
        if (chosen != null && !chosen.isBlank()) {
            return chosen;
        }
        // Free models come and go: if the default is gone, use the first free model that exists
        String fallback = models.defaultModel(provider);
        var free = openRouter.freeModels();
        if (!free.isEmpty() && free.stream().noneMatch(m -> m.id().equals(fallback))) {
            return free.get(0).id();
        }
        return fallback;
    }

    public void choose(UUID userId, AiProvider provider, String model) {
        if (!models.isConfigured(provider)) {
            throw new BadRequestException(provider.displayName() + " has no API key on this server, so it cannot be selected.");
        }
        User user = userRepository.findById(userId).orElseThrow();
        user.setAiProvider(provider.id());
        if (provider == AiProvider.OPENROUTER && model != null && !model.isBlank()) {
            if (!model.endsWith(":free")) {
                throw new BadRequestException("Only OpenRouter's free models (ending in :free) can be selected.");
            }
            user.setAiModel(model.trim());
        }
        userRepository.save(user);
    }
}
