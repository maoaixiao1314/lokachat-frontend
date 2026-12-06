import { useEffect, useRef, useState } from "react";
import type { twinClient } from "../api/twin";
import { bi } from "../i18n";

type Client = ReturnType<typeof twinClient>;
type Stage = "idle" | "permission" | "recording" | "transcribing" | "synthesizing" | "playing";

const noticeText = bi({
  unsupported: ["浏览器无法在此录音，可以继续打字。", "You can still type. Recording is unavailable in this browser."],
  microphone: ["打不开麦克风，请检查权限。", "Check your microphone permissions."],
  empty: ["没有识别到说话，请再试一次。", "No speech detected. Try again."],
  transcript: ["已填入输入框，请检查后发送。", "Review the transcript in the input before sending."],
  recognition: ["语音识别暂时失败，可以重试或打字。", "Transcription failed. Retry or type your reply."],
  playback: ["语音播放暂时失败，文字回复仍可阅读。", "Playback failed. The written reply is still available."],
});
type Notice = keyof typeof noticeText;
const formats = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];
type Operation = {
  abort: AbortController;
  stream?: MediaStream;
  recorder?: MediaRecorder;
  limit?: ReturnType<typeof setTimeout>;
  vadTimer?: ReturnType<typeof setInterval>;
  audioCtx?: AudioContext;
  player?: HTMLAudioElement;
  objectUrl?: string;
};

type RecordOptions = {
  autoStopOnSilence?: boolean;
  silenceMs?: number;
  idleTimeoutMs?: number;
  onIdleTimeout?: () => void;
};

function release(op?: Operation) {
  if (!op) return;
  op.abort.abort();
  clearInterval(op.vadTimer);
  if (op.audioCtx && op.audioCtx.state !== "closed") {
    void op.audioCtx.close().catch(() => undefined);
  }
  if (op.recorder?.state === "recording") op.recorder.stop();
  op.stream?.getTracks().forEach((track) => track.stop());
  clearTimeout(op.limit);
  op.player?.pause();
  if (op.objectUrl) URL.revokeObjectURL(op.objectUrl);
}

export function useTwinSpeech(client: Client, twinId: string, onTranscript: (text: string) => void) {
  const [capabilities, setCapabilities] = useState<Awaited<ReturnType<Client["speech"]>> | null>(null);
  const [capabilityError, setCapabilityError] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [asrMs, setAsrMs] = useState<number | null>(null);
  const [ttsMs, setTtsMs] = useState<number | null>(null);
  const operation = useRef<Operation | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    void client.speech(twinId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setCapabilities(value);
    }).catch(() => { if (!controller.signal.aborted) setCapabilityError(true); });
    return () => {
      controller.abort();
      release(operation.current);
      operation.current = undefined;
    };
  }, [client, twinId]);

  const cancel = () => {
    release(operation.current);
    operation.current = undefined;
    setStage("idle");
    setNotice(null);
  };

  const finish = (op: Operation, result: Notice | null = null) => {
    if (operation.current !== op) return;
    release(op);
    operation.current = undefined;
    setStage("idle");
    setNotice(result);
  };

  const record = async (options?: RecordOptions) => {
    if (stage === "recording") {
      operation.current?.recorder?.stop();
      return;
    }
    if (operation.current && stage !== "playing" && stage !== "synthesizing") return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder !== "function") {
      setNotice("unsupported");
      return;
    }
    const mimeType = formats.find((format) => MediaRecorder.isTypeSupported(format));
    if (!mimeType) {
      setNotice("unsupported");
      return;
    }
    release(operation.current);
    const op: Operation = { abort: new AbortController() };
    operation.current = op;
    setStage("permission");
    setNotice(null);
    setAsrMs(null);
    let heardSpeech = !options?.autoStopOnSilence;
    let timedOutIdle = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (op.abort.signal.aborted) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      op.stream = stream;
      const recorder = new MediaRecorder(stream, { mimeType });
      op.recorder = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      recorder.onerror = () => finish(op, "microphone");
      recorder.onstop = async () => {
        clearInterval(op.vadTimer);
        if (op.audioCtx && op.audioCtx.state !== "closed") {
          void op.audioCtx.close().catch(() => undefined);
        }
        stream.getTracks().forEach((track) => track.stop());
        clearTimeout(op.limit);
        if (op.abort.signal.aborted) return;
        const audio = new Blob(chunks, { type: recorder.mimeType });
        if (timedOutIdle) {
          finish(op, null);
          options?.onIdleTimeout?.();
          return;
        }
        if (!audio.size || (options?.autoStopOnSilence && !heardSpeech)) {
          return finish(op, "empty");
        }
        setStage("transcribing");
        try {
          const result = await client.transcribe(twinId, audio, op.abort.signal);
          if (op.abort.signal.aborted) return;
          setAsrMs(result.asr_ms);
          if (!result.text.trim()) return finish(op, "empty");
          onTranscript(result.text.trim());
          finish(op, options?.autoStopOnSilence ? null : "transcript");
        } catch {
          if (!op.abort.signal.aborted) finish(op, "recognition");
        }
      };
      recorder.start();
      op.limit = setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, 29_500);

      // Adaptive Voice Activity Detection:
      // 1) Calibrates ambient noise floor during the first 400ms so soft speech isn't cut off.
      // 2) Uses a natural pause window (~2.0-2.4s) so thinking pauses mid-sentence aren't interrupted.
      // 3) Auto-sleeps after idleTimeoutMs (default 8s) of no speech and notifies caller to close mic.
      if (options?.autoStopOnSilence && typeof AudioContext !== "undefined") {
        try {
          const audioCtx = new AudioContext();
          op.audioCtx = audioCtx;
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 1024;
          source.connect(analyser);
          const samples = new Uint8Array(analyser.fftSize);
          const startedAt = Date.now();
          const baseSilenceMs = options.silenceMs ?? 2100;
          const idleTimeoutMs = options.idleTimeoutMs ?? 8000;
          let noiseFloor = 0.008;
          let calibrationTicks = 0;
          let loudFrames = 0;
          let firstVoiceAt = 0;
          let lastVoiceAt = startedAt;
          op.vadTimer = setInterval(() => {
            if (recorder.state !== "recording") return;
            analyser.getByteTimeDomainData(samples);
            let sum = 0;
            for (let i = 0; i < samples.length; i++) {
              const v = (samples[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / samples.length);
            const now = Date.now();

            // Calibrate ambient noise floor over the first ~400ms (5 ticks)
            if (calibrationTicks < 5) {
              calibrationTicks += 1;
              noiseFloor = calibrationTicks === 1 ? rms : noiseFloor * 0.7 + rms * 0.3;
              return;
            }

            const startThresh = Math.max(0.014, Math.min(0.045, noiseFloor * 2.5));
            const holdThresh = Math.max(0.010, startThresh * 0.72);
            const activeThresh = heardSpeech ? holdThresh : startThresh;

            if (rms > activeThresh) {
              loudFrames += 1;
              lastVoiceAt = now;
              if (!heardSpeech && loudFrames >= 2) {
                heardSpeech = true;
                firstVoiceAt = now;
              }
            } else {
              loudFrames = 0;
              if (!heardSpeech) {
                noiseFloor = noiseFloor * 0.96 + rms * 0.04;
              }
            }

            if (heardSpeech) {
              // Give slightly more breathing room early in a sentence so thinking pauses aren't cut off.
              const spokenDuration = now - firstVoiceAt;
              const requiredSilence = spokenDuration < 2500 ? Math.max(baseSilenceMs, 2400) : baseSilenceMs;
              if (now - lastVoiceAt >= requiredSilence) {
                recorder.stop();
              }
            } else if (now - startedAt >= idleTimeoutMs) {
              timedOutIdle = true;
              recorder.stop();
            }
          }, 80);
        } catch {
          heardSpeech = true;
        }
      }

      setStage("recording");
    } catch {
      if (!op.abort.signal.aborted) finish(op, "microphone");
    }
  };

  const play = async (text: string) => {
    if (operation.current || !text.trim()) return;
    const op: Operation = { abort: new AbortController() };
    operation.current = op;
    setNotice(null);
    setTtsMs(null);
    setStage("synthesizing");
    try {
      const result = await client.speak(twinId, text, op.abort.signal);
      if (op.abort.signal.aborted) return;
      setTtsMs(result.ttsMs);
      op.objectUrl = URL.createObjectURL(result.audio);
      const player = new Audio(op.objectUrl);
      op.player = player;
      player.onended = () => finish(op);
      player.onerror = () => finish(op, "playback");
      await player.play();
      if (!op.abort.signal.aborted) setStage("playing");
    } catch {
      if (!op.abort.signal.aborted) finish(op, "playback");
    }
  };

  return { capabilities, capabilityError, stage, notice: notice ? noticeText[notice] : "", asrMs, ttsMs,
           record, play, cancel };
}
