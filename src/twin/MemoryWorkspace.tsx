import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { Rehearsals, Sea, SeaAction, SeaNode, SeaNodeDetail, SeaTrace } from "../api/twin";
import Sea3D, { DIM_BY_KEY, dimensionOf } from "./Sea3D";
import { useTwinSession } from "./TwinSession";
import { tr } from "../i18n";

const KIND_NAME: Record<string, [string, string]> = {
  value: ["核心原则", "Value"],
  decisiontrait: ["决策规律", "Decision rule"],
  tendency: ["倾向", "Tendency"],
  judgment: ["取舍", "Choice"],
  preference: ["偏好", "Preference"],
  habit: ["习惯", "Habit"],
  mood: ["状态", "Mood"],
  project: ["项目", "Project"],
  fact: ["事实", "Fact"],
  concept: ["知识", "Concept"],
  topic: ["话题", "Topic"],
  source: ["来源", "Source"],
  person: ["人物", "Person"],
  event: ["经历", "Event"],
  promise: ["约定", "Promise"],
  gap: ["待了解", "Open question"],
};

export default function MemoryWorkspace({
  twinId,
  onOpenOverview,
  recallFocus,
  onClearRecallFocus,
}: {
  twinId: string;
  onOpenOverview: () => void;
  recallFocus?: string[] | null;
  onClearRecallFocus?: () => void;
}) {
  const { client } = useTwinSession();
  const [sub, setSub] = useState<"map" | "confirm">("map");
  const [sea, setSea] = useState<Sea | null>(null);
  const [traces, setTraces] = useState<SeaTrace[]>([]);
  const [rehearsals, setRehearsals] = useState<Rehearsals | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SeaNodeDetail | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const [s, t, rh] = await Promise.all([
        client.sea(twinId, false, signal),
        client.seaTraces(twinId, signal).catch(() => ({ traces: [] })),
        client.rehearsals(twinId, signal).catch(() => null),
      ]);
      if (!signal?.aborted) {
        setSea(s);
        setTraces(t.traces ?? []);
        setRehearsals(rh);
        setError("");
      }
    } catch (e) {
      if (!signal?.aborted) setError(String((e as Error)?.message || e));
    }
  }, [client, twinId]);

  useEffect(() => {
    const ctrl = new AbortController();
    void load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  const selectNode = useCallback(async (nodeId: string) => {
    setPickedId(nodeId);
    const d = await client.seaNode(twinId, nodeId).catch(() => null);
    setDetail(d);
  }, [client, twinId]);

  const act = async (action: SeaAction) => {
    if (!pickedId) return;
    await client.correctNode(twinId, pickedId, action);
    if (action === "delete") {
      setPickedId(null);
      setDetail(null);
    } else {
      await selectNode(pickedId);
    }
    await load();
  };

  const lit = useMemo(() => new Set((traces[0]?.lit ?? []).map((x) => x.node_id)), [traces]);
  const chosen = useMemo(() => new Set(traces[0]?.chosen ?? []), [traces]);
  const focusSet = useMemo(
    () => (recallFocus && recallFocus.length > 0 ? new Set(recallFocus) : undefined),
    [recallFocus],
  );

  useEffect(() => {
    if (recallFocus && recallFocus.length > 0) {
      setSub("map");
      void selectNode(recallFocus[0]);
    }
  }, [recallFocus, selectNode]);

  const pendingValues = useMemo(
    () => (sea?.nodes ?? []).filter((n) => n.kind === "value" && n.state === "candidate"),
    [sea],
  );
  const openRehearsals = rehearsals?.open ?? [];
  const confirmCount = pendingValues.length + openRehearsals.length;

  const filteredNodes = useMemo(() => {
    const all = (sea?.nodes ?? []).filter((n) => n.kind !== "gap");
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 14);
    return all.filter(
      (n) => n.label.toLowerCase().includes(q) || (n.summary || "").toLowerCase().includes(q),
    );
  }, [sea, query]);

  return (
    <div className="tv2-page">
      <div className="tv2-page-head">
        <div>
          <h1>{tr("识海", "Memory")}</h1>
          <p className="tv2-page-sub">
            {sea
              ? tr(
                  `共 ${sea.nodes.length} 条记忆，分布在 15 个个人维度中`,
                  `${sea.nodes.length} memories mapped across 15 personal dimensions`,
                )
              : tr("正在读取识海…", "Loading memory…")}
          </p>
        </div>

        <div className="tv2-head-actions">
          <div className="tv2-seg" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={sub === "map"}
              className={sub === "map" ? "active" : ""}
              onClick={() => setSub("map")}
            >
              {tr("3D 识海", "3D Map")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sub === "confirm"}
              className={sub === "confirm" ? "active" : ""}
              onClick={() => setSub("confirm")}
            >
              {tr("待确认", "To confirm")}{confirmCount > 0 ? ` (${confirmCount})` : ""}
            </button>
          </div>
          <button type="button" className="tv2-btn" onClick={onOpenOverview}>
            {tr("它眼中的你", "How it knows you")}
          </button>
        </div>
      </div>

      {error && <p className="t-err">{error}</p>}

      {sub === "map" && sea && (
        <div className="tv2-memory-grid">
          <Sea3D
            sea={sea}
            lit={lit}
            chosen={chosen}
            picked={pickedId}
            onPick={(id) => void selectNode(id)}
            showFrontier={true}
            focusNodes={focusSet}
            onClearFocus={onClearRecallFocus}
            labelNode={(n: SeaNode) => n.label}
          />

          <aside className="tv2-inspector" aria-label={tr("记忆详情", "Memory detail")}>
            {detail ? (
              <>
                <div className="t-card-head">
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <span className="t-badge">
                      {KIND_NAME[detail.kind] ? tr(KIND_NAME[detail.kind][0], KIND_NAME[detail.kind][1]) : detail.kind}
                    </span>
                    {(() => {
                      const d = dimensionOf(detail);
                      if (d === "frontier") return null;
                      const m = DIM_BY_KEY[d];
                      return (
                        <span className="t-badge" style={{ color: m.color }}>
                          {tr(m.zh, m.en)}
                        </span>
                      );
                    })()}
                  </div>
                  <button
                    type="button"
                    className="t-icon-btn"
                    onClick={() => { setPickedId(null); setDetail(null); }}
                    aria-label={tr("返回列表", "Back to list")}
                  >
                    ×
                  </button>
                </div>
                <h3>{detail.label}</h3>
                {detail.summary && detail.summary !== detail.label && (
                  <p className="t-muted">{detail.summary}</p>
                )}
                {detail.evidence?.[0]?.quote && (
                  <div className="tv2-quote-box">“{detail.evidence[0].quote}”</div>
                )}
                <div className="tv2-action-row">
                  <button type="button" className="tv2-btn primary" onClick={() => void act("right")}>
                    {tr("对", "Accurate")}
                  </button>
                  <button type="button" className="tv2-btn" onClick={() => void act("wrong")}>
                    {tr("不对", "Not right")}
                  </button>
                  <button type="button" className="tv2-btn" onClick={() => void act(detail.sealed ? "unseal" : "seal")}>
                    {detail.sealed ? tr("解封", "Unseal") : tr("封存", "Keep private")}
                  </button>
                  <button type="button" className="tv2-btn" onClick={() => void act("delete")}>
                    {tr("删除", "Delete")}
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3>{tr("浏览记忆", "Explore memories")}</h3>
                <input
                  type="search"
                  className="tv2-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr("搜索人物、项目或规律…", "Search memories, rules, projects…")}
                />
                <div className="tv2-node-list">
                  {filteredNodes.map((n) => (
                    <button
                      key={n.node_id}
                      type="button"
                      className={`tv2-node-row${pickedId === n.node_id ? " active" : ""}`}
                      onClick={() => void selectNode(n.node_id)}
                    >
                      <span>{n.label}</span>
                      <small>{KIND_NAME[n.kind] ? tr(KIND_NAME[n.kind][0], KIND_NAME[n.kind][1]) : n.kind}</small>
                    </button>
                  ))}
                  {filteredNodes.length === 0 && (
                    <p className="t-muted">{tr("没有匹配的记忆。", "No matching memories.")}</p>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {sub === "confirm" && (
        <div className="tv2-settings-wrap">
          <section className="tv2-card">
            <h2>{tr("待确认的核心原则", "Principles to confirm")}</h2>
            {pendingValues.length === 0 ? (
              <p className="t-muted">
                {tr("目前没有待确认的原则提议。只有你亲自确认的原则才会写入核心。", "No pending principles. Only principles you explicitly approve become core.")}
              </p>
            ) : (
              pendingValues.map((v) => (
                <div key={v.node_id} className="t-thought-item">
                  <p><strong>{v.label}</strong></p>
                  <div className="t-thought-actions">
                    <button type="button" onClick={() => void client.correctNode(twinId, v.node_id, "confirm").then(() => load())}>
                      {tr("确认记住", "Confirm")}
                    </button>
                    <button type="button" onClick={() => void client.correctNode(twinId, v.node_id, "wrong").then(() => load())}>
                      {tr("不是这样", "Dismiss")}
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="tv2-card">
            <h2>{tr("分身的预演猜测", "Twin predictions to grade")}</h2>
            {openRehearsals.length === 0 ? (
              <p className="t-muted">
                {tr("暂无待验证的预演。分身会在关键日程或项目节点前悄悄写下预测，由你打分。", "No open predictions right now.")}
              </p>
            ) : (
              openRehearsals.map((r) => (
                <div key={r.rehearsal_id} className="t-thought-item">
                  <p><strong>{r.situation}</strong></p>
                  <p>{r.prediction}</p>
                  <div className="t-thought-actions">
                    <button type="button" onClick={() => void client.settleRehearsal(twinId, r.rehearsal_id, true).then(() => load())}>
                      {tr("猜对了", "Spot on")}
                    </button>
                    <button type="button" onClick={() => void client.settleRehearsal(twinId, r.rehearsal_id, false).then(() => load())}>
                      {tr("猜错了", "Missed")}
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
}
