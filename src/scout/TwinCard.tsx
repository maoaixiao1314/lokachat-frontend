import React, { useCallback, useEffect, useRef, useState } from "react";
import type { TwinActivity, twinClient } from "../api/twin";
import { lang, tr } from "../i18n";
import { MemoryList, dayLabel, type TwinMemory } from "./TwinMemory";
import {
  isTakenOver,
  type OpenOAuthGrant,
  type ScoutBrowserSession,
  type ScoutSourcesResponse,
  type TwinV2Profile,
} from "./scoutApi";

/** Each line says only what the Twin can do with that app today. Check the server's scopes
 *  and tools before changing one. */
const APPS: { scope: string; zh: string; en: string; canZh: string; canEn: string }[] = [
  { scope: "mail", zh: "Gmail", en: "Gmail", canZh: "能读邮件，你让它发时能发", canEn: "Reads mail, and sends when you ask" },
  { scope: "calendar", zh: "Google 日历", en: "Google Calendar", canZh: "能看日程，不能改", canEn: "Sees your schedule, can't change it" },
  { scope: "gdrive", zh: "Google Drive", en: "Google Drive", canZh: "能看文件，不能改", canEn: "Sees your files, can't change them" },
  { scope: "git", zh: "GitHub", en: "GitHub", canZh: "看你的仓库和提交记录", canEn: "Sees your repositories and commits" },
  { scope: "notion", zh: "Notion", en: "Notion", canZh: "看你授权的页面", canEn: "Sees the pages you share" },
  { scope: "slack", zh: "Slack", en: "Slack", canZh: "看你所在频道的消息", canEn: "Sees messages in your channels" },
];

export function appName(scope: string): string {
  const app = APPS.find((a) => a.scope === scope);
  return app ? tr(app.zh, app.en) : scope;
}

const ROLES = [
  { id: "Founder", zh: "创始人", en: "Founder" },
  { id: "Investor", zh: "投资者", en: "Investor" },
  { id: "Operator", zh: "操盘手", en: "Operator" },
  { id: "Researcher", zh: "研究员", en: "Researcher" },
];
const TONES = [
  { id: "Brief", zh: "简洁", en: "Brief" },
  { id: "Warm", zh: "温暖", en: "Warm" },
  { id: "Direct", zh: "直接", en: "Direct" },
];
const LENSES = [
  { id: "evidence", zh: "先看证据", en: "Evidence first" },
  { id: "demand", zh: "先找能聊上的", en: "Easy to reach" },
  { id: "owner", zh: "先找一线负责人", en: "Hands-on owners" },
  { id: "balanced", zh: "都考虑", en: "A bit of each" },
];
const nameOf = (list: { id: string; zh: string; en: string }[], id: string) => {
  const hit = list.find((x) => x.id === id);
  return hit ? tr(hit.zh, hit.en) : id;
};

function Pick({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: { id: string; zh: string; en: string }[];
  value: string;
  onPick: (id: string) => void;
}) {
  return (
    <fieldset className="tw-pick">
      <legend>{label}</legend>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          className={`tw-b${value === o.id ? " is-primary" : ""}`}
          aria-pressed={value === o.id}
          onClick={() => onPick(o.id)}
        >
          {tr(o.zh, o.en)}
        </button>
      ))}
    </fieldset>
  );
}

function About({
  profile,
  memory,
  onSave,
  onOpenMemory,
}: {
  profile: TwinV2Profile;
  memory: TwinMemory;
  onSave: (patch: Partial<TwinV2Profile>) => Promise<void>;
  onOpenMemory: () => void;
}) {
  const [draft, setDraft] = useState<TwinV2Profile | null>(null);
  const [state, setState] = useState<"" | "saving" | "failed">("");

  if (draft) {
    const set = (patch: Partial<TwinV2Profile>) => setDraft({ ...draft, ...patch });
    const save = async (e: React.FormEvent) => {
      e.preventDefault();
      setState("saving");
      const { role, tone, bias } = draft;
      const name = draft.twin_name.trim();
      try {
        await onSave({
          role,
          tone,
          bias,
          goal: draft.goal.trim(),
          exclusions: draft.exclusions.trim(),
          // Left blank, the stored name stays as it is.
          ...(name ? { twin_name: name } : {}),
        });
        setDraft(null);
        setState("");
      } catch {
        setState("failed");
      }
    };
    return (
      <form className="tw-form" onSubmit={(e) => void save(e)}>
        <label>
          {tr("怎么称呼它", "What to call it")}
          <input
            className="tw-field"
            maxLength={24}
            value={draft.twin_name}
            onChange={(e) => set({ twin_name: e.target.value })}
          />
        </label>
        <Pick label={tr("你的身份", "You are")} options={ROLES} value={draft.role} onPick={(role) => set({ role })} />
        <Pick label={tr("它怎么说话", "How it talks")} options={TONES} value={draft.tone} onPick={(tone) => set({ tone })} />
        <Pick
          label={tr("帮你挑人时更看重", "When picking people for you")}
          options={LENSES}
          value={draft.bias}
          onPick={(bias) => set({ bias })}
        />
        <label>
          {tr("你现在最想做成的事", "What you most want to get done")}
          <textarea className="tw-field" rows={2} value={draft.goal} onChange={(e) => set({ goal: e.target.value })} />
        </label>
        <label>
          {tr("找人时不要哪些人", "Who to leave out when finding people")}
          <input
            className="tw-field"
            value={draft.exclusions}
            onChange={(e) => set({ exclusions: e.target.value })}
            placeholder={tr("例如：中介、外包公司", "e.g. brokers, agencies")}
          />
        </label>
        <div className="tw-save">
          {state === "failed" && (
            <p className="tw-error" role="alert">
              {tr("没有保存成功，请再试一次。", "Couldn't save. Please try again.")}
            </p>
          )}
          <button type="button" className="tw-b" onClick={() => setDraft(null)}>
            {tr("取消", "Cancel")}
          </button>
          <button type="submit" className="tw-b is-primary" disabled={state === "saving"}>
            {state === "saving" ? tr("正在保存…", "Saving…") : tr("保存", "Save")}
          </button>
        </div>
      </form>
    );
  }

  return (
    <>
      <h2>{tr("我是这样帮你的", "How I help you")}</h2>
      <dl className="tw-facts">
        <dt>{tr("你的身份", "You are")}</dt>
        <dd>{nameOf(ROLES, profile.role)}</dd>
        <dt>{tr("说话", "Talks")}</dt>
        <dd>{nameOf(TONES, profile.tone)}</dd>
        <dt>{tr("挑人", "Picks people")}</dt>
        <dd>{nameOf(LENSES, profile.bias)}</dd>
        <dt>{tr("最想做成", "Main goal")}</dt>
        <dd>{profile.goal || tr("还没告诉我", "You haven't told me yet")}</dd>
      </dl>
      <button type="button" className="tw-b" onClick={() => setDraft({ ...profile })}>
        {tr("修改", "Edit")}
      </button>

      <h2>{tr("我对你的了解", "What I know about you")}</h2>
      {memory.failed ? (
        <div className="tw-row" role="alert">
          <span>{tr("没有读出来。", "Couldn't load.")}</span>
          <button type="button" className="tw-b" onClick={() => void memory.reload()}>
            {tr("再试一次", "Try again")}
          </button>
        </div>
      ) : !memory.items ? (
        <p className="tw-mute">{tr("正在读取…", "Loading…")}</p>
      ) : memory.items.length + memory.toConfirm.length === 0 ? (
        <p className="tw-mute">{tr("还没有。多聊几次，我会慢慢记住。", "Nothing yet. I'll remember more as we talk.")}</p>
      ) : (
        <>
          <MemoryList items={memory.items.slice(0, 3)} memory={memory} />
          <button type="button" className="tw-b" onClick={onOpenMemory}>
            {memory.toConfirm.length
              ? tr(`看全部记忆，${memory.toConfirm.length} 条等你确认`, `All memories, ${memory.toConfirm.length} to confirm`)
              : tr(`看全部 ${memory.items.length} 条记忆`, `All ${memory.items.length} memories`)}
          </button>
        </>
      )}
    </>
  );
}

export const clock = (at: string) =>
  new Date(at).toLocaleTimeString(lang() === "zh" ? "zh-CN" : "en", { hour: "2-digit", minute: "2-digit" });

export function Reminders({
  items,
  onSettle,
}: {
  items: TwinActivity["followups"];
  onSettle: (id: string, status: "done" | "dismissed") => Promise<void>;
}) {
  return (
    <ul className="tw-list">
      {items.map((f) => (
        <li key={f.id} className="tw-act">
          <strong>{f.title}</strong>
          {f.due_at && (
            <p className="tw-mute">
              {new Date(f.due_at).toLocaleString(lang() === "zh" ? "zh-CN" : "en", {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          )}
          <div className="tw-links">
            <button type="button" className="tw-link" onClick={() => void onSettle(f.id, "done")}>
              {tr("已经办好", "Done")}
            </button>
            <button type="button" className="tw-link" onClick={() => void onSettle(f.id, "dismissed")}>
              {tr("不用提醒了", "Don't remind me")}
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ActivityRows({ items }: { items: TwinActivity["items"] }) {
  return (
    <ul className="tw-list">
      {items.map((item) => (
        <li key={item.id} className="tw-act">
          <strong>
            {item.kind === "sync"
              ? tr(`看了 ${appName(item.scope || "")}，${item.count} 条`, `Checked ${appName(item.scope || "")}, ${item.count} items`)
              : item.title}
          </strong>
          <p className="tw-mute">
            {clock(item.at)}
            {item.waiting && ` · ${tr("需要你接着操作", "Needs you to continue")}`}
          </p>
          {item.steps.length > 0 && (
            <details className="tw-steps">
              <summary>{tr("看过程", "What it did")}</summary>
              <ol>
                {item.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}

function Activity({ client, twinId }: { client: ReturnType<typeof twinClient>; twinId: string }) {
  const [data, setData] = useState<TwinActivity | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await client.activity(twinId));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [client, twinId]);
  useEffect(() => {
    void load();
  }, [load]);

  if (failed) {
    return (
      <div className="tw-state" role="alert">
        <p>{tr("动态没有读出来。", "Couldn't load activity.")}</p>
        <button type="button" className="tw-b" onClick={() => void load()}>
          {tr("再试一次", "Try again")}
        </button>
      </div>
    );
  }
  if (!data) return <p className="tw-state tw-mute">{tr("正在读取…", "Loading…")}</p>;
  if (data.items.length + data.running.length + data.followups.length === 0) {
    return (
      <p className="tw-state tw-mute">
        {tr("还没有动态。它替你办过的事会记在这里。", "Nothing yet. What it does for you is recorded here.")}
      </p>
    );
  }

  const settle = async (id: string, status: "done" | "dismissed") => {
    try {
      await client.setFollowup(twinId, id, { status });
      await load();
    } catch {
      setFailed(true);
    }
  };
  const days = new Map<string, TwinActivity["items"]>();
  for (const item of data.items) {
    const day = dayLabel(item.at);
    days.set(day, [...(days.get(day) || []), item]);
  }

  return (
    <>
      {data.running.length > 0 && (
        <>
          <h2>{tr("正在做", "Working on")}</h2>
          <ul className="tw-list">
            {data.running.map((job) => (
              <li key={job.id} className="tw-act">
                <strong>{tr(`正在读 ${job.name}`, `Reading ${job.name}`)}</strong>
              </li>
            ))}
          </ul>
        </>
      )}
      {data.followups.length > 0 && (
        <>
          <h2>{tr("会再提醒你", "Will remind you")}</h2>
          <Reminders items={data.followups} onSettle={(id, status) => settle(id, status)} />
        </>
      )}
      {[...days].map(([day, items]) => (
        <React.Fragment key={day}>
          <h2>{day}</h2>
          <ActivityRows items={items} />
        </React.Fragment>
      ))}
    </>
  );
}

function Apps({
  sources,
  grants,
  exchangeUrl,
  onConnect,
  onDisconnect,
  onRevoke,
}: {
  sources: ScoutSourcesResponse | null;
  grants: OpenOAuthGrant[];
  exchangeUrl: string;
  onConnect: (scope: string) => Promise<void>;
  onDisconnect: (scope: string) => Promise<void>;
  onRevoke: (grantId: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState("");
  const connected = new Map((sources?.connected || []).map((c) => [c.scope, c]));
  const open = APPS.filter((a) => !connected.has(a.scope) && sources?.providers?.[a.scope]);
  const isExchange = (g: OpenOAuthGrant) => /exchange/i.test(`${g.client_id} ${g.client_name}`);
  const exchangeConnected = grants.some(isExchange);

  const run = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    setFailed("");
    try {
      await work();
    } catch {
      setFailed(key);
    } finally {
      setBusy("");
    }
  };
  const row = (key: string, name: string, can: string, action: React.ReactNode) => (
    <li key={key} className="tw-app-row">
      <div>
        <strong>{name}</strong>
        <p className="tw-mute">{can}</p>
        {failed === key && (
          <p className="tw-error" role="alert">
            {tr("没有成功，请再试一次。", "That didn't work. Please try again.")}
          </p>
        )}
      </div>
      {action}
    </li>
  );
  const button = (key: string, label: string, name: string, work: () => Promise<void>) => (
    <button
      type="button"
      className="tw-b"
      disabled={busy === key}
      aria-label={`${label} ${name}`}
      onClick={() => void run(key, work)}
    >
      {label}
    </button>
  );

  if (!sources) return <p className="tw-state tw-mute">{tr("应用没有读出来，请刷新页面。", "Couldn't load apps. Please refresh.")}</p>;
  return (
    <>
      <h2>{tr("已连接", "Connected")}</h2>
      {connected.size + grants.length === 0 && <p className="tw-mute">{tr("还没有。", "None yet.")}</p>}
      <ul className="tw-list">
        {APPS.filter((a) => connected.has(a.scope)).map((a) =>
          row(
            a.scope,
            tr(a.zh, a.en),
            [connected.get(a.scope)?.account, tr(a.canZh, a.canEn)].filter(Boolean).join(" · "),
            button(a.scope, tr("断开", "Disconnect"), tr(a.zh, a.en), () => onDisconnect(a.scope)),
          ),
        )}
        {grants.map((g) =>
          row(
            g.grant_id,
            isExchange(g) ? tr("现金流交易所", "Cashflow Exchange") : g.client_name,
            isExchange(g)
              ? tr(
                  "看模拟持仓、准备模拟订单。每笔都等你确认，除非你在交易所开了自动交易",
                  "Sees simulated holdings and prepares simulated orders. Each waits for you unless you turned on automatic trading there",
                )
              : tr("可以使用你的分身", "Can use your Twin"),
            button(g.grant_id, tr("断开", "Disconnect"), g.client_name, () => onRevoke(g.grant_id)),
          ),
        )}
      </ul>
      {(open.length > 0 || !exchangeConnected) && <h2>{tr("可以连接", "Available")}</h2>}
      <ul className="tw-list">
        {open.map((a) =>
          row(
            a.scope,
            tr(a.zh, a.en),
            tr(a.canZh, a.canEn),
            button(a.scope, tr("连接", "Connect"), tr(a.zh, a.en), () => onConnect(a.scope)),
          ),
        )}
        {!exchangeConnected &&
          row(
            "exchange",
            tr("现金流交易所", "Cashflow Exchange"),
            tr("在交易所页面里连接你的分身", "Connect your Twin from the exchange page"),
            <a className="tw-b" href={exchangeUrl} target="_blank" rel="noopener noreferrer">
              {tr("去看看", "Open")}
            </a>,
          )}
      </ul>
    </>
  );
}

function Browser({
  session,
  busy,
  onRefresh,
  onOpen,
  onShow,
  onTakeover,
  onEnd,
}: {
  session: ScoutBrowserSession | null;
  busy: boolean;
  onRefresh: () => Promise<void>;
  onOpen: () => void;
  onShow: () => void;
  onTakeover: () => Promise<void>;
  onEnd: () => void;
}) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const load = useCallback(async () => {
    setState("loading");
    await onRefresh().then(() => setState("ready"), () => setState("failed"));
  }, [onRefresh]);
  useEffect(() => {
    void load();
  }, [load]);

  if (state === "loading" && !session) return <p className="tw-state tw-mute">{tr("正在读取…", "Loading…")}</p>;
  if (state === "failed") {
    return (
      <div className="tw-state" role="alert">
        <p>{tr("浏览器状态没有读出来。", "Couldn't check the browser.")}</p>
        <button type="button" className="tw-b" onClick={() => void load()}>
          {tr("再试一次", "Try again")}
        </button>
      </div>
    );
  }
  if (!session) {
    return (
      <>
        <h2>{tr("现在没有在用浏览器", "Not using the browser right now")}</h2>
        <p className="tw-mute">
          {tr(
            "需要看网页时，它会打开自己的浏览器。你也可以先进去登录常用网站，它下次就能接着用。",
            "It opens its own browser when it needs a web page. You can sign in to sites there first so it can use them later.",
          )}
        </p>
        <button type="button" className="tw-b" disabled={busy} onClick={onOpen}>
          {tr("打开浏览器", "Open the browser")}
        </button>
      </>
    );
  }
  const mine = isTakenOver(session);
  return (
    <>
      <h2>{mine ? tr("现在由你操作", "You have the controls") : tr("浏览器开着", "The browser is open")}</h2>
      <p className="tw-url">{session.current_url}</p>
      {session.needs_takeover_reason && lang() === "en" && <p className="tw-mute">{session.needs_takeover_reason}</p>}
      <div className="tw-row">
        <button type="button" className="tw-b is-primary" onClick={onShow}>
          {tr("看画面", "Show it")}
        </button>
        <button type="button" className="tw-b" disabled={busy} onClick={() => void onTakeover()}>
          {mine ? tr("交还给它", "Hand it back") : tr("我来操作", "Take over")}
        </button>
        <button type="button" className="tw-b" disabled={busy} onClick={onEnd}>
          {tr("关掉", "Close it")}
        </button>
      </div>
      <p className="tw-mute">{tr("关掉后，登录过的网站会保留。", "Sites you signed in to stay signed in after closing.")}</p>
    </>
  );
}

type CardTab = "about" | "activity" | "apps" | "browser";

export default function TwinCard({
  open,
  onClose,
  twinId,
  twinName,
  status,
  toast,
  profile,
  memory,
  client,
  sources,
  grants,
  exchangeUrl,
  browserSession,
  browserBusy,
  onSaveProfile,
  onOpenMemory,
  onConnect,
  onDisconnect,
  onRevoke,
  onRefreshBrowser,
  onOpenBrowser,
  onShowBrowser,
  onTakeover,
  onEndBrowser,
}: {
  open: boolean;
  onClose: () => void;
  twinId: string;
  twinName: string;
  status: string;
  toast: string;
  profile: TwinV2Profile;
  memory: TwinMemory;
  client: ReturnType<typeof twinClient>;
  sources: ScoutSourcesResponse | null;
  grants: OpenOAuthGrant[];
  exchangeUrl: string;
  browserSession: ScoutBrowserSession | null;
  browserBusy: boolean;
  onSaveProfile: (patch: Partial<TwinV2Profile>) => Promise<void>;
  onOpenMemory: () => void;
  onConnect: (scope: string) => Promise<void>;
  onDisconnect: (scope: string) => Promise<void>;
  onRevoke: (grantId: string) => Promise<void>;
  onRefreshBrowser: () => Promise<void>;
  onOpenBrowser: () => void;
  onShowBrowser: () => void;
  onTakeover: () => Promise<void>;
  onEndBrowser: () => void;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const [tab, setTab] = useState<CardTab>("about");

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    setTab("about");
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  const tabs: [CardTab, string][] = [
    ["about", tr("关于我", "About")],
    ["activity", tr("动态", "Activity")],
    ["apps", tr("应用", "Apps")],
    ["browser", tr("浏览器", "Browser")],
  ];

  return (
    <dialog
      ref={ref}
      className="tw-card"
      aria-labelledby="tw-card-name"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <>
          <div className="tw-card-hero">
            <img src="/twin-mascot.webp" alt="" />
            <div>
              <strong id="tw-card-name">{twinName}</strong>
              <p className="tw-mute">{status}</p>
            </div>
            <button type="button" className="tw-round" onClick={onClose} aria-label={tr("关闭", "Close")}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div
            className="tw-tabs"
            role="tablist"
            onKeyDown={(e) => {
              const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
              if (!step) return;
              const at = tabs.findIndex(([id]) => id === tab);
              const next = (at + step + tabs.length) % tabs.length;
              setTab(tabs[next][0]);
              (e.currentTarget.children[next] as HTMLElement).focus();
            }}
          >
            {tabs.map(([id, label]) => (
              <button
                key={id}
                id={`tw-tab-${id}`}
                type="button"
                role="tab"
                className="tw-tab"
                aria-selected={tab === id}
                aria-controls="tw-card-body"
                tabIndex={tab === id ? 0 : -1}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div key={tab} id="tw-card-body" className="tw-card-body" role="tabpanel" aria-labelledby={`tw-tab-${tab}`}>
            {tab === "about" && (
              <About profile={profile} memory={memory} onSave={onSaveProfile} onOpenMemory={onOpenMemory} />
            )}
            {tab === "activity" && <Activity client={client} twinId={twinId} />}
            {tab === "apps" && (
              <Apps
                sources={sources}
                grants={grants}
                exchangeUrl={exchangeUrl}
                onConnect={onConnect}
                onDisconnect={onDisconnect}
                onRevoke={onRevoke}
              />
            )}
            {tab === "browser" && (
              <Browser
                session={browserSession}
                busy={browserBusy}
                onRefresh={onRefreshBrowser}
                onOpen={onOpenBrowser}
                onShow={onShowBrowser}
                onTakeover={onTakeover}
                onEnd={onEndBrowser}
              />
            )}
          </div>
          {toast && (
            <div className="tw-toast" role="status">
              {toast}
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
