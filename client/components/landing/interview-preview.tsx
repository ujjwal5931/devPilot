"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Mic, Sparkles, Volume2 } from "lucide-react";

import { ScoreRing } from "@/components/interview/score-ring";
import { cn } from "@/lib/utils";

const levels = [
  {
    level: "Intern",
    focus: "Whole project",
    q: "Walk me through what ResumeController.save does, step by step.",
    score: 7,
    worked: "Followed the request from controller to repository in the right order.",
    improve: "Say what happens when validation fails, and which status code comes back.",
  },
  {
    level: "Junior",
    focus: "Backend",
    q: "Why is the GitHub token encrypted before it is stored, and where is the key kept?",
    score: 8,
    worked: "Clear on why a leaked database must not leak working tokens.",
    improve: "Name the config class that builds the encryptor, and how the key is rotated.",
  },
  {
    level: "Senior",
    focus: "System design",
    q: "What fails first if a thousand users index repositories at the same time?",
    score: 6,
    worked: "Spotted the embedding rate limit as the first wall.",
    improve: "Add a queue with back-pressure, and say what the user sees while they wait.",
  },
];

export function InterviewPreview() {
  const [active, setActive] = useState(1);
  const item = levels[active];

  return (
    <div className="relative">
      <div role="tablist" aria-label="Interview level" className="relative mb-5 inline-flex rounded-full border bg-card p-1">
        {levels.map((l, i) => (
          <button
            key={l.level}
            role="tab"
            type="button"
            aria-selected={i === active}
            onClick={() => setActive(i)}
            className={cn(
              "relative rounded-full px-4 py-1.5 text-sm transition-colors",
              i === active ? "text-background" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {i === active && (
              <motion.span layoutId="level-pill" className="absolute inset-0 rounded-full bg-foreground" transition={{ type: "spring", stiffness: 420, damping: 32 }} />
            )}
            <span className="relative">{l.level}</span>
          </button>
        ))}
      </div>

      <div role="tabpanel" className="relative overflow-hidden rounded-2xl border bg-card shadow-[0_30px_80px_-40px_rgb(0_0_0/0.45)]">
        <div className="flex items-center justify-between border-b px-5 py-3 font-mono text-xs text-muted-foreground">
          <span>
            Question 3 of 8 · <span className="text-foreground">{item.focus}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Volume2 className="size-3.5" /> read aloud
          </span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={active}
            initial={{ opacity: 0, y: 14, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -10, filter: "blur(4px)" }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6 p-5 sm:p-7"
          >
            <div className="flex gap-4">
              <span className="mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Mic className="size-4" />
              </span>
              <p className="text-xl leading-snug font-medium text-balance sm:text-2xl">{item.q}</p>
            </div>

            <div className="grid gap-4 rounded-xl border bg-background/60 p-4 sm:grid-cols-[auto_1fr] sm:items-center">
              <ScoreRing key={active} value={item.score} max={10} size={76} stroke={7} />
              <div className="space-y-2 text-sm leading-relaxed">
                <p className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" />
                  {item.worked}
                </p>
                <p className="flex gap-2 text-muted-foreground">
                  <Sparkles className="mt-0.5 size-4 shrink-0 text-violet" />
                  {item.improve}
                </p>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
      <p className="mt-3 font-mono text-xs text-muted-foreground">Example feedback. Your questions come from your own repository.</p>
    </div>
  );
}
