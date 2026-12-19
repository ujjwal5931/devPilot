package devPilot.backend.services.insights;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;

class ImportResolverTest {

    private final ImportResolver resolver = new ImportResolver(List.of(
            "backend/src/main/java/devPilot/backend/services/ChatService.java",
            "backend/src/main/java/devPilot/backend/entity/User.java",
            "client/lib/api.ts",
            "client/components/chat/chat-view.tsx",
            "client/components/ui/button.tsx",
            "app/models/user.py",
            "app/main.py"));

    @Test
    void javaImportsResolveByPackagePath() {
        assertEquals(Set.of("backend/src/main/java/devPilot/backend/entity/User.java"),
                resolver.resolve("backend/src/main/java/devPilot/backend/services/ChatService.java",
                        List.of("devPilot.backend.entity.User", "java.util.List")));
    }

    @Test
    void javascriptRelativeAndAliasImports() {
        assertEquals(Set.of("client/components/ui/button.tsx", "client/lib/api.ts"),
                resolver.resolve("client/components/chat/chat-view.tsx",
                        List.of("../ui/button", "@/lib/api", "react")));
    }

    @Test
    void pythonModules() {
        assertEquals(Set.of("app/models/user.py"),
                resolver.resolve("app/main.py", List.of("app.models.user", "os")));
        assertEquals(Set.of("app/models/user.py"),
                resolver.resolve("app/main.py", List.of(".models.user")));
    }

    @Test
    void importsAreFoundInFileText() {
        var file = new InsightsService.FileData("client/a.tsx", "tsx", 3, 1,
                new StringBuilder("import { x } from \"./b\";\nimport y from '../c'\nconst z = require('./d')\n"));
        assertEquals(List.of("./b", "../c", "./d"), InsightsService.importsOf(file));
    }
}
