package devPilot.backend.services.ai.embedding;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

class EmbeddingPiecesTest {

    @Test
    void vectorsAreReadByIndexEvenWhenOutOfOrder() {
        Map<String, Object> response = Map.of(
                "data", List.of(
                        Map.of("index", 1, "embedding", List.of(0.3, 0.4)),
                        Map.of("index", 0, "embedding", List.of(0.1, 0.2))),
                "usage", Map.of("total_tokens", 42));
        HttpEmbeddingModel.Result result = HttpEmbeddingModel.parse(response, 2);
        assertArrayEquals(new float[] { 0.1f, 0.2f }, result.vectors().get(0));
        assertArrayEquals(new float[] { 0.3f, 0.4f }, result.vectors().get(1));
        assertEquals(42, result.tokens());
    }

    @Test
    void missingVectorsFailClearly() {
        Map<String, Object> response = Map.of("data", List.of(Map.of("index", 0, "embedding", List.of(1.0))));
        assertThrows(IllegalStateException.class, () -> HttpEmbeddingModel.parse(response, 2));
        assertThrows(IllegalStateException.class, () -> HttpEmbeddingModel.parse(Map.of("error", "bad key"), 1));
    }

    @Test
    void providerNamesAndRounding() {
        assertEquals(EmbeddingProvider.VOYAGE, EmbeddingProvider.from(" Voyage "));
        assertEquals(null, EmbeddingProvider.from("groq"));
        assertEquals(3, EmbeddingQuota.ceil(129, 64));
        assertEquals(1, EmbeddingQuota.ceil(1, 64));
    }
}
