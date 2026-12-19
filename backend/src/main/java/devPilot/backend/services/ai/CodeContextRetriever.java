package devPilot.backend.services.ai;

import org.springframework.stereotype.Service;

import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class CodeContextRetriever {
    private static final String NO_MATCHES = "(no matching code chunks found)";

    private final VectorStore vectorStore;
    private final CitationMapper citationMapper;
    private final AiUsageService aiUsage;

    public RetrievedContext retrieve(UUID repositoryId, String question, String filePath) {
        var b = new FilterExpressionBuilder();
        boolean oneFile = filePath != null && !filePath.isBlank();
        var filter = oneFile
                ? b.and(b.eq(RagSettings.METADATA_REPO_ID, repositoryId.toString()), b.eq("filePath", filePath)).build()
                : b.eq(RagSettings.METADATA_REPO_ID, repositoryId.toString()).build();

        var search = SearchRequest.builder()
                .query(question)
                .topK(oneFile ? RagSettings.TOP_K_ONE_FILE : RagSettings.TOP_K_CHUNKS)
                .filterExpression(filter)
                .build();

        // The question itself is embedded (one Gemini embedding request)
        aiUsage.recordEmbeddings(1, Math.max(1, question.length() / 4));
        var documents = vectorStore.similaritySearch(search);

        var citations = documents.stream()
                .map(citationMapper::fromDocument)
                .distinct()
                .toList();

        var contextText = documents.stream()
                .map(Document::getText)
                .collect(Collectors.joining("\n\n---\n\n"));

        if (contextText.isBlank()) {
            contextText = NO_MATCHES;
        }

        return new RetrievedContext(citations, contextText);
    }
}
