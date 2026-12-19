"use client";

import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

export function scoreTone(percent: number) {
  if (percent >= 75) return { stroke: "var(--success)", text: "text-success", label: "Strong" };
  if (percent >= 50) return { stroke: "var(--warning)", text: "text-warning", label: "Getting there" };
  return { stroke: "var(--destructive)", text: "text-destructive", label: "Needs work" };
}

/** Animated circular score. `value` out of `max` (10 for one answer, 100 for the report). */
export function ScoreRing({
  value,
  max,
  size = 96,
  stroke = 8,
  className,
  showLabel = false,
}: {
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  className?: string;
  showLabel?: boolean;
}) {
  const percent = Math.max(0, Math.min(100, (value / max) * 100));
  const tone = scoreTone(percent);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const progress = useMotionValue(0);
  const dashOffset = useTransform(progress, (p) => circumference * (1 - p / 100));
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const controls = animate(progress, percent, {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (p) => setShown(Math.round((p / 100) * max)),
    });
    return () => controls.stop();
  }, [percent, max, progress]);

  return (
    <div className={cn("relative inline-flex items-center justify-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--muted)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone.stroke}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          style={{ strokeDashoffset: dashOffset }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cn("font-semibold tabular-nums", tone.text)} style={{ fontSize: size * 0.28 }}>
          {shown}
        </span>
        {showLabel && <span className="text-[11px] text-muted-foreground">of {max}</span>}
      </div>
      <span className="sr-only">
        Score {value} out of {max}
      </span>
    </div>
  );
}
