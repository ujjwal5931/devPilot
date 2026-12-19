package devPilot.backend.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Small database migrations that run once at startup.
 *
 * <ul>
 *   <li>Creates the pgvector table with the size the current embedding model produces.
 *       If the model changed (e.g. Gemini 768 → Voyage 1024), the old vectors cannot be searched,
 *       so the table is recreated and every repository is marked "needs re-index".</li>
 *   <li>Removes Hibernate's old CHECK constraint on index_status so new statuses (PAUSED) are allowed.</li>
 * </ul>
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class DatabaseSetup {

    private final JdbcTemplate jdbc;

    /** Used until a search model has been chosen in the app (stored in app_settings). */
    @Value("${spring.ai.vectorstore.pgvector.dimensions}")
    private int defaultDimensions;

    public void run() {
        jdbc.execute("CREATE EXTENSION IF NOT EXISTS vector");
        jdbc.execute("CREATE EXTENSION IF NOT EXISTS hstore");
        jdbc.execute("CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\"");
        createSettingsTable();

        dropStatusCheckConstraint();
        prepareVectorTable(storedDimensions(), "DevPilot switched to a new search model. Index this repository again.");
        jdbc.execute("""
                CREATE TABLE IF NOT EXISTS ai_usage (
                  day date NOT NULL,
                  provider varchar(20) NOT NULL,
                  kind varchar(20) NOT NULL,
                  requests bigint NOT NULL DEFAULT 0,
                  tokens bigint NOT NULL DEFAULT 0,
                  PRIMARY KEY (day, provider, kind)
                )""");
    }

    private void dropStatusCheckConstraint() {
        jdbc.execute("""
                DO $$
                DECLARE c text;
                BEGIN
                  IF to_regclass('public.repositories') IS NULL THEN RETURN; END IF;
                  FOR c IN SELECT conname FROM pg_constraint
                           WHERE conrelid = 'public.repositories'::regclass AND contype = 'c'
                             AND pg_get_constraintdef(oid) LIKE '%index_status%'
                  LOOP
                    EXECUTE 'ALTER TABLE public.repositories DROP CONSTRAINT ' || quote_ident(c);
                  END LOOP;
                END $$;
                """);
    }

    /** Small key/value table for app-wide settings (e.g. which model indexes code). */
    public void createSettingsTable() {
        jdbc.execute("CREATE TABLE IF NOT EXISTS app_settings (key varchar(100) PRIMARY KEY, value text)");
    }

    private int storedDimensions() {
        String value = jdbc.query("SELECT value FROM app_settings WHERE key = 'embedding.dimensions'",
                rs -> rs.next() ? rs.getString(1) : null);
        try {
            return value == null ? defaultDimensions : Integer.parseInt(value);
        } catch (NumberFormatException ex) {
            return defaultDimensions;
        }
    }

    /**
     * Makes sure vector_store holds vectors of the given size. When the size differs, the old
     * vectors cannot be searched any more: the table is recreated and every repository is marked
     * "needs indexing" with the given message.
     */
    public void prepareVectorTable(int dimensions, String resetMessage) {
        Integer current = jdbc.query("""
                SELECT a.atttypmod FROM pg_attribute a
                WHERE a.attrelid = to_regclass('public.vector_store') AND a.attname = 'embedding'
                """, rs -> rs.next() ? rs.getInt(1) : null);

        if (current != null && current != dimensions) {
            log.warn("Embedding size changed ({} -> {}). Recreating vector_store; repositories must be re-indexed.",
                    current, dimensions);
            jdbc.execute("DROP TABLE IF EXISTS public.vector_store");
            jdbc.update("""
                    UPDATE repositories
                    SET index_status = 'PENDING', chunk_count = 0, files_processed = 0, files_total = 0,
                        indexed_at = NULL, current_file = NULL, error_message = ?
                    """, resetMessage);
        }

        jdbc.execute("""
                CREATE TABLE IF NOT EXISTS public.vector_store (
                  id uuid DEFAULT uuid_generate_v4() PRIMARY KEY,
                  content text,
                  metadata json,
                  embedding vector(%d)
                )
                """.formatted(dimensions));
        // pgvector's HNSW index supports up to 2000 dimensions; bigger vectors are searched without it
        if (dimensions <= 2000) {
            jdbc.execute("""
                    CREATE INDEX IF NOT EXISTS spring_ai_vector_index
                    ON public.vector_store USING HNSW (embedding vector_cosine_ops)
                    """);
        }
        // Makes "delete all vectors of one repository" fast
        jdbc.execute("""
                CREATE INDEX IF NOT EXISTS vector_store_repo_idx
                ON public.vector_store ((metadata->>'repoId'))
                """);
    }
}
