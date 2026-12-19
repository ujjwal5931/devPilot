"use client";

import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Mic, Target, Trophy } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ScoreRing } from "@/components/interview/score-ring";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useInterviewStats } from "@/hooks/use-insights";
import type { Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function InterviewHistory({ repo }: { repo: Repository }) {
  const { data, isLoading, isError, error } = useInterviewStats(repo.id);

  if (isLoading) return <Skeleton className="m-6 h-80 rounded-lg" />;
  if (isError || !data) return <p className="p-6 text-sm text-muted-foreground">{(error as Error | null)?.message}</p>;

  if (data.completed === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 p-10 text-center">
        <Mic className="size-6 text-primary" />
        <p className="text-sm font-medium">No finished interviews yet</p>
        <p className="text-xs text-muted-foreground">
          An AI interviewer asks questions about {repo.name}, grades each answer and tracks your progress here.
        </p>
        <Button size="sm" render={<Link href={`/interview/${repo.id}`} />}>
          <Mic data-icon="inline-start" />
          Start an interview
        </Button>
      </div>
    );
  }

  const chart = data.history.map((h, i) => ({ ...h, n: i + 1, label: shortDate(h.date) }));

  return (
    <div className="grid gap-4 p-4 md:p-6 lg:grid-cols-12">
      <section className="flex items-center gap-5 rounded-lg border bg-card p-5 lg:col-span-4">
        {data.latest != null && <ScoreRing value={data.latest} max={100} size={88} />}
        <dl className="grid gap-2 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Latest score</dt>
            <dd className="flex items-center gap-1.5 font-mono text-xl tabular-nums">
              {data.latest}
              {data.trend != null && data.trend !== 0 && (
                <span className={cn("flex items-center text-xs", data.trend > 0 ? "text-success" : "text-destructive")}>
                  {data.trend > 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                  {Math.abs(data.trend)}
                </span>
              )}
            </dd>
          </div>
          <div className="flex gap-5">
            <div>
              <dt className="text-xs text-muted-foreground">Average</dt>
              <dd className="font-mono tabular-nums">{data.average}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-1 text-xs text-muted-foreground"><Trophy className="size-3" />Best</dt>
              <dd className="font-mono tabular-nums">{data.best}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Done</dt>
              <dd className="font-mono tabular-nums">{data.completed}</dd>
            </div>
          </div>
        </dl>
      </section>

      <section className="rounded-lg border bg-card p-5 lg:col-span-8">
        <h2 className="text-sm font-semibold">Score over time</h2>
        <div className="mt-3 h-48">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chart} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: "var(--muted-foreground)" }}
                formatter={(value) => [`${value} / 100`, "Score"]}
              />
              <Line type="monotone" dataKey="score" stroke="var(--primary)" strokeWidth={2} dot={{ r: 3, fill: "var(--primary)" }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <TopicList
        title="Practise next"
        hint="Topics where your answers scored lowest"
        topics={data.weakTopics}
        empty="No weak topics: every topic averages 7/10 or more."
        tone="weak"
        repoId={repo.id}
      />
      <TopicList
        title="Your strong topics"
        hint="Topics you explain well"
        topics={data.strongTopics}
        empty="Answer a few more questions to find your strengths."
        tone="strong"
      />

      <section className="rounded-lg border bg-card lg:col-span-12">
        <h2 className="border-b px-5 py-3 text-sm font-semibold">Past interviews</h2>
        <ul className="divide-y">
          {[...data.history].reverse().map((h) => (
            <li key={h.id}>
              <Link href={`/interview/${repo.id}?id=${h.id}&view=report`} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm hover:bg-accent/50">
                <span className="capitalize">{h.level} · {h.focus}</span>
                <span className="flex items-center gap-4">
                  <span className="text-xs text-muted-foreground">{shortDate(h.date)}</span>
                  <span className="w-14 text-right font-mono tabular-nums">{h.score}/100</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function TopicList({
  title,
  hint,
  topics,
  empty,
  tone,
  repoId,
}: {
  title: string;
  hint: string;
  topics: { topic: string; averageScore: number; answered: number }[];
  empty: string;
  tone: "weak" | "strong";
  repoId?: string;
}) {
  return (
    <section className="rounded-lg border bg-card p-5 lg:col-span-6">
      <h2 className="flex items-center gap-1.5 text-sm font-semibold">
        {tone === "weak" && <Target className="size-3.5 text-warning" />}
        {title}
      </h2>
      <p className="text-xs text-muted-foreground">{hint}</p>
      {topics.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {topics.map((t) => (
            <li key={t.topic}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="first-letter:uppercase">{t.topic}</span>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">{t.averageScore}/10 · {t.answered}×</span>
              </div>
              <div className="mt-1 h-1 rounded-full bg-muted">
                <div
                  className={cn("h-full rounded-full", tone === "weak" ? "bg-warning" : "bg-success")}
                  style={{ width: `${t.averageScore * 10}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {tone === "weak" && topics.length > 0 && repoId && (
        <Button size="sm" variant="outline" className="mt-4" render={<Link href={`/interview/${repoId}`} />}>
          <Mic data-icon="inline-start" />
          Practise again
        </Button>
      )}
    </section>
  );
}
