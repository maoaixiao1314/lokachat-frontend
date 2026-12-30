import React, { useEffect, useRef } from 'react';

export interface TwinParticleOrbProps {
  variant?: 'cobalt' | 'emerald';
  size?: number;
  active?: boolean;
  animated?: boolean;
  phaseOffset?: number;
  className?: string;
  ariaLabel?: string;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function buildFibonacciPoints(count: number): Vec3[] {
  const pts: Vec3[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    pts.push({
      x: Math.cos(theta) * rAtY,
      y,
      z: Math.sin(theta) * rAtY,
    });
  }
  return pts;
}

const ORB_POINTS = buildFibonacciPoints(112);

const PALETTES = {
  cobalt: {
    rgb: '37, 99, 235',
    hiRgb: '147, 197, 253',
    coreAlpha: 0.22,
    coreActiveAlpha: 0.34,
    haloAlpha: 0.24,
  },
  emerald: {
    rgb: '20, 122, 91',
    hiRgb: '110, 231, 183',
    coreAlpha: 0.22,
    coreActiveAlpha: 0.34,
    haloAlpha: 0.24,
  },
} as const;

export const TwinParticleOrb: React.FC<TwinParticleOrbProps> = ({
  variant = 'cobalt',
  size = 28,
  active = false,
  animated = true,
  phaseOffset = 0,
  className,
  ariaLabel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = PALETTES[variant];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const shouldAnimate = animated && !reducedMotion;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const baseRadius = size * 0.38;
    const pitch = 0.28;
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    let yaw = 0.4 + phaseOffset * 1.7;
    let lastTime = performance.now();
    let elapsed = phaseOffset * 2.3;
    let rafId = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const isAct = activeRef.current;

      if (shouldAnimate) {
        elapsed += dt;
        yaw += dt * (isAct ? 1.1 : 0.42);
      }

      ctx.clearRect(0, 0, size, size);

      const breathe = shouldAnimate
        ? 1 + Math.sin(elapsed * (isAct ? 3.4 : 1.7)) * (isAct ? 0.05 : 0.018)
        : 1;
      const radius = baseRadius * breathe;

      // Subtle outer active pulse ring
      if (isAct) {
        const ringPulse = shouldAnimate ? (Math.sin(elapsed * 3.1) + 1) * 0.5 : 0.5;
        const haloGrad = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, size * 0.5);
        haloGrad.addColorStop(0, `rgba(${palette.rgb}, ${(palette.haloAlpha * (0.65 + ringPulse * 0.45)).toFixed(3)})`);
        haloGrad.addColorStop(1, `rgba(${palette.rgb}, 0)`);
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Inner luminous spherical core
      const coreGrad = ctx.createRadialGradient(
        cx - radius * 0.22,
        cy - radius * 0.24,
        radius * 0.06,
        cx,
        cy,
        radius * 1.06,
      );
      const ca = isAct ? palette.coreActiveAlpha : palette.coreAlpha;
      coreGrad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.92, ca + 0.48).toFixed(3)})`);
      coreGrad.addColorStop(0.45, `rgba(${palette.hiRgb}, ${(ca * 0.9).toFixed(3)})`);
      coreGrad.addColorStop(0.85, `rgba(${palette.rgb}, ${(ca * 0.52).toFixed(3)})`);
      coreGrad.addColorStop(1, `rgba(${palette.rgb}, 0)`);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.06, 0, Math.PI * 2);
      ctx.fill();

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      // Draw back dots first, collect front dots for crisp z-layering
      const front: Array<{ x: number; y: number; r: number; alpha: number; hi: boolean }> = [];
      const dotScale = Math.max(0.62, size / 28);

      for (let i = 0; i < ORB_POINTS.length; i += 1) {
        const p = ORB_POINTS[i];
        const x1 = p.x * cosY + p.z * sinY;
        const z1 = -p.x * sinY + p.z * cosY;
        const y2 = p.y * cosP - z1 * sinP;
        const z2 = p.y * sinP + z1 * cosP;

        const sx = cx + x1 * radius;
        const sy = cy - y2 * radius;

        if (z2 < 0) {
          const depth = (z2 + 1) * 0.5;
          const alpha = (0.08 + depth * 0.14) * (isAct ? 1.18 : 1);
          ctx.beginPath();
          ctx.arc(sx, sy, (0.48 + depth * 0.25) * dotScale, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${palette.rgb}, ${Math.min(0.42, alpha).toFixed(3)})`;
          ctx.fill();
        } else {
          const alpha = Math.min(
            0.96,
            (0.38 + z2 * 0.54) * (isAct ? 1.12 : 0.96),
          );
          const r = (0.58 + z2 * 0.42) * dotScale;
          const hi = isAct && z2 > 0.72 && x1 < 0.2 && y2 > 0.1;
          front.push({ x: sx, y: sy, r, alpha, hi });
        }
      }

      for (let i = 0; i < front.length; i += 1) {
        const d = front[i];
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = d.hi
          ? `rgba(255, 255, 255, ${Math.min(0.95, d.alpha).toFixed(3)})`
          : `rgba(${palette.rgb}, ${d.alpha.toFixed(3)})`;
        ctx.fill();
      }

      if (shouldAnimate) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    if (shouldAnimate) {
      rafId = window.requestAnimationFrame(draw);
    } else {
      draw(performance.now());
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [variant, size, animated, phaseOffset]);

  return (
    <span
      className={`lc4-orb-wrap ${active ? 'is-active' : ''} is-${variant} ${className || ''}`.trim()}
      style={{ width: size, height: size }}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    >
      <canvas ref={canvasRef} className="lc4-orb-canvas" />
    </span>
  );
};
