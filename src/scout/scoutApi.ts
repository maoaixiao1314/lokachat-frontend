import { grantEndpoint, reportEndpoint } from "./infraGrants";
export interface ScoutProfile {
  role: string;
  goal: string;
  recent_query: string;
  connection_domains: string[];
}

export interface ScoutDirectoryPerson {
  id: string;
  name: string;
  role: string;
  company: string;
  list_title: string;
  initials: string;
  linkedin: string;
  x: string;
  website: string;
  source: string;
  email: string;
  description: string;
  prior: string;
  contact_route: "email" | "linkedin" | "x" | "none";
  opener: string;
}

export interface ScoutCuratedList {
  id: string;
  title: string;
  count: number;
  preview_initials: string[];
}

export interface ScoutDirectoryResponse {
  profile: ScoutProfile;
  memory_count?: number;
  memory_hint?: string;
  total: number;
  lists: ScoutCuratedList[];
  people: ScoutDirectoryPerson[];
}

export interface ScoutConnectedSource {
  scope: string;
  account: string;
  synced_at?: string | null;
  item_count?: number;
}

export interface ScoutSourcesResponse {
  twin_id: string;
  memory_count: number;
  providers: Record<string, boolean>;
  connected: ScoutConnectedSource[];
}

export interface ScoutBrowserSession {
  session_id: string;
  twin_id: string;
  provider: string;
  status: string;
  current_url: string;
  live_view_url: string | null;
  needs_takeover_reason?: string | null;
  error?: string | null;
}

export interface OpenOAuthClientInfo {
  client: {
    client_id: string;
    name: string;
    description_en: string;
    description_zh: string;
  };
  scopes: {
    id: string;
    title_en: string;
    title_zh: string;
    desc_en: string;
    desc_zh: string;
  }[];
  twin: {
    twin_id: string;
    display_name: string;
    about: string;
    role: string;
    memory_count: number;
    is_blank: boolean;
  };
}

export interface WorldReport {
  record_id: string;
  created_at: string;
  text: string;
}

export interface OpenOAuthGrant {
  grant_id: string;
  client_id: string;
  client_name: string;
  twin_id: string;
  scopes: string[];
  created_at: string;
  updated_at: string;
}

export interface ScoutHardGate {
  id: string;
  label_en: string;
  label_zh: string;
  passed: boolean;
  detail: string;
}

export interface ScoutFptScore {
  fit: number;
  fit_reason: string;
  path: number;
  path_reason: string;
  timing: number;
  timing_reason: string;
  product: number;
  max_product: number;
}

export interface ScoutTenCheck {
  id: string;
  dim: string;
  passed: boolean;
  q: string;
}

export interface ScoutPlaybook {
  id: string;
  title_en: string;
  title_zh: string;
  recommended: boolean;
  confidence: "medium" | "uncertain";
  p_meet: number | null;
  p_second: number | null;
  p_deal: number | null;
  uncertain_label: string;
  bottleneck: string;
  opener_skeleton: string;
}

export interface ScoutEvidenceMatch {
  rank: string;
  id: string;
  name: string;
  role: string;
  company: string;
  initials: string;
  topic_tag: string;
  evidence: string;
  source_label: string;
  source_url: string;
  source_date: string;
  ask_first: string;
  why_match: { source: string; url: string; snippet: string }[];
  caveat: string;
  email: string;
  linkedin: string;
  x: string;
  website: string;
  contact_route: "email" | "linkedin" | "x" | "none";
  origin: "live" | "directory";
  warm_path?: string;
  gates_passed?: boolean;
  gates?: ScoutHardGate[];
  fpt?: ScoutFptScore;
  score_pct?: number;
  passed_checks?: number;
  total_checks?: number;
  dimensions?: Record<string, number>;
  ten_checks?: ScoutTenCheck[];
  playbooks?: ScoutPlaybook[];
}

export interface ScoutSearchResponse {
  query: string;
  summary_title: string;
  suggested_focus: string[];
  lead_note: string;
  bias_used?: string;
  best_matches: ScoutEvidenceMatch[];
  gated_out?: ScoutEvidenceMatch[];
  coverage_receipt?: {
    total_evaluated: number;
    passed_gates: number;
    gated_out_count: number;
    top_product: number;
    avg_score_pct: number;
  };
  related: ScoutDirectoryPerson[];
  trace: {
    found: number;
    reviewed: number;
    matches: number;
    elapsed_sec: number;
    sources: { source: string; found: number; status: string }[];
  };
}

export interface TwinV2Profile {
  owner_id: string;
  twin_name: string;
  role: string;
  bias: "evidence" | "demand" | "owner" | "balanced" | string;
  tone: "Brief" | "Warm" | "Direct" | string;
  goal: string;
  exclusions: string;
  onboarded: boolean;
  manual_links: Record<string, string>;
  feedback_prefs: Record<string, { good: number; bad: number }>;
  excluded_ids: string[];
  updated_at: string;
}

export interface TwinV2Similarity {
  similarity_pct: number;
  connected_count: number;
  training_steps_done: number;
  training_steps_total: number;
  traces_monitored: number;
  breakdown: Record<string, number>;
}

export interface TwinV2IntentCard {
  want: string;
  for_whom: string;
  success_looks_like: string;
  avoid: string;
  goal_type: string;
  horizon: string;
}

export interface TwinV2Intervention {
  id: string;
  category: string;
  title_en: string;
  title_zh: string;
  change_what_en: string;
  change_what_zh: string;
  impact_en: string;
  impact_zh: string;
  cost_en: string;
  cost_zh: string;
  fail_if_en: string;
  fail_if_zh: string;
  bias_override: string;
  query_append: string;
}

export interface TwinV2Bet {
  bet_id: string;
  owner_id: string;
  candidate_id: string;
  candidate_name: string;
  candidate_company: string;
  playbook_id: string;
  playbook_title: string;
  query: string;
  fpt: Partial<ScoutFptScore>;
  predictions: { p_meet?: number | null; p_second?: number | null; p_deal?: number | null };
  status: "locked" | "settled";
  outcome: string;
  outcome_reason: string;
  outcome_note: string;
  created_at: string;
  settled_at: string | null;
}

export interface TvExpert {
  id: string;
  name_zh: string;
  name_en: string;
  initials: string;
  domain: string;
  lens_zh: string;
  lens_en: string;
  accent: string;
  voice_pitch: number;
  voice_rate: number;
  custom?: boolean;
}

export interface TvTopic {
  id: string;
  title_zh: string;
  title_en: string;
  tag: string;
}

export interface TvChannelState {
  domain: string;
  domain_label_zh: string;
  domain_label_en: string;
  twin_name: string;
  memory_count: number;
  experts: TvExpert[];
  default_active_ids: string[];
  topics: TvTopic[];
}

export interface TvRoundtableTurn {
  speaker_id: string;
  speaker_name: string;
  speaker_role: string;
  initials: string;
  accent: string;
  voice_pitch: number;
  voice_rate: number;
  text: string;
}

export interface TwinV2StateResponse {
  twin_id: string;
  profile: TwinV2Profile;
  similarity: TwinV2Similarity;
  memory_count: number;
  intent_card: TwinV2IntentCard;
  interventions: TwinV2Intervention[];
  bets: TwinV2Bet[];
}

export interface ScoutRoomMessage {
  msg_id: string;
  sender: "owner" | "guest";
  sender_name: string;
  body: string;
  created_at: string;
}

export interface ScoutRoom {
  room_id: string;
  contact_id: string;
  contact_name: string;
  contact_role: string;
  contact_company: string;
  contact_email: string;
  contact_linkedin: string;
  contact_source: string;
  initials: string;
  guest_name: string;
  status: "waiting" | "active";
  owner_unread: number;
  created_at: string;
  updated_at: string;
  expires_at: string;
  last_message: string;
  messages: ScoutRoomMessage[];
  guest_token?: string;
  invite_fragment?: string;
}

const API_BASE = "/api/twin/v1/scout";

async function authHeaders(getToken?: () => Promise<string | null>): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (getToken) {
    const tok = await getToken().catch(() => null);
    if (tok && tok !== "via-proxy") headers.Authorization = `Bearer ${tok}`;
  }
  return headers;
}

export function createScoutApi(getToken?: () => Promise<string | null>) {
  return {
    async getDirectory(): Promise<ScoutDirectoryResponse> {
      const r = await fetch(`${API_BASE}/directory`, { headers: await authHeaders(getToken) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as ScoutDirectoryResponse;
    },

    async getSources(): Promise<ScoutSourcesResponse> {
      const r = await fetch(`${API_BASE}/sources`, { headers: await authHeaders(getToken) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as ScoutSourcesResponse;
    },

    async connectSource(scope: string): Promise<{ configured: boolean; url: string | null; error?: string | null }> {
      const r = await fetch(`${API_BASE}/sources/${encodeURIComponent(scope)}/connect`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ return_origin: window.location.origin }),
      });
      if (!r.ok) return { configured: false, url: null, error: `HTTP ${r.status}` };
      return (await r.json()) as { configured: boolean; url: string | null; error?: string | null };
    },

    async saveProfile(body: Partial<ScoutProfile>): Promise<ScoutProfile> {
      const r = await fetch(`${API_BASE}/profile`, {
        method: "PUT",
        headers: await authHeaders(getToken),
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as { profile: ScoutProfile };
      return data.profile;
    },

    async search(query: string, signal?: AbortSignal, bias?: string): Promise<ScoutSearchResponse> {
      const r = await fetch(`${API_BASE}/search`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ query, bias: bias || "" }),
        signal,
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as ScoutSearchResponse;
    },

    async listRooms(): Promise<{ rooms: ScoutRoom[]; unread: number }> {
      const r = await fetch(`${API_BASE}/rooms`, { headers: await authHeaders(getToken) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as { rooms: ScoutRoom[]; unread: number };
    },

    async createOrSendRoom(
      contact: {
        id: string;
        name: string;
        role?: string;
        company?: string;
        email?: string;
        linkedin?: string;
        source?: string;
      },
      message: string,
      ownerName = "You",
    ): Promise<ScoutRoom> {
      const r = await fetch(`${API_BASE}/rooms`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ contact, message, owner_name: ownerName }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as { room: ScoutRoom };
      return data.room;
    },

    async getRoom(roomId: string): Promise<ScoutRoom> {
      const r = await fetch(`${API_BASE}/rooms/${encodeURIComponent(roomId)}`, {
        headers: await authHeaders(getToken),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as { room: ScoutRoom };
      return data.room;
    },

    async sendOwnerMessage(roomId: string, body: string, senderName = "You"): Promise<ScoutRoom> {
      const r = await fetch(`${API_BASE}/rooms/${encodeURIComponent(roomId)}/messages`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ body, sender_name: senderName }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as { room: ScoutRoom };
      return data.room;
    },

    async deleteRoom(roomId: string): Promise<void> {
      const r = await fetch(`${API_BASE}/rooms/${encodeURIComponent(roomId)}`, {
        method: "DELETE",
        headers: await authHeaders(getToken),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    },

    async startBrowser(twinId: string, url: string): Promise<ScoutBrowserSession> {
      const r = await fetch(`/api/twin/v1/twins/${encodeURIComponent(twinId)}/browser/session`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ url }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as { session: ScoutBrowserSession };
      return data.session;
    },

    async browserAction(
      twinId: string,
      action: "navigate" | "takeover_start" | "takeover_resume" | "close",
      url?: string,
    ): Promise<ScoutBrowserSession> {
      const r = await fetch(`/api/twin/v1/twins/${encodeURIComponent(twinId)}/browser/action`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ action, url }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as { session: ScoutBrowserSession };
      return data.session;
    },

    async closeBrowser(twinId: string): Promise<void> {
      await fetch(`/api/twin/v1/twins/${encodeURIComponent(twinId)}/browser/session`, {
        method: "DELETE",
        headers: await authHeaders(getToken),
      }).catch(() => undefined);
    },

    async getOAuthClientInfo(clientId: string, redirectUri: string, scope: string): Promise<OpenOAuthClientInfo> {
      const qs = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, scope });
      const r = await fetch(`${API_BASE}/oauth-apps/client-info?${qs.toString()}`, {
        headers: await authHeaders(getToken),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(String((err as { detail?: string }).detail || `HTTP ${r.status}`));
      }
      return (await r.json()) as OpenOAuthClientInfo;
    },

    async approveOAuth(body: {
      client_id: string;
      redirect_uri: string;
      scope: string;
      state: string;
      code_challenge?: string;
      quick_name?: string;
      quick_about?: string;
    }): Promise<{ code: string; redirect_url: string }> {
      const r = await fetch(`${API_BASE}/oauth-apps/authorize`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as { code: string; redirect_url: string };
    },

    async recentReports(): Promise<{ twin_id: string; reports: WorldReport[] } | null> {
      if (import.meta.env.VITE_INFRA_GRANTS !== "1") return null;
      const headers = await authHeaders(getToken);
      const r = await fetch(reportEndpoint(headers), { headers, cache: "no-store", redirect: "error" });
      if (!r.ok) throw new Error("Reports unavailable");
      return r.json();
    },

    async listOAuthGrants(): Promise<OpenOAuthGrant[]> {
      const headers = await authHeaders(getToken);
      const r = await fetch(grantEndpoint(import.meta.env.VITE_INFRA_GRANTS === "1", headers), {
        headers, cache: "no-store", redirect: "error",
      });
      if (!r.ok) return [];
      const data = (await r.json()) as { grants?: OpenOAuthGrant[] };
      return data.grants || [];
    },

    async revokeOAuthGrant(grantId: string): Promise<void> {
      const headers = await authHeaders(getToken);
      const r = await fetch(grantEndpoint(import.meta.env.VITE_INFRA_GRANTS === "1", headers, grantId), {
        method: "DELETE", headers, redirect: "error",
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    },

    async getV2State(): Promise<TwinV2StateResponse> {
      const r = await fetch(`${API_BASE}/v2/state`, { headers: await authHeaders(getToken) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as TwinV2StateResponse;
    },

    async updateV2Profile(patch: Partial<TwinV2Profile>): Promise<TwinV2StateResponse> {
      const r = await fetch(`${API_BASE}/v2/profile`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify(patch),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as TwinV2StateResponse;
    },

    async getV2Intent(query: string): Promise<{ intent_card: TwinV2IntentCard; interventions: TwinV2Intervention[] }> {
      const r = await fetch(`${API_BASE}/v2/intent`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ query }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as { intent_card: TwinV2IntentCard; interventions: TwinV2Intervention[] };
    },

    async sendV2Feedback(body: {
      candidate_id: string;
      verdict: "useful" | "not_useful";
      tags?: string[];
      exclude?: boolean;
    }): Promise<{ ok: boolean; profile: TwinV2Profile }> {
      const r = await fetch(`${API_BASE}/v2/feedback`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as { ok: boolean; profile: TwinV2Profile };
    },

    async lockV2Bet(body: {
      candidate_id: string;
      candidate_name: string;
      candidate_company: string;
      playbook_id: string;
      playbook_title: string;
      query: string;
      fpt: Partial<ScoutFptScore>;
      predictions: { p_meet?: number | null; p_second?: number | null; p_deal?: number | null };
    }): Promise<{ bet: TwinV2Bet }> {
      const r = await fetch(`${API_BASE}/v2/bets`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as { bet: TwinV2Bet };
    },

    async settleV2Bet(
      betId: string,
      body: { outcome: "met" | "second_meeting" | "closed" | "declined" | "no_reply"; reason?: string; note?: string },
    ): Promise<{ bet: TwinV2Bet }> {
      const r = await fetch(`${API_BASE}/v2/bets/${encodeURIComponent(betId)}/settle`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as { bet: TwinV2Bet };
    },

    async getTvChannel(): Promise<TvChannelState> {
      const r = await fetch(`${API_BASE}/tv/channel`, { headers: await authHeaders(getToken) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as TvChannelState;
    },

    async summonTvExpert(prompt: string, domain: string): Promise<{ expert: TvExpert }> {
      const r = await fetch(`${API_BASE}/tv/summon`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ prompt, domain }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as { expert: TvExpert };
    },

    async runTvRoundtable(
      body: {
        topic: string;
        user_message?: string;
        active_agents: TvExpert[];
        history: { speaker: string; text: string }[];
        lang: string;
      },
      signal?: AbortSignal,
    ): Promise<{ topic: string; turns: TvRoundtableTurn[]; find_people_query: string; used_llm: boolean }> {
      const r = await fetch(`${API_BASE}/tv/roundtable`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify(body),
        signal,
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as {
        topic: string;
        turns: TvRoundtableTurn[];
        find_people_query: string;
        used_llm: boolean;
      };
    },
  };
}

/** Public guest endpoints — zero Privy login required, strictly authorized by guest_token. */
export async function fetchPublicGuestRoom(roomId: string, token: string): Promise<ScoutRoom> {
  const r = await fetch(
    `${API_BASE}/public/rooms/${encodeURIComponent(roomId)}?token=${encodeURIComponent(token)}`,
  );
  if (!r.ok) throw new Error(r.status === 404 ? "invalid_invite" : `HTTP ${r.status}`);
  const data = (await r.json()) as { room: ScoutRoom };
  return data.room;
}

export async function postPublicGuestMessage(
  roomId: string,
  token: string,
  body: string,
  guestName?: string,
): Promise<ScoutRoom> {
  const r = await fetch(`${API_BASE}/public/rooms/${encodeURIComponent(roomId)}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ body, token, sender_name: guestName || "" }),
  });
  if (!r.ok) throw new Error(r.status === 404 ? "invalid_invite" : `HTTP ${r.status}`);
  const data = (await r.json()) as { room: ScoutRoom };
  return data.room;
}

/** Parse `#join=<room_id>.<guest_token>` from URL hash cleanly. */
export function parseJoinHash(hash: string): { roomId: string; token: string } | null {
  const h = (hash || "").trim();
  if (!h.startsWith("#join=")) return null;
  const raw = h.slice(6).trim();
  const dot = raw.indexOf(".");
  if (dot <= 0 || dot >= raw.length - 1) return null;
  return { roomId: decodeURIComponent(raw.slice(0, dot)), token: decodeURIComponent(raw.slice(dot + 1)) };
}

/** Privacy-preserving local CSV parser for LinkedIn Connections.csv / Profile.csv (extracts company names only). */
export function extractCompaniesFromCsv(csvText: string): string[] {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim());
  const companies = new Set<string>();
  let compIdx = -1;
  for (let i = 0; i < Math.min(lines.length, 250); i++) {
    const cols = lines[i].split(",").map((c) => c.replace(/^"|"$/g, "").trim());
    if (compIdx === -1) {
      const found = cols.findIndex((c) => /^company|organization|employer$/i.test(c));
      if (found >= 0) compIdx = found;
      continue;
    }
    const val = cols[compIdx];
    if (val && val.length >= 2 && val.length <= 60) {
      companies.add(val);
    }
  }
  return Array.from(companies).slice(0, 80);
}
