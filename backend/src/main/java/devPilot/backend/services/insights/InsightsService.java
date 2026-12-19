package devPilot.backend.services.insights;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import devPilot.backend.dto.InsightDtos.CodeMap;
import devPilot.backend.dto.InsightDtos.FileStat;
import devPilot.backend.dto.InsightDtos.FolderStat;
import devPilot.backend.dto.InsightDtos.LanguageStat;
import devPilot.backend.dto.InsightDtos.MapEdge;
import devPilot.backend.dto.InsightDtos.MapNode;
import devPilot.backend.dto.InsightDtos.RepoInsights;
import devPilot.backend.entity.IndexStatus;
import devPilot.backend.entity.Repository;
import devPilot.backend.exceptions.BadRequestException;
import devPilot.backend.services.RepoService;
import lombok.RequiredArgsConstructor;

/**
 * Facts about an indexed repository, computed from the stored chunks (no AI calls, no quota):
 * languages, folders, biggest files, the tech stack, and a map of which file imports which.
 */
@Service
@RequiredArgsConstructor
public class InsightsService {

    private static final int MAX_MAP_NODES = 70;

    private static final Map<String, String> LANGUAGE_NAMES = Map.ofEntries(
            Map.entry("java", "Java"), Map.entry("kt", "Kotlin"), Map.entry("js", "JavaScript"),
            Map.entry("jsx", "JavaScript"), Map.entry("mjs", "JavaScript"), Map.entry("cjs", "JavaScript"),
            Map.entry("ts", "TypeScript"), Map.entry("tsx", "TypeScript"), Map.entry("py", "Python"),
            Map.entry("go", "Go"), Map.entry("rs", "Rust"), Map.entry("rb", "Ruby"), Map.entry("php", "PHP"),
            Map.entry("cs", "C#"), Map.entry("cpp", "C++"), Map.entry("cc", "C++"), Map.entry("c", "C"),
            Map.entry("h", "C/C++ header"), Map.entry("swift", "Swift"), Map.entry("dart", "Dart"),
            Map.entry("css", "CSS"), Map.entry("scss", "SCSS"), Map.entry("html", "HTML"), Map.entry("vue", "Vue"),
            Map.entry("svelte", "Svelte"), Map.entry("sql", "SQL"), Map.entry("sh", "Shell"),
            Map.entry("yml", "YAML"), Map.entry("yaml", "YAML"), Map.entry("json", "JSON"), Map.entry("xml", "XML"),
            Map.entry("md", "Markdown"), Map.entry("properties", "Properties"), Map.entry("gradle", "Gradle"),
            Map.entry("dockerfile", "Dockerfile"), Map.entry("toml", "TOML"), Map.entry("txt", "Text"));

    private static final Set<String> CODE_EXTENSIONS = Set.of(
            "java", "kt", "js", "jsx", "mjs", "cjs", "ts", "tsx", "py", "go", "rs", "rb", "php", "cs", "cpp", "cc",
            "c", "h", "swift", "dart", "vue", "svelte");

    private static final Pattern JAVA_IMPORT = Pattern.compile("(?m)^\\s*import\\s+(?:static\\s+)?([\\w.]+)\\s*;");
    private static final Pattern JS_IMPORT = Pattern.compile(
            "(?:import\\s[^'\"]*?from\\s*|import\\s*\\(?\\s*|require\\s*\\(\\s*|export\\s[^'\"]*?from\\s*)['\"]([^'\"]+)['\"]");
    private static final Pattern PY_FROM = Pattern.compile("(?m)^\\s*from\\s+([.\\w]+)\\s+import\\s");
    private static final Pattern PY_IMPORT = Pattern.compile("(?m)^\\s*import\\s+([\\w.]+)");

    private final JdbcTemplate jdbc;
    private final RepoService repoService;

    /** One indexed file: its chunk texts joined, its language and line count. */
    record FileData(String path, String language, int lines, int chunks, StringBuilder text) {
    }

    // ------------------------------------------------------------------ insights

    public RepoInsights insights(UUID repoId, UUID userId) {
        Map<String, FileData> files = loadFiles(requireReady(repoId, userId), false);

        int totalLines = 0;
        int totalChunks = 0;
        int tests = 0;
        Map<String, int[]> languages = new HashMap<>();
        Map<String, int[]> folders = new HashMap<>();
        for (FileData file : files.values()) {
            totalLines += file.lines();
            totalChunks += file.chunks();
            if (isTest(file.path())) {
                tests++;
            }
            int[] lang = languages.computeIfAbsent(languageName(file.language()), k -> new int[2]);
            lang[0]++;
            lang[1] += file.lines();
            int slash = file.path().indexOf('/');
            int[] folder = folders.computeIfAbsent(slash < 0 ? "(root)" : file.path().substring(0, slash), k -> new int[2]);
            folder[0]++;
            folder[1] += file.lines();
        }

        int linesForPercent = Math.max(1, totalLines);
        List<LanguageStat> languageStats = languages.entrySet().stream()
                .map(e -> new LanguageStat(e.getKey(), e.getValue()[0], e.getValue()[1],
                        Math.round(e.getValue()[1] * 1000.0 / linesForPercent) / 10.0))
                .sorted(Comparator.comparingInt(LanguageStat::lines).reversed())
                .toList();
        List<FolderStat> folderStats = folders.entrySet().stream()
                .map(e -> new FolderStat(e.getKey(), e.getValue()[0], e.getValue()[1]))
                .sorted(Comparator.comparingInt(FolderStat::lines).reversed())
                .limit(10)
                .toList();
        List<FileStat> largest = files.values().stream()
                .sorted(Comparator.comparingInt(FileData::lines).reversed())
                .limit(8)
                .map(f -> new FileStat(f.path(), languageName(f.language()), f.lines()))
                .toList();

        return new RepoInsights(files.size(), totalLines, totalChunks, tests,
                detectStack(repoId), languageStats, folderStats, largest);
    }

    /** Short text version of the insights, used as context for the docs writer. */
    public String describe(UUID repoId, UUID userId) {
        RepoInsights i = insights(repoId, userId);
        StringBuilder text = new StringBuilder();
        text.append("Files: ").append(i.files()).append(", lines: ").append(i.lines())
                .append(", test files: ").append(i.testFiles()).append('\n');
        text.append("Stack: ").append(String.join(", ", i.stack())).append('\n');
        text.append("Languages: ");
        i.languages().stream().limit(6).forEach(l -> text.append(l.name()).append(' ').append(l.percent()).append("%, "));
        text.append("\nTop folders: ");
        i.folders().forEach(f -> text.append(f.name()).append(" (").append(f.files()).append(" files), "));
        text.append("\nLargest files: ");
        i.largestFiles().forEach(f -> text.append(f.path()).append(", "));
        return text.toString();
    }

    // ------------------------------------------------------------------ code map

    public CodeMap codeMap(UUID repoId, UUID userId) {
        Map<String, FileData> all = loadFiles(requireReady(repoId, userId), true);
        Map<String, FileData> code = new LinkedHashMap<>();
        for (FileData file : all.values()) {
            if (CODE_EXTENSIONS.contains(extension(file.path()))) {
                code.put(file.path(), file);
            }
        }

        ImportResolver resolver = new ImportResolver(code.keySet());
        Set<String> edgeKeys = new LinkedHashSet<>();
        for (FileData file : code.values()) {
            for (String target : resolver.resolve(file.path(), importsOf(file))) {
                if (!target.equals(file.path())) {
                    edgeKeys.add(file.path() + "\u0000" + target);
                }
            }
        }

        if (edgeKeys.size() < 3) {
            return folderMap(all);
        }

        Map<String, Integer> degree = new HashMap<>();
        for (String key : edgeKeys) {
            String[] parts = key.split("\u0000");
            degree.merge(parts[0], 1, Integer::sum);
            degree.merge(parts[1], 1, Integer::sum);
        }
        List<String> kept = degree.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey()))
                .limit(MAX_MAP_NODES)
                .map(Map.Entry::getKey)
                .toList();
        Set<String> keptSet = new HashSet<>(kept);

        List<MapNode> nodes = new ArrayList<>();
        for (String path : kept) {
            FileData file = code.get(path);
            nodes.add(new MapNode(path, fileName(path), parentFolder(path), languageName(file.language()),
                    file.lines(), degree.get(path)));
        }
        List<MapEdge> edges = new ArrayList<>();
        for (String key : edgeKeys) {
            String[] parts = key.split("\u0000");
            if (keptSet.contains(parts[0]) && keptSet.contains(parts[1])) {
                edges.add(new MapEdge(parts[0], parts[1]));
            }
        }
        return new CodeMap("imports", nodes, edges, Math.max(0, degree.size() - kept.size()));
    }

    /** No imports found (e.g. a plain HTML site): show the folder tree instead. */
    private CodeMap folderMap(Map<String, FileData> files) {
        Map<String, int[]> folders = new LinkedHashMap<>(); // folder → files, lines
        folders.put("/", new int[2]);
        for (FileData file : files.values()) {
            String folder = file.path().contains("/") ? file.path().substring(0, file.path().lastIndexOf('/')) : "/";
            // make sure every parent folder exists too
            String current = folder;
            while (!current.equals("/")) {
                folders.computeIfAbsent(current, k -> new int[2]);
                current = current.contains("/") ? current.substring(0, current.lastIndexOf('/')) : "/";
            }
            int[] stat = folders.get(folder);
            stat[0]++;
            stat[1] += file.lines();
        }
        List<String> kept = folders.keySet().stream()
                .sorted(Comparator.comparingInt(f -> f.equals("/") ? 0 : f.split("/").length))
                .limit(MAX_MAP_NODES)
                .toList();
        Set<String> keptSet = new HashSet<>(kept);
        List<MapNode> nodes = new ArrayList<>();
        List<MapEdge> edges = new ArrayList<>();
        for (String folder : kept) {
            int[] stat = folders.get(folder);
            String label = folder.equals("/") ? "(root)" : folder.substring(folder.lastIndexOf('/') + 1) + "/";
            String parent = folder.equals("/") ? null : (folder.contains("/") ? folder.substring(0, folder.lastIndexOf('/')) : "/");
            nodes.add(new MapNode(folder, label, parent == null ? "(root)" : parent, stat[0] + " files", stat[1], 0));
            if (parent != null && keptSet.contains(parent)) {
                edges.add(new MapEdge(parent, folder));
            }
        }
        return new CodeMap("folders", nodes, edges, Math.max(0, folders.size() - kept.size()));
    }

    static List<String> importsOf(FileData file) {
        String ext = extension(file.path());
        String text = file.text().toString();
        List<String> found = new ArrayList<>();
        Matcher m;
        switch (ext) {
            case "java", "kt" -> {
                m = JAVA_IMPORT.matcher(text);
                while (m.find()) {
                    found.add(m.group(1));
                }
                if (ext.equals("kt")) {
                    m = PY_IMPORT.matcher(text); // Kotlin imports have no ';'
                    while (m.find()) {
                        found.add(m.group(1));
                    }
                }
            }
            case "py" -> {
                m = PY_FROM.matcher(text);
                while (m.find()) {
                    found.add(m.group(1));
                }
                m = PY_IMPORT.matcher(text);
                while (m.find()) {
                    found.add(m.group(1));
                }
            }
            default -> {
                m = JS_IMPORT.matcher(text);
                while (m.find()) {
                    found.add(m.group(1));
                }
            }
        }
        return found;
    }

    // ------------------------------------------------------------------ data

    private Map<String, FileData> loadFiles(Repository repo, boolean withText) {
        Map<String, FileData> files = new LinkedHashMap<>();
        jdbc.query("""
                SELECT metadata->>'filePath' AS path, metadata->>'language' AS language,
                       metadata->>'endLine' AS end_line, %s AS content
                FROM vector_store WHERE metadata->>'repoId' = ?
                ORDER BY 1, (metadata->>'startLine')::int
                """.formatted(withText ? "content" : "''"), rs -> {
            String path = rs.getString("path");
            int endLine = parseInt(rs.getString("end_line"));
            FileData existing = files.get(path);
            FileData next = existing == null
                    ? new FileData(path, rs.getString("language"), endLine, 1, new StringBuilder())
                    : new FileData(path, existing.language(), Math.max(existing.lines(), endLine), existing.chunks() + 1, existing.text());
            if (withText) {
                next.text().append(rs.getString("content")).append('\n');
            }
            files.put(path, next);
        }, repo.getId().toString());
        return files;
    }

    /** Frameworks and tools, from build files in the index. */
    private List<String> detectStack(UUID repoId) {
        Set<String> stack = new LinkedHashSet<>();
        jdbc.query("""
                SELECT metadata->>'filePath' AS path, content FROM vector_store
                WHERE metadata->>'repoId' = ? AND (
                  metadata->>'filePath' ~ '(^|/)(pom\\.xml|build\\.gradle(\\.kts)?|package\\.json|requirements\\.txt|pyproject\\.toml|go\\.mod|Cargo\\.toml|Dockerfile|docker-compose\\.ya?ml|Gemfile|composer\\.json|next\\.config\\.(js|ts|mjs))$')
                """, rs -> {
            String path = rs.getString("path").toLowerCase(Locale.ROOT);
            String text = rs.getString("content").toLowerCase(Locale.ROOT);
            String name = path.substring(path.lastIndexOf('/') + 1);
            switch (name) {
                case "pom.xml" -> stack.add("Maven");
                case "package.json" -> stack.add("Node.js");
                case "requirements.txt", "pyproject.toml" -> stack.add("Python");
                case "go.mod" -> stack.add("Go");
                case "cargo.toml" -> stack.add("Rust");
                case "dockerfile", "docker-compose.yml", "docker-compose.yaml" -> stack.add("Docker");
                case "gemfile" -> stack.add("Ruby");
                case "composer.json" -> stack.add("PHP");
                default -> {
                    if (name.startsWith("build.gradle")) {
                        stack.add("Gradle");
                    } else if (name.startsWith("next.config")) {
                        stack.add("Next.js");
                    }
                }
            }
            keyword(stack, text, "spring-boot", "Spring Boot");
            keyword(stack, text, "spring-ai", "Spring AI");
            keyword(stack, text, "\"next\"", "Next.js");
            keyword(stack, text, "\"react\"", "React");
            keyword(stack, text, "\"vue\"", "Vue");
            keyword(stack, text, "\"@angular/core\"", "Angular");
            keyword(stack, text, "\"express\"", "Express");
            keyword(stack, text, "\"tailwindcss\"", "Tailwind CSS");
            keyword(stack, text, "\"typescript\"", "TypeScript");
            keyword(stack, text, "\"vite\"", "Vite");
            keyword(stack, text, "\"mongoose\"", "MongoDB");
            keyword(stack, text, "mongodb", "MongoDB");
            keyword(stack, text, "postgresql", "PostgreSQL");
            keyword(stack, text, "mysql", "MySQL");
            keyword(stack, text, "django", "Django");
            keyword(stack, text, "flask", "Flask");
            keyword(stack, text, "fastapi", "FastAPI");
            keyword(stack, text, "lombok", "Lombok");
            keyword(stack, text, "razorpay", "Razorpay");
        }, repoId.toString());
        return new ArrayList<>(stack);
    }

    private static void keyword(Set<String> stack, String text, String needle, String name) {
        if (text.contains(needle)) {
            stack.add(name);
        }
    }

    private Repository requireReady(UUID repoId, UUID userId) {
        Repository repo = repoService.requireOwned(repoId, userId);
        if (repo.getIndexStatus() != IndexStatus.READY && repo.getChunkCount() == 0) {
            throw new BadRequestException("Index this repository first to see its insights.");
        }
        return repo;
    }

    // ------------------------------------------------------------------ small helpers

    static String languageName(String extension) {
        if (extension == null) {
            return "Other";
        }
        return LANGUAGE_NAMES.getOrDefault(extension.toLowerCase(Locale.ROOT), extension.toUpperCase(Locale.ROOT));
    }

    static boolean isTest(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        return lower.contains("/test/") || lower.contains("/tests/") || lower.contains("__tests__")
                || lower.matches(".*(\\.test|\\.spec|test|tests)\\.[a-z]+$") || lower.matches(".*/test_[^/]+\\.py$");
    }

    static String extension(String path) {
        String name = fileName(path).toLowerCase(Locale.ROOT);
        int dot = name.lastIndexOf('.');
        return dot < 0 ? name : name.substring(dot + 1);
    }

    static String fileName(String path) {
        return path.substring(path.lastIndexOf('/') + 1);
    }

    /** "backend/src/main/java/a/b/C.java" → "a/b" style short folder label (last two folders). */
    static String parentFolder(String path) {
        int slash = path.lastIndexOf('/');
        if (slash < 0) {
            return "(root)";
        }
        String[] parts = path.substring(0, slash).split("/");
        return parts.length == 1 ? parts[0] : parts[parts.length - 2] + "/" + parts[parts.length - 1];
    }

    private static int parseInt(String value) {
        try {
            return value == null ? 0 : Integer.parseInt(value);
        } catch (NumberFormatException ex) {
            return 0;
        }
    }
}
