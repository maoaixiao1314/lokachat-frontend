import React, { useEffect, useRef, useState } from 'react';

export interface GlobeHorizonProps {
  submerged?: boolean;
  paused?: boolean;
  matchingPaused?: boolean;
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
  { from: '旧金山', to: '上海', detail: '已促成硬科技创始人与领投合伙人双向引荐' },
  { from: '纽约', to: '伦敦', detail: '跨圈层 4 轮核验完成 · 双方确认互换邮箱' },
  { from: '新加坡', to: '东京', detail: '已引荐北美制造企业买方与供应链负责人' },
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

/**
 * Lightweight continent mask (lat/lon bounding lobes) so bright white dots
 * clearly trace recognizable global continents over the deep Meta Muse blue sphere,
 * matching Boardy's iconic glowing dotted-continent globe with zero external assets.
 */
function isApproxLand(lat: number, lon: number): boolean {
  // Normalize lon to [-180, 180]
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
    // Dense glowing white continents + ultra-sparse subtle ocean curvature points
    if (land || i % 18 === 0) {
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

function drawRoundedPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const SPHERE_DOTS = buildContinentSphere(8200);
const CITY_VECTORS = CITIES.map((c) => latLonToVec3(c.lat, c.lon));

export const GlobeHorizon: React.FC<GlobeHorizonProps> = ({
  submerged = false,
  paused = false,
  matchingPaused = false,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const elapsedRef = useRef(0);
  const [feedIdx, setFeedIdx] = useState(0);
  const [rafPaused, setRafPaused] = useState(submerged || paused);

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
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = wrap.clientWidth || 1180;
    let height = wrap.clientHeight || 300;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const baseYaw = -1.35; // Starts framing North America / Europe / Asia nicely
    const pitch = 0.28;
    let rafId = 0;
    let lastTime = performance.now();

    const drawFrame = (now: number, advance = true) => {
      const dt = advance ? Math.min(0.05, Math.max(0, (now - lastTime) / 1000)) : 0;
      lastTime = now;
      if (!reducedMotion && advance) {
        elapsedRef.current += dt;
      }
      const elapsedSec = elapsedRef.current;
      const yaw = reducedMotion ? baseYaw : baseYaw + elapsedSec * 0.06;

      ctx.clearRect(0, 0, width, height);

      // Bold Boardy-scale horizon dome geometry
      const radius =
        width < 560
          ? width * 0.98
          : Math.min(width * 0.56, Math.max(460, height * 2.18));
      const cx = width * 0.5;
      const topPadding = Math.min(26, height * 0.09);
      const cy = radius + topPadding;

      // 1. Soft atmospheric Meta Muse blue horizon corona behind the globe
      const haloGrad = ctx.createRadialGradient(
        cx,
        cy - radius * 0.65,
        radius * 0.22,
        cx,
        cy - radius * 0.55,
        radius * 1.08,
      );
      haloGrad.addColorStop(0, 'rgba(0, 100, 224, 0.24)');
      haloGrad.addColorStop(0.5, 'rgba(59, 130, 246, 0.09)');
      haloGrad.addColorStop(1, 'rgba(0, 100, 224, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy - radius * 0.55, radius * 1.08, 0, Math.PI * 2);
      ctx.fill();

      // 2. High-presence solid luminous Meta Muse Blue sphere body (Boardy iconic depth!)
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, Math.PI, Math.PI * 2, false);
      ctx.lineTo(cx + radius, height + 20);
      ctx.lineTo(cx - radius, height + 20);
      ctx.closePath();

      const sphereGrad = ctx.createRadialGradient(
        cx - radius * 0.22,
        cy - radius * 0.88,
        radius * 0.06,
        cx,
        cy - radius * 0.15,
        radius * 1.08,
      );
      sphereGrad.addColorStop(0, '#5FA8FF');
      sphereGrad.addColorStop(0.26, '#1E74F2');
      sphereGrad.addColorStop(0.62, '#0064E0');
      sphereGrad.addColorStop(1, '#123A8C');
      ctx.fillStyle = sphereGrad;
      ctx.fill();

      // Clip interior details to the solid sphere dome
      ctx.clip();

      // Subtle atmospheric inner top-edge rim sheen
      const rimGrad = ctx.createRadialGradient(
        cx,
        cy,
        radius * 0.86,
        cx,
        cy,
        radius * 1.01,
      );
      rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      rimGrad.addColorStop(0.75, 'rgba(191, 219, 254, 0.22)');
      rimGrad.addColorStop(1, 'rgba(255, 255, 255, 0.52)');
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // 3. Bright crisp white continent dot-matrix + subtle ocean texture
      for (let i = 0; i < SPHERE_DOTS.length; i += 1) {
        const dot = SPHERE_DOTS[i];
        const rp = rotatePoint(dot.v, yaw, pitch);
        if (rp.z <= -0.04) continue;
        const sx = cx + rp.x * radius;
        const sy = cy - rp.y * radius;
        if (sy > height + 8 || sy < -8 || sx < -8 || sx > width + 8) continue;

        const depth = Math.max(0, rp.z);
        if (dot.isLand) {
          const alpha = Math.min(0.96, 0.34 + depth * 0.64);
          const r = 1.15 + depth * 1.1;
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
          ctx.fill();
        } else {
          const alpha = 0.08 + depth * 0.1;
          ctx.beginPath();
          ctx.arc(sx, sy, 0.85, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(219, 234, 254, ${alpha.toFixed(3)})`;
          ctx.fill();
        }
      }

      // 4. Luminous white intercontinental connection arcs with traveling light pulses
      const arcSteps = 44;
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
          const visible = rp.z > -0.15 && sy < height + 20 && sy > -20;
          if (visible) anyVisible = true;
          arcPts.push({ x: sx, y: sy, z: rp.z, visible });
        }
        if (!anyVisible) continue;

        for (let s = 0; s < arcSteps; s += 1) {
          const p0 = arcPts[s];
          const p1 = arcPts[s + 1];
          if (!p0.visible && !p1.visible) continue;
          const avgZ = (p0.z + p1.z) * 0.5;
          const alpha = avgZ > 0 ? 0.22 + avgZ * 0.26 : 0.08;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.15;
          ctx.stroke();
        }

        if (!reducedMotion) {
          const headT = (elapsedSec * 0.2 + phaseOffset) % 1;
          const tailStart = Math.max(0, headT - 0.22);
          const iStart = Math.floor(tailStart * arcSteps);
          const iEnd = Math.min(arcSteps, Math.ceil(headT * arcSteps));

          for (let s = iStart; s < iEnd; s += 1) {
            const p0 = arcPts[s];
            const p1 = arcPts[s + 1];
            if (!p0.visible && !p1.visible) continue;
            const segT = (s + 0.5) / arcSteps;
            const progress = Math.max(
              0,
              Math.min(1, (segT - tailStart) / (headT - tailStart + 0.001)),
            );
            const alpha = Math.pow(progress, 1.35) * 0.92;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 2.0;
            ctx.lineCap = 'round';
            ctx.stroke();
          }

          const headIdx = Math.min(arcSteps, Math.round(headT * arcSteps));
          const hp = arcPts[headIdx];
          if (hp && hp.visible && hp.z > 0) {
            const glow = ctx.createRadialGradient(hp.x, hp.y, 0.5, hp.x, hp.y, 8);
            glow.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
            glow.addColorStop(0.45, 'rgba(191, 219, 254, 0.65)');
            glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(hp.x, hp.y, 8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      ctx.restore();

      // Crisp bright outer atmospheric edge ring along the top arc
      ctx.beginPath();
      ctx.arc(cx, cy, radius, Math.PI, Math.PI * 2, false);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // 5. Floating crisp white city label pills (Boardy signature "New York" badge!)
      const visibleCities: Array<{ city: GlobeCity; sx: number; sy: number; z: number; idx: number }> = [];
      for (let i = 0; i < CITY_VECTORS.length; i += 1) {
        const rp = rotatePoint(CITY_VECTORS[i], yaw, pitch);
        if (rp.z <= 0.25) continue;
        const sx = cx + rp.x * radius;
        const sy = cy - rp.y * radius;
        if (sy > height - 74 || sy < 24 || sx < 68 || sx > width - 68) continue;
        visibleCities.push({ city: CITIES[i], sx, sy, z: rp.z, idx: i });
      }
      visibleCities.sort((a, b) => b.z - a.z);

      for (let k = 0; k < Math.min(2, visibleCities.length); k += 1) {
        const item = visibleCities[k];
        const pulse = reducedMotion ? 0.5 : (Math.sin(elapsedSec * 2.2 + item.idx * 1.1) + 1) * 0.5;

        // Glowing white beacon dot
        ctx.beginPath();
        ctx.arc(item.sx, item.sy, 5 + pulse * 4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.18 + pulse * 0.16).toFixed(3)})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(item.sx, item.sy, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();

        // Crisp white floating city pill above beacon (only for top-most visible city on narrow screens)
        if (width >= 520 || k === 0) {
          const label = item.city.name;
          ctx.font = '500 11.5px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
          const tw = ctx.measureText(label).width;
          const pw = tw + 18;
          const ph = 24;
          const px = item.sx - pw / 2;
          const py = item.sy - ph - 10;

          ctx.save();
          ctx.shadowColor = 'rgba(13, 17, 23, 0.16)';
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 4;
          drawRoundedPill(ctx, px, py, pw, ph, 12);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
          ctx.fill();
          ctx.restore();

          ctx.fillStyle = '#0D1117';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, item.sx, py + ph / 2 + 0.5);
        }
      }

      if (!reducedMotion && advance) {
        rafId = window.requestAnimationFrame((t) => drawFrame(t, true));
      }
    };

    const resize = () => {
      width = Math.max(300, wrap.clientWidth || 1180);
      height = Math.max(150, wrap.clientHeight || 300);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reducedMotion) {
        drawFrame(performance.now(), false);
      }
    };

    resize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => resize());
      ro.observe(wrap);
    }
    window.addEventListener('resize', resize);

    if (!reducedMotion) {
      rafId = window.requestAnimationFrame((t) => drawFrame(t, true));
    } else {
      drawFrame(performance.now(), false);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ro?.disconnect();
    };
  }, [rafPaused]);

  const currentItem = LIVE_FEED_ITEMS[feedIdx];

  return (
    <div
      ref={wrapRef}
      className={`lc4-globe-horizon ${submerged ? 'is-submerged' : ''}`}
      aria-label="全球分身实时引荐网络"
      aria-hidden={submerged}
    >
      <canvas ref={canvasRef} className="lc4-globe-canvas" aria-hidden="true" />
      {/* Boardy-inspired crisp white floating live-intro capsule over the lower globe */}
      <div className="lc4-globe-micro-anchor">
        <div
          key={matchingPaused ? 'paused' : feedIdx}
          className="lc4-globe-live-pill"
          role="status"
          aria-live="polite"
        >
          <i className={`lc4-globe-live-dot ${matchingPaused ? 'is-amber' : ''}`} aria-hidden="true" />
          {matchingPaused ? (
            <span className="lc4-globe-live-text">分身静修中 · 自动匹配已暂停，随时可一键恢复</span>
          ) : (
            <span className="lc4-globe-live-text">
              刚刚促成 <strong>{currentItem.from}</strong> ↔ <strong>{currentItem.to}</strong> · {currentItem.detail}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
