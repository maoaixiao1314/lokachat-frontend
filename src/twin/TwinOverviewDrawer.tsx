import React, { useEffect, useState } from "react";
import type { CoreMemory, TemporalProfile, TemporalProfileEntry } from "../api/twin";
import { useTwinSession } from "./TwinSession";
import { tr } from "../i18n";

const DIM_LABELS: Record<string, [string, string]> = {
  demographics: ["背景", "Background"],
  personality: ["性格", "Personality"],
  moral_values: ["底线", "Principles"],
  personal_values: ["看重什么", "Values"],
  cognitive_style: ["思考方式", "Thinking style"],
  risk_preferences: ["风险态度", "Risk attitude"],
  social_preferences: ["相处方式", "Social style"],
  decision_style: ["做决定方式", "Decision style"],
  conflict_style: ["分歧应对", "Handling conflict"],
  emotional_patterns: ["情绪模式", "Emotions"],
  motivations: ["内在驱动", "Motivations"],
  life_goals: ["当前目标", "Current goals"],
  socioeconomic_state: ["现实约束", "Constraints"],
  social_relationships: ["重要关系", "Key people"],
  behavioral_patterns: ["行为规律", "Habit rules"],
};

const LAYER_LABELS: { key: keyof TemporalProfile["layers"]; zh: string; en: string }[] = [
  { key: "situational_states", zh: "近期状态", en: "Right now" },
  { key: "life_stage_attributes", zh: "正在做的事与阶段", en: "Current work & stage" },
  { key: "long_term_dispositions", zh: "一贯的习惯与原则", en: "How you decide & act" },
  { key: "identity_attributes", zh: "基础背景", en: "Background" },
];

const EVIDENCE_BADGE: Record<string, [string, string]> = {
  self_confirmed: ["已确认", "Confirmed"],
  explicit_statement: ["你说的", "Your words"],
  behavior_inferred: ["从经历总结", "Observed"],
  standardized_measurement: ["测评", "Measured"],
};

function formatValue(val: unknown): string {
  if (val == null) return "—";
  if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") return String(val);
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if ("condition" in obj && "response" in obj) {
      return `${String(obj.condition)} → ${String(obj.response)}`;
    }
    if ("mood" in obj) {
      return `${String(obj.mood)}${obj.trigger ? ` (${String(obj.trigger)})` : ""}`;
    }
  }
  return JSON.stringify(val);
}

export default function TwinOverviewDrawer({
  twinId,
  open,
  onClose,
}: {
  twinId: string;
  open: boolean;
  onClose: () => void;
}) {
  const { client } = useTwinSession();
  const [core, setCore] = useState<CoreMemory | null>(null);
  const [profile, setProfile] = useState<TemporalProfile | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    setLoading(true);
    Promise.all([
      client.coreMemory(twinId, false, ctrl.signal).catch(() => null),
      client.temporalProfile(twinId, undefined, ctrl.signal).catch(() => null),
    ]).then(([c, p]) => {
      if (!ctrl.signal.aborted) {
        setCore(c);
        setProfile(p);
        setLoading(false);
      }
    });
    return () => ctrl.abort();
  }, [client, twinId, open]);

  if (!open) return null;

  const filled = new Set(profile?.fill_stats.filled_dimensions ?? []);

  return (
    <div className="t-drawer-backdrop" onClick={onClose}>
      <aside
        className="t-drawer"
        aria-label={tr("它眼中的你", "How it knows you")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="t-drawer-head">
          <div>
            <h2>{tr("它眼中的你", "How it knows you")}</h2>
            <small>{tr("只记录有原话依据的内容，没有依据的保持空白", "Built only from what you've shared — nothing is invented")}</small>
          </div>
          <button type="button" className="t-icon-btn" onClick={onClose} aria-label={tr("关闭", "Close")}>×</button>
        </div>

        {loading && <p className="t-muted">{tr("正在整理…", "Loading…")}</p>}

        {!loading && core && (
          <section className="t-card">
            <div className="t-card-head">
              <strong>{tr("核心印象", "Summary")}</strong>
            </div>
            {core.identity && <p className="t-identity">{core.identity}</p>}
            {core.mood && (
              <p className="t-mood-line">
                {tr("最近状态：", "Current mood: ")}{core.mood}
              </p>
            )}
            {core.values.length > 0 && (
              <div className="t-chip-row">
                {core.values.map((v) => <span key={v} className="t-chip accent">{v}</span>)}
              </div>
            )}
            {core.conditional_rules.length > 0 && (
              <ul className="t-rule-list">
                {core.conditional_rules.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            )}
          </section>
        )}

        {!loading && profile && (
          <>
            <section className="t-card">
              <div className="t-card-head">
                <strong>{tr("已了解的方面", "What it understands")}</strong>
                <small>{profile.fill_stats.filled_count} / {profile.fill_stats.total_dimensions}</small>
              </div>
              <div className="t-dim-grid">
                {Object.entries(DIM_LABELS).map(([key, [zh, en]]) => {
                  const has = filled.has(key);
                  return (
                    <span key={key} className={`t-dim-pill${has ? " filled" : ""}`}>
                      {tr(zh, en)}
                    </span>
                  );
                })}
              </div>
            </section>

            {LAYER_LABELS.map(({ key, zh, en }) => {
              const items: TemporalProfileEntry[] = profile.layers[key] ?? [];
              if (items.length === 0) return null;
              return (
                <section key={key} className="t-card">
                  <div className="t-card-head">
                    <strong>{tr(zh, en)}</strong>
                    <small>{items.length}</small>
                  </div>
                  <div className="t-entry-list">
                    {items.slice(0, 8).map((item) => {
                      const badge = EVIDENCE_BADGE[item.evidence_type];
                      return (
                        <div key={`${item.node_id}-${item.key}`} className="t-entry">
                          <div className="t-entry-top">
                            <span className="t-entry-val">{formatValue(item.value)}</span>
                            {badge && <span className="t-badge">{tr(badge[0], badge[1])}</span>}
                          </div>
                          {item.evidence[0] && (
                            <small className="t-quote">“{item.evidence[0]}”</small>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </>
        )}
      </aside>
    </div>
  );
}
