"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderGit2, LogOut, Mic, Monitor, Moon, RefreshCw, Search, Settings, Sun } from "lucide-react";

import { IndexStatusBadge } from "@/components/dashboard/repo-status";
import { useTheme } from "@/components/providers/theme-provider";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { useLogout } from "@/hooks/use-auth";
import { useRefreshRepos, useRepos } from "@/hooks/use-repos";
import { cn } from "@/lib/utils";

/** Press ⌘K (or Ctrl+K) anywhere in the app to jump to a repository or run an action. */
export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const repos = useRepos();
  const sync = useRefreshRepos();
  const logout = useLogout();
  const { setTheme } = useTheme();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function run(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Search DevPilot" description="Jump to a repository or run an action">
      <Command>
        <CommandInput placeholder="Search repositories and actions…" />
        <CommandList>
          <CommandEmpty>Nothing found.</CommandEmpty>
          <CommandGroup heading="Repositories">
            {(repos.data ?? []).map((repo) => (
              <CommandItem
                key={repo.id}
                value={`${repo.fullName} ${repo.description ?? ""}`}
                onSelect={() => run(() => router.push(`/chat/${repo.id}`))}
              >
                <FolderGit2 />
                <span className="min-w-0 flex-1 truncate">{repo.fullName}</span>
                <IndexStatusBadge status={repo.indexStatus} />
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Practise">
            {(repos.data ?? [])
              .filter((repo) => repo.indexStatus === "READY")
              .map((repo) => (
                <CommandItem
                  key={`interview-${repo.id}`}
                  value={`interview ${repo.fullName}`}
                  onSelect={() => run(() => router.push(`/interview/${repo.id}`))}
                >
                  <Mic />
                  Mock interview on {repo.name}
                </CommandItem>
              ))}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Actions">
            <CommandItem value="Sync repositories from GitHub" onSelect={() => run(() => sync.mutate())}>
              <RefreshCw />
              Sync repositories from GitHub
            </CommandItem>
            <CommandItem value="Settings" onSelect={() => run(() => router.push("/dashboard/settings"))}>
              <Settings />
              Settings
            </CommandItem>
            <CommandItem value="Theme light" onSelect={() => run(() => setTheme("light"))}>
              <Sun />
              Light theme
            </CommandItem>
            <CommandItem value="Theme dark" onSelect={() => run(() => setTheme("dark"))}>
              <Moon />
              Dark theme
            </CommandItem>
            <CommandItem value="Theme system" onSelect={() => run(() => setTheme("system"))}>
              <Monitor />
              Use system theme
            </CommandItem>
            <CommandItem value="Log out sign out" onSelect={() => run(() => logout.mutate())}>
              <LogOut />
              Log out
              <CommandShortcut />
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}

/** Small search field for the sidebar that opens the palette. */
export function CommandPaletteHint({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }))}
      className={cn(
        "flex w-full items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 text-left text-sm text-muted-foreground transition-colors hover:text-foreground",
        className
      )}
    >
      <Search className="size-3.5" />
      <span className="flex-1">Search</span>
      <Kbd>⌘K</Kbd>
    </button>
  );
}
