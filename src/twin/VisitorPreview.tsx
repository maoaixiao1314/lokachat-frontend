import React, { useState } from "react";
import type { VisitorRecallResult } from "../api/twin";
import { useTwinSession } from "./TwinSession";
import { tr } from "../i18n";

export default function VisitorPreview({ twinId }: { twinId: string }) {
  const { client } = useTwinSession();
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<VisitorRecallResult | null>(null);
  const [error, setError] = useState("");

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await client.visitorRecall(twinId, q, 0.5);
      setResult(res);
    } catch (err) {
      setError(String((err as Error)?.message || err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="t-settings-card">
      <div className="t-card-head">
        <strong>{tr("访客视角预览", "Visitor Chat Preview")}</strong>
        <small>{tr("受隐私意愿门控保护", "Protected by privacy willingness gate")}</small>
      </div>
      <p className="t-muted">
        {tr(
          "模拟外部访客向你的分身提问，验证哪些记忆会被允许回答、哪些私密心理/习惯会被自动拦截。",
          "Simulate an external visitor asking your twin to verify what is shared vs automatically withheld.",
        )}
      </p>
      <form className="t-visitor-form" onSubmit={ask}>
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={tr("以访客身份问一句，比如：你最近在做什么项目？", "Ask as a visitor, e.g. What project are you working on?")}
        />
        <button type="submit" disabled={busy || !question.trim()}>
          {busy ? tr("模拟中…", "Checking…") : tr("测试回答", "Test")}
        </button>
      </form>
      {error && <p className="t-err">{error}</p>}
      {result && (
        <div className="t-visitor-result">
          <div className="t-visitor-stats">
            <span>{tr(`允许对外说：${result.chosen.length} 条`, `Allowed: ${result.chosen.length}`)}</span>
            <span>{tr(`隐私拦截：${result.withheld.length} 条`, `Withheld: ${result.withheld.length}`)}</span>
          </div>
          {result.chosen.length === 0 ? (
            <p className="t-muted">{tr("当前问题下分身不会对外透露任何私人信息。", "Your twin would not disclose private memories for this query.")}</p>
          ) : (
            <ul className="t-rule-list">
              {result.chosen.map((c) => (
                <li key={c.node_id}>
                  <strong>{c.label}</strong>
                  {c.summary && c.summary !== c.label ? `：${c.summary}` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
