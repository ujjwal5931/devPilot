import { cn } from "@/lib/utils";
import { usageTone } from "@/hooks/use-ai";

const toneClass = {
  ok: "bg-primary shadow-[0_0_6px_var(--primary)]",
  warn: "bg-warning shadow-[0_0_6px_var(--warning)]",
  danger: "bg-destructive shadow-[0_0_6px_var(--destructive)]",
} as const;

/**
 * A segmented "instrument" gauge: lit segments show how much of today's quota is used.
 * `extra` lights the next few segments dimly, to preview what an action would add.
 */
export function UsageMeter({
  percent,
  extra = 0,
  segments = 20,
  limited = false,
  className,
  label,
}: {
  percent: number;
  extra?: number;
  segments?: number;
  limited?: boolean;
  className?: string;
  label?: string;
}) {
  const tone = usageTone(percent, limited);
  const lit = Math.min(segments, Math.round((Math.min(100, percent) / 100) * segments));
  const preview = Math.min(segments - lit, Math.ceil((Math.min(100, extra) / 100) * segments));
  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      aria-label={label ?? "Quota used today"}
      className={cn("flex h-2 items-stretch gap-[2px]", className)}
    >
      {Array.from({ length: segments }, (_, i) => (
        <span
          key={i}
          className={cn(
            "flex-1 rounded-[1px] transition-colors duration-300",
            i < lit
              ? toneClass[tone]
              : i < lit + preview
                ? "bg-foreground/40 animate-signal"
                : "bg-muted",
          )}
        />
      ))}
    </div>
  );
}
