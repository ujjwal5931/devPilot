"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { FileCode2, Mic, MessageSquare } from "lucide-react";

import { ScoreRing } from "@/components/interview/score-ring";
import { cn } from "@/lib/utils";

type ChatScene = {
  kind: "chat";
  repo: string;
  question: string;
  answer: string;
  code: { n: number; text: string }[];
  sources: string[];
};

type InterviewScene = {
  kind: "interview";
  repo: string;
  question: string;
  answer: string;
  score: number;
  feedback: string;
};

const scenes: (ChatScene | InterviewScene)[] = [
  {
    kind: "chat",
    repo: "ujjwal/resume-builder",
    question: "Where do we check the login token on each request?",
    answer:
      "Every request passes through JwtAuthFilter. It reads the Authorization header, skips requests without a bearer token, and hands the token to JwtService.parse, which rejects expired tokens.",
    code: [
      { n: 18, text: 'String header = request.getHeader("Authorization");' },
      { n: 19, text: 'if (header == null || !header.startsWith("Bearer ")) {' },
      { n: 20, text: "    chain.doFilter(request, response);" },
      { n: 21, text: "    return;" },
      { n: 22, text: "}" },
      { n: 23, text: "Claims claims = jwtService.parse(header.substring(7));" },
    ],
    sources: ["security/JwtAuthFilter.java:18–42", "security/JwtService.java:31–57"],
  },
  {
    kind: "interview",
    repo: "ujjwal/resume-builder",
    question: "Why does ResumeService check the owner before saving, instead of trusting the id in the request?",
    answer: "Because the id comes from the client, so anyone could send another user's resume id…",
    score: 8,
    feedback: "Good security reasoning. Mention that the check lives in the service, so every controller gets it.",
  },
  {
    kind: "chat",
    repo: "ujjwal/dsa-java",
    question: "How is the shortest path found in the graphs module?",
    answer:
      "Dijkstra.shortestPaths uses a PriorityQueue ordered by distance. Each poll relaxes the neighbours and skips stale entries whose distance is already smaller.",
    code: [
      { n: 41, text: "PriorityQueue<int[]> pq = new PriorityQueue<>((a, b) -> a[1] - b[1]);" },
      { n: 42, text: "pq.add(new int[] { source, 0 });" },
      { n: 43, text: "while (!pq.isEmpty()) {" },
      { n: 44, text: "    int[] top = pq.poll();" },
      { n: 45, text: "    if (top[1] > dist[top[0]]) continue;" },
    ],
    sources: ["graphs/Dijkstra.java:38–62"],
  },
];

/** Reveals `text` character by character once `start` is true; returns the visible part. */
function useTyped(text: string, start: boolean, speed: number) {
  const [state, setState] = useState({ text, count: 0 });
  useEffect(() => {
    if (!start) return;
    const id = window.setInterval(() => {
      setState((s) => {
        const base = s.text === text ? s.count : 0;
        if (base >= text.length) {
          window.clearInterval(id);
          return { text, count: text.length };
        }
        return { text, count: base + 1 };
      });
    }, speed);
    return () => window.clearInterval(id);
  }, [text, start, speed]);
  return state.text === text ? text.slice(0, state.count) : "";
}

function Scene({ scene, onDone }: { scene: ChatScene | InterviewScene; onDone: () => void }) {
  const question = useTyped(scene.question, true, 22);
  const questionDone = question.length === scene.question.length;
  const answer = useTyped(scene.answer, questionDone, scene.kind === "chat" ? 9 : 16);
  const answerDone = questionDone && answer.length === scene.answer.length;

  useEffect(() => {
    if (!answerDone) return;
    const id = window.setTimeout(onDone, scene.kind === "chat" ? 3600 : 4200);
    return () => window.clearTimeout(id);
  }, [answerDone, onDone, scene.kind]);

  if (scene.kind === "interview") {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-foreground text-background">
            <Mic className="size-3.5" />
          </span>
          <p className="text-[15px] leading-relaxed font-medium">
            {question}
            {!questionDone && <span className="ml-0.5 inline-block h-4 w-px animate-pulse bg-foreground align-middle" />}
          </p>
        </div>
        {questionDone && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="ml-10 rounded-lg bg-secondary px-3 py-2 text-sm">
            {answer}
          </motion.p>
        )}
        <AnimatePresence>
          {answerDone && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="ml-10 flex items-center gap-4 rounded-lg border bg-background p-3"
            >
              <ScoreRing value={scene.score} max={10} size={56} stroke={6} />
              <p className="text-sm leading-relaxed text-muted-foreground">{scene.feedback}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="ml-auto w-fit max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">
        {question}
        {!questionDone && <span className="ml-0.5 inline-block h-3.5 w-px animate-pulse bg-primary-foreground align-middle" />}
      </p>
      {questionDone && (
        <div className="space-y-3 text-sm leading-relaxed">
          <p className="min-h-[4.5em]">{answer}</p>
          <AnimatePresence>
            {answerDone && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="overflow-hidden rounded-md border bg-background font-mono text-[12px] leading-6"
              >
                {scene.code.map((line, i) => (
                  <motion.div
                    key={line.n}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 + i * 0.05 }}
                    className={cn("flex whitespace-pre", i === 0 && "bg-primary/10 shadow-[inset_3px_0_0_var(--primary)]")}
                  >
                    <span className="w-9 shrink-0 pr-3 text-right text-muted-foreground/70 select-none">{line.n}</span>
                    <span className="overflow-hidden pr-3 text-ellipsis">{line.text}</span>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="flex min-h-7 flex-wrap gap-2">
            {answerDone &&
              scene.sources.map((source, i) => (
                <motion.span
                  key={source}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.4 + i * 0.1, type: "spring", stiffness: 400, damping: 25 }}
                  className="inline-flex items-center gap-1.5 rounded-md border bg-accent-soft px-2 py-1 font-mono text-xs"
                >
                  <FileCode2 className="size-3.5 text-muted-foreground" />
                  {source}
                </motion.span>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** The landing page's live example: cycles through chat answers and an interview question. */
export function LiveDemo() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const scene = scenes[index];

  return (
    <figure
      aria-label="Example of DevPilot answering questions and interviewing"
      className="overflow-hidden rounded-xl border bg-card shadow-[0_1px_0_var(--border),0_16px_40px_-16px_rgb(22_32_42/0.22)]"
    >
      <div className="flex items-center justify-between border-b px-4 py-2.5 text-xs text-muted-foreground">
        <span className="font-mono">{scene.repo}</span>
        <div className="flex items-center gap-1 rounded-md bg-muted p-0.5" aria-hidden>
          {(["chat", "interview"] as const).map((kind) => (
            <span
              key={kind}
              className={cn(
                "relative inline-flex items-center gap-1 rounded px-2 py-0.5 capitalize",
                scene.kind === kind ? "text-foreground" : ""
              )}
            >
              {scene.kind === kind && (
                <motion.span layoutId="demo-mode" className="absolute inset-0 rounded bg-card shadow-xs" />
              )}
              <span className="relative inline-flex items-center gap-1">
                {kind === "chat" ? <MessageSquare className="size-3" /> : <Mic className="size-3" />}
                {kind}
              </span>
            </span>
          ))}
        </div>
      </div>
      <div className="relative min-h-[23rem] p-4 sm:p-5">
        {reduce ? (
          <Scene scene={scenes[0]} onDone={() => {}} />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
            >
              <Scene scene={scene} onDone={() => setIndex((i) => (i + 1) % scenes.length)} />
            </motion.div>
          </AnimatePresence>
        )}
      </div>
      <div className="flex justify-center gap-1.5 pb-3" aria-hidden>
        {scenes.map((_, i) => (
          <button
            key={i}
            type="button"
            tabIndex={-1}
            onClick={() => setIndex(i)}
            className={cn("h-1.5 rounded-full transition-all", i === index ? "w-5 bg-primary" : "w-1.5 bg-muted-foreground/30")}
          />
        ))}
      </div>
    </figure>
  );
}
