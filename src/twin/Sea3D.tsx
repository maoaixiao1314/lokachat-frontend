/**
 * 3D Memory Star-Sea — Three.js WebGL 15-Dimension Celestial Mind Map
 *
 * Scales effortlessly from 10 to 1,000+ memories using:
 *   - Single-draw-call THREE.InstancedMesh for star cores + density-aware flare scaling
 *   - 1,400-particle swirling cosmic dust disc & 1,000-star deep-space backdrop
 *   - 4-point astronomical star-flare sprites + luminous Central Mind Core
 *   - Curved 3D QuadraticBezier constellation arcs + animated recall light pulses
 *   - Interactive Timeline Auto-Play Growth animation (watch your Twin bloom over time)
 *   - Live Chat-to-3D Recall Focus (camera flies directly to the memories behind a reply)
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Sea, SeaNode } from "../api/twin";
import { bi, tr } from "../i18n";

export const SEA_BAND_NAME = bi({
  frontier: ["待补信息", "Open questions"],
  "1": ["经历与约定", "Experiences & promises"],
  "2": ["实体与事实", "Work & facts"],
  "3": ["习惯与倾向", "Habits & decisions"],
  "4": ["核心准则", "Values"],
});

export type DimKey =
  | "moral_values"
  | "personal_values"
  | "personality"
  | "decision_style"
  | "risk_preferences"
  | "cognitive_style"
  | "conflict_style"
  | "emotional_patterns"
  | "motivations"
  | "behavioral_patterns"
  | "life_goals"
  | "social_relationships"
  | "social_preferences"
  | "socioeconomic_state"
  | "demographics";

export type DimFilter = "all" | DimKey;

export interface DimMeta {
  key: DimKey;
  zh: string;
  en: string;
  color: string;
  shell: "core" | "mid" | "outer";
  cx: number;
  cy: number;
  cz: number;
}

function shellPos(radius: number, idx: number, total: number, elevScale: number, phaseOffset: number) {
  const angle = (idx / total) * Math.PI * 2 + phaseOffset;
  const elev = total <= 3
    ? (idx === 0 ? -0.24 : idx === 1 ? 0.24 : 0) * elevScale
    : Math.sin(idx * 2.15 + phaseOffset) * elevScale;
  const rHoriz = Math.sqrt(Math.max(0.28, 1 - elev * elev)) * radius;
  return {
    cx: Math.round(Math.cos(angle) * rHoriz),
    cy: Math.round(elev * radius * 0.78),
    cz: Math.round(Math.sin(angle) * rHoriz),
  };
}

export const DIMENSIONS: DimMeta[] = [
  // Inner Core — Warm Starlight Gold / Amber / Rose-Gold
  { key: "moral_values",         zh: "道德底线", en: "Principles",       color: "#f5d07a", shell: "core",  ...shellPos(58, 0, 3, 0.42, 0.25) },
  { key: "personal_values",      zh: "个人价值", en: "Values",           color: "#f0a868", shell: "core",  ...shellPos(58, 1, 3, 0.42, 0.25) },
  { key: "personality",          zh: "性格特质", en: "Personality",      color: "#e892a8", shell: "core",  ...shellPos(58, 2, 3, 0.42, 0.25) },

  // Middle Shell — Luminous Sapphire / Ice-Azure / Periwinkle / Aurora-Teal
  { key: "decision_style",       zh: "决策风格", en: "Decision style",   color: "#7cb8ff", shell: "mid",   ...shellPos(144, 0, 7, 0.46, 0.45) },
  { key: "risk_preferences",     zh: "风险偏好", en: "Risk attitude",    color: "#67d5f5", shell: "mid",   ...shellPos(144, 1, 7, 0.46, 0.45) },
  { key: "cognitive_style",      zh: "认知风格", en: "Thinking style",   color: "#95a8ff", shell: "mid",   ...shellPos(144, 2, 7, 0.46, 0.45) },
  { key: "conflict_style",       zh: "冲突应对", en: "Conflict style",   color: "#b89eff", shell: "mid",   ...shellPos(144, 3, 7, 0.46, 0.45) },
  { key: "emotional_patterns",   zh: "情绪模式", en: "Emotions",         color: "#d99ce8", shell: "mid",   ...shellPos(144, 4, 7, 0.46, 0.45) },
  { key: "motivations",          zh: "内在动机", en: "Motivations",      color: "#6ee7c8", shell: "mid",   ...shellPos(144, 5, 7, 0.46, 0.45) },
  { key: "behavioral_patterns",  zh: "行为规律", en: "Habit rules",      color: "#5eead4", shell: "mid",   ...shellPos(144, 6, 7, 0.46, 0.45) },

  // Outer Constellation — Starlight Silver / Soft Iris / Mist-Blue / Pale Gold
  { key: "life_goals",           zh: "阶段目标", en: "Current goals",    color: "#86efda", shell: "outer", ...shellPos(220, 0, 5, 0.44, 0.90) },
  { key: "social_relationships", zh: "人际关系", en: "Key people",       color: "#a8a2ff", shell: "outer", ...shellPos(220, 1, 5, 0.44, 0.90) },
  { key: "social_preferences",   zh: "社交偏好", en: "Social style",     color: "#a5d4ff", shell: "outer", ...shellPos(220, 2, 5, 0.44, 0.90) },
  { key: "socioeconomic_state",  zh: "现实处境", en: "Constraints",      color: "#e9c88b", shell: "outer", ...shellPos(220, 3, 5, 0.44, 0.90) },
  { key: "demographics",         zh: "基础背景", en: "Background",       color: "#cbd5e1", shell: "outer", ...shellPos(220, 4, 5, 0.44, 0.90) },
];

export const DIM_BY_KEY: Record<DimKey, DimMeta> = Object.fromEntries(
  DIMENSIONS.map((d) => [d.key, d]),
) as Record<DimKey, DimMeta>;

const VALID_DIM_SET = new Set<string>(DIMENSIONS.map((d) => d.key));

export function dimensionOf(n: SeaNode): DimKey | "frontier" {
  if (n.kind === "gap" || n.layer === "frontier") return "frontier";
  const raw = typeof n.attrs?.dimension === "string" ? n.attrs.dimension : "";
  if (raw && VALID_DIM_SET.has(raw)) return raw as DimKey;

  if (n.kind === "value") {
    const text = `${n.label} ${n.summary}`.toLowerCase();
    if (/never|principle|ethic|evidence|honest|底线|原则|证据|绝不/.test(text)) return "moral_values";
    return "personal_values";
  }
  if (n.kind === "decisiontrait") return "decision_style";
  if (n.kind === "judgment") return "risk_preferences";
  if (n.kind === "tendency") return "cognitive_style";
  if (n.kind === "preference") return "social_preferences";
  if (n.kind === "habit") return "behavioral_patterns";
  if (n.kind === "mood") return "emotional_patterns";
  if (n.kind === "project" || n.kind === "promise") return "life_goals";
  if (n.kind === "person" || n.kind === "event") return "social_relationships";
  if (n.kind === "concept" || n.kind === "topic" || n.kind === "source") return "cognitive_style";
  return "demographics";
}

function hash(text: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

type P3 = SeaNode & {
  wx: number; wy: number; wz: number;
  phase: number; size: number;
  dim: DimKey | "frontier";
  ts: number;
};

function nodeTimestamp(n: SeaNode): number {
  const vf = typeof n.attrs?.valid_from === "string" ? Date.parse(n.attrs.valid_from) : NaN;
  if (!Number.isNaN(vf)) return vf;
  const cr = n.created_at ? Date.parse(n.created_at) : NaN;
  return Number.isNaN(cr) ? 0 : cr;
}

function place(sea: Sea): P3[] {
  const densitySpreadBoost = Math.min(1.45, Math.max(1, Math.sqrt(sea.nodes.length / 45)));
  return sea.nodes.map((n) => {
    const dim = dimensionOf(n);
    const a1 = hash(n.node_id, 3) * Math.PI * 2;
    const a2 = (hash(n.node_id, 7) - 0.5) * Math.PI;
    let wx = 0, wy = 0, wz = 0;

    if (dim === "frontier") {
      const r = 248 + hash(n.node_id, 9) * 32;
      wx = Math.cos(a1) * r;
      wz = Math.sin(a1) * r;
      wy = 128 + (hash(n.node_id, 13) - 0.5) * 24;
    } else {
      const meta = DIM_BY_KEY[dim];
      const spread = (meta.shell === "core" ? 26 : meta.shell === "mid" ? 38 : 44) * densitySpreadBoost;
      const r = 8 + Math.pow(hash(n.node_id, 9), 0.72) * spread;
      wx = meta.cx + Math.cos(a1) * Math.cos(a2) * r;
      wy = meta.cy + Math.sin(a2) * r * 0.74;
      wz = meta.cz + Math.sin(a1) * Math.cos(a2) * r;
    }

    const size = n.kind === "gap"
      ? 3.4 + 1.6 * Math.min(1, Number(n.attrs.priority ?? 0.2) * 1.5)
      : dim !== "frontier" && DIM_BY_KEY[dim].shell === "core"
        ? 3.8 + Math.min(1.8, Math.sqrt(Math.max(1, n.stability)) * 0.55)
        : 2.6 + Math.min(2.4, Math.sqrt(Math.max(1, n.stability)) * 0.58);

    return {
      ...n,
      wx, wy, wz,
      phase: hash(n.node_id, 11) * Math.PI * 2,
      size,
      dim,
      ts: nodeTimestamp(n),
    };
  });
}

function makeGlowTexture(softness = 2.4): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.18, "rgba(255,255,255,0.78)");
  grad.addColorStop(0.48, `rgba(255,255,255,${softness > 2 ? 0.14 : 0.24})`);
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function makeStarFlareTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const cx = 64, cy = 64;

  const rad = g.createRadialGradient(cx, cy, 0, cx, cy, 56);
  rad.addColorStop(0, "rgba(255,255,255,1)");
  rad.addColorStop(0.13, "rgba(255,255,255,0.86)");
  rad.addColorStop(0.32, "rgba(255,255,255,0.24)");
  rad.addColorStop(0.68, "rgba(255,255,255,0.04)");
  rad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = rad;
  g.fillRect(0, 0, 128, 128);

  g.save();
  g.globalCompositeOperation = "lighter";
  const hGrad = g.createLinearGradient(8, cy, 120, cy);
  hGrad.addColorStop(0, "rgba(255,255,255,0)");
  hGrad.addColorStop(0.45, "rgba(255,255,255,0.42)");
  hGrad.addColorStop(0.5, "rgba(255,255,255,0.85)");
  hGrad.addColorStop(0.55, "rgba(255,255,255,0.42)");
  hGrad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = hGrad;
  g.fillRect(8, cy - 1.2, 112, 2.4);

  const vGrad = g.createLinearGradient(cx, 14, cx, 114);
  vGrad.addColorStop(0, "rgba(255,255,255,0)");
  vGrad.addColorStop(0.45, "rgba(255,255,255,0.36)");
  vGrad.addColorStop(0.5, "rgba(255,255,255,0.78)");
  vGrad.addColorStop(0.55, "rgba(255,255,255,0.36)");
  vGrad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = vGrad;
  g.fillRect(cx - 1.1, 14, 2.2, 100);
  g.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

const DEFAULT_CAM_POS = new THREE.Vector3(215, 142, 405);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);

export default function Sea3D({
  sea,
  lit,
  chosen,
  picked,
  onPick,
  showFrontier,
  focusNodes,
  onClearFocus,
  labelNode,
}: {
  sea: Sea;
  lit: Set<string>;
  chosen: Set<string>;
  picked: string | null;
  onPick: (nodeId: string) => void;
  showFrontier: boolean;
  focusNodes?: ReadonlySet<string>;
  onClearFocus?: () => void;
  labelNode: (node: SeaNode) => string;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const [activeDim, setActiveDim] = useState<DimFilter>("all");
  const [timePct, setTimePct] = useState<number>(100);
  const [playing, setPlaying] = useState(false);
  const [movedCam, setMovedCam] = useState(false);

  const allPoints = useMemo(() => place(sea), [sea]);

  // Density-aware scaling keeps 500+ node seas sharp and uncrowded
  const densityScale = useMemo(
    () => Math.min(1, Math.pow(36 / Math.max(36, allPoints.length), 0.36)),
    [allPoints.length],
  );

  const timeBounds = useMemo(() => {
    const valid = allPoints.map((p) => p.ts).filter((t) => t > 0);
    if (valid.length < 2) return null;
    const min = Math.min(...valid);
    const max = Math.max(...valid);
    return max > min ? { min, max } : null;
  }, [allPoints]);

  // Smooth timeline auto-play animation
  useEffect(() => {
    if (!playing || !timeBounds) return;
    let rafId = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setTimePct((prev) => {
        const next = prev + dt * 11.5; // ~8.5 seconds for full growth bloom
        if (next >= 100) {
          setPlaying(false);
          return 100;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, timeBounds]);

  const togglePlay = () => {
    if (!timeBounds) return;
    if (playing) {
      setPlaying(false);
      return;
    }
    if (timePct >= 98) setTimePct(4);
    setPlaying(true);
  };

  const cutoffTs = useMemo(() => {
    if (!timeBounds || timePct >= 100) return Infinity;
    return timeBounds.min + ((timeBounds.max - timeBounds.min) * timePct) / 100;
  }, [timeBounds, timePct]);

  const dimCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of DIMENSIONS) counts[d.key] = 0;
    for (const p of allPoints) {
      if ((p.ts <= cutoffTs || p.ts === 0) && p.dim !== "frontier") {
        counts[p.dim] = (counts[p.dim] || 0) + 1;
      }
    }
    return counts;
  }, [allPoints, cutoffTs]);

  const populatedDimsCount = useMemo(
    () => DIMENSIONS.filter((d) => (dimCounts[d.key] || 0) > 0).length,
    [dimCounts],
  );

  const visibleCount = useMemo(
    () => allPoints.filter((p) => (p.ts <= cutoffTs || p.ts === 0) && (activeDim === "all" || p.dim === activeDim)).length,
    [allPoints, cutoffTs, activeDim],
  );

  const liveRef = useRef({
    lit, chosen, picked, showFrontier, focusNodes, labelNode, activeDim, cutoffTs, dimCounts, densityScale,
  });
  liveRef.current = {
    lit, chosen, picked, showFrontier, focusNodes, labelNode, activeDim, cutoffTs, dimCounts, densityScale,
  };

  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  const flyRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  // Auto-fly camera to recalled cluster whenever Chat-to-3D focusNodes activates
  useEffect(() => {
    if (!focusNodes || focusNodes.size === 0) return;
    const matched = allPoints.filter((p) => focusNodes.has(p.node_id));
    if (matched.length === 0) return;
    const center = new THREE.Vector3();
    for (const m of matched) center.add(new THREE.Vector3(m.wx, m.wy, m.wz));
    center.divideScalar(matched.length);
    const dir = center.length() > 1 ? center.clone().normalize() : new THREE.Vector3(0.4, 0.3, 1).normalize();
    flyRef.current = {
      pos: center.clone().addScaledVector(dir, 215).add(new THREE.Vector3(0, 52, 0)),
      target: center,
    };
    setActiveDim("all");
    setTimePct(100);
    setPlaying(false);
    setMovedCam(true);
  }, [focusNodes, allPoints]);

  const resetCamera = () => {
    setActiveDim("all");
    setMovedCam(false);
    onClearFocus?.();
    flyRef.current = { pos: DEFAULT_CAM_POS.clone(), target: DEFAULT_TARGET.clone() };
  };

  const selectDimension = (next: DimFilter) => {
    onClearFocus?.();
    const resolved = activeDim === next && next !== "all" ? "all" : next;
    setActiveDim(resolved);
    if (resolved === "all") {
      setMovedCam(false);
      flyRef.current = { pos: DEFAULT_CAM_POS.clone(), target: DEFAULT_TARGET.clone() };
      return;
    }
    setMovedCam(true);
    const meta = DIM_BY_KEY[resolved];
    const center = new THREE.Vector3(meta.cx, meta.cy, meta.cz);
    const outDir = center.length() > 1 ? center.clone().normalize() : new THREE.Vector3(0.5, 0.3, 1).normalize();
    const camPos = center.clone().addScaledVector(outDir, 185).add(new THREE.Vector3(0, 44, 0));
    flyRef.current = { pos: camPos, target: center };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    const overlay = overlayRef.current;
    if (!canvas || !stage || !overlay) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050814, 0.00068);

    const camera = new THREE.PerspectiveCamera(44, 1, 1, 2600);
    camera.position.copy(DEFAULT_CAM_POS);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enablePan = false;
    controls.minDistance = 115;
    controls.maxDistance = 860;
    controls.autoRotate = !reduceMotion;
    controls.autoRotateSpeed = 0.38;

    const onControlStart = () => {
      flyRef.current = null;
      setMovedCam(true);
    };
    controls.addEventListener("start", onControlStart);

    const glowTex = makeGlowTexture(2.6);
    const nebulaTex = makeGlowTexture(1.55);
    const starFlareTex = makeStarFlareTexture();

    // 1. Deep-space background starfield (1,000 distant stars)
    const starCount = 1000;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const starPalette = [
      new THREE.Color("#e2e8f0"),
      new THREE.Color("#bfdbfe"),
      new THREE.Color("#ddd6fe"),
      new THREE.Color("#fde68a"),
    ];
    for (let i = 0; i < starCount; i++) {
      const u = hash(`su_${i}`, 11) * 2 - 1;
      const th = hash(`st_${i}`, 23) * Math.PI * 2;
      const r = 480 + hash(`sr_${i}`, 37) * 680;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      starPos[i * 3] = s * Math.cos(th) * r;
      starPos[i * 3 + 1] = u * r;
      starPos[i * 3 + 2] = s * Math.sin(th) * r;
      const c = starPalette[i % starPalette.length];
      const br = 0.35 + hash(`sb_${i}`, 47) * 0.65;
      starCol[i * 3] = c.r * br;
      starCol[i * 3 + 1] = c.g * br;
      starCol[i * 3 + 2] = c.b * br;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute("color", new THREE.BufferAttribute(starCol, 3));
    const starMat = new THREE.PointsMaterial({
      size: 4.2,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      map: glowTex,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // 2. Volumetric Swirling Cosmic Dust Disc (1,400 particles along the 3 shells)
    const dustCount = 1400;
    const dustPos = new Float32Array(dustCount * 3);
    const dustCol = new Float32Array(dustCount * 3);
    const cGold = new THREE.Color("#f5d07a");
    const cAzure = new THREE.Color("#7cb8ff");
    const cSilver = new THREE.Color("#cbd5e1");
    for (let i = 0; i < dustCount; i++) {
      const pick = hash(`dp_${i}`, 5);
      const baseR = pick < 0.22 ? 58 : pick < 0.64 ? 144 : 220;
      const r = baseR + (hash(`dr_${i}`, 19) - 0.5) * (pick < 0.22 ? 38 : 66);
      const th = hash(`dt_${i}`, 29) * Math.PI * 2;
      const y = (hash(`dy_${i}`, 41) - 0.5) * (pick < 0.22 ? 42 : 76);
      dustPos[i * 3] = Math.cos(th) * r;
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = Math.sin(th) * r;
      const baseC = pick < 0.22 ? cGold : pick < 0.64 ? cAzure : cSilver;
      const br = 0.28 + hash(`db_${i}`, 53) * 0.55;
      dustCol[i * 3] = baseC.r * br;
      dustCol[i * 3 + 1] = baseC.g * br;
      dustCol[i * 3 + 2] = baseC.b * br;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute("color", new THREE.BufferAttribute(dustCol, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 2.8,
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      map: glowTex,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dustDisc = new THREE.Points(dustGeo, dustMat);
    scene.add(dustDisc);

    // 3. Central Mind Core
    const mindCoreGeo = new THREE.SphereGeometry(7.0, 24, 24);
    const mindCoreMat = new THREE.MeshBasicMaterial({
      color: 0xeef5ff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mindCore = new THREE.Mesh(mindCoreGeo, mindCoreMat);
    scene.add(mindCore);

    const mindHaloMat = new THREE.SpriteMaterial({
      map: starFlareTex,
      color: new THREE.Color("#f5d07a"),
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mindHalo = new THREE.Sprite(mindHaloMat);
    mindHalo.scale.set(54, 54, 1);
    scene.add(mindHalo);

    // 4. Three Concentric Orbital Shells
    const shellRings: { geo: THREE.BufferGeometry; mat: THREE.LineBasicMaterial }[] = [];
    const ringSpecs = [
      { r: 60,  color: 0xf5d07a, op: 0.24, tiltX: 0.08,  tiltZ: 0.05 },
      { r: 146, color: 0x7cb8ff, op: 0.18, tiltX: -0.10, tiltZ: 0.06 },
      { r: 222, color: 0x94a3b8, op: 0.13, tiltX: 0.06,  tiltZ: -0.08 },
      { r: 146, color: 0x7cb8ff, op: 0.07, tiltX: Math.PI * 0.48, tiltZ: 0.22 },
    ];
    for (const sp of ringSpecs) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 112; i++) {
        const a = (i / 112) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * sp.r, 0, Math.sin(a) * sp.r));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: sp.color, transparent: true, opacity: sp.op });
      const line = new THREE.Line(geo, mat);
      line.rotation.set(sp.tiltX, 0, sp.tiltZ);
      scene.add(line);
      shellRings.push({ geo, mat });
    }

    // 5. 15-Dimension Subtle Nebula Halos
    const dimNebulae = new Map<DimKey, THREE.Sprite>();
    for (const meta of DIMENSIONS) {
      const mat = new THREE.SpriteMaterial({
        map: nebulaTex,
        color: new THREE.Color(meta.color),
        transparent: true,
        opacity: 0.10,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(meta.cx, meta.cy, meta.cz);
      const scale = meta.shell === "core" ? 70 : meta.shell === "mid" ? 86 : 94;
      sprite.scale.set(scale, scale, 1);
      scene.add(sprite);
      dimNebulae.set(meta.key, sprite);
    }

    // 6. High-Performance Batched Star Nodes:
    //    - ONE InstancedMesh renders all standard star cores in a single GPU draw call (scales to 1,000+ memories!)
    //    - ONE InstancedMesh (invisible) handles raycasting for all standard stars cleanly via hit.instanceId
    //    - Frontier / candidate stars use lightweight wireframe octahedrons
    const unitSphere = new THREE.SphereGeometry(1, 16, 16);
    const hitSphere = new THREE.SphereGeometry(2.5, 10, 10);
    const frontierGeo = new THREE.OctahedronGeometry(1.35, 0);

    const pickRingGeo = new THREE.TorusGeometry(2.7, 0.15, 10, 48);
    const pickRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
    });
    const pickRing = new THREE.Mesh(pickRingGeo, pickRingMat);
    pickRing.visible = false;
    scene.add(pickRing);

    type NodeObj = {
      p: P3;
      isFrontier: boolean;
      instanceIndex: number; // >=0 for InstancedMesh regular nodes, -1 for frontier
      frontierMesh: THREE.Mesh | null;
      frontierMat: THREE.MeshBasicMaterial | null;
      flare: THREE.Sprite;
      flareMat: THREE.SpriteMaterial;
      basePos: THREE.Vector3;
      curPos: THREE.Vector3;
      baseColor: THREE.Color;
      visible: boolean;
    };

    const regularPoints = allPoints.filter((p) => !(p.dim === "frontier" || p.state === "candidate"));
    const instMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const starInstMesh = new THREE.InstancedMesh(unitSphere, instMat, Math.max(1, regularPoints.length));
    starInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(starInstMesh);

    const hitInstMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitInstMesh = new THREE.InstancedMesh(hitSphere, hitInstMat, Math.max(1, regularPoints.length));
    hitInstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(hitInstMesh);

    const nodeObjs: NodeObj[] = [];
    const regularByInstance: NodeObj[] = [];
    const nodeById = new Map<string, NodeObj>();
    const frontierPickables: THREE.Object3D[] = [];

    for (const p of allPoints) {
      const isFrontier = p.dim === "frontier" || p.state === "candidate";
      const colorHex = p.dim === "frontier" ? "#f5c56b" : DIM_BY_KEY[p.dim].color;
      const color = new THREE.Color(colorHex);
      const basePos = new THREE.Vector3(p.wx, p.wy, p.wz);
      const curPos = basePos.clone();

      let instanceIndex = -1;
      let frontierMesh: THREE.Mesh | null = null;
      let frontierMat: THREE.MeshBasicMaterial | null = null;

      if (isFrontier) {
        frontierMat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.92,
          wireframe: true,
        });
        frontierMesh = new THREE.Mesh(frontierGeo, frontierMat);
        frontierMesh.position.copy(basePos);
        frontierMesh.scale.setScalar(p.size);
        frontierMesh.userData.nodeId = p.node_id;
        scene.add(frontierMesh);
        frontierPickables.push(frontierMesh);
      } else {
        instanceIndex = regularByInstance.length;
      }

      const flareMat = new THREE.SpriteMaterial({
        map: isFrontier ? glowTex : starFlareTex,
        color,
        transparent: true,
        opacity: isFrontier ? 0.34 : 0.80,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flare = new THREE.Sprite(flareMat);
      flare.position.copy(basePos);
      scene.add(flare);

      const obj: NodeObj = {
        p,
        isFrontier,
        instanceIndex,
        frontierMesh,
        frontierMat,
        flare,
        flareMat,
        basePos,
        curPos,
        baseColor: color.clone().lerp(new THREE.Color("#ffffff"), 0.62),
        visible: true,
      };
      nodeObjs.push(obj);
      nodeById.set(p.node_id, obj);
      if (!isFrontier) regularByInstance.push(obj);
    }

    // 7. Curved 3D Constellation Links + Animated Recall Pulses
    type EdgeObj = {
      src: string;
      dst: string;
      weight: number;
      curve: THREE.QuadraticBezierCurve3;
      line: THREE.Line;
      mat: THREE.LineBasicMaterial;
      geo: THREE.BufferGeometry;
    };
    const edgeObjs: EdgeObj[] = [];
    for (const e of sea.edges) {
      const a = nodeById.get(e.src);
      const b = nodeById.get(e.dst);
      if (!a || !b) continue;
      const mid = a.basePos.clone().add(b.basePos).multiplyScalar(0.5);
      const lift = Math.max(18, a.basePos.distanceTo(b.basePos) * 0.17);
      if (mid.length() > 1) mid.addScaledVector(mid.clone().normalize(), lift);
      else mid.y += lift;

      const curve = new THREE.QuadraticBezierCurve3(a.basePos.clone(), mid, b.basePos.clone());
      const pts = curve.getPoints(24);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: 0x7cb8ff,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      edgeObjs.push({ src: e.src, dst: e.dst, weight: e.weight, curve, line, mat, geo });
    }

    const pulsePositions = new Float32Array(Math.max(1, edgeObjs.length) * 3);
    const pulseColors = new Float32Array(Math.max(1, edgeObjs.length) * 3);
    const pulseGeo = new THREE.BufferGeometry();
    pulseGeo.setAttribute("position", new THREE.BufferAttribute(pulsePositions, 3));
    pulseGeo.setAttribute("color", new THREE.BufferAttribute(pulseColors, 3));
    const pulseMat = new THREE.PointsMaterial({
      size: 11,
      vertexColors: true,
      map: starFlareTex,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pulsePoints = new THREE.Points(pulseGeo, pulseMat);
    scene.add(pulsePoints);

    // 8. Crisp Retina DOM Overlay Labels
    overlay.innerHTML = "";
    const dimLabelEls = new Map<DimKey, HTMLDivElement>();
    for (const meta of DIMENSIONS) {
      const el = document.createElement("div");
      el.className = "t-sea-dim-tag";
      el.style.color = meta.color;
      el.style.display = "none";
      overlay.appendChild(el);
      dimLabelEls.set(meta.key, el);
    }

    const nodeLabelEls = new Map<string, HTMLDivElement>();
    for (const p of allPoints) {
      const el = document.createElement("div");
      el.className = "t-sea-node-tag";
      el.style.display = "none";
      overlay.appendChild(el);
      nodeLabelEls.set(p.node_id, el);
    }

    // 9. Raycaster Hover & Click (supports InstancedMesh + Frontier meshes)
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let hoveredId: string | null = null;
    let pointerInside = false;
    let pointerDownPos = { x: 0, y: 0 };

    const hitTest = (clientX: number, clientY: number): string | null => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);

      const targets: THREE.Object3D[] = [hitInstMesh, ...frontierPickables];
      const hits = raycaster.intersectObjects(targets, false);
      for (const h of hits) {
        if (h.object === hitInstMesh && typeof h.instanceId === "number") {
          const obj = regularByInstance[h.instanceId];
          if (obj?.visible) return obj.p.node_id;
        } else if (h.object.visible && typeof h.object.userData.nodeId === "string") {
          return h.object.userData.nodeId;
        }
      }
      return null;
    };

    const onMove = (e: PointerEvent) => {
      const hit = hitTest(e.clientX, e.clientY);
      hoveredId = hit;
      canvas.style.cursor = hit ? "pointer" : "grab";
    };
    const onDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 6) return;
      const hit = hitTest(e.clientX, e.clientY);
      if (hit) pickRef.current(hit);
    };
    const onEnter = () => { pointerInside = true; };
    const onLeave = () => {
      pointerInside = false;
      hoveredId = null;
    };

    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointerenter", onEnter);
    canvas.addEventListener("pointerleave", onLeave);

    let width = stage.clientWidth;
    let height = stage.clientHeight;
    const resize = () => {
      width = Math.max(1, stage.clientWidth);
      height = Math.max(1, stage.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    resize();

    const projV = new THREE.Vector3();
    const tmpPulsePos = new THREE.Vector3();
    const radialOut = new THREE.Vector3();
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const dimDark = new THREE.Color("#172033");
    const hotColor = new THREE.Color("#93c5fd");
    const recallGold = new THREE.Color("#f5d07a");
    const calmPulseColor = new THREE.Color("#dbeafe");
    const baseEdgeColor = new THREE.Color("#6085b8");

    let raf = 0;
    let running = true;
    const t0 = performance.now();

    const animate = (now: number) => {
      if (!running) return;
      if (document.hidden) {
        raf = requestAnimationFrame(animate);
        return;
      }
      const t = (now - t0) / 1000;
      const {
        lit: litNow, chosen: chosenNow, picked: pickedNow, showFrontier: showF,
        focusNodes: fNodes, labelNode: getLabel, activeDim: dimFilter, cutoffTs: cutoff,
        dimCounts: counts, densityScale: dScale,
      } = liveRef.current;

      const hasRecallFocus = Boolean(fNodes && fNodes.size > 0);

      if (flyRef.current) {
        camera.position.lerp(flyRef.current.pos, 0.08);
        controls.target.lerp(flyRef.current.target, 0.08);
        if (
          camera.position.distanceTo(flyRef.current.pos) < 2 &&
          controls.target.distanceTo(flyRef.current.target) < 1
        ) {
          flyRef.current = null;
        }
      }

      controls.autoRotate = !reduceMotion && dimFilter === "all" && !hasRecallFocus && !pointerInside && !flyRef.current;
      controls.update();

      if (!reduceMotion) {
        starField.rotation.y = t * 0.01;
        dustDisc.rotation.y = t * 0.026;
        const pulse = 1 + Math.sin(t * 1.6) * 0.08;
        mindCore.scale.setScalar(pulse);
        mindHalo.scale.set(52 * pulse, 52 * pulse, 1);
      }

      for (const meta of DIMENSIONS) {
        const sprite = dimNebulae.get(meta.key);
        if (!sprite) continue;
        const cnt = counts[meta.key] || 0;
        const focused = !hasRecallFocus && (dimFilter === "all" || dimFilter === meta.key);
        sprite.material.opacity = !focused ? 0.018 : cnt > 0 ? (dimFilter === meta.key ? 0.22 : 0.095) : 0.03;
      }

      let selectedNodeObj: NodeObj | null = null;
      const drift = reduceMotion ? 0 : 1;

      for (const obj of nodeObjs) {
        const { p, basePos, curPos, flare, flareMat, frontierMesh, frontierMat } = obj;
        const timeVisible = p.ts <= cutoff || p.ts === 0;
        const frontierOk = p.dim !== "frontier" || showF;
        obj.visible = timeVisible && frontierOk;

        if (!obj.visible) {
          flare.visible = false;
          if (frontierMesh) frontierMesh.visible = false;
          if (obj.instanceIndex >= 0) {
            dummy.position.set(99999, 99999, 99999);
            dummy.scale.setScalar(0.0001);
            dummy.updateMatrix();
            starInstMesh.setMatrixAt(obj.instanceIndex, dummy.matrix);
            hitInstMesh.setMatrixAt(obj.instanceIndex, dummy.matrix);
          }
          continue;
        }

        curPos.set(
          basePos.x + Math.sin(t * 0.45 + p.phase) * 1.8 * drift,
          basePos.y + Math.cos(t * 0.38 + p.phase) * 1.5 * drift,
          basePos.z + Math.sin(t * 0.52 + p.phase * 1.3) * 1.8 * drift,
        );

        const inDim = dimFilter === "all" || p.dim === dimFilter;
        const withinFocus = inDim && (!hasRecallFocus || fNodes!.has(p.node_id) || p.node_id === pickedNow);
        const isRecalled = hasRecallFocus && fNodes!.has(p.node_id);
        const isPicked = pickedNow === p.node_id || hoveredId === p.node_id || chosenNow.has(p.node_id) || isRecalled;
        const isLit = litNow.has(p.node_id);
        const twinkle = reduceMotion ? 1 : 0.92 + 0.08 * Math.sin(t * 2.4 + p.phase);

        const coreRadius = p.size * dScale * (isPicked ? 1.42 : 1.0);
        flare.visible = true;
        flare.position.copy(curPos);
        flareMat.opacity = !withinFocus ? 0.04 : (isPicked ? 0.96 : isLit ? 0.84 : 0.66) * twinkle;
        const flareSpan = p.size * dScale * (isPicked ? 12.2 : 8.2) * twinkle;
        flare.scale.set(flareSpan, flareSpan, 1);

        if (frontierMesh && frontierMat) {
          frontierMesh.visible = true;
          frontierMesh.position.copy(curPos);
          frontierMesh.scale.setScalar(coreRadius);
          frontierMesh.rotation.y = t * 0.35 + p.phase;
          frontierMat.opacity = !withinFocus ? 0.14 : 0.92;
        } else if (obj.instanceIndex >= 0) {
          dummy.position.copy(curPos);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(coreRadius);
          dummy.updateMatrix();
          starInstMesh.setMatrixAt(obj.instanceIndex, dummy.matrix);

          dummy.scale.setScalar(Math.max(coreRadius * 1.35, 3.6));
          dummy.updateMatrix();
          hitInstMesh.setMatrixAt(obj.instanceIndex, dummy.matrix);

          tmpColor.copy(withinFocus ? (isRecalled ? recallGold : obj.baseColor) : dimDark);
          starInstMesh.setColorAt(obj.instanceIndex, tmpColor);
        }

        if (p.node_id === pickedNow || p.node_id === hoveredId) {
          selectedNodeObj = obj;
        }
      }

      starInstMesh.instanceMatrix.needsUpdate = true;
      hitInstMesh.instanceMatrix.needsUpdate = true;
      if (starInstMesh.instanceColor) starInstMesh.instanceColor.needsUpdate = true;

      if (selectedNodeObj) {
        pickRing.visible = true;
        pickRing.position.copy(selectedNodeObj.curPos);
        pickRing.scale.setScalar(selectedNodeObj.p.size * dScale * 1.25);
        pickRing.lookAt(camera.position);
        pickRing.rotation.z += 0.04;
      } else {
        pickRing.visible = false;
      }

      // Edges + glowing recall pulses (density-scaled opacity keeps 120+ edges airy and crisp)
      const edgeDensityAlpha = Math.min(1, Math.sqrt(30 / Math.max(30, edgeObjs.length)));
      for (let i = 0; i < edgeObjs.length; i++) {
        const e = edgeObjs[i];
        const a = nodeById.get(e.src);
        const b = nodeById.get(e.dst);
        const visible = Boolean(a?.visible && b?.visible);
        e.line.visible = visible;

        if (!visible || !a || !b) {
          pulsePositions[i * 3] = 99999;
          pulsePositions[i * 3 + 1] = 99999;
          pulsePositions[i * 3 + 2] = 99999;
          continue;
        }

        const bothRecall = hasRecallFocus && fNodes!.has(e.src) && fNodes!.has(e.dst);
        const touchRecall = hasRecallFocus && (fNodes!.has(e.src) || fNodes!.has(e.dst));
        const inDim = dimFilter === "all" || a.p.dim === dimFilter || b.p.dim === dimFilter;
        const hot = bothRecall
          || (litNow.has(e.src) && litNow.has(e.dst))
          || pickedNow === e.src || pickedNow === e.dst
          || hoveredId === e.src || hoveredId === e.dst;

        e.mat.color.copy(bothRecall ? recallGold : hot ? hotColor : baseEdgeColor);
        e.mat.opacity = bothRecall
          ? 0.85
          : hot
            ? 0.68
            : hasRecallFocus
              ? (touchRecall ? 0.16 : 0.02)
              : inDim
                ? Math.min(0.32, (0.10 + e.weight * 0.20) * edgeDensityAlpha)
                : 0.025;

        if (!reduceMotion && (hot || (!hasRecallFocus && inDim && e.weight >= 0.85 && i % 2 === 0))) {
          const u = ((t * (hot ? 0.42 : 0.22)) + i * 0.19) % 1;
          e.curve.getPoint(u, tmpPulsePos);
          pulsePositions[i * 3] = tmpPulsePos.x;
          pulsePositions[i * 3 + 1] = tmpPulsePos.y;
          pulsePositions[i * 3 + 2] = tmpPulsePos.z;
          const pc = bothRecall ? recallGold : hot ? hotColor : calmPulseColor;
          pulseColors[i * 3] = pc.r;
          pulseColors[i * 3 + 1] = pc.g;
          pulseColors[i * 3 + 2] = pc.b;
        } else {
          pulsePositions[i * 3] = 99999;
          pulsePositions[i * 3 + 1] = 99999;
          pulsePositions[i * 3 + 2] = 99999;
        }
      }
      pulseGeo.attributes.position.needsUpdate = true;
      pulseGeo.attributes.color.needsUpdate = true;

      renderer.render(scene, camera);

      // Project collision-free Retina DOM labels
      const taken: { x: number; y: number; w: number }[] = [];

      const dimOrder = DIMENSIONS
        .map((meta) => {
          radialOut.set(meta.cx, meta.cy, meta.cz);
          if (radialOut.length() > 1) radialOut.normalize().multiplyScalar(24);
          projV.set(meta.cx + radialOut.x, meta.cy + radialOut.y + 18, meta.cz + radialOut.z).project(camera);
          return { meta, x: (projV.x * 0.5 + 0.5) * width, y: (-projV.y * 0.5 + 0.5) * height, z: projV.z };
        })
        .sort((a, b) => Number(b.meta.key === dimFilter) - Number(a.meta.key === dimFilter) || a.z - b.z);

      for (const item of dimOrder) {
        const el = dimLabelEls.get(item.meta.key);
        if (!el) continue;
        const isSel = dimFilter === item.meta.key;
        const cnt = counts[item.meta.key] || 0;
        const inView = item.z > -1 && item.z < 1 && item.x > 40 && item.x < width - 40 && item.y > 28 && item.y < height - 24;
        if (hasRecallFocus || !inView || (dimFilter !== "all" && !isSel) || (cnt === 0 && !isSel)) {
          el.style.display = "none";
          continue;
        }
        const text = tr(item.meta.zh, item.meta.en);
        const estW = text.length * 7.2 + 20;
        const clash = taken.some((b) => Math.abs(b.x - item.x) < (b.w + estW) * 0.54 && Math.abs(b.y - item.y) < 22);
        if (clash && !isSel) {
          el.style.display = "none";
          continue;
        }
        taken.push({ x: item.x, y: item.y, w: estW });
        el.textContent = text;
        el.style.display = "block";
        el.style.left = `${item.x}px`;
        el.style.top = `${item.y}px`;
        el.style.opacity = isSel ? "1" : "0.84";
      }

      const labelCands: { obj: NodeObj; x: number; y: number; z: number; must: boolean }[] = [];
      for (const obj of nodeObjs) {
        const el = nodeLabelEls.get(obj.p.node_id);
        if (!el) continue;
        if (!obj.visible) {
          el.style.display = "none";
          continue;
        }
        const inDim = dimFilter === "all" || obj.p.dim === dimFilter;
        const isRecalled = hasRecallFocus && fNodes!.has(obj.p.node_id);
        const must = obj.p.node_id === hoveredId || obj.p.node_id === pickedNow || isRecalled;
        const show = must || (dimFilter !== "all" && inDim);
        if (!show) {
          el.style.display = "none";
          continue;
        }
        projV.copy(obj.curPos).project(camera);
        if (projV.z <= -1 || projV.z >= 1) {
          el.style.display = "none";
          continue;
        }
        const x = (projV.x * 0.5 + 0.5) * width;
        const y = (-projV.y * 0.5 + 0.5) * height;
        if (x < 10 || x > width - 60 || y < 12 || y > height - 16) {
          el.style.display = "none";
          continue;
        }
        labelCands.push({ obj, x, y, z: projV.z, must });
      }

      labelCands.sort((a, b) => Number(b.must) - Number(a.must) || a.z - b.z);
      for (const c of labelCands) {
        const el = nodeLabelEls.get(c.obj.p.node_id)!;
        const text = getLabel(c.obj.p);
        const estW = Math.min(200, text.length * 7.5 + 24);
        const clash = taken.some((b) => Math.abs(b.x - (c.x + estW * 0.45)) < (b.w + estW) * 0.52 && Math.abs(b.y - c.y) < 22);
        if (clash && !c.must) {
          el.style.display = "none";
          continue;
        }
        taken.push({ x: c.x + estW * 0.45, y: c.y, w: estW });
        el.textContent = text;
        el.className = c.must ? "t-sea-node-tag hot" : "t-sea-node-tag";
        el.style.display = "block";
        el.style.left = `${c.x}px`;
        el.style.top = `${c.y}px`;
      }

      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.removeEventListener("start", onControlStart);
      controls.dispose();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerenter", onEnter);
      canvas.removeEventListener("pointerleave", onLeave);

      glowTex.dispose();
      nebulaTex.dispose();
      starFlareTex.dispose();
      starGeo.dispose();
      starMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      mindCoreGeo.dispose();
      mindCoreMat.dispose();
      mindHaloMat.dispose();
      unitSphere.dispose();
      hitSphere.dispose();
      frontierGeo.dispose();
      instMat.dispose();
      hitInstMat.dispose();
      pickRingGeo.dispose();
      pickRingMat.dispose();
      pulseGeo.dispose();
      pulseMat.dispose();
      for (const r of shellRings) { r.geo.dispose(); r.mat.dispose(); }
      for (const s of dimNebulae.values()) { s.material.dispose(); }
      for (const o of nodeObjs) {
        o.flareMat.dispose();
        o.frontierMat?.dispose();
      }
      for (const e of edgeObjs) { e.geo.dispose(); e.mat.dispose(); }
      renderer.dispose();
    };
  }, [allPoints, sea.edges]);

  const cutoffLabel = timePct >= 100
    ? tr("现在", "Now")
    : new Date(cutoffTs).toLocaleDateString(undefined, { month: "short", day: "numeric" });

  return (
    <div className="t-sea3d-shell">
      <div className="t-zone-bar" role="group" aria-label={tr("按 15 个个人维度筛选", "Filter by 15 personal dimensions")}>
        <button
          type="button"
          className={`t-zone-pill${activeDim === "all" && !(focusNodes && focusNodes.size > 0) ? " on" : ""}`}
          onClick={() => selectDimension("all")}
        >
          {tr("全部 15 维", "All 15")}
          <em>{populatedDimsCount}/15</em>
        </button>
        {DIMENSIONS.map((d) => {
          const count = dimCounts[d.key] || 0;
          const active = activeDim === d.key;
          return (
            <button
              key={d.key}
              type="button"
              className={`t-zone-pill${active ? " on" : ""}${count === 0 ? " empty" : ""}`}
              style={active ? { borderColor: d.color } : undefined}
              onClick={() => selectDimension(d.key)}
            >
              <i style={{ background: d.color }} />
              {tr(d.zh, d.en)}
              {count > 0 && <em>{count}</em>}
            </button>
          );
        })}
      </div>

      <div ref={stageRef} className="t-sea3d-stage">
        <canvas
          ref={canvasRef}
          aria-label={tr("识海三维视图：拖动旋转，滚轮缩放，点击查看来源", "3D Memory Map: drag to rotate, scroll to zoom, click a node to inspect")}
        />
        <div ref={overlayRef} className="t-sea3d-overlay" aria-hidden="true" />
        <div className="t-sea-legend" aria-hidden="true">
          <span><i style={{ background: "#f5d07a" }} />{tr("内核 · 原则与性格", "Core · Values")}</span>
          <span><i style={{ background: "#7cb8ff" }} />{tr("中环 · 决策与习惯", "Middle · Dispositions")}</span>
          <span><i style={{ background: "#cbd5e1" }} />{tr("外环 · 目标与关系", "Outer · Life & People")}</span>
        </div>
        {focusNodes && focusNodes.size > 0 && (
          <div className="t-sea-recall-bar">
            <span>{tr(`高亮最近回复唤起的 ${focusNodes.size} 条记忆`, `Highlighting ${focusNodes.size} memories from latest reply`)}</span>
            <button type="button" onClick={resetCamera}>
              {tr("查看全部", "Show all")}
            </button>
          </div>
        )}
        {movedCam && !(focusNodes && focusNodes.size > 0) && (
          <button type="button" className="t-sea-reset" onClick={resetCamera}>
            {tr("重置视角", "Reset view")}
          </button>
        )}
        <div className="t-sea-hint">
          {tr("拖动旋转 · 滚轮缩放 · 点击星点查看", "Drag to orbit · Scroll to zoom · Click a star")}
        </div>
      </div>

      <div className="t-timeline-bar">
        <button
          type="button"
          className={`t-play-btn${playing ? " on" : ""}`}
          disabled={!timeBounds}
          onClick={togglePlay}
          title={playing ? tr("暂停演化回放", "Pause growth replay") : tr("播放记忆生长动画", "Play memory growth")}
          aria-label={playing ? tr("暂停演化回放", "Pause growth replay") : tr("播放记忆生长动画", "Play memory growth")}
        >
          {playing ? (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M7 5.5v13l11-6.5z" />
            </svg>
          )}
        </button>
        <span className="t-timeline-label">
          {tr("时间演化", "Timeline")} · <strong>{cutoffLabel}</strong> ({visibleCount})
        </span>
        <input
          type="range"
          min={4}
          max={100}
          step={0.5}
          value={timePct}
          disabled={!timeBounds}
          onChange={(e) => {
            setPlaying(false);
            setTimePct(Number(e.target.value));
          }}
          aria-label={tr("拖动查看记忆随时间演化", "Scrub timeline to replay memory growth")}
        />
      </div>
    </div>
  );
}
