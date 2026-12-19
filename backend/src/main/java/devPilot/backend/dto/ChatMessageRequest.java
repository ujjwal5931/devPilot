package devPilot.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChatMessageRequest(
        @NotBlank @Size(max = 4000, message = "must be at most 4000 characters") String content,
        /** Optional: only search this file (used by "Explain this file"). */
        @Size(max = 500) String filePath) {
}
