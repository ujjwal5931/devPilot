"use client";

import { FileCode2, FlaskConical, Layers, ScrollText } from "lucide-react";

import { motion } from "motion/react";

import { useCodeViewer } from "@/components/code/code-viewer";
import { StatTile, spotlightMove } from "@/components/layout/fx";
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
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
        <Skeleton className="h-64 rounded-2xl md:col-span-2" />
        <Skeleton className="h-64 rounded-2xl md:col-span-2" />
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
      <dl className="grid grid-cols-2 gap-3 lg:col-span-12 lg:grid-cols-4">
        <StatTile icon={FileCode2} label="Files indexed" value={data.files} />
        <StatTile icon={ScrollText} label="Lines of code" value={data.lines} tone="violet" delay={0.05} />
        <StatTile icon={Layers} label="Searchable chunks" value={data.chunks} delay={0.1} />
        <StatTile icon={FlaskConical} label="Test files" value={data.testFiles} tone="warning" delay={0.15} hint={data.files ? `${Math.round((data.testFiles / data.files) * 100)}% of files` : undefined} />
      </dl>

      <section onPointerMove={spotlightMove} className="spotlight relative overflow-hidden rounded-2xl border bg-card p-5 lg:col-span-7">
        <h2 className="text-sm font-semibold">Languages</h2>
        <p className="text-xs text-muted-foreground">Share of lines in the indexed files</p>
        <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
          {topLanguages.map((l, i) => (
            <motion.span
              key={l.name}
              className={cn("h-full", LANGUAGE_COLORS[i])}
              initial={{ width: 0 }}
              animate={{ width: `${l.percent}%` }}
              transition={{ duration: 0.9, delay: 0.2 + i * 0.08, ease: [0.22, 1, 0.36, 1] }}
            />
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

      <section onPointerMove={spotlightMove} className="spotlight relative overflow-hidden rounded-2xl border bg-card p-5 lg:col-span-5">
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

      <section onPointerMove={spotlightMove} className="spotlight relative overflow-hidden rounded-2xl border bg-card p-5 lg:col-span-6">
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
                <motion.div
                  className="h-full rounded-full bg-violet"
                  initial={{ width: 0 }}
                  animate={{ width: `${(f.lines / maxFolderLines) * 100}%` }}
                  transition={{ duration: 0.9, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section onPointerMove={spotlightMove} className="spotlight relative overflow-hidden rounded-2xl border bg-card p-5 lg:col-span-6">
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

