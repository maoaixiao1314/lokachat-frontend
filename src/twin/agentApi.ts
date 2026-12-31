import { localZone, type AgentInlineAction, type InlinePersonItem } from "../api/twin";

export type { AgentInlineAction };

export interface BrowserActionLogItem {
  at: string;
  action: string;
  detail: string;
}

export interface CloudBrowserSession {
  session_id: string;
  twin_id: string;
  provider: "browserbase" | "steel" | "preview";
  status: "running" | "needs_takeover" | "closed";
  current_url: string;
  live_view_url: string | null;
  needs_takeover_reason: string | null;
  error: string | null;
  started_at: string;
  action_log: BrowserActionLogItem[];
}

export interface AgentTraceStep {
  id: string;
  tool: string;
  title: string;
  status: "running" | "done" | "needs_takeover";
}

export interface AgentRunResult {
  sessionId: string;
  queued?: boolean;
  id: string;
  prompt: string;
  steps: AgentTraceStep[];
  answer: string;
  actions?: AgentInlineAction[];
  people?: InlinePersonItem[];
  peopleQuery?: string;
  running: boolean;
}

async function authHeaders(getToken?: () => Promise<string | null>): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (getToken) {
    const tok = await getToken().catch(() => null);
    if (tok && tok !== "via-proxy") {
      headers.Authorization = `Bearer ${tok}`;
    }
  }
  return headers;
}

export function isAutonomousAgentIntent(text: string): boolean {
  return /(浏览器|打开|登录|登陆|授权|连接|绑定|弹出来|没弹出|gmail|谷歌邮箱|领英|linkedin|推特|twitter|x\.com|\bx\b|聊天软件|电报|telegram|slack|发私信|私信|发邮件|发消息|未读邮件|看.*邮件|分析.*邮件|邮箱|github|仓库|提交|定时找人|追踪|帮我找|找投资人|找项目|找合作|找用户|外联|草拟|dm\s|browse|open\s+http|https?:\/\/|find\s+(?:seed\s+)?(?:investors|founders|partners|people|users)|send\s+email|reach\s+out|unread\s+email|check\s+.*email)/i.test(
    text,
  );
}

export function createAgentApi(twinId: string, getToken?: () => Promise<string | null>) {
  const base = `/api/twin/v1/twins/${encodeURIComponent(twinId)}`;

  return {
    async startBrowser(url = "https://www.linkedin.com/feed/"): Promise<CloudBrowserSession> {
      const res = await fetch(`${base}/browser/session`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ url }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { session: CloudBrowserSession };
      return data.session;
    },

    async browserAction(
      action: "navigate" | "takeover_start" | "takeover_resume" | "prepare_dm" | "close",
      opts?: { url?: string; text?: string; reason?: string },
    ): Promise<CloudBrowserSession> {
      const res = await fetch(`${base}/browser/action`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ action, ...opts }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { session: CloudBrowserSession };
      return data.session;
    },

    async closeBrowser(): Promise<void> {
      await fetch(`${base}/browser/session`, {
        method: "DELETE",
        headers: await authHeaders(getToken),
      }).catch(() => undefined);
    },

    async startOneClickOAuth(scope: string): Promise<{ configured: boolean; provider: string; url: string | null; error?: string | null }> {
      const res = await fetch(`${base}/oauth/${encodeURIComponent(scope)}/connect`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ return_origin: location.origin }),
      });
      if (!res.ok) return { configured: false, provider: "none", url: null };
      return (await res.json()) as { configured: boolean; provider: string; url: string | null; error?: string | null };
    },

    async peopleSuggestions(
      sessionId?: string,
      refresh = false,
    ): Promise<{ suggestions: string[]; source: string }> {
      const res = await fetch(`${base}/people/suggestions`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ session_id: sessionId || "main", refresh }),
      });
      if (!res.ok) return { suggestions: [], source: "error" };
      return (await res.json()) as { suggestions: string[]; source: string };
    },

    async runAgentStream(prompt: string, handlers: AgentRunHandlers, sessionId?: string): Promise<void> {
      const res = await fetch(`${base}/agent/run`, {
        method: "POST",
        headers: await authHeaders(getToken),
        body: JSON.stringify({ prompt, session_id: sessionId || "main", timezone: localZone() || undefined }),
      });
      await readRun(res, handlers);
    },

    /** Watch work already under way. It replays everything so far, then carries on. */
    async watchRun(runId: string, handlers: AgentRunHandlers): Promise<void> {
      await readRun(
        await fetch(`${base}/agent/runs/${encodeURIComponent(runId)}/stream`, { headers: await authHeaders(getToken) }),
        handlers,
      );
    },

    async liveRuns(): Promise<LiveRun[]> {
      const res = await fetch(`${base}/agent/runs`, { headers: await authHeaders(getToken) });
      if (!res.ok) throw new RunError(res.status);
      return ((await res.json()) as { runs: LiveRun[] }).runs;
    },

    async stopRun(runId: string): Promise<void> {
      const res = await fetch(`${base}/agent/runs/${encodeURIComponent(runId)}/stop`, {
        method: "POST",
        headers: await authHeaders(getToken),
      });
      if (!res.ok) throw new RunError(res.status);
    },
  };
}

export type LiveRun = { id: string; session_id: string; prompt: string; stopping: boolean };

export type AgentRunHandlers = {
  /** The work now has a life of its own and can be watched again under this id. */
  onRun?: (runId: string) => void;
  onStep: (step: AgentTraceStep) => void;
  onWorkspace: (payload: { mode: string; search?: unknown; session?: CloudBrowserSession }) => void;
  onAnswer: (text: string, actions?: AgentInlineAction[], memories?: string[]) => void;
};

export class RunError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

/** The stream closed in good order without an answer. */
export class RunEnded extends Error {}

async function readRun(res: Response, handlers: AgentRunHandlers): Promise<void> {
  if (!res.ok || !res.body) throw new RunError(res.status);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let currentEvent = "message";
  let answered = false;

  while (true) {
    const { done, value } = await reader.read();
    buf += done ? dec.decode() + "\n" : dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith("event:")) {
        currentEvent = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        const payload = JSON.parse(line.slice(5).trim());
        if (currentEvent === "run") handlers.onRun?.(payload.id);
        else if (currentEvent === "step") handlers.onStep(payload as AgentTraceStep);
        else if (currentEvent === "workspace") handlers.onWorkspace(payload);
        else if (currentEvent === "answer" && !answered) {
          if (typeof payload?.text !== "string" || !payload.text.trim()) {
            throw new Error("Empty agent answer");
          }
          answered = true;
          handlers.onAnswer(
            payload.text,
            Array.isArray(payload.actions) ? payload.actions : undefined,
            Array.isArray(payload.memories) ? payload.memories : undefined,
          );
        }
      }
    }
    if (done || answered) break;
  }
  if (!answered) throw new RunEnded("Agent stream closed before answer");
  await reader.cancel().catch(() => undefined);
}
