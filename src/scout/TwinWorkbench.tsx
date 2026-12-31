import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LangSwitch, tr } from "../i18n";
import { twinClient, type ChatSessionSummary, type InlinePersonItem } from "../api/twin";
import { RunEnded, RunError, createAgentApi, type AgentInlineAction, type AgentRunHandlers } from "../twin/agentApi";
import {
  createScoutApi,
  isTakenOver,
  type OpenOAuthGrant,
  type ScoutBrowserSession,
  type ScoutEvidenceMatch,
  type ScoutRoom,
  type ScoutSearchResponse,
  type ScoutSourcesResponse,
  type TwinV2IntentCard,
  type TwinV2Intervention,
  type TwinV2Profile,
} from "./scoutApi";
import ScoutBrowserDrawer from "./ScoutBrowserDrawer";
import TwinCard, { appName } from "./TwinCard";
import TwinChat, { type ChatItem } from "./TwinChat";
import TwinGoals from "./TwinGoals";
import TwinToday from "./TwinToday";
import TwinMemoryPage, { useTwinMemory } from "./TwinMemory";
import "./scout.css";
import "./workbench.css";
import "./twin-app.css";

const LOKAWORLD_URL =
  (import.meta.env.VITE_LOKAWORLD_EMBED_URL as string | undefined)?.trim() ||
  "https://world.loka.global/#studio";

/** The exchange refuses to be framed, so it always opens in its own tab. */
const EXCHANGE_URL =
  (import.meta.env.VITE_LOKA_EXCHANGE_URL as string | undefined)?.trim() || "https://exchange.loka.global/";

/** Looking in its own memory is part of answering, not a step worth listing. */
const QUIET_TOOLS = new Set(["recall_memory", "search_chat_history"]);

const BIASES = [
  { id: "evidence", zh: "先校对证据", en: "Evidence-first" },
  { id: "demand", zh: "优先能聊上", en: "Fast signal" },
  { id: "owner", zh: "一线负责人", en: "Hands-on owner" },
  { id: "balanced", zh: "均衡", en: "Balanced" },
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

/** What it is doing right now. `id` is empty until the service has taken the message. */
type Working = { id: string; sessionId: string; prompt: string; hint: string; steps: string[]; stopping: boolean };

type WorkspaceMode = "chat" | "today" | "goals" | "memory" | "people" | "lokaworld" | "messages";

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

  const [boot, setBoot] = useState<"loading" | "ready" | "failed">("loading");
  const [twinId, setTwinId] = useState("");
  const [profile, setProfile] = useState<TwinV2Profile>(DEFAULT_PROFILE);
  const [intentCard, setIntentCard] = useState<TwinV2IntentCard | null>(null);
  const [interventions, setInterventions] = useState<TwinV2Intervention[]>([]);
  const [sources, setSources] = useState<ScoutSourcesResponse | null>(null);
  const [oauthGrants, setOauthGrants] = useState<OpenOAuthGrant[]>([]);
  const [rooms, setRooms] = useState<ScoutRoom[]>([]);

  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [sessionId, setSessionId] = useState("main");
  /** null until the history of the open conversation has arrived. */
  const [messages, setMessages] = useState<ChatItem[] | null>(null);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [working, setWorking] = useState<Working | null>(null);
  /** Set at once, unlike state, so work is never picked up twice. */
  const following = useRef(false);
  const followRef = useRef<(tid: string, run: Working) => Promise<void>>(async () => undefined);
  /** The conversation on screen, for answers that arrive after the person moved to another. */
  const openSession = useRef("main");

  const [mode, setMode] = useState<WorkspaceMode>("chat");
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const [cardOpen, setCardOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const memory = useTwinMemory(tClient, twinId);
  const reloadMemory = memory.reload;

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
  const [toast, setToast] = useState("");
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

  /** `quietly` keeps what is on screen until the new copy has arrived. */
  const loadHistory = useCallback(
    async (tid: string, sid: string, quietly = false) => {
      openSession.current = sid;
      setSessionId(sid);
      if (!quietly) setMessages(null);
      setHistoryFailed(false);
      try {
        const items: ChatItem[] = (await tClient.messages(tid, undefined, sid)).messages || [];
        const last = items[items.length - 1];
        if (last?.kind === "said_by_user" && last.interrupted) {
          // It may already have acted, so the person decides whether to ask again.
          last.failed = tr(
            "中断了，可能已经做了一部分。先看看结果，再决定要不要重发。",
            "This was cut off, and part of it may be done. Check before sending again.",
          );
        }
        if (openSession.current === sid) setMessages(items);
        const open = items.find((m) => m.kind === "said_by_user" && m.run_id);
        if (open?.kind === "said_by_user" && open.run_id && !following.current) {
          void followRef.current(tid, { id: open.run_id, sessionId: sid, prompt: open.text, hint: "", steps: [], stopping: false });
        }
      } catch {
        // An empty thread here would greet someone with years of history as a stranger.
        if (openSession.current === sid) setHistoryFailed(true);
      }
    },
    [tClient],
  );

  const loadAll = useCallback(async () => {
    setBoot("loading");
    try {
      const [v2, src, grants, rm] = await Promise.all([
        api.getV2State(),
        api.getSources().catch(() => null),
        api.listOAuthGrants().catch(() => []),
        api.listRooms().catch(() => ({ rooms: [], unread: 0 })),
      ]);
      setTwinId(v2.twin_id);
      setProfile(v2.profile);
      setIntentCard(v2.intent_card);
      setInterventions(v2.interventions || []);
      setActiveBias(v2.profile.bias || "evidence");
      setSources(src);
      setOauthGrants(grants);
      setRooms(rm.rooms);
      setBoot("ready");
      await loadHistory(v2.twin_id, "main");
      // Work left going in another chat.
      const elsewhere = (await createAgentApi(v2.twin_id, getToken).liveRuns().catch(() => []))[0];
      if (elsewhere && !following.current) {
        const { id, session_id, prompt, stopping } = elsewhere;
        void followRef.current(v2.twin_id, { id, sessionId: session_id, prompt, hint: "", steps: [], stopping });
      }
      tClient.sessions(v2.twin_id).then((r) => setSessions(r.sessions || []), () => undefined);
    } catch {
      setBoot("failed");
    }
  }, [api, tClient, loadHistory, getToken]);

  useEffect(() => {
    void loadAll();
    // Returning from an app's sign-in page (?connected=mail etc.)
    const sp = new URLSearchParams(window.location.search);
    const connected = sp.get("connected");
    if (connected) {
      showToast(tr(`已连接 ${appName(connected)}`, `Connected ${appName(connected)}`));
      sp.delete("connected");
      const nextUrl = `${window.location.pathname}${sp.toString() ? `?${sp.toString()}` : ""}${window.location.hash}`;
      window.history.replaceState({}, "", nextUrl);
    }
  }, [loadAll]);

  useEffect(() => {
    if (!menuOpen) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", away);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", away);
    };
  }, [menuOpen]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3200);
  };

  const handleSaveProfile = async (patch: Partial<TwinV2Profile>) => {
    const v2 = await api.updateV2Profile(patch);
    setTwinId(v2.twin_id);
    setProfile(v2.profile);
    setIntentCard(v2.intent_card);
    setInterventions(v2.interventions || []);
    setActiveBias(v2.profile.bias || "evidence");
    showToast(tr("已保存", "Saved"));
  };

  /**
   * Show one piece of work until it ends. It runs on the service, so a dropped connection only
   * means looking away: watch again under the same id. `begin` sends a new message; without it
   * this picks up work that was already going.
   */
  const follow = async (tid: string, run: Working, begin?: (on: AgentRunHandlers) => Promise<void>, at?: string) => {
    const agent = createAgentApi(tid, getToken);
    const sid = run.sessionId;
    const here = () => openSession.current === sid;
    following.current = true;
    setWorking(run);
    let id = run.id;
    let steps = new Map<string, string>();
    let people: InlinePersonItem[] | undefined;
    let peopleQuery: string | undefined;
    let answer: { text: string; actions?: AgentInlineAction[]; memories?: string[] } | null = null;
    const handlers: AgentRunHandlers = {
      onRun: (runId) => {
        id = runId;
        setWorking((w) => w && { ...w, id: runId });
      },
      onStep: (step) => {
        if (!step?.title) return;
        if (!QUIET_TOOLS.has(step.tool)) steps.set(step.id, step.title);
        setWorking((w) => w && { ...w, hint: step.title, steps: [...steps.values()] });
      },
      onWorkspace: (payload) => {
        if (payload?.mode === "results") {
          const search = payload.search as { query?: string; matches?: InlinePersonItem[] } | undefined;
          // The same eight the service keeps with the answer.
          people = search?.matches?.slice(0, 8);
          peopleQuery = search?.query;
        } else if (payload?.mode === "browser" && payload.session) {
          setBrowserErr("");
          setBrowserSession(payload.session);
          // Not when catching up: the person did not just ask for it.
          if (begin) setBrowserOpen(true);
        }
      },
      onAnswer: (reply, actions, memories) => {
        answer = { text: reply, actions, memories };
      },
    };
    let failure: unknown = null;
    for (let tries = 0; tries < 6; tries += 1) {
      try {
        if (tries === 0 && begin) await begin(handlers);
        else {
          steps = new Map();
          await agent.watchRun(id, handlers);
        }
        failure = null;
      } catch (e) {
        failure = e;
      }
      // No id: it never started. A status: the service answered, asking again changes nothing.
      if (answer || !failure || !id || (failure instanceof RunError && failure.status < 500)) break;
      // A proxy can close a stream early, so the first quiet end is checked once.
      if (failure instanceof RunEnded && tries > 0) break;
      await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** tries, 8000)));
    }
    following.current = false;
    setWorking(null);

    const got = answer as { text: string; actions?: AgentInlineAction[]; memories?: string[] } | null;
    if (got && begin) {
      if (here()) {
        const item: ChatItem = {
          kind: "replied_by_twin",
          at: new Date().toISOString(),
          text: got.text,
          why_not: null,
          people,
          people_query: peopleQuery,
          actions: got.actions,
          steps: [...steps.values()],
          memories: got.memories,
        };
        setMessages((prev) => [...(prev || []), item]);
      }
    } else if (begin && !id) {
      const failed =
        failure instanceof RunError && failure.status === 409
          ? tr("它还在做这个对话里的上一件事，做完再发。", "It is still working on the last thing in this chat. Send it once that is done.")
          : tr("没有发出去。", "This wasn't sent.");
      if (here()) setMessages((prev) => (prev || []).map((m) => (m.kind === "said_by_user" && m.at === at ? { ...m, failed } : m)));
      return;
    } else if (here()) {
      // What the service kept is the truth: the answer, or that the work was cut off.
      await loadHistory(tid, sid, true);
    }
    if (got) {
      tClient.sessions(tid).then((r) => setSessions(r.sessions || []), () => undefined);
      void reloadMemory();
      if (!here() || modeRef.current !== "chat") {
        const what = run.prompt.length > 24 ? `${run.prompt.slice(0, 24)}…` : run.prompt;
        showToast(tr(`有回复了：${what}`, `Answered: ${what}`));
      }
    }
  };
  followRef.current = follow;

  const sendTwinChat = async (text: string) => {
    if (!text || !twinId || following.current || messages === null) return;
    const sid = sessionId;
    const at = new Date().toISOString();
    setMessages((prev) => [...(prev || []), { kind: "said_by_user", at, text }]);
    setMode("chat");
    await follow(
      twinId,
      { id: "", sessionId: sid, prompt: text, hint: "", steps: [], stopping: false },
      (on) => createAgentApi(twinId, getToken).runAgentStream(text, on, sid),
      at,
    );
  };

  const stopWork = async () => {
    if (!working?.id) return;
    setWorking((w) => w && { ...w, stopping: true });
    try {
      await createAgentApi(twinId, getToken).stopRun(working.id);
    } catch {
      setWorking((w) => w && { ...w, stopping: false });
      showToast(tr("没有停下来，请再试一次", "It didn't stop. Please try again"));
    }
  };

  const retrySend = (item: ChatItem) => {
    setMessages((prev) => (prev || []).filter((m) => m !== item));
    void sendTwinChat(item.text);
  };

  const answerAsk = async (askId: string, answer: string) => {
    try {
      await tClient.answerAsk(askId, answer);
      setMessages((prev) => (prev || []).map((m) => (m.kind === "asked_by_twin" && m.ask_id === askId ? { ...m, answer } : m)));
    } catch {
      showToast(tr("没有成功，请再试一次", "That didn't work. Please try again"));
    }
  };

  const readFiles = async (picked: File[]) => {
    try {
      const files = await Promise.all(picked.map(async (f) => ({ name: f.name, text: await f.text() })));
      await tClient.upload(twinId, "docs", picked.length === 1 ? picked[0].name : tr(`${picked.length} 个文件`, `${picked.length} files`), files);
      showToast(tr("收到，正在读。读完会记进记忆里", "Got it, reading now. What it learns goes into memory"));
    } catch (e) {
      showToast(String((e as Error)?.message || tr("文件没有传上去", "The file didn't upload")));
    }
  };

  const startSession = () => {
    const sid = `s_${Date.now().toString(36)}`;
    openSession.current = sid;
    setSessionId(sid);
    setMessages([]);
    setHistoryFailed(false);
    setMode("chat");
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
    const res = await api.connectSource(scope).catch(() => null);
    if (res?.url) {
      window.location.href = res.url;
    } else {
      showToast(tr(`${appName(scope)} 暂时连不上`, `Can't connect ${appName(scope)} right now`));
    }
  };

  const handleDisconnect = async (scope: string) => {
    await tClient.disconnect(twinId, scope);
    setSources((prev) => prev && { ...prev, connected: prev.connected.filter((c) => c.scope !== scope) });
    showToast(tr("已断开。之前记住的内容还在，可以在记忆里删", "Disconnected. What it already learned stays until you delete it in Memory"));
  };

  const handleRevokeGrant = async (grantId: string) => {
    await api.revokeOAuthGrant(grantId);
    setOauthGrants((prev) => prev.filter((g) => g.grant_id !== grantId));
    showToast(tr("已断开", "Disconnected"));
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
      const act = isTakenOver(browserSession) ? "takeover_resume" : "takeover_start";
      const sess = await api.browserAction(twinId, act);
      setBrowserSession(sess);
    } catch {
      showToast(tr("没有成功，请再试一次", "That didn't work. Please try again"));
    } finally {
      setBrowserBusy(false);
    }
  };

  const refreshBrowser = useCallback(async () => {
    setBrowserSession(await api.getBrowser(twinId));
  }, [api, twinId]);
  useEffect(() => {
    if (mode !== "today" || !twinId) return;
    refreshBrowser().catch(() => undefined);
    // Memories learned since the page opened belong on it too.
    void reloadMemory();
  }, [mode, twinId, refreshBrowser, reloadMemory]);

  const closeCloudBrowser = () => {
    setBrowserOpen(false);
    if (twinId) void api.closeBrowser(twinId);
    setBrowserSession(null);
  };

  const activeRoom = rooms.find((r) => r.room_id === activeRoomId) || rooms[0] || null;
  // "My Twin" is the service's stand-in for a Twin nobody has named yet.
  const givenName = profile.twin_name === "My Twin" ? "" : profile.twin_name;
  const twinName = givenName || tr("我的分身", "My Twin");
  const busyHere = working?.sessionId === sessionId;
  const known = memory.items?.length ?? 0;
  const status = working
    ? working.hint || tr("正在想…", "Thinking…")
    : known
      ? tr(`记得你 ${known} 件事`, `Remembers ${known} things about you`)
      : tr("还在认识你", "Getting to know you");
  const canConnect = ["mail", "calendar"].filter(
    (scope) => sources?.providers?.[scope] && !sources.connected?.some((c) => c.scope === scope),
  );

  const nav: { id: WorkspaceMode; label: string; icon: string; dot?: string }[] = [
    { id: "chat", label: tr("对话", "Chat"), icon: "M4 5h16v11H9l-5 4z" },
    { id: "today", label: tr("今天", "Today"), icon: "M5 4h14v16H5zM9 9h6M9 13h6" },
    { id: "goals", label: tr("目标", "Goals"), icon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" },
    {
      id: "memory",
      label: tr("记忆", "Memory"),
      icon: "M6 4h12v16l-6-4-6 4z",
      dot: memory.toConfirm.length ? tr("有记忆等你确认", "Memories to confirm") : undefined,
    },
  ];

  if (boot !== "ready") {
    return (
      <div className="tw-app">
        <main className="tw-page" style={{ gridColumn: "1 / -1" }}>
          <div className="tw-col">
            {boot === "loading" ? (
              <p className="tw-state tw-mute" role="status">{tr("正在打开…", "Opening…")}</p>
            ) : (
              <div className="tw-state" role="alert">
                <p>{tr("暂时连不上，你的对话和记忆都还在。", "Can't connect right now. Your chats and memories are safe.")}</p>
                <div className="tw-row">
                  <button type="button" className="tw-b is-primary" onClick={() => void loadAll()}>{tr("再试一次", "Try again")}</button>
                  {onLogout && <button type="button" className="tw-b" onClick={onLogout}>{tr("退出登录", "Sign out")}</button>}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="tw-app">
      <nav className="tw-nav" aria-label={tr("主导航", "Main")}>
        {nav.map((item) => (
          <button
            key={item.id}
            type="button"
            className="tw-nav-item"
            aria-current={mode === item.id ? "page" : undefined}
            onClick={() => setMode(item.id)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.icon} /></svg>
            {item.label}
            {item.dot && <span className="tw-nav-dot" role="img" aria-label={item.dot} />}
          </button>
        ))}
      </nav>

      <main className="tw-main" style={{ maxWidth: "none", margin: 0, padding: 0 }}>
        <div className="tw-head" ref={menuRef}>
          <button
            type="button"
            className="tw-face"
            aria-haspopup="dialog"
            aria-label={tr(`打开${twinName}的卡片`, `Open ${twinName}'s card`)}
            onClick={() => setCardOpen(true)}
          >
            <img src="/twin-mascot.webp" alt="" />
            <span>
              <strong>{twinName}</strong>
              <span className="tw-mute">{status}</span>
            </span>
          </button>
          <button
            type="button"
            className="tw-round is-plain"
            aria-label={tr("更多", "More")}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" /></svg>
          </button>
          {menuOpen && (
            <div className="tw-menu" role="menu" onClick={() => setMenuOpen(false)}>
              <button type="button" role="menuitem" className="tw-menu-item" onClick={startSession}>
                {tr("开一个新对话", "Start a new chat")}
              </button>
              {(sessions.some((s) => s.id === "main") ? sessions : [{ id: "main", title: "" }, ...sessions]).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="menuitem"
                  className="tw-menu-item"
                  aria-current={sessionId === s.id}
                  onClick={() => {
                    setMode("chat");
                    if (s.id !== sessionId) void loadHistory(twinId, s.id);
                  }}
                >
                  {s.id === "main" ? tr("主对话", "Main chat") : s.title || tr("未命名对话", "Untitled chat")}
                </button>
              ))}
              <hr />
              <LangSwitch />
              {onLogout && (
                <button type="button" role="menuitem" className="tw-menu-item" onClick={onLogout}>
                  {tr("退出登录", "Sign out")}
                </button>
              )}
            </div>
          )}
        </div>

        {mode === "chat" ? (
          <TwinChat
            memory={memory}
            sessionId={sessionId}
            twinName={twinName}
            named={Boolean(givenName)}
            items={messages}
            loadFailed={historyFailed}
            onReload={() => void loadHistory(twinId, sessionId)}
            busy={busyHere}
            busyElsewhere={Boolean(working) && !busyHere}
            stepHint={working?.hint || ""}
            stopping={Boolean(working?.stopping)}
            onStop={working?.id ? () => void stopWork() : undefined}
            connectable={canConnect}
            exchangeUrl={EXCHANGE_URL}
            onName={(name) => handleSaveProfile({ twin_name: name })}
            onSend={(text) => void sendTwinChat(text)}
            onRetrySend={retrySend}
            onAnswerAsk={answerAsk}
            onConnect={handleConnectOAuth}
            onOpenBrowser={(url) => void openCloudBrowser(url)}
            onCardFeedback={async (card_id, verdict, correction, meta) => {
              await tClient.cardFeedback(twinId, { card_id, verdict, correction, card_title: meta?.title, card_kind: meta?.kind });
            }}
            onFiles={readFiles}
            onOpenPeople={() => setMode("people")}
            onOpenWorld={() => setMode("lokaworld")}
          />
        ) : mode === "today" ? (
          <TwinToday
            twinId={twinId}
            client={tClient}
            memory={memory}
            browserWaiting={Boolean(browserSession && isTakenOver(browserSession))}
            calendarAvailable={Boolean(sources?.providers?.calendar)}
            calendarConnected={Boolean(sources?.connected?.some((c) => c.scope === "calendar"))}
            working={working}
            onStop={() => void stopWork()}
            onShowWork={() => {
              setMode("chat");
              if (working && working.sessionId !== sessionId) void loadHistory(twinId, working.sessionId);
            }}
            canSend={!working && messages !== null}
            onConnectCalendar={() => void handleConnectOAuth("calendar")}
            onSend={(text) => void sendTwinChat(text)}
            onOpenMemory={() => setMode("memory")}
            onShowBrowser={() => setBrowserOpen(true)}
          />
        ) : mode === "goals" ? (
          <TwinGoals
            twinId={twinId}
            client={tClient}
            cardGoal={profile.goal?.trim() || ""}
            working={Boolean(working)}
            canSend={!working && messages !== null}
            onSend={(text) => void sendTwinChat(text)}
          />
        ) : mode === "memory" ? (
          <TwinMemoryPage twinName={twinName} twinId={twinId} client={tClient} memory={memory} getToken={getToken} />
        ) : (
        <div className="tw-sub">
          {mode === "lokaworld" ? (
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
                    ← {tr("回对话", "Back")}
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
                      {tr("暂无站内会话。在「找人」结果中点击「起草与邀请」即可生成专属接待链接。", "No rooms yet. Click 'Draft & Invite' on any match in Find People.")}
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
          ) : (
            /* ── Nested Find People Agent Workspace (Same embedded app frame & bar as LokaWorld) ── */
            <div style={{ display: "flex", flexDirection: "column", height: "100%", width: "100%" }}>
              <div className="wb-embed-bar">
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="wb-dot" />
                  <strong>{tr("找人", "Find people")}</strong>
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
        )}
      </main>

      {toast && !cardOpen && <div className="tw-toast" role="status">{toast}</div>}

      <TwinCard
        open={cardOpen}
        onClose={() => setCardOpen(false)}
        twinId={twinId}
        twinName={twinName}
        status={status}
        toast={toast}
        profile={{ ...profile, twin_name: givenName }}
        memory={memory}
        client={tClient}
        sources={sources}
        grants={oauthGrants}
        exchangeUrl={EXCHANGE_URL}
        browserSession={browserSession}
        browserBusy={browserBusy}
        onSaveProfile={handleSaveProfile}
        onOpenMemory={() => {
          setCardOpen(false);
          setMode("memory");
        }}
        onConnect={handleConnectOAuth}
        onDisconnect={handleDisconnect}
        onRevoke={handleRevokeGrant}
        onRefreshBrowser={refreshBrowser}
        onOpenBrowser={() => {
          setCardOpen(false);
          void openCloudBrowser("https://www.google.com");
        }}
        onShowBrowser={() => {
          setCardOpen(false);
          setBrowserOpen(true);
        }}
        onTakeover={toggleCloudTakeover}
        onEndBrowser={closeCloudBrowser}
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
