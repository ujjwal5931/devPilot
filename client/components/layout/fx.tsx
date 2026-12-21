"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { animate, motion, useInView, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";

/** Pointer handler for elements with the `spotlight` class: moves the soft light under the cursor. */
export function spotlightMove(e: PointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${e.clientX - r.left}px`);
  el.style.setProperty("--my", `${e.clientY - r.top}px`);
}

/** A number that counts up from 0 the first time it is seen. */
export function CountUp({ value, className, format }: { value: number; className?: string; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(0);
  const fmt = format ?? ((n: number) => Math.round(n).toLocaleString());

  useEffect(() => {
    if (!seen || reduce) return;
    const controls = animate(0, value, {
      duration: 1.1,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: setShown,
    });
    return () => controls.stop();
  }, [seen, value, reduce]);

  return (
    <span ref={ref} className={cn("tabular-nums", className)}>
      {fmt(reduce ? value : seen ? shown : 0)}
    </span>
  );
}

/** Big page heading with a mono eyebrow and an italic serif accent, used at the top of app pages. */
export function PageIntro({
  eyebrow,
  title,
  accent,
  description,
  actions,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  accent?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className={cn("flex flex-col gap-5 md:flex-row md:items-end md:justify-between", className)}
    >
      <div className="min-w-0 space-y-3">
        {eyebrow && <div className="font-mono text-[11px] tracking-[0.18em] text-primary uppercase">{eyebrow}</div>}
        <h1 className="text-[clamp(1.8rem,3.6vw,2.75rem)] leading-[1.05] font-semibold tracking-[-0.03em] text-balance">
          {title}
          {accent && (
            <>
              {" "}
              <span className="font-display font-normal tracking-[-0.01em] text-primary italic">{accent}</span>
            </>
          )}
        </h1>
        {description && <p className="max-w-2xl leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </motion.div>
  );
}

/** Small instrument-style tile: mono label, big number. */
export function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  tone = "primary",
  delay = 0,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  hint?: string;
  tone?: "primary" | "violet" | "warning" | "muted";
  delay?: number;
}) {
  const toneClass = {
    primary: "text-primary",
    violet: "text-violet",
    warning: "text-warning",
    muted: "text-muted-foreground",
  }[tone];
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
      onPointerMove={spotlightMove}
      className="spotlight relative overflow-hidden rounded-2xl border bg-card p-4 sm:p-5"
    >
      <div className="flex items-center justify-between">
        <dt className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase">{label}</dt>
        <Icon className={cn("size-4", toneClass)} />
      </div>
      <dd className="mt-3 text-3xl font-semibold tracking-tight">
        <CountUp value={value} />
      </dd>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </motion.div>
  );
}
