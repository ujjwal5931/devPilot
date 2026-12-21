"use client";

import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { motion } from "motion/react";
import { ArrowRight, BriefcaseBusiness, GraduationCap, Rocket, Trash2 } from "lucide-react";

import { scoreTone } from "@/components/interview/score-ring";
import { PageIntro, spotlightMove } from "@/components/layout/fx";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useDeleteInterview, useInterviews, useStartInterview } from "@/hooks/use-interview";
import type { InterviewFocus, InterviewLevel, Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

const levels: { value: InterviewLevel; title: string; body: string; icon: typeof GraduationCap }[] = [
  { value: "intern", title: "Intern", body: "Explain what your code does and how the parts connect.", icon: GraduationCap },
  { value: "junior", title: "Junior", body: "How it works, why you built it that way, what happens on errors.", icon: BriefcaseBusiness },
  { value: "senior", title: "Senior", body: "Trade-offs, scaling limits, failure cases and alternatives.", icon: Rocket },
];

const focuses: { value: InterviewFocus; label: string }[] = [
  { value: "general", label: "Whole project" },
  { value: "backend", label: "Backend" },
  { value: "frontend", label: "Frontend" },
  { value: "architecture", label: "System design" },
];

const counts = [3, 5, 8];

export function InterviewSetup({ repo, onOpen }: { repo: Repository; onOpen: (id: string) => void }) {
  const [level, setLevel] = useState<InterviewLevel>("junior");
  const [focus, setFocus] = useState<InterviewFocus>("general");
  const [questions, setQuestions] = useState(5);
  const start = useStartInterview(repo.id);
  const history = useInterviews(repo.id);
  const remove = useDeleteInterview(repo.id);

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8 p-4 md:p-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="space-y-7"
      >
        <PageIntro
          eyebrow="Interview mode"
          title="Practise explaining"
          accent={`${repo.name}.`}
          description="An AI interviewer reads your code and asks the questions a real interviewer would ask about a project on your resume. Every answer gets a score out of 10 and feedback grounded in your code."
        />

        <fieldset className="space-y-3">
          <legend className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Interview level</legend>
          <div role="radiogroup" className="grid gap-2 sm:grid-cols-3">
            {levels.map((item) => {
              const active = level === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setLevel(item.value)}
                  onPointerMove={spotlightMove}
                  className={cn(
                    "spotlight relative flex flex-col gap-2 overflow-hidden rounded-2xl border bg-card p-4 text-left transition-[border-color,transform] hover:-translate-y-0.5",
                    active ? "border-primary!" : ""
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="level-highlight"
                      className="absolute inset-0 rounded-2xl bg-accent-soft"
                      transition={{ type: "spring", stiffness: 500, damping: 40 }}
                    />
                  )}
                  <span className="relative flex items-center gap-2 font-medium">
                    <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary/12 text-primary">
                      <item.icon className="size-4" />
                    </span>
                    {item.title}
                  </span>
                  <span className="relative block text-xs leading-relaxed text-muted-foreground">{item.body}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Focus</legend>
          <div className="flex flex-wrap gap-2">
            {focuses.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={focus === item.value}
                onClick={() => setFocus(item.value)}
                className={cn(
                  "rounded-full border px-4 py-1.5 text-sm transition-colors",
                  focus === item.value ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-foreground/20"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Questions</legend>
          <div className="flex gap-2">
            {counts.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={questions === n}
                onClick={() => setQuestions(n)}
                className={cn(
                  "rounded-xl border px-3.5 py-2 text-sm whitespace-nowrap tabular-nums transition-colors",
                  questions === n ? "border-primary bg-accent-soft font-medium" : "bg-card hover:border-foreground/20"
                )}
              >
                {n} questions <span className="text-muted-foreground">(~{n * 3} min)</span>
              </button>
            ))}
          </div>
        </fieldset>

        <Button
          size="lg"
          className="h-12 rounded-full px-6 text-[15px] shadow-[0_12px_40px_-14px_var(--primary)] transition-transform hover:-translate-y-0.5"
          disabled={start.isPending}
          onClick={() => start.mutate({ level, focus, questions }, { onSuccess: (interview) => onOpen(interview.id) })}
        >
          {start.isPending ? <Spinner data-icon="inline-start" /> : null}
          {start.isPending ? "Reading your code…" : "Start interview"}
          {!start.isPending && <ArrowRight data-icon="inline-end" />}
        </Button>
      </motion.section>

      <aside className="space-y-3 lg:pt-8">
        <h2 className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Past interviews</h2>
        {history.isLoading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}
        {history.isSuccess && history.data.length === 0 && (
          <p className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
            Your interviews and scores for this repository will appear here.
          </p>
        )}
        <ul className="space-y-2">
          {(history.data ?? []).map((item, index) => {
            const done = item.status === "COMPLETED";
            const tone = done && item.overallScore != null ? scoreTone(item.overallScore) : null;
            return (
              <motion.li
                key={item.id}
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.05 }}
                onPointerMove={spotlightMove}
                className="spotlight group relative flex items-center gap-3 overflow-hidden rounded-2xl border bg-card p-3.5"
              >
                <button type="button" onClick={() => onOpen(item.id)} className="min-w-0 flex-1 text-left">
                  <p className="text-sm font-medium capitalize">
                    {item.level} · {focuses.find((f) => f.value === item.focus)?.label}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {done ? "Finished" : `${item.answered} of ${item.totalQuestions} answered`} ·{" "}
                    {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                  </p>
                </button>
                {tone ? (
                  <span className={cn("text-lg font-semibold tabular-nums", tone.text)}>{item.overallScore}</span>
                ) : (
                  <span className="text-xs font-medium text-primary">Continue</span>
                )}
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  aria-label="Delete interview"
                  onClick={() => {
                    if (window.confirm("Delete this interview?")) remove.mutate(item.id);
                  }}
                >
                  <Trash2 />
                </Button>
              </motion.li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}
