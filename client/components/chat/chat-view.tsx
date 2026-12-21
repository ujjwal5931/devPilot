"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Download, LayoutDashboard, Mic } from "lucide-react";

import { ChatComposer } from "@/components/chat/chat-composer";
import { ChatMessages } from "@/components/chat/chat-messages";
import { ChatSidebar } from "@/components/chat/chat-sidebar";
import { IndexingState } from "@/components/chat/indexing-state";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useChatMessages,
  useChatSessions,
  useCreateChatSession,
  useDeleteChatSession,
  useStreamChat,
} from "@/hooks/use-chat";
import { useIndexedFiles, useIndexStatus, useRepository } from "@/hooks/use-repos";
import { downloadChatMarkdown } from "@/lib/export-chat";

export function ChatView({ repoId }: { repoId: string }) {
  const repoQuery = useRepository(repoId);
  const repoStatus = repoQuery.data?.indexStatus;
  const statusQuery = useIndexStatus(repoId, repoStatus === "INDEXING" || repoStatus === "PENDING" || repoStatus === "PAUSED");

  const indexStatus = statusQuery.data?.indexStatus ?? repoStatus;
  const ready = indexStatus === "READY";

  const sessionsQuery = useChatSessions(repoId, ready);
  const createSession = useCreateChatSession(repoId);
  const deleteSession = useDeleteChatSession(repoId);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const creatingRef = useRef(false);

  const sessions = sessionsQuery.data ?? [];
  const selectedExists = sessions.some((s) => s.id === selectedSessionId);
  const sessionId = (selectedExists ? selectedSessionId : null) ?? sessions[0]?.id ?? null;

  const messagesQuery = useChatMessages(sessionId);
  const { send, regenerate, stop, streaming, streamText, suggestions } = useStreamChat(sessionId, repoId);
  const filesQuery = useIndexedFiles(repoId, ready);

  // "Ask about this file": pre-fill the composer and limit search to that file
  const [scopeFile, setScopeFile] = useState<string | null>(null);
  const [draft, setDraft] = useState({ text: "", version: 0 });

  function askAboutFile(path: string) {
    setScopeFile(path);
    setDraft((d) => ({ text: `Explain what ${path.split("/").pop()} does and how the rest of the project uses it.`, version: d.version + 1 }));
  }

  // When indexing finishes, refresh the repository so the chat unlocks
  useEffect(() => {
    if (statusQuery.data?.indexStatus === "READY" && repoStatus !== "READY") {
      void repoQuery.refetch();
    }
  }, [statusQuery.data?.indexStatus, repoStatus, repoQuery]);

  // A ready repository always has at least one chat to type into
  useEffect(() => {
    if (!ready || !sessionsQuery.isSuccess || sessions.length > 0 || creatingRef.current) return;
    creatingRef.current = true;
    createSession.mutate(undefined, {
      onSuccess: (session) => setSelectedSessionId(session.id),
      onSettled: () => {
        creatingRef.current = false;
      },
    });
  }, [ready, sessionsQuery.isSuccess, sessions.length, createSession]);

  function startNewChat() {
    setScopeFile(null);
    // Reuse an empty chat instead of piling up blank ones
    if (sessionId && (messagesQuery.data?.length ?? 0) === 0) return;
    createSession.mutate(undefined, { onSuccess: (session) => setSelectedSessionId(session.id) });
  }

  if (repoQuery.isLoading) {
    return (
      <AppShell title="Loading…">
        <div className="grid flex-1 gap-4 p-4 md:grid-cols-[17rem_1fr]">
          <Skeleton className="min-h-80 rounded-lg" />
          <Skeleton className="min-h-80 rounded-lg" />
        </div>
      </AppShell>
    );
  }

  if (repoQuery.isError || !repoQuery.data) {
    return (
      <AppShell title="Repository not found">
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <p className="text-sm text-muted-foreground">
            {(repoQuery.error as Error)?.message ?? "This repository is not connected to your account."}
          </p>
          <Button render={<Link href="/dashboard" />}>Back to repositories</Button>
        </div>
      </AppShell>
    );
  }

  const repo = repoQuery.data;
  const liveRepo = {
    ...repo,
    indexStatus: indexStatus ?? repo.indexStatus,
    filesProcessed: statusQuery.data?.filesProcessed ?? repo.filesProcessed,
    filesTotal: statusQuery.data?.filesTotal ?? repo.filesTotal,
    chunkCount: statusQuery.data?.chunkCount ?? repo.chunkCount,
    errorMessage: statusQuery.data?.errorMessage ?? repo.errorMessage,
    currentFile: statusQuery.data?.currentFile ?? repo.currentFile,
    secondsLeft: statusQuery.data?.secondsLeft ?? repo.secondsLeft,
  };
  const messages = messagesQuery.data ?? [];

  return (
    <AppShell
      title={repo.fullName}
      description={ready ? `${liveRepo.chunkCount.toLocaleString()} chunks indexed from ${repo.defaultBranch}` : "Not ready for questions yet"}
      actions={
        <>
          {ready && messages.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              aria-label="Export chat as Markdown"
              onClick={() => downloadChatMarkdown(repo, sessions.find((s) => s.id === sessionId), messages)}
            >
              <Download data-icon="inline-start" />
              <span className="hidden sm:inline">Export</span>
            </Button>
          )}
          {ready && (
            <Button variant="ghost" size="sm" aria-label="Insights" render={<Link href={`/repo/${repo.id}`} />}>
              <LayoutDashboard data-icon="inline-start" />
              <span className="hidden lg:inline">Insights</span>
            </Button>
          )}
          {ready && (
            <Button variant="outline" size="sm" aria-label="Interview me" render={<Link href={`/interview/${repo.id}`} />}>
              <Mic data-icon="inline-start" />
              <span className="hidden sm:inline">Interview me</span>
            </Button>
          )}
          <Button variant="ghost" size="sm" aria-label="Back to repositories" render={<Link href="/dashboard" />}>
            <ArrowLeft data-icon="inline-start" />
            <span className="hidden sm:inline">Repositories</span>
          </Button>
        </>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <ChatSidebar
          repo={liveRepo}
          sessions={sessions}
          isLoading={sessionsQuery.isLoading}
          sessionId={sessionId}
          onSelectSession={setSelectedSessionId}
          onNewChat={startNewChat}
          creating={createSession.isPending}
          onDeleteSession={(id) => deleteSession.mutate(id)}
          onAskAboutFile={askAboutFile}
        />

        <section className="flex min-h-[70vh] min-w-0 flex-1 flex-col">
          {!ready ? (
            <IndexingState repo={liveRepo} status={statusQuery.data} />
          ) : (
            <>
              <ChatMessages
                repo={repo}
                messages={messages}
                streamText={streamText}
                streaming={streaming}
                isLoading={messagesQuery.isLoading}
                onAsk={(question) => void send(question)}
                onRegenerate={() => void regenerate()}
                suggestions={suggestions}
                files={filesQuery.data ?? []}
              />
              <ChatComposer
                key={draft.version}
                initialValue={draft.text}
                disabled={!sessionId}
                streaming={streaming}
                scopeFile={scopeFile}
                onClearScope={() => setScopeFile(null)}
                onSend={(content, filePath) => send(content, { filePath })}
                onStop={stop}
              />
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
