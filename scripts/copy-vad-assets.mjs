import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const outDir = path.join(root, "public", "vad");
fs.mkdirSync(outDir, { recursive: true });

const vadDist = path.join(root, "node_modules", "@ricky0123", "vad-web", "dist");
const ortDist = path.join(root, "node_modules", "onnxruntime-web", "dist");

for (const name of ["vad.worklet.bundle.min.js", "silero_vad_v5.onnx", "silero_vad_legacy.onnx"]) {
  const src = path.join(vadDist, name);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, name));
  }
}

for (const file of fs.readdirSync(ortDist)) {
  if (/^ort-wasm-simd-threaded(\.(jsep|asyncify|jspi))?\.(wasm|mjs)$/.test(file)) {
    fs.copyFileSync(path.join(ortDist, file), path.join(outDir, file));
  }
}

console.log("[vad] Copied Silero VAD & ONNX Runtime WASM assets to public/vad/");
