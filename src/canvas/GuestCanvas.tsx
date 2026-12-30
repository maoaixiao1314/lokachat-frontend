import React, { useEffect, useState } from 'react';
import {
  askGuestReception,
  fetchGuestReception,
  respondGuestReception,
  type GuestBriefData,
  type MutualCcIntro,
  type ProposedSlot,
} from './canvasApi';

interface GuestCanvasProps {
  receptionId: string;
  guestToken: string;
  onExitPreview?: () => void;
  onMutualLock?: (intro: MutualCcIntro, slot: ProposedSlot) => void;
}

interface QaMessage {
  id: string;
  role: 'guest' | 'twin';
  text: string;
  boundaryTag?: string;
}

const IconShieldSmall: React.FC = () => (
  <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M8 1.8 2.8 4v3.9c0 3.25 2.2 5.6 5.2 6.4 3-.8 5.2-3.15 5.2-6.4V4L8 1.8Z"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />
    <path d="m5.8 8.1 1.5 1.5 3-3.1" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const GuestCanvas: React.FC<GuestCanvasProps> = ({
  receptionId,
  guestToken,
  onExitPreview,
  onMutualLock,
}) => {
  const [brief, setBrief] = useState<GuestBriefData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [qaInput, setQaInput] = useState('');
  const [qaLog, setQaLog] = useState<QaMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [optOutFuture, setOptOutFuture] = useState(false);
  const [ccResult, setCcResult] = useState<MutualCcIntro | null>(null);
  const [declinedDone, setDeclinedDone] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetchGuestReception(receptionId, guestToken)
      .then((data) => {
        if (!alive) return;
        setBrief(data);
        setSelectedSlotId(data.proposedSlots[0]?.id || '');
        if (data.state === 'mutual_locked' && data.ccIntro) {
          setCcResult(data.ccIntro);
        } else if (data.state === 'declined') {
          setDeclinedDone(true);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [receptionId, guestToken]);

  const handleAsk = async (questionOverride?: string) => {
    if (!brief || asking || brief.remainingTurns <= 0) return;
    const question = (questionOverride ?? qaInput).trim();
    if (!question) return;

    setAsking(true);
    setQaInput('');
    setQaLog((prev) => [...prev, { id: `q_${Date.now()}`, role: 'guest', text: question }]);

    const res = await askGuestReception(brief.receptionId, brief.guestToken, question, brief.remainingTurns);
    setQaLog((prev) => [
      ...prev,
      {
        id: `a_${Date.now()}`,
        role: 'twin',
        text: res.answer,
        boundaryTag: res.boundaryTag,
      },
    ]);
    setBrief((prev) =>
      prev
        ? {
            ...prev,
            remainingTurns: res.remainingTurns,
            circuitBroken: res.circuitBroken,
            version: res.version ?? prev.version,
          }
        : prev,
    );
    setAsking(false);
  };

  const handleRespond = async (decision: 'want' | 'pass') => {
    if (!brief || submitting) return;
    setSubmitting(true);
    const chosenSlot =
      brief.proposedSlots.find((s) => s.id === selectedSlotId) || brief.proposedSlots[0];
    const res = await respondGuestReception({
      receptionId: brief.receptionId,
      guestToken: brief.guestToken,
      decision,
      selectedSlot: chosenSlot,
      optOutFuture: decision === 'pass' ? optOutFuture : false,
      expectedVersion: brief.version,
      guestBrief: brief,
    });
    setSubmitting(false);

    if (decision === 'want' && res.ccIntro) {
      setCcResult(res.ccIntro);
      onMutualLock?.(res.ccIntro, chosenSlot);
    } else {
      setDeclinedDone(true);
    }
  };

  const selectedSlot = brief?.proposedSlots.find((s) => s.id === selectedSlotId) || brief?.proposedSlots[0];

  return (
    <div className="lc4-guest-shell">
      <header className="lc4-guest-header">
        <div className="lc4-brand">
          <span className="lc4-brand-mark" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 18 18" fill="none">
              <circle cx="7.2" cy="9" r="4.1" stroke="#FFFFFF" strokeWidth="1.5" />
              <circle cx="10.8" cy="9" r="4.1" stroke="rgba(147,197,253,0.95)" strokeWidth="1.5" />
            </svg>
          </span>
          <span className="lc4-brand-name">LokaChat</span>
        </div>
        <div className="lc4-guest-head-right">
          <span className="lc4-guest-privacy-note">免注册</span>
          {onExitPreview && (
            <button type="button" className="lc4-guest-back-btn" onClick={onExitPreview}>
              返回
            </button>
          )}
        </div>
      </header>

      <main className="lc4-guest-main">
        {loading || !brief ? (
          <div className="lc4-guest-paper lc4-guest-loading">正在打开这份邀请…</div>
        ) : declinedDone ? (
          <section className="lc4-guest-paper lc4-guest-closed">
            <h2>已婉拒本次邀约</h2>
            <p className="lc4-guest-muted">
              未向对方交换姓名或联系方式。
            </p>
            <label className="lc4-guest-optout">
              <input
                type="checkbox"
                checked={optOutFuture}
                onChange={(e) => setOptOutFuture(e.target.checked)}
              />
              <span>以后不再接收类似邀请</span>
            </label>
            {onExitPreview && (
              <button type="button" className="lc4-btn-secondary" onClick={onExitPreview}>
                返回主画面
              </button>
            )}
          </section>
        ) : ccResult ? (
          <section className="lc4-guest-paper lc4-guest-confirmed">
            <div className="lc4-guest-confirmed-badge">✓ 双方都点头了</div>
            <h2>已为你预留 {ccResult.slot.label}</h2>
            <p className="lc4-guest-quote">「{ccResult.neutralOpening}」</p>
            <div className="lc4-guest-topics">
              {ccResult.alignmentChecklist.slice(0, 2).map((item, idx) => (
                <div key={idx} className="lc4-guest-topic-row">
                  <span className="lc4-mono-idx">0{idx + 1}</span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
            {onExitPreview && (
              <button type="button" className="lc4-cta-obsidian" onClick={onExitPreview}>
                回到两人专属空间 →
              </button>
            )}
          </section>
        ) : (
          <section className="lc4-guest-paper" aria-label="20 分钟轻聊邀请">
            {/* Block 1: Sincerity & Context */}
            <div className="lc4-guest-block">
              <div className="lc4-guest-kicker">20 分钟会面邀请</div>
              <h1 className="lc4-guest-title">
                一位{brief.senderCard.title}发起会面邀请
              </h1>
              <p className="lc4-guest-sub">
                确认前隐藏姓名与联系方式
              </p>

              <dl className="lc4-guest-facts">
                <div className="lc4-guest-fact-row">
                  <dt>正在做什么</dt>
                  <dd>{brief.senderCard.summary}</dd>
                </div>
                <div className="lc4-guest-fact-row">
                  <dt>匹配原因</dt>
                  <dd>{brief.senderCard.whyYou || brief.commercialOverlap}</dd>
                </div>
                {brief.senderCard.personalNote && (
                  <div className="lc4-guest-fact-row">
                    <dt>补充备注</dt>
                    <dd className="lc4-guest-note-quote">{brief.senderCard.personalNote}</dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Block 2: 2 Topics & Reserved Slot */}
            <div className="lc4-guest-block">
              <div className="lc4-guest-section-label">20 分钟讨论议题</div>
              <div className="lc4-guest-topics">
                {(brief.prepTopics
                  ? brief.prepTopics.map((t) => t.title)
                  : brief.preMeetingBlockers.slice(0, 2)
                ).map((topic, idx) => (
                  <div key={idx} className="lc4-guest-topic-row">
                    <span className="lc4-mono-idx">0{idx + 1}</span>
                    <span>{topic}</span>
                  </div>
                ))}
              </div>
              <div className="lc4-guest-slot-picker">
                <span className="lc4-guest-slot-label">可选时段：</span>
                <div className="lc4-slot-row">
                  {brief.proposedSlots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      className={`lc4-slot-pill ${slot.id === selectedSlotId ? 'is-selected' : ''}`}
                      onClick={() => setSelectedSlotId(slot.id)}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Block 3: Max 3 polite turns with twin */}
            <div className="lc4-guest-block">
              <div className="lc4-guest-qa-head">
                <span className="lc4-guest-section-label">向对方分身提问</span>
                <span className="lc4-guest-turn-count">
                  {brief.remainingTurns > 0
                    ? `剩余 ${brief.remainingTurns} 次`
                    : '余下问题留待面谈'}
                </span>
              </div>

              {brief.remainingTurns > 0 && qaLog.length === 0 && (
                <div className="lc4-guest-suggestions">
                  {brief.suggestedQuestions.map((q) => (
                    <button key={q} type="button" className="lc4-guest-sugg-pill" onClick={() => handleAsk(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {qaLog.length > 0 && (
                <div className="lc4-guest-qa-log" aria-live="polite">
                  {qaLog.map((msg) => (
                    <div
                      key={msg.id}
                      className={`lc4-guest-msg ${msg.role === 'guest' ? 'is-guest' : 'is-twin'} ${msg.boundaryTag ? 'is-shield' : ''}`}
                    >
                      {msg.boundaryTag && (
                        <div className="lc4-guest-shield-head">
                          <IconShieldSmall />
                          <span>{msg.boundaryTag}</span>
                        </div>
                      )}
                      <p>{msg.text}</p>
                    </div>
                  ))}
                </div>
              )}

              {brief.remainingTurns > 0 && (
                <form
                  className="lc4-guest-qa-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAsk();
                  }}
                >
                  <input
                    type="text"
                    className="lc4-guest-qa-input"
                    value={qaInput}
                    onChange={(e) => setQaInput(e.target.value)}
                    placeholder="输入你想确认的问题"
                    disabled={asking}
                  />
                  <button
                    type="submit"
                    className="lc4-guest-qa-send"
                    disabled={asking || !qaInput.trim()}
                  >
                    {asking ? '核对中' : '提问'}
                  </button>
                </form>
              )}
            </div>

            {/* Footer Dock */}
            <div className="lc4-guest-dock">
              <div className="lc4-guest-dock-actions">
                <button
                  type="button"
                  className="lc4-cta-obsidian lc4-dock-primary"
                  disabled={submitting}
                  onClick={() => handleRespond('want')}
                >
                  {submitting
                    ? '确认中…'
                    : `确认见面 · ${selectedSlot?.label.replace(/^.*·\s*/, '') || '推荐时段'}`}
                </button>
                <button
                  type="button"
                  className="lc4-btn-secondary"
                  disabled={submitting}
                  onClick={() => handleRespond('pass')}
                >
                  先不见
                </button>
              </div>
              <label className="lc4-guest-optout is-quiet">
                <input
                  type="checkbox"
                  checked={optOutFuture}
                  onChange={(e) => setOptOutFuture(e.target.checked)}
                />
                <span>不再接收类似邀请</span>
              </label>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
