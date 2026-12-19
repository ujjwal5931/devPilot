package devPilot.backend.controllers;

import java.util.List;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import devPilot.backend.dto.InterviewDtos.AnswerRequest;
import devPilot.backend.dto.InterviewDtos.InterviewResponse;
import devPilot.backend.dto.InterviewDtos.InterviewSummary;
import devPilot.backend.dto.InterviewDtos.StartInterviewRequest;
import devPilot.backend.security.CurrentUser;
import devPilot.backend.services.interview.InterviewService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/** Mock interviews about your own repository. */
@RestController
@RequestMapping("/api/interviews")
@RequiredArgsConstructor
public class InterviewController {

    private final InterviewService interviewService;
    private final CurrentUser currentUser;

    @PostMapping
    public InterviewResponse start(@Valid @RequestBody StartInterviewRequest request) {
        return interviewService.start(currentUser.require().getId(), request);
    }

    @GetMapping
    public List<InterviewSummary> list(@RequestParam UUID repositoryId) {
        return interviewService.list(currentUser.require().getId(), repositoryId);
    }

    @GetMapping("/stats")
    public devPilot.backend.dto.InterviewDtos.InterviewStats stats(
            @RequestParam(required = false) UUID repositoryId) {
        return interviewService.stats(currentUser.require().getId(), repositoryId);
    }

    @GetMapping("/{id}")
    public InterviewResponse get(@PathVariable UUID id) {
        return interviewService.get(currentUser.require().getId(), id);
    }

    @PostMapping("/{id}/answer")
    public InterviewResponse answer(@PathVariable UUID id, @Valid @RequestBody AnswerRequest request) {
        return interviewService.answer(currentUser.require().getId(), id, request.answer());
    }

    @PostMapping("/{id}/skip")
    public InterviewResponse skip(@PathVariable UUID id) {
        return interviewService.skip(currentUser.require().getId(), id);
    }

    @PostMapping("/{id}/finish")
    public InterviewResponse finish(@PathVariable UUID id) {
        return interviewService.finish(currentUser.require().getId(), id);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        interviewService.delete(currentUser.require().getId(), id);
        return ResponseEntity.noContent().build();
    }
}
