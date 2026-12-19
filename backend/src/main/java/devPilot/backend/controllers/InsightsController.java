package devPilot.backend.controllers;

import java.util.UUID;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import devPilot.backend.dto.InsightDtos.CodeMap;
import devPilot.backend.dto.InsightDtos.DocsRequest;
import devPilot.backend.dto.InsightDtos.DocsResponse;
import devPilot.backend.dto.InsightDtos.RepoInsights;
import devPilot.backend.security.CurrentUser;
import devPilot.backend.services.docs.DocsService;
import devPilot.backend.services.insights.InsightsService;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/repos/{id}")
@RequiredArgsConstructor
public class InsightsController {

    private final CurrentUser currentUser;
    private final InsightsService insightsService;
    private final DocsService docsService;

    @GetMapping("/insights")
    public RepoInsights insights(@PathVariable UUID id) {
        return insightsService.insights(id, currentUser.require().getId());
    }

    @GetMapping("/codemap")
    public CodeMap codeMap(@PathVariable UUID id) {
        return insightsService.codeMap(id, currentUser.require().getId());
    }

    @PostMapping("/docs")
    public DocsResponse docs(@PathVariable UUID id, @RequestBody DocsRequest request) {
        return docsService.generate(currentUser.require().getId(), id, request == null ? null : request.kind());
    }
}
