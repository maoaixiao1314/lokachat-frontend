import React, { useEffect, useMemo, useState } from "react";
import { tr } from "../i18n";
import { twinClient } from "../api/twin";
import { TwinSessionProvider } from "../twin/TwinSession";
import MemoryWorkspace from "../twin/MemoryWorkspace";
import "../twin/twin-v2.css";
import type {
  OpenOAuthGrant,
  WorldReport,
  ScoutSourcesResponse,
  TwinV2Profile,
  TwinV2Similarity,
} from "./scoutApi";

const OAUTH_ITEMS: { scope: string; label: string; bonus: string; descZh: string; descEn: string }[] = [
  { scope: "mail", label: "Gmail", bonus: "+10%", descZh: "识别往来联系人与 1 跳熟人引荐路径", descEn: "Detect real contacts and 1-hop warm intro paths" },
  { scope: "git", label: "GitHub", bonus: "+8%", descZh: "同步仓库、技术栈与真实开发记录", descEn: "Sync repos, technical depth & shipped work" },
  { scope: "notion", label: "Notion", bonus: "+7%", descZh: "读取项目文档、交易备忘与判断准则", descEn: "Read project docs, memos & decision rules" },
  { scope: "slack", label: "Slack", bonus: "+6%", descZh: "同步团队讨论上下文与推进进度", descEn: "Sync team discussion context & active priorities" },
  { scope: "gdrive", label: "Google Drive", bonus: "+6%", descZh: "索引 BP、方案文档与调研材料", descEn: "Index decks, specs & research docs" },
  { scope: "calendar", label: "Calendar", bonus: "+5%", descZh: "记录会面对象、频次与跟进节奏", descEn: "Track meeting counterparts & follow-up cadence" },
];

const PUBLIC_LINK_ITEMS: { key: string; titleZh: string; titleEn: string; bonus: string; placeholder: string; descZh: string; descEn: string }[] = [
  { key: "linkedin", titleZh: "LinkedIn / 公开简介", titleEn: "LinkedIn / Public Profile", bonus: "+8%", placeholder: "https://linkedin.com/in/your-profile", descZh: "收集工作经历、岗位职责和经核实的业绩记录。", descEn: "Capture work history, roles & verified track record." },
  { key: "x", titleZh: "X / 公开写作", titleEn: "X / Public Writing", bonus: "+7%", placeholder: "https://x.com/yourhandle", descZh: "了解你的写作风格、关注议题和思考方式。", descEn: "Learn your writing style, thesis & topics." },
  { key: "github", titleZh: "GitHub / 公开主页", titleEn: "GitHub / Public Work", bonus: "+6%", placeholder: "https://github.com/yourname", descZh: "索引公开项目、技术深度与一手产出。", descEn: "Index public repos, technical depth & first-hand builds." },
  { key: "notes", titleZh: "个人笔记或项目主页", titleEn: "Personal Notes / Site", bonus: "+6%", placeholder: "https://your-site-or-doc.com", descZh: "导入工作假设、交易标准和判断准则。", descEn: "Import working thesis, criteria & judgment rules." },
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

export default function TwinGrowthModal({
  open,
  onClose,
  twinId,
  profile,
  similarity,
  sources,
  reports,
  oauthGrants,
  getToken,
  onSaveProfile,
  onConnectOAuth,
  onRevokeGrant,
  onReplayOnboarding,
}: {
  open: boolean;
  onClose: () => void;
  twinId: string;
  profile: TwinV2Profile;
  similarity: TwinV2Similarity;
  sources: ScoutSourcesResponse | null;
  reports: WorldReport[];
  oauthGrants: OpenOAuthGrant[];
  getToken?: () => Promise<string | null>;
  onSaveProfile: (patch: Partial<TwinV2Profile>) => Promise<void>;
  onConnectOAuth: (scope: string) => Promise<void>;
  onRevokeGrant: (grantId: string) => Promise<void>;
  onReplayOnboarding: () => void;
}) {
  // Future 3rd tab slot: "network" (关系网) reserved here for next phase
  const [tab, setTab] = useState<"growth" | "sea">("growth");
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [connectingScope, setConnectingScope] = useState("");
  const [name, setName] = useState(profile.twin_name || "");
  const [role, setRole] = useState(profile.role || "Founder");
  const [bias, setBias] = useState(profile.bias || "evidence");
  const [tone, setTone] = useState(profile.tone || "Brief");
  const [goal, setGoal] = useState(profile.goal || "");
  const [exclusions, setExclusions] = useState(profile.exclusions || "");
  const [links, setLinks] = useState<Record<string, string>>(profile.manual_links || {});

  const seaClient = useMemo(
    () => twinClient({ getToken: getToken || (async () => null) }),
    [getToken],
  );

  // Keep form fields synced whenever profile hydrates or modal opens
  useEffect(() => {
    if (!open) return;
    setName(profile.twin_name || "");
    setRole(profile.role || "Founder");
    setBias(profile.bias || "evidence");
    setTone(profile.tone || "Brief");
    setGoal(profile.goal || "");
    setExclusions(profile.exclusions || "");
    setLinks(profile.manual_links || {});
  }, [open, profile]);

  if (!open) return null;

  const connectedSet = new Set((sources?.connected || []).map((c) => c.scope));

  const saveEdit = async () => {
    setSaving(true);
    try {
      const nextName = name.trim();
      await onSaveProfile({
        // Left blank, the stored name stays as it is.
        ...(nextName ? { twin_name: nextName } : {}),
        role,
        bias,
        tone,
        goal: goal.trim(),
        exclusions: exclusions.trim(),
      });
      setEditOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const saveLink = async (key: string) => {
    const raw = (links[key] || "").trim();
    if (raw && !/^https?:\/\//i.test(raw)) {
      const fixed = `https://${raw}`;
      const next = { ...links, [key]: fixed };
      setLinks(next);
      setSaving(true);
      try {
        await onSaveProfile({ manual_links: next });
      } finally {
        setSaving(false);
      }
      return;
    }
    setSaving(true);
    try {
      await onSaveProfile({ manual_links: { ...links } });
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

  return (
    <div className="wb-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className={`wb-modal ${tab === "sea" ? "is-sea" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="wb-modal-head">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span className="wb-dot" />
            <strong style={{ fontSize: 14.5 }}>
              {profile.twin_name || tr("我的分身", "My Twin")} · {tr("1:1 分身成长", "1:1 Twin Growth")}
            </strong>
          </div>

          <div className="wb-modal-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "growth"}
              className={`wb-modal-tab ${tab === "growth" ? "is-active" : ""}`}
              onClick={() => setTab("growth")}
            >
              {tr("成长与授权", "Growth & Sources")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "sea"}
              className={`wb-modal-tab ${tab === "sea" ? "is-active" : ""}`}
              onClick={() => setTab("sea")}
            >
              {tr("15D 识海", "15D Memory Sea")}
            </button>
          </div>

          <button type="button" className="wb-btn-sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="wb-modal-body">
          {tab === "growth" ? (
            <>
              <div className="wb-growth-hero">
                <img src="/twin-mascot.webp" alt="Twin mascot" className="wb-growth-avatar" />
                <div style={{ flex: 1, minWidth: 240 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <strong style={{ fontSize: 20 }}>{profile.twin_name || tr("我的分身", "My Twin")}</strong>
                    <span className="wb-agent-tag">
                      {profile.role || "Founder"} · {profile.bias || "evidence"}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                    <span className="wb-growth-pct">{similarity.similarity_pct}%</span>
                    <span style={{ fontSize: 13.5, fontWeight: 600, color: "#2d4356" }}>
                      {tr("与你 1:1 相似", "1:1 match with you")}
                    </span>
                  </div>
                  <div className="wb-sim-track">
                    <div className="wb-sim-fill" style={{ width: `${similarity.similarity_pct}%` }} />
                  </div>
                  <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "#556a7e", lineHeight: 1.5 }}>
                    {tr(
                      "每一次授权数据源、补充公开链接与找人校准，都会提升分身的 1:1 相似度，并直接增强每个嵌套 Agent 的准确度。",
                      "Every authorized source, public link, and calibration step raises your Twin’s 1:1 similarity and improves every nested Agent.",
                    )}
                  </p>
                  <div style={{ fontSize: 12, color: "#4c6278", marginBottom: 12 }}>
                    <strong>{similarity.connected_count}</strong> {tr("个来源已链接", "sources linked")} ·{" "}
                    <strong>
                      {similarity.training_steps_done}/{similarity.training_steps_total}
                    </strong>{" "}
                    {tr("训练步骤", "training steps")} ·{" "}
                    <strong>{similarity.traces_monitored}</strong> {tr("条识海痕迹", "traces monitored")}
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="wb-btn-sm is-primary"
                      onClick={() => setEditOpen((v) => !v)}
                    >
                      {editOpen
                        ? tr("收起个人资料编辑", "Hide profile editor")
                        : tr("编辑分身资料", "Edit Twin profile")}
                    </button>
                    <button
                      type="button"
                      className="wb-btn-sm"
                      onClick={() => {
                        onClose();
                        onReplayOnboarding();
                      }}
                    >
                      ↺ {tr("重播 3 步设置", "Replay 3-step setup")}
                    </button>
                  </div>
                </div>
              </div>

              {editOpen && (
                <div className="wb-card" style={{ marginTop: 14 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "#52677b", marginBottom: 8 }}>
                    {tr("分身名称与你的角色", "Twin name & your role")}
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
                    <input
                      className="wb-input"
                      style={{ maxWidth: 180 }}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={tr("分身名字", "Twin name")}
                    />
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

                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "#52677b", marginBottom: 8 }}>
                    {tr("判断偏好与语气", "Judgment bias & tone")}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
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
                    <span style={{ width: 10 }} />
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

                  <div style={{ display: "grid", gap: 10 }}>
                    <input
                      className="wb-input"
                      value={goal}
                      onChange={(e) => setGoal(e.target.value)}
                      placeholder={tr("你当前最核心的目标或找人方向…", "Your current core goal or thesis…")}
                    />
                    <input
                      className="wb-input"
                      value={exclusions}
                      onChange={(e) => setExclusions(e.target.value)}
                      placeholder={tr("硬排除项（不要什么，逗号分隔，如：中介, 外包）", "Hard exclusions (comma-separated, e.g. broker, agency)")}
                    />
                    <div>
                      <button type="button" className="wb-btn-sm is-primary" disabled={saving} onClick={saveEdit}>
                        {saving ? tr("保存中…", "Saving…") : tr("保存配置", "Save profile")}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div style={{ marginTop: 18 }}>
                <div className="wb-card-head" style={{ marginBottom: 6 }}>
                  <span className="wb-card-title">{tr("一键授权数据源（真实同步）", "One-click OAuth sources")}</span>
                  <span style={{ fontSize: 12, color: "#60758a" }}>
                    {tr("每个数据源直接提升 1:1 相似度并写入 15D 识海", "Each connected source boosts 1:1 similarity & 15D memory")}
                  </span>
                </div>
                <div className="wb-sources-grid">
                  {OAUTH_ITEMS.map((item) => {
                    const isConnected = connectedSet.has(item.scope);
                    return (
                      <div key={item.scope} className="wb-source-card">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong style={{ fontSize: 13.5 }}>{item.label}</strong>
                          <span className="wb-sim-chip">{isConnected ? tr("已连接 ✓", "Connected ✓") : item.bonus}</span>
                        </div>
                        <p style={{ margin: 0, fontSize: 12, color: "#556a7e" }}>{tr(item.descZh, item.descEn)}</p>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          {isConnected ? (
                            <>
                              <span style={{ fontSize: 12, color: "#166a47", fontWeight: 600 }}>
                                ● {tr("已持久授权 · 自动同步中", "Authorized · Auto-syncing")}
                              </span>
                              <button
                                type="button"
                                style={{
                                  background: "none",
                                  border: "none",
                                  color: "#6c7f93",
                                  fontSize: 11.5,
                                  cursor: "pointer",
                                  textDecoration: "underline",
                                  padding: 0,
                                }}
                                disabled={connectingScope === item.scope}
                                onClick={() => void handleOAuth(item.scope)}
                              >
                                {connectingScope === item.scope ? tr("跳转中…", "Connecting…") : tr("更新授权", "Refresh")}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="wb-btn-sm is-primary"
                              disabled={connectingScope === item.scope}
                              onClick={() => void handleOAuth(item.scope)}
                            >
                              {connectingScope === item.scope ? tr("跳转中…", "Connecting…") : tr("一键授权", "Connect")}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div style={{ marginTop: 18 }}>
                <div className="wb-card-head" style={{ marginBottom: 6 }}>
                  <span className="wb-card-title">{tr("关联公开链接", "Public profile links")}</span>
                  <span style={{ fontSize: 12, color: "#60758a" }}>
                    {tr("补充公开主页以加速冷启动", "Add public links to speed up cold-start")}
                  </span>
                </div>
                <div className="wb-sources-grid">
                  {PUBLIC_LINK_ITEMS.map((item) => (
                    <div key={item.key} className="wb-source-card">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: 13.5 }}>{tr(item.titleZh, item.titleEn)}</strong>
                        <span className="wb-sim-chip">{item.bonus}</span>
                      </div>
                      <p style={{ margin: 0, fontSize: 12, color: "#556a7e" }}>{tr(item.descZh, item.descEn)}</p>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input
                          className="wb-input"
                          style={{ padding: "7px 10px", fontSize: 12.5 }}
                          value={links[item.key] || ""}
                          onChange={(e) => setLinks((prev) => ({ ...prev, [item.key]: e.target.value }))}
                          placeholder={item.placeholder}
                        />
                        {links[item.key]?.trim() && /^https?:\/\//i.test(links[item.key].trim()) && (
                          <a
                            href={links[item.key].trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="wb-btn-sm"
                            style={{ textDecoration: "none" }}
                            title={tr("打开链接", "Open link")}
                          >
                            ↗
                          </a>
                        )}
                        <button
                          type="button"
                          className="wb-btn-sm is-primary"
                          disabled={saving}
                          onClick={() => void saveLink(item.key)}
                        >
                          {tr("保存并同步", "Save & Sync")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {reports.length > 0 && (
                <section className="wb-card" style={{ marginTop: 18 }}>
                  <h3 className="wb-card-title">Recent LokaWorld reports</h3>
                  {reports.map(report => (
                    <details key={report.record_id} style={{ marginTop: 10, overflowWrap: "anywhere" }}>
                      <summary>{new Date(report.created_at).toLocaleString()}</summary>
                      <p style={{ whiteSpace: "pre-wrap" }}>{report.text}</p>
                    </details>
                  ))}
                </section>
              )}

              {oauthGrants.length > 0 && (
                <div className="wb-card" style={{ marginTop: 18 }}>
                  <div className="wb-card-head" style={{ marginBottom: 8 }}>
                    <span className="wb-card-title">{tr("已授权外部应用", "Authorized external apps")}</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {oauthGrants.map((g) => (
                      <div
                        key={g.grant_id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "8px 12px",
                          background: "#f8fafc",
                          borderRadius: 10,
                          border: "1px solid #e6ecf3",
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: 13 }}>{g.client_name}</strong>
                          <div style={{ fontSize: 11.5, color: "#5c7084" }}>{g.scopes.join(" · ")}</div>
                        </div>
                        <button type="button" className="wb-btn-sm" onClick={() => void onRevokeGrant(g.grant_id)}>
                          {tr("撤销授权", "Revoke")}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="wb-sea-host">
              {twinId ? (
                <div className="tv2-root wb-sea-root">
                  <div className="tv2-memory-immersive wb-sea-inner">
                    <TwinSessionProvider value={{ client: seaClient, subject: null, getToken }}>
                      <MemoryWorkspace twinId={twinId} onOpenOverview={() => setTab("growth")} />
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
        </div>
      </div>
    </div>
  );
}
