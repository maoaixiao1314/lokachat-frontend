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

  const [showSlotPicker, setShowSlotPicker] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [optOutFuture, setOptOutFuture] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ccIntro, setCcIntro] = useState<MutualCcIntro | null>(null);
  const [declined, setDeclined] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2400);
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

  const selectedSlot = brief?.proposedSlots.find((s) => s.id === selectedSlotId) || brief?.proposedSlots[0];

  return (
    <div className="lc4-root" data-theme={theme}>
      <div className="lc4-shell">
        <header className="lc4-topbar">
          <div className="lc4-status-cluster">
            <span className={`lc4-breath-dot ${loading ? 'is-pulsing' : 'is-hidden'}`} aria-hidden="true" />
            <span className="lc4-status-text">
              {loading
                ? '正在核验受邀简报…'
                : ccIntro
                  ? '双方已确认，正式引荐已发出'
                  : declined
                    ? '已礼貌婉拒此邀约'
                    : '免登录直连简报 · 受邀方永久免费'}
            </span>
          </div>
          <div className="lc4-topbar-actions">
            {embeddedPreview && onExitPreview && (
              <button type="button" className="lc4-text-link" onClick={onExitPreview}>
                返回发起方视角
              </button>
            )}
            <button
              type="button"
              className="lc4-text-link"
              onClick={onToggleTheme}
              aria-label="切换日夜主题"
            >
              {theme === 'light' ? '夜间' : '日间'}
            </button>
          </div>
        </header>

        <main className="lc4-stage is-top-aligned">
          {loading || !brief ? (
            <section className="lc4-section-card lc4-enter">
              <p className="lc4-card-sub">正在载入会前简报，无需注册或下载任何应用…</p>
            </section>
          ) : declined ? (
            <section className="lc4-section-card lc4-enter">
              <span className="lc4-category-tag">邀约已关闭</span>
              <h1 className="lc4-card-title">已礼貌收口，不会再向你发出此条邀约</h1>
              <p className="lc4-card-sub">
                {optOutFuture
                  ? '你已开启全局勿扰，后续不会再收到任何来自 LokaChat 的引荐消息。'
                  : '本次婉拒不会向对方透露额外个人联系方式，感谢你抽出几秒确认。'}
              </p>
              {embeddedPreview && onExitPreview && (
                <button type="button" className="lc4-btn-quiet is-full" onClick={onExitPreview}>
                  返回发起方单画布
                </button>
              )}
            </section>
          ) : ccIntro ? (
            <section className="lc4-section-card lc4-enter">
              <span className="lc4-category-tag">双向已确认 · 中立正式引荐</span>
              <h1 className="lc4-card-title">
                已锁定 <span className="lc4-tabular">{ccIntro.slot.label}</span>（20 分钟）
              </h1>
              <p className="lc4-card-sub">{ccIntro.neutralOpening}</p>

              <div className="lc4-cc-envelope">
                <div className="lc4-cc-subject">{ccIntro.subject}</div>
                <div className="lc4-cc-meta">
                  <span>发起方：{ccIntro.senderLine}</span>
                  <span>受邀方：{ccIntro.peerLine}</span>
                  <span className="lc4-tabular">
                    约定时间：{ccIntro.slot.label} · 原生电话 / Zoom / 线下直连（无会中打扰）
                  </span>
                </div>
                <div className="lc4-blockers" style={{ paddingTop: 12 }}>
                  <p className="lc4-blockers-title">双方共见的会前对齐清单</p>
                  <ul className="lc4-checklist">
                    {ccIntro.alignmentChecklist.map((item, idx) => (
                      <li key={idx}>
                        <span className="lc4-checklist-num">{idx + 1}.</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="lc4-decision-row">
                <button
                  type="button"
                  className="lc4-btn-sovereign"
                  onClick={() => {
                    downloadMeetingIcs(ccIntro);
                    showToast('已下载原生日历 .ics 文件');
                  }}
                >
                  加入原生日历 (.ics)
                </button>
                {embeddedPreview && onExitPreview && (
                  <button type="button" className="lc4-btn-quiet" onClick={onExitPreview}>
                    回发起方收口
                  </button>
                )}
              </div>
            </section>
          ) : (
            <article className="lc4-moment-card lc4-enter">
              <div className="lc4-moment-meta">
                <span className="lc4-category-tag">{brief.categoryLabel}</span>
                <span className="lc4-category-tag lc4-tabular">20 分钟直谈邀约</span>
              </div>

              <div className="lc4-identity-row">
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

              <div className="lc4-fact-list">
                <div className="lc4-fact-item">
                  <span className="lc4-fact-key">路径</span>
                  <span className="lc4-fact-val">{brief.pathTrace}</span>
                </div>
                <div className="lc4-fact-item">
                  <span className="lc4-fact-key">交集</span>
                  <span className="lc4-fact-val">{brief.commercialOverlap}</span>
                </div>
              </div>

              <div className="lc4-blockers">
                <p className="lc4-blockers-title">会前卡点（决定是否见面前，先摊在桌面上的事）</p>
                <ul className="lc4-blockers-ul">
                  {brief.preMeetingBlockers.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              {/* Embedded <=3-turn Q&A with Fail-Closed Redline */}
              <div className="lc4-guest-qa">
                <div className="lc4-guest-qa-head">
                  <span>向对方分身先问清楚（最多 3 轮，触底价自动停住转真人）</span>
                  <span className="lc4-tabular">
                    {circuitBroken ? '已交棒真人' : `剩余 ${remainingTurns}/3 轮`}
                  </span>
                </div>

                {qaMessages.length === 0 && (
                  <div className="lc4-intent-refines">
                    {brief.suggestedQuestions.map((sq, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="lc4-refine-phrase"
                        onClick={() => void handleAsk(sq)}
                      >
                        {sq}
                      </button>
                    ))}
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
                        {m.boundaryTag && <span className="lc4-redline-pill">{m.boundaryTag}</span>}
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
                      placeholder="问一句核心业务事实，或试探底价验证边界停住…"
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

              {showSlotPicker && (
                <div className="lc4-slot-panel lc4-enter">
                  <p className="lc4-slot-title">选一个 20 分钟时段，确认后双方同步收到正式引荐与日历邀请</p>
                  <div className="lc4-slot-grid">
                    {brief.proposedSlots.map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        className={`lc4-slot-chip ${selectedSlot?.id === slot.id ? 'is-selected' : ''}`}
                        onClick={() => setSelectedSlotId(slot.id)}
                      >
                        {slot.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="lc4-decision-row">
                {!showSlotPicker ? (
                  <button
                    type="button"
                    className="lc4-btn-sovereign"
                    onClick={() => setShowSlotPicker(true)}
                  >
                    要 · 锁时段（{selectedSlot?.label || '20 分钟'}）
                  </button>
                ) : (
                  <button
                    type="button"
                    className="lc4-btn-sovereign"
                    disabled={submitting}
                    onClick={() => void handleConfirmWant()}
                  >
                    {submitting ? '正在确认双向解锁…' : `确认锁定 ${selectedSlot?.label || ''}`}
                  </button>
                )}
                <button
                  type="button"
                  className="lc4-btn-quiet"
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
                <span>婉拒时同时开启全局勿扰（后续不再接收任何商业引荐）</span>
              </label>
            </article>
          )}
        </main>
      </div>

      {toast && (
        <div className="lc4-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
};
