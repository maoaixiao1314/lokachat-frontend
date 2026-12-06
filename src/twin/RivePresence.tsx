import React, { useEffect, useRef } from "react";
import type { OrbMode } from "./Orb";

declare global {
  interface Window {
    createTwinChatOrb?: () => (
      ctx: CanvasRenderingContext2D,
      size: number,
      time: number,
      mode: string,
      modeStarted: number,
      reduced: boolean,
    ) => string;
    createTwinChatFace?: (
      faceCanvas: HTMLCanvasElement,
      orbCanvas: HTMLCanvasElement,
      stage: HTMLElement,
      chat: HTMLElement,
      repaint: () => void,
    ) => {
      render: (
        time: number,
        tone: string,
        toneStart: number,
        reduced: boolean,
        size: number,
      ) => boolean;
    };
  }
}

const loadedScripts = new Map<string, Promise<void>>();

function loadScript(src: string): Promise<void> {
  if (!loadedScripts.has(src)) {
    loadedScripts.set(
      src,
      new Promise((resolve, reject) => {
        const existing = document.querySelector(`script[src="${src}"]`);
        if (existing) {
          resolve();
          return;
        }
        const s = document.createElement("script");
        s.src = src;
        s.async = false;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error(`Failed to load ${src}`));
        document.head.appendChild(s);
      }),
    );
  }
  return loadedScripts.get(src)!;
}

function toTone(mode: OrbMode): string {
  if (mode === "think") return "reading";
  if (mode === "speak") return "reply";
  return "idle";
}

export default function RivePresence({
  mode,
  size = 136,
}: {
  mode: OrbMode;
  size?: number;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const orbRef = useRef<HTMLCanvasElement | null>(null);
  const faceRef = useRef<HTMLCanvasElement | null>(null);
  const toneRef = useRef({ tone: toTone(mode), started: performance.now() });

  useEffect(() => {
    const next = toTone(mode);
    if (next !== toneRef.current.tone) {
      toneRef.current = { tone: next, started: performance.now() };
    }
  }, [mode]);

  useEffect(() => {
    let alive = true;
    let raf = 0;

    Promise.all([
      loadScript("/rive-face/chat-orb.js"),
      loadScript("/rive-face/chat-face.js"),
    ])
      .then(() => {
        if (!alive) return;
        const orbCanvas = orbRef.current;
        const faceCanvas = faceRef.current;
        const wrap = wrapRef.current;
        if (!orbCanvas || !faceCanvas || !wrap) return;
        const orbCtx = orbCanvas.getContext("2d");
        if (!orbCtx) return;

        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const paintOrb = window.createTwinChatOrb?.();
        const stageEl = wrap.closest(".tv2-main") as HTMLElement | null ?? document.body;
        let needPaint = true;
        const repaint = () => { needPaint = true; };
        const face = window.createTwinChatFace?.(faceCanvas, orbCanvas, stageEl, stageEl, repaint);

        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const px = Math.round(size * dpr);
        orbCanvas.width = px;
        orbCanvas.height = px;
        faceCanvas.width = px;
        faceCanvas.height = px;

        const loop = (time: number) => {
          if (!alive) return;
          if (!reduced || needPaint) {
            needPaint = false;
            const { tone, started } = toneRef.current;
            orbCtx.setTransform(1, 0, 0, 1, 0, 0);
            orbCtx.clearRect(0, 0, px, px);
            paintOrb?.(orbCtx, px, time, tone, started, reduced);
            face?.render(time, tone, started, reduced, px);
          }
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      })
      .catch(() => {
        /* Graceful fallback: CSS soft pearl sphere behind the canvas remains visible */
      });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [size]);

  return (
    <div
      ref={wrapRef}
      className="tv2-presence"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <canvas ref={orbRef} className="tv2-presence-orb" />
      <canvas ref={faceRef} className="tv2-presence-face" />
    </div>
  );
}
