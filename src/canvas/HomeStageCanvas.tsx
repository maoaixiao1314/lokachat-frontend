import React, { useEffect, useRef } from 'react';

/* ════════════════════════════════════════════════════════════════
   Shared Performance Guards & Physics Primitives
   - IntersectionObserver(80px) + visibilitychange offscreen pause
   - DPR capping (<=2 desktop, <=1.5 narrow/lightweight)
   - Zero shadowBlur, zero per-frame array allocations
   - Full prefers-reduced-motion support
   ════════════════════════════════════════════════════════════════ */

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

/**
 * Single rAF damped spring writing --rx, --ry, --mx, --my directly to DOM style.
 * Eliminates high-frequency React setState re-renders on pointer move.
 */
export function useSpringVars(
  ref: React.RefObject<HTMLElement | null>,
  opts?: { maxRx?: number; maxRy?: number; stiffness?: number; damping?: number },
) {
  const maxRx = opts?.maxRx ?? 3.5;
  const maxRy = opts?.maxRy ?? 4.2;
  const k = opts?.stiffness ?? 0.14;
  const d = opts?.damping ?? 0.78;

  const stateRef = useRef({
    rx: 0,
    ry: 0,
    mx: 50,
    my: 38,
    trx: 0,
    try_: 0,
    tmx: 50,
    tmy: 38,
    vrx: 0,
    vry: 0,
    rafId: 0,
    running: false,
  });

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const isNarrow = () => window.innerWidth <= 980;
    const s = stateRef.current;

    const tick = () => {
      s.vrx = (s.vrx + (s.trx - s.rx) * k) * d;
      s.vry = (s.vry + (s.try_ - s.ry) * k) * d;
      s.rx += s.vrx;
      s.ry += s.vry;
      s.mx += (s.tmx - s.mx) * 0.18;
      s.my += (s.tmy - s.my) * 0.18;

      el.style.setProperty('--rx', `${s.rx.toFixed(3)}deg`);
      el.style.setProperty('--ry', `${s.ry.toFixed(3)}deg`);
      el.style.setProperty('--mx', `${s.mx.toFixed(1)}%`);
      el.style.setProperty('--my', `${s.my.toFixed(1)}%`);

      const settled =
        Math.abs(s.trx - s.rx) < 0.01 &&
        Math.abs(s.try_ - s.ry) < 0.01 &&
        Math.abs(s.vrx) < 0.01 &&
        Math.abs(s.vry) < 0.01 &&
        Math.abs(s.tmx - s.mx) < 0.15 &&
        Math.abs(s.tmy - s.my) < 0.15;

      if (settled) {
        s.running = false;
        s.rafId = 0;
        return;
      }
      s.rafId = window.requestAnimationFrame(tick);
    };

    const ensureLoop = () => {
      if (!s.running) {
        s.running = true;
        s.rafId = window.requestAnimationFrame(tick);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (isNarrow() || e.pointerType === 'touch') return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      s.trx = (0.5 - py) * 2 * maxRx;
      s.try_ = (px - 0.5) * 2 * maxRy;
      s.tmx = px * 100;
      s.tmy = py * 100;
      ensureLoop();
    };

    const onLeave = () => {
      s.trx = 0;
      s.try_ = 0;
      s.tmx = 50;
      s.tmy = 38;
      ensureLoop();
    };

    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });

    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      if (s.rafId) window.cancelAnimationFrame(s.rafId);
      s.running = false;
      s.rafId = 0;
    };
  }, [ref, maxRx, maxRy, k, d]);
}

function attachVisibilityGuard(
  target: Element,
  onVisibilityChange: (visible: boolean) => void,
): () => void {
  let inView = true;
  let docVisible = typeof document === 'undefined' ? true : !document.hidden;

  const emit = () => onVisibilityChange(inView && docVisible);

  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
        emit();
      },
      { rootMargin: '80px 0px' },
    );
    io.observe(target);
  }

  const onVis = () => {
    docVisible = !document.hidden;
    emit();
  };
  document.addEventListener('visibilitychange', onVis);

  return () => {
    io?.disconnect();
    document.removeEventListener('visibilitychange', onVis);
  };
}

function cubicBezier(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}

/* ════════════════════════════════════════════════════════════════
   1. MemoryLatticeCanvas (Section 1 · Tab 1 Interactive Memory Grid)
   - 4x3 delicate porcelain dot lattice + 4 rule anchors
   - Fires 18 glowing cobalt/emerald Bezier particles on rule toggle
   ════════════════════════════════════════════════════════════════ */

export interface MemoryLatticeCanvasProps {
  activeRules: boolean[];
  pulseNonce: number;
  lastAnchorIdx: number;
  lastActionAdd: boolean;
}

export const MemoryLatticeCanvas: React.FC<MemoryLatticeCanvasProps> = ({
  activeRules,
  pulseNonce,
  lastAnchorIdx,
  lastActionAdd,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeRulesRef = useRef(activeRules);
  activeRulesRef.current = activeRules;

  const poolRef = useRef(
    Array.from({ length: 64 }, () => ({
      alive: false,
      t: 0,
      speed: 0.03,
      anchor: 0,
      isAdd: true,
      offset: 0,
      r: 1.8,
      isGreen: false,
    })),
  );
  const ripplesRef = useRef<Array<{ anchor: number; t: number; isGreen: boolean }>>([]);

  useEffect(() => {
    if (pulseNonce <= 0 || prefersReducedMotion()) return;
    const pool = poolRef.current;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < 18; i += 1) {
      const p = pool[i];
      if (!p.alive) {
        p.alive = true;
        p.t = lastActionAdd ? 0 : 1;
        p.speed = 0.026 + (spawned % 5) * 0.005;
        p.anchor = Math.max(0, Math.min(3, lastAnchorIdx));
        p.isAdd = lastActionAdd;
        p.offset = ((spawned - 8.5) / 9) * 26;
        p.r = 1.4 + (spawned % 4) * 0.3;
        p.isGreen = spawned % 3 === 0;
        spawned += 1;
      }
    }
    ripplesRef.current.push({
      anchor: Math.max(0, Math.min(3, lastAnchorIdx)),
      t: 0,
      isGreen: lastActionAdd,
    });
  }, [pulseNonce, lastAnchorIdx, lastActionAdd]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = prefersReducedMotion();
    let w = canvas.clientWidth || 168;
    let h = canvas.clientHeight || 112;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let visible = true;
    let rafId = 0;

    const anchors = () => [
      { x: w * 0.28, y: h * 0.32 },
      { x: w * 0.72, y: h * 0.32 },
      { x: w * 0.28, y: h * 0.7 },
      { x: w * 0.72, y: h * 0.7 },
    ];

    const resize = () => {
      w = Math.max(120, canvas.clientWidth || 168);
      h = Math.max(84, canvas.clientHeight || 112);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      const tSec = now * 0.001;
      const pts = anchors();
      const rules = activeRulesRef.current;

      // 4x3 lattice background points
      ctx.fillStyle = 'rgba(13, 17, 23, 0.11)';
      for (let gx = 0; gx < 4; gx += 1) {
        for (let gy = 0; gy < 3; gy += 1) {
          const lx = w * (0.16 + gx * 0.226);
          const ly = h * (0.2 + gy * 0.3);
          ctx.beginPath();
          ctx.arc(lx, ly, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Subtle connecting filaments between active anchors
      ctx.lineWidth = 1;
      for (let i = 0; i < pts.length; i += 1) {
        if (!rules[i]) continue;
        for (let j = i + 1; j < pts.length; j += 1) {
          if (!rules[j]) continue;
          ctx.strokeStyle = 'rgba(79, 70, 229, 0.2)';
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[j].x, pts[j].y);
          ctx.stroke();
        }
      }

      // Anchor nodes
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[i];
        const on = Boolean(rules[i]);
        const pulse = reduced ? 0.5 : (Math.sin(tSec * 2.4 + i * 1.3) + 1) * 0.5;
        if (on) {
          ctx.fillStyle = `rgba(79, 70, 229, ${(0.1 + pulse * 0.1).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(a.x, a.y, 8 + pulse * 2.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = i % 2 === 1 ? '#0E7C5B' : '#4F46E5';
          ctx.beginPath();
          ctx.arc(a.x, a.y, 3.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(13, 17, 23, 0.22)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(a.x, a.y, 3.2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Anchor ripples
      const rips = ripplesRef.current;
      for (let i = rips.length - 1; i >= 0; i -= 1) {
        const rp = rips[i];
        rp.t += 0.042;
        if (rp.t >= 1) {
          rips.splice(i, 1);
          continue;
        }
        const a = pts[rp.anchor];
        const radius = 6 + rp.t * 14;
        const alpha = (1 - rp.t) * 0.48;
        ctx.strokeStyle = rp.isGreen
          ? `rgba(14, 124, 91, ${alpha.toFixed(3)})`
          : `rgba(79, 70, 229, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(a.x, a.y, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Traveling Bezier particles
      const pool = poolRef.current;
      for (let i = 0; i < pool.length; i += 1) {
        const p = pool[i];
        if (!p.alive) continue;
        p.t += p.isAdd ? p.speed : -p.speed;
        if (p.t >= 1 || p.t <= 0) {
          p.alive = false;
          continue;
        }
        const target = pts[p.anchor];
        const sx = w * 0.5;
        const sy = h + 6;
        const px = cubicBezier(sx, sx + p.offset, target.x - p.offset * 0.5, target.x, p.t);
        const py = cubicBezier(sy, sy - 28, target.y + 24, target.y, p.t);
        const alpha = Math.sin(p.t * Math.PI) * 0.88;
        ctx.fillStyle = p.isGreen
          ? `rgba(14, 124, 91, ${alpha.toFixed(3)})`
          : `rgba(79, 70, 229, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced && visible) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const stopVis = attachVisibilityGuard(canvas, (v) => {
      visible = v;
      if (v && !reduced && !rafId) {
        rafId = window.requestAnimationFrame(draw);
      } else if (!v && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    });

    if (reduced) {
      draw(performance.now());
    } else {
      rafId = window.requestAnimationFrame(draw);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      stopVis();
    };
  }, []);

  return <canvas ref={canvasRef} className="lc4-lattice-canvas" aria-hidden="true" />;
};

/* ════════════════════════════════════════════════════════════════
   2. PrivacyScanCanvas (Section 1 · Tab 2 Optical Scan + Liquid Dissolve)
   - Standby: 1.5px cobalt optical sweep every 3.2s
   - Unlock: 32/16 damped cobalt->emerald particles along the wipe front
   ════════════════════════════════════════════════════════════════ */

export interface PrivacyScanCanvasProps {
  unlocked: boolean;
}

export const PrivacyScanCanvas: React.FC<PrivacyScanCanvasProps> = ({ unlocked }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const unlockedRef = useRef(unlocked);
  const burstRef = useRef<
    Array<{ x: number; y: number; vx: number; vy: number; life: number; r: number }>
  >([]);

  useEffect(() => {
    const prev = unlockedRef.current;
    unlockedRef.current = unlocked;
    if (!prev && unlocked && !prefersReducedMotion()) {
      const canvas = canvasRef.current;
      const w = canvas?.clientWidth || 300;
      const h = canvas?.clientHeight || 136;
      const count = window.innerWidth < 640 ? 16 : 32;
      const arr = burstRef.current;
      arr.length = 0;
      for (let i = 0; i < count; i += 1) {
        const row = i % 2;
        arr.push({
          x: w * (0.28 + Math.random() * 0.56),
          y: h * (row === 0 ? 0.22 : 0.56) + (Math.random() - 0.5) * 14,
          vx: 1.0 + Math.random() * 1.6,
          vy: (Math.random() - 0.5) * 1.1,
          life: 1,
          r: 1.2 + Math.random() * 1.1,
        });
      }
    }
  }, [unlocked]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = prefersReducedMotion();
    let w = canvas.clientWidth || 300;
    let h = canvas.clientHeight || 136;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let visible = true;
    let rafId = 0;

    const resize = () => {
      w = Math.max(160, canvas.clientWidth || 300);
      h = Math.max(96, canvas.clientHeight || 136);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, w, h);

      // Standby optical vertical sweep every 3.2s when locked
      if (!unlockedRef.current && !reduced) {
        const phase = (now % 3200) / 3200;
        if (phase < 0.42) {
          const p = phase / 0.42;
          const y = p * h;
          const trail = ctx.createLinearGradient(0, Math.max(0, y - 18), 0, y);
          trail.addColorStop(0, 'rgba(79, 70, 229, 0)');
          trail.addColorStop(1, 'rgba(79, 70, 229, 0.12)');
          ctx.fillStyle = trail;
          ctx.fillRect(0, Math.max(0, y - 18), w, Math.min(18, y));

          ctx.fillStyle = 'rgba(79, 70, 229, 0.44)';
          ctx.fillRect(0, y, w, 1.5);
        }
      }

      // Liquid dissolve particles
      const burst = burstRef.current;
      for (let i = burst.length - 1; i >= 0; i -= 1) {
        const pt = burst[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vx *= 0.93;
        pt.vy *= 0.93;
        pt.life -= 0.026;
        if (pt.life <= 0) {
          burst.splice(i, 1);
          continue;
        }
        const mix = 1 - pt.life;
        const rC = Math.round(79 - mix * 65);
        const gC = Math.round(70 + mix * 54);
        const bC = Math.round(229 - mix * 138);
        ctx.fillStyle = `rgba(${rC}, ${gC}, ${bC}, ${(pt.life * 0.82).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced && visible) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const stopVis = attachVisibilityGuard(canvas, (v) => {
      visible = v;
      if (v && !reduced && !rafId) {
        rafId = window.requestAnimationFrame(draw);
      } else if (!v && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    });

    if (!reduced) {
      rafId = window.requestAnimationFrame(draw);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      stopVis();
    };
  }, []);

  return <canvas ref={canvasRef} className="lc4-privacy-scan-canvas" aria-hidden="true" />;
};

/* ════════════════════════════════════════════════════════════════
   3. AiConvergenceCanvas (Section 1 · Tab 3 AI Memory Convergence)
   - 48/24 pre-allocated particles along 3 cubic Bezier streams into Twin Orb
   - Active source speeds up 1.55x, turns emerald #0E7C5B at t > 0.82
   - Arrival ripple 16->44px + 8-particle burst on source switch
   ════════════════════════════════════════════════════════════════ */

export interface AiConvergenceCanvasProps {
  activeSourceIdx: number; // 0 = Claude, 1 = Codex, 2 = ChatGPT
}

export const AiConvergenceCanvas: React.FC<AiConvergenceCanvasProps> = ({ activeSourceIdx }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeIdxRef = useRef(activeSourceIdx);

  const particlesRef = useRef(
    Array.from({ length: 48 }, (_, i) => ({
      lane: i % 3,
      t: (i / 48) % 1,
      baseSpeed: 0.009 + (i % 6) * 0.0011,
      phase: i * 1.13,
      r: 1.35 + (i % 3) * 0.45,
      isInk: i % 3 === 0,
      burst: false,
    })),
  );
  const ripplesRef = useRef<Array<{ t: number }>>([]);

  useEffect(() => {
    activeIdxRef.current = activeSourceIdx;
    if (prefersReducedMotion()) return;
    // Emit 8-particle pulse on lane switch
    const pts = particlesRef.current;
    let pulsed = 0;
    for (let i = 0; i < pts.length && pulsed < 8; i += 1) {
      if (pts[i].lane === activeSourceIdx) {
        pts[i].t = 0.02 + pulsed * 0.045;
        pts[i].burst = true;
        pulsed += 1;
      }
    }
    ripplesRef.current.push({ t: 0 });
  }, [activeSourceIdx]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = prefersReducedMotion();
    let w = canvas.clientWidth || 320;
    let h = canvas.clientHeight || 112;
    let dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.5 : 2);
    let visible = true;
    let rafId = 0;

    const resize = () => {
      w = Math.max(200, canvas.clientWidth || 320);
      h = Math.max(88, canvas.clientHeight || 112);
      dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.5 : 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      const tSec = now * 0.001;
      const activeLane = activeIdxRef.current;
      const sxArr = [w * 0.16, w * 0.5, w * 0.84];
      const cx = w * 0.5;
      const cy = h - 18;

      // 3 cubic Bezier tracks
      for (let lane = 0; lane < 3; lane += 1) {
        const sx = sxArr[lane];
        const isOn = lane === activeLane;
        ctx.beginPath();
        ctx.moveTo(sx, 2);
        ctx.bezierCurveTo(sx, 44, cx, cy - 42, cx, cy);
        if (isOn) {
          const grad = ctx.createLinearGradient(sx, 2, cx, cy);
          grad.addColorStop(0, 'rgba(79, 70, 229, 0.44)');
          grad.addColorStop(0.78, 'rgba(79, 70, 229, 0.34)');
          grad.addColorStop(1, 'rgba(14, 124, 91, 0.52)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.65;
        } else {
          ctx.strokeStyle = 'rgba(13, 17, 23, 0.08)';
          ctx.lineWidth = 1;
        }
        ctx.stroke();
      }

      // Arrival ripples around Twin Orb core
      const rips = ripplesRef.current;
      for (let i = rips.length - 1; i >= 0; i -= 1) {
        const rp = rips[i];
        rp.t += 0.032;
        if (rp.t >= 1) {
          rips.splice(i, 1);
          continue;
        }
        const ease = 1 - Math.pow(1 - rp.t, 3);
        const radius = 16 + ease * 28;
        const alpha = (1 - rp.t) * 0.36;
        ctx.strokeStyle = `rgba(14, 124, 91, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Pre-allocated particles
      const pts = particlesRef.current;
      const count = window.innerWidth < 640 ? 24 : pts.length;
      for (let i = 0; i < count; i += 1) {
        const p = pts[i];
        const isOn = p.lane === activeLane;
        if (!reduced) {
          p.t += p.baseSpeed * (isOn ? 1.55 : 0.78) * (p.burst ? 1.35 : 1);
          if (p.t >= 1) {
            p.t = 0;
            p.burst = false;
            if (isOn && rips.length < 4 && i % 4 === 0) {
              rips.push({ t: 0 });
            }
          }
        }
        const sx = sxArr[p.lane];
        const sway = Math.sin(tSec * 4.2 + p.phase) * 1.8 * (1 - p.t);
        const px = cubicBezier(sx, sx, cx, cx, p.t) + sway;
        const py = cubicBezier(2, 44, cy - 42, cy, p.t);
        const fade = Math.sin(p.t * Math.PI);
        const alpha = fade * (isOn ? 0.92 : 0.36);

        const rgb = p.t > 0.82 ? '14, 124, 91' : p.isInk && !isOn ? '17, 19, 26' : '79, 70, 229';
        // Soft outer halo circle (zero shadowBlur!)
        ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.24).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, p.r * 2.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced && visible) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const stopVis = attachVisibilityGuard(canvas, (v) => {
      visible = v;
      if (v && !reduced && !rafId) {
        rafId = window.requestAnimationFrame(draw);
      } else if (!v && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    });

    if (reduced) {
      draw(performance.now());
    } else {
      rafId = window.requestAnimationFrame(draw);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      stopVis();
    };
  }, []);

  return <canvas ref={canvasRef} className="lc4-ai-conv-canvas" aria-hidden="true" />;
};

/* ════════════════════════════════════════════════════════════════
   4. DualTwinFieldCanvas (Section 2 · Spatial Dual-Twin Encrypted Arena)
   - Beat 0: Left orb radiates 2 cobalt discovery waves rightward
   - Beat 1: 42/24 cobalt verification motes shuttle & collide in encrypted center
   - Beat 2: Entire field converges to emerald #0E7C5B & blooms unlock ripples
   ════════════════════════════════════════════════════════════════ */

export interface DualTwinFieldCanvasProps {
  step: number; // 0, 1, 2
}

export const DualTwinFieldCanvas: React.FC<DualTwinFieldCanvasProps> = ({ step }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stepRef = useRef(step);
  stepRef.current = step;

  const motesRef = useRef(
    Array.from({ length: 42 }, (_, i) => ({
      t: (i / 42) % 1,
      dir: i % 2 === 0 ? 1 : -1,
      speed: 0.015 + (i % 6) * 0.0022,
      arcLift: ((i % 7) - 3) * 16,
      r: 1.5 + (i % 4) * 0.3,
    })),
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = prefersReducedMotion();
    let w = canvas.clientWidth || 260;
    let h = canvas.clientHeight || 220;
    let dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.5 : 2);
    let visible = true;
    let rafId = 0;

    const resize = () => {
      w = Math.max(160, canvas.clientWidth || 260);
      h = Math.max(120, canvas.clientHeight || 220);
      dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.5 : 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      const tSec = now * 0.001;
      const curStep = stepRef.current;
      const lx = w * 0.16;
      const rx = w * 0.84;
      const cy = h * 0.41;
      const mx = w * 0.5;

      // Ambient central aura
      const auraRgb = curStep === 2 ? '14, 124, 91' : '79, 70, 229';
      const aura = ctx.createRadialGradient(mx, cy, 4, mx, cy, w * 0.44);
      aura.addColorStop(0, `rgba(${auraRgb}, ${curStep === 2 ? '0.14' : '0.11'})`);
      aura.addColorStop(1, `rgba(${auraRgb}, 0)`);
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(mx, cy, w * 0.44, 0, Math.PI * 2);
      ctx.fill();

      // Subtle curved guide filaments between the two orbs
      for (let g = -1; g <= 1; g += 1) {
        ctx.beginPath();
        ctx.moveTo(lx, cy);
        ctx.quadraticCurveTo(mx, cy + g * 34, rx, cy);
        ctx.strokeStyle =
          curStep === 2
            ? `rgba(14, 124, 91, ${g === 0 ? 0.38 : 0.16})`
            : `rgba(79, 70, 229, ${g === 0 ? 0.25 : 0.1})`;
        ctx.lineWidth = g === 0 ? 1.5 : 1;
        ctx.stroke();
      }

      // Beat 0: Left orb radiates 2 discovery ripples
      if (curStep === 0) {
        for (let k = 0; k < 2; k += 1) {
          const p = ((tSec * 0.62 + k * 0.5) % 1);
          const rad = 18 + p * 68;
          ctx.strokeStyle = `rgba(79, 70, 229, ${((1 - p) * 0.38).toFixed(3)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(lx, cy, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Beat 2: Celebratory emerald blooms from center
      if (curStep === 2) {
        for (let k = 0; k < 2; k += 1) {
          const p = ((tSec * 0.52 + k * 0.5) % 1);
          const rad = 14 + p * 74;
          ctx.strokeStyle = `rgba(14, 124, 91, ${((1 - p) * 0.42).toFixed(3)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(mx, cy, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Shuttling encrypted verification motes
      const motes = motesRef.current;
      const count = window.innerWidth < 640 ? 24 : motes.length;
      for (let i = 0; i < count; i += 1) {
        const m = motes[i];
        if (!reduced) {
          const mult = curStep === 1 ? 1.38 : curStep === 2 ? 0.92 : 0.65;
          m.t += m.speed * mult;
          if (m.t >= 1) m.t = 0;
        }
        const prog = m.dir === 1 ? m.t : 1 - m.t;
        const lift = curStep === 2 ? m.arcLift * 0.32 : m.arcLift;
        const omt = 1 - prog;
        const px = omt * omt * lx + 2 * omt * prog * mx + prog * prog * rx;
        const py = omt * omt * cy + 2 * omt * prog * (cy + lift) + prog * prog * cy;

        const env = Math.sin(m.t * Math.PI);
        const alpha = env * (curStep === 0 && m.dir === -1 ? 0.16 : 0.88);
        const rgb = curStep === 2 ? '14, 124, 91' : m.dir === -1 && curStep === 1 ? '17, 19, 26' : '79, 70, 229';

        ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.22).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, m.r * 2.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced && visible) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const stopVis = attachVisibilityGuard(canvas, (v) => {
      visible = v;
      if (v && !reduced && !rafId) {
        rafId = window.requestAnimationFrame(draw);
      } else if (!v && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    });

    if (reduced) {
      draw(performance.now());
    } else {
      rafId = window.requestAnimationFrame(draw);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      stopVis();
    };
  }, []);

  return <canvas ref={canvasRef} className="lc4-dual-field-canvas" aria-hidden="true" />;
};

/* ════════════════════════════════════════════════════════════════
   5. McpBridgeCanvas (Section 3 · Dual-Strand Neural Pulse Bridge)
   - Upper strand: 14 cobalt request motes -> Twin
   - Lower strand: 10 emerald return motes -> External AI
   - 1.8x burst for 600ms on platform switch
   ════════════════════════════════════════════════════════════════ */

export interface McpBridgeCanvasProps {
  pulseKey: string;
}

export const McpBridgeCanvas: React.FC<McpBridgeCanvasProps> = ({ pulseKey }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boostUntilRef = useRef(0);

  useEffect(() => {
    boostUntilRef.current = performance.now() + 620;
  }, [pulseKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = prefersReducedMotion();
    let w = canvas.clientWidth || 200;
    let h = canvas.clientHeight || 36;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let visible = true;
    let rafId = 0;

    const upper = Array.from({ length: 14 }, (_, i) => ({
      t: i / 14,
      r: 1.4 + (i % 3) * 0.35,
    }));
    const lower = Array.from({ length: 10 }, (_, i) => ({
      t: i / 10,
      r: 1.3 + (i % 3) * 0.32,
    }));

    const resize = () => {
      w = Math.max(96, canvas.clientWidth || 200);
      h = Math.max(28, canvas.clientHeight || 36);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      const boost = now < boostUntilRef.current ? 1.85 : 1;
      const cy = h * 0.5;

      // Upper & lower quadratic guide tracks
      ctx.beginPath();
      ctx.moveTo(4, cy);
      ctx.quadraticCurveTo(w * 0.5, cy - 11, w - 4, cy);
      ctx.strokeStyle = 'rgba(79, 70, 229, 0.22)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(w - 4, cy);
      ctx.quadraticCurveTo(w * 0.5, cy + 11, 4, cy);
      ctx.strokeStyle = 'rgba(14, 124, 91, 0.18)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Upper cobalt request particles (L -> R)
      for (let i = 0; i < upper.length; i += 1) {
        const p = upper[i];
        if (!reduced) {
          p.t += 0.011 * boost;
          if (p.t >= 1) p.t -= 1;
        }
        const omt = 1 - p.t;
        const px = omt * omt * 4 + 2 * omt * p.t * (w * 0.5) + p.t * p.t * (w - 4);
        const py = omt * omt * cy + 2 * omt * p.t * (cy - 11) + p.t * p.t * cy;
        const alpha = Math.sin(p.t * Math.PI) * 0.88;
        ctx.fillStyle = `rgba(79, 70, 229, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Lower emerald response particles (R -> L)
      for (let i = 0; i < lower.length; i += 1) {
        const p = lower[i];
        if (!reduced) {
          p.t += 0.0095 * boost;
          if (p.t >= 1) p.t -= 1;
        }
        const prog = 1 - p.t;
        const omt = 1 - prog;
        const px = omt * omt * 4 + 2 * omt * prog * (w * 0.5) + prog * prog * (w - 4);
        const py = omt * omt * cy + 2 * omt * prog * (cy + 11) + prog * prog * cy;
        const alpha = Math.sin(p.t * Math.PI) * 0.82;
        ctx.fillStyle = `rgba(14, 124, 91, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced && visible) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const stopVis = attachVisibilityGuard(canvas, (v) => {
      visible = v;
      if (v && !reduced && !rafId) {
        rafId = window.requestAnimationFrame(draw);
      } else if (!v && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    });

    if (reduced) {
      draw(performance.now());
    } else {
      rafId = window.requestAnimationFrame(draw);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      stopVis();
    };
  }, []);

  return <canvas ref={canvasRef} className="lc4-mcp-bridge-canvas" aria-hidden="true" />;
};

/* ════════════════════════════════════════════════════════════════
   6. FinaleConstellationCanvas (Section 4 · 120-Particle Orbital Resonance)
   - 3 tilted elliptical planes (rx = 98 / 158 / 224, tilts -16 / +12 / -6 deg)
   - Pre-allocated Float32Array coords + subtle 0.65px cobalt filaments
   - Pointer gravitational attraction (130px) + CTA hover 1.75x acceleration
   ════════════════════════════════════════════════════════════════ */

export interface FinaleConstellationCanvasProps {
  ctaHovered: boolean;
}

const ORBIT_RINGS = [
  { rx: 98, tilt: (-16 * Math.PI) / 180 },
  { rx: 158, tilt: (12 * Math.PI) / 180 },
  { rx: 224, tilt: (-6 * Math.PI) / 180 },
] as const;

export const FinaleConstellationCanvas: React.FC<FinaleConstellationCanvasProps> = ({
  ctaHovered,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoveredRef = useRef(ctaHovered);
  hoveredRef.current = ctaHovered;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = prefersReducedMotion();
    const maxCount = 120;
    const angles = new Float32Array(maxCount);
    const speeds = new Float32Array(maxCount);
    const ringIdx = new Uint8Array(maxCount);
    const radii = new Float32Array(maxCount);
    const colorKind = new Uint8Array(maxCount); // 0=ink, 1=blue, 2=green
    const baseAlphas = new Float32Array(maxCount);
    const ox = new Float32Array(maxCount);
    const oy = new Float32Array(maxCount);
    const vox = new Float32Array(maxCount);
    const voy = new Float32Array(maxCount);
    const pxArr = new Float32Array(maxCount);
    const pyArr = new Float32Array(maxCount);
    const pzArr = new Float32Array(maxCount);

    for (let i = 0; i < maxCount; i += 1) {
      const rIdx = i % 3;
      ringIdx[i] = rIdx;
      const rx = ORBIT_RINGS[rIdx].rx;
      angles[i] = (i / maxCount) * Math.PI * 2 + (i % 7) * 0.42;
      speeds[i] = 0.22 * Math.sqrt(98 / rx) * (rIdx === 1 ? -1 : 1);
      radii[i] = 1.15 + (i % 5) * 0.28;
      const mod = i % 20;
      if (mod === 0) {
        colorKind[i] = 2; // 5% emerald
        baseAlphas[i] = 0.56;
      } else if (mod <= 5) {
        colorKind[i] = 1; // 25% cobalt
        baseAlphas[i] = 0.3 + (i % 4) * 0.09;
      } else {
        colorKind[i] = 0; // 70% obsidian ink
        baseAlphas[i] = 0.16 + (i % 5) * 0.06;
      }
    }

    let w = canvas.clientWidth || 720;
    let h = canvas.clientHeight || 340;
    let dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.5 : 2);
    let visible = true;
    let rafId = 0;
    let lastTime = performance.now();
    let hoverMix = 0;
    const pointer = { x: -9999, y: -9999, active: false };

    const resize = () => {
      w = Math.max(280, canvas.clientWidth || 720);
      h = Math.max(220, canvas.clientHeight || 340);
      dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.5 : 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    };
    const onLeave = () => {
      pointer.active = false;
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      ctx.clearRect(0, 0, w, h);

      const targetMix = hoveredRef.current ? 1 : 0;
      hoverMix += (targetMix - hoverMix) * 0.08;
      const speedMult = 1 + hoverMix * 0.75;
      const radiusMult = 1 - hoverMix * 0.06;
      const scaleFit = Math.min(1, w / 520);
      const cx = w * 0.5;
      const cy = h * 0.5;
      const count = w < 640 ? 64 : maxCount;

      // Subtle 3 tilted elliptical orbit hairline traces
      ctx.lineWidth = 0.75;
      for (let rIdx = 0; rIdx < 3; rIdx += 1) {
        const ring = ORBIT_RINGS[rIdx];
        const rx = ring.rx * scaleFit * radiusMult;
        const ry = rx * 0.44;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ring.tilt);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle =
          rIdx === 0
            ? `rgba(79, 70, 229, ${(0.15 + hoverMix * 0.1).toFixed(3)})`
            : 'rgba(17, 19, 26, 0.06)';
        ctx.stroke();
        ctx.restore();
      }

      // Compute particle positions
      for (let i = 0; i < count; i += 1) {
        if (!reduced) {
          angles[i] += speeds[i] * dt * speedMult;
        }
        const ring = ORBIT_RINGS[ringIdx[i]];
        const rx = ring.rx * scaleFit * radiusMult;
        const ry = rx * 0.44;
        const theta = angles[i];
        const lx = Math.cos(theta) * rx;
        const ly = Math.sin(theta) * ry;
        const cosT = Math.cos(ring.tilt);
        const sinT = Math.sin(ring.tilt);
        const bx = cx + lx * cosT - ly * sinT;
        const by = cy + lx * sinT + ly * cosT;

        // Pointer gravitational pull (130px radius, spring k=0.12 d=0.82)
        let tx = 0;
        let ty = 0;
        if (pointer.active && !reduced) {
          const dx = pointer.x - bx;
          const dy = pointer.y - by;
          const dist = Math.hypot(dx, dy);
          if (dist < 130 && dist > 1) {
            const pull = 16 * (1 - dist / 130);
            tx = (dx / dist) * pull;
            ty = (dy / dist) * pull;
          }
        }
        vox[i] = (vox[i] + (tx - ox[i]) * 0.12) * 0.82;
        voy[i] = (voy[i] + (ty - oy[i]) * 0.12) * 0.82;
        ox[i] += vox[i];
        oy[i] += voy[i];

        pxArr[i] = bx + ox[i];
        pyArr[i] = by + oy[i];
        pzArr[i] = Math.sin(theta);
      }

      // Subtle constellation filaments for front-hemisphere neighbors (d < 66px)
      ctx.lineWidth = 0.65;
      for (let i = 0; i < count; i += 1) {
        if (pzArr[i] <= -0.25) continue;
        for (let j = i + 1; j < count; j += 1) {
          if (pzArr[j] <= -0.25) continue;
          const dx = pxArr[i] - pxArr[j];
          if (dx > 66 || dx < -66) continue;
          const dy = pyArr[i] - pyArr[j];
          if (dy > 66 || dy < -66) continue;
          const dist = Math.hypot(dx, dy);
          if (dist < 66) {
            const alpha = 0.14 * (1 - dist / 66);
            ctx.strokeStyle = `rgba(79, 70, 229, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(pxArr[i], pyArr[i]);
            ctx.lineTo(pxArr[j], pyArr[j]);
            ctx.stroke();
          }
        }
      }

      // Render particles depth-scaled 0.72..1.18x
      for (let i = 0; i < count; i += 1) {
        const zNorm = (pzArr[i] + 1) * 0.5;
        const sizeScale = 0.72 + zNorm * 0.46;
        const alpha = baseAlphas[i] * (0.52 + zNorm * 0.55);
        const kind = colorKind[i];
        const rgb = kind === 2 ? '14, 124, 91' : kind === 1 ? '79, 70, 229' : '17, 19, 26';
        ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pxArr[i], pyArr[i], radii[i] * sizeScale, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced && visible) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);
    canvas.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('pointerleave', onLeave, { passive: true });

    const stopVis = attachVisibilityGuard(canvas, (v) => {
      visible = v;
      if (v && !reduced && !rafId) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(draw);
      } else if (!v && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    });

    if (reduced) {
      draw(performance.now());
    } else {
      rafId = window.requestAnimationFrame(draw);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      stopVis();
    };
  }, []);

  return <canvas ref={canvasRef} className="lc4-constellation-canvas" aria-hidden="true" />;
};
