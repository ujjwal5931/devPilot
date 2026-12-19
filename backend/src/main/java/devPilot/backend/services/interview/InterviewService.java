package devPilot.backend.services.interview;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import devPilot.backend.dto.InterviewDtos.Feedback;
import devPilot.backend.dto.InterviewDtos.InterviewResponse;
import devPilot.backend.dto.InterviewDtos.InterviewSummary;
import devPilot.backend.dto.InterviewDtos.Report;
import devPilot.backend.dto.InterviewDtos.StartInterviewRequest;
import devPilot.backend.dto.InterviewDtos.TurnResponse;
import devPilot.backend.entity.IndexStatus;
import devPilot.backend.entity.Interview;
import devPilot.backend.entity.InterviewTurn;
import devPilot.backend.entity.Repository;
import devPilot.backend.exceptions.BadRequestException;
import devPilot.backend.exceptions.NotFoundException;
import devPilot.backend.repository.InterviewRepository;
import devPilot.backend.repository.InterviewTurnRepository;
import devPilot.backend.services.RepoService;
import devPilot.backend.services.ai.AiQuota;
import devPilot.backend.services.ai.CitationMapper;
import devPilot.backend.services.ai.CodeContextRetriever;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Interview mode: the AI plays a senior engineer interviewing you about a project you built.
 *
 * <p>Each question is grounded in real code: we pick a topic (e.g. "data model"), search the
 * repository's index for matching chunks, and ask the model for one question about that code.
 * Your answer is graded against the same code. After the last question a report is written.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class InterviewService {

    private static final String ACTIVE = "ACTIVE";
    private static final String COMPLETED = "COMPLETED";
    private static final String SKIPPED = "(skipped)";

    /** Topics asked about, by focus. Each topic is also the search query for the code context. */
    private static final Map<String, List<String>> TOPICS = Map.of(
            "general", List.of(
                    "overall architecture, main modules and application entry point",
                    "data model, entities and how data is stored",
                    "API endpoints, controllers and request handling",
                    "authentication, security and user sessions",
                    "error handling, validation and edge cases",
                    "a design trade-off or something you would improve",
                    "frontend components, state and data fetching",
                    "configuration, environment and deployment",
                    "external services and integrations",
                    "testing and code quality"),
            "backend", List.of(
                    "API endpoints, controllers and request handling",
                    "data model, entities, repositories and queries",
                    "service layer and business logic",
                    "authentication, security and authorization",
                    "error handling, validation and edge cases",
                    "performance, concurrency and scalability",
                    "external services and integrations",
                    "configuration and deployment"),
            "frontend", List.of(
                    "component structure and page routing",
                    "state management and data fetching from the API",
                    "forms, validation and user input",
                    "styling, layout and responsive design",
                    "authentication flow in the UI",
                    "performance and rendering",
                    "error and loading states"),
            "architecture", List.of(
                    "overall architecture and module boundaries",
                    "how a request flows through the system end to end",
                    "data model and persistence choices",
                    "scalability and performance limits",
                    "security design",
                    "a design trade-off and alternatives you considered",
                    "how you would extend the system with a new feature"));

    private final InterviewRepository interviewRepository;
    private final InterviewTurnRepository turnRepository;
    private final RepoService repoService;
    private final CodeContextRetriever retriever;
    private final CitationMapper citationMapper;
    private final devPilot.backend.services.ai.AiRouter aiRouter;
    private final AiQuota aiQuota;
    private final JsonMapper jsonMapper;

    // ------------------------------------------------------------------ actions

    @Transactional
    public InterviewResponse start(UUID userId, StartInterviewRequest request) {
        Repository repo = repoService.requireOwned(request.repositoryId(), userId);
        if (repo.getIndexStatus() != IndexStatus.READY) {
            throw new BadRequestException("Index this repository before starting an interview.");
        }
        Interview interview = interviewRepository.save(Interview.builder()
                .userId(userId)
                .repositoryId(repo.getId())
                .level(request.level() == null ? "junior" : request.level())
                .focus(request.focus() == null ? "general" : request.focus())
                .totalQuestions(request.questions() == null ? 5 : request.questions())
                .status(ACTIVE)
                .build());

        addNextQuestion(interview, repo, List.of());
        return toResponse(interview);
    }

    @Transactional
    public InterviewResponse answer(UUID userId, UUID interviewId, String answerText) {
        return handleAnswer(userId, interviewId, answerText.trim(), false);
    }

    @Transactional
    public InterviewResponse skip(UUID userId, UUID interviewId) {
        return handleAnswer(userId, interviewId, SKIPPED, true);
    }

    /** End early: grade what was answered and write the report. */
    @Transactional
    public InterviewResponse finish(UUID userId, UUID interviewId) {
        Interview interview = requireOwned(userId, interviewId);
        if (COMPLETED.equals(interview.getStatus())) {
            return toResponse(interview);
        }
        Repository repo = repoService.requireOwned(interview.getRepositoryId(), userId);
        List<InterviewTurn> turns = turnRepository.findByInterviewIdOrderByPositionAsc(interview.getId());
        // Drop an unanswered last question
        List<InterviewTurn> answered = new ArrayList<>();
        for (InterviewTurn turn : turns) {
            if (turn.getAnswer() == null) {
                turnRepository.delete(turn);
            } else {
                answered.add(turn);
            }
        }
        if (answered.isEmpty()) {
            throw new BadRequestException("Answer at least one question before finishing.");
        }
        interview.setTotalQuestions(answered.size());
        complete(interview, repo, answered);
        return toResponse(interview);
    }

    public List<InterviewSummary> list(UUID userId, UUID repositoryId) {
        repoService.requireOwned(repositoryId, userId);
        List<InterviewSummary> result = new ArrayList<>();
        for (Interview interview : interviewRepository.findByUserIdAndRepositoryIdOrderByCreatedAtDesc(userId, repositoryId)) {
            List<InterviewTurn> turns = turnRepository.findByInterviewIdOrderByPositionAsc(interview.getId());
            int answered = 0;
            for (InterviewTurn turn : turns) {
                if (turn.getAnswer() != null) {
                    answered++;
                }
            }
            result.add(new InterviewSummary(interview.getId(), interview.getLevel(), interview.getFocus(),
                    interview.getStatus(), interview.getOverallScore(), answered, interview.getTotalQuestions(),
                    interview.getCreatedAt()));
        }
        return result;
    }

    public InterviewResponse get(UUID userId, UUID interviewId) {
        return toResponse(requireOwned(userId, interviewId));
    }

    @Transactional
    public void delete(UUID userId, UUID interviewId) {
        Interview interview = requireOwned(userId, interviewId);
        turnRepository.deleteByInterviewId(interview.getId());
        interviewRepository.delete(interview);
    }

    // ------------------------------------------------------------------ flow

    private InterviewResponse handleAnswer(UUID userId, UUID interviewId, String answerText, boolean skipped) {
        Interview interview = requireOwned(userId, interviewId);
        if (!ACTIVE.equals(interview.getStatus())) {
            throw new BadRequestException("This interview is already finished.");
        }
        Repository repo = repoService.requireOwned(interview.getRepositoryId(), userId);
        List<InterviewTurn> turns = turnRepository.findByInterviewIdOrderByPositionAsc(interview.getId());
        InterviewTurn current = turns.isEmpty() ? null : turns.get(turns.size() - 1);
        if (current == null || current.getAnswer() != null) {
            throw new BadRequestException("There is no open question to answer.");
        }

        current.setAnswer(answerText);
        current.setAnsweredAt(Instant.now());
        if (skipped) {
            current.setScore(0);
            current.setFeedbackJson(writeJson(new Feedback("Skipped.", List.of(),
                    List.of("Try answering even partly: interviewers value your reasoning."), null)));
        } else {
            grade(interview, current);
        }
        turnRepository.save(current);

        if (current.getPosition() >= interview.getTotalQuestions()) {
            complete(interview, repo, turns);
        } else {
            addNextQuestion(interview, repo, turns);
        }
        return toResponse(interview);
    }

    private void addNextQuestion(Interview interview, Repository repo, List<InterviewTurn> previous) {
        List<String> topics = TOPICS.getOrDefault(interview.getFocus(), TOPICS.get("general"));
        int position = previous.size() + 1;
        String topic = topics.get((position - 1) % topics.size());

        var context = aiQuota.withRetry(() -> retriever.retrieve(repo.getId(), topic, null));

        StringBuilder asked = new StringBuilder();
        for (InterviewTurn turn : previous) {
            asked.append("- ").append(turn.getQuestion()).append('\n');
        }
        InterviewTurn last = previous.isEmpty() ? null : previous.get(previous.size() - 1);
        boolean followUp = last != null && last.getScore() != null && last.getScore() >= 4 && last.getScore() <= 7
                && position % 3 == 0;

        String prompt = """
                You are a senior software engineer interviewing a %s-level candidate about a project they built:
                the GitHub repository %s. Ask ONE interview question about the code below (topic: %s).

                Rules:
                - Ask about this project's actual code: name the class, function or file it concerns.
                - Ask "why" and "how" questions (design decisions, trade-offs, what happens when...), not trivia.
                - Match the level: intern = explain what the code does; junior = how and why it works;
                  senior = trade-offs, scaling, failure cases and alternatives.
                - One or two sentences. Do not include the answer. Do not repeat earlier questions.
                %s
                Earlier questions:
                %s
                Code from the repository:
                %s

                Reply with JSON only: {"question": "...", "topic": "short topic label, 2-4 words"}
                """.formatted(
                interview.getLevel(),
                repo.getFullName(),
                topic,
                followUp ? "- Make it a deeper follow-up to the previous question and answer:\n  Q: "
                        + last.getQuestion() + "\n  A: " + shorten(last.getAnswer(), 800) + "\n" : "",
                asked.isEmpty() ? "(none)" : asked,
                context.contextText());

        JsonNode json = askJson(interview.getUserId(), prompt);
        String question = text(json, "question");
        if (question == null || question.isBlank()) {
            question = "Walk me through how " + topic + " works in this project, and why you built it that way.";
        }
        String label = text(json, "topic");

        turnRepository.save(InterviewTurn.builder()
                .interviewId(interview.getId())
                .position(position)
                .topic(label == null || label.isBlank() ? shorten(topic, 40) : shorten(label, 60))
                .question(question.trim())
                .contextText(context.contextText())
                .sourcesJson(citationMapper.toJson(context.citations()))
                .build());
    }

    private void grade(Interview interview, InterviewTurn turn) {
        String prompt = """
                You are a fair but demanding senior engineer grading an interview answer from a %s-level candidate.
                The question is about their own project; use the code below as the ground truth.

                Question: %s

                Candidate's answer: %s

                Code the question is based on:
                %s

                Score 0-10 (0 = wrong or empty, 5 = partly right, 8 = solid, 10 = excellent with depth).
                Reply with JSON only:
                {"score": 0-10,
                 "summary": "one or two sentences of overall feedback, addressed to the candidate as 'you'",
                 "strengths": ["up to 3 short points"],
                 "improvements": ["up to 3 short, concrete points"],
                 "idealAnswer": "a strong answer in 3-6 sentences, referring to the real code"}
                """.formatted(interview.getLevel(), turn.getQuestion(), shorten(turn.getAnswer(), 6000),
                turn.getContextText());

        JsonNode json = askJson(interview.getUserId(), prompt);
        int score = json != null && json.has("score") ? clamp(json.get("score").asInt(0), 0, 10) : 0;
        Feedback feedback = new Feedback(
                orDefault(text(json, "summary"), "Feedback could not be generated for this answer."),
                list(json, "strengths"),
                list(json, "improvements"),
                text(json, "idealAnswer"));
        turn.setScore(score);
        turn.setFeedbackJson(writeJson(feedback));
    }

    private void complete(Interview interview, Repository repo, List<InterviewTurn> turns) {
        StringBuilder transcript = new StringBuilder();
        int total = 0;
        int count = 0;
        for (InterviewTurn turn : turns) {
            if (turn.getAnswer() == null) {
                continue;
            }
            transcript.append("Q").append(turn.getPosition()).append(" (").append(turn.getTopic()).append("): ")
                    .append(turn.getQuestion()).append("\nAnswer: ").append(shorten(turn.getAnswer(), 1500))
                    .append("\nScore: ").append(turn.getScore()).append("/10\n\n");
            total += turn.getScore() == null ? 0 : turn.getScore();
            count++;
        }
        int overall = count == 0 ? 0 : Math.round(total * 10f / count);

        String prompt = """
                You interviewed a %s-level candidate about their project %s. Here is the full interview:

                %s
                Write the final feedback report. Reply with JSON only:
                {"summary": "3-4 sentences on how they did, addressed as 'you'",
                 "strengths": ["up to 4 points"],
                 "improvements": ["up to 4 concrete points"],
                 "nextSteps": ["3 specific things to study or practise, tied to this project"]}
                """.formatted(interview.getLevel(), repo.getFullName(), transcript);

        JsonNode json = askJson(interview.getUserId(), prompt);
        Report report = new Report(
                orDefault(text(json, "summary"), "You completed the interview. Review each answer's feedback below."),
                list(json, "strengths"),
                list(json, "improvements"),
                list(json, "nextSteps"));

        interview.setOverallScore(overall);
        interview.setReportJson(writeJson(report));
        interview.setStatus(COMPLETED);
        interview.setCompletedAt(Instant.now());
        interviewRepository.save(interview);
    }

    // ------------------------------------------------------------------ history

    /** Scores over time and the topics answered best and worst (completed interviews only). */
    @Transactional(readOnly = true)
    public devPilot.backend.dto.InterviewDtos.InterviewStats stats(UUID userId, UUID repositoryId) {
        List<Interview> interviews = repositoryId == null
                ? interviewRepository.findByUserIdOrderByCreatedAtDesc(userId)
                : interviewRepository.findByUserIdAndRepositoryIdOrderByCreatedAtDesc(userId, repositoryId);
        List<devPilot.backend.dto.InterviewDtos.ScorePoint> history = new java.util.ArrayList<>();
        java.util.Map<String, int[]> topics = new java.util.HashMap<>(); // topic → total score, count
        for (Interview interview : interviews) {
            if (!COMPLETED.equals(interview.getStatus()) || interview.getOverallScore() == null) {
                continue;
            }
            history.add(new devPilot.backend.dto.InterviewDtos.ScorePoint(interview.getId(), interview.getRepositoryId(),
                    interview.getCompletedAt() != null ? interview.getCompletedAt() : interview.getCreatedAt(),
                    interview.getOverallScore(), interview.getLevel(), interview.getFocus()));
            for (InterviewTurn turn : turnRepository.findByInterviewIdOrderByPositionAsc(interview.getId())) {
                if (turn.getScore() == null || turn.getTopic() == null) {
                    continue;
                }
                int[] t = topics.computeIfAbsent(turn.getTopic(), k -> new int[2]);
                t[0] += turn.getScore();
                t[1]++;
            }
        }
        java.util.Collections.reverse(history); // oldest first, for the chart
        List<devPilot.backend.dto.InterviewDtos.TopicStat> topicStats = topics.entrySet().stream()
                .map(e -> new devPilot.backend.dto.InterviewDtos.TopicStat(e.getKey(),
                        Math.round(e.getValue()[0] * 10.0 / e.getValue()[1]) / 10.0, e.getValue()[1]))
                .sorted(java.util.Comparator.comparingDouble(devPilot.backend.dto.InterviewDtos.TopicStat::averageScore))
                .toList();
        List<devPilot.backend.dto.InterviewDtos.TopicStat> weak = topicStats.stream()
                .filter(t -> t.averageScore() < 7).limit(4).toList();
        List<devPilot.backend.dto.InterviewDtos.TopicStat> strong = new java.util.ArrayList<>(topicStats.stream()
                .filter(t -> t.averageScore() >= 7).toList());
        java.util.Collections.reverse(strong);

        Integer average = history.isEmpty() ? null
                : (int) Math.round(history.stream().mapToInt(devPilot.backend.dto.InterviewDtos.ScorePoint::score).average().orElse(0));
        Integer best = history.stream().map(devPilot.backend.dto.InterviewDtos.ScorePoint::score).max(Integer::compare).orElse(null);
        Integer latest = history.isEmpty() ? null : history.get(history.size() - 1).score();
        Integer trend = history.size() < 2 ? null : latest - history.get(history.size() - 2).score();
        return new devPilot.backend.dto.InterviewDtos.InterviewStats(history.size(), average, best, latest, trend,
                history, weak, strong.stream().limit(4).toList());
    }

    // ------------------------------------------------------------------ helpers

    private Interview requireOwned(UUID userId, UUID interviewId) {
        return interviewRepository.findByIdAndUserId(interviewId, userId)
                .orElseThrow(() -> new NotFoundException("Interview not found"));
    }

    /** Calls the chat model and reads a JSON object from its reply (tolerates ```json fences and extra text). */
    private JsonNode askJson(UUID userId, String prompt) {
        ChatModel chatModel = aiRouter.chatModel(userId);
        String reply = aiQuota.withRetry(() -> ChatClient.builder(chatModel).build()
                .prompt(prompt)
                .call()
                .content());
        return parseJsonObject(reply);
    }

    /** The {...} part of a model reply, or null. */
    public static String extractJson(String reply) {
        if (reply == null) {
            return null;
        }
        int start = reply.indexOf('{');
        int end = reply.lastIndexOf('}');
        return start < 0 || end <= start ? null : reply.substring(start, end + 1);
    }

    JsonNode parseJsonObject(String reply) {
        String json = extractJson(reply);
        if (json == null) {
            log.warn("Interview: model reply had no JSON: {}", shorten(reply, 200));
            return null;
        }
        try {
            return jsonMapper.readTree(json);
        } catch (Exception ex) {
            log.warn("Interview: could not parse model JSON: {}", ex.getMessage());
            return null;
        }
    }

    private InterviewResponse toResponse(Interview interview) {
        List<TurnResponse> turns = new ArrayList<>();
        for (InterviewTurn turn : turnRepository.findByInterviewIdOrderByPositionAsc(interview.getId())) {
            turns.add(new TurnResponse(
                    turn.getId(),
                    turn.getPosition(),
                    turn.getTopic(),
                    turn.getQuestion(),
                    citationMapper.fromJson(turn.getSourcesJson()),
                    turn.getAnswer(),
                    turn.getScore(),
                    readJson(turn.getFeedbackJson(), Feedback.class)));
        }
        return new InterviewResponse(
                interview.getId(),
                interview.getRepositoryId(),
                interview.getLevel(),
                interview.getFocus(),
                interview.getTotalQuestions(),
                interview.getStatus(),
                interview.getOverallScore(),
                readJson(interview.getReportJson(), Report.class),
                turns,
                interview.getCreatedAt(),
                interview.getCompletedAt());
    }

    private String writeJson(Object value) {
        try {
            return jsonMapper.writeValueAsString(value);
        } catch (Exception ex) {
            return null;
        }
    }

    private <T> T readJson(String json, Class<T> type) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return jsonMapper.readValue(json, type);
        } catch (Exception ex) {
            return null;
        }
    }

    private static String text(JsonNode json, String field) {
        if (json == null || !json.has(field) || json.get(field).isNull()) {
            return null;
        }
        return json.get(field).asString();
    }

    private List<String> list(JsonNode json, String field) {
        List<String> result = new ArrayList<>();
        if (json == null || !json.has(field) || !json.get(field).isArray()) {
            return result;
        }
        for (JsonNode item : json.get(field)) {
            String value = item.asString().trim();
            if (!value.isEmpty() && result.size() < 5) {
                result.add(value);
            }
        }
        return result;
    }

    private static String orDefault(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value;
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    private static String shorten(String text, int max) {
        if (text == null) {
            return "";
        }
        return text.length() <= max ? text : text.substring(0, max) + "…";
    }
}
