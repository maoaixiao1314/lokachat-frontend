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
  /** 'ink' (default, also aliases 'cobalt' for your twin) or 'emerald' (peer twin during 4-round dialogue) */
  variant?: 'ink' | 'cobalt' | 'emerald';
  size?: number;
  state?: TwinOrbState;
  active?: boolean;
  animated?: boolean;
  /** Show the dual precision hairline calibration rings from the original voice-call orb */
  showRings?: boolean;
  phaseOffset?: number;
  className?: string;
  ariaLabel?: string;
}

interface OrbParticle {
  lat: number;
  lon: number;
  speed: number;
  radiusJitter: number;
  size: number;
  alpha: number;
  slateTint: boolean;
}

const TARGET_ENERGY: Record<TwinOrbState, number> = {
  frozen: 0.24,
  hibernating: 0.06,
  awakening: 0.34,
  idle: 0.24,
  listening: 0.56,
  thinking: 0.78,
  speaking: 1.0,
};

/**
 * Exact architectural Ink & Slate 3D fluid wave particle sphere restored from
 * the original voice-call version (src/tv/ParticleOrb.tsx + .tv-orb-shell).
 * Scales wave amplitude & particle size cleanly from 16px up to 104px+.
 */
export const TwinParticleOrb: React.FC<TwinParticleOrbProps> = ({
  variant = 'ink',
  size = 104,
  state,
  active = false,
  animated = true,
  showRings,
  phaseOffset = 0,
  className,
  ariaLabel = '你的专属分身',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const resolvedState: TwinOrbState =
    state ?? (!animated ? 'frozen' : active ? 'speaking' : 'idle');

  const isSpeaking =
    resolvedState === 'speaking' ||
    resolvedState === 'thinking' ||
    resolvedState === 'listening';
  const isHibernating = resolvedState === 'hibernating';
  const isStatic = resolvedState === 'frozen' || isHibernating || !animated;
  const shouldShowRings = showRings ?? size >= 56;
  const isPeer = variant === 'emerald';

  const targetEnergyRef = useRef(TARGET_ENERGY[resolvedState]);
  targetEnergyRef.current = TARGET_ENERGY[resolvedState];

  const staticRef = useRef(isStatic);
  staticRef.current = isStatic;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.5 : 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    // Fibonacci sphere distribution matching original voice-call ParticleOrb.tsx
    const count = size < 32 ? 56 : 96;
    const scale = size / 104;
    const particles: OrbParticle[] = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i += 1) {
      const y = 1 - (i / (count - 1)) * 2;
      const lat = Math.asin(Math.max(-1, Math.min(1, y)));
      const lon = goldenAngle * i;
      particles.push({
        lat,
        lon,
        speed: 0.35 + (i % 7) * 0.06,
        radiusJitter: ((i * 19) % 10) / 10,
        size: Math.max(0.55, (0.9 + ((i * 13) % 10) * 0.11) * Math.max(0.52, scale)),
        alpha: 0.36 + ((i * 7) % 10) * 0.06,
        slateTint: i % 3 === 0,
      });
    }

    let rafId = 0;
    let energy = targetEnergyRef.current;
    const cx = size / 2;
    const cy = size / 2;
    const baseRadius = size * 0.34;
    const waveScale = Math.max(0.32, scale);

    // Primary ink & secondary slate (or refined emerald-ink for peer twin)
    const primaryRgb = isPeer ? '15, 81, 50' : '15, 17, 21';
    const secondaryRgb = isPeer ? '20, 122, 91' : '100, 116, 139';

    const drawFrame = (tSec: number, curEnergy: number) => {
      ctx.clearRect(0, 0, size, size);

      // Subtle architectural ink/slate radial mist for warm paper & pure white backdrop
      const coreGrad = ctx.createRadialGradient(
        cx,
        cy,
        Math.max(1, 2 * scale),
        cx,
        cy,
        baseRadius * 1.48,
      );
      coreGrad.addColorStop(0, `rgba(${primaryRgb}, ${(0.07 + curEnergy * 0.07).toFixed(3)})`);
      coreGrad.addColorStop(0.55, `rgba(${secondaryRgb}, ${(0.035 + curEnergy * 0.04).toFixed(3)})`);
      coreGrad.addColorStop(1, `rgba(${secondaryRgb}, 0)`);
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.48, 0, Math.PI * 2);
      ctx.fill();

      // Inner hairline calibration circle
      ctx.strokeStyle = `rgba(${primaryRgb}, ${(0.11 + curEnergy * 0.12).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.6, 0.85 * Math.max(0.7, scale));
      ctx.beginPath();
      ctx.arc(
        cx,
        cy,
        baseRadius * (0.98 + Math.sin(tSec * 2.4) * 0.03 * curEnergy),
        0,
        Math.PI * 2,
      );
      ctx.stroke();

      // Project 3D fluid wave particles back-to-front
      const projected: Array<{
        x: number;
        y: number;
        z: number;
        r: number;
        a: number;
        slateTint: boolean;
      }> = [];

      for (const p of particles) {
        const wave =
          (Math.sin(tSec * (1.8 + p.speed) + p.lon * 2.2) * (1.8 + curEnergy * 4.4) +
            Math.cos(tSec * 2.6 + p.lat * 3.1) * (1.1 + curEnergy * 2.8)) *
          waveScale;
        const rad = baseRadius + wave * (0.45 + p.radiusJitter * 0.55);
        const rotLon = p.lon + tSec * (0.42 + curEnergy * 0.55);
        const rotLat = p.lat + Math.sin(tSec * 0.7 + p.lon) * 0.08;

        const cosLat = Math.cos(rotLat);
        const x3 = rad * cosLat * Math.cos(rotLon);
        const y3 = rad * Math.sin(rotLat);
        const z3 = rad * cosLat * Math.sin(rotLon);

        const depth = (z3 + baseRadius * 1.4) / (baseRadius * 2.8);
        projected.push({
          x: cx + x3,
          y: cy + y3,
          z: z3,
          r: p.size * (0.68 + depth * 0.72),
          a: Math.min(0.92, p.alpha * (0.34 + depth * 0.92) * (0.85 + curEnergy * 0.3)),
          slateTint: p.slateTint || depth < 0.42,
        });
      }

      projected.sort((a, b) => a.z - b.z);

      for (const pt of projected) {
        ctx.fillStyle = pt.slateTint
          ? `rgba(${secondaryRgb}, ${(pt.a * 0.85).toFixed(3)})`
          : `rgba(${primaryRgb}, ${pt.a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (staticRef.current || reducedMotion) {
      drawFrame(1.4 + phaseOffset, targetEnergyRef.current);
      return;
    }

    let inView = true;
    let docVisible = typeof document === 'undefined' ? true : !document.hidden;

    const render = (now: number) => {
      if (!inView || !docVisible) {
        rafId = 0;
        return;
      }
      const tSec = now * 0.001 + phaseOffset;
      energy += (targetEnergyRef.current - energy) * 0.07;
      drawFrame(tSec, energy);
      rafId = window.requestAnimationFrame(render);
    };

    const resumeIfVisible = () => {
      if (inView && docVisible && !rafId) {
        rafId = window.requestAnimationFrame(render);
      } else if ((!inView || !docVisible) && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          inView = entries[0]?.isIntersecting ?? true;
          resumeIfVisible();
        },
        { rootMargin: '80px 0px' },
      );
      io.observe(canvas);
    }

    const onVis = () => {
      docVisible = !document.hidden;
      resumeIfVisible();
    };
    document.addEventListener('visibilitychange', onVis);

    rafId = window.requestAnimationFrame(render);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [size, isPeer, isStatic, phaseOffset]);

  const ringPad = shouldShowRings ? Math.round(size * 0.36) : 0;
  const shellSize = size + ringPad;
  const innerInset = Math.max(8, Math.round(ringPad * 0.34));

  return (
    <span
      className={`lc4-orb-shell ${shouldShowRings ? 'has-rings' : ''} ${
        isSpeaking ? 'is-speaking' : ''
      } ${isHibernating ? 'is-hibernating' : ''} ${isPeer ? 'is-peer' : ''} ${
        className || ''
      }`.trim()}
      style={{ width: shellSize, height: shellSize }}
      role="img"
      aria-label={ariaLabel}
    >
      {shouldShowRings && (
        <>
          <span className="lc4-orb-ring lc4-orb-ring-outer" aria-hidden="true" />
          <span
            className="lc4-orb-ring lc4-orb-ring-inner"
            style={{ inset: innerInset }}
            aria-hidden="true"
          />
        </>
      )}
      <canvas
        ref={canvasRef}
        className="lc4-orb-canvas"
        style={{ width: size, height: size }}
      />
    </span>
  );
};
