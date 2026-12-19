package devPilot.backend.services;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import devPilot.backend.dto.ChatMessageResponse;
import devPilot.backend.dto.ChatSessionResponse;
import devPilot.backend.dto.CreateChatSessionRequest;
import devPilot.backend.entity.ChatMessage;
import devPilot.backend.entity.ChatSession;
import devPilot.backend.entity.IndexStatus;
import devPilot.backend.entity.MessageRole;
import devPilot.backend.entity.Repository;
import devPilot.backend.exceptions.BadRequestException;
import devPilot.backend.exceptions.NotFoundException;
import devPilot.backend.repository.ChatMessageRepository;
import devPilot.backend.repository.ChatSessionRepository;
import devPilot.backend.services.ai.ChatPromptBuilder;
import devPilot.backend.services.ai.ChatStreamHandler;
import devPilot.backend.services.ai.CitationMapper;
import devPilot.backend.services.ai.CodeContextRetriever;
import devPilot.backend.services.ai.AiQuota;
import lombok.RequiredArgsConstructor;

/**
 * Chat sessions and the RAG chat pipeline entry point.
 *
 * <p>{@link #streamReply} orchestrates the full flow:
 * validate → save user message → retrieve code context → build prompts → stream AI reply.
 * Each step is implemented in a dedicated class under {@code service.ai}.
 */
@Service
@RequiredArgsConstructor
public class ChatService {

    private final ChatSessionRepository chatSessionRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final RepoService repoService;
    private final CodeContextRetriever codeContextRetriever;
    private final ChatPromptBuilder chatPromptBuilder;
    private final ChatStreamHandler chatStreamHandler;
    private final devPilot.backend.services.ai.AiRouter aiRouter;
    private final CitationMapper citationMapper;
    private final AiQuota aiQuota;

    /** How many earlier messages are sent to the model so follow-up questions make sense. */
    private static final int HISTORY_MESSAGES = 6;
    private static final String DEFAULT_TITLE_PREFIX = "Chat with ";

    @Transactional
    public ChatSessionResponse createSession(UUID userId, CreateChatSessionRequest request) {
        Repository repo = repoService.requireOwned(request.repositoryId(), userId);
        if (repo.getIndexStatus() != IndexStatus.READY) {
            throw new BadRequestException("Repository must be indexed before chatting");
        }

        String title = request.title() != null && !request.title().isBlank()
                ? shorten(request.title(), 120)
                : DEFAULT_TITLE_PREFIX + repo.getFullName();

        ChatSession session = ChatSession.builder()
                .userId(userId)
                .repositoryId(repo.getId())
                .title(title)
                .build();
        session = chatSessionRepository.save(session);
        return toSessionResponse(session);
    }

    @Transactional(readOnly = true)
    public List<ChatSessionResponse> listSessions(UUID userId, UUID repositoryId) {
        repoService.requireOwned(repositoryId, userId);
        return chatSessionRepository
                .findByUserIdAndRepositoryIdOrderByCreatedAtDesc(userId, repositoryId)
                .stream()
                .map(this::toSessionResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ChatMessageResponse> getMessages(UUID userId, UUID sessionId) {
        ChatSession session = requireSession(userId, sessionId);
        return chatMessageRepository.findBySessionIdOrderByCreatedAtAsc(session.getId()).stream()
                .map(this::toMessageResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public ChatSession requireSession(UUID userId, UUID sessionId) {
        return chatSessionRepository.findByIdAndUserId(sessionId, userId)
                .orElseThrow(() -> new NotFoundException("Chat session not found"));
    }

    @Transactional
    public void deleteSession(UUID userId, UUID sessionId) {
        ChatSession session = requireSession(userId, sessionId);
        chatMessageRepository.deleteBySessionId(session.getId());
        chatSessionRepository.delete(session);
    }

    public SseEmitter streamReply(UUID userId, UUID sessionId, String userContent, String filePath) {
        String question = userContent.trim();
        ChatSession session = requireSession(userId, sessionId);
        Repository repo = requireReadyRepo(session, userId);

        // Earlier messages of this chat (before saving the new one)
        List<ChatMessage> history = lastMessages(chatMessageRepository.findBySessionIdOrderByCreatedAtAsc(session.getId()));

        ChatMessage userMessage = chatMessageRepository.save(ChatMessage.builder()
                .sessionId(session.getId())
                .role(MessageRole.USER)
                .content(question)
                .build());
        if (history.isEmpty() && session.getTitle().startsWith(DEFAULT_TITLE_PREFIX)) {
            session.setTitle(shorten(question, 80));
            chatSessionRepository.save(session);
        }
        return answer(session, repo, userMessage, history, filePath);
    }

    /** Throw away the last answer and generate a new one for the same question. */
    @Transactional
    public SseEmitter regenerate(UUID userId, UUID sessionId) {
        ChatSession session = requireSession(userId, sessionId);
        Repository repo = requireReadyRepo(session, userId);

        List<ChatMessage> all = chatMessageRepository.findBySessionIdOrderByCreatedAtAsc(session.getId());
        int lastUser = all.size() - 1;
        while (lastUser >= 0 && all.get(lastUser).getRole() != MessageRole.USER) {
            lastUser--;
        }
        if (lastUser < 0) {
            throw new BadRequestException("There is no question to answer again");
        }
        chatMessageRepository.deleteAll(all.subList(lastUser + 1, all.size()));
        List<ChatMessage> history = lastMessages(all.subList(0, lastUser));
        return answer(session, repo, all.get(lastUser), history, null);
    }

    private SseEmitter answer(ChatSession session, Repository repo, ChatMessage userMessage,
            List<ChatMessage> history, String filePath) {
        String question = userMessage.getContent();

        // RAG retrieval: find the code chunks most similar to the question
        var retrievedContext = aiQuota.withRetry(() -> codeContextRetriever.retrieve(repo.getId(), question, filePath));

        String systemPrompt = chatPromptBuilder.systemPrompt(repo.getFullName());
        String userPrompt = chatPromptBuilder.userPrompt(retrievedContext.contextText(), question, filePath);

        // Stream the model's answer to the browser (SSE)
        return chatStreamHandler.stream(
                aiRouter.chatModel(session.getUserId()),
                session.getId(),
                toMessageResponse(userMessage),
                retrievedContext.citations(),
                history,
                systemPrompt,
                userPrompt);
    }

    private Repository requireReadyRepo(ChatSession session, UUID userId) {
        Repository repo = repoService.requireOwned(session.getRepositoryId(), userId);
        if (repo.getIndexStatus() != IndexStatus.READY) {
            throw new BadRequestException("This repository is not ready for questions. Finish indexing first.");
        }
        return repo;
    }

    private List<ChatMessage> lastMessages(List<ChatMessage> all) {
        int from = Math.max(0, all.size() - HISTORY_MESSAGES);
        return new ArrayList<>(all.subList(from, all.size()));
    }

    private static String shorten(String text, int max) {
        String oneLine = text.replaceAll("\\s+", " ").trim();
        return oneLine.length() <= max ? oneLine : oneLine.substring(0, max - 1) + "…";
    }

    private ChatSessionResponse toSessionResponse(ChatSession session) {
        return new ChatSessionResponse(
                session.getId(),
                session.getRepositoryId(),
                session.getTitle(),
                session.getCreatedAt());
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
