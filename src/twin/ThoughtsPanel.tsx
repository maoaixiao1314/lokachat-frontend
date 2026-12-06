import React, { useCallback, useEffect, useState } from "react";
import type { InnerThought, ThoughtReaction, ThoughtsSummary } from "../api/twin";
import { useTwinSession } from "./TwinSession";
import { tr } from "../i18n";

const STIMULUS_LABEL: Record<string, [string, string]> = {
  promise_due: ["约定临近", "Upcoming"],
  rehearsal_uncertain: ["想和你确认", "Quick check"],
  value_proposal: ["核心原则", "Principle"],
  memory_conflict: ["有两处冲突", "Conflict"],
  gap_blocked: ["想请教你", "Question"],
  emotional_care: ["关心一下", "Check-in"],
  external_change: ["刚同步的动态", "New update"],
  study_insight: ["刚查到的资料", "Note"],
};

export default function ThoughtsPanel({
  twinId,
  onPickPrompt,
}: {
  twinId: string;
  onPickPrompt?: (text: string) => void;
}) {
  const { client } = useTwinSession();
  const [data, setData] = useState<ThoughtsSummary | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const res = await client.thoughts(twinId, signal).catch(() => null);
    if (res && !signal?.aborted) setData(res);
  }, [client, twinId]);

  useEffect(() => {
    const ctrl = new AbortController();
    void refresh(ctrl.signal);
    const timer = setInterval(() => void refresh(), 25000);
    return () => {
      ctrl.abort();
      clearInterval(timer);
    };
  }, [refresh]);

  const react = async (thought: InnerThought, reaction: ThoughtReaction) => {
    setBusyId(thought.thought_id);
    try {
      await client.thoughtFeedback(twinId, thought.thought_id, reaction);
      await refresh();
      if (reaction === "engaged" && onPickPrompt) {
        onPickPrompt(thought.content);
        setExpanded(false);
      }
    } finally {
      setBusyId(null);
    }
  };

  if (!data) return null;
  const activeCount =
    data.counts.proactive_ready + data.counts.gentle_queue + data.counts.silent;
  if (activeCount === 0 && !data.gate.quiet_hours) return null;

  const pillText = data.gate.quiet_hours
    ? tr("夜间静默中", "Quiet hours")
    : tr(`分身有 ${activeCount} 个想法`, `${activeCount} quiet ${activeCount === 1 ? "thought" : "thoughts"}`);

  const items: { title: string; list: InnerThought[] }[] = [
    { title: tr("想和你说的", "On its mind"), list: [...data.proactive_ready, ...data.surfaced] },
    { title: tr("聊天间隙顺带提", "Saved for later"), list: data.gentle_queue },
    { title: tr("先放在心里", "Kept quiet"), list: data.silent },
  ].filter((g) => g.list.length > 0);

  return (
    <div className="t-thoughts-wrap">
      <button
        type="button"
        className={`t-thoughts-pill${data.counts.proactive_ready > 0 ? " hot" : ""}`}
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
      >
        <i />
        <span>{pillText}</span>
      </button>

      {expanded && (
        <div className="t-thoughts-pop" role="region" aria-label={tr("分身的想法", "Twin thoughts")}>
          <div className="t-thoughts-head">
            <strong>{tr("分身正在想", "On your Twin's mind")}</strong>
            <button type="button" className="t-icon-btn" onClick={() => setExpanded(false)} aria-label={tr("关闭", "Close")}>×</button>
          </div>

          {items.length === 0 ? (
            <p className="t-muted">{tr("目前没有新的想法。", "Nothing pending right now.")}</p>
          ) : (
            items.map((group) => (
              <div key={group.title} className="t-thought-group">
                <div className="t-thought-group-title">{group.title}</div>
                {group.list.slice(0, 4).map((t) => {
                  const stim = STIMULUS_LABEL[t.stimulus];
                  return (
                    <div key={t.thought_id} className="t-thought-item">
                      <span className="t-badge">{stim ? tr(stim[0], stim[1]) : t.stimulus}</span>
                      <p>{t.content}</p>
                      <div className="t-thought-actions">
                        <button type="button" disabled={busyId === t.thought_id} onClick={() => void react(t, "helpful")}>
                          {tr("有用", "Helpful")}
                        </button>
                        <button type="button" disabled={busyId === t.thought_id} onClick={() => void react(t, "dismissed")}>
                          {tr("先放着", "Later")}
                        </button>
                        <button type="button" disabled={busyId === t.thought_id} onClick={() => void react(t, "mute_topic")}>
                          {tr("少提这类", "Less like this")}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
