import React, { useEffect, useMemo, useState } from "react";
import { tr } from "../i18n";
import { twinClient } from "../api/twin";
import { TwinSessionProvider } from "../twin/TwinSession";
import MemoryWorkspace from "../twin/MemoryWorkspace";
import "../twin/twin-v2.css";
import type {
  OpenOAuthGrant,
  ScoutSourcesResponse,
  TwinV2Profile,
  TwinV2Similarity,
} from "./scoutApi";

const OAUTH_ITEMS: { scope: string; label: string; descZh: string; descEn: string }[] = [
  { scope: "mail", label: "Gmail", descZh: "管理收件箱、识别真实往来联系人", descEn: "Read inbox & detect real 1-hop contacts" },
  { scope: "calendar", label: "Google 日历", descZh: "同步日程安排与会面对象", descEn: "Sync schedule & meeting counterparts" },
  { scope: "git", label: "GitHub", descZh: "同步仓库、技术栈与真实开发记录", descEn: "Sync repos & shipped work" },
  { scope: "notion", label: "Notion", descZh: "读取项目文档与判断准则", descEn: "Read project docs & decision rules" },
  { scope: "slack", label: "Slack", descZh: "同步团队讨论上下文", descEn: "Sync team discussion context" },
  { scope: "gdrive", label: "Google Drive", descZh: "索引文档与调研材料", descEn: "Index docs & research materials" },
];

const ROLES = [
  { id: "Founder", zh: "创始人", en: "Founder" },
  { id: "Investor", zh: "投资者", en: "Investor" },
  { id: "Operator", zh: "操盘手", en: "Operator" },
  { id: "Researcher", zh: "研究员", en: "Researcher" },
];

const BIASES = [
  { id: "evidence", zh: "先校对证据", en: "Evidence-first" },
  { id: "demand", zh: "快速触达", en: "Fast signal" },
  { id: "owner", zh: "一线负责人", en: "Hands-on owner" },
  { id: "balanced", zh: "均衡", en: "Balanced" },
];

const TONES = [
  { id: "Brief", zh: "简洁", en: "Brief" },
  { id: "Warm", zh: "温暖", en: "Warm" },
  { id: "Direct", zh: "直接", en: "Direct" },
];

type SheetTab = "identity" | "activity" | "permissions" | "browser";

export default function TwinGrowthModal({
  open,
  onClose,
  twinId,
  profile,
  similarity,
  sources,
  oauthGrants,
  getToken,
  onSaveProfile,
  onConnectOAuth,
  onRevokeGrant,
  onOpenBrowser,
}: {
  open: boolean;
  onClose: () => void;
  twinId: string;
  profile: TwinV2Profile;
  similarity: TwinV2Similarity;
  sources: ScoutSourcesResponse | null;
  oauthGrants: OpenOAuthGrant[];
  getToken?: () => Promise<string | null>;
  onSaveProfile: (patch: Partial<TwinV2Profile>) => Promise<void>;
  onConnectOAuth: (scope: string) => Promise<void>;
  onRevokeGrant: (grantId: string) => Promise<void>;
  onReplayOnboarding?: () => void;
  onOpenBrowser?: () => void;
}) {
  const [tab, setTab] = useState<SheetTab>("identity");
  const [subView, setSubView] = useState<"cards" | "persona" | "sea">("cards");
  const [saving, setSaving] = useState(false);
  const [connectingScope, setConnectingScope] = useState("");
  const [name, setName] = useState(profile.twin_name || "");
  const [role, setRole] = useState(profile.role || "Founder");
  const [bias, setBias] = useState(profile.bias || "evidence");
  const [tone, setTone] = useState(profile.tone || "Brief");
  const [goal, setGoal] = useState(profile.goal || "");
  const [exclusions, setExclusions] = useState(profile.exclusions || "");

  const seaClient = useMemo(
    () => twinClient({ getToken: getToken || (async () => null) }),
    [getToken],
  );

  useEffect(() => {
    setName(profile.twin_name || "");
    setRole(profile.role || "Founder");
    setBias(profile.bias || "evidence");
    setTone(profile.tone || "Brief");
    setGoal(profile.goal || "");
    setExclusions(profile.exclusions || "");
  }, [profile, open]);

  useEffect(() => {
    if (!open) {
      setTab("identity");
      setSubView("cards");
    }
  }, [open]);

  if (!open) return null;

  const displayName = (profile.twin_name || "").trim() || tr("我的分身", "My Twin");
  const todayStr = new Date().toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });

  const connectedMap = new Map<string, boolean>(
    Object.entries(sources?.providers || {}).map(([k, v]) => [k, Boolean(v)]),
  );
  const memoryCount = sources?.memory_count || 0;

  const savePersona = async () => {
    setSaving(true);
    try {
      const trimmed = name.trim();
      const patch: Partial<TwinV2Profile> = { role, bias, tone, goal, exclusions };
      if (trimmed) patch.twin_name = trimmed;
      await onSaveProfile(patch);
      setSubView("cards");
    } finally {
      setSaving(false);
    }
  };

  const handleOAuth = async (scope: string) => {
    setConnectingScope(scope);
    try {
      await onConnectOAuth(scope);
    } finally {
      setConnectingScope("");
    }
  };

  const isSeaExpanded = tab === "identity" && subView === "sea";

  return (
    <div className="muse-sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className={`muse-sheet ${isSeaExpanded ? "is-wide" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar: Close + Optional Back when inside 15D Sea */}
        <div className="muse-sheet-top">
          {tab === "identity" && subView !== "cards" ? (
            <button
              type="button"
              className="muse-icon-circle"
              onClick={() => setSubView("cards")}
              aria-label={tr("返回", "Back")}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              className="muse-icon-circle"
              onClick={onClose}
              aria-label={tr("关闭", "Close")}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          )}

          {isSeaExpanded && (
            <span className="muse-sheet-top-title">
              {displayName} · {tr("15D 识海记忆", "15D Memory Sea")}
            </span>
          )}

          <button
            type="button"
            className="muse-icon-circle"
            onClick={onClose}
            aria-label={tr("关闭", "Close")}
            style={{ visibility: tab === "identity" && subView !== "cards" ? "visible" : "hidden" }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Muse Center Avatar + Name + Online Status (hidden only when 3D 15D Sea is expanded) */}
        {!isSeaExpanded && (
          <div className="muse-sheet-hero">
            <button
              type="button"
              className="muse-hero-avatar-btn"
              onClick={() => {
                setTab("identity");
                setSubView("persona");
              }}
              title={tr("编辑分身资料", "Edit Twin")}
            >
              <img src="/twin-mascot.webp" alt={displayName} />
              <span className="muse-avatar-edit-dot" aria-hidden="true">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                </svg>
              </span>
            </button>
            <h2 className="muse-hero-name">{displayName}</h2>
            <div className="muse-hero-status">
              <span className="wb-dot" />
              <span>
                {tr("在线", "Online")} · {similarity.similarity_pct}% {tr("相似", "match")}
              </span>
            </div>

            {/* Muse 4-Icon Segmented Pill Bar */}
            <div className="muse-icon-bar" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "activity"}
                className={`muse-icon-tab ${tab === "activity" ? "is-active" : ""}`}
                onClick={() => { setTab("activity"); setSubView("cards"); }}
                title={tr("动态", "Activity")}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="8" y1="6" x2="21" y2="6" />
                  <line x1="8" y1="12" x2="21" y2="12" />
                  <line x1="8" y1="18" x2="21" y2="18" />
                  <circle cx="3.5" cy="6" r="1" fill="currentColor" />
                  <circle cx="3.5" cy="12" r="1" fill="currentColor" />
                  <circle cx="3.5" cy="18" r="1" fill="currentColor" />
                </svg>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={tab === "permissions"}
                className={`muse-icon-tab ${tab === "permissions" ? "is-active" : ""}`}
                onClick={() => { setTab("permissions"); setSubView("cards"); }}
                title={tr("授权与应用", "Permissions & Apps")}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <path d="M9 12l2 2 4-4" />
                </svg>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={tab === "browser"}
                className={`muse-icon-tab ${tab === "browser" ? "is-active" : ""}`}
                onClick={() => { setTab("browser"); setSubView("cards"); }}
                title={tr("云端浏览器", "Cloud Browser")}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="3" width="20" height="14" rx="2" />
                  <line x1="8" y1="21" x2="16" y2="21" />
                  <line x1="12" y1="17" x2="12" y2="21" />
                </svg>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={tab === "identity"}
                className={`muse-icon-tab ${tab === "identity" ? "is-active" : ""}`}
                onClick={() => { setTab("identity"); setSubView("cards"); }}
                title={tr("人设与记忆", "Persona & Memory")}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
                  <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
                  <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
                  <path d="M2 12a10 10 0 0 1 18-6" />
                  <path d="M2 16h.01" />
                  <path d="M21.8 16c.2-2 .131-5.354 0-6" />
                  <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
                  <path d="M8.65 22c.21-.66.45-1.32.57-2" />
                  <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Sheet Body */}
        <div className="muse-sheet-body">
          {tab === "identity" && subView === "cards" && (
            <div className="muse-identity-home">
              <div className="muse-section-label">{displayName}</div>
              <button
                type="button"
                className="muse-edit-full-btn"
                onClick={() => setSubView("persona")}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                </svg>
                <span>{tr("编辑", "Edit")}</span>
              </button>

              {/* Two Muse-style Gradient Cards: 人设 + 记忆 (15D 识海) */}
              <div className="muse-card-pair">
                <button
                  type="button"
                  className="muse-grad-card is-persona"
                  onClick={() => setSubView("persona")}
                >
                  <div>
                    <strong>{tr("人设", "Persona")}</strong>
                    <span>{tr("请谨慎访问", "Private profile")}</span>
                  </div>
                  <div className="muse-grad-foot">
                    <span translate="no">{todayStr}</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                    </svg>
                  </div>
                </button>

                <button
                  type="button"
                  className="muse-grad-card is-memory"
                  onClick={() => setSubView("sea")}
                >
                  <div>
                    <strong>{tr("记忆", "Memory")}</strong>
                    <span>
                      {memoryCount > 0
                        ? tr(`15D 识海 · ${memoryCount} 条`, `15D Sea · ${memoryCount} nodes`)
                        : tr("15D 识海 · 请谨慎访问", "15D Sea · Private")}
                    </span>
                  </div>
                  <div className="muse-grad-foot">
                    <span translate="no">{todayStr}</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
                    </svg>
                  </div>
                </button>
              </div>
            </div>
          )}

          {tab === "identity" && subView === "persona" && (
            <div className="muse-persona-form">
              <div className="muse-field">
                <label>{tr("分身称呼", "Twin name")}</label>
                <input
                  className="wb-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tr("给你的分身起个名字", "Name your Twin")}
                />
              </div>

              <div className="muse-field">
                <label>{tr("你的身份", "Your role")}</label>
                <div className="wb-chip-row" style={{ margin: "6px 0 0" }}>
                  {ROLES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className={`wb-lens-pill ${role === r.id ? "is-active" : ""}`}
                      onClick={() => setRole(r.id)}
                    >
                      {tr(r.zh, r.en)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="muse-field">
                <label>{tr("判断偏好与语气", "Judgment lens & tone")}</label>
                <div className="wb-chip-row" style={{ margin: "6px 0 0" }}>
                  {BIASES.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      className={`wb-lens-pill ${bias === b.id ? "is-active" : ""}`}
                      onClick={() => setBias(b.id)}
                    >
                      {tr(b.zh, b.en)}
                    </button>
                  ))}
                  {TONES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`wb-lens-pill ${tone === t.id ? "is-active" : ""}`}
                      onClick={() => setTone(t.id)}
                    >
                      {tr(t.zh, t.en)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="muse-field">
                <label>{tr("当前阶段目标", "Current focus")}</label>
                <textarea
                  className="wb-input"
                  rows={2}
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder={tr("例如：推进 Pearl 推理验证与融资", "e.g. Shipping AI infra & raising seed")}
                />
              </div>

              <div className="muse-field">
                <label>{tr("不要推荐（排除项）", "Exclusions")}</label>
                <input
                  className="wb-input"
                  value={exclusions}
                  onChange={(e) => setExclusions(e.target.value)}
                  placeholder={tr("例如：中介、纯挂名顾问", "e.g. brokers, title-only advisors")}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
                <button type="button" className="wb-btn-sm" onClick={() => setSubView("cards")}>
                  {tr("取消", "Cancel")}
                </button>
                <button type="button" className="wb-send-btn" disabled={saving} onClick={() => void savePersona()}>
                  {saving ? tr("保存中…", "Saving…") : tr("保存人设", "Save")}
                </button>
              </div>
            </div>
          )}

          {tab === "identity" && subView === "sea" && (
            <div className="wb-sea-host">
              {twinId ? (
                <div className="tv2-root wb-sea-root">
                  <div className="tv2-memory-immersive wb-sea-inner">
                    <TwinSessionProvider value={{ client: seaClient, subject: null, getToken }}>
                      <MemoryWorkspace twinId={twinId} onOpenOverview={() => setSubView("persona")} />
                    </TwinSessionProvider>
                  </div>
                </div>
              ) : (
                <div style={{ padding: 36, color: "#cbd5e1", textAlign: "center" }}>
                  {tr("正在初始化你的 15D 识海…", "Initializing your 15D Memory Sea…")}
                </div>
              )}
            </div>
          )}

          {tab === "activity" && (
            <div className="muse-activity-list">
              <div className="muse-section-label">{tr("今天", "Today")}</div>
              <div className="muse-activity-row">
                <div className="muse-activity-dot">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="9" cy="9" r="3" />
                    <circle cx="15" cy="9" r="3" />
                    <circle cx="9" cy="15" r="3" />
                    <circle cx="15" cy="15" r="3" />
                  </svg>
                </div>
                <div>
                  <strong>{tr("同步 15D 识海记忆", "Synced 15D Memory Sea")}</strong>
                  <p>
                    {tr(
                      `当前已沉淀 ${memoryCount} 条个人记忆，相似度 ${similarity.similarity_pct}%`,
                      `${memoryCount} personal memories indexed · ${similarity.similarity_pct}% similarity`,
                    )}
                  </p>
                </div>
              </div>
              <div className="muse-activity-row">
                <div className="muse-activity-dot">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
                  </svg>
                </div>
                <div>
                  <strong>{tr("分身身份在线", "Twin identity active")}</strong>
                  <p>{tr(`当前称呼：${displayName}`, `Current name: ${displayName}`)}</p>
                </div>
              </div>
            </div>
          )}

          {tab === "permissions" && (
            <div className="muse-perm-list">
              <div className="muse-section-label">{tr("已关联的应用（可选）", "Connected apps (optional)")}</div>
              {OAUTH_ITEMS.map((item) => {
                const connected = connectedMap.get(item.scope) || false;
                return (
                  <div key={item.scope} className="muse-perm-row">
                    <div>
                      <strong>{item.label}</strong>
                      <p>{tr(item.descZh, item.descEn)}</p>
                    </div>
                    <button
                      type="button"
                      className={`wb-btn-sm ${connected ? "" : "is-primary"}`}
                      disabled={connectingScope === item.scope}
                      onClick={() => void handleOAuth(item.scope)}
                    >
                      {connectingScope === item.scope
                        ? tr("连接中…", "Connecting…")
                        : connected
                          ? tr("已连接 ✓", "Connected ✓")
                          : tr("连接", "Connect")}
                    </button>
                  </div>
                );
              })}

              {oauthGrants.length > 0 && (
                <>
                  <div className="muse-section-label" style={{ marginTop: 16 }}>
                    {tr("已授权外部平台", "Authorized external apps")}
                  </div>
                  {oauthGrants.map((g) => (
                    <div key={g.grant_id} className="muse-perm-row">
                      <div>
                        <strong>{g.client_name}</strong>
                        <p>{g.scopes.join(" · ")}</p>
                      </div>
                      <button type="button" className="wb-btn-sm" onClick={() => void onRevokeGrant(g.grant_id)}>
                        {tr("撤销", "Revoke")}
                      </button>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {tab === "browser" && (
            <div className="muse-browser-tab">
              <div className="muse-browser-preview">
                <div className="muse-browser-window">
                  <div className="muse-browser-dots">
                    <span /><span /><span />
                  </div>
                  <img src="/twin-mascot.webp" alt={displayName} />
                  <div className="muse-browser-bar-mock" />
                </div>
                <button
                  type="button"
                  className="muse-browser-open-btn"
                  onClick={() => {
                    onClose();
                    onOpenBrowser?.();
                  }}
                >
                  <span>{tr("打开浏览器", "Open Browser")}</span>
                  <span>↗</span>
                </button>
              </div>
              <p className="muse-browser-hint">
                {tr(
                  "分身拥有独立云端浏览器，可帮你查公开信息或辅助外联（仅在需要时启动）。",
                  "Your Twin has an isolated cloud browser for public research and assisted outreach.",
                )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
