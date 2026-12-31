import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AgentInlineAction, InlinePersonItem, ThreadMessage } from "../api/twin";
import { lang, tr } from "../i18n";
import InlinePeopleCard from "../twin/InlinePeopleCard";
import ProactiveCard from "../twin/ProactiveCard";
import RichMarkdown from "../twin/RichMarkdown";
import "../twin/twin-v2.css";
import { appName } from "./TwinCard";
import { MemoryList, dayLabel, memoriesById, type TwinMemory } from "./TwinMemory";

const NAME_IDEAS = ["Aurelia", "Nora", "Atlas", "Lin"];
/** What the service can read as text. Offering more would accept a file and learn nothing. */
const FILE_KINDS = ".txt,.md,.markdown,.json,.eml,.mbox";

/** `failed` marks a message that never got an answer, so it can be sent again. */
export type ChatItem = ThreadMessage & { failed?: string };

type Handlers = {
  onWhy: (item: ChatItem) => void;
  onSend: (text: string) => void;
  onRetrySend: (item: ChatItem) => void;
  onAnswerAsk: (askId: string, answer: string) => Promise<void>;
  onConnect: (scope: string) => Promise<void>;
  onOpenBrowser: (url: string) => void;
  onCardFeedback: (
    cardId: string,
    verdict: "up" | "down" | "correct",
    correction?: string,
    meta?: { title: string; kind: string },
  ) => Promise<void>;
};

function Actions({ actions, onConnect, onOpenBrowser }: { actions: AgentInlineAction[] } & Handlers) {
  return (
    <div className="tw-row">
      {actions.map((act, i) => {
        if (act.type === "link") {
          if (!act.url?.startsWith("https://")) return null;
          return (
            <a key={i} className="tw-b is-primary" href={act.url} target="_blank" rel="noopener noreferrer">
              {tr(act.labelZh || act.label || "打开", act.labelEn || act.label || "Open")}
            </a>
          );
        }
        return (
          <button
            key={i}
            type="button"
            className="tw-b is-primary"
            onClick={() => {
              if (act.type === "oauth" && act.scope) void onConnect(act.scope);
              else if (act.type === "browser") onOpenBrowser(act.url || "https://www.google.com");
            }}
          >
            {tr(act.labelZh || act.label || "继续", act.labelEn || act.label || "Continue")}
          </button>
        );
      })}
    </div>
  );
}

function Ask({
  item,
  onAnswerAsk,
  onType,
}: {
  item: Extract<ThreadMessage, { kind: "asked_by_twin" }>;
  onAnswerAsk: Handlers["onAnswerAsk"];
  onType: () => void;
}) {
  const [busy, setBusy] = useState(false);
  if (item.answer) return <p className="tw-mute">{tr(`你的回答：${item.answer}`, `You answered: ${item.answer}`)}</p>;
  return (
    <div className="tw-row">
      {item.options.map((option, i) => {
        const raw = item.actions?.[i];
        const action = typeof raw === "string" ? raw : raw?.id;
        return (
          <button
            key={option}
            type="button"
            className="tw-b"
            disabled={busy}
            onClick={async () => {
              // These two ask for words, not for one of the listed answers.
              if (action === "tell_me" || action === "point_repo") return onType();
              setBusy(true);
              await onAnswerAsk(item.ask_id, option).finally(() => setBusy(false));
            }}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

function Message({
  item,
  memory,
  whyOpen,
  onType,
  ...on
}: { item: ChatItem; memory: TwinMemory; whyOpen: boolean; onType: () => void } & Handlers) {
  if (item.kind === "said_by_user") {
    return (
      <div className="tw-said">
        <div className="tw-bubble">{item.text}</div>
        {item.failed && (
          <p className="tw-error" role="alert">
            {item.failed}{" "}
            <button type="button" className="tw-link" onClick={() => on.onRetrySend(item)}>
              {tr("再发一次", "Send again")}
            </button>
          </p>
        )}
      </div>
    );
  }
  const reply = item.kind === "replied_by_twin" ? item : null;
  const read = memoriesById(memory, reply?.memories).length;
  const draftFor = (p: InlinePersonItem) =>
    on.onSend(
      tr(
        `帮我给 ${p.name}${p.org ? `（${p.org}）` : ""} 起草一条定制外联消息，先给我看内容。`,
        `Draft a tailored outreach message for ${p.name}${p.org ? ` (${p.org})` : ""} and show it to me first.`,
      ),
    );
  return (
    <div className="tw-reply tv2-root">
      {!!reply?.steps?.length && (
        <details className="tw-steps">
          <summary>{tr(`做了 ${reply.steps.length} 步`, `${reply.steps.length} steps`)}</summary>
          <ol>
            {reply.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </details>
      )}
      <RichMarkdown text={item.text || ""} />
      {!!reply?.people?.length && (
        <InlinePeopleCard
          people={reply.people}
          query={reply.people_query}
          onDraftForPerson={draftFor}
          onOpenInBrowser={on.onOpenBrowser}
        />
      )}
      {reply?.proactive_cards?.map((card) => (
        <ProactiveCard
          key={card.id}
          card={card}
          onExecute={on.onSend}
          onFeedback={on.onCardFeedback}
          onOpenBrowser={on.onOpenBrowser}
        />
      ))}
      {!!reply?.actions?.length && <Actions actions={reply.actions} {...on} />}
      {item.kind === "asked_by_twin" && <Ask item={item} onAnswerAsk={on.onAnswerAsk} onType={onType} />}
      {read > 0 && (
        <button type="button" className="tw-link tw-why" aria-expanded={whyOpen} onClick={() => on.onWhy(item)}>
          {tr(`回答前看了你的 ${read} 条记忆`, `Looked at ${read} of your memories first`)}
        </button>
      )}
    </div>
  );
}

/** What it had in mind for one answer, with the same controls as the memory page. */
function UsedMemories({ item, memory, onClose }: { item: ChatItem; memory: TwinMemory; onClose: () => void }) {
  const box = useRef<HTMLElement | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      before?.focus?.();
    };
  }, [item]);
  const items = memoriesById(memory, item.kind === "replied_by_twin" ? item.memories : null);
  return (
    <>
      <div className="tw-used-shade" onClick={onClose} />
      <aside className="tw-used" ref={box} tabIndex={-1} aria-label={tr("回答前看过的记忆", "Memories it looked at")}>
        <div className="tw-page-head">
          <h2>{tr("回答前看过的记忆", "Memories it looked at")}</h2>
          <button type="button" className="tw-round" aria-label={tr("关闭", "Close")} onClick={onClose}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <p className="tw-mute">
          {items.length
            ? tr("哪条不对就改，下次回答会按新的来。", "Fix anything that's wrong. Its next answers will use the new version.")
            : tr("这些记忆都已经忘掉了。", "All of these have been forgotten.")}
        </p>
        <MemoryList items={items} memory={memory} />
      </aside>
    </>
  );
}

function Welcome({
  named,
  twinName,
  isMain,
  connectable,
  onName,
  onSend,
  onConnect,
}: {
  named: boolean;
  twinName: string;
  isMain: boolean;
  connectable: string[];
  onName: (name: string) => Promise<void>;
  onSend: (text: string) => void;
  onConnect: (scope: string) => Promise<void>;
}) {
  const [own, setOwn] = useState("");
  const [state, setState] = useState<"" | "saving" | "failed">("");
  const pick = async (name: string) => {
    setState("saving");
    await onName(name).then(() => setState(""), () => setState("failed"));
  };
  if (!isMain) {
    return (
      <div className="tw-reply">
        <p>{tr("新的对话。之前记得的事我都还记得，直接说就行。", "A fresh chat. I still remember everything, so just start.")}</p>
      </div>
    );
  }
  const starters: [string, string][] = [
    ["帮我找几位可能的客户", "Find a few people who could be customers"],
    ["你现在记得我什么？", "What do you remember about me?"],
  ];
  return (
    <div className="tw-reply">
      <p>
        {named
          ? tr(`你好，我是 ${twinName}。`, `Hi, I'm ${twinName}. `)
          : tr("你好，我是你的分身。", "Hi, I'm your Twin. ")}
        {tr(
          "你告诉我的事我会记住，帮你找人、看邮件、查资料时都会用上。记错了你随时能改。",
          "I remember what you tell me and use it when I find people, read mail, or look things up. You can correct me anytime.",
        )}
      </p>
      {!named && (
        <>
          <p>{tr("想怎么叫我？也可以先不起，直接开始聊。", "What should I be called? Or skip it and just start talking.")}</p>
          <div className="tw-row">
            {NAME_IDEAS.map((n) => (
              <button key={n} type="button" className="tw-b" disabled={state === "saving"} onClick={() => void pick(n)}>
                {n}
              </button>
            ))}
          </div>
          <form
            className="tw-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (own.trim()) void pick(own.trim());
            }}
          >
            <input
              className="tw-field is-short"
              maxLength={24}
              value={own}
              onChange={(e) => setOwn(e.target.value)}
              placeholder={tr("自己起一个", "Pick your own")}
              aria-label={tr("分身的名字", "Your Twin's name")}
            />
            <button type="submit" className="tw-b" disabled={!own.trim() || state === "saving"}>
              {tr("就叫这个", "Use this name")}
            </button>
          </form>
          {state === "failed" && (
            <p className="tw-error" role="alert">
              {tr("名字没有保存成功，请再试一次。", "Couldn't save the name. Please try again.")}
            </p>
          )}
        </>
      )}
      <p>{tr("可以这样开始：", "You could start with:")}</p>
      <div className="tw-row">
        {starters.map(([zh, en]) => (
          <button key={en} type="button" className="tw-b" onClick={() => onSend(tr(zh, en))}>
            {tr(zh, en)}
          </button>
        ))}
        {connectable.map((scope) => (
          <button key={scope} type="button" className="tw-b" onClick={() => void onConnect(scope)}>
            {tr(`连接 ${appName(scope)}`, `Connect ${appName(scope)}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function TwinChat({
  memory,
  sessionId,
  twinName,
  named,
  items,
  loadFailed,
  onReload,
  busy,
  busyElsewhere,
  stepHint,
  stopping,
  onStop,
  connectable,
  onName,
  onFiles,
  onOpenPeople,
  onOpenWorld,
  exchangeUrl,
  ...on
}: {
  memory: TwinMemory;
  sessionId: string;
  twinName: string;
  named: boolean;
  /** null while the history is on its way. */
  items: ChatItem[] | null;
  loadFailed: boolean;
  onReload: () => void;
  busy: boolean;
  /** Another conversation is still being answered; one runs at a time. */
  busyElsewhere: boolean;
  stepHint: string;
  stopping: boolean;
  /** Missing until there is something that can be stopped. */
  onStop?: () => void;
  connectable: string[];
  onName: (name: string) => Promise<void>;
  onFiles: (files: File[]) => Promise<void>;
  onOpenPeople: () => void;
  onOpenWorld: () => void;
  exchangeUrl: string;
} & Omit<Handlers, "onWhy">) {
  const [text, setText] = useState("");
  const [menu, setMenu] = useState(false);
  const [why, setWhy] = useState<ChatItem | null>(null);
  const stream = useRef<HTMLDivElement | null>(null);
  const input = useRef<HTMLTextAreaElement | null>(null);
  const files = useRef<HTMLInputElement | null>(null);
  const tools = useRef<HTMLDivElement | null>(null);

  useEffect(() => setWhy(null), [sessionId]);

  // Newest at the bottom, in view, both when a conversation opens and when it grows.
  const count = items?.length ?? -1;
  useLayoutEffect(() => {
    const box = stream.current;
    if (box) box.scrollTop = box.scrollHeight;
    // Memories can load after the messages and add a line under them.
  }, [count, sessionId, busy, memory.items === null]);

  useLayoutEffect(() => {
    const box = input.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 160)}px`;
  }, [text]);

  useEffect(() => {
    if (!menu) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !tools.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", away);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", away);
    };
  }, [menu]);

  const canSend = Boolean(text.trim()) && !busy && !busyElsewhere && items !== null;
  const prompt = named ? tr(`给 ${twinName} 发消息`, `Message ${twinName}`) : tr("发消息", "Message your Twin");
  const submit = () => {
    if (!canSend) return;
    on.onSend(text.trim());
    setText("");
  };
  const tool = (run: () => void) => () => {
    setMenu(false);
    run();
  };

  let lastDay = "";
  return (
    <div className="tw-talk">
      <div className="tw-chat">
        <div className="tw-stream" ref={stream}>
          <div className="tw-col" role="log" aria-live="polite">
            {loadFailed ? (
              <div className="tw-state" role="alert">
                <p>{tr("之前的对话没有读出来，内容都还在。", "Your earlier messages didn't load. They are still saved.")}</p>
                <button type="button" className="tw-b" onClick={onReload}>
                  {tr("再试一次", "Try again")}
                </button>
              </div>
            ) : items === null ? (
              <p className="tw-state tw-mute">{tr("正在读取对话…", "Loading your chat…")}</p>
            ) : items.length === 0 && !busy ? (
              <Welcome
                named={named}
                twinName={twinName}
                isMain={sessionId === "main"}
                connectable={connectable}
                onName={onName}
                onSend={on.onSend}
                onConnect={on.onConnect}
              />
            ) : null}
            {items?.map((item, i) => {
              const day = dayLabel(item.at);
              const isNewDay = day !== lastDay;
              lastDay = day;
              return (
                <React.Fragment key={`${item.at}-${i}`}>
                  {isNewDay && (
                    <div className="tw-day">
                      {day}{" "}
                      {new Date(item.at).toLocaleTimeString(lang() === "zh" ? "zh-CN" : "en", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  )}
                  <Message
                    item={item}
                    memory={memory}
                    whyOpen={why === item}
                    onType={() => input.current?.focus()}
                    onWhy={(it) => setWhy((now) => (now === it ? null : it))}
                    {...on}
                  />
                </React.Fragment>
              );
            })}
            {busy && (
              <div className="tw-row">
                <p className="tw-thinking" role="status">
                  {stopping ? tr("正在停下，等手上这一步结束…", "Stopping once this step ends…") : stepHint || tr("正在想…", "Thinking…")}
                </p>
                {onStop && !stopping && (
                  <button type="button" className="tw-link" onClick={onStop}>
                    {tr("停下", "Stop")}
                  </button>
                )}
              </div>
            )}
            {busyElsewhere && (
              <p className="tw-mute" role="status">
                {tr("它正在回答另一个对话，答完就能在这里发。", "It is still answering another chat. You can send here once it finishes.")}
              </p>
            )}
          </div>
        </div>

        <div className="tw-dock">
          <div className="tw-composer" ref={tools}>
            {menu && (
              <div className="tw-menu" role="menu">
                <button type="button" role="menuitem" className="tw-menu-item" onClick={tool(onOpenPeople)}>
                  {tr("找人", "Find people")}
                  <span>{tr("按你的要求找，附公开资料", "Matched to your needs, with public sources")}</span>
                </button>
                <a
                  role="menuitem"
                  className="tw-menu-item"
                  href={exchangeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMenu(false)}
                >
                  {tr("现金流交易所", "Cashflow Exchange")}
                  <span>{tr("模拟资金，在新窗口打开", "Simulated funds, opens in a new tab")}</span>
                </a>
                <button type="button" role="menuitem" className="tw-menu-item" onClick={tool(onOpenWorld)}>
                  LokaWorld
                  <span>{tr("看看大家会怎么反应", "See how people might react")}</span>
                </button>
                <button type="button" role="menuitem" className="tw-menu-item" onClick={tool(() => files.current?.click())}>
                  {tr("传文件给它读", "Give it a file to read")}
                  <span>{tr("文本、Markdown、聊天或邮件导出", "Text, Markdown, chat or mail exports")}</span>
                </button>
              </div>
            )}
            <button
              type="button"
              className="tw-round is-plain"
              aria-label={tr("更多工具", "More tools")}
              aria-haspopup="menu"
              aria-expanded={menu}
              onClick={() => setMenu((v) => !v)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
            <textarea
              ref={input}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                // Enter also confirms a word in a Chinese keyboard; that is not "send".
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={prompt}
              aria-label={prompt}
            />
            <button type="button" className="tw-round is-send" aria-label={tr("发送", "Send")} disabled={!canSend} onClick={submit}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 19V5M6 11l6-6 6 6" />
              </svg>
            </button>
            <input
              ref={files}
              type="file"
              hidden
              multiple
              accept={FILE_KINDS}
              onChange={(e) => {
                const picked = Array.from(e.target.files || []).slice(0, 8);
                e.target.value = "";
                if (picked.length) void onFiles(picked);
              }}
            />
          </div>
        </div>
      </div>
      {why && <UsedMemories item={why} memory={memory} onClose={() => setWhy(null)} />}
    </div>
  );
}
