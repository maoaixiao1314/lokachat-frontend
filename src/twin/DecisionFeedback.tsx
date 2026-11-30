import React, { useState } from "react";
import {
  type DecisionDraft,
  type DecisionFeedback,
  type Rehearsal,
  type Rehearsals,
  TwinRequestError,
} from "../api/twin";
import SwipeCard from "../components/SwipeCard";
import PriceReplay from "./PriceReplay";
import { dateLocale, tr } from "../i18n";

type Props = {
  rehearsals: Rehearsals;
  onPreview: (situation: string) => Promise<void>;
  onSaveReplay: (feedbackId: string, point: 0 | 1 | 2, reason: string) => Promise<void>;
  onSave: (rehearsalId: string, draft: DecisionDraft) => Promise<void>;
  onWithdraw: (feedbackId: string) => Promise<void>;
  onSettle: (rehearsalId: string, correct: boolean) => Promise<void>;
};

function sampleId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),
    (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function fields(situation: string, prediction: string, choice: string, reason: string) {
  return [
    [tr("情境", "Scenario"), situation],
    [tr("分身判断", "Twin prediction"), prediction],
    [tr("我的选择", "My choice"), choice],
    [tr("理由", "Reason"), reason || tr("未填", "Not provided")],
  ];
}

function Summary({ entries }: { entries: string[][] }) {
  return (
    <dl className="sea-decision-summary">
      {entries.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
}

export default function DecisionFeedbackPanel({
  rehearsals, onPreview, onSaveReplay, onSave, onWithdraw, onSettle,
}: Props) {
  const [situation, setSituation] = useState("");
  const [requesting, setRequesting] = useState(false);
  const [problem, setProblem] = useState<"limit" | "unavailable" | "request" | null>(null);
  const saved = rehearsals.feedback ?? [];
  const savedIds = new Set(saved.map((entry) => entry.rehearsal_id));

  const preview = async (event: React.FormEvent) => {
    event.preventDefault();
    if (requesting || situation.trim().length < 2) return;
    setRequesting(true);
    setProblem(null);
    try {
      await onPreview(situation.trim());
      setSituation("");
    } catch (error) {
      setProblem(error instanceof TwinRequestError && error.status === 429 ? "limit"
        : error instanceof TwinRequestError && error.status === 503 ? "unavailable" : "request");
    } finally {
      setRequesting(false);
    }
  };

  return (
    <section className="sea-rehearsal sea-decision" aria-label={tr("主动交互", "Decision practice")}>
      <h4>{tr("主动交互", "Decision practice")}</h4>
      <PriceReplay onSave={onSaveReplay} />
      <form className="sea-decision-form" onSubmit={preview}>
        <label>
          {tr("想让分身判断什么？", "What should your twin predict?")}
          <textarea rows={2} maxLength={500} value={situation} disabled={requesting}
            onChange={(event) => setSituation(event.target.value)}
            placeholder={tr("例如：主网今晚要发，但回滚还没验证，我会怎么选？",
              "For example: The mainnet release is tonight, but rollback is untested. What would I do?")} />
        </label>
        <div className="sea-actions">
          <button type="submit" disabled={requesting || situation.trim().length < 2}>
            {requesting ? tr("正在判断…", "Preparing a prediction…") : tr("让分身判断", "Ask the twin")}
          </button>
        </div>
        {problem && <p className="sea-error" role="alert">
          {problem === "limit" ? tr("今天已经准备了两次新判断。可以继续回答已有卡片。",
            "You’ve prepared two new predictions today. You can still answer existing cards.")
            : problem === "unavailable"
              ? tr("暂时无法生成判断，请检查模型服务。你的情境已保留。", "A prediction is unavailable. Check the model service. Your scenario is still here.")
              : tr("这次没能准备判断，你输入的情境还在。", "The prediction failed. Your scenario is still here.")}
        </p>}
      </form>

      {rehearsals.open.map((rehearsal) => (
        <DecisionCard key={rehearsal.rehearsal_id} rehearsal={rehearsal}
          saved={savedIds.has(rehearsal.rehearsal_id)} onSave={onSave} onSettle={onSettle} />
      ))}

      <h5>{tr("已确认的选择", "Confirmed choices")}</h5>
      {saved.length ? saved.map((item) => (
        <SavedChoice key={item.feedback_id} item={item} onWithdraw={onWithdraw} />
      )) : <p className="sea-dim">{tr("确认保存后，可以在这里查看或撤回。",
        "After saving a choice, you can review or withdraw it here.")}</p>}
    </section>
  );
}

function DecisionCard({ rehearsal, saved, onSave, onSettle }: {
  rehearsal: Rehearsal;
  saved: boolean;
  onSave: Props["onSave"];
  onSettle: Props["onSettle"];
}) {
  const [choice, setChoice] = useState("");
  const choiceInput = React.useRef<HTMLInputElement>(null);
  const [reason, setReason] = useState("");
  const [draft, setDraft] = useState<DecisionDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const options = [...new Set([rehearsal.prediction, ...rehearsal.options])];
  const rehearsalId = rehearsal.rehearsal_id;

  const submit = async () => {
    if (!draft || busy) return;
    setBusy(true);
    setError(false);
    try {
      await onSave(rehearsalId, draft);
      setDraft(null);
      setChoice("");
      setReason("");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const settle = async (correct: boolean) => {
    setBusy(true);
    setError(false);
    try {
      await onSettle(rehearsalId, correct);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="sea-rh sea-decision-card">
      <SwipeCard className="sea-decision-swipe"
        leftCue={tr("纠正判断", "Correct prediction")} rightCue={tr("采用判断", "Use prediction")}
        onLeft={() => {
          if (saved || draft || busy) return;
          choiceInput.current?.focus();
        }}
        onRight={() => {
          if (saved || draft || busy) return;
          setChoice(rehearsal.prediction);
        }}>
        <div className="sea-dim">{rehearsal.situation}</div>
        <div>
          <strong>{tr("分身判断", "Twin prediction")}</strong> · {rehearsal.prediction}
          <span className="sea-dim"> · {tr("把握 ", "Confidence ")}{Math.round(rehearsal.confidence * 100)}%</span>
        </div>
        {!saved && !draft && <p className="sea-dim">{tr("向右滑采用判断，向左滑进入纠正。", "Swipe right to use this prediction or left to correct it.")}</p>}
      </SwipeCard>
      {saved ? <p className="sea-dim">{tr("已存入识海，可在下面查看。",
        "Saved to memory. Review it below.")}</p> : draft ? (
        <div className="sea-decision-review">
          <h5>{tr("确认要存入识海的内容", "Review what will be saved")}</h5>
          <Summary entries={fields(rehearsal.situation, rehearsal.prediction, draft.choice, draft.reason)} />
          <p className="sea-dim">{tr("你的选择和理由会成为识海证据，分身判断保留用于对照。",
            "Your choice and reason become memory evidence. The twin prediction stays as a comparison.")}</p>
          <div className="sea-actions">
            <button type="button" disabled={busy} onClick={() => void submit()}>
              {busy ? tr("正在保存…", "Saving…") : tr("确认存入识海", "Confirm and save to memory")}
            </button>
            <button type="button" disabled={busy} onClick={() => { setDraft(null); setError(false); }}>
              {tr("返回修改", "Edit again")}
            </button>
          </div>
        </div>
      ) : (
        <form className="sea-decision-form" onSubmit={(event) => {
          event.preventDefault();
          if (choice.trim()) setDraft({ feedback_id: sampleId(), choice: choice.trim(), reason: reason.trim() });
        }}>
          <div className="sea-actions" aria-label={tr("可选做法", "Suggested choices")}>
            {options.map((option) => (
              <button type="button" aria-pressed={choice === option} key={option}
                onClick={() => setChoice(option)}>{option}</button>
            ))}
          </div>
          <label>
            {tr("我的选择", "My choice")}
            <input ref={choiceInput} value={choice} onChange={(event) => setChoice(event.target.value)} maxLength={160} />
          </label>
          <label>
            {tr("为什么？（选填）", "Why? (optional)")}
            <textarea value={reason} onChange={(event) => setReason(event.target.value)}
              rows={2} maxLength={600} />
          </label>
          <div className="sea-actions">
            <button type="submit" disabled={!choice.trim() || busy}>
              {tr("预览要保存的选择", "Review my choice")}
            </button>
          </div>
        </form>
      )}
      {rehearsal.about_label && !draft && (
        <details>
          <summary>{tr("这件事已经发生？结算结果", "It already happened? Record the outcome")}</summary>
          <div className="sea-actions">
            <button type="button" disabled={busy} onClick={() => void settle(true)}>
              {tr("猜对了", "Right")}
            </button>
            <button type="button" disabled={busy} onClick={() => void settle(false)}>
              {tr("猜错了", "Wrong")}
            </button>
          </div>
        </details>
      )}
      {error && <p className="sea-error" role="alert">{tr("操作没有完成，请重试。", "The action failed. Try again.")}</p>}
    </article>
  );
}

function SavedChoice({ item, onWithdraw }: { item: DecisionFeedback; onWithdraw: Props["onWithdraw"] }) {
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState(false);
  const withdraw = async () => {
    if (withdrawing || !window.confirm(tr("撤回后，此选择和理由会从识海移除。确认撤回？",
      "Withdraw this choice and reason from memory?"))) return;
    setWithdrawing(true);
    setError(false);
    try {
      await onWithdraw(item.feedback_id);
    } catch {
      setError(true);
    } finally {
      setWithdrawing(false);
    }
  };
  return (
    <details className="sea-rh sea-decision-saved">
      <summary>
        {item.choice} <span className="sea-dim">· {new Date(item.created_at).toLocaleDateString(dateLocale())}</span>
      </summary>
      <Summary entries={fields(item.situation, item.prediction, item.choice, item.reason)} />
      <div className="sea-actions">
        <button type="button" className="danger" disabled={withdrawing} onClick={() => void withdraw()}>
          {tr("撤回这条选择", "Withdraw this choice")}
        </button>
      </div>
      {error && <p className="sea-error" role="alert">{tr("撤回失败，请重试。", "Withdrawal failed. Try again.")}</p>}
    </details>
  );
}
