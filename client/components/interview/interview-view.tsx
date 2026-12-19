"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MessageSquare } from "lucide-react";

import { InterviewReport } from "@/components/interview/interview-report";
import { InterviewSession } from "@/components/interview/interview-session";
import { InterviewSetup } from "@/components/interview/interview-setup";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useInterview } from "@/hooks/use-interview";
import { useRepository } from "@/hooks/use-repos";

export function InterviewView({ repoId }: { repoId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const interviewId = params.get("id");
  const view = params.get("view");

  const repoQuery = useRepository(repoId);
  const interviewQuery = useInterview(interviewId);

  function go(id: string | null, nextView?: "report") {
    const search = new URLSearchParams();
    if (id) search.set("id", id);
    if (nextView) search.set("view", nextView);
    const query = search.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }

  const repo = repoQuery.data;
  const interview = interviewQuery.data;

  return (
    <AppShell
      title={repo ? `Interview · ${repo.fullName}` : "Interview"}
      description="Practise explaining your project like in a real interview"
      actions={
        <Button variant="ghost" size="sm" render={<Link href={`/chat/${repoId}`} />}>
          <MessageSquare data-icon="inline-start" />
          Chat
        </Button>
      }
    >
      {(repoQuery.isLoading || (interviewId && interviewQuery.isLoading)) && (
        <div className="mx-auto w-full max-w-3xl space-y-4 p-8">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-40 rounded-xl" />
        </div>
      )}

      {repoQuery.isError && (
        <p className="p-8 text-sm text-muted-foreground">{(repoQuery.error as Error).message}</p>
      )}

      {repo && repo.indexStatus !== "READY" && (
        <div className="mx-auto max-w-md space-y-3 p-8 text-center">
          <p className="font-medium">Index {repo.name} first</p>
          <p className="text-sm text-muted-foreground">
            The interviewer reads your indexed code to ask questions about it.
          </p>
          <Button render={<Link href={`/chat/${repo.id}`} />}>Go to indexing</Button>
        </div>
      )}

      {repo && repo.indexStatus === "READY" && !interviewId && (
        <InterviewSetup repo={repo} onOpen={(id) => go(id)} />
      )}

      {repo && interview && interview.status === "ACTIVE" && view !== "report" && (
        <InterviewSession repo={repo} interview={interview} onShowReport={() => go(interview.id, "report")} />
      )}

      {repo && interview && interview.status === "COMPLETED" && view !== "report" && (
        // Just finished: show the last answer's feedback first, then the report
        <InterviewSession repo={repo} interview={interview} onShowReport={() => go(interview.id, "report")} />
      )}

      {repo && interview && interview.status === "COMPLETED" && view === "report" && (
        <InterviewReport repo={repo} interview={interview} onPracticeAgain={() => go(null)} />
      )}

      {interviewId && interviewQuery.isError && (
        <div className="mx-auto max-w-md space-y-3 p-8 text-center">
          <p className="text-sm text-muted-foreground">{(interviewQuery.error as Error).message}</p>
          <Button onClick={() => go(null)}>Back to interview setup</Button>
        </div>
      )}
    </AppShell>
  );
}
