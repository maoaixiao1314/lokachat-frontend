import { useCallback, useEffect, useState } from "react";
import type { GoalChange, TwinGoal, twinClient } from "../api/twin";
import { lang, tr } from "../i18n";

type Client = ReturnType<typeof twinClient>;
type Change = (change: GoalChange) => Promise<boolean>;

/** A due date is a day, not a moment: read as local time it could land on the day before. */
const asDay = (due: string) => new Date(`${due}T00:00:00`);

function dueLabel(due: string): string {
  const today = new Date();
  const date = asDay(due);
  const days = Math.round((date.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86400000);
  const day = date.toLocaleDateString(lang() === "zh" ? "zh-CN" : "en", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() === today.getFullYear() ? {} : { year: "numeric" }),
  });
  if (days < 0) return tr(`${day}到期，已过 ${-days} 天`, `Was due ${day}, ${-days} days ago`);
  if (days === 0) return tr("今天到期", "Due today");
  return tr(`${day}到期，还有 ${days} 天`, `Due ${day}, ${days} days left`);
}

const saveFailed = () => tr("没有保存成功，请再试一次。", "That wasn't saved. Please try again.");

function EditGoal({ goal, change, onClose }: { goal: TwinGoal; change: Change; onClose: () => void }) {
  const [title, setTitle] = useState(goal.title);
  const [due, setDue] = useState(goal.due || "");
  const [gone, setGone] = useState<string[]>([]);
  const [dropping, setDropping] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async (patch: GoalChange) => {
    setBusy(true);
    const ok = await change(patch);
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <form
      className="tw-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) void save({ title: title.trim(), due, ...(gone.length ? { remove_steps: gone } : {}) });
      }}
    >
      <label>
        {tr("目标", "Goal")}
        <input className="tw-field" value={title} maxLength={160} autoFocus onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        {tr("什么时候前（可以不填）", "By when (optional)")}
        <input className="tw-field is-short" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </label>
      {goal.steps.length > 0 && (
        <ul className="tw-list">
          {goal.steps.map((step) => {
            const off = gone.includes(step.id);
            return (
              <li key={step.id} className={`tw-step${off ? " is-done" : ""}`}>
                <span>{step.title}</span>
                <button
                  type="button"
                  className="tw-link"
                  aria-label={off ? tr(`留着：${step.title}`, `Keep: ${step.title}`) : tr(`去掉：${step.title}`, `Remove: ${step.title}`)}
                  onClick={() => setGone((ids) => (off ? ids.filter((id) => id !== step.id) : [...ids, step.id]))}
                >
                  {off ? tr("留着", "Keep") : tr("去掉", "Remove")}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="tw-row">
        <button type="submit" className="tw-b is-primary" disabled={busy || !title.trim()}>
          {tr("保存", "Save")}
        </button>
        <button type="button" className="tw-b" onClick={onClose}>
          {tr("取消", "Cancel")}
        </button>
        {!dropping && (
          <button type="button" className="tw-link" onClick={() => setDropping(true)}>
            {tr("不做这个目标了", "Drop this goal")}
          </button>
        )}
      </div>
      {dropping && (
        <div className="tw-row">
          <span>{tr("它会从这里拿掉，步骤也一起。", "It will leave this page along with its steps.")}</span>
          <button type="button" className="tw-b is-danger" disabled={busy} onClick={() => void save({ status: "dropped" })}>
            {tr("拿掉", "Drop it")}
          </button>
        </div>
      )}
    </form>
  );
}

function Goal({
  goal,
  change,
  failed,
  canSend,
  onSend,
}: {
  goal: TwinGoal;
  change: Change;
  failed: boolean;
  canSend: boolean;
  onSend: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const done = goal.steps.filter((s) => s.done).length;
  const next = goal.steps.find((s) => !s.done);
  const run = async (patch: GoalChange) => {
    setBusy(true);
    const ok = await change(patch);
    setBusy(false);
    return ok;
  };

  return (
    <li className="tw-goal">
      {editing ? (
        <EditGoal goal={goal} change={change} onClose={() => setEditing(false)} />
      ) : (
        <>
          <h2>{goal.title}</h2>
          <p className="tw-mute">
            {[
              goal.steps.length > 0 && tr(`${goal.steps.length} 步，做完 ${done} 步`, `${done} of ${goal.steps.length} steps done`),
              goal.due && dueLabel(goal.due),
            ]
              .filter(Boolean)
              .join(tr("；", " · ")) || tr("还没有步骤。", "No steps yet.")}
          </p>
          {goal.steps.length > 0 && (
            <>
              <div className="tw-bar" aria-hidden="true">
                <i style={{ width: `${(done / goal.steps.length) * 100}%` }} />
              </div>
              <ul className="tw-list">
                {goal.steps.map((step) => (
                  <li key={step.id} className={`tw-step${step.done ? " is-done" : ""}`}>
                    <label>
                      <input
                        type="checkbox"
                        checked={step.done}
                        disabled={busy}
                        onChange={() => void run(step.done ? { reopen_steps: [step.id] } : { done_steps: [step.id] })}
                      />
                      <span>{step.title}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
          {adding !== null && (
            <form
              className="tw-row"
              onSubmit={async (e) => {
                e.preventDefault();
                if (adding.trim() && (await run({ add_steps: [adding.trim()] }))) setAdding("");
              }}
            >
              <input
                className="tw-field tw-grow"
                value={adding}
                maxLength={160}
                autoFocus
                aria-label={tr("新的一步", "New step")}
                placeholder={tr("下一步做什么", "What's the next step")}
                onChange={(e) => setAdding(e.target.value)}
              />
              <button type="submit" className="tw-b" disabled={busy || !adding.trim()}>
                {tr("加上", "Add")}
              </button>
            </form>
          )}
          <div className="tw-row">
            {next ? (
              <button
                type="button"
                className="tw-b is-primary"
                disabled={!canSend}
                onClick={() =>
                  onSend(tr(`帮我推进目标「${goal.title}」，现在做这一步：${next.title}`, `Help me with my goal "${goal.title}". The step now: ${next.title}`))
                }
              >
                {tr("让它帮忙做下一步", "Get help with the next step")}
              </button>
            ) : goal.steps.length > 0 ? (
              <button type="button" className="tw-b is-primary" disabled={busy} onClick={() => void run({ status: "done" })}>
                {tr("达成了", "Reached it")}
              </button>
            ) : (
              <button
                type="button"
                className="tw-b is-primary"
                disabled={!canSend}
                onClick={() =>
                  onSend(
                    tr(
                      `帮我把目标「${goal.title}」拆成几步，记到这个目标里。`,
                      `Break my goal "${goal.title}" into a few steps and save them to that goal.`,
                    ),
                  )
                }
              >
                {tr("让它帮忙拆成几步", "Have it plan the steps")}
              </button>
            )}
            {adding === null && (
              <button type="button" className="tw-b" onClick={() => setAdding("")}>
                {tr("加一步", "Add a step")}
              </button>
            )}
            <button type="button" className="tw-b" onClick={() => setEditing(true)}>
              {tr("改一下", "Edit")}
            </button>
          </div>
        </>
      )}
      {failed && (
        <p className="tw-error" role="alert">
          {saveFailed()}
        </p>
      )}
    </li>
  );
}

/** What the person is working toward. Progress is steps finished, never an estimate. */
export default function TwinGoals({
  twinId,
  client,
  cardGoal,
  working,
  canSend,
  onSend,
}: {
  twinId: string;
  client: Client;
  /** What their card already says they want to get done. */
  cardGoal: string;
  /** It is busy in a chat, where it can change goals too. */
  working: boolean;
  canSend: boolean;
  onSend: (text: string) => void;
}) {
  const [data, setData] = useState<{ goals: TwinGoal[]; fresh: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [saving, setSaving] = useState(false);
  const [another, setAnother] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await client.goals(twinId));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [client, twinId]);
  useEffect(() => {
    void load();
  }, [load, working]);

  const change = async (goal: TwinGoal, patch: GoalChange) => {
    setSaveError("");
    try {
      const saved = await client.changeGoal(twinId, goal.id, patch);
      setData((d) => d && { ...d, goals: d.goals.map((g) => (g.id === goal.id ? saved.goal : g)).filter((g) => g.status !== "dropped") });
      return true;
    } catch {
      setSaveError(goal.id);
      return false;
    }
  };
  const create = async (name: string, by: string) => {
    setSaveError("");
    setSaving(true);
    try {
      const { goal } = await client.createGoal(twinId, name, by || null);
      setData((d) => ({ goals: [...(d?.goals || []), goal], fresh: false }));
      setTitle("");
      setDue("");
      setAnother(false);
    } catch {
      setSaveError("new");
    } finally {
      setSaving(false);
    }
  };

  const active = data?.goals.filter((g) => g.status === "active") || [];
  const reached = data?.goals.filter((g) => g.status === "done") || [];
  return (
    <div className="tw-page">
      <div className="tw-col">
        <h1>{active.length || !data ? tr("你在推进的目标", "What you're working toward") : tr("想推进什么？", "What do you want to move forward?")}</h1>
        {failed && !data ? (
          <div className="tw-row" role="alert">
            <span>{tr("目标没有读出来。", "Couldn't load your goals.")}</span>
            <button type="button" className="tw-b" onClick={() => void load()}>
              {tr("再试一次", "Try again")}
            </button>
          </div>
        ) : !data ? (
          <p className="tw-mute">{tr("正在读取…", "Loading…")}</p>
        ) : (
          <>
            {active.length > 0 && (
              <ul className="tw-list">
                {active.map((goal) => (
                  <Goal
                    key={goal.id}
                    goal={goal}
                    change={(patch) => change(goal, patch)}
                    failed={saveError === goal.id}
                    canSend={canSend}
                    onSend={onSend}
                  />
                ))}
              </ul>
            )}

            {data.fresh && cardGoal && (
              <section>
                <h2>{tr("你的卡片上写过", "Your card says")}</h2>
                <blockquote className="tw-quote">{cardGoal}</blockquote>
                <button type="button" className="tw-b" disabled={saving} onClick={() => void create(cardGoal.slice(0, 160), "")}>
                  {tr("把它设为目标", "Make it a goal")}
                </button>
              </section>
            )}

            {active.length > 0 && !another ? (
              <button type="button" className="tw-b" onClick={() => setAnother(true)}>
                {tr("再定一个目标", "Add another goal")}
              </button>
            ) : (
              <form
                className="tw-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (title.trim()) void create(title.trim(), due);
                }}
              >
                <label>
                  {tr("目标", "Goal")}
                  <input
                    className="tw-field"
                    value={title}
                    maxLength={160}
                    autoFocus={another}
                    placeholder={tr("比如：三月底前谈下 5 家付费客户", "For example: 5 paying customers by the end of March")}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
                <label>
                  {tr("什么时候前（可以不填）", "By when (optional)")}
                  <input className="tw-field is-short" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
                </label>
                <div className="tw-row">
                  <button type="submit" className="tw-b is-primary" disabled={saving || !title.trim()}>
                    {tr("定下来", "Set this goal")}
                  </button>
                  {another && active.length > 0 && (
                    <button type="button" className="tw-b" onClick={() => setAnother(false)}>
                      {tr("取消", "Cancel")}
                    </button>
                  )}
                </div>
                {saveError === "new" && (
                  <p className="tw-error" role="alert">
                    {saveFailed()}
                  </p>
                )}
              </form>
            )}

            {reached.length > 0 && (
              <section>
                <h2>{tr("已经达成", "Reached")}</h2>
                <ul className="tw-list">
                  {reached.map((goal) => (
                    <li key={goal.id} className="tw-step">
                      <span>{goal.title}</span>
                      <button type="button" className="tw-link" onClick={() => void change(goal, { status: "active" })}>
                        {tr("重新打开", "Reopen")}
                      </button>
                      {saveError === goal.id && (
                        <span className="tw-error" role="alert">
                          {saveFailed()}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
