import type { IndexStatus } from "@/lib/api";
import { cn } from "@/lib/utils";

export function indexStatusLabel(status: IndexStatus) {
  switch (status) {
    case "READY":
      return "Ready";
    case "INDEXING":
      return "Indexing";
    case "FAILED":
      return "Failed";
    case "PAUSED":
      return "Paused";
    default:
      return "Not indexed";
  }
}

const statusStyles: Record<IndexStatus, { dot: string; text: string }> = {
  READY: { dot: "bg-success", text: "text-success" },
  INDEXING: { dot: "bg-warning animate-pulse", text: "text-warning" },
  FAILED: { dot: "bg-destructive", text: "text-destructive" },
  PAUSED: { dot: "bg-warning", text: "text-warning" },
  PENDING: { dot: "bg-muted-foreground/50", text: "text-muted-foreground" },
};

export function IndexStatusBadge({
  status,
  className,
}: {
  status: IndexStatus;
  className?: string;
}) {
  const style = statusStyles[status] ?? statusStyles.PENDING;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap",
        style.text,
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full", style.dot)} aria-hidden />
      {indexStatusLabel(status)}
    </span>
  );
}

export function languageColor(language: string | null) {
  const map: Record<string, string> = {
    TypeScript: "bg-[#3178c6]",
    JavaScript: "bg-[#e3c231]",
    Java: "bg-[#b07219]",
    Python: "bg-[#3572a5]",
    Go: "bg-[#00add8]",
    Rust: "bg-[#dea584]",
    Kotlin: "bg-[#a97bff]",
    "C++": "bg-[#f34b7d]",
    C: "bg-[#555555]",
    HTML: "bg-[#e34c26]",
    CSS: "bg-[#563d7c]",
    "Jupyter Notebook": "bg-[#da5b0b]",
  };
  return map[language ?? ""] ?? "bg-muted-foreground/60";
}
