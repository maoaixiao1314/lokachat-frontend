import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { SeaAction, SeaNode, SeaNodeDetail, twinClient } from "../api/twin";
import { lang, tr } from "../i18n";
import { TwinSessionProvider } from "../twin/TwinSession";
import MemoryWorkspace from "../twin/MemoryWorkspace";
import "../twin/twin-v2.css";

type Client = ReturnType<typeof twinClient>;

export type TwinMemory = {
  /** null until the first load comes back. */
  items: SeaNode[] | null;
  toConfirm: SeaNode[];
  failed: boolean;
  reload: () => Promise<void>;
  act: (nodeId: string, action: SeaAction, text?: string) => Promise<void>;
  detail: (nodeId: string) => Promise<SeaNodeDetail>;
};

/** What the Twin knows about the person, newest first. One copy feeds the card and the page. */
export function useTwinMemory(client: Client, twinId: string): TwinMemory {
  const [nodes, setNodes] = useState<SeaNode[] | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    if (!twinId) return;
    try {
      const sea = await client.sea(twinId);
      setNodes(sea.nodes.filter((n) => n.kind !== "gap" && n.layer !== "frontier"));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [client, twinId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const act = useCallback(
    async (nodeId: string, action: SeaAction, text?: string) => {
      await client.correctNode(twinId, nodeId, action, text ? { label: text, summary: text } : undefined);
      await reload();
    },
    [client, twinId, reload],
  );
  const detail = useCallback((nodeId: string) => client.seaNode(twinId, nodeId), [client, twinId]);

  return useMemo(() => {
    const isProposal = (n: SeaNode) => n.kind === "value" && n.state === "candidate";
    const at = (n: SeaNode) => n.updated_at || n.created_at;
    return {
      items: nodes && nodes.filter((n) => !isProposal(n)).sort((a, b) => at(b).localeCompare(at(a))),
      toConfirm: (nodes || []).filter(isProposal),
      failed,
      reload,
      act,
      detail,
    };
  }, [nodes, failed, reload, act, detail]);
}

export function dayLabel(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "";
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(new Date()) - midnight(date)) / 86400000);
  if (days === 0) return tr("今天", "Today");
  if (days === 1) return tr("昨天", "Yesterday");
  return date.toLocaleDateString(lang() === "zh" ? "zh-CN" : "en", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }),
  });
}

function sourceOf(node: SeaNode): string {
  switch (node.origin) {
    case "owner_said":
      return tr("你说过的", "You said this");
    case "owner_material":
      return tr("来自你给的资料", "From material you shared");
    case "research":
      return tr("它自己查资料学到的", "Learned from its own reading");
    case "inferred":
      return tr("它推测的，你可以纠正", "Its own guess, correct it if wrong");
    default:
      return tr("来自使用记录", "From your activity");
  }
}

export function MemoryRow({ node, memory }: { node: SeaNode; memory: TwinMemory }) {
  const text = node.summary?.trim() || node.label;
  const [view, setView] = useState<"read" | "edit" | "forget">("read");
  const [draft, setDraft] = useState(text);
  const [source, setSource] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setFailed(false);
    try {
      await work();
      setView("read");
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const showSource = () =>
    run(async () => {
      const found = (await memory.detail(node.node_id)).evidence?.find((e) => e.quote || e.record?.excerpt);
      const quote = found?.quote || found?.record?.excerpt || "";
      const when = found?.record?.said_at ? dayLabel(found.record.said_at) : "";
      setSource(
        quote
          ? `${when ? `${when}${tr("：", ": ")}` : ""}${tr(`“${quote}”`, `"${quote}"`)}`
          : tr("没有保留原话。", "The original wording was not kept."),
      );
    });

  return (
    <li className="tw-mem">
      {view === "edit" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) void run(() => memory.act(node.node_id, "edit", draft.trim()));
          }}
        >
          <textarea
            className="tw-field"
            rows={2}
            autoFocus
            value={draft}
            aria-label={tr("改成什么", "What it should say")}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="tw-row">
            <button type="submit" className="tw-b is-primary" disabled={busy || !draft.trim()}>
              {tr("保存", "Save")}
            </button>
            <button type="button" className="tw-b" onClick={() => setView("read")}>
              {tr("取消", "Cancel")}
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="tw-mem-text">{text}</p>
          <p className="tw-mute">
            {sourceOf(node)} · {dayLabel(node.updated_at || node.created_at)}
          </p>
          {source !== null && <blockquote className="tw-quote">{source}</blockquote>}
          {view === "forget" ? (
            <div className="tw-row">
              <span>{tr("忘掉后找不回来。", "This can't be undone.")}</span>
              <button
                type="button"
                className="tw-b is-danger"
                disabled={busy}
                onClick={() => void run(() => memory.act(node.node_id, "delete"))}
              >
                {tr("忘掉", "Forget")}
              </button>
              <button type="button" className="tw-b" onClick={() => setView("read")}>
                {tr("留着", "Keep")}
              </button>
            </div>
          ) : (
            <div className="tw-links">
              {source === null && (
                <button type="button" className="tw-link" disabled={busy} onClick={() => void showSource()}>
                  {tr("从哪来的", "Where from")}
                </button>
              )}
              <button
                type="button"
                className="tw-link"
                onClick={() => {
                  setDraft(text);
                  setView("edit");
                }}
              >
                {tr("改一下", "Edit")}
              </button>
              <button type="button" className="tw-link" onClick={() => setView("forget")}>
                {tr("忘掉", "Forget")}
              </button>
            </div>
          )}
        </>
      )}
      {failed && (
        <p className="tw-error" role="alert">
          {tr("没有成功，请再试一次。", "That didn't work. Please try again.")}
        </p>
      )}
    </li>
  );
}

/** The remembered things behind these ids that still exist, as they read now. */
export function memoriesById(memory: TwinMemory, ids: string[] | null | undefined): SeaNode[] {
  if (!ids?.length) return [];
  const known = new Map([...(memory.items || []), ...memory.toConfirm].map((n) => [n.node_id, n]));
  return ids.flatMap((id) => known.get(id) || []);
}

export function MemoryList({ items, memory }: { items: SeaNode[]; memory: TwinMemory }) {
  return (
    <ul className="tw-list">
      {items.map((n) => (
        <MemoryRow key={n.node_id} node={n} memory={memory} />
      ))}
    </ul>
  );
}

const PAGE = 40;

export default function TwinMemoryPage({
  twinName,
  twinId,
  client,
  memory,
  getToken,
}: {
  twinName: string;
  twinId: string;
  client: Client;
  memory: TwinMemory;
  getToken?: () => Promise<string | null>;
}) {
  const [asMap, setAsMap] = useState(false);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [confirming, setConfirming] = useState("");

  const q = query.trim().toLowerCase();
  const found = (memory.items || []).filter((n) => `${n.label} ${n.summary || ""}`.toLowerCase().includes(q));

  const settle = async (nodeId: string, action: "confirm" | "wrong") => {
    setConfirming(nodeId);
    await memory.act(nodeId, action).catch(() => undefined);
    setConfirming("");
  };

  return (
    <div className="tw-page">
      <div className={`tw-col${asMap ? " is-wide" : ""}`}>
        <div className="tw-page-head">
          <h1>{tr(`${twinName}记得的事`, `What ${twinName} remembers`)}</h1>
          <button
            type="button"
            className="tw-b"
            onClick={() => {
              // Memories may have been changed on the map.
              if (asMap) void memory.reload();
              setAsMap((v) => !v);
            }}
          >
            {asMap ? tr("看列表", "Show as list") : tr("换个方式看", "Show as map")}
          </button>
        </div>

        {asMap ? (
          <div className="tv2-root wb-sea-root tw-map">
            <div className="wb-sea-inner">
              <TwinSessionProvider value={{ client, subject: null, getToken }}>
                <MemoryWorkspace twinId={twinId} onOpenOverview={() => setAsMap(false)} />
              </TwinSessionProvider>
            </div>
          </div>
        ) : (
          <>
            <p className="tw-mute">
              {tr("记错了就改，不想让它记就忘掉。", "Fix anything it got wrong, or have it forget.")}
            </p>
            {memory.toConfirm.length > 0 && (
              <section aria-label={tr("等你确认", "Waiting for you")}>
                <h2>{tr("等你确认", "Waiting for you")}</h2>
                <ul className="tw-list">
                  {memory.toConfirm.map((n) => (
                    <li key={n.node_id} className="tw-mem">
                      <p className="tw-mem-text">{n.summary || n.label}</p>
                      <div className="tw-row">
                        <button
                          type="button"
                          className="tw-b is-primary"
                          disabled={confirming === n.node_id}
                          onClick={() => void settle(n.node_id, "confirm")}
                        >
                          {tr("对，记住", "Yes, remember it")}
                        </button>
                        <button
                          type="button"
                          className="tw-b"
                          disabled={confirming === n.node_id}
                          onClick={() => void settle(n.node_id, "wrong")}
                        >
                          {tr("不是这样", "Not quite")}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {memory.failed ? (
              <div className="tw-state" role="alert">
                <p>{tr("记忆没有读出来。", "Couldn't load memories.")}</p>
                <button type="button" className="tw-b" onClick={() => void memory.reload()}>
                  {tr("再试一次", "Try again")}
                </button>
              </div>
            ) : !memory.items ? (
              <p className="tw-state tw-mute">{tr("正在读取…", "Loading…")}</p>
            ) : memory.items.length === 0 ? (
              <p className="tw-state tw-mute">
                {tr("还没有。多聊几次，它会慢慢记住。", "Nothing yet. It will remember more as you talk.")}
              </p>
            ) : (
              <>
                <input
                  type="search"
                  className="tw-field"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setShown(PAGE);
                  }}
                  placeholder={tr(`在 ${memory.items.length} 条里找`, `Search ${memory.items.length} memories`)}
                  aria-label={tr("搜索记忆", "Search memories")}
                />
                {found.length ? (
                  <MemoryList items={found.slice(0, shown)} memory={memory} />
                ) : (
                  <p className="tw-state tw-mute">{tr("没有找到。", "No matches.")}</p>
                )}
                {found.length > shown && (
                  <button type="button" className="tw-b" onClick={() => setShown((n) => n + PAGE)}>
                    {tr(`再看 ${Math.min(PAGE, found.length - shown)} 条`, `Show ${Math.min(PAGE, found.length - shown)} more`)}
                  </button>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
