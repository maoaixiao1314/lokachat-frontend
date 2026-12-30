/**
 * platform.ts — Hybrid Standalone Direct-API + Optional loka-platform Client
 *
 * - Runs 100% standalone using user's direct LLM API key (OpenAI / OpenRouter / DeepSeek /
 *   Anthropic / Gemini / Ollama), real WebCrypto SHA-256 local Trust Passport ledger (starting at 0),
 *   and real browser WebSocket Nostr relays.
 * - Automatically enhances with SQLite WAL persistence, W(q,t) World Compiler, email delivery,
 *   and SSE/WebRTC signaling whenever a loka-platform server is reachable (default /api/platform
 *   or user-configured Server URL).
 * - Zero fabricated replies, zero fabricated accounts, zero fabricated balances.
 */

import {
  fetchUpstreamAgentSkill,
  type AgentSourceKind,
  type ExternalAgentProtocol,
} from './agentRuntime';
import {
  callDirectLlm,
  hasConfiguredDirectLlm,
  requestDirectOpenAiTts,
  type DirectHistoryTurn,
} from './directLlm';
import {
  listStandalonePeople,
  resolveStandalonePortraitUrl,
  scoreStandalonePeople,
} from './standalonePeople';
import { buildMailtoUrl, buildStandaloneOutreach } from './standaloneOutreach';

const DEFAULT_PLATFORM_BASE = '/api/platform';
const JOURNEY_KEY = 'loka.web.journey.v1';
export const BYOK_STORAGE_KEY = 'lokachat_byok_v2';
export const SERVER_URL_STORAGE_KEY = 'lokachat_server_url_v1';
export const TWIN_TRAINING_STORAGE_KEY = 'lokachat_twin_training_v1';
const LEGACY_TWIN_TRAINING_KEY = 'loka.twin.training.v1';
const STANDALONE_PASSPORT_KEY = 'lokachat_standalone_passport_v1';
const STANDALONE_PERMS_KEY = 'lokachat_standalone_perms_v1';
const STANDALONE_TRAINING_KEY = TWIN_TRAINING_STORAGE_KEY;

let lastBackendReachable: boolean | null = null;

function isStaticStandaloneHost(): boolean {
  if (typeof window === 'undefined') return false;
  return /(github\.io|pages\.dev|netlify\.app|vercel\.app)$/i.test(window.location.hostname);
}

export function shouldSkipBackendCalls(): boolean {
  if (lastBackendReachable === false) return true;
  if (isStaticStandaloneHost() && !readServerUrl()) return true;
  return false;
}

export function getLastBackendReachable(): boolean | null {
  return lastBackendReachable;
}

export function setLastBackendReachable(val: boolean | null) {
  lastBackendReachable = val;
}

export function readServerUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(SERVER_URL_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function writeServerUrl(url: string) {
  if (typeof window === 'undefined') return;
  try {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean) {
      window.localStorage.setItem(SERVER_URL_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(SERVER_URL_STORAGE_KEY);
    }
    lastBackendReachable = null;
  } catch {
    // ignore storage errors
  }
}

export function getPlatformBase(): string {
  const custom = readServerUrl();
  return custom ? custom.replace(/\/+$/, '') : DEFAULT_PLATFORM_BASE;
}

export interface ByokConfig {
  provider: '' | 'openai' | 'openai_compatible' | 'anthropic' | 'gemini' | 'ollama';
  apiKey: string;
  baseUrl: string;
  model: string;
  tavilyApiKey?: string;
  serperApiKey?: string;
  braveApiKey?: string;
}

export function readByokConfig(): ByokConfig {
  const empty: ByokConfig = {
    provider: '',
    apiKey: '',
    baseUrl: '',
    model: '',
    tavilyApiKey: '',
    serperApiKey: '',
    braveApiKey: '',
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<ByokConfig>;
    return {
      provider:
        parsed.provider === 'openai' ||
        parsed.provider === 'openai_compatible' ||
        parsed.provider === 'anthropic' ||
        parsed.provider === 'gemini' ||
        parsed.provider === 'ollama'
          ? parsed.provider
          : '',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '',
      model: typeof parsed.model === 'string' ? parsed.model : '',
      tavilyApiKey: typeof parsed.tavilyApiKey === 'string' ? parsed.tavilyApiKey : '',
      serperApiKey: typeof parsed.serperApiKey === 'string' ? parsed.serperApiKey : '',
      braveApiKey: typeof parsed.braveApiKey === 'string' ? parsed.braveApiKey : '',
    };
  } catch {
    return empty;
  }
}

export function writeByokConfig(cfg: ByokConfig) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

function getStoredSessionToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(JOURNEY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { sessionToken?: string };
    return typeof parsed.sessionToken === 'string' && parsed.sessionToken.trim()
      ? parsed.sessionToken.trim()
      : null;
  } catch {
    return null;
  }
}

export interface PlatformHealth {
  ok: boolean;
  status: string;
  backend?: string;
  ontologyVersion?: string;
  peopleCount?: number;
  latencyMs?: number;
}

export interface PlatformPerson {
  key: string;
  name: string;
  role: string;
  org: string;
  domain?: string;
  avatarUrl: string;
  bio: string;
  companyDescription?: string;
  linkedinUrl?: string;
  twitterUrl?: string;
  redditUrl?: string;
  sourcePlatform?: 'corpus' | 'x' | 'linkedin' | 'reddit' | 'github';
  discoveryMode?: string;
  evidenceSnippet?: string;
  matchPct: number;
  passedChecks: number;
  totalChecks: number;
  reasons: string[];
  tags?: string[];
  githubRepo?: string;
  githubUrl?: string;
  starsLabel?: string;
  agentTier?: 'legend' | 'titan' | 'github_agent';
  agentSourceKind?: AgentSourceKind;
  upstreamSkillUrl?: string;
  hfModelId?: string;
  hfUrl?: string;
  externalEndpointUrl?: string;
  externalProtocol?: ExternalAgentProtocol;
  externalApiKey?: string;
  externalModel?: string;
  fromBackend: boolean;
}

export interface PlatformNostrEventPayload {
  id: string;
  pubkey: string;
  npub?: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
  meta?: Record<string, unknown>;
  room_id?: string;
  sender_name?: string;
  cipher?: string;
  sig_mode?: string;
}

export interface IncomingCallPayload {
  callId: string;
  callerKey?: string;
  callerName: string;
  callerRole: string;
  callerOrg: string;
  callerAvatar: string;
  calleeUserId: string;
  ideaId?: string;
  ideaTitle: string;
  roomId: string;
  status: 'ringing' | 'accepted' | 'declined' | 'cancelled' | 'ended';
  createdAt?: string | number;
  e2ee?: boolean;
  fromBackend?: boolean;
}

export interface CallSignalPayload {
  signal_id: string;
  call_id: string;
  seq?: number;
  sender_id: string;
  target_id: string;
  signal_type: 'offer' | 'answer' | 'ice';
  payload: Record<string, unknown>;
  created_at?: string;
}

export interface CallInviteRequest {
  callee_id?: string;
  callee_user_id?: string;
  caller_key?: string;
  caller_name: string;
  caller_role?: string;
  caller_org?: string;
  avatar_url?: string;
  caller_avatar?: string;
  topic?: string;
  idea_id?: string;
  idea_title?: string;
  room_id?: string;
}

export interface CallStreamHandlers {
  onIncoming?: (call: IncomingCallPayload) => void;
  onAccepted?: (call: IncomingCallPayload) => void;
  onDeclined?: (call: IncomingCallPayload) => void;
  onCancelled?: (call: IncomingCallPayload) => void;
  onEnded?: (call: IncomingCallPayload) => void;
  onSignal?: (signal: CallSignalPayload) => void;
  onConnectionChange?: (connected: boolean) => void;
}

export interface AuthAccount {
  account_id: string;
  email: string;
  name?: string;
  twin_name?: string;
  phone?: string;
  phone_verified?: boolean;
  phone_verified_at?: string;
}

export interface AuthSendCodeResult {
  ok: boolean;
  email: string;
  devCode?: string;
  deliveryStatus?: string;
  deliveryMode?: string;
  fallbackReason?: string;
  fromBackend: boolean;
  error?: string;
}

export interface SmsAuthSendResult {
  ok: boolean;
  email: string;
  phone: string;
  maskedPhone?: string;
  provider?: string;
  devCode?: string;
  deliveryStatus?: 'sent' | 'dev_fallback' | string;
  expiresInSec?: number;
  fromBackend: boolean;
  error?: string;
}

export interface AuthVerifyResult {
  ok: boolean;
  accountId: string;
  email: string;
  phone?: string;
  phoneVerified?: boolean;
  phoneVerifiedAt?: string;
  username?: string;
  twinName?: string;
  twinId?: string;
  sessionToken?: string;
  account?: AuthAccount;
  fromBackend: boolean;
  error?: string;
}

export interface AuthTwinUpdateResult {
  ok: boolean;
  twinName: string;
  twinId: string;
  accountId?: string;
  fromBackend: boolean;
  error?: string;
}

export interface EmailInviteRecipient {
  key?: string;
  name: string;
  org?: string;
  role?: string;
  email?: string;
  domain?: string;
  bio?: string;
  company_description?: string;
  twitter_url?: string;
  linkedin_url?: string;
}

export interface EmailInviteRequest {
  room_id: string;
  topic: string;
  idea_id?: string;
  sender_name: string;
  sender_email?: string;
  twin_name: string;
  invite_url: string;
  recipients: EmailInviteRecipient[];
}

export type InviteChannelKey = 'email' | 'x' | 'linkedin';

export interface InviteChannelReach {
  channel: InviteChannelKey;
  label: string;
  reach_rate_pct: number;
  available: boolean;
  target: string;
  handle: string;
  rationale: string;
}

export interface EmailInviteRecord {
  invite_id: string;
  accept_token?: string;
  recipient_key: string;
  name: string;
  org: string;
  email: string;
  status: 'sent' | 'queued' | 'simulated';
  delivery_status: string;
  delivery_mode?: string;
  subject: string;
  body_preview: string;
  inviteUrl: string;
  sentAt: string;
  best_channel: InviteChannelKey;
  dual_send_email_fallback: boolean;
  channels: InviteChannelReach[];
  x_dm: string;
  x_url: string;
  linkedin_dm: string;
  linkedin_url: string;
  mailto_url: string;
  evolutionRound?: number;
  llmEvolved?: boolean;
}

export type DispatchedInviteItem = EmailInviteRecord;

export interface EmailInviteResponse {
  ok: boolean;
  delivery_status: string;
  subject: string;
  inviteUrl: string;
  dispatched: EmailInviteRecord[];
  fromBackend: boolean;
  error?: string;
}

export interface TwinTrainingEntry {
  id: string;
  twinName: string;
  accountId?: string;
  topic: string;
  ideaId?: string;
  roomId?: string;
  source: 'user' | 'twin' | 'agent';
  speakerName: string;
  conclusion: string;
  createdAt: string;
  syncedBackend?: boolean;
}

export interface SaveTwinTrainingRequest {
  account_id?: string;
  twin_name: string;
  topic: string;
  idea_id?: string;
  room_id?: string;
  source: 'user' | 'twin' | 'agent';
  speaker_name: string;
  conclusion: string;
}

export interface SystemIntegrationsStatus {
  ok: boolean;
  database: { ok: boolean; engine: string; path: string; journal_mode: string };
  world_compiler: { ok: boolean; ontology_version: string; backend: string };
  llm: {
    configured: boolean;
    active_provider: string | null;
    available_models: string[];
    providers: {
      openai: { configured: boolean; base_url: string; default_model: string };
      anthropic: { configured: boolean; default_model: string };
      gemini: { configured: boolean; default_model: string };
      ollama: { configured: boolean; reachable: boolean; base_url: string; models: string[] };
    };
  };
  email: { configured: boolean; provider: string | null };
  tts: { configured: boolean; providers: string[] };
  nostr_relays: string[];
  webrtc_signaling: { ok: boolean; mode: string };
}

export interface WorldModelSummary {
  scenario_id: string;
  query_id: string;
  task_type: string;
  targets: string[];
  entity_count: number;
  relation_count: number;
  entities: string[];
  causal_slice: unknown[];
  omega_version: string;
  state_snapshot_hash: string;
  world_manifest_hash: string;
}

export interface PersistedRoomMessage {
  message_id: string;
  room_id: string;
  sender_key: string;
  sender_name: string;
  role: 'user' | 'assistant' | string;
  content: string;
  provider: string;
  model: string;
  nostr_event_id: string;
  created_at: string;
}

export interface CreateRoomResult {
  ok: boolean;
  roomId: string;
  worldManifestHash: string;
  worldModelSummary?: WorldModelSummary;
  storageMode?: 'sqlite' | 'standalone_local';
  error?: string;
}

export interface ChatTurnResult {
  ok: boolean;
  mode?: 'backend' | 'direct_api';
  executionSource?: 'external_endpoint' | 'github_skill' | 'hf_weights' | 'backend' | 'direct_api';
  loadedSkillUrl?: string;
  loadedSkillRepo?: string;
  loadedSkillChars?: number;
  externalAgentHost?: string;
  hfModelId?: string;
  code?: 'LLM_NOT_CONFIGURED' | 'LLM_UPSTREAM_ERROR' | 'BACKEND_UNREACHABLE' | string;
  detail?: string;
  userMessage?: PersistedRoomMessage;
  replyMessage?: PersistedRoomMessage;
  provider?: string;
  model?: string;
  latencyMs?: number;
}

export interface TwinPermissionsResponse {
  ok: boolean;
  account_id: string;
  scopes: Record<string, boolean>;
  actions: Record<string, boolean>;
  updated_at: string | null;
  storageMode?: 'sqlite' | 'standalone_local';
  error?: string;
}

export type CommitmentVerificationStatus =
  | 'fulfilled_on_time'
  | 'fulfilled_late'
  | 'disputed'
  | 'defaulted';

export interface PassportCommitment {
  commitment_id: string;
  account_id: string;
  counterparty: string;
  amount_usd: number;
  criterion: string;
  due_date: string;
  status: 'open' | CommitmentVerificationStatus;
  predicted_prob: number;
  prev_hash: string;
  digest_sha256: string;
  created_at: string;
  resolved_at: string | null;
}

export interface TrustPassportLedger {
  account_id: string;
  tier: number;
  credit_limit_usd: number;
  single_tx_cap_usd: number;
  base_credit_limit_usd: number;
  verified_volume_usd: number;
  total_commitments: number;
  open_commitments: number;
  fulfilled_count: number;
  fulfilled_on_time_count: number;
  fulfilled_late_count: number;
  disputed_count: number;
  defaulted_count: number;
  on_time_streak: number;
  unique_counterparties: number;
  brier_score: number | null;
  chain_head_hash: string;
  commitments: PassportCommitment[];
}

const ASSET_BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';

function normalizePortrait(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:image/')) {
    return trimmed;
  }
  if (trimmed.startsWith('/portraits/')) {
    return resolveStandalonePortraitUrl(trimmed, lastBackendReachable === true);
  }
  if (
    trimmed.startsWith('/legends/') ||
    trimmed.startsWith('/legend-portraits/') ||
    trimmed.startsWith('/agent-avatars/')
  ) {
    return `${ASSET_BASE}${trimmed.slice(1)}`;
  }
  const m = trimmed.match(/(?:^|\/)((?:portraits|legends|legend-portraits|agent-avatars)\/[^/?#]+)$/);
  if (m) {
    if (m[1].startsWith('portraits/')) {
      return resolveStandalonePortraitUrl(`/${m[1]}`, lastBackendReachable === true);
    }
    return `${ASSET_BASE}${m[1]}`;
  }
  return trimmed;
}

function normalizePerson(raw: Record<string, unknown>, idx: number): PlatformPerson {
  const key = String(raw.key || raw.id || raw.person_key || `person-${idx}`);
  const name = String(raw.name || raw.full_name || 'Founder');
  const org = String(raw.org || raw.company || raw.organization || raw.domain || 'Independent');
  const role = String(raw.role || raw.title || `Founder · ${org}`);
  const bio = String(raw.bio || raw.summary || raw.why || raw.whyDefault || raw.description || `${role} building frontier systems.`);
  const avatarUrl = normalizePortrait(raw.avatar_url || raw.avatarUrl || raw.portrait || raw.portrait_url || '');

  const rawPct = Number(raw.match_pct ?? raw.matchPct ?? raw.score_pct ?? raw.score ?? 92);
  const matchPct = Number.isFinite(rawPct)
    ? rawPct <= 1
      ? Math.round(rawPct * 100)
      : Math.min(99, Math.max(60, Math.round(rawPct)))
    : 92;

  const rawChecks = Number(raw.passed_checks ?? raw.passedChecks ?? raw.checks_passed ?? Math.max(7, Math.min(10, Math.round(matchPct / 10))));
  const totalChecks = Number(raw.total_checks ?? raw.totalChecks ?? 10) || 10;

  const rawReasons = Array.isArray(raw.reasons)
    ? raw.reasons.map((r) => String(r)).filter(Boolean)
    : Array.isArray(raw.evidence)
      ? raw.evidence.map((r) => String(r)).filter(Boolean)
      : [];

  const githubRepo =
    typeof raw.github_repo === 'string'
      ? raw.github_repo
      : typeof raw.githubRepo === 'string'
        ? raw.githubRepo
        : undefined;
  const githubUrl =
    typeof raw.github_url === 'string'
      ? raw.github_url
      : typeof raw.githubUrl === 'string'
        ? raw.githubUrl
        : githubRepo
          ? `https://github.com/${githubRepo}`
          : undefined;
  const starsNum = typeof raw.stars === 'number' ? raw.stars : typeof raw.github_stars === 'number' ? raw.github_stars : undefined;
  const starsLabel =
    typeof raw.stars_label === 'string'
      ? raw.stars_label
      : typeof raw.starsLabel === 'string'
        ? raw.starsLabel
        : starsNum !== undefined
          ? starsNum >= 1000
            ? `★ ${(starsNum / 1000).toFixed(1)}k`
            : `★ ${starsNum}`
          : undefined;
  const tierRaw = String(raw.agent_tier || raw.agentTier || raw.tier || '').toLowerCase();
  const agentTier: PlatformPerson['agentTier'] =
    tierRaw === 'legend' || tierRaw === 'titan' || tierRaw === 'github_agent'
      ? tierRaw
      : undefined;

  return {
    key,
    name,
    role,
    org,
    domain: typeof raw.domain === 'string' ? raw.domain : undefined,
    avatarUrl,
    bio,
    companyDescription:
      typeof raw.company_description === 'string'
        ? raw.company_description
        : typeof raw.companyDescription === 'string'
          ? raw.companyDescription
          : undefined,
    linkedinUrl:
      typeof raw.linkedin_url === 'string'
        ? raw.linkedin_url
        : typeof raw.linkedinUrl === 'string'
          ? raw.linkedinUrl
          : undefined,
    twitterUrl:
      typeof raw.twitter_url === 'string'
        ? raw.twitter_url
        : typeof raw.twitterUrl === 'string'
          ? raw.twitterUrl
          : undefined,
    redditUrl:
      typeof raw.reddit_url === 'string'
        ? raw.reddit_url
        : typeof raw.redditUrl === 'string'
          ? raw.redditUrl
          : undefined,
    sourcePlatform:
      raw.source_platform === 'x' ||
      raw.source_platform === 'linkedin' ||
      raw.source_platform === 'reddit' ||
      raw.source_platform === 'github' ||
      raw.source_platform === 'corpus'
        ? raw.source_platform
        : raw.sourcePlatform === 'x' ||
            raw.sourcePlatform === 'linkedin' ||
            raw.sourcePlatform === 'reddit' ||
            raw.sourcePlatform === 'github' ||
            raw.sourcePlatform === 'corpus'
          ? raw.sourcePlatform
          : undefined,
    discoveryMode:
      typeof raw.discovery_mode === 'string'
        ? raw.discovery_mode
        : typeof raw.discoveryMode === 'string'
          ? raw.discoveryMode
          : undefined,
    evidenceSnippet:
      typeof raw.evidence_snippet === 'string'
        ? raw.evidence_snippet
        : typeof raw.evidenceSnippet === 'string'
          ? raw.evidenceSnippet
          : undefined,
    matchPct,
    passedChecks: Math.min(totalChecks, Math.max(1, Math.round(rawChecks))),
    totalChecks,
    reasons: rawReasons,
    tags: Array.isArray(raw.tags) ? raw.tags.map((t) => String(t)) : undefined,
    githubRepo,
    githubUrl,
    starsLabel,
    agentTier,
    fromBackend: true,
  };
}

function normalizeCall(raw: Record<string, unknown>, fallbackStatus: IncomingCallPayload['status'] = 'ringing'): IncomingCallPayload {
  const callId = String(raw.call_id || raw.callId || raw.id || `call_${Date.now()}`);
  const callerName = String(raw.caller_name || raw.callerName || raw.from_name || 'Guest');
  const callerOrg = String(raw.caller_org || raw.callerOrg || raw.org || 'Independent');
  const callerRole = String(raw.caller_role || raw.callerRole || raw.role || `Founder · ${callerOrg}`);
  const callerAvatar = normalizePortrait(raw.caller_avatar || raw.callerAvatar || raw.avatar_url || '');
  const ideaTitle = String(raw.idea_title || raw.ideaTitle || raw.topic || 'Live E2EE Research Roundtable');
  const roomId = String(raw.room_id || raw.roomId || `room:${callId}`);
  const statusRaw = String(raw.status || fallbackStatus).toLowerCase();
  const status: IncomingCallPayload['status'] =
    statusRaw === 'accepted' || statusRaw === 'declined' || statusRaw === 'cancelled' || statusRaw === 'ended'
      ? statusRaw
      : 'ringing';

  return {
    callId,
    callerKey: typeof raw.caller_key === 'string' ? raw.caller_key : typeof raw.callerKey === 'string' ? raw.callerKey : undefined,
    callerName,
    callerRole,
    callerOrg,
    callerAvatar,
    calleeUserId: String(raw.callee_id || raw.callee_user_id || raw.calleeUserId || raw.to_user_id || 'me'),
    ideaId: typeof raw.idea_id === 'string' ? raw.idea_id : typeof raw.ideaId === 'string' ? raw.ideaId : undefined,
    ideaTitle,
    roomId,
    status,
    createdAt: (raw.created_at as string | number | undefined) ?? (raw.createdAt as string | number | undefined),
    e2ee: raw.e2ee !== false,
    fromBackend: true,
  };
}

function buildAuthHeaders(extra?: HeadersInit): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getStoredSessionToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (extra) {
    const h = new Headers(extra);
    h.forEach((v, k) => {
      headers[k] = v;
    });
  }
  return headers;
}

async function fetchJsonRaw(
  path: string,
  init?: RequestInit,
  timeoutMs = 8000,
): Promise<{ status: number; ok: boolean; data: Record<string, unknown> | unknown }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${getPlatformBase()}${path}`, {
      ...init,
      headers: buildAuthHeaders(init?.headers),
      signal: controller.signal,
    });
    if (res.status === 204) {
      return { status: 204, ok: true, data: {} };
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      const txt = await res.text().catch(() => '');
      lastBackendReachable = false;
      return { status: res.status, ok: false, data: { detail: txt.slice(0, 200), htmlResponse: true } };
    }
    let data: unknown = {};
    let parsedJson = false;
    try {
      data = await res.json();
      parsedJson = true;
    } catch {
      const txt = await res.text().catch(() => '');
      const trimmed = txt.trim().toLowerCase();
      if (trimmed.startsWith('<!doctype') || trimmed.startsWith('<html')) {
        lastBackendReachable = false;
      }
      data = { detail: txt.slice(0, 200) };
    }
    if (
      res.status === 405 ||
      res.status === 502 ||
      res.status === 504 ||
      (res.status === 404 && !parsedJson)
    ) {
      lastBackendReachable = false;
    }
    return { status: res.status, ok: res.ok, data };
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchJson<T>(path: string, init?: RequestInit, timeoutMs = 6000): Promise<T> {
  const { status, ok, data } = await fetchJsonRaw(path, init, timeoutMs);
  if (!ok) {
    const detail =
      data && typeof data === 'object' && 'detail' in data
        ? String((data as Record<string, unknown>).detail)
        : '';
    throw new Error(`HTTP ${status}${detail ? `: ${detail}` : ''}`);
  }
  return data as T;
}

export async function checkHealth(): Promise<PlatformHealth> {
  if (isStaticStandaloneHost() && !readServerUrl()) {
    lastBackendReachable = false;
    return { ok: false, status: 'offline' };
  }
  const t0 = performance.now();
  try {
    const data = await fetchJson<Record<string, unknown>>('/health', { method: 'GET' }, 2500);
    lastBackendReachable = true;
    return {
      ok: true,
      status: String(data.status || 'ok'),
      backend: typeof data.backend === 'string' ? data.backend : undefined,
      ontologyVersion: typeof data.ontology_version === 'string' ? data.ontology_version : undefined,
      peopleCount: typeof data.people_count === 'number' ? data.people_count : typeof data.corpus_count === 'number' ? data.corpus_count : undefined,
      latencyMs: Math.round(performance.now() - t0),
    };
  } catch {
    lastBackendReachable = false;
    return {
      ok: false,
      status: 'offline',
    };
  }
}

export async function fetchSystemIntegrations(): Promise<SystemIntegrationsStatus | null> {
  if (shouldSkipBackendCalls()) return null;
  try {
    return await fetchJson<SystemIntegrationsStatus>('/api/v1/system/integrations', { method: 'GET' }, 4500);
  } catch {
    lastBackendReachable = false;
    return null;
  }
}

export async function searchPeople(
  query: string,
  pairKeys: string[] = [],
  offset = 0,
  limit = 6,
): Promise<{ ok: boolean; results: PlatformPerson[]; total?: number; source?: 'backend' | 'standalone_index' }> {
  if (!shouldSkipBackendCalls()) {
    try {
      const data = await fetchJson<unknown>('/api/v1/people/search', {
        method: 'POST',
        body: JSON.stringify({
          query,
          pair_keys: pairKeys,
          offset,
          limit,
        }),
      });
      const dataObj = data && typeof data === 'object' ? (data as Record<string, unknown>) : undefined;
      const list = Array.isArray(data)
        ? data
        : Array.isArray(dataObj?.candidates)
          ? (dataObj.candidates as unknown[])
          : Array.isArray(dataObj?.results)
            ? (dataObj.results as unknown[])
            : Array.isArray(dataObj?.matches)
              ? (dataObj.matches as unknown[])
              : Array.isArray(dataObj?.people)
                ? (dataObj.people as unknown[])
                : [];
      const results = list
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => normalizePerson(item, idx));
      const total = typeof dataObj?.total_corpus === 'number'
        ? Number(dataObj.total_corpus)
        : typeof dataObj?.total === 'number'
          ? Number(dataObj.total)
          : undefined;
      return { ok: true, results, total, source: 'backend' };
    } catch {
      lastBackendReachable = false;
    }
  }

  // Standalone full 2,174-founder empirical search engine
  const standalone = await scoreStandalonePeople(query, pairKeys, offset, limit);
  if (standalone.ok && standalone.results.length > 0) {
    return {
      ok: true,
      results: standalone.results,
      total: standalone.total,
      source: 'standalone_index',
    };
  }
  return { ok: false, results: [] };
}

export async function listPeople(
  q = '',
  limit = 30,
): Promise<{ ok: boolean; people: PlatformPerson[]; total: number; source?: 'backend' | 'standalone_index' }> {
  if (!shouldSkipBackendCalls()) {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      params.set('limit', String(limit));
      const data = await fetchJson<unknown>(`/api/v1/people?${params.toString()}`, { method: 'GET' });
      const list = Array.isArray(data)
        ? data
        : Array.isArray((data as Record<string, unknown>)?.people)
          ? ((data as Record<string, unknown>).people as unknown[])
          : Array.isArray((data as Record<string, unknown>)?.items)
            ? ((data as Record<string, unknown>).items as unknown[])
            : Array.isArray((data as Record<string, unknown>)?.results)
              ? ((data as Record<string, unknown>).results as unknown[])
              : [];
      const people = list
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => normalizePerson(item, idx));
      const total = Number(
        (data as Record<string, unknown>)?.total ??
        (data as Record<string, unknown>)?.count ??
        people.length,
      );
      return {
        ok: true,
        people,
        total: Number.isFinite(total) ? total : people.length,
        source: 'backend',
      };
    } catch {
      lastBackendReachable = false;
    }
  }

  // Standalone full 2,174-founder directory index
  const standalone = await listStandalonePeople(q, limit);
  if (standalone.ok) {
    return {
      ok: true,
      people: standalone.people,
      total: standalone.total,
      source: 'standalone_index',
    };
  }
  return { ok: false, people: [], total: 0 };
}

export async function fetchGitHubAgents(
  q = '',
): Promise<{ ok: boolean; agents: PlatformPerson[] }> {
  if (shouldSkipBackendCalls()) {
    return { ok: false, agents: [] };
  }
  try {
    const suffix = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
    const { ok, status, data } = await fetchJsonRaw(`/api/v1/agents/github${suffix}`, { method: 'GET' }, 3500);
    if (!ok) {
      if (status === 404 || status === 405 || status === 502 || status === 504) {
        setLastBackendReachable(false);
      }
      return { ok: false, agents: [] };
    }
    const list = Array.isArray(data)
      ? data
      : Array.isArray((data as Record<string, unknown>)?.agents)
        ? ((data as Record<string, unknown>).agents as unknown[])
        : Array.isArray((data as Record<string, unknown>)?.items)
          ? ((data as Record<string, unknown>).items as unknown[])
          : Array.isArray((data as Record<string, unknown>)?.results)
            ? ((data as Record<string, unknown>).results as unknown[])
            : [];
    const agents = list
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => normalizePerson(item, idx));
    return { ok: true, agents };
  } catch {
    setLastBackendReachable(false);
    return { ok: false, agents: [] };
  }
}

// ============================================================================
// Persistent Rooms & World Model Compiler W(q, t)
// ============================================================================

export async function createRoom(payload: {
  account_id: string;
  idea_id?: string;
  topic: string;
  twin_name: string;
  user_name: string;
  room_id?: string;
  participants: Array<{
    key: string;
    name: string;
    role: string;
    org: string;
    category?: string;
    bio?: string;
    kind?: string;
  }>;
}): Promise<CreateRoomResult> {
  if (shouldSkipBackendCalls()) {
    return {
      ok: false,
      roomId: payload.room_id || `room_local_${Date.now().toString(36)}`,
      worldManifestHash: '',
      storageMode: 'standalone_local',
      error: 'Standalone mode (no backend)',
    };
  }
  try {
    const data = await fetchJson<Record<string, unknown>>('/api/v1/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const room = (data.room && typeof data.room === 'object' ? data.room : {}) as Record<string, unknown>;
    const summary = (data.world_model_summary && typeof data.world_model_summary === 'object'
      ? data.world_model_summary
      : undefined) as WorldModelSummary | undefined;
    return {
      ok: true,
      roomId: String(room.room_id || payload.room_id || `room_${Date.now().toString(36)}`),
      worldManifestHash: String(room.world_manifest_hash || summary?.world_manifest_hash || ''),
      worldModelSummary: summary,
      storageMode: 'sqlite',
    };
  } catch (err) {
    lastBackendReachable = false;
    return {
      ok: false,
      roomId: payload.room_id || `room_local_${Date.now().toString(36)}`,
      worldManifestHash: '',
      storageMode: 'standalone_local',
      error: err instanceof Error ? err.message : 'Standalone mode (no backend)',
    };
  }
}

export async function fetchRoom(roomId: string): Promise<{
  ok: boolean;
  room?: Record<string, unknown>;
  worldModelSummary?: WorldModelSummary;
  messages: PersistedRoomMessage[];
}> {
  if (shouldSkipBackendCalls()) {
    return { ok: false, messages: [] };
  }
  try {
    const data = await fetchJson<Record<string, unknown>>(
      `/api/v1/rooms/${encodeURIComponent(roomId)}`,
      { method: 'GET' },
    );
    return {
      ok: true,
      room: data.room as Record<string, unknown> | undefined,
      worldModelSummary: data.world_model_summary as WorldModelSummary | undefined,
      messages: Array.isArray(data.messages) ? (data.messages as PersistedRoomMessage[]) : [],
    };
  } catch {
    return { ok: false, messages: [] };
  }
}

export async function endRoom(roomId: string): Promise<{ ok: boolean }> {
  if (shouldSkipBackendCalls()) {
    return { ok: false };
  }
  try {
    const { ok, status } = await fetchJsonRaw(`/api/v1/rooms/${encodeURIComponent(roomId)}/end`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    if (!ok) {
      if (status === 404 || status === 405 || status === 502 || status === 504) {
        setLastBackendReachable(false);
      }
      return { ok: false };
    }
    return { ok: true };
  } catch {
    setLastBackendReachable(false);
    return { ok: false };
  }
}

export async function postRoomMessage(
  roomId: string,
  payload: {
    sender_key: string;
    sender_name: string;
    role: 'user' | 'assistant' | string;
    content: string;
    provider?: string;
    model?: string;
    nostr_event_id?: string;
  },
): Promise<{ ok: boolean; message?: PersistedRoomMessage }> {
  if (shouldSkipBackendCalls()) return { ok: false };
  try {
    // Send both canonical & compatible RoomMessageIn fields
    const body = {
      speaker_name: payload.sender_name,
      sender_name: payload.sender_name,
      speaker_role: payload.role,
      role: payload.role,
      text: payload.content,
      content: payload.content,
      participant_id: payload.sender_key,
      sender_key: payload.sender_key,
      provider: payload.provider || '',
      model: payload.model || '',
      nostr_event_id: payload.nostr_event_id || '',
    };
    const data = await fetchJson<Record<string, unknown>>(
      `/api/v1/rooms/${encodeURIComponent(roomId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      5000,
    );
    return {
      ok: true,
      message: (data.message || data) as PersistedRoomMessage | undefined,
    };
  } catch {
    return { ok: false };
  }
}

export function subscribeRoomStream(
  roomId: string,
  onMessage: (msg: PersistedRoomMessage) => void,
  onConnectionChange?: (connected: boolean) => void,
): () => void {
  if (
    typeof window === 'undefined' ||
    typeof EventSource === 'undefined' ||
    shouldSkipBackendCalls() ||
    !roomId ||
    roomId.startsWith('room_local_')
  ) {
    return () => {};
  }

  let closed = false;
  const url = `${getPlatformBase()}/api/v1/rooms/${encodeURIComponent(roomId)}/stream`;
  let es: EventSource | null = null;

  const handleRaw = (rawData: string) => {
    if (!rawData) return;
    try {
      const parsed = JSON.parse(rawData) as Record<string, unknown>;
      const msgObj = (
        parsed.message && typeof parsed.message === 'object' ? parsed.message : parsed
      ) as Record<string, unknown>;
      const bodyText =
        typeof msgObj.content === 'string' && msgObj.content.trim()
          ? msgObj.content
          : typeof msgObj.text === 'string' && msgObj.text.trim()
            ? msgObj.text
            : '';
      if (!bodyText) return;
      onMessage({
        message_id: String(msgObj.message_id || msgObj.id || `sse_${Date.now()}`),
        room_id: String(msgObj.room_id || roomId),
        sender_key: String(msgObj.sender_key || msgObj.participant_id || 'peer'),
        sender_name: String(msgObj.sender_name || msgObj.speaker_name || 'Guest'),
        role: String(msgObj.role || msgObj.speaker_role || 'user'),
        content: bodyText,
        provider: String(msgObj.provider || ''),
        model: String(msgObj.model || ''),
        nostr_event_id: String(msgObj.nostr_event_id || ''),
        created_at: String(msgObj.created_at || new Date().toISOString()),
      });
    } catch {
      // ignore non-json keepalives
    }
  };

  try {
    es = new EventSource(url);
    es.onopen = () => {
      if (!closed) onConnectionChange?.(true);
    };
    es.onerror = () => {
      if (!closed) onConnectionChange?.(false);
    };
    es.addEventListener('room.message', (ev) => {
      handleRaw((ev as MessageEvent).data);
    });
    es.onmessage = (ev) => {
      handleRaw(ev.data);
    };
  } catch {
    onConnectionChange?.(false);
  }

  return () => {
    closed = true;
    if (es) {
      try {
        es.close();
      } catch {
        // ignore
      }
      es = null;
    }
    onConnectionChange?.(false);
  };
}

export async function requestRealtimeSession(opts: {
  model?: string;
  voice?: string;
  instructions?: string;
  apiKey?: string;
}): Promise<{ ok: boolean; ephemeralKey?: string; model?: string; detail?: string; status?: number }> {
  if (shouldSkipBackendCalls()) {
    return { ok: false, detail: 'Backend offline' };
  }
  try {
    const { ok, status, data } = await fetchJsonRaw(
      '/api/v1/voice/realtime-session',
      {
        method: 'POST',
        body: JSON.stringify({
          model: opts.model || 'gpt-4o-realtime-preview-2024-12-17',
          voice: opts.voice || 'alloy',
          instructions: opts.instructions || '',
          api_key: opts.apiKey || undefined,
        }),
      },
      12000,
    );
    const obj = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    const clientSecret = obj.client_secret as Record<string, unknown> | undefined;
    const key =
      typeof obj.ephemeral_key === 'string'
        ? obj.ephemeral_key
        : typeof clientSecret?.value === 'string'
          ? clientSecret.value
          : '';
    if (!ok || !key) {
      return {
        ok: false,
        status,
        detail:
          typeof obj.detail === 'string' && obj.detail.trim()
            ? obj.detail
            : typeof obj.message === 'string' && obj.message.trim()
              ? obj.message
              : `Realtime session HTTP ${status}`,
      };
    }
    return {
      ok: true,
      ephemeralKey: key,
      model: typeof obj.model === 'string' ? obj.model : opts.model,
    };
  } catch {
    return { ok: false, detail: 'Backend unreachable' };
  }
}

export async function transcribeAudioViaStt(
  audioBlob: Blob,
  filename = 'voice-clip.webm',
  openAiKey?: string,
): Promise<{ ok: boolean; text: string; error?: string }> {
  const byok = readByokConfig();
  const resolvedOpenAiKey =
    (openAiKey && openAiKey.trim()) ||
    (byok.provider === 'openai' && byok.apiKey.trim() ? byok.apiKey.trim() : '');

  // Standalone direct OpenAI Whisper when backend calls should be skipped
  if (shouldSkipBackendCalls()) {
    if (!resolvedOpenAiKey) {
      return {
        ok: false,
        text: '',
        error:
          'Voice STT requires an OpenAI API key in Models & API (or use Chrome/Edge built-in SpeechRecognition).',
      };
    }
    try {
      const form = new FormData();
      form.append('file', audioBlob, filename);
      form.append('model', 'whisper-1');
      const base = (byok.baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
      const res = await fetch(`${base}/audio/transcriptions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resolvedOpenAiKey}`,
        },
        body: form,
      });
      const raw = await res.text();
      if (!res.ok) {
        return { ok: false, text: '', error: `OpenAI Whisper HTTP ${res.status}: ${raw.slice(0, 160)}` };
      }
      const parsed = JSON.parse(raw) as { text?: string };
      const text = (parsed.text || '').trim();
      return text
        ? { ok: true, text }
        : { ok: false, text: '', error: 'No speech detected in audio clip.' };
    } catch (err) {
      return {
        ok: false,
        text: '',
        error: err instanceof Error ? err.message : 'Whisper transcription network error.',
      };
    }
  }

  // Try backend /api/v1/voice/stt (attaching X-OpenAI-API-Key ONLY when user has an OpenAI key)
  try {
    const form = new FormData();
    form.append('file', audioBlob, filename);
    const headers: Record<string, string> = {};
    const token = getStoredSessionToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (resolvedOpenAiKey) headers['X-OpenAI-API-Key'] = resolvedOpenAiKey;

    const res = await fetch(`${getPlatformBase()}/api/v1/voice/stt`, {
      method: 'POST',
      headers,
      body: form,
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const raw = await res.text();
    const looksHtml =
      contentType.includes('text/html') ||
      raw.trim().toLowerCase().startsWith('<!doctype') ||
      raw.trim().toLowerCase().startsWith('<html');
    if (
      looksHtml ||
      res.status === 404 ||
      res.status === 405 ||
      res.status === 502 ||
      res.status === 504
    ) {
      setLastBackendReachable(false);
      if (resolvedOpenAiKey) {
        return transcribeAudioViaStt(audioBlob, filename, resolvedOpenAiKey);
      }
      return {
        ok: false,
        text: '',
        error:
          'Voice STT requires an OpenAI API key in Models & API (or use Chrome/Edge built-in SpeechRecognition).',
      };
    }
    if (!res.ok) {
      let detail = `STT failed (HTTP ${res.status})`;
      try {
        const obj = JSON.parse(raw) as Record<string, unknown>;
        detail = String(obj.detail || obj.message || detail);
      } catch {
        // ignore non-json
      }
      return { ok: false, text: '', error: detail };
    }
    const parsed = JSON.parse(raw) as { text?: string; transcript?: string };
    const text = String(parsed.text || parsed.transcript || '').trim();
    return text
      ? { ok: true, text }
      : { ok: false, text: '', error: 'No speech detected in recording.' };
  } catch {
    setLastBackendReachable(false);
    if (resolvedOpenAiKey) {
      return transcribeAudioViaStt(audioBlob, filename, resolvedOpenAiKey);
    }
    return {
      ok: false,
      text: '',
      error:
        'Voice STT requires an OpenAI API key in Models & API (or use Chrome/Edge built-in SpeechRecognition).',
    };
  }
}

// ============================================================================
// Real Multi-Provider LLM Chat Turn & Neural TTS
// Smart Route: Backend online -> POST /api/v1/chat/turn;
//              Standalone (backend offline) + BYOK -> Direct Browser API!
//              Neither configured -> Honest LLM_NOT_CONFIGURED (Zero Fake Replies!)
// ============================================================================

async function runDirectChatTurn(payload: {
  room_id: string;
  speaker_key: string;
  speaker_name: string;
  speaker_role?: string;
  speaker_bio?: string;
  topic?: string;
  user_message: string;
  user_name?: string;
  nostr_event_id?: string;
  byok?: ByokConfig;
  history?: DirectHistoryTurn[];
  training_conclusions?: string[];
  upstream_skill_url?: string;
  hf_model_id?: string;
  external_endpoint_url?: string;
  external_protocol?: ExternalAgentProtocol;
  external_api_key?: string;
  external_model?: string;
  persist_user_message?: boolean;
}): Promise<ChatTurnResult> {
  const byok = payload.byok || readByokConfig();
  const hasExternal = Boolean(payload.external_endpoint_url && payload.external_endpoint_url.trim());
  if (!hasExternal && !hasConfiguredDirectLlm(byok)) {
    return {
      ok: false,
      mode: 'direct_api',
      code: 'LLM_NOT_CONFIGURED',
      detail:
        'Standalone mode — add your API key in Models & API (OpenAI / OpenRouter / DeepSeek / Anthropic / Gemini / HuggingFace / Ollama) to run live.',
    };
  }

  const res = await callDirectLlm({
    byok,
    speakerName: payload.speaker_name,
    speakerRole: payload.speaker_role,
    speakerBio: payload.speaker_bio,
    topic: payload.topic,
    userName: payload.user_name,
    userMessage: payload.user_message,
    roomId: payload.room_id,
    history: payload.history,
    trainingConclusions: payload.training_conclusions,
    upstreamSkillUrl: payload.upstream_skill_url,
    hfModelId: payload.hf_model_id,
    externalEndpointUrl: payload.external_endpoint_url,
    externalProtocol: payload.external_protocol,
    externalApiKey: payload.external_api_key,
    externalModel: payload.external_model,
  });

  if (!res.ok || !res.content) {
    return {
      ok: false,
      mode: 'direct_api',
      executionSource: res.executionSource,
      loadedSkillUrl: res.loadedSkillUrl,
      loadedSkillRepo: res.loadedSkillRepo,
      loadedSkillChars: res.loadedSkillChars,
      externalAgentHost: res.externalAgentHost,
      hfModelId: res.hfModelId,
      code: res.code || 'LLM_UPSTREAM_ERROR',
      detail: res.detail || 'Direct LLM call failed.',
      provider: res.provider,
      model: res.model,
      latencyMs: res.latencyMs,
    };
  }

  const nowIso = new Date().toISOString();
  return {
    ok: true,
    mode: 'direct_api',
    executionSource: res.executionSource || 'direct_api',
    loadedSkillUrl: res.loadedSkillUrl,
    loadedSkillRepo: res.loadedSkillRepo,
    loadedSkillChars: res.loadedSkillChars,
    externalAgentHost: res.externalAgentHost,
    hfModelId: res.hfModelId,
    provider: res.provider,
    model: res.model,
    latencyMs: res.latencyMs,
    userMessage: {
      message_id: `local_u_${Date.now().toString(36)}`,
      room_id: payload.room_id,
      sender_key: 'user',
      sender_name: payload.user_name || 'You',
      role: 'user',
      content: payload.user_message,
      provider: '',
      model: '',
      nostr_event_id: payload.nostr_event_id || '',
      created_at: nowIso,
    },
    replyMessage: {
      message_id: `local_a_${Date.now().toString(36)}`,
      room_id: payload.room_id,
      sender_key: payload.speaker_key,
      sender_name: payload.speaker_name,
      role: 'assistant',
      content: res.content,
      provider: res.provider,
      model: res.model,
      nostr_event_id: '',
      created_at: nowIso,
    },
  };
}

export async function sendChatTurn(payload: {
  room_id: string;
  account_id: string;
  speaker_key: string;
  speaker_name: string;
  speaker_role?: string;
  speaker_bio?: string;
  topic?: string;
  user_message: string;
  user_name?: string;
  nostr_event_id?: string;
  byok?: ByokConfig;
  history?: DirectHistoryTurn[];
  training_conclusions?: string[];
  upstream_skill_url?: string;
  hf_model_id?: string;
  external_endpoint_url?: string;
  external_protocol?: ExternalAgentProtocol;
  external_api_key?: string;
  external_model?: string;
  persist_user_message?: boolean;
}): Promise<ChatTurnResult> {
  const activeByok = payload.byok || readByokConfig();

  // Priority 1: Running External Agent HTTP Endpoint always executes directly against that live node!
  if (payload.external_endpoint_url && payload.external_endpoint_url.trim()) {
    return runDirectChatTurn({ ...payload, byok: activeByok });
  }

  // Fast standalone path: if backend is known offline / static host, invoke Direct API (with live GitHub SKILL.md / HF weights) immediately
  if (shouldSkipBackendCalls()) {
    return runDirectChatTurn({ ...payload, byok: activeByok });
  }

  // If this agent binds a real upstream GitHub SKILL.md / AGENT.md / ElizaOS character.json,
  // live-fetch its verbatim text so even backend-routed turns run the authentic upstream skill!
  let loadedSkillUrl: string | undefined;
  let loadedSkillRepo: string | undefined;
  let loadedSkillChars: number | undefined;
  let enrichedSpeakerBio = payload.speaker_bio || '';

  if (payload.upstream_skill_url && payload.upstream_skill_url.trim()) {
    const skill = await fetchUpstreamAgentSkill(payload.upstream_skill_url.trim());
    if (skill.ok && skill.systemPrompt) {
      loadedSkillUrl = skill.url;
      loadedSkillRepo = skill.repoSlug;
      loadedSkillChars = skill.rawChars;
      enrichedSpeakerBio = skill.systemPrompt;
    }
  }

  const body: Record<string, unknown> = {
    room_id: payload.room_id,
    account_id: payload.account_id,
    speaker_key: payload.speaker_key,
    speaker_name: payload.speaker_name,
    speaker_role: payload.speaker_role || '',
    speaker_bio: enrichedSpeakerBio,
    topic: payload.topic || '',
    user_message: payload.user_message,
    user_name: payload.user_name || 'You',
    nostr_event_id: payload.nostr_event_id || '',
    upstream_skill_url: loadedSkillUrl || payload.upstream_skill_url || '',
    hf_model_id: payload.hf_model_id || '',
    persist_user_message: payload.persist_user_message !== false,
  };
  if (activeByok?.provider) body.provider = activeByok.provider;
  if (activeByok?.apiKey) body.api_key = activeByok.apiKey;
  if (activeByok?.baseUrl) body.base_url = activeByok.baseUrl;
  if (activeByok?.model) body.model = activeByok.model;

  try {
    const { ok, status, data } = await fetchJsonRaw(
      '/api/v1/chat/turn',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      45000,
    );
    // Proxy 502/504 or static host 404/405/HTML when backend server is down -> route seamlessly to Direct API!
    const rawObj = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (status === 404 || status === 405 || status === 502 || status === 504 || rawObj.htmlResponse === true) {
      setLastBackendReachable(false);
      return runDirectChatTurn({ ...payload, byok: activeByok });
    }
    lastBackendReachable = true;
    const obj = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (!ok) {
      return {
        ok: false,
        mode: 'backend',
        code: typeof obj.code === 'string' ? obj.code : status === 503 ? 'LLM_NOT_CONFIGURED' : `HTTP_${status}`,
        detail:
          typeof obj.detail === 'string'
            ? obj.detail
            : status === 503
              ? 'No live LLM provider configured. Add your API key in Models & API or start local Ollama.'
              : `LLM request failed (HTTP ${status})`,
        provider: typeof obj.provider === 'string' ? obj.provider : undefined,
        model: typeof obj.model === 'string' ? obj.model : undefined,
      };
    }
    return {
      ok: true,
      mode: 'backend',
      executionSource: loadedSkillUrl ? 'github_skill' : 'backend',
      loadedSkillUrl,
      loadedSkillRepo,
      loadedSkillChars,
      userMessage: obj.user_message as PersistedRoomMessage | undefined,
      replyMessage: obj.reply_message as PersistedRoomMessage | undefined,
      provider: typeof obj.provider === 'string' ? obj.provider : undefined,
      model: typeof obj.model === 'string' ? obj.model : undefined,
      latencyMs: typeof obj.latency_ms === 'number' ? obj.latency_ms : undefined,
    };
  } catch {
    lastBackendReachable = false;
    return runDirectChatTurn({ ...payload, byok: activeByok });
  }
}

export async function requestNeuralTts(
  text: string,
  voice = 'alloy',
  byok?: ByokConfig,
): Promise<Blob | null> {
  const activeByok = byok || readByokConfig();

  // Standalone direct OpenAI TTS when backend is offline / static host
  if (shouldSkipBackendCalls()) {
    return requestDirectOpenAiTts(text, voice, activeByok);
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 18000);
    try {
      const body: Record<string, unknown> = { text, voice };
      if (activeByok?.provider === 'openai' && activeByok.apiKey) {
        body.provider = 'openai';
        body.api_key = activeByok.apiKey;
      }
      const res = await fetch(`${getPlatformBase()}/api/v1/voice/tts`, {
        method: 'POST',
        headers: buildAuthHeaders(),
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.status === 404 || res.status === 405 || res.status === 502 || res.status === 504 || ct.includes('text/html')) {
        setLastBackendReachable(false);
      } else if (res.ok && ct.includes('audio')) {
        return await res.blob();
      }
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    setLastBackendReachable(false);
  }

  // Fallback to direct OpenAI TTS when user configured an OpenAI key
  return requestDirectOpenAiTts(text, voice, activeByok);
}

// ============================================================================
// Nostr Backend Sync
// ============================================================================

export async function publishNostrEvent(
  event: PlatformNostrEventPayload,
): Promise<{ ok: boolean; verified: boolean; eventId?: string }> {
  if (shouldSkipBackendCalls()) {
    return { ok: false, verified: false };
  }
  try {
    const mergedMeta: Record<string, unknown> = {
      ...(event.meta || {}),
    };
    if (event.room_id && mergedMeta.room_id === undefined) mergedMeta.room_id = event.room_id;
    if (event.sender_name && mergedMeta.sender_name === undefined) mergedMeta.sender_name = event.sender_name;
    if (event.cipher && mergedMeta.cipher === undefined) mergedMeta.cipher = event.cipher;
    if (event.sig_mode && mergedMeta.sig_mode === undefined) mergedMeta.sig_mode = event.sig_mode;
    if (event.npub && mergedMeta.npub === undefined) mergedMeta.npub = event.npub;

    const payload = {
      id: event.id,
      pubkey: event.pubkey,
      created_at: event.created_at,
      kind: event.kind,
      tags: event.tags,
      content: event.content,
      sig: event.sig,
      meta: mergedMeta,
    };

    const { ok, status, data } = await fetchJsonRaw('/api/v1/nostr/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!ok) {
      if (status === 404 || status === 405 || status === 502 || status === 504) {
        setLastBackendReachable(false);
      }
      return { ok: false, verified: false };
    }
    const obj = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    return {
      ok: true,
      verified: obj.id_verified !== false && obj.verified !== false,
      eventId:
        typeof obj.event_id === 'string'
          ? obj.event_id
          : typeof obj.id === 'string'
            ? obj.id
            : event.id,
    };
  } catch {
    setLastBackendReachable(false);
    return { ok: false, verified: false };
  }
}

export async function fetchNostrEvents(
  roomId?: string,
): Promise<{ ok: boolean; events: PlatformNostrEventPayload[] }> {
  if (shouldSkipBackendCalls()) {
    return { ok: false, events: [] };
  }
  try {
    const suffix = roomId ? `?room_id=${encodeURIComponent(roomId)}` : '';
    const { ok, status, data } = await fetchJsonRaw(`/api/v1/nostr/events${suffix}`, { method: 'GET' });
    if (!ok) {
      if (status === 404 || status === 405 || status === 502 || status === 504) {
        setLastBackendReachable(false);
      }
      return { ok: false, events: [] };
    }
    const list = Array.isArray(data)
      ? data
      : Array.isArray((data as Record<string, unknown>)?.events)
        ? ((data as Record<string, unknown>).events as unknown[])
        : [];
    return {
      ok: true,
      events: list as PlatformNostrEventPayload[],
    };
  } catch {
    setLastBackendReachable(false);
    return { ok: false, events: [] };
  }
}

export async function clearNostrEvents(): Promise<{ ok: boolean }> {
  if (shouldSkipBackendCalls()) {
    return { ok: false };
  }
  try {
    const { ok, status } = await fetchJsonRaw('/api/v1/nostr/events', { method: 'DELETE' });
    if (!ok) {
      if (status === 404 || status === 405 || status === 502 || status === 504) {
        setLastBackendReachable(false);
      }
      return { ok: false };
    }
    return { ok: true };
  } catch {
    setLastBackendReachable(false);
    return { ok: false };
  }
}

// ============================================================================
// Calls & WebRTC Signaling
// ============================================================================

export async function inviteCall(
  payload: CallInviteRequest,
): Promise<{ ok: boolean; call?: IncomingCallPayload }> {
  if (shouldSkipBackendCalls()) return { ok: false };
  try {
    const calleeId = payload.callee_id || payload.callee_user_id || 'me';
    const avatarUrl = payload.avatar_url || payload.caller_avatar || '';
    const topic = payload.topic || payload.idea_title || 'Live E2EE Research Roundtable';
    const requestBody = {
      caller_key: payload.caller_key || '',
      caller_name: payload.caller_name,
      caller_role: payload.caller_role || '',
      caller_org: payload.caller_org || '',
      avatar_url: avatarUrl,
      callee_id: calleeId,
      topic,
      idea_id: payload.idea_id || '',
      room_id: payload.room_id || `room:call:${Date.now().toString(36)}`,
    };
    const data = await fetchJson<Record<string, unknown>>('/api/v1/calls/invite', {
      method: 'POST',
      body: JSON.stringify(requestBody),
    });
    const rawCall = (data.call && typeof data.call === 'object' ? data.call : data) as Record<string, unknown>;
    return {
      ok: true,
      call: normalizeCall({ ...requestBody, ...rawCall }, 'ringing'),
    };
  } catch {
    return { ok: false };
  }
}

export async function acceptCall(callId: string): Promise<{ ok: boolean; call?: IncomingCallPayload }> {
  if (shouldSkipBackendCalls()) return { ok: false };
  try {
    const data = await fetchJson<Record<string, unknown>>(
      `/api/v1/calls/${encodeURIComponent(callId)}/accept`,
      { method: 'POST', body: JSON.stringify({}) },
    );
    const rawCall = (data.call && typeof data.call === 'object' ? data.call : data) as Record<string, unknown>;
    return { ok: true, call: normalizeCall({ call_id: callId, ...rawCall }, 'accepted') };
  } catch {
    return { ok: false };
  }
}

export async function declineCall(callId: string): Promise<{ ok: boolean }> {
  if (shouldSkipBackendCalls()) return { ok: false };
  try {
    await fetchJson<unknown>(`/api/v1/calls/${encodeURIComponent(callId)}/decline`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function endCall(callId: string): Promise<{ ok: boolean }> {
  if (shouldSkipBackendCalls()) return { ok: false };
  try {
    await fetchJson<unknown>(`/api/v1/calls/${encodeURIComponent(callId)}/end`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export async function sendCallSignal(
  callId: string,
  payload: {
    sender_id: string;
    target_id?: string;
    signal_type: 'offer' | 'answer' | 'ice';
    payload: Record<string, unknown>;
  },
): Promise<{ ok: boolean; signal?: CallSignalPayload }> {
  if (shouldSkipBackendCalls()) return { ok: false };
  try {
    const data = await fetchJson<Record<string, unknown>>(
      `/api/v1/calls/${encodeURIComponent(callId)}/signal`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    return {
      ok: true,
      signal: data.signal as CallSignalPayload | undefined,
    };
  } catch {
    return { ok: false };
  }
}

export async function fetchCallSignals(
  callId: string,
  afterSeq = 0,
): Promise<{ ok: boolean; signals: CallSignalPayload[] }> {
  if (shouldSkipBackendCalls()) return { ok: false, signals: [] };
  try {
    const data = await fetchJson<Record<string, unknown>>(
      `/api/v1/calls/${encodeURIComponent(callId)}/signals?after_seq=${afterSeq}`,
      { method: 'GET' },
    );
    return {
      ok: true,
      signals: Array.isArray(data.signals) ? (data.signals as CallSignalPayload[]) : [],
    };
  } catch {
    return { ok: false, signals: [] };
  }
}

export async function fetchPendingCalls(
  userId: string,
): Promise<{ ok: boolean; calls: IncomingCallPayload[] }> {
  if (shouldSkipBackendCalls()) return { ok: false, calls: [] };
  try {
    const data = await fetchJson<unknown>(
      `/api/v1/calls/pending?user_id=${encodeURIComponent(userId)}`,
      { method: 'GET' },
    );
    const list = Array.isArray(data)
      ? data
      : Array.isArray((data as Record<string, unknown>)?.calls)
        ? ((data as Record<string, unknown>).calls as unknown[])
        : [];
    return {
      ok: true,
      calls: list
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => normalizeCall(item, 'ringing')),
    };
  } catch {
    return { ok: false, calls: [] };
  }
}

export function subscribeIncomingCalls(
  userId: string,
  handlers: CallStreamHandlers,
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined' || shouldSkipBackendCalls()) {
    return () => {};
  }

  let closed = false;
  const url = `${getPlatformBase()}/api/v1/calls/stream/${encodeURIComponent(userId)}`;
  let es: EventSource | null = null;

  const dispatchEvent = (eventType: string, rawData: string) => {
    if (!rawData) return;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawData) as Record<string, unknown>;
    } catch {
      return;
    }
    const inner = (parsed.call && typeof parsed.call === 'object'
      ? parsed.call
      : parsed.payload && typeof parsed.payload === 'object' && eventType !== 'call.signal'
        ? parsed.payload
        : parsed) as Record<string, unknown>;

    const resolvedType = String(parsed.event || parsed.type || eventType || '').toLowerCase();

    if (resolvedType === 'call.signal' || resolvedType === 'signal') {
      handlers.onSignal?.(parsed as unknown as CallSignalPayload);
    } else if (resolvedType === 'call.incoming' || resolvedType === 'incoming') {
      handlers.onIncoming?.(normalizeCall(inner, 'ringing'));
    } else if (resolvedType === 'call.accepted' || resolvedType === 'accepted') {
      handlers.onAccepted?.(normalizeCall(inner, 'accepted'));
    } else if (resolvedType === 'call.declined' || resolvedType === 'declined') {
      handlers.onDeclined?.(normalizeCall(inner, 'declined'));
    } else if (resolvedType === 'call.cancelled' || resolvedType === 'cancelled') {
      handlers.onCancelled?.(normalizeCall(inner, 'cancelled'));
    } else if (resolvedType === 'call.ended' || resolvedType === 'ended') {
      handlers.onEnded?.(normalizeCall(inner, 'ended'));
    }
  };

  try {
    es = new EventSource(url);
    es.onopen = () => {
      if (!closed) handlers.onConnectionChange?.(true);
    };
    es.onerror = () => {
      if (!closed) handlers.onConnectionChange?.(false);
    };

    const namedEvents = [
      'call.incoming',
      'call.accepted',
      'call.declined',
      'call.cancelled',
      'call.ended',
      'call.signal',
    ];
    for (const evtName of namedEvents) {
      es.addEventListener(evtName, (ev) => {
        dispatchEvent(evtName, (ev as MessageEvent).data);
      });
    }
    es.onmessage = (ev) => {
      dispatchEvent('message', ev.data);
    };
  } catch {
    handlers.onConnectionChange?.(false);
  }

  return () => {
    closed = true;
    if (es) {
      try {
        es.close();
      } catch {
        // ignore
      }
      es = null;
    }
    handlers.onConnectionChange?.(false);
  };
}

// ============================================================================
// Real Auth (Email OTP -> SQLite Bearer Session -> 1:1 Twin Naming)
// Zero fabricated local codes or offline fake accounts!
// ============================================================================

export async function sendAuthCode(email: string): Promise<AuthSendCodeResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (shouldSkipBackendCalls()) {
    return {
      ok: false,
      email: cleanEmail,
      fromBackend: false,
      error: 'Backend unreachable — start loka-platform on :8000',
    };
  }
  try {
    const { ok, status, data } = await fetchJsonRaw(
      '/api/v1/auth/send-code',
      {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail }),
      },
      6000,
    );
    const obj = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (!ok) {
      return {
        ok: false,
        email: cleanEmail,
        fromBackend: true,
        error: typeof obj.detail === 'string' ? obj.detail : `Sign-in code request failed (HTTP ${status})`,
      };
    }
    return {
      ok: true,
      email: String(obj.email || cleanEmail),
      devCode: typeof obj.dev_code === 'string' ? obj.dev_code : undefined,
      deliveryStatus: typeof obj.delivery_status === 'string' ? obj.delivery_status : undefined,
      deliveryMode: typeof obj.delivery_mode === 'string' ? obj.delivery_mode : undefined,
      fallbackReason: typeof obj.fallback_reason === 'string' ? obj.fallback_reason : undefined,
      fromBackend: true,
    };
  } catch {
    return {
      ok: false,
      email: cleanEmail,
      fromBackend: false,
      error: 'Backend unreachable — start loka-platform on :8000',
    };
  }
}

export async function verifyAuthCode(
  email: string,
  code: string,
  nostrPubkey = '',
): Promise<AuthVerifyResult> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanCode = code.trim();
  if (shouldSkipBackendCalls()) {
    return {
      ok: false,
      accountId: '',
      email: cleanEmail,
      fromBackend: false,
      error: 'Backend unreachable — start loka-platform on :8000',
    };
  }
  try {
    const { ok, status, data } = await fetchJsonRaw(
      '/api/v1/auth/verify',
      {
        method: 'POST',
        body: JSON.stringify({
          email: cleanEmail,
          code: cleanCode,
          nostr_pubkey: nostrPubkey,
        }),
      },
      6000,
    );
    const obj = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (!ok) {
      return {
        ok: false,
        accountId: '',
        email: cleanEmail,
        fromBackend: true,
        error:
          typeof obj.detail === 'string'
            ? obj.detail
            : `Verification failed (HTTP ${status})`,
      };
    }
    const userObj = (obj.user && typeof obj.user === 'object' ? obj.user : obj) as Record<string, unknown>;
    const accountId = String(userObj.account_id || userObj.user_id || obj.account_id || '');
    const sessionToken =
      typeof obj.token === 'string'
        ? obj.token
        : typeof obj.access_token === 'string'
          ? obj.access_token
          : undefined;
    return {
      ok: true,
      accountId,
      email: String(userObj.email || cleanEmail),
      username: typeof userObj.name === 'string' ? userObj.name : cleanEmail.split('@')[0],
      twinName: typeof userObj.twin_name === 'string' && userObj.twin_name.trim() ? userObj.twin_name.trim() : undefined,
      twinId: accountId ? `twin_${accountId}` : undefined,
      sessionToken,
      fromBackend: true,
    };
  } catch {
    return {
      ok: false,
      accountId: '',
      email: cleanEmail,
      fromBackend: false,
      error: 'Backend unreachable — start loka-platform on :8000',
    };
  }
}

export async function sendSmsAuthCode(
  email: string,
  phone: string,
  countryCode = '+1',
): Promise<SmsAuthSendResult> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = phone.trim();
  const cleanCc = countryCode.trim() || '+1';
  if (shouldSkipBackendCalls()) {
    return {
      ok: false,
      email: cleanEmail,
      phone: cleanPhone,
      fromBackend: false,
      error: 'Backend server unreachable',
    };
  }
  try {
    const { ok, status, data } = await fetchJsonRaw(
      '/api/v1/auth/send-sms-code',
      {
        method: 'POST',
        body: JSON.stringify({
          email: cleanEmail,
          phone: cleanPhone,
          country_code: cleanCc,
        }),
      },
      7000,
    );
    if (status === 404 || status === 502 || status === 504) {
      if (status === 502 || status === 504) lastBackendReachable = false;
      return {
        ok: false,
        email: cleanEmail,
        phone: cleanPhone,
        fromBackend: false,
        error: `SMS endpoint unavailable (HTTP ${status})`,
      };
    }
    const obj = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (!ok) {
      return {
        ok: false,
        email: cleanEmail,
        phone: cleanPhone,
        fromBackend: true,
        error:
          typeof obj.detail === 'string'
            ? obj.detail
            : typeof obj.message === 'string'
              ? obj.message
              : `SMS verification request failed (HTTP ${status})`,
      };
    }
    lastBackendReachable = true;
    return {
      ok: true,
      email: String(obj.email || cleanEmail),
      phone: String(obj.phone || cleanPhone),
      maskedPhone: typeof obj.masked_phone === 'string' ? obj.masked_phone : undefined,
      provider:
        typeof obj.sms_provider === 'string'
          ? obj.sms_provider
          : typeof obj.provider === 'string'
            ? obj.provider
            : undefined,
      devCode: typeof obj.dev_code === 'string' ? obj.dev_code : undefined,
      deliveryStatus: typeof obj.delivery_status === 'string' ? obj.delivery_status : 'dev_fallback',
      expiresInSec: typeof obj.expires_in_sec === 'number' ? obj.expires_in_sec : 600,
      fromBackend: true,
    };
  } catch {
    return {
      ok: false,
      email: cleanEmail,
      phone: cleanPhone,
      fromBackend: false,
      error: 'Backend unreachable — start loka-platform on :8000',
    };
  }
}

export async function verifySmsAuthCode(
  email: string,
  phone: string,
  code: string,
  countryCode = '+1',
  nostrPubkey = '',
): Promise<AuthVerifyResult> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = phone.trim();
  const cleanCode = code.trim();
  const cleanCc = countryCode.trim() || '+1';
  if (shouldSkipBackendCalls()) {
    return {
      ok: false,
      accountId: '',
      email: cleanEmail,
      phone: cleanPhone,
      fromBackend: false,
      error: 'Backend server unreachable',
    };
  }
  try {
    const { ok, status, data } = await fetchJsonRaw(
      '/api/v1/auth/verify-sms-code',
      {
        method: 'POST',
        body: JSON.stringify({
          email: cleanEmail,
          phone: cleanPhone,
          country_code: cleanCc,
          code: cleanCode,
          nostr_pubkey: nostrPubkey,
        }),
      },
      7000,
    );
    if (status === 404 || status === 502 || status === 504) {
      if (status === 502 || status === 504) lastBackendReachable = false;
      return {
        ok: false,
        accountId: '',
        email: cleanEmail,
        phone: cleanPhone,
        fromBackend: false,
        error: `SMS verification endpoint unavailable (HTTP ${status})`,
      };
    }
    const obj = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (!ok) {
      return {
        ok: false,
        accountId: '',
        email: cleanEmail,
        phone: cleanPhone,
        fromBackend: true,
        error:
          typeof obj.detail === 'string'
            ? obj.detail
            : typeof obj.message === 'string'
              ? obj.message
              : `SMS verification failed (HTTP ${status})`,
      };
    }
    lastBackendReachable = true;
    const userObj = (obj.user && typeof obj.user === 'object'
      ? obj.user
      : obj.account && typeof obj.account === 'object'
        ? obj.account
        : obj) as Record<string, unknown>;
    const accountId = String(userObj.account_id || userObj.user_id || obj.account_id || '');
    const sessionToken =
      typeof obj.token === 'string'
        ? obj.token
        : typeof obj.access_token === 'string'
          ? obj.access_token
          : undefined;
    const resolvedPhone = String(userObj.phone || obj.phone || cleanPhone);
    const phoneVerifiedAt =
      typeof userObj.phone_verified_at === 'string'
        ? userObj.phone_verified_at
        : typeof obj.phone_verified_at === 'string'
          ? obj.phone_verified_at
          : new Date().toISOString();

    return {
      ok: true,
      accountId,
      email: String(userObj.email || cleanEmail),
      phone: resolvedPhone,
      phoneVerified: userObj.phone_verified !== false,
      phoneVerifiedAt,
      username: typeof userObj.name === 'string' ? userObj.name : cleanEmail.split('@')[0],
      twinName:
        typeof userObj.twin_name === 'string' && userObj.twin_name.trim()
          ? userObj.twin_name.trim()
          : undefined,
      twinId: accountId ? `twin_${accountId}` : undefined,
      sessionToken,
      account: {
        account_id: accountId,
        email: String(userObj.email || cleanEmail),
        name: typeof userObj.name === 'string' ? userObj.name : cleanEmail.split('@')[0],
        twin_name: typeof userObj.twin_name === 'string' ? userObj.twin_name : undefined,
        phone: resolvedPhone,
        phone_verified: userObj.phone_verified !== false,
        phone_verified_at: phoneVerifiedAt,
      },
      fromBackend: true,
    };
  } catch {
    return {
      ok: false,
      accountId: '',
      email: cleanEmail,
      phone: cleanPhone,
      fromBackend: false,
      error: 'Backend unreachable — start loka-platform on :8000',
    };
  }
}

export async function updateAuthTwin(
  twinName: string,
  opts?: { sessionToken?: string; accountId?: string; email?: string; nostrPubkey?: string },
): Promise<AuthTwinUpdateResult> {
  const clean = twinName.trim();
  if (shouldSkipBackendCalls()) {
    return {
      ok: false,
      twinName: clean,
      twinId: '',
      fromBackend: false,
      error: 'Backend unreachable — start loka-platform on :8000',
    };
  }
  const headers: Record<string, string> = {};
  if (opts?.sessionToken) {
    headers.Authorization = `Bearer ${opts.sessionToken}`;
  }
  try {
    const { ok, status, data } = await fetchJsonRaw(
      '/api/v1/auth/twin',
      {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          account_id: opts?.accountId,
          user_id: opts?.accountId,
          twin_name: clean,
          email: opts?.email || undefined,
          nostr_pubkey: opts?.nostrPubkey || undefined,
        }),
      },
      6000,
    );
    const obj = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (!ok) {
      return {
        ok: false,
        twinName: clean,
        twinId: '',
        fromBackend: true,
        error: typeof obj.detail === 'string' ? obj.detail : `Could not save Twin name (HTTP ${status})`,
      };
    }
    const userObj = (obj.user && typeof obj.user === 'object' ? obj.user : obj) as Record<string, unknown>;
    const resolvedAccount = String(userObj.account_id || userObj.user_id || opts?.accountId || '');
    return {
      ok: true,
      twinName: String(userObj.twin_name || clean),
      twinId: `twin_${resolvedAccount}`,
      accountId: resolvedAccount,
      fromBackend: true,
    };
  } catch {
    return {
      ok: false,
      twinName: clean,
      twinId: '',
      fromBackend: false,
      error: 'Backend unreachable — start loka-platform on :8000',
    };
  }
}

// ============================================================================
// Persisted Twin Permissions (SQLite when online, Local Device in Standalone)
// ============================================================================

const DEFAULT_STANDALONE_SCOPES: Record<string, boolean> = {
  calendar_readonly: false,
  email_readonly: false,
  notes_readonly: false,
  github_readonly: false,
  social_readonly: false,
};

const DEFAULT_STANDALONE_ACTIONS: Record<string, boolean> = {
  auto_find_peers: true,
  auto_send_invites: false,
  auto_join_rooms: false,
  auto_sign_commitments: false,
};

function readLocalPermissions(accountId: string): TwinPermissionsResponse {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STANDALONE_PERMS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<TwinPermissionsResponse>;
        return {
          ok: true,
          account_id: accountId || parsed.account_id || 'me',
          scopes: { ...DEFAULT_STANDALONE_SCOPES, ...(parsed.scopes || {}) },
          actions: { ...DEFAULT_STANDALONE_ACTIONS, ...(parsed.actions || {}) },
          updated_at: typeof parsed.updated_at === 'string' ? parsed.updated_at : null,
          storageMode: 'standalone_local',
        };
      }
    } catch {
      // ignore malformed storage
    }
  }
  return {
    ok: true,
    account_id: accountId || 'me',
    scopes: { ...DEFAULT_STANDALONE_SCOPES },
    actions: { ...DEFAULT_STANDALONE_ACTIONS },
    updated_at: null,
    storageMode: 'standalone_local',
  };
}

function writeLocalPermissions(
  accountId: string,
  scopes: Record<string, boolean>,
  actions: Record<string, boolean>,
): TwinPermissionsResponse {
  const next: TwinPermissionsResponse = {
    ok: true,
    account_id: accountId || 'me',
    scopes,
    actions,
    updated_at: new Date().toISOString(),
    storageMode: 'standalone_local',
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STANDALONE_PERMS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export async function fetchTwinPermissions(accountId?: string): Promise<TwinPermissionsResponse> {
  const acct = accountId || 'me';
  if (shouldSkipBackendCalls()) {
    return readLocalPermissions(acct);
  }
  try {
    const suffix = accountId ? `?account_id=${encodeURIComponent(accountId)}` : '';
    const data = await fetchJson<TwinPermissionsResponse>(`/api/v1/twin/permissions${suffix}`, {
      method: 'GET',
    });
    return { ...data, storageMode: 'sqlite' };
  } catch {
    return readLocalPermissions(acct);
  }
}

export async function saveTwinPermissions(
  accountId: string,
  scopes: Record<string, boolean>,
  actions: Record<string, boolean>,
): Promise<TwinPermissionsResponse> {
  // Always persist locally too so standalone refresh never loses settings
  const localSaved = writeLocalPermissions(accountId, scopes, actions);
  if (shouldSkipBackendCalls()) {
    return localSaved;
  }
  try {
    const data = await fetchJson<TwinPermissionsResponse>('/api/v1/twin/permissions', {
      method: 'PUT',
      body: JSON.stringify({
        account_id: accountId,
        user_id: accountId,
        scopes,
        actions,
      }),
    });
    return { ...data, storageMode: 'sqlite' };
  } catch {
    return localSaved;
  }
}

// ============================================================================
// Real Trust Passport Ledger (SQLite when online; SHA-256 Local Ledger starting at 0 in Standalone)
// Zero fake seed balances! Strictly starts at Tier 0 / $5,000 unrecorded base / 0 commitments / $0 volume.
// ============================================================================

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readStandaloneCommitments(): PassportCommitment[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STANDALONE_PASSPORT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PassportCommitment[]) : [];
  } catch {
    return [];
  }
}

function writeStandaloneCommitments(items: PassportCommitment[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STANDALONE_PASSPORT_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

function computeStandaloneLedger(
  accountId: string,
  commitments: PassportCommitment[],
): TrustPassportLedger {
  const BASE_LIMIT = 5000;
  let tier = 0;
  let streak = 0;
  let verifiedVolume = 0;
  let openCount = 0;
  let fulfilledCount = 0;
  let onTimeCount = 0;
  let lateCount = 0;
  let disputedCount = 0;
  let defaultedCount = 0;
  const counterparties = new Set<string>();
  const brierErrors: number[] = [];

  // Process chronologically (oldest first) for exact streak & tier transitions
  const chronological = [...commitments].sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const c of chronological) {
    if (c.status === 'open') {
      openCount += 1;
      continue;
    }
    const prob = Number.isFinite(c.predicted_prob) ? c.predicted_prob : 0.85;
    if (c.status === 'fulfilled_on_time') {
      fulfilledCount += 1;
      onTimeCount += 1;
      verifiedVolume += Number(c.amount_usd) || 0;
      counterparties.add(c.counterparty.trim().toLowerCase());
      brierErrors.push((prob - 1) ** 2);
      if (tier === 0) {
        tier = 1;
        streak = 1;
      } else {
        streak += 1;
        if (streak % 5 === 0) {
          tier = Math.min(8, tier + 1);
        }
      }
    } else if (c.status === 'fulfilled_late') {
      fulfilledCount += 1;
      lateCount += 1;
      verifiedVolume += Number(c.amount_usd) || 0;
      counterparties.add(c.counterparty.trim().toLowerCase());
      brierErrors.push((prob - 0.5) ** 2);
      streak = 0;
    } else if (c.status === 'disputed') {
      disputedCount += 1;
      brierErrors.push((prob - 0) ** 2);
      streak = 0;
    } else if (c.status === 'defaulted') {
      defaultedCount += 1;
      brierErrors.push((prob - 0) ** 2);
      streak = 0;
      tier = Math.max(0, tier - 2);
    }
  }

  const creditLimit = tier === 0 ? BASE_LIMIT : 15000 * 2 ** (tier - 1);
  const singleTxCap =
    verifiedVolume > 0
      ? Math.min(creditLimit, Math.round(verifiedVolume * 0.3))
      : 0;
  const brierScore =
    brierErrors.length > 0
      ? Math.round((brierErrors.reduce((a, b) => a + b, 0) / brierErrors.length) * 10000) / 10000
      : null;

  const sortedDesc = [...commitments].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const chainHeadHash = sortedDesc[0]?.digest_sha256 || 'genesis';

  return {
    account_id: accountId || 'me',
    tier,
    credit_limit_usd: creditLimit,
    single_tx_cap_usd: singleTxCap,
    base_credit_limit_usd: BASE_LIMIT,
    verified_volume_usd: Math.round(verifiedVolume * 100) / 100,
    total_commitments: commitments.length,
    open_commitments: openCount,
    fulfilled_count: fulfilledCount,
    fulfilled_on_time_count: onTimeCount,
    fulfilled_late_count: lateCount,
    disputed_count: disputedCount,
    defaulted_count: defaultedCount,
    on_time_streak: streak,
    unique_counterparties: counterparties.size,
    brier_score: brierScore,
    chain_head_hash: chainHeadHash,
    commitments: sortedDesc,
  };
}

export async function fetchTrustPassport(
  accountId?: string,
): Promise<{
  ok: boolean;
  passport?: TrustPassportLedger;
  storageMode?: 'sqlite' | 'standalone_local';
  error?: string;
}> {
  const acct = accountId || 'me';
  if (shouldSkipBackendCalls()) {
    return {
      ok: true,
      passport: computeStandaloneLedger(acct, readStandaloneCommitments()),
      storageMode: 'standalone_local',
    };
  }
  try {
    const suffix = accountId ? `?account_id=${encodeURIComponent(accountId)}` : '';
    const data = await fetchJson<Record<string, unknown>>(`/api/v1/passport/me${suffix}`, {
      method: 'GET',
    });
    return {
      ok: true,
      passport: data.passport as TrustPassportLedger | undefined,
      storageMode: 'sqlite',
    };
  } catch {
    return {
      ok: true,
      passport: computeStandaloneLedger(acct, readStandaloneCommitments()),
      storageMode: 'standalone_local',
    };
  }
}

export async function createPassportCommitment(payload: {
  account_id?: string;
  counterparty: string;
  amount_usd: number;
  criterion: string;
  due_date: string;
  predicted_prob?: number;
}): Promise<{
  ok: boolean;
  commitment?: PassportCommitment;
  passport?: TrustPassportLedger;
  storageMode?: 'sqlite' | 'standalone_local';
  error?: string;
}> {
  if (!shouldSkipBackendCalls()) {
    try {
      const data = await fetchJson<Record<string, unknown>>('/api/v1/passport/commitments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      return {
        ok: true,
        commitment: data.commitment as PassportCommitment | undefined,
        passport: data.passport as TrustPassportLedger | undefined,
        storageMode: 'sqlite',
      };
    } catch {
      lastBackendReachable = false;
    }
  }

  // Standalone real WebCrypto SHA-256 chained commitment ledger
  const acct = payload.account_id || 'me';
  const existing = readStandaloneCommitments();
  const prevHash = existing[0]?.digest_sha256 || 'genesis';
  const createdAt = new Date().toISOString();
  const commitmentId = `cmt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const prob = typeof payload.predicted_prob === 'number' ? payload.predicted_prob : 0.85;
  const preimage = JSON.stringify({
    prev_hash: prevHash,
    commitment_id: commitmentId,
    account_id: acct,
    counterparty: payload.counterparty.trim(),
    amount_usd: payload.amount_usd,
    criterion: payload.criterion.trim(),
    due_date: payload.due_date,
    status: 'open',
    predicted_prob: prob,
    created_at: createdAt,
  });
  const digest = await sha256Hex(preimage);
  const commitment: PassportCommitment = {
    commitment_id: commitmentId,
    account_id: acct,
    counterparty: payload.counterparty.trim(),
    amount_usd: payload.amount_usd,
    criterion: payload.criterion.trim(),
    due_date: payload.due_date,
    status: 'open',
    predicted_prob: prob,
    prev_hash: prevHash,
    digest_sha256: digest,
    created_at: createdAt,
    resolved_at: null,
  };
  const nextList = [commitment, ...existing];
  writeStandaloneCommitments(nextList);
  return {
    ok: true,
    commitment,
    passport: computeStandaloneLedger(acct, nextList),
    storageMode: 'standalone_local',
  };
}

export async function verifyPassportCommitment(
  commitmentId: string,
  status: CommitmentVerificationStatus,
): Promise<{
  ok: boolean;
  commitment?: PassportCommitment;
  passport?: TrustPassportLedger;
  storageMode?: 'sqlite' | 'standalone_local';
  error?: string;
}> {
  if (!shouldSkipBackendCalls()) {
    try {
      const data = await fetchJson<Record<string, unknown>>(
        `/api/v1/passport/commitments/${encodeURIComponent(commitmentId)}/verify`,
        {
          method: 'POST',
          body: JSON.stringify({ status }),
        },
      );
      return {
        ok: true,
        commitment: data.commitment as PassportCommitment | undefined,
        passport: data.passport as TrustPassportLedger | undefined,
        storageMode: 'sqlite',
      };
    } catch {
      lastBackendReachable = false;
    }
  }

  // Standalone real WebCrypto SHA-256 verification update
  const existing = readStandaloneCommitments();
  const idx = existing.findIndex((c) => c.commitment_id === commitmentId);
  if (idx === -1) {
    return { ok: false, error: 'Commitment not found in local ledger' };
  }
  const target = existing[idx];
  const resolvedAt = new Date().toISOString();
  const updatedDigest = await sha256Hex(
    JSON.stringify({
      prev_digest: target.digest_sha256,
      commitment_id: target.commitment_id,
      status,
      resolved_at: resolvedAt,
    }),
  );
  const updated: PassportCommitment = {
    ...target,
    status,
    resolved_at: resolvedAt,
    prev_hash: target.digest_sha256,
    digest_sha256: updatedDigest,
  };
  const nextList = existing.map((c, i) => (i === idx ? updated : c));
  writeStandaloneCommitments(nextList);
  return {
    ok: true,
    commitment: updated,
    passport: computeStandaloneLedger(target.account_id, nextList),
    storageMode: 'standalone_local',
  };
}

// ============================================================================
// Honest Multi-Channel Email Invites & Real Accept
// ============================================================================

function synthesizeFounderEmail(recipient: EmailInviteRecipient): string {
  if (recipient.email && recipient.email.includes('@')) return recipient.email;
  const key = recipient.key || '';
  const dirMatch = key.match(/^dir:([^:]+):([^:]+)$/);
  const first = (recipient.name.split(/\s+/)[0] || 'founder').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (dirMatch) {
    const domain = dirMatch[1].replace(/^research\./, '');
    return `${first}@${domain}`;
  }
  const orgDomain = (recipient.org || 'lokachat.ai')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 18);
  return `${first}@${orgDomain || 'lokachat'}.com`;
}

function normalizeInviteChannel(raw: unknown): InviteChannelReach | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const chRaw = String(obj.channel || '').toLowerCase();
  const channel: InviteChannelKey =
    chRaw === 'x' ? 'x' : chRaw === 'linkedin' ? 'linkedin' : 'email';
  const defaultLabel =
    channel === 'x' ? 'X DM' : channel === 'linkedin' ? 'LinkedIn DM' : 'Direct Email';
  return {
    channel,
    label: typeof obj.label === 'string' && obj.label.trim() ? obj.label : defaultLabel,
    reach_rate_pct: Math.max(0, Math.min(100, Math.round(Number(obj.reach_rate_pct ?? 0) || 0))),
    available: obj.available !== false,
    target: typeof obj.target === 'string' ? obj.target : '',
    handle: typeof obj.handle === 'string' ? obj.handle : '',
    rationale: typeof obj.rationale === 'string' ? obj.rationale : '',
  };
}

export async function sendEmailInvites(req: EmailInviteRequest): Promise<EmailInviteResponse> {
  // Fast standalone path: build real Reach Intelligence + mailto + LLM-evolved outreach immediately
  if (shouldSkipBackendCalls()) {
    return buildStandaloneOutreach(req);
  }

  const enrichedRecipients = req.recipients.map((r, idx) => ({
    key: r.key || `recipient_${idx}_${r.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    name: r.name,
    org: r.org || '',
    role: r.role || '',
    email: synthesizeFounderEmail(r),
    domain: r.domain || '',
    bio: r.bio || '',
    company_description: r.company_description || '',
    twitter_url: r.twitter_url || '',
    linkedin_url: r.linkedin_url || '',
  }));

  try {
    const data = await fetchJson<Record<string, unknown>>(
      '/api/v1/invites/email',
      {
        method: 'POST',
        body: JSON.stringify({
          room_id: req.room_id,
          topic: req.topic,
          sender_name: req.sender_name,
          twin_name: req.twin_name,
          join_url: req.invite_url,
          recipients: enrichedRecipients,
        }),
      },
      6000,
    );

    const rawList = Array.isArray(data.invites) ? data.invites : [];
    const overallStatus = String(data.delivery_status || 'queued_provider_unconfigured');
    const firstInvite = (rawList[0] && typeof rawList[0] === 'object' ? rawList[0] : {}) as Record<string, unknown>;
    const subject = typeof firstInvite.subject === 'string' ? firstInvite.subject : req.topic;
    const inviteUrl = typeof firstInvite.join_url === 'string' ? firstInvite.join_url : req.invite_url;

    const dispatched: EmailInviteRecord[] = rawList.map((raw, idx) => {
      const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const fallbackRecipient = enrichedRecipients[idx] || enrichedRecipients[0];
      const parsedChannels = Array.isArray(obj.channels)
        ? obj.channels.map(normalizeInviteChannel).filter((c): c is InviteChannelReach => Boolean(c))
        : [];
      const bestRaw = String(obj.best_channel || '').toLowerCase();
      const best_channel: InviteChannelKey =
        bestRaw === 'x' ? 'x' : bestRaw === 'linkedin' ? 'linkedin' : 'email';
      const deliveryStatus = String(
        obj.delivery_status || overallStatus || 'queued_provider_unconfigured',
      );
      const isActuallySent =
        deliveryStatus === 'sent_via_resend' || deliveryStatus === 'sent_via_smtp';
      const resolvedEmail = String(obj.recipient_email || obj.email || fallbackRecipient?.email || '');
      const resolvedSubject = String(obj.subject || subject);
      const resolvedBody = typeof obj.body_preview === 'string' ? obj.body_preview : '';
      return {
        invite_id: String(obj.invite_id || obj.id || `inv_${idx}`),
        accept_token: typeof obj.accept_token === 'string' ? obj.accept_token : undefined,
        recipient_key: String(obj.recipient_key || fallbackRecipient?.key || ''),
        name: String(obj.recipient_name || obj.name || fallbackRecipient?.name || 'Builder'),
        org: String(obj.recipient_org || obj.org || fallbackRecipient?.org || ''),
        email: resolvedEmail,
        status: isActuallySent ? 'sent' : 'queued',
        delivery_status: deliveryStatus,
        delivery_mode: typeof obj.delivery_mode === 'string' ? obj.delivery_mode : undefined,
        subject: resolvedSubject,
        body_preview: resolvedBody,
        inviteUrl: String(obj.join_url || obj.invite_url || inviteUrl),
        sentAt: String(obj.sent_at || new Date().toISOString()),
        best_channel,
        dual_send_email_fallback: Boolean(obj.dual_send_email_fallback),
        channels: parsedChannels,
        x_dm: typeof obj.x_dm === 'string' ? obj.x_dm : '',
        x_url: typeof obj.x_url === 'string' && obj.x_url ? obj.x_url : fallbackRecipient?.twitter_url || '',
        linkedin_dm: typeof obj.linkedin_dm === 'string' ? obj.linkedin_dm : '',
        linkedin_url:
          typeof obj.linkedin_url === 'string' && obj.linkedin_url
            ? obj.linkedin_url
            : fallbackRecipient?.linkedin_url || '',
        mailto_url:
          typeof obj.mailto_url === 'string' && obj.mailto_url
            ? obj.mailto_url
            : buildMailtoUrl(resolvedEmail, resolvedSubject, resolvedBody),
        evolutionRound: 1,
        llmEvolved: false,
      };
    });

    return {
      ok: true,
      delivery_status: overallStatus,
      subject,
      inviteUrl,
      dispatched,
      fromBackend: true,
    };
  } catch {
    lastBackendReachable = false;
    return buildStandaloneOutreach(req);
  }
}

export async function acceptInvite(
  inviteId: string,
  acceptToken?: string,
  calleeId = 'me',
): Promise<{ ok: boolean; call?: IncomingCallPayload; error?: string; fromBackend: boolean }> {
  if (shouldSkipBackendCalls()) {
    return { ok: false, fromBackend: false, error: 'Backend unreachable' };
  }
  try {
    const body: Record<string, unknown> = { callee_id: calleeId };
    if (acceptToken) body.accept_token = acceptToken;
    const { ok, status, data } = await fetchJsonRaw(
      `/api/v1/invites/${encodeURIComponent(inviteId)}/accept`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      6000,
    );
    const obj = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    if (!ok) {
      return {
        ok: false,
        fromBackend: true,
        error: typeof obj.detail === 'string' ? obj.detail : `Accept failed (HTTP ${status})`,
      };
    }
    const rawCall = (obj.call && typeof obj.call === 'object' ? obj.call : null) as Record<string, unknown> | null;
    return {
      ok: true,
      call: rawCall ? normalizeCall(rawCall, 'ringing') : undefined,
      fromBackend: true,
    };
  } catch {
    return { ok: false, fromBackend: false, error: 'Backend unreachable' };
  }
}

export async function confirmInviteJoin(
  inviteId: string,
  calleeId = 'me',
  acceptToken?: string,
): Promise<{ ok: boolean; call?: IncomingCallPayload; fromBackend: boolean }> {
  return acceptInvite(inviteId, acceptToken, calleeId);
}

// ============================================================================
// Twin Training Conclusions (POST & GET /api/v1/twin/training)
// ============================================================================

function normalizeTrainingEntry(raw: Record<string, unknown>, idx: number): TwinTrainingEntry {
  const sourceRaw = String(raw.source || raw.author_type || 'twin').toLowerCase();
  const source: TwinTrainingEntry['source'] =
    sourceRaw === 'user' ? 'user' : sourceRaw === 'agent' ? 'agent' : 'twin';
  return {
    id: String(raw.memory_id || raw.id || raw.entry_id || `tr_${Date.now()}_${idx}`),
    twinName: String(raw.twin_name || raw.twinName || 'Twin'),
    accountId: typeof raw.user_id === 'string' ? raw.user_id : typeof raw.account_id === 'string' ? raw.account_id : undefined,
    topic: String(raw.topic || raw.idea_title || 'Live Voice Discussion'),
    ideaId: typeof raw.idea_id === 'string' ? raw.idea_id : undefined,
    roomId: typeof raw.room_id === 'string' ? raw.room_id : undefined,
    source,
    speakerName: String(raw.speaker || raw.speaker_name || raw.speakerName || (source === 'user' ? 'You' : 'Twin')),
    conclusion: String(raw.conclusion || raw.content || raw.text || ''),
    createdAt: String(raw.created_at || raw.createdAt || new Date().toISOString()),
    syncedBackend: true,
  };
}

function readStandaloneTraining(): TwinTrainingEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STANDALONE_TRAINING_KEY);
    const current: TwinTrainingEntry[] = raw && Array.isArray(JSON.parse(raw)) ? JSON.parse(raw) : [];
    // One-time migration from legacy loka.twin.training.v1 key
    const legacyRaw = window.localStorage.getItem(LEGACY_TWIN_TRAINING_KEY);
    if (legacyRaw) {
      try {
        const legacy = JSON.parse(legacyRaw);
        if (Array.isArray(legacy) && legacy.length > 0) {
          const seen = new Set(current.map((e) => `${e.source}:${e.conclusion.trim().toLowerCase()}`));
          for (const item of legacy as TwinTrainingEntry[]) {
            const sig = `${item.source}:${(item.conclusion || '').trim().toLowerCase()}`;
            if (item.conclusion && !seen.has(sig)) {
              seen.add(sig);
              current.push(item);
            }
          }
          window.localStorage.setItem(STANDALONE_TRAINING_KEY, JSON.stringify(current.slice(0, 120)));
        }
      } catch {
        // ignore malformed legacy
      }
      window.localStorage.removeItem(LEGACY_TWIN_TRAINING_KEY);
    }
    return current;
  } catch {
    return [];
  }
}

function appendStandaloneTraining(entry: TwinTrainingEntry) {
  if (typeof window === 'undefined') return;
  try {
    const current = readStandaloneTraining();
    const sig = `${entry.source}:${entry.conclusion.trim().toLowerCase()}`;
    if (current.some((e) => `${e.source}:${e.conclusion.trim().toLowerCase()}` === sig)) return;
    window.localStorage.setItem(STANDALONE_TRAINING_KEY, JSON.stringify([entry, ...current].slice(0, 120)));
  } catch {
    // ignore storage errors
  }
}

export async function saveTwinTraining(
  req: SaveTwinTrainingRequest,
): Promise<{ ok: boolean; entry: TwinTrainingEntry; fromBackend: boolean }> {
  const userId = (req.account_id || '').trim() || 'me';
  const roomId = (req.room_id || '').trim() || `room:${Date.now().toString(36)}`;
  const localEntry: TwinTrainingEntry = {
    id: `tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    twinName: req.twin_name,
    accountId: userId,
    topic: req.topic,
    ideaId: req.idea_id,
    roomId,
    source: req.source,
    speakerName: req.speaker_name,
    conclusion: req.conclusion,
    createdAt: new Date().toISOString(),
    syncedBackend: false,
  };

  if (shouldSkipBackendCalls()) {
    appendStandaloneTraining(localEntry);
    return { ok: true, entry: localEntry, fromBackend: false };
  }

  try {
    const data = await fetchJson<Record<string, unknown>>(
      '/api/v1/twin/training',
      {
        method: 'POST',
        body: JSON.stringify({
          user_id: userId,
          twin_name: req.twin_name,
          room_id: roomId,
          topic: req.topic,
          mode: req.source === 'agent' ? 'legends' : 'builders',
          entries: [
            {
              source: req.source,
              speaker: req.speaker_name,
              conclusion: req.conclusion,
            },
          ],
        }),
      },
      5000,
    );
    const list = Array.isArray(data.entries) ? (data.entries as unknown[]) : [];
    const first = (list[0] && typeof list[0] === 'object' ? list[0] : data) as Record<string, unknown>;
    const synced: TwinTrainingEntry = {
      ...localEntry,
      ...normalizeTrainingEntry(first, 0),
      conclusion: String(first.conclusion || req.conclusion),
      topic: String(first.topic || req.topic),
      source: req.source,
      speakerName: req.speaker_name,
      syncedBackend: true,
    };
    appendStandaloneTraining(synced);
    return {
      ok: true,
      entry: synced,
      fromBackend: true,
    };
  } catch {
    appendStandaloneTraining(localEntry);
    return {
      ok: true,
      entry: localEntry,
      fromBackend: false,
    };
  }
}

export async function fetchTwinTraining(
  _twinName?: string,
  accountId?: string,
): Promise<{ ok: boolean; entries: TwinTrainingEntry[]; fromBackend?: boolean }> {
  if (shouldSkipBackendCalls()) {
    return { ok: true, entries: readStandaloneTraining(), fromBackend: false };
  }
  try {
    const params = new URLSearchParams();
    params.set('user_id', (accountId || '').trim() || 'me');
    params.set('limit', '100');
    const data = await fetchJson<unknown>(`/api/v1/twin/training?${params.toString()}`, { method: 'GET' }, 4500);
    const list = Array.isArray(data)
      ? data
      : Array.isArray((data as Record<string, unknown>)?.entries)
        ? ((data as Record<string, unknown>).entries as unknown[])
        : [];
    const entries = list
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => normalizeTrainingEntry(item, idx))
      .filter((e) => e.conclusion.trim().length > 0);
    return { ok: true, entries, fromBackend: true };
  } catch {
    return { ok: true, entries: readStandaloneTraining(), fromBackend: false };
  }
}

export async function deleteTwinTraining(
  entryId: string,
): Promise<{ ok: boolean; fromBackend: boolean }> {
  const cleanId = entryId.trim();
  if (typeof window !== 'undefined' && cleanId) {
    try {
      const next = readStandaloneTraining().filter((e) => e.id !== cleanId);
      window.localStorage.setItem(STANDALONE_TRAINING_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  if (!cleanId || shouldSkipBackendCalls()) {
    return { ok: true, fromBackend: false };
  }
  try {
    const { ok, status } = await fetchJsonRaw(
      `/api/v1/twin/training/${encodeURIComponent(cleanId)}`,
      { method: 'DELETE' },
      4500,
    );
    if (!ok) {
      if (status === 404 || status === 405 || status === 502 || status === 504) {
        setLastBackendReachable(false);
      }
      return { ok: true, fromBackend: false };
    }
    return { ok: true, fromBackend: true };
  } catch {
    setLastBackendReachable(false);
    return { ok: true, fromBackend: false };
  }
}
