package devPilot.backend.services.ai;

import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import org.springframework.ai.chat.metadata.Usage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.prompt.ChatOptions;
import org.springframework.ai.chat.prompt.Prompt;

import reactor.core.publisher.Flux;

/**
 * Wraps a provider's chat model and records every request in {@link AiUsageService}, so the app
 * can show how much of today's free quota is used. When the provider reports token counts we use
 * them; otherwise we estimate about 4 characters per token.
 */
public class MeteredChatModel implements ChatModel {

    private final ChatModel delegate;
    private final AiProvider provider;
    private final AiUsageService usage;

    public MeteredChatModel(ChatModel delegate, AiProvider provider, AiUsageService usage) {
        this.delegate = delegate;
        this.provider = provider;
        this.usage = usage;
    }

    public AiProvider provider() {
        return provider;
    }

    @Override
    public ChatResponse call(Prompt prompt) {
        try {
            ChatResponse response = delegate.call(prompt);
            long tokens = reportedTokens(response);
            if (tokens <= 0) {
                tokens = estimateTokens(prompt.getContents()) + estimateTokens(text(response));
            }
            usage.recordChat(provider, tokens);
            return response;
        } catch (RuntimeException ex) {
            usage.recordFailure(provider, AiUsageService.KIND_CHAT, ex);
            throw ex;
        }
    }

    @Override
    public Flux<ChatResponse> stream(Prompt prompt) {
        AtomicLong reported = new AtomicLong(0);
        AtomicInteger outputChars = new AtomicInteger(0);
        return delegate.stream(prompt)
                .doOnNext(response -> {
                    long tokens = reportedTokens(response);
                    if (tokens > 0) {
                        reported.set(tokens);
                    }
                    outputChars.addAndGet(text(response).length());
                })
                .doOnComplete(() -> {
                    long tokens = reported.get() > 0
                            ? reported.get()
                            : estimateTokens(prompt.getContents()) + outputChars.get() / 4;
                    usage.recordChat(provider, tokens);
                })
                .doOnCancel(() -> usage.recordChat(provider,
                        estimateTokens(prompt.getContents()) + outputChars.get() / 4))
                .doOnError(ex -> usage.recordFailure(provider, AiUsageService.KIND_CHAT, ex));
    }

    // Spring AI builds each request from these, so they must be the provider's own option type
    @Override
    public ChatOptions getOptions() {
        return delegate.getOptions();
    }

    @Override
    public ChatOptions getDefaultOptions() {
        return delegate.getDefaultOptions();
    }

    private static long reportedTokens(ChatResponse response) {
        if (response == null || response.getMetadata() == null) {
            return 0;
        }
        Usage u = response.getMetadata().getUsage();
        if (u == null || u.getTotalTokens() == null) {
            return 0;
        }
        return u.getTotalTokens();
    }

    private static String text(ChatResponse response) {
        if (response == null || response.getResult() == null || response.getResult().getOutput() == null) {
            return "";
        }
        String text = response.getResult().getOutput().getText();
        return text == null ? "" : text;
    }

    static long estimateTokens(String text) {
        return text == null ? 0 : Math.max(1, text.length() / 4);
    }
}
