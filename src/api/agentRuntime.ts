/**
 * agentRuntime.ts — Real Upstream External Agent Loader & Executor
 *
 * 1. Fetches real community-maintained GitHub Agent definitions (SKILL.md / AGENT.md / ElizaOS character.json)
 *    directly from raw.githubusercontent.com (CORS-enabled) with in-memory caching.
 * 2. Invokes real running external Agent HTTP endpoints (OpenClaw Gateway / OpenAI-compatible Agent /
 *    ElizaOS REST /{agentId}/message / Custom HTTP Agent).
 * 3. Persists user-imported external agents in localStorage (and syncs to /api/v1/agents/custom when online).
 */

import type { DirectHistoryTurn } from './directLlm';
import {
  getPlatformBase,
  setLastBackendReachable,
  shouldSkipBackendCalls,
  type PlatformPerson,
} from './platform';

export type AgentSourceKind =
  | 'github_skill'
  | 'hf_weights'
  | 'external_endpoint'
  | 'open_source_repo'
  | 'profile_only';

export type ExternalAgentProtocol = 'openai' | 'elizaos' | 'custom';

export interface FetchedUpstreamSkill {
  ok: boolean;
  url: string;
  repoSlug: string;
  format: 'markdown' | 'elizaos_json';
  rawChars: number;
  usedChars: number;
  systemPrompt: string;
  preview: string;
  fetchedAt: number;
  error?: string;
}

export interface ExternalEndpointCallParams {
  endpointUrl: string;
  protocol: ExternalAgentProtocol;
  apiKey?: string;
  model?: string;
  agentId?: string;
  speakerName: string;
  topic?: string;
  userName?: string;
  userMessage: string;
  history?: DirectHistoryTurn[];
  roomId?: string;
  timeoutMs?: number;
}

export interface ExternalEndpointCallResult {
  ok: boolean;
  content?: string;
  host: string;
  protocol: ExternalAgentProtocol;
  model: string;
  latencyMs: number;
  status?: number;
  code?: string;
  detail?: string;
}

export interface CustomExternalAgent {
  id: string;
  key: string;
  name: string;
  role: string;
  org: string;
  bio: string;
  sourceKind: 'external_endpoint' | 'github_skill' | 'hf_weights';
  upstreamSkillUrl?: string;
  hfModelId?: string;
  hfUrl?: string;
  externalEndpointUrl?: string;
  externalProtocol?: ExternalAgentProtocol;
  externalApiKey?: string;
  externalModel?: string;
  createdAt: string;
}

const CUSTOM_AGENTS_STORAGE_KEY = 'lokachat_custom_external_agents_v1';
const MAX_SKILL_CHARS = 10_000;

const skillCache = new Map<string, FetchedUpstreamSkill>();

/** Convert a GitHub blob URL into raw.githubusercontent.com if needed */
export function normalizeRawGitHubUrl(rawUrl: string): string {
  const clean = rawUrl.trim();
  const blobMatch = clean.match(
    /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i,
  );
  if (blobMatch) {
    return `https://raw.githubusercontent.com/${blobMatch[1]}/${blobMatch[2]}/${blobMatch[3]}`;
  }
  return clean;
}

export function extractGitHubRepoSlug(url: string): string {
  const clean = normalizeRawGitHubUrl(url);
  const m = clean.match(
    /^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\//i,
  );
  if (m) return `${m[1]}/${m[2]}`;
  const g = clean.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)/i);
  if (g) return `${g[1]}/${g[2]}`;
  try {
    return new URL(clean).hostname;
  } catch {
    return 'upstream';
  }
}

export function formatCharsLabel(chars: number): string {
  if (chars >= 1000) return `${(chars / 1000).toFixed(1)}k chars`;
  return `${chars} chars`;
}

function parseElizaCharacterJson(rawText: string): string | null {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const sections: string[] = [];

    if (typeof parsed.name === 'string' && parsed.name.trim()) {
      sections.push(`# Character: ${parsed.name.trim()}`);
    }
    if (typeof parsed.system === 'string' && parsed.system.trim()) {
      sections.push(`## System\n${parsed.system.trim()}`);
    }

    const pushList = (label: string, val: unknown) => {
      if (typeof val === 'string' && val.trim()) {
        sections.push(`## ${label}\n${val.trim()}`);
      } else if (Array.isArray(val) && val.length > 0) {
        const items = val
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter(Boolean)
          .slice(0, 24);
        if (items.length > 0) {
          sections.push(`## ${label}\n${items.map((x) => `- ${x}`).join('\n')}`);
        }
      }
    };

    pushList('Bio', parsed.bio);
    pushList('Lore', parsed.lore);
    pushList('Knowledge', parsed.knowledge);
    pushList('Topics', parsed.topics);
    pushList('Adjectives', parsed.adjectives);

    if (parsed.style && typeof parsed.style === 'object') {
      const styleObj = parsed.style as Record<string, unknown>;
      pushList('Style (All)', styleObj.all);
      pushList('Style (Chat)', styleObj.chat);
      pushList('Style (Post)', styleObj.post);
    }

    if (Array.isArray(parsed.messageExamples) && parsed.messageExamples.length > 0) {
      const exLines: string[] = [];
      for (const conv of parsed.messageExamples.slice(0, 5)) {
        if (!Array.isArray(conv)) continue;
        const turns = conv
          .map((t) => {
            if (!t || typeof t !== 'object') return '';
            const rec = t as Record<string, unknown>;
            const who = String(rec.user || rec.name || 'Speaker');
            const c = rec.content as Record<string, unknown> | string | undefined;
            const txt = typeof c === 'string' ? c : typeof c?.text === 'string' ? c.text : '';
            return txt ? `${who}: ${txt}` : '';
          })
          .filter(Boolean);
        if (turns.length > 0) exLines.push(turns.join('\n'));
      }
      if (exLines.length > 0) {
        sections.push(`## Message Examples\n${exLines.join('\n---\n')}`);
      }
    }

    if (sections.length === 0) return null;
    return sections.join('\n\n').slice(0, MAX_SKILL_CHARS);
  } catch {
    return null;
  }
}

export function getCachedUpstreamSkill(url?: string): FetchedUpstreamSkill | null {
  if (!url) return null;
  return skillCache.get(normalizeRawGitHubUrl(url)) || null;
}

/**
 * Live-fetch & parse an upstream GitHub SKILL.md / AGENT.md / ElizaOS character.json
 */
export async function fetchUpstreamAgentSkill(
  rawUrl: string,
  forceRefresh = false,
): Promise<FetchedUpstreamSkill> {
  const normalizedUrl = normalizeRawGitHubUrl(rawUrl);
  const repoSlug = extractGitHubRepoSlug(normalizedUrl);

  if (!forceRefresh) {
    const hit = skillCache.get(normalizedUrl);
    if (hit && hit.ok) return hit;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(normalizedUrl, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        ok: false,
        url: normalizedUrl,
        repoSlug,
        format: 'markdown',
        rawChars: 0,
        usedChars: 0,
        systemPrompt: '',
        preview: '',
        fetchedAt: Date.now(),
        error: `HTTP ${res.status} fetching upstream skill`,
      };
    }
    const rawText = await res.text();
    const trimmed = rawText.trim();
    const rawChars = trimmed.length;
    const looksJson =
      normalizedUrl.toLowerCase().endsWith('.json') ||
      (trimmed.startsWith('{') && trimmed.endsWith('}'));

    let format: 'markdown' | 'elizaos_json' = 'markdown';
    let systemPrompt = trimmed.slice(0, MAX_SKILL_CHARS);

    if (looksJson) {
      const parsedEliza = parseElizaCharacterJson(trimmed);
      if (parsedEliza) {
        format = 'elizaos_json';
        systemPrompt = parsedEliza;
      }
    }

    const result: FetchedUpstreamSkill = {
      ok: rawChars > 0,
      url: normalizedUrl,
      repoSlug,
      format,
      rawChars,
      usedChars: systemPrompt.length,
      systemPrompt,
      preview: systemPrompt.slice(0, 600),
      fetchedAt: Date.now(),
      error: rawChars > 0 ? undefined : 'Upstream file is empty',
    };
    if (result.ok) {
      skillCache.set(normalizedUrl, result);
    }
    return result;
  } catch (err) {
    const msg =
      err instanceof DOMException && err.name === 'AbortError'
        ? 'Timed out fetching upstream skill'
        : err instanceof Error
          ? err.message
          : 'Network error fetching upstream skill';
    return {
      ok: false,
      url: normalizedUrl,
      repoSlug,
      format: 'markdown',
      rawChars: 0,
      usedChars: 0,
      systemPrompt: '',
      preview: '',
      fetchedAt: Date.now(),
      error: msg,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url.slice(0, 42);
  }
}

/**
 * Invoke a real running external Agent HTTP endpoint
 * Supports OpenAI-compatible (OpenClaw / LiteLLM / custom), ElizaOS REST, and custom JSON endpoints.
 */
export async function callExternalAgentEndpoint(
  params: ExternalEndpointCallParams,
): Promise<ExternalEndpointCallResult> {
  const cleanUrl = params.endpointUrl.trim().replace(/\/+$/, '');
  const host = hostOf(cleanUrl);
  const protocol = params.protocol || 'openai';
  const model = (params.model || '').trim() || 'default';
  const timeoutMs = params.timeoutMs ?? 45000;
  const t0 = performance.now();

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (params.apiKey?.trim()) {
      headers.Authorization = `Bearer ${params.apiKey.trim()}`;
    }

    let targetUrl = cleanUrl;
    let bodyObj: Record<string, unknown>;

    if (protocol === 'openai') {
      if (!/\/chat\/completions$/i.test(cleanUrl)) {
        targetUrl = `${cleanUrl}/chat/completions`;
      }
      const recent = (params.history || []).slice(-12).map((h) => ({
        role: h.role,
        content: h.content,
      }));
      const last = recent[recent.length - 1];
      if (!last || last.role !== 'user' || last.content !== params.userMessage.trim()) {
        recent.push({ role: 'user', content: params.userMessage.trim() });
      }
      bodyObj = {
        model,
        messages: params.topic
          ? [{ role: 'system', content: `Current roundtable topic: ${params.topic}` }, ...recent]
          : recent,
      };
    } else if (protocol === 'elizaos') {
      if (!/\/message$/i.test(cleanUrl)) {
        const agentSlug = encodeURIComponent(params.agentId || model || 'default');
        targetUrl = `${cleanUrl}/${agentSlug}/message`;
      }
      bodyObj = {
        text: params.userMessage.trim(),
        userId: params.userName || 'user',
        userName: params.userName || 'You',
        roomId: params.roomId || 'lokachat-room',
      };
    } else {
      bodyObj = {
        message: params.userMessage.trim(),
        text: params.userMessage.trim(),
        topic: params.topic || '',
        speaker_name: params.speakerName,
        user_name: params.userName || 'You',
        room_id: params.roomId || 'lokachat-room',
        history: (params.history || []).slice(-12),
      };
    }

    const res = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyObj),
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - t0);
    const rawText = await res.text();

    if (!res.ok) {
      return {
        ok: false,
        host,
        protocol,
        model,
        latencyMs,
        status: res.status,
        code: 'EXTERNAL_AGENT_ERROR',
        detail: `External Agent (${host}) HTTP ${res.status}: ${rawText.slice(0, 200)}`,
      };
    }

    let content = '';
    try {
      const data = JSON.parse(rawText) as unknown;
      if (Array.isArray(data)) {
        // ElizaOS returns [{ user, text, action? }, ...]
        content = data
          .map((item) =>
            item && typeof item === 'object'
              ? String((item as Record<string, unknown>).text || (item as Record<string, unknown>).content || '')
              : '',
          )
          .filter(Boolean)
          .join('\n\n')
          .trim();
      } else if (data && typeof data === 'object') {
        const obj = data as Record<string, unknown>;
        const choices = Array.isArray(obj.choices) ? obj.choices : [];
        const firstChoice = choices[0] as Record<string, unknown> | undefined;
        const msgObj = firstChoice?.message as Record<string, unknown> | undefined;
        content = String(
          msgObj?.content ||
            obj.reply ||
            obj.text ||
            obj.content ||
            obj.message ||
            obj.output ||
            '',
        ).trim();
      }
    } catch {
      content = rawText.trim();
    }

    if (!content) {
      return {
        ok: false,
        host,
        protocol,
        model,
        latencyMs,
        code: 'EXTERNAL_AGENT_EMPTY',
        detail: `External Agent (${host}) returned an empty payload.`,
      };
    }

    return {
      ok: true,
      content,
      host,
      protocol,
      model,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - t0);
    const msg =
      err instanceof DOMException && err.name === 'AbortError'
        ? `Timed out after ${Math.round(timeoutMs / 1000)}s`
        : err instanceof Error
          ? err.message
          : 'Network/CORS error';
    return {
      ok: false,
      host,
      protocol,
      model,
      latencyMs,
      code: 'EXTERNAL_AGENT_UNREACHABLE',
      detail: `Could not reach External Agent at ${host} (${msg}).`,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

// ============================================================================
// User-Imported Custom External Agents (localStorage + optional backend sync)
// ============================================================================

export function readCustomExternalAgents(): CustomExternalAgent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_AGENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomExternalAgent[]) : [];
  } catch {
    return [];
  }
}

function writeCustomExternalAgents(list: CustomExternalAgent[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_AGENTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export async function saveCustomExternalAgent(input: {
  name: string;
  role?: string;
  org?: string;
  bio?: string;
  sourceKind: 'external_endpoint' | 'github_skill' | 'hf_weights';
  upstreamSkillUrl?: string;
  hfModelId?: string;
  externalEndpointUrl?: string;
  externalProtocol?: ExternalAgentProtocol;
  externalApiKey?: string;
  externalModel?: string;
}): Promise<CustomExternalAgent> {
  const id = `ext_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const normalizedSkill = input.upstreamSkillUrl
    ? normalizeRawGitHubUrl(input.upstreamSkillUrl)
    : undefined;
  const cleanHf = input.hfModelId?.trim() || undefined;
  const cleanEndpoint = input.externalEndpointUrl?.trim() || undefined;

  const derivedOrg =
    input.org?.trim() ||
    (input.sourceKind === 'github_skill' && normalizedSkill
      ? extractGitHubRepoSlug(normalizedSkill)
      : input.sourceKind === 'hf_weights' && cleanHf
        ? cleanHf.split('/')[0] || 'HuggingFace'
        : cleanEndpoint
          ? hostOf(cleanEndpoint)
          : 'External Agent');

  const agent: CustomExternalAgent = {
    id,
    key: `agent:custom:${id}`,
    name: input.name.trim(),
    role:
      input.role?.trim() ||
      (input.sourceKind === 'external_endpoint'
        ? `External ${input.externalProtocol || 'openai'} Agent`
        : input.sourceKind === 'github_skill'
          ? 'Imported GitHub SKILL.md Agent'
          : 'Imported HuggingFace Trained Agent'),
    org: derivedOrg,
    bio:
      input.bio?.trim() ||
      (input.sourceKind === 'external_endpoint' && cleanEndpoint
        ? `Live external agent endpoint at ${cleanEndpoint}`
        : input.sourceKind === 'github_skill' && normalizedSkill
          ? `Live GitHub skill loaded from ${extractGitHubRepoSlug(normalizedSkill)}`
          : cleanHf
            ? `Trained HuggingFace weights: ${cleanHf}`
            : 'Imported external agent'),
    sourceKind: input.sourceKind,
    upstreamSkillUrl: normalizedSkill,
    hfModelId: cleanHf,
    hfUrl: cleanHf ? `https://huggingface.co/${cleanHf}` : undefined,
    externalEndpointUrl: cleanEndpoint,
    externalProtocol: input.externalProtocol || 'openai',
    externalApiKey: input.externalApiKey?.trim() || undefined,
    externalModel: input.externalModel?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  const current = readCustomExternalAgents();
  writeCustomExternalAgents([agent, ...current]);

  // Best-effort sync to optional backend /api/v1/agents/custom (strictly matching CustomExternalAgentIn schema)
  if (!shouldSkipBackendCalls()) {
    try {
      const backendMode =
        agent.sourceKind === 'external_endpoint'
          ? 'endpoint'
          : agent.sourceKind === 'hf_weights'
            ? 'hf_model'
            : 'github_skill';
      void fetch(`${getPlatformBase()}/api/v1/agents/custom`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: agent.name,
          role: agent.role,
          org: agent.org,
          bio: agent.bio,
          mode: backendMode,
          endpoint_url: agent.externalEndpointUrl || '',
          endpoint_protocol: agent.externalProtocol || 'openai',
          upstream_skill_url: agent.upstreamSkillUrl || '',
          hf_model_id: agent.hfModelId || '',
          secret_key: agent.externalApiKey || '',
          avatar_url: '',
          tags: ['custom', backendMode],
        }),
      })
        .then((res) => {
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (
            res.status === 404 ||
            res.status === 405 ||
            res.status === 502 ||
            res.status === 504 ||
            ct.includes('text/html')
          ) {
            setLastBackendReachable(false);
          }
        })
        .catch(() => {
          setLastBackendReachable(false);
        });
    } catch {
      setLastBackendReachable(false);
    }
  }

  return agent;
}

export function deleteCustomExternalAgent(agentId: string): CustomExternalAgent[] {
  const next = readCustomExternalAgents().filter((a) => a.id !== agentId);
  writeCustomExternalAgents(next);
  if (!shouldSkipBackendCalls()) {
    try {
      void fetch(`${getPlatformBase()}/api/v1/agents/custom/${encodeURIComponent(agentId)}`, {
        method: 'DELETE',
      })
        .then((res) => {
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (
            res.status === 404 ||
            res.status === 405 ||
            res.status === 502 ||
            res.status === 504 ||
            ct.includes('text/html')
          ) {
            setLastBackendReachable(false);
          }
        })
        .catch(() => {
          setLastBackendReachable(false);
        });
    } catch {
      setLastBackendReachable(false);
    }
  }
  return next;
}

export function customAgentToPlatformPerson(a: CustomExternalAgent): PlatformPerson {
  const repoSlug = a.upstreamSkillUrl ? extractGitHubRepoSlug(a.upstreamSkillUrl) : undefined;
  return {
    key: a.key,
    name: a.name,
    role: a.role,
    org: a.org,
    domain: a.sourceKind,
    avatarUrl: '',
    bio: a.bio,
    matchPct: 99,
    passedChecks: 10,
    totalChecks: 10,
    reasons: [a.bio],
    tags: ['external', a.sourceKind],
    githubRepo: repoSlug && repoSlug.includes('/') ? repoSlug : undefined,
    githubUrl: repoSlug && repoSlug.includes('/') ? `https://github.com/${repoSlug}` : undefined,
    agentTier: 'github_agent',
    agentSourceKind: a.sourceKind,
    upstreamSkillUrl: a.upstreamSkillUrl,
    hfModelId: a.hfModelId,
    hfUrl: a.hfUrl,
    externalEndpointUrl: a.externalEndpointUrl,
    externalProtocol: a.externalProtocol,
    externalApiKey: a.externalApiKey,
    externalModel: a.externalModel,
    fromBackend: false,
  };
}
