import { lang, tr } from "../i18n";

/** Twin Backend v0.1. All calls use an authenticated same-origin gateway. */
export type Dilemma = {
  id: string;
  /** The situation, in the person's terms. Named `text` by the service; this said `question`,
   *  which typechecked against nothing and would have rendered as blank. */
  text: string;
  options: { id: string; label: string }[];
};
export type RegistrationForm = {
  copy: Record<string, string>;
  field_suggestions: string[];
  years_bands: string[];
  age_bands: string[];
  dilemmas: Dilemma[];
};
export type RegistrationDraft = {
  display_name: string;
  about: string;
  years_in_field?: string;
  age_band?: string;
  background?: string;
  dilemmas: Record<string, string>;
  current_thing?: string;
  quiet_text?: string;
  timezone: string;
};
export type TwinIdentity = {
  nostr_pubkey: string;
  npub: string;
  eth_address: string;
  chain_id: number | null;
  key_custody: string;
  wallet_state: string;
};
export type Stage = {
  level: number;
  name: string;
  can_assert: boolean;
  says: string;
  next_step?: string;
};
/** One of the voices this person argues with, read out of what they wrote at registration. */
export type Role = {
  id: string;
  label: string;
  /** Its position, in the same terms as the situation -- which is what the twin says when
   *  this one wins, so it is also how a reply can be traced back to a voice. */
  stance: string;
  loud_when: string;
};
export type Ontology = {
  twin_id: string;
  version: number;
  state: string;
  source: string;
  roles: Role[];
  permissions: { may_request: string[]; granted: string[]; never: string[] };
};
export type Retelling = {
  heard: string;
  roles: Role[];
  promise: string;
};
export type TwinCreated = {
  twin_id: string;
  identity: TwinIdentity;
  ontology_version: number;
  stage: Stage;
  review_at: string;
  retelling: Retelling;
  quiet_understood: string;
  quiet_hours: { from: string; to: string; days: number[] }[];
};
export type MaterialAsk = {
  ask_id: string;
  question: string;
  why: string;
  options: { id: string; label: string }[];
};
export type TickResult = {
  twin_id: string;
  spoke: unknown | null;
  reason?: string;
  stage: Stage;
  material_ask?: MaterialAsk;
};
/** One entry in the thread. The thread is built from the ledger, never from a display copy. */
export type InlinePersonItem = {
  id: string;
  name: string;
  roleZh?: string;
  roleEn?: string;
  org?: string;
  platform?: string;
  location?: string;
  email?: string | null;
  source_url?: string | null;
  evidenceZh?: string;
  evidenceEn?: string;
  warm?: string | null;
};
export type ProactiveCardItem = {
  id: string;
  kind: "radar" | "next_step" | "opportunity" | "brief" | string;
  badge?: string;
  title: string;
  why?: string;
  summary?: string;
  source_url?: string | null;
  action_label?: string;
  action_prompt?: string;
};
/** A button under an answer: open a page, connect an app, or open the cloud browser. */
export interface AgentInlineAction {
  type: "oauth" | "browser" | "link";
  scope?: string;
  url?: string;
  labelZh?: string;
  labelEn?: string;
  label?: string;
}
export function localZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
}
export type TwinActivity = {
  items: {
    id: string;
    kind: "task" | "note" | "sync";
    at: string;
    title?: string;
    scope?: string;
    count?: number;
    steps: string[];
    /** It stopped and needs the person to do something. */
    waiting: boolean;
    session_id?: string;
  }[];
  running: { id: string; name: string; at: string }[];
  followups: { id: string; title: string; due_at: string | null; status: string }[];
  /** Who has a message written for them that the person has not looked at. */
  drafts?: string[];
};
export type TwinGoal = {
  id: string;
  title: string;
  /** A day, YYYY-MM-DD. */
  due: string | null;
  steps: { id: string; title: string; done: boolean }[];
  status: "active" | "done" | "dropped";
};
export type GoalChange = {
  title?: string;
  /** "" takes the date away. */
  due?: string;
  status?: TwinGoal["status"];
  add_steps?: string[];
  done_steps?: string[];
  reopen_steps?: string[];
  remove_steps?: string[];
};
/** `start` is null for something that lasts the whole day. */
export type CalendarEvent = { id: string; title: string; start: string | null; end: string | null; place: string };
export type ChatSessionSummary = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  turns: number;
  main?: boolean;
};
export type ThreadMessage =
  /** `run_id` while it is being worked on; `interrupted` when the work was cut off for good. */
  | { kind: "said_by_user"; at: string; text: string; run_id?: string; interrupted?: boolean }
  /** A reply with nothing sealed behind it: there was no claim to make, or it was handed
   *  something it cannot open. Not a judgment, so it carries no stake, date or seal. */
  | {
      kind: "replied_by_twin";
      at: string;
      text: string;
      bubbles?: string[];
      why_not: string | null;
      people?: InlinePersonItem[] | null;
      people_query?: string | null;
      proactive_cards?: ProactiveCardItem[] | null;
      /** Buttons that belong to this answer (confirm on the exchange, connect an app). */
      actions?: AgentInlineAction[] | null;
      /** What it did before answering, in order. */
      steps?: string[] | null;
      /** Ids of the memories it had in front of it when it answered. */
      memories?: string[] | null;
    }
  | {
      kind: "said_by_twin";
      at: string;
      /** What it said, in its own words. The claim inside it is `conclusion`. */
      text: string;
      bubbles?: string[];
      /** The claim on its own. `text` carries the rule that fired, the claim, the stake, the
       *  basis, the date and the caveat in one paragraph, and read as one nobody can find the
       *  part that is the judgment. Lead with this; the rest belongs in the margin. */
      conclusion: string;
      judgment_id: string;
      tone: string;
      confidence: number;
      confidence_state: string;
      due_at: string | null;
      seal_hash: string;
      settlement: { outcome: string; correct: boolean; at: string } | null;
    }
  | {
      kind: "asked_by_twin";
      at: string;
      ask_id: string;
      text: string;
      why: string;
      options: string[];
      answer: string | null;
      answered_at: string | null;
      /** Per option, in order: what choosing it does. `point_repo` opens the repository
       *  prompt, `tell_me` hands the turn to the composer; anything else is a plain answer. */
      actions: (string | { id: string; label: string })[] | null;
    };
/** What it worked out during your quiet hours and could not say then. */
export type WhileAway = {
  count: number;
  /** The whole lead sentence, already written by the service. */
  lead: string;
  judgment_id: string;
  conclusion: string;
  confidence: number;
};
export type Thread = {
  twin_id: string;
  messages: ThreadMessage[];
  while_you_were_away: WhileAway | null;
  /** Judgments it made today and chose not to say. The silence is part of the record. */
  held_today: number;
  stage: Stage;
};
export type DomainRecord = {
  domain: string;
  judged: number;
  settled: number;
  correct: number;
  hit_rate: number | null;
  /** Of the ones it actually said out loud. Scoring only these is what rewards staying quiet. */
  spoke: { settled: number; correct: number; hit_rate: number | null };
  /** The counterweight: judgments it swallowed, and how many were right anyway. */
  held_back: { count: number; right_anyway: number; note: string };
  ece: number | null;
  calibration_state: "provisional" | "calibrated";
  curve: { raw: number; calibrated: number }[];
  qualified_to_advise: boolean;
  threshold: { min_settled: number; max_ece: number };
};
export type TwinRecord = {
  twin_id: string;
  stage: Stage;
  domains: DomainRecord[];
  /** Must be 0. Anything else means it let a commitment come due in silence. */
  overdue_unsettled: number;
};
/** One scope the twin may ask for, with the state of that ask. */
export type Scope = {
  id: string;
  label: string;
  why: string;
  /** How it gets this today, e.g. "导出的 .eml / .mbox", or "还没接上". */
  via?: string;
  /** What it reads under this scope, and what it never reads. Said on the grant screen. */
  will?: string;
  wont?: string;
  granted: boolean;
  /** What actually reads this scope today, or null. Null means granting it changes nothing,
   *  and the screen says so rather than letting a switch imply a reader that is not there. */
  observer: string | null;
  /** A live connection the twin fetches from itself, or null. Never carries the credential. */
  connection?: { account: string; synced_at: string | null; items: number; method?: string } | null;
};
/** What the connect screen sends. Which fields matter depends on the scope. */
export type ConnectBody = {
  scope: string;
  token?: string;
  provider?: string;
  host?: string;
  user?: string;
  password?: string;
  url?: string;
};
export type Grants = {
  twin_id: string;
  may_request: Scope[];
  /** Stated, never offered. There is no switch for these and the service refuses them. */
  never: { id: string; label: string }[];
  grants: { scope: string; granted_at: string; revoked_at: string | null }[];
};
/** One thing the twin has actually been shown. Not a grant (that is permission) and not a
 *  profile (that is what someone typed about themselves) -- this is what came through. */
export type Source = {
  context_id: string;
  at: string;
  /** mail | chat | docs | git | observed */
  kind: string;
  title: string;
  meta: string;
  /** The paragraph it kept. Everything it knows from this reading is in here. */
  summary: string;
  /** The words themselves, for the preview desk. */
  excerpt: string;
  learned: Learned[];
  /** For something it read up on by itself: the pages it read, so they can be checked. */
  links?: { title: string; url: string }[];
  facts: Record<string, unknown>;
};
/** One thing it learned from something it was shown. `quote` is always words on the page. */
export type Learned = {
  text: string;
  quote: string;
  about: "work" | "people" | "style";
  verdict: "right" | "wrong" | null;
};
/** Something it is reading in the background, or finished reading lately. */
export type Job = {
  job_id: string;
  /** read: something handed over · research: something it went to look up on the web */
  kind: "read" | "research";
  source: string;
  name: string;
  status: "reading" | "done" | "failed";
  started_at: string;
  finished_at: string | null;
  context_id: string | null;
  learned: number;
  error: string | null;
};
export type DigestItem = {
  text: string;
  index: number;
  confirmed: boolean;
  source: { context_id: string | null; kind: string; title: string };
};
/** What it learned today, built from the record -- nothing in it without a row behind it. */
export type Digest = {
  twin_id: string;
  day: string;
  headline: string;
  seen: string;
  skipped: string;
  groups: { about: string; head: string; items: DigestItem[] }[];
  unsure: DigestItem | null;
  total: number;
};
/** One thing in the sea (识海). Every node has evidence behind it; the page never invents one. */
export type SeaNode = {
  node_id: string;
  kind: string;
  label: string;
  summary: string;
  about: string;
  /** owner_said | owner_material | research | inferred | system */
  origin: string;
  /** candidate | active | dormant | archived, or a gap's open | studying | waiting | closed */
  state: string;
  /** 1 shallows .. 4 seabed, or "frontier" for a gap */
  layer: number | "frontier";
  q: number;
  s: number;
  e: number;
  stability: number;
  mentions: number;
  mastery: number | null;
  sealed: boolean;
  locked: boolean;
  region: string | null;
  evidence_count: number;
  attrs: Record<string, unknown>;
  created_at: string;
  updated_at?: string;
  last_mentioned_at: string | null;
};
export type SeaEdge = { src: string; dst: string; rel: string; weight: number; co_activations: number };
export type SeaStats = {
  nodes: number;
  by_origin: Record<string, number>;
  by_layer: Record<string, number>;
  by_kind: Record<string, number>;
  by_state: Record<string, number>;
  mastery: Record<string, number>;
  frontier: { open: number; closed: number; dropped: number };
  edges: number;
  values: { node_id: string; label: string; state: string }[];
};
export type Sea = {
  twin_id: string;
  nodes: SeaNode[];
  edges: SeaEdge[];
  regions: { name: string; size: number }[];
  stats: SeaStats;
  ontology_version: string;
};
export type SeaNodeDetail = SeaNode & {
  evidence: {
    level: string;
    quote: string;
    source_url: string | null;
    record: { speaker: string; channel: string; said_at: string; excerpt?: string | null; purged?: boolean } | null;
  }[];
  links: { rel: string; direction: "in" | "out"; node_id: string; label: string; kind: string; weight: number }[];
  history: { node_id: string; label: string; version: number }[];
};
export type Gap = {
  node_id: string;
  label: string;
  state: string;
  reason: string;
  priority: number;
  attempts: number;
  retry_after: string | null;
  ask_owner: boolean;
};
export type SeaTrace = {
  trace_id: string;
  query: string;
  audience: string;
  lit: { node_id: string; kind: string; label: string; activation: number; score: number; seed: boolean }[];
  chosen: string[];
  diagnosis: string | null;
  created_at: string;
};
export type SeaSnapshot = { day: string; stats: SeaStats };
export type SeaRuntime = {
  doing: { what: string; detail: string; since?: string };
  activity: { what: string; detail: string; at: string }[];
  last_consolidation: { at: string; change: { nodes: number; gaps_closed: number; gaps_open: number } } | null;
  study_today: { done: number; budget: number };
  frontier_top: Gap[];
  last_relearn?: {
    at: string; records: number; new_nodes: number; new_evidence: number; ontology: string;
  } | null;
  /** Hours uploaded text is kept in full; null keeps it. */
  keep_raw_hours?: number | null;
  /** Promises coming due in the next three days, soonest first. */
  promises_due?: { node_id: string; label: string; due_at: string | null }[];
};
/** A prediction of what the owner will do, written before they do it. Never a memory. */
export type Rehearsal = {
  rehearsal_id: string;
  situation: string;
  about_label: string | null;
  prediction: string;
  options: string[];
  confidence: number;
  basis: string[];
  due_at: string | null;
  state: "open" | "settled" | "expired";
  outcome: string | null;
  correct: boolean | null;
  settled_by: "owner" | "conversation" | null;
  created_at: string;
};
export type DecisionFeedback = {
  feedback_id: string;
  rehearsal_id: string;
  situation: string;
  prediction: string;
  choice: string;
  reason: string;
  created_at: string;
  source: "owner";
};
export type DecisionDraft = Pick<DecisionFeedback, "feedback_id" | "choice" | "reason">;

export type Rehearsals = {
  open: Rehearsal[];
  feedback?: DecisionFeedback[];
  settled: Rehearsal[];
  expired: number;
  stats: { settled: number; correct: number; accuracy: number | null; brier: number | null };
};
/** A kind of thing the twin noticed keeps coming up, drafted for the owner to adopt or not. */
export type TypeProposal = {
  id: string;
  name: string;
  label: string;
  hint: string;
  properties: { name: string; type: string }[];
  relations: { name: string; from: string; to: string }[];
  members: string[];
  member_labels: string[];
  status: "draft" | "accepted" | "rejected";
  proposed_at: string;
  moved?: number;
};
export type SeaTypes = {
  proposals: TypeProposal[];
  types: { name: string; label: string; hint: string; properties: { name: string; type: string }[] }[];
  ontology_version: string;
};
export type SeaAction =
  | "right" | "wrong" | "edit" | "delete" | "seal" | "unseal" | "confirm" | "drop" | "prioritize";
export class TwinRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export type TwinProfileData = {
  twin_id: string;
  display_name: string;
  identity: TwinIdentity;
  stage: Stage;
  profile: {
    about?: string | null;
    years_in_field?: string | null;
    age_band?: string | null;
    background?: string | null;
    current_thing?: string | null;
  };
  ontology_review: { due: boolean; at: string };
  daily_speak_cap: number;
};

export function twinClient({
  getToken,
  base = "/api/twin",
  fetcher = fetch,
}: {
  getToken: () => Promise<string | null>;
  base?: string;
  fetcher?: typeof fetch;
}) {
  if (!base.startsWith("/") || base.startsWith("//"))
    throw new Error("Twin gateway must be same-origin");
  async function requestResponse(path: string, init: RequestInit): Promise<Response> {
    const token = await getToken();
    if (!token) throw new TwinRequestError(tr("登录后继续", "Sign in to continue"), 401);
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    let response: Response;
    try {
      response = await fetcher(`${base}${path}`, { ...init, headers });
    } catch (error) {
      if (init.signal?.aborted || (error instanceof Error && error.name === "AbortError")) throw error;
      throw new TwinRequestError(tr("无法连接分身服务，请检查网络后重试。", "Could not reach the twin service. Check your connection and try again."), 503);
    }
    if (!response.ok) {
      // A 400/409/422 carries a sentence meant for the person (a wrong token, IMAP not on).
      let detail = "";
      if ([400, 409, 422].includes(response.status)) {
        try {
          const j = await response.json();
          if (typeof j?.detail === "string") detail = j.detail;
        } catch {
          /* not JSON: fall back to the generic line */
        }
      }
      if (detail) {
        const localized = lang() === "zh" && !/\p{Script=Han}/u.test(detail)
          ? tr("服务无法处理这次请求，请检查输入后重试。", detail)
          : detail;
        throw new TwinRequestError(localized, response.status);
      }
      throw new TwinRequestError(
        response.status === 501
          ? tr("服务暂时离线", "Service offline")
          : response.status === 401
            ? tr("登录已过期，请重新登录。", "Session expired. Sign in again.")
            : tr("操作未完成，请保留草稿后重试。", "Unable to finish. Keep your draft and try again."),
        response.status,
      );
    }
    return response;
  }

  async function request<T>(
    path: string,
    method = "GET",
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    const response = await requestResponse(path, {
      method,
      signal,
      ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
    });
    const type = response.headers.get("content-type") || "";
    if (!type.includes("application/json"))
      throw new TwinRequestError(tr("服务返回了无法读取的结果", "Unexpected response from the service"), 502);
    return response.json() as Promise<T>;
  }
  return {
    speech: (id: string, signal?: AbortSignal) =>
      request<{ transcribe: boolean; speak: boolean }>(
        `/v1/twins/${encodeURIComponent(id)}/speech`, "GET", undefined, signal,
      ),
    transcribe: async (id: string, audio: Blob, signal?: AbortSignal) => {
      const response = await requestResponse(
        `/v1/twins/${encodeURIComponent(id)}/speech/transcribe?language=${lang()}`,
        { method: "POST", headers: { "Content-Type": audio.type }, body: audio, signal },
      );
      return response.json() as Promise<{ text: string; asr_ms: number }>;
    },
    speak: async (id: string, text: string, signal?: AbortSignal) => {
      const response = await requestResponse(`/v1/twins/${encodeURIComponent(id)}/speech/speak`, {
        method: "POST", signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language: lang() }),
      });
      if (response.headers.get("content-type")?.split(";")[0] !== "audio/wav")
        throw new TwinRequestError(tr("语音服务未返回音频", "The speech service did not return audio"), 502);
      const timing = response.headers.get("server-timing")?.match(/tts;dur=([0-9.]+)/);
      return { audio: await response.blob(), ttsMs: timing ? Number(timing[1]) : null };
    },
    registrationForm: (signal?: AbortSignal) =>
      request<RegistrationForm>(
        "/v1/registration/form",
        "GET",
        undefined,
        signal,
      ),
    create: (draft: RegistrationDraft, signal?: AbortSignal) =>
      request<TwinCreated>("/v1/twins", "POST", draft, signal),
    get: (id: string, signal?: AbortSignal) =>
      request<TwinProfileData>(`/v1/twins/${encodeURIComponent(id)}`, "GET", undefined, signal),
    tick: (id: string, signal?: AbortSignal) =>
      request<TickResult>(
        `/v1/twins/${encodeURIComponent(id)}/tick`,
        "POST",
        { language: lang() },
        signal,
      ),
    tell: (id: string, text: string, signal?: AbortSignal) =>
      request<{
        twin_id: string;
        reply: string;
        /** The reply as the chat messages it was written as, in order. One to three. */
        bubbles?: string[];
        /** When it read something it was handed: the source to open on the desk. */
        opened?: string;
        /** When it was handed something to read: the background job reading it. */
        job?: Job;
        heard: string;
        ontology_version: number;
        rewrote_ontology: boolean;
      }>(`/v1/twins/${encodeURIComponent(id)}/tell`, "POST", { text, language: lang() }, signal),
    /** The voices, for the rail. The only place the ontology is visible on screen. */
    ontology: (id: string, signal?: AbortSignal) =>
      request<Ontology>(
        `/v1/twins/${encodeURIComponent(id)}/ontology`,
        "GET",
        undefined,
        signal,
      ),
    /** The conversation screen. Everything the twin wants is an ask, and asks live here. */
    messages: (id: string, signal?: AbortSignal, session?: string) =>
      request<Thread>(
        `/v1/twins/${encodeURIComponent(id)}/messages${session && session !== "main" ? `?session=${encodeURIComponent(session)}` : ""}`,
        "GET",
        undefined,
        signal,
      ),
    /** Multi-session list for this twin (all sessions share one 15D memory). */
    sessions: (id: string, signal?: AbortSignal) =>
      request<{ sessions: ChatSessionSummary[] }>(
        `/v1/twins/${encodeURIComponent(id)}/sessions`,
        "GET",
        undefined,
        signal,
      ),
    /** The single way to answer anything the twin asked, whatever kind of ask it was. */
    answerAsk: (askId: string, answer: string, signal?: AbortSignal) =>
      request<{ ask_id: string; accepted: boolean; effect: string | null }>(
        `/v1/asks/${encodeURIComponent(askId)}/answer`,
        "POST",
        { answer },
        signal,
      ),
    /** The track-record screen: settled counts, calibration, and what it held back. */
    record: (id: string, signal?: AbortSignal) =>
      request<TwinRecord>(
        `/v1/twins/${encodeURIComponent(id)}/record`,
        "GET",
        undefined,
        signal,
      ),
    digest: (id: string, refresh = false, signal?: AbortSignal) =>
      request<Digest>(
        `/v1/twins/${encodeURIComponent(id)}/digest${refresh ? "?refresh=true" : ""}`,
        "GET",
        undefined,
        signal,
      ),
    research: (id: string, topic?: string) =>
      request<{ twin_id: string; queued: boolean; job: Job; reply: string }>(
        `/v1/twins/${encodeURIComponent(id)}/research`,
        "POST",
        { topic: topic ?? null, language: lang() },
      ),
    jobs: (id: string, signal?: AbortSignal) =>
      request<{ twin_id: string; jobs: Job[] }>(
        `/v1/twins/${encodeURIComponent(id)}/jobs`,
        "GET",
        undefined,
        signal,
      ),
    markLearned: (id: string, contextId: string, index: number, verdict: "right" | "wrong") =>
      request<{ context_id: string; learned: Learned[] }>(
        `/v1/twins/${encodeURIComponent(id)}/learned`,
        "POST",
        { context_id: contextId, index, verdict },
      ),
    /** Everything it has actually been shown. The honest answer to "what does it know". */
    sources: (id: string, signal?: AbortSignal) =>
      request<{ twin_id: string; sources: Source[] }>(
        `/v1/twins/${encodeURIComponent(id)}/sources`,
        "GET",
        undefined,
        signal,
      ),
    /** Hand it a repository, by path on this machine or by clone URL. */
    addMaterial: (id: string, source: string, signal?: AbortSignal) =>
      request<{ read: string; reply: string; facts: Record<string, unknown> }>(
        `/v1/twins/${encodeURIComponent(id)}/material`,
        "POST",
        { source, language: lang() },
        signal,
      ),
    /** What it may ask for, what it has, and what it will never do. */
    grants: (id: string, signal?: AbortSignal) =>
      request<Grants>(
        `/v1/twins/${encodeURIComponent(id)}/grants`,
        "GET",
        undefined,
        signal,
      ),
    /** One scope per call. There is deliberately no way to express "allow everything". */
    setGrant: (id: string, scope: string, granted: boolean, signal?: AbortSignal) =>
      request<Grants>(
        `/v1/twins/${encodeURIComponent(id)}/grants`,
        "POST",
        { scope, granted },
        signal,
      ),
    /** Twins owned by this account, or local test twins in demo mode. */
    listTwins: () =>
      request<{ twins: { twin_id: string; display_name: string }[] }>("/v1/twins"),
    /** Connect a source so the twin fetches from it itself; checked at once, fetched after. */
    connect: (id: string, body: ConnectBody) =>
      request<Grants & { job?: Job }>(`/v1/twins/${encodeURIComponent(id)}/connect`, "POST", body),
    syncSource: (id: string, scope: string) =>
      request<Grants & { job?: Job }>(
        `/v1/twins/${encodeURIComponent(id)}/connect/${encodeURIComponent(scope)}/sync`, "POST"),
    activity: (id: string, signal?: AbortSignal) =>
      request<TwinActivity>(`/v1/twins/${encodeURIComponent(id)}/activity`, "GET", undefined, signal),
    /** Today's events where the person is; `events` is null without a Google calendar. */
    calendarToday: (id: string) =>
      request<{ events: CalendarEvent[] | null }>(
        `/v1/twins/${encodeURIComponent(id)}/calendar/today?tz=${encodeURIComponent(localZone())}`,
        "GET",
      ),
    /** `fresh` until the first goal is ever saved. */
    goals: (id: string) => request<{ goals: TwinGoal[]; fresh: boolean }>(`/v1/twins/${encodeURIComponent(id)}/goals`, "GET"),
    createGoal: (id: string, title: string, due: string | null) =>
      request<{ goal: TwinGoal }>(`/v1/twins/${encodeURIComponent(id)}/goals`, "POST", { title, due }),
    changeGoal: (id: string, goalId: string, change: GoalChange) =>
      request<{ goal: TwinGoal }>(
        `/v1/twins/${encodeURIComponent(id)}/goals/${encodeURIComponent(goalId)}`,
        "PATCH",
        change,
      ),
    setFollowup: (id: string, followupId: string, change: { status: "done" | "dismissed" } | { snooze_minutes: number }) =>
      request<unknown>(
        `/v1/twins/${encodeURIComponent(id)}/proactive/followups/${encodeURIComponent(followupId)}`,
        "PATCH",
        change,
      ),
    cardFeedback: (
      id: string,
      body: { card_id: string; verdict: "up" | "down" | "correct"; correction?: string; card_title?: string; card_kind?: string },
    ) => request<unknown>(`/v1/twins/${encodeURIComponent(id)}/proactive/feedback`, "POST", body),
    disconnect: (id: string, scope: string) =>
      request<Grants>(`/v1/twins/${encodeURIComponent(id)}/connect/${encodeURIComponent(scope)}`,
        "DELETE"),
    /** Files the browser read from a folder or file the person picked. */
    upload: (id: string, scope: string, name: string, files: { name: string; text: string }[]) =>
      request<Grants & { job?: Job }>(`/v1/twins/${encodeURIComponent(id)}/upload`, "POST",
        { scope, name, files }),
    /** The sea: every node with its layer, region and how much evidence is behind it. */
    sea: (id: string, archived = false, signal?: AbortSignal) =>
      request<Sea>(
        `/v1/twins/${encodeURIComponent(id)}/sea${archived ? "?archived=true" : ""}`,
        "GET",
        undefined,
        signal,
      ),
    seaNode: (id: string, nodeId: string, signal?: AbortSignal) =>
      request<SeaNodeDetail>(
        `/v1/twins/${encodeURIComponent(id)}/sea/nodes/${encodeURIComponent(nodeId)}`,
        "GET",
        undefined,
        signal,
      ),
    /** The owner's hand on a memory. Delete is real; everything else is kept as history. */
    correctNode: (id: string, nodeId: string, action: SeaAction, edit?: { label?: string; summary?: string }) =>
      request<{ node: SeaNode | null; deleted: boolean }>(
        `/v1/twins/${encodeURIComponent(id)}/sea/nodes/${encodeURIComponent(nodeId)}`,
        "PATCH",
        { action, ...(edit ?? {}) },
      ),
    frontier: (id: string, signal?: AbortSignal) =>
      request<{ twin_id: string; gaps: Gap[] }>(
        `/v1/twins/${encodeURIComponent(id)}/sea/frontier`,
        "GET",
        undefined,
        signal,
      ),
    /** "Go and learn this": a gap at the top of the frontier. */
    learn: (id: string, topic: string) =>
      request<{ twin_id: string; gap: { node_id: string; label: string; state: string } }>(
        `/v1/twins/${encodeURIComponent(id)}/sea/frontier`,
        "POST",
        { topic },
      ),
    seaTraces: (id: string, signal?: AbortSignal) =>
      request<{ twin_id: string; traces: SeaTrace[] }>(
        `/v1/twins/${encodeURIComponent(id)}/sea/traces?limit=10`,
        "GET",
        undefined,
        signal,
      ),
    seaSnapshots: (id: string, signal?: AbortSignal) =>
      request<{ twin_id: string; snapshots: SeaSnapshot[] }>(
        `/v1/twins/${encodeURIComponent(id)}/sea/snapshots`,
        "GET",
        undefined,
        signal,
      ),
    rehearsals: (id: string, signal?: AbortSignal) =>
      request<Rehearsals & { twin_id: string }>(
        `/v1/twins/${encodeURIComponent(id)}/sea/rehearsals`,
        "GET",
        undefined,
        signal,
      ),
    previewRehearsal: (id: string, situation: string) =>
      request<{ rehearsal_id: string }>(
        `/v1/twins/${encodeURIComponent(id)}/sea/rehearsals/preview`,
        "POST", { situation, language: lang() },
      ),
    confirmDecisionFeedback: (id: string, rehearsalId: string, draft: DecisionDraft) =>
      request<DecisionFeedback>(
        `/v1/twins/${encodeURIComponent(id)}/sea/rehearsals/${encodeURIComponent(rehearsalId)}/feedback`,
        "POST", { ...draft, confirmed: true },
      ),
    savePriceReplay: (id: string, feedbackId: string, point: 0 | 1 | 2, reason: string) =>
      request<DecisionFeedback>(
        `/v1/twins/${encodeURIComponent(id)}/sea/decision-feedback/price-replay`,
        "POST", { feedback_id: feedbackId, point, reason, language: lang(), confirmed: true },
      ),
    withdrawDecisionFeedback: async (id: string, feedbackId: string) => {
      await requestResponse(
        `/v1/twins/${encodeURIComponent(id)}/sea/decision-feedback/${encodeURIComponent(feedbackId)}`,
        { method: "DELETE" },
      );
    },
    /** The owner says how it actually went. This is the only thing that makes it learn. */
    settleRehearsal: (id: string, rehearsalId: string, correct: boolean, outcome = "") =>
      request<{ twin_id: string; rehearsal_id: string; state: string }>(
        `/v1/twins/${encodeURIComponent(id)}/sea/rehearsals/${encodeURIComponent(rehearsalId)}`,
        "POST",
        { correct, outcome },
      ),
    seaTypes: (id: string, signal?: AbortSignal) =>
      request<SeaTypes & { twin_id: string }>(
        `/v1/twins/${encodeURIComponent(id)}/sea/types`,
        "GET",
        undefined,
        signal,
      ),
    /** The owner adopts a drafted kind into their own sea, or turns it down for good. */
    decideType: (id: string, proposalId: string, action: "accept" | "reject") =>
      request<{ twin_id: string; proposal: TypeProposal }>(
        `/v1/twins/${encodeURIComponent(id)}/sea/types/${encodeURIComponent(proposalId)}`,
        "POST",
        { action },
      ),
    /** Learn everything kept again, with today's extractor. Runs in the background. */
    relearn: (id: string) =>
      request<{ twin_id: string; queued: boolean; reason?: string }>(
        `/v1/twins/${encodeURIComponent(id)}/sea/relearn`,
        "POST",
        {},
      ),
    /** What it is doing with its time right now. */
    runtime: (id: string, signal?: AbortSignal) =>
      request<SeaRuntime & { twin_id: string }>(
        `/v1/twins/${encodeURIComponent(id)}/runtime`,
        "GET",
        undefined,
        signal,
      ),
    /** An observer reporting a situation it saw. Not a message from the person. */
    observe: (
      input: { twin_id: string; state_text: string; features?: Record<string, unknown> },
      signal?: AbortSignal,
    ) => request<unknown>("/v1/contexts", "POST", input, signal),
    /** Persistent Letta-style Core Memory block. */
    coreMemory: (id: string, refresh = false, signal?: AbortSignal) =>
      request<CoreMemory>(
        `/v1/twins/${encodeURIComponent(id)}/profile/core${refresh ? "?refresh=true" : ""}`,
        "GET",
        undefined,
        signal,
      ),
    /** Standard 4-layer + 15-dimension Temporal Profile (P_t) projected at `asOf`. */
    temporalProfile: (id: string, asOf?: string, signal?: AbortSignal) =>
      request<TemporalProfile>(
        `/v1/twins/${encodeURIComponent(id)}/profile/temporal${asOf ? `?as_of=${encodeURIComponent(asOf)}` : ""}`,
        "GET",
        undefined,
        signal,
      ),
    /** Consciousness-driven Inner Thoughts queue & Speaking Drive Gate status. */
    thoughts: (id: string, signal?: AbortSignal) =>
      request<ThoughtsSummary>(
        `/v1/twins/${encodeURIComponent(id)}/thoughts`,
        "GET",
        undefined,
        signal,
      ),
    /** Submit owner reaction to an inner/proactive thought. */
    thoughtFeedback: (id: string, thoughtId: string, reaction: ThoughtReaction) =>
      request<{ twin_id: string; thought: InnerThought; policy: Record<string, unknown> }>(
        `/v1/twins/${encodeURIComponent(id)}/thoughts/${encodeURIComponent(thoughtId)}/feedback`,
        "POST",
        { reaction },
      ),
    /** Visitor-perspective recall preview governed by backend privacy willingness. */
    visitorRecall: (id: string, query: string, trust = 0.5) =>
      request<VisitorRecallResult>(
        `/v1/twins/${encodeURIComponent(id)}/recall?q=${encodeURIComponent(query)}&audience=visitor&trust=${trust}`,
        "GET",
      ),
  };
}

export type CoreMemory = {
  twin_id: string;
  revision: number;
  updated_at: string;
  mood_expires_at: string | null;
  identity: string | null;
  values: string[];
  projects: string[];
  tendencies: string[];
  conditional_rules: string[];
  mood: string | null;
  rendered_text: string;
};

export type TemporalProfileEntry = {
  key: string;
  value: unknown;
  node_id: string;
  kind: string;
  evidence_type: string;
  confidence: "high" | "medium" | "low";
  valid_from: string | null;
  valid_to: string | null;
  evidence: string[];
};

export type TemporalProfile = {
  person_id: string;
  cutoff: { as_of: string; ontology_version: string };
  dimensions: Record<string, Record<string, unknown>>;
  layers: {
    identity_attributes: TemporalProfileEntry[];
    long_term_dispositions: TemporalProfileEntry[];
    life_stage_attributes: TemporalProfileEntry[];
    situational_states: TemporalProfileEntry[];
  };
  state_at_cutoff: {
    emotion: string | null;
    stress: string | null;
    fatigue: string | null;
    urgency: string | null;
    relationship_state: string | null;
  };
  fill_stats: {
    filled_dimensions: string[];
    filled_count: number;
    total_dimensions: number;
    conditional_rules_count: number;
  };
};

export type ThoughtReaction = "engaged" | "helpful" | "ignored" | "dismissed" | "mute_topic";

export type InnerThought = {
  thought_id: string;
  stimulus: string;
  content: string;
  basis_nodes: string[];
  urgency: number;
  value: number;
  care: number;
  created_at: string;
  expires_at: string;
  state: string;
  route: "silent" | "gentle_queue" | "proactive_reach";
  drive_score: number;
  interruption_cost: number;
  reason: string;
};

export type ThoughtsSummary = {
  twin_id: string;
  silent: InnerThought[];
  gentle_queue: InnerThought[];
  proactive_ready: InnerThought[];
  surfaced: InnerThought[];
  gate: {
    quiet_hours: boolean;
    in_cooldown: boolean;
    effective_cooldown_minutes: number;
    consecutive_ignores: number;
    user_busy: boolean;
  };
  counts: {
    silent: number;
    gentle_queue: number;
    proactive_ready: number;
    surfaced: number;
  };
};

export type VisitorRecallResult = {
  query: string;
  audience: string;
  chosen: { node_id: string; kind: string; label: string; summary: string; hedge: string; q: number }[];
  withheld: { node_id: string; why: string; willingness: number }[];
  diagnosis: string | null;
};
