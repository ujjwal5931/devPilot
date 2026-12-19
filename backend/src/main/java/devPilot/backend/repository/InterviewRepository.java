package devPilot.backend.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import devPilot.backend.entity.Interview;

public interface InterviewRepository extends JpaRepository<Interview, UUID> {

    List<Interview> findByUserIdAndRepositoryIdOrderByCreatedAtDesc(UUID userId, UUID repositoryId);

    List<Interview> findByUserIdOrderByCreatedAtDesc(UUID userId);

    Optional<Interview> findByIdAndUserId(UUID id, UUID userId);
}
