package devPilot.backend.config;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import devPilot.backend.services.indexing.IndexingService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/** Runs database setup, then pauses repositories that were mid-index when the server stopped. */
@Component
@RequiredArgsConstructor
@Slf4j
public class StartupCleanup {

    private final DatabaseSetup databaseSetup;
    private final IndexingService indexingService;

    @EventListener(ApplicationReadyEvent.class)
    @Order(Ordered.HIGHEST_PRECEDENCE)
    public void onReady() {
        databaseSetup.run();
        int paused = indexingService.pauseInterruptedJobs();
        if (paused > 0) {
            log.info("Paused {} indexing job(s) interrupted by the restart; they can be resumed", paused);
        }
    }
}
