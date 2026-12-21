"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { ChevronDown, Download, RotateCcw } from "lucide-react";

import { ChatMarkdown } from "@/components/chat/chat-markdown";
import { CitationChips } from "@/components/chat/citation-chips";
import { ScoreRing, scoreTone } from "@/components/interview/score-ring";
import { Button } from "@/components/ui/button";
import type { Interview, Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

function downloadReport(repo: Repository, interview: Interview) {
  const lines = [
    `# Interview report: ${repo.fullName}`,
    "",
    `Level: ${interview.level}, focus: ${interview.focus}, score: ${interview.overallScore ?? 0}/100`,
    "",
    interview.report?.summary ?? "",
    "",
  ];
  const section = (title: string, items?: string[]) => {
    if (!items?.length) return;
    lines.push(`## ${title}`, "", ...items.map((i) => `- ${i}`), "");
  };
  section("Strengths", interview.report?.strengths);
  section("To improve", interview.report?.improvements);
  section("Next steps", interview.report?.nextSteps);
  lines.push("## Questions", "");
  for (const turn of interview.turns) {
    lines.push(`### Q${turn.position}. ${turn.question}`, "", `**Score:** ${turn.score ?? 0}/10`, "", `**Your answer:** ${turn.answer ?? ""}`, "");
    if (turn.feedback?.summary) lines.push(`**Feedback:** ${turn.feedback.summary}`, "");
    if (turn.feedback?.idealAnswer) lines.push(`**Strong answer:** ${turn.feedback.idealAnswer}`, "");
  }
  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `interview-${repo.name}-${interview.level}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

function List({ title, items, delay }: { title: string; items?: string[]; delay: number }) {
  if (!items?.length) return null;
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }} className="space-y-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="space-y-1.5 text-sm leading-relaxed text-muted-foreground">
        {items.map((item) => (
          <li key={item} className="flex gap-2">
            <span className="mt-2 size-1 shrink-0 rounded-full bg-foreground/40" />
            {item}
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

export function InterviewReport({
  repo,
  interview,
  onPracticeAgain,
}: {
  repo: Repository;
  interview: Interview;
  onPracticeAgain: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const score = interview.overallScore ?? 0;
  const tone = scoreTone(score);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 p-4 md:p-8">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative flex flex-col gap-6 overflow-hidden rounded-2xl border bg-card p-6 shadow-[0_30px_80px_-50px_var(--primary)] sm:flex-row sm:items-center sm:p-8"
      >
        <ScoreRing value={score} max={100} size={132} stroke={10} showLabel />
        <div className="min-w-0 flex-1 space-y-2">
          <p className={cn("text-sm font-medium", tone.text)}>{tone.label}</p>
          <h1 className="text-[clamp(1.6rem,3vw,2.3rem)] leading-[1.05] font-semibold tracking-[-0.03em]">
            Your interview on <span className="font-display font-normal text-primary italic">{repo.name}.</span>
          </h1>
          <p className="leading-relaxed text-muted-foreground">{interview.report?.summary}</p>
          <p className="text-xs text-muted-foreground capitalize">
            {interview.level} level · {interview.focus} · {interview.turns.length} questions
          </p>
        </div>
      </motion.section>

      <section className="space-y-3" aria-label="Score per question">
        <h2 className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Score per question</h2>
        <div className="space-y-2">
          {interview.turns.map((turn, i) => {
            const pct = ((turn.score ?? 0) / 10) * 100;
            const t = scoreTone(pct);
            return (
              <div key={turn.id} className="grid grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
                <span className="text-muted-foreground tabular-nums">Q{turn.position}</span>
                <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: t.stroke }}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(pct, 3)}%` }}
                    transition={{ delay: 0.2 + i * 0.08, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
                <span className="text-right font-medium tabular-nums">{turn.score ?? 0}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-3">
        <List title="Strengths" items={interview.report?.strengths} delay={0.3} />
        <List title="To improve" items={interview.report?.improvements} delay={0.4} />
        <List title="What to practise next" items={interview.report?.nextSteps} delay={0.5} />
      </section>

      <section className="space-y-2">
        <h2 className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">Review your answers</h2>
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {interview.turns.map((turn) => {
            const expanded = open === turn.id;
            return (
              <li key={turn.id}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : turn.id)}
                  className="flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-muted/50"
                >
                  <span className={cn("w-6 shrink-0 font-semibold tabular-nums", scoreTone(((turn.score ?? 0) / 10) * 100).text)}>
                    {turn.score ?? 0}
                  </span>
                  <span className="min-w-0 flex-1 text-sm">{turn.question}</span>
                  <ChevronDown className={cn("mt-0.5 size-4 shrink-0 transition-transform", expanded && "rotate-180")} />
                </button>
                {expanded && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4 px-4 pb-4 pl-13">
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">Your answer</p>
                      <p className="text-sm whitespace-pre-wrap">{turn.answer}</p>
                    </div>
                    {turn.feedback?.summary && (
                      <div className="space-y-1">
                        <p className="text-xs text-muted-foreground">Feedback</p>
                        <p className="text-sm">{turn.feedback.summary}</p>
                      </div>
                    )}
                    {turn.feedback?.idealAnswer && (
                      <div className="space-y-1">
                        <p className="text-xs text-muted-foreground">A strong answer</p>
                        <ChatMarkdown content={turn.feedback.idealAnswer} />
                      </div>
                    )}
                    <CitationChips repo={repo} citations={turn.sources} label="Code it was based on" maxFiles={4} />
                  </motion.div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button onClick={onPracticeAgain}>
          <RotateCcw data-icon="inline-start" />
          Practise again
        </Button>
        <Button variant="outline" onClick={() => downloadReport(repo, interview)}>
          <Download data-icon="inline-start" />
          Download report
        </Button>
      </div>
    </div>
  );
}
