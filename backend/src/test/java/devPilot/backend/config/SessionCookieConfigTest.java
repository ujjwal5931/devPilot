package devPilot.backend.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import jakarta.servlet.http.Cookie;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.session.web.http.CookieSerializer;

class SessionCookieConfigTest {

    @Test
    void oldCookieIsReadAsPlainTextWithoutZeroBytes() {
        CookieSerializer serializer = new SessionCookieConfig().cookieSerializer();

        // A session id like the ones Tomcat gave out before sessions were stored in the database
        String oldValue = "3F2A9C1B7D4E8F60A1B2C3D4E5F60718";
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setCookies(new Cookie("DEVPILOT_SESSION", oldValue));

        List<String> values = serializer.readCookieValues(request);

        assertEquals(List.of(oldValue), values);
        assertFalse(values.get(0).contains("\u0000"));
    }
}
