import React, { useEffect, useState } from 'react';
import {
  askGuestReception,
  fetchGuestReception,
  respondGuestReception,
  type GuestBriefData,
  type MutualCcIntro,
} from './canvasApi';

interface GuestCanvasProps {
  receptionId: string;
  guestToken: string;
  onExitPreview?: () => void;
  onMutualLock?: (intro: MutualCcIntro) => void;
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
  const [loadError, setLoadError] = useState('');
  const [qaInput, setQaInput] = useState('');
  const [qaLog, setQaLog] = useState<QaMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [optOutFuture, setOptOutFuture] = useState(false);
  const [optOutSaved, setOptOutSaved] = useState(false);
  const [ccResult, setCcResult] = useState<MutualCcIntro | null>(null);
  const [declinedDone, setDeclinedDone] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError('');
    fetchGuestReception(receptionId, guestToken)
      .then((data) => {
        if (!alive) return;
        setBrief(data);
        if (data.state === 'mutual_locked' && data.ccIntro) {
          setCcResult(data.ccIntro);
        } else if (data.state === 'declined') {
          setDeclinedDone(true);
        }
      })
      .catch(() => {
        if (alive) setLoadError('这份引荐链接加载失败或已失效，请刷新重试。');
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
    setActionError('');
    setQaInput('');
    setQaLog((prev) => [...prev, { id: `q_${Date.now()}`, role: 'guest', text: question }]);

    try {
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
    } catch {
      setActionError('刚才的提问未能送达，请重试。');
    } finally {
      setAsking(false);
    }
  };

  const handleRespond = async (decision: 'want' | 'pass', optOutOverride?: boolean) => {
    if (!brief || submitting) return;
    setSubmitting(true);
    setActionError('');
    try {
      const res = await respondGuestReception({
        receptionId: brief.receptionId,
        guestToken: brief.guestToken,
        decision,
        optOutFuture: decision === 'pass' ? (optOutOverride ?? optOutFuture) : false,
        expectedVersion: brief.version,
        guestBrief: brief,
      });

      if (decision === 'want') {
        if (res.ccIntro) {
          setCcResult(res.ccIntro);
          onMutualLock?.(res.ccIntro);
        } else {
          setActionError('已记录你的同意，正式双人引荐信正在生成，请稍后刷新查看。');
        }
      } else {
        setDeclinedDone(true);
        if (optOutOverride ?? optOutFuture) setOptOutSaved(true);
      }
    } catch {
      setActionError('提交回应失败，请稍后重试。');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleOptOutAfterDecline = async (checked: boolean) => {
    setOptOutFuture(checked);
    if (!brief || !declinedDone) return;
    try {
      await respondGuestReception({
        receptionId: brief.receptionId,
        guestToken: brief.guestToken,
        decision: 'pass',
        optOutFuture: checked,
        expectedVersion: brief.version,
        guestBrief: brief,
      });
      setOptOutSaved(checked);
    } catch {
      // non-blocking
    }
  };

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
        {loadError ? (
          <div className="lc4-guest-paper lc4-guest-loading">{loadError}</div>
        ) : loading || !brief ? (
          <div className="lc4-guest-paper lc4-guest-loading">正在打开这份引荐请求…</div>
        ) : declinedDone ? (
          <section className="lc4-guest-paper lc4-guest-closed">
            <h2>已婉拒本次引荐</h2>
            <p className="lc4-guest-muted">未向对方交换姓名或邮箱。</p>
            <label className="lc4-guest-optout">
              <input
                type="checkbox"
                checked={optOutFuture}
                onChange={(e) => void handleToggleOptOutAfterDecline(e.target.checked)}
              />
              <span>{optOutSaved ? '已记录偏好：不再接收类似引荐' : '以后不再接收类似引荐'}</span>
            </label>
            {onExitPreview && (
              <button type="button" className="lc4-btn-secondary" onClick={onExitPreview}>
                返回主画布
              </button>
            )}
          </section>
        ) : ccResult ? (
          <section className="lc4-guest-paper lc4-guest-confirmed">
            <div className="lc4-guest-confirmed-badge">✓ 双方已同意 · 双人引荐信已发出</div>
            <h2>已互换姓名与邮箱</h2>
            <dl className="lc4-guest-facts" style={{ width: '100%', textAlign: 'left' }}>
              <div className="lc4-guest-fact-row">
                <dt>引荐主题</dt>
                <dd>{ccResult.subject}</dd>
              </div>
              <div className="lc4-guest-fact-row">
                <dt>发起方</dt>
                <dd>{ccResult.senderLine}</dd>
              </div>
              <div className="lc4-guest-fact-row">
                <dt>抄送邮箱</dt>
                <dd className="lc4-mono-val">{ccResult.ccRecipients}</dd>
              </div>
            </dl>
            <div className="lc4-guest-topics">
              {ccResult.alignmentChecklist.slice(0, 2).map((item, idx) => (
                <div key={idx} className="lc4-guest-topic-row">
                  <span className="lc4-mono-idx">0{idx + 1}</span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
            <div className="lc4-guest-convert-bar">
              <span>也想让专属分身替你跨圈层先聊 4 轮、只引荐真决策人？</span>
              <a
                className="lc4-guest-convert-link"
                href={`${typeof window !== 'undefined' ? window.location.pathname : '/studio'}?onboarding=1`}
              >
                1 分钟唤醒我的分身 →
              </a>
            </div>
            {onExitPreview && (
              <button type="button" className="lc4-cta-obsidian" onClick={onExitPreview}>
                返回主画布
              </button>
            )}
          </section>
        ) : (
          <section className="lc4-guest-paper" aria-label="双盲引荐请求">
            <div className="lc4-guest-block">
              <div className="lc4-guest-kicker">双盲引荐请求</div>
              <h1 className="lc4-guest-title">
                一位{brief.senderCard.title}请求与你正式认识
              </h1>
              <p className="lc4-guest-sub">双方同意后才互换姓名与邮箱</p>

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

            <div className="lc4-guest-block">
              <div className="lc4-guest-section-label">建议开场 2 个话题</div>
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
            </div>

            <div className="lc4-guest-block">
              <div className="lc4-guest-qa-head">
                <span className="lc4-guest-section-label">先向对方分身核实</span>
                <span className="lc4-guest-turn-count">
                  {brief.remainingTurns > 0
                    ? `还可问 ${brief.remainingTurns} 轮`
                    : '余下细节留给两位真人直聊'}
                </span>
              </div>

              {brief.remainingTurns > 0 && qaLog.length === 0 && (
                <div className="lc4-guest-suggestions">
                  {brief.suggestedQuestions.map((q) => (
                    <button key={q} type="button" className="lc4-guest-sugg-pill" onClick={() => void handleAsk(q)}>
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
                    void handleAsk();
                  }}
                >
                  <input
                    type="text"
                    className="lc4-guest-qa-input"
                    value={qaInput}
                    maxLength={200}
                    onChange={(e) => setQaInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) {
                        e.preventDefault();
                      }
                    }}
                    placeholder="输入你想先确认的问题"
                    aria-label="向对方分身提问"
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

            {actionError && (
              <div className="lc4-guest-block">
                <p className="lc4-form-error" role="alert">{actionError}</p>
              </div>
            )}

            <div className="lc4-guest-dock">
              <div className="lc4-guest-dock-actions">
                <button
                  type="button"
                  className="lc4-cta-obsidian lc4-dock-primary"
                  disabled={submitting}
                  onClick={() => void handleRespond('want')}
                >
                  {submitting ? '确认中…' : '同意认识，互换邮箱'}
                </button>
                <button
                  type="button"
                  className="lc4-btn-secondary"
                  disabled={submitting}
                  onClick={() => void handleRespond('pass')}
                >
                  先不认识
                </button>
              </div>
              <label className="lc4-guest-optout is-quiet">
                <input
                  type="checkbox"
                  checked={optOutFuture}
                  onChange={(e) => setOptOutFuture(e.target.checked)}
                />
                <span>不再接收类似引荐</span>
              </label>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
