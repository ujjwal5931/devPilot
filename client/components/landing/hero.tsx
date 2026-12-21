"use client";

import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowDown } from "lucide-react";

import { GitHubIcon } from "@/components/icons/github-icon";
import { LiveDemo } from "@/components/landing/live-demo";
import { Magnetic } from "@/components/landing/motion-bits";
import { RepoConstellation } from "@/components/landing/repo-constellation";

const ease = [0.22, 1, 0.36, 1] as const;

const readouts = [
  { k: "CITES", v: "file · line" },
  { k: "EMBEDS", v: "384-dim vectors" },
  { k: "LEVELS", v: "intern → senior" },
  { k: "SCORES", v: "0–10 per answer" },
];

function Words({ text, delay = 0, className }: { text: string; delay?: number; className?: string }) {
  return (
    <>
      {text.split(" ").map((word, i) => (
        <span key={i}>
          <span className="inline-block overflow-hidden pr-[0.04em] pb-[0.12em] align-bottom">
            <motion.span
              className={`inline-block ${className ?? ""}`}
              initial={{ y: "110%" }}
              animate={{ y: 0 }}
              transition={{ duration: 0.9, delay: delay + i * 0.07, ease }}
            >
              {word}
            </motion.span>
          </span>{" "}
        </span>
      ))}
    </>
  );
}

export function Hero({ loginUrl }: { loginUrl: string }) {
  const reduce = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: stage, offset: ["start end", "center center"] });
  const rotateX = useTransform(scrollYProgress, [0, 1], [24, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.9, 1]);
  const lift = useTransform(scrollYProgress, [0, 1], [60, 0]);

  return (
    <section className="relative isolate overflow-hidden">
      {/* backdrop: instrument grid fading out, signal glow */}
      <div aria-hidden className="cockpit-grid hero-grid-mask absolute inset-0 -z-20" />
      <div aria-hidden className="hero-glow absolute inset-0 -z-10" />

      <div className="relative mx-auto grid min-h-[calc(100svh-3.5rem)] w-full max-w-7xl items-center gap-6 px-4 pt-10 pb-20 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-0">
        <div className="relative z-10 max-w-2xl">
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease }}
            className="mb-7 inline-flex items-center gap-2 rounded-full border bg-card/70 px-3 py-1 font-mono text-xs text-muted-foreground backdrop-blur"
          >
            <span className="size-1.5 rounded-full bg-primary animate-signal" />
            RAG over your GitHub repos · mock interviews
          </motion.p>

          <h1 className="font-semibold tracking-[-0.035em] text-[clamp(2.6rem,7vw,5.6rem)] leading-[0.95]">
            <Words text="Know your code well enough to" />
            <span className="font-display font-normal italic tracking-[-0.01em] text-primary">
              <Words text="defend it." delay={0.45} />
            </span>
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.7, ease }}
            className="mt-7 max-w-lg text-lg leading-relaxed text-muted-foreground"
          >
            DevPilot reads your GitHub repositories, answers with the exact lines behind each answer, and
            interviews you about the projects on your resume.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.85, ease }}
            className="mt-9 flex flex-wrap items-center gap-4"
          >
            <Magnetic>
              <a
                href={loginUrl}
                className="group relative inline-flex h-12 items-center gap-2.5 overflow-hidden rounded-full bg-foreground px-6 text-[15px] font-medium text-background transition-shadow hover:shadow-[0_10px_40px_-10px_var(--primary)]"
              >
                <span aria-hidden className="absolute inset-0 -translate-x-full bg-primary transition-transform duration-500 ease-out group-hover:translate-x-0" />
                <GitHubIcon className="relative size-4" />
                <span className="relative group-hover:text-primary-foreground">Continue with GitHub</span>
              </a>
            </Magnetic>
            <a
              href="#how-it-works"
              className="group inline-flex h-12 items-center gap-2 rounded-full px-4 text-[15px] text-muted-foreground transition-colors hover:text-foreground"
            >
              See how it works
              <ArrowDown className="size-4 transition-transform group-hover:translate-y-0.5" />
            </a>
          </motion.div>

          <motion.dl
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 1.1 }}
            className="mt-14 grid max-w-xl grid-cols-2 gap-x-6 gap-y-4 border-t pt-5 sm:grid-cols-4"
          >
            {readouts.map((r) => (
              <div key={r.k}>
                <dt className="font-mono text-[10px] tracking-[0.18em] text-primary">{r.k}</dt>
                <dd className="mt-1 text-sm">{r.v}</dd>
              </div>
            ))}
          </motion.dl>
        </div>

        {/* the turning cloud of files */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.6, delay: 0.2, ease }}
          className="pointer-events-auto absolute inset-x-0 top-0 h-[60svh] lg:relative lg:h-[min(44rem,80svh)]"
        >
          <div className="h-full w-full opacity-25 [mask-image:linear-gradient(to_bottom,black_40%,transparent)] lg:opacity-100 lg:[mask-image:none]">
            <RepoConstellation />
          </div>
          <p className="pointer-events-none absolute right-2 bottom-2 hidden font-mono text-[11px] text-muted-foreground lg:block">
            drag to turn · each pulse is a search hopping between files
          </p>
        </motion.div>
      </div>

      {/* the demo screen tilts up as you scroll to it */}
      <div ref={stage} className="relative mx-auto -mt-6 w-full max-w-5xl px-4 pb-24 sm:px-6 [perspective:1400px]">
        <motion.div
          style={reduce ? undefined : { rotateX, scale, y: lift, transformOrigin: "50% 100%" }}
          className="relative"
        >
          <div aria-hidden className="absolute -inset-x-10 -inset-y-8 -z-10 rounded-[3rem] bg-primary/20 blur-3xl" />
          <LiveDemo />
        </motion.div>
      </div>
    </section>
  );
}
