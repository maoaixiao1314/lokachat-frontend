import React, { useEffect, useRef, useState } from "react";
import { tr } from "../i18n";

type Point = { x: number; y: number; z: number };
export type Avatar = {
  texture: string;
  vertices: Point[];
  faces: [number, number, number][];
  onStage: boolean;
};

const avatarKey = (subject: string | null, id: string) => `loka.twin.avatar.v1.${subject ?? "demo"}.${id}`;

export function readAvatar(subject: string | null, id: string): Avatar | null {
  try {
    const value = JSON.parse(localStorage.getItem(avatarKey(subject, id)) ?? "null") as Avatar | null;
    return value?.texture?.startsWith("data:image/jpeg;") && value.vertices?.length === 468 && value.faces?.length
      ? value : null;
  } catch {
    return null;
  }
}

export function writeAvatar(subject: string | null, id: string, value: Avatar | null) {
  if (value) localStorage.setItem(avatarKey(subject, id), JSON.stringify(value));
  else localStorage.removeItem(avatarKey(subject, id));
}

const SIZE = 320;
const VISIBLE_RADIUS = 130;
const MAX_ANGLE = 35;

function preparePainter(context: CanvasRenderingContext2D, image: HTMLImageElement, avatar: Avatar) {
  const { vertices, faces } = avatar;
  const middle = (axis: keyof Point) => {
    const coordinates = vertices.map((point) => point[axis]);
    return (Math.min(...coordinates) + Math.max(...coordinates)) / 2;
  };
  const center = { x: middle("x"), y: middle("y"), z: middle("z") };
  const aspect = image.width / image.height;
  const radius = Math.max(...vertices.map(({ x, y }) => Math.max(Math.abs((x - center.x) * aspect), Math.abs(y - center.y))));
  const zoom = VISIBLE_RADIUS / radius;
  const points = vertices.map(({ x, y, z }) => ({
    x: (x - center.x) * aspect * zoom,
    y: (y - center.y) * zoom,
    z: (center.z - z) * aspect * zoom,
  }));
  const triangles = faces.flatMap((face) => {
    const [first, second, third] = face.map((index) => vertices[index]);
    const x = first.x * image.width;
    const y = first.y * image.height;
    const ux = second.x * image.width - x;
    const uy = second.y * image.height - y;
    const vx = third.x * image.width - x;
    const vy = third.y * image.height - y;
    const determinant = ux * vy - vx * uy;
    return Math.abs(determinant) < 0.01 ? [] : [{ face, x, y, inverse: [vy, -uy, -vx, ux].map((value) => value / determinant) }];
  });

  return (angle: number) => {
    const radians = angle * Math.PI / 180;
    const sine = Math.sin(radians);
    const cosine = Math.cos(radians);
    const projected = points.map(({ x, y, z }) => ({
      x: SIZE / 2 + x * cosine + z * sine,
      y: SIZE / 2 + y,
      depth: z * cosine - x * sine,
    }));
    const depth = (face: number[]) => face.reduce((sum, index) => sum + projected[index].depth, 0);
    triangles.sort((a, b) => depth(a.face) - depth(b.face));
    context.clearRect(0, 0, SIZE, SIZE);
    for (const { face, x, y, inverse: [i00, i10, i01, i11] } of triangles) {
      const [first, second, third] = face.map((index) => projected[index]);
      const ux = second.x - first.x;
      const uy = second.y - first.y;
      const vx = third.x - first.x;
      const vy = third.y - first.y;
      const a = ux * i00 + vx * i10;
      const b = uy * i00 + vy * i10;
      const c = ux * i01 + vx * i11;
      const d = uy * i01 + vy * i11;
      context.save();
      context.beginPath();
      context.moveTo(first.x, first.y);
      context.lineTo(second.x, second.y);
      context.lineTo(third.x, third.y);
      context.closePath();
      context.clip();
      context.setTransform(a, b, c, d, first.x - a * x - c * y, first.y - b * x - d * y);
      context.drawImage(image, 0, 0);
      context.restore();
    }
  };
}

export default function FaceView({ avatar, className = "", interactive = false }: {
  avatar: Avatar;
  className?: string;
  interactive?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const painter = useRef<((angle: number) => void) | null>(null);
  const drag = useRef<{ pointer: number; x: number; start: number } | null>(null);
  const [angle, setAngle] = useState(0);
  const angleRef = useRef(angle);
  angleRef.current = angle;
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const image = new Image();
    image.onload = () => {
      painter.current = preparePainter(context, image, avatar);
      painter.current(angleRef.current);
    };
    image.src = avatar.texture;
    return () => { image.onload = null; painter.current = null; };
  }, [avatar]);
  useEffect(() => { painter.current?.(angle); }, [angle]);

  return <div className={`twin-face ${className}`}>
    <canvas ref={canvas} width={SIZE} height={SIZE} role="img"
      aria-label={tr("3D 分身形象", "3D twin avatar")} data-angle={angle}
      className={interactive ? "turnable" : undefined}
      onPointerDown={interactive ? (event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        drag.current = { pointer: event.pointerId, x: event.clientX, start: angle };
        event.currentTarget.setPointerCapture(event.pointerId);
      } : undefined}
      onPointerMove={interactive ? (event) => {
        if (drag.current?.pointer !== event.pointerId) return;
        const width = event.currentTarget.getBoundingClientRect().width;
        const next = Math.round(drag.current.start + (event.clientX - drag.current.x) * 100 / width);
        setAngle(Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, next)));
      } : undefined}
      onLostPointerCapture={() => { drag.current = null; }} />
    {interactive && <input type="range" min={-MAX_ANGLE} max={MAX_ANGLE} value={angle}
      aria-label={tr("旋转 3D 形象", "Turn the 3D avatar")} onChange={(event) => setAngle(event.target.valueAsNumber)} />}
  </div>;
}

export function AvatarSetup({ avatar, onSave }: {
  avatar: Avatar | null;
  onSave: (value: Avatar | null) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const active = useRef(false);
  const [camera, setCamera] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Avatar | null>(null);
  const browserCamera = window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia);

  const releaseCamera = () => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  };

  const closeCamera = () => {
    releaseCamera();
    setVideoReady(false);
    setCamera(false);
  };

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; releaseCamera(); };
  }, []);

  useEffect(() => {
    if (camera && video.current) video.current.srcObject = stream.current;
  }, [camera]);

  const openCamera = async () => {
    setError("");
    setBusy(true);
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (!active.current) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = next;
      setCamera(true);
    } catch {
      if (active.current) setError(tr("无法打开摄像头，请检查权限或选择照片。", "Could not open the camera. Check permissions or choose a photo."));
    } finally {
      if (active.current) setBusy(false);
    }
  };

  const estimate = async (source: () => Promise<HTMLVideoElement | ImageBitmap>) => {
    setError("");
    setBusy(true);
    let image: HTMLVideoElement | ImageBitmap | undefined;
    try {
      image = await source();
      const { captureFace } = await import("./faceGeometry");
      if (!active.current) return;
      const next = await captureFace(image);
      if (!active.current) return;
      if (!next) {
        setError(tr("请让一张正脸清晰入镜，再试一次。", "Show one clear face, looking forward, and try again."));
        return;
      }
      setDraft(next);
      closeCamera();
    } catch {
      if (active.current) setError(tr("无法生成 3D 形象，请检查网络或换一张清晰的照片。", "Could not build the 3D avatar. Check the connection or try another clear photo."));
    } finally {
      if (image && "close" in image) image.close();
      if (active.current) setBusy(false);
    }
  };

  const save = (value: Avatar | null) => {
    try {
      onSave(value);
      setError("");
      setDraft(null);
    } catch {
      setError(tr("无法保存到此浏览器，请检查存储空间和权限。", "Could not save to this browser. Check storage and permissions."));
    }
  };

  return <section className="twin-profile-card avatar-card">
    <h2>{tr("3D 形象", "3D avatar")}</h2>
    <p>{tr("正对摄像头拍摄，或者从本机选一张照片。照片和形象只保留在当前浏览器。", "Face the camera or choose a photo. The photo and avatar stay in this browser.")}</p>
    {camera
      ? <video ref={video} muted playsInline autoPlay onLoadedData={() => setVideoReady(true)}
          aria-label={tr("摄像头预览", "Camera preview")} />
      : (draft ?? avatar) && <FaceView avatar={(draft ?? avatar)!} interactive />}
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">{tr("正在准备形象…", "Preparing your avatar…")}</p>}
    <div className="twin-profile-actions">
      {camera ? <>
        <button disabled={busy || !videoReady} onClick={() => { const frame = video.current; if (frame) void estimate(async () => frame); }}>
          {tr("拍摄并生成 3D", "Capture and build 3D")}
        </button>
        <button disabled={busy} onClick={closeCamera}>{tr("关闭摄像头", "Close camera")}</button>
      </> : <>
        {browserCamera && <button disabled={busy} onClick={() => void openCamera()}>{tr("打开摄像头", "Open camera")}</button>}
        <label className="photo-picker">
          {tr("选择照片", "Choose photo")}
          <input type="file" accept="image/*" disabled={busy} aria-label={tr("选择照片", "Choose photo")}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void estimate(() => createImageBitmap(file));
            }} />
        </label>
      </>}
      {draft ? <>
        <button className="avatar-save" disabled={busy} onClick={() => save(draft)}>{tr("保存形象", "Save avatar")}</button>
        <button disabled={busy} onClick={() => setDraft(null)}>{tr("取消预览", "Discard preview")}</button>
      </> : avatar && <>
        <button disabled={busy} onClick={() => save({ ...avatar, onStage: !avatar.onStage })}>
          {avatar.onStage ? tr("对话中显示粒子球", "Show particle orb in chat") : tr("在对话中使用", "Use avatar in chat")}
        </button>
        <button disabled={busy} onClick={() => save(null)}>{tr("删除形象", "Remove avatar")}</button>
      </>}
    </div>
    {!browserCamera && <p>{tr("摄像头需要 HTTPS 或本机地址。也可以选择照片。", "The camera requires HTTPS or a localhost address. You can still choose a photo.")}</p>}
  </section>;
}
