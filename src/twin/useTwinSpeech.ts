import { useCallback, useEffect, useRef, useState } from "react";
import type { twinClient } from "../api/twin";
import { bi } from "../i18n";

type Client = ReturnType<typeof twinClient>;
type Stage = "idle" | "permission" | "recording" | "transcribing" | "synthesizing" | "playing";
export type VoiceCallState = "off" | "standby" | "hearing" | "transcribing" | "speaking";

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
  player?: HTMLAudioElement;
  objectUrl?: string;
};

type CallSession = {
  active: boolean;
  stream: MediaStream;
  mimeType: string;
  audioCtx: AudioContext | null;
  vadTimer: ReturnType<typeof setInterval> | null;
  recorder: MediaRecorder | null;
  utteranceAbort: AbortController | null;
  pausedForReply: boolean;
  onUtterance: (text: string) => void;
};

function release(op?: Operation) {
  if (!op) return;
  op.abort.abort();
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
  const [callState, setCallState] = useState<VoiceCallState>("off");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [asrMs, setAsrMs] = useState<number | null>(null);
  const [ttsMs, setTtsMs] = useState<number | null>(null);
  const operation = useRef<Operation | undefined>(undefined);
  const callRef = useRef<CallSession | null>(null);

  const stopCall = useCallback(() => {
    const sess = callRef.current;
    callRef.current = null;
    if (sess) {
      sess.active = false;
      if (sess.vadTimer) clearInterval(sess.vadTimer);
      sess.utteranceAbort?.abort();
      if (sess.recorder?.state === "recording") {
        try { sess.recorder.stop(); } catch { /* ignore */ }
      }
      if (sess.audioCtx && sess.audioCtx.state !== "closed") {
        void sess.audioCtx.close().catch(() => undefined);
      }
      sess.stream.getTracks().forEach((track) => track.stop());
    }
    release(operation.current);
    operation.current = undefined;
    setStage("idle");
    setCallState("off");
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void client.speech(twinId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setCapabilities(value);
    }).catch(() => { if (!controller.signal.aborted) setCapabilityError(true); });
    return () => {
      controller.abort();
      stopCall();
    };
  }, [client, twinId, stopCall]);

  const cancel = () => {
    release(operation.current);
    operation.current = undefined;
    setStage("idle");
    setNotice(null);
    if (callRef.current?.active) {
      callRef.current.pausedForReply = false;
      setCallState("standby");
    }
  };

  const finish = (op: Operation, result: Notice | null = null) => {
    if (operation.current !== op) return;
    release(op);
    operation.current = undefined;
    setStage("idle");
    setNotice(result);
    if (callRef.current?.active) {
      // Echo-guard pause before returning to standby listening
      window.setTimeout(() => {
        if (callRef.current?.active) {
          callRef.current.pausedForReply = false;
          setCallState("standby");
        }
      }, 350);
    }
  };

  // Manual push-to-talk / click-to-record (for normal text chat mode)
  const record = async () => {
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
        stream.getTracks().forEach((track) => track.stop());
        clearTimeout(op.limit);
        if (op.abort.signal.aborted) return;
        const audio = new Blob(chunks, { type: recorder.mimeType });
        if (!audio.size) return finish(op, "empty");
        setStage("transcribing");
        try {
          const result = await client.transcribe(twinId, audio, op.abort.signal);
          if (op.abort.signal.aborted) return;
          setAsrMs(result.asr_ms);
          if (!result.text.trim()) return finish(op, "empty");
          onTranscript(result.text.trim());
          finish(op, "transcript");
        } catch {
          if (!op.abort.signal.aborted) finish(op, "recognition");
        }
      };
      recorder.start();
      op.limit = setTimeout(() => { if (recorder.state === "recording") recorder.stop(); }, 29_500);
      setStage("recording");
    } catch {
      if (!op.abort.signal.aborted) finish(op, "microphone");
    }
  };

  /**
   * Persistent hands-free Voice Call (like ChatGPT Voice / Gemini Live / Doubao):
   * - Stays in calm "standby" listening indefinitely until the user explicitly hangs up.
   * - Only starts MediaRecorder when real speech starts (zero dead-air recording, zero kick-out).
   * - Auto-sends after a natural ~2.0s pause, pauses VAD while Twin replies, then returns to standby.
   */
  const startCall = async (onUtterance: (text: string) => void) => {
    if (callRef.current?.active) return;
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
    operation.current = undefined;
    setNotice(null);
    setStage("permission");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
      });
      const audioCtx = typeof AudioContext !== "undefined" ? new AudioContext() : null;
      const sess: CallSession = {
        active: true,
        stream,
        mimeType,
        audioCtx,
        vadTimer: null,
        recorder: null,
        utteranceAbort: null,
        pausedForReply: false,
        onUtterance,
      };
      callRef.current = sess;
      setStage("idle");
      setCallState("standby");

      if (!audioCtx) return;
      const source = audioCtx.createMediaStreamSource(stream);
      // Band-pass filter (300Hz - 3000Hz) isolates human voice from fan/AC/desk rumble.
      const highpass = audioCtx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 300;
      const lowpass = audioCtx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 3000;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);

      let noiseFloor = 0.012;
      let calibTicks = 0;
      let onsetTicks = 0;
      let hearing = false;
      let voicedTicks = 0;
      let speechStartAt = 0;
      let lastVoiceAt = 0;
      let chunks: Blob[] = [];

      const beginUtterance = () => {
        if (!sess.active || sess.pausedForReply || sess.recorder) return;
        hearing = true;
        voicedTicks = 1;
        speechStartAt = Date.now();
        lastVoiceAt = speechStartAt;
        chunks = [];
        const recorder = new MediaRecorder(sess.stream, { mimeType: sess.mimeType });
        sess.recorder = recorder;
        recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
        recorder.onstop = async () => {
          const captured = chunks;
          const totalVoiced = voicedTicks;
          sess.recorder = null;
          hearing = false;
          if (!sess.active) return;
          // Ignore brief accidental clicks/coughs (< 240ms of voice)
          if (totalVoiced < 4 || !captured.length) {
            if (!sess.pausedForReply) setCallState("standby");
            return;
          }
          const audio = new Blob(captured, { type: recorder.mimeType });
          if (!audio.size) {
            if (!sess.pausedForReply) setCallState("standby");
            return;
          }
          sess.pausedForReply = true;
          setCallState("transcribing");
          const ctrl = new AbortController();
          sess.utteranceAbort = ctrl;
          try {
            const result = await client.transcribe(twinId, audio, ctrl.signal);
            if (!sess.active || ctrl.signal.aborted) return;
            setAsrMs(result.asr_ms);
            const spoken = result.text.trim();
            if (!spoken) {
              sess.pausedForReply = false;
              setCallState("standby");
              return;
            }
            sess.onUtterance(spoken);
          } catch {
            if (sess.active && !ctrl.signal.aborted) {
              setNotice("recognition");
              sess.pausedForReply = false;
              setCallState("standby");
            }
          }
        };
        recorder.start(200);
        setCallState("hearing");
      };

      const endUtterance = () => {
        if (sess.recorder && sess.recorder.state === "recording") {
          sess.recorder.stop();
        }
      };

      sess.vadTimer = setInterval(() => {
        if (!sess.active || sess.pausedForReply) return;
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (let i = 0; i < samples.length; i++) {
          const v = (samples[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / samples.length);
        const now = Date.now();

        if (calibTicks < 10) {
          calibTicks += 1;
          noiseFloor = calibTicks === 1 ? rms : Math.max(noiseFloor * 0.75 + rms * 0.25, rms * 0.6);
          return;
        }

        const startThresh = Math.max(0.030, noiseFloor * 3.2);
        const holdThresh = Math.max(0.018, noiseFloor * 2.0);

        if (!hearing) {
          if (rms > startThresh) {
            onsetTicks += 1;
            if (onsetTicks >= 3) {
              onsetTicks = 0;
              beginUtterance();
            }
          } else {
            onsetTicks = 0;
            noiseFloor = noiseFloor * 0.95 + rms * 0.05;
          }
        } else {
          if (rms > holdThresh) {
            voicedTicks += 1;
            lastVoiceAt = now;
          }
          const elapsed = now - speechStartAt;
          const silenceNeeded = elapsed < 2500 ? 2200 : 1800;
          if (now - lastVoiceAt >= silenceNeeded || elapsed >= 29_000) {
            endUtterance();
          }
        }
      }, 60);
    } catch {
      setStage("idle");
      setCallState("off");
      setNotice("microphone");
    }
  };

  /** Let the caller finish the current utterance early (e.g. clicking the mic button). */
  const flushCallUtterance = () => {
    const sess = callRef.current;
    if (sess?.recorder && sess.recorder.state === "recording") {
      sess.recorder.stop();
    }
  };

  /** Resume standby listening if an utterance did not produce TTS playback. */
  const resumeCallStandby = () => {
    if (callRef.current?.active) {
      callRef.current.pausedForReply = false;
      setCallState("standby");
    }
  };

  const play = async (text: string) => {
    if (operation.current || !text.trim()) {
      resumeCallStandby();
      return;
    }
    if (callRef.current?.active) {
      callRef.current.pausedForReply = true;
      setCallState("speaking");
    }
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

  return {
    capabilities,
    capabilityError,
    stage,
    callState,
    notice: notice ? noticeText[notice] : "",
    asrMs,
    ttsMs,
    record,
    play,
    cancel,
    startCall,
    stopCall,
    flushCallUtterance,
    resumeCallStandby,
  };
}
