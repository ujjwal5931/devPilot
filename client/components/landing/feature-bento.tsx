"use client";

import { useEffect, useState } from "react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { BarChart3, BookOpenText, Code2, Gauge, Waypoints } from "lucide-react";
import { useRef } from "react";

import { Spotlight } from "@/components/landing/motion-bits";
import { cn } from "@/lib/utils";

/* ---------- Code map: hover a file to trace what it imports ---------- */
const mapNodes = [
  { id: "ChatController", x: 70, y: 70 },
  { id: "ChatService", x: 250, y: 40 },
  { id: "CodeContextRetriever", x: 440, y: 90 },
  { id: "ChatPromptBuilder", x: 280, y: 165 },
  { id: "AiRouter", x: 480, y: 200 },
  { id: "VectorStoreConfig", x: 100, y: 200 },
];
const mapEdges: [number, number][] = [
  [0, 1], [1, 2], [1, 3], [3, 4], [2, 5], [1, 4],
];

function CodeMapMini() {
  const [hover, setHover] = useState<number | null>(1);
  const lit = (a: number, b: number) => hover !== null && (a === hover || b === hover);
  return (
    <svg viewBox="0 0 560 230" className="h-auto w-full" role="img" aria-label="Small example of the code map">
      {mapEdges.map(([a, b]) => (
        <motion.line
          key={`${a}-${b}`}
          x1={mapNodes[a].x} y1={mapNodes[a].y} x2={mapNodes[b].x} y2={mapNodes[b].y}
          stroke={lit(a, b) ? "var(--primary)" : "var(--border)"}
          strokeWidth={lit(a, b) ? 2 : 1.2}
          animate={{ opacity: hover === null || lit(a, b) ? 1 : 0.35 }}
        />
      ))}
      {mapNodes.map((n, i) => (
        <g key={n.id} onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} className="cursor-pointer outline-none">
          <circle cx={n.x} cy={n.y} r={14} fill="transparent" />
          <motion.circle
            cx={n.x} cy={n.y}
            animate={{ r: hover === i ? 7 : 4.5 }}
            fill={hover === i ? "var(--primary)" : "var(--muted-foreground)"}
          />
          <text x={n.x} y={n.y - 12} textAnchor="middle" className="fill-muted-foreground font-mono text-[12px]">
            {n.id}
          </text>
        </g>
      ))}
    </svg>
  );
}

/* ---------- Insights: bars grow when seen ---------- */
const langs = [
  { name: "Java", share: 58, color: "var(--chart-1)" },
  { name: "TypeScript", share: 34, color: "var(--chart-2)" },
  { name: "CSS", share: 5, color: "var(--chart-3)" },
  { name: "Other", share: 3, color: "var(--chart-5)" },
];

function InsightsMini() {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true });
  return (
    <div ref={ref} className="space-y-3">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
        {langs.map((l, i) => (
          <motion.span
            key={l.name}
            style={{ background: l.color }}
            initial={{ width: 0 }}
            animate={{ width: seen ? `${l.share}%` : 0 }}
            transition={{ duration: 1, delay: 0.15 * i, ease: [0.22, 1, 0.36, 1] }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-muted-foreground">
        {langs.map((l) => (
          <li key={l.name} className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: l.color }} />
            {l.name}
          </li>
        ))}
      </ul>
      <p className="font-mono text-[11px] text-muted-foreground">Example split for a Spring + Next.js repo</p>
    </div>
  );
}

/* ---------- Docs writer: markdown typing ---------- */
const doc = "## Architecture\n\nThe client calls the Spring API.\nChatService finds matching code chunks\nin pgvector, then streams the answer…";

function DocsMini() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLPreElement>(null);
  const seen = useInView(ref, { once: true });
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!seen || reduce) return;
    const id = window.setInterval(() => {
      setCount((c) => {
        if (c >= doc.length) {
          window.clearInterval(id);
          return c;
        }
        return c + 1;
      });
    }, 28);
    return () => window.clearInterval(id);
  }, [seen, reduce]);
  const shown = reduce ? doc : doc.slice(0, count);
  return (
    <pre ref={ref} className="min-h-[7.5rem] rounded-lg border bg-background/70 p-3 font-mono text-[11.5px] leading-5 whitespace-pre-wrap">
      {shown}
      <span className="ml-px inline-block h-3.5 w-1.5 animate-pulse bg-primary align-middle" />
    </pre>
  );
}

/* ---------- AI switch ---------- */
const providers = ["Groq", "Gemini", "OpenRouter"];

function AiSwitchMini() {
  const [p, setP] = useState(0);
  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-full border bg-background/70 p-1">
        {providers.map((name, i) => (
          <button
            key={name}
            type="button"
            onClick={() => setP(i)}
            aria-pressed={p === i}
            className={cn("relative rounded-full px-3 py-1 text-xs", p === i ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {p === i && <motion.span layoutId="ai-pill" className="absolute inset-0 rounded-full bg-primary" transition={{ type: "spring", stiffness: 420, damping: 30 }} />}
            <span className="relative">{name}</span>
          </button>
        ))}
      </div>
      <div className="space-y-1.5">
        <div className="flex justify-between font-mono text-[11px] text-muted-foreground">
          <span>today&apos;s free quota</span>
          <span>example</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <motion.div className="h-full rounded-full bg-primary" animate={{ width: ["22%", "61%", "38%"][p] }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
        </div>
      </div>
    </div>
  );
}

/* ---------- Code viewer: cited lines ---------- */
function ViewerMini() {
  const lines = [
    "public List<Document> retrieve(String q) {",
    "  var req = SearchRequest.builder()",
    "      .query(q).topK(settings.topK())",
    "      .build();",
    "  return vectorStore.similaritySearch(req);",
    "}",
  ];
  return (
    <div className="overflow-hidden rounded-lg border bg-background/70 font-mono text-[11.5px] leading-6">
      {lines.map((l, i) => (
        <div
          key={i}
          className={cn(
            "flex whitespace-pre transition-colors duration-300",
            (i === 1 || i === 2 || i === 4) && "group-hover/spot:bg-primary/12 group-hover/spot:shadow-[inset_3px_0_0_var(--primary)]"
          )}
        >
          <span className="w-9 shrink-0 pr-3 text-right text-muted-foreground/60 select-none">{40 + i}</span>
          <span className="overflow-hidden pr-3 text-ellipsis">{l}</span>
        </div>
      ))}
    </div>
  );
}

const cards = [
  { icon: Waypoints, title: "Code map", body: "Which file imports which. Hover to trace a path, click to read the file.", visual: <CodeMapMini />, span: "md:col-span-4 md:row-span-2" },
  { icon: BarChart3, title: "Repo insights", body: "Languages, folders, biggest files and the tech stack, worked out from the code.", visual: <InsightsMini />, span: "md:col-span-2" },
  { icon: Gauge, title: "Your choice of AI", body: "Switch between Groq, Gemini and OpenRouter's free models any time.", visual: <AiSwitchMini />, span: "md:col-span-2" },
  { icon: BookOpenText, title: "Docs writer", body: "README, architecture notes, API docs or resume points, from your indexed code.", visual: <DocsMini />, span: "md:col-span-3" },
  { icon: Code2, title: "Code viewer", body: "Click a source chip to open the file with the cited lines highlighted.", visual: <ViewerMini />, span: "md:col-span-3" },
];

export function FeatureBento() {
  return (
    <div className="grid gap-4 md:auto-rows-[minmax(0,auto)] md:grid-cols-6">
      {cards.map((c, i) => (
        <motion.div
          key={c.title}
          className={c.span}
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.7, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
        >
          <Spotlight className="flex h-full flex-col gap-5 p-5 sm:p-6">
            <div>
              <c.icon className="size-5 text-primary" />
              <h3 className="mt-3 text-lg font-medium">{c.title}</h3>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">{c.body}</p>
            </div>
            <div className="mt-auto">{c.visual}</div>
          </Spotlight>
        </motion.div>
      ))}
    </div>
  );
}
