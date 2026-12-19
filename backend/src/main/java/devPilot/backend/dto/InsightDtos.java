package devPilot.backend.dto;

import java.util.List;

/** Repository insights, the code map and generated docs. */
public final class InsightDtos {

    private InsightDtos() {
    }

    public record LanguageStat(String name, int files, int lines, double percent) {
    }

    public record FolderStat(String name, int files, int lines) {
    }

    public record FileStat(String path, String language, int lines) {
    }

    public record RepoInsights(
            int files,
            int lines,
            int chunks,
            int testFiles,
            List<String> stack,
            List<LanguageStat> languages,
            List<FolderStat> folders,
            List<FileStat> largestFiles) {
    }

    public record MapNode(String id, String label, String group, String language, int lines, int degree) {
    }

    public record MapEdge(String source, String target) {
    }

    /** mode = "imports" (files and who imports whom) or "folders" (folder tree when imports are not found) */
    public record CodeMap(String mode, List<MapNode> nodes, List<MapEdge> edges, int hiddenNodes) {
    }

    public record DocsRequest(String kind) {
    }

    public record DocsResponse(String kind, String title, String markdown, String provider, double percentUsed) {
    }
}
