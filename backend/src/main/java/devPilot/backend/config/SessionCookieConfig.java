package devPilot.backend.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.session.web.http.CookieSerializer;
import org.springframework.session.web.http.DefaultCookieSerializer;

/**
 * The login cookie (DEVPILOT_SESSION).
 *
 * The session id is stored in the cookie as plain text, not Base64. With Base64, an old cookie
 * left over from before sessions were saved in the database gets "decoded" into random bytes
 * (some of them 0x00), and Postgres rejects the lookup with a 500 error. With plain text an old
 * cookie simply matches no session, so the user is asked to sign in again.
 */
@Configuration
public class SessionCookieConfig {

    @Bean
    public CookieSerializer cookieSerializer() {
        DefaultCookieSerializer serializer = new DefaultCookieSerializer();
        serializer.setCookieName("DEVPILOT_SESSION");
        serializer.setCookiePath("/");
        serializer.setUseHttpOnlyCookie(true);
        serializer.setSameSite("Lax");
        serializer.setUseBase64Encoding(false);
        // 7 days, the same as the session timeout
        serializer.setCookieMaxAge(7 * 24 * 60 * 60);
        return serializer;
    }
}
