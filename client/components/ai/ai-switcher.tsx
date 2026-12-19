"use client";

import { useMemo } from "react";
import { Check, Cpu, KeyRound, Layers } from "lucide-react";

import type { AiProviderUsage } from "@/lib/api";
import { formatPercent, useAiUsage, useChooseAi, usageTone } from "@/hooks/use-ai";
import { UsageMeter } from "@/components/ai/usage-meter";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const KEY_NAMES: Record<string, string> = {
  groq: "GROQ_API_KEY",
  gemini: "GEMINI_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};

const dotTone = {
  ok: "bg-primary shadow-[0_0_8px_var(--primary)]",
  warn: "bg-warning shadow-[0_0_8px_var(--warning)]",
  danger: "bg-destructive shadow-[0_0_8px_var(--destructive)]",
} as const;

function resetsIn(iso: string | undefined) {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "soon";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.round((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** Header pill: which AI answers and how much of today's free quota it has used. */
export function AiSwitcher({ compact = false }: { compact?: boolean }) {
  const { data, isLoading, isError } = useAiUsage();
  const active = data?.providers.find((p) => p.active);
  const tone = active ? usageTone(active.percentUsed, active.rateLimited) : "ok";

  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          "group inline-flex h-8 items-center gap-2 rounded-md border bg-card/70 px-2.5 text-xs font-medium",
          "transition-colors hover:border-primary/50 hover:bg-accent data-[popup-open]:border-primary/60 data-[popup-open]:bg-accent",
        )}
        aria-label="AI engine and usage"
      >
        <span className={cn("size-1.5 rounded-full", isError ? "bg-destructive" : dotTone[tone], !isLoading && "animate-signal")} />
        <span>{isLoading ? "AI" : isError ? "AI offline" : (active?.name ?? "No AI")}</span>
        {active && !compact && (
          <>
            <UsageMeter percent={active.percentUsed} limited={active.rateLimited} segments={8} className="hidden w-14 sm:flex" />
            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
              {formatPercent(active.percentUsed)}
            </span>
          </>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[23rem] gap-0 p-0">
        <AiPanel />
      </PopoverContent>
    </Popover>
  );
}

/** The full switcher + usage panel. Also used on the settings page. */
export function AiPanel({ className }: { className?: string }) {
  const { data, isLoading, isError, error } = useAiUsage();
  const choose = useChooseAi();
  const reset = resetsIn(data?.resetsAt);

  if (isLoading) {
    return <div className={cn("p-4 text-sm text-muted-foreground", className)}>Reading AI usage…</div>;
  }
  if (isError || !data) {
    return (
      <div className={cn("p-4 text-sm", className)}>
        <p className="font-medium">AI usage is unavailable</p>
        <p className="mt-1 text-muted-foreground">{(error as Error | null)?.message}</p>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col", className)}>
      <div className="flex items-baseline justify-between gap-3 border-b px-4 py-3">
        <div>
          <p className="text-sm font-semibold">AI engine</p>
          <p className="text-xs text-muted-foreground">Picks who answers chats, interviews and docs.</p>
        </div>
        {reset && <span className="shrink-0 font-mono text-[11px] text-muted-foreground">resets in {reset}</span>}
      </div>

      <div role="radiogroup" aria-label="AI provider" className="flex flex-col gap-1 p-2">
        {data.providers.map((provider) => (
          <ProviderRow
            key={provider.id}
            provider={provider}
            busy={choose.isPending}
            onChoose={(model) => choose.mutate({ provider: provider.id, model })}
          />
        ))}
      </div>

      <div className="border-t px-4 py-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium">
            <Layers className="size-3.5 text-violet" />
            Indexing · {data.embedding.provider}
          </span>
          <span className="font-mono text-muted-foreground tabular-nums">
            {data.embedding.requestsToday.toLocaleString()} / {data.embedding.requestLimit.toLocaleString()} chunks
          </span>
        </div>
        <UsageMeter percent={data.embedding.percentUsed} limited={data.embedding.rateLimited} className="mt-2" label="Embedding quota used today" />
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          {data.embedding.percentUsed >= 100
            ? `Today's free indexing quota is used up. It refills in ${reset ?? "a few hours"}.`
            : `Every chunk of code indexed and every question asked uses one embedding request.`}
        </p>
      </div>

      <p className="border-t px-4 py-2.5 text-[11px] text-muted-foreground">
        Percentages are rough estimates of each provider&apos;s free daily limits.
      </p>
    </div>
  );
}

function ProviderRow({
  provider,
  busy,
  onChoose,
}: {
  provider: AiProviderUsage;
  busy: boolean;
  onChoose: (model?: string) => void;
}) {
  const disabled = !provider.configured || busy;
  const freeModels = useMemo(() => provider.models.slice(0, 60), [provider.models]);

  return (
    <div
      className={cn(
        "rounded-md border border-transparent p-2.5 transition-colors",
        provider.active ? "border-primary/40 bg-accent-soft/60" : provider.configured && "hover:bg-accent/60",
        !provider.configured && "opacity-70",
      )}
    >
      <button
        type="button"
        role="radio"
        aria-checked={provider.active}
        disabled={disabled}
        onClick={() => !provider.active && onChoose()}
        className="flex w-full items-start gap-2.5 text-left disabled:cursor-not-allowed"
      >
        <span
          className={cn(
            "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border",
            provider.active ? "border-primary bg-primary text-primary-foreground" : "border-input",
          )}
        >
          {provider.active && <Check className="size-3" strokeWidth={3} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">{provider.name}</span>
            {provider.configured && (
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {formatPercent(provider.percentUsed)} used
              </span>
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-1 truncate font-mono text-[11px] text-muted-foreground">
            <Cpu className="size-3 shrink-0" />
            <span className="truncate">{provider.model}</span>
          </span>
        </span>
      </button>

      {provider.configured ? (
        <div className="mt-2 pl-[1.625rem]">
          <UsageMeter percent={provider.percentUsed} limited={provider.rateLimited} label={`${provider.name} quota used today`} />
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            ≈{formatPercent(provider.percentPerQuestion)} per chat question · ≈{formatPercent(provider.percentPerInterview)} per 5-question interview
            {provider.exactCount && " · live count from OpenRouter"}
            {provider.rateLimited && <span className="text-destructive"> · limit reached, wait or switch</span>}
          </p>
          {provider.id === "openrouter" && freeModels.length > 0 && (
            <Select
              value={provider.model}
              onValueChange={(value) => value && onChoose(String(value))}
              disabled={busy}
            >
              <SelectTrigger size="sm" className="mt-2 w-full font-mono text-[11px]" aria-label="OpenRouter free model">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {freeModels.map((m) => (
                  <SelectItem key={m.id} value={m.id} className="font-mono text-[11px]">
                    {m.id.replace(/:free$/, "")}
                    {m.contextLength ? ` · ${Math.round(m.contextLength / 1000)}k` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      ) : (
        <p className="mt-1.5 flex items-center gap-1.5 pl-[1.625rem] text-[11px] text-muted-foreground">
          <KeyRound className="size-3" />
          Add <code className="rounded bg-muted px-1">{KEY_NAMES[provider.id]}</code> to the backend settings to use it.
        </p>
      )}
    </div>
  );
}
