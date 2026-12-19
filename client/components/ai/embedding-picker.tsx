"use client";

import { useState } from "react";
import { Check, KeyRound, Layers, Lock, ShieldAlert } from "lucide-react";

import type { EmbeddingUsage } from "@/lib/api";
import { formatPercent, useChooseEmbedding } from "@/hooks/use-ai";
import { UsageMeter } from "@/components/ai/usage-meter";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

const KEY_NAMES: Record<string, string> = {
  gemini: "GEMINI_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
  voyage: "VOYAGE_API_KEY",
};

function formatAmount(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`;
  if (value >= 10_000) return `${Math.round(value / 1000)}k`;
  return value.toLocaleString();
}

/** Indexing model picker: which model turns code into searchable vectors (one for the whole app). */
export function EmbeddingPicker({
  embeddings,
  canChange,
  resetsIn,
}: {
  embeddings: EmbeddingUsage[];
  canChange: boolean;
  resetsIn: string | null;
}) {
  const [pending, setPending] = useState<EmbeddingUsage | null>(null);
  const choose = useChooseEmbedding();
  const active = embeddings.find((e) => e.active);

  return (
    <div className="border-t px-2 py-2">
      <div className="flex items-baseline justify-between gap-2 px-2 pb-1.5">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <Layers className="size-3.5 text-violet" />
          Indexing model
        </span>
        {!canChange && (
          <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <Lock className="size-3" /> set by the owner
          </span>
        )}
      </div>

      <div role="radiogroup" aria-label="Indexing model" className="flex flex-col gap-1">
        {embeddings.map((e) => {
          const disabled = !e.configured || !canChange || choose.isPending;
          return (
            <div
              key={e.id}
              className={cn(
                "rounded-md border border-transparent p-2.5 transition-colors",
                e.active ? "border-violet/50 bg-violet-soft/50" : e.configured && canChange && "hover:bg-accent/60",
                !e.configured && "opacity-70",
              )}
            >
              <button
                type="button"
                role="radio"
                aria-checked={e.active}
                disabled={disabled}
                onClick={() => !e.active && setPending(e)}
                className="flex w-full items-start gap-2.5 text-left disabled:cursor-not-allowed"
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border",
                    e.active ? "border-violet bg-violet text-background" : "border-input",
                  )}
                >
                  {e.active && <Check className="size-3" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{e.provider}</span>
                    {e.configured && (
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {formatPercent(e.percentUsed)} used
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate font-mono text-[11px] text-muted-foreground">{e.model}</span>
                </span>
              </button>

              {e.configured ? (
                <div className="mt-2 pl-[1.625rem]">
                  <UsageMeter percent={e.percentUsed} limited={e.rateLimited} label={`${e.provider} indexing quota used`} />
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    <span className="font-mono tabular-nums">
                      {formatAmount(e.requestsToday)} / {formatAmount(e.requestLimit)}
                    </span>{" "}
                    {e.unit}
                    {e.active && e.percentUsed >= 100 && e.resetsDaily && resetsIn && ` · refills in ${resetsIn}`}
                  </p>
                </div>
              ) : (
                <p className="mt-1.5 flex items-center gap-1.5 pl-[1.625rem] text-[11px] text-muted-foreground">
                  <KeyRound className="size-3" />
                  Add <code className="rounded bg-muted px-1">{KEY_NAMES[e.id]}</code> to the backend settings to use it.
                </p>
              )}
            </div>
          );
        })}
      </div>

      <AlertDialog open={pending != null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Index with {pending?.provider}?</AlertDialogTitle>
            <AlertDialogDescription>
              Vectors from {active?.provider ?? "the current model"} can&apos;t be searched with {pending?.provider}, so
              DevPilot deletes the current index. Every repository has to be indexed again before you can chat with it.
              Chats, interviews and history are kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {pending && (
            <p className="flex gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs leading-relaxed">
              <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-warning" />
              {pending.privacyNote}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep {active?.provider}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pending) choose.mutate(pending.id);
                setPending(null);
              }}
            >
              Switch and clear index
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
