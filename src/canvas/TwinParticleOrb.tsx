import React, { useEffect, useRef } from 'react';

export type TwinOrbState = 'frozen' | 'idle' | 'listening' | 'thinking' | 'speaking';

export interface TwinParticleOrbProps {
  variant?: 'cobalt' | 'emerald';
  size?: number;
  state?: TwinOrbState;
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

const ORB_POINTS_LARGE = buildFibonacciPoints(112);
const ORB_POINTS_COMPACT = buildFibonacciPoints(56);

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

const STATE_MOTION: Record<TwinOrbState, { speed: number; pulseFreq: number; pulseAmp: number; halo: boolean }> = {
  frozen: { speed: 0, pulseFreq: 0, pulseAmp: 0, halo: false },
  idle: { speed: 0.34, pulseFreq: 0, pulseAmp: 0, halo: false },
  listening: { speed: 0.72, pulseFreq: 2.3, pulseAmp: 0.03, halo: true },
  thinking: { speed: 1.25, pulseFreq: 3.5, pulseAmp: 0.044, halo: true },
  speaking: { speed: 1.05, pulseFreq: 3.0, pulseAmp: 0.038, halo: true },
};

export const TwinParticleOrb: React.FC<TwinParticleOrbProps> = ({
  variant = 'cobalt',
  size = 24,
  state,
  active = false,
  animated = true,
  phaseOffset = 0,
  className,
  ariaLabel,
}) => {
  const resolvedState: TwinOrbState = state ?? (!animated ? 'frozen' : active ? 'speaking' : 'idle');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<TwinOrbState>(resolvedState);
  stateRef.current = resolvedState;

  // Persist yaw & elapsed across state changes so speaking -> frozen never jumps!
  const yawRef = useRef(0.4 + phaseOffset * 1.7);
  const elapsedRef = useRef(phaseOffset * 2.3);

  const isFrozen = resolvedState === 'frozen' || !animated;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = PALETTES[variant];
    const points = size <= 28 ? ORB_POINTS_COMPACT : ORB_POINTS_LARGE;
    const isTiny = size <= 20;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const shouldAnimate = !isFrozen && !reducedMotion;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const baseRadius = size * 0.38;
    const pitch = 0.28;
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    let lastTime = performance.now();
    let rafId = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const curState = stateRef.current;
      const cfg = STATE_MOTION[curState];

      if (shouldAnimate && cfg.speed > 0) {
        elapsedRef.current += dt;
        yawRef.current += dt * cfg.speed;
      }

      ctx.clearRect(0, 0, size, size);

      const breathe =
        shouldAnimate && cfg.pulseAmp > 0
          ? 1 + Math.sin(elapsedRef.current * cfg.pulseFreq) * cfg.pulseAmp
          : 1;
      const radius = baseRadius * breathe;

      if (cfg.halo) {
        const ringPulse = shouldAnimate ? (Math.sin(elapsedRef.current * cfg.pulseFreq) + 1) * 0.5 : 0.5;
        const haloGrad = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, size * 0.5);
        haloGrad.addColorStop(
          0,
          `rgba(${palette.rgb}, ${(palette.haloAlpha * (0.62 + ringPulse * 0.45)).toFixed(3)})`,
        );
        haloGrad.addColorStop(1, `rgba(${palette.rgb}, 0)`);
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }

      const coreGrad = ctx.createRadialGradient(
        cx - radius * 0.22,
        cy - radius * 0.24,
        radius * 0.06,
        cx,
        cy,
        radius * 1.06,
      );
      const ca = isTiny ? 0.14 : cfg.halo ? palette.coreActiveAlpha : palette.coreAlpha;
      coreGrad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.9, ca + 0.44).toFixed(3)})`);
      coreGrad.addColorStop(0.45, `rgba(${palette.hiRgb}, ${(ca * 0.9).toFixed(3)})`);
      coreGrad.addColorStop(0.85, `rgba(${palette.rgb}, ${(ca * 0.5).toFixed(3)})`);
      coreGrad.addColorStop(1, `rgba(${palette.rgb}, 0)`);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.06, 0, Math.PI * 2);
      ctx.fill();

      const cosY = Math.cos(yawRef.current);
      const sinY = Math.sin(yawRef.current);
      const front: Array<{ x: number; y: number; r: number; alpha: number; hi: boolean }> = [];
      const dotScale = isTiny ? Math.max(0.85, size / 20) : Math.max(0.7, size / 28);

      for (let i = 0; i < points.length; i += 1) {
        const p = points[i];
        const x1 = p.x * cosY + p.z * sinY;
        const z1 = -p.x * sinY + p.z * cosY;
        const y2 = p.y * cosP - z1 * sinP;
        const z2 = p.y * sinP + z1 * cosP;

        const sx = cx + x1 * radius;
        const sy = cy - y2 * radius;

        if (z2 < 0) {
          const depth = (z2 + 1) * 0.5;
          const alpha = (0.08 + depth * 0.14) * (cfg.halo ? 1.15 : 1);
          ctx.beginPath();
          ctx.arc(sx, sy, (0.46 + depth * 0.24) * dotScale, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${palette.rgb}, ${Math.min(0.4, alpha).toFixed(3)})`;
          ctx.fill();
        } else {
          const alpha = Math.min(0.96, (0.42 + z2 * 0.52) * (cfg.halo ? 1.1 : 0.96));
          const r = (0.56 + z2 * 0.4) * dotScale;
          const hi = cfg.halo && z2 > 0.72 && x1 < 0.2 && y2 > 0.1;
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
  }, [variant, size, isFrozen]);

  return (
    <span
      className={`lc4-orb-wrap is-${variant} is-${resolvedState} ${className || ''}`.trim()}
      style={{ width: size, height: size }}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    >
      <canvas ref={canvasRef} className="lc4-orb-canvas" />
    </span>
  );
};
