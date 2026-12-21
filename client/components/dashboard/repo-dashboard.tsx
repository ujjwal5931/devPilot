"use client";

import { useMemo, useState } from "react";
import { AnimatePresence } from "motion/react";
import { Activity, FolderGit2, Layers, MessageSquare, RefreshCw } from "lucide-react";

import { DashboardHeader, type FilterStatus } from "@/components/dashboard/dashboard-header";
import { RepoCard } from "@/components/dashboard/repo-card";
import { PageIntro, StatTile } from "@/components/layout/fx";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/hooks/use-auth";
import { useRefreshRepos, useRepos } from "@/hooks/use-repos";

export function RepoDashboard() {
  const reposQuery = useRepos();
  const { data: user } = useCurrentUser();
  const refresh = useRefreshRepos();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<FilterStatus>("ALL");

  const repos = useMemo(() => reposQuery.data ?? [], [reposQuery.data]);

  const counts = useMemo(() => {
    const result: Record<FilterStatus, number> = { ALL: repos.length, READY: 0, INDEXING: 0, PAUSED: 0, PENDING: 0, FAILED: 0 };
    for (const repo of repos) result[repo.indexStatus] += 1;
    return result;
  }, [repos]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = repos.filter((repo) => {
      if (status !== "ALL" && repo.indexStatus !== status) return false;
      if (!q) return true;
      return (
        repo.fullName.toLowerCase().includes(q) ||
        (repo.description ?? "").toLowerCase().includes(q) ||
        (repo.language ?? "").toLowerCase().includes(q)
      );
    });
    // Running jobs first, then ready repos, then the rest; alphabetical inside each group
    const rank = { INDEXING: 0, PAUSED: 1, READY: 2, FAILED: 3, PENDING: 4 } as const;
    return [...list].sort(
      (a, b) => rank[a.indexStatus] - rank[b.indexStatus] || a.fullName.localeCompare(b.fullName)
    );
  }, [repos, search, status]);

  const isSyncing = refresh.isPending;
  const chunksIndexed = useMemo(
    () => repos.reduce((sum, r) => sum + (r.indexStatus === "READY" ? r.chunkCount : 0), 0),
    [repos]
  );
  const firstName = user?.displayName?.split(" ")[0];

  return (
    <div className="flex min-h-full flex-col">
      <DashboardHeader
        search={search}
        onSearchChange={setSearch}
        status={status}
        onStatusChange={setStatus}
        counts={counts}
        onSync={() => refresh.mutate()}
        isSyncing={isSyncing}
      />

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 md:p-6">
        <PageIntro
          className="pt-4 pb-2 md:pt-8"
          eyebrow={user ? `Workspace · @${user.githubUsername}` : "Workspace"}
          title={firstName ? `Hi ${firstName}.` : "Your repositories."}
          accent="Pick one and ask away."
          description="Index a repository once, then chat with it, explore its code map, or let DevPilot interview you about it."
        />

        {reposQuery.isSuccess && repos.length > 0 && (
          <dl className="grid grid-cols-2 gap-3 pb-2 lg:grid-cols-4">
            <StatTile icon={FolderGit2} label="Repositories" value={counts.ALL} tone="muted" />
            <StatTile icon={MessageSquare} label="Ready to chat" value={counts.READY} delay={0.05} />
            <StatTile icon={Activity} label="In progress" value={counts.INDEXING + counts.PAUSED} tone="warning" delay={0.1} />
            <StatTile icon={Layers} label="Chunks indexed" value={chunksIndexed} tone="violet" delay={0.15} />
          </dl>
        )}
        {counts.READY === 0 && reposQuery.isSuccess && repos.length > 0 && (
          <p className="rounded-2xl border border-primary/25 bg-accent-soft px-4 py-3 text-sm">
            Index a repository to start asking questions about it. Indexing runs on your machine, so
            there is no daily limit; you can pause or cancel it at any time.
          </p>
        )}

        {reposQuery.isLoading && (
          <div className="overflow-hidden rounded-2xl border bg-card">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="space-y-2 border-b px-5 py-4 last:border-b-0">
                <Skeleton className="h-4 w-64" />
                <Skeleton className="h-3 w-40" />
              </div>
            ))}
          </div>
        )}

        {reposQuery.isError && repos.length > 0 && (
          <div role="status" className="flex items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-2.5 text-sm">
            <span className="text-muted-foreground">
              Couldn&apos;t refresh the list: {(reposQuery.error as Error).message}
            </span>
            <Button size="xs" variant="outline" onClick={() => void reposQuery.refetch()}>
              Retry
            </Button>
          </div>
        )}

        {reposQuery.isError && repos.length === 0 && (
          <div className="flex flex-col items-start gap-3 rounded-2xl border bg-card p-6">
            <p className="font-medium">Repositories could not be loaded</p>
            <p className="text-sm text-muted-foreground">{(reposQuery.error as Error).message}</p>
            <Button size="sm" onClick={() => void reposQuery.refetch()}>
              Try again
            </Button>
          </div>
        )}

        {reposQuery.isSuccess && repos.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border bg-card px-6 py-14 text-center">
            <FolderGit2 className="size-6 text-muted-foreground" />
            <p className="font-medium">No repositories found on your GitHub account</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Create or star a repository on GitHub, then sync again.
            </p>
            <Button size="sm" onClick={() => refresh.mutate()} disabled={isSyncing}>
              <RefreshCw data-icon="inline-start" />
              Sync from GitHub
            </Button>
          </div>
        )}

        {reposQuery.isSuccess && repos.length > 0 && filtered.length === 0 && (
          <div className="rounded-2xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
            No repositories match these filters.{" "}
            <button
              type="button"
              className="font-medium text-primary hover:underline"
              onClick={() => {
                setSearch("");
                setStatus("ALL");
              }}
            >
              Clear filters
            </button>
          </div>
        )}

        {filtered.length > 0 && (
          <ul className="grid gap-3">
            <AnimatePresence initial={true} mode="popLayout">
              {filtered.map((repo, index) => (
                <RepoCard key={repo.id} repo={repo} index={index} />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </div>
  );
}
