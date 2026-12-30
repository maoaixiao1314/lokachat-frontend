import React, { useEffect, useRef, useState } from 'react';

interface GlobeCity {
  name: string;
  lat: number; // degrees
  lon: number; // degrees
}

const CITIES: GlobeCity[] = [
  { name: 'SF', lat: 37.77, lon: -122.42 },
  { name: 'NYC', lat: 40.71, lon: -74.01 },
  { name: 'LDN', lat: 51.51, lon: -0.13 },
  { name: 'SGP', lat: 1.35, lon: 103.82 },
  { name: 'SHA', lat: 31.23, lon: 121.47 },
  { name: 'TYO', lat: 35.68, lon: 139.69 },
];

const ARCS: ReadonlyArray<[number, number, number]> = [
  [0, 4, 0.0],   // SF <-> Shanghai
  [0, 1, 0.22],  // SF <-> NYC
  [1, 2, 0.41],  // NYC <-> London
  [2, 3, 0.63],  // London <-> Singapore
  [3, 4, 0.14],  // Singapore <-> Shanghai
  [4, 5, 0.77],  // Shanghai <-> Tokyo
];

const LIVE_FEED_ITEMS = [
  {
    time: '刚刚',
    text: '旧金山与上海的两位分身聊完，已约好周四 15:00',
  },
  {
    time: '2 分钟前',
    text: '替 AI 硬件创始人筛除 127 位非决策人，锁定 1 位领投合伙人',
  },
  {
    time: '4 分钟前',
    text: '第 3 轮自动守住估值底线，双方已点头解锁直连',
  },
] as const;

interface Vec3 {
  x: number;
  y: number;
  z: number;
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

function buildFibonacciSphere(count: number): Vec3[] {
  const pts: Vec3[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    pts.push({
      x: Math.cos(theta) * radiusAtY,
      y,
      z: Math.sin(theta) * radiusAtY,
    });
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

const SPHERE_POINTS = buildFibonacciSphere(2100);
const CITY_VECTORS = CITIES.map((c) => latLonToVec3(c.lat, c.lon));

export const GlobeHorizon: React.FC = () => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [feedIdx, setFeedIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setFeedIdx((prev) => (prev + 1) % LIVE_FEED_ITEMS.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = wrap.clientWidth || 1080;
    let height = wrap.clientHeight || 280;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = Math.max(320, wrap.clientWidth || 1080);
      height = Math.max(210, wrap.clientHeight || 280);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => resize());
      ro.observe(wrap);
    }
    window.addEventListener('resize', resize);

    let rafId = 0;
    // Start oriented smoothly showing Asia-Pacific / Americas curve
    const baseYaw = -0.65;
    const pitch = 0.24;
    const startTime = performance.now();

    const drawFrame = (now: number) => {
      const elapsedSec = (now - startTime) / 1000;
      const yaw = reducedMotion ? baseYaw : baseYaw + elapsedSec * 0.055;

      ctx.clearRect(0, 0, width, height);

      // Large horizon globe: center sits well below the bottom edge
      const radius = Math.min(width * 0.56, Math.max(340, height * 2.15));
      const cx = width * 0.5;
      const topPadding = Math.min(72, height * 0.26);
      const cy = radius + topPadding;

      // Soft atmospheric cobalt aura contained smoothly inside the globe horizon (zero rectangular box edge!)
      const auraR = Math.min(width * 0.44, radius * 0.9);
      const aura = ctx.createRadialGradient(
        cx,
        cy - radius * 0.82,
        radius * 0.05,
        cx,
        cy - radius * 0.65,
        auraR,
      );
      aura.addColorStop(0, 'rgba(37, 99, 235, 0.14)');
      aura.addColorStop(0.55, 'rgba(37, 99, 235, 0.045)');
      aura.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy - radius * 0.65, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Subtle sphere rim wash
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, Math.PI, Math.PI * 2, false);
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.14)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Inner crisp translucent globe body fill to separate from warm paper
      const bodyGrad = ctx.createRadialGradient(cx, cy - radius * 0.72, 20, cx, cy, radius);
      bodyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      bodyGrad.addColorStop(0.55, 'rgba(239, 246, 255, 0.34)');
      bodyGrad.addColorStop(1, 'rgba(245, 242, 235, 0)');
      ctx.beginPath();
      ctx.arc(cx, cy, radius, Math.PI, Math.PI * 2, false);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.restore();

      // 1. Back-hemisphere dots first (soft mist blue)
      const frontDots: Array<{ x: number; y: number; r: number; alpha: number }> = [];
      for (let i = 0; i < SPHERE_POINTS.length; i += 1) {
        const rp = rotatePoint(SPHERE_POINTS[i], yaw, pitch);
        const sx = cx + rp.x * radius;
        const sy = cy - rp.y * radius;
        if (sy > height + 10 || sy < -10 || sx < -10 || sx > width + 10) continue;

        // Bottom vertical feather so points dissolve smoothly into page bottom
        const bottomFade = Math.max(0, Math.min(1, (height - sy) / 68));
        if (bottomFade <= 0.01) continue;

        if (rp.z < 0) {
          const depth = (rp.z + 1) * 0.5;
          const alpha = (0.04 + depth * 0.08) * bottomFade;
          const r = 1.05 + depth * 0.45;
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(37, 99, 235, ${alpha.toFixed(3)})`;
          ctx.fill();
        } else {
          const depth = rp.z;
          // Crisp electric cobalt front dots with gentle depth scaling
          const rimBoost = Math.pow(1 - Math.abs(rp.z - 0.15), 2) * 0.16;
          const alpha = Math.min(0.86, (0.22 + depth * 0.56 + rimBoost) * bottomFade);
          const r = 1.2 + depth * 1.15;
          frontDots.push({ x: sx, y: sy, r, alpha });
        }
      }

      // 2. Great-circle arcs & traveling light pulses
      const arcSteps = 44;
      for (let aIdx = 0; aIdx < ARCS.length; aIdx += 1) {
        const [fromIdx, toIdx, phaseOffset] = ARCS[aIdx];
        const vA = CITY_VECTORS[fromIdx];
        const vB = CITY_VECTORS[toIdx];
        const chordDist = Math.hypot(vA.x - vB.x, vA.y - vB.y, vA.z - vB.z);
        const altitude = 0.08 + chordDist * 0.14;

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
          const visible = rp.z > -0.25 && sy < height + 24 && sy > -24;
          if (visible) anyVisible = true;
          arcPts.push({ x: sx, y: sy, z: rp.z, visible });
        }
        if (!anyVisible) continue;

        // Draw delicate static arc hairline
        for (let s = 0; s < arcSteps; s += 1) {
          const p0 = arcPts[s];
          const p1 = arcPts[s + 1];
          if (!p0.visible && !p1.visible) continue;
          const avgZ = (p0.z + p1.z) * 0.5;
          const midY = (p0.y + p1.y) * 0.5;
          const bottomFade = Math.max(0, Math.min(1, (height - midY) / 56));
          const alpha = (avgZ > 0 ? 0.16 + avgZ * 0.18 : 0.06) * bottomFade;
          if (alpha <= 0.01) continue;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = `rgba(37, 99, 235, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }

        // Draw flowing light pulse along the arc
        if (!reducedMotion) {
          const headT = (elapsedSec * 0.22 + phaseOffset) % 1;
          const tailLen = 0.24;
          const tailStart = Math.max(0, headT - tailLen);
          const iStart = Math.floor(tailStart * arcSteps);
          const iEnd = Math.min(arcSteps, Math.ceil(headT * arcSteps));

          for (let s = iStart; s < iEnd; s += 1) {
            const p0 = arcPts[s];
            const p1 = arcPts[s + 1];
            if (!p0.visible && !p1.visible) continue;
            const segT = (s + 0.5) / arcSteps;
            const progressInTail = Math.max(0, Math.min(1, (segT - tailStart) / (headT - tailStart + 0.001)));
            const avgZ = (p0.z + p1.z) * 0.5;
            const bottomFade = Math.max(0, Math.min(1, (height - (p0.y + p1.y) * 0.5) / 52));
            const alpha = Math.pow(progressInTail, 1.4) * (avgZ > 0 ? 0.78 : 0.22) * bottomFade;
            if (alpha <= 0.01) continue;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.strokeStyle = `rgba(37, 99, 235, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1.65;
            ctx.lineCap = 'round';
            ctx.stroke();
          }

          // Luminous bead at pulse head
          const headIdx = Math.min(arcSteps, Math.round(headT * arcSteps));
          const hp = arcPts[headIdx];
          if (hp && hp.visible && hp.z > -0.1) {
            const bottomFade = Math.max(0, Math.min(1, (height - hp.y) / 52));
            const beadGlow = ctx.createRadialGradient(hp.x, hp.y, 0.5, hp.x, hp.y, 8);
            beadGlow.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * bottomFade).toFixed(3)})`);
            beadGlow.addColorStop(0.32, `rgba(37, 99, 235, ${(0.72 * bottomFade).toFixed(3)})`);
            beadGlow.addColorStop(1, 'rgba(37, 99, 235, 0)');
            ctx.fillStyle = beadGlow;
            ctx.beginPath();
            ctx.arc(hp.x, hp.y, 8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 3. Draw front hemisphere dots crisp on top
      for (let i = 0; i < frontDots.length; i += 1) {
        const d = frontDots[i];
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(37, 99, 235, ${d.alpha.toFixed(3)})`;
        ctx.fill();
      }

      // 4. Draw key city nodes with subtle glowing rings
      for (let i = 0; i < CITY_VECTORS.length; i += 1) {
        const rp = rotatePoint(CITY_VECTORS[i], yaw, pitch);
        if (rp.z <= 0.05) continue;
        const sx = cx + rp.x * radius;
        const sy = cy - rp.y * radius;
        if (sy > height - 8 || sy < 8) continue;
        const bottomFade = Math.max(0, Math.min(1, (height - sy) / 60));
        const pulse = reducedMotion ? 0.5 : (Math.sin(elapsedSec * 2.2 + i * 1.15) + 1) * 0.5;
        const haloR = 5.5 + pulse * 5;
        ctx.beginPath();
        ctx.arc(sx, sy, haloR, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(37, 99, 235, ${(0.12 + pulse * 0.1) * bottomFade})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${0.98 * bottomFade})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(37, 99, 235, ${0.95 * bottomFade})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Soft bottom warm-paper veil so globe melts into #F5F2EB cleanly
      const veil = ctx.createLinearGradient(0, height - 76, 0, height);
      veil.addColorStop(0, 'rgba(245, 242, 235, 0)');
      veil.addColorStop(1, 'rgba(245, 242, 235, 0.96)');
      ctx.fillStyle = veil;
      ctx.fillRect(0, height - 76, width, 76);

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ro?.disconnect();
    };
  }, []);

  const currentItem = LIVE_FEED_ITEMS[feedIdx];

  return (
    <div ref={wrapRef} className="lc4-globe-horizon" aria-label="全球分身实时引荐网络">
      <canvas ref={canvasRef} className="lc4-globe-canvas" aria-hidden="true" />
      <div className="lc4-globe-pill-anchor">
        <div key={feedIdx} className="lc4-globe-live-pill" role="status" aria-live="polite">
          <i className="lc4-globe-live-dot" aria-hidden="true" />
          <span className="lc4-globe-live-time">{currentItem.time}</span>
          <span className="lc4-globe-live-sep" aria-hidden="true">·</span>
          <span className="lc4-globe-live-text">{currentItem.text}</span>
        </div>
      </div>
    </div>
  );
};
