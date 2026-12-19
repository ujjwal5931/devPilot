package devPilot.backend.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Request and response shapes for interview mode. */
public final class InterviewDtos {

    private InterviewDtos() {
    }

    public record StartInterviewRequest(
            @NotNull UUID repositoryId,
            @Pattern(regexp = "intern|junior|senior", message = "must be intern, junior or senior") String level,
            @Pattern(regexp = "general|backend|frontend|architecture", message = "must be general, backend, frontend or architecture") String focus,
            @Min(3) @Max(10) Integer questions) {
    }

    public record AnswerRequest(
            @NotBlank @Size(max = 6000, message = "must be at most 6000 characters") String answer) {
    }

    public record Feedback(
            String summary,
            List<String> strengths,
            List<String> improvements,
            String idealAnswer) {
    }

    public record Report(
            String summary,
            List<String> strengths,
            List<String> improvements,
            List<String> nextSteps) {
    }

    public record TurnResponse(
            UUID id,
            int position,
            String topic,
            String question,
            List<CitationDto> sources,
            String answer,
            Integer score,
            Feedback feedback) {
    }

    public record InterviewResponse(
            UUID id,
            UUID repositoryId,
            String level,
            String focus,
            int totalQuestions,
            String status,
            Integer overallScore,
            Report report,
            List<TurnResponse> turns,
            Instant createdAt,
            Instant completedAt) {
    }

    public record InterviewSummary(
            UUID id,
            String level,
            String focus,
            String status,
            Integer overallScore,
            int answered,
            int totalQuestions,
            Instant createdAt) {
    }

    public record ScorePoint(UUID id, UUID repositoryId, Instant date, int score, String level, String focus) {
    }

    /** averageScore is 0-10, like a single answer's score */
    public record TopicStat(String topic, double averageScore, int answered) {
    }

    public record InterviewStats(
            int completed,
            Integer average,
            Integer best,
            Integer latest,
            Integer trend,
            List<ScorePoint> history,
            List<TopicStat> weakTopics,
            List<TopicStat> strongTopics) {
    }
}
