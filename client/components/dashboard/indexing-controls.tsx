"use client";

import { Pause, Play, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getRepoProgress, useCancelIndexing, usePauseIndexing, useResumeIndexing } from "@/hooks/use-repos";
import type { IndexStatus } from "@/lib/api";
import { cn } from "@/lib/utils";

type Progressish = {
  id: string;
  fullName: string;
  indexStatus: IndexStatus;
  filesProcessed: number;
  filesTotal: number;
  chunkCount: number;
  currentFile: string | null;
  secondsLeft?: number | null;
};

function formatDuration(seconds: number) {
  if (seconds < 60) return "less than a minute";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `about ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `about ${hours} h ${minutes % 60} min`;
}

export function IndexingControls({
  repo,
  className,
  compact = false,
}: {
  repo: Progressish;
  className?: string;
  compact?: boolean;
}) {
  const pause = usePauseIndexing();
  const resume = useResumeIndexing();
  const cancel = useCancelIndexing();

  const running = repo.indexStatus === "INDEXING";
  const paused = repo.indexStatus === "PAUSED";
  const progress = getRepoProgress(repo);
  const timeLeft = running && repo.secondsLeft != null ? formatDuration(repo.secondsLeft) : null;
  const busy = pause.isPending || resume.isPending || cancel.isPending;

  if (!running && !paused) return null;

  function confirmCancel() {
    if (window.confirm(`Cancel indexing ${repo.fullName}? Chunks stored so far will be deleted.`)) {
      cancel.mutate(repo.id);
    }
  }

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center gap-3">
        <Progress
          value={repo.filesTotal ? Math.max(progress, 2) : 2}
          className={cn("flex-1", paused && "opacity-60")}
          aria-label="Indexing progress"
        />
        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {repo.filesTotal ? `${repo.filesProcessed} / ${repo.filesTotal} files` : "Downloading…"}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
          {paused ? (
            <>Paused. {repo.chunkCount.toLocaleString()} chunks are kept; resume to continue.</>
          ) : repo.currentFile ? (
            <>
              <span className="font-mono">{repo.currentFile}</span>
              {timeLeft && <> · {timeLeft} left</>}
            </>
          ) : (
            <>Reading the repository from GitHub…</>
          )}
        </p>
        <div className="flex items-center gap-1">
          {running ? (
            <Button size={compact ? "xs" : "sm"} variant="outline" onClick={() => pause.mutate(repo.id)} disabled={busy}>
              <Pause data-icon="inline-start" />
              Pause
            </Button>
          ) : (
            <Button size={compact ? "xs" : "sm"} onClick={() => resume.mutate(repo.id)} disabled={busy}>
              <Play data-icon="inline-start" />
              Resume
            </Button>
          )}
          <Button size={compact ? "xs" : "sm"} variant="ghost" onClick={confirmCancel} disabled={busy}>
            <X data-icon="inline-start" />
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
