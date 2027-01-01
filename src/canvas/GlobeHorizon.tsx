import React, { useEffect, useRef, useState } from 'react';
import { IconArrowRight } from './CanvasIcons';
import { TwinParticleOrb } from './TwinParticleOrb';

export interface GlobeHorizonProps {
  mode?: 'horizon' | 'full';
  submerged?: boolean;
  paused?: boolean;
  matchingPaused?: boolean;
  showControls?: boolean;
}

interface GlobeCity {
  name: string;
  zhName: string;
  lat: number;
  lon: number;
}

const CITIES: GlobeCity[] = [
  { name: 'San Francisco', zhName: '旧金山', lat: 37.77, lon: -122.42 },
  { name: 'New York', zhName: '纽约', lat: 40.71, lon: -74.01 },
  { name: 'London', zhName: '伦敦', lat: 51.51, lon: -0.13 },
  { name: 'Singapore', zhName: '新加坡', lat: 1.35, lon: 103.82 },
  { name: 'Shanghai', zhName: '上海', lat: 31.23, lon: 121.47 },
  { name: 'Tokyo', zhName: '东京', lat: 35.68, lon: 139.69 },
];

const ARCS: ReadonlyArray<[number, number, number]> = [
  [0, 1, 0.0],
  [1, 2, 0.25],
  [2, 3, 0.5],
  [3, 4, 0.16],
  [0, 4, 0.66],
  [4, 5, 0.82],
];

const LIVE_FEED_ITEMS = [
  { from: '旧金山', to: '上海', detail: '硬件创始人 × 领投合伙人' },
  { from: '纽约', to: '伦敦', detail: '产品负责人 × 连续创业者' },
  { from: '新加坡', to: '东京', detail: '制造企业 × 供应链 VP' },
] as const;

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface SphereDot {
  v: Vec3;
  isLand: boolean;
}

function isApproxLand(lat: number, lon: number): boolean {
  const lo = ((lon + 540) % 360) - 180;
  // North America
  if (lat >= 15 && lat <= 68 && lo >= -138 && lo <= -60) {
    const d1 = Math.hypot((lat - 44) / 21, (lo + 102) / 30);
    const d2 = Math.hypot((lat - 25) / 12, (lo + 100) / 16);
    if (d1 < 1.05 || d2 < 0.88) return true;
  }
  // Greenland
  if (Math.hypot((lat - 72) / 9, (lo + 42) / 14) < 0.95) return true;
  // South America
  if (lat >= -52 && lat <= 12 && lo >= -82 && lo <= -34) {
    const d1 = Math.hypot((lat + 10) / 22, (lo + 60) / 20);
    const d2 = Math.hypot((lat + 35) / 18, (lo + 66) / 11);
    if (d1 < 0.98 || d2 < 0.85) return true;
  }
  // Europe
  if (lat >= 36 && lat <= 70 && lo >= -10 && lo <= 44) {
    const d1 = Math.hypot((lat - 51) / 14, (lo - 16) / 24);
    if (d1 < 1.02) return true;
  }
  // Africa
  if (lat >= -35 && lat <= 36 && lo >= -18 && lo <= 52) {
    const d1 = Math.hypot((lat - 14) / 19, (lo - 14) / 28);
    const d2 = Math.hypot((lat + 14) / 20, (lo - 25) / 16);
    if (d1 < 0.98 || d2 < 0.92) return true;
  }
  // Asia + Middle East + India + Southeast Asia
  if (lat >= 5 && lat <= 72 && lo >= 36 && lo <= 148) {
    const d1 = Math.hypot((lat - 48) / 21, (lo - 92) / 48);
    const d2 = Math.hypot((lat - 24) / 15, (lo - 106) / 24);
    const d3 = Math.hypot((lat - 21) / 13, (lo - 78) / 12);
    const d4 = Math.hypot((lat - 26) / 12, (lo - 48) / 14);
    if (d1 < 1.05 || d2 < 0.98 || d3 < 0.9 || d4 < 0.9) return true;
  }
  // Japan / East Asia Islands
  if (Math.hypot((lat - 36) / 7, (lo - 139) / 6) < 0.95) return true;
  // Maritime SE Asia
  if (Math.hypot((lat + 2) / 6, (lo - 112) / 16) < 0.85) return true;
  // Australia
  if (Math.hypot((lat + 25) / 12, (lo - 134) / 20) < 0.98) return true;

  return false;
}

function latLonToVec3(latDeg: number, lonDeg: number): Vec3 {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  const cosLat = Math.cos(lat);
  return {
    x: cosLat * Math.sin(lon),
    y: Math.sin(lat),
    z: cosLat * Math.cos(lon),
  };
}

function buildContinentSphere(count: number): SphereDot[] {
  const pts: SphereDot[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const x = Math.cos(theta) * radiusAtY;
    const z = Math.sin(theta) * radiusAtY;
    const lat = (Math.asin(Math.max(-1, Math.min(1, y))) * 180) / Math.PI;
    const lon = (Math.atan2(x, z) * 180) / Math.PI;
    const land = isApproxLand(lat, lon);
    if (land || i % 14 === 0) {
      pts.push({ v: { x, y, z }, isLand: land });
    }
  }
  return pts;
}

function rotatePoint(p: Vec3, yaw: number, pitch: number): Vec3 {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const x1 = p.x * cosY + p.z * sinY;
  const z1 = -p.x * sinY + p.z * cosY;

  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  const y2 = p.y * cosP - z1 * sinP;
  const z2 = p.y * sinP + z1 * cosP;

  return { x: x1, y: y2, z: z2 };
}

function slerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
  const omega = Math.acos(dot);
  if (omega < 1e-4) {
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
    };
  }
  const sinO = Math.sin(omega);
  const wa = Math.sin((1 - t) * omega) / sinO;
  const wb = Math.sin(t * omega) / sinO;
  return {
    x: wa * a.x + wb * b.x,
    y: wa * a.y + wb * b.y,
    z: wa * a.z + wb * b.z,
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Pre-baked 16x16 sharp star-chart continent dot sprite */
function createDotSprite(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = 16;
  off.height = 16;
  const c = off.getContext('2d');
  if (!c) return null;
  const grad = c.createRadialGradient(8, 8, 2.0, 8, 8, 6.2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.55, 'rgba(248, 250, 252, 0.94)');
  grad.addColorStop(0.82, 'rgba(226, 232, 240, 0.35)');
  grad.addColorStop(1, 'rgba(226, 232, 240, 0)');
  c.fillStyle = grad;
  c.beginPath();
  c.arc(8, 8, 6.2, 0, Math.PI * 2);
  c.fill();
  return off;
}

const DESKTOP_DOTS = buildContinentSphere(9200);
const MOBILE_DOTS = buildContinentSphere(4600);
const CITY_VECTORS = CITIES.map((c) => latLonToVec3(c.lat, c.lon));

export const GlobeHorizon: React.FC<GlobeHorizonProps> = ({
  mode = 'horizon',
  submerged = false,
  paused = false,
  matchingPaused = false,
  showControls = false,
}) => {
  const isFull = mode === 'full';
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pillRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [feedIdx, setFeedIdx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [rafPaused, setRafPaused] = useState(submerged || paused);

  // Persistent physics state across renders:
  // pitch = -0.36 tilts northern-hemisphere continents (North America, Europe, East Asia)
  // directly into the upper visible dome crown, matching Boardy's iconic globe!
  const physRef = useRef({
    yaw: 1.38,
    pitch: -0.36,
    velYaw: 0,
    velPitch: 0,
    isDragging: false,
    lastX: 0,
    lastY: 0,
    lastInteractAt: 0,
    elapsed: 0,
  });

  const userPausedRef = useRef(userPaused);
  userPausedRef.current = userPaused;

  useEffect(() => {
    if (paused) {
      setRafPaused(true);
      return undefined;
    }
    if (submerged) {
      const id = window.setTimeout(() => setRafPaused(true), 420);
      return () => window.clearTimeout(id);
    }
    setRafPaused(false);
    return undefined;
  }, [submerged, paused]);

  useEffect(() => {
    if (rafPaused) return;
    const id = window.setInterval(() => {
      setFeedIdx((prev) => (prev + 1) % LIVE_FEED_ITEMS.length);
    }, 4600);
    return () => window.clearInterval(id);
  }, [rafPaused]);

  useEffect(() => {
    if (rafPaused) return;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const sprite = createDotSprite();
    let width = wrap.clientWidth || 1440;
    let height = wrap.clientHeight || 310;
    let isMobile = width < 640;
    let dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    let inView = true;
    let docVisible = !document.hidden;
    let rafId = 0;
    let lastTime = performance.now();
    const ph = physRef.current;

    const isActive = () => inView && docVisible && !rafPaused;

    const drawFrame = (now: number, advance = true) => {
      const dt = advance ? Math.min(0.05, Math.max(0, (now - lastTime) / 1000)) : 0;
      lastTime = now;

      if (!reducedMotion && advance) {
        if (!userPausedRef.current) {
          ph.elapsed += dt;
        }
        if (!ph.isDragging) {
          ph.yaw += ph.velYaw;
          ph.pitch += ph.velPitch;
          ph.velYaw *= 0.945;
          ph.velPitch *= 0.9;
          // Soft spring return of pitch back to -0.36 (keeps northern continents + cities in crown)
          ph.pitch += (-0.36 - ph.pitch) * 0.035;
          ph.pitch = Math.max(-0.56, Math.min(0.18, ph.pitch));

          // Smooth auto-spin resumes 1.2s after drag ends
          if (!userPausedRef.current && now - ph.lastInteractAt > 1200) {
            ph.yaw += (isFull ? 0.056 : 0.036) * dt;
          }
        }
      }

      const yaw = reducedMotion ? 1.38 : ph.yaw;
      const pitch = reducedMotion ? -0.36 : ph.pitch;
      const elapsedSec = ph.elapsed;

      ctx.clearRect(0, 0, width, height);

      // Sculptural Boardy-Scale Horizon Dome (Broad authoritative crown, zero side pinch!)
      const radius = isFull
        ? Math.min(width, height) * 0.43
        : isMobile
          ? width * 0.96
          : Math.min(width * 0.58, Math.max(580, height * 2.15));
      const cx = width * 0.5;
      const topPadding = Math.min(20, height * 0.06);
      const cy = isFull ? height * 0.5 : radius + topPadding;

      // 1. Razor-Thin Neutral Contact Shadow (Zero violet/blue halo bleed onto warm porcelain!)
      const outerHalo = ctx.createRadialGradient(cx, cy, radius * 0.992, cx, cy, radius * 1.028);
      outerHalo.addColorStop(0, 'rgba(15, 23, 42, 0.08)');
      outerHalo.addColorStop(0.35, 'rgba(30, 41, 59, 0.03)');
      outerHalo.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = outerHalo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.028, isFull ? 0 : Math.PI, Math.PI * 2, false);
      ctx.fill();

      // 2. Architectural Midnight Slate / Obsidian Sculptural Sphere (Zero violet cast!)
      ctx.save();
      ctx.beginPath();
      if (isFull) {
        ctx.arc(cx, cy, radius, 0, Math.PI * 2, false);
      } else {
        ctx.arc(cx, cy, radius, Math.PI, Math.PI * 2, false);
        ctx.lineTo(cx + radius, height + 24);
        ctx.lineTo(cx - radius, height + 24);
      }
      ctx.closePath();

      const sphereGrad = ctx.createRadialGradient(
        cx - radius * 0.18,
        cy - radius * (isFull ? 0.44 : 0.9),
        radius * 0.02,
        cx + radius * 0.04,
        cy - radius * (isFull ? 0.02 : 0.08),
        radius * 1.04,
      );
      sphereGrad.addColorStop(0, '#3A4A63');
      sphereGrad.addColorStop(0.22, '#253349');
      sphereGrad.addColorStop(0.52, '#172133');
      sphereGrad.addColorStop(0.82, '#0F172A');
      sphereGrad.addColorStop(1, '#090E1A');
      ctx.fillStyle = sphereGrad;
      ctx.fill();
      ctx.clip();

      // Subtle Ice-Silver Fresnel Refraction + Clean Dark Rim Lock
      const fresnel = ctx.createRadialGradient(cx, cy, radius * 0.89, cx, cy, radius * 1.001);
      fresnel.addColorStop(0, 'rgba(186, 210, 240, 0)');
      fresnel.addColorStop(0.72, 'rgba(186, 210, 240, 0.11)');
      fresnel.addColorStop(0.93, 'rgba(226, 236, 248, 0.24)');
      fresnel.addColorStop(0.985, 'rgba(241, 245, 249, 0.10)');
      fresnel.addColorStop(1, 'rgba(15, 23, 42, 0.35)');
      ctx.fillStyle = fresnel;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle Architectural Hairline Graticule
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.045)';
      ctx.lineWidth = 0.65;
      for (let latDeg = 15; latDeg <= 75; latDeg += 20) {
        ctx.beginPath();
        let started = false;
        for (let lonDeg = -180; lonDeg <= 180; lonDeg += 10) {
          const rp = rotatePoint(latLonToVec3(latDeg, lonDeg), yaw, pitch);
          if (rp.z <= 0) {
            started = false;
            continue;
          }
          const sx = cx + rp.x * radius;
          const sy = cy - rp.y * radius;
          if (!started) {
            ctx.moveTo(sx, sy);
            started = true;
          } else {
            ctx.lineTo(sx, sy);
          }
        }
        ctx.stroke();
      }

      // 3. Pre-baked offscreen sprite dot-matrix (11,000 desktop / 5,200 mobile)
      const dots = isMobile ? MOBILE_DOTS : DESKTOP_DOTS;
      for (let i = 0; i < dots.length; i += 1) {
        const dot = dots[i];
        const rp = rotatePoint(dot.v, yaw, pitch);
        if (rp.z <= 0) continue;
        const sx = cx + rp.x * radius;
        const sy = cy - rp.y * radius;
        if (sy > height + 8 || sy < -8 || sx < -8 || sx > width + 8) continue;

        const depth = rp.z;
        if (dot.isLand) {
          const depthCurve = Math.pow(depth, 0.72);
          const alpha = Math.min(0.96, 0.2 + depthCurve * 0.76);
          const sz = (2.2 + depth * 1.9) * (isMobile ? 0.9 : 1);
          if (sprite) {
            ctx.globalAlpha = alpha;
            ctx.drawImage(sprite, sx - sz * 0.5, sy - sz * 0.5, sz, sz);
          } else {
            ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
            ctx.fillRect(sx - 1, sy - 1, 2, 2);
          }
        } else {
          ctx.globalAlpha = 0.06 + depth * 0.06;
          ctx.fillStyle = '#94A3B8';
          ctx.fillRect(sx - 0.55, sy - 0.55, 1.1, 1.1);
        }
      }
      ctx.globalAlpha = 1;

      // 4. Luminous Intercontinental Comet Arcs (lighter composite)
      const arcSteps = 40;
      for (let aIdx = 0; aIdx < ARCS.length; aIdx += 1) {
        const [fromIdx, toIdx, phaseOffset] = ARCS[aIdx];
        const vA = CITY_VECTORS[fromIdx];
        const vB = CITY_VECTORS[toIdx];
        const chordDist = Math.hypot(vA.x - vB.x, vA.y - vB.y, vA.z - vB.z);
        const altitude = 0.07 + chordDist * 0.13;

        const arcPts: Array<{ x: number; y: number; z: number; visible: boolean }> = [];
        let anyVisible = false;
        for (let s = 0; s <= arcSteps; s += 1) {
          const t = s / arcSteps;
          const interp = slerpVec3(vA, vB, t);
          const lift = 1 + Math.sin(Math.PI * t) * altitude;
          const rp = rotatePoint(
            { x: interp.x * lift, y: interp.y * lift, z: interp.z * lift },
            yaw,
            pitch,
          );
          const sx = cx + rp.x * radius;
          const sy = cy - rp.y * radius;
          const vis = rp.z > -0.05 && sy < height + 20 && sy > -20;
          if (vis) anyVisible = true;
          arcPts.push({ x: sx, y: sy, z: rp.z, visible: vis });
        }
        if (!anyVisible) continue;

        ctx.lineWidth = 0.9;
        for (let s = 0; s < arcSteps; s += 1) {
          const p0 = arcPts[s];
          const p1 = arcPts[s + 1];
          if (!p0.visible || !p1.visible) continue;
          const avgZ = (p0.z + p1.z) * 0.5;
          ctx.strokeStyle = `rgba(203, 213, 225, ${(avgZ > 0 ? 0.1 + avgZ * 0.16 : 0.03).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }

        if (!reducedMotion) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const headT = (elapsedSec * 0.22 + phaseOffset) % 1;
          const tailStart = Math.max(0, headT - 0.28);
          const iStart = Math.floor(tailStart * arcSteps);
          const iEnd = Math.min(arcSteps, Math.ceil(headT * arcSteps));

          for (let s = iStart; s < iEnd; s += 1) {
            const p0 = arcPts[s];
            const p1 = arcPts[s + 1];
            if (!p0.visible || !p1.visible) continue;
            const segT = (s + 0.5) / arcSteps;
            const prog = Math.max(0, Math.min(1, (segT - tailStart) / (headT - tailStart + 0.001)));
            const alpha = Math.pow(prog, 1.45) * 0.78;
            ctx.strokeStyle =
              prog > 0.78
                ? `rgba(255, 252, 247, ${alpha.toFixed(3)})`
                : prog > 0.45
                  ? `rgba(219, 234, 254, ${(alpha * 0.9).toFixed(3)})`
                  : `rgba(125, 177, 232, ${(alpha * 0.65).toFixed(3)})`;
            ctx.lineWidth = 0.9 + prog * 1.15;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }

          const hp = arcPts[Math.min(arcSteps, Math.round(headT * arcSteps))];
          if (hp && hp.visible && hp.z > 0) {
            const glow = ctx.createRadialGradient(hp.x, hp.y, 0.5, hp.x, hp.y, 7.5);
            glow.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
            glow.addColorStop(0.38, 'rgba(186, 220, 255, 0.48)');
            glow.addColorStop(1, 'rgba(147, 197, 253, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(hp.x, hp.y, 7.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // 5. City Double-Ring Pulses on Canvas + Frosted Warm-Porcelain DOM Pills
      const visibleCities: Array<{ idx: number; sx: number; sy: number; z: number; alpha: number }> = [];
      for (let i = 0; i < CITY_VECTORS.length; i += 1) {
        const rp = rotatePoint(CITY_VECTORS[i], yaw, pitch);
        const alpha = smoothstep(0.12, 0.34, rp.z);
        const sx = cx + rp.x * radius;
        const sy = cy - rp.y * radius;
        const inBounds = isFull
          ? sy < height - 28 && sy > 28 && sx > 36 && sx < width - 36
          : sy < height - 92 && sy > 24 && sx > 80 && sx < width - 80;

        if (alpha > 0.02 && inBounds) {
          visibleCities.push({ idx: i, sx, sy, z: rp.z, alpha });
          const pulse = reducedMotion ? 0.5 : (elapsedSec * 0.56 + i * 0.37) % 1;

          ctx.strokeStyle = `rgba(226, 238, 255, ${((1 - pulse) * 0.42 * alpha).toFixed(3)})`;
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(sx, sy, 3.5 + pulse * 12.5, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = `rgba(186, 220, 255, ${(0.2 * alpha).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
          ctx.fill();

          if (i % 3 === 0) {
            ctx.strokeStyle = `rgba(52, 211, 153, ${(0.34 * alpha).toFixed(3)})`;
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = `rgba(255, 255, 255, ${(0.96 * alpha).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();

      // Update frosted Chinese DOM city pills (at most 2 desktop / 2 front mobile)
      visibleCities.sort((a, b) => b.z - a.z);
      const maxPills = isMobile ? 2 : 2;
      const shownIds = new Map<number, { sx: number; sy: number; alpha: number }>();
      for (let k = 0; k < Math.min(maxPills, visibleCities.length); k += 1) {
        const c = visibleCities[k];
        shownIds.set(c.idx, { sx: c.sx, sy: c.sy, alpha: c.alpha });
      }
      for (let i = 0; i < CITIES.length; i += 1) {
        const pillEl = pillRefs.current[i];
        if (!pillEl) continue;
        const pos = shownIds.get(i);
        if (pos) {
          pillEl.style.opacity = pos.alpha.toFixed(3);
          pillEl.style.transform = `translate3d(${pos.sx.toFixed(1)}px, ${(pos.sy - 14).toFixed(1)}px, 0) translate(-50%, -100%)`;
        } else {
          pillEl.style.opacity = '0';
        }
      }

      if (!reducedMotion && advance && isActive()) {
        rafId = window.requestAnimationFrame((t) => drawFrame(t, true));
      } else {
        rafId = 0;
      }
    };

    const resize = () => {
      width = Math.max(300, wrap.clientWidth || 1440);
      height = Math.max(180, wrap.clientHeight || 310);
      isMobile = width < 640;
      dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reducedMotion) {
        drawFrame(performance.now(), false);
      }
    };

    const startLoop = () => {
      if (!reducedMotion && !rafId && isActive()) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame((t) => drawFrame(t, true));
      }
    };

    // Pointer inertia drag-to-spin (touch-action: pan-y preserves vertical scroll!)
    const onPointerDown = (e: PointerEvent) => {
      if (reducedMotion) return;
      ph.isDragging = true;
      ph.lastX = e.clientX;
      ph.lastY = e.clientY;
      ph.velYaw = 0;
      ph.velPitch = 0;
      ph.lastInteractAt = performance.now();
      setDragging(true);
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!ph.isDragging) return;
      const dx = e.clientX - ph.lastX;
      const dy = e.clientY - ph.lastY;
      ph.lastX = e.clientX;
      ph.lastY = e.clientY;
      const dyaw = dx * 0.0045;
      const dpitch = dy * 0.0022;
      ph.yaw += dyaw;
      ph.pitch = Math.max(-0.56, Math.min(0.18, ph.pitch + dpitch));
      ph.velYaw = dyaw;
      ph.velPitch = dpitch;
      ph.lastInteractAt = performance.now();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!ph.isDragging) return;
      ph.isDragging = false;
      ph.lastInteractAt = performance.now();
      setDragging(false);
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          inView = entries[0]?.isIntersecting ?? true;
          if (isActive()) startLoop();
          else if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
        },
        { rootMargin: '80px 0px' },
      );
      io.observe(wrap);
    }

    const onVis = () => {
      docVisible = !document.hidden;
      if (isActive()) startLoop();
      else if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(wrap);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);

    if (reducedMotion) {
      drawFrame(performance.now(), false);
    } else {
      startLoop();
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      ro?.disconnect();
      io?.disconnect();
    };
  }, [rafPaused]);

  const currentItem = LIVE_FEED_ITEMS[feedIdx];

  return (
    <div
      ref={wrapRef}
      className={`lc4-globe-horizon ${isFull ? 'is-full-sphere' : ''} ${
        submerged ? 'is-submerged' : ''
      } ${dragging ? 'is-dragging' : ''}`}
      aria-label="全球分身实时引荐网络（可拖动旋转）"
      aria-hidden={submerged}
    >
      <canvas
        ref={canvasRef}
        className={`lc4-globe-canvas ${isFull ? 'is-full-sphere' : ''}`}
        aria-hidden="true"
      />

      {/* Crisp frosted Chinese DOM city beacons positioned via rAF */}
      <div className="lc4-globe-cities-layer" aria-hidden="true">
        {CITIES.map((city, idx) => (
          <div
            key={city.name}
            ref={(el) => {
              pillRefs.current[idx] = el;
            }}
            className="lc4-globe-city-pill"
          >
            <i className="lc4-city-dot" />
            <span>{city.zhName}</span>
          </div>
        ))}
      </div>

      {/* Hero horizon live capsule (with TwinParticleOrb avatar, matching Boardy Hero!) */}
      {!isFull && (
        <div className="lc4-globe-micro-anchor notranslate" translate="no">
          <div
            key={matchingPaused ? 'paused' : feedIdx}
            className="lc4-globe-live-pill"
            role="status"
            aria-live="polite"
          >
            <TwinParticleOrb variant="ink" size={22} showRings={false} state="frozen" />
            {matchingPaused ? (
              <span className="lc4-globe-live-text">自动匹配已暂停</span>
            ) : (
              <span className="lc4-globe-live-text">
                <strong>{currentItem.from}</strong>
                <IconArrowRight size={12} className="lc4-globe-arrow" />
                <strong>{currentItem.to}</strong>
                <span className="lc4-opt-dot" aria-hidden="true" />
                <span>{currentItem.detail}</span>
              </span>
            )}
          </div>
        </div>
      )}

      {/* Boardy-style full-sphere footer controls ("拖动探索 · 暂停动画") */}
      {isFull && showControls && (
        <div className="lc4-globe-full-controls">
          <span className="lc4-globe-drag-hint">拖动旋转地球</span>
          <button
            type="button"
            className="lc4-globe-pause-btn"
            onClick={() => setUserPaused((p) => !p)}
          >
            {userPaused ? '▶ 继续旋转' : '⏸ 暂停动画'}
          </button>
        </div>
      )}
    </div>
  );
};
