package devPilot.backend.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import devPilot.backend.entity.InterviewTurn;

public interface InterviewTurnRepository extends JpaRepository<InterviewTurn, UUID> {

    List<InterviewTurn> findByInterviewIdOrderByPositionAsc(UUID interviewId);

    void deleteByInterviewId(UUID interviewId);
}
