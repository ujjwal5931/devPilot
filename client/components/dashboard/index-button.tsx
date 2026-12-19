"use client";

import { useState } from "react";
import { Layers, RotateCcw } from "lucide-react";

import { UsageMeter } from "@/components/ai/usage-meter";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { formatPercent, useAiUsage } from "@/hooks/use-ai";
import { useIndexEstimate } from "@/hooks/use-insights";
import { useStartIndexing } from "@/hooks/use-repos";
import type { Repository } from "@/lib/api";

/**
 * "Index repository" with a preview: before starting, shows roughly how many chunks the repo
 * will produce and what share of today's free embedding quota that uses.
 */
export function IndexButton({
  repo,
  label,
  variant = "default",
  icon = false,
}: {
  repo: Repository;
  label: string;
  variant?: "default" | "outline" | "ghost";
  icon?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const start = useStartIndexing();
  const estimate = useIndexEstimate(repo.id, open);
  const usage = useAiUsage();
  const embedding = usage.data?.embedding;
  const e = estimate.data;
  const quotaGone = embedding ? embedding.percentUsed >= 100 : false;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button size="sm" variant={variant} disabled={start.isPending} />}>
        {start.isPending ? <Spinner data-icon="inline-start" /> : icon && <RotateCcw data-icon="inline-start" />}
        {start.isPending ? "Starting" : label}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Layers className="size-4 text-violet" />
          Index {repo.name}
        </div>

        {estimate.isLoading && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Spinner className="size-3" /> Counting files on GitHub…
          </p>
        )}
        {estimate.isError && (
          <p className="text-xs text-muted-foreground">Couldn&apos;t estimate the size: {(estimate.error as Error).message}</p>
        )}

        {e && embedding && (
          <div className="space-y-2">
            <UsageMeter percent={embedding.percentUsed} extra={e.percentOfDaily} limited={embedding.rateLimited} />
            <p className="text-xs leading-relaxed text-muted-foreground">
              About <span className="font-medium text-foreground">{e.estimatedChunks.toLocaleString()} chunks</span> from {e.files} files,
              indexed with {embedding.provider}: ≈<span className="font-medium text-foreground">{formatPercent(e.percentOfDaily)}</span>{" "}of
              {embedding.resetsDaily ? " today's" : " your"} free allowance ({e.remainingToday.toLocaleString()} {e.unit} left).
              Takes about {e.estimatedMinutes} min.
            </p>
            {!e.fitsToday && !quotaGone && (
              <p className="rounded-md border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-xs">
                This is more than what&apos;s left. Indexing stops when the quota runs out; start it again after it refills,
                or pick another indexing model in the AI panel.
              </p>
            )}
            {quotaGone && (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-xs">
                {embedding.provider}&apos;s free indexing quota is used up. Pick another indexing model in the AI panel, or wait for it to refill.
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Not now</Button>
          <Button
            size="sm"
            disabled={start.isPending || quotaGone}
            onClick={() => {
              start.mutate(repo.id);
              setOpen(false);
            }}
          >
            Start indexing
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
