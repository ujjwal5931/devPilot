"use client";

import { useState } from "react";
import { BookOpenText, Check, Copy, Download, FileText, Network, RotateCcw, Sparkles, Webhook } from "lucide-react";

import { ChatMarkdown } from "@/components/chat/chat-markdown";
import { UsageMeter } from "@/components/ai/usage-meter";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { formatPercent, useAiUsage } from "@/hooks/use-ai";
import { useGenerateDocs } from "@/hooks/use-insights";
import type { DocsKind, DocsResult, Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

const KINDS: { id: DocsKind; title: string; text: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "readme", title: "README", text: "Overview, features, setup and usage, ready for GitHub.", icon: BookOpenText },
  { id: "architecture", title: "Architecture", text: "Modules, request flow and a Mermaid diagram.", icon: Network },
  { id: "api", title: "API reference", text: "Every endpoint with request and response examples.", icon: Webhook },
  { id: "resume", title: "Resume points", text: "Bullet points and interview answers about this project.", icon: FileText },
];

const FILE_NAMES: Record<DocsKind, string> = {
  readme: "README.md",
  architecture: "ARCHITECTURE.md",
  api: "API.md",
  resume: "resume-points.md",
};

export function DocsWriter({ repo }: { repo: Repository }) {
  const [kind, setKind] = useState<DocsKind>("readme");
  const [results, setResults] = useState<Partial<Record<DocsKind, DocsResult>>>({});
  const [copied, setCopied] = useState(false);
  const generate = useGenerateDocs(repo.id);
  const usage = useAiUsage();
  const active = usage.data?.providers.find((p) => p.active);
  const result = results[kind];
  const running = generate.isPending && generate.variables === kind;

  function run() {
    generate.mutate(kind, {
      onSuccess: (doc) => setResults((r) => ({ ...r, [doc.kind]: doc })),
    });
  }

  async function copy() {
    if (!result) return;
    await navigator.clipboard.writeText(result.markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function download() {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([result.markdown], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: FILE_NAMES[kind] });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="grid gap-4 p-4 md:p-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside className="space-y-3">
        <div role="radiogroup" aria-label="Document type" className="grid gap-2">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={kind === k.id}
              onClick={() => setKind(k.id)}
              className={cn(
                "flex items-start gap-3 rounded-lg border bg-card p-3 text-left transition-colors",
                kind === k.id ? "border-primary/60 glow-signal" : "hover:border-primary/30 hover:bg-accent/50",
              )}
            >
              <k.icon className={cn("mt-0.5 size-4 shrink-0", kind === k.id ? "text-primary" : "text-muted-foreground")} />
              <span>
                <span className="flex items-center gap-2 text-sm font-medium">
                  {k.title}
                  {results[k.id] && <Check className="size-3.5 text-success" aria-label="written" />}
                </span>
                <span className="text-xs text-muted-foreground">{k.text}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="rounded-lg border bg-card p-3">
          <Button className="w-full" onClick={run} disabled={generate.isPending}>
            {running ? <Spinner data-icon="inline-start" /> : result ? <RotateCcw data-icon="inline-start" /> : <Sparkles data-icon="inline-start" />}
            {running ? "Writing…" : result ? "Write again" : `Write ${KINDS.find((k) => k.id === kind)?.title}`}
          </Button>
          {active && (
            <div className="mt-3 space-y-1.5">
              <UsageMeter percent={active.percentUsed} extra={active.percentPerQuestion / 2} limited={active.rateLimited} />
              <p className="text-[11px] text-muted-foreground">
                Uses {active.name}: ≈{formatPercent(active.percentPerQuestion / 2)} of today&apos;s quota ({formatPercent(active.percentUsed)} used so far).
              </p>
            </div>
          )}
        </div>
      </aside>

      <section className="min-h-[24rem] rounded-lg border bg-card" aria-live="polite">
        {result ? (
          <>
            <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-mono text-sm">{FILE_NAMES[kind]}</p>
                <p className="text-[11px] text-muted-foreground">Written by {result.provider} from the indexed code. Check it before you publish.</p>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={copy}>
                  {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
                  {copied ? "Copied" : "Copy"}
                </Button>
                <Button size="sm" variant="outline" onClick={download}>
                  <Download data-icon="inline-start" />
                  Download
                </Button>
              </div>
            </header>
            <div className="max-h-[70vh] overflow-y-auto px-5 py-4">
              <ChatMarkdown content={result.markdown} />
            </div>
          </>
        ) : (
          <div className="flex h-full min-h-[24rem] flex-col items-center justify-center gap-2 p-8 text-center">
            {running ? (
              <>
                <Spinner className="size-5 text-primary" />
                <p className="text-sm font-medium">Reading {repo.name} and writing…</p>
                <p className="text-xs text-muted-foreground">This takes about 10–30 seconds.</p>
              </>
            ) : generate.isError && generate.variables === kind ? (
              <>
                <p className="text-sm font-medium">Couldn&apos;t write this document</p>
                <p className="max-w-sm text-xs text-muted-foreground">{generate.error.message}</p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium">Pick a document and press Write</p>
                <p className="max-w-sm text-xs text-muted-foreground">
                  DevPilot reads the indexed files of {repo.fullName} and drafts it for you. Nothing is pushed to GitHub.
                </p>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
