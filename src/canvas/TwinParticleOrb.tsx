import React, { useEffect, useRef } from 'react';

export type TwinOrbState =
  | 'frozen'
  | 'hibernating'
  | 'awakening'
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking';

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

const ORB_POINTS_HERO = buildFibonacciPoints(220);
const ORB_POINTS_LARGE = buildFibonacciPoints(128);
const ORB_POINTS_COMPACT = buildFibonacciPoints(64);

const PALETTES = {
  cobalt: {
    deepRgb: '29, 78, 216',
    rgb: '37, 99, 235',
    brightRgb: '96, 165, 250',
    hiRgb: '191, 219, 254',
    haloAlpha: 0.34,
  },
  emerald: {
    deepRgb: '4, 120, 87',
    rgb: '16, 152, 112',
    brightRgb: '52, 211, 153',
    hiRgb: '167, 243, 208',
    haloAlpha: 0.32,
  },
} as const;

const STATE_MOTION: Record<
  TwinOrbState,
  { speed: number; pulseFreq: number; pulseAmp: number; halo: boolean }
> = {
  frozen: { speed: 0, pulseFreq: 0, pulseAmp: 0, halo: false },
  hibernating: { speed: 0, pulseFreq: 0, pulseAmp: 0, halo: false },
  awakening: { speed: 0.65, pulseFreq: 2.1, pulseAmp: 0.042, halo: true },
  idle: { speed: 0.38, pulseFreq: 1.4, pulseAmp: 0.018, halo: false },
  listening: { speed: 0.78, pulseFreq: 2.4, pulseAmp: 0.032, halo: true },
  thinking: { speed: 1.32, pulseFreq: 3.6, pulseAmp: 0.046, halo: true },
  speaking: { speed: 1.08, pulseFreq: 3.1, pulseAmp: 0.04, halo: true },
};

export const TwinParticleOrb: React.FC<TwinParticleOrbProps> = ({
  variant = 'cobalt',
  size = 28,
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
  const yawRef = useRef(0.45 + phaseOffset * 1.7);
  const elapsedRef = useRef(phaseOffset * 2.3);

  const isFrozen = resolvedState === 'frozen' || resolvedState === 'hibernating' || !animated;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = PALETTES[variant];
    const isHero = size >= 52;
    const isTiny = size <= 22;
    const points = isHero
      ? ORB_POINTS_HERO
      : size <= 28
        ? ORB_POINTS_COMPACT
        : ORB_POINTS_LARGE;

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
    const baseRadius = isHero ? size * 0.37 : size * 0.42;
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
      const showHalo = cfg.halo || (isHero && curState !== 'hibernating');

      // 1. Volumetric atmospheric aura so the sphere pops unmistakably on warm paper #F5F2EB
      if (showHalo) {
        const ringPulse =
          shouldAnimate && cfg.pulseFreq > 0
            ? (Math.sin(elapsedRef.current * cfg.pulseFreq) + 1) * 0.5
            : 0.45;
        const haloStrength = cfg.halo ? palette.haloAlpha : palette.haloAlpha * 0.65;
        const haloGrad = ctx.createRadialGradient(cx, cy, radius * 0.55, cx, cy, size * 0.5);
        haloGrad.addColorStop(
          0,
          `rgba(${palette.rgb}, ${(haloStrength * (0.72 + ringPulse * 0.38)).toFixed(3)})`,
        );
        haloGrad.addColorStop(
          0.62,
          `rgba(${palette.brightRgb}, ${(haloStrength * 0.28).toFixed(3)})`,
        );
        haloGrad.addColorStop(1, `rgba(${palette.rgb}, 0)`);
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Sculptural glowing volumetric core (dimensional 3D jewel-like body)
      const coreGrad = ctx.createRadialGradient(
        cx - radius * 0.28,
        cy - radius * 0.3,
        radius * 0.05,
        cx + radius * 0.08,
        cy + radius * 0.08,
        radius * 1.04,
      );
      const bodyBoost = isHero ? 1.15 : isTiny ? 0.92 : 1.02;
      coreGrad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.95, 0.86 * bodyBoost).toFixed(3)})`);
      coreGrad.addColorStop(0.32, `rgba(${palette.hiRgb}, ${Math.min(0.85, 0.68 * bodyBoost).toFixed(3)})`);
      coreGrad.addColorStop(0.68, `rgba(${palette.rgb}, ${Math.min(0.62, 0.42 * bodyBoost).toFixed(3)})`);
      coreGrad.addColorStop(0.95, `rgba(${palette.deepRgb}, ${Math.min(0.45, 0.28 * bodyBoost).toFixed(3)})`);
      coreGrad.addColorStop(1, `rgba(${palette.deepRgb}, 0)`);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.02, 0, Math.PI * 2);
      ctx.fill();

      // Delicate luminous glass rim on Hero & Medium orbs
      if (size >= 28) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${palette.rgb}, ${isHero ? '0.28' : '0.22'})`;
        ctx.lineWidth = isHero ? 1.2 : 0.9;
        ctx.stroke();
      }

      // Subtle living orbital filament on Hero orbs (>= 52px)
      if (isHero && curState !== 'hibernating') {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(yawRef.current * 0.35 - 0.42);
        ctx.scale(1, 0.36);
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.12, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${palette.rgb}, ${cfg.halo ? '0.26' : '0.16'})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      }

      // 3. 3D Fibonacci Particle Field (high-contrast back & front hemisphere depth)
      const cosY = Math.cos(yawRef.current);
      const sinY = Math.sin(yawRef.current);
      const front: Array<{ x: number; y: number; r: number; alpha: number; hi: boolean }> = [];
      const dotScale = isHero
        ? Math.max(1.35, size / 44)
        : isTiny
          ? Math.max(0.95, size / 20)
          : Math.max(0.9, size / 26);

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
          const alpha = (0.14 + depth * 0.22) * (cfg.halo ? 1.15 : 1);
          ctx.beginPath();
          ctx.arc(sx, sy, (0.5 + depth * 0.28) * dotScale, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${palette.deepRgb}, ${Math.min(0.48, alpha).toFixed(3)})`;
          ctx.fill();
        } else {
          const alpha = Math.min(1, (0.56 + z2 * 0.44) * (cfg.halo ? 1.08 : 1));
          const r = (0.64 + z2 * 0.48) * dotScale;
          const hi = z2 > 0.68 && x1 < 0.22 && y2 > 0.08;
          front.push({ x: sx, y: sy, r, alpha, hi });
        }
      }

      for (let i = 0; i < front.length; i += 1) {
        const d = front[i];
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = d.hi
          ? `rgba(255, 255, 255, ${Math.min(0.98, d.alpha).toFixed(3)})`
          : `rgba(${palette.deepRgb}, ${d.alpha.toFixed(3)})`;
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
