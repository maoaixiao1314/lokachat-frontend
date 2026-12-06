/**
 * Three.js WebGL Sculpted Particle & Filament Orb
 *
 * Layered 3D WebGL particle volume designed to stay crisp, luminous, and never blow out:
 *   - 2,600 surface geodesic filament particles flowing with smooth 3D harmonic waves
 *   - 1,300 deeper interior nebula particles for volumetric color depth
 *   -   260 slow-orbiting outer stardust motes
 *   - Subtle low-alpha Fresnel inner core + delicate tilted orbital hairlines
 *   - Smooth pointer parallax + automatic pause when tab is hidden
 */
import React, { useEffect, useRef } from "react";
import * as THREE from "three";

export type OrbMode = "listen" | "think" | "speak";

const MODE_PALETTE: Record<
  OrbMode,
  { core: [number, number, number]; mid: [number, number, number]; rim: [number, number, number] }
> = {
  listen: {
    core: [0.15, 0.30, 0.78], // Deep velvet sapphire core
    mid:  [0.44, 0.70, 1.00], // Luminous crystal azure filaments
    rim:  [0.88, 0.95, 1.00], // Starlight pearl-silver highlights
  },
  think: {
    core: [0.28, 0.18, 0.72], // Deep royal indigo core
    mid:  [0.64, 0.54, 1.00], // Luminous amethyst-iris
    rim:  [0.92, 0.90, 1.00], // Soft lavender-pearl highlights
  },
  speak: {
    core: [0.12, 0.42, 0.82], // Vivid cobalt core
    mid:  [0.46, 0.84, 1.00], // Glacial sky-cyan
    rim:  [0.96, 0.99, 1.00], // Pure luminous pearl highlights
  },
};

const SURFACE_COUNT = 2600;
const INNER_COUNT = 1300;
const DUST_COUNT = 260;
const TOTAL_COUNT = SURFACE_COUNT + INNER_COUNT + DUST_COUNT;

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uAmp;
  uniform float uSwirl;
  uniform float uPixelRatio;

  attribute float aPhase;
  attribute float aRadius;
  attribute float aSize;
  attribute float aRole; // 0 = inner nebula, 1 = surface shell, 2 = outer dust

  varying float vCrest;
  varying float vAlpha;
  varying float vRole;

  void main() {
    vec3 dir = normalize(position);

    // Sculpted 3D harmonic waves creating silk-like flowing currents over the sphere
    float w1 = sin(dir.x * 4.2 + uTime * 1.15 + dir.y * 2.4) * cos(dir.z * 3.6 - uTime * 0.95);
    float w2 = sin(dir.y * 5.8 - uTime * 1.55 + aPhase * 0.65) * 0.45;
    float wave = w1 + w2;

    float breathe = sin(uTime * 1.25 + aPhase * 0.25) * 0.025;
    float dispScale = aRole < 0.5 ? 0.45 : (aRole < 1.5 ? 1.0 : 0.75);
    float r = aRadius + (wave * (0.055 + uAmp * 0.16) + breathe + uAmp * 0.06) * dispScale;

    // Differential orbital rotation per layer
    float speed = aRole < 0.5 ? 0.16 : (aRole < 1.5 ? 0.24 : -0.10);
    float theta = uTime * (speed + uSwirl * 0.42) + wave * 0.12 * dispScale;
    float c = cos(theta);
    float s = sin(theta);
    vec3 pos = dir * r;
    pos.xz = mat2(c, -s, s, c) * pos.xz;

    // Gentle latitude drift
    pos.y += sin(uTime * 0.75 + aPhase) * 0.022 * dispScale;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float dist = max(1.5, -mvPosition.z);
    // Calibrated point size: 3px to 9px CSS pixels — crisp, luminous, zero blowout
    float basePx = aSize * (21.0 / dist) * (1.0 + uAmp * 0.24);
    gl_PointSize = clamp(basePx * uPixelRatio, 2.0, 18.0 * uPixelRatio);

    float depthNorm = clamp((pos.z + 1.25) / 2.5, 0.0, 1.0);
    vCrest = clamp(0.45 + wave * 0.42 + depthNorm * 0.28, 0.0, 1.0);
    vRole = aRole;

    float roleAlpha = aRole < 0.5 ? 0.34 : (aRole < 1.5 ? 0.72 : 0.78);
    vAlpha = roleAlpha * mix(0.32, 1.0, depthNorm);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColorCore;
  uniform vec3 uColorMid;
  uniform vec3 uColorRim;

  varying float vCrest;
  varying float vAlpha;
  varying float vRole;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Crisp jewel pinpoint center + glowing bioluminescent halo
    float soft = pow(1.0 - d * 2.0, 2.35);
    float core = smoothstep(0.22, 0.0, d);

    // Subtle warm-gold accent glint on the very highest wave crests for sculptural depth
    vec3 col = vRole < 0.5
      ? mix(uColorCore, uColorMid, vCrest * 0.82)
      : mix(uColorMid, uColorRim, smoothstep(0.24, 0.88, vCrest));

    col = mix(col, vec3(0.96, 0.98, 1.0), core * 0.52);

    float alpha = (soft * 0.82 + core * 0.46) * vAlpha;
    gl_FragColor = vec4(col, alpha);
  }
`;

const CORE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColorCore;
  uniform vec3 uColorMid;
  uniform float uAmp;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vec3 viewDir = normalize(vViewPos);
    float ndv = max(0.0, dot(normalize(vNormal), viewDir));
    float fresnel = pow(1.0 - ndv, 3.0);
    vec3 col = mix(uColorCore, uColorMid, fresnel);
    // Luminous sapphire-teal Fresnel rim around translucent dark core
    float alpha = (0.07 + fresnel * 0.42) * (1.0 + uAmp * 0.35);
    gl_FragColor = vec4(col, alpha);
  }
`;

export default function Orb({
  mode,
  level,
  className,
}: {
  mode: OrbMode;
  level?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef({ mode, level });
  liveRef.current = { mode, level };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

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

    renderer.setClearColor(0x000000, 0);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    camera.position.set(0, 0, 5.15);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Build sculpted 3-layer volumetric particle cloud
    const positions = new Float32Array(TOTAL_COUNT * 3);
    const phases = new Float32Array(TOTAL_COUNT);
    const radii = new Float32Array(TOTAL_COUNT);
    const sizes = new Float32Array(TOTAL_COUNT);
    const roles = new Float32Array(TOTAL_COUNT);

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    let idx = 0;

    // Layer 1: Fibonacci-sculpted outer surface currents
    for (let i = 0; i < SURFACE_COUNT; i++, idx++) {
      const t = (i + 0.5) / SURFACE_COUNT;
      const y = 1 - 2 * t;
      const rXZ = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      const jitter = (Math.random() - 0.5) * 0.04;

      positions[idx * 3] = Math.cos(theta) * rXZ + jitter;
      positions[idx * 3 + 1] = y + jitter;
      positions[idx * 3 + 2] = Math.sin(theta) * rXZ + jitter;
      phases[idx] = theta * 0.35 + Math.random() * 0.8;
      radii[idx] = 0.96 + (Math.random() - 0.5) * 0.10;
      sizes[idx] = Math.random() < 0.08 ? 1.65 : Math.random() < 0.35 ? 1.12 : 0.72;
      roles[idx] = 1.0;
    }

    // Layer 2: Inner volumetric nebula filaments
    for (let i = 0; i < INNER_COUNT; i++, idx++) {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      positions[idx * 3] = s * Math.cos(th);
      positions[idx * 3 + 1] = u;
      positions[idx * 3 + 2] = s * Math.sin(th);
      phases[idx] = Math.random() * Math.PI * 2;
      radii[idx] = 0.32 + Math.pow(Math.random(), 0.7) * 0.56;
      sizes[idx] = 0.85 + Math.random() * 0.85;
      roles[idx] = 0.0;
    }

    // Layer 3: Outer slow-orbiting stardust motes
    for (let i = 0; i < DUST_COUNT; i++, idx++) {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      positions[idx * 3] = s * Math.cos(th);
      positions[idx * 3 + 1] = u;
      positions[idx * 3 + 2] = s * Math.sin(th);
      phases[idx] = Math.random() * Math.PI * 2;
      radii[idx] = 1.12 + Math.random() * 0.30;
      sizes[idx] = 0.55 + Math.random() * 0.75;
      roles[idx] = 2.0;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    particleGeo.setAttribute("aRadius", new THREE.BufferAttribute(radii, 1));
    particleGeo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    particleGeo.setAttribute("aRole", new THREE.BufferAttribute(roles, 1));

    const initPal = MODE_PALETTE[liveRef.current.mode];
    const colCore = new THREE.Color(...initPal.core);
    const colMid = new THREE.Color(...initPal.mid);
    const colRim = new THREE.Color(...initPal.rim);
    const tgtCore = colCore.clone();
    const tgtMid = colMid.clone();
    const tgtRim = colRim.clone();

    const particleMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uAmp: { value: 0.08 },
        uSwirl: { value: 0.14 },
        uPixelRatio: { value: dpr },
        uColorCore: { value: colCore },
        uColorMid: { value: colMid },
        uColorRim: { value: colRim },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(particleGeo, particleMat);
    rootGroup.add(points);

    // Subtle Inner Fresnel Shell
    const coreGeo = new THREE.SphereGeometry(0.84, 48, 48);
    const coreMat = new THREE.ShaderMaterial({
      vertexShader: CORE_VERTEX_SHADER,
      fragmentShader: CORE_FRAGMENT_SHADER,
      uniforms: {
        uColorCore: { value: colCore },
        uColorMid: { value: colMid },
        uAmp: { value: 0.08 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    rootGroup.add(coreMesh);

    // Two ultra-fine orbital hairlines
    const ringGeo1 = new THREE.TorusGeometry(1.18, 0.0032, 8, 128);
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: colMid,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.set(Math.PI * 0.41, 0.28, 0);
    rootGroup.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(1.29, 0.0024, 8, 128);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: colRim,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.set(-Math.PI * 0.35, -0.45, 0.25);
    rootGroup.add(ring2);

    // Pointer subtle parallax
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointer.tx = ((e.clientX - rect.left) / rect.width - 0.5) * 0.42;
      pointer.ty = ((e.clientY - rect.top) / rect.height - 0.5) * 0.32;
    };
    const onPointerLeave = () => {
      pointer.tx = 0;
      pointer.ty = 0;
    };
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerleave", onPointerLeave);

    const fit = () => {
      const w = Math.max(1, canvas.clientWidth);
      const h = Math.max(1, canvas.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    fit();

    let raf = 0;
    let running = true;
    let amp = 0.08;
    let swirl = 0.14;
    let elapsed = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      if (!running) return;
      if (document.hidden) {
        lastTs = now;
        raf = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      elapsed += reduceMotion ? dt * 0.18 : dt;

      const { mode: m, level: given } = liveRef.current;
      const pal = MODE_PALETTE[m];
      tgtCore.setRGB(...pal.core);
      tgtMid.setRGB(...pal.mid);
      tgtRim.setRGB(...pal.rim);
      colCore.lerp(tgtCore, 0.045);
      colMid.lerp(tgtMid, 0.045);
      colRim.lerp(tgtRim, 0.045);
      ringMat1.color.copy(colMid);
      ringMat2.color.copy(colRim);

      const idleAmp =
        m === "speak"
          ? 0.28 + 0.32 * Math.abs(Math.sin(elapsed * 5.6) * Math.sin(elapsed * 1.8 + 0.7))
          : m === "think"
            ? 0.22
            : 0.06;
      const targetAmp = given === undefined ? idleAmp : Math.max(0.04, Math.min(1, given));
      amp += (targetAmp - amp) * 0.1;

      const targetSwirl = m === "think" ? 0.9 : m === "speak" ? 0.38 : 0.14;
      swirl += (targetSwirl - swirl) * 0.06;

      particleMat.uniforms.uTime.value = elapsed;
      particleMat.uniforms.uAmp.value = amp;
      particleMat.uniforms.uSwirl.value = swirl;
      coreMat.uniforms.uAmp.value = amp;

      coreMesh.scale.setScalar(0.96 + amp * 0.14 + Math.sin(elapsed * 1.25) * 0.02);

      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;

      rootGroup.rotation.y = elapsed * (m === "think" ? 0.28 : 0.11) + pointer.x;
      rootGroup.rotation.x = 0.16 + Math.sin(elapsed * 0.45) * 0.07 + pointer.y;

      ring1.rotation.z = elapsed * 0.18;
      ring2.rotation.z = -elapsed * 0.14;

      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      particleGeo.dispose();
      particleMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      renderer.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
