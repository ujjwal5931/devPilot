"use client";

import { useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Eye, MessageSquareText, Plus, RotateCcw, Search, Trash2 } from "lucide-react";

import { useCodeViewer } from "@/components/code/code-viewer";

import { IndexStatusBadge, languageColor } from "@/components/dashboard/repo-status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useIndexedFiles, useStartIndexing } from "@/hooks/use-repos";
import type { ChatSession, Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

type Tab = "chats" | "files";

const extensionLanguage: Record<string, string> = {
  java: "Java", ts: "TypeScript", tsx: "TypeScript", js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript",
  py: "Python", go: "Go", rs: "Rust", kt: "Kotlin", cpp: "C++", c: "C", html: "HTML", css: "CSS",
};

function FilesPanel({ repo, onAskAboutFile }: { repo: Repository; onAskAboutFile: (path: string) => void }) {
  const filesQuery = useIndexedFiles(repo.id, repo.indexStatus === "READY");
  const { openFile } = useCodeViewer();
  const [query, setQuery] = useState("");

  const files = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = filesQuery.data ?? [];
    return q ? all.filter((f) => f.path.toLowerCase().includes(q)) : all;
  }, [filesQuery.data, query]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative p-2">
        <Search className="pointer-events-none absolute top-1/2 left-4.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Filter ${filesQuery.data?.length ?? ""} files`}
          aria-label="Filter files"
          className="h-8 pl-7 text-sm"
        />
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <ul className="space-y-px px-2 pb-3">
          {filesQuery.isLoading &&
            Array.from({ length: 8 }).map((_, i) => (
              <li key={i}>
                <Skeleton className="my-1 h-6 rounded" />
              </li>
            ))}
          {filesQuery.isError && (
            <li className="px-2 py-1 text-xs text-destructive">{(filesQuery.error as Error).message}</li>
          )}
          {files.map((file) => {
            const slash = file.path.lastIndexOf("/");
            const dir = slash >= 0 ? file.path.slice(0, slash + 1) : "";
            const name = file.path.slice(slash + 1);
            const ext = name.split(".").pop()?.toLowerCase() ?? "";
            return (
              <li key={file.path} className="group/row relative">
                <button
                  type="button"
                  onClick={() => onAskAboutFile(file.path)}
                  title={file.path}
                  aria-label={`Ask about ${file.path}`}
                  className="group/file flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-muted"
                >
                  <span className={cn("size-1.5 shrink-0 rounded-full", languageColor(extensionLanguage[ext] ?? null))} />
                  <span className="flex min-w-0 flex-1 font-mono">
                    {/* Folder part shrinks first, so the file name stays readable */}
                    <span className="min-w-0 truncate text-muted-foreground" dir="rtl">
                      <bdi>{dir}</bdi>
                    </span>
                    <span className="shrink-0">{name}</span>
                  </span>
                  <MessageSquareText className="mr-5 size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover/file:opacity-100" />
                </button>
                <button
                  type="button"
                  aria-label={`View ${file.path}`}
                  title="View the code"
                  onClick={() => openFile({ repo, filePath: file.path })}
                  className="absolute top-1/2 right-1 -translate-y-1/2 rounded p-0.5 text-muted-foreground opacity-0 group-hover/row:opacity-100 hover:bg-background hover:text-foreground focus-visible:opacity-100"
                >
                  <Eye className="size-3.5" />
                </button>
              </li>
            );
          })}
          {filesQuery.isSuccess && files.length === 0 && (
            <li className="px-2 py-2 text-xs text-muted-foreground">No files match.</li>
          )}
        </ul>
      </ScrollArea>
    </div>
  );
}

export function ChatSidebar({
  repo,
  sessions,
  isLoading,
  sessionId,
  onSelectSession,
  onNewChat,
  creating,
  onDeleteSession,
  onAskAboutFile,
}: {
  repo: Repository;
  sessions: ChatSession[];
  isLoading: boolean;
  sessionId: string | null;
  onSelectSession: (id: string) => void;
  onNewChat: () => void;
  creating: boolean;
  onDeleteSession: (id: string) => void;
  onAskAboutFile: (path: string) => void;
}) {
  const ready = repo.indexStatus === "READY";
  const reindex = useStartIndexing();
  const [tab, setTab] = useState<Tab>("chats");

  return (
    <aside className="flex max-h-[45vh] w-full flex-col border-b bg-card/50 backdrop-blur md:max-h-none md:w-72 md:border-r md:border-b-0">
      <div className="space-y-3 border-b p-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <IndexStatusBadge status={repo.indexStatus} />
          <Button
            size="xs"
            variant="ghost"
            disabled={reindex.isPending || repo.indexStatus === "INDEXING" || repo.indexStatus === "PAUSED"}
            onClick={() => {
              if (window.confirm(`Re-index ${repo.fullName}? Chat is unavailable until it finishes.`)) {
                reindex.mutate(repo.id);
              }
            }}
          >
            <RotateCcw data-icon="inline-start" />
            Re-index
          </Button>
        </div>
        <Button size="sm" variant="outline" className="w-full" disabled={!ready || creating} onClick={onNewChat}>
          <Plus data-icon="inline-start" />
          New chat
        </Button>
        <div role="tablist" aria-label="Sidebar" className="grid grid-cols-2 gap-1 rounded-md bg-muted p-0.5">
          {(["chats", "files"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              disabled={value === "files" && !ready}
              className={cn(
                "rounded px-2 py-1 text-xs font-medium capitalize transition-colors disabled:opacity-50",
                tab === value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      {tab === "files" && ready ? (
        <FilesPanel repo={repo} onAskAboutFile={onAskAboutFile} />
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          <nav aria-label="Chats" className="space-y-0.5 p-2">
            {!ready && <p className="px-2 py-1 text-xs text-muted-foreground">Chats open when indexing finishes.</p>}
            {isLoading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-11 rounded-md" />)}
            {sessions.map((session) => {
              const active = sessionId === session.id;
              const title = session.title.startsWith("Chat with ") ? "New chat" : session.title;
              return (
                <div
                  key={session.id}
                  className={cn(
                    "group/session relative flex items-center rounded-lg transition-colors hover:bg-muted",
                    active && "bg-primary/10 before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-primary"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSession(session.id)}
                    aria-current={active ? "page" : undefined}
                    className="min-w-0 flex-1 px-2.5 py-2 text-left"
                  >
                    <p className={cn("truncate text-sm", active ? "font-medium" : "text-foreground/90")}>{title}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(session.createdAt), { addSuffix: true })}
                    </p>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="mr-1 opacity-0 group-hover/session:opacity-100 focus-visible:opacity-100"
                    aria-label={`Delete chat: ${title}`}
                    onClick={() => {
                      if (window.confirm("Delete this chat and its messages?")) onDeleteSession(session.id);
                    }}
                  >
                    <Trash2 />
                  </Button>
                </div>
              );
            })}
          </nav>
        </ScrollArea>
      )}
    </aside>
  );
}
