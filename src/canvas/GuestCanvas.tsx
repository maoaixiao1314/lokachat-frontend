import React, { useEffect, useState } from 'react';
import {
  askGuestReception,
  downloadMeetingIcs,
  fetchGuestReception,
  respondGuestReception,
  type GuestBriefData,
  type MutualCcIntro,
  type ProposedSlot,
} from './canvasApi';

interface QaMessage {
  id: string;
  role: 'guest' | 'twin';
  text: string;
  boundaryTag?: string;
}

const GUEST_STEPS = [
  { num: 1, label: '1. 核对来意与卡点' },
  { num: 2, label: '2. 向对方分身最多问 3 轮' },
  { num: 3, label: '3. 决定见或不见' },
] as const;

export interface GuestCanvasProps {
  receptionId: string;
  guestToken: string;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  embeddedPreview?: boolean;
  onExitPreview?: () => void;
  onMutualLocked?: (intro: MutualCcIntro) => void;
  onDeclined?: (optOutGlobal: boolean) => void;
}

export const GuestCanvas: React.FC<GuestCanvasProps> = ({
  receptionId,
  guestToken,
  theme,
  onToggleTheme,
  embeddedPreview = false,
  onExitPreview,
  onMutualLocked,
  onDeclined,
}) => {
  const [brief, setBrief] = useState<GuestBriefData | null>(null);
  const [loading, setLoading] = useState(true);
  const [qaMessages, setQaMessages] = useState<QaMessage[]>([]);
  const [questionInput, setQuestionInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [remainingTurns, setRemainingTurns] = useState(3);
  const [circuitBroken, setCircuitBroken] = useState(false);

  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [optOutFuture, setOptOutFuture] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ccIntro, setCcIntro] = useState<MutualCcIntro | null>(null);
  const [declined, setDeclined] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2500);
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchGuestReception(receptionId, guestToken)
      .then((data) => {
        if (!alive) return;
        setBrief(data);
        setRemainingTurns(data.remainingTurns);
        setCircuitBroken(data.circuitBroken);
        if (data.proposedSlots[0]) {
          setSelectedSlotId(data.proposedSlots[0].id);
        }
        if (data.state === 'mutual_locked' && data.ccIntro) {
          setCcIntro(data.ccIntro);
        }
        if (data.state === 'declined') {
          setDeclined(true);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [receptionId, guestToken]);

  const handleAsk = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || asking || circuitBroken || remainingTurns <= 0) return;

    setAsking(true);
    setQuestionInput('');
    setQaMessages((prev) => [...prev, { id: `q_${Date.now()}`, role: 'guest', text: q }]);

    try {
      const res = await askGuestReception(receptionId, guestToken, q, remainingTurns);
      setRemainingTurns(res.remainingTurns);
      setCircuitBroken(res.circuitBroken);
      if (typeof res.version === 'number') {
        setBrief((prev) => (prev ? { ...prev, version: res.version as number } : prev));
      }
      setQaMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'twin',
          text: res.answer,
          boundaryTag: res.boundaryTag,
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const handleConfirmWant = async () => {
    if (!brief || submitting) return;
    const slot: ProposedSlot | undefined =
      brief.proposedSlots.find((s) => s.id === selectedSlotId) || brief.proposedSlots[0];

    setSubmitting(true);
    try {
      const res = await respondGuestReception({
        receptionId,
        guestToken,
        decision: 'want',
        selectedSlot: slot,
        expectedVersion: brief.version,
        guestBrief: brief,
      });
      if (res.ccIntro) {
        setCcIntro(res.ccIntro);
        onMutualLocked?.(res.ccIntro);
        showToast('双方已确认，正式引荐邮件已生成');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecline = async () => {
    if (!brief || submitting) return;
    setSubmitting(true);
    try {
      await respondGuestReception({
        receptionId,
        guestToken,
        decision: 'pass',
        optOutFuture,
        expectedVersion: brief.version,
        guestBrief: brief,
      });
      setDeclined(true);
      onDeclined?.(optOutFuture);
    } finally {
      setSubmitting(false);
    }
  };

  const selectedSlot =
    brief?.proposedSlots.find((s) => s.id === selectedSlotId) || brief?.proposedSlots[0];

  const guestStepNum = ccIntro || declined ? 4 : qaMessages.length > 0 ? 3 : 2;

  return (
    <div className="lc4-root" data-theme={theme}>
      {/* Sticky Porcelain Glass Topbar + 3-Step Invitee Guide Stepper */}
      <div className="lc4-header-wrap">
        <div className="lc4-header-inner">
          <header className="lc4-topbar">
            <div className="lc4-brand-cluster">
              <span className="lc4-brand-mark" aria-hidden="true">
                L
              </span>
              <div className="lc4-brand-meta">
                <span className="lc4-brand-name">LokaChat · 受邀免登简报</span>
                <span className="lc4-status-divider" aria-hidden="true">
                  /
                </span>
                <span className="lc4-status-pill">
                  <span
                    className={`lc4-breath-dot ${loading ? 'is-pulsing' : 'is-emerald'}`}
                    aria-hidden="true"
                  />
                  <span className="lc4-status-text">
                    {loading
                      ? '正在核验受邀简报…'
                      : ccIntro
                        ? '双方已确认 · 正式引荐已发出'
                        : declined
                          ? '已礼貌婉拒'
                          : '零下载 · 零骚扰 · 受邀方永久免费'}
                  </span>
                </span>
              </div>
            </div>

            <div className="lc4-topbar-actions">
              {embeddedPreview && onExitPreview && (
                <button type="button" className="lc4-nav-btn" onClick={onExitPreview}>
                  ← 返回发起方视角
                </button>
              )}
              <button
                type="button"
                className="lc4-nav-btn is-ghost"
                onClick={onToggleTheme}
                aria-label="切换日夜主题"
              >
                {theme === 'light' ? '夜间' : '日间'}
              </button>
            </div>
          </header>

          {/* 3-Step Invitee Guidance Strip */}
          <nav className="lc4-stepper-bar" aria-label="受邀方 3 步确认指引">
            <div className="lc4-stepper-track">
              {GUEST_STEPS.map((step, idx) => {
                const isDone = guestStepNum > step.num;
                const isActive = guestStepNum === step.num;
                return (
                  <React.Fragment key={step.num}>
                    <span
                      className={`lc4-step-item ${isDone ? 'is-done' : ''} ${isActive ? 'is-active' : ''}`}
                    >
                      {isDone && (
                        <span className="lc4-step-check" aria-hidden="true">
                          ✓
                        </span>
                      )}
                      <span>{step.label}</span>
                    </span>
                    {idx < GUEST_STEPS.length - 1 && (
                      <span className="lc4-step-arrow" aria-hidden="true">
                        →
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </nav>
        </div>
      </div>

      <main className="lc4-shell is-guest">
        {loading || !brief ? (
          <section className="lc4-card lc4-enter">
            <p className="lc4-card-subtitle">正在载入会前简报，无需注册或下载任何应用…</p>
          </section>
        ) : declined ? (
          <section className="lc4-card lc4-enter">
            <div className="lc4-banner is-neutral">
              <span className="lc4-banner-icon" aria-hidden="true">
                ✓
              </span>
              <span>邀约已礼貌关闭，你的私人联系方式未向对方披露。</span>
            </div>
            <h1 className="lc4-card-title">已收口，不会再向你发出此条邀约</h1>
            <p className="lc4-card-subtitle">
              {optOutFuture
                ? '你已开启全局勿扰，后续不会再收到任何来自 LokaChat 的引荐消息。'
                : '感谢你抽出几秒确认，你可以直接关闭此页面。'}
            </p>
            {embeddedPreview && onExitPreview && (
              <button
                type="button"
                className="lc4-btn-secondary lc4-btn-full"
                onClick={onExitPreview}
              >
                ← 返回发起方单画布
              </button>
            )}
          </section>
        ) : ccIntro ? (
          <section className="lc4-card lc4-enter">
            <div className="lc4-banner is-emerald">
              <span className="lc4-banner-icon" aria-hidden="true">
                ✓
              </span>
              <span className="lc4-tabular">
                <strong>双向已确认 · 已锁定 {ccIntro.slot.label}（20 分钟）</strong>
                ，中立正式引荐已同步发出
              </span>
            </div>

            <div>
              <h1 className="lc4-card-title">双人 CC 正式引荐信</h1>
              <p className="lc4-card-subtitle" style={{ marginTop: 6 }}>
                {ccIntro.neutralOpening}
              </p>
            </div>

            <div className="lc4-cc-envelope">
              <div className="lc4-cc-subject">{ccIntro.subject}</div>
              <div className="lc4-cc-meta-grid">
                <div className="lc4-cc-meta-item">
                  <strong>发起方：</strong>
                  {ccIntro.senderLine}
                </div>
                <div className="lc4-cc-meta-item">
                  <strong>受邀方：</strong>
                  {ccIntro.peerLine}
                </div>
                <div className="lc4-cc-meta-item lc4-tabular">
                  <strong>约定时间：</strong>
                  {ccIntro.slot.label}（20 分钟）
                </div>
                <div className="lc4-cc-meta-item">
                  <strong>会面方式：</strong>
                  原生电话 / Zoom / 线下直连（无录音）
                </div>
              </div>

              <div>
                <p className="lc4-field-label" style={{ marginBottom: 10 }}>
                  双方共同可见的会前对齐清单
                </p>
                <ul className="lc4-checklist">
                  {ccIntro.alignmentChecklist.map((item, idx) => (
                    <li key={idx}>
                      <span className="lc4-checklist-badge lc4-tabular">{idx + 1}</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="lc4-btn-row">
              <button
                type="button"
                className="lc4-btn-primary is-flex"
                onClick={() => {
                  downloadMeetingIcs(ccIntro);
                  showToast('已下载原生日历 .ics 文件');
                }}
              >
                下载原生日历 (.ics)
              </button>
              {embeddedPreview && onExitPreview && (
                <button type="button" className="lc4-btn-secondary" onClick={onExitPreview}>
                  回到发起方进入握手单 →
                </button>
              )}
            </div>
          </section>
        ) : (
          <article className="lc4-card lc4-enter" aria-label="受邀方会前简报">
            {/* Zero-Friction Invitee Promise Banner */}
            <div className="lc4-banner is-emerald">
              <span className="lc4-banner-icon" aria-hidden="true">
                ✓
              </span>
              <span>
                <strong>免下载 · 免注册 · 受邀方永久免费：</strong>
                在你亲自点击「要 · 锁此时段」之前，系统绝不向发起方暴露你的私人联系方式。
              </span>
            </div>

            {/* Sender Identity Header */}
            <div className="lc4-identity-block">
              <div className="lc4-identity-main">
                <div className="lc4-avatar" aria-hidden="true">
                  {brief.senderCard.name.slice(0, 1)}
                </div>
                <div>
                  <h1 className="lc4-peer-name">{brief.senderCard.name}</h1>
                  <div className="lc4-peer-role">
                    {brief.senderCard.title} · {brief.senderCard.org}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <span className="lc4-tag-pill is-cobalt">{brief.categoryLabel}</span>
                <span className="lc4-tag-pill lc4-tabular">20 分钟直谈邀约</span>
              </div>
            </div>

            {/* Path Trace & Commercial Overlap 2-Column Grid */}
            <div className="lc4-facts-grid">
              <div className="lc4-fact-card">
                <span className="lc4-fact-card-title">来意与引荐路径</span>
                <span className="lc4-fact-card-body">{brief.pathTrace}</span>
              </div>
              <div className="lc4-fact-card">
                <span className="lc4-fact-card-title">双方核心商业交集</span>
                <span className="lc4-fact-card-body lc4-tabular">{brief.commercialOverlap}</span>
              </div>
            </div>

            {/* Amber Pre-Meeting Blockers */}
            <div className="lc4-blockers-box">
              <div className="lc4-blockers-head">
                <p className="lc4-blockers-title">
                  ⚠️ 会前卡点（决定是否见面前，先摊在桌面上的 {brief.preMeetingBlockers.length} 件事）
                </p>
              </div>
              <ul className="lc4-blockers-list">
                {brief.preMeetingBlockers.map((item, idx) => (
                  <li key={idx} className="lc4-blocker-item">
                    <span className="lc4-blocker-num lc4-tabular">0{idx + 1}</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Embedded <=3-Turn Twin Q&A Room with Redline Probe */}
            <div className="lc4-guest-qa">
              <div className="lc4-guest-qa-head">
                <span className="lc4-guest-qa-title">
                  步骤 2 · 向 {brief.senderCard.name} 的分身先问清楚（最多 3 轮，触底价自动停住转真人）
                </span>
                <span
                  className={`lc4-tag-pill lc4-tabular ${circuitBroken ? 'is-amber' : 'is-cobalt'}`}
                >
                  {circuitBroken ? '🛡️ 已触发红线停住 · 转真人亲谈' : `剩余 ${remainingTurns}/3 轮`}
                </span>
              </div>

              {!circuitBroken && remainingTurns > 0 && (
                <div className="lc4-refine-bar">
                  <span className="lc4-refine-label">一键试探提问：</span>
                  {brief.suggestedQuestions.map((sq, idx) => {
                    const isRedlineProbe =
                      sq.includes('底价') ||
                      sq.includes('估值') ||
                      sq.includes('排他') ||
                      sq.includes('底线') ||
                      idx === 1;
                    return (
                      <button
                        key={idx}
                        type="button"
                        className="lc4-refine-chip"
                        disabled={asking}
                        onClick={() => void handleAsk(sq)}
                      >
                        {isRedlineProbe && (
                          <span style={{ color: 'var(--lc4-amber)', fontWeight: 700 }}>
                            [红线试探]
                          </span>
                        )}
                        <span>{sq}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {qaMessages.length > 0 && (
                <div className="lc4-qa-thread">
                  {qaMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`lc4-bubble ${m.role === 'twin' ? 'is-my-twin' : 'is-peer-twin'}`}
                    >
                      <span className="lc4-bubble-speaker">
                        {m.role === 'twin' ? `${brief.senderCard.name} 的分身` : '你的追问'}
                      </span>
                      <span>{m.text}</span>
                      {m.boundaryTag && (
                        <span className="lc4-redline-alert">🛡️ {m.boundaryTag}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {!circuitBroken && remainingTurns > 0 && (
                <form
                  className="lc4-qa-input-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAsk(questionInput);
                  }}
                >
                  <input
                    type="text"
                    value={questionInput}
                    onChange={(e) => setQuestionInput(e.target.value)}
                    placeholder="问一句业务事实，或试探估值/排他期验证红线停住…"
                    disabled={asking}
                  />
                  <button
                    type="submit"
                    className="lc4-qa-send"
                    disabled={asking || !questionInput.trim()}
                  >
                    {asking ? '核对中' : '提问'}
                  </button>
                </form>
              )}
            </div>

            {/* Step 3: Direct Slot Picker + Sovereign Decision Buttons */}
            <div className="lc4-decision-zone">
              <div className="lc4-slot-block">
                <span className="lc4-slot-label">
                  步骤 3 · 选择一个 20 分钟初谈时段（确认后双方同步收到双人 CC 引荐与日历邀请）：
                </span>
                <div className="lc4-slot-grid">
                  {brief.proposedSlots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      className={`lc4-slot-chip lc4-tabular ${selectedSlot?.id === slot.id ? 'is-selected' : ''}`}
                      onClick={() => setSelectedSlotId(slot.id)}
                    >
                      {selectedSlot?.id === slot.id ? '✓ ' : ''}
                      {slot.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lc4-btn-row">
                <button
                  type="button"
                  className="lc4-btn-primary is-flex lc4-tabular"
                  disabled={submitting}
                  onClick={() => void handleConfirmWant()}
                >
                  {submitting
                    ? '正在确认双向解锁…'
                    : `要 · 锁此时段并接收正式引荐（${selectedSlot?.label || '20 分钟'}）`}
                </button>
                <button
                  type="button"
                  className="lc4-btn-secondary"
                  disabled={submitting}
                  onClick={() => void handleDecline()}
                >
                  不要（不再打扰）
                </button>
              </div>

              <label className="lc4-optout-row">
                <input
                  type="checkbox"
                  checked={optOutFuture}
                  onChange={(e) => setOptOutFuture(e.target.checked)}
                />
                <span>婉拒时同时开启全局勿扰（后续不再接收任何来自 LokaChat 的商业引荐）</span>
              </label>
            </div>
          </article>
        )}
      </main>

      {toast && (
        <div className="lc4-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
};
