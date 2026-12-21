"use client";

import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ExternalLink, GitBranch, LayoutDashboard, Lock, MessageSquare, Mic } from "lucide-react";

import { IndexButton } from "@/components/dashboard/index-button";
import { IndexErrorAlert } from "@/components/dashboard/index-error-alert";
import { IndexingControls } from "@/components/dashboard/indexing-controls";
import { IndexStatusBadge, languageColor } from "@/components/dashboard/repo-status";
import { spotlightMove } from "@/components/layout/fx";
import { Button } from "@/components/ui/button";
import type { Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

function formatRelative(iso: string | null) {
  if (!iso) return null;
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} d ago`;
}

/** One repository as a row in the repositories list. */
export function RepoCard({ repo, index = 0 }: { repo: Repository; index?: number }) {
  const router = useRouter();
  const isIndexing = repo.indexStatus === "INDEXING";
  const isPaused = repo.indexStatus === "PAUSED";
  const isFailed = repo.indexStatus === "FAILED";
  const isReady = repo.indexStatus === "READY";
  const indexedAgo = formatRelative(repo.indexedAt);
  const href = isReady ? `/repo/${repo.id}` : `/chat/${repo.id}`;

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index, 10) * 0.03 }}
      onPointerMove={spotlightMove}
      className="spotlight group relative grid gap-3 overflow-hidden rounded-2xl border bg-card py-4 pr-4 pl-5 transition-[border-color,box-shadow] hover:shadow-[0_18px_50px_-30px_var(--primary)] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6 sm:pr-5 sm:pl-6"
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-3 left-0 w-[3px] rounded-r-full",
          isReady && "bg-primary",
          (isIndexing || isPaused) && "bg-warning",
          isFailed && "bg-destructive",
          repo.indexStatus === "PENDING" && "bg-border"
        )}
      />
      <div className="min-w-0 space-y-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <a
            href={href}
            onClick={(e) => {
              e.preventDefault();
              router.push(href);
            }}
            className="min-w-0 truncate text-[15px] font-medium transition-colors hover:text-primary"
          >
            <span className="text-muted-foreground">{repo.owner}/</span>
            {repo.name}
          </a>
          {repo.isPrivate && (
            <span className="inline-flex items-center gap-1 rounded border px-1.5 py-px text-[11px] text-muted-foreground">
              <Lock className="size-3" />
              Private
            </span>
          )}
          <IndexStatusBadge status={isIndexing ? "INDEXING" : repo.indexStatus} />
        </div>

        {repo.description && (
          <p className="line-clamp-1 text-sm text-muted-foreground">{repo.description}</p>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {repo.language && (
            <span className="inline-flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", languageColor(repo.language))} />
              {repo.language}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <GitBranch className="size-3" />
            {repo.defaultBranch}
          </span>
          {isReady && (
            <span>
              {repo.filesProcessed.toLocaleString()} files · {repo.chunkCount.toLocaleString()} chunks
            </span>
          )}
          {isReady && indexedAgo && <span>Indexed {indexedAgo}</span>}
        </div>

        {(isIndexing || isPaused) && (
          <IndexingControls
            repo={{ ...repo, indexStatus: isIndexing ? "INDEXING" : repo.indexStatus }}
            className="max-w-xl pt-1"
            compact
          />
        )}

        {(isFailed || (repo.indexStatus === "PENDING" && repo.errorMessage)) && repo.errorMessage && (
          <div className="max-w-xl pt-1">
            <IndexErrorAlert message={repo.errorMessage} />
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 sm:justify-end">
        {repo.htmlUrl && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Open ${repo.fullName} on GitHub`}
            render={<a href={repo.htmlUrl} target="_blank" rel="noreferrer" />}
          >
            <ExternalLink />
          </Button>
        )}

        {isReady && (
          <>
            <IndexButton repo={repo} label="Re-index" variant="ghost" icon />
            <Button size="sm" variant="outline" onClick={() => router.push(`/repo/${repo.id}`)}>
              <LayoutDashboard data-icon="inline-start" />
              Insights
            </Button>
            <Button size="sm" variant="outline" onClick={() => router.push(`/interview/${repo.id}`)}>
              <Mic data-icon="inline-start" />
              Interview
            </Button>
            <Button size="sm" onClick={() => router.push(`/chat/${repo.id}`)}>
              <MessageSquare data-icon="inline-start" />
              Chat
            </Button>
          </>
        )}


        {!isReady && !isIndexing && !isPaused && (
          <IndexButton repo={repo} label={isFailed ? "Retry" : "Index repository"} variant={isFailed ? "outline" : "default"} icon={isFailed} />
        )}
      </div>
    </motion.li>
  );
}
