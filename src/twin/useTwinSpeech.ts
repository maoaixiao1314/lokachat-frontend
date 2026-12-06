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

      // Voice Activity Detection: auto-stop recording after user finishes speaking & pauses.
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
          const silenceTarget = options.silenceMs ?? 1350;
          let loudFrames = 0;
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
            if (rms > 0.022) {
              loudFrames += 1;
              lastVoiceAt = now;
              if (loudFrames >= 2) heardSpeech = true;
            } else {
              loudFrames = 0;
            }
            if (heardSpeech && now - lastVoiceAt >= silenceTarget) {
              recorder.stop();
            } else if (!heardSpeech && now - startedAt >= 12_000) {
              recorder.stop();
            }
          }, 80);
        } catch {
          // If AudioContext fails (e.g. autoplay policy), fall back to manual stop.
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
