package devPilot.backend.services.ai;

import org.springframework.stereotype.Component;

/**
 * Builds the prompts sent to the chat model.
 *
 * <p>We use two messages:
 * <ul>
 *   <li><b>System</b> — rules for how the assistant should behave</li>
 *   <li><b>User</b> — retrieved code context + the actual question</li>
 * </ul>
 */
@Component
public class ChatPromptBuilder {

    public String systemPrompt(String repositoryFullName) {
        return """
                You are DevPilot, an expert software engineer who knows the %s repository.
                Answer the user's question using the code context provided with each question.
                Rules:
                - Base every claim on the code context. If the context does not contain the answer, say so plainly and suggest which files or terms to look for.
                - When you mention code, name the file and line range, for example `src/App.java` (lines 10-24).
                - Use short paragraphs, bullet points and fenced code blocks with a language tag.
                - Keep answers focused: explain the "how" and "why", not just the "what".
                - Earlier messages in the conversation are background; the latest question is what to answer.
                """.formatted(repositoryFullName);
    }

    public String userPrompt(String codeContext, String question, String filePath) {
        String scope = filePath == null || filePath.isBlank()
                ? ""
                : "The question is about the file `" + filePath + "`; the context below comes only from that file.\n\n";
        return """
                %sCode context (each chunk starts with its file path and line range):
                %s

                Question:
                %s
                """.formatted(scope, codeContext, question);
    }

    /** Asks for three short follow-up questions, one per line. */
    public String followUpPrompt(String question, String answer) {
        return """
                A developer asked about their codebase:
                %s

                The answer was:
                %s

                Suggest exactly 3 short follow-up questions (max 12 words each) the developer is likely to ask next
                about this codebase. Reply with only the 3 questions, one per line, no numbering, no quotes.
                """.formatted(question, answer.length() > 3000 ? answer.substring(0, 3000) : answer);
    }
}
