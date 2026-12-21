"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, ChevronDown, Lightbulb, Mic, MicOff, SkipForward, Square, TrendingUp, Volume2 } from "lucide-react";

import { CitationChips } from "@/components/chat/citation-chips";
import { DevPilotIcon } from "@/components/icons/devpilot-icon";
import { ScoreRing } from "@/components/interview/score-ring";
import { ChatMarkdown } from "@/components/chat/chat-markdown";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";
import { useAnswerInterview, useFinishInterview, useSkipQuestion } from "@/hooks/use-interview";
import { useDictation, useSpeak } from "@/hooks/use-speech";
import type { Interview, InterviewTurn, Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

/** Reveals text word by word, like someone typing. */
function Typewriter({ text }: { text: string }) {
  const reduce = useReducedMotion();
  const words = useMemo(() => text.split(/(\s+)/), [text]);
  if (reduce) return <>{text}</>;
  return (
    <>
      {words.map((word, i) => (
        <motion.span
          key={`${i}-${word}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: i * 0.018, duration: 0.15 }}
        >
          {word}
        </motion.span>
      ))}
    </>
  );
}

function useElapsed(running: boolean, resetKey: string) {
  const [state, setState] = useState({ key: resetKey, start: 0, now: 0 });
  useEffect(() => {
    const begin = Date.now();
    const id = window.setInterval(() => {
      setState((s) => (s.key === resetKey ? { ...s, now: Date.now() } : { key: resetKey, start: begin, now: Date.now() }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resetKey]);
  if (!running || state.key !== resetKey || !state.start) return "0:00";
  const seconds = Math.max(0, Math.floor((state.now - state.start) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function Stepper({ interview, current }: { interview: Interview; current: number }) {
  return (
    <ol className="flex items-center gap-1.5" aria-label="Interview progress">
      {Array.from({ length: interview.totalQuestions }).map((_, i) => {
        const turn = interview.turns[i];
        const done = turn?.score != null;
        const active = i + 1 === current;
        const color =
          !done ? "" : turn.score! >= 7 ? "bg-success" : turn.score! >= 5 ? "bg-warning" : "bg-destructive";
        return (
          <li key={i} className="relative">
            <span className={cn("block h-1.5 w-8 rounded-full bg-muted sm:w-12", done && color)} />
            {active && (
              <motion.span
                layoutId="step-active"
                className="absolute inset-0 rounded-full bg-primary"
                transition={{ type: "spring", stiffness: 400, damping: 35 }}
              />
            )}
            <span className="sr-only">
              Question {i + 1}
              {done ? `: ${turn.score} of 10` : active ? " (current)" : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function FeedbackCard({
  turn,
  onNext,
  nextLabel,
}: {
  turn: InterviewTurn;
  onNext: () => void;
  nextLabel: string;
}) {
  const [showIdeal, setShowIdeal] = useState(false);
  const feedback = turn.feedback;

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-5 rounded-2xl border bg-card p-5 sm:p-6"
      aria-live="polite"
    >
      <div className="flex items-start gap-5">
        <ScoreRing value={turn.score ?? 0} max={10} size={84} showLabel />
        <div className="min-w-0 flex-1 space-y-1.5 pt-1">
          <p className="text-xs text-muted-foreground">Question {turn.position} feedback</p>
          <p className="leading-relaxed">{feedback?.summary}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {feedback && feedback.strengths.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">What worked</p>
            <ul className="space-y-1.5">
              {feedback.strengths.map((s, i) => (
                <motion.li
                  key={s}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.25 + i * 0.07 }}
                  className="flex gap-2 text-sm text-muted-foreground"
                >
                  <Check className="mt-0.5 size-4 shrink-0 text-success" />
                  {s}
                </motion.li>
              ))}
            </ul>
          </div>
        )}
        {feedback && feedback.improvements.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">To improve</p>
            <ul className="space-y-1.5">
              {feedback.improvements.map((s, i) => (
                <motion.li
                  key={s}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.35 + i * 0.07 }}
                  className="flex gap-2 text-sm text-muted-foreground"
                >
                  <TrendingUp className="mt-0.5 size-4 shrink-0 text-warning" />
                  {s}
                </motion.li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {feedback?.idealAnswer && (
        <div className="rounded-xl border bg-background">
          <button
            type="button"
            onClick={() => setShowIdeal((v) => !v)}
            aria-expanded={showIdeal}
            className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium"
          >
            <Lightbulb className="size-4 text-primary" />
            How a strong answer would sound
            <ChevronDown className={cn("ml-auto size-4 transition-transform", showIdeal && "rotate-180")} />
          </button>
          <AnimatePresence initial={false}>
            {showIdeal && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="border-t px-4 py-3">
                  <ChatMarkdown content={feedback.idealAnswer} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <div className="flex justify-end">
        <Button onClick={onNext}>
          {nextLabel}
          <ArrowRight data-icon="inline-end" />
        </Button>
      </div>
    </motion.section>
  );
}

function Reviewing() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex items-center gap-3 rounded-2xl border bg-card p-5"
    >
      <span className="flex gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="size-2 rounded-full bg-primary"
            animate={{ opacity: [0.25, 1, 0.25], y: [0, -3, 0] }}
            transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
          />
        ))}
      </span>
      <p className="text-sm text-muted-foreground">The interviewer is checking your answer against the code…</p>
    </motion.div>
  );
}

export function InterviewSession({
  repo,
  interview,
  onShowReport,
}: {
  repo: Repository;
  interview: Interview;
  onShowReport: () => void;
}) {
  const answer = useAnswerInterview(repo.id);
  const skip = useSkipQuestion(repo.id);
  const finish = useFinishInterview(repo.id);
  const [draft, setDraft] = useState("");
  const [feedbackFor, setFeedbackFor] = useState<string | null>(null);
  const [readAloud, setReadAloud] = useState(false);

  const openTurn = interview.turns.find((t) => t.answer == null) ?? null;
  const feedbackTurn = feedbackFor ? interview.turns.find((t) => t.id === feedbackFor) ?? null : null;
  const busy = answer.isPending || skip.isPending || finish.isPending;
  const shownPosition = feedbackTurn?.position ?? openTurn?.position ?? interview.totalQuestions;

  const elapsed = useElapsed(Boolean(openTurn) && !feedbackTurn, openTurn?.id ?? "none");
  const words = draft.trim() ? draft.trim().split(/\s+/).length : 0;

  const dictation = useDictation((text) => setDraft((d) => (d ? `${d} ${text}` : text)));
  const voice = useSpeak();

  // Read each new question aloud when the user turned that on
  const questionText = openTurn?.question;
  const { speak } = voice;
  useEffect(() => {
    if (readAloud && questionText && !feedbackFor) speak(questionText);
  }, [readAloud, questionText, feedbackFor, speak]);

  function submit() {
    if (!openTurn || !draft.trim() || busy) return;
    dictation.stop();
    const turnId = openTurn.id;
    answer.mutate(
      { id: interview.id, answer: draft.trim() },
      {
        onSuccess: () => {
          setDraft("");
          setFeedbackFor(turnId);
        },
      }
    );
  }

  const finished = interview.status === "COMPLETED";

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Stepper interview={interview} current={shownPosition} />
        <div className="flex items-center gap-1">
          {voice.supported && (
            <Button
              variant={readAloud ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={readAloud}
              onClick={() => {
                setReadAloud((v) => !v);
                if (readAloud) voice.cancel();
              }}
            >
              <Volume2 data-icon="inline-start" />
              Read aloud
            </Button>
          )}
          {!finished && interview.turns.some((t) => t.answer != null) && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                if (window.confirm("End the interview now and get your report?")) {
                  finish.mutate(interview.id, { onSuccess: onShowReport });
                }
              }}
            >
              <Square data-icon="inline-start" />
              End interview
            </Button>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {feedbackTurn ? (
          <FeedbackCard
            key={`feedback-${feedbackTurn.id}`}
            turn={feedbackTurn}
            nextLabel={finished ? "See your report" : "Next question"}
            onNext={() => {
              setFeedbackFor(null);
              if (finished) onShowReport();
            }}
          />
        ) : openTurn ? (
          <motion.section
            key={`question-${openTurn.id}`}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5"
          >
            <div className="relative space-y-4 overflow-hidden rounded-2xl border bg-card p-5 shadow-[0_30px_80px_-50px_var(--primary)] sm:p-7">
              <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
              <div className="flex items-center gap-3">
                <DevPilotIcon className="size-8 rounded-md" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">Interviewer</p>
                  <p className="text-xs text-muted-foreground">
                    Question {openTurn.position} of {interview.totalQuestions}
                    {openTurn.topic ? ` · ${openTurn.topic}` : ""}
                  </p>
                </div>
                {voice.supported && (
                  <Button variant="ghost" size="icon-sm" aria-label="Read the question aloud" onClick={() => voice.speak(openTurn.question)}>
                    <Volume2 />
                  </Button>
                )}
              </div>
              <p className="text-xl leading-snug font-medium tracking-[-0.01em] text-balance sm:text-2xl">
                <Typewriter text={openTurn.question} />
              </p>
              {openTurn.sources.length > 0 && (
                <CitationChips repo={repo} citations={openTurn.sources} label="Based on this code" maxFiles={4} />
              )}
            </div>

            <AnimatePresence mode="wait">
              {answer.isPending ? (
                <Reviewing key="reviewing" />
              ) : (
                <motion.div key="answer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-2">
                  <div
                    className={cn(
                      "rounded-2xl border bg-card shadow-xs transition-[border-color,box-shadow] duration-300 focus-within:border-primary/60 focus-within:shadow-[0_0_0_4px_color-mix(in_oklab,var(--primary)_14%,transparent)]",
                      dictation.listening && "border-primary"
                    )}
                  >
                    <Textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                          e.preventDefault();
                          submit();
                        }
                      }}
                      placeholder="Answer as you would in a real interview. Mention the classes and files you'd point to."
                      aria-label="Your answer"
                      maxLength={6000}
                      className="min-h-40 resize-y border-0 bg-transparent px-4 py-3 text-[15px] leading-relaxed shadow-none focus-visible:ring-0"
                    />
                    <div className="flex flex-wrap items-center gap-2 border-t px-3 py-2">
                      {dictation.supported && (
                        <Button
                          variant={dictation.listening ? "destructive" : "ghost"}
                          size="sm"
                          onClick={dictation.listening ? dictation.stop : dictation.start}
                        >
                          {dictation.listening ? <MicOff data-icon="inline-start" /> : <Mic data-icon="inline-start" />}
                          {dictation.listening ? "Stop speaking" : "Speak answer"}
                        </Button>
                      )}
                      {dictation.listening && (
                        <motion.span
                          className="size-2 rounded-full bg-destructive"
                          animate={{ opacity: [1, 0.3, 1] }}
                          transition={{ duration: 1.2, repeat: Infinity }}
                          aria-label="Listening"
                        />
                      )}
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {words} words · {elapsed}
                      </span>
                      <div className="ml-auto flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            const turnId = openTurn.id;
                            skip.mutate(interview.id, { onSuccess: () => setFeedbackFor(turnId) });
                          }}
                        >
                          <SkipForward data-icon="inline-start" />
                          Skip
                        </Button>
                        <Button size="sm" disabled={!draft.trim() || busy} onClick={submit}>
                          Submit answer
                        </Button>
                      </div>
                    </div>
                  </div>
                  <p className="px-1 text-xs text-muted-foreground">
                    <Kbd>⌘</Kbd> + <Kbd>Enter</Kbd> to submit.
                    {dictation.error ? ` ${dictation.error}` : ""}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>
        ) : (
          <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-center py-10">
            <Button onClick={onShowReport}>
              See your report
              <ArrowRight data-icon="inline-end" />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
