import React, { useRef, useState } from "react";
import type { ConnectBody, Grants as GrantsBody, Scope } from "../api/twin";
import VisitorPreview from "./VisitorPreview";
import { lang, setLang, tr } from "../i18n";

const ICON_MAP: Record<string, string> = {
  git: "/source-icons/GitHub.svg",
  mail: "/source-icons/Gmail.svg",
  calendar: "/source-icons/Calendar.svg",
  notion: "/source-icons/Notion.svg",
  slack: "/source-icons/Slack.svg",
  gdrive: "/source-icons/GoogleDrive.svg",
};

const CONNECTABLE = new Set(["git", "mail", "calendar", "notion", "slack", "gdrive"]);

const TOKEN_PLACEHOLDER: Record<string, [string, string]> = {
  git: ["粘贴只读 GitHub Personal Access Token", "GitHub Personal Access Token (read-only)"],
  notion: ["粘贴 Notion Internal Integration Secret (ntn_...)", "Notion Internal Integration Secret (ntn_...)"],
  slack: ["粘贴只读 Slack Bot / User Token (xoxb-... / xoxp-...)", "Slack read-only Token (xoxb-... / xoxp-...)"],
  gdrive: ["粘贴只读 Google Drive OAuth Access Token", "Google Drive read-only OAuth Access Token"],
};

export default function SettingsWorkspace({
  twinId,
  grants,
  busy,
  onConnect,
  onSync,
  onDisconnect,
  onUpload,
  onSwitchTwin,
}: {
  twinId: string;
  grants: GrantsBody | null;
  busy: boolean;
  onConnect: (body: ConnectBody) => Promise<void>;
  onSync: (scope: string) => void;
  onDisconnect: (scope: string) => void;
  onUpload: (scope: string, name: string, files: { name: string; text: string }[]) => Promise<void>;
  onSwitchTwin: () => void;
}) {
  const [openScope, setOpenScope] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [mailUser, setMailUser] = useState("");
  const [mailPass, setMailPass] = useState("");
  const [mailHost, setMailHost] = useState("imap.gmail.com");
  const [calUrl, setCalUrl] = useState("");
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const scopes: Scope[] = (grants?.may_request ?? []).filter((s) => CONNECTABLE.has(s.id));

  const submitConnect = async (scope: string) => {
    setErr("");
    try {
      if (scope === "git" || scope === "notion" || scope === "slack" || scope === "gdrive") {
        await onConnect({ scope, token: token.trim() });
      } else if (scope === "mail") {
        await onConnect({ scope: "mail", provider: "imap", host: mailHost.trim(), user: mailUser.trim(), password: mailPass.trim() });
      } else if (scope === "calendar") {
        await onConnect({ scope: "calendar", url: calUrl.trim() });
      }
      setOpenScope(null);
      setToken("");
      setMailPass("");
      setCalUrl("");
    } catch (e) {
      setErr(String((e as Error)?.message || e));
    }
  };

  const handleFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files: { name: string; text: string }[] = [];
    for (const f of Array.from(list).slice(0, 12)) {
      files.push({ name: f.name, text: await f.text() });
    }
    await onUpload("docs", files.length === 1 ? files[0].name : `${files.length} files`, files);
  };

  return (
    <div className="tv2-page">
      <div className="tv2-settings-wrap">
        <div className="tv2-page-head">
          <div>
            <h1>{tr("设置", "Settings")}</h1>
            <p className="tv2-page-sub">
              {tr("管理数据源权限、测试访客隐私边界与语言偏好", "Manage connected sources, visitor privacy preview, and language")}
            </p>
          </div>
        </div>

        <section className="tv2-section">
          <div className="tv2-section-head">
            <h2>{tr("数据源授权", "Connected sources")}</h2>
            <p className="t-muted">
              {tr("只读接入，凭据仅暂存于当前会话进程，不会写入数据库。", "Read-only access. Credentials stay in memory for this session only.")}
            </p>
          </div>

          <div className="tv2-source-grid">
            {scopes.map((s) => (
              <div key={s.id} className="tv2-source-tile">
                <div className="tv2-source-icon">
                  <img src={ICON_MAP[s.id] ?? "/source-icons/Notion.svg"} alt="" />
                </div>
                <div className="tv2-source-body">
                  <strong>{s.label}</strong>
                  <p>{s.connection ? `${s.connection.account} · ${s.connection.items}` : s.why}</p>
                  <div className="tv2-action-row" style={{ borderTop: 0, paddingTop: 0 }}>
                    {s.connection ? (
                      <>
                        <button type="button" className="tv2-btn" disabled={busy} onClick={() => onSync(s.id)}>
                          {tr("同步", "Sync")}
                        </button>
                        <button type="button" className="tv2-btn" disabled={busy} onClick={() => onDisconnect(s.id)}>
                          {tr("断开", "Disconnect")}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="tv2-btn primary"
                        disabled={busy}
                        onClick={() => {
                          setErr("");
                          setToken("");
                          setOpenScope(openScope === s.id ? null : s.id);
                        }}
                      >
                        {tr("连接", "Connect")}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}

            <div className="tv2-source-tile">
              <div className="tv2-source-icon" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1e293b" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="8" y1="13" x2="16" y2="13" />
                  <line x1="8" y1="17" x2="13" y2="17" />
                </svg>
              </div>
              <div className="tv2-source-body">
                <strong>{tr("本地文件与笔记", "Local notes & exports")}</strong>
                <p>{tr("上传 Obsidian .md、.txt、邮件 .eml 或 Telegram result.json", "Upload .md, .txt, .eml, or Telegram result.json files")}</p>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  accept=".txt,.md,.markdown,.json,.eml,.mbox,.ics,.csv"
                  hidden
                  onChange={(e) => void handleFiles(e.target.files)}
                />
                <button type="button" className="tv2-btn" disabled={busy} onClick={() => fileRef.current?.click()}>
                  {tr("选择文件", "Choose files")}
                </button>
              </div>
            </div>
          </div>

          {openScope && (
            <div className="tv2-card" style={{ marginTop: 4 }}>
              {TOKEN_PLACEHOLDER[openScope] && (
                <div className="t-visitor-form" style={{ marginTop: 0 }}>
                  <input
                    type="password"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder={tr(TOKEN_PLACEHOLDER[openScope][0], TOKEN_PLACEHOLDER[openScope][1])}
                  />
                  <button type="button" disabled={busy || !token.trim()} onClick={() => void submitConnect(openScope)}>
                    {tr("确认连接", "Save")}
                  </button>
                </div>
              )}
              {openScope === "mail" && (
                <div style={{ display: "grid", gap: 8 }}>
                  <input className="tv2-search" value={mailHost} onChange={(e) => setMailHost(e.target.value)} placeholder="IMAP Host (e.g. imap.gmail.com)" />
                  <input className="tv2-search" value={mailUser} onChange={(e) => setMailUser(e.target.value)} placeholder="Email address" />
                  <input className="tv2-search" type="password" value={mailPass} onChange={(e) => setMailPass(e.target.value)} placeholder="App password" />
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button type="button" className="tv2-btn primary" disabled={busy} onClick={() => void submitConnect("mail")}>
                      {tr("确认连接", "Save")}
                    </button>
                  </div>
                </div>
              )}
              {openScope === "calendar" && (
                <div className="t-visitor-form" style={{ marginTop: 0 }}>
                  <input value={calUrl} onChange={(e) => setCalUrl(e.target.value)} placeholder="Private iCal (.ics) URL" />
                  <button type="button" disabled={busy || !calUrl.trim()} onClick={() => void submitConnect("calendar")}>
                    {tr("确认连接", "Save")}
                  </button>
                </div>
              )}
              {err && <p className="t-err">{err}</p>}
            </div>
          )}
        </section>

        <VisitorPreview twinId={twinId} />

        <section className="tv2-card">
          <div className="t-card-head">
            <h2>{tr("语言与账号", "Language & Account")}</h2>
          </div>
          <div className="tv2-action-row" style={{ borderTop: 0 }}>
            <button type="button" className={`tv2-btn${lang() === "en" ? " primary" : ""}`} onClick={() => setLang("en")}>
              English
            </button>
            <button type="button" className={`tv2-btn${lang() === "zh" ? " primary" : ""}`} onClick={() => setLang("zh")}>
              简体中文
            </button>
            <span style={{ flex: 1 }} />
            <button type="button" className="tv2-btn" onClick={onSwitchTwin}>
              {tr("切换分身 / 退出", "Switch Twin / Sign out")}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
