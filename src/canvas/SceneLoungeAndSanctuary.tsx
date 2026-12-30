import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  downloadMeetingIcs,
  formatReadableDateTime,
  type FourDimensionJudgment,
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

const IconClock: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="8" cy="8" r="5.8" stroke="currentColor" strokeWidth="1.3" />
    <path d="M8 4.8v3.4l2.2 1.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconMail: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="2" y="3.5" width="12" height="9" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
    <path d="m2.5 4.3 5.5 4.2 5.5-4.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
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
          text: moment.shieldExplanation || '估值与排他条款已留给两位真人面谈。',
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

const BUBBLE_TOPIC_LABELS: Record<1 | 2 | 3 | 4, { my_twin: string; peer_twin: string }> = {
  1: { my_twin: '需求核对', peer_twin: '方向匹配' },
  2: { my_twin: '条件确认', peer_twin: '额度与周期' },
  3: { my_twin: '边界回应', peer_twin: '底线试探' },
  4: { my_twin: '准备事项', peer_twin: '会面议题' },
};

const KEY_HIGHLIGHT_RE = /(\$[\d.]+[MKB]?[–—-]\$?[\d.]+[MKB]?|\$[\d.]+[MKB]?|\d+\s*(?:分钟|天|周内?|个月|倍|人)|两周|3 周|6 个月|90 天|45 天排他窗口|北美试产|具身智能灵巧手|工业试产线|多模态推理|分层缓存|量化调度|投委会|估值预期|估值倍数底价|创始股权比例|客户名单|脱敏数据|脱敏留存)/g;

function renderHighlightedLine(text: string): React.ReactNode {
  const parts = text.split(KEY_HIGHLIGHT_RE);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <strong key={idx} className="lc4-b-key">
        {part}
      </strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    ),
  );
}

/* ──────────────────────────────────────────────────────────────
 * 1. Dual-Twin 4-Round Virtual Salon Theater (Scene 3)
 * ────────────────────────────────────────────────────────────── */

interface TwinLoungeTheaterProps {
  twinName: string;
  moment: MomentCardData;
  playKey: number;
  jumpToRound?: number | null;
  collapsed?: boolean;
  hideCollapsedBar?: boolean;
  onToggleCollapse?: () => void;
  onFinished: () => void;
  onScrollToDecision?: () => void;
}

export const TwinLoungeTheater: React.FC<TwinLoungeTheaterProps> = ({
  twinName,
  moment,
  playKey,
  jumpToRound,
  collapsed = false,
  hideCollapsedBar = false,
  onToggleCollapse,
  onFinished,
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
  const [scrollMask, setScrollMask] = useState<{ top: boolean; bottom: boolean }>({ top: false, bottom: false });
  const finishedCalledRef = useRef(false);
  const stepRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const streamRef = useRef<HTMLDivElement | null>(null);

  const updateScrollMask = () => {
    const el = streamRef.current;
    if (!el) return;
    const hasTop = el.scrollTop > 8;
    const hasBottom = el.scrollHeight - el.scrollTop - el.clientHeight > 8;
    setScrollMask((cur) => (cur.top === hasTop && cur.bottom === hasBottom ? cur : { top: hasTop, bottom: hasBottom }));
  };

  // Auto-scroll inner courtyard smoothly to newest message while playing
  useEffect(() => {
    if (!collapsed && streamRef.current) {
      streamRef.current.scrollTo({
        top: streamRef.current.scrollHeight,
        behavior: 'smooth',
      });
      window.setTimeout(updateScrollMask, 160);
    }
  }, [visibleCount, typingStep, collapsed]);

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
    if (collapsed && onToggleCollapse) {
      onToggleCollapse();
    }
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

  // Gracefully collapsed once 4 rounds finish (hidden when UnifiedContextCard owns the single header!)
  if (allDone && collapsed) {
    if (hideCollapsedBar) return null;
    return (
      <section className="lc4-salon-collapsed-bar" aria-label="双分身 4 轮深聊结论">
        <div className="lc4-scb-left">
          <span className="lc4-conclusion-check is-sm">
            <IconCheck size={11} />
          </span>
          <strong>双分身已聊透 4 轮</strong>
          <span className="lc4-scb-meta">守住底线 1 次 · {anonLabel}</span>
        </div>
        <div className="lc4-scb-actions">
          {onToggleCollapse && (
            <button type="button" className="lc4-cf-btn is-accent" onClick={onToggleCollapse}>
              展开看全部 4 轮对话 <IconChevronDown rotated={false} />
            </button>
          )}
          <button type="button" className="lc4-cf-btn" onClick={handleReplay}>
            <IconReplay size={12} />
            <span>重播</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className={`lc4-salon-shell ${allDone ? 'is-expanded-after-done' : ''}`} aria-label="双分身 4 轮虚拟会客厅">
      <div className="lc4-salon-court">
        {/* Dual-Avatar Facing Header */}
        <header className="lc4-salon-header">
          <div className="lc4-salon-stage-row">
            {/* Left: Peer Twin (Strictly anonymous frosted ring before mutual consent) */}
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

            {/* Right: My Twin */}
            <div className={`lc4-avatar-side is-me ${activeSpeaker === 'my_twin' ? 'is-speaking' : ''}`}>
              <div className="lc4-twin-ring is-cobalt">
                <div className="lc4-twin-core is-cobalt">{getInitials(twinName)}</div>
              </div>
              <div className="lc4-avatar-meta">
                <strong>{twinName}</strong>
                <span>你的分身</span>
              </div>
            </div>
          </div>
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

        {/* Live Dialogue Stream (bounded inner courtyard with custom thin scrollbar & soft edge mask) */}
        <div
          ref={streamRef}
          onScroll={updateScrollMask}
          className={`lc4-salon-stream is-bounded ${scrollMask.top ? 'has-fade-top' : ''} ${scrollMask.bottom ? 'has-fade-bottom' : ''}`}
          aria-live="polite"
        >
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
                      <IconShieldCheck size={16} draw={!reducedMotion} />
                    </div>
                    <div className="lc4-shield-body">
                      <div className="lc4-shield-headline">{moment.shieldHeadline || '触及底线 · 已拦截'}</div>
                      <p className="lc4-shield-desc">{step.text}</p>
                    </div>
                    <span className="lc4-shield-chip">已拦截</span>
                  </div>
                  <div className="lc4-shield-divider" />
                  <div className="lc4-shield-concerns">
                    <span className="lc4-concerns-lead">对方关注顾虑</span>
                    <div className="lc4-concerns-list">
                      {concerns.map((c) => (
                        <span key={c} className="lc4-concern-pill">
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            }

            const isMe = step.kind === 'my_twin';
            const topicTag = BUBBLE_TOPIC_LABELS[step.round][step.kind];
            return (
              <React.Fragment key={step.id}>
                {showRoundDivider && (
                  <div className={`lc4-round-divider ${step.round === 3 ? 'is-amber' : ''}`}>
                    <span>{ROUND_LABELS[step.round - 1].full}</span>
                  </div>
                )}
                <div
                  ref={(el) => {
                    stepRefs.current[step.id] = el;
                  }}
                  className={`lc4-msg-row ${isMe ? 'is-me' : 'is-peer'}`}
                >
                  <div className={`lc4-msg-avatar ${isMe ? 'is-me' : 'is-peer'}`} aria-hidden="true">
                    {isMe ? getInitials(twinName) : <IconLock size={11} />}
                  </div>
                  <div className={`lc4-bubble ${isMe ? 'is-me' : 'is-peer'}`}>
                    <div className="lc4-bubble-head">
                      <span className={`lc4-bubble-tag ${isMe ? 'is-me' : 'is-peer'}`}>{topicTag}</span>
                      <span className="lc4-bubble-idx">0{step.round}</span>
                    </div>
                    <p className="lc4-bubble-text">{renderHighlightedLine(step.text)}</p>
                  </div>
                </div>
              </React.Fragment>
            );
          })}

          {typingStep && typingStep.kind !== 'shield_card' && (
            <div className={`lc4-msg-row ${typingStep.kind === 'my_twin' ? 'is-me' : 'is-peer'}`}>
              <div className={`lc4-msg-avatar ${typingStep.kind === 'my_twin' ? 'is-me' : 'is-peer'}`} aria-hidden="true">
                {typingStep.kind === 'my_twin' ? getInitials(twinName) : <IconLock size={11} />}
              </div>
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
              <span>触及底线边界，正在拦截…</span>
            </div>
          )}
        </div>

        {/* Round 4 Emerald Conclusion Bar */}
        {allDone && (
          <footer className="lc4-salon-conclusion">
            <div className="lc4-conclusion-left">
              <span className="lc4-conclusion-check">
                <IconCheck size={12} />
              </span>
              <strong>双分身已聊透 4 轮 · 守住底线 1 次</strong>
            </div>
            {onToggleCollapse && (
              <button type="button" className="lc4-conclusion-link" onClick={onToggleCollapse}>
                收起看决策卡 ↑
              </button>
            )}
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
  outreachPhase?: 0 | 1 | 2 | 3;
  maskedPhone?: string;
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
  waitingMode,
  outreachPhase = 0,
  maskedPhone,
  selectedSlotId,
  onSelectSlot,
  onWantMeet,
  onPassAndNext,
  onEditIntent,
  busy = false,
  cardRef,
}) => {
  const [tzKey, setTzKey] = useState<TimezoneKey>('CST');
  const [tzMenuOpen, setTzMenuOpen] = useState(false);
  const [passOpen, setPassOpen] = useState(false);

  const selectedSlot = moment.proposedSlots.find((s) => s.id === selectedSlotId) || moment.proposedSlots[0];
  const slotDisplay = selectedSlot ? formatSlotWithTz(selectedSlot, tzKey) : { full: '推荐 20 分钟时段', short: '推荐时段' };

  const anonLabel = moment.anonymousRoleLabel || `${moment.peer.title} · 匿名`;
  const fourDimensions: FourDimensionJudgment = moment.fourDimensions || [
    {
      index: '01',
      title: '需求双向契合',
      verdict: '双向对路',
      headline: moment.commercialOverlap,
      evidence: '已完成需求与方向交叉核对。',
      detail: moment.commercialOverlap,
      tone: 'cobalt',
    },
    {
      index: '02',
      title: '决策权与真实路径',
      verdict: '本人拍板',
      headline: moment.openingBrief,
      evidence: '已排除非决策人与中间顾问。',
      detail: moment.openingBrief,
      tone: 'emerald',
    },
    {
      index: '03',
      title: '活跃窗口与推进节奏',
      verdict: '窗口正开',
      headline: moment.recentPublicFact || '近期活跃稳定',
      evidence: '反馈周期可控，适合近期安排 20 分钟初谈。',
      detail: moment.recentPublicFact || '近期活跃稳定，反馈周期可控。',
      tone: 'ink',
    },
    {
      index: '04',
      title: '风险排雷与底线核验',
      verdict: '底线已守',
      headline: '敏感条款已拦截',
      evidence: moment.shieldExplanation || '估值与条款已留给真人面谈。',
      detail: moment.shieldExplanation || '敏感估值与条款已提前拦截，留给真人当面确认。',
      tone: 'amber',
    },
  ];

  const notifyTargetLabel = maskedPhone ? maskedPhone : '站内消息与语音提醒';

  return (
    <div className="lc4-decision-wrap is-compact-fit" ref={cardRef}>
      <section className={`lc4-decision-card ${waitingMode ? 'is-waiting' : ''}`} aria-label="见面决策卡">
        {/* ① Recommended Peer Compact Header */}
        <div className="lc4-dec-block is-header-compact lc4-dec-identity">
          <div className="lc4-anon-squircle is-sm" aria-hidden="true">
            <span className="lc4-anon-glyph" />
            <span className="lc4-anon-lock-corner">
              <IconLock size={9} />
            </span>
          </div>
          <div className="lc4-dec-id-body">
            <div className="lc4-dec-id-top">
              <strong>{anonLabel}</strong>
              <span className="lc4-dec-reveal-pill">确认后揭晓姓名与联系</span>
            </div>
            <div className="lc4-dec-region">
              {moment.regionAndStage || moment.peer.city || '可直接上会拍板'}
              {moment.recentPublicFact && (
                <span className="lc4-dec-fact-inline"> · {moment.recentPublicFact.slice(0, 38)}{moment.recentPublicFact.length > 38 ? '…' : ''}</span>
              )}
            </div>
          </div>
        </div>

        {/* ② Four-Dimension Deep Judgment — 2×2 Swiss Hairline Grid */}
        <div className="lc4-dec-block is-grid-compact">
          <div className="lc4-dec-kicker-row">
            <span className="lc4-dec-kicker">四维度深度判断</span>
            <span className="lc4-dec-kicker-sub">基于背景与 4 轮对话</span>
          </div>
          <div className="lc4-4d-grid">
            {fourDimensions.map((dim) => (
              <article key={dim.index} className={`lc4-4d-tile is-${dim.tone}`}>
                <div className="lc4-4d-head">
                  <span className="lc4-4d-title">
                    <em>{dim.index}</em>
                    <strong>{dim.title}</strong>
                  </span>
                  <span className={`lc4-4d-verdict is-${dim.tone}`}>
                    <i className="lc4-4d-vdot" aria-hidden="true" />
                    {dim.verdict}
                  </span>
                </div>
                <p className="lc4-4d-headline">{dim.headline || dim.detail}</p>
                {dim.evidence && <p className="lc4-4d-evidence">{dim.evidence}</p>}
              </article>
            ))}
          </div>
        </div>

        {/* ③ Pinned Minimal Action Dock OR Live Automated Outreach Card */}
        {!waitingMode ? (
          <footer className="lc4-dec-dock is-compact-dock">
            <div className="lc4-slot-inline-row">
              <div className="lc4-slot-pills-compact">
                {moment.proposedSlots.map((slot) => {
                  const formatted = formatSlotWithTz(slot, tzKey);
                  const selected = slot.id === selectedSlotId;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      className={`lc4-slot-pill is-sm ${selected ? 'is-selected' : ''}`}
                      onClick={() => onSelectSlot(slot.id)}
                    >
                      {selected && <IconCheck size={12} />}
                      <span>{formatted.full}</span>
                    </button>
                  );
                })}
              </div>
              <div className="lc4-tz-wrap">
                <button type="button" className="lc4-tz-btn" onClick={() => setTzMenuOpen((v) => !v)}>
                  {TZ_OPTIONS.find((t) => t.key === tzKey)?.label} ▾
                </button>
                {tzMenuOpen && (
                  <div className="lc4-tz-menu is-up">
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

            <div className="lc4-dec-actions is-compact-actions">
              <button
                type="button"
                className="lc4-cta-obsidian lc4-dock-primary is-sm-cta"
                disabled={busy}
                onClick={() => selectedSlot && onWantMeet(selectedSlot)}
              >
                {busy ? '分身正在自动发信…' : `一键约见（${slotDisplay.short}）`}
              </button>
              <button
                type="button"
                className="lc4-btn-secondary is-sm-sec"
                disabled={busy}
                onClick={() => setPassOpen((v) => !v)}
              >
                换一位
              </button>
              <button type="button" className="lc4-text-ghost" onClick={onEditIntent}>
                改方向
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
          /* Automated Direct Outreach Live Status Card (ZERO copy-paste burden!) */
          <footer className="lc4-dec-dock lc4-outreach-dock" aria-live="polite">
            <div className="lc4-outreach-rail" aria-hidden="true">
              <div
                className="lc4-outreach-rail-fill"
                style={{
                  width:
                    outreachPhase >= 3
                      ? '100%'
                      : outreachPhase === 2
                        ? '68%'
                        : outreachPhase === 1
                          ? '36%'
                          : '12%',
                }}
              />
            </div>
            <div className="lc4-waiting-head">
              <div className="lc4-waiting-title">
                <span className="lc4-wait-emerald-dot" aria-hidden="true" />
                <strong>{outreachPhase >= 3 ? '对方已确认接受邀约 · 正在来电通知你' : '已自动发送邀约，等待对方确认'}</strong>
              </div>
              <span className="lc4-waiting-slot">预留 {slotDisplay.full}</span>
            </div>

            <ul className="lc4-outreach-steps">
              <li className={outreachPhase >= 1 ? 'is-done' : 'is-active'}>
                <span className="lc4-os-icon">
                  {outreachPhase >= 1 ? <IconCheck size={11} /> : <i className="lc4-os-pulse" />}
                </span>
                <span>已整理你的核心背景与会前 2 个对齐要点</span>
              </li>
              <li className={outreachPhase >= 2 ? 'is-done' : outreachPhase === 1 ? 'is-active' : 'is-pending'}>
                <span className="lc4-os-icon">
                  {outreachPhase >= 2 ? <IconCheck size={11} /> : outreachPhase === 1 ? <i className="lc4-os-pulse" /> : <i className="lc4-os-dot" />}
                </span>
                <span>已通过独立域邮件 + 公开渠道直接向对方发出邀约</span>
              </li>
              <li className={outreachPhase >= 3 ? 'is-done' : outreachPhase === 2 ? 'is-active' : 'is-pending'}>
                <span className="lc4-os-icon">
                  {outreachPhase >= 3 ? <IconCheck size={11} /> : outreachPhase === 2 ? <i className="lc4-os-pulse" /> : <i className="lc4-os-dot" />}
                </span>
                <span>
                  {outreachPhase >= 3
                    ? `对方已点头锁定 ${slotDisplay.short}，分身正在发起语音来电与消息通知`
                    : `正在等待对方确认时间，一旦点头将立刻向 ${notifyTargetLabel} 发起语音来电与消息通知`}
                </span>
              </li>
            </ul>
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
  const [copiedEmail, setCopiedEmail] = useState(false);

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

        {/* Confirmed Time & Unlocked Direct Contact Strip */}
        <div className="lc4-confirmed-dossier">
          <div className="lc4-cd-item">
            <span className="lc4-cd-label">已确认见面时间</span>
            <strong className="lc4-cd-value is-emerald">
              {formatReadableDateTime(ccIntro.slot.iso)}（{ccIntro.slot.durationMin || 20} 分钟）
            </strong>
          </div>
          <div className="lc4-cd-item">
            <span className="lc4-cd-label">已解锁对方身份与直连方式</span>
            <div className="lc4-cd-peer">
              <strong>{moment.peer.name} · {moment.peer.title}</strong>
              <span>{moment.peer.org}{moment.peer.city ? ` · ${moment.peer.city}` : ''}</span>
            </div>
            {ccIntro.peerEmail && (
              <div className="lc4-cd-contact-row">
                <span className="lc4-cd-email">
                  <IconMail size={12} />
                  {ccIntro.peerEmail}
                </span>
                <button
                  type="button"
                  className="lc4-copy-mini-link"
                  onClick={() => {
                    navigator.clipboard?.writeText(ccIntro.peerEmail || '').catch(() => {});
                    setCopiedEmail(true);
                    window.setTimeout(() => setCopiedEmail(false), 1800);
                  }}
                >
                  {copiedEmail ? '已复制' : '复制邮箱'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Calendar Export */}
        <div className="lc4-host-meta-row">
          <button
            type="button"
            className="lc4-ics-btn"
            onClick={() => downloadMeetingIcs(ccIntro, sharedAgenda)}
          >
            <IconCalendar size={14} />
            <span>加进日历 (.ics)</span>
          </button>
          <span className="lc4-host-slot">{ccIntro.peerContactChannel || '日历与直连信息已同步'}</span>
        </div>

        {/* Strict Separation A: Neutral Shared Agenda (Both Visible) */}
        <div className="lc4-shared-agenda">
          <div className="lc4-split-head">
            <span className="lc4-emerald-badge">
              <i aria-hidden="true" /> 双方议题
            </span>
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
              <IconLock size={11} /> 私密提醒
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
                <span>到期 24 小时后提醒确认进展</span>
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
              <div className="lc4-promise-actions">
                {!myPromiseConfirmed ? (
                  <button type="button" className="lc4-cta-obsidian lc4-promise-cta" onClick={onConfirmPromise}>
                    确认约定
                  </button>
                ) : (
                  <button type="button" className="lc4-btn-waiting-stamp" disabled>
                    等待对方确认（{meName} ✓）
                  </button>
                )}
                <button type="button" className="lc4-text-ghost" onClick={onSkipPromise}>
                  跳过
                </button>
              </div>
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
                    ? '已记下，随时可在熟人名单里再约。'
                    : '双方同时选择「有那一刻」后显现'}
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
