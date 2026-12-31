import React, { useEffect, useRef, useState } from "react";
import type { InlinePersonItem, Thread } from "../api/twin";
import Orb, { type OrbMode } from "./Orb";
import ThoughtsPanel from "./ThoughtsPanel";
import { useTwinSession } from "./TwinSession";
import { useTwinSpeech } from "./useTwinSpeech";
import { detectPeopleIntent, type AudienceKind } from "./peopleData";
import type { LiveSearchResult } from "./peopleApi";
import { appDisplayName, type EcoApp } from "./ecoApps";
import { EcoAppGlyph } from "./AppDiscoverPopover";
import { ProactiveAuthCard, type QuickConnectScope } from "./ProactiveAuthModal";
import { type AgentInlineAction, type AgentRunResult } from "./agentApi";
import type { ProactiveFollowup } from "./proactiveApi";
import RichMarkdown from "./RichMarkdown";
import InlinePeopleCard from "./InlinePeopleCard";
import ProactiveCard from "./ProactiveCard";
import { tr } from "../i18n";

export default function ChatWorkspace({
  twinId,
  twinName,
  drafts,
  sessionId,
  thread,
  mode,
  level,
  busy,
  live,
  error,
  latestSearch,
  panelOpen,
  activeApp,
  agentRuns,
  followups,
  onPatchFollowup,
  mailConnected,
  gitConnected,
  showAuthNudge,
  onDismissAuthNudge,
  onQuickConnect,
  onExitApp,
  onRunAgent,
  onFetchPeopleSuggestions,
  onTriggerBrief,
  onProactiveFeedback,
  onOpenCloudBrowser,
  onInlineAction,
  onAttachFiles,
  onSay,
  onOpenSettings,
  onInspectRecall,
  onPeopleSearch,
  onOpenPeopleLists,
  onTogglePanel,
}: {
  twinId: string;
  twinName?: string;
  drafts: Map<string, string>;
  sessionId: string;
  thread: Thread;
  mode: OrbMode;
  level?: number;
  busy: boolean;
  live: { said: string; reply: string; typing: boolean } | null;
  error: string;
  latestSearch: LiveSearchResult | null;
  panelOpen: boolean;
  activeApp: EcoApp | null;
  agentRuns: AgentRunResult[];
  followups: ProactiveFollowup[];
  onPatchFollowup: (id: string, patch: { status?: "done" | "dismissed"; snooze_minutes?: number }) => void;
  mailConnected: boolean;
  gitConnected: boolean;
  showAuthNudge: boolean;
  onDismissAuthNudge: () => void;
  onQuickConnect: (scope: QuickConnectScope) => void;
  onExitApp: () => void;
  onRunAgent: (prompt: string, opts?: { onReplyReady?: (reply: string) => void }) => void;
  onFetchPeopleSuggestions: () => Promise<string[]>;
  onTriggerBrief: () => Promise<void>;
  onProactiveFeedback: (
    cardId: string,
    verdict: "up" | "down" | "correct",
    correction?: string,
    meta?: { title: string; kind: string },
  ) => Promise<void>;
  onOpenCloudBrowser: (url?: string) => void;
  onInlineAction: (action: AgentInlineAction) => Promise<void>;
  onAttachFiles: (files: { name: string; text: string }[]) => Promise<void>;
  onSay: (text: string, opts?: { onReplyReady?: (reply: string) => void }) => void;
  onOpenSettings: () => void;
  onInspectRecall: (nodeIds: string[]) => void;
  onPeopleSearch: (query: string, kind?: AudienceKind) => void;
  onOpenPeopleLists: () => void;
  onTogglePanel: () => void;
}) {
  const { client } = useTwinSession();
  const [draft, setDraft] = useState(() => drafts.get(sessionId) ?? "");
  useEffect(() => {
    if (draft) drafts.set(sessionId, draft);
    else drafts.delete(sessionId);
  }, [draft, drafts, sessionId]);
  const [recallIds, setRecallIds] = useState<string[]>([]);
  const [voiceHint, setVoiceHint] = useState("");
  const [activeCatId, setActiveCatId] = useState<string>("");
  const [followupsOpen, setFollowupsOpen] = useState(false);
  const [peopleGuideOpen, setPeopleGuideOpen] = useState(false);
  const [peopleSuggestions, setPeopleSuggestions] = useState<string[]>([]);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [briefBusy, setBriefBusy] = useState(false);
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activatePeopleMode = async (autoFillFirst = false) => {
    const next = autoFillFirst ? true : !peopleGuideOpen;
    setPeopleGuideOpen(next);
    inputRef.current?.focus();
    if (next) {
      let list = peopleSuggestions;
      if (list.length === 0 && !suggestLoading) {
        setSuggestLoading(true);
        try {
          list = await onFetchPeopleSuggestions();
          if (list.length > 0) setPeopleSuggestions(list);
        } finally {
          setSuggestLoading(false);
        }
      }
      if (autoFillFirst && list[0]) {
        setDraft(list[0]);
        inputRef.current?.focus();
      }
    }
  };

  const handleDraftForPerson = (person: InlinePersonItem) => {
    const orgPart = person.org ? `（${person.org}）` : "";
    sendWithVoiceSync(
      tr(
        `帮我给 ${person.name}${orgPart} 起草一条定制外联消息，先给我看内容。`,
        `Draft a tailored outreach message for ${person.name}${person.org ? ` (${person.org})` : ""} and show it to me first.`,
      ),
    );
  };

  const handleChatFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files: { name: string; text: string }[] = [];
    for (const f of Array.from(list).slice(0, 8)) {
      files.push({ name: f.name, text: await f.text() });
    }
    await onAttachFiles(files);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  useEffect(() => {
    if (activeApp && activeApp.categories.length > 0) {
      setActiveCatId(activeApp.categories[0].id);
    }
  }, [activeApp?.id]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<HTMLDivElement | null>(null);
  const lastSpokenMsgIdx = useRef<number>(thread.messages.length - 1);
  const spokenReplyRef = useRef<string>("");
  const playRef = useRef<((text: string) => Promise<void>) | null>(null);
  const resumeStandbyRef = useRef<(() => void) | null>(null);
  const canSpeakRef = useRef(false);
  const inCallRef = useRef(false);

  const sendWithVoiceSync = (text: string) => {
    onRunAgent(text, {
      onReplyReady: (reply) => {
        if (inCallRef.current && canSpeakRef.current && reply.trim() && playRef.current) {
          spokenReplyRef.current = reply.trim();
          void playRef.current(reply.trim());
        } else if (inCallRef.current) {
          resumeStandbyRef.current?.();
        }
      },
    });
  };

  const speech = useTwinSpeech(client, twinId, (transcript) => {
    setDraft((prev) => (prev.trim() ? `${prev.trimEnd()} ${transcript}` : transcript));
    inputRef.current?.focus();
  });

  const inCall = speech.callState !== "off";
  inCallRef.current = inCall;
  const recording = speech.stage === "recording" || speech.callState === "hearing";
  const speechBusy =
    speech.stage === "permission" ||
    speech.stage === "transcribing" ||
    speech.callState === "transcribing";
  const playingVoice =
    speech.stage === "playing" ||
    speech.stage === "synthesizing" ||
    speech.callState === "speaking";
  const canRecord = Boolean(speech.capabilities?.transcribe && window.isSecureContext);
  const canSpeak = Boolean(speech.capabilities?.speak);
  playRef.current = speech.play;
  resumeStandbyRef.current = speech.resumeCallStandby;
  canSpeakRef.current = canSpeak;

  // Sync spoken pointer when not in a voice call so old messages aren't replayed.
  useEffect(() => {
    if (!inCall) {
      lastSpokenMsgIdx.current = thread.messages.length - 1;
    }
  }, [inCall, thread.messages.length]);

  // Fallback: if a reply completes in a voice call without triggering onReplyReady (e.g. error),
  // ensure we speak it or cleanly return to standby listening.
  useEffect(() => {
    if (!inCall || live || busy) return;
    const lastIdx = thread.messages.length - 1;
    if (lastIdx > lastSpokenMsgIdx.current) {
      lastSpokenMsgIdx.current = lastIdx;
      const lastMsg = thread.messages[lastIdx];
      const msgText = lastMsg?.text?.trim() || "";
      if (msgText && msgText === spokenReplyRef.current) {
        spokenReplyRef.current = "";
        return;
      }
      if (canSpeak && lastMsg && lastMsg.kind !== "said_by_user" && msgText) {
        void speech.play(msgText);
      } else if (speech.callState === "transcribing") {
        speech.resumeCallStandby();
      }
    } else if (speech.callState === "transcribing") {
      speech.resumeCallStandby();
    }
  }, [inCall, live, busy, canSpeak, thread.messages, speech]);

  const handleMicClick = () => {
    setVoiceHint("");
    if (inCall) {
      if (speech.callState === "hearing") {
        speech.flushCallUtterance();
      } else if (playingVoice) {
        speech.cancel();
      }
      return;
    }
    if (canRecord) {
      void speech.record();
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

  const toggleVoiceCall = () => {
    setVoiceHint("");
    if (!canRecord && !canSpeak) {
      handleMicClick();
      return;
    }
    if (inCall) {
      speech.stopCall();
      return;
    }
    void speech.startCall((spoken) => {
      if (!spoken.trim()) {
        speech.resumeCallStandby();
        return;
      }
      setDraft("");
      sendWithVoiceSync(spoken.trim());
    });
  };

  const speechStatusLine =
    speech.stage === "permission"
      ? tr("正在请求麦克风权限…", "Requesting microphone…")
      : speech.callState === "standby"
        ? tr("语音通话已开启 · 随时直接开口说话（不说话时静默待机，不会自动退出）", "Voice call ready · Speak anytime (stays in calm standby when silent)")
        : speech.callState === "hearing"
          ? tr("正在听你说… 说完停顿约 2 秒自动发送（点麦克风可立即发）", "Hearing you… pause ~2s to send (or click mic)")
          : speech.callState === "transcribing" || speech.stage === "transcribing"
            ? tr("正在识别语音…", "Transcribing voice…")
            : speech.stage === "synthesizing"
              ? tr("正在合成语音…", "Synthesizing speech…")
              : playingVoice
                ? tr("分身正在说话…（点麦克风可打断）", "Twin is speaking… (click mic to interrupt)")
                : speech.stage === "recording"
                  ? tr("正在录音，再点一次结束并识别…", "Recording… click mic again to stop")
                  : speech.notice || voiceHint;

  useEffect(() => {
    const el = streamRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread.messages.length, live?.reply, agentRuns]);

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
    const raw = draft.trim();
    if (!raw || busy) return;
    const text =
      peopleGuideOpen && !/(找|find|search)/i.test(raw)
        ? tr(`帮我找：${raw}`, `Find people: ${raw}`)
        : raw;
    setPeopleGuideOpen(false);
    setDraft("");
    sendWithVoiceSync(text);
  };

  const quickSearch = (kind: AudienceKind, queryZh: string, queryEn: string) => {
    const q = tr(queryZh, queryEn);
    onPeopleSearch(q, kind);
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

  const activeCategory = activeApp
    ? activeApp.categories.find((c) => c.id === activeCatId) ?? activeApp.categories[0]
    : null;

  return (
    <div className="tv2-chat-page">
      <div className="tv2-chat-topbar">
        <div className="tv2-chat-top-spacer">
          {activeApp ? (
            <div className="tv2-app-stage-bar">
              <EcoAppGlyph app={activeApp} size={22} />
              <strong>{appDisplayName(activeApp)}</strong>
              {activeApp.url ? (
                <a
                  className="tv2-source-link"
                  href={activeApp.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {tr("打开原站 ↗", "Open site ↗")}
                </a>
              ) : (
                <span className="tv2-app-dev-tag">{tr("开发中 · 预览", "In Dev · Preview")}</span>
              )}
              <button type="button" className="tv2-inline-link" onClick={onExitApp}>
                {tr("退出应用", "Exit app")}
              </button>
            </div>
          ) : followups.length > 0 ? (
            <button
              type="button"
              className={`tv2-tool-btn${followupsOpen ? " on" : ""}`}
              onClick={() => setFollowupsOpen((v) => !v)}
            >
              <span>
                {tr(`📌 待跟进 · ${followups.length}`, `📌 Follow-ups · ${followups.length}`)}
              </span>
            </button>
          ) : null}
        </div>
        <div className="tv2-header-tools" role="group" aria-label={tr("快捷工具", "Twin shortcuts")}>
          <button
            type="button"
            className={`tv2-tool-btn${inCall ? " on" : ""}`}
            onClick={toggleVoiceCall}
            title={inCall ? tr("结束语音通话", "Hang up voice call") : tr("开启全语音交流", "Start voice call")}
            aria-label={inCall ? tr("结束语音通话", "Hang up voice call") : tr("开启全语音交流", "Start voice call")}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8.2 3.7h-3a1.7 1.7 0 0 0-1.7 1.9c.9 8 6.9 14 14.9 14.9a1.7 1.7 0 0 0 1.9-1.7v-3l-5-2-1.5 2a11.3 11.3 0 0 1-5.6-5.6l2-1.5z" />
            </svg>
            <span>{inCall ? tr("结束通话", "Hang up") : tr("语音通话", "Voice call")}</span>
          </button>
        </div>
      </div>

      {!activeApp && followupsOpen && followups.length > 0 && (
        <div
          className="tv2-card"
          style={{
            margin: "0 20px 10px",
            padding: "12px 14px",
            display: "grid",
            gap: 8,
          }}
        >
          {followups.slice(0, 6).map((f) => (
            <div
              key={f.id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                fontSize: 13,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: "block", fontWeight: 540 }}>{f.title}</strong>
                <span className="t-muted" style={{ fontSize: 11.5 }}>
                  {new Date(f.due_at).toLocaleString([], {
                    month: "numeric",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  className="tv2-btn"
                  style={{ padding: "4px 9px", fontSize: 12 }}
                  onClick={() => onPatchFollowup(f.id, { snooze_minutes: 60 })}
                >
                  {tr("+1h", "+1h")}
                </button>
                <button
                  type="button"
                  className="tv2-btn primary"
                  style={{ padding: "4px 9px", fontSize: 12 }}
                  onClick={() => onPatchFollowup(f.id, { status: "done" })}
                >
                  {tr("✓ 完成", "✓ Done")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeApp ? (
        <div className="tv2-app-hero-stage" style={{ ["--app-accent" as string]: activeApp.accent }}>
          <div className="tv2-app-hero-title">
            <EcoAppGlyph app={activeApp} size={42} />
            <h1>{tr(activeApp.heroZh, activeApp.heroEn)}</h1>
          </div>

          <div className="tv2-app-cat-tabs" role="tablist">
            {activeApp.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={activeCategory?.id === cat.id}
                className={activeCategory?.id === cat.id ? "on" : ""}
                onClick={() => setActiveCatId(cat.id)}
              >
                {tr(cat.labelZh, cat.labelEn)}
              </button>
            ))}
          </div>

          {activeCategory && (
            <div className="tv2-app-prompt-pills">
              {activeCategory.prompts.map((pr, i) => (
                <button
                  key={i}
                  type="button"
                  className="tv2-app-prompt-pill"
                  disabled={busy}
                  onClick={() => sendWithVoiceSync(tr(pr.promptZh, pr.promptEn))}
                >
                  {tr(pr.labelZh, pr.labelEn)}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className={`tv2-chat-head${thread.messages.length > 0 || agentRuns.length > 0 || live ? " compact" : ""}`}>
          <div className="tv2-orb-wrap">
            <Orb className="tv2-orb" mode={mode} level={level} theme="light" />
          </div>
          <div className="tv2-presence-meta">
            {twinName && <strong className="tv2-presence-name">{twinName}</strong>}
            <div className="tv2-presence-status" data-mode={mode}>
              <i />
              <span>{statusText}</span>
            </div>
          </div>
          <ThoughtsPanel
            twinId={twinId}
            onPickPrompt={(txt) => {
              setDraft(txt);
              inputRef.current?.focus();
            }}
          />
        </div>
      )}

      <div ref={streamRef} className="tv2-stream" role="log" aria-label={tr("对话记录", "Conversation")}>
        {thread.messages.map((m, idx) => {
          const isMine = m.kind === "said_by_user";
          const showRecall = !isMine && !live && idx === lastTwinIdx && recallIds.length > 0;
          return (
            <div key={idx} className={`tv2-msg${isMine ? " mine" : ""}`}>
              <div className="tv2-bubble">
                {isMine ? m.text : <RichMarkdown text={m.text} />}
              </div>
              {m.kind === "replied_by_twin" && m.people && m.people.length > 0 && (
                <InlinePeopleCard
                  people={m.people}
                  query={m.people_query}
                  onDraftForPerson={handleDraftForPerson}
                  onOpenInBrowser={(u) => onOpenCloudBrowser(u)}
                />
              )}
              {m.kind === "replied_by_twin" && m.proactive_cards && m.proactive_cards.length > 0 && (
                <div className="tv2-pro-cards-stack">
                  {m.proactive_cards.map((card) => (
                    <ProactiveCard
                      key={card.id}
                      card={card}
                      onExecute={(prompt) => sendWithVoiceSync(prompt)}
                      onFeedback={onProactiveFeedback}
                      onOpenBrowser={(u) => onOpenCloudBrowser(u)}
                    />
                  ))}
                </div>
              )}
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
              <div className="tv2-bubble">
                {live.reply ? <RichMarkdown text={live.reply} /> : tr("…", "…")}
              </div>
            </div>
          </>
        )}
        {agentRuns.map((run) => {
          const showTrace = run.running || run.steps.length > 0;
          return (
            <React.Fragment key={run.id}>
              <div className="tv2-msg mine">
                <div className="tv2-bubble">{run.prompt}</div>
              </div>
              <div className="tv2-msg">
                {showTrace || (run.actions && run.actions.length > 0) ? (
                  <div className="tv2-agent-trace-card">
                    {showTrace && (
                      <div className="tv2-agent-trace-head">
                        <span className="tv2-proactive-auth-badge">
                          <i />
                          {run.queued
                            ? tr("等待上一条回复…", "Waiting for the previous reply…")
                            : run.running
                            ? tr("分身正在思考与执行…", "Twin thinking…")
                            : tr(`已调用 ${run.steps.length} 个工具`, `Used ${run.steps.length} tool(s)`)}
                        </span>
                        {run.steps.some((s) => s.tool === "browser_inspect_and_act") && (
                          <button type="button" className="tv2-inline-link" onClick={() => onOpenCloudBrowser()}>
                            {tr("查看浏览器 →", "Live view →")}
                          </button>
                        )}
                      </div>
                    )}
                    {run.steps.length > 0 && (
                      <div className="tv2-agent-step-list">
                        {run.steps.map((st) => (
                          <div key={st.id} className={`tv2-agent-step ${st.status}`}>
                            <span className="tv2-agent-step-icon">
                              {st.status === "done" ? "✓" : st.status === "needs_takeover" ? "✋" : "◌"}
                            </span>
                            <span>{st.title}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {run.answer && (
                      <div className="tv2-agent-answer">
                        <RichMarkdown text={run.answer} />
                      </div>
                    )}
                    {run.people && run.people.length > 0 && (
                      <InlinePeopleCard
                        people={run.people}
                        query={run.peopleQuery}
                        onDraftForPerson={handleDraftForPerson}
                        onOpenInBrowser={(u) => onOpenCloudBrowser(u)}
                      />
                    )}
                    {run.actions && run.actions.length > 0 && (
                      <div className="tv2-filter-row" style={{ marginTop: 10 }}>
                        {run.actions.map((act, idx) => {
                          const actKey = `${run.id}_${idx}`;
                          const label = act.labelZh || act.labelEn
                            ? tr(act.labelZh || act.labelEn || "", act.labelEn || act.labelZh || "")
                            : act.label || "";
                          return (
                            <button
                              key={actKey}
                              type="button"
                              className={`tv2-btn${act.type === "oauth" || act.type === "link" ? " primary" : ""}`}
                              style={{ padding: "6px 13px", fontSize: 12.5 }}
                              disabled={actionBusyKey === actKey}
                              onClick={async () => {
                                setActionBusyKey(actKey);
                                try {
                                  await onInlineAction(act);
                                } finally {
                                  setActionBusyKey(null);
                                }
                              }}
                            >
                              {actionBusyKey === actKey ? tr("正在打开…", "Opening…") : label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="tv2-bubble">
                    {run.answer ? <RichMarkdown text={run.answer} /> : tr("…", "…")}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}

        {!activeApp && thread.messages.length === 0 && agentRuns.length === 0 && !live && (
          <div className="tv2-msg">
            <div className="tv2-starter-card">
              <p className="tv2-starter-lead">
                {tr(
                  "可以从下面的一件小事开始，也可以直接告诉我你想做什么。",
                  "Start with one of these, or just tell me what you're working on.",
                )}
              </p>
              <div className="tv2-starter-list">
                <button
                  type="button"
                  className="tv2-starter-item"
                  disabled={busy}
                  onClick={() =>
                    sendWithVoiceSync(
                      tr(
                        "先跟我讲讲，在你的记忆和视角里，你目前了解到的我是什么样的？",
                        "Tell me what you know about me so far from my profile and memory.",
                      ),
                    )
                  }
                >
                  <span className="tv2-starter-ico" aria-hidden="true">🪞</span>
                  <span className="tv2-starter-copy">
                    <strong>{tr("看看分身眼中的你", "See yourself through your Twin")}</strong>
                    <span>{tr("听分身讲讲，目前它对你的了解与判断", "Hear what your Twin has learned about you so far")}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="tv2-starter-item"
                  disabled={busy || briefBusy}
                  onClick={async () => {
                    setBriefBusy(true);
                    try {
                      await onTriggerBrief();
                    } finally {
                      setBriefBusy(false);
                    }
                  }}
                >
                  <span className="tv2-starter-ico" aria-hidden="true">📅</span>
                  <span className="tv2-starter-copy">
                    <strong>{tr("今天的安排，帮你理清楚", "Plan today clearly")}</strong>
                    <span>{tr("整合邮件、日程与待跟进事项，立刻生成今日简报", "Combine emails, calendar, and follow-ups into a daily brief")}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="tv2-starter-item"
                  disabled={busy}
                  onClick={() => void activatePeopleMode(true)}
                >
                  <span className="tv2-starter-ico" aria-hidden="true">🔍</span>
                  <span className="tv2-starter-copy">
                    <strong>{tr("帮我找人 · 拓展关键人脉", "Find people & warm outreach")}</strong>
                    <span>{tr("找投资人、项目方、合作伙伴或早期用户，并直接联系", "Search investors, founders, partners, or beta users & reach out")}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="tv2-starter-item"
                  disabled={busy}
                  onClick={() =>
                    sendWithVoiceSync(
                      tr(
                        "我想深入研究一个行业方向，先问我 2 个问题帮我明确调研重点吧。",
                        "I want to deep-dive into an industry topic — ask me 2 quick questions to scope it.",
                      ),
                    )
                  }
                >
                  <span className="tv2-starter-ico" aria-hidden="true">🔬</span>
                  <span className="tv2-starter-copy">
                    <strong>{tr("一起深入研究一个方向", "Deep-dive a topic together")}</strong>
                    <span>{tr("每周弄懂一个关键问题，帮你摸清行业与竞品", "Research markets, papers, or competitors step by step")}</span>
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {error && <p className="t-err" style={{ textAlign: "center" }}>{error}</p>}
        {speechStatusLine && (
          <p className="t-muted" style={{ textAlign: "center", fontSize: 12.5 }}>{speechStatusLine}</p>
        )}
      </div>

      <div className="tv2-composer-dock">
        {peopleGuideOpen && peopleSuggestions.length > 1 && (
          <div className="tv2-suggest-strip" aria-label={tr("推荐找人方向", "Suggested people searches")}>
            {peopleSuggestions.slice(1, 3).map((s, i) => (
              <button
                key={i}
                type="button"
                className="tv2-suggest-chip"
                disabled={busy}
                onClick={() => {
                  setDraft(s);
                  inputRef.current?.focus();
                }}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <div className="tv2-skill-bar">
          <button
            type="button"
            className={`tv2-skill-pill${peopleGuideOpen ? " active" : ""}`}
            disabled={busy}
            onClick={() => void activatePeopleMode()}
          >
            <span aria-hidden="true">🔍</span>
            <span>{suggestLoading ? tr("生成提示中…", "Drafting…") : tr("找人", "Find people")}</span>
          </button>
          <button
            type="button"
            className="tv2-skill-pill"
            disabled={busy || briefBusy}
            onClick={async () => {
              setBriefBusy(true);
              try {
                await onTriggerBrief();
              } finally {
                setBriefBusy(false);
              }
            }}
          >
            <span aria-hidden="true">📋</span>
            <span>{briefBusy ? tr("生成简报中…", "Generating…") : tr("今日简报", "Daily brief")}</span>
          </button>
        </div>

        <form className="tv2-composer" onSubmit={submit}>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".txt,.md,.markdown,.json,.eml,.mbox,.ics,.csv"
            hidden
            onChange={(e) => void handleChatFiles(e.target.files)}
          />
          <button
            type="button"
            className="tv2-circle-btn"
            title={tr("发送本地文件给分身阅读", "Attach local files for your Twin to read")}
            aria-label={tr("附加文件", "Attach files")}
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
            </svg>
          </button>
          <div className="tv2-input-wrap">
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Tab" && !draft.trim() && peopleGuideOpen && peopleSuggestions[0]) {
                  e.preventDefault();
                  setDraft(peopleSuggestions[0]);
                }
              }}
              placeholder={
                activeApp
                  ? tr(activeApp.placeholderZh, activeApp.placeholderEn)
                  : peopleGuideOpen
                    ? peopleSuggestions[0] ||
                      tr("正在根据你的识海生成找人提示…", "Generating a search prompt from your memory…")
                    : tr("和分身聊点什么，或点上方「找人」…", "Message your Twin, or click Find people…")
              }
              disabled={busy}
            />
            {peopleGuideOpen && !draft.trim() && peopleSuggestions[0] && (
              <button
                type="button"
                className="tv2-tab-hint"
                onClick={() => {
                  setDraft(peopleSuggestions[0]);
                  inputRef.current?.focus();
                }}
              >
                Tab
              </button>
            )}
          </div>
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
    </div>
  );
}
