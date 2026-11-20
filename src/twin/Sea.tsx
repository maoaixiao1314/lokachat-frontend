/**
 * 识海: the twin's memory, drawn as what it is.
 *
 * Every dot is a row in the memory store and opens onto the words it came from. Nothing here is
 * decorative: no generated stars, no filler. An empty sea is shown as empty, with what would
 * fill it. Depth is meaning, not layout: the shallows are episodes, the middle is what it knows,
 * the deep is how this person tends to choose, the seabed is what they hold as their own. The
 * frontier above the water is what it knows it does not know yet.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  twinClient,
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
import Sea3D from "./Sea3D";

const VIEW_KEY = "loka.sea.view";
type View = "plane" | "3d";
function savedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === "3d" ? "3d" : "plane";
  } catch {
    return "plane";
  }
}

const client = twinClient({ getToken: async () => "via-proxy" });

const W = 800;
const BANDS: { key: string; label: string; top: number; bottom: number }[] = [
  { key: "frontier", label: "边疆 · 还不懂的", top: 14, bottom: 74 },
  { key: "1", label: "浅海 · 经历", top: 86, bottom: 176 },
  { key: "2", label: "中层 · 知识", top: 188, bottom: 338 },
  { key: "3", label: "深层 · 模式", top: 350, bottom: 420 },
  { key: "4", label: "海床 · 自我", top: 432, bottom: 492 },
];
const H = 504;
const LEFT = 104;

const ORIGIN: Record<string, { label: string; color: string }> = {
  owner_said: { label: "你说的", color: "var(--listen)" },
  owner_material: { label: "你给的材料", color: "var(--speak)" },
  research: { label: "它自己查的", color: "var(--busy)" },
  inferred: { label: "它推断的", color: "var(--think)" },
  system: { label: "系统", color: "var(--muted)" },
};
const KIND: Record<string, string> = {
  person: "人", project: "项目", topic: "话题", fact: "事实", concept: "知识", source: "来源",
  event: "经历", judgment: "判断", tendency: "倾向", value: "价值观", gap: "缺口",
  promise: "约定",
};
const STATE: Record<string, string> = {
  candidate: "候选（还要再听到一次）", active: "清楚", dormant: "模糊了", archived: "归档",
  open: "待学", studying: "正在学", waiting: "过几天再试", closed: "学完了", dropped: "不学了",
};
const REASON: Record<string, string> = {
  asked: "你让它查的", recall_empty: "被问到却想不起来", unknown_term: "你提到的新词",
  failed_quiz: "自测没答上", contradiction: "资料互相矛盾", low_confidence: "把握不够的判断",
};
const LEVEL: Record<string, string> = {
  quote: "原话", observation: "观察", inference: "推断",
};
const CHANNEL: Record<string, string> = {
  chat: "聊天", registration: "注册时填写", material: "你给的材料", research: "它查的网页",
};
const MASTERY = ["听说过", "了解", "能解释", "能用在你的事上"];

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

export default function SeaPage({ twinId }: { twinId: string }) {
  const [sea, setSea] = useState<Sea | null>(null);
  const [gaps, setGaps] = useState<Gap[]>([]);
  const [traces, setTraces] = useState<SeaTrace[]>([]);
  const [snaps, setSnaps] = useState<SeaSnapshot[]>([]);
  const [runtime, setRuntime] = useState<SeaRuntime | null>(null);
  const [types, setTypes] = useState<SeaTypes | null>(null);
  const [rehearsals, setRehearsals] = useState<Rehearsals | null>(null);
  const [detail, setDetail] = useState<SeaNodeDetail | null>(null);
  const [replay, setReplay] = useState(true);
  const [view, setViewState] = useState<View>(savedView);
  const setView = (v: View) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* a private window: the choice just does not survive a reload */
    }
  };
  const [archived, setArchived] = useState(false);
  const [topic, setTopic] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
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
      setTypes(ty);
      setRehearsals(rh);
      setSea(s);
      setGaps(f.gaps);
      setTraces(t.traces);
      setSnaps(sn.snapshots);
      setRuntime(rt);
      setError("");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    }
  }, [twinId, archived]);

  useEffect(() => {
    const ctl = new AbortController();
    load(ctl.signal);
    const timer = setInterval(() => load(), 15000);
    return () => {
      ctl.abort();
      clearInterval(timer);
    };
  }, [load]);

  const open = (nodeId: string) =>
    client.seaNode(twinId, nodeId).then(setDetail).catch((e) => setError((e as Error).message));

  const act = async (nodeId: string, action: SeaAction) => {
    if (action === "delete" && !window.confirm("真的删掉这条记忆？删掉就找不回来了。")) return;
    try {
      const out = await client.correctNode(twinId, nodeId, action);
      if (out.deleted) setDetail(null);
      else await open(nodeId);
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
    () => (sea ? layout(sea) : { placed: [], regions: [] }), [sea]);
  const byId = useMemo(() => new Map(placed.map((p) => [p.node_id, p])), [placed]);
  const last = traces[0];
  const lit = new Set(replay && last ? last.lit.map((l) => l.node_id) : []);
  const chosen = new Set(replay && last ? last.chosen : []);

  if (!sea) return <div className="sea"><p className="sea-dim">{error || "正在读识海…"}</p></div>;

  const stats = sea.stats;
  const empty = stats.nodes === 0 && gaps.length === 0;
  const mastered = Object.entries(stats.mastery).reduce(
    (sum, [lvl, n]) => sum + Number(lvl) * n, 0);
  const concepts = Object.values(stats.mastery).reduce((a, b) => a + b, 0);

  return (
    <div className="sea">
      <div className="sea-head">
        <Doing runtime={runtime} />
        <div className="sea-nums">
          <Num label="记忆" value={stats.nodes} />
          {Object.entries(ORIGIN).filter(([k]) => stats.by_origin[k]).map(([k, o]) => (
            <Num key={k} label={o.label} value={stats.by_origin[k]} color={o.color} />
          ))}
          <Num label="平均掌握" value={concepts ? (mastered / concepts).toFixed(1) : "—"} />
          <Num label="待学 / 学完" value={`${stats.frontier.open} / ${stats.frontier.closed}`} />
        </div>
      </div>

      {types && <NewKinds types={types} onDecide={async (id, action) => {
        await client.decideType(twinId, id, action).catch((e) => setError((e as Error).message));
        await load();
      }} />}

      {empty ? (
        <p className="sea-empty">识海还是空的。跟它多聊聊你在做的事，或者让它去查点什么，这里就会一点点长出来。</p>
      ) : view === "3d" ? (
        <Sea3D sea={sea} lit={lit} chosen={chosen} picked={detail?.node_id ?? null} onPick={open} />
      ) : (
        <svg className="sea-map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="识海剖面图">
          {BANDS.map((b) => (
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
          {sea.edges.map((e) => {
            const a = byId.get(e.src), b = byId.get(e.dst);
            if (!a || !b) return null;
            const hot = lit.has(e.src) && lit.has(e.dst);
            return <line key={`${e.src}-${e.dst}-${e.rel}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                         className={`sea-edge${hot ? " hot" : ""}`}
                         strokeOpacity={hot ? 0.9 : 0.12 + 0.4 * e.weight} />;
          })}
          {placed.map((n) => {
            const color = ORIGIN[n.origin]?.color ?? "var(--muted)";
            const faded = n.state === "dormant" || n.state === "waiting";
            const cls = ["sea-node", n.state, lit.has(n.node_id) ? "lit" : "",
                         chosen.has(n.node_id) ? "chosen" : "",
                         detail?.node_id === n.node_id ? "picked" : ""].join(" ");
            return (
              <g key={n.node_id} className={cls} onClick={() => open(n.node_id)}
                 opacity={n.state === "archived" || n.state === "closed" ? 0.2 : faded ? 0.4 : 1}>
                <circle cx={n.x} cy={n.y} r={n.r}
                        fill={n.state === "candidate" ? "none" : color} stroke={color}
                        strokeDasharray={n.state === "candidate" ? "2 2" : undefined} />
                {(n.r > 7 || chosen.has(n.node_id) || n.kind === "value") && (
                  <text x={n.x + n.r + 3} y={n.y + 4} className="sea-label">{n.label}</text>
                )}
                <title>{`${kindName(n.kind)}｜${n.label}｜${STATE[n.state] ?? n.state}`}</title>
              </g>
            );
          })}
        </svg>
      )}

      <div className="sea-legend">
        <span className="sea-views" role="group" aria-label="视图">
          <button className={view === "plane" ? "on" : ""} onClick={() => setView("plane")}>剖面</button>
          <button className={view === "3d" ? "on" : ""} onClick={() => setView("3d")}>3D</button>
        </span>
        {Object.entries(ORIGIN).map(([k, o]) => (
          <span key={k}><i style={{ background: o.color }} />{o.label}</span>
        ))}
        <span><i className="hollow" />候选</span>
        <span className="sea-dim">点越大越牢固 · 越淡越模糊</span>
        <label><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />显示归档</label>
      </div>

      {last && (
        <div className="sea-trace">
          <label>
            <input type="checkbox" checked={replay} onChange={(e) => setReplay(e.target.checked)} />
            回放最近一次回想
          </label>
          <span className="sea-q">「{last.query}」</span>
          <span className="sea-dim">
            {last.chosen.length
              ? `亮了 ${last.lit.length} 个，选了 ${last.chosen.length} 个`
              : DIAGNOSIS[last.diagnosis ?? ""] ?? "什么也没想起来"}
          </span>
        </div>
      )}

      <div className="sea-cols">
        <section className="sea-frontier">
          <h4>边疆 · 它知道自己还不懂的</h4>
          <div className="sea-learn">
            <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="让它去学…"
                   onKeyDown={(e) => e.key === "Enter" && learn()} maxLength={60} />
            <button onClick={learn} disabled={!topic.trim()}>去学</button>
          </div>
          {gaps.length === 0 && <p className="sea-dim">边疆是空的：它暂时没发现自己不懂什么。</p>}
          {gaps.map((g) => (
            <div key={g.node_id} className={`sea-gap ${g.state}`}>
              <div className="sea-gap-top">
                <button className="link" onClick={() => open(g.node_id)}>{g.label}</button>
                <span className="sea-dim">{STATE[g.state]}</span>
              </div>
              <div className="sea-bar"><i style={{ width: `${Math.min(100, g.priority * 100)}%` }} /></div>
              <div className="sea-gap-foot">
                <span className="sea-dim">{REASON[g.reason] ?? g.reason}
                  {g.attempts ? ` · 试过 ${g.attempts} 次` : ""}{g.ask_owner ? " · 想问你" : ""}</span>
                <span>
                  <button className="mini" onClick={() => act(g.node_id, "prioritize")}>提前</button>
                  <button className="mini" onClick={() => act(g.node_id, "drop")}>别学这个</button>
                </span>
              </div>
            </div>
          ))}
        </section>

        <section className="sea-detail">
          {detail ? <Detail d={detail} onAct={act} onOpen={open} kindName={kindName} /> : (
            <p className="sea-dim">点识海里任意一个点，看它是从哪句话来的。</p>
          )}
        </section>
      </div>

      {rehearsals && <RehearsalPanel r={rehearsals} onSettle={async (id, correct) => {
        await client.settleRehearsal(twinId, id, correct).catch((e) => setError((e as Error).message));
        await load();
      }} />}

      <Growth snaps={snaps} runtime={runtime} onRelearn={async () => {
        await client.relearn(twinId).catch((e) => setError((e as Error).message));
        await load();
      }} />
      {error && <p className="sea-error">{error}</p>}
    </div>
  );
}

const DIAGNOSIS: Record<string, string> = {
  never_learned: "没学过，记到边疆了",
  archived_woken: "以前知道、淡忘了，刚想起来一点",
  sea_empty: "识海还是空的",
  no_match: "没想起相关的",
};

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
  const text = d.what === "study" ? `正在学「${d.detail}」`
    : d.what === "consolidate" ? "正在整理记忆"
    : d.what === "relearn" ? "正在用新规则重新学"
    : d.what === "rehearse" ? "正在预演你接下来会怎么做" : "在休息";
  return (
    <div className="sea-doing">
      <i className={`dot ${d.what}`} />
      <span>{text}</span>
      <span className="sea-dim">今天学了 {runtime.study_today.done}/{runtime.study_today.budget}</span>
      {(runtime.promises_due ?? []).slice(0, 2).map((p) => (
        <span key={p.node_id} className="sea-due">约定：{p.label}（{(p.due_at ?? "").replace("T", " ")}）</span>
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
  const layer = d.layer === "frontier" ? "边疆" : BANDS.find((b) => b.key === String(d.layer))?.label;
  return (
    <div className="sea-card">
      <div className="sea-chips">
        <span className="chip">{kindName(d.kind)}</span>
        <span className="chip">{layer}</span>
        <span className="chip" style={{ color: ORIGIN[d.origin]?.color }}>{ORIGIN[d.origin]?.label ?? d.origin}</span>
        <span className="chip">{STATE[d.state] ?? d.state}</span>
        {d.sealed && <span className="chip warn">已封印</span>}
      </div>
      <h3>{d.label}</h3>
      {d.summary && d.summary !== d.label && <p>{d.summary}</p>}
      {typeof d.attrs.previous_kind === "string" && (
        <p className="sea-dim">原来记作「{kindName(d.attrs.previous_kind)}」，你加了新类型后归到这里</p>
      )}
      <p className="sea-dim">
        把握 {Math.round(d.q * 100)}% · 提到 {d.mentions} 次
        {d.mastery != null && ` · 掌握：${MASTERY[d.mastery] ?? d.mastery}`}
        {d.kind === "promise" && d.attrs.due_at ? ` · 约在 ${String(d.attrs.due_at).replace("T", " ")}` : ""}
        {d.kind === "promise" && d.attrs.expired ? " · 已过期" : ""}
      </p>

      <h5>证据</h5>
      {d.evidence.length === 0 && <p className="sea-dim">没有证据。</p>}
      <ul className="sea-evidence">
        {d.evidence.map((e, i) => (
          <li key={i}>
            <span className="chip">{LEVEL[e.level] ?? e.level}</span>
            <q>{e.quote}</q>
            <span className="sea-dim">
              {e.record ? ` ${CHANNEL[e.record.channel] ?? e.record.channel} · ${e.record.said_at.slice(0, 10)}` : ""}
              {e.source_url && <> · <a href={e.source_url} target="_blank" rel="noreferrer">原网页</a></>}
            </span>
          </li>
        ))}
      </ul>

      {d.links.length > 0 && (
        <>
          <h5>连着</h5>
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
          <h5>以前</h5>
          <ul className="sea-evidence">{d.history.map((h) => <li key={h.node_id}>v{h.version} {h.label}</li>)}</ul>
        </>
      )}

      <div className="sea-actions">
        {d.kind === "value" && d.state === "candidate" && (
          <button onClick={() => onAct(d.node_id, "confirm")}>这是我认定的</button>
        )}
        {d.kind !== "gap" && <button onClick={() => onAct(d.node_id, "right")}>对</button>}
        {d.kind !== "gap" && <button onClick={() => onAct(d.node_id, "wrong")}>不对</button>}
        <button onClick={() => onAct(d.node_id, d.sealed ? "unseal" : "seal")}>
          {d.sealed ? "解除封印" : "封印（永不提起）"}
        </button>
        <button className="danger" onClick={() => onAct(d.node_id, "delete")}>删除</button>
      </div>
    </div>
  );
}

const REL: Record<string, string> = {
  works_on: "在做", knows: "认识", involved_in: "参与", part_of: "属于", concerns: "关于",
  explains: "解释", caused: "导致", contradicts: "矛盾", learned_from: "学自", fills: "补上",
  gap_of: "缺口", sank_from: "沉淀自", co_occurs: "常一起出现",
};

/** One row per neighbour. "Often come up together" is the weakest thing two memories can
 *  share, so it is only shown when nothing more specific links them. */
function mergeLinks(links: SeaNodeDetail["links"]) {
  const by = new Map<string, { node_id: string; label: string; rels: string[]; weight: number }>();
  for (const l of links) {
    const row = by.get(l.node_id) ?? { node_id: l.node_id, label: l.label, rels: [], weight: 0 };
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
function RehearsalPanel({ r, onSettle }: {
  r: Rehearsals;
  onSettle: (id: string, correct: boolean) => void;
}) {
  if (!r.open.length && !r.settled.length) return null;
  const s = r.stats;
  return (
    <section className="sea-rehearsal">
      <h4>
        预演 · 它猜你会怎么做
        <span className="sea-dim">
          {s.settled ? ` 猜对 ${s.correct}/${s.settled}（${Math.round((s.accuracy ?? 0) * 100)}%）` : " 还没有结算过"}
          {r.expired ? ` · ${r.expired} 条过期没结果` : ""}
        </span>
      </h4>
      <p className="sea-dim">预演不是记忆：它只是猜，猜的内容不会被当成你说过的话。只有你说了结果，它才会据此调整对你的判断。</p>
      {r.open.map((x) => (
        <div key={x.rehearsal_id} className="sea-rh">
          <div className="sea-dim">{x.about_label ?? x.situation}</div>
          <div>它猜：{x.prediction}<span className="sea-dim">（把握 {Math.round(x.confidence * 100)}%）</span></div>
          {x.options.length > 0 && <div className="sea-dim">也可能：{x.options.join("；")}</div>}
          <div className="sea-actions">
            <button onClick={() => onSettle(x.rehearsal_id, true)}>猜对了</button>
            <button onClick={() => onSettle(x.rehearsal_id, false)}>不对</button>
          </div>
        </div>
      ))}
      {r.settled.slice(0, 5).map((x) => (
        <div key={x.rehearsal_id} className={`sea-rh done ${x.correct ? "hit" : "miss"}`}>
          <span>{x.correct ? "✓" : "✗"} {x.prediction}</span>
          <span className="sea-dim">
            {x.outcome ? ` → ${x.outcome}` : ""}{x.settled_by === "conversation" ? "（从你的话里看出来的）" : ""}
          </span>
        </div>
      ))}
    </section>
  );
}

const BASE_TYPE: Record<string, string> = {
  string: "文字", integer: "整数", double: "数字", boolean: "是/否", timestamp: "时间", date: "日期",
};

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
            <b>它发现了一类新东西：「{p.label}」</b>
            <span className="sea-dim">{p.name}</span>
          </div>
          {p.hint && <p>{p.hint}</p>}
          {p.properties.length > 0 && (
            <p className="sea-dim">
              会记下：{p.properties.map((x) => `${x.name}（${BASE_TYPE[x.type] ?? x.type}）`).join("、")}
            </p>
          )}
          <p className="sea-dim">这些已有的记忆会归进去：{p.member_labels.join("；")}</p>
          <div className="sea-actions">
            <button onClick={() => onDecide(p.id, "accept")}>加进我的识海</button>
            <button onClick={() => onDecide(p.id, "reject")}>不要</button>
          </div>
        </div>
      ))}
      {types.types.length > 0 && (
        <p className="sea-dim">
          你加的类型：{types.types.map((t) => t.label).join("、")} · 本体版本 {types.ontology_version}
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
      <h4>成长</h4>
      {recent.length === 0 ? <p className="sea-dim">还没有夜间整理过：第一次整理后，这里会每天留一张快照。</p> : (
        <div className="sea-spark">
          {recent.map((s) => (
            <div key={s.day} title={`${s.day}：${s.stats.nodes} 条记忆`}>
              {(["4", "3", "2", "1"] as const).map((k) => (
                <i key={k} className={`l${k}`} style={{ height: `${(100 * (s.stats.by_layer[k] ?? 0)) / peak}%` }} />
              ))}
            </div>
          ))}
        </div>
      )}
      {last && (
        <p className="sea-dim">
          最近一次整理 {last.at.slice(0, 16).replace("T", " ")}：
          记忆 {last.change.nodes >= 0 ? "+" : ""}{last.change.nodes}，学完 {last.change.gaps_closed} 个缺口，
          还有 {last.change.gaps_open} 个待学
        </p>
      )}
      <div className="sea-relearn">
        <button onClick={onRelearn} disabled={runtime?.doing.what === "relearn"}>
          {runtime?.doing.what === "relearn" ? "正在重新学…" : "用现在的规则重新学一遍"}
        </button>
        <span className="sea-dim">
          {runtime?.last_relearn
            ? `上次 ${runtime.last_relearn.at.slice(0, 16).replace("T", " ")}：重读 ${runtime.last_relearn.records} 条，`
              + (runtime.last_relearn.new_nodes || runtime.last_relearn.new_evidence
                ? `新学到 ${runtime.last_relearn.new_nodes} 个点、${runtime.last_relearn.new_evidence} 条证据`
                : "没有新东西")
            : "抽取规则或模型升级后，用它把以前的聊天和材料重新学一遍"}
          {" · "}
          {runtime?.keep_raw_hours ? `上传原文保留 ${Math.round(runtime.keep_raw_hours / 24)} 天` : "上传原文一直保留"}
        </span>
      </div>
    </section>
  );
}
