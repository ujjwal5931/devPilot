"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BarChart3, BookOpenText, ExternalLink, GitBranch, History, MessageSquare, Mic, Waypoints } from "lucide-react";

import { IndexButton } from "@/components/dashboard/index-button";
import { IndexingControls } from "@/components/dashboard/indexing-controls";
import { AppShell } from "@/components/layout/app-shell";
import { CodeMap } from "@/components/workspace/code-map";
import { DocsWriter } from "@/components/workspace/docs-writer";
import { InsightsView } from "@/components/workspace/insights-view";
import { InterviewHistory } from "@/components/workspace/interview-history";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRepository } from "@/hooks/use-repos";

const TABS = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "map", label: "Code map", icon: Waypoints },
  { id: "docs", label: "Docs writer", icon: BookOpenText },
  { id: "interviews", label: "Interview history", icon: History },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function RepoWorkspace({ repoId }: { repoId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = (TABS.some((t) => t.id === params.get("tab")) ? params.get("tab") : "overview") as TabId;
  const { data: repo, isLoading, isError, error } = useRepository(repoId);
  const ready = repo?.indexStatus === "READY";

  return (
    <AppShell
      title={repo?.fullName ?? "Repository"}
      description={repo?.description ?? "Insights, code map, docs and interview practice"}
      actions={
        ready && (
          <>
            <Button variant="ghost" size="sm" render={<Link href={`/interview/${repoId}`} />}>
              <Mic data-icon="inline-start" />
              <span className="hidden sm:inline">Interview me</span>
            </Button>
            <Button size="sm" render={<Link href={`/chat/${repoId}`} />}>
              <MessageSquare data-icon="inline-start" />
              Chat
            </Button>
          </>
        )
      }
    >
      {isLoading && (
        <div className="space-y-4 p-6">
          <Skeleton className="h-10 w-80" />
          <Skeleton className="h-64 rounded-lg" />
        </div>
      )}
      {isError && <p className="p-6 text-sm text-muted-foreground">{(error as Error).message}</p>}

      {repo && (
        <>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b px-4 py-2.5 text-xs text-muted-foreground md:px-6">
            <span className="flex items-center gap-1"><GitBranch className="size-3" />{repo.defaultBranch}</span>
            {ready && <span className="font-mono tabular-nums">{repo.filesProcessed.toLocaleString()} files · {repo.chunkCount.toLocaleString()} chunks</span>}
            {repo.htmlUrl && (
              <a href={repo.htmlUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-foreground">
                <ExternalLink className="size-3" /> GitHub
              </a>
            )}
          </div>

          {!ready ? (
            <div className="mx-auto w-full max-w-lg space-y-4 p-8">
              <p className="text-sm font-medium">Index {repo.name} to unlock insights, the code map and the docs writer.</p>
              {repo.indexStatus === "INDEXING" || repo.indexStatus === "PAUSED" ? (
                <IndexingControls repo={repo} />
              ) : (
                <IndexButton repo={repo} label="Index repository" />
              )}
            </div>
          ) : (
            <Tabs
              value={tab}
              onValueChange={(value) => router.replace(value === "overview" ? pathname : `${pathname}?tab=${value}`)}
              className="flex-1 gap-0"
            >
              <div className="border-b px-4 md:px-6">
                <TabsList variant="line" className="h-11">
                  {TABS.map((t) => (
                    <TabsTrigger key={t.id} value={t.id} className="gap-1.5">
                      <t.icon className="size-3.5" />
                      {t.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>
              <TabsContent value="overview"><InsightsView repo={repo} /></TabsContent>
              <TabsContent value="map"><CodeMap repo={repo} /></TabsContent>
              <TabsContent value="docs"><DocsWriter repo={repo} /></TabsContent>
              <TabsContent value="interviews"><InterviewHistory repo={repo} /></TabsContent>
            </Tabs>
          )}
        </>
      )}
    </AppShell>
  );
}
