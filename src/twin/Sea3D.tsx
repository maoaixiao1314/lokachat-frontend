/**
 * 识海, in three dimensions: the same rows as the cross-section, in a sea you can turn.
 *
 * Height is still depth -- the frontier on top, the seabed at the bottom -- so turning it never
 * changes what a position means. Each region takes its own direction around the vertical axis,
 * so a region is a column of the sea that runs from the episodes in it down to the patterns it
 * sank into. Nothing is generated: one dot per node, one line per edge.
 *
 * Projection, depth sorting and drift follow memory-sea's canvas renderer (MIT,
 * github.com/asdfd3/3d-memory-sea): rotate about Y then X, divide by depth, draw far to near.
 */
import React, { useEffect, useRef } from "react";
import type { Sea, SeaNode } from "../api/twin";
import { bi, tr } from "../i18n";

const FOCAL = 900;
const HEIGHT = 460;
/** Height of each layer in world units. Up the screen is negative. */
const LAYER_Y: Record<string, number> = { frontier: -230, "1": -120, "2": 0, "3": 115, "4": 215 };
export const SEA_BAND_NAME = bi({
  frontier: ["待补信息", "Open questions"], "1": ["经历与约定", "Experiences and promises"],
  "2": ["实体与事实", "Entities and facts"], "3": ["习惯与倾向", "Habits and tendencies"],
  "4": ["核心准则", "Core principles"],
});
const ORIGIN_VAR: Record<string, string> = {
  owner_said: "--listen", owner_material: "--speak", research: "--busy", inferred: "--think",
  system: "--muted",
};
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

function hash(text: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

type P3 = SeaNode & { wx: number; wy: number; wz: number; phase: number; size: number };

function place(sea: Sea): P3[] {
  // Each region gets an arc of the circle in proportion to its size, so one large region is a
  // broad column rather than a spike, and the sea does not lean to one side.
  const total = Math.max(1, sea.nodes.length);
  const arcs = new Map<string, [number, number]>();
  let start = 0;
  for (const r of sea.regions) {
    const width = Math.max(0.5, (Math.PI * 2 * r.size) / total);
    arcs.set(r.name, [start, width]);
    start += width;
  }
  const angleOf = (n: SeaNode) => {
    const arc = n.region ? arcs.get(n.region) : undefined;
    if (arc) return arc[0] + (0.1 + 0.8 * hash(n.node_id, 5)) * arc[1];
    return start + hash(n.node_id, 3) * Math.max(1, Math.PI * 2 - start) + GOLDEN;
  };
  return sea.nodes.map((n) => {
    const layer = String(n.layer);
    const a = angleOf(n);
    // The seabed is the core: what someone holds as their own sits close to the axis.
    const reach = layer === "4" ? 30 + hash(n.node_id, 9) * 90 : 70 + hash(n.node_id, 9) * 190;
    const size = n.kind === "gap"
      ? 2.5 + 5 * Math.min(1, Number(n.attrs.priority ?? 0.2) * 1.5)
      : 2.5 + Math.min(7, Math.sqrt(Math.max(1, n.stability)) * 1.3);
    return {
      ...n,
      wx: Math.cos(a) * reach,
      wz: Math.sin(a) * reach,
      wy: (LAYER_Y[layer] ?? 0) + (hash(n.node_id, 7) - 0.5) * 46,
      phase: hash(n.node_id, 11) * Math.PI * 2,
      size,
    };
  });
}

export default function Sea3D({ sea, lit, chosen, picked, onPick, showFrontier, focusNodes, labelNode }: {
  sea: Sea;
  lit: Set<string>;
  chosen: Set<string>;
  picked: string | null;
  onPick: (nodeId: string) => void;
  showFrontier: boolean;
  focusNodes?: ReadonlySet<string>;
  labelNode: (node: SeaNode) => string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  // Everything the animation reads lives in refs, so a new sea does not restart the camera.
  const points = useRef<P3[]>([]);
  const state = useRef({ lit, chosen, picked, edges: sea.edges, showFrontier, focusNodes, labelNode });
  const cam = useRef({ yaw: 0.6, pitch: 0.32, dist: 1150, dragging: false, hover: false, moved: 0, lx: 0, ly: 0 });
  const screen = useRef(new Map<string, { x: number; y: number; r: number }>());
  const pickRef = useRef(onPick);

  useEffect(() => {
    points.current = place(sea);
  }, [sea]);
  state.current = { lit, chosen, picked, edges: sea.edges, showFrontier, focusNodes, labelNode };
  pickRef.current = onPick;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const css = getComputedStyle(canvas);
    const color = (name: string) => css.getPropertyValue(name).trim() || "#8190a4";
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = canvas.clientWidth;
    let raf = 0;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(HEIGHT * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const project = (x: number, y: number, z: number) => {
      const c = cam.current;
      const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
      const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      const y1 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp;
      const depth = c.dist + z2;
      const f = FOCAL * Math.min(1, width / 555) / Math.max(120, depth);
      return { x: width / 2 + x1 * f, y: HEIGHT / 2 + 10 + y1 * f, f, depth };
    };

    const frame = (t: number) => {
      const c = cam.current;
      // It turns on its own only while nobody is pointing at it: a dot you are reaching for
      // should not slide out from under the cursor.
      if (!c.dragging && !c.hover && !still) c.yaw += 0.0012;
      ctx.clearRect(0, 0, width, HEIGHT);
      const { lit: litNow, chosen: chosenNow, picked: pickedNow, edges, showFrontier, focusNodes, labelNode } = state.current;
      const drift = still ? 0 : 1;

      // The layers as faint rings, so depth reads even where a layer is still empty.
      ctx.lineWidth = 1;
      for (const [layer, y] of Object.entries(LAYER_Y)) {
        if (layer === "frontier" && !showFrontier) continue;
        const r = layer === "4" ? 130 : 270;
        ctx.beginPath();
        let leftmost = { x: Infinity, y: 0 };
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * Math.PI * 2;
          const p = project(Math.cos(a) * r, y, Math.sin(a) * r);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
          if (p.x < leftmost.x) leftmost = p;
        }
        ctx.setLineDash(layer === "frontier" ? [5, 4] : []);
        ctx.strokeStyle = layer === "frontier" ? "rgba(242,201,137,0.45)" : "rgba(155,188,231,0.21)";
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = layer === "frontier" ? "#efd7a8" : "#bed0e8";
        ctx.font = "10.5px 'Noto Sans SC', 'PingFang SC', system-ui, sans-serif";
        ctx.fillText(SEA_BAND_NAME[layer as keyof typeof SEA_BAND_NAME], Math.max(6, leftmost.x - 70), leftmost.y + 4);
      }

      const pos = new Map<string, { x: number; y: number; f: number; depth: number }>();
      for (const p of points.current) {
        if (p.layer === "frontier" && !showFrontier) continue;
        pos.set(p.node_id, project(
          p.wx + Math.sin(t / 3200 + p.phase) * 5 * drift,
          p.wy + Math.cos(t / 4100 + p.phase) * 3 * drift,
          p.wz + Math.sin(t / 2700 + p.phase * 1.3) * 5 * drift,
        ));
      }

      for (const e of edges) {
        if (focusNodes && !(focusNodes.has(e.src) && focusNodes.has(e.dst))) continue;
        const a = pos.get(e.src), b = pos.get(e.dst);
        if (!a || !b) continue;
        const hot = litNow.has(e.src) && litNow.has(e.dst);
        const near = (a.f + b.f) / 2;
        ctx.strokeStyle = hot
          ? `rgba(120,175,255,${Math.min(0.9, 0.5 * near + 0.3)})`
          : `rgba(156,192,255,${Math.min(0.4, (0.05 + 0.25 * e.weight) * near)})`;
        ctx.lineWidth = hot ? 1.4 : 0.7;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // Far to near, so what is in front covers what is behind.
      const order = [...points.current].sort(
        (a, b) => (pos.get(b.node_id)?.depth ?? 0) - (pos.get(a.node_id)?.depth ?? 0));
      screen.current = new Map();
      // Labels: the chosen, the picked, values, and the largest few -- and never on top of one
      // already drawn. Nearest first, so the one in front keeps its name.
      const labelled = new Set(
        [...points.current].sort((a, b) => b.size - a.size).slice(0, 6).map((p) => p.node_id));
      const taken: { x: number; y: number; w: number }[] = [];
      const labels: { id: string; text: string; x: number; y: number; r: number; a: number;
                      depth: number; must: boolean }[] = [];
      for (const p of order) {
        const s = pos.get(p.node_id);
        if (!s) continue;
        const r = Math.max(1.5, p.size * s.f);
        screen.current.set(p.node_id, { x: s.x, y: s.y, r });
        const withinFocus = !focusNodes || focusNodes.has(p.node_id) || p.node_id === pickedNow;
        const faded = p.state === "dormant" || p.state === "waiting";
        const gone = p.state === "archived" || p.state === "closed";
        ctx.globalAlpha = (gone || !withinFocus ? 0.2 : faded ? 0.4 : 0.95) * Math.min(1, 0.45 + s.f * 0.6);
        const fill = color(ORIGIN_VAR[p.origin] ?? "--muted");
        const glow = chosenNow.has(p.node_id) || pickedNow === p.node_id;
        if (glow || litNow.has(p.node_id)) {
          ctx.shadowColor = "rgba(120,175,255,0.9)";
          ctx.shadowBlur = glow ? 14 : 7;
        }
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        if (p.state === "candidate") {
          ctx.setLineDash([2, 2]);
          ctx.strokeStyle = fill;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (glow) {
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.shadowBlur = 0;
        if (glow || (withinFocus && (p.kind === "value" || labelled.has(p.node_id) || focusNodes?.has(p.node_id)))) {
          labels.push({ id: p.node_id, text: labelNode(p), x: s.x, y: s.y, r,
                        a: Math.min(1, 0.4 + s.f * 0.7), depth: s.depth, must: glow });
        }
      }
      ctx.font = "10.5px 'Noto Sans SC', 'PingFang SC', system-ui, sans-serif";
      ctx.fillStyle = "#e8eef6";
      // The picked and the recalled are always named; the rest only where the name covers
      // neither another name nor another dot.
      const dots = [...screen.current.entries()];
      for (const l of labels.sort((a, b) => Number(b.must) - Number(a.must) || a.depth - b.depth)) {
        const w = ctx.measureText(l.text).width + 4;
        const clashes = (x: number, y: number) =>
          taken.some((t) => x < t.x + t.w && t.x < x + w && Math.abs(t.y - y) < 13)
          || dots.some(([id, d]) => id !== l.id && d.x + d.r > x && d.x - d.r < x + w
                       && Math.abs(d.y - (y - 4)) < d.r + 6);
        // Right of the dot, left of it, above, below: the first place that is free.
        const spots: [number, number][] = [
          [l.x + l.r + 3, l.y + 4], [l.x - l.r - 3 - w, l.y + 4],
          [l.x - w / 2, l.y - l.r - 5], [l.x - w / 2, l.y + l.r + 13],
        ];
        const spot = spots.find(([x, y]) => !clashes(x, y));
        if (!spot && !l.must) continue;
        const [x, y] = spot ?? spots[0];
        taken.push({ x, y, w });
        ctx.globalAlpha = l.a;
        ctx.fillText(l.text, x, y);
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const down = (e: PointerEvent) => {
      const c = cam.current;
      c.dragging = true;
      c.moved = 0;
      c.lx = e.clientX;
      c.ly = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const c = cam.current;
      if (!c.dragging) return;
      const dx = e.clientX - c.lx, dy = e.clientY - c.ly;
      c.moved += Math.abs(dx) + Math.abs(dy);
      c.yaw += dx * 0.006;
      c.pitch = Math.max(-1.2, Math.min(1.2, c.pitch + dy * 0.005));
      c.lx = e.clientX;
      c.ly = e.clientY;
    };
    const up = (e: PointerEvent) => {
      const c = cam.current;
      c.dragging = false;
      if (c.moved > 5) return;          // a drag, not a click
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      let best: string | null = null;
      let bestD = Infinity;
      for (const [id, s] of screen.current) {
        const d = Math.hypot(s.x - mx, s.y - my);
        if (d <= s.r + 6 && d < bestD) {
          best = id;
          bestD = d;
        }
      }
      if (best) pickRef.current(best);
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const c = cam.current;
      c.dist = Math.max(380, Math.min(1800, c.dist * (e.deltaY > 0 ? 1.08 : 0.93)));
    };
    const enter = () => { cam.current.hover = true; };
    const leave = () => { cam.current.hover = false; };
    canvas.addEventListener("pointerenter", enter);
    canvas.addEventListener("pointerleave", leave);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    const cancel = () => { cam.current.dragging = false; };
    canvas.addEventListener("pointercancel", cancel);
    canvas.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("pointerenter", enter);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", cancel);
      canvas.removeEventListener("wheel", wheel);
    };
  }, []);

  return (
    <canvas ref={ref} className="sea-3d" style={{ height: HEIGHT }}
            aria-label={tr("识海三维视图：拖动旋转，滚轮缩放，点一个点看它从哪来", "3D memory view: drag to rotate, scroll to zoom, click a dot to see where it came from")} />
  );
}
