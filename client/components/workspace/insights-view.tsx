"use client";

import { FileCode2, FlaskConical, Layers, ScrollText } from "lucide-react";

import { useCodeViewer } from "@/components/code/code-viewer";
import { Skeleton } from "@/components/ui/skeleton";
import { useInsights } from "@/hooks/use-insights";
import type { Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

const LANGUAGE_COLORS = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4", "bg-chart-5", "bg-muted-foreground"];

export function InsightsView({ repo }: { repo: Repository }) {
  const { data, isLoading, isError, error } = useInsights(repo.id);
  const { openFile } = useCodeViewer();

  if (isLoading) {
    return (
      <div className="grid gap-4 p-6 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-20 rounded-lg" />)}
        <Skeleton className="h-64 rounded-lg md:col-span-2" />
        <Skeleton className="h-64 rounded-lg md:col-span-2" />
      </div>
    );
  }
  if (isError || !data) {
    return <p className="p-6 text-sm text-muted-foreground">{(error as Error | null)?.message}</p>;
  }

  const topLanguages = data.languages.slice(0, 5);
  const otherPercent = Math.max(0, 100 - topLanguages.reduce((sum, l) => sum + l.percent, 0));
  const maxFolderLines = Math.max(1, ...data.folders.map((f) => f.lines));

  return (
    <div className="grid gap-4 p-4 md:p-6 lg:grid-cols-12">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:col-span-12 lg:grid-cols-4">
        <Stat icon={FileCode2} label="Files indexed" value={data.files} />
        <Stat icon={ScrollText} label="Lines of code" value={data.lines} />
        <Stat icon={Layers} label="Searchable chunks" value={data.chunks} />
        <Stat icon={FlaskConical} label="Test files" value={data.testFiles} hint={data.files ? `${Math.round((data.testFiles / data.files) * 100)}% of files` : undefined} />
      </dl>

      <section className="rounded-lg border bg-card p-5 lg:col-span-7">
        <h2 className="text-sm font-semibold">Languages</h2>
        <p className="text-xs text-muted-foreground">Share of lines in the indexed files</p>
        <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
          {topLanguages.map((l, i) => (
            <span key={l.name} className={cn("h-full", LANGUAGE_COLORS[i])} style={{ width: `${l.percent}%` }} />
          ))}
          {otherPercent > 0.5 && <span className="h-full bg-muted-foreground/40" style={{ width: `${otherPercent}%` }} />}
        </div>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {data.languages.slice(0, 8).map((l, i) => (
            <li key={l.name} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className={cn("size-2.5 shrink-0 rounded-sm", LANGUAGE_COLORS[Math.min(i, 5)])} />
                <span className="truncate">{l.name}</span>
              </span>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {l.percent}% · {l.files} files
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg border bg-card p-5 lg:col-span-5">
        <h2 className="text-sm font-semibold">Tech stack</h2>
        <p className="text-xs text-muted-foreground">Detected from build and package files</p>
        {data.stack.length ? (
          <ul className="mt-4 flex flex-wrap gap-2">
            {data.stack.map((s) => (
              <li key={s} className="rounded-md border border-primary/30 bg-accent-soft px-2.5 py-1 text-xs font-medium text-foreground">
                {s}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No build files found in the index.</p>
        )}
      </section>

      <section className="rounded-lg border bg-card p-5 lg:col-span-6">
        <h2 className="text-sm font-semibold">Top-level folders</h2>
        <ul className="mt-4 space-y-2.5">
          {data.folders.map((f) => (
            <li key={f.name}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="truncate font-mono text-xs">{f.name === "(root)" ? "/" : `${f.name}/`}</span>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {f.lines.toLocaleString()} lines · {f.files} files
                </span>
              </div>
              <div className="mt-1 h-1 rounded-full bg-muted">
                <div className="h-full rounded-full bg-violet" style={{ width: `${(f.lines / maxFolderLines) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg border bg-card p-5 lg:col-span-6">
        <h2 className="text-sm font-semibold">Largest files</h2>
        <p className="text-xs text-muted-foreground">Open one to read it</p>
        <ul className="mt-3 divide-y">
          {data.largestFiles.map((f) => (
            <li key={f.path}>
              <button
                type="button"
                onClick={() => openFile({ repo, filePath: f.path })}
                className="flex w-full items-center justify-between gap-3 py-2 text-left hover:text-primary"
              >
                <span className="min-w-0 truncate font-mono text-xs" dir="rtl">
                  <bdi>{f.path}</bdi>
                </span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                  {f.lines.toLocaleString()} lines
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  hint?: string;
}) {
  return (
    <div className="bg-card p-4">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" />
        {label}
      </dt>
      <dd className="mt-1 font-mono text-2xl font-medium tabular-nums">{value.toLocaleString()}</dd>
      {hint && <dd className="text-[11px] text-muted-foreground">{hint}</dd>}
    </div>
  );
}
