package devPilot.backend.services.insights;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Turns import strings ("a.b.C", "./utils", "@/lib/api", "pkg.mod") into file paths of the repository. */
class ImportResolver {

    private static final String[] JS_EXTENSIONS = { "", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".vue", ".svelte",
            "/index.ts", "/index.tsx", "/index.js", "/index.jsx" };

    private final Set<String> paths;
    /** "a/b/C" (path without extension) → full path, for Java/Kotlin/Python lookups by suffix */
    private final Map<String, List<String>> byStem = new HashMap<>();

    ImportResolver(Collection<String> paths) {
        this.paths = new LinkedHashSet<>(paths);
        for (String path : paths) {
            int dot = path.lastIndexOf('.');
            String stem = dot > path.lastIndexOf('/') ? path.substring(0, dot) : path;
            byStem.computeIfAbsent(stem, k -> new ArrayList<>()).add(path);
        }
    }

    Set<String> resolve(String fromPath, List<String> imports) {
        Set<String> result = new LinkedHashSet<>();
        String ext = InsightsService.extension(fromPath);
        for (String imp : imports) {
            String target = switch (ext) {
                case "java", "kt" -> bySuffix(imp.replace('.', '/'));
                case "py" -> python(fromPath, imp);
                default -> javascript(fromPath, imp);
            };
            if (target != null) {
                result.add(target);
            }
        }
        return result;
    }

    private String python(String fromPath, String module) {
        if (module.startsWith(".")) {
            int dots = 0;
            while (dots < module.length() && module.charAt(dots) == '.') {
                dots++;
            }
            String dir = parent(fromPath);
            for (int i = 1; i < dots; i++) {
                dir = parent(dir);
            }
            String rest = module.substring(dots).replace('.', '/');
            String base = rest.isEmpty() ? dir : join(dir, rest);
            return first(base + ".py", base + "/__init__.py");
        }
        String rel = module.replace('.', '/');
        String found = bySuffix(rel);
        return found != null ? found : bySuffix(rel + "/__init__");
    }

    private String javascript(String fromPath, String spec) {
        String base;
        if (spec.startsWith("./") || spec.startsWith("../")) {
            base = normalize(join(parent(fromPath), spec));
        } else if (spec.startsWith("@/") || spec.startsWith("~/")) {
            // Path alias: usually the app's root or src folder
            String rest = spec.substring(2);
            for (String candidate : paths) {
                for (String e : JS_EXTENSIONS) {
                    if (!e.isEmpty() && (candidate.endsWith("/" + rest + e) || candidate.equals(rest + e))) {
                        return candidate;
                    }
                }
            }
            return null;
        } else {
            return null; // a package from npm
        }
        for (String e : JS_EXTENSIONS) {
            if (paths.contains(base + e)) {
                return base + e;
            }
        }
        return null;
    }

    /** A file whose path (without extension) ends with the given stem, e.g. ".../a/b/C.java" for "a/b/C". */
    private String bySuffix(String stem) {
        List<String> exact = byStem.get(stem);
        if (exact != null) {
            return exact.get(0);
        }
        for (Map.Entry<String, List<String>> entry : byStem.entrySet()) {
            if (entry.getKey().endsWith("/" + stem)) {
                return entry.getValue().get(0);
            }
        }
        return null;
    }

    private String first(String... candidates) {
        for (String c : candidates) {
            if (paths.contains(c)) {
                return c;
            }
        }
        return null;
    }

    static String parent(String path) {
        int slash = path.lastIndexOf('/');
        return slash < 0 ? "" : path.substring(0, slash);
    }

    static String join(String dir, String rest) {
        return dir.isEmpty() ? rest : dir + "/" + rest;
    }

    /** Resolves "a/b/../c/./d" → "a/c/d". */
    static String normalize(String path) {
        List<String> out = new ArrayList<>();
        for (String part : path.split("/")) {
            if (part.isEmpty() || part.equals(".")) {
                continue;
            }
            if (part.equals("..")) {
                if (!out.isEmpty()) {
                    out.remove(out.size() - 1);
                }
            } else {
                out.add(part);
            }
        }
        return String.join("/", out);
    }
}
