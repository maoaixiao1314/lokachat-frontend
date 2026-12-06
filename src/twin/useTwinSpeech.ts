import { useCallback, useEffect, useRef, useState } from "react";
import { MicVAD, utils as vadUtils } from "@ricky0123/vad-web";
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
  vad: MicVAD;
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
  const [errorDetail, setErrorDetail] = useState("");
  const [asrMs, setAsrMs] = useState<number | null>(null);
  const [ttsMs, setTtsMs] = useState<number | null>(null);
  const operation = useRef<Operation | undefined>(undefined);
  const callRef = useRef<CallSession | null>(null);

  const resumeCallStandby = useCallback(() => {
    const sess = callRef.current;
    if (!sess?.active) return;
    sess.pausedForReply = false;
    setCallState("standby");
    void sess.vad.start().catch(() => undefined);
  }, []);

  const stopCall = useCallback(() => {
    const sess = callRef.current;
    callRef.current = null;
    if (sess) {
      sess.active = false;
      sess.utteranceAbort?.abort();
      void sess.vad.destroy().catch(() => undefined);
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
      resumeCallStandby();
    }
  };

  const finish = (op: Operation, result: Notice | null = null) => {
    if (operation.current !== op) return;
    release(op);
    operation.current = undefined;
    setStage("idle");
    setNotice(result);
    if (callRef.current?.active) {
      // Brief echo-tail guard before resuming Silero VAD listening
      window.setTimeout(() => {
        if (callRef.current?.active) {
          resumeCallStandby();
        }
      }, 350);
    }
  };

  // Manual click-to-record (for normal text chat mode)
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
   * Industry-standard neural Voice Activity Detection (Silero VAD v5 via @ricky0123/vad-web):
   * - Distinguishes real human speech from fans, keyboards, and room noise using an ONNX neural net.
   * - Stays calmly in standby when silent — never kicks the user out of voice call.
   * - Prepends 300ms pre-speech padding so the first syllable is never clipped, and hands clean
   *   16kHz WAV directly to ASR on natural speech end.
   */
  const startCall = async (onUtterance: (text: string) => void) => {
    if (callRef.current?.active) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice("unsupported");
      return;
    }
    release(operation.current);
    operation.current = undefined;
    setNotice(null);
    setErrorDetail("");
    setStage("permission");
    try {
      const vad = await MicVAD.new({
        model: "v5",
        baseAssetPath: "/vad/",
        onnxWASMBasePath: "/vad/",
        startOnLoad: true,
        positiveSpeechThreshold: 0.65,
        negativeSpeechThreshold: 0.4,
        redemptionMs: 1400,
        preSpeechPadMs: 300,
        minSpeechMs: 350,
        submitUserSpeechOnPause: false,
        ortConfig: (ort) => {
          ort.env.wasm.numThreads = 1;
        },
        onSpeechRealStart: () => {
          if (!callRef.current?.active || callRef.current.pausedForReply) return;
          setCallState("hearing");
        },
        onVADMisfire: () => {
          if (!callRef.current?.active || callRef.current.pausedForReply) return;
          setCallState("standby");
        },
        onSpeechEnd: async (audio: Float32Array) => {
          const sess = callRef.current;
          if (!sess?.active || sess.pausedForReply) return;
          sess.pausedForReply = true;
          await sess.vad.pause().catch(() => undefined);
          setCallState("transcribing");
          const wav = new Blob([vadUtils.encodeWAV(audio)], { type: "audio/wav" });
          const ctrl = new AbortController();
          sess.utteranceAbort = ctrl;
          try {
            const result = await client.transcribe(twinId, wav, ctrl.signal);
            if (!sess.active || ctrl.signal.aborted) return;
            setAsrMs(result.asr_ms);
            const spoken = result.text.trim();
            if (!spoken) {
              resumeCallStandby();
              return;
            }
            sess.onUtterance(spoken);
          } catch {
            if (sess.active && !ctrl.signal.aborted) {
              setNotice("recognition");
              resumeCallStandby();
            }
          }
        },
      });

      callRef.current = {
        active: true,
        vad,
        utteranceAbort: null,
        pausedForReply: false,
        onUtterance,
      };
      setStage("idle");
      setCallState("standby");
    } catch (err) {
      console.error("[twin-speech] startCall failed:", err);
      setStage("idle");
      setCallState("off");
      const name = (err as { name?: string })?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "NotFoundError") {
        setNotice("microphone");
      } else {
        setErrorDetail(String((err as Error)?.message || err));
      }
    }
  };

  /** Manually finish the current utterance early by pausing VAD with submit enabled. */
  const flushCallUtterance = () => {
    const sess = callRef.current;
    if (!sess?.active || sess.pausedForReply) return;
    sess.vad.setOptions({ submitUserSpeechOnPause: true });
    void sess.vad.pause().finally(() => {
      sess.vad.setOptions({ submitUserSpeechOnPause: false });
    });
  };

  const play = async (text: string) => {
    if (operation.current || !text.trim()) {
      resumeCallStandby();
      return;
    }
    if (callRef.current?.active) {
      callRef.current.pausedForReply = true;
      void callRef.current.vad.pause().catch(() => undefined);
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
    notice: errorDetail || (notice ? noticeText[notice] : ""),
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
