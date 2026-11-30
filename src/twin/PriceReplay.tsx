import React, { useState } from "react";
import { bi, tr } from "../i18n";

type Point = 0 | 1 | 2;
type Props = { onSave: (feedbackId: string, point: Point, reason: string) => Promise<void> };
const choices = bi({
  "0": ["上涨时买入", "Buy on the rise"],
  "1": ["等回调再买", "Buy on the pullback"],
  "2": ["不入场", "Stay out"],
});
const points = [0, 1, 2] as const;
const label = (point: Point) => choices[point];

export default function PriceReplay({ onSave }: Props) {
  const [point, setPoint] = useState<Point | null>(null);
  const [stage, setStage] = useState<"pick" | "compare" | "review" | "saved">("pick");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState(false);
  const [feedbackId, setFeedbackId] = useState("");
  const locked = stage !== "pick";

  async function save() {
    if (point === null || pending || !feedbackId) return;
    setPending(true);
    setFailure(false);
    try {
      await onSave(feedbackId, point, reason.trim());
      setStage("saved");
    } catch {
      setFailure(true);
    } finally {
      setPending(false);
    }
  }

  function review() {
    if (!feedbackId) {
      setFeedbackId(Array.from(crypto.getRandomValues(new Uint8Array(16)),
        (byte) => byte.toString(16).padStart(2, "0")).join(""));
    }
    setStage("review");
  }

  function reset() {
    setPoint(null);
    setStage("pick");
    setReason("");
    setFeedbackId("");
    setFailure(false);
  }

  return (
    <section className="sea-rh sea-price-replay" aria-label={tr("假设价格回放", "Hypothetical price replay")}>
      <h4>{tr("假设价格回放", "Hypothetical price replay")}</h4>
      <p className="sea-dim">{tr("价格先上涨再回调，期间没有新信息。你会在哪一步买入？",
        "The price rises and then pulls back. With no new information, when would you buy?")}</p>
      <svg className="sea-replay-chart" viewBox="0 0 450 115" role="img"
        aria-label={tr("模拟价格从低位上涨后回调", "Illustration of a price rising and then pulling back")}>
        <path d="M20 88 C75 87 88 20 147 24 S218 65 289 74 S365 55 428 55" />
        {(point === 0 || (locked && point !== null)) && <circle cx="147" cy="24" r="6"
          className={point === 0 ? "my-point" : "unused-point"} />}
        {(point === 1 || locked) && <circle cx="289" cy="74" r="6" className={point === 1 ? "my-point" : "twin-point"} />}
      </svg>
      {!locked && <>
        <label className="sea-replay-range">
          {tr("拖动选择时机", "Choose a moment with the slider")}
          <input type="range" min={0} max={2} step={1} value={point ?? 0}
            aria-valuetext={point === null ? tr("尚未选择", "No selection") : label(point)}
            onChange={(event) => setPoint(points[event.currentTarget.valueAsNumber])} />
        </label>
        <div className="sea-actions">
          {points.map((p) => <button type="button" key={p} aria-pressed={point === p} onClick={() => setPoint(p)}>{label(p)}</button>)}
          <button type="button" disabled={point === null} onClick={() => setStage("compare")}>{tr("确认并揭晓对照", "Confirm and reveal")}</button>
        </div>
      </>}
      {locked && point !== null && <div className="sea-decision-review" aria-live="polite">
        <p>{tr("预设对照", "Preset comparison")} · {label(1)}</p>
        <p>{tr("我的选择", "My choice")} · {label(point)}</p>
        {stage === "compare" && <div className="sea-actions">
          <button type="button" onClick={review}>{tr("核对要保存的回放", "Review this replay for saving")}</button>
          <button type="button" onClick={reset}>{tr("仅体验，重新开始", "Keep local and start again")}</button>
        </div>}
        {stage === "review" && <>
          <p className="sea-dim">{tr("仅保存这次假设情境和你的选择，不计入真实判断战绩。",
            "This will save the hypothetical scenario and your choice without scoring it as a real prediction.")}</p>
          <label className="sea-decision-form">{tr("理由（选填）", "Reason (optional)")}
            <textarea maxLength={600} rows={2} value={reason} disabled={pending} onChange={(event) => setReason(event.target.value)} />
          </label>
          <div className="sea-actions">
            <button type="button" disabled={pending} onClick={() => void save()}>
              {pending ? tr("正在保存…", "Saving…") : tr("确认保存回放选择", "Confirm and save replay choice")}
            </button>
            <button type="button" disabled={pending} onClick={() => setStage("compare")}>{tr("返回对照", "Back to comparison")}</button>
          </div>
        </>}
        {stage === "saved" && <p>{tr("已保存。可在下方查看或撤回。", "Saved. You can review or withdraw it below.")}</p>}
        {failure && stage === "review" && <p className="sea-error" role="alert">{tr("保存失败，请重试。", "Saving failed. Try again.")}</p>}
      </div>}
    </section>
  );
}
