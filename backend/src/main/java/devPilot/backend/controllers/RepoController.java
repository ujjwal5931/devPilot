package devPilot.backend.controllers;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import devPilot.backend.dto.IndexStatusResponse;
import devPilot.backend.dto.FileContentResponse;
import devPilot.backend.dto.IndexedFileResponse;
import devPilot.backend.dto.RepositoryResponse;
import devPilot.backend.entity.Repository;
import devPilot.backend.security.CurrentUser;
import devPilot.backend.services.RepoService;
import devPilot.backend.services.indexing.IndexingService;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/repos")
@RequiredArgsConstructor
public class RepoController {

    private final CurrentUser currentUser;
    private final RepoService repoService;

    private final IndexingService indexingService;

    @GetMapping
    public List<RepositoryResponse> list(
            @RequestParam(name = "refresh", defaultValue = "true") boolean refresh) {
        UUID userId = currentUser.require().getId();
        if (refresh) {
            return repoService.syncAndListRepos(userId);
        }
        return repoService.listStored(userId);
    }

    @GetMapping("/{id}")
    public RepositoryResponse get(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        return repoService.toResponse(repoService.requireOwned(id, userId));
    }

    @PostMapping("/{id}/index")
    public ResponseEntity<RepositoryResponse> index(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        Repository repo = indexingService.startIndexing(id, userId);
        indexingService.indexAsync(id, userId, false);
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(repoService.toResponse(repo));
    }

    @GetMapping("/{id}/index/estimate")
    public devPilot.backend.dto.AiDtos.IndexEstimate estimate(@PathVariable UUID id) {
        return indexingService.estimate(id, currentUser.require().getId());
    }

    @PostMapping("/{id}/index/pause")
    public RepositoryResponse pause(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        return repoService.toResponse(indexingService.pauseIndexing(id, userId));
    }

    @PostMapping("/{id}/index/resume")
    public ResponseEntity<RepositoryResponse> resume(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        Repository repo = indexingService.resumeIndexing(id, userId);
        indexingService.indexAsync(id, userId, true);
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(repoService.toResponse(repo));
    }

    @PostMapping("/{id}/index/cancel")
    public RepositoryResponse cancel(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        return repoService.toResponse(indexingService.cancelIndexing(id, userId));
    }

    /** One indexed file's text, for the in-app code viewer. */
    @GetMapping("/{id}/file")
    public FileContentResponse file(@PathVariable UUID id, @org.springframework.web.bind.annotation.RequestParam String path) {
        UUID userId = currentUser.require().getId();
        return repoService.fileContent(id, userId, path);
    }

    /** Files stored in the search index for this repository, with chunk counts. */
    @GetMapping("/{id}/files")
    public List<IndexedFileResponse> files(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        return repoService.indexedFiles(id, userId);
    }

    @GetMapping("/{id}/status")
    public IndexStatusResponse status(@PathVariable UUID id) {
        UUID userId = currentUser.require().getId();
        return repoService.status(id, userId);
    }

}
