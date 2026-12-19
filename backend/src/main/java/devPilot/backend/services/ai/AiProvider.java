package devPilot.backend.services.ai;

import java.util.Locale;

/** The chat AI providers a user can pick. All are reached through their OpenAI-compatible API. */
public enum AiProvider {
    GROQ("groq", "Groq"),
    GEMINI("gemini", "Gemini"),
    OPENROUTER("openrouter", "OpenRouter");

    private final String id;
    private final String displayName;

    AiProvider(String id, String displayName) {
        this.id = id;
        this.displayName = displayName;
    }

    public String id() {
        return id;
    }

    public String displayName() {
        return displayName;
    }

    /** "groq" / "GEMINI" → provider; anything else → null. */
    public static AiProvider from(String value) {
        if (value == null) {
            return null;
        }
        String clean = value.trim().toLowerCase(Locale.ROOT);
        for (AiProvider provider : values()) {
            if (provider.id.equals(clean)) {
                return provider;
            }
        }
        return null;
    }
}
