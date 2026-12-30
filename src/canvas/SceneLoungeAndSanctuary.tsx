import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  downloadMeetingIcs,
  type MomentCardData,
  type MutualCcIntro,
  type PrivateIfThenTip,
  type ProposedSlot,
  type ReceptionData,
  type TwinLoungeRound,
} from './canvasApi';

/* ── Minimalist inline icons ── */
const IconShieldCheck: React.FC<{ size?: number; draw?: boolean }> = ({ size = 18, draw = false }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path
      className={draw ? 'lc4-shield-draw-path' : ''}
      d="M10 2.2 3.4 5v4.8c0 4.1 2.8 7 6.6 8 3.8-1 6.6-3.9 6.6-8V5L10 2.2Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      className={draw ? 'lc4-shield-draw-check' : ''}
      d="m7.2 10.1 1.9 1.9 3.8-3.9"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconCheck: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="m3.3 8.4 3.1 3.1 6.3-6.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconLock: React.FC<{ size?: number }> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.8 7h8.4c.55 0 1 .45 1 1v4.8c0 .55-.45 1-1 1H3.8c-.55 0-1-.45-1-1V8c0-.55.45-1 1-1Z"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconReplay: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M2.8 8a5.2 5.2 0 1 0 1.5-3.65L2.6 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M2.6 2.8V6h3.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconSkipEnd: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3.5 3.6 9.5 8l-6 4.4V3.6Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
    <path d="M12.2 3.8v8.4" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
  </svg>
);

const IconCalendar: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="2.2" y="3.2" width="11.6" height="10.6" rx="2" stroke="currentColor" strokeWidth="1.35" />
    <path d="M5.2 1.8v2.4M10.8 1.8v2.4M2.4 6.6h11.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
  </svg>
);

const IconMicOff: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M5.6 5.4V4.2a2.4 2.4 0 0 1 4.8 0v3.3M3.5 7.9a4.5 4.5 0 0 0 7.7 3.1M8 12.6v1.8M2.5 2.5l11 11" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

const IconClock: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="8" cy="8" r="5.8" stroke="currentColor" strokeWidth="1.3" />
    <path d="M8 4.8v3.4l2.2 1.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconPaperclip: React.FC<{ size?: number }> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M11.6 7.5 7.2 11.9a2.6 2.6 0 0 1-3.7-3.7l5-5a1.8 1.8 0 0 1 2.5 2.5l-4.9 4.9a.9.9 0 0 1-1.3-1.3l4.3-4.3"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconCopy: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="5.4" y="5.4" width="8" height="8" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
    <path d="M10.4 5.4V3.8A1.4 1.4 0 0 0 9 2.4H3.8a1.4 1.4 0 0 0-1.4 1.4V9a1.4 1.4 0 0 0 1.4 1.4h1.6" stroke="currentColor" strokeWidth="1.3" />
  </svg>
);

const IconChevronDown: React.FC<{ rotated?: boolean }> = ({ rotated }) => (
  <svg
    width={13}
    height={13}
    viewBox="0 0 16 16"
    fill="none"
    style={{ transform: rotated ? 'rotate(180deg)' : 'none', transition: 'transform 220ms cubic-bezier(0.22,1,0.36,1)' }}
    aria-hidden="true"
  >
    <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconEdit: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M11.3 2.5 13.5 4.7l-7.8 7.8-2.9.7.7-2.9 7.8-7.8Z"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
);

/* ── Helper types & slot timezone formatter ── */
type TimezoneKey = 'PT' | 'CST' | 'ET' | 'GMT';
const TZ_OPTIONS: Array<{ key: TimezoneKey; label: string; iana: string }> = [
  { key: 'PT', label: '旧金山 PT', iana: 'America/Los_Angeles' },
  { key: 'CST', label: '北京时间 CST', iana: 'Asia/Shanghai' },
  { key: 'ET', label: '纽约 ET', iana: 'America/New_York' },
  { key: 'GMT', label: '伦敦 GMT', iana: 'Europe/London' },
];

function formatSlotWithTz(slot: ProposedSlot, tzKey: TimezoneKey): { full: string; short: string } {
  const tz = TZ_OPTIONS.find((t) => t.key === tzKey) || TZ_OPTIONS[0];
  const d = new Date(slot.iso);
  if (Number.isNaN(d.getTime())) return { full: slot.label, short: slot.label };
  try {
    const dayStr = new Intl.DateTimeFormat('zh-CN', { weekday: 'short', timeZone: tz.iana }).format(d);
    const timeStr = new Intl.DateTimeFormat('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: tz.iana,
    }).format(d);
    const endD = new Date(d.getTime() + (slot.durationMin || 20) * 60_000);
    const endStr = new Intl.DateTimeFormat('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: tz.iana,
    }).format(endD);
    return {
      full: `${dayStr} ${timeStr}–${endStr}`,
      short: `${dayStr} ${timeStr}`,
    };
  } catch {
    return { full: slot.label, short: slot.label.replace(/^.*·\s*/, '') };
  }
}

function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '我';
  if (/^[A-Za-z\s]+$/.test(cleaned)) {
    return cleaned
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('');
  }
  return cleaned.slice(0, 1);
}

/* ── Build ordered playback steps from 4 lounge rounds ── */
interface SalonStep {
  id: string;
  round: 1 | 2 | 3 | 4;
  kind: 'my_twin' | 'peer_twin' | 'shield_card';
  text: string;
  typingMs: number;
  typingHint: string;
}

function buildSalonSteps(moment: MomentCardData): SalonStep[] {
  const steps: SalonStep[] = [];
  moment.loungeRounds.forEach((r: TwinLoungeRound) => {
    const first = r.firstSpeaker || (r.round >= 3 ? 'peer_twin' : 'my_twin');
    if (first === 'my_twin') {
      steps.push({
        id: `r${r.round}_me`,
        round: r.round,
        kind: 'my_twin',
        text: r.myTwinLine,
        typingMs: r.myTypingMs ?? 560,
        typingHint: '正在核对条件…',
      });
      steps.push({
        id: `r${r.round}_peer`,
        round: r.round,
        kind: 'peer_twin',
        text: r.peerTwinLine,
        typingMs: r.peerTypingMs ?? 960,
        typingHint: '斟酌回复中…',
      });
    } else {
      steps.push({
        id: `r${r.round}_peer`,
        round: r.round,
        kind: 'peer_twin',
        text: r.peerTwinLine,
        typingMs: r.peerTypingMs ?? (r.round === 3 ? 1380 : 940),
        typingHint: r.round === 3 ? '正在试探关键边界…' : '斟酌回复中…',
      });
      if (r.round === 3) {
        steps.push({
          id: `r3_shield`,
          round: 3,
          kind: 'shield_card',
          text: moment.shieldExplanation || '估值与排他条款留给两位真人面谈，绝不替你乱报价。',
          typingMs: 280,
          typingHint: '正在查阅底线边界…',
        });
      }
      steps.push({
        id: `r${r.round}_me`,
        round: r.round,
        kind: 'my_twin',
        text: r.myTwinLine,
        typingMs: r.myTypingMs ?? 680,
        typingHint: '正在整理克制回应…',
      });
    }
  });
  return steps;
}

const ROUND_LABELS = [
  { round: 1 as const, full: '01 认同路人', short: '01 认同路' },
  { round: 2 as const, full: '02 对硬条件', short: '02 对条件' },
  { round: 3 as const, full: '03 守底线排雷', short: '03 守底线' },
  { round: 4 as const, full: '04 定见面议题', short: '04 定议题' },
];

/* ──────────────────────────────────────────────────────────────
 * 1. Dual-Twin 4-Round Virtual Salon Theater (Scene 3)
 * ────────────────────────────────────────────────────────────── */

interface TwinLoungeTheaterProps {
  twinName: string;
  moment: MomentCardData;
  playKey: number;
  jumpToRound?: number | null;
  onFinished: () => void;
  onScrollToDecision?: () => void;
}

export const TwinLoungeTheater: React.FC<TwinLoungeTheaterProps> = ({
  twinName,
  moment,
  playKey,
  jumpToRound,
  onFinished,
  onScrollToDecision,
}) => {
  const steps = useMemo(() => buildSalonSteps(moment), [moment]);
  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const [visibleCount, setVisibleCount] = useState(reducedMotion ? steps.length : 0);
  const [typingStep, setTypingStep] = useState<SalonStep | null>(null);
  const [allDone, setAllDone] = useState(reducedMotion);
  const [localReplay, setLocalReplay] = useState(0);
  const finishedCalledRef = useRef(false);
  const stepRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Trigger non-uniform real-feeling playback
  useEffect(() => {
    finishedCalledRef.current = false;

    if (jumpToRound && jumpToRound >= 1 && jumpToRound <= 4) {
      const targetIdx = steps.reduce((acc, s, i) => (s.round <= jumpToRound ? i + 1 : acc), 0);
      setVisibleCount(targetIdx);
      setTypingStep(null);
      setAllDone(targetIdx >= steps.length);
      if (targetIdx >= steps.length && !finishedCalledRef.current) {
        finishedCalledRef.current = true;
        onFinished();
      }
      return;
    }

    if (reducedMotion) {
      setVisibleCount(steps.length);
      setTypingStep(null);
      setAllDone(true);
      if (!finishedCalledRef.current) {
        finishedCalledRef.current = true;
        onFinished();
      }
      return;
    }

    setVisibleCount(0);
    setTypingStep(null);
    setAllDone(false);

    let cancelled = false;
    const timers: number[] = [];

    const playNext = (idx: number) => {
      if (cancelled) return;
      if (idx >= steps.length) {
        setTypingStep(null);
        setAllDone(true);
        const doneT = window.setTimeout(() => {
          if (!cancelled && !finishedCalledRef.current) {
            finishedCalledRef.current = true;
            onFinished();
          }
        }, 420);
        timers.push(doneT);
        return;
      }

      const step = steps[idx];
      setTypingStep(step);
      const t = window.setTimeout(() => {
        if (cancelled) return;
        setTypingStep(null);
        setVisibleCount(idx + 1);
        const pauseAfter = step.kind === 'shield_card' ? 420 : 240;
        const t2 = window.setTimeout(() => playNext(idx + 1), pauseAfter);
        timers.push(t2);
      }, step.typingMs);
      timers.push(t);
    };

    const startT = window.setTimeout(() => playNext(0), 220);
    timers.push(startT);

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey, localReplay, jumpToRound, moment.momentId, steps.length, reducedMotion]);

  const currentRound: 1 | 2 | 3 | 4 = useMemo(() => {
    if (typingStep) return typingStep.round;
    if (visibleCount === 0) return 1;
    const last = steps[Math.min(visibleCount - 1, steps.length - 1)];
    return last ? last.round : 1;
  }, [typingStep, visibleCount, steps]);

  const activeSpeaker: 'my_twin' | 'peer_twin' | 'shield' | 'settled' = useMemo(() => {
    if (allDone) return 'settled';
    if (typingStep?.kind === 'shield_card') return 'shield';
    if (typingStep) return typingStep.kind;
    if (visibleCount > 0) {
      const last = steps[visibleCount - 1];
      if (last?.kind === 'shield_card') return 'shield';
      if (last) return last.kind;
    }
    return 'my_twin';
  }, [allDone, typingStep, visibleCount, steps]);

  const handleFastForward = () => {
    setTypingStep(null);
    setVisibleCount(steps.length);
    setAllDone(true);
    if (!finishedCalledRef.current) {
      finishedCalledRef.current = true;
      onFinished();
    }
  };

  const handleReplay = () => {
    setLocalReplay((v) => v + 1);
  };

  const handleJumpRound = (targetRound: 1 | 2 | 3 | 4) => {
    const needed = steps.reduce((acc, s, i) => (s.round <= targetRound ? i + 1 : acc), 0);
    if (visibleCount < needed) {
      setTypingStep(null);
      setVisibleCount(needed);
      if (needed >= steps.length) {
        setAllDone(true);
        if (!finishedCalledRef.current) {
          finishedCalledRef.current = true;
          onFinished();
        }
      }
    }
    const firstStepOfRound = steps.find((s) => s.round === targetRound);
    if (firstStepOfRound && stepRefs.current[firstStepOfRound.id]) {
      stepRefs.current[firstStepOfRound.id]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const anonLabel = moment.anonymousRoleLabel || `${moment.peer.title} · 匿名`;
  const concerns = moment.peerConcerns || ['量产良率与落地进度', '团队分工成熟度', '首轮后资金安全垫'];

  // Track which round headers have been rendered
  const renderedRounds = new Set<number>();

  return (
    <section className="lc4-salon-shell" aria-label="双分身 4 轮虚拟会客厅">
      <div className="lc4-salon-court">
        {/* Dual-Avatar Facing Header */}
        <header className="lc4-salon-header">
          <div className="lc4-salon-stage-row">
            {/* Left: My Twin */}
            <div className={`lc4-avatar-side is-me ${activeSpeaker === 'my_twin' ? 'is-speaking' : ''}`}>
              <div className="lc4-twin-ring is-cobalt">
                <div className="lc4-twin-core is-cobalt">{getInitials(twinName)}</div>
              </div>
              <div className="lc4-avatar-meta">
                <strong>{twinName}</strong>
                <span>站你这边 · 替你先聊</span>
              </div>
            </div>

            {/* Center: 5-bar Equalizer & 4 Rhythm Dots */}
            <div className={`lc4-eq-center is-${activeSpeaker}`} aria-hidden="true">
              <div className="lc4-eq-bars">
                {[0, 1, 2, 3, 4].map((b) => (
                  <span key={b} className={`lc4-eq-bar b-${b}`} />
                ))}
              </div>
              <div className="lc4-rhythm-dots">
                {[1, 2, 3, 4].map((r) => (
                  <span
                    key={r}
                    className={`lc4-rhythm-dot ${
                      allDone || r < currentRound
                        ? r === 3
                          ? 'is-amber-done'
                          : 'is-done'
                        : r === currentRound
                          ? r === 3
                            ? 'is-amber-now'
                            : 'is-now'
                          : ''
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Right: Peer Twin (Strictly anonymous frosted ring before mutual consent) */}
            <div className={`lc4-avatar-side is-peer ${activeSpeaker === 'peer_twin' ? 'is-speaking' : ''}`}>
              <div className="lc4-twin-ring is-frosted">
                <div className="lc4-twin-core is-frosted">
                  <IconLock size={14} />
                </div>
              </div>
              <div className="lc4-avatar-meta">
                <strong>对方分身</strong>
                <span>{anonLabel}</span>
              </div>
            </div>
          </div>
          <p className="lc4-salon-subtitle">双方分身提前替真人聊透，不耗彼此时间与人情</p>
        </header>

        {/* Interactive 4-Round Pill Scrubber */}
        <div className="lc4-scrubber-row">
          <div className="lc4-scrubber-pills" role="tablist" aria-label="4 轮对话进度">
            {ROUND_LABELS.map((item, idx) => {
              const completed = allDone || currentRound > item.round;
              const isCurrent = !allDone && currentRound === item.round;
              const isShieldRound = item.round === 3;
              return (
                <React.Fragment key={item.round}>
                  {idx > 0 && (
                    <span className={`lc4-scrubber-line ${completed ? 'is-done' : ''}`} aria-hidden="true" />
                  )}
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    className={`lc4-round-pill ${completed ? 'is-done' : ''} ${isCurrent ? 'is-active' : ''} ${
                      isShieldRound && (isCurrent || completed) ? 'is-shield-round' : ''
                    }`}
                    onClick={() => handleJumpRound(item.round)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight' && item.round < 4) handleJumpRound((item.round + 1) as 1 | 2 | 3 | 4);
                      if (e.key === 'ArrowLeft' && item.round > 1) handleJumpRound((item.round - 1) as 1 | 2 | 3 | 4);
                    }}
                  >
                    {completed ? (
                      <span className="lc4-round-check" aria-hidden="true">
                        {isShieldRound ? <IconShieldCheck size={12} /> : <IconCheck size={11} />}
                      </span>
                    ) : isCurrent ? (
                      <span className={`lc4-round-dot ${isShieldRound ? 'is-amber' : 'is-cobalt'}`} aria-hidden="true" />
                    ) : null}
                    <span className="lc4-desktop-only">{item.full}</span>
                    <span className="lc4-mobile-only">{item.short}</span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
          <div className="lc4-scrubber-controls">
            <button type="button" className="lc4-icon-mini" onClick={handleReplay} title="重播 4 轮对话" aria-label="重播">
              <IconReplay size={13} />
            </button>
            {!allDone && (
              <button type="button" className="lc4-icon-mini" onClick={handleFastForward} title="直接看结论" aria-label="快进">
                <IconSkipEnd size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Live Dialogue Stream */}
        <div className="lc4-salon-stream" aria-live="polite">
          {steps.slice(0, visibleCount).map((step) => {
            const showRoundDivider = !renderedRounds.has(step.round);
            if (showRoundDivider) renderedRounds.add(step.round);

            if (step.kind === 'shield_card') {
              return (
                <div
                  key={step.id}
                  ref={(el) => {
                    stepRefs.current[step.id] = el;
                  }}
                  className="lc4-shield-card"
                  role="status"
                >
                  <div className="lc4-shield-sheen" aria-hidden="true" />
                  <div className="lc4-shield-top">
                    <div className="lc4-shield-icon-seat">
                      <IconShieldCheck size={18} draw={!reducedMotion} />
                    </div>
                    <div className="lc4-shield-body">
                      <div className="lc4-shield-headline">{moment.shieldHeadline || '触及你的底线 · 分身已礼貌停住'}</div>
                      <p className="lc4-shield-desc">{step.text}</p>
                    </div>
                    <span className="lc4-shield-chip">零代签生效</span>
                  </div>
                  <div className="lc4-shield-divider" />
                  <div className="lc4-shield-concerns">
                    <span className="lc4-concerns-lead">顺手替你摸清对方最在意的 {concerns.length} 个顾虑：</span>
                    <div className="lc4-concerns-list">
                      {concerns.map((c, idx) => (
                        <span key={c} className="lc4-concern-item">
                          {idx === 0 ? '①' : idx === 1 ? '②' : '③'} {c}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            }

            const isMe = step.kind === 'my_twin';
            return (
              <React.Fragment key={step.id}>
                {showRoundDivider && (
                  <div className={`lc4-round-divider ${step.round === 3 ? 'is-amber' : ''}`}>
                    <span>
                      · · · {ROUND_LABELS[step.round - 1].full} · · ·
                    </span>
                  </div>
                )}
                <div
                  ref={(el) => {
                    stepRefs.current[step.id] = el;
                  }}
                  className={`lc4-bubble-wrap ${isMe ? 'is-me' : 'is-peer'}`}
                >
                  <span className="lc4-bubble-meta">
                    {isMe ? `${twinName} · 0${step.round}` : `对方分身 · 匿名 · 0${step.round}`}
                  </span>
                  <div className={`lc4-bubble ${isMe ? 'is-me' : 'is-peer'}`}>
                    <p>{step.text}</p>
                  </div>
                </div>
              </React.Fragment>
            );
          })}

          {typingStep && typingStep.kind !== 'shield_card' && (
            <div className={`lc4-bubble-wrap ${typingStep.kind === 'my_twin' ? 'is-me' : 'is-peer'}`}>
              <div className={`lc4-typing-bubble ${typingStep.kind === 'my_twin' ? 'is-me' : 'is-peer'}`}>
                <span className="lc4-typing-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span>{typingStep.typingHint}</span>
              </div>
            </div>
          )}

          {typingStep && typingStep.kind === 'shield_card' && (
            <div className="lc4-shield-pause-cue">
              <span className="lc4-status-dot is-amber" />
              <span>触及底线边界，分身正在礼貌停住…</span>
            </div>
          )}
        </div>

        {/* Quiet reassurance note inside court */}
        {!allDone && (
          <div className="lc4-salon-foot-whisper">它说的每一句你都能看见，也可以随时叫停。</div>
        )}

        {/* Round 4 Emerald Conclusion Bar (never auto-closes!) */}
        {allDone && (
          <footer className="lc4-salon-conclusion">
            <div className="lc4-conclusion-left">
              <span className="lc4-conclusion-check">
                <IconCheck size={12} />
              </span>
              <strong>4 轮已聊透 · 值得花 20 分钟见真人</strong>
            </div>
            <button type="button" className="lc4-conclusion-link" onClick={onScrollToDecision}>
              下面已为你整理会前要点 ↓
            </button>
          </footer>
        )}
      </div>
    </section>
  );
};

/* ──────────────────────────────────────────────────────────────
 * 2. Decision Moment Card + In-Place Waiting Peer Morph (Scene 3)
 * ────────────────────────────────────────────────────────────── */

const PASS_REASONS = ['阶段不符', '额度不匹配', '方向不对', '暂不需要'];

interface DecisionMomentCardProps {
  moment: MomentCardData;
  reception: ReceptionData | null;
  waitingMode: boolean;
  selectedSlotId: string;
  onSelectSlot: (slotId: string) => void;
  onWantMeet: (slot: ProposedSlot) => void;
  onPassAndNext: (reason: string) => void;
  onEditIntent: () => void;
  onReplayLounge: () => void;
  busy?: boolean;
  cardRef?: React.RefObject<HTMLDivElement | null>;
}

export const DecisionMomentCard: React.FC<DecisionMomentCardProps> = ({
  moment,
  reception,
  waitingMode,
  selectedSlotId,
  onSelectSlot,
  onWantMeet,
  onPassAndNext,
  onEditIntent,
  onReplayLounge,
  busy = false,
  cardRef,
}) => {
  const [tzKey, setTzKey] = useState<TimezoneKey>('PT');
  const [tzMenuOpen, setTzMenuOpen] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [passOpen, setPassOpen] = useState(false);
  const [openerTab, setOpenerTab] = useState<'wechat' | 'whatsapp' | 'linkedin'>('wechat');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedSlot = moment.proposedSlots.find((s) => s.id === selectedSlotId) || moment.proposedSlots[0];
  const slotDisplay = selectedSlot ? formatSlotWithTz(selectedSlot, tzKey) : { full: '本周预留时段', short: '推荐时段' };

  const copyText = (id: string, text: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
  };

  const anonLabel = moment.anonymousRoleLabel || `${moment.peer.title} · 匿名`;
  const conclusions = moment.hardConclusions || [
    { label: '赛道真同路', detail: moment.commercialOverlap },
    { label: '决策无转手', detail: moment.openingBrief },
    { label: '边界已守住', detail: '已提前挡下底价与条款试探，见面直接聊真问题' },
  ];
  const prepTopics = moment.prepTopics || [
    { index: '01' as const, title: moment.preMeetingBlockers[0] || '核对核心进展与卡点', materialHint: '1 页摘要即可，无需长 PPT' },
    { index: '02' as const, title: moment.preMeetingBlockers[1] || '对齐未来 6 个月预期', materialHint: '1 页时间节点概览' },
  ];
  const openerDrafts = moment.openerDrafts || {
    wechat: '刚让我的分身提前聊过一轮，感觉我们在这个方向上挺对路。如果你方便，想约个 20 分钟轻聊。',
    whatsapp: 'Hi, our AI twins ran a quick 4-round alignment. Open to a focused 20-min chat this week?',
    linkedin: '双方分身提前核对完硬条件，若近期有 20 分钟，点开卡片即可选择时段，不方便随时忽略。',
  };

  return (
    <div className="lc4-decision-wrap" ref={cardRef}>
      <h2 className="lc4-decision-question">这一刻，愿不愿意见他？</h2>

      <section className={`lc4-decision-card ${waitingMode ? 'is-waiting' : ''}`} aria-label="见面决策卡">
        {/* ① Identity & Recent Public Fact */}
        <div className="lc4-dec-block lc4-dec-identity">
          <div className="lc4-anon-squircle" aria-hidden="true">
            <span className="lc4-anon-glyph" />
            <span className="lc4-anon-lock-corner">
              <IconLock size={10} />
            </span>
          </div>
          <div className="lc4-dec-id-body">
            <div className="lc4-dec-id-top">
              <strong>{anonLabel}</strong>
              <span className="lc4-dec-reveal-pill">双方点头后揭晓姓名</span>
            </div>
            <div className="lc4-dec-region">{moment.regionAndStage || moment.peer.city || '可直接上会拍板'}</div>
            <p className="lc4-dec-fact">
              {moment.recentPublicFact ? (
                <>
                  <span>近 60 天动态：</span>
                  {moment.recentPublicFact}
                </>
              ) : (
                '暂无近 60 天公开动态'
              )}
            </p>
          </div>
        </div>

        {/* ② Path Trace & 3 Hard Conclusions */}
        <div className="lc4-dec-block">
          <div className="lc4-dec-kicker">怎么找到他 &amp; 分身聊出的 3 条硬结论</div>
          <p className="lc4-dec-trace">{moment.pathTrace}</p>
          <ul className="lc4-conclusions-list">
            {conclusions.map((item) => (
              <li key={item.label}>
                <span className="lc4-conc-label">{item.label}</span>
                <span className="lc4-conc-detail">{item.detail}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* ③ 2 Prep Topics (side-by-side hairline split) */}
        <div className="lc4-dec-block">
          <div className="lc4-dec-kicker">见面提前备好的 2 件事</div>
          <div className="lc4-prep-grid">
            {prepTopics.map((topic) => (
              <div key={topic.index} className="lc4-prep-col">
                <div className="lc4-prep-title">
                  <span className="lc4-mono-idx">{topic.index}</span>
                  <strong>{topic.title}</strong>
                </div>
                <p className="lc4-prep-hint">
                  <IconPaperclip size={12} />
                  <span>{topic.materialHint}</span>
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* ④ Expand / Replay 4-Round Transcript */}
        <div className="lc4-dec-block is-compact">
          <div className="lc4-transcript-row">
            <button
              type="button"
              className="lc4-transcript-toggle"
              onClick={() => setTranscriptOpen((v) => !v)}
            >
              <span>回看完整 4 轮对话 · 含 1 次底线守住记录</span>
              <IconChevronDown rotated={transcriptOpen} />
            </button>
            <button type="button" className="lc4-replay-text-btn" onClick={onReplayLounge}>
              <IconReplay size={12} />
              <span>重播</span>
            </button>
          </div>
          {transcriptOpen && (
            <div className="lc4-mini-transcript">
              {moment.loungeRounds.map((r) => (
                <div key={r.round} className="lc4-mt-round">
                  <div className="lc4-mt-tag">0{r.round} {r.stageTitle}</div>
                  <p><b>你的分身：</b>{r.myTwinLine}</p>
                  <p><b>对方分身：</b>{r.peerTwinLine}</p>
                  {r.boundaryIntercept && (
                    <div className="lc4-mt-shield">
                      <IconShieldCheck size={12} /> {r.boundaryIntercept}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Dock: Morphs cleanly in-place between Ready and Waiting Peer */}
        {!waitingMode ? (
          <footer className="lc4-dec-dock">
            <p className="lc4-dock-reassurance">
              <IconLock size={13} />
              <span>点「愿意见」不会立刻公开你的手机、微信或邮箱；只有你们两个人都点头，才正式交换联系并把分身退到幕后。</span>
            </p>

            <div className="lc4-slot-header">
              <span>选一个 20 分钟时段</span>
              <div className="lc4-tz-wrap">
                <button type="button" className="lc4-tz-btn" onClick={() => setTzMenuOpen((v) => !v)}>
                  {TZ_OPTIONS.find((t) => t.key === tzKey)?.label} ▾
                </button>
                {tzMenuOpen && (
                  <div className="lc4-tz-menu">
                    {TZ_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        className={opt.key === tzKey ? 'is-active' : ''}
                        onClick={() => {
                          setTzKey(opt.key);
                          setTzMenuOpen(false);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lc4-slot-row">
              {moment.proposedSlots.map((slot) => {
                const formatted = formatSlotWithTz(slot, tzKey);
                const selected = slot.id === selectedSlotId;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    className={`lc4-slot-pill ${selected ? 'is-selected' : ''}`}
                    onClick={() => onSelectSlot(slot.id)}
                  >
                    {formatted.full}
                  </button>
                );
              })}
            </div>

            <div className="lc4-dec-actions">
              <button
                type="button"
                className="lc4-cta-obsidian lc4-dock-primary"
                disabled={busy}
                onClick={() => selectedSlot && onWantMeet(selectedSlot)}
              >
                {busy ? '正在准备邀请…' : `愿意见 · 约 ${slotDisplay.short}`}
              </button>
              <button
                type="button"
                className="lc4-btn-secondary"
                disabled={busy}
                onClick={() => setPassOpen((v) => !v)}
              >
                先不见，换一位
              </button>
              <button type="button" className="lc4-text-ghost" onClick={onEditIntent}>
                改一下要求
              </button>
            </div>

            {passOpen && (
              <div className="lc4-pass-reasons">
                <span>顺手点个原因，下一位更准：</span>
                {PASS_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    className="lc4-reason-chip"
                    onClick={() => {
                      setPassOpen(false);
                      onPassAndNext(reason);
                    }}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            )}
          </footer>
        ) : (
          /* Waiting Peer State — ZERO demo buttons inside main card! */
          <footer className="lc4-dec-dock lc4-waiting-dock" aria-live="polite">
            <div className="lc4-waiting-head">
              <div className="lc4-waiting-title">
                <span className="lc4-wait-emerald-dot" aria-hidden="true" />
                <strong>已为你发出邀请 · 等待对方点头</strong>
              </div>
              <span className="lc4-waiting-slot">已保留 {slotDisplay.full}</span>
            </div>

            <div className="lc4-waiting-mail-row">
              <span>{reception?.emailStatusLabel || '纯净文字邮件已备好（无推广水印 · 仅对方可见）'}</span>
              {reception?.guestUrl && (
                <button
                  type="button"
                  className="lc4-copy-inline-btn"
                  onClick={() => copyText('link', reception.guestUrl)}
                >
                  {copiedId === 'link' ? (
                    <>
                      <IconCheck size={12} /> 已复制链接
                    </>
                  ) : (
                    <>
                      <IconCopy size={12} /> 复制邀请链接
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="lc4-opener-bar">
              <span className="lc4-opener-label">也可以顺手用你习惯的软件打个招呼：</span>
              <div className="lc4-opener-tabs">
                {(
                  [
                    { key: 'wechat', label: '微信' },
                    { key: 'whatsapp', label: 'WhatsApp' },
                    { key: 'linkedin', label: 'LinkedIn' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className={`lc4-opener-tab ${openerTab === t.key ? 'is-active' : ''}`}
                    onClick={() => setOpenerTab(t.key)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lc4-opener-box">
              <p>「{openerDrafts[openerTab]}」</p>
              <button
                type="button"
                className="lc4-copy-inline-btn"
                onClick={() => copyText(`op_${openerTab}`, openerDrafts[openerTab])}
              >
                {copiedId === `op_${openerTab}` ? (
                  <>
                    <IconCheck size={12} /> 已复制
                  </>
                ) : (
                  <>
                    <IconCopy size={12} /> 复制这句
                  </>
                )}
              </button>
            </div>
          </footer>
        )}
      </section>
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────
 * 3. Scene 4 · Mutual Sanctuary (740 → 640px) + Promise Card + Resonance Card
 * ────────────────────────────────────────────────────────────── */

const TRUST_STEPS = [
  { key: 'open_up', label: '交底', state: 'done' as const },
  { key: 'tiny_step', label: '共事一小步', state: 'done' as const },
  { key: 'dated_promise', label: '带日期承诺', state: 'current' as const },
  { key: 'shared_risk', label: '共担', state: 'todo' as const },
  { key: 'entrust', label: '托付', state: 'todo' as const },
];

function computeQuickDate(mode: 'plus2' | 'plus5' | 'nextMon'): { iso: string; label: string } {
  const now = new Date();
  const d = new Date(now);
  if (mode === 'plus2') d.setDate(now.getDate() + 2);
  if (mode === 'plus5') d.setDate(now.getDate() + 5);
  if (mode === 'nextMon') {
    const day = now.getDay();
    const diff = ((8 - day) % 7) || 7;
    d.setDate(now.getDate() + diff);
  }
  d.setHours(18, 0, 0, 0);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return {
    iso: d.toISOString(),
    label: `${y}-${m}-${da} · ${weekdays[d.getDay()]} 18:00`,
  };
}

function formatDueStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${da} · ${weekdays[d.getDay()]} ${hh}:${mm}`;
}

interface MutualSanctuaryStageProps {
  meName: string;
  meRole: string;
  moment: MomentCardData;
  ccIntro: MutualCcIntro;
  privateNudges: PrivateIfThenTip[];
  onAddPrivateNudge: (ifTrigger: string, thenAction: string) => void;
  promiseVisible: boolean;
  promiseText: string;
  onPromiseTextChange: (text: string) => void;
  promiseDueIso: string;
  onPromiseDueChange: (iso: string) => void;
  myPromiseConfirmed: boolean;
  peerPromiseConfirmed: boolean;
  onConfirmPromise: () => void;
  onSkipPromise: () => void;
  resonanceVisible: boolean;
  myResonance: 'felt_it' | 'talk_more' | null;
  peerResonance: 'felt_it' | 'talk_more' | null;
  onChooseResonance: (choice: 'felt_it' | 'talk_more') => void;
  onBackHome: () => void;
}

export const MutualSanctuaryStage: React.FC<MutualSanctuaryStageProps> = ({
  meName,
  meRole,
  moment,
  ccIntro,
  privateNudges,
  onAddPrivateNudge,
  promiseVisible,
  promiseText,
  onPromiseTextChange,
  promiseDueIso,
  onPromiseDueChange,
  myPromiseConfirmed,
  peerPromiseConfirmed,
  onConfirmPromise,
  onSkipPromise,
  resonanceVisible,
  myResonance,
  peerResonance,
  onChooseResonance,
  onBackHome,
}) => {
  const [hostDimmed, setHostDimmed] = useState(false);
  const [railInfoOpen, setRailInfoOpen] = useState(false);
  const [addingNudge, setAddingNudge] = useState(false);
  const [newIf, setNewIf] = useState('');
  const [newThen, setNewThen] = useState('');
  const [editingWhat, setEditingWhat] = useState(false);
  const [dateInputOpen, setDateInputOpen] = useState(false);

  const promiseRef = useRef<HTMLDivElement | null>(null);
  const resonanceRef = useRef<HTMLDivElement | null>(null);

  // Neutral host bead gracefully dims to 35% after 1.8s (host stepping back)
  useEffect(() => {
    const t = window.setTimeout(() => setHostDimmed(true), 1800);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (promiseVisible && promiseRef.current) {
      promiseRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [promiseVisible]);

  useEffect(() => {
    if (resonanceVisible && resonanceRef.current) {
      resonanceRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [resonanceVisible]);

  const sharedAgenda: [string, string] = moment.neutralConsensus || [
    ccIntro.alignmentChecklist[0] || '今天最值得先对齐的具体卡点在哪里？',
    ccIntro.alignmentChecklist[1] || '如果往前推，各自最看重未来 6 个月的哪一项结果？',
  ];

  const handleSaveNudge = () => {
    const ifT = newIf.trim();
    const thenT = newThen.trim();
    if (!ifT || !thenT) return;
    onAddPrivateNudge(ifT.startsWith('如果') ? ifT : `如果${ifT}`, thenT.startsWith('就') ? thenT : `就${thenT}`);
    setNewIf('');
    setNewThen('');
    setAddingNudge(false);
  };

  const mutualSealed = myPromiseConfirmed && peerPromiseConfirmed;
  const mutualLit = myResonance === 'felt_it' && peerResonance === 'felt_it';

  const exportPromiseText = () => {
    const content = [
      `LokaChat 两人约定记录`,
      `参与者：${meName} & ${moment.peer.name}`,
      `具体做什么：${promiseText}`,
      `约定兑现日期：${formatDueStamp(promiseDueIso)}`,
      `说明：到期 24 小时后轻问双方一句是否按期推进。`,
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lokachat-promise-${ccIntro.commitmentId.slice(-6)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="lc4-sanctuary-wrap">
      {/* Single-line 5-Step Trust Micro-Rail (desktop & 390px zero wrap!) */}
      <div className="lc4-trust-rail-wrap">
        <button
          type="button"
          className="lc4-trust-rail"
          onClick={() => setRailInfoOpen((v) => !v)}
          aria-expanded={railInfoOpen}
          title="查看信任阶梯说明"
        >
          {TRUST_STEPS.map((step, idx) => (
            <React.Fragment key={step.key}>
              {idx > 0 && (
                <span className={`lc4-rail-line ${step.state === 'todo' ? 'is-dashed' : 'is-solid'}`} aria-hidden="true" />
              )}
              <span className={`lc4-rail-node is-${step.state}`}>
                <span className="lc4-rail-dot" aria-hidden="true" />
                <span className="lc4-rail-label">{step.label}</span>
                {step.state === 'current' && <em className="lc4-rail-current-tag">当前</em>}
              </span>
            </React.Fragment>
          ))}
        </button>

        {railInfoOpen && (
          <div className="lc4-rail-popover" role="note">
            <p>做到一级，才会开启下一级。信任不靠打分，只靠每一次说到做到。</p>
            <span>「共担」与「托付」发生在真实合作开始之后。</span>
          </div>
        )}
      </div>

      {/* 640px Exclusive Sanctuary Card */}
      <section className={`lc4-sanctuary-card ${hostDimmed ? 'is-host-dimmed' : ''}`} aria-label="两人专属小时空">
        {/* Dual Revealed Avatars with 1px Emerald-to-Gold Hairline & Host Bead */}
        <div className="lc4-reveal-stage">
          <div className="lc4-person-col">
            <div className="lc4-squircle-avatar is-me">{getInitials(meName)}</div>
            <strong>{meName}</strong>
            <span>{meRole}</span>
          </div>

          <div className="lc4-host-thread" aria-hidden="true">
            <span className="lc4-host-hairline" />
            <span className="lc4-host-bead" />
          </div>

          <div className="lc4-person-col is-unfrost">
            <div className="lc4-squircle-avatar is-peer">{getInitials(moment.peer.name)}</div>
            <strong>{moment.peer.name}</strong>
            <span>{moment.peer.title}</span>
          </div>
        </div>

        {/* Neutral Opening Quote */}
        <p className="lc4-host-quote">
          「{ccIntro.neutralOpening}」
        </p>

        {/* Calendar Export + Native Privacy Hint */}
        <div className="lc4-host-meta-row">
          <button
            type="button"
            className="lc4-ics-btn"
            onClick={() => downloadMeetingIcs(ccIntro, sharedAgenda)}
          >
            <IconCalendar size={14} />
            <span>加进我的日历 (.ics)</span>
          </button>
          <span className="lc4-host-slot">{ccIntro.slot.label}</span>
        </div>
        <div className="lc4-native-privacy-hint">
          <IconMicOff size={13} />
          <span>原生通话 / 视频 / 线下直连 · 不旁听、不录音</span>
        </div>

        {/* Strict Separation A: Neutral Shared Agenda (Both Visible) */}
        <div className="lc4-shared-agenda">
          <div className="lc4-split-head">
            <span className="lc4-emerald-badge">
              <i aria-hidden="true" /> 双方共见
            </span>
            <span className="lc4-split-sub">中神只把真问题摆上桌</span>
          </div>
          <ol className="lc4-agenda-list">
            {sharedAgenda.map((q, idx) => (
              <li key={idx}>
                <span className="lc4-mono-idx">0{idx + 1}</span>
                <span>{q}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Explicit Dashed Isolation Barrier */}
        <div className="lc4-isolation-divider">
          <span>以下内容对方完全看不到</span>
        </div>

        {/* Strict Separation B: Private Twin Nudge Margin (Only Me Visible) */}
        <div className="lc4-private-margin">
          <div className="lc4-split-head">
            <span className="lc4-cobalt-lock-badge">
              <IconLock size={11} /> 仅你可见 · 你的分身提醒
            </span>
            {privateNudges.length < 3 && !addingNudge && (
              <button type="button" className="lc4-add-nudge-btn" onClick={() => setAddingNudge(true)}>
                + 自己加 1 条
              </button>
            )}
          </div>

          <ul className="lc4-nudge-list">
            {privateNudges.map((nudge) => (
              <li key={nudge.id}>
                <strong>{nudge.ifTrigger}</strong>，{nudge.thenAction}。
              </li>
            ))}
          </ul>

          {addingNudge && (
            <div className="lc4-nudge-editor">
              <input
                type="text"
                value={newIf}
                onChange={(e) => setNewIf(e.target.value)}
                placeholder="如果（例：对方追问排他期）"
              />
              <input
                type="text"
                value={newThen}
                onChange={(e) => setNewThen(e.target.value)}
                placeholder="就（例：先请他分享过往合作节奏）"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveNudge();
                  if (e.key === 'Escape') setAddingNudge(false);
                }}
              />
              <div className="lc4-nudge-editor-actions">
                <button type="button" className="lc4-text-ghost" onClick={() => setAddingNudge(false)}>取消</button>
                <button type="button" className="lc4-nudge-save-btn" onClick={handleSaveNudge}>存下来</button>
              </div>
            </div>
          )}

          <p className="lc4-nudge-ethics">这条提醒就算被对方看见也不难堪——只守底线，不教套路。</p>
        </div>
      </section>

      {/* Editorial Cotton-Paper Dated Promise Card (Final 10 minutes) */}
      {promiseVisible && (
        <section
          ref={promiseRef}
          className={`lc4-promise-paper ${mutualSealed ? 'is-sealed' : ''}`}
          aria-label="末 10 分钟带日期承诺卡"
        >
          <div className="lc4-paper-letterhead" aria-hidden="true" />
          <header className="lc4-promise-head">
            <span className="lc4-wait-amber-dot" aria-hidden="true" />
            <strong>距离结束还有 10 分钟 · 把今天的共识落成一件具体的事</strong>
          </header>

          <div className="lc4-promise-rows">
            {/* Row 1: What */}
            <div className="lc4-promise-row">
              <span className="lc4-promise-label">具体做什么</span>
              <div className="lc4-promise-value">
                {editingWhat && !mutualSealed ? (
                  <textarea
                    className="lc4-promise-edit-area"
                    value={promiseText}
                    rows={2}
                    autoFocus
                    onChange={(e) => onPromiseTextChange(e.target.value)}
                    onBlur={() => setEditingWhat(false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        setEditingWhat(false);
                      } else if (e.key === 'Escape') {
                        setEditingWhat(false);
                      }
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="lc4-promise-what-btn"
                    onClick={() => !mutualSealed && setEditingWhat(true)}
                  >
                    <span>{promiseText}</span>
                    {!mutualSealed && (
                      <span className="lc4-promise-edit-glyph" aria-hidden="true">
                        <IconEdit size={12} />
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Due Date */}
            <div className="lc4-promise-row">
              <span className="lc4-promise-label">约定兑现日期</span>
              <div className="lc4-promise-date-wrap">
                {dateInputOpen && !mutualSealed ? (
                  <input
                    type="date"
                    className="lc4-date-native"
                    autoFocus
                    onChange={(e) => {
                      if (e.target.value) {
                        const d = new Date(`${e.target.value}T18:00:00`);
                        if (!Number.isNaN(d.getTime())) onPromiseDueChange(d.toISOString());
                      }
                      setDateInputOpen(false);
                    }}
                    onBlur={() => setDateInputOpen(false)}
                  />
                ) : (
                  <button
                    type="button"
                    className="lc4-date-pill"
                    onClick={() => !mutualSealed && setDateInputOpen(true)}
                  >
                    {formatDueStamp(promiseDueIso)}
                  </button>
                )}

                {!mutualSealed && (
                  <div className="lc4-date-quick">
                    <button type="button" onClick={() => onPromiseDueChange(computeQuickDate('plus2').iso)}>+2天</button>
                    <button type="button" onClick={() => onPromiseDueChange(computeQuickDate('plus5').iso)}>+5天</button>
                    <button type="button" onClick={() => onPromiseDueChange(computeQuickDate('nextMon').iso)}>下周一</button>
                  </div>
                )}
              </div>
            </div>

            {/* Row 3: Gentle 24h check-in */}
            <div className="lc4-promise-row is-static">
              <span className="lc4-promise-label">到期后轻确认</span>
              <div className="lc4-promise-followup">
                <IconClock size={13} />
                <span>到期 24 小时后，中神会轻问双方一句是否按期推进</span>
              </div>
            </div>
          </div>

          <footer className="lc4-promise-footer">
            {mutualSealed ? (
              <div className="lc4-sealed-strip">
                <div className="lc4-sealed-main">
                  <span className="lc4-conclusion-check">
                    <IconCheck size={12} />
                  </span>
                  <strong>双方已记下 · {formatDueStamp(promiseDueIso).split(' · ')[0]} 兑现后 24 小时轻问一声进展</strong>
                </div>
                <div className="lc4-sealed-sigs">
                  <span>{meName} ✓ · {moment.peer.name} ✓</span>
                  <button type="button" className="lc4-text-ghost" onClick={exportPromiseText}>导出约定记录</button>
                </div>
              </div>
            ) : (
              <>
                <p className="lc4-promise-note">双方各自确认后才算记下 · 修改实时同步</p>
                <div className="lc4-promise-actions">
                  {!myPromiseConfirmed ? (
                    <button type="button" className="lc4-cta-obsidian lc4-promise-cta" onClick={onConfirmPromise}>
                      双方记下这条约定
                    </button>
                  ) : (
                    <button type="button" className="lc4-btn-waiting-stamp" disabled>
                      已等你确认 · 等待对方记下（{meName} ✓）
                    </button>
                  )}
                  <button type="button" className="lc4-text-ghost" onClick={onSkipPromise}>
                    这次先不定，留到下次聊
                  </button>
                </div>
              </>
            )}
          </footer>
        </section>
      )}

      {/* Closing 480px Resonance Card */}
      {resonanceVisible && (
        <section
          ref={resonanceRef}
          className={`lc4-resonance-card ${mutualLit ? 'is-mutual-lit' : ''}`}
          aria-label="散场共鸣"
        >
          {mutualLit ? (
            <>
              <div className="lc4-overlap-rings" aria-hidden="true">
                <span className="lc4-oring is-left" />
                <span className="lc4-oring is-right" />
              </div>
              <h3 className="lc4-res-lit-title">两个人都感觉到了那一刻。</h3>
              <p className="lc4-res-lit-sub">
                这段关系已留在你们的熟人名单里，下一次不用再重新破冰。
              </p>
              <div className="lc4-res-links">
                <button
                  type="button"
                  className="lc4-text-ghost"
                  onClick={() => promiseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                >
                  查看这次约定
                </button>
                <span aria-hidden="true">·</span>
                <button type="button" className="lc4-text-ghost" onClick={onBackHome}>
                  回到主空间
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="lc4-res-kicker">散场后 · 只留给你们两个人的一个问题</div>
              <h3 className="lc4-res-question">
                「这一次聊下来，有没有一刻，<br />觉得对方真的懂你？」
              </h3>
              <p className="lc4-res-hint">
                {myResonance === 'felt_it'
                  ? '已安静记下你的感受，等待对方轻答…'
                  : myResonance === 'talk_more'
                    ? '已记下，随时可以在熟人名单里再约，不会发尴尬通知。'
                    : '只有两个人都选「有那一刻」，才会同时温柔亮起'}
              </p>
              {!myResonance && (
                <div className="lc4-res-options">
                  <button
                    type="button"
                    className="lc4-res-pill is-yes"
                    onClick={() => onChooseResonance('felt_it')}
                  >
                    有那一刻
                  </button>
                  <button
                    type="button"
                    className="lc4-res-pill is-later"
                    onClick={() => onChooseResonance('talk_more')}
                  >
                    再多聊聊看
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
};
