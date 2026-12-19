package devPilot.backend.services.ai.embedding;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.ai.document.Document;
import org.springframework.ai.embedding.Embedding;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.embedding.EmbeddingRequest;
import org.springframework.ai.embedding.EmbeddingResponse;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * Calls an OpenAI-style {@code POST /embeddings} API (OpenRouter, Voyage AI). Small and explicit
 * on purpose: it reads the vectors by their {@code index}, and reports token usage back.
 */
public class HttpEmbeddingModel implements EmbeddingModel {

    private static final ParameterizedTypeReference<Map<String, Object>> MAP = new ParameterizedTypeReference<>() {
    };

    /** Result of one call: the vectors plus what the provider says it used. */
    public record Result(List<float[]> vectors, long tokens) {
    }

    private final RestClient http;
    private final String model;
    /** Voyage wants input_type "document" for stored text and "query" for questions. */
    private final boolean sendInputType;

    public HttpEmbeddingModel(String baseUrl, String apiKey, String model, boolean sendInputType) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(20_000);
        factory.setReadTimeout(120_000);
        this.http = RestClient.builder()
                .baseUrl(baseUrl.replaceAll("/$", ""))
                .requestFactory(factory)
                .defaultHeader("Authorization", "Bearer " + apiKey.trim())
                .defaultHeader("X-Title", "DevPilot")
                .build();
        this.model = model;
        this.sendInputType = sendInputType;
    }

    public String modelName() {
        return model;
    }

    /** Embeds texts in one request. {@code query} = the text is a question, not stored code. */
    public Result embedTexts(List<String> texts, boolean query) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("input", texts);
        if (sendInputType) {
            body.put("input_type", query ? "query" : "document");
        }
        Map<String, Object> response = http.post()
                .uri("/embeddings")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(MAP);
        return parse(response, texts.size());
    }

    static Result parse(Map<String, Object> response, int expected) {
        if (response == null || !(response.get("data") instanceof List<?> data)) {
            throw new IllegalStateException("The embedding API returned no vectors"
                    + (response != null && response.get("error") != null ? ": " + response.get("error") : ""));
        }
        float[][] vectors = new float[expected][];
        int position = 0;
        for (Object item : data) {
            if (!(item instanceof Map<?, ?> entry) || !(entry.get("embedding") instanceof List<?> numbers)) {
                continue;
            }
            int index = entry.get("index") instanceof Number n ? n.intValue() : position;
            if (index < 0 || index >= expected) {
                index = position;
            }
            float[] vector = new float[numbers.size()];
            for (int i = 0; i < vector.length; i++) {
                vector[i] = ((Number) numbers.get(i)).floatValue();
            }
            vectors[index] = vector;
            position++;
        }
        List<float[]> result = new ArrayList<>(expected);
        for (float[] v : vectors) {
            if (v == null) {
                throw new IllegalStateException("The embedding API returned fewer vectors than texts sent");
            }
            result.add(v);
        }
        long tokens = 0;
        if (response.get("usage") instanceof Map<?, ?> usage && usage.get("total_tokens") instanceof Number n) {
            tokens = n.longValue();
        }
        return new Result(result, tokens);
    }

    @Override
    public EmbeddingResponse call(EmbeddingRequest request) {
        Result result = embedTexts(request.getInstructions(), false);
        List<Embedding> embeddings = new ArrayList<>();
        for (int i = 0; i < result.vectors().size(); i++) {
            embeddings.add(new Embedding(result.vectors().get(i), i));
        }
        return new EmbeddingResponse(embeddings);
    }

    @Override
    public float[] embed(Document document) {
        return embedTexts(List.of(document.getText()), false).vectors().get(0);
    }
}
