package devPilot.backend.dto;

/** A file rebuilt from its indexed chunks, for the in-app code viewer. */
public record FileContentResponse(String path, String language, int totalLines, String content) {
}
