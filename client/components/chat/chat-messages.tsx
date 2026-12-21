"use client";

import { ArrowUpRight, Check, Copy, CornerDownRight, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";

import { ChatMarkdown } from "@/components/chat/chat-markdown";
import { CitationChips } from "@/components/chat/citation-chips";
import { DevPilotIcon } from "@/components/icons/devpilot-icon";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { languageColor } from "@/components/dashboard/repo-status";
import type { ChatMessage, IndexedFile, Repository } from "@/lib/api";

const SUGGESTIONS = [
  "Give me a tour of this codebase: main folders and what each one does.",
  "How does a request flow from the API to the database?",
  "Where is authentication handled?",
  "What are the main data models and how are they related?",
];

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="ghost"
      size="xs"
      className="text-muted-foreground"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}

function AssistantMessage({
  repo,
  content,
  citations,
  streaming,
  onRegenerate,
}: {
  repo: Repository;
  content: string;
  citations: ChatMessage["citations"];
  streaming?: boolean;
  onRegenerate?: () => void;
}) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex gap-3"
    >
      <DevPilotIcon className="mt-0.5 size-7 shrink-0 rounded-md" aria-hidden />
      <div className="min-w-0 flex-1 space-y-2">
        {content ? (
          <ChatMarkdown content={content} isStreaming={streaming} />
        ) : (
          <p className="flex items-center gap-2 pt-1 text-sm text-muted-foreground">
            <span className="size-1.5 animate-pulse rounded-full bg-primary" />
            Searching the code…
          </p>
        )}
        {!streaming && citations.length > 0 && <CitationChips repo={repo} citations={citations} />}
        {!streaming && content && (
          <div className="-ml-2 flex items-center gap-0.5">
            <CopyButton text={content} />
            {onRegenerate && (
              <Button variant="ghost" size="xs" className="text-muted-foreground" onClick={onRegenerate}>
                <RefreshCw data-icon="inline-start" />
                Regenerate
              </Button>
            )}
          </div>
        )}
      </div>
    </motion.article>
  );
}

const extensionLanguage: Record<string, string> = {
  java: "Java", ts: "TypeScript", tsx: "TypeScript", js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript",
  py: "Python", go: "Go", rs: "Rust", kt: "Kotlin", cpp: "C++", c: "C", html: "HTML", css: "CSS", scss: "CSS",
  md: "Markdown", json: "JSON", yml: "YAML", yaml: "YAML", xml: "XML", sql: "SQL", properties: "Config",
};

/** Share of indexed files per language, biggest first. */
function LanguageBreakdown({ files }: { files: IndexedFile[] }) {
  const parts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of files) {
      const ext = f.path.split(".").pop()?.toLowerCase() ?? "";
      const lang = extensionLanguage[ext] ?? "Other";
      counts.set(lang, (counts.get(lang) ?? 0) + 1);
    }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 5);
    const rest = sorted.slice(5).reduce((sum, [, n]) => sum + n, 0);
    if (rest > 0) {
      const other = top.find(([language]) => language === "Other");
      if (other) other[1] += rest;
      else top.push(["Other", rest]);
    }
    return top.map(([language, count]) => ({ language, count, share: count / files.length }));
  }, [files]);

  if (files.length === 0) return null;
  const chunks = files.reduce((sum, f) => sum + f.chunks, 0);

  return (
    <div className="space-y-2 rounded-2xl border bg-card p-4">
      <p className="text-sm">
        <span className="font-medium">{files.length.toLocaleString()} files</span>
        <span className="text-muted-foreground"> indexed as {chunks.toLocaleString()} searchable chunks</span>
      </p>
      <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
        {parts.map((p) => (
          <span key={p.language} className={languageColor(p.language)} style={{ width: `${p.share * 100}%` }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {parts.map((p) => (
          <li key={p.language} className="inline-flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${languageColor(p.language)}`} />
            <span className="text-foreground">{p.language}</span>
            {Math.round(p.share * 100)}%
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ChatMessages({
  repo,
  messages,
  streamText,
  streaming,
  isLoading,
  onAsk,
  onRegenerate,
  suggestions = [],
  files = [],
}: {
  repo: Repository;
  messages: ChatMessage[];
  streamText?: string;
  streaming?: boolean;
  isLoading?: boolean;
  onAsk: (question: string) => void;
  onRegenerate?: () => void;
  suggestions?: string[];
  files?: IndexedFile[];
}) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: streaming ? "auto" : "smooth", block: "end" });
  }, [messages, streamText, streaming]);

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-8">
        <Skeleton className="ml-auto h-10 w-1/2 rounded-lg" />
        <Skeleton className="h-24 w-4/5 rounded-lg" />
      </div>
    );
  }

  const empty = messages.length === 0 && !streaming;

  return (
    <ScrollArea className="flex-1">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-7 px-4 py-8">
        {empty && (
          <div className="space-y-5 pt-6">
            <div className="space-y-3">
              <p className="font-mono text-[11px] tracking-[0.18em] text-primary uppercase">New chat</p>
              <h2 className="text-[clamp(1.7rem,3vw,2.4rem)] leading-[1.05] font-semibold tracking-[-0.03em]">
                Ask anything about <span className="font-display font-normal text-primary italic">{repo.name}.</span>
              </h2>
              <p className="text-sm text-muted-foreground">
                Answers are based on the indexed code and link to the files they used. To ask about one
                file, open the Files tab.
              </p>
            </div>
            <LanguageBreakdown files={files} />
            <div className="grid gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((question, i) => (
                <motion.button
                  key={question}
                  type="button"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 * i }}
                  onClick={() => onAsk(question)}
                  className="group flex items-start justify-between gap-3 rounded-2xl border bg-card px-4 py-3.5 text-left text-sm transition-[border-color,background-color,transform] hover:-translate-y-0.5 hover:border-primary/40 hover:bg-accent-soft"
                >
                  {question}
                  <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
                </motion.button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) =>
          message.role === "USER" ? (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="flex justify-end"
            >
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm whitespace-pre-wrap text-primary-foreground shadow-[0_10px_30px_-18px_var(--primary)]">
                {message.content}
              </p>
            </motion.div>
          ) : (
            <AssistantMessage
              key={message.id}
              repo={repo}
              content={message.content}
              citations={message.citations ?? []}
              onRegenerate={!streaming && index === messages.length - 1 ? onRegenerate : undefined}
            />
          )
        )}

        {!streaming && suggestions.length > 0 && messages[messages.length - 1]?.role === "ASSISTANT" && (
          <div className="space-y-2 pl-10">
            <p className="text-xs text-muted-foreground">Ask next</p>
            <ul className="flex flex-col items-start gap-1.5">
              {suggestions.map((question) => (
                <li key={question}>
                  <button
                    type="button"
                    onClick={() => onAsk(question)}
                    className="inline-flex items-start gap-2 rounded-full border bg-card px-3.5 py-1.5 text-left text-sm transition-colors hover:border-primary/40 hover:bg-accent-soft"
                  >
                    <CornerDownRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                    {question}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {streaming && <AssistantMessage repo={repo} content={streamText ?? ""} citations={[]} streaming />}

        <div ref={bottomRef} />
      </div>
    </ScrollArea>
  );
}
