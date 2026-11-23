/**
 * The connect screen for one source: where to go, what to switch on, what to copy, and a box to
 * paste it into. After that the twin fetches from the source itself.
 *
 * No OAuth app is involved: every provider here lets a person mint a read-only credential in
 * their own settings (a GitHub token, a mail app password, a private calendar link), or hand
 * over a folder the browser reads. The steps say exactly where.
 */
import React, { useState } from "react";
import type { ConnectBody, Scope } from "../api/twin";
import { tr } from "../i18n";

type Step = { text: string; link?: { href: string; label: string } };

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="csteps">
      {steps.map((s, i) => (
        <li key={i}>
          {s.text}
          {s.link && (
            <>
              {" "}
              <a href={s.link.href} target="_blank" rel="noreferrer noopener">{s.link.label} ↗</a>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

const githubSteps = (): Step[] => [
  { text: tr("打开 GitHub 的「新建 Fine-grained token」页面：", "Open GitHub's new fine-grained token page:"),
    link: { href: "https://github.com/settings/personal-access-tokens/new", label: "github.com/settings/tokens" } },
  { text: tr("Token name 随便填（比如 loka），Expiration 选 30 天或更长。", "Name it anything (e.g. loka); set Expiration to 30 days or more.") },
  { text: tr("Repository access 选「All repositories」，或者只选你想让它看的仓库。", "Repository access: \"All repositories\", or only the ones it may read.") },
  { text: tr("Permissions → Repository permissions → Contents 选「Read-only」（Metadata 会自动变成只读）。", "Permissions → Repository permissions → Contents: Read-only (Metadata becomes read-only automatically).") },
  { text: tr("点 Generate token，复制 github_pat_ 开头的那一串，粘贴到下面。", "Click Generate token, copy the string starting with github_pat_, and paste it below.") },
];

type MailProvider = { id: string; label: string; steps: () => Step[] };
const MAIL: MailProvider[] = [
  { id: "qq", label: "QQ 邮箱", steps: () => [
    { text: tr("网页版登录 QQ 邮箱 →「设置」→「账号与安全」（旧版是「账户」）。", "Sign in to QQ Mail on the web → Settings → Account & security (\"Account\" in the old layout)."),
      link: { href: "https://mail.qq.com", label: "mail.qq.com" } },
    { text: tr("找到「POP3/IMAP/SMTP/Exchange/CardDAV 服务」，开启「IMAP/SMTP 服务」，按提示用手机验证。", "Find the POP3/IMAP/SMTP service section, turn on IMAP/SMTP, and verify by phone.") },
    { text: tr("生成「授权码」并复制（16 位字母）。", "Generate an authorisation code and copy it (16 letters).") },
    { text: tr("下面填 QQ 邮箱地址和授权码。授权码不是 QQ 密码。", "Enter your QQ Mail address and that code below. The code is not your QQ password.") },
  ] },
  { id: "163", label: "163 邮箱", steps: () => [
    { text: tr("网页版登录 163 邮箱 →「设置」→「POP3/SMTP/IMAP」。", "Sign in to 163 Mail on the web → Settings → POP3/SMTP/IMAP."),
      link: { href: "https://mail.163.com", label: "mail.163.com" } },
    { text: tr("开启「IMAP/SMTP 服务」，按提示验证。", "Turn on the IMAP/SMTP service and verify.") },
    { text: tr("「新增授权密码」，复制生成的授权码。", "Add an authorisation password and copy the generated code.") },
    { text: tr("下面填邮箱地址和授权码。", "Enter your address and that code below.") },
  ] },
  { id: "126", label: "126 邮箱", steps: () => [
    { text: tr("网页版登录 126 邮箱 →「设置」→「POP3/SMTP/IMAP」。", "Sign in to 126 Mail on the web → Settings → POP3/SMTP/IMAP."),
      link: { href: "https://mail.126.com", label: "mail.126.com" } },
    { text: tr("开启「IMAP/SMTP 服务」，新增授权密码并复制。", "Turn on IMAP/SMTP, add an authorisation password and copy it.") },
    { text: tr("下面填邮箱地址和授权码。", "Enter your address and that code below.") },
  ] },
  { id: "gmail", label: "Gmail", steps: () => [
    { text: tr("先给谷歌账号开启「两步验证」：", "First turn on 2-Step Verification for your Google account:"),
      link: { href: "https://myaccount.google.com/security", label: "myaccount.google.com/security" } },
    { text: tr("打开「应用专用密码」页面，名称填 loka，点创建：", "Open App passwords, name it loka, and create one:"),
      link: { href: "https://myaccount.google.com/apppasswords", label: "myaccount.google.com/apppasswords" } },
    { text: tr("复制那 16 位密码，和 Gmail 地址一起填到下面（Gmail 默认已开启 IMAP）。", "Copy the 16-character password and enter it below with your Gmail address (IMAP is on by default).") },
  ] },
  { id: "icloud", label: "iCloud", steps: () => [
    { text: tr("登录 Apple 账户 →「登录与安全」→「App 专用密码」→ 生成一个：", "Sign in to your Apple Account → Sign-In and Security → App-Specific Passwords → generate one:"),
      link: { href: "https://account.apple.com", label: "account.apple.com" } },
    { text: tr("下面填 @icloud.com 邮箱地址和这个密码。", "Enter your @icloud.com address and that password below.") },
  ] },
  { id: "feishu", label: "飞书邮箱", steps: () => [
    { text: tr("飞书邮箱 →「设置」→「第三方邮件客户端」→ 开启 IMAP，生成专用密码。", "Feishu Mail → Settings → Third-party clients → turn on IMAP and generate a dedicated password.") },
    { text: tr("下面填邮箱地址和专用密码。", "Enter your address and that password below.") },
  ] },
  { id: "other", label: tr("其他", "Other"), steps: () => [
    { text: tr("在你的邮箱设置里开启 IMAP，找到 IMAP 服务器地址（端口 993，SSL），生成授权码或应用专用密码。", "Turn on IMAP in your mail settings, find the IMAP server (port 993, SSL), and create an app password.") },
    { text: tr("下面填服务器地址、邮箱地址和授权码。", "Enter the server, your address and the password below.") },
  ] },
];

type CalProvider = { id: string; label: string; steps: () => Step[] };
const CAL: CalProvider[] = [
  { id: "google", label: "Google", steps: () => [
    { text: tr("电脑上打开 Google 日历：", "Open Google Calendar on a computer:"),
      link: { href: "https://calendar.google.com", label: "calendar.google.com" } },
    { text: tr("左侧「我的日历」里，鼠标移到你的日历 → 点「⋮」→「设置和共享」。", "Under My calendars, hover your calendar → ⋮ → Settings and sharing.") },
    { text: tr("往下拉到「集成日历」，复制「iCal 格式的私密地址」，粘贴到下面。", "Scroll to Integrate calendar, copy \"Secret address in iCal format\", and paste it below.") },
  ] },
  { id: "outlook", label: "Outlook", steps: () => [
    { text: tr("打开 Outlook 网页版 →「设置」→「日历」→「共享日历」：", "Open Outlook on the web → Settings → Calendar → Shared calendars:"),
      link: { href: "https://outlook.live.com/calendar", label: "outlook.live.com" } },
    { text: tr("在「发布日历」里选你的日历和「可以查看所有详细信息」，点「发布」。", "Under Publish a calendar, pick your calendar and \"Can view all details\", then Publish.") },
    { text: tr("复制 ICS 链接，粘贴到下面。", "Copy the ICS link and paste it below.") },
  ] },
  { id: "icloud", label: "iCloud", steps: () => [
    { text: tr("在 iPhone 或 Mac 的日历 App 里，点日历旁的 ⓘ，打开「公开日历」。", "In Calendar on iPhone or Mac, tap ⓘ next to the calendar and turn on Public Calendar.") },
    { text: tr("复制共享链接（webcal:// 开头也可以），粘贴到下面。注意：公开日历拿到链接的人都能看。", "Copy the link (webcal:// is fine) and paste it below. Note: anyone with a public calendar's link can see it.") },
  ] },
];

const chatSteps = (): Step[] => [
  { text: tr("Telegram：电脑版 →「设置」→「高级」→「导出 Telegram 数据」，只勾「个人聊天」，格式选「机器可读的 JSON」，导出后选 result.json。", "Telegram: desktop app → Settings → Advanced → Export Telegram data, tick only Personal chats, choose machine-readable JSON, then pick result.json.") },
  { text: tr("微信：没有官方导出接口。用电脑版的聊天记录导出工具导出成 .txt 再选它。不会去读微信的本地数据库。", "WeChat: there is no official export. Export a chat to .txt with a desktop export tool, then pick it. WeChat's local database is never read.") },
];

const folderSteps = (scope: string): Step[] => [
  { text: scope === "work_dir"
      ? tr("点下面的按钮，选你的工作目录。", "Click the button below and pick your work folder.")
      : tr("点下面的按钮，选你放笔记的文件夹（Obsidian、Typora、备忘录导出都行）。", "Click the button below and pick your notes folder (Obsidian, Typora, exported notes…).") },
  { text: tr("它会读里面的 .md / .txt（最多 40 个）。文件在你的浏览器里读取，只上传文字，不上传别的。", "It reads the .md / .txt files inside (up to 40). Files are read in your browser; only the text is sent.") },
];

const READABLE = /\.(md|markdown|txt|json|eml|mbox)$/i;
const MAX_FILES = 40;
const MAX_BYTES = 400_000;

async function readPicked(list: FileList | null): Promise<{ name: string; text: string }[]> {
  const files = Array.from(list ?? [])
    .filter((f) => READABLE.test(f.name) && f.size <= MAX_BYTES && !/(^|\/)\./.test(
      (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name))
    .slice(0, MAX_FILES);
  return Promise.all(files.map(async (f) => ({
    name: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
    text: await f.text(),
  })));
}

export function ConnectPanel({
  scope,
  busy,
  onConnect,
  onUpload,
  onCancel,
}: {
  scope: Scope;
  busy: boolean;
  onConnect: (body: ConnectBody) => Promise<void>;
  onUpload: (scope: string, name: string, files: { name: string; text: string }[]) => Promise<void>;
  onCancel: () => void;
}) {
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [provider, setProvider] = useState(MAIL[0].id);
  const [cal, setCal] = useState(CAL[0].id);
  const [host, setHost] = useState("");
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [url, setUrl] = useState("");

  const go = async (work: () => Promise<void>) => {
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const pick = (list: FileList | null, label: string) =>
    go(async () => {
      const files = await readPicked(list);
      if (!files.length) throw new Error(tr("这里面没有能读的 .md / .txt / .json / .eml / .mbox 文件。", "No readable .md / .txt / .json / .eml / .mbox files in there."));
      const first = files[0].name.split("/")[0];
      await onUpload(scope.id, files.length > 1 ? first || label : files[0].name, files);
    });

  let body: React.ReactNode;
  if (scope.id === "git") {
    body = (
      <>
        <Steps steps={githubSteps()} />
        <input className="cfield" type="password" autoComplete="off" placeholder="github_pat_…"
               value={token} onChange={(e) => setToken(e.target.value)} />
        <button className="primary" disabled={busy || !token.trim()}
                onClick={() => go(() => onConnect({ scope: "git", token }))}>
          {busy ? tr("正在验证…", "Checking…") : tr("连接 GitHub", "Connect GitHub")}
        </button>
      </>
    );
  } else if (scope.id === "mail") {
    const p = MAIL.find((m) => m.id === provider) ?? MAIL[0];
    body = (
      <>
        <div className="cpick">
          {MAIL.map((m) => (
            <button key={m.id} type="button" className={m.id === provider ? "on" : ""}
                    onClick={() => setProvider(m.id)}>{m.label}</button>
          ))}
        </div>
        <Steps steps={p.steps()} />
        {provider === "other" && (
          <input className="cfield" placeholder={tr("IMAP 服务器，如 imap.example.com", "IMAP server, e.g. imap.example.com")}
                 value={host} onChange={(e) => setHost(e.target.value)} />
        )}
        <input className="cfield" type="email" autoComplete="off" placeholder={tr("邮箱地址", "Email address")}
               value={user} onChange={(e) => setUser(e.target.value)} />
        <input className="cfield" type="password" autoComplete="off"
               placeholder={tr("授权码 / 应用专用密码", "Authorisation code / app password")}
               value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="primary" disabled={busy || !user.trim() || !password.trim()}
                onClick={() => go(() => onConnect({ scope: "mail", provider, host, user, password }))}>
          {busy ? tr("正在登录邮箱…", "Signing in…") : tr("连接邮箱", "Connect mail")}
        </button>
        <label className="cfile">
          {tr("或者上传导出的 .eml / .mbox", "Or upload an exported .eml / .mbox")}
          <input type="file" accept=".eml,.mbox" onChange={(e) => pick(e.target.files, "mail")} />
        </label>
      </>
    );
  } else if (scope.id === "calendar") {
    const c = CAL.find((x) => x.id === cal) ?? CAL[0];
    body = (
      <>
        <div className="cpick">
          {CAL.map((x) => (
            <button key={x.id} type="button" className={x.id === cal ? "on" : ""}
                    onClick={() => setCal(x.id)}>{x.label}</button>
          ))}
        </div>
        <Steps steps={c.steps()} />
        <input className="cfield" type="url" autoComplete="off" placeholder="https://… .ics"
               value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="primary" disabled={busy || !url.trim()}
                onClick={() => go(() => onConnect({ scope: "calendar", url }))}>
          {busy ? tr("正在读取日历…", "Reading calendar…") : tr("连接日历", "Connect calendar")}
        </button>
      </>
    );
  } else if (scope.id === "chat") {
    body = (
      <>
        <Steps steps={chatSteps()} />
        <label className="cfile primary-like">
          {tr("选择导出的聊天文件", "Choose an exported chat file")}
          <input type="file" accept=".json,.txt" onChange={(e) => pick(e.target.files, "chat")} />
        </label>
      </>
    );
  } else if (scope.id === "docs" || scope.id === "work_dir") {
    body = (
      <>
        <Steps steps={folderSteps(scope.id)} />
        <label className="cfile primary-like">
          {scope.id === "work_dir" ? tr("选择工作目录", "Choose work folder") : tr("选择笔记文件夹", "Choose notes folder")}
          <input type="file" multiple
                 {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
                 onChange={(e) => pick(e.target.files, scope.label)} />
        </label>
      </>
    );
  } else {
    body = <p className="gnote">{tr("这个来源还不能连接。", "This source can't be connected yet.")}</p>;
  }

  return (
    <div className="connect">
      {body}
      {error && <p className="err" role="alert">{error}</p>}
      <p className="gnote">
        {tr("只读：它只读取，不会发送、修改或删除任何东西。凭证只放在服务内存里，不写进数据库；断开后立刻忘掉。",
            "Read-only: it never sends, changes or deletes anything. Credentials stay in the service's memory, never in the database, and are forgotten on disconnect.")}
      </p>
      <button className="ghost" onClick={onCancel}>{tr("取消", "Cancel")}</button>
    </div>
  );
}
