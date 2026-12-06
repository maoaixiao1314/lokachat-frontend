/// <reference types="vite/client" />

import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import simdLoader from "../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url&no-inline";
import simdBinary from "../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url&no-inline";
import loader from "../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.js?url&no-inline";
import binary from "../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.wasm?url&no-inline";
import type { Avatar } from "./TwinAvatar";

// Same model asset as live-service (MediaPipe Face Landmarker float16/1).
const MODEL_URL = "/twin-models/face_landmarker.task";

let landmarker: Promise<FaceLandmarker> | undefined;

function getLandmarker() {
  if (!landmarker) {
    landmarker = FilesetResolver.isSimdSupported()
      .then((simd) => FaceLandmarker.createFromOptions({
        wasmLoaderPath: simd ? simdLoader : loader,
        wasmBinaryPath: simd ? simdBinary : binary,
      }, {
        baseOptions: { modelAssetPath: MODEL_URL },
        runningMode: "IMAGE",
        numFaces: 2,
      }))
      .catch((error) => { landmarker = undefined; throw error; });
  }
  return landmarker;
}

// The live-service face mesh projects MediaPipe's 468 landmark surface and samples a
// texture from the captured frame. Capture and inference stay in the browser.
export async function captureFace(source: HTMLVideoElement | ImageBitmap): Promise<Avatar | null> {
  const width = "videoWidth" in source ? source.videoWidth : source.width;
  const height = "videoHeight" in source ? source.videoHeight : source.height;
  const scale = Math.min(1, 512 / Math.max(width, height));
  const frame = document.createElement("canvas");
  frame.width = Math.round(width * scale);
  frame.height = Math.round(height * scale);
  const sampler = frame.getContext("2d");
  if (!sampler || !frame.width || !frame.height) throw new Error("Cannot capture frame");
  sampler.drawImage(source, 0, 0, frame.width, frame.height);
  const detector = await getLandmarker();
  const { faceLandmarks } = detector.detect(frame);
  if (faceLandmarks.length !== 1) return null;

  const vertices = faceLandmarks[0].slice(0, 468).map(({ x, y, z }) => ({
    x: Math.round(x * 1e5) / 1e5,
    y: Math.round(y * 1e5) / 1e5,
    z: Math.round(z * 1e5) / 1e5,
  }));
  const faces: [number, number, number][] = [];
  const edges = FaceLandmarker.FACE_LANDMARKS_TESSELATION;
  for (let i = 0; i + 2 < edges.length; i += 3) {
    const [a, b, c] = edges.slice(i, i + 3);
    if (a.end === b.start && b.end === c.start && c.end === a.start
        && Math.max(a.start, b.start, c.start) < vertices.length) {
      faces.push([a.start, b.start, c.start]);
    }
  }
  if (!faces.length) throw new Error("Face mesh has no topology");
  // The stock tessellation stops at the eye and lip contours. Bridge the opposing arcs
  // using the same texture so the eyes and mouth remain visible as the face turns.
  const lids = [FaceLandmarker.FACE_LANDMARKS_LEFT_EYE, FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE];
  const lips = FaceLandmarker.FACE_LANDMARKS_LIPS;
  const contours = [...lids.map((eye) => [eye.slice(0, 8), eye.slice(8)]),
    [lips.slice(20, 30), lips.slice(30, 40)]];
  for (const [lower, upper] of contours) {
    for (let i = 0; i < lower.length; i += 1) {
      const a = lower[i];
      const b = upper[i];
      if (a.start !== b.start) faces.push([a.start, a.end, b.start]);
      if (a.end !== b.end) faces.push([a.end, b.end, b.start]);
    }
  }
  return { texture: frame.toDataURL("image/jpeg", 0.84), vertices, faces, onStage: true };
}
