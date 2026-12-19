package devPilot.backend.services.indexing;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import devPilot.backend.entity.IndexStatus;
import devPilot.backend.entity.Repository;
import devPilot.backend.exceptions.BadRequestException;
import devPilot.backend.exceptions.NotFoundException;
import devPilot.backend.repository.RepositoryRepository;
import devPilot.backend.services.UserService;
import devPilot.backend.services.ai.AiQuota;
import devPilot.backend.services.ai.RagSettings;
import devPilot.backend.services.github.GithubApiClient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Indexes a repository: download the branch → split each file into chunks → embed → store.
 *
 * <p>A running job can be <b>paused</b> (progress is kept, Resume continues from the same file,
 * even after a server restart) or <b>cancelled</b> (stored chunks are deleted and the repository
 * goes back to "Not indexed").
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class IndexingService {

    private static final int VECTOR_BATCH_SIZE = 64;
    private static final long PROGRESS_EVERY_MS = 1000;

    /** What the user asked a running job to do. */
    private enum Signal { RUN, PAUSE, CANCEL }

    /** Jobs running in this server, by repository id. */
    private final Map<UUID, Signal> runningJobs = new ConcurrentHashMap<>();

    private final RepositoryRepository repositoryRepository;
    private final UserService userService;
    private final GithubApiClient gitHubApiClient;
    private final CodeFileFilter fileFilter;
    private final CodeChunker codeChunker;
    private final VectorStore vectorStore;
    private final AiQuota aiQuota;
    private final devPilot.backend.services.ai.AiUsageService aiUsage;

    @Value("${app.indexing.max-file-bytes:102400}")
    private long maxFileBytes;

    @Value("${app.indexing.max-files:1500}")
    private int maxFiles;

    @Value("${app.indexing.chunk-size:1500}")
    private int chunkSize;

    @Value("${app.ai.embedding.requests-per-minute:80}")
    private int requestsPerMinute;

    // ---------------------------------------------------------------- user actions

    /** Start a fresh index (or re-index). Old chunks are deleted when the job starts. */
    public Repository startIndexing(UUID repoId, UUID userId) {
        Repository repo = requireOwned(repoId, userId);
        if (repo.getIndexStatus() == IndexStatus.INDEXING) {
            throw new BadRequestException("This repository is already being indexed");
        }
        repo.setIndexStatus(IndexStatus.INDEXING);
        repo.setFilesProcessed(0);
        repo.setFilesTotal(0);
        repo.setChunkCount(0);
        repo.setErrorMessage(null);
        repo.setCurrentFile(null);
        repo.setUpdatedAt(Instant.now());
        runningJobs.put(repoId, Signal.RUN); // registered before the async job starts
        return repositoryRepository.save(repo);
    }

    /** Continue a paused job from the file where it stopped. */
    public Repository resumeIndexing(UUID repoId, UUID userId) {
        Repository repo = requireOwned(repoId, userId);
        if (repo.getIndexStatus() != IndexStatus.PAUSED) {
            throw new BadRequestException("Only a paused repository can be resumed");
        }
        repo.setIndexStatus(IndexStatus.INDEXING);
        repo.setErrorMessage(null);
        repo.setUpdatedAt(Instant.now());
        runningJobs.put(repoId, Signal.RUN);
        return repositoryRepository.save(repo);
    }

    public Repository pauseIndexing(UUID repoId, UUID userId) {
        Repository repo = requireOwned(repoId, userId);
        if (repo.getIndexStatus() != IndexStatus.INDEXING) {
            throw new BadRequestException("This repository is not being indexed");
        }
        if (runningJobs.replace(repoId, Signal.PAUSE) == null) {
            // No live job (e.g. it died): just mark it paused
            setPaused(repoId, null);
        }
        return repositoryRepository.findById(repoId).orElse(repo);
    }

    public Repository cancelIndexing(UUID repoId, UUID userId) {
        Repository repo = requireOwned(repoId, userId);
        IndexStatus status = repo.getIndexStatus();
        if (status != IndexStatus.INDEXING && status != IndexStatus.PAUSED) {
            throw new BadRequestException("There is no indexing job to cancel");
        }
        if (status == IndexStatus.INDEXING && runningJobs.replace(repoId, Signal.CANCEL) != null) {
            return repo; // the running job cleans up when it sees the signal
        }
        deleteExistingVectors(repoId.toString());
        setCancelled(repoId);
        return repositoryRepository.findById(repoId).orElse(repo);
    }

    // ---------------------------------------------------------------- the job

    @Async("indexingExecutor")
    public void indexAsync(UUID repoId, UUID userId, boolean resume) {
        runningJobs.putIfAbsent(repoId, Signal.RUN);
        try {
            doIndex(repoId, userId, resume);
        } catch (Exception ex) {
            log.error("Indexing failed for repo {}", repoId, ex);
            markFailed(repoId, AiQuota.friendlyMessage(ex));
        } finally {
            runningJobs.remove(repoId);
        }
    }

    private void doIndex(UUID repoId, UUID userId, boolean resume) {
        Repository repo = repositoryRepository.findById(repoId)
                .orElseThrow(() -> new NotFoundException("Repository not found"));
        String token = userService.decryptAccessToken(userService.requiredById(userId));

        if (!resume) {
            deleteExistingVectors(repoId.toString());
        }

        // One download of the whole branch; keeps only code/text files we can index (sorted by path)
        TreeMap<String, String> files = gitHubApiClient.downloadFiles(
                token, repo.getOwner(), repo.getName(), repo.getDefaultBranch(),
                (path, size) -> fileFilter.isEligible(path, size, maxFileBytes));
        List<String> filePaths = new ArrayList<>(files.keySet());
        if (filePaths.size() > maxFiles) {
            log.info("{} has {} indexable files, indexing the first {}", repo.getFullName(), filePaths.size(), maxFiles);
            filePaths = filePaths.subList(0, maxFiles);
        }
        int total = filePaths.size();

        // On resume, skip the files that were already stored before the pause
        int processed = resume ? Math.min(repo.getFilesProcessed(), total) : 0;
        int totalChunks = resume ? repo.getChunkCount() : 0;
        markRunStart(repoId, processed);
        updateProgress(repoId, total, processed, totalChunks, null);

        List<Document> batch = new ArrayList<>();
        long lastProgressAt = System.currentTimeMillis();
        while (processed < total) {
            Signal signal = runningJobs.getOrDefault(repoId, Signal.RUN);
            if (signal == Signal.PAUSE) {
                saveBatch(batch);
                updateProgress(repoId, total, processed, totalChunks, null);
                setPaused(repoId, null);
                log.info("Paused indexing of {} at {}/{} files", repo.getFullName(), processed, total);
                return;
            }
            if (signal == Signal.CANCEL) {
                deleteExistingVectors(repoId.toString());
                setCancelled(repoId);
                log.info("Cancelled indexing of {}", repo.getFullName());
                return;
            }

            String path = filePaths.get(processed);
            try {
                String content = files.get(path);
                List<Document> chunks = codeChunker.chunkFile(repoId.toString(), path, content);
                batch.addAll(chunks);
                totalChunks += chunks.size();
            } catch (RuntimeException ex) {
                if (AiQuota.isRateLimit(ex)) {
                    throw ex;
                }
                log.warn("Skipping file {} in {}: {}", path, repo.getFullName(), ex.getMessage());
            }

            if (batch.size() >= VECTOR_BATCH_SIZE) {
                saveBatch(batch);
            }

            processed++;
            if (System.currentTimeMillis() - lastProgressAt >= PROGRESS_EVERY_MS || processed == total) {
                lastProgressAt = System.currentTimeMillis();
                // Progress only counts files whose chunks are saved, so Resume never skips work
                saveBatch(batch);
                updateProgress(repoId, total, processed, totalChunks, processed < total ? filePaths.get(processed) : null);
            }
        }

        saveBatch(batch);
        markReady(repoId, total, processed, totalChunks, repo.getFullName());
    }

    /** Embed and store the chunks collected so far, then empty the batch. */
    private void saveBatch(List<Document> batch) {
        if (batch.isEmpty()) {
            return;
        }
        List<Document> copy = new ArrayList<>(batch);
        aiQuota.reserve(copy.size());
        try {
            aiQuota.withRetry(() -> vectorStore.add(copy));
        } catch (RuntimeException ex) {
            aiUsage.recordFailure(devPilot.backend.services.ai.AiProvider.GEMINI,
                    devPilot.backend.services.ai.AiUsageService.KIND_EMBEDDING, ex);
            throw ex;
        }
        long chars = 0;
        for (Document d : copy) {
            chars += d.getText() == null ? 0 : d.getText().length();
        }
        aiUsage.recordEmbeddings(copy.size(), chars / 4);
        batch.clear();
    }

    // ---------------------------------------------------------------- estimate

    /**
     * Before indexing: roughly how many chunks the repository will produce, and what share of
     * today's embedding quota that is. Uses GitHub's file list (sizes only, no download).
     */
    public devPilot.backend.dto.AiDtos.IndexEstimate estimate(UUID repoId, UUID userId) {
        Repository repo = requireOwned(repoId, userId);
        String token = userService.decryptAccessToken(userService.requiredById(userId));
        Map<String, Object> tree = gitHubApiClient.getRepoTree(token, repo.getOwner(), repo.getName(), repo.getDefaultBranch());
        int files = 0;
        long chunks = 0;
        Object entries = tree == null ? null : tree.get("tree");
        if (entries instanceof List<?> list) {
            for (Object item : list) {
                if (!(item instanceof Map<?, ?> entry) || !"blob".equals(entry.get("type")) || files >= maxFiles) {
                    continue;
                }
                String path = String.valueOf(entry.get("path"));
                long size = entry.get("size") instanceof Number n ? n.longValue() : 0;
                if (!fileFilter.isEligible(path, size, maxFileBytes)) {
                    continue;
                }
                files++;
                chunks += estimateChunks(size, chunkSize);
            }
        }
        long used = aiUsage.today(devPilot.backend.services.ai.AiProvider.GEMINI,
                devPilot.backend.services.ai.AiUsageService.KIND_EMBEDDING).requests();
        long limit = aiUsage.embeddingRequestLimit();
        long remaining = Math.max(0, limit - used);
        double percent = limit <= 0 ? 0 : Math.round(chunks * 1000.0 / limit) / 10.0;
        int minutes = requestsPerMinute <= 0 ? 1 : (int) Math.max(1, Math.ceil(chunks / (double) requestsPerMinute));
        return new devPilot.backend.dto.AiDtos.IndexEstimate(files, (int) chunks, percent, remaining, chunks <= remaining, minutes);
    }

    /** Chunks hold about {@code chunkSize} characters with a small overlap. */
    static long estimateChunks(long sizeBytes, int chunkSize) {
        if (sizeBytes <= 0) {
            return 1;
        }
        long perChunk = Math.max(200, (long) (chunkSize * 0.9));
        return Math.max(1, (sizeBytes + perChunk - 1) / perChunk);
    }

    // ---------------------------------------------------------------- startup

    /** A job cannot survive a restart: mark it paused so the user can resume it. */
    public int pauseInterruptedJobs() {
        int count = 0;
        for (Repository repo : repositoryRepository.findByIndexStatus(IndexStatus.INDEXING)) {
            if (runningJobs.containsKey(repo.getId())) {
                continue;
            }
            setPaused(repo.getId(), "Paused because the server restarted. Click Resume to continue.");
            count++;
        }
        return count;
    }

    // ---------------------------------------------------------------- helpers

    private Repository requireOwned(UUID repoId, UUID userId) {
        return repositoryRepository.findByIdAndUserId(repoId, userId)
                .orElseThrow(() -> new NotFoundException("Repository not found"));
    }

    private void deleteExistingVectors(String repoId) {
        try {
            var filter = new FilterExpressionBuilder().eq(RagSettings.METADATA_REPO_ID, repoId).build();
            vectorStore.delete(filter);
        } catch (Exception ex) {
            log.warn("Could not delete existing vectors for repo {}: {}", repoId, ex.getMessage());
        }
    }

    private void updateProgress(UUID repoId, int total, int processed, int chunks, String currentFile) {
        repositoryRepository.findById(repoId).ifPresent(repo -> {
            repo.setFilesTotal(total);
            repo.setFilesProcessed(processed);
            repo.setChunkCount(chunks);
            repo.setCurrentFile(currentFile);
            repo.setUpdatedAt(Instant.now());
            repositoryRepository.save(repo);
        });
    }

    private void markRunStart(UUID repoId, int filesAlreadyDone) {
        repositoryRepository.findById(repoId).ifPresent(repo -> {
            repo.setRunStartedAt(Instant.now());
            repo.setRunStartFiles(filesAlreadyDone);
            repositoryRepository.save(repo);
        });
    }

    private void setPaused(UUID repoId, String message) {
        repositoryRepository.findById(repoId).ifPresent(repo -> {
            repo.setIndexStatus(IndexStatus.PAUSED);
            repo.setCurrentFile(null);
            repo.setErrorMessage(message);
            repo.setUpdatedAt(Instant.now());
            repositoryRepository.save(repo);
        });
    }

    private void setCancelled(UUID repoId) {
        repositoryRepository.findById(repoId).ifPresent(repo -> {
            repo.setIndexStatus(IndexStatus.PENDING);
            repo.setFilesTotal(0);
            repo.setFilesProcessed(0);
            repo.setChunkCount(0);
            repo.setIndexedAt(null);
            repo.setCurrentFile(null);
            repo.setErrorMessage(null);
            repo.setUpdatedAt(Instant.now());
            repositoryRepository.save(repo);
        });
    }

    private void markReady(UUID repoId, int totalFiles, int processedFiles, int totalChunks, String fullName) {
        repositoryRepository.findById(repoId).ifPresent(repo -> {
            repo.setIndexStatus(IndexStatus.READY);
            repo.setFilesTotal(totalFiles);
            repo.setFilesProcessed(processedFiles);
            repo.setChunkCount(totalChunks);
            repo.setIndexedAt(Instant.now());
            repo.setCurrentFile(null);
            repo.setErrorMessage(null);
            repo.setUpdatedAt(Instant.now());
            repositoryRepository.save(repo);
        });
        log.info("Indexed {} files ({} chunks) for {}", processedFiles, totalChunks, fullName);
    }

    private void markFailed(UUID repoId, String message) {
        repositoryRepository.findById(repoId).ifPresent(repo -> {
            repo.setIndexStatus(IndexStatus.FAILED);
            repo.setCurrentFile(null);
            repo.setErrorMessage(message != null && message.length() > 2000 ? message.substring(0, 2000) : message);
            repo.setUpdatedAt(Instant.now());
            repositoryRepository.save(repo);
        });
    }
}
