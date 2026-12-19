package devPilot.backend.config;

import org.springframework.ai.vectorstore.pgvector.PgVectorStore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

import devPilot.backend.services.ai.embedding.EmbeddingRouter;

/**
 * The pgvector store, wired to {@link EmbeddingRouter} so the indexing model can be switched in
 * the app. DevPilot creates the table itself (DatabaseSetup).
 */
@Configuration
public class VectorStoreConfig {

    @Bean
    PgVectorStore vectorStore(JdbcTemplate jdbc, EmbeddingRouter router,
            @Value("${spring.ai.vectorstore.pgvector.dimensions:768}") int dimensions) {
        return PgVectorStore.builder(jdbc, router.model())
                .dimensions(dimensions)
                .distanceType(PgVectorStore.PgDistanceType.COSINE_DISTANCE)
                .indexType(PgVectorStore.PgIndexType.HNSW)
                .initializeSchema(false)
                .vectorTableValidationsEnabled(false)
                .build();
    }
}
