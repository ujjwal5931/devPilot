package devPilot.backend.services.docs;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import devPilot.backend.dto.InsightDtos.DocsResponse;
import devPilot.backend.entity.Repository;
import devPilot.backend.exceptions.BadRequestException;
import devPilot.backend.services.RepoService;
import devPilot.backend.services.ai.AiQuota;
import devPilot.backend.services.ai.AiRouter;
import devPilot.backend.services.ai.AiUsageService;
import devPilot.backend.services.ai.CodeContextRetriever;
import devPilot.backend.services.ai.MeteredChatModel;
import devPilot.backend.services.insights.InsightsService;
import lombok.RequiredArgsConstructor;

/** Writes a README, architecture notes, API docs or resume bullet points from the indexed code. */
@Service
@RequiredArgsConstructor
public class DocsService {

    private static final int MAX_KEY_FILE_CHARS = 9000;

    /** kind → title, what to search for in the code, what to write */
    private record Kind(String title, String search, String instructions) {
    }

    private static final Map<String, Kind> KINDS = Map.of(
            "readme", new Kind("README.md",
                    "main application entry point, features, configuration, how to run",
                    """
                    Write a complete README.md in GitHub Markdown with these sections:
                    a title and one-paragraph description, Features (bullets), Tech stack, Project structure
                    (a short tree of the main folders), Getting started (prerequisites, environment variables,
                    install and run commands), Usage, and a short Contributing section.
                    Only state commands, variables and features you can see in the code."""),
            "architecture", new Kind("Architecture overview",
                    "architecture, modules, services, controllers, data model, request flow",
                    """
                    Write an architecture overview in Markdown: the big picture in two or three sentences,
                    the main modules and what each owns, how a typical request flows through the system
                    (numbered steps), the data model, external services, and notable design decisions.
                    Include one Mermaid diagram (```mermaid flowchart```) of the main components."""),
            "api", new Kind("API reference",
                    "REST controller endpoints, routes, request and response bodies",
                    """
                    Write an API reference in Markdown. For every HTTP endpoint you can find: method and path,
                    what it does, request parameters or body (with a JSON example), response (with a JSON
                    example) and possible errors. Group endpoints by resource. If the project has no HTTP API,
                    document its public functions or CLI commands instead."""),
            "resume", new Kind("Resume points",
                    "main features, technologies, integrations, performance, security",
                    """
                    Write content for a software developer's resume about this project, in Markdown:
                    a one-line project title with the tech stack, then 4-6 strong resume bullet points that
                    start with an action verb and mention concrete technologies and what was built (no invented
                    numbers; if you suggest a metric, mark it as [add your number]), then 3 short answers to
                    "Tell me about this project" style interview questions."""));

    private final RepoService repoService;
    private final InsightsService insightsService;
    private final CodeContextRetriever retriever;
    private final AiRouter aiRouter;
    private final AiQuota aiQuota;
    private final AiUsageService aiUsage;
    private final JdbcTemplate jdbc;

    public DocsResponse generate(UUID userId, UUID repoId, String kindId) {
        Kind kind = KINDS.get(kindId == null ? "" : kindId.toLowerCase());
        if (kind == null) {
            throw new BadRequestException("Choose one of: readme, architecture, api, resume.");
        }
        Repository repo = repoService.requireOwned(repoId, userId);
        String facts = insightsService.describe(repoId, userId);
        String keyFiles = keyFiles(repoId);
        String related = aiQuota.withRetry(() -> retriever.retrieve(repoId, kind.search(), null)).contextText();

        String prompt = """
                You are a senior engineer documenting the repository %s.
                %s

                Rules: use only facts from the material below; when something is unknown, leave it out
                (or write a short TODO). Do not wrap the whole answer in a code fence.

                Repository facts:
                %s

                Key files:
                %s

                Related code:
                %s
                """.formatted(repo.getFullName(), kind.instructions(), facts, keyFiles, related);

        MeteredChatModel model = aiRouter.chatModel(userId);
        String markdown = aiQuota.withRetry(() -> ChatClient.builder(model).build()
                .prompt(prompt)
                .call()
                .content());
        if (markdown == null || markdown.isBlank()) {
            throw new BadRequestException("The AI returned an empty document. Try again.");
        }
        return new DocsResponse(kindId.toLowerCase(), kind.title(), stripFence(markdown.trim()),
                model.provider().displayName(), aiUsage.chatPercent(model.provider()));
    }

    /** Build files and entry points, first chunk of each, up to a size limit. */
    private String keyFiles(UUID repoId) {
        List<String> parts = new ArrayList<>();
        int[] size = { 0 };
        jdbc.query("""
                SELECT metadata->>'filePath' AS path, content FROM vector_store
                WHERE metadata->>'repoId' = ? AND (metadata->>'chunkIndex')::int = 0 AND (
                  metadata->>'filePath' ~* '(^|/)(readme\\.md|pom\\.xml|build\\.gradle(\\.kts)?|package\\.json|requirements\\.txt|pyproject\\.toml|go\\.mod|dockerfile|docker-compose\\.ya?ml|application\\.(properties|ya?ml)|\\.env\\.example)$'
                  OR metadata->>'filePath' ~* '(application|main|app|index|server)\\.(java|kt|py|js|ts|tsx|go)$')
                ORDER BY length(metadata->>'filePath')
                LIMIT 12
                """, rs -> {
            String text = rs.getString("content");
            if (size[0] + text.length() <= MAX_KEY_FILE_CHARS) {
                parts.add(text);
                size[0] += text.length();
            }
        }, repoId.toString());
        return parts.isEmpty() ? "(none found)" : String.join("\n\n---\n\n", parts);
    }

    static String stripFence(String text) {
        if (text.startsWith("```")) {
            int firstNewline = text.indexOf('\n');
            int lastFence = text.lastIndexOf("```");
            if (firstNewline > 0 && lastFence > firstNewline) {
                return text.substring(firstNewline + 1, lastFence).trim();
            }
        }
        return text;
    }
}
