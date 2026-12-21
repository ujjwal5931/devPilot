"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

/*
 * A slowly turning 3D cloud of files (real file names from DevPilot itself).
 * Every couple of seconds a "question" lights a path through it, the way a
 * search hops from a question to the chunks that answer it.
 * Drag to turn it. It is decorative only, so it is hidden from screen readers.
 */

type Node3 = { x: number; y: number; z: number; group: number; label?: string; heat: number };
type Pulse = { path: number[]; t: number };

const GROUPS = [
  ["ChatController.java", "RepoController.java", "AuthController.java", "InterviewController.java"],
  ["CodeChunker.java", "IndexingService.java", "CodeFileFilter.java"],
  ["CodeContextRetriever.java", "ChatPromptBuilder.java", "AiRouter.java", "CitationMapper.java"],
  ["SecurityConfig.java", "CryptoConfig.java", "GithubOAuth2UserService.java"],
  ["live-demo.tsx", "code-viewer.tsx", "score-ring.tsx", "api.ts"],
];

function buildGraph() {
  // Small seeded random, so the cloud looks the same on every visit
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const nodes: Node3[] = [];
  const centers = GROUPS.map((_, g) => {
    const a = (g / GROUPS.length) * Math.PI * 2;
    return { x: Math.cos(a) * 0.55, y: (rand() - 0.5) * 0.7, z: Math.sin(a) * 0.55 };
  });

  GROUPS.forEach((labels, g) => {
    const c = centers[g];
    const count = 14;
    for (let i = 0; i < count; i++) {
      const r = 0.12 + rand() * 0.32;
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(2 * rand() - 1);
      nodes.push({
        x: c.x + r * Math.sin(ph) * Math.cos(th),
        y: c.y + r * Math.cos(ph),
        z: c.z + r * Math.sin(ph) * Math.sin(th),
        group: g,
        label: labels[i],
        heat: 0,
      });
    }
  });

  // Link each file to its two nearest neighbours in its folder, plus a few imports across folders
  const edges: [number, number][] = [];
  const seen = new Set<string>();
  const add = (a: number, b: number) => {
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (a === b || seen.has(key)) return;
    seen.add(key);
    edges.push([a, b]);
  };
  nodes.forEach((n, i) => {
    const near = nodes
      .map((m, j) => ({ j, d: m.group === n.group ? (m.x - n.x) ** 2 + (m.y - n.y) ** 2 + (m.z - n.z) ** 2 : Infinity }))
      .filter((o) => o.j !== i)
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);
    near.forEach((o) => add(i, o.j));
  });
  for (let k = 0; k < 16; k++) {
    add(Math.floor(rand() * nodes.length), Math.floor(rand() * nodes.length));
  }

  const adj: number[][] = nodes.map(() => []);
  edges.forEach(([a, b]) => {
    adj[a].push(b);
    adj[b].push(a);
  });
  return { nodes, edges, adj };
}

function readColors(el: HTMLElement) {
  const s = getComputedStyle(el);
  return {
    primary: s.getPropertyValue("--primary").trim() || "#2dd4bf",
    violet: s.getPropertyValue("--violet").trim() || "#9b8afb",
    ink: s.getPropertyValue("--foreground").trim() || "#e4ebf7",
    muted: s.getPropertyValue("--muted-foreground").trim() || "#8c9bb8",
    mono: s.getPropertyValue("--font-plex-mono").trim() || "ui-monospace, monospace",
  };
}

export function RepoConstellation({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { nodes, edges, adj } = buildGraph();
    let colors = readColors(document.documentElement);
    const themeWatch = new MutationObserver(() => (colors = readColors(document.documentElement)));
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    let width = 0;
    let height = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Rotation state: auto spin + drag + gentle pointer tilt
    let rotY = 0.6;
    let rotX = -0.25;
    let velY = 0;
    let tiltX = 0;
    let tiltY = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      tiltY = ((e.clientX - rect.left) / rect.width - 0.5) * 0.4;
      tiltX = ((e.clientY - rect.top) / rect.height - 0.5) * 0.3;
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      rotY += dx * 0.006;
      rotX = Math.max(-1.1, Math.min(1.1, rotX + dy * 0.006));
      velY = dx * 0.0008;
    };
    const onUp = () => (dragging = false);
    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);

    // Retrieval pulses: random walks of 3–5 hops
    const pulses: Pulse[] = [];
    const firePulse = () => {
      let at = Math.floor(Math.random() * nodes.length);
      const path = [at];
      for (let i = 0; i < 3 + Math.floor(Math.random() * 3); i++) {
        const next = adj[at].filter((n) => !path.includes(n));
        if (!next.length) break;
        at = next[Math.floor(Math.random() * next.length)];
        path.push(at);
      }
      if (path.length > 1) pulses.push({ path, t: 0 });
    };

    let visible = true;
    const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    io.observe(canvas);

    let frame = 0;
    let last = performance.now();
    let sincePulse = 1200;

    const draw = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      if (!visible && !reduce) {
        frame = requestAnimationFrame(draw);
        return;
      }

      if (!reduce) {
        if (!dragging) {
          velY *= 0.95;
          rotY += 0.00012 * dt + velY;
        }
        sincePulse += dt;
        if (sincePulse > 1400) {
          sincePulse = 0;
          firePulse();
        }
      }

      const ry = rotY + tiltY;
      const rx = rotX + tiltX;
      const cy = Math.cos(ry);
      const sy = Math.sin(ry);
      const cx = Math.cos(rx);
      const sx = Math.sin(rx);
      const scale = Math.min(width, height) * 0.62;
      const ox = width / 2;
      const oy = height / 2;

      const proj = nodes.map((n) => {
        const x1 = n.x * cy - n.z * sy;
        const z1 = n.x * sy + n.z * cy;
        const y1 = n.y * cx - z1 * sx;
        const z2 = n.y * sx + z1 * cx;
        const p = 2.4 / (2.4 + z2);
        return { x: ox + x1 * scale * p, y: oy + y1 * scale * p, z: z2, p };
      });

      ctx.clearRect(0, 0, width, height);

      // Edges, faded by depth
      ctx.lineWidth = 1;
      for (const [a, b] of edges) {
        const pa = proj[a];
        const pb = proj[b];
        const depth = 1 - ((pa.z + pb.z) / 2 + 1) / 2;
        ctx.strokeStyle = colors.muted;
        ctx.globalAlpha = 0.06 + depth * 0.22;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      // Pulses travelling along their paths
      for (let i = pulses.length - 1; i >= 0; i--) {
        const pulse = pulses[i];
        pulse.t += dt / 420;
        const seg = Math.floor(pulse.t);
        if (seg >= pulse.path.length - 1) {
          nodes[pulse.path[pulse.path.length - 1]].heat = 1;
          pulses.splice(i, 1);
          continue;
        }
        const f = pulse.t - seg;
        const a = proj[pulse.path[seg]];
        const b = proj[pulse.path[seg + 1]];
        nodes[pulse.path[seg]].heat = Math.max(nodes[pulse.path[seg]].heat, 0.7);

        // lit trail for the finished hops
        ctx.strokeStyle = colors.primary;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(proj[pulse.path[0]].x, proj[pulse.path[0]].y);
        for (let k = 1; k <= seg; k++) ctx.lineTo(proj[pulse.path[k]].x, proj[pulse.path[k]].y);
        const hx = a.x + (b.x - a.x) * f;
        const hy = a.y + (b.y - a.y) * f;
        ctx.lineTo(hx, hy);
        ctx.stroke();

        const glow = ctx.createRadialGradient(hx, hy, 0, hx, hy, 14);
        glow.addColorStop(0, colors.primary);
        glow.addColorStop(1, "transparent");
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(hx, hy, 14, 0, Math.PI * 2);
        ctx.fill();
      }

      // Nodes, back to front
      const order = proj.map((_, i) => i).sort((a, b) => proj[b].z - proj[a].z);
      ctx.font = `500 11px ${colors.mono}`;
      for (const i of order) {
        const n = nodes[i];
        const p = proj[i];
        const depth = 1 - (p.z + 1) / 2;
        const r = (1.4 + depth * 2.2) * p.p;
        if (!reduce) n.heat = Math.max(0, n.heat - dt / 1600);
        const tone = n.group % 2 === 0 ? colors.primary : colors.violet;

        if (n.heat > 0.02) {
          ctx.globalAlpha = n.heat * 0.5;
          ctx.fillStyle = tone;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 8 * n.heat, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 0.25 + depth * 0.75;
        ctx.fillStyle = n.label ? tone : colors.muted;
        ctx.beginPath();
        ctx.arc(p.x, p.y, n.label ? r + 0.8 : r, 0, Math.PI * 2);
        ctx.fill();

        if (n.label && (depth > 0.55 || n.heat > 0.3)) {
          ctx.globalAlpha = Math.min(1, (depth - 0.45) * 2 + n.heat) * 0.85;
          ctx.fillStyle = n.heat > 0.3 ? colors.ink : colors.muted;
          ctx.fillText(n.label, p.x + 8, p.y + 4);
        }
      }
      ctx.globalAlpha = 1;

      if (!reduce) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      themeWatch.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={cn("h-full w-full cursor-grab touch-pan-y active:cursor-grabbing", className)}
    />
  );
}
