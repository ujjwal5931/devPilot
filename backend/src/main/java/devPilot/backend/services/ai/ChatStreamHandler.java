package devPilot.backend.services.ai;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import devPilot.backend.dto.ChatMessageResponse;
import devPilot.backend.dto.CitationDto;
import devPilot.backend.entity.ChatMessage;
import devPilot.backend.entity.MessageRole;
import devPilot.backend.repository.ChatMessageRepository;
import lombok.extern.slf4j.Slf4j;

/**
 * Generation step: call the user's chosen chat model (Groq or Gemini) via Spring AI and stream tokens to the browser over SSE.
 *
 * <p>Events sent to the browser, in order:
 * {@code user_message} → many {@code token} → {@code assistant_message} → {@code done}.
 * If something fails, an {@code error} event with a readable message is sent instead.
 */
@Component
@Slf4j
public class ChatStreamHandler {

    private final ChatMessageRepository chatMessageRepository;
    private final CitationMapper citationMapper;
    private final ChatPromptBuilder promptBuilder;
    private final Executor chatExecutor;

    public ChatStreamHandler(
            ChatMessageRepository chatMessageRepository,
            CitationMapper citationMapper,
            ChatPromptBuilder promptBuilder,
            @Qualifier("chatExecutor") Executor chatExecutor) {
        this.chatMessageRepository = chatMessageRepository;
        this.citationMapper = citationMapper;
        this.promptBuilder = promptBuilder;
        this.chatExecutor = chatExecutor;
    }

    public SseEmitter stream(
            ChatModel chatModel,
            UUID sessionId,
            ChatMessageResponse savedUserMessage,
            List<CitationDto> citations,
            List<ChatMessage> history,
            String systemPrompt,
            String userPrompt) {

        SseEmitter emitter = new SseEmitter(RagSettings.STREAM_TIMEOUT_MS);
        StringBuilder fullReply = new StringBuilder();
        AtomicBoolean clientGone = new AtomicBoolean(false);
        emitter.onCompletion(() -> clientGone.set(true));
        emitter.onTimeout(() -> clientGone.set(true));
        emitter.onError(err -> clientGone.set(true));

        try {
            emitter.send(SseEmitter.event()
                    .name("user_message")
                    .data(savedUserMessage));

            ChatClient.builder(chatModel)
                    .build()
                    .prompt()
                    .system(systemPrompt)
                    .messages(toAiMessages(history))
                    .user(userPrompt)
                    .stream()
                    .content()
                    .takeWhile(token -> !clientGone.get())
                    .subscribe(
                            token -> appendToken(emitter, fullReply, token, clientGone),
                            err -> sendError(emitter, sessionId, fullReply, err),
                            // Finish on our own thread: saving and follow-up questions must not block the stream thread
                            () -> chatExecutor.execute(() -> completeStream(
                                    chatModel, emitter, sessionId, fullReply, citations, savedUserMessage.content(), clientGone)));
        } catch (Exception ex) {
            sendError(emitter, sessionId, fullReply, ex);
        }

        return emitter;
    }

    private static List<Message> toAiMessages(List<ChatMessage> history) {
        List<Message> messages = new ArrayList<>();
        for (ChatMessage message : history) {
            if (message.getRole() == MessageRole.USER) {
                messages.add(new UserMessage(message.getContent()));
            } else {
                messages.add(new AssistantMessage(message.getContent()));
            }
        }
        return messages;
    }

    private void appendToken(SseEmitter emitter, StringBuilder fullReply, String token, AtomicBoolean clientGone) {
        fullReply.append(token);
        try {
            emitter.send(SseEmitter.event()
                    .name("token")
                    .data(token, MediaType.APPLICATION_JSON));
        } catch (Exception ex) {
            // Browser closed the tab or pressed Stop: keep what we have and stop sending
            clientGone.set(true);
        }
    }

    private void completeStream(
            ChatModel chatModel,
            SseEmitter emitter,
            UUID sessionId,
            StringBuilder fullReply,
            List<CitationDto> citations,
            String question,
            AtomicBoolean clientGone) {
        if (fullReply.isEmpty()) {
            sendError(emitter, sessionId, fullReply, new IllegalStateException("The model returned an empty answer. Try rephrasing the question."));
            return;
        }
        ChatMessage assistant = saveAssistant(sessionId, fullReply.toString(), citations);
        try {
            emitter.send(SseEmitter.event()
                    .name("assistant_message")
                    .data(toMessageResponse(assistant)));
            if (!clientGone.get()) {
                List<String> followUps = followUpQuestions(chatModel, question, fullReply.toString());
                if (!followUps.isEmpty()) {
                    emitter.send(SseEmitter.event().name("suggestions").data(followUps));
                }
            }
            emitter.send(SseEmitter.event().name("done").data("[DONE]"));
            emitter.complete();
        } catch (Exception ex) {
            emitter.complete();
        }
    }

    /** Best effort: three short next questions. Never fails the answer itself. */
    private List<String> followUpQuestions(ChatModel chatModel, String question, String answer) {
        try {
            String text = CompletableFuture
                    .supplyAsync(() -> ChatClient.builder(chatModel).build()
                            .prompt(promptBuilder.followUpPrompt(question, answer))
                            .call()
                            .content(), chatExecutor)
                    .get(15, TimeUnit.SECONDS);
            List<String> result = new ArrayList<>();
            if (text == null) {
                return result;
            }
            for (String line : text.split("\n")) {
                String clean = line.replaceAll("^[\\s\\-*•\\d.)]+", "").replace("\"", "").trim();
                if (clean.length() >= 8 && clean.length() <= 140 && result.size() < 3) {
                    result.add(clean);
                }
            }
            return result;
        } catch (Exception ex) {
            log.debug("No follow-up questions: {}", ex.getMessage());
            return List.of();
        }
    }

    private void sendError(SseEmitter emitter, UUID sessionId, StringBuilder fullReply, Throwable err) {
        log.error("Chat stream error", err);
        if (!fullReply.isEmpty()) {
            // Keep the part of the answer that already arrived
            saveAssistant(sessionId, fullReply + "\n\n_(answer interrupted)_", List.of());
        }
        try {
            emitter.send(SseEmitter.event()
                    .name("error")
                    .data(Map.of("message", AiQuota.friendlyMessage(err))));
            emitter.complete();
        } catch (Exception ignored) {
            emitter.complete();
        }
    }

    private ChatMessage saveAssistant(UUID sessionId, String content, List<CitationDto> citations) {
        return chatMessageRepository.save(ChatMessage.builder()
                .sessionId(sessionId)
                .role(MessageRole.ASSISTANT)
                .content(content)
                .citations(citationMapper.toJson(citations))
                .build());
    }

    private ChatMessageResponse toMessageResponse(ChatMessage message) {
        return new ChatMessageResponse(
                message.getId(),
                message.getRole(),
                message.getContent(),
                citationMapper.fromJson(message.getCitations()),
                message.getCreatedAt());
    }
}
