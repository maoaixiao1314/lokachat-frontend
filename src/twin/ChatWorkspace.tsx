import React, { useEffect, useRef, useState } from "react";
import type { Thread } from "../api/twin";
import Orb, { type OrbMode } from "./Orb";
import ThoughtsPanel from "./ThoughtsPanel";
import { useTwinSession } from "./TwinSession";
import { useTwinSpeech } from "./useTwinSpeech";
import { tr } from "../i18n";

export default function ChatWorkspace({
  twinId,
  thread,
  mode,
  level,
  busy,
  live,
  error,
  onSay,
  onOpenSettings,
  onInspectRecall,
}: {
  twinId: string;
  thread: Thread;
  mode: OrbMode;
  level?: number;
  busy: boolean;
  live: { said: string; reply: string; typing: boolean } | null;
  error: string;
  onSay: (text: string, opts?: { onReplyReady?: (reply: string) => void }) => void;
  onOpenSettings: () => void;
  onInspectRecall: (nodeIds: string[]) => void;
}) {
  const { client } = useTwinSession();
  const [draft, setDraft] = useState("");
  const [recallIds, setRecallIds] = useState<string[]>([]);
  const [voiceMode, setVoiceMode] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<HTMLDivElement | null>(null);
  const voiceModeRef = useRef(false);
  voiceModeRef.current = voiceMode;
  const lastSpokenMsgIdx = useRef<number>(thread.messages.length - 1);
  const spokenReplyRef = useRef<string>("");
  const playRef = useRef<((text: string) => Promise<void>) | null>(null);
  const canSpeakRef = useRef(false);

  const sendWithVoiceSync = (text: string) => {
    onSay(text, {
      onReplyReady: (reply) => {
        if (voiceModeRef.current && canSpeakRef.current && reply.trim() && playRef.current) {
          spokenReplyRef.current = reply.trim();
          void playRef.current(reply.trim());
        }
      },
    });
  };

  const speech = useTwinSpeech(client, twinId, (transcript) => {
    if (voiceModeRef.current && transcript.trim() && !busy) {
      setDraft("");
      sendWithVoiceSync(transcript.trim());
      return;
    }
    setDraft((prev) => (prev.trim() ? `${prev.trimEnd()} ${transcript}` : transcript));
    inputRef.current?.focus();
  });
  const [voiceHint, setVoiceHint] = useState("");
  const recording = speech.stage === "recording";
  const speechBusy = speech.stage === "permission" || speech.stage === "transcribing";
  const playingVoice = speech.stage === "playing" || speech.stage === "synthesizing";
  const canRecord = Boolean(speech.capabilities?.transcribe && window.isSecureContext);
  const canSpeak = Boolean(speech.capabilities?.speak);
  playRef.current = speech.play;
  canSpeakRef.current = canSpeak;

  // Sync spoken pointer when Voice Mode is turned off so old messages aren't replayed on enable.
  useEffect(() => {
    if (!voiceMode) {
      lastSpokenMsgIdx.current = thread.messages.length - 1;
    }
  }, [voiceMode, thread.messages.length]);

  const prevSpeechStage = useRef(speech.stage);

  // Fallback: if a new Twin reply arrives without going through onReplyReady, still speak it.
  useEffect(() => {
    if (!voiceMode || live || !canSpeak) return;
    const lastIdx = thread.messages.length - 1;
    if (lastIdx > lastSpokenMsgIdx.current) {
      lastSpokenMsgIdx.current = lastIdx;
      const lastMsg = thread.messages[lastIdx];
      const msgText = lastMsg?.text?.trim() || "";
      if (msgText && msgText === spokenReplyRef.current) {
        spokenReplyRef.current = "";
        return;
      }
      if (lastMsg && lastMsg.kind !== "said_by_user" && msgText) {
        void speech.play(msgText);
      }
    }
  }, [voiceMode, live, canSpeak, thread.messages, speech]);

  const startVoiceListen = () => {
    void speech.record({
      autoStopOnSilence: true,
      silenceMs: 2100,
      idleTimeoutMs: 8000,
      onIdleTimeout: () => {
        setVoiceMode(false);
        setVoiceHint(tr("暂未检测到说话，已自动关闭语音通话（想聊时再点即可）。", "No speech detected — voice mode paused automatically."));
      },
    });
  };

  // Continuous voice call loop: as soon as Twin finishes speaking (playing -> idle),
  // automatically re-open the microphone for the next turn (with a short echo guard).
  useEffect(() => {
    const prev = prevSpeechStage.current;
    prevSpeechStage.current = speech.stage;
    if (!voiceMode || !canRecord || busy || live) return;
    if (speech.stage === "idle" && (prev === "playing" || prev === "synthesizing")) {
      const timer = window.setTimeout(() => {
        if (voiceModeRef.current) {
          startVoiceListen();
        }
      }, 450);
      return () => window.clearTimeout(timer);
    }
  }, [voiceMode, canRecord, busy, live, speech]);

  const handleMicClick = () => {
    setVoiceHint("");
    if (canRecord) {
      if (playingVoice) speech.cancel();
      if (voiceMode) {
        startVoiceListen();
      } else {
        void speech.record();
      }
      return;
    }
    if (!window.isSecureContext) {
      setVoiceHint(tr("当前是 HTTP 地址，请通过 HTTPS 或 localhost 打开才能使用麦克风。", "Microphone requires HTTPS or localhost."));
    } else if (!speech.capabilities) {
      setVoiceHint(tr("正在检测服务器语音服务状态…", "Checking server speech service…"));
    } else {
      setVoiceHint(tr("后端尚未开启语音模块（需用 LOKA_TWIN_SPEECH_BUILD=1 重建 twin 容器）。", "Server speech module is off (rebuild twin with LOKA_TWIN_SPEECH_BUILD=1)."));
    }
  };

  const speechStatusLine =
    speech.stage === "permission"
      ? tr("正在请求麦克风权限…", "Requesting microphone…")
      : recording
        ? voiceMode
          ? tr("正在听你说话… 说完停顿约 2 秒自动发送（也可点麦克风提前发送）", "Listening… pause ~2s to auto-send (or click mic)")
          : tr("正在录音，再点一次结束并识别…", "Recording… click mic again to stop")
        : speech.stage === "transcribing"
          ? tr("正在识别语音…", "Transcribing voice…")
          : speech.stage === "synthesizing"
            ? tr("正在合成语音…", "Synthesizing speech…")
            : speech.stage === "playing"
              ? tr("分身正在说话…（点麦克风可打断）", "Twin is speaking… (click mic to interrupt)")
              : speech.notice || voiceHint;

  useEffect(() => {
    const el = streamRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread.messages.length, live?.reply]);

  useEffect(() => {
    const ctrl = new AbortController();
    client
      .seaTraces(twinId, ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted) return;
        const latest = res.traces?.[0];
        if (!latest) {
          setRecallIds([]);
          return;
        }
        const ids = Array.from(
          new Set([
            ...(latest.chosen ?? []),
            ...(latest.lit ?? []).map((x) => x.node_id),
          ]),
        ).filter(Boolean);
        setRecallIds(ids);
      })
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [client, twinId, thread.messages.length]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    sendWithVoiceSync(text);
  };

  const statusText =
    mode === "think"
      ? tr("正在思考…", "Thinking…")
      : mode === "speak"
        ? tr("正在回复", "Speaking")
        : tr("在听", "Listening");

  let lastTwinIdx = -1;
  for (let i = thread.messages.length - 1; i >= 0; i--) {
    if (thread.messages[i].kind !== "said_by_user") {
      lastTwinIdx = i;
      break;
    }
  }

  return (
    <div className="tv2-chat-page">
      <div className="tv2-chat-head">
        <div className="tv2-orb-wrap">
          <Orb className="tv2-orb" mode={mode} level={level} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
          <div className="tv2-presence-status" data-mode={mode}>
            <i />
            <span>{statusText}</span>
          </div>
          <button
            type="button"
            className={`tv2-filter-pill${voiceMode ? " on" : ""}`}
            onClick={() => {
              if (!canRecord && !canSpeak) {
                handleMicClick();
                return;
              }
              if (voiceMode) {
                speech.cancel();
                setVoiceMode(false);
                setVoiceHint("");
                return;
              }
              setVoiceMode(true);
              if (canRecord && !recording && !speechBusy) {
                setVoiceHint("");
                startVoiceListen();
              } else {
                setVoiceHint(tr("全语音交流已开启：点击下方麦克风开始说话。", "Voice mode on: click the mic below to speak."));
              }
            }}
            title={tr("开启后：立刻开始录音，说完自动发送并自动语音播报回复", "Starts listening immediately; auto-sends and auto-plays replies")}
          >
            {voiceMode
              ? tr("全语音交流 · 通话中（点此退出）", "Voice mode · Active (click to exit)")
              : tr("全语音交流", "Voice mode")}
          </button>
        </div>
        <ThoughtsPanel
          twinId={twinId}
          onPickPrompt={(txt) => {
            setDraft(txt);
            inputRef.current?.focus();
          }}
        />
      </div>

      <div ref={streamRef} className="tv2-stream" role="log" aria-label={tr("对话记录", "Conversation")}>
        {thread.messages.length === 0 && !live && (
          <div className="tv2-empty-chat">
            {tr("随便说一句你最近在忙的事，分身会边聊边认识你。", "Share what you're working on — your Twin learns as you talk.")}
          </div>
        )}

        {thread.messages.map((m, idx) => {
          const isMine = m.kind === "said_by_user";
          const showRecall = !isMine && !live && idx === lastTwinIdx && recallIds.length > 0;
          return (
            <div key={idx} className={`tv2-msg${isMine ? " mine" : ""}`}>
              <div className="tv2-bubble">{m.text}</div>
              {(!isMine && !live && idx === lastTwinIdx && (showRecall || canSpeak)) && (
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  {showRecall && (
                    <button
                      type="button"
                      className="tv2-recall-link"
                      onClick={() => onInspectRecall(recallIds)}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="8" />
                        <path d="M8.5 11.5h.1M12 15h.1M15 9.5h.1" />
                      </svg>
                      <span>
                        {tr(
                          `参考了 ${recallIds.length} 条记忆 · 在 3D 识海查看`,
                          `Drawn from ${recallIds.length} memories · View in 3D`,
                        )}
                      </span>
                    </button>
                  )}
                  {canSpeak && (
                    <button
                      type="button"
                      className="tv2-recall-link"
                      onClick={() => (playingVoice ? speech.cancel() : void speech.play(m.text))}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M11 5L6 9H2v6h4l5 4V5z" />
                        <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                      </svg>
                      <span>{playingVoice ? tr("停止播报", "Stop audio") : tr("语音播报", "Listen")}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {live && (
          <>
            {live.said && (
              <div className="tv2-msg mine">
                <div className="tv2-bubble">{live.said}</div>
              </div>
            )}
            <div className="tv2-msg">
              <div className="tv2-bubble">{live.reply || tr("…", "…")}</div>
            </div>
          </>
        )}
        {error && <p className="t-err" style={{ textAlign: "center" }}>{error}</p>}
        {speechStatusLine && (
          <p className="t-muted" style={{ textAlign: "center", fontSize: 12.5 }}>{speechStatusLine}</p>
        )}
      </div>

      <form className="tv2-composer" onSubmit={submit}>
        <button
          type="button"
          className="tv2-circle-btn"
          title={tr("连接数据源或上传文件", "Connect sources or upload files")}
          aria-label={tr("连接数据源", "Connect sources")}
          onClick={onOpenSettings}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={tr("和分身说点什么…", "Write a message…")}
          disabled={busy}
        />
        <button
          type="button"
          className={`tv2-circle-btn${recording ? " rec" : ""}`}
          style={!canRecord ? { opacity: 0.5 } : undefined}
          disabled={speechBusy}
          title={
            recording
              ? tr("停止录音", "Stop recording")
              : canRecord
                ? tr("语音输入", "Voice input")
                : tr("点击查看语音服务状态", "Voice input (click for status)")
          }
          aria-label={recording ? tr("停止录音", "Stop recording") : tr("语音输入", "Voice input")}
          onClick={handleMicClick}
        >
          {recording ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="6" y="6" width="12" height="12" rx="2.5" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          )}
        </button>
        <button
          type="submit"
          className="tv2-circle-btn send"
          disabled={busy || !draft.trim()}
          aria-label={tr("发送", "Send")}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 19V5M6 11l6-6 6 6" />
          </svg>
        </button>
      </form>
    </div>
  );
}
