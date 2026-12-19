package devPilot.backend.security;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;

import devPilot.backend.entity.User;

/** Logins are stored in the database, so everything in the session must serialize. */
class SessionSerializationTest {

    @Test
    void loginSurvivesSerialization() throws Exception {
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setGithubUsername("ujjwal5931");
        AppUserPrincipal principal = new AppUserPrincipal(user,
                Map.of("id", 42, "login", "ujjwal5931", "avatar_url", "https://x", "plan", Map.of("name", "free")));
        OAuth2AuthenticationToken token = new OAuth2AuthenticationToken(principal, principal.getAuthorities(), "github");
        SecurityContextImpl context = new SecurityContextImpl(token);

        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ObjectOutputStream out = new ObjectOutputStream(bytes)) {
            out.writeObject(context);
        }
        SecurityContextImpl restored;
        try (ObjectInputStream in = new ObjectInputStream(new ByteArrayInputStream(bytes.toByteArray()))) {
            restored = (SecurityContextImpl) in.readObject();
        }
        AppUserPrincipal back = (AppUserPrincipal) restored.getAuthentication().getPrincipal();
        assertEquals(user.getId(), back.getId());
        assertEquals("ujjwal5931", back.getGithubUsername());
    }
}
