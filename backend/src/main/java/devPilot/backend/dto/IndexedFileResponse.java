package devPilot.backend.dto;

/** One file in a repository's search index. */
public record IndexedFileResponse(String path, String language, int chunks) {
}
