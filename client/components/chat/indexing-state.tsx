"use client";

import { AlertCircle, RotateCcw } from "lucide-react";

import { IndexingControls } from "@/components/dashboard/indexing-controls";
import { Button } from "@/components/ui/button";
import { useStartIndexing } from "@/hooks/use-repos";
import type { IndexStatusResponse, Repository } from "@/lib/api";

/** Shown in place of the chat until the repository is ready. */
export function IndexingState({ repo, status }: { repo: Repository; status?: IndexStatusResponse }) {
  const indexMutation = useStartIndexing();
  const live = {
    ...repo,
    indexStatus: status?.indexStatus ?? repo.indexStatus,
    filesProcessed: status?.filesProcessed ?? repo.filesProcessed,
    filesTotal: status?.filesTotal ?? repo.filesTotal,
    chunkCount: status?.chunkCount ?? repo.chunkCount,
    errorMessage: status?.errorMessage ?? repo.errorMessage,
    currentFile: status?.currentFile ?? repo.currentFile,
    secondsLeft: status?.secondsLeft ?? repo.secondsLeft,
  };

  let title: string;
  let body: string;
  if (live.indexStatus === "INDEXING") {
    title = `Indexing ${repo.name}`;
    body = "DevPilot is reading the code and storing it for search. Chat opens here when it finishes.";
  } else if (live.indexStatus === "PAUSED") {
    title = "Indexing is paused";
    body = live.errorMessage ?? "Progress is saved. Resume to continue from where it stopped.";
  } else if (live.indexStatus === "FAILED") {
    title = "Indexing stopped";
    body = live.errorMessage || "Something went wrong while indexing this repository.";
  } else {
    title = `${repo.name} is not indexed yet`;
    body =
      live.errorMessage ??
      "Indexing reads the code so DevPilot can answer questions about it. Small repositories take under a minute.";
  }

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-lg space-y-5 rounded-lg border bg-card p-6">
        <div className="space-y-1.5">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            {live.indexStatus === "FAILED" && <AlertCircle className="size-5 text-destructive" />}
            {title}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
        </div>

        {(live.indexStatus === "INDEXING" || live.indexStatus === "PAUSED") && <IndexingControls repo={live} />}

        {(live.indexStatus === "FAILED" || live.indexStatus === "PENDING") && (
          <Button onClick={() => indexMutation.mutate(repo.id)} disabled={indexMutation.isPending}>
            {live.indexStatus === "FAILED" && <RotateCcw data-icon="inline-start" />}
            {live.indexStatus === "FAILED" ? "Try again" : "Index repository"}
          </Button>
        )}
      </div>
    </div>
  );
}
