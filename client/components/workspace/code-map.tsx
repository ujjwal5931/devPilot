"use client";

import { useMemo, useRef, useState } from "react";
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import { Minus, Plus, Scan, Search } from "lucide-react";

import { useCodeViewer } from "@/components/code/code-viewer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useCodeMap } from "@/hooks/use-insights";
import type { CodeMap as CodeMapData, CodeMapNode, Repository } from "@/lib/api";
import { cn } from "@/lib/utils";

const WIDTH = 1000;
const HEIGHT = 680;
const GROUP_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--muted-foreground)"];

type SimNode = CodeMapNode & SimulationNodeDatum & { r: number };
type SimLink = SimulationLinkDatum<SimNode>;

/** Runs the force layout once (synchronously) so the map appears already settled. */
function layout(data: CodeMapData) {
  const nodes: SimNode[] = data.nodes.map((n) => ({ ...n, r: 5 + Math.min(16, Math.sqrt(Math.max(1, n.lines)) / 2.2) }));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const links: SimLink[] = data.edges
    .filter((e) => byId.has(e.source) && byId.has(e.target))
    .map((e) => ({ source: e.source, target: e.target }));

  const groups = [...new Set(nodes.map((n) => n.group))];
  const anchor = new Map(groups.map((g, i) => {
    const angle = (i / Math.max(1, groups.length)) * Math.PI * 2;
    return [g, { x: WIDTH / 2 + Math.cos(angle) * 170, y: HEIGHT / 2 + Math.sin(angle) * 120 }];
  }));

  const sim = forceSimulation(nodes)
    .force("link", forceLink<SimNode, SimLink>(links).id((d) => d.id).distance(data.mode === "folders" ? 60 : 80).strength(0.4))
    .force("charge", forceManyBody().strength(-110))
    .force("collide", forceCollide<SimNode>().radius((d) => d.r + 14))
    .force("x", forceX<SimNode>((d) => anchor.get(d.group)?.x ?? WIDTH / 2).strength(0.06))
    .force("y", forceY<SimNode>((d) => anchor.get(d.group)?.y ?? HEIGHT / 2).strength(0.06))
    .force("center", forceCenter(WIDTH / 2, HEIGHT / 2))
    .stop();
  for (let i = 0; i < 320; i++) sim.tick();

  const groupColor = new Map(
    [...groups]
      .sort((a, b) => nodes.filter((n) => n.group === b).length - nodes.filter((n) => n.group === a).length)
      .map((g, i) => [g, GROUP_COLORS[Math.min(i, GROUP_COLORS.length - 1)]]),
  );
  // Fit the drawing: a viewBox around the nodes (with room for labels), same shape as the canvas
  const pad = 48;
  const xs = nodes.map((n) => n.x ?? 0);
  const ys = nodes.map((n) => n.y ?? 0);
  let minX = Math.min(...xs) - pad;
  let minY = Math.min(...ys) - pad;
  const maxX = Math.max(...xs) + pad;
  const maxY = Math.max(...ys) + pad + 14;
  const aspect = WIDTH / HEIGHT;
  let w = maxX - minX, h = maxY - minY;
  if (w / h > aspect) { const nh = w / aspect; minY -= (nh - h) / 2; h = nh; } else { const nw = h * aspect; minX -= (nw - w) / 2; w = nw; }
  return { nodes, links: links as { source: SimNode; target: SimNode }[], groupColor, box: { x: minX, y: minY, w, h } };
}

export function CodeMap({ repo }: { repo: Repository }) {
  const { data, isLoading, isError, error } = useCodeMap(repo.id);

  if (isLoading) return <Skeleton className="m-6 h-[560px] rounded-lg" />;
  if (isError || !data) return <p className="p-6 text-sm text-muted-foreground">{(error as Error | null)?.message}</p>;
  if (data.nodes.length === 0) {
    return <p className="p-6 text-sm text-muted-foreground">No code files to map in this repository.</p>;
  }
  return <CodeMapCanvas repo={repo} data={data} />;
}

function CodeMapCanvas({ repo, data }: { repo: Repository; data: CodeMapData }) {
  const { openFile } = useCodeViewer();
  const { nodes, links, groupColor, box } = useMemo(() => layout(data), [data]);
  const [hovered, setHovered] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const neighbours = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const l of links) {
      if (!map.has(l.source.id)) map.set(l.source.id, new Set());
      if (!map.has(l.target.id)) map.set(l.target.id, new Set());
      map.get(l.source.id)!.add(l.target.id);
      map.get(l.target.id)!.add(l.source.id);
    }
    return map;
  }, [links]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? new Set(nodes.filter((n) => n.id.toLowerCase().includes(q)).map((n) => n.id)) : null;
  }, [nodes, query]);

  const focus = hovered;
  const isLit = (id: string) => !focus || id === focus || neighbours.get(focus)?.has(id);

  function zoom(factor: number) {
    setView((v) => {
      const k = Math.min(3, Math.max(0.4, v.k * factor));
      // zoom around the centre of the canvas
      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
    });
  }

  function open(node: SimNode) {
    if (data.mode === "imports") openFile({ repo, filePath: node.id });
  }

  const legend = [...groupColor.entries()].slice(0, 6);

  return (
    <div className="flex flex-col gap-3 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">{data.mode === "imports" ? "Who imports whom" : "Folder structure"}</h2>
          <p className="text-xs text-muted-foreground">
            {data.mode === "imports"
              ? `${nodes.length} most connected files, ${links.length} imports. Hover to trace, click to open.`
              : "No imports were found between files, so this shows how folders nest."}
            {data.hiddenNodes > 0 && ` ${data.hiddenNodes} smaller files are hidden.`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a file"
              className="h-8 w-44 pl-8 text-xs"
              aria-label="Find a file on the map"
            />
          </div>
          <div className="flex items-center rounded-md border">
            <Button variant="ghost" size="icon-sm" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}><Minus /></Button>
            <Button variant="ghost" size="icon-sm" aria-label="Reset view" onClick={() => setView({ x: 0, y: 0, k: 1 })}><Scan /></Button>
            <Button variant="ghost" size="icon-sm" aria-label="Zoom in" onClick={() => zoom(1.25)}><Plus /></Button>
          </div>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-lg border bg-card cockpit-grid">
        <svg
          ref={svgRef}
          viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
          className={"block h-[min(70vh,640px)] w-full cursor-grab touch-none select-none active:cursor-grabbing"}
          onPointerDown={(e) => {
            if ((e.target as Element).closest("[data-node]")) return;
            drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
            (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!drag.current || !svgRef.current) return;
            const scale = box.w / svgRef.current.getBoundingClientRect().width;
            setView((v) => ({ ...v, x: drag.current!.vx + (e.clientX - drag.current!.x) * scale, y: drag.current!.vy + (e.clientY - drag.current!.y) * scale }));
          }}
          onPointerUp={() => { drag.current = null; }}
          onWheel={(e) => zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1)}
          role="img"
          aria-label={`Code map of ${repo.fullName}`}
        >
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="var(--muted-foreground)" />
            </marker>
          </defs>
          <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            {links.map((l, i) => {
              const lit = !focus || l.source.id === focus || l.target.id === focus;
              const dx = (l.target.x ?? 0) - (l.source.x ?? 0);
              const dy = (l.target.y ?? 0) - (l.source.y ?? 0);
              const len = Math.max(1, Math.hypot(dx, dy));
              const x2 = (l.target.x ?? 0) - (dx / len) * (l.target.r + 3);
              const y2 = (l.target.y ?? 0) - (dy / len) * (l.target.r + 3);
              return (
                <line
                  key={i}
                  x1={l.source.x}
                  y1={l.source.y}
                  x2={x2}
                  y2={y2}
                  stroke={lit && focus ? "var(--primary)" : "var(--muted-foreground)"}
                  strokeOpacity={focus ? (lit ? 0.95 : 0.08) : 0.35}
                  strokeWidth={lit && focus ? 1.6 : 1}
                  markerEnd={data.mode === "imports" ? "url(#arrow)" : undefined}
                />
              );
            })}
            {nodes.map((n) => {
              const lit = isLit(n.id);
              const matched = matches?.has(n.id);
              const color = groupColor.get(n.group) ?? "var(--muted-foreground)";
              return (
                <g
                  key={n.id}
                  data-node
                  transform={`translate(${n.x},${n.y})`}
                  opacity={matches ? (matched ? 1 : 0.2) : lit ? 1 : 0.25}
                  className={cn(data.mode === "imports" && "cursor-pointer")}
                  onPointerEnter={() => setHovered(n.id)}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={() => setHovered(n.id)}
                  onBlur={() => setHovered(null)}
                  onClick={() => open(n)}
                  onKeyDown={(e) => { if (e.key === "Enter") open(n); }}
                  tabIndex={0}
                  role="button"
                  aria-label={`${n.id}, ${n.degree} connections`}
                >
                  <circle r={n.r + (matched ? 5 : 0)} fill={color} fillOpacity={0.18} stroke={color} strokeWidth={n.id === focus || matched ? 2.5 : 1.4} />
                  <circle r={2} fill={color} />
                  {(lit || matched) && (view.k > 0.7 || n.id === focus) && (
                    <text
                      y={n.r + 13}
                      textAnchor="middle"
                      className="fill-foreground font-mono"
                      style={{ fontSize: 11, paintOrder: "stroke", stroke: "var(--card)", strokeWidth: 3 }}
                    >
                      {n.label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {focus && (
          <div className="pointer-events-none absolute top-3 left-3 max-w-[60%] rounded-md border bg-popover/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
            <p className="truncate font-mono">{focus}</p>
            <p className="text-muted-foreground">{neighbours.get(focus)?.size ?? 0} connected {data.mode === "imports" ? "files" : "folders"}</p>
          </div>
        )}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Colour key">
        {legend.map(([group, color]) => (
          <li key={group} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: color }} />
            <span className="font-mono">{group}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
