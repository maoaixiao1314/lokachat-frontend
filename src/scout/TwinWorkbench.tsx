import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LangSwitch, tr } from "../i18n";
import {
  twinClient,
  type ChatSessionSummary,
  type ThreadMessage,
} from "../api/twin";
import { createAgentApi, type AgentInlineAction } from "../twin/agentApi";
import {
  createScoutApi,
  type OpenOAuthGrant,
  type ScoutBrowserSession,
  type ScoutEvidenceMatch,
  type ScoutPlaybook,
  type ScoutRoom,
  type ScoutSearchResponse,
  type ScoutSourcesResponse,
  type TwinV2Bet,
  type TwinV2IntentCard,
  type TwinV2Intervention,
  type TwinV2Profile,
  type TwinV2Similarity,
} from "./scoutApi";
import TwinGrowthModal from "./TwinGrowthModal";
import ScoutBrowserDrawer from "./ScoutBrowserDrawer";
import { LokaBrandMark } from "../tv/Icons";
import "./scout.css";
import "./workbench.css";

const LOKAWORLD_URL =
  (import.meta.env.VITE_LOKAWORLD_EMBED_URL as string | undefined)?.trim() ||
  "https://world.loka.global/#studio";

const NAME_PRESETS = ["Aurelia", "Nora", "Atlas", "Lin"];
const ROLES = [
  { id: "Founder", zh: "创始人", en: "Founder" },
  { id: "Investor", zh: "投资者", en: "Investor" },
  { id: "Operator", zh: "操盘手", en: "Operator" },
  { id: "Researcher", zh: "研究员", en: "Researcher" },
];
const BIASES = [
  { id: "evidence", zh: "先校对证据", en: "Evidence-first" },
  { id: "demand", zh: "优先能聊上", en: "Fast signal" },
  { id: "owner", zh: "一线负责人", en: "Hands-on owner" },
  { id: "balanced", zh: "均衡", en: "Balanced" },
];
const TONES = [
  { id: "Brief", zh: "简洁", en: "Brief" },
  { id: "Warm", zh: "温暖", en: "Warm" },
  { id: "Direct", zh: "直接", en: "Direct" },
];
const QUICK_EXAMPLES = [
  {
    zh: "找投过 AI Infra / DePIN 的种子轮投资人，要求有真实领投记录",
    en: "Seed investors who led AI Infra or DePIN rounds with public portfolio proof",
  },
  {
    zh: "谁做过订阅制扣款失败挽回工具？需要创始人本人背景",
    en: "Founders who built failed-subscription payment recovery tools firsthand",
  },
  {
    zh: "寻找做过现金流交易市场或企业级双边撮合的操盘手",
    en: "Operators who built B2B recurring-revenue exchanges or institutional marketplaces",
  },
];

const DEFAULT_PROFILE: TwinV2Profile = {
  owner_id: "",
  twin_name: "",
  role: "Founder",
  bias: "evidence",
  tone: "Brief",
  goal: "",
  exclusions: "",
  onboarded: true,
  manual_links: {},
  feedback_prefs: {},
  excluded_ids: [],
  updated_at: "",
};

const DEFAULT_SIM: TwinV2Similarity = {
  similarity_pct: 36,
  connected_count: 0,
  training_steps_done: 1,
  training_steps_total: 5,
  traces_monitored: 0,
  breakdown: {},
};

type WorkbenchChatMessage = ThreadMessage & { inlineActions?: AgentInlineAction[] };

type WorkspaceMode = "chat" | "people" | "lokaworld" | "cashflow" | "messages";

export default function TwinWorkbench({
  getToken,
  onLogout,
}: {
  getToken?: () => Promise<string | null>;
  onLogout?: () => void;
}) {
  const api = useMemo(() => createScoutApi(getToken), [getToken]);
  const tClient = useMemo(
    () => twinClient({ getToken: getToken || (async () => null) }),
    [getToken],
  );

  const [loading, setLoading] = useState(true);
  const [twinId, setTwinId] = useState("");
  const [profile, setProfile] = useState<TwinV2Profile>(DEFAULT_PROFILE);
  const [similarity, setSimilarity] = useState<TwinV2Similarity>(DEFAULT_SIM);
  const [intentCard, setIntentCard] = useState<TwinV2IntentCard | null>(null);
  const [interventions, setInterventions] = useState<TwinV2Intervention[]>([]);
  const [bets, setBets] = useState<TwinV2Bet[]>([]);
  const [sources, setSources] = useState<ScoutSourcesResponse | null>(null);
  const [oauthGrants, setOauthGrants] = useState<OpenOAuthGrant[]>([]);
  const [rooms, setRooms] = useState<ScoutRoom[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Real Twin Chat state (preserves all existing sessions & messages!)
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("main");
  const [chatMessages, setChatMessages] = useState<WorkbenchChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatStepHint, setChatStepHint] = useState("");

  // Muse-style single continuous chat is the default home; Channel is one click away in the top bar
  const [mode, setMode] = useState<WorkspaceMode>("chat");
  const [namedJustNow, setNamedJustNow] = useState(false);
  const [twinModalOpen, setTwinModalOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [obStep, setObStep] = useState(1);
  const [obName, setObName] = useState("");
  const [obRole, setObRole] = useState("Founder");
  const [obBias, setObBias] = useState("evidence");
  const [obTone, setObTone] = useState("Brief");
  const [obGoal, setObGoal] = useState("");
  const [obExclusions, setObExclusions] = useState("");

  // Find People Agent state
  const [query, setQuery] = useState("");
  const [activeBias, setActiveBias] = useState("evidence");
  const [pickedIvIds, setPickedIvIds] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchResult, setSearchResult] = useState<ScoutSearchResponse | null>(null);
  const [showGatedOut, setShowGatedOut] = useState(false);
  const [expandedChecks, setExpandedChecks] = useState<Record<string, boolean>>({});
  const [feedbackMap, setFeedbackMap] = useState<Record<string, "useful" | "not_useful">>({});
  const [draftOpenId, setDraftOpenId] = useState<string | null>(null);
  const [draftTexts, setDraftTexts] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [lockedToast, setLockedToast] = useState("");
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [roomReply, setRoomReply] = useState("");
  const [copiedRoomId, setCopiedRoomId] = useState("");

  // Cloud Browser Drawer
  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserSession, setBrowserSession] = useState<ScoutBrowserSession | null>(null);
  const [browserBusy, setBrowserBusy] = useState(false);
  const [browserErr, setBrowserErr] = useState("");

  // LokaWorld iframe reload key
  const [lwKey, setLwKey] = useState(0);

  // Find People inline intent editing
  const [editingIntent, setEditingIntent] = useState(false);
  const [intentGoalDraft, setIntentGoalDraft] = useState("");
  const [intentAvoidDraft, setIntentAvoidDraft] = useState("");

  const searchAbort = useRef<AbortController | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  const loadChatSession = useCallback(
    async (tid: string, sid: string) => {
      if (!tid) return;
      try {
        const thread = await tClient.messages(tid, undefined, sid);
        setChatMessages(thread.messages || []);
      } catch {
        // ignore if empty
      }
    },
    [tClient],
  );

  const seedOnboarding = useCallback((p: TwinV2Profile) => {
    setObName(p.twin_name || "");
    setObRole(p.role || "Founder");
    setObBias(p.bias || "evidence");
    setObTone(p.tone || "Brief");
    setObGoal(p.goal || "");
    setObExclusions(p.exclusions || "");
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [v2, src, grants, rm] = await Promise.all([
        api.getV2State(),
        api.getSources().catch(() => null),
        api.listOAuthGrants().catch(() => []),
        api.listRooms().catch(() => ({ rooms: [], unread: 0 })),
      ]);
      setTwinId(v2.twin_id);
      setProfile(v2.profile);
      setSimilarity(v2.similarity);
      setIntentCard(v2.intent_card);
      setInterventions(v2.interventions || []);
      setBets(v2.bets || []);
      setActiveBias(v2.profile.bias || "evidence");
      seedOnboarding(v2.profile);
      // Muse-style zero-friction entry: never block users with a 3-step onboarding modal;
      // the Twin greets and asks for its name conversationally right inside the single chat window.
      if (src) setSources(src);
      setOauthGrants(grants);
      setRooms(rm.rooms);
      setUnreadCount(rm.unread);

      if (v2.twin_id) {
        const [sessRes, msgRes] = await Promise.all([
          tClient.sessions(v2.twin_id).catch(() => ({ sessions: [] })),
          tClient.messages(v2.twin_id, undefined, "main").catch(() => null),
        ]);
        setSessions(sessRes.sessions || []);
        if (msgRes?.messages) {
          setChatMessages(msgRes.messages);
        }
      }
    } catch {
      // keep safe defaults
    } finally {
      setLoading(false);
    }
  }, [api, tClient, seedOnboarding]);

  useEffect(() => {
    void loadAll();
    // Show confirmation toast when returning from 1-click OAuth (?connected=mail etc.)
    const sp = new URLSearchParams(window.location.search);
    const connected = sp.get("connected");
    if (connected) {
      showToast(tr(`已成功连接 ${connected} ✓`, `Connected ${connected} ✓`));
      sp.delete("connected");
      const nextUrl = `${window.location.pathname}${sp.toString() ? `?${sp.toString()}` : ""}${window.location.hash}`;
      window.history.replaceState({}, "", nextUrl);
    }
  }, [loadAll]);

  useEffect(() => {
    if (mode === "chat") {
      chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages.length, mode]);

  const showToast = (msg: string) => {
    setLockedToast(msg);
    setTimeout(() => setLockedToast(""), 3200);
  };

  const handleSaveProfile = async (patch: Partial<TwinV2Profile>) => {
    const v2 = await api.updateV2Profile(patch);
    setTwinId(v2.twin_id);
    setProfile(v2.profile);
    setSimilarity(v2.similarity);
    setIntentCard(v2.intent_card);
    setInterventions(v2.interventions || []);
    setBets(v2.bets || []);
    setActiveBias(v2.profile.bias || "evidence");
    showToast(tr("分身配置已更新并同步至 15D 识海", "Twin profile saved & synced to 15D Memory Sea"));
  };

  const finishOnboarding = async () => {
    const name = obName.trim();
    await handleSaveProfile({
      // Left blank, the stored name stays as it is.
      ...(name ? { twin_name: name } : {}),
      role: obRole,
      bias: obBias,
      tone: obTone,
      goal: obGoal.trim(),
      exclusions: obExclusions.trim(),
      onboarded: true,
    });
    setOnboardingOpen(false);
    setObStep(1);
  };

  const sendTwinChat = async (overrideText?: string) => {
    const text = (overrideText ?? chatInput).trim();
    if (!text || !twinId || chatBusy) return;
    // If Twin is still unnamed and user enters a short name reply, save it automatically like Muse
    if (!profile.twin_name && text.length <= 16 && !/[？?。!！\n]/.test(text)) {
      void pickMuseName(text);
    }
    setChatInput("");
    setMode("chat");
    const optimisticUser: ThreadMessage = { kind: "said_by_user", at: new Date().toISOString(), text };
    setChatMessages((prev) => [...prev, optimisticUser]);
    setChatBusy(true);
    setChatStepHint("");
    try {
      const agentApi = createAgentApi(twinId, getToken);
      let finalAnswer = "";
      let finalActions: AgentInlineAction[] | undefined;
      await agentApi.runAgentStream(
        text,
        {
          onStep: (step) => {
            if (step?.title) setChatStepHint(step.title);
          },
          onWorkspace: (payload) => {
            if (payload?.mode === "browser" && payload?.session) {
              setBrowserSession({
                session_id: payload.session.session_id,
                twin_id: payload.session.twin_id,
                provider: payload.session.provider,
                status: payload.session.status,
                current_url: payload.session.current_url,
                live_view_url: payload.session.live_view_url,
                needs_takeover_reason: payload.session.needs_takeover_reason,
                error: payload.session.error,
              });
              setBrowserOpen(true);
            }
          },
          onAnswer: (ans, actions) => {
            finalAnswer = ans;
            finalActions = actions;
          },
        },
        activeSessionId,
      );
      const replyMsg: WorkbenchChatMessage = {
        kind: "replied_by_twin",
        at: new Date().toISOString(),
        text: finalAnswer,
        why_not: null,
        inlineActions: finalActions,
      };
      setChatMessages((prev) => [...prev, replyMsg]);
      tClient.sessions(twinId).then((r) => setSessions(r.sessions || [])).catch(() => {});
    } catch {
      try {
        // /tell takes no session id and writes to the main chat, so it can only stand in there.
        if (activeSessionId !== "main") throw new Error("stream unavailable");
        const res = await tClient.tell(twinId, text);
        setChatMessages((prev) => [
          ...prev,
          { kind: "replied_by_twin", at: new Date().toISOString(), text: res.reply, bubbles: res.bubbles, why_not: null },
        ]);
      } catch (e2) {
        setChatMessages((prev) => [
          ...prev,
          {
            kind: "replied_by_twin",
            at: new Date().toISOString(),
            text: tr("发送失败，请稍后重试。", "Failed to reply, please retry.") + ` (${String((e2 as Error)?.message || e2)})`,
            why_not: null,
          },
        ]);
      }
    } finally {
      setChatBusy(false);
      setChatStepHint("");
    }
  };

  const runSearch = async (overrideQuery?: string, overrideBias?: string) => {
    const q = (overrideQuery ?? query).trim() || intentCard?.want || profile.goal;
    if (!q) return;
    if (overrideQuery !== undefined) setQuery(overrideQuery);
    const useBias = overrideBias || activeBias;
    if (overrideBias) setActiveBias(overrideBias);

    searchAbort.current?.abort();
    const ctrl = new AbortController();
    searchAbort.current = ctrl;

    setSearching(true);
    setSearchError("");
    setMode("people");
    try {
      const [res, intentRes] = await Promise.all([
        api.search(q, ctrl.signal, useBias),
        api.getV2Intent(q).catch(() => null),
      ]);
      if (ctrl.signal.aborted) return;
      setSearchResult(res);
      if (intentRes) {
        setIntentCard(intentRes.intent_card);
        setInterventions(intentRes.interventions || []);
      }
    } catch (e) {
      if (!ctrl.signal.aborted) {
        setSearchError(tr("检索暂时失败，请稍后重试。", "Search failed, please try again.") + ` (${String((e as Error)?.message || e)})`);
      }
    } finally {
      if (!ctrl.signal.aborted) setSearching(false);
    }
  };

  const applyIntervention = (iv: TwinV2Intervention) => {
    setPickedIvIds((prev) => (prev.includes(iv.id) ? prev : [...prev, iv.id]));
    const baseQ = query.trim() || intentCard?.want || profile.goal || "AI infra seed investor";
    const nextQ = iv.query_append && !baseQ.toLowerCase().includes(iv.query_append.toLowerCase())
      ? `${baseQ} ${iv.query_append}`
      : baseQ;
    void runSearch(nextQ, iv.bias_override || activeBias);
  };

  const handleFeedback = async (c: ScoutEvidenceMatch, verdict: "useful" | "not_useful") => {
    setFeedbackMap((prev) => ({ ...prev, [c.id]: verdict }));
    await api.sendV2Feedback({
      candidate_id: c.id,
      verdict,
      tags: [c.topic_tag, c.role, c.company].filter(Boolean),
      exclude: false,
    }).catch(() => {});
    showToast(
      verdict === "useful"
        ? tr("已记住：提高此类人选权重", "Saved: boosting similar matches")
        : tr("已记住：降低此类人选权重", "Saved: down-ranking similar matches"),
    );
  };

  const saveInlineIntent = async () => {
    await handleSaveProfile({
      goal: intentGoalDraft.trim(),
      exclusions: intentAvoidDraft.trim(),
    });
    setEditingIntent(false);
  };

  const openDraftFor = (c: ScoutEvidenceMatch, opener?: string) => {
    setDraftOpenId(c.id);
    setDraftTexts((prev) => ({ ...prev, [c.id]: opener || prev[c.id] || c.ask_first }));
  };

  const sendInviteRoom = async (c: ScoutEvidenceMatch) => {
    const body = (draftTexts[c.id] || c.ask_first || "").trim();
    if (!body) return;
    setSendingId(c.id);
    try {
      const room = await api.createOrSendRoom(
        {
          id: c.id,
          name: c.name,
          role: c.role,
          company: c.company,
          email: c.email,
          linkedin: c.linkedin,
          source: c.source_url,
        },
        body,
        profile.twin_name || "You",
      );
      setRooms((prev) => [room, ...prev.filter((r) => r.room_id !== room.room_id)]);
      setActiveRoomId(room.room_id);
      setDraftOpenId(null);
      setMode("messages");
      showToast(tr("已生成站内双向接待房与一次性邀请链接", "Receptionist room & invite link created"));
    } finally {
      setSendingId(null);
    }
  };

  const copyInviteLink = async (room: ScoutRoom) => {
    const frag = room.invite_fragment || (room.guest_token ? `#join=${room.room_id}.${room.guest_token}` : "");
    if (!frag) return;
    const url = `${window.location.origin}/twin${frag}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedRoomId(room.room_id);
    setTimeout(() => setCopiedRoomId(""), 2200);
  };

  const sendRoomFollowup = async (room: ScoutRoom) => {
    const text = roomReply.trim();
    if (!text) return;
    const updated = await api.sendOwnerMessage(room.room_id, text, profile.twin_name || "You");
    setRooms((prev) => prev.map((r) => (r.room_id === updated.room_id ? updated : r)));
    setRoomReply("");
  };

  const handleConnectOAuth = async (scope: string) => {
    const res = await api.connectSource(scope);
    if (res.url) {
      window.location.href = res.url;
    } else {
      showToast(res.error || tr("该数据源尚未在服务器配置 OAuth", "OAuth not configured on server for this source"));
    }
  };

  const handleRevokeGrant = async (grantId: string) => {
    await api.revokeOAuthGrant(grantId);
    setOauthGrants((prev) => prev.filter((g) => g.grant_id !== grantId));
    showToast(tr("已撤销外部应用授权", "External app access revoked"));
  };

  const openCloudBrowser = async (url: string) => {
    if (!twinId) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    setBrowserOpen(true);
    setBrowserBusy(true);
    setBrowserErr("");
    try {
      const sess = await api.startBrowser(twinId, url);
      setBrowserSession(sess);
    } catch (e) {
      setBrowserErr(String((e as Error)?.message || e));
    } finally {
      setBrowserBusy(false);
    }
  };

  const navigateCloudBrowser = async (url: string) => {
    if (!twinId) return;
    setBrowserBusy(true);
    setBrowserErr("");
    try {
      const sess = await api.browserAction(twinId, "navigate", url);
      setBrowserSession(sess);
    } catch (e) {
      setBrowserErr(String((e as Error)?.message || e));
    } finally {
      setBrowserBusy(false);
    }
  };

  const toggleCloudTakeover = async () => {
    if (!twinId || !browserSession) return;
    setBrowserBusy(true);
    try {
      const act = browserSession.status === "human_takeover" ? "takeover_resume" : "takeover_start";
      const sess = await api.browserAction(twinId, act);
      setBrowserSession(sess);
    } finally {
      setBrowserBusy(false);
    }
  };

  const closeCloudBrowser = () => {
    setBrowserOpen(false);
    if (twinId) void api.closeBrowser(twinId);
    setBrowserSession(null);
  };

  const activeRoom = rooms.find((r) => r.room_id === activeRoomId) || rooms[0] || null;
  const twinName = profile.twin_name || tr("我的分身", "My Twin");

  const renderComposerTopRow = () => (
    <div className="wb-composer-toprow">
      <div className="wb-composer-pills">
        <button
          type="button"
          className={`wb-agent-pill ${mode === "people" ? "is-active" : ""}`}
          onClick={() => setMode(mode === "people" ? "chat" : "people")}
        >
          <span className="wb-dot" style={{ width: 6, height: 6, boxShadow: "none" }} />
          {tr("Find People", "Find People")}
        </button>
        <button
          type="button"
          className={`wb-agent-pill ${mode === "cashflow" ? "is-active" : ""}`}
          onClick={() => setMode("cashflow")}
        >
          Cashflow Exchange <span className="wb-agent-tag">{tr("即将开放", "Next")}</span>
        </button>
        <button
          type="button"
          className={`wb-agent-pill ${mode === "lokaworld" ? "is-active" : ""}`}
          onClick={() => setMode("lokaworld")}
        >
          LokaWorld
        </button>
      </div>
    </div>
  );

  const pickMuseName = async (chosen: string) => {
    const clean = chosen.trim();
    if (!clean) return;
    await handleSaveProfile({ twin_name: clean, onboarded: true });
    setNamedJustNow(true);
  };

  const showSidebar = false;

  return (
    <div className="wb-shell">
      {/* ── Ultra-clean Global Top Bar: Pure 1:1 Twin (no Channel / Studio clutter) ── */}
      {!loading && !onboardingOpen && (
        <header className="wb-global-bar">
          <div className="wb-global-left">
            <button
              type="button"
              className="wb-brand-link"
              onClick={() => setMode("chat")}
            >
              <LokaBrandMark size={22} />
              <span>LokaChat</span>
            </button>
          </div>

          <div className="wb-global-right">
            <button
              type="button"
              className="wb-nora-pill"
              onClick={() => setTwinModalOpen(true)}
              title={tr("打开 1:1 分身成长与 15D 识海", "Open 1:1 Twin Growth & 15D Memory Sea")}
            >
              <span className="wb-dot" />
              <span>{twinName}</span>
              <span className="wb-sim-chip" translate="no">{similarity.similarity_pct}%</span>
            </button>
            <LangSwitch />
            {onLogout && (
              <button type="button" className="wb-btn-sm" onClick={onLogout}>
                {tr("退出", "Sign out")}
              </button>
            )}
          </div>
        </header>
      )}

      <div className="wb-layout wb-layout-under-bar">
        {/* ── Left Sidebar ONLY shown in "My Twin" chat mode (never clutters Channel or LokaWorld!) ── */}
        {showSidebar && (
          <aside className="wb-sidebar wb-sidebar-slim">
            <div className="wb-sidebar-head">
              <span style={{ fontSize: 12.5, fontWeight: 700, color: "#52677b" }}>
                {tr("历史对话", "Conversations")}
              </span>
              <button
                type="button"
                className="wb-btn-sm is-primary"
                onClick={() => {
                  const newSid = `s_${Date.now().toString(36)}`;
                  setMode("chat");
                  setActiveSessionId(newSid);
                  setChatMessages([]);
                }}
              >
                + {tr("新对话", "New")}
              </button>
            </div>

            <div className="wb-sidebar-scroll">
              <div>
                {sessions.length === 0 ? (
                  <button
                    type="button"
                    className="wb-rail-btn is-active"
                    onClick={() => setMode("chat")}
                  >
                    <span className="wb-rail-btn-label">💬 {tr("分身主对话", "Main chat")}</span>
                  </button>
                ) : (
                  sessions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`wb-rail-btn ${activeSessionId === s.id ? "is-active" : ""}`}
                      onClick={() => {
                        setMode("chat");
                        setActiveSessionId(s.id);
                        void loadChatSession(twinId, s.id);
                      }}
                    >
                      <span className="wb-rail-btn-label">💬 {s.title || tr("主对话", "Main chat")}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </aside>
        )}

        {/* ── Right Main Workspace Pane ── */}
        <div className={`wb-workspace wb-workspace-under-bar ${mode === "lokaworld" || mode === "people" ? "is-embed" : ""}`}>
          {lockedToast && (
            <div
              style={{
                position: "fixed",
                bottom: 22,
                right: 22,
                zIndex: 120,
                background: "#18344c",
                color: "#fff",
                padding: "10px 16px",
                borderRadius: 12,
                fontSize: 13,
                fontWeight: 600,
                boxShadow: "0 10px 28px rgba(15, 27, 40, 0.22)",
              }}
            >
              {lockedToast}
            </div>
          )}

          {loading ? (
            <div style={{ margin: "auto", color: "#5c7084", fontSize: 14 }}>
              {tr("正在唤醒你的 1:1 数字分身…", "Waking up your 1:1 Digital Twin…")}
            </div>
          ) : onboardingOpen ? (
            /* ── 3-Step Lightweight Onboarding (Brand-new accounts only, or Replay) ── */
            <main className="wb-main">
              <section className="wb-ob-card">
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
                  <img src="/twin-mascot.webp" alt="Twin" style={{ width: 54, height: 54, borderRadius: 14, background: "#eef4fa", padding: 4 }} />
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#1e875c" }}>
                      {tr(`3 步校准分身 · 第 ${obStep}/3 步`, `3-step Twin setup · Step ${obStep}/3`)}
                    </div>
                    <h2 style={{ margin: "2px 0 0", fontSize: 19 }}>
                      {obStep === 1
                        ? tr("给你的分身起个名字，并选择你的角色", "Name your Twin and choose your role")
                        : obStep === 2
                          ? tr("它帮你筛人时，优先看什么？", "How should your Twin rank candidates?")
                          : tr("一句话说清你当前最重要的目标", "What is your main goal right now?")}
                    </h2>
                  </div>
                </div>

                {obStep === 1 && (
                  <>
                    <input className="wb-input" value={obName} onChange={(e) => setObName(e.target.value)} placeholder={tr("分身名字", "Twin name")} />
                    <div className="wb-chip-row">
                      {NAME_PRESETS.map((n) => (
                        <button key={n} type="button" className={`wb-lens-pill ${obName === n ? "is-active" : ""}`} onClick={() => setObName(n)}>
                          {n}
                        </button>
                      ))}
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: "#52677b" }}>{tr("你的角色", "Your role")}</div>
                    <div className="wb-chip-row">
                      {ROLES.map((r) => (
                        <button key={r.id} type="button" className={`wb-lens-pill ${obRole === r.id ? "is-active" : ""}`} onClick={() => setObRole(r.id)}>
                          {tr(r.zh, r.en)}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {obStep === 2 && (
                  <>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: "#52677b" }}>{tr("判断偏好", "Judgment lens")}</div>
                    <div className="wb-chip-row">
                      {BIASES.map((b) => (
                        <button key={b.id} type="button" className={`wb-lens-pill ${obBias === b.id ? "is-active" : ""}`} onClick={() => setObBias(b.id)}>
                          {tr(b.zh, b.en)}
                        </button>
                      ))}
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: "#52677b" }}>{tr("对外沟通语气", "Outreach tone")}</div>
                    <div className="wb-chip-row">
                      {TONES.map((t) => (
                        <button key={t.id} type="button" className={`wb-lens-pill ${obTone === t.id ? "is-active" : ""}`} onClick={() => setObTone(t.id)}>
                          {tr(t.zh, t.en)}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {obStep === 3 && (
                  <div style={{ display: "grid", gap: 10, marginBottom: 14 }}>
                    <textarea
                      className="wb-input"
                      rows={3}
                      value={obGoal}
                      onChange={(e) => setObGoal(e.target.value)}
                      placeholder={tr("例如：正在推进 AI Infra 种子轮募资，找投过算力/基础设施的机构合伙人", "e.g. Raising seed round for AI infra, looking for hands-on lead investors")}
                    />
                    <input
                      className="wb-input"
                      value={obExclusions}
                      onChange={(e) => setObExclusions(e.target.value)}
                      placeholder={tr("硬排除项（可选，逗号分隔，如：中介, 挂名顾问）", "Hard exclusions (optional, e.g. broker, agency)")}
                    />
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14 }}>
                  <button type="button" className="wb-btn-sm" onClick={() => (obStep > 1 ? setObStep((s) => s - 1) : setOnboardingOpen(false))}>
                    {obStep > 1 ? tr("上一步", "Back") : tr("先跳过", "Skip for now")}
                  </button>
                  {obStep < 3 ? (
                    <button type="button" className="wb-send-btn" onClick={() => setObStep((s) => s + 1)}>
                      {tr("下一步 →", "Next →")}
                    </button>
                  ) : (
                    <button type="button" className="wb-send-btn" onClick={() => void finishOnboarding()}>
                      {tr("进入工作台", "Launch Workbench")}
                    </button>
                  )}
                </div>
              </section>
            </main>
          ) : mode === "lokaworld" ? (
            /* ── Full-bleed LokaWorld Embed (minimal floating strip, no left sidebar) ── */
            <div style={{ display: "flex", flexDirection: "column", height: "100%", width: "100%", background: "#0b111b" }}>
              <div
                className="wb-embed-bar"
                style={{
                  minHeight: 38,
                  padding: "4px 16px",
                  background: "rgba(255,255,255,0.96)",
                  borderBottom: "1px solid #e6edf5",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <button type="button" className="wb-btn-sm" onClick={() => setMode("chat")}>
                    ← {tr("返回我的分身", "Back to My Twin")}
                  </button>
                  <span style={{ fontSize: 13, fontWeight: 700, color: "#142230" }}>LokaWorld</span>
                  {oauthGrants.some((g) => g.client_id === "lokaworld") && (
                    <span className="wb-agent-tag">{tr("分身已授权 ✓", "Twin authorized ✓")}</span>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button type="button" className="wb-btn-sm" onClick={() => setLwKey((k) => k + 1)} title={tr("刷新", "Reload")}>
                    ↻
                  </button>
                  <a href={LOKAWORLD_URL} target="_blank" rel="noopener noreferrer" className="wb-btn-sm" style={{ textDecoration: "none" }}>
                    {tr("独立窗口打开 ↗", "Open ↗")}
                  </a>
                </div>
              </div>
              <iframe
                key={lwKey}
                src={LOKAWORLD_URL}
                title="LokaWorld"
                className="wb-embed-iframe"
                style={{ flex: 1, width: "100%", border: "none", display: "block" }}
                allow="clipboard-read; clipboard-write; microphone"
              />
            </div>
          ) : mode === "chat" ? (
            /* ── Muse-Style Single Continuous Twin Chat with Floating Top-Center Mascot ── */
            <div className="muse-chat-stage">
              {/* Floating Twin Mascot hovering above the chat stream (click opens Muse Profile/Memory Sheet) */}
              <div className="muse-float-dock">
                <button
                  type="button"
                  className="muse-float-avatar-btn"
                  onClick={() => setTwinModalOpen(true)}
                  title={tr("查看分身人设、15D 识海与云端浏览器", "Open Twin Persona, 15D Memory Sea & Browser")}
                >
                  <img src="/twin-mascot.webp" alt={twinName} />
                  <span className="muse-float-name-pill">{twinName}</span>
                </button>
              </div>

              <div className="wb-chat-wrap muse-chat-wrap">
                <div className="wb-chat-stream muse-chat-stream">
                  {/* Proactive Muse-style Twin greeting & inline naming when chat is fresh or unnamed */}
                  {(chatMessages.length === 0 || !profile.twin_name || namedJustNow) && (
                    <div className="muse-proactive-stack">
                      <div className="wb-msg-row is-twin">
                        <div className="wb-msg-bubble muse-bubble">
                          {tr(
                            "你好，我是你的 1:1 数字分身。你想怎么称呼我？随时都可以改。",
                            "Hi, I’m your 1:1 Digital Twin. What would you like to call me? You can change it anytime.",
                          )}
                        </div>
                        {!profile.twin_name && (
                          <div className="muse-name-chips">
                            {NAME_PRESETS.map((n) => (
                              <button
                                key={n}
                                type="button"
                                className="muse-name-chip"
                                onClick={() => void pickMuseName(n)}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {(Boolean(profile.twin_name) || namedJustNow) && (
                        <>
                          <div className="wb-msg-row is-twin">
                            <div className="wb-msg-bubble muse-bubble">
                              {tr(`${twinName} 就这么定了，我很喜欢。`, `${twinName} it is — I like it.`)}
                            </div>
                          </div>
                          <div className="wb-msg-row is-twin">
                            <div className="wb-msg-bubble muse-bubble">
                              <div style={{ fontWeight: 600, marginBottom: 6 }}>
                                {tr("关于我，有几点你可以了解：", "A few things to know about me:")}
                              </div>
                              <div>
                                {tr(
                                  "• 我有持续成长的 15D 识海，会把你的目标、偏好与重要经历记下来。\n• 经你批准，我可以连接你的邮箱和日历、帮你找人核验，并用云端浏览器替你处理事务。",
                                  "• I keep a living 15D Memory Sea of your goals, preferences, and key context.\n• With your approval, I can connect your email & calendar, scout people, and run tasks in my cloud browser.",
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Optional Inline App-Connect Card right in chat (exact Muse pattern) */}
                          <div className="muse-inline-apps">
                            <div className="muse-inline-apps-title">
                              {tr("关联你的应用（可选）", "Connect your apps (optional)")}
                            </div>
                            <button
                              type="button"
                              className="muse-inline-app-row"
                              onClick={() => void handleConnectOAuth("mail")}
                            >
                              <span className="muse-app-badge is-mail">M</span>
                              <span className="muse-app-meta">
                                <strong>Gmail</strong>
                                <small>{tr("管理收件箱，识别真实往来联系人", "Read inbox & real contacts")}</small>
                              </span>
                              <span className="muse-app-arrow">›</span>
                            </button>
                            <button
                              type="button"
                              className="muse-inline-app-row"
                              onClick={() => void handleConnectOAuth("calendar")}
                            >
                              <span className="muse-app-badge is-cal">31</span>
                              <span className="muse-app-meta">
                                <strong>{tr("Google 日历", "Google Calendar")}</strong>
                                <small>{tr("同步日程安排与会面对象", "Sync schedule & meetings")}</small>
                              </span>
                              <span className="muse-app-arrow">›</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {chatMessages.map((m, idx) => {
                    const isUser = m.kind === "said_by_user";
                    const body = m.text || "";
                    const actions = !isUser && Array.isArray(m.inlineActions) ? m.inlineActions : [];
                    return (
                      <div key={`${m.at}-${idx}`} className={`wb-msg-row ${isUser ? "is-user" : "is-twin"}`}>
                        <div className="wb-msg-bubble muse-bubble">{body}</div>
                        {actions.length > 0 && (
                          <div className="muse-name-chips" style={{ marginTop: 8 }}>
                            {actions.map((act, aIdx) => {
                              const label = tr(
                                act.labelZh || act.label || (act.type === "link" ? "前往打开 ↗" : "立即授权"),
                                act.labelEn || act.label || (act.type === "link" ? "Open link ↗" : "Continue"),
                              );
                              return (
                                <button
                                  key={`${act.type}-${aIdx}`}
                                  type="button"
                                  className="muse-name-chip"
                                  style={
                                    act.type === "link" || act.type === "oauth"
                                      ? { background: "#111318", borderColor: "#111318", color: "#ffffff" }
                                      : undefined
                                  }
                                  onClick={() => {
                                    if (act.type === "link" && act.url?.startsWith("https://")) {
                                      window.open(act.url, "_blank", "noopener");
                                    } else if (act.type === "oauth" && act.scope) {
                                      void handleConnectOAuth(act.scope);
                                    } else if (act.type === "browser") {
                                      void openCloudBrowser(act.url || "https://x.com/home");
                                    }
                                  }}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <span className="wb-msg-meta">
                          {isUser ? tr("我", "You") : twinName} · {m.at ? new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                        </span>
                      </div>
                    );
                  })}
                  {chatBusy && (
                    <div className="wb-msg-row is-twin">
                      <div className="wb-msg-bubble muse-bubble" style={{ color: "#60758a" }}>
                        {chatStepHint || `${twinName} ${tr("正在思考…", "is thinking…")}`}
                      </div>
                    </div>
                  )}
                  <div ref={chatBottomRef} />
                </div>
              </div>

              <div className="wb-chat-composer-dock muse-composer-dock">
                <div className="muse-composer-inner">
                  {renderComposerTopRow()}
                  <div className="wb-composer muse-composer">
                    <textarea
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          void sendTwinChat();
                        }
                      }}
                      placeholder={
                        !profile.twin_name
                          ? tr("输入你想给我起的名字，或直接开始聊…", "Type a name for me, or just start chatting…")
                          : tr(`给 ${twinName} 发消息…`, `Message ${twinName}…`)
                      }
                    />
                    <div className="wb-composer-footer" style={{ justifyContent: "flex-end" }}>
                      <button type="button" className="wb-send-btn" disabled={chatBusy || !chatInput.trim()} onClick={() => void sendTwinChat()}>
                        {chatBusy ? tr("思考中…", "Sending…") : tr("发送 →", "Send →")}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : mode === "messages" ? (
            /* ── Two-Way Receptionist Invitation Messages ── */
            <main className="wb-main">
              <section className="wb-section" style={{ marginTop: 0 }}>
                <div className="wb-card">
                  <div className="wb-card-head">
                    <span className="wb-card-title">📨 {tr("接待分身 · 站内双向私信", "Receptionist · Two-Way Invite Rooms")}</span>
                    <span style={{ fontSize: 12, color: "#556a7e" }}>
                      {tr("复制一次性邀请链接发给对方，对方免注册即可直接回复", "Share the one-time invite link — recipients reply with zero sign-up")}
                    </span>
                  </div>
                  {rooms.length === 0 ? (
                    <p style={{ color: "#5c7084", fontSize: 13.5 }}>
                      {tr("暂无站内会话。在「找人 Agent」结果中点击「起草与邀请」即可生成专属接待链接。", "No rooms yet. Click 'Draft & Invite' on any match in Find People.")}
                    </p>
                  ) : (
                    <div style={{ display: "grid", gridTemplateColumns: "220px 1fr", gap: 14 }}>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        {rooms.map((rm) => (
                          <button
                            key={rm.room_id}
                            type="button"
                            onClick={() => setActiveRoomId(rm.room_id)}
                            style={{
                              textAlign: "left",
                              padding: "10px 12px",
                              borderRadius: 12,
                              border: activeRoom?.room_id === rm.room_id ? "1px solid #18344c" : "1px solid #e4ebf3",
                              background: activeRoom?.room_id === rm.room_id ? "#eef5fb" : "#fff",
                              cursor: "pointer",
                            }}
                          >
                            <strong style={{ fontSize: 13, display: "block" }}>{rm.contact_name}</strong>
                            <small style={{ fontSize: 11.5, color: "#5c7084" }}>
                              {rm.status === "active" ? tr("对方已加入", "Joined") : tr("等待加入", "Waiting")}
                            </small>
                          </button>
                        ))}
                      </div>
                      {activeRoom && (
                        <div style={{ border: "1px solid #e4ebf3", borderRadius: 14, padding: 14, background: "#fcfdff" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
                            <div>
                              <strong>{activeRoom.contact_name}</strong>{" "}
                              <span style={{ fontSize: 12, color: "#5c7084" }}>{activeRoom.contact_role} · {activeRoom.contact_company}</span>
                            </div>
                            <button type="button" className="wb-btn-sm is-primary" onClick={() => void copyInviteLink(activeRoom)}>
                              {copiedRoomId === activeRoom.room_id ? tr("已复制邀请链接 ✓", "Invite link copied ✓") : tr("复制免注册邀请链接", "Copy guest invite link")}
                            </button>
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 280, overflowY: "auto", marginBottom: 10 }}>
                            {(activeRoom.messages || []).map((m) => (
                              <div
                                key={m.msg_id}
                                style={{
                                  alignSelf: m.sender === "owner" ? "flex-end" : "flex-start",
                                  maxWidth: "82%",
                                  padding: "8px 12px",
                                  borderRadius: 12,
                                  background: m.sender === "owner" ? "#18344c" : "#eef3f8",
                                  color: m.sender === "owner" ? "#fff" : "#142230",
                                  fontSize: 13,
                                  lineHeight: 1.45,
                                }}
                              >
                                <div style={{ fontSize: 10.5, opacity: 0.72, marginBottom: 2 }}>{m.sender_name}</div>
                                {m.body}
                              </div>
                            ))}
                          </div>
                          <div style={{ display: "flex", gap: 8 }}>
                            <input
                              className="wb-input"
                              value={roomReply}
                              onChange={(e) => setRoomReply(e.target.value)}
                              onKeyDown={(e) => e.key === "Enter" && void sendRoomFollowup(activeRoom)}
                              placeholder={tr("继续补充消息…", "Write a follow-up…")}
                            />
                            <button type="button" className="wb-send-btn" onClick={() => void sendRoomFollowup(activeRoom)}>
                              {tr("发送", "Send")}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>
            </main>
          ) : mode === "cashflow" ? (
            /* ── Cashflow Exchange Preview ── */
            <main className="wb-main">
              <section className="wb-section">
                <div className="wb-card" style={{ textAlign: "center", padding: "36px 24px" }}>
                  <span className="wb-agent-tag">{tr("即将开放 · Demo 预览", "Coming next · Preview")}</span>
                  <h3 style={{ margin: "12px 0 8px", fontSize: 20 }}>Cashflow Exchange</h3>
                  <p style={{ margin: "0 auto 16px", maxWidth: 520, fontSize: 13.5, color: "#52677b", lineHeight: 1.6 }}>
                    {tr(
                      "复用你的 1:1 分身相似度档案与同一套 10 题证据核验引擎，承销经常性收入现金流、对比机构买方报价并核验队列条款，零重复配置。",
                      "Underwrite recurring-revenue cash flows, compare institutional buyer bids, and verify cohort terms using the same 10-question proof engine.",
                    )}
                  </p>
                  <button type="button" className="wb-btn-sm is-primary" onClick={() => setMode("people")}>
                    ← {tr("切换到找人 Agent", "Go to Find People")}
                  </button>
                </div>
              </section>
            </main>
          ) : (
            /* ── Nested Find People Agent Workspace (Same embedded app frame & bar as LokaWorld) ── */
            <div style={{ display: "flex", flexDirection: "column", height: "100%", width: "100%" }}>
              <div className="wb-embed-bar">
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="wb-dot" />
                  <strong>Find People</strong>
                  <span style={{ color: "#60758a", fontSize: 12 }}>
                    {tr(`已关联分身 ${twinName}`, `Powered by ${twinName}`)}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {searchResult && (
                    <button type="button" className="wb-btn-sm" onClick={() => setSearchResult(null)}>
                      ↺ {tr("返回找人方向", "Search Direction")}
                    </button>
                  )}
                  <button type="button" className="wb-btn-sm" onClick={() => setMode("messages")}>
                    📨 {tr("接待消息", "Messages")} {rooms.length > 0 ? `(${rooms.length})` : ""}
                  </button>
                  <button type="button" className="wb-btn-sm" onClick={() => setMode("chat")}>
                    ← {tr("回对话", "Back")}
                  </button>
                </div>
              </div>
              <div style={{ flex: 1, overflowY: "auto" }}>
                <main className="wb-main" style={{ paddingTop: 18 }}>
                  <section className={`wb-hero-wrap ${searchResult ? "is-compact" : ""}`} style={{ marginTop: 4 }}>
                    <div style={{ width: "100%" }}>
                      {renderComposerTopRow()}
                    </div>

                    <div className="wb-composer">
                      <textarea
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void runSearch();
                          }
                        }}
                        placeholder={tr(
                          `告诉 ${twinName} 你想解决什么问题、想找什么样的人（或直接点下方找人方向或微调条件开始）…`,
                          `Tell ${twinName} the problem or who you need to reach — or start from the Search Direction below…`,
                        )}
                      />
                      <div className="wb-composer-footer">
                        <div className="wb-lens-row">
                          {BIASES.map((b) => (
                            <button key={b.id} type="button" className={`wb-lens-pill ${activeBias === b.id ? "is-active" : ""}`} onClick={() => setActiveBias(b.id)}>
                              {tr(b.zh, b.en)}
                            </button>
                          ))}
                        </div>
                        <button type="button" className="wb-send-btn" disabled={searching} onClick={() => void runSearch()}>
                          {searching ? tr("正在核验检索…", "Searching & verifying…") : tr("开始找人 →", "Find People →")}
                        </button>
                      </div>
                    </div>
                  </section>

              {searchError && (
                <div className="wb-section">
                  <div className="wb-card" style={{ borderColor: "#f3c4c4", background: "#fff5f5", color: "#9b2c2c", fontSize: 13 }}>
                    {searchError}
                  </div>
                </div>
              )}

              {!searchResult && (
                <section className="wb-section" style={{ marginTop: 14 }}>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                    {QUICK_EXAMPLES.map((ex, i) => (
                      <button key={i} type="button" className="wb-btn-sm" onClick={() => void runSearch(tr(ex.zh, ex.en))}>
                        {tr(ex.zh, ex.en)} ↗
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {intentCard && !searchResult && (
                <section className="wb-section">
                  <div className="wb-card">
                    <div className="wb-card-head">
                      <span className="wb-card-title">🎯 {tr("当前找人方向（分身自动推断，可直接修改）", "Search Direction (Inferred by Twin · Editable)")}</span>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          className="wb-btn-sm"
                          onClick={() => {
                            if (!editingIntent) {
                              setIntentGoalDraft(profile.goal || "");
                              setIntentAvoidDraft(profile.exclusions || "");
                            }
                            setEditingIntent((v) => !v);
                          }}
                        >
                          {editingIntent ? tr("取消编辑", "Cancel") : tr("修改目标与排除项", "Edit goal & exclusions")}
                        </button>
                        <button type="button" className="wb-btn-sm is-primary" onClick={() => void runSearch(profile.goal || intentCard.want)}>
                          {tr("按此方向试挑 5 位 →", "Find Top 5 Matches →")}
                        </button>
                      </div>
                    </div>

                    {editingIntent ? (
                      <div style={{ display: "grid", gap: 10, marginBottom: 12 }}>
                        <div>
                          <label style={{ fontSize: 12, fontWeight: 700, color: "#52677b", display: "block", marginBottom: 4 }}>
                            {tr("你想找什么样的人（目标）", "Who are you looking for?")}
                          </label>
                          <textarea
                            className="wb-input"
                            rows={2}
                            value={intentGoalDraft}
                            onChange={(e) => setIntentGoalDraft(e.target.value)}
                            placeholder={tr("例如：找投过 AI Infra / Web3 的种子轮投资人，要求有真实领投记录", "e.g. Seed investors who led AI Infra or Web3 rounds")}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: 12, fontWeight: 700, color: "#52677b", display: "block", marginBottom: 4 }}>
                            {tr("不要什么人（硬排除条件，逗号分隔）", "Who to exclude (comma-separated)")}
                          </label>
                          <input
                            className="wb-input"
                            value={intentAvoidDraft}
                            onChange={(e) => setIntentAvoidDraft(e.target.value)}
                            placeholder={tr("例如：中介, 挂名顾问, 外包公司", "e.g. broker, advisor, agency")}
                          />
                        </div>
                        <div>
                          <button type="button" className="wb-btn-sm is-primary" onClick={() => void saveInlineIntent()}>
                            {tr("保存找人方向", "Save direction")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="wb-intent-grid">
                        <div className="wb-intent-cell">
                          <label>{tr("找人目标", "Goal")}</label>
                          <p>{profile.goal || tr("暂未设置，点击右上角「修改目标与排除项」或在上方输入框直接输入", "Not set yet — click Edit above or type directly in the search box")}</p>
                        </div>
                        <div className="wb-intent-cell">
                          <label>{tr("硬排除条件", "Exclusions")}</label>
                          <p>{profile.exclusions || tr("排除中介、无实际作品的挂名顾问", "Cold brokers & title-only advisors without shipped work")}</p>
                        </div>
                      </div>
                    )}
                    {interventions.length > 0 && (
                      <>
                        <div style={{ marginTop: 16, fontSize: 12.5, fontWeight: 700, color: "#4d6276" }}>
                          ⚡ {tr("一键微调条件（点「采纳并试挑」立即重排）", "Quick Search Levers (click to apply & run)")}
                        </div>
                        <div className="wb-iv-list">
                          {interventions.map((iv) => {
                            const picked = pickedIvIds.includes(iv.id);
                            return (
                              <div key={iv.id} className={`wb-iv-card ${picked ? "is-picked" : ""}`}>
                                <span className="wb-iv-cat">{iv.category}</span>
                                <div className="wb-iv-title">{tr(iv.title_zh, iv.title_en)}</div>
                                <div className="wb-iv-meta">
                                  <div><strong>{tr("调整：", "Change: ")}</strong>{tr(iv.change_what_zh, iv.change_what_en)}</div>
                                  <div><strong>{tr("代价：", "Trade-off: ")}</strong>{tr(iv.cost_zh, iv.cost_en)}</div>
                                </div>
                                <div className="wb-iv-actions">
                                  <button type="button" className="wb-btn-sm is-primary" onClick={() => applyIntervention(iv)}>
                                    {picked ? tr("已采纳 · 重跑", "Applied · Rerun") : tr("采纳并试挑", "Apply & Run")}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
                </section>
              )}

              {searchResult && (
                <section className="wb-section">
                  <div className="wb-receipt">
                    <div>
                      <strong>{tr("筛选结果", "Screening summary")}:</strong>{" "}
                      {tr(
                        `核验 ${searchResult.coverage_receipt?.total_evaluated ?? searchResult.best_matches.length} 位 · 通过 ${searchResult.best_matches.length} 位 · 未通过 ${searchResult.gated_out?.length ?? 0} 位 · 最高分 ${searchResult.coverage_receipt?.top_product ?? 0}/27 · 均分 ${searchResult.coverage_receipt?.avg_score_pct ?? 0}%`,
                        `Evaluated ${searchResult.coverage_receipt?.total_evaluated ?? searchResult.best_matches.length} · Passed ${searchResult.best_matches.length} · Filtered out ${searchResult.gated_out?.length ?? 0} · Top score ${searchResult.coverage_receipt?.top_product ?? 0}/27 · Avg ${searchResult.coverage_receipt?.avg_score_pct ?? 0}%`,
                      )}
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      {(searchResult.gated_out?.length ?? 0) > 0 && (
                        <button type="button" className="wb-btn-sm" onClick={() => setShowGatedOut((v) => !v)}>
                          {showGatedOut ? tr("收起未通过人选", "Hide filtered out") : tr(`查看未通过人选 (${searchResult.gated_out?.length})`, `Filtered out (${searchResult.gated_out?.length})`)}
                        </button>
                      )}
                      <button type="button" className="wb-btn-sm" onClick={() => setSearchResult(null)}>
                        {tr("返回找人方向", "Back to Search Direction")}
                      </button>
                    </div>
                  </div>

                  {showGatedOut && (searchResult.gated_out?.length ?? 0) > 0 && (
                    <div className="wb-card" style={{ marginBottom: 14, background: "#fffaf8", borderColor: "#f0d9cf" }}>
                      <strong style={{ fontSize: 13 }}>{tr("未通过筛选的人选", "Filtered-out candidates")}</strong>
                      {(searchResult.gated_out || []).map((g) => (
                        <div key={g.id} style={{ fontSize: 12.5, color: "#6c483d", marginTop: 6 }}>
                          • <strong>{g.name}</strong> ({g.company || g.role}) — {(g.gates || []).filter((x) => !x.passed).map((x) => x.detail).join("; ")}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="wb-cand-list">
                    {searchResult.best_matches.map((c) => {
                      const fb = feedbackMap[c.id];
                      const checksOpen = !!expandedChecks[c.id];
                      const fpt = c.fpt;
                      return (
                        <article key={c.id} className="wb-cand-card">
                          <div className="wb-cand-top">
                            <div className="wb-cand-who">
                              <div className="wb-avatar">{c.initials}</div>
                              <div>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                  <strong style={{ fontSize: 16 }}>{c.name}</strong>
                                  <span style={{ fontSize: 12.5, color: "#52677b" }}>{c.role} · {c.company}</span>
                                  {c.warm_path && <span className="wb-sim-chip">🤝 {c.warm_path}</span>}
                                </div>
                                <div style={{ fontSize: 12, color: "#60758a", marginTop: 2 }}>
                                  #{c.rank} · {c.source_label} {c.source_date ? `(${c.source_date})` : ""}
                                </div>
                              </div>
                            </div>
                            <div className="wb-score-cluster">
                              {fpt && (
                                <span
                                  className="wb-fpt-pill"
                                  title={tr("综合推荐分 = 需求匹配度 × 触达难度 × 当前时机（满分 27）", "Match Score = Relevance × Reachability × Timing (max 27)")}
                                >
                                  {tr("综合推荐分", "Score")} {fpt.product}/{fpt.max_product}
                                </span>
                              )}
                              <span className="wb-pct-pill">{c.score_pct ?? 75}% · {c.passed_checks ?? 7}/{c.total_checks ?? 10}</span>
                            </div>
                          </div>

                          <p style={{ margin: "10px 0 0", fontSize: 13.5, lineHeight: 1.55, color: "#223548" }}>{c.evidence}</p>

                          {fpt && (
                            <div className="wb-fpt-grid">
                              <div className="wb-fpt-box"><strong><span>{tr("需求匹配度", "Relevance")}</span><span>{fpt.fit}/3</span></strong><small>{fpt.fit_reason}</small></div>
                              <div className="wb-fpt-box"><strong><span>{tr("触达难度", "Reachability")}</span><span>{fpt.path}/3</span></strong><small>{fpt.path_reason}</small></div>
                              <div className="wb-fpt-box"><strong><span>{tr("当前时机", "Timing")}</span><span>{fpt.timing}/3</span></strong><small>{fpt.timing_reason}</small></div>
                            </div>
                          )}

                          {(c.playbooks?.length ?? 0) > 0 && (
                            <div className="wb-playbook-grid">
                              {(c.playbooks || []).map((pb) => (
                                <div key={pb.id} className={`wb-pb-card ${pb.recommended ? "is-rec" : ""}`}>
                                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                                    <strong style={{ fontSize: 12.5 }}>{tr(pb.title_zh, pb.title_en)}</strong>
                                    {pb.recommended && <span className="wb-sim-chip">{tr("推荐", "Best")}</span>}
                                  </div>
                                  {pb.confidence === "uncertain" ? (
                                    <div style={{ fontSize: 11.5, color: "#9a5b13", margin: "6px 0", fontWeight: 600 }}>
                                      ℹ {tr("公开资料较少，建议先发消息确认", pb.uncertain_label)}
                                    </div>
                                  ) : (
                                    <div className="wb-pb-probs">
                                      <span>{tr("预计见面", "Meet")} {pb.p_meet}%</span>
                                      <span>{tr("二次沟通", "2nd Call")} {pb.p_second}%</span>
                                      <span>{tr("合作意向", "Deal")} {pb.p_deal}%</span>
                                    </div>
                                  )}
                                  <div style={{ fontSize: 11.5, color: "#5c7084", marginBottom: 8 }}>{tr("注意点：", "Note: ")}{pb.bottleneck}</div>
                                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                    <button type="button" className="wb-btn-sm is-primary" onClick={() => openDraftFor(c, pb.opener_skeleton)}>
                                      {tr("起草与邀请", "Draft & Invite")}
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          <div style={{ marginTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                              <button type="button" className={`wb-btn-sm ${fb === "useful" ? "is-green" : ""}`} onClick={() => void handleFeedback(c, "useful")}>
                                👍 {tr("对的人", "Good match")}
                              </button>
                              <button type="button" className="wb-btn-sm" style={fb === "not_useful" ? { borderColor: "#d9534f", color: "#b52b27" } : undefined} onClick={() => void handleFeedback(c, "not_useful")}>
                                👎 {tr("不合适", "Not a fit")}
                              </button>
                              <button type="button" className="wb-btn-sm" onClick={() => setExpandedChecks((prev) => ({ ...prev, [c.id]: !prev[c.id] }))}>
                                {checksOpen ? tr("收起 10 题核验", "Hide 10 checks") : tr("展开 10 题核验与出处", "10 checks & sources")}
                              </button>
                            </div>
                            {(c.linkedin || c.x || c.source_url) && (
                              <button type="button" className="wb-btn-sm" onClick={() => void openCloudBrowser(c.linkedin || c.x || c.source_url)}>
                                🌐 {tr("内置浏览器查看", "Open in Cloud Browser")}
                              </button>
                            )}
                          </div>

                          {checksOpen && (
                            <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #edf1f6", fontSize: 12 }}>
                              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6 }}>
                                {(c.ten_checks || []).map((chk) => (
                                  <div key={chk.id} style={{ color: chk.passed ? "#166a47" : "#7c8d9e" }}>
                                    {chk.passed ? "✓" : "○"} <strong>{chk.id}</strong> [{chk.dim}] {chk.q}
                                  </div>
                                ))}
                              </div>
                              {(c.why_match?.length ?? 0) > 0 && (
                                <div style={{ marginTop: 10 }}>
                                  <strong>{tr("公开出处：", "Public sources: ")}</strong>
                                  {c.why_match.map((w, idx) => (
                                    <a key={idx} href={w.url} target="_blank" rel="noopener noreferrer" style={{ marginRight: 10, color: "#1d4e78" }}>
                                      {w.source} ↗
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {draftOpenId === c.id && (
                            <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: "#f7fafd", border: "1px solid #d7e4f1" }}>
                              <div style={{ fontSize: 12, fontWeight: 700, color: "#214a6b", marginBottom: 6 }}>
                                {tr("第一句话骨架（出站由你确认，发送后生成站内免注册接待链接）", "First-message skeleton (creates a private guest receptionist room)")}
                              </div>
                              <textarea className="wb-input" rows={3} value={draftTexts[c.id] || ""} onChange={(e) => setDraftTexts((prev) => ({ ...prev, [c.id]: e.target.value }))} />
                              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                                <button type="button" className="wb-send-btn" disabled={sendingId === c.id} onClick={() => void sendInviteRoom(c)}>
                                  {sendingId === c.id ? tr("创建中…", "Creating…") : tr("生成接待房与邀请链接", "Create Room & Invite Link")}
                                </button>
                                <button type="button" className="wb-btn-sm" onClick={() => setDraftOpenId(null)}>
                                  {tr("取消", "Cancel")}
                                </button>
                              </div>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}
            </main>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── 1:1 Twin Growth + 15D Memory Sea Modal ── */}
      <TwinGrowthModal
        open={twinModalOpen}
        onClose={() => setTwinModalOpen(false)}
        twinId={twinId}
        profile={profile}
        similarity={similarity}
        sources={sources}
        oauthGrants={oauthGrants}
        getToken={getToken}
        onSaveProfile={handleSaveProfile}
        onConnectOAuth={handleConnectOAuth}
        onRevokeGrant={handleRevokeGrant}
        onOpenBrowser={() => void openCloudBrowser("https://www.google.com")}
      />

      {/* ── On-demand Cloud Browser Drawer ── */}
      <ScoutBrowserDrawer
        open={browserOpen}
        session={browserSession}
        busy={browserBusy}
        error={browserErr}
        onNavigate={navigateCloudBrowser}
        onTakeoverToggle={toggleCloudTakeover}
        onClose={closeCloudBrowser}
      />
    </div>
  );
}
