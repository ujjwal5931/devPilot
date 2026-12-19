package devPilot.backend.security;

import java.io.Serial;
import java.io.Serializable;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.oauth2.core.user.OAuth2User;

import devPilot.backend.entity.User;

/**
 * The signed-in user, kept in the login session.
 *
 * <p>Sessions are saved in the database (Spring Session JDBC), so this object must be
 * serializable and small: it keeps only the user's id and GitHub login, never the entity
 * or the GitHub token. Fresh user details are read from the database when needed.
 */
public class AppUserPrincipal implements OAuth2User, Serializable {

    @Serial
    private static final long serialVersionUID = 1L;

    private final UUID id;
    private final String githubUsername;
    private final HashMap<String, Object> attributes;

    public AppUserPrincipal(User user, Map<String, Object> githubAttributes) {
        this.id = user.getId();
        this.githubUsername = user.getGithubUsername();
        // Only simple values, so the session stays serializable
        this.attributes = new HashMap<>();
        for (String key : new String[] { "id", "login", "name", "avatar_url" }) {
            Object value = githubAttributes == null ? null : githubAttributes.get(key);
            if (value instanceof String || value instanceof Number || value instanceof Boolean) {
                attributes.put(key, value);
            }
        }
    }

    public UUID getId() {
        return id;
    }

    public String getGithubUsername() {
        return githubUsername;
    }

    @Override
    public Map<String, Object> getAttributes() {
        return attributes;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return AuthorityUtils.createAuthorityList("ROLE_USER");
    }

    @Override
    public String getName() {
        return id.toString();
    }
}
