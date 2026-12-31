import React, { useCallback, useEffect, useState } from "react";
import type { CalendarEvent, TwinActivity, twinClient } from "../api/twin";
import { tr } from "../i18n";
import { ActivityRows, Reminders, clock } from "./TwinCard";
import { MemoryList, dayLabel, type TwinMemory } from "./TwinMemory";

const DAY = 24 * 60;
const isToday = (at: string) => dayLabel(at) === dayLabel(new Date().toISOString());

function Schedule({
  client,
  twinId,
  available,
  connected,
  onConnect,
}: {
  client: ReturnType<typeof twinClient>;
  twinId: string;
  /** The service can sign in to Google Calendar. */
  available: boolean;
  connected: boolean;
  onConnect: () => void;
}) {
  const [events, setEvents] = useState<CalendarEvent[] | null | "loading" | "failed">("loading");
  const load = useCallback(() => {
    setEvents("loading");
    client.calendarToday(twinId).then((r) => setEvents(r.events), () => setEvents("failed"));
  }, [client, twinId]);
  useEffect(load, [load]);

  // Nothing to show and nothing to offer.
  if (events === null && (connected || !available)) return null;
  const now = Date.now();
  return (
    <section>
      <h2>{tr("今天的日程", "Today's schedule")}</h2>
      {events === "loading" ? (
        <p className="tw-mute">{tr("正在读取…", "Loading…")}</p>
      ) : events === "failed" ? (
        <div className="tw-row" role="alert">
          <span>{tr("日历没有读出来。", "Couldn't read your calendar.")}</span>
          <button type="button" className="tw-b" onClick={load}>
            {tr("再试一次", "Try again")}
          </button>
          {available && (
            <button type="button" className="tw-b" onClick={onConnect}>
              {tr("重新连接日历", "Reconnect calendar")}
            </button>
          )}
        </div>
      ) : events === null ? (
        <div className="tw-row">
          <span className="tw-mute">{tr("连接日历后，这里会列出今天的安排。", "Connect your calendar to see today's plans here.")}</span>
          <button type="button" className="tw-b" onClick={onConnect}>
            {tr("连接 Google 日历", "Connect Google Calendar")}
          </button>
        </div>
      ) : events.length === 0 ? (
        <p className="tw-mute">{tr("今天没有安排。", "Nothing scheduled today.")}</p>
      ) : (
        <ul className="tw-list">
          {events.map((e) => (
            <li key={e.id} className={`tw-event${e.end && Date.parse(e.end) < now ? " is-past" : ""}`}>
              <span className="tw-event-at">{e.start ? clock(e.start) : tr("全天", "All day")}</span>
              <div>
                <strong>{e.title || tr("没写标题", "Untitled")}</strong>
                {e.place && <p className="tw-mute">{e.place}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Decide({ title, detail, children }: { title: string; detail?: string; children: React.ReactNode }) {
  return (
    <li className="tw-act">
      <strong>{title}</strong>
      {detail && <p className="tw-mute">{detail}</p>}
      <div className="tw-row">{children}</div>
    </li>
  );
}

/** One place for what needs the person, what is planned, and what already got done. */
export default function TwinToday({
  twinId,
  client,
  memory,
  browserWaiting,
  calendarAvailable,
  calendarConnected,
  working,
  canSend,
  onStop,
  onShowWork,
  onConnectCalendar,
  onSend,
  onOpenMemory,
  onShowBrowser,
}: {
  twinId: string;
  client: ReturnType<typeof twinClient>;
  memory: TwinMemory;
  browserWaiting: boolean;
  calendarAvailable: boolean;
  calendarConnected: boolean;
  /** What it was asked in a chat and is doing right now. */
  working: { id: string; prompt: string; hint: string; steps: string[]; stopping: boolean } | null;
  onStop: () => void;
  onShowWork: () => void;
  /** False while another answer is on its way; a message sent then would be lost. */
  canSend: boolean;
  onConnectCalendar: () => void;
  onSend: (text: string) => void;
  onOpenMemory: () => void;
  onShowBrowser: () => void;
}) {
  const [data, setData] = useState<TwinActivity | null>(null);
  const [failed, setFailed] = useState(false);
  const [actFailed, setActFailed] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await client.activity(twinId));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [client, twinId]);
  useEffect(() => {
    void load();
    // The page may have been left open since yesterday.
    const back = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load, Boolean(working)]);

  const change = async (id: string, to: { status: "done" | "dismissed" } | { snooze_minutes: number }) => {
    setActFailed("");
    try {
      await client.setFollowup(twinId, id, to);
    } catch {
      setActFailed(id);
      return;
    }
    await load();
  };

  const now = Date.now();
  const due = (data?.followups || []).filter((f) => f.due_at && Date.parse(f.due_at) <= now);
  const later = (data?.followups || []).filter((f) => !due.includes(f));
  const drafts = data?.drafts || [];
  const names = drafts.filter(Boolean).slice(0, 3).join(tr("、", ", "));
  const toConfirm = memory.toConfirm.length;
  const waiting = due.length + (drafts.length ? 1 : 0) + (toConfirm ? 1 : 0) + (browserWaiting ? 1 : 0);
  const done = (data?.items || []).filter((i) => isToday(i.at));
  const learned = (memory.items || []).filter((n) => isToday(n.created_at));

  return (
    <div className="tw-page">
      <div className="tw-col">
        <h1>
          {failed || !data
            ? tr("今天", "Today")
            : waiting
              ? tr(`今天，${waiting} 件事等你`, `Today, ${waiting} waiting for you`)
              : tr("今天没有事等你处理", "Nothing is waiting for you today")}
        </h1>

        {failed ? (
          <div className="tw-row" role="alert">
            <span>{tr("今天的事没有读出来。", "Couldn't load today.")}</span>
            <button type="button" className="tw-b" onClick={() => void load()}>
              {tr("再试一次", "Try again")}
            </button>
          </div>
        ) : !data ? (
          <p className="tw-mute">{tr("正在读取…", "Loading…")}</p>
        ) : (
          waiting > 0 && (
            <section>
              <h2>{tr("等你处理", "Waiting for you")}</h2>
              <ul className="tw-list">
                {due.map((f) => (
                  <Decide
                    key={f.id}
                    title={f.title}
                    detail={tr(
                      `你要它提醒的，${dayLabel(f.due_at!)} ${clock(f.due_at!)}`,
                      `You asked for a reminder, ${dayLabel(f.due_at!)} ${clock(f.due_at!)}`,
                    )}
                  >
                    <button type="button" className="tw-b is-primary" onClick={() => void change(f.id, { status: "done" })}>
                      {tr("已经办好", "Done")}
                    </button>
                    <button
                      type="button"
                      className="tw-b"
                      disabled={!canSend}
                      onClick={() => onSend(tr(`帮我推进这件事：${f.title}`, `Help me move this forward: ${f.title}`))}
                    >
                      {tr("让它帮忙", "Ask for help")}
                    </button>
                    <button type="button" className="tw-b" onClick={() => void change(f.id, { snooze_minutes: DAY })}>
                      {tr("明天再提醒", "Remind me tomorrow")}
                    </button>
                    {actFailed === f.id && (
                      <span className="tw-error" role="alert">
                        {tr("没有成功，请再试一次。", "That didn't work. Please try again.")}
                      </span>
                    )}
                  </Decide>
                ))}
                {browserWaiting && (
                  <Decide title={tr("浏览器停下来等你操作", "The browser stopped and needs you")}>
                    <button type="button" className="tw-b is-primary" onClick={onShowBrowser}>
                      {tr("打开浏览器", "Open the browser")}
                    </button>
                  </Decide>
                )}
                {drafts.length > 0 && (
                  <Decide title={tr(`${drafts.length} 条消息写好了，等你看`, `${drafts.length} drafted messages to review`)} detail={names}>
                    <button
                      type="button"
                      className="tw-b is-primary"
                      disabled={!canSend}
                      onClick={() =>
                        onSend(tr("把写好的消息草稿给我看看，先不要发。", "Show me the messages you drafted. Don't send them yet."))
                      }
                    >
                      {tr("看草稿", "Review drafts")}
                    </button>
                  </Decide>
                )}
                {toConfirm > 0 && (
                  <Decide
                    title={tr(`${toConfirm} 条记忆等你确认`, `${toConfirm} memories to confirm`)}
                    detail={memory.toConfirm[0].summary || memory.toConfirm[0].label}
                  >
                    <button type="button" className="tw-b is-primary" onClick={onOpenMemory}>
                      {tr("去确认", "Review")}
                    </button>
                  </Decide>
                )}
              </ul>
            </section>
          )
        )}

        {(working || Boolean(data?.running.length)) && (
          <section>
            <h2>{tr("正在做", "Working on")}</h2>
            <ul className="tw-list">
              {working && (
                <Decide
                  title={working.prompt}
                  detail={
                    working.stopping
                      ? tr("正在停下，等手上这一步结束…", "Stopping once this step ends…")
                      : working.steps.length
                        ? tr(`第 ${working.steps.length} 步：${working.steps.at(-1)}`, `Step ${working.steps.length}: ${working.steps.at(-1)}`)
                        : working.hint || tr("正在想…", "Thinking…")
                  }
                >
                  <button type="button" className="tw-b" onClick={onShowWork}>
                    {tr("去对话里看", "Open the chat")}
                  </button>
                  <button type="button" className="tw-b" disabled={!working.id || working.stopping} onClick={onStop}>
                    {tr("停下", "Stop")}
                  </button>
                </Decide>
              )}
              {data?.running.map((job) => (
                <li key={job.id} className="tw-act">
                  <strong>{tr(`正在读 ${job.name}`, `Reading ${job.name}`)}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}

        <Schedule
          client={client}
          twinId={twinId}
          available={calendarAvailable}
          connected={calendarConnected}
          onConnect={onConnectCalendar}
        />

        {!failed && data && (
          <>
            {later.length > 0 && (
              <section>
                <h2>{tr("会再提醒你", "Will remind you")}</h2>
                <Reminders items={later} onSettle={(id, status) => change(id, { status })} />
                {later.some((f) => f.id === actFailed) && (
                  <p className="tw-error" role="alert">
                    {tr("没有成功，请再试一次。", "That didn't work. Please try again.")}
                  </p>
                )}
              </section>
            )}
            <section>
              <h2>{tr("今天做过的", "Done today")}</h2>
              {done.length ? (
                <ActivityRows items={done} />
              ) : (
                <p className="tw-mute">{tr("还没有。想让它做什么，去对话里说一声。", "Nothing yet. Tell it what you need in the chat.")}</p>
              )}
            </section>
          </>
        )}

        {learned.length > 0 && (
          <section>
            <h2>{tr(`今天新记住 ${learned.length} 件事`, `${learned.length} new memories today`)}</h2>
            <MemoryList items={learned.slice(0, 3)} memory={memory} />
            {learned.length > 3 && (
              <button type="button" className="tw-b" onClick={onOpenMemory}>
                {tr("去记忆里看全部", "See all in Memory")}
              </button>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
