package devPilot.backend.controllers;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import devPilot.backend.dto.AiDtos.AiUsageResponse;
import devPilot.backend.dto.AiDtos.ChooseProviderRequest;
import devPilot.backend.dto.AiDtos.EmbeddingUsage;
import devPilot.backend.dto.AiDtos.ProviderUsage;
import devPilot.backend.exceptions.BadRequestException;
import devPilot.backend.security.CurrentUser;
import devPilot.backend.services.ai.AiModels;
import devPilot.backend.services.ai.AiProvider;
import devPilot.backend.services.ai.AiRouter;
import devPilot.backend.services.ai.AiUsageService;
import devPilot.backend.services.ai.AiUsageService.Counts;
import lombok.RequiredArgsConstructor;

/** AI settings: which provider answers, and how much of today's free quota is used. */
@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
public class AiController {

    /** A chat question = the answer + the follow-up suggestions. */
    private static final int CALLS_PER_QUESTION = 2;
    /** A 5-question interview = 5 questions + 5 gradings + 1 report. */
    private static final int CALLS_PER_INTERVIEW = 11;

    private final CurrentUser currentUser;
    private final AiRouter router;
    private final AiModels models;
    private final AiUsageService usage;
    private final devPilot.backend.services.ai.OpenRouterClient openRouter;

    @Value("${app.ai.embedding.model-name:gemini-embedding-001}")
    private String embeddingModel;

    @GetMapping("/usage")
    public AiUsageResponse usage() {
        UUID userId = currentUser.require().getId();
        AiProvider active = router.providerFor(userId);
        List<ProviderUsage> providers = new ArrayList<>();
        for (AiProvider provider : AiProvider.values()) {
            Counts counts = usage.today(provider, AiUsageService.KIND_CHAT);
            boolean openRouterReady = provider == AiProvider.OPENROUTER && models.isConfigured(provider);
            List<devPilot.backend.dto.AiDtos.ModelOption> options = openRouterReady
                    ? openRouter.freeModels().stream()
                            .map(m -> new devPilot.backend.dto.AiDtos.ModelOption(m.id(), m.name(), m.contextLength()))
                            .toList()
                    : List.of();
            providers.add(new ProviderUsage(
                    provider.id(),
                    provider.displayName(),
                    router.modelFor(userId, provider),
                    models.isConfigured(provider),
                    provider == active,
                    counts.requests(),
                    usage.requestLimit(provider),
                    counts.tokens(),
                    usage.tokenLimit(provider),
                    usage.chatPercent(provider),
                    usage.percentForCalls(provider, CALLS_PER_QUESTION),
                    usage.percentForCalls(provider, CALLS_PER_INTERVIEW),
                    usage.isLimited(provider, AiUsageService.KIND_CHAT),
                    openRouterReady && openRouter.keyStatus().used() != null,
                    options));
        }
        Counts embedded = usage.today(AiProvider.GEMINI, AiUsageService.KIND_EMBEDDING);
        EmbeddingUsage embedding = new EmbeddingUsage(
                AiProvider.GEMINI.displayName(),
                embeddingModel,
                embedded.requests(),
                usage.embeddingRequestLimit(),
                usage.embeddingPercent(),
                usage.isLimited(AiProvider.GEMINI, AiUsageService.KIND_EMBEDDING));
        return new AiUsageResponse(active.id(), providers, embedding, usage.nextReset());
    }

    @PutMapping("/provider")
    public AiUsageResponse choose(@RequestBody ChooseProviderRequest request) {
        AiProvider provider = AiProvider.from(request == null ? null : request.provider());
        if (provider == null) {
            throw new BadRequestException("Unknown AI provider. Use \"groq\", \"gemini\" or \"openrouter\".");
        }
        router.choose(currentUser.require().getId(), provider, request.model());
        return usage();
    }
}
