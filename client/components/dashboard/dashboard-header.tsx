"use client";

import { motion } from "motion/react";
import { RefreshCw, Search } from "lucide-react";

import { AiSwitcher } from "@/components/ai/ai-switcher";
import { ModeToggle } from "@/components/ui/mode-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import type { IndexStatus } from "@/lib/api";

export type FilterStatus = "ALL" | IndexStatus;

type DashboardHeaderProps = {
  search: string;
  onSearchChange: (value: string) => void;
  status: FilterStatus;
  onStatusChange: (value: FilterStatus) => void;
  counts: Record<FilterStatus, number>;
  onSync: () => void;
  isSyncing?: boolean;
};

const statusFilters: { value: FilterStatus; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "READY", label: "Ready" },
  { value: "INDEXING", label: "Indexing" },
  { value: "PAUSED", label: "Paused" },
  { value: "PENDING", label: "Not indexed" },
  { value: "FAILED", label: "Failed" },
];

export function DashboardHeader({
  search,
  onSearchChange,
  status,
  onStatusChange,
  counts,
  onSync,
  isSyncing,
}: DashboardHeaderProps) {
  return (
    <header className="header-line sticky top-0 z-20 bg-background/70 backdrop-blur-xl md:rounded-t-xl">
      <div className="flex h-14 items-center gap-3 px-4 md:px-6">
        <SidebarTrigger className="-ml-1" />
        <p className="font-mono text-xs text-muted-foreground">
          Workspace <span className="px-1 text-border">/</span> <span className="text-foreground">Repositories</span>
        </p>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onSync} disabled={isSyncing}>
            <RefreshCw data-icon="inline-start" className={isSyncing ? "animate-spin" : undefined} />
            <span className="hidden sm:inline">{isSyncing ? "Syncing…" : "Sync from GitHub"}</span>
          </Button>
          <AiSwitcher />
          <ModeToggle />
        </div>
      </div>

      <div className="flex flex-col gap-3 px-4 pb-3 md:flex-row md:items-center md:justify-between md:px-6">
        <div
          role="tablist"
          aria-label="Filter by status"
          className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border bg-card/60 p-1 [scrollbar-width:none]"
        >
          {statusFilters.filter((f) => f.value !== "PAUSED" || counts.PAUSED > 0).map((filter) => {
            const active = status === filter.value;
            return (
              <button
                key={filter.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onStatusChange(filter.value)}
                className={cn(
                  "relative inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors",
                  active ? "text-background" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="repo-filter"
                    className="absolute inset-0 rounded-full bg-foreground"
                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                  />
                )}
                <span className="relative">{filter.label}</span>
                <span className={cn("relative tabular-nums", active ? "text-background/70" : "text-muted-foreground")}>{counts[filter.value]}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Find a repository"
            aria-label="Find a repository"
            className="rounded-full bg-card/60 pl-8"
          />
        </div>
      </div>
    </header>
  );
}
