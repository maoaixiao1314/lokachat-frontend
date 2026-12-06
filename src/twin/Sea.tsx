/**
 * 识海: the twin's memory, drawn as what it is.
 *
 * Every dot is a row in the memory store and opens onto the words it came from. Nothing here is
 * decorative: no generated stars, no filler. An empty sea is shown as empty, with what would
 * fill it. Depth is meaning, not layout: the shallows are episodes, the middle is what it knows,
 * the deep is how this person tends to choose, the seabed is what they hold as their own. The
 * frontier above the water is what it knows it does not know yet.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type DecisionFeedback,
  type Gap,
  type Sea,
  type SeaAction,
  type SeaNode,
  type SeaNodeDetail,
  type SeaRuntime,
  type SeaSnapshot,
  type SeaTrace,
  type SeaTypes,
  type Rehearsals,
} from "../api/twin";
import Sea3D, { SEA_BAND_NAME } from "./Sea3D";
import DecisionFeedbackPanel from "./DecisionFeedback";
import { bi, lang, tr } from "../i18n";

import { useTwinSession } from "./TwinSession";

type View = "library" | "3d" | "local" | "plane";
const VIEW_NAME = bi({
  library: ["记忆库", "Memory library"],
  "3d": ["全局 3D 星海", "Global 3D map"],
  local: ["局部星海", "Local 3D map"],
  plane: ["剖面", "Cross-section"],
});
const W = 800;
const BAND_NAME = SEA_BAND_NAME;
const BANDS: { key: keyof typeof BAND_NAME; label: string; top: number; bottom: number }[] = [
  { key: "frontier", get label() { return BAND_NAME.frontier; }, top: 14, bottom: 74 },
  { key: "1", get label() { return BAND_NAME["1"]; }, top: 86, bottom: 176 },
  { key: "2", get label() { return BAND_NAME["2"]; }, top: 188, bottom: 338 },
  { key: "3", get label() { return BAND_NAME["3"]; }, top: 350, bottom: 420 },
  { key: "4", get label() { return BAND_NAME["4"]; }, top: 432, bottom: 492 },
];
const H = 504;
const LEFT = 104;

const ORIGIN_NAME = bi({
  owner_said: ["你说的", "You said"],
  owner_material: ["你给的材料", "Your material"],
  research: ["它自己查的", "It looked up"],
  inferred: ["它推断的", "It inferred"],
  system: ["系统", "System"],
});
const ORIGIN: Record<string, { label: string; color: string }> = {
  owner_said: { get label() { return ORIGIN_NAME.owner_said; }, color: "var(--listen)" },
  owner_material: { get label() { return ORIGIN_NAME.owner_material; }, color: "var(--speak)" },
  research: { get label() { return ORIGIN_NAME.research; }, color: "var(--busy)" },
  inferred: { get label() { return ORIGIN_NAME.inferred; }, color: "var(--think)" },
  system: { get label() { return ORIGIN_NAME.system; }, color: "var(--muted)" },
};
const KIND: Record<string, string> = bi({
  person: ["人", "Person"], project: ["项目", "Project"], topic: ["话题", "Topic"], fact: ["事实", "Fact"],
  concept: ["知识", "Concept"], source: ["来源", "Source"], event: ["经历", "Event"], judgment: ["判断", "Judgment"],
  mood: ["近期情绪", "Recent mood"], feedback: ["决策反馈", "Decision feedback"], preference: ["偏好", "Preference"],
  habit: ["习惯", "Habit"], decisiontrait: ["决策特征", "Decision trait"],
  tendency: ["倾向", "Tendency"], value: ["价值观", "Value"], gap: ["待补信息", "Open question"], promise: ["约定", "Promise"],
});
const BEHAVIOR_KINDS = ["mood", "preference", "habit", "decisiontrait"];
const FACT_ATTRIBUTE: Record<string, string> = {
  works_on: "负责的工作", occupation: "职业", role: "角色", company: "公司",
  employer: "任职机构", location: "所在地", project: "项目", restart_method: "重启方式",
  knows: "认识的人", uses: "使用的工具",
};

function nodeLabel(n: Pick<SeaNode, "kind" | "label">) {
  if (lang() !== "zh" || n.kind !== "fact") return n.label;
  return n.label.replace(/的([a-z][a-z_]*)(?=[：:])/i,
    (original, key: string) => FACT_ATTRIBUTE[key.toLowerCase()] ? `的${FACT_ATTRIBUTE[key.toLowerCase()]}` : original);
}

const STATE: Record<string, string> = bi({
  candidate: ["候选（还要再听到一次）", "Candidate (needs one more mention)"], active: ["清楚", "Clear"],
  dormant: ["模糊了", "Fading"], archived: ["归档", "Archived"],
  open: ["待学", "To learn"], studying: ["正在学", "Studying"], waiting: ["过几天再试", "Retry in a few days"],
  closed: ["学完了", "Learned"], dropped: ["不学了", "Dropped"],
});
const REASON: Record<string, string> = bi({
  asked: ["你让它查的", "You asked"], recall_empty: ["被问到却想不起来", "Asked but couldn't recall"],
  unknown_term: ["你提到的新词", "New term you used"], failed_quiz: ["自测没答上", "Failed its self-test"],
  contradiction: ["资料互相矛盾", "Sources disagree"], low_confidence: ["把握不够的判断", "Low-confidence judgment"],
});
const LEVEL: Record<string, string> = bi({
  quote: ["原话", "Quote"], observation: ["观察", "Observation"], inference: ["推断", "Inference"],
});
const CHANNEL: Record<string, string> = bi({
  chat: ["聊天", "Chat"], registration: ["注册时填写", "Sign-up form"], material: ["你给的材料", "Your material"],
  research: ["它查的网页", "Web page it read"],
});
const MASTERY: Record<number, string> = bi({
  0: ["听说过", "Heard of"], 1: ["了解", "Knows what it is"], 2: ["能解释", "Can explain"],
  3: ["能用在你的事上", "Can apply to your work"],
} as Record<string, [string, string]>);

/** A stable pseudo-random number in [0, 1) from a string, so the map does not reshuffle. */
function hash(text: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

type Placed = SeaNode & { x: number; y: number; r: number };

function layout(sea: Sea): { placed: Placed[]; regions: { name: string; x: number }[] } {
  // Regions get horizontal room in proportion to their size; unregioned nodes share the rest.
  const groups = new Map<string, SeaNode[]>();
  for (const n of sea.nodes) {
    const key = n.layer === "frontier" ? "\u0000frontier" : n.region ?? "\u0000none";
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }
  const ordered = [...groups.entries()].filter(([k]) => k !== "\u0000frontier")
    .sort((a, b) => b[1].length - a[1].length);
  const total = ordered.reduce((sum, [, ns]) => sum + ns.length, 0) || 1;
  const span = W - LEFT - 16;
  let cursor = LEFT;
  const slot = new Map<string, [number, number]>();
  const regions: { name: string; x: number }[] = [];
  for (const [key, ns] of ordered) {
    const width = Math.max(40, (span * ns.length) / total);
    slot.set(key, [cursor, Math.min(W - 16, cursor + width)]);
    if (!key.startsWith("\u0000")) regions.push({ name: key, x: cursor + width / 2 });
    cursor += width;
  }
  // The frontier is a row, not a cloud: evenly spaced by priority, so its labels never stack.
  const frontier = sea.nodes.filter((n) => n.layer === "frontier")
    .sort((a, b) => Number(b.attrs.priority ?? 0) - Number(a.attrs.priority ?? 0));
  const frontierX = new Map(frontier.map((n, i) => [
    n.node_id, LEFT + 12 + ((W - LEFT - 40) * (i + 0.5)) / Math.max(1, frontier.length)]));
  const placed: Placed[] = sea.nodes.map((n) => {
    const band = BANDS.find((b) => b.key === String(n.layer)) ?? BANDS[2];
    const key = n.layer === "frontier" ? "\u0000frontier" : n.region ?? "\u0000none";
    const [x0, x1] = slot.get(key) ?? [LEFT, W - 16];
    const r = n.kind === "gap"
      ? 3 + 7 * Math.min(1, Number(n.attrs.priority ?? 0.2) * 1.5)
      : 3 + Math.min(9, Math.sqrt(Math.max(1, n.stability)) * 1.6);
    return {
      ...n,
      r,
      x: frontierX.get(n.node_id) ?? x0 + 8 + hash(n.node_id) * Math.max(4, x1 - x0 - 16),
      y: frontierX.has(n.node_id)
        ? band.top + 22 + (frontier.findIndex((f) => f.node_id === n.node_id) % 2) * 22
        : band.top + 10 + hash(n.node_id, 7) * (band.bottom - band.top - 20),
    };
  });
  return { placed, regions };
}

export default function SeaPage({ twinId, mode, onOpenDecisions }: {
  twinId: string;
  mode: "memory" | "decisions";
  onOpenDecisions: () => void;
}) {
  const { client } = useTwinSession();
  const [sea, setSea] = useState<Sea | null>(null);
  const [gaps, setGaps] = useState<Gap[]>([]);
  const [traces, setTraces] = useState<SeaTrace[]>([]);
  const [snaps, setSnaps] = useState<SeaSnapshot[]>([]);
  const [runtime, setRuntime] = useState<SeaRuntime | null>(null);
  const [types, setTypes] = useState<SeaTypes | null>(null);
  const [rehearsals, setRehearsals] = useState<Rehearsals | null>(null);
  const [detail, setDetail] = useState<SeaNodeDetail | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [detailError, setDetailError] = useState("");
  const detailRequest = useRef<AbortController | null>(null);
  const preview = useRef<HTMLElement | null>(null);
  const browser = useRef<HTMLElement | null>(null);
  const loadVersion = useRef(0);
  const [replay, setReplay] = useState(true);
  const [view, setView] = useState<View>("3d");
  const [center, setCenter] = useState<string | null>(null);
  const [showFrontier, setShowFrontier] = useState(true);
  const [archived, setArchived] = useState(false);
  const [topic, setTopic] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    const version = ++loadVersion.current;
    try {
      const [s, f, t, sn, rt, ty, rh] = await Promise.all([
        client.sea(twinId, archived, signal),
        client.frontier(twinId, signal),
        client.seaTraces(twinId, signal),
        client.seaSnapshots(twinId, signal),
        client.runtime(twinId, signal),
        client.seaTypes(twinId, signal),
        client.rehearsals(twinId, signal),
      ]);
      if (signal?.aborted || version !== loadVersion.current) return;
      setTypes(ty);
      setRehearsals(rh);
      setSea(s);
      setGaps(f.gaps);
      setTraces(t.traces);
      setSnaps(sn.snapshots);
      setRuntime(rt);
      setError("");
    } catch (e) {
      if (!signal?.aborted && version === loadVersion.current) setError((e as Error).message);
    }
  }, [client, twinId, archived]);

  useEffect(() => {
    const ctl = new AbortController();
    load(ctl.signal);
    const timer = setInterval(() => load(ctl.signal), 15000);
    return () => {
      ctl.abort();
      clearInterval(timer);
    };
  }, [load]);

  useEffect(() => () => {
    detailRequest.current?.abort();
    loadVersion.current++;
  }, []);

  const revealPreview = () => {
    if (window.matchMedia("(max-width: 820px)").matches) {
      preview.current?.scrollIntoView({ block: "start" });
      preview.current?.focus({ preventScroll: true });
    }
  };

  const open = async (nodeId: string) => {
    detailRequest.current?.abort();
    const request = new AbortController();
    detailRequest.current = request;
    setSelection({ type: "node", id: nodeId });
    setDetail(null);
    setDetailError("");
    try {
      const next = await client.seaNode(twinId, nodeId, request.signal);
      if (!request.signal.aborted) setDetail(next);
    } catch (e) {
      if (!request.signal.aborted) setDetailError((e as Error).message);
    }
  };

  const selectNode = (nodeId: string) => {
    void open(nodeId);
    revealPreview();
  };

  const selectFeedback = (id: string) => {
    detailRequest.current?.abort();
    detailRequest.current = null;
    setSelection({ type: "feedback", id });
    setDetail(null);
    setDetailError("");
    revealPreview();
  };

  const act = async (nodeId: string, action: SeaAction) => {
    if (action === "delete" && !window.confirm(tr("真的删掉这条记忆？删掉就找不回来了。", "Delete this memory? It can't be recovered."))) return;
    const selectedRequest = detailRequest.current;
    try {
      const out = await client.correctNode(twinId, nodeId, action);
      if (detailRequest.current === selectedRequest && selection?.type === "node" && selection.id === nodeId) {
        if (out.deleted) {
          detailRequest.current?.abort();
          setSelection(null);
          setDetail(null);
        } else await open(nodeId);
      }
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const learn = async () => {
    const t = topic.trim();
    if (!t) return;
    await client.learn(twinId, t).catch((e) => setError((e as Error).message));
    setTopic("");
    await load();
  };

  /** A kind's name on screen: the base ones, then the ones this owner adopted. */
  const kindName = (k: string) =>
    KIND[k] ?? types?.types.find((t) => t.name.toLowerCase() === k)?.label ?? k;

  const { placed, regions } = useMemo(
    () => (sea && view === "plane" ? layout(sea) : { placed: [], regions: [] }), [sea, view]);
  const byId = useMemo(() => new Map(placed.map((p) => [p.node_id, p])), [placed]);
  const visibleIds = useMemo(() => new Set(sea?.nodes
    .filter((n) => showFrontier || n.layer !== "frontier").map((n) => n.node_id)), [sea, showFrontier]);
  const visibleEdges = useMemo(() => sea?.edges.filter(
    (e) => visibleIds.has(e.src) && visibleIds.has(e.dst)) ?? [], [sea, visibleIds]);
  const picked = selection?.type === "node" ? selection.id : null;
  const localCenter = center && visibleIds.has(center) ? center : null;
  const neighbors = useMemo(() => {
    const ids = new Set<string>();
    if (!localCenter) return ids;
    ids.add(localCenter);
    for (const edge of visibleEdges) {
      if (edge.src === localCenter) ids.add(edge.dst);
      if (edge.dst === localCenter) ids.add(edge.src);
    }
    return ids;
  }, [localCenter, visibleEdges]);
  const last = traces[0];
  const lit = new Set(replay && last ? last.lit.map((l) => l.node_id) : []);
  const chosen = new Set(replay && last ? last.chosen : []);
  const feedback = rehearsals?.feedback ?? [];
  const selectedFeedback = selection?.type === "feedback"
    ? feedback.find((item) => item.feedback_id === selection.id) : undefined;

  const focus = (id: string) => {
    setCenter(id);
    setView("local");
    if (window.matchMedia("(max-width: 820px)").matches) {
      browser.current?.scrollIntoView({ block: "start" });
      browser.current?.focus({ preventScroll: true });
    }
  };

  const decisionPanel = rehearsals && (
    <DecisionFeedbackPanel rehearsals={rehearsals}
      onSaveReplay={async (feedbackId, point, reason) => {
        await client.savePriceReplay(twinId, feedbackId, point, reason);
        await load();
      }}
      onPreview={async (situation) => {
        await client.previewRehearsal(twinId, situation);
        await load();
      }}
      onSave={async (rehearsalId, draft) => {
        await client.confirmDecisionFeedback(twinId, rehearsalId, draft);
        await load();
      }}
      onWithdraw={async (feedbackId) => {
        await client.withdrawDecisionFeedback(twinId, feedbackId);
        await load();
      }}
      onSettle={async (id, correct) => {
        await client.settleRehearsal(twinId, id, correct);
        await load();
      }} />
  );

  if (mode === "decisions") return (
    <div className="sea sea-decisions-page">
      <div className="sea-browser-head"><h2>{tr("待我确认", "To confirm")}</h2></div>
      {decisionPanel ?? <p className="sea-dim" role={error ? "alert" : "status"}>
        {error || tr("正在读取待确认事项…", "Loading items to confirm…")}
      </p>}
      {error && <button onClick={() => void load()}>{tr("重试", "Retry")}</button>}
    </div>
  );

  if (!sea) return <div className="sea"><div className="sea-dim" role={error ? "alert" : "status"}>
    {error || tr("正在读识海…", "Loading memory…")}
    {error && <button onClick={() => void load()}>{tr("重试", "Retry")}</button>}
  </div></div>;

  const stats = sea.stats;
  const mastered = Object.entries(stats.mastery).reduce(
    (sum, [lvl, n]) => sum + Number(lvl) * n, 0);
  const concepts = Object.values(stats.mastery).reduce((a, b) => a + b, 0);
  const centerLabel = sea.nodes.find((n) => n.node_id === localCenter);
  const graphChoices = sea.nodes.filter((n) => visibleIds.has(n.node_id)
    && (view !== "local" || neighbors.has(n.node_id) || n.node_id === picked));

  return (
    <div className="sea">
      <div className="sea-workspace">
        <section className="sea-browser" aria-label={tr("识海", "Memory")} tabIndex={-1} ref={browser}>
          <div className="sea-browser-head">
            <div>
              <p className="sea-kicker">{tr("识海", "Memory")}</p>
              <h2>{VIEW_NAME[view]}</h2>
              {view === "local" && centerLabel && <p className="sea-dim">
                {tr("直接关联 · ", "Direct links · ")}{nodeLabel(centerLabel)}
              </p>}
            </div>
            <div className="sea-view-switch" role="group" aria-label={tr("识海视图", "Memory views")}>
              {(["library", "3d", "local", "plane"] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v}
                  disabled={v === "local" && !localCenter && (!picked || !visibleIds.has(picked))}
                  onClick={() => v === "local" && !localCenter && picked ? focus(picked) : setView(v)}>
                  {VIEW_NAME[v]}
                </button>
              ))}
            </div>
          </div>
          {view === "library" ? (
            <Library nodes={sea.nodes} feedback={feedback} selection={selection} kindName={kindName}
              onNode={selectNode} onFeedback={selectFeedback} />
          ) : (
            <>
              <div className="sea-layer-tools">
                <ol className="sea-layer-key" aria-label={tr("四层记忆", "Four memory layers")}>
                  {(["1", "2", "3", "4"] as const).map((layer) => <li key={layer}>{BAND_NAME[layer]}</li>)}
                </ol>
                <label><input type="checkbox" checked={showFrontier} onChange={(event) => {
                  const show = event.target.checked;
                  setShowFrontier(show);
                  if (!show && sea.nodes.some((n) => n.node_id === picked && n.layer === "frontier")) {
                    detailRequest.current?.abort();
                    detailRequest.current = null;
                    setSelection(null);
                    setDetail(null);
                    setDetailError("");
                  }
                  if (!show && sea.nodes.some((n) => n.node_id === center && n.layer === "frontier")) {
                    setCenter(null);
                    if (view === "local") setView("3d");
                  }
                }} />{tr("显示待补信息", "Show open questions")}</label>
              </div>
              {view === "local" && !localCenter ? (
                <p className="sea-empty">{tr("这条记忆已不在当前图中。可以回到全局星海。", "This memory is no longer in the current map. Return to the global map.")}</p>
              ) : visibleIds.size === 0 ? (
                <p className="sea-empty">{tr("当前没有可显示的记忆。", "There are no memories to show.")}</p>
              ) : view === "plane" ? (
                <svg className="sea-map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr("识海剖面图", "Memory cross-section")}>
                  {BANDS.filter((b) => showFrontier || b.key !== "frontier").map((b) => (
                    <g key={b.key}>
                      <rect x={0} y={b.top} width={W} height={b.bottom - b.top}
                            className={`sea-band sea-band-${b.key}`} />
                      <text x={10} y={b.top + 18} className="sea-band-label">{b.label}</text>
                    </g>
                  ))}
                  {regions.map((r) => (
                    <text key={r.name} x={r.x} y={BANDS[2].top + 14} className="sea-region"
                          textAnchor="middle">{r.name}</text>
                  ))}
                  {visibleEdges.map((e) => {
                    const a = byId.get(e.src), b = byId.get(e.dst);
                    if (!a || !b) return null;
                    const hot = lit.has(e.src) && lit.has(e.dst);
                    return <line key={`${e.src}-${e.dst}-${e.rel}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                                 className={`sea-edge${hot ? " hot" : ""}`}
                                 strokeOpacity={hot ? 0.9 : 0.12 + 0.4 * e.weight} />;
                  })}
                  {placed.filter((n) => visibleIds.has(n.node_id)).map((n) => {
                    const color = ORIGIN[n.origin]?.color ?? "var(--muted)";
                    const faded = n.state === "dormant" || n.state === "waiting";
                    const cls = ["sea-node", n.state, lit.has(n.node_id) ? "lit" : "",
                                 chosen.has(n.node_id) ? "chosen" : "",
                                 picked === n.node_id ? "picked" : ""].join(" ");
                    return (
                      <g key={n.node_id} className={cls} onClick={() => selectNode(n.node_id)}
                         opacity={n.state === "archived" || n.state === "closed" ? 0.2 : faded ? 0.4 : 1}>
                        <circle cx={n.x} cy={n.y} r={n.r}
                                fill={n.state === "candidate" ? "none" : color} stroke={color}
                                strokeDasharray={n.state === "candidate" ? "2 2" : undefined} />
                        {(n.r > 7 || chosen.has(n.node_id) || n.kind === "value") && (
                          <text x={n.x + n.r + 3} y={n.y + 4} className="sea-label">{nodeLabel(n)}</text>
                        )}
                        <title>{`${kindName(n.kind)}｜${nodeLabel(n)}｜${STATE[n.state] ?? n.state}`}</title>
                      </g>
                    );
                  })}
                </svg>
              ) : (
                <Sea3D sea={sea} lit={view === "local" ? neighbors : lit}
                  chosen={view === "local" && localCenter ? new Set([localCenter]) : chosen}
                  picked={picked} onPick={selectNode} showFrontier={showFrontier}
                  focusNodes={view === "local" ? neighbors : undefined} labelNode={nodeLabel} />
              )}
              <div className="sea-legend">
                {Object.entries(ORIGIN).map(([k, o]) => (
                  <span key={k}><i style={{ background: o.color }} />{o.label}</span>
                ))}
                <span><i className="hollow" />{tr("候选", "Candidate")}</span>
                {view !== "plane" && <span className="sea-dim">{tr("拖动旋转 · 滚轮缩放 · 点节点看原文", "Drag to rotate · scroll to zoom · select a node to see its source")}</span>}
              </div>
              <div className="sea-map-actions">
                {graphChoices.length > 0 && <label>{tr("选择节点", "Select a node")}
                  <select value={picked && graphChoices.some((n) => n.node_id === picked) ? picked : ""}
                    onChange={(e) => e.target.value && selectNode(e.target.value)}>
                    <option value="" disabled>{tr("选一条记忆", "Choose a memory")}</option>
                    {graphChoices.map((n) => <option key={n.node_id} value={n.node_id}>{nodeLabel(n)}</option>)}
                  </select>
                </label>}
                {view === "local" && <button onClick={() => setView("3d")}>{tr("返回全局", "Return to global map")}</button>}
              </div>
            </>
          )}
          <label className="sea-archived"><input type="checkbox" checked={archived}
            onChange={(e) => setArchived(e.target.checked)} />{tr("显示归档", "Show archived")}</label>
        </section>

        <aside className="sea-detail sea-preview" aria-label={tr("记忆预览", "Memory preview")} tabIndex={-1} ref={preview}>
          <h4>{tr("预览台", "Preview desk")}</h4>
          {detail ? <>
            <Detail d={detail} onAct={act} onOpen={selectNode} kindName={kindName} />
            {visibleIds.has(detail.node_id) && <button onClick={() => focus(detail.node_id)}>
              {tr("在星海里看这条记忆", "Show this memory in the local map")}
            </button>}
          </> : selectedFeedback ? (
            <FeedbackDetail feedback={selectedFeedback} onOpenDecisions={onOpenDecisions} />
          ) : detailError ? <p className="sea-error" role="alert">{detailError}</p>
            : selection?.type === "node" ? <p className="sea-dim" role="status">{tr("正在读来源…", "Loading sources…")}</p>
            : <p className="sea-dim">{tr("选一条记忆或星点，在这里查看原文与关联。", "Select a memory or a point to see its sources and links.")}</p>}
        </aside>
      </div>

      <div className="sea-head">
        <Doing runtime={runtime} />
        <div className="sea-nums">
          <Num label={tr("记忆", "Memories")} value={stats.nodes} />
          {Object.entries(ORIGIN).filter(([k]) => stats.by_origin[k]).map(([k, o]) => (
            <Num key={k} label={o.label} value={stats.by_origin[k]} color={o.color} />
          ))}
          <Num label={tr("平均掌握", "Avg. mastery")} value={concepts ? (mastered / concepts).toFixed(1) : "—"} />
          <Num label={tr("待学 / 学完", "To learn / learned")} value={`${stats.frontier.open} / ${stats.frontier.closed}`} />
        </div>
      </div>

      {types && <NewKinds types={types} onDecide={async (id, action) => {
        await client.decideType(twinId, id, action).catch((e) => setError((e as Error).message));
        await load();
      }} />}

      {last && (
        <div className="sea-trace">
          <label>
            <input type="checkbox" checked={replay} onChange={(e) => setReplay(e.target.checked)} />
            {tr("回放最近一次回想", "Replay the last recall")}
          </label>
          <span className="sea-q">“{last.query}”</span>
          <span className="sea-dim">
            {last.chosen.length
              ? tr(`亮了 ${last.lit.length} 个，选了 ${last.chosen.length} 个`, `${last.lit.length} lit up, ${last.chosen.length} chosen`)
              : DIAGNOSIS[last.diagnosis ?? ""] ?? tr("什么也没想起来", "Nothing came to mind")}
          </span>
        </div>
      )}

      <section className="sea-frontier">
        <h4>{tr("待补信息", "Open questions")}</h4>
        <div className="sea-learn">
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={tr("让它去学…", "Have it learn…")}
                 onKeyDown={(e) => e.key === "Enter" && learn()} maxLength={60} />
          <button onClick={learn} disabled={!topic.trim()}>{tr("去学", "Learn")}</button>
        </div>
        {gaps.length === 0 && <p className="sea-dim">{tr("暂时没有待补信息。", "No open questions yet.")}</p>}
        {gaps.map((g) => (
          <div key={g.node_id} className={`sea-gap ${g.state}`}>
            <div className="sea-gap-top">
              <button className="link" onClick={() => selectNode(g.node_id)}>{g.label}</button>
              <span className="sea-dim">{STATE[g.state]}</span>
            </div>
            <div className="sea-bar"><i style={{ width: `${Math.min(100, g.priority * 100)}%` }} /></div>
            <div className="sea-gap-foot">
              <span className="sea-dim">{REASON[g.reason] ?? g.reason}
                {g.attempts ? tr(` · 试过 ${g.attempts} 次`, ` · tried ${g.attempts}×`) : ""}{g.ask_owner ? tr(" · 想问你", " · wants to ask you") : ""}</span>
              <span>
                <button className="mini" onClick={() => act(g.node_id, "prioritize")}>{tr("提前", "Prioritise")}</button>
                <button className="mini" onClick={() => act(g.node_id, "drop")}>{tr("别学这个", "Skip this")}</button>
              </span>
            </div>
          </div>
        ))}
      </section>

      {rehearsals && (
        <>
          <RehearsalPanel r={rehearsals} />
        </>
      )}

      <section className="sea-behavior" aria-label={tr("个人行为特征", "Personal behavior")}>
        <h4>{tr("个人行为特征", "Personal behavior")}</h4>
        <div className="sea-behavior-groups">
          {BEHAVIOR_KINDS.map((kind) => {
            const entries = sea.nodes.filter((n) => n.kind === kind);
            return (
              <div key={kind}>
                <h5>{kindName(kind)}</h5>
                {entries.length ? (
                  <ul>{entries.map((n) => (
                    <li key={n.node_id}>
                      <button type="button" onClick={() => selectNode(n.node_id)}>{nodeLabel(n)}</button>
                      {n.sealed && <small>{tr("已封印", "Sealed")}</small>}
                    </li>
                  ))}</ul>
                ) : <p className="sea-dim">{tr("暂无记录", "No entries yet")}</p>}
              </div>
            );
          })}
        </div>
      </section>
      <Growth snaps={snaps} runtime={runtime} onRelearn={async () => {
        await client.relearn(twinId).catch((e) => setError((e as Error).message));
        await load();
      }} />
      {error && <p className="sea-error" role="alert">{error}</p>}
    </div>
  );
}

type Selection = { type: "node" | "feedback"; id: string };

function Library({ nodes, feedback, selection, kindName, onNode, onFeedback }: {
  nodes: SeaNode[];
  feedback: DecisionFeedback[];
  selection: Selection | null;
  kindName: (kind: string) => string;
  onNode: (id: string) => void;
  onFeedback: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [state, setState] = useState("");
  const rows = useMemo(() => [
    ...nodes.map((node) => ({
      id: node.node_id, type: "node" as const, kind: node.kind, state: node.state,
      label: nodeLabel(node), summary: node.summary, region: node.region,
      updated: node.updated_at ?? node.last_mentioned_at ?? node.created_at,
    })),
    ...feedback.map((item) => ({
      id: item.feedback_id, type: "feedback" as const, kind: "feedback", state: "confirmed",
      label: item.choice, summary: item.reason, region: item.situation, updated: item.created_at,
    })),
  ].sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated)), [nodes, feedback]);
  const kinds = [...new Set(rows.map((row) => row.kind))];
  const states = [...new Set(rows.map((row) => row.state))];
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const shown = rows.filter((row) => (!kind || kind === row.kind) && (!state || state === row.state)
    && words.every((word) => [row.label, row.summary, row.region].filter(Boolean).join(" ").toLocaleLowerCase().includes(word)));
  const stateName = (key: string) => key === "confirmed" ? tr("本人确认", "Confirmed by you") : STATE[key] ?? key;
  const formatDate = new Intl.DateTimeFormat(lang() === "zh" ? "zh-CN" : "en-US", { month: "short", day: "numeric" });

  return (
    <>
      <div className="sea-library-filters">
        <input type="search" aria-label={tr("搜索记忆", "Search memory")}
          placeholder={tr("搜索人物、事件或记忆摘要…", "Search people, events or memory summaries…")}
          value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label={tr("记忆类型", "Memory type")} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">{tr("所有类型", "All types")}</option>
          {kinds.map((key) => <option key={key} value={key}>{kindName(key)}</option>)}
        </select>
        <select aria-label={tr("记忆状态", "Memory state")} value={state} onChange={(e) => setState(e.target.value)}>
          <option value="">{tr("所有状态", "All states")}</option>
          {states.map((key) => <option key={key} value={key}>{stateName(key)}</option>)}
        </select>
      </div>
      {shown.length ? (
        <div className="sea-library">
          <table>
            <thead><tr><th scope="col">{tr("记忆", "Memory")}</th><th scope="col">{tr("类型", "Type")}</th>
              <th scope="col">{tr("状态", "State")}</th><th scope="col">{tr("更新时间", "Updated")}</th></tr></thead>
            <tbody>{shown.map((row) => {
              const selected = selection?.type === row.type && selection.id === row.id;
              const updated = new Date(row.updated);
              return (
                <tr key={row.type + row.id} className={selected ? "selected" : undefined}>
                  <td><button type="button" className="link" aria-pressed={selected}
                    onClick={() => row.type === "node" ? onNode(row.id) : onFeedback(row.id)}>{row.label}</button>
                    {row.region && <small>{row.region}</small>}</td>
                  <td>{kindName(row.kind)}</td><td><span className="chip">{stateName(row.state)}</span></td>
                  <td>{Number.isNaN(updated.getTime()) ? "—" : <time dateTime={row.updated}>{formatDate.format(updated)}</time>}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      ) : <p className="sea-empty">{rows.length
        ? tr("没有匹配的记忆。", "No matching memories.")
        : tr("识海还是空的。可以先和分身聊聊，或给它一些资料。", "Memory is empty. Talk to your twin or share some material.")}</p>}
    </>
  );
}

function FeedbackDetail({ feedback, onOpenDecisions }: { feedback: DecisionFeedback; onOpenDecisions: () => void }) {
  return (
    <div className="sea-card">
      <span className="chip">{tr("本人确认", "Confirmed by you")}</span>
      <h3>{feedback.choice}</h3>
      <p>{feedback.situation}</p>
      <h5>{tr("分身当时的判断", "The twin’s prediction")}</h5>
      <p>{feedback.prediction}</p>
      {feedback.reason && <><h5>{tr("你的原话", "Your original words")}</h5><blockquote>{feedback.reason}</blockquote></>}
      <button className="link" onClick={onOpenDecisions}>{tr("查看或撤回这条选择", "Review or withdraw this choice")}</button>
    </div>
  );
}

function evidenceUrl(value: string | null) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

const DIAGNOSIS: Record<string, string> = bi({
  never_learned: ["没学过，记成了一个缺口", "Never learned; logged as a gap"],
  archived_woken: ["以前知道、淡忘了，刚想起来一点", "Knew it once, had faded; partly recalled now"],
  sea_empty: ["识海还是空的", "Memory is empty"],
  no_match: ["没想起相关的", "Nothing related came to mind"],
});

function Num({ label, value, color }: { label: string; value: React.ReactNode; color?: string }) {
  return (
    <div className="sea-num">
      <b style={color ? { color } : undefined}>{value}</b>
      <span>{label}</span>
    </div>
  );
}

function Doing({ runtime }: { runtime: SeaRuntime | null }) {
  if (!runtime) return <div className="sea-doing sea-dim">…</div>;
  const d = runtime.doing;
  const text = d.what === "study" ? tr(`正在学「${d.detail}」`, `Studying “${d.detail}”`)
    : d.what === "consolidate" ? tr("正在整理记忆", "Consolidating memory")
    : d.what === "relearn" ? tr("正在用新规则重新学", "Relearning with the new rules")
    : d.what === "rehearse" ? tr("正在预演你接下来会怎么做", "Predicting what you'll do next") : tr("在休息", "Resting");
  return (
    <div className="sea-doing">
      <i className={`dot ${d.what}`} />
      <span>{text}</span>
      <span className="sea-dim">{tr("今天学了 ", "Studied today ")}{runtime.study_today.done}/{runtime.study_today.budget}</span>
      {(runtime.promises_due ?? []).slice(0, 2).map((p) => (
        <span key={p.node_id} className="sea-due">{tr("约定：", "Promise: ")}{p.label} ({(p.due_at ?? "").replace("T", " ")})</span>
      ))}
    </div>
  );
}

function Detail({ d, onAct, onOpen, kindName }: {
  d: SeaNodeDetail;
  onAct: (id: string, action: SeaAction) => void;
  onOpen: (id: string) => void;
  kindName: (kind: string) => string;
}) {
  const layer = d.layer === "frontier" ? BAND_NAME.frontier : BANDS.find((b) => b.key === String(d.layer))?.label;
  return (
    <div className="sea-card">
      <div className="sea-chips">
        <span className="chip">{kindName(d.kind)}</span>
        <span className="chip">{layer}</span>
        <span className="chip" style={{ color: ORIGIN[d.origin]?.color }}>{ORIGIN[d.origin]?.label ?? d.origin}</span>
        <span className="chip">{d.state === "candidate" && BEHAVIOR_KINDS.includes(d.kind)
          ? tr("待你确认", "Awaiting your confirmation") : STATE[d.state] ?? d.state}</span>
        {d.sealed && <span className="chip warn">{tr("已封印", "Sealed")}</span>}
      </div>
      <h3>{nodeLabel(d)}</h3>
      {d.summary && d.summary !== d.label && <p>{d.summary}</p>}
      {typeof d.attrs.previous_kind === "string" && (
        <p className="sea-dim">{tr(`原来记作「${kindName(d.attrs.previous_kind)}」，你加了新类型后归到这里`, `Was filed as “${kindName(d.attrs.previous_kind)}”; moved here when you added a new type`)}</p>
      )}
      <p className="sea-dim">
        {tr(`把握 ${Math.round(d.q * 100)}% · 提到 ${d.mentions} 次`, `Confidence ${Math.round(d.q * 100)}% · mentioned ${d.mentions}×`)}
        {d.mastery != null && tr(` · 掌握：${MASTERY[d.mastery] ?? d.mastery}`, ` · mastery: ${MASTERY[d.mastery] ?? d.mastery}`)}
        {d.kind === "promise" && d.attrs.due_at ? tr(` · 约在 ${String(d.attrs.due_at).replace("T", " ")}`, ` · due ${String(d.attrs.due_at).replace("T", " ")}`) : ""}
        {d.kind === "promise" && d.attrs.expired ? tr(" · 已过期", " · expired") : ""}
      </p>

      {BEHAVIOR_KINDS.includes(d.kind) && (
        <dl className="sea-behavior-fields">
          {([
            [tr("适用场景", "Scope"), d.attrs.scope],
            [tr("触发条件", "Trigger"), d.attrs.trigger],
            [tr("通常做法", "Response"), d.attrs.response],
            [tr("例外", "Exception"), d.attrs.exception],
            [tr("有效至", "Expires"), typeof d.attrs.expires_at === "string"
              ? new Date(d.attrs.expires_at).toLocaleString(lang() === "zh" ? "zh-CN" : "en-US") : ""],
          ] as const).map(([key, value]) => typeof value === "string" && value
            ? <div key={key}><dt>{key}</dt><dd>{value}</dd></div> : null)}
        </dl>
      )}

      <h5>{tr("原文与证据", "Sources and evidence")}</h5>
      {!d.evidence.length && <p className="sea-dim">{tr("这条记录还没有原文或证据。", "No source or evidence is available for this entry.")}</p>}
      <ul className="sea-evidence">
        {d.evidence.map((e, i) => {
          const href = evidenceUrl(e.source_url);
          return (
            <li key={i}>
              <span className="chip">{LEVEL[e.level] ?? e.level}</span>
              {e.quote && (e.level === "quote" ? <q>{e.quote}</q> : <p>{e.quote}</p>)}
              <span className="sea-dim">
                {e.record ? ` ${CHANNEL[e.record.channel] ?? e.record.channel} · ${e.record.said_at.slice(0, 10)}` : ""}
                {href && <> · <a href={href} target="_blank" rel="noreferrer">{tr("原网页", "Open original page")}</a></>}
              </span>
              {e.record?.excerpt && (e.record.excerpt !== e.quote || e.level !== "quote") && (
                <details className="sea-original">
                  <summary>{tr("查看原文片段", "View original excerpt")}</summary>
                  <blockquote>{e.record.excerpt}</blockquote>
                </details>
              )}
              {e.record?.purged && <p className="sea-dim">{tr("原文已按保留期限清除。", "The original was cleared under the retention setting.")}</p>}
            </li>
          );
        })}
      </ul>

      {d.links.length > 0 && (
        <>
          <h5>{tr("连着", "Linked to")}</h5>
          <div className="sea-links">
            {mergeLinks(d.links).slice(0, 12).map((l) => (
              <button key={l.node_id} className="link" onClick={() => onOpen(l.node_id)}>
                {l.label}<span className="sea-dim"> {l.rels.join(" · ")}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {d.history.length > 0 && (
        <>
          <h5>{tr("以前", "Earlier versions")}</h5>
          <ul className="sea-evidence">{d.history.map((h) => <li key={h.node_id}>v{h.version} {h.label}</li>)}</ul>
        </>
      )}

      <div className="sea-actions">
        {d.kind === "value" && d.state === "candidate" && (
          <button onClick={() => onAct(d.node_id, "confirm")}>{tr("这是我认定的", "Yes, this is mine")}</button>
        )}
        {d.kind !== "gap" && <button onClick={() => onAct(d.node_id, "right")}>{tr("对", "Right")}</button>}
        {d.kind !== "gap" && <button onClick={() => onAct(d.node_id, "wrong")}>{tr("不对", "Wrong")}</button>}
        <button onClick={() => onAct(d.node_id, d.sealed ? "unseal" : "seal")}>
          {d.sealed ? tr("解除封印", "Unseal") : tr("封印（永不提起）", "Seal (never bring up)")}
        </button>
        <button className="danger" onClick={() => onAct(d.node_id, "delete")}>{tr("删除", "Delete")}</button>
      </div>
    </div>
  );
}

const REL: Record<string, string> = bi({
  works_on: ["在做", "works on"], knows: ["认识", "knows"], involved_in: ["参与", "involved in"],
  part_of: ["属于", "part of"], concerns: ["关于", "about"], explains: ["解释", "explains"],
  caused: ["导致", "caused"], contradicts: ["矛盾", "contradicts"], learned_from: ["学自", "learned from"],
  fills: ["补上", "fills"], gap_of: ["缺口", "gap of"], sank_from: ["沉淀自", "formed from"],
  co_occurs: ["常一起出现", "often together"],
});

/** One row per neighbour. "Often come up together" is the weakest thing two memories can
 *  share, so it is only shown when nothing more specific links them. */
function mergeLinks(links: SeaNodeDetail["links"]) {
  const by = new Map<string, { node_id: string; label: string; rels: string[]; weight: number }>();
  for (const l of links) {
    const row = by.get(l.node_id) ?? { node_id: l.node_id, label: nodeLabel(l), rels: [], weight: 0 };
    const name = REL[l.rel] ?? l.rel;
    if (!row.rels.includes(name)) row.rels.push(name);
    row.weight = Math.max(row.weight, l.weight);
    by.set(l.node_id, row);
  }
  return [...by.values()]
    .map((r) => ({ ...r, rels: r.rels.length > 1 ? r.rels.filter((x) => x !== REL.co_occurs) : r.rels }))
    .sort((a, b) => b.weight - a.weight);
}

/** Predictions of what the owner will do. Graded by the owner or by what they later say; a
 *  grade is the only thing that changes anything. */
function RehearsalPanel({ r }: { r: Rehearsals }) {
  if (!r.settled.length) return null;
  const s = r.stats;
  return (
    <section className="sea-rehearsal">
      <h4>
        {tr("已结算的预演", "Settled predictions")}
        <span className="sea-dim">
          {s.settled ? tr(` 猜对 ${s.correct}/${s.settled}（${Math.round((s.accuracy ?? 0) * 100)}%）`, ` ${s.correct}/${s.settled} right (${Math.round((s.accuracy ?? 0) * 100)}%)`) : ""}
          {r.expired ? tr(` · ${r.expired} 条过期没结果`, ` · ${r.expired} expired without an outcome`) : ""}
        </span>
      </h4>
      {r.settled.slice(0, 5).map((x) => (
        <div key={x.rehearsal_id} className={`sea-rh done ${x.correct ? "hit" : "miss"}`}>
          <span>{x.correct ? "✓" : "✗"} {x.prediction}</span>
          <span className="sea-dim">
            {x.outcome ? ` → ${x.outcome}` : ""}{x.settled_by === "conversation" ? tr("（从你的话里看出来的）", " (read from what you said)") : ""}
          </span>
        </div>
      ))}
    </section>
  );
}

const BASE_TYPE: Record<string, string> = bi({
  string: ["文字", "text"], integer: ["整数", "integer"], double: ["数字", "number"], boolean: ["是/否", "yes/no"],
  timestamp: ["时间", "time"], date: ["日期", "date"],
});

/** Drafted kinds wait here for the owner. Nothing about the sea changes until they accept. */
function NewKinds({ types, onDecide }: {
  types: SeaTypes;
  onDecide: (id: string, action: "accept" | "reject") => void;
}) {
  const drafts = types.proposals.filter((p) => p.status === "draft");
  if (!drafts.length && !types.types.length) return null;
  return (
    <section className="sea-kinds">
      {drafts.map((p) => (
        <div key={p.id} className="sea-kind-draft">
          <div className="sea-kind-head">
            <b>{tr(`它发现了一类新东西：「${p.label}」`, `It found a new kind of thing: “${p.label}”`)}</b>
            <span className="sea-dim">{p.name}</span>
          </div>
          {p.hint && <p>{p.hint}</p>}
          {p.properties.length > 0 && (
            <p className="sea-dim">
              {tr("会记下：", "Will record: ")}{p.properties.map((x) => `${x.name} (${BASE_TYPE[x.type] ?? x.type})`).join(", ")}
            </p>
          )}
          <p className="sea-dim">{tr("这些已有的记忆会归进去：", "These existing memories move into it: ")}{p.member_labels.join(tr("；", "; "))}</p>
          <div className="sea-actions">
            <button onClick={() => onDecide(p.id, "accept")}>{tr("加进我的识海", "Add to my memory")}</button>
            <button onClick={() => onDecide(p.id, "reject")}>{tr("不要", "No")}</button>
          </div>
        </div>
      ))}
      {types.types.length > 0 && (
        <p className="sea-dim">
          {tr("你加的类型：", "Types you added: ")}{types.types.map((t) => t.label).join(", ")} · {tr("本体版本", "ontology version")} {types.ontology_version}
        </p>
      )}
    </section>
  );
}

function Growth({ snaps, runtime, onRelearn }: {
  snaps: SeaSnapshot[];
  runtime: SeaRuntime | null;
  onRelearn: () => void;
}) {
  const last = runtime?.last_consolidation;
  const recent = snaps.slice(-30);
  const peak = Math.max(1, ...recent.map((s) => s.stats.nodes));
  return (
    <section className="sea-growth">
      <h4>{tr("成长", "Growth")}</h4>
      {recent.length === 0 ? <p className="sea-dim">{tr("还没有夜间整理过：第一次整理后，这里会每天留一张快照。", "No nightly consolidation yet. After the first one, a snapshot is kept here every day.")}</p> : (
        <div className="sea-spark">
          {recent.map((s) => (
            <div key={s.day} title={tr(`${s.day}：${s.stats.nodes} 条记忆`, `${s.day}: ${s.stats.nodes} memories`)}>
              {(["4", "3", "2", "1"] as const).map((k) => (
                <i key={k} className={`l${k}`} style={{ height: `${(100 * (s.stats.by_layer[k] ?? 0)) / peak}%` }} />
              ))}
            </div>
          ))}
        </div>
      )}
      {last && (
        <p className="sea-dim">
          {tr(`最近一次整理 ${last.at.slice(0, 16).replace("T", " ")}：记忆 ${last.change.nodes >= 0 ? "+" : ""}${last.change.nodes}，学完 ${last.change.gaps_closed} 个缺口，还有 ${last.change.gaps_open} 个待学`,
              `Last consolidation ${last.at.slice(0, 16).replace("T", " ")}: memories ${last.change.nodes >= 0 ? "+" : ""}${last.change.nodes}, ${last.change.gaps_closed} gaps closed, ${last.change.gaps_open} still to learn`)}
        </p>
      )}
      <div className="sea-relearn">
        <button onClick={onRelearn} disabled={runtime?.doing.what === "relearn"}>
          {runtime?.doing.what === "relearn" ? tr("正在重新学…", "Relearning…") : tr("用现在的规则重新学一遍", "Relearn with the current rules")}
        </button>
        <span className="sea-dim">
          {runtime?.last_relearn
            ? tr(`上次 ${runtime.last_relearn.at.slice(0, 16).replace("T", " ")}：重读 ${runtime.last_relearn.records} 条，`, `Last ${runtime.last_relearn.at.slice(0, 16).replace("T", " ")}: reread ${runtime.last_relearn.records} records, `)
              + (runtime.last_relearn.new_nodes || runtime.last_relearn.new_evidence
                ? tr(`新学到 ${runtime.last_relearn.new_nodes} 个点、${runtime.last_relearn.new_evidence} 条证据`, `learned ${runtime.last_relearn.new_nodes} new nodes and ${runtime.last_relearn.new_evidence} pieces of evidence`)
                : tr("没有新东西", "nothing new"))
            : tr("抽取规则或模型升级后，用它把以前的聊天和材料重新学一遍", "After the extraction rules or model change, use this to relearn past chats and material")}
          {" · "}
          {runtime?.keep_raw_hours ? tr(`上传原文保留 ${Math.round(runtime.keep_raw_hours / 24)} 天`, `Uploaded originals kept ${Math.round(runtime.keep_raw_hours / 24)} days`) : tr("上传原文一直保留", "Uploaded originals kept indefinitely")}
        </span>
      </div>
    </section>
  );
}
