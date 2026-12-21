"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useSpring } from "motion/react";
import { Database, GitBranch, MessagesSquare, Scissors } from "lucide-react";

const steps = [
  {
    icon: GitBranch,
    title: "Connect GitHub",
    body: "Sign in with GitHub. DevPilot lists your public and private repositories; nothing is copied until you choose a repo.",
    tag: "OAuth · token stored encrypted",
  },
  {
    icon: Scissors,
    title: "Split the code",
    body: "The branch is downloaded as one zip and every code file is cut into chunks that remember their line numbers.",
    tag: "CodeChunker · pause, resume, cancel",
  },
  {
    icon: Database,
    title: "Store it for search",
    body: "Each chunk becomes a vector and is saved in Postgres with pgvector, so a question can find the code that means the same thing.",
    tag: "pgvector · similarity search",
  },
  {
    icon: MessagesSquare,
    title: "Ask, then get interviewed",
    body: "Ask how something works and open the exact lines it came from. Then let DevPilot interview you about the project and score your answers.",
    tag: "streamed answers · file:line sources",
  },
];

export function Pipeline() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 60%", "end 60%"] });
  const fill = useSpring(scrollYProgress, { stiffness: 120, damping: 24 });
  const [active, setActive] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    setActive(Math.min(steps.length - 1, Math.max(0, Math.floor(v * steps.length))));
  });
  const Icon = steps[active].icon;

  return (
    <div ref={ref} className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
      {/* sticky instrument: big step number */}
      <div className="hidden lg:block">
        <div className="sticky top-28 rounded-3xl border bg-card p-8">
          <div className="flex items-center justify-between font-mono text-xs text-muted-foreground">
            <span>STEP</span>
            <span>
              {String(active + 1).padStart(2, "0")} / {String(steps.length).padStart(2, "0")}
            </span>
          </div>
          <div className="relative mt-6 h-48 overflow-hidden">
            <AnimatePresence mode="popLayout">
              <motion.div
                key={active}
                initial={{ y: "100%", opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: "-100%", opacity: 0 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 flex items-end justify-between"
              >
                <span className="font-display text-[11rem] leading-[0.8] text-primary italic">{active + 1}</span>
                <Icon className="mb-4 size-14 text-muted-foreground" strokeWidth={1.2} />
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="mt-6 h-1 overflow-hidden rounded-full bg-muted">
            <motion.div className="h-full origin-left rounded-full bg-primary" style={{ scaleX: fill }} />
          </div>
        </div>
      </div>

      <ol className="relative space-y-6 lg:space-y-[28vh] lg:py-[6vh]">
        <span aria-hidden className="absolute top-2 bottom-2 left-[1.1rem] w-px bg-border" />
        <motion.span aria-hidden className="absolute top-2 bottom-2 left-[1.1rem] w-px origin-top bg-primary" style={{ scaleY: fill }} />
        {steps.map((s, i) => (
          <motion.li
            key={s.title}
            animate={{ opacity: i <= active ? 1 : 0.35 }}
            transition={{ duration: 0.4 }}
            className="relative pl-14"
          >
            <span
              className={`absolute top-0 left-0 inline-flex size-9 items-center justify-center rounded-full border font-mono text-xs transition-colors duration-300 ${
                i <= active ? "border-primary bg-primary text-primary-foreground" : "bg-background"
              }`}
            >
              {i + 1}
            </span>
            <p className="font-mono text-[11px] tracking-wider text-primary uppercase">{s.tag}</p>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{s.title}</h3>
            <p className="mt-3 max-w-lg leading-relaxed text-muted-foreground">{s.body}</p>
          </motion.li>
        ))}
      </ol>
    </div>
  );
}
