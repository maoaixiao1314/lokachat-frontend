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
  onSay: (text: string) => void;
  onOpenSettings: () => void;
  onInspectRecall: (nodeIds: string[]) => void;
}) {
  const { client } = useTwinSession();
  const [draft, setDraft] = useState("");
  const [recallIds, setRecallIds] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<HTMLDivElement | null>(null);

  const speech = useTwinSpeech(client, twinId, (transcript) => {
    setDraft((prev) => (prev.trim() ? `${prev.trimEnd()} ${transcript}` : transcript));
    inputRef.current?.focus();
  });
  const recording = speech.stage === "recording";
  const canRecord = Boolean(speech.capabilities?.transcribe && window.isSecureContext);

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
    onSay(text);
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
        <div className="tv2-presence-status" data-mode={mode}>
          <i />
          <span>{statusText}</span>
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
        {canRecord && (
          <button
            type="button"
            className={`tv2-circle-btn${recording ? " rec" : ""}`}
            title={recording ? tr("停止录音", "Stop recording") : tr("语音输入", "Voice input")}
            aria-label={recording ? tr("停止录音", "Stop recording") : tr("语音输入", "Voice input")}
            onClick={() => void speech.record()}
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
        )}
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
