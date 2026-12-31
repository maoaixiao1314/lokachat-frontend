/**
 * The twin, end to end: register, then talk.
 *
 * Two regions, after the voice assistant this is modelled on. The stage holds only this
 * moment: the orb, what you just said in small type, and what it is saying now in large type,
 * appearing as it is said -- subtitles, not a chat log. Everything else lives on the preview
 * desk beside it: what it is looking at right now and what it learned from it, the whole
 * conversation, what it may read, and what it learned today.
 *
 * Every word the person reads about themselves comes from the backend -- the questions, the
 * retelling, the twin's own sentences, what it learned -- because the twin's voice is part of
 * the ledger, and a copy rephrased in the client would be a second, unsealed version of it.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type RegistrationDraft,
  type Digest,
  type DigestItem,
  type RegistrationForm,
  type Stage,
  type Thread,
  type ThreadMessage,
  type TwinCreated,
  type TwinRecord,
  type Role,
  type Grants as GrantsBody,
  type ConnectBody,
  type Job,
  type Source,
  type ChatSessionSummary,
  type InlinePersonItem,
} from "../api/twin";
import Orb, { type OrbMode } from "./Orb";
import SeaPage from "./Sea";
import TwinProfile from "./TwinProfile";
import TwinOverviewDrawer from "./TwinOverviewDrawer";
import ThoughtsPanel from "./ThoughtsPanel";
import VisitorPreview from "./VisitorPreview";
import { traceChat } from "./TwinDiagnostics";
import ChatWorkspace from "./ChatWorkspace";
import MemoryWorkspace from "./MemoryWorkspace";
import ContactsWorkspace from "./ContactsWorkspace";
import CloudBrowserPanel from "./CloudBrowserPanel";
import { type PeoplePanelView } from "./PeoplePanel";
import SettingsWorkspace from "./SettingsWorkspace";
import AppDiscoverPopover from "./AppDiscoverPopover";
import QuickConnectModal, { type QuickConnectScope } from "./ProactiveAuthModal";
import { appDisplayName, getEcoApp } from "./ecoApps";
import {
  createAgentApi,
  type AgentRunResult,
  type CloudBrowserSession,
} from "./agentApi";
import {
  createProactiveApi,
  type ProactiveFollowup,
  type ProactiveSettings,
} from "./proactiveApi";
import {
  INITIAL_CONTACTS,
  runPeopleSearch,
  type AudienceKind,
  type ContactRecord,
  type PersonCandidate,
} from "./peopleData";
import {
  createPeopleApi,
  type EditableCriterion,
  type EnrichedCandidate,
  type LiveSearchResult,
  type OutreachChannelsStatus,
  type OutreachSendMode,
  type PeoplePlan,
  type PeopleSchedule,
  type RankingPref,
  type ScheduleCadence,
} from "./peopleApi";
import { useTwinSession } from "./TwinSession";
import FaceView, { readAvatar, type Avatar } from "./TwinAvatar";
import { ConnectPanel } from "./Connect";
import { LangSwitch, dateLocale, tr, useLang } from "../i18n";
import { bandLabel, fieldLabel, registrationCopy, stageCopy } from "./twinCopy";
import { useTwinSpeech } from "./useTwinSpeech";
import { useTwinPush } from "./useTwinPush";
import "./twin.css";
import "./twin-v2.css";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Phase = "loading" | "register" | "retelling" | "thread" | "broken";

/** The streamlined workspace views (aligned with the simplified 3-area product design). */
type Tab = "preview" | "sea" | "decisions" | "history" | "grants" | "digest" | "record";
const tabs = (): [Tab, string][] => [
  ["sea", tr("3D 识海", "3D Memory")],
  ["decisions", tr("待我确认", "To confirm")],
  ["grants", tr("数据源与访客", "Sources & Visitor")],
  ["history", tr("对话记录", "History")],
];

/** What the composer asks for when it is asking for something to read. */
const materialHint = () => tr("贴一个路径：代码仓库目录、.eml / .mbox 邮件、Telegram 的 result.json、.txt / .md", "Paste a path: a code repo folder, .eml / .mbox mail, a Telegram result.json, .txt / .md");

/** What the composer asks for when it is asking what to read up on. */
const researchHint = () => tr("想让它查什么？比如：去查一下 Pearl 的 PoUW 是怎么做的", "What should it look up? e.g. how Pearl's PoUW works");

type ComposerHint = "material" | "research" | "tell" | null;
const composerHintText = (hint: ComposerHint) => {
  if (hint === "material") return materialHint();
  if (hint === "research") return researchHint();
  if (hint === "tell") return tr("说说你最近在忙什么…", "Tell it what you've been busy with…");
  return tr("打字也行，Enter 发送", "Type here, Enter to send");
};

/** What it is saying right now, before the thread is reloaded from the ledger. */
type Live = { said: string; reply: string; typing: boolean } | null;

function buildLocalPlan(query: string, kind?: AudienceKind | "all"): PeoplePlan {
  const local = runPeopleSearch(query, kind === "all" ? undefined : kind);
  return {
    query,
    kind: kind ?? "all",
    ranking_pref: "auto",
    criteria: local.criteria.map((text, idx) => ({
      id: `c_${idx + 1}`,
      text,
      required: idx < 2,
    })),
  };
}

function buildLocalSearchResult(
  query: string,
  kind: AudienceKind | "all" | undefined,
  criteria: EditableCriterion[],
  rankingPref: RankingPref,
): LiveSearchResult {
  const local = runPeopleSearch(query, kind === "all" ? undefined : kind);
  const matches: EnrichedCandidate[] = local.matches.map((m) => ({
    ...m,
    provider: "curated",
    checks: criteria.slice(0, 4).map((c) => {
      const hay = `${m.name} ${m.roleEn} ${m.roleZh} ${m.org} ${m.evidenceEn} ${m.evidenceZh} ${m.tags.join(" ")}`.toLowerCase();
      const tokens = c.text.toLowerCase().split(/\W+/).filter((t) => t.length >= 3);
      const hit = tokens.length === 0 || tokens.some((t) => hay.includes(t));
      return {
        id: c.id,
        text: c.text,
        required: c.required,
        state: hit ? "supported" : "unverified",
      };
    }),
  }));
  if (rankingPref === "warm") {
    matches.sort((a, b) => (b.via ? 1 : 0) - (a.via ? 1 : 0));
  }
  return {
    id: local.id,
    query,
    kind: kind ?? "all",
    criteria,
    ranking_pref: rankingPref,
    providers_used: ["curated"],
    matches,
    at: local.at,
  };
}

export default function TwinScreen() {
  const language = useLang();
  const { client, subject, getToken, logout } = useTwinSession();
  const profilePage = location.pathname === "/twin/profile";
  const savedTwin = subject ? `loka.twin.id.${subject}` : "loka.twin.id";
  const draftKey = subject ? `loka.twin.draft.${subject}` : "loka.twin.draft";
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  useEffect(() => {
    const previous = document.title;
    document.title = tr("Loka · 我的分身", "Loka · My twin");
    return () => { document.title = previous; };
  }, [language]);
  const [phase, setPhase] = useState<Phase>("loading");
  const [form, setForm] = useState<RegistrationForm | null>(null);
  const [created, setCreated] = useState<TwinCreated | null>(null);
  const [twinId, setTwinId] = useState<string | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [record, setRecord] = useState<TwinRecord | null>(null);
  const [grants, setGrants] = useState<GrantsBody | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [digest, setDigest] = useState<Digest | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [deskOpen, setDeskOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [section, setSection] = useState<"chat" | "memory" | "contacts" | "settings">(() => {
    const p = new URLSearchParams(location.search).get("section");
    return p === "memory" || p === "contacts" || p === "settings" ? p : "chat";
  });
  const [recallFocus, setRecallFocus] = useState<string[] | null>(null);
  const [contacts, setContacts] = useState<ContactRecord[]>(() =>
    new URLSearchParams(location.search).get("demo") === "1" ? INITIAL_CONTACTS : [],
  );
  const [activeContactId, setActiveContactId] = useState<string | null>(() =>
    new URLSearchParams(location.search).get("demo") === "1" ? INITIAL_CONTACTS[0]?.id ?? null : null,
  );
  const [rankingPref, setRankingPref] = useState<RankingPref>("fit");
  const [draftPlan, setDraftPlan] = useState<PeoplePlan | null>(() => {
    const panel = new URLSearchParams(location.search).get("panel");
    return panel === "plan"
      ? buildLocalPlan("Find seed investors backing AI subscription & growth rounds", "investors")
      : null;
  });
  const [latestSearch, setLatestSearch] = useState<LiveSearchResult | null>(() => {
    const panel = new URLSearchParams(location.search).get("panel");
    if (panel !== "results") return null;
    const plan = buildLocalPlan("Find seed investors backing AI subscription & growth rounds", "investors");
    return buildLocalSearchResult(plan.query, plan.kind, plan.criteria, "fit");
  });
  const [searchingPeople, setSearchingPeople] = useState(false);
  const [schedules, setSchedules] = useState<PeopleSchedule[]>([]);
  const [runningScheduleId, setRunningScheduleId] = useState<string | null>(null);
  const [outreachChannels, setOutreachChannels] = useState<OutreachChannelsStatus | null>(null);
  const [channelNotice, setChannelNotice] = useState("");
  const [activeAppId, setActiveAppId] = useState<string | null>(() => new URLSearchParams(location.search).get("app"));
  const activeApp = useMemo(() => getEcoApp(activeAppId), [activeAppId]);
  const [quickConnectScope, setQuickConnectScope] = useState<QuickConnectScope | null>(null);
  const [authNudgeDismissed, setAuthNudgeDismissed] = useState(false);
  const [panelOpen, setPanelOpen] = useState<boolean>(() => {
    const panel = new URLSearchParams(location.search).get("panel");
    return panel === "plan" || panel === "lists" || panel === "results" || panel === "schedules" || panel === "browser";
  });
  const [panelView, setPanelView] = useState<PeoplePanelView>(() => {
    const panel = new URLSearchParams(location.search).get("panel");
    if (panel === "browser") return "browser";
    if (panel === "plan") return "plan";
    if (panel === "results") return "results";
    if (panel === "schedules") return "schedules";
    return "lists";
  });
  const [panelWidth, setPanelWidth] = useState(() =>
    typeof window !== "undefined" ? Math.max(680, Math.round(window.innerWidth * 0.55)) : 720,
  );
  const [browserExpanded, setBrowserExpanded] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string>("main");
  const activeSessionRef = useRef<string>("main");
  const threadRequest = useRef(0);
  const sessionRequest = useRef(0);
  const draftStore = useRef(new Map<string, string>()).current;
  const sessionQueues = useRef(new Map<string, Promise<void>>());
  const completedRuns = useRef(new Map<string, Set<string>>());
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [browserSession, setBrowserSession] = useState<CloudBrowserSession | null>(() =>
    new URLSearchParams(location.search).get("panel") === "browser"
      ? {
          session_id: "cb_preview",
          twin_id: "demo",
          provider: "preview",
          status: "needs_takeover",
          current_url: "https://www.linkedin.com/in/yokoli",
          live_view_url: null,
          needs_takeover_reason: "Sign in on LinkedIn once so your Twin can send DMs and track replies automatically.",
          error: null,
          started_at: new Date().toISOString(),
          action_log: [
            { at: new Date().toISOString(), action: "session_started", detail: "Started persistent cloud browser session" },
            { at: new Date().toISOString(), action: "navigate", detail: "Opened https://www.linkedin.com/in/yokoli" },
            { at: new Date().toISOString(), action: "prepare_dm", detail: "Drafted intro DM — waiting for first-time LinkedIn sign-in" },
          ],
        }
      : null,
  );
  const [browserBusy, setBrowserBusy] = useState(false);
  const [agentRuns, setAgentRuns] = useState<AgentRunResult[]>([]);
  const peopleApi = useMemo(
    () => (twinId ? createPeopleApi(twinId, getToken) : null),
    [twinId, getToken],
  );
  const agentApi = useMemo(
    () => (twinId ? createAgentApi(twinId, getToken) : null),
    [twinId, getToken],
  );
  const proactiveApi = useMemo(
    () => (twinId ? createProactiveApi(twinId, getToken) : null),
    [twinId, getToken],
  );
  const [proactiveSettings, setProactiveSettings] = useState<ProactiveSettings | null>(null);
  const [followups, setFollowups] = useState<ProactiveFollowup[]>([]);
  const refreshProactive = useCallback(async () => {
    if (!proactiveApi) return;
    try {
      const st = await proactiveApi.status();
      setProactiveSettings(st.settings);
      setFollowups(st.followups);
    } catch {
      /* ignore when offline */
    }
  }, [proactiveApi]);
  const [tab, setTab] = useState<Tab>("sea");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<OrbMode>("listen");
  const [level, setLevel] = useState<number | undefined>(undefined);
  const [replyMs, setReplyMs] = useState<number | null>(null);
  const [live, setLive] = useState<Live>(null);
  const [hint, setHint] = useState<ComposerHint>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const reading = jobs.some((j) => j.status === "reading");
  const push = useTwinPush(phase === "thread" ? twinId : null, getToken);

  useEffect(() => {
    if (phase === "thread" && twinId) {
      void refreshProactive();
    }
  }, [phase, twinId, refreshProactive]);

  // Only the newest read of the selected chat may replace the visible history.
  const refreshThread = useCallback(async (id: string, sid: string) => {
    if (activeSessionRef.current !== sid) return;
    const request = ++threadRequest.current;
    const completed = new Set(completedRuns.current.get(sid));
    const next = await client.messages(id, undefined, sid).catch((error) => {
      if (request === threadRequest.current) throw error;
      return null;
    });
    if (!next) return;
    if (request !== threadRequest.current || activeSessionRef.current !== sid) return;
    traceChat("history");
    setThread(next);
    if (completed.size) {
      setAgentRuns((prev) => prev.filter((r) => !completed.has(r.id)));
      completedRuns.current.delete(sid);
    }
  }, [client]);

  // Whenever a proactive push arrives over WebSocket, reload the active chat thread & follow-ups
  useEffect(() => {
    if (!push.latestEvent || !twinId) return;
    void refreshThread(twinId, activeSessionRef.current).catch(() => undefined);
    void refreshProactive();
  }, [push.latestEvent?.id, twinId, refreshThread, refreshProactive]);


  const refreshSessions = useCallback(async (id: string) => {
    try {
      const request = ++sessionRequest.current;
      const res = await client.sessions(id);
      if (request !== sessionRequest.current) return;
      const remote = res.sessions ?? [];
      setSessions((prev) => {
        const local = prev.filter((s) => s.turns === 0 && s.id !== "main" &&
          (s.id === activeSessionRef.current || draftStore.has(s.id) || sessionQueues.current.has(s.id)) &&
          !remote.some((item) => item.id === s.id));
        return [...local, ...remote];
      });
    } catch {
      /* ignore when offline */
    }
  }, [client, draftStore]);

  const load = useCallback(async (id: string) => {
    const [, onto, seen] = await Promise.all([
      refreshThread(id, activeSessionRef.current),
      client.ontology(id).catch(() => null),
      client.sources(id).catch(() => null),
      refreshSessions(id),
    ]);
    if (onto) setRoles(onto.roles);
    setSources(seen ? seen.sources : []);
    setPhase("thread");
  }, [client, refreshThread, refreshSessions]);

  const selectSession = useCallback((sid: string) => {
    if (activeSessionRef.current !== sid) {
      traceChat("select");
      ++threadRequest.current;
      activeSessionRef.current = sid;
      setActiveSessionId(sid);
      setThread((cur) => cur ? { ...cur, messages: [] } : cur);
    }
    setError("");
    setSection("chat");
  }, []);

  const switchSession = useCallback(async (sid: string) => {
    if (!twinId) return;
    selectSession(sid);
    try {
      await refreshThread(twinId, sid);
    } catch {
      if (activeSessionRef.current === sid) {
        setError(tr("加载对话失败，请重新选择该对话。", "Could not load chat. Select it again to retry."));
      }
    }
  }, [twinId, selectSession, refreshThread]);

  const startNewSession = useCallback(() => {
    const sid = "s_" + crypto.randomUUID();
    selectSession(sid);
    setSessions((prev) => [
      { id: sid, title: tr("新对话", "New chat"), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), turns: 0 },
      ...prev.filter((s) => s.id !== sid),
    ]);
  }, [selectSession]);

  // While it is reading something in the background, look in on it every few seconds; when a
  // reading finishes, what it learned is on the desk, so the desk is refreshed with it.
  useEffect(() => {
    if (!twinId || !reading) return;
    const timer = setInterval(async () => {
      const next = await client.jobs(twinId).catch(() => null);
      if (!next) return;
      setJobs(next.jobs);
      if (!next.jobs.some((j) => j.status === "reading")) {
        // It comes back to say how it went ("查完了……" / "没找到……"), and that line is in the
        // thread, so the thread is reloaded with the desk -- the stage shows it at once
        // instead of sitting on "I'll go and look" until somebody refreshes.
        await load(twinId).catch(() => undefined);
        client.grants(twinId).then(setGrants).catch(() => undefined);
        const done = next.jobs.find((j) => j.status === "done" && j.context_id);
        if (done?.context_id) setPicked(done.context_id);
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [twinId, reading, client, load]);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      const saved = localStorage.getItem(savedTwin);
      if (subject) {
        const { twins } = await client.listTwins();
        if (!active) return;
        const selected = twins.find((twin) => twin.twin_id === saved)
          ?? (twins.length === 1 ? twins[0] : null);
        if (selected) {
          localStorage.setItem(savedTwin, selected.twin_id);
          setTwinId(selected.twin_id);
          await load(selected.twin_id);
          return;
        }
        localStorage.removeItem(savedTwin);
        setMatches(twins);
      } else if (saved) {
        try {
          await load(saved);
          if (active) setTwinId(saved);
          return;
        } catch {
          localStorage.removeItem(savedTwin);
        }
      }
      const next = await client.registrationForm();
      if (active) {
        setForm(next);
        setPhase("register");
      }
    };
    initialize().catch((error: Error) => {
      if (active) {
        setError(error.message);
        setPhase("broken");
      }
    });
    return () => { active = false; };
  }, [client, subject, savedTwin, load]);

  useEffect(() => {
    if (phase === "thread" && twinId && !grants) {
      client.grants(twinId).then(setGrants).catch(() => undefined);
    }
  }, [phase, twinId, grants, client]);

  useEffect(() => {
    setAvatar(twinId ? readAvatar(subject, twinId) : null);
  }, [subject, twinId]);

  async function run(work: () => Promise<void>, working: OrbMode = "think") {
    if (busy) return;
    setBusy(true);
    setMode(working);
    setError("");
    try {
      await work();
      setMode("listen");
    } catch (e) {
      setError(String((e as Error)?.message || e));
      setMode("listen");
    } finally {
      setBusy(false);
    }
  }

  const register = (draft: RegistrationDraft) =>
    run(async () => {
      const made = await client.create(draft);
      localStorage.setItem(savedTwin, made.twin_id);
      sessionStorage.removeItem(draftKey);
      setTwinId(made.twin_id);
      setCreated(made);
      setRoles(made.retelling.roles);
      setPhase("retelling");
    });

  // Logging in by name: the twin with that name is opened on this browser. There is no
  // password yet -- the service knows twins, not people -- so this is a way back in for a
  // demo, not access control.
  const [matches, setMatches] = useState<{ twin_id: string; display_name: string }[]>([]);
  const open = async (id: string) => {
    localStorage.setItem(savedTwin, id);
    setTwinId(id);
    setMatches([]);
    await load(id);
  };
  const login = (name: string) =>
    run(async () => {
      const wanted = name.trim();
      if (!wanted) return;
      const { twins } = await client.listTwins();
      const found = twins.filter((t) => t.display_name === wanted);
      if (!found.length) throw new Error(tr(`没有叫「${wanted}」的分身。`, `No twin called "${wanted}".`));
      if (found.length === 1) return open(found[0].twin_id);
      setMatches(found);
    });

  const enter = (autoBrief = false) =>
    run(async () => {
      if (!twinId) return;
      // Give it a chance to speak first. A twin whose first screen is an empty stage waiting
      // for the person to start has not done anything yet.
      await client.tick(twinId).catch(() => undefined);
      if (autoBrief && proactiveApi) {
        await proactiveApi.triggerBrief("morning").catch(() => undefined);
      }
      await load(twinId);
    });

  /**
   * Say something. Your line goes up as the small subtitle at once; the orb turns to thinking;
   * then the reply is spoken onto the stage a character at a time, the orb rising and falling
   * with it -- the rhythm a voice will give it once there is one. Only then is the thread
   * reloaded from the ledger, which by now holds exactly what was shown.
   */
  const say = async (typed: string, opts?: { onReplyReady?: (reply: string) => void }) => {
    if (!twinId || busy) return;
    // Asked what to look up, they may type just the topic; make it the request it is.
    const isResearchRequest = /查|搜|学|研究|了解|look up|research|search for|find out about/i.test(typed);
    const text = hint === "research" && !isResearchRequest
      ? tr(`去查一下 ${typed}`, `Look up ${typed}`) : typed;
    setBusy(true);
    setError("");
    setHint(null);
    setLive({ said: text, reply: "", typing: true });
    setMode("think");
    setReplyMs(null);
    const started = performance.now();
    try {
      const res = await client.tell(twinId, text);
      setReplyMs(Math.round(performance.now() - started));
      const full = (res.bubbles?.length ? res.bubbles : [res.reply]).filter(Boolean).join("\n");
      // Fire parallel TTS immediately in Voice Mode so voice & text stream together.
      if (opts?.onReplyReady && full) {
        opts.onReplyReady(full);
      }
      if (res.job) {
        const next = await client.jobs(twinId).catch(() => null);
        if (next) setJobs(next.jobs);
        setTab("preview");
      }
      if (res.opened) {
        // It read something: open it on the desk while it talks about it.
        const seen = await client.sources(twinId).catch(() => null);
        if (seen) setSources(seen.sources);
        setPicked(res.opened);
        setTab("preview");
        setDeskOpen(true);
      }
      setMode("speak");
      // A beat per character, faster for long replies so nothing takes more than ~7s.
      const step = opts?.onReplyReady
        ? Math.max(40, Math.min(85, 6500 / Math.max(1, full.length)))
        : Math.max(18, Math.min(60, 7000 / Math.max(1, full.length)));
      for (let i = 1; i <= full.length; i++) {
        const ch = full[i - 1];
        setLive({ said: text, reply: full.slice(0, i), typing: true });
        // Louder on syllables, a dip on punctuation and line breaks: what a voice would do.
        setLevel(/[，。！？、\n,.!?]/.test(ch) ? 0.12 : 0.45 + Math.random() * 0.55);
        await sleep(/[。！？\n]/.test(ch) ? step * 5 : step);
      }
      setLive({ said: text, reply: full, typing: false });
      await load(twinId);
    } catch (e) {
      setError(String((e as Error)?.message || e));
    } finally {
      setLevel(undefined);
      setBusy(false);
      setMode("listen");
      setLive(null);
    }
  };

  const answer = (askId: string, option: string) =>
    run(async () => {
      if (!twinId) return;
      await client.answerAsk(askId, option);
      await load(twinId);
    });

  const askForMaterial = () => subject ? openTab("grants") : setHint("material");

  const openTab = (which: Tab) => {
    setTab(which);
    setDeskOpen(true);
    if (!twinId) return;
    if (which === "record") client.record(twinId).then(setRecord).catch(() => undefined);
    if (which === "grants") client.grants(twinId).then(setGrants).catch(() => undefined);
    if (which === "digest") client.digest(twinId).then(setDigest).catch(() => undefined);
    if (which === "preview") client.sources(twinId).then((s) => setSources(s.sources)).catch(() => undefined);
  };
  const openSource = (contextId: string | null) => {
    if (contextId && sources.some((s) => s.context_id === contextId)) setPicked(contextId);
    openTab("preview");
  };

  // One scope per call, and the answer is the whole new state: whether a scope is open is the
  // service's to say, never this screen's.
  const setGrant = (scope: string, granted: boolean) =>
    run(async () => {
      if (!twinId) return;
      setGrants(await client.setGrant(twinId, scope, granted));
    });

  // Connecting a source: the service checks the credential at once and starts fetching; the
  // fetch is a background job, so the job list is reloaded and the desk follows it.
  const afterConnect = async (res: GrantsBody & { job?: Job }) => {
    setGrants(res);
    if (res.job && twinId) {
      const next = await client.jobs(twinId).catch(() => null);
      if (next) setJobs(next.jobs);
    }
  };
  const connect = async (body: ConnectBody) => {
    if (!twinId) return;
    setBusy(true);
    try {
      await afterConnect(await client.connect(twinId, body));
    } finally {
      setBusy(false);
    }
  };
  const upload = async (scope: string, name: string, files: { name: string; text: string }[]) => {
    if (!twinId) return;
    setBusy(true);
    try {
      await afterConnect(await client.upload(twinId, scope, name, files));
    } finally {
      setBusy(false);
    }
  };
  const syncSource = (scope: string) =>
    run(async () => {
      if (!twinId) return;
      await afterConnect(await client.syncSource(twinId, scope));
    });
  const disconnect = (scope: string) =>
    run(async () => {
      if (!twinId) return;
      setGrants(await client.disconnect(twinId, scope));
    });

  const mark = async (contextId: string | null, index: number, verdict: "right" | "wrong") => {
    if (!twinId || !contextId) return;
    try {
      const res = await client.markLearned(twinId, contextId, index, verdict);
      setSources((all) =>
        all.map((s) => (s.context_id === contextId ? { ...s, learned: res.learned } : s)),
      );
      if (tab === "digest") setDigest(await client.digest(twinId));
    } catch (e) {
      setError(String((e as Error)?.message || e));
    }
  };

  const startOver = () => {
    draftStore.clear();
    localStorage.removeItem(savedTwin);
    sessionStorage.removeItem(draftKey);
    if (!logout) {
      location.assign("/twin");
      return;
    }
    void run(logout);
  };

  const bare = phase !== "thread";
  const seaExpanded = !bare && deskOpen && (tab === "sea" || tab === "decisions" || tab === "grants" || tab === "history");
  const memoryOpen = seaExpanded && (tab === "sea" || tab === "decisions");
  const settingsOpen = seaExpanded && tab === "grants";

  useEffect(() => {
    if (!peopleApi || phase !== "thread") return;
    let active = true;
    Promise.all([
      peopleApi.listContacts().catch(() => null),
      peopleApi.listSearches().catch(() => null),
      peopleApi.listSchedules().catch(() => null),
      peopleApi.outreachChannels().catch(() => null),
    ]).then(([savedContacts, savedSearches, savedSchedules, channelsRes]) => {
      if (!active) return;
      if (savedContacts) {
        setContacts(savedContacts);
        setActiveContactId((cur) => cur ?? savedContacts[0]?.id ?? null);
      }
      if (savedSearches) {
        if (savedSearches.ranking_pref && savedSearches.ranking_pref !== "auto") {
          setRankingPref(savedSearches.ranking_pref);
        }
        if (savedSearches.searches.length > 0) {
          setLatestSearch((cur) => cur ?? savedSearches.searches[0]);
        }
      }
      if (savedSchedules) {
        setSchedules(savedSchedules);
      }
      if (channelsRes) {
        setOutreachChannels(channelsRes);
      }
    });
    return () => { active = false; };
  }, [peopleApi, phase]);

  const handlePeopleSearch = (query: string, kind?: AudienceKind) => {
    const localPlan = buildLocalPlan(query, kind);
    const planWithPref: PeoplePlan = { ...localPlan, ranking_pref: rankingPref };
    setDraftPlan(planWithPref);
    setPanelView("results");
    setPanelOpen(true);
    setSection("chat");
    setSearchingPeople(true);
    void (async () => {
      try {
        if (peopleApi) {
          const remotePlan = await peopleApi.plan(query, kind).catch(() => planWithPref);
          setDraftPlan(remotePlan);
          const prefToUse =
            remotePlan.ranking_pref && remotePlan.ranking_pref !== "auto"
              ? remotePlan.ranking_pref
              : rankingPref;
          const res = await peopleApi.search(remotePlan.query, {
            kind: remotePlan.kind,
            criteria: remotePlan.criteria,
            ranking_pref: prefToUse,
          });
          setLatestSearch(res);
          return;
        }
      } catch {
        // fallback to local preview search
      } finally {
        setSearchingPeople(false);
      }
      setLatestSearch(buildLocalSearchResult(query, kind, localPlan.criteria, rankingPref));
    })();
  };

  const handleExecutePlan = async (plan: PeoplePlan) => {
    setSearchingPeople(true);
    setSection("chat");
    setPanelOpen(true);
    try {
      if (peopleApi) {
        const res = await peopleApi.search(plan.query, {
          kind: plan.kind,
          criteria: plan.criteria,
          ranking_pref: rankingPref,
        });
        setLatestSearch(res);
      } else {
        setLatestSearch(buildLocalSearchResult(plan.query, plan.kind, plan.criteria, rankingPref));
      }
      setPanelView("results");
    } catch {
      setLatestSearch(buildLocalSearchResult(plan.query, plan.kind, plan.criteria, rankingPref));
      setPanelView("results");
    } finally {
      setSearchingPeople(false);
    }
  };

  const handleEditCriteriaFromSearch = () => {
    if (!latestSearch) return;
    setDraftPlan({
      query: latestSearch.query,
      kind: latestSearch.kind,
      criteria: latestSearch.criteria,
      ranking_pref: rankingPref,
    });
    setPanelView("plan");
    setPanelOpen(true);
  };

  const handleChangeRankingPref = async (pref: RankingPref) => {
    setRankingPref(pref);
    if (peopleApi) {
      peopleApi.setRankingPref(pref).catch(() => undefined);
    }
    if (latestSearch) {
      setSearchingPeople(true);
      try {
        if (peopleApi) {
          const res = await peopleApi.search(latestSearch.query, {
            kind: latestSearch.kind,
            criteria: latestSearch.criteria,
            ranking_pref: pref,
          });
          setLatestSearch(res);
        } else {
          setLatestSearch(
            buildLocalSearchResult(latestSearch.query, latestSearch.kind, latestSearch.criteria, pref),
          );
        }
      } catch {
        setLatestSearch(
          buildLocalSearchResult(latestSearch.query, latestSearch.kind, latestSearch.criteria, pref),
        );
      } finally {
        setSearchingPeople(false);
      }
    }
  };

  const handleCreateSchedule = async (cadence: ScheduleCadence) => {
    if (!latestSearch) return;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    try {
      if (peopleApi) {
        const created = await peopleApi.createSchedule({
          query: latestSearch.query,
          kind: latestSearch.kind,
          criteria: latestSearch.criteria,
          ranking_pref: rankingPref,
          cadence,
          timezone: tz,
        });
        setSchedules((prev) => [created, ...prev]);
        return;
      }
    } catch {
      // Fall through to local schedule record in static preview
    }
    const localSch: PeopleSchedule = {
      id: `sch_${Date.now()}`,
      query: latestSearch.query,
      kind: latestSearch.kind,
      criteria: latestSearch.criteria,
      ranking_pref: rankingPref,
      cadence,
      timezone: tz,
      enabled: true,
      next_run_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      last_run_at: new Date().toISOString(),
      last_match_count: latestSearch.matches.length,
    };
    setSchedules((prev) => [localSch, ...prev]);
  };

  const handleRunScheduleNow = async (scheduleId: string) => {
    setRunningScheduleId(scheduleId);
    try {
      if (peopleApi) {
        const res = await peopleApi.runScheduleNow(scheduleId);
        setLatestSearch(res.search);
        setSchedules((prev) => prev.map((s) => (s.id === scheduleId ? res.schedule : s)));
        setPanelView("results");
        return;
      }
    } catch {
      // Fallback to local execution
    } finally {
      setRunningScheduleId(null);
    }
    const target = schedules.find((s) => s.id === scheduleId);
    if (target) {
      setLatestSearch(
        buildLocalSearchResult(
          target.query,
          (target.kind as AudienceKind | "all") || "all",
          target.criteria,
          target.ranking_pref,
        ),
      );
      setPanelView("results");
    }
  };

  const handleDeleteSchedule = (scheduleId: string) => {
    setSchedules((prev) => prev.filter((s) => s.id !== scheduleId));
    if (peopleApi) {
      peopleApi.deleteSchedule(scheduleId).catch(() => undefined);
    }
  };

  const handleOpenPeopleLists = () => {
    setPanelView("lists");
    setPanelOpen(true);
    setSection("chat");
  };

  const handleAddContact = (person: EnrichedCandidate | PersonCandidate, goal?: string) => {
    const existing = contacts.find((c) => c.person.id === person.id);
    if (existing) {
      setActiveContactId(existing.id);
      setPanelView("contact");
      setPanelOpen(true);
      return;
    }
    const draftText = tr(
      `外联草稿（待你确认）：你好 ${person.name}，看到你在 ${person.org} 的工作，我们正在推进 LokaChat AI 分身与相关合作，方便约 15 分钟简单聊聊吗？`,
      `Draft ready (awaiting approval): Hi ${person.name} — saw your work at ${person.org}. We're building LokaChat Twin and would love to compare notes over a brief 15-min chat.`,
    );
    const id = `c_${person.id}_${Date.now()}`;
    const created: ContactRecord = {
      id,
      person,
      status: "draft_ready",
      unread: false,
      takeOver: false,
      policy: "draft_review",
      updatedAt: "Just now",
      goal: goal || person.roleEn,
      messages: [
        {
          id: `m_${Date.now()}`,
          sender: "twin",
          text: draftText,
          at: "Just now",
          status: "draft",
        },
      ],
    };
    setContacts((prev) => [created, ...prev]);
    setActiveContactId(id);
    setPanelView("contact");
    setPanelOpen(true);
    if (peopleApi) {
      peopleApi
        .createContact(person, goal || person.roleEn, draftText)
        .then((saved) => {
          setContacts((prev) => [saved, ...prev.filter((c) => c.id !== id && c.id !== saved.id)]);
          setActiveContactId(saved.id);
        })
        .catch(() => undefined);
    }
  };

  const handleToggleTakeOver = (contactId: string) => {
    const target = contacts.find((c) => c.id === contactId);
    const nextVal = target ? !target.takeOver : true;
    setContacts((prev) =>
      prev.map((c) => (c.id === contactId ? { ...c, takeOver: nextVal, unread: false } : c)),
    );
    if (peopleApi) {
      peopleApi.patchContact(contactId, { take_over: nextVal, unread: false }).catch(() => undefined);
    }
  };

  const handleTogglePolicy = (contactId: string) => {
    const target = contacts.find((c) => c.id === contactId);
    const nextPolicy = target?.policy === "draft_review" ? "auto_followup" : "draft_review";
    setContacts((prev) =>
      prev.map((c) => (c.id === contactId ? { ...c, policy: nextPolicy } : c)),
    );
    if (peopleApi) {
      peopleApi.patchContact(contactId, { policy: nextPolicy }).catch(() => undefined);
    }
  };

  const handleUpdateContactEmail = (contactId: string, email: string) => {
    setContacts((prev) =>
      prev.map((c) => (c.id === contactId ? { ...c, person: { ...c.person, email: email || undefined } } : c)),
    );
    if (peopleApi) {
      peopleApi
        .patchContact(contactId, { email })
        .then((saved) => setContacts((prev) => prev.map((c) => (c.id === contactId ? saved : c))))
        .catch(() => undefined);
    }
  };

  const handleConnectLinkedIn = async () => {
    setChannelNotice("");
    if (!peopleApi) return;
    try {
      const res = await peopleApi.connectLinkedIn();
      if (!res.env_configured) {
        setChannelNotice(
          tr(
            "LinkedIn 自动代发代码已就绪：只需在服务器 infra/twin.env 填入 LOKA_UNIPILE_DSN 和 LOKA_UNIPILE_API_KEY 并重启后端即可授权。未配置前可直接使用「复制话术并打开 LinkedIn ↗」。",
            "LinkedIn Auto DM is ready: add LOKA_UNIPILE_DSN & LOKA_UNIPILE_API_KEY to infra/twin.env and restart backend to activate. Meanwhile, Copy & open LinkedIn works immediately.",
          ),
        );
        return;
      }
      if (res.url) {
        window.location.href = res.url;
      } else if (res.error) {
        setChannelNotice(tr(`Unipile 授权链接创建失败：${res.error}`, `Unipile auth failed: ${res.error}`));
      }
    } catch {
      setChannelNotice(tr("当前离线预览环境，请部署到后端后进行 LinkedIn Unipile 授权。", "Connect LinkedIn requires a live backend server."));
    }
  };

  const handleDisconnectLinkedIn = async () => {
    if (!peopleApi) return;
    await peopleApi.disconnectLinkedIn().catch(() => undefined);
    const next = await peopleApi.outreachChannels().catch(() => null);
    if (next) setOutreachChannels(next);
  };

  const handleConnectX = async () => {
    setChannelNotice("");
    if (!peopleApi) return;
    try {
      const res = await peopleApi.connectX();
      if (!res.env_configured) {
        setChannelNotice(
          tr(
            "X 官方 OAuth DM 代码已就绪：只需在服务器 infra/twin.env 填入 LOKA_X_CLIENT_ID 和 LOKA_X_CLIENT_SECRET 并重启后端即可一键授权。未配置前可直接使用「复制话术并打开 X ↗」。",
            "Official X OAuth DM is ready: add LOKA_X_CLIENT_ID & LOKA_X_CLIENT_SECRET to infra/twin.env and restart backend to activate. Meanwhile, Copy & open X works immediately.",
          ),
        );
        return;
      }
      if (res.url) {
        window.location.href = res.url;
      }
    } catch {
      setChannelNotice(tr("当前离线预览环境，请部署到后端后进行 X OAuth 授权。", "Connect X requires a live backend server."));
    }
  };

  const handleDisconnectX = async () => {
    if (!peopleApi) return;
    await peopleApi.disconnectX().catch(() => undefined);
    const next = await peopleApi.outreachChannels().catch(() => null);
    if (next) setOutreachChannels(next);
  };

  const handleSyncXReplies = async () => {
    if (!peopleApi) return;
    try {
      const res = await peopleApi.syncXReplies();
      const saved = await peopleApi.listContacts().catch(() => null);
      if (saved && saved.length > 0) setContacts(saved);
      setChannelNotice(
        tr(
          `已同步 X 私信：检查 ${res.synced} 条，匹配到 ${res.matched} 条联系人回复。`,
          `Synced X DMs: checked ${res.synced} events, matched ${res.matched} contact replies.`,
        ),
      );
    } catch {
      setChannelNotice(tr("同步 X 私信失败，请检查 X OAuth 授权状态。", "Failed to sync X DMs."));
    }
  };

  const handleApproveDraft = (contactId: string, msgId: string, mode?: OutreachSendMode) => {
    setContacts((prev) =>
      prev.map((c) =>
        c.id === contactId
          ? {
              ...c,
              status: "waiting",
              unread: false,
              updatedAt: "Just now",
              messages: c.messages.map((m) =>
                m.id === msgId
                  ? {
                      ...m,
                      status: "sent",
                      delivery_status: mode === "manual_social" ? "manual_social" : m.delivery_status,
                    }
                  : m,
              ),
            }
          : c,
      ),
    );
    if (peopleApi) {
      peopleApi
        .approveDraft(contactId, msgId, {
          deliver_email: mode !== "manual_social" && mode !== "linkedin_auto" && mode !== "x_auto",
          mode,
        })
        .then((saved) => setContacts((prev) => prev.map((c) => (c.id === contactId ? saved : c))))
        .catch(() => undefined);
    }
  };

  const handleSendContactMessage = (contactId: string, text: string, mode?: OutreachSendMode) => {
    setContacts((prev) =>
      prev.map((c) =>
        c.id === contactId
          ? {
              ...c,
              status: "waiting",
              unread: false,
              updatedAt: "Just now",
              messages: [
                ...c.messages,
                {
                  id: `m_${Date.now()}`,
                  sender: c.takeOver ? "me" : "twin",
                  text,
                  at: "Just now",
                  status: "sent",
                  delivery_status: mode === "manual_social" ? "manual_social" : "recorded_only",
                },
              ],
            }
          : c,
      ),
    );
    if (peopleApi) {
      peopleApi
        .sendContactMessage(contactId, text, {
          deliver_email: mode !== "manual_social" && mode !== "linkedin_auto" && mode !== "x_auto",
          mode,
        })
        .then((saved) => setContacts((prev) => prev.map((c) => (c.id === contactId ? saved : c))))
        .catch(() => undefined);
    }
  };

  const handleOpenCloudBrowser = async (url?: string) => {
    setSection("chat");
    setPanelView("browser");
    setPanelOpen(true);
    if (!agentApi) return;
    setBrowserBusy(true);
    try {
      const s = await agentApi.startBrowser(url || browserSession?.current_url || "https://www.linkedin.com/feed/");
      setBrowserSession(s);
    } catch {
      setBrowserSession((cur) => cur ?? {
        session_id: `cb_${Date.now()}`,
        twin_id: twinId || "local",
        provider: "preview",
        status: "running",
        current_url: url || "https://www.linkedin.com/feed/",
        live_view_url: null,
        needs_takeover_reason: null,
        error: null,
        started_at: new Date().toISOString(),
        action_log: [{ at: new Date().toISOString(), action: "session_started", detail: `Opened ${url || "https://www.linkedin.com/feed/"}` }],
      });
    } finally {
      setBrowserBusy(false);
    }
  };

  const handleBrowserAction = async (
    action: "navigate" | "takeover_start" | "takeover_resume" | "close",
    url?: string,
  ) => {
    if (action === "close") {
      if (agentApi) await agentApi.closeBrowser();
      setBrowserSession(null);
      setPanelOpen(false);
      return;
    }
    if (!agentApi) return;
    setBrowserBusy(true);
    try {
      const s = await agentApi.browserAction(action, { url });
      setBrowserSession(s);
    } finally {
      setBrowserBusy(false);
    }
  };

  const handleRunAgent = async (
    prompt: string,
    opts?: { onReplyReady?: (reply: string) => void },
  ) => {
    if (!agentApi || !twinId) return;
    traceChat("send");
    const currentSid = activeSessionId;
    const runId = crypto.randomUUID();
    // Keep follow-ups in submission order, including the history the model sees.
    const queues = sessionQueues.current;
    const previous = queues.get(currentSid);
    let release!: () => void;
    const slot = new Promise<void>((resolve) => { release = resolve; });
    queues.set(currentSid, slot);
    setAgentRuns((prev) => [...prev, {
      id: runId, sessionId: currentSid, prompt, steps: [], answer: "", running: true, queued: !!previous,
    }]);
    if (previous) {
      await previous;
      setAgentRuns((prev) => prev.map((r) => r.id === runId ? { ...r, queued: false } : r));
    }
    try {
      await agentApi.runAgentStream(
        prompt,
        {
          onStep: (step) => {
            setAgentRuns((prev) =>
              prev.map((r) => {
                if (r.id !== runId) return r;
                const idx = r.steps.findIndex((s) => s.id === step.id);
                const nextSteps = idx >= 0
                  ? r.steps.map((s, i) => (i === idx ? step : s))
                  : [...r.steps, step];
                return { ...r, steps: nextSteps };
              }),
            );
          },
          onWorkspace: (payload) => {
            if (activeSessionRef.current !== currentSid) return;
            if (payload.mode === "results" && payload.search) {
              const s = payload.search as LiveSearchResult;
              setLatestSearch(s);
              const inlinePeople: InlinePersonItem[] = (s.matches ?? []).slice(0, 8).map((m) => ({
                id: m.id,
                name: m.name,
                roleZh: m.roleZh,
                roleEn: m.roleEn,
                org: m.org,
                platform: m.platform,
                location: m.location,
                email: m.email ?? null,
                source_url: m.source_url ?? null,
                evidenceZh: m.evidenceZh,
                evidenceEn: m.evidenceEn,
                warm: (m as unknown as { warm?: string | null }).warm ?? null,
              }));
              setAgentRuns((prev) =>
                prev.map((r) =>
                  r.id === runId ? { ...r, people: inlinePeople, peopleQuery: s.query } : r,
                ),
              );
            } else if (payload.mode === "browser" && payload.session) {
              setBrowserSession(payload.session);
              setPanelView("browser");
              setPanelOpen(true);
            } else if (payload.mode === "contact" && (payload as any).contact) {
              const c = (payload as any).contact as ContactRecord;
              setContacts((prev) => [c, ...prev.filter((x) => x.id !== c.id)]);
              setActiveContactId(c.id);
            }
          },
          onAnswer: (text, actions) => {
            traceChat("answer");
            setAgentRuns((prev) =>
              prev.map((r) => (r.id === runId ? { ...r, answer: text, actions, running: false } : r)),
            );
            if (activeSessionRef.current === currentSid) opts?.onReplyReady?.(text);
            void refreshProactive();
            if (!actions?.length) {
              const completed = completedRuns.current.get(currentSid) ?? new Set<string>();
              completed.add(runId);
              completedRuns.current.set(currentSid, completed);
              if (activeSessionRef.current === currentSid) {
                void refreshThread(twinId, currentSid).catch(() => undefined);
              }
            }
            void refreshSessions(twinId);
          },
        },
        currentSid,
      );
    } catch {
      traceChat("stream-error");
      setAgentRuns((prev) =>
        prev.map((r) =>
          r.id === runId
            ? {
                ...r,
                running: false,
                answer: tr("分身自主执行任务中断，请检查后端连接后重试。", "Agent run interrupted — check backend connection."),
              }
            : r,
        ),
      );
    } finally {
      if (queues.get(currentSid) === slot) queues.delete(currentSid);
      release();
    }
  };

  const handleQuickConnectTrigger = async (scope: QuickConnectScope) => {
    if (agentApi) {
      const oauth = await agentApi.startOneClickOAuth(scope).catch(() => null);
      if (oauth?.configured && oauth.url) {
        window.location.href = oauth.url;
        return;
      }
    }
    setQuickConnectScope(scope);
  };

  const unreadContactsCount = contacts.filter((c) => c.unread).length;

  const mailConnected = Boolean(
    outreachChannels?.email?.configured ||
      grants?.may_request?.some((s) => s.id === "mail" && Boolean(s.connection)),
  );
  const gitConnected = Boolean(
    grants?.may_request?.some((s) => s.id === "git" && Boolean(s.connection)),
  );

  // Standalone Sapphire & Pearl Dark Glass Workspace aligned with Product Layout!
  if (phase === "thread" && thread && twinId && !profilePage) {
    const visibleRuns = agentRuns.filter((r) => r.sessionId === activeSessionId);
    return (
      <div className="tv2-root">
        <nav className="tv2-rail" aria-label={tr("工作台导航", "Workspace")}>
          <div className="tv2-rail-head">
            <div className="tv2-brand">
              <span className="tv2-brand-dot" />
              <span>LokaChat</span>
            </div>
            <AppDiscoverPopover
              activeApp={activeApp}
              onSelectApp={(app) => {
                setActiveAppId(app.id);
                setSection("chat");
              }}
              onExitApp={() => setActiveAppId(null)}
            />
          </div>
          <div className="tv2-nav">
            <button
              type="button"
              className={`tv2-nav-btn${section === "chat" ? " active" : ""}`}
              aria-current={section === "chat" ? "page" : undefined}
              onClick={() => setSection("chat")}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 4h16v12H9l-5 4z" />
              </svg>
              <span>{tr("我的分身", "My Twin")}</span>
              {activeApp && (
                <span className="tv2-rail-app-chip">{appDisplayName(activeApp)}</span>
              )}
            </button>
            <button
              type="button"
              className={`tv2-nav-btn${section === "memory" ? " active" : ""}`}
              aria-current={section === "memory" ? "page" : undefined}
              onClick={() => setSection("memory")}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="8" />
                <path d="M8 11h.1m4 4h.1m3-6h.1" />
              </svg>
              <span>{tr("识海", "Memory")}</span>
            </button>
            <button
              type="button"
              className={`tv2-nav-btn${section === "contacts" ? " active" : ""}`}
              aria-current={section === "contacts" ? "page" : undefined}
              onClick={() => setSection("contacts")}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="8" r="3.2" />
                <path d="M3.5 19c.8-3 2.9-4.5 5.5-4.5s4.7 1.5 5.5 4.5" />
                <circle cx="17" cy="9" r="2.4" />
                <path d="M16.5 14.5c2 .2 3.5 1.4 4 3.8" />
              </svg>
              <span>{tr("联系人", "Contacts")}</span>
              {contacts.length > 0 && (
                <span className={`tv2-rail-badge${unreadContactsCount > 0 ? " hot" : ""}`}>
                  {contacts.length}
                </span>
              )}
            </button>
            <button
              type="button"
              className={`tv2-nav-btn${section === "settings" ? " active" : ""}`}
              aria-current={section === "settings" ? "page" : undefined}
              onClick={() => {
                setSection("settings");
                if (!grants) client.grants(twinId).then(setGrants).catch(() => undefined);
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7h16M4 17h16" />
                <circle cx="9" cy="7" r="2" fill="var(--tv2-rail)" />
                <circle cx="15" cy="17" r="2" fill="var(--tv2-rail)" />
              </svg>
              <span>{tr("设置", "Settings")}</span>
            </button>
          </div>

          <div className="tv2-sessions-box">
            <div className="tv2-sessions-head">
              <span>{tr("对话窗口", "Chats")}</span>
              <button
                type="button"
                className="tv2-new-chat-btn"
                title={tr("新建对话（共用同一分身记忆）", "New chat (shared Twin memory)")}
                onClick={startNewSession}
              >
                + {tr("新对话", "New")}
              </button>
            </div>
            <div className="tv2-sessions-list">
              {(sessions.length > 0
                ? sessions
                : [{ id: "main", title: "", created_at: "", updated_at: "", turns: 0, main: true }]
              ).map((s) => {
                const isActive = section === "chat" && activeSessionId === s.id;
                const label = s.main
                  ? tr("主对话 · 简报与动态", "Main · Briefs & feed")
                  : s.title || tr("新对话", "New chat");
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={`tv2-session-item${isActive ? " active" : ""}`}
                    onClick={() => void switchSession(s.id)}
                  >
                    <span className="tv2-session-dot" />
                    <span className="tv2-session-title">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="tv2-rail-foot">
            <LangSwitch />
            <button type="button" onClick={startOver}>
              {logout ? tr("退出", "Sign out") : tr("切换", "Switch")}
            </button>
          </div>
        </nav>

        <main className="tv2-main">
          {section === "chat" && (
            <div className={`tv2-chat-split${panelOpen && panelView === "browser" ? " with-panel" : ""}${browserExpanded && panelOpen && panelView === "browser" ? " browser-expanded" : ""}`}>
              <ChatWorkspace
                key={activeSessionId}
                drafts={draftStore}
                sessionId={activeSessionId}
                twinId={twinId}
                twinName={tr("我的分身", "My Twin")}
                thread={thread}
                mode={visibleRuns.some((run) => run.running) ? "think" : mode}
                level={level}
                busy={busy}
                live={live}
                error={error}
                latestSearch={latestSearch}
                panelOpen={panelOpen}
                activeApp={activeApp}
                agentRuns={visibleRuns}
                followups={followups}
                onPatchFollowup={async (fid, patch) => {
                  if (!proactiveApi) return;
                  await proactiveApi.patchFollowup(fid, patch).catch(() => undefined);
                  await refreshProactive();
                }}
                mailConnected={mailConnected}
                gitConnected={gitConnected}
                showAuthNudge={!authNudgeDismissed}
                onDismissAuthNudge={() => setAuthNudgeDismissed(true)}
                onQuickConnect={(sc) => void handleQuickConnectTrigger(sc)}
                onExitApp={() => setActiveAppId(null)}
                onRunAgent={(p, opts) => void handleRunAgent(p, opts)}
                onFetchPeopleSuggestions={async () => {
                  if (!agentApi) return [];
                  const res = await agentApi.peopleSuggestions(activeSessionId).catch(() => null);
                  return res?.suggestions ?? [];
                }}
                onTriggerBrief={async () => {
                  if (!twinId) return;
                  if (activeSessionRef.current !== "main") {
                    void handleRunAgent(
                      tr(
                        "帮我整合今天的邮件、日程与待跟进事项，生成一份今日简报。",
                        "Combine my emails, calendar, and follow-ups into Today's Brief.",
                      ),
                    );
                    return;
                  }
                  if (!proactiveApi) return;
                  await proactiveApi.triggerBrief("morning");
                  await refreshThread(twinId, "main").catch(() => undefined);
                  await refreshProactive();
                }}
                onProactiveFeedback={async (cardId, verdict, correction, meta) => {
                  if (!proactiveApi) return;
                  await proactiveApi.sendFeedback({
                    card_id: cardId,
                    verdict,
                    correction,
                    card_title: meta?.title,
                    card_kind: meta?.kind,
                  }).catch(() => undefined);
                }}
                onOpenCloudBrowser={(u) => void handleOpenCloudBrowser(u)}
                onInlineAction={async (act) => {
                  if (act.type === "oauth" && act.scope && agentApi) {
                    const res = await agentApi.startOneClickOAuth(act.scope).catch(() => null);
                    if (res?.configured && res.url) {
                      window.location.href = res.url;
                      return;
                    }
                    setError(
                      tr(
                        "该平台的一键 OAuth 密钥尚未配置，请检查服务器 twin.env。",
                        "OAuth credentials for this provider are not configured yet.",
                      ),
                    );
                  } else if (act.type === "browser") {
                    await handleOpenCloudBrowser(act.url || "https://x.com/home");
                  } else if (act.type === "link" && act.url?.startsWith("https://")) {
                    window.open(act.url, "_blank", "noopener");
                  }
                }}
                onAttachFiles={async (files) => {
                  await upload("docs", files.length === 1 ? files[0].name : `${files.length} files`, files);
                }}
                onSay={(text, opts) => {
                  say(text, {
                    ...opts,
                    onReplyReady: (reply) => {
                      opts?.onReplyReady?.(reply);
                      void refreshProactive();
                    },
                  });
                }}
                onOpenSettings={() => {
                  setSection("settings");
                  if (!grants) client.grants(twinId).then(setGrants).catch(() => undefined);
                }}
                onInspectRecall={(ids) => {
                  setRecallFocus(ids);
                  setSection("memory");
                }}
                onPeopleSearch={handlePeopleSearch}
                onOpenPeopleLists={handleOpenPeopleLists}
                onTogglePanel={() => {
                  if (!panelOpen) {
                    setPanelView(latestSearch ? "results" : "lists");
                    setPanelOpen(true);
                  } else {
                    setPanelOpen(false);
                  }
                }}
              />
              {panelOpen && panelView === "browser" && (
                <aside
                  className={`tv2-right-panel tv2-browser-drawer${browserExpanded ? " expanded" : ""}`}
                  style={browserExpanded ? undefined : { width: panelWidth }}
                  aria-label={tr("云端浏览器", "Cloud Browser")}
                >
                  <div
                    className="tv2-panel-resizer"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label={tr("拖动调整浏览器宽度", "Resize browser panel")}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      const startX = e.clientX;
                      const startW = panelWidth;
                      const onMove = (ev: PointerEvent) => {
                        const next = Math.max(520, Math.min(window.innerWidth - 320, startW + (startX - ev.clientX)));
                        setPanelWidth(next);
                      };
                      const onUp = () => {
                        window.removeEventListener("pointermove", onMove);
                        window.removeEventListener("pointerup", onUp);
                      };
                      window.addEventListener("pointermove", onMove);
                      window.addEventListener("pointerup", onUp);
                    }}
                  />
                  <div className="tv2-panel-head">
                    <div className="tv2-panel-title-wrap">
                      <h2>{tr("云端浏览器", "Cloud Browser")}</h2>
                    </div>
                    <div className="tv2-panel-actions">
                      <button
                        type="button"
                        className="tv2-expand-btn"
                        title={browserExpanded ? tr("还原分栏", "Restore split") : tr("展开浏览器", "Expand browser")}
                        onClick={() => setBrowserExpanded((v) => !v)}
                      >
                        {browserExpanded ? tr("⤡ 收起", "⤡ Split") : tr("⤢ 展开", "⤢ Expand")}
                      </button>
                      <button
                        type="button"
                        className="t-icon-btn"
                        title={tr("关闭浏览器", "Close browser")}
                        aria-label={tr("关闭浏览器", "Close browser")}
                        onClick={() => {
                          setBrowserExpanded(false);
                          setPanelOpen(false);
                        }}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                  <div className="tv2-panel-body" style={{ padding: 10 }}>
                    <CloudBrowserPanel
                      session={browserSession}
                      busy={browserBusy}
                      onNavigate={(u) => void handleBrowserAction("navigate", u)}
                      onTakeoverStart={() => void handleBrowserAction("takeover_start")}
                      onTakeoverResume={() => void handleBrowserAction("takeover_resume")}
                      onCloseSession={() => void handleBrowserAction("close")}
                    />
                  </div>
                </aside>
              )}
            </div>
          )}
          {section === "memory" && (
            <MemoryWorkspace
              twinId={twinId}
              onOpenOverview={() => setOverviewOpen(true)}
              recallFocus={recallFocus}
              onClearRecallFocus={() => setRecallFocus(null)}
            />
          )}
          {section === "contacts" && (
            <ContactsWorkspace
              contacts={contacts}
              selectedId={activeContactId}
              channels={outreachChannels}
              channelNotice={channelNotice}
              onClearChannelNotice={() => setChannelNotice("")}
              onConnectLinkedIn={() => void handleConnectLinkedIn()}
              onDisconnectLinkedIn={() => void handleDisconnectLinkedIn()}
              onConnectX={() => void handleConnectX()}
              onDisconnectX={() => void handleDisconnectX()}
              onSyncXReplies={() => void handleSyncXReplies()}
              onSelect={(id) => {
                setActiveContactId(id);
                setContacts((prev) => prev.map((c) => (c.id === id ? { ...c, unread: false } : c)));
                if (peopleApi) {
                  peopleApi.patchContact(id, { unread: false }).catch(() => undefined);
                }
              }}
              onToggleTakeOver={handleToggleTakeOver}
              onTogglePolicy={handleTogglePolicy}
              onUpdateEmail={handleUpdateContactEmail}
              onApproveDraft={handleApproveDraft}
              onSendMessage={handleSendContactMessage}
              onOpenPeopleLists={handleOpenPeopleLists}
              onOpenSettings={() => setQuickConnectScope("mail")}
              onOpenInCloudBrowser={(url) => void handleOpenCloudBrowser(url)}
            />
          )}
          {section === "settings" && (
            <SettingsWorkspace
              twinId={twinId}
              push={push}
              proactiveSettings={proactiveSettings}
              connectedScopes={(() => {
                const out: Record<string, string> = {};
                for (const s of grants?.may_request ?? []) {
                  if (s.connection) {
                    out[s.id] = s.connection.account || tr("已连接", "Connected");
                  }
                }
                if (outreachChannels?.email?.configured && !out.mail) {
                  out.mail = outreachChannels.email.from_email || tr("已连接", "Connected");
                }
                return out;
              })()}
              onStartOAuth={async (scope) => {
                if (!agentApi) return;
                const res = await agentApi.startOneClickOAuth(scope).catch(() => null);
                if (res?.configured && res.url) {
                  window.location.href = res.url;
                  return;
                }
                setError(
                  tr(
                    "该平台的一键 OAuth 密钥尚未配置，请检查服务器 twin.env。",
                    "OAuth credentials for this app are not configured yet.",
                  ),
                );
              }}
              onUploadFiles={async (files) => {
                await upload("docs", files.length === 1 ? files[0].name : `${files.length} files`, files);
              }}
              onOpenCloudBrowser={() => {
                setSection("chat");
                void handleOpenCloudBrowser();
              }}
              onUpdateProactiveSettings={async (patch) => {
                if (!proactiveApi) return;
                const next = await proactiveApi.updateSettings(patch);
                setProactiveSettings(next);
              }}
              onTriggerBrief={async (kind) => {
                if (!proactiveApi || !twinId) return;
                await proactiveApi.triggerBrief(kind);
                await switchSession("main");
                await refreshProactive();
              }}
              onSwitchTwin={startOver}
            />
          )}
        </main>

        <TwinOverviewDrawer
          twinId={twinId}
          open={overviewOpen}
          onClose={() => setOverviewOpen(false)}
        />

        <QuickConnectModal
          scope={quickConnectScope}
          busy={busy}
          onConnect={async (body) => {
            await connect(body);
            if (peopleApi) {
              const ch = await peopleApi.outreachChannels().catch(() => null);
              if (ch) setOutreachChannels(ch);
            }
          }}
          onClose={() => setQuickConnectScope(null)}
        />

        {push.latestEvent && (
          <div className="tv2-toast" role="status" aria-live="polite">
            <div className="tv2-toast-top">
              <span className="tv2-toast-source">
                <i />
                {push.latestEvent.source}
              </span>
              <button type="button" className="t-icon-btn" onClick={push.dismissEvent} aria-label={tr("关闭", "Dismiss")}>
                ×
              </button>
            </div>
            <strong>{push.latestEvent.title}</strong>
            <p>{push.latestEvent.body}</p>
            <div className="tv2-toast-actions">
              <button
                type="button"
                className="tv2-btn primary"
                onClick={() => {
                  const et = push.latestEvent?.event_type || "";
                  if (et === "morning_brief" || et === "evening_brief" || et === "followup_due") {
                    setSection("chat");
                  } else {
                    setSection("contacts");
                  }
                  push.dismissEvent();
                }}
              >
                {tr("去查看", "Open")}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="twin-root">
      <div className={`win${bare ? " bare" : " talking"}${!bare && deskOpen ? " dock-open" : ""}${seaExpanded ? " sea-expanded" : ""}${profilePage && !bare ? " profile-open" : ""}`}>
        <header className="bar">
          <div className="bar-left">
            <div className="logo" title="Loka">
              <i />
            </div>
            <span className="bar-name">{phase === "thread" ? tr("我的分身", "My Twin") : tr("正在认识你", "Getting to know you")}</span>
          </div>
          <div className="wbtns">
            {phase === "thread" && !profilePage && (
              <nav className="t-primary-nav" aria-label={tr("主导航", "Workspace")}>
                <button
                  type="button"
                  className={`sea-entry${!deskOpen ? " active" : ""}`}
                  aria-current={!deskOpen ? "page" : undefined}
                  onClick={() => setDeskOpen(false)}
                >
                  {tr("对话", "My Twin")}
                </button>
                <button
                  type="button"
                  className={`sea-entry${memoryOpen ? " active" : ""}`}
                  aria-current={memoryOpen ? "page" : undefined}
                  onClick={() => openTab("sea")}
                >
                  {tr("识海", "Memory")}
                </button>
                <button
                  type="button"
                  className={`sea-entry${settingsOpen ? " active" : ""}`}
                  aria-current={settingsOpen ? "page" : undefined}
                  onClick={() => openTab("grants")}
                >
                  {tr("设置", "Settings")}
                </button>
              </nav>
            )}
            <LangSwitch className="wb" />
            {phase === "thread" && !profilePage && !logout && (
              <button className="wb" title={tr("换一个分身", "Switch twin")}
                aria-label={tr("换一个分身", "Switch twin")} onClick={startOver}><Icon name="reset" /></button>
            )}
            {logout && <button className="wb" title={tr("退出登录", "Sign out")}
              aria-label={tr("退出登录", "Sign out")} onClick={startOver}><Icon name="reset" /></button>}
          </div>
        </header>

        {phase === "thread" && twinId && (
          <TwinOverviewDrawer twinId={twinId} open={overviewOpen} onClose={() => setOverviewOpen(false)} />
        )}

        {profilePage && !bare && twinId && <TwinProfile key={twinId} twinId={twinId} avatar={avatar} onAvatar={setAvatar} />}
        {(!profilePage || bare) && <main className="stage" aria-hidden={seaExpanded || undefined}>
          {phase !== "thread" && <Orb className="orb" mode={mode} />}

          <div className="col">
            {phase === "loading" && <Status title={tr("正在连接", "Connecting")} sub="" stage={null} />}

            {phase === "broken" && (
              <>
                <Status title={tr("连不上", "Can't connect")} sub={error} stage={null} />
                <div className="actions">
                  <button className="primary" onClick={() => location.reload()}>
                    {tr("重试", "Retry")}
                  </button>
                </div>
              </>
            )}

            {phase === "register" && form && (
              <>
                {subject
                  ? matches.length > 0 && <section className="twin-owned">
                    <h2>{tr("打开我的分身", "Open my twin")}</h2>
                    {matches.map((twin) => <button key={twin.twin_id} disabled={busy}
                      onClick={() => void run(() => open(twin.twin_id))}>{twin.display_name}</button>)}
                  </section>
                  : <Login busy={busy} matches={matches} onLogin={login} onPick={(id) => run(() => open(id))} />}
                <Register form={form} draftKey={draftKey} busy={busy} error={error} onDone={register} />
              </>
            )}

            {phase === "retelling" && created && (
              <Retelling
                made={created}
                busy={busy}
                onStartOAuth={async (scope) => {
                  if (!agentApi) return false;
                  const res = await agentApi.startOneClickOAuth(scope).catch(() => null);
                  if (res?.configured && res.url) {
                    window.location.href = res.url;
                    return true;
                  }
                  setError(
                    tr(
                      "该平台的一键 OAuth 密钥尚未配置，可先跳过，稍后再连。",
                      "OAuth credentials for this app are not configured yet — you can skip for now.",
                    ),
                  );
                  return false;
                }}
                onUploadFiles={async (files) => {
                  await upload("docs", files.length === 1 ? files[0].name : `${files.length} files`, files);
                }}
                onEnter={(hasConnected) => enter(hasConnected)}
              />
            )}

            {phase === "thread" && thread && twinId && (
              <VoiceStage
                key={twinId}
                twinId={twinId}
                avatar={avatar}
                replyMs={replyMs}
                thread={thread}
                busy={busy}
                mode={mode}
                level={level}
                live={live}
                error={error}
                hint={hint}
                setHint={setHint}
                opened={sources.find((s) => s.context_id === picked) ?? null}
                reading={jobs.filter((j) => j.status === "reading")}
                onSay={say}
                onAnswer={answer}
                onAddMaterial={askForMaterial}
                onOpen={openTab}
                onOpenSource={openSource}
              />
            )}
          </div>
        </main>}

        {phase === "thread" && !profilePage && (
          <section className="dock" aria-label={tr("预览台", "Preview desk")}>
            <Desk
              twinId={twinId}
              onResearch={() => setHint("research")}
              jobs={jobs}
              tab={tab}
              setTab={openTab}
              thread={thread}
              record={record}
              grants={grants}
              sources={sources}
              digest={digest}
              picked={picked}
              setPicked={setPicked}
              roles={roles}
              busy={busy}
              onAnswer={answer}
              onGrant={setGrant}
              onConnect={connect}
              onUpload={upload}
              onSync={syncSource}
              onDisconnect={disconnect}
              onMark={mark}
              onAddMaterial={askForMaterial}
              onOpenSource={openSource}
              onOpenOverview={() => setOverviewOpen(true)}
              onRefreshDigest={() =>
                twinId && client.digest(twinId, true).then(setDigest).catch(() => undefined)
              }
              onClose={() => setDeskOpen(false)}
            />
          </section>
        )}
      </div>
    </div>
  );
}

// ──────────────────────────────── the stage ────────────────────────────────

const statusOf = (m: OrbMode) => ({ listen: tr("在听", "Listening"), think: tr("在想", "Thinking"), speak: tr("在说", "Speaking") })[m];

const dayOf = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(dateLocale(), { month: "long", day: "numeric" }) : "—";
const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" });

type AskMsg = Extract<ThreadMessage, { kind: "asked_by_twin" }>;
const actionOf = (m: AskMsg, i: number) => {
  const a = m.actions?.[i];
  return typeof a === "string" ? a : a?.id;
};

/**
 * This moment, and nothing else: the orb, your last line small, its line large.
 *
 * A subtitle card rather than a log, because a voice is heard once -- what was said before is
 * on the desk under 对话记录 for anyone who wants it. The orb is the only thing always moving:
 * green and slowly breathing while it listens, purple while it works an answer out, blue and
 * pulsing with each character while it speaks.
 */
function VoiceStage({
  twinId,
  avatar,
  replyMs,
  thread,
  busy,
  mode,
  level,
  live,
  error,
  hint,
  setHint,
  opened,
  reading,
  onSay,
  onAnswer,
  onAddMaterial,
  onOpen,
  onOpenSource,
}: {
  twinId: string;
  avatar: Avatar | null;
  replyMs: number | null;
  reading: Job[];
  thread: Thread;
  busy: boolean;
  mode: OrbMode;
  level: number | undefined;
  live: Live;
  error: string;
  hint: ComposerHint;
  setHint: (h: ComposerHint) => void;
  opened: Source | null;
  onSay: (text: string) => void;
  onAnswer: (askId: string, option: string) => void;
  onAddMaterial: () => void;
  onOpen: (tab: Tab) => void;
  onOpenSource: (contextId: string | null) => void;
}) {
  const { client } = useTwinSession();
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const speech = useTwinSpeech(client, twinId, (transcript) => {
    setDraft((previous) => previous.trim() ? `${previous.trimEnd()} ${transcript}` : transcript);
    input.current?.focus();
  });
  const recording = speech.stage === "recording";
  const recordingBusy = recording || speech.stage === "permission" || speech.stage === "transcribing";
  const playbackBusy = speech.stage === "playing" || speech.stage === "synthesizing";
  const micLabel = recording ? tr("结束录音并识别", "Finish recording and transcribe")
    : tr("开始录音", "Start recording");
  const inputUnavailable = !window.isSecureContext
    ? tr("当前是 HTTP 地址，浏览器会拦住麦克风。请用 HTTPS 或本机转发链接。", "This HTTP address blocks microphone access. Open HTTPS or use a localhost forward.")
    : !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder !== "function"
      ? tr("当前浏览器不支持录音。", "This browser does not support recording.")
      : speech.capabilityError
        ? tr("无法读取语音服务状态。", "Could not check the speech service.")
        : !speech.capabilities
          ? tr("正在检查语音服务…", "Checking the speech service…")
          : !speech.capabilities.transcribe
            ? tr("服务器还没启用语音识别。", "Speech recognition is disabled on the server.")
            : "";
  const playbackUnavailable = speech.capabilities && !speech.capabilities.speak
    ? tr("服务器还没启用回复播报。", "Reply playback is disabled on the server.")
    : "";
  const voiceStatus = speech.stage === "permission" ? tr("正在打开麦克风…", "Opening microphone…")
    : recording ? tr("正在录音…", "Recording…")
    : speech.stage === "transcribing" ? tr("正在识别…", "Transcribing…")
    : speech.stage === "synthesizing" ? tr("正在合成语音…", "Preparing audio…")
    : speech.stage === "playing" ? tr("正在播报", "Playing") : speech.notice;
  const msgs = thread.messages;

  useEffect(() => {
    if (!busy) input.current?.focus();
  }, [busy, hint]);

  const lastUser = [...msgs].reverse().find((m) => m.kind === "said_by_user");
  const lastTwin = [...msgs].reverse().find((m) => m.kind !== "said_by_user");
  const ask = lastTwin?.kind === "asked_by_twin" && !lastTwin.answer ? lastTwin : null;

  const said = live ? live.said : lastUser?.text ?? "";
  const speaking = live ? live.reply : lastTwin?.text ?? "";
  const kept = !live && lastTwin?.kind === "said_by_twin" ? lastTwin : null;

  const send = () => {
    const text = draft.trim();
    if (!text || busy || recordingBusy) return;
    if (playbackBusy) speech.cancel();
    setDraft("");
    onSay(text);
  };
  const choose = (m: AskMsg, i: number) => {
    const action = actionOf(m, i);
    if (action === "point_repo") return onAddMaterial();
    if (action === "tell_me") return setHint("tell");
    onAnswer(m.ask_id, m.options[i]);
  };

  return (
    <div className="vstage">
      <div className="vstatus" data-mode={mode}>
        <i />
        {statusOf(mode)}
      </div>

      <div className="vorb">
        {avatar?.onStage
          ? <FaceView avatar={avatar} className={`stage-face mode-${mode}`} />
          : <Orb className="orb" mode={mode} level={level} />}
      </div>

      <ThoughtsPanel
        twinId={twinId}
        onPickPrompt={(txt) => {
          setDraft(txt);
          input.current?.focus();
        }}
      />

      <div className="subs" aria-live="polite">
        {said && <p className="said">{tr("你：", "You: ")}{said}</p>}
        {speaking ? (
          <p className="speaking">
            {speaking}
            {live?.typing && <span className="caret" />}
          </p>
        ) : (
          <p className="speaking idle">{tr("它在等你开口。今天怎么样？", "It's waiting for you. How's your day?")}</p>
        )}
        {ask && !live && (
          <>
            {ask.why && <small className="why">{ask.why}</small>}
            <div className="quick">
              {ask.options.map((o, j) => (
                <button key={o} disabled={busy} onClick={() => choose(ask, j)}>
                  {o}
                </button>
              ))}
            </div>
          </>
        )}
        {kept && (
          <button className="kept" onClick={() => onOpen("record")}
                  title={tr(`这句里有个判断：「${kept.conclusion}」。它记在账本上，到期回头看说没说对。`, `This line contains a judgment: "${kept.conclusion}". It's on the ledger and gets checked when it falls due.`)}>
            {kept.settlement
              ? kept.settlement.correct ? tr("后来说对了", "Turned out right") : tr("后来说错了", "Turned out wrong")
              : tr(`记下了 · ${dayOf(kept.due_at)}回头看`, `Noted · check back ${dayOf(kept.due_at)}`)}
          </button>
        )}
        {reading.length > 0 && (
          <button className="opened-link" onClick={() => onOpen("preview")}>
            {reading.map((j) => `${j.kind === "research" ? tr("后台在查", "Looking up") : tr("后台在看", "Reading")}${tr("：", ": ")}${j.name}`).join(" · ")}…
          </button>
        )}
        {opened && live && (
          <button className="opened-link" onClick={() => onOpenSource(opened.context_id)}>
            {tr("已在右边打开：", "Opened on the right: ")}{opened.title}
          </button>
        )}
      </div>

      {error && <p className="err" role="alert">{error}</p>}

      <form
        className="vcomposer"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <button type="button" className="mic" title={inputUnavailable || micLabel} aria-label={micLabel} aria-describedby="twin-voice-status"
          aria-pressed={recording} disabled={Boolean(inputUnavailable) || busy || (recordingBusy && !recording)}
          onClick={() => { void speech.record(); }}>
          <Icon name="mic" />
          <span>{recording ? tr("结束录音", "Stop") : tr("语音输入", "Voice input")}</span>
        </button>
        <label htmlFor="twin-say" className="sr">{tr("跟它说", "Talk to it")}</label>
        <input
          id="twin-say"
          ref={input}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={composerHintText(hint)}
          autoComplete="off"
        />
        <button className="ic" type="submit" disabled={busy || recordingBusy || !draft.trim()} aria-label={tr("发送", "Send")}>
          <Icon name="send" />
        </button>
      </form>
      <div className="vvoice-controls">
        {recordingBusy && <button type="button" onClick={speech.cancel}>{tr("取消语音", "Cancel voice input")}</button>}
        {!recordingBusy && (
          <button type="button" disabled={!speech.capabilities?.speak || (!speaking && !playbackBusy) || (busy && !playbackBusy)}
            title={playbackUnavailable || undefined}
            onClick={() => { if (playbackBusy) speech.cancel(); else void speech.play(speaking); }}>
            {playbackBusy ? tr("停止播报", "Stop playback") : tr("播报回复", "Read reply aloud")}
          </button>
        )}
        <p className="vnote" id="twin-voice-status" role="status">
          {voiceStatus || [inputUnavailable, playbackUnavailable].filter(Boolean).join(" ")}
        </p>
      </div>
      {speech.capabilities?.transcribe && (speech.asrMs !== null || replyMs !== null || speech.ttsMs !== null) && (
        <p className="vnote vvoice-timing">
          {[
            speech.asrMs !== null && tr(`识别 ${speech.asrMs} 毫秒`, `Recognition ${speech.asrMs} ms`),
            replyMs !== null && tr(`回复 ${replyMs} 毫秒`, `Reply ${replyMs} ms`),
            speech.ttsMs !== null && tr(`合成 ${speech.ttsMs} 毫秒`, `Synthesis ${speech.ttsMs} ms`),
          ].filter(Boolean).join(" · ")}
        </p>
      )}
    </div>
  );
}

// ──────────────────────────────── the preview desk ────────────────────────────────

function Desk({
  twinId,
  onResearch,
  jobs,
  tab,
  setTab,
  thread,
  record,
  grants,
  sources,
  digest,
  picked,
  setPicked,
  roles,
  busy,
  onAnswer,
  onGrant,
  onConnect,
  onUpload,
  onSync,
  onDisconnect,
  onMark,
  onAddMaterial,
  onOpenSource,
  onOpenOverview,
  onRefreshDigest,
  onClose,
}: {
  twinId: string | null;
  onResearch: () => void;
  jobs: Job[];
  tab: Tab;
  setTab: (t: Tab) => void;
  thread: Thread | null;
  record: TwinRecord | null;
  grants: GrantsBody | null;
  sources: Source[];
  digest: Digest | null;
  picked: string | null;
  setPicked: (id: string) => void;
  roles: Role[];
  busy: boolean;
  onAnswer: (askId: string, option: string) => void;
  onGrant: (scope: string, granted: boolean) => void;
  onConnect: (body: ConnectBody) => Promise<void>;
  onUpload: (scope: string, name: string, files: { name: string; text: string }[]) => Promise<void>;
  onSync: (scope: string) => void;
  onDisconnect: (scope: string) => void;
  onMark: (contextId: string | null, index: number, verdict: "right" | "wrong") => void;
  onAddMaterial: () => void;
  onOpenSource: (contextId: string | null) => void;
  onOpenOverview: () => void;
  onRefreshDigest: () => void;
  onClose: () => void;
}) {
  return (
    <div className="dockx">
      <div className="tabs">
        {tabs().map(([id, label]) => (
          <button key={id} className={`tab${tab === id ? " on" : ""}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
        <span className="tabs-gap" />
        {(tab === "sea" || tab === "decisions") && (
          <button type="button" className="t-subtle-btn" onClick={onOpenOverview}>
            {tr("它眼中的你", "How it knows you")}
          </button>
        )}
        <button className="wb" aria-label={tr("收起", "Close")} onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <div className={tab === "sea" || tab === "decisions" ? "dbody sea-desk-body" : "dbody"}>
        {tab === "preview" && (
          <Preview onResearch={onResearch} jobs={jobs} sources={sources} picked={picked} setPicked={setPicked} onMark={onMark}
                   onAddMaterial={onAddMaterial} />
        )}
        {(tab === "sea" || tab === "decisions") && twinId && (
          <SeaPage key={twinId} twinId={twinId} mode={tab === "decisions" ? "decisions" : "memory"}
            onOpenDecisions={() => setTab("decisions")} />
        )}
        {tab === "history" && <History thread={thread} busy={busy} onAnswer={onAnswer} />}
        {tab === "grants" && (
          <div className="t-settings-stack">
            {twinId && <VisitorPreview twinId={twinId} />}
            <GrantsPage grants={grants} sources={sources} busy={busy} onGrant={onGrant}
                        onConnect={onConnect} onUpload={onUpload} onSync={onSync}
                        onDisconnect={onDisconnect} onOpenSource={onOpenSource} />
          </div>
        )}
        {tab === "digest" && (
          <DigestPage digest={digest} onMark={onMark} onOpenSource={onOpenSource}
                      onRefresh={onRefreshDigest} />
        )}
        {tab === "record" && <RecordPage record={record} roles={roles} thread={thread} />}
      </div>
    </div>
  );
}

const kindLabel = (k: string): string | undefined =>
  ({
    mail: tr("邮件", "Mail"), chat: tr("聊天记录", "Chats"), docs: tr("文档", "Docs"), git: tr("代码仓库", "Code repo"),
    observed: tr("观察", "Observed"), conversation: tr("今天的聊天", "Today's chat"), web: tr("网上查的", "From the web"),
    calendar: tr("日历", "Calendar"),
  } as Record<string, string>)[k];

/** The excerpt with the words it learned from marked, so the quote is visible on the page. */
function Highlighted({ text, quotes }: { text: string; quotes: string[] }) {
  const marks = quotes.filter(Boolean);
  if (!marks.length) return <>{text}</>;
  const pattern = new RegExp(`(${marks.map((q) => q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`);
  return (
    <>
      {text.split(pattern).map((part, i) =>
        marks.includes(part) ? <mark key={i}>{part}</mark> : <React.Fragment key={i}>{part}</React.Fragment>,
      )}
    </>
  );
}

/**
 * What it is looking at, the words themselves, and what it took from them -- each line with a
 * right / wrong the person can settle on the spot. Lines marked wrong are greyed here and
 * never used again.
 */
function Preview({
  onResearch,
  jobs,
  sources,
  picked,
  setPicked,
  onMark,
  onAddMaterial,
}: {
  onResearch: () => void;
  jobs: Job[];
  sources: Source[];
  picked: string | null;
  setPicked: (id: string) => void;
  onMark: (contextId: string | null, index: number, verdict: "right" | "wrong") => void;
  onAddMaterial: () => void;
}) {
  const { subject } = useTwinSession();
  const doc = sources.find((s) => s.context_id === picked) ?? sources[0];
  const pending = jobs.filter((j) => j.status !== "done").slice(0, 4);
  const strip = pending.length > 0 && (
    <div className="jobs">
      {pending.map((j) => (
        <div key={j.job_id} className={`job ${j.status}`}>
          {j.status === "reading"
            ? <><i />{j.kind === "research" ? tr("在网上查", "Searching the web for") : tr("后台在看", "Reading")} “{j.name}”…</>
            : <>
              {j.kind === "research" ? tr("没查成", "Couldn't look up") : tr("没读成", "Couldn't read")} “{j.name}”
              {j.error && <details><summary>{tr("技术详情", "Technical details")}</summary>{j.error}</details>}
            </>}
        </div>
      ))}
    </div>
  );
  if (!doc && strip) return <div className="preview-wait">{strip}<p className="gnote">{tr("看完了会打开在这里。", "It opens here when done.")}</p></div>;
  if (!doc)
    return (
      <div className="empty preview-empty">
        <p>{tr("它还什么都没看过。", "It hasn't read anything yet.")}</p>
        <p className="gnote">
          {subject
            ? tr("从授权页选择文件或文件夹，读完后会显示在这里。", "Choose a file or folder from Permissions. It will appear here after reading.")
            : tr("在下面的输入框里贴一个路径给它：代码仓库目录、导出的邮件（.eml / .mbox）、Telegram 导出的 result.json、微信导出的 .txt，或者一份 .md 笔记。它会打开在这里，边看边学。", "Paste a path in the box below: a code repo folder, exported mail (.eml / .mbox), a Telegram result.json, a WeChat .txt export, or a .md note. It opens here and learns as it reads.")}
        </p>
        <span className="pbtns">
          <button className="primary" onClick={onAddMaterial}>{tr("给它看点东西", "Show it something")}</button>
          <button className="primary" onClick={onResearch}>{tr("让它去网上查", "Have it search the web")}</button>
        </span>
      </div>
    );
  return (
    <div className="preview">
      <div className="plist" role="navigation" aria-label={tr("它看过的", "What it has read")}>
        <p>{tr("它看过的", "What it has read")}</p>
        {sources.map((s) => (
          <button key={s.context_id} className={s.context_id === doc.context_id ? "on" : ""}
                  onClick={() => setPicked(s.context_id)}>
            <span className={`pk k-${s.kind}`}>{kindLabel(s.kind) ?? tr("资料", "Material")} · {clock(s.at)}</span>
            <span className="pt">{s.title}</span>
          </button>
        ))}
        <button className="padd" onClick={onAddMaterial}>{tr("+ 给它看点东西", "+ Show it something")}</button>
        <button className="padd" onClick={onResearch}>{tr("+ 让它去网上查", "+ Have it search the web")}</button>
      </div>
      <article className="pdoc">
        {strip}
        <div className="pmeta">
          <span className="ro">{tr("只读", "Read-only")}</span>
          <span>{kindLabel(doc.kind) ?? tr("资料", "Material")}{doc.meta ? ` · ${doc.meta}` : ""}</span>
        </div>
        <h2>{doc.title}</h2>
        <div className="ptext">
          <Highlighted text={doc.excerpt} quotes={doc.learned.filter((l) => l.verdict !== "wrong").map((l) => l.quote)} />
        </div>
        {!!doc.links?.length && (
          <div className="plinks">
            <p>{tr("它读了这些网页", "Pages it read")}</p>
            {doc.links.map((l) => (
              <a key={l.url} href={l.url} target="_blank" rel="noreferrer noopener">{l.title}</a>
            ))}
          </div>
        )}
        <section className="plearn">
          <h3>{tr("它从这里学到", "What it learned here")}</h3>
          {doc.learned.length ? (
            doc.learned.map((l, i) => (
              <div key={i} className={`lrow${l.verdict === "wrong" ? " wrong" : ""}`}>
                <p>{l.text}</p>
                {l.verdict ? (
                  <span className="lv">{l.verdict === "right" ? tr("你说对", "You said right") : tr("你说不对，不会再用", "You said wrong; it won't use this")}</span>
                ) : (
                  <span className="lbtns">
                    <button onClick={() => onMark(doc.context_id, i, "right")}>{tr("对", "Right")}</button>
                    <button onClick={() => onMark(doc.context_id, i, "wrong")}>{tr("不对", "Wrong")}</button>
                  </span>
                )}
              </div>
            ))
          ) : (
            <p className="gnote">{tr("这份里没看出什么关于你的新东西。", "Nothing new about you in this one.")}</p>
          )}
        </section>
      </article>
    </div>
  );
}

const partsOf = (m: { text: string; bubbles?: string[] }) =>
  m.bubbles?.length ? m.bubbles : m.text.split("\n").filter((l) => l.trim());

/** The whole conversation, in order. The stage only ever shows the last exchange. */
function History({
  thread,
  busy,
  onAnswer,
}: {
  thread: Thread | null;
  busy: boolean;
  onAnswer: (askId: string, option: string) => void;
}) {
  const bottom = useRef<HTMLDivElement>(null);
  // Braces, not an expression: newer browsers return a Promise from scrollIntoView, and React
  // takes whatever an effect returns as its cleanup -- it crashed the whole screen on the next
  // tab switch.
  useEffect(() => {
    bottom.current?.scrollIntoView();
  }, [thread?.messages.length]);
  if (!thread || !thread.messages.length) return <div className="empty">{tr("还没说过话。", "Nothing said yet.")}</div>;
  return (
    <div className="chat history">
      {thread.messages.map((m, i) => {
        const prev = thread.messages[i - 1];
        const time = !prev || new Date(m.at).getTime() - new Date(prev.at).getTime() > 600_000
          ? <time className="when">{clock(m.at)}</time> : null;
        if (m.kind === "said_by_user")
          return <React.Fragment key={i}>{time}<div className="bubble mine">{m.text}</div></React.Fragment>;
        if (m.kind === "asked_by_twin")
          return (
            <React.Fragment key={i}>
              {time}
              <div className="bubble theirs">{m.text}</div>
              {m.answer && m.options.includes(m.answer) && <div className="bubble mine">{m.answer}</div>}
              {!m.answer && (
                <div className="quick">
                  {m.options.map((o) => (
                    <button key={o} disabled={busy} onClick={() => onAnswer(m.ask_id, o)}>{o}</button>
                  ))}
                </div>
              )}
            </React.Fragment>
          );
        return (
          <React.Fragment key={i}>
            {time}
            {partsOf(m).map((p, j) => <div key={j} className="bubble theirs">{p}</div>)}
          </React.Fragment>
        );
      })}
      <div ref={bottom} />
    </div>
  );
}

/**
 * What it may read, by source -- mail, chats, calendar, code, notes, browsing -- each with
 * what it reads, what it never reads, and how it gets it today. A source with no reader yet
 * says so: the switch records consent, and implying it moves data would be the one thing a
 * permission screen must not do.
 */
function GrantsPage({
  grants,
  sources,
  busy,
  onGrant,
  onConnect,
  onUpload,
  onSync,
  onDisconnect,
  onOpenSource,
}: {
  grants: GrantsBody | null;
  sources: Source[];
  busy: boolean;
  onGrant: (scope: string, granted: boolean) => void;
  onConnect: (body: ConnectBody) => Promise<void>;
  onUpload: (scope: string, name: string, files: { name: string; text: string }[]) => Promise<void>;
  onSync: (scope: string) => void;
  onDisconnect: (scope: string) => void;
  onOpenSource: (contextId: string | null) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  if (!grants) return <div className="empty">{tr("正在读权限…", "Loading permissions…")}</div>;
  // Sources it fetches from by itself once connected; the rest are handed over as files.
  const live = new Set(["git", "mail", "calendar"]);
  return (
    <div className="grants">
      <div>
        <h2 className="ph">{tr("授权它去哪里看", "Where it may look")}</h2>
        <p className="gnote">{tr("点「连接」，按步骤开好权限、把拿到的东西填回来，它就会自己去那里读，读到的会出现在预览台和识海里。每一项单独连接、随时断开，全部只读。", "Click Connect, follow the steps, and paste back what you get; it then reads from there by itself, and what it reads shows up on the preview desk and in memory. Each source is connected separately, can be disconnected any time, and is read-only.")}</p>
      </div>
      {grants.may_request.map((s) => {
        const latest = sources.find((x) => x.kind === s.id || (s.id === "work_dir" && x.kind === "docs"));
        const conn = s.connection;
        const canConnect = !!s.observer;
        const lost = live.has(s.id) && s.granted && !conn;
        return (
          <article className={`scope${s.granted ? " on" : ""}`} key={s.id}>
            <div className="srow">
              <div className="sname">
                <b>{s.label}</b>
                {s.via && <span>{s.via}</span>}
                <small className={s.granted ? "ok" : ""}>
                  {conn
                    ? tr(`已连接 · ${conn.account}${conn.synced_at ? ` · 读到 ${conn.items} 项 · ${clock(conn.synced_at)}` : " · 正在读…"}`,
                         `Connected · ${conn.account}${conn.synced_at ? ` · ${conn.items} items · ${clock(conn.synced_at)}` : " · reading…"}`)
                    : lost
                      ? tr("授权还在，但服务重启过，需要重新连接", "Still allowed, but the service restarted; connect again")
                      : s.granted
                        ? tr(`已授权${latest ? ` · 最近看了「${latest.title}」` : ""}`, `Allowed${latest ? ` · last read "${latest.title}"` : ""}`)
                        : canConnect ? tr("未连接", "Not connected") : tr("还不能连接", "Not available yet")}
                </small>
              </div>
              <span className="sbtns">
                {latest && s.granted && (
                  <button className="sopen" onClick={() => onOpenSource(latest.context_id)}>{tr("在预览台打开", "Open in preview")}</button>
                )}
                {conn && <button className="sopen" disabled={busy} onClick={() => onSync(s.id)}>{tr("立即同步", "Sync now")}</button>}
                {canConnect && !conn && open !== s.id && (
                  <button className="sconnect" disabled={busy} onClick={() => setOpen(s.id)}>
                    {s.granted && !lost ? tr("再选一次", "Choose again") : tr("连接", "Connect")}
                  </button>
                )}
                {(conn || s.granted) && (
                  <button className="sopen danger" disabled={busy}
                          onClick={() => (conn ? onDisconnect(s.id) : onGrant(s.id, false))}>
                    {conn ? tr("断开", "Disconnect") : tr("关闭", "Turn off")}
                  </button>
                )}
              </span>
            </div>
            {open === s.id && (
              <ConnectPanel
                scope={s}
                busy={busy}
                onConnect={async (b) => { await onConnect(b); setOpen(null); }}
                onUpload={async (sc, n, f) => { await onUpload(sc, n, f); setOpen(null); }}
                onCancel={() => setOpen(null)}
              />
            )}
            {(s.will || s.wont) && open !== s.id && (
              <div className="swill">
                <p><em className="yes">{tr("会看", "Reads")}</em>{s.will}</p>
                <p><em className="no">{tr("不看", "Never reads")}</em>{s.wont}</p>
              </div>
            )}
          </article>
        );
      })}
      <article className="scope never-box">
        <b>{tr("它永远不会做", "It will never")}</b>
        <p>{grants.never.map((n) => n.label).join(" · ")}</p>
        <p className="gnote">{tr("这几条没有开关，服务端直接拒绝。它只看、只学、只跟你说。", "These have no switch; the server refuses them outright. It only reads, learns, and talks to you.")}</p>
      </article>
    </div>
  );
}

/** Tonight's summary: what it learned today, grouped, each line traceable to where it read it. */
function DigestPage({
  digest,
  onMark,
  onOpenSource,
  onRefresh,
}: {
  digest: Digest | null;
  onMark: (contextId: string | null, index: number, verdict: "right" | "wrong") => void;
  onOpenSource: (contextId: string | null) => void;
  onRefresh: () => void;
}) {
  if (!digest) return <div className="empty">{tr("正在整理今天学到的…", "Gathering what it learned today…")}</div>;
  const line = (it: DigestItem, key: number) => (
    <div className="drow" key={key}>
      <p>{it.text}</p>
      <button onClick={() => onOpenSource(it.source.context_id)}>
        {kindLabel(it.source.kind) ?? it.source.title} ›
      </button>
    </div>
  );
  return (
    <div className="digest">
      <div className="dhead2">
        <div>
          <p className="gnote">{digest.day} · {tr("每晚 10 点整理一次，打开这页时也会更新", "Compiled nightly at 10pm, and refreshed when you open this page")}</p>
          <h2 className="ph">{digest.headline}</h2>
        </div>
        <p className="gnote right">
          {digest.seen}
          {digest.skipped && <><br />{digest.skipped}</>}
        </p>
      </div>
      {digest.groups.map((g) => (
        <article className="dgroup" key={g.about}>
          <p className={`dg dg-${g.about}`}>{g.head}</p>
          {g.items.map((it, i) => line(it, i))}
        </article>
      ))}
      {digest.unsure && (
        <article className="dunsure">
          <p className="dg">{tr("这条我拿不准，你帮我对一下", "Not sure about this one. Can you check it?")}</p>
          <p>{digest.unsure.text}</p>
          <div className="quick">
            <button onClick={() => onMark(digest.unsure!.source.context_id, digest.unsure!.index, "right")}>{tr("对", "Right")}</button>
            <button onClick={() => onMark(digest.unsure!.source.context_id, digest.unsure!.index, "wrong")}>{tr("不对", "Wrong")}</button>
          </div>
        </article>
      )}
      {!digest.total && (
        <p className="gnote">{tr("给它看点东西，或者跟它多聊几句，晚上这里就会有内容。", "Show it something or chat a bit more, and there'll be something here tonight.")}</p>
      )}
      <button className="ghost refresh" onClick={onRefresh}>{tr("现在重新整理", "Recompile now")}</button>
    </div>
  );
}

/** The ledger: what it said it could be held to, and how that is going. */
function RecordPage({ record, roles, thread }: { record: TwinRecord | null; roles: Role[]; thread: Thread | null }) {
  return (
    <div className="grants">
      {!record ? (
        <div className="empty">{tr("正在读账本…", "Loading the ledger…")}</div>
      ) : !record.domains.length ? (
        <div className="empty">{tr("还没有判断。它说出口、能事后查证的话，都会记在这儿。", "No judgments yet. Anything it says that can be checked later is logged here.")}</div>
      ) : (
        [...record.domains].sort((a, b) => b.judged - a.judged).map((d) => (
          <article className="dom" key={d.domain}>
            <b>{d.domain}</b>
            <div className="g4">
              <div>{tr("已判断", "Judged")}<i>{d.judged}</i></div>
              <div>{tr("已对账", "Settled")}<i>{d.settled}</i></div>
              <div>{tr("说对", "Right")}<i>{d.hit_rate === null ? "—" : `${Math.round(d.hit_rate * 100)}%`}</i></div>
              <div>{tr("忍住说对", "Held back, right")}<i className="gold">{d.held_back.right_anyway}</i></div>
            </div>
            <p className="bar-to">
              {tr(`离校准还差 ${Math.max(0, d.threshold.min_settled - d.settled)} 条`, `${Math.max(0, d.threshold.min_settled - d.settled)} more to calibrate`)}
              <span className="track">
                <i style={{ width: `${Math.min(100, (d.settled / d.threshold.min_settled) * 100)}%` }} />
              </span>
            </p>
          </article>
        ))
      )}
      <h2 className="ph">{tr("你心里那几个声音", "The voices in your head")}</h2>
      <Voices roles={roles} wonId={wonRole(thread, roles)} />
    </div>
  );
}

// ──────────────────────────────── shared bits ────────────────────────────────

/** Which voice won the last thing the twin said, by matching its conclusion against stances. */
function wonRole(thread: Thread | null, roles: Role[]): string | null {
  const spoken = [...(thread?.messages ?? [])]
    .reverse()
    .find((m) => m.kind === "said_by_twin");
  if (!spoken || spoken.kind !== "said_by_twin") return null;
  const said = spoken.text;
  const hit = roles.find((r) => r.stance && said.includes(r.stance));
  return hit?.id ?? null;
}

const PALETTE = ["#6fe3bd", "#9cc0ff", "#b9a6ff", "#f2c94c", "#f58aa0", "#7ad7f0"];
const faceColour = (i: number) => PALETTE[i % PALETTE.length];

function Icon({ name }: { name: "record" | "reset" | "send" | "mic" | "close" }) {
  const paths: Record<string, React.ReactNode> = {
    record: <path d="M3 13l3-4 3 3 4-7" />,
    reset: <path d="M3 8a5 5 0 1 1 1.6 3.7M3 5v3h3" />,
    close: <path d="m5 5 6 6M11 5l-6 6" />,
    send: <path d="M2.5 8L13.5 3 10 13.5 7.5 8.5z" />,
    mic: (
      <>
        <rect x="6" y="2.5" width="4" height="7" rx="2" />
        <path d="M3.8 7.6a4.2 4.2 0 0 0 8.4 0M8 11.8v1.7" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"
         strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

// ──────────────────────────────── status ────────────────────────────────

function Status({
  title,
  sub,
  stage,
}: {
  title: string;
  sub: string;
  stage: Stage | null;
}) {
  return (
    <div className="status">
      <h1>{title}</h1>
      <p>{sub}</p>
      {stage && (
        <span className={`stage-badge${stage.can_assert ? " grown" : ""}`} title={stageCopy(stage).description}>
          {stageCopy(stage).name}
        </span>
      )}
    </div>
  );
}

// ───────────────────────────────── registration ─────────────────────────────────

/** Kept for the tab's lifetime, so a reload or a hot update does not wipe what was typed. */

type Draft = {
  about: string;
  name: string;
  current: string;
  years: string;
  age: string;
  background: string;
  picks: Record<string, string>;
  quiet: string;
};

/**
 * One page, then talk.
 *
 * It was four screens -- who you are, four dilemmas, what you are on, when not to disturb --
 * before you could say a word to it, which is a form and not an introduction. Two things are
 * enough to start: what you do and what you are on. The rest is still here, folded, for
 * whoever wants to say more; and the twin asks for what it is missing in the conversation,
 * which is where a person would ask too.
 */
function Register({
  form,
  draftKey,
  busy,
  error,
  onDone,
}: {
  form: RegistrationForm;
  busy: boolean;
  error: string;
  draftKey: string;
  onDone: (draft: RegistrationDraft) => void;
}) {
  const [d, setD] = useState<Draft>(() => {
    const blank: Draft = {
      about: "", name: "", current: "", background: "", picks: {}, quiet: "",
      years: form.years_bands[2] ?? form.years_bands[0],
      age: form.age_bands[1] ?? form.age_bands[0],
    };
    try {
      return { ...blank, ...JSON.parse(sessionStorage.getItem(draftKey) || "{}") };
    } catch {
      return blank;
    }
  });
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    const next = { ...d, [k]: v };
    setD(next);
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(next));
    } catch {
      /* private mode: the draft just is not kept */
    }
  };

  function submit() {
    onDone({
      display_name: d.name.trim() || tr("我", "Me"),
      about: d.about.trim(),
      years_in_field: d.years,
      age_band: d.age,
      background: d.background.trim(),
      dilemmas: {},
      current_thing: d.current.trim(),
      quiet_text: d.quiet.trim(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  }

  return (
    <div className="tv2-ob-shell">
      <div className="tv2-ob-dots" aria-hidden="true">
        <span className="active" />
        <span />
      </div>
      <h1 className="tv2-ob-title">
        {tr("嗨，你来了。\n我们先认识一下。", "Hi there.\nLet's get to know each other.")}
      </h1>
      <p className="tv2-ob-sub">
        {tr(
          "告诉我怎么称呼你，以及你最近在忙什么，剩下的我们边聊边认识。",
          "Tell me what to call you and what you're working on — I'll learn the rest as we talk.",
        )}
      </p>

      <div className="tv2-ob-form">
        <label className="tv2-ob-label">{tr("怎么称呼你？", "What should I call you?")}</label>
        <input
          className="tv2-ob-input"
          value={d.name}
          onChange={(e) => set("name", e.target.value)}
          maxLength={24}
          placeholder={tr("你的名字，比如 Alex / 阿哲…", "Your name, e.g. Alex…")}
        />

        <label className="tv2-ob-label" style={{ marginTop: 18 }}>
          {tr("一句话说说你最近在做什么", "What are you focused on lately?")}
        </label>
        <div className="tv2-ob-chips">
          {form.field_suggestions.slice(0, 6).map((s) => (
            <button
              key={s}
              type="button"
              className="tv2-ob-chip"
              onClick={() => {
                const label = fieldLabel(s);
                set("about", d.about ? d.about + tr("，", ", ") + label : label);
              }}
            >
              {fieldLabel(s)}
            </button>
          ))}
        </div>
        <textarea
          className="tv2-ob-textarea"
          rows={3}
          value={d.about}
          onChange={(e) => set("about", e.target.value)}
          placeholder={tr(
            "比如：在做 AI 基础设施，最近在找种子轮投资人和早期合作方…",
            "e.g. Building an AI infrastructure product, looking for seed investors and early partners…",
          )}
        />
      </div>

      {error && <p className="err" role="alert">{error}</p>}

      <div className="tv2-ob-actions">
        <button
          type="button"
          className="tv2-ob-primary"
          disabled={busy || (!d.about.trim() && !d.name.trim())}
          onClick={() => {
            if (!d.about.trim() && d.name.trim()) {
              set("about", tr("正在探索新方向", "Exploring new projects"));
            }
            submit();
          }}
        >
          {busy ? tr("正在唤醒分身…", "Waking up your Twin…") : tr("继续 →", "Continue →")}
        </button>
      </div>
    </div>
  );
}

// ───────────────────────────── what it heard back ─────────────────────────────

function Login({
  busy,
  matches,
  onLogin,
  onPick,
}: {
  busy: boolean;
  matches: { twin_id: string; display_name: string }[];
  onLogin: (name: string) => void;
  onPick: (id: string) => void;
}) {
  const [name, setName] = useState("");
  return (
    <div className="login">
      <span className="login-head">{tr("打开已有分身（测试入口）", "Open an existing twin (test access)")}</span>
      <form
        className="login-row"
        onSubmit={(e) => {
          e.preventDefault();
          onLogin(name);
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24}
               aria-label={tr("分身名称", "Twin name")} placeholder={tr("输入分身名称", "Enter the twin’s name")} />
        <button className="primary" disabled={busy || !name.trim()}>{tr("打开分身", "Open twin")}</button>
      </form>
      {matches.length > 1 && (
        <div className="login-pick">
          <span className="gnote">{tr("有好几个同名的，选一个：", "Several share that name; pick one:")}</span>
          {matches.map((m) => (
            <button key={m.twin_id} onClick={() => onPick(m.twin_id)}>{m.display_name} · {m.twin_id}</button>
          ))}
        </div>
      )}
      <span className="login-or">{tr("或者新建一个", "Or create a new one")}</span>
    </div>
  );
}

function Retelling({
  made,
  busy,
  onStartOAuth,
  onUploadFiles,
  onEnter,
}: {
  made: TwinCreated;
  busy: boolean;
  onStartOAuth: (scope: string) => Promise<boolean>;
  onUploadFiles: (files: { name: string; text: string }[]) => Promise<void>;
  onEnter: (hasConnected: boolean) => void;
}) {
  const [connecting, setConnecting] = useState<string | null>(null);
  const [connectedLocal, setConnectedLocal] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const cards: {
    id: string;
    icon: string;
    titleZh: string;
    titleEn: string;
    descZh: string;
    descEn: string;
    kind: "oauth" | "upload" | "browser";
  }[] = [
    { id: "mail", icon: "✉️", titleZh: "Gmail", titleEn: "Gmail", descZh: "查找邮件，处理往来消息", descEn: "Read & reply to important emails", kind: "oauth" },
    { id: "calendar", icon: "📅", titleZh: "Google 日历", titleEn: "Google Calendar", descZh: "查询日程，安排每日计划", descEn: "Check schedule & plan your day", kind: "oauth" },
    { id: "gdrive", icon: "📁", titleZh: "Google Drive", titleEn: "Google Drive", descZh: "阅读云端文档，提炼重点", descEn: "Read cloud docs & extract notes", kind: "oauth" },
    { id: "git", icon: "🐙", titleZh: "GitHub", titleEn: "GitHub", descZh: "跟进代码仓库与研发进展", descEn: "Track repos, PRs & commits", kind: "oauth" },
    { id: "slack", icon: "💬", titleZh: "Slack", titleEn: "Slack", descZh: "查找讨论，整理团队消息", descEn: "Summarize channels & discussions", kind: "oauth" },
    { id: "notion", icon: "📝", titleZh: "Notion", titleEn: "Notion", descZh: "查找笔记，整理知识和想法", descEn: "Read pages, wikis & notes", kind: "oauth" },
    { id: "upload", icon: "📄", titleZh: "本地文档", titleEn: "Local Files", descZh: "上传 Markdown / TXT / 导出记录", descEn: "Upload MD, TXT, JSON or exports", kind: "upload" },
    { id: "browser", icon: "🌐", titleZh: "云端浏览器", titleEn: "Cloud Browser", descZh: "飞书 / X / LinkedIn 等网页直接登录", descEn: "Open Feishu, X or LinkedIn live", kind: "browser" },
  ];

  const handleCard = async (c: (typeof cards)[number]) => {
    if (c.kind === "upload") {
      fileRef.current?.click();
      return;
    }
    if (c.kind === "browser") {
      setConnectedLocal((prev) => (prev.includes("browser") ? prev : [...prev, "browser"]));
      return;
    }
    setConnecting(c.id);
    try {
      await onStartOAuth(c.id);
    } finally {
      setConnecting(null);
    }
  };

  return (
    <div className="tv2-ob-shell wide">
      <div className="tv2-ob-dots" aria-hidden="true">
        <span />
        <span className="active" />
      </div>
      <h1 className="tv2-ob-title center">
        {tr("我需要了解你，才能帮助你", "Connect what matters so I can help")}
      </h1>
      <p className="tv2-ob-sub center">
        {tr(
          "我会用你连接的数据构建专属记忆，随时都可以在对话里新增或断开。",
          "I use your connected sources to build your private memory. You can add or remove any anytime.",
        )}
      </p>
      {made.retelling.heard && (
        <p className="tv2-ob-heard">“{made.retelling.heard}”</p>
      )}

      <input
        ref={fileRef}
        type="file"
        multiple
        accept=".txt,.md,.markdown,.json,.eml,.mbox,.ics,.csv"
        hidden
        onChange={async (e) => {
          const list = e.target.files;
          if (!list || list.length === 0) return;
          setConnecting("upload");
          try {
            const files: { name: string; text: string }[] = [];
            for (const f of Array.from(list).slice(0, 8)) {
              files.push({ name: f.name, text: await f.text() });
            }
            await onUploadFiles(files);
            setConnectedLocal((prev) => (prev.includes("upload") ? prev : [...prev, "upload"]));
          } finally {
            setConnecting(null);
            if (fileRef.current) fileRef.current.value = "";
          }
        }}
      />

      <div className="tv2-ob-grid">
        {cards.map((c) => {
          const isDone = connectedLocal.includes(c.id);
          const isBusy = connecting === c.id;
          return (
            <div key={c.id} className={`tv2-ob-card${isDone ? " done" : ""}`}>
              <div className="tv2-ob-card-top">
                <span className="tv2-ob-card-ico" aria-hidden="true">{c.icon}</span>
                <div>
                  <strong>{tr(c.titleZh, c.titleEn)}</strong>
                  <span>{tr(c.descZh, c.descEn)}</span>
                </div>
              </div>
              <button
                type="button"
                className={`tv2-ob-card-btn${isDone ? " done" : ""}`}
                disabled={busy || isBusy}
                onClick={() => void handleCard(c)}
              >
                {isBusy
                  ? tr("正在打开…", "Opening…")
                  : isDone
                    ? tr("✓ 已就绪", "✓ Ready")
                    : c.kind === "upload"
                      ? tr("选择文件", "Upload")
                      : c.kind === "browser"
                        ? tr("启用", "Enable")
                        : tr("连接", "Connect")}
              </button>
            </div>
          );
        })}
      </div>

      <p className="tv2-ob-privacy">
        {tr(
          "你的数据会被加密，仅用于服务你，绝不会分享给他人。",
          "Your data is encrypted and used solely for your Twin — never shared.",
        )}
      </p>

      <div className="tv2-ob-actions center">
        <button
          type="button"
          className="tv2-ob-primary"
          disabled={busy}
          onClick={() => onEnter(connectedLocal.length > 0)}
        >
          {busy
            ? tr("正在进入分身…", "Opening your Twin…")
            : connectedLocal.length > 0
              ? tr("进入我的分身 →", "Enter my Twin →")
              : tr("先跳过，直接开始聊 →", "Skip for now & start chatting →")}
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────── the desk: 声音 ───────────────────────────────

function Voices({ roles, wonId }: { roles: Role[]; wonId: string | null }) {
  if (!roles.length) return <div className="empty">{tr("还没读出你的声音。", "No voices read yet.")}</div>;
  return (
    <div className="grants">
      <p className="gnote">
        {tr("这是我从你的介绍和日常对话里读出来的，不是我编的。每次开口前它们会吵一架，赢的那个就是它说出口的话。读错了就直接跟它说。", "I read these from your introduction and conversations; I didn't make them up. Before it speaks they argue, and the winner is what it says. If it's wrong, just tell it.")}
      </p>
      {roles.map((r, i) => (
        <article className={`scope${r.id === wonId ? " on" : ""}`} key={r.id}>
          <div className="srow">
            <b>
              <span className="face" style={{ background: faceColour(i) }} /> {r.label}
            </b>
            {r.id === wonId && <span className="sw on">{tr("刚才是它赢了", "Won just now")}</span>}
          </div>
          <p className="swhy">「{r.stance}」</p>
          {r.loud_when && <p className="snone">{tr("什么时候最大声：", "Loudest when: ")}{r.loud_when}</p>}
        </article>
      ))}
    </div>
  );
}
