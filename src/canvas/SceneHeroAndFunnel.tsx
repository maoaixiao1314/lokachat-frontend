import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  STARTER_SCENARIOS,
  type EliminatedSample,
  type FunnelStats,
  type LivingIntentSignal,
  type StarterScenario,
} from './canvasApi';

/* ── Minimalist inline icons (1.5px stroke) ── */
const IconLock: React.FC<{ size?: number; className?: string }> = ({ size = 13, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path
      d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.8 7h8.4c.55 0 1 .45 1 1v4.8c0 .55-.45 1-1 1H3.8c-.55 0-1-.45-1-1V8c0-.55.45-1 1-1Z"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconShield: React.FC<{ size?: number; className?: string }> = ({ size = 13, className }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path
      d="M8 1.8 2.8 4v3.9c0 3.25 2.2 5.6 5.2 6.4 3-.8 5.2-3.15 5.2-6.4V4L8 1.8Z"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />
    <path d="m5.8 8.1 1.5 1.5 3-3.1" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconMic: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="5.5" y="1.8" width="5" height="8" rx="2.5" stroke="currentColor" strokeWidth="1.4" />
    <path d="M3.2 7.8a4.8 4.8 0 0 0 9.6 0M8 12.6v1.9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const IconEdit: React.FC<{ size?: number }> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M11.3 2.5 13.5 4.7l-7.8 7.8-2.9.7.7-2.9 7.8-7.8Z"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
);

const IconTinyCaret: React.FC<{ open?: boolean }> = ({ open }) => (
  <svg
    width={6}
    height={6}
    viewBox="0 0 8 6"
    fill="none"
    className={`lc4-ml-caret-svg ${open ? 'is-open' : ''}`}
    aria-hidden="true"
  >
    <path d="M1.2 1.8 4 4.6l2.8-2.8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconChevronDown: React.FC<{ rotated?: boolean }> = ({ rotated }) => (
  <svg
    width={12}
    height={12}
    viewBox="0 0 16 16"
    fill="none"
    style={{ transform: rotated ? 'rotate(180deg)' : 'none', transition: 'transform 220ms cubic-bezier(0.22,1,0.36,1)' }}
    aria-hidden="true"
  >
    <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/* ──────────────────────────────────────────────────────────────
 * 1. Hero Scene (Scene 1 · Zero-scroll flagship porcelain screen)
 * ────────────────────────────────────────────────────────────── */

export interface HeroBlanks {
  target: string;
  condition: string;
  background: string;
  exclude: string;
}

export function composePromptFromBlanks(blanks: HeroBlanks): string {
  return `我想找${blanks.target}，条件是${blanks.condition}，背景优先${blanks.background}，绝不找${blanks.exclude}`;
}

const BLANK_CONFIG: Array<{
  key: keyof HeroBlanks;
  prefix: string;
  label: string;
  placeholder: string;
  suggestions: string[];
}> = [
  {
    key: 'target',
    prefix: '我想找',
    label: '想找谁',
    placeholder: '输入你想见的角色…',
    suggestions: [
      '具身智能领投合伙人',
      'AI Agent 创始 CTO',
      '垂直 SaaS 战略买方',
      '北美硬件渠道负责人',
      '出海供应链产业合伙人',
    ],
  },
  {
    key: 'condition',
    prefix: '，条件是',
    label: '核心条件',
    placeholder: '输入硬条件…',
    suggestions: [
      '单笔 $3M–$5M 能直接上会',
      '愿意 0-1 全职共创',
      '自有现金池可直接交割',
      '2 周内能给出明确反馈',
      '可接受联合领投推进',
    ],
  },
  {
    key: 'background',
    prefix: '，背景优先',
    label: '优先背景',
    placeholder: '输入优先履历…',
    suggestions: [
      '投过北美硬件量产',
      '带过 20 人以上推理引擎团队',
      '有出海制造软件并购史',
      '近 6 个月仍在活跃出手',
      '熟悉工业落地与售后渠道',
    ],
  },
  {
    key: 'exclude',
    prefix: '，绝不找',
    label: '绝不找谁',
    placeholder: '输入排除对象…',
    suggestions: [
      'FA 中介和纯小额跟投',
      '猎头中介和纯兼职顾问',
      '纯通道 FA 和无资金空壳方',
      '无最终拍板权的中间人',
      '已投同赛道直接竞品方',
    ],
  },
];

const LIVE_PULSE_ITEMS = [
  {
    time: '刚刚',
    text: '旧金山与上海两位分身聊完 4 轮，已确认周四 10:00 见面',
  },
  {
    time: '2 分钟前',
    text: '平行试探 128 位候选人，自动筛掉 127 位并锁定 1 位领投合伙人',
  },
  {
    time: '5 分钟前',
    text: '第 3 轮触发底线护盾，守住估值区间后完成双方约见',
  },
  {
    time: '8 分钟前',
    text: 'Claude 助手通过 MCP 委派分身，完成 1 位 AI 创始 CTO 排雷',
  },
] as const;

const LiveActivityPulseBar: React.FC = () => {
  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);
  const [index, setIndex] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (reducedMotion) return;
    let fadeTimer = 0;
    const interval = window.setInterval(() => {
      setFading(true);
      fadeTimer = window.setTimeout(() => {
        setIndex((prev) => (prev + 1) % LIVE_PULSE_ITEMS.length);
        setFading(false);
      }, 240);
    }, 4200);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(fadeTimer);
    };
  }, [reducedMotion]);

  const current = LIVE_PULSE_ITEMS[index];

  return (
    <div className="lc4-live-pulse-bar" role="status" aria-live="polite" aria-label="平行网络实时动态">
      <div className="lc4-lp-left">
        <span className="lc4-lp-avatars" aria-hidden="true">
          <i className="a1">L</i>
          <i className="a2">H</i>
          <i className="a3" />
        </span>
        <span className="lc4-lp-status">
          <i className="lc4-lp-live-dot" aria-hidden="true" />
          <span>平行网络实时运行中</span>
        </span>
      </div>
      <span className="lc4-lp-sep" aria-hidden="true" />
      <div className={`lc4-lp-ticker ${fading ? 'is-fading' : ''}`}>
        <span className="lc4-lp-time">{current.time}</span>
        <span className="lc4-lp-dot-sep" aria-hidden="true">·</span>
        <span className="lc4-lp-text">{current.text}</span>
      </div>
    </div>
  );
};

interface HeroSceneProps {
  twinName: string;
  onTwinNameChange: (name: string) => void;
  contextNote: string;
  onContextNoteChange: (note: string) => void;
  blanks: HeroBlanks;
  onBlanksChange: (next: HeroBlanks) => void;
  inputValue: string;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  isListening: boolean;
  onToggleVoice: () => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  exiting?: boolean;
  busy?: boolean;
}

export const HeroScene: React.FC<HeroSceneProps> = ({
  twinName,
  onTwinNameChange,
  contextNote,
  onContextNoteChange,
  blanks,
  onBlanksChange,
  inputValue,
  onInputChange,
  onSubmit,
  isListening,
  onToggleVoice,
  textareaRef,
  exiting = false,
  busy = false,
}) => {
  const [editingTwinName, setEditingTwinName] = useState(false);
  const [twinNameDraft, setTwinNameDraft] = useState(twinName);
  const [contextOpen, setContextOpen] = useState(false);
  const [composerFocused, setComposerFocused] = useState(false);
  const [composerMode, setComposerMode] = useState<'madlibs' | 'freeform'>('madlibs');
  const [openBlankKey, setOpenBlankKey] = useState<keyof HeroBlanks | null>(null);
  const [customBlankDraft, setCustomBlankDraft] = useState('');
  const twinInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const customBlankInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTwinNameDraft(twinName);
  }, [twinName]);

  useEffect(() => {
    if (editingTwinName) {
      window.setTimeout(() => twinInputRef.current?.select(), 20);
    }
  }, [editingTwinName]);

  useEffect(() => {
    if (openBlankKey) {
      window.setTimeout(() => customBlankInputRef.current?.focus(), 20);
    }
  }, [openBlankKey]);

  // Close inline blank popover on outside click or Escape
  useEffect(() => {
    if (!openBlankKey) return;
    const onMouseDown = (e: MouseEvent) => {
      if (composerRef.current && !composerRef.current.contains(e.target as Node)) {
        setOpenBlankKey(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenBlankKey(null);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openBlankKey]);

  // Auto-grow textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el || composerMode !== 'freeform') return;
    el.style.height = 'auto';
    const nextH = Math.min(Math.max(el.scrollHeight, 56), 168);
    el.style.height = `${nextH}px`;
  }, [inputValue, textareaRef, composerMode]);

  const commitTwinName = () => {
    const trimmed = twinNameDraft.trim();
    onTwinNameChange(trimmed || '我的分身');
    setEditingTwinName(false);
  };

  const applyBlankValue = (key: keyof HeroBlanks, rawVal: string) => {
    const clean = rawVal.trim();
    if (!clean) return;
    const nextBlanks = { ...blanks, [key]: clean };
    onBlanksChange(nextBlanks);
    onInputChange(composePromptFromBlanks(nextBlanks));
    setCustomBlankDraft('');
    setOpenBlankKey(null);
  };

  const applyStarter = (scenario: StarterScenario) => {
    onBlanksChange({ ...scenario.blanks });
    onInputChange(scenario.prompt);
    setOpenBlankKey(null);
    if (composerMode === 'freeform') {
      window.setTimeout(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(scenario.prompt.length, scenario.prompt.length);
        }
      }, 30);
    }
  };

  const canSend = inputValue.trim().length > 0 && !busy;

  return (
    <section className={`lc4-hero ${exiting ? 'is-exiting' : ''}`} aria-label="首屏">
      {/* Eyebrow */}
      <div className="lc4-hero-eyebrow">
        <span className="lc4-eyebrow-dot" aria-hidden="true" />
        <span>私人分身 · 替你先聊再见</span>
      </div>

      {/* Exact 2-line H1 */}
      <h1 className="lc4-hero-title">
        <span className="lc4-hero-line">别再刷列表、发冷消息。</span>
        <span className="lc4-hero-line">
          让分身替你先聊透 <span className="lc4-num">100</span> 人，只留最该见的那{' '}
          <span className="lc4-hero-highlight">
            <span className="lc4-num">1</span> 位
          </span>
          。
        </span>
      </h1>

      {/* Concise 1-line subtitle */}
      <p className="lc4-hero-sub">
        先平行试探排雷；<strong>双方都点头</strong>，真人才交换联系。
      </p>

      {/* Architectural SVG Flow Diagram (Desktop 760x112) */}
      <div
        className="lc4-hero-flow-wrap lc4-desktop-only"
        aria-label="流程示意：你派出分身平行试探多人并筛掉不合适者，仅留 1 位对方分身深聊 4 轮，双方点头后真人见面"
      >
        <svg className="lc4-hero-flow-svg" viewBox="0 0 760 112" width="100%" height="112" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="lc4TrunkGrad" x1="188" y1="46" x2="506" y2="46" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2563EB" />
              <stop offset="82%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#147A5B" />
            </linearGradient>
            <linearGradient id="lc4FadeBranchTop" x1="188" y1="46" x2="434" y2="14" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#181715" stopOpacity="0.16" />
              <stop offset="70%" stopColor="#181715" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#B45309" stopOpacity="0.45" />
            </linearGradient>
            <filter id="lc4SoftDotGlow" x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Far horizon dashed lines */}
          <g stroke="currentColor" strokeOpacity="0.08" strokeWidth="1" strokeDasharray="2 4" className="lc4-svg-ink">
            <path d="M 188 46 C 232 42, 244 8, 294 8" />
            <path d="M 188 46 C 232 50, 244 84, 294 84" />
          </g>

          {/* 6 parallel exploration branches fading out */}
          <g className="lc4-flow-branches" strokeLinecap="round">
            <path className="lc4-branch b-1" d="M 188 46 C 242 46, 256 12, 344 12" stroke="url(#lc4FadeBranchTop)" strokeWidth="1" strokeDasharray="3 3" />
            <path className="lc4-branch b-1" d="M 188 46 C 242 46, 256 80, 344 80" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" strokeDasharray="3 3" />
            <path className="lc4-branch b-2" d="M 188 46 C 248 46, 272 20, 396 19" stroke="currentColor" strokeOpacity="0.17" strokeWidth="1.1" />
            <path className="lc4-branch b-2" d="M 188 46 C 248 46, 272 72, 396 73" stroke="currentColor" strokeOpacity="0.17" strokeWidth="1.1" />
            <path className="lc4-branch b-3" d="M 188 46 C 254 46, 286 24, 434 24" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.1" />
            <path className="lc4-branch b-3" d="M 188 46 C 254 46, 286 68, 434 68" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.1" />
          </g>

          {/* Elimination tiny marks */}
          <g className="lc4-fade-marks" stroke="#B45309" strokeOpacity="0.58" strokeWidth="1.2" strokeLinecap="round">
            <path d="M 347 9.5 L 352 14.5 M 352 9.5 L 347 14.5" />
            <path d="M 347 77.5 L 352 82.5 M 352 77.5 L 347 82.5" />
            <circle cx="399" cy="19" r="2" className="lc4-svg-surface-fill" stroke="#B45309" strokeOpacity="0.5" />
            <circle cx="399" cy="73" r="2" className="lc4-svg-surface-fill" stroke="#B45309" strokeOpacity="0.5" />
            <circle cx="437" cy="24" r="2.2" fill="#B45309" fillOpacity="0.45" stroke="none" />
            <circle cx="437" cy="68" r="2.2" fill="#B45309" fillOpacity="0.45" stroke="none" />
          </g>

          {/* Main trunk base & soft halo */}
          <line x1="65" y1="46" x2="156" y2="46" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.4" className="lc4-svg-ink" />
          <line x1="188" y1="46" x2="506" y2="46" stroke="#2563EB" strokeOpacity="0.12" strokeWidth="6" strokeLinecap="round" />
          <line className="lc4-flow-trunk" x1="188" y1="46" x2="506" y2="46" stroke="url(#lc4TrunkGrad)" strokeWidth="2" strokeLinecap="round" />

          {/* Before / after unlock */}
          <line x1="532" y1="46" x2="596" y2="46" stroke="#147A5B" strokeOpacity="0.35" strokeWidth="1.4" strokeDasharray="3 3" />
          <line className="lc4-flow-unlock" x1="620" y1="46" x2="682" y2="46" stroke="#147A5B" strokeWidth="2" strokeLinecap="round" />

          {/* Flowing GPU pulse particles — hidden at opacity 0 until animateMotion activates */}
          <circle cx="-20" cy="-20" r="2.4" fill="currentColor" opacity="0" className="lc4-svg-ink lc4-motion-dot">
            <animateMotion dur="5.2s" repeatCount="indefinite" keyTimes="0;0.14;1" calcMode="linear" path="M 65 46 L 156 46" />
            <animate attributeName="opacity" values="0;0.55;0.55;0;0" keyTimes="0;0.04;0.12;0.15;1" dur="5.2s" repeatCount="indefinite" />
          </circle>
          <circle cx="-20" cy="-20" r="2" fill="#2563EB" opacity="0" className="lc4-motion-dot">
            <animateMotion dur="5.2s" repeatCount="indefinite" begin="0.72s" path="M 188 46 C 248 46, 272 20, 396 19" />
            <animate attributeName="opacity" values="0;0.65;0;0" keyTimes="0;0.12;0.30;1" dur="5.2s" repeatCount="indefinite" begin="0.72s" />
          </circle>
          <circle cx="-20" cy="-20" r="2" fill="#2563EB" opacity="0" className="lc4-motion-dot">
            <animateMotion dur="5.2s" repeatCount="indefinite" begin="0.86s" path="M 188 46 C 254 46, 286 68, 434 68" />
            <animate attributeName="opacity" values="0;0.65;0;0" keyTimes="0;0.12;0.32;1" dur="5.2s" repeatCount="indefinite" begin="0.86s" />
          </circle>
          <circle cx="-20" cy="-20" r="3" fill="#2563EB" opacity="0" filter="url(#lc4SoftDotGlow)" className="lc4-motion-dot">
            <animateMotion
              dur="5.2s"
              repeatCount="indefinite"
              path="M 188 46 L 506 46"
              keyPoints="0;0;1;1"
              keyTimes="0;0.15;0.66;1"
              calcMode="spline"
              keySplines="0 0 1 1; 0.22 1 0.36 1; 0 0 1 1"
            />
            <animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;0.14;0.18;0.64;0.68;1" dur="5.2s" repeatCount="indefinite" />
          </circle>
          <circle cx="-20" cy="-20" r="2.8" fill="#147A5B" opacity="0" filter="url(#lc4SoftDotGlow)" className="lc4-motion-dot">
            <animateMotion
              dur="5.2s"
              repeatCount="indefinite"
              path="M 620 46 L 682 46"
              keyPoints="0;0;1;1"
              keyTimes="0;0.68;0.88;1"
              calcMode="spline"
              keySplines="0 0 1 1; 0.22 1 0.36 1; 0 0 1 1"
            />
            <animate attributeName="opacity" values="0;0;1;0.9;0" keyTimes="0;0.67;0.71;0.86;0.92" dur="5.2s" repeatCount="indefinite" />
          </circle>

          {/* Center porcelain pill */}
          <g>
            <rect x="292" y="34" width="108" height="24" rx="12" className="lc4-svg-surface-fill" stroke="#2563EB" strokeOpacity="0.26" strokeWidth="1" />
            <text x="346" y="49.5" textAnchor="middle" fill="#2563EB" fontSize="10.5" fontWeight="500" letterSpacing="0.01em">
              4 轮先聊 · 留 1 位
            </text>
          </g>

          {/* Emerald padlock core */}
          <g transform="translate(608, 46)">
            <circle r="11" className="lc4-svg-surface-fill" stroke="#147A5B" strokeOpacity="0.3" strokeWidth="1" />
            <path d="M -3.5 -1 V -3.2 A 3.5 3.5 0 0 1 3.5 -3.2 V -1" stroke="#147A5B" strokeWidth="1.2" strokeLinecap="round" />
            <rect x="-4.5" y="-1" width="9" height="6.2" rx="1.6" fill="#147A5B" fillOpacity="0.16" stroke="#147A5B" strokeWidth="1.1" />
          </g>

          {/* 4 primary nodes */}
          <g transform="translate(56, 46)">
            <circle r="11" fill="none" stroke="currentColor" strokeOpacity="0.09" strokeWidth="1" className="lc4-svg-ink" />
            <circle r="5.5" className="lc4-svg-surface-fill lc4-svg-ink-stroke" strokeWidth="1.6" />
          </g>
          <g transform="translate(174, 46)">
            <circle className="lc4-pulse-ring" r="16" fill="#2563EB" fillOpacity="0.08" />
            <circle r="11" className="lc4-svg-surface-fill" stroke="#2563EB" strokeOpacity="0.35" strokeWidth="1.2" />
            <circle r="5" fill="#2563EB" />
          </g>
          <g transform="translate(518, 46)">
            <circle r="16" fill="#147A5B" fillOpacity="0.07" />
            <circle r="11" className="lc4-svg-surface-fill" stroke="#147A5B" strokeOpacity="0.36" strokeWidth="1.2" />
            <circle r="4.8" fill="#147A5B" />
          </g>
          <g transform="translate(698, 46)">
            <circle cx="-5.5" cy="0" r="6.2" className="lc4-svg-ink-fill lc4-svg-surface-stroke" strokeWidth="1.8" />
            <circle cx="5.5" cy="0" r="6.2" fill="#147A5B" className="lc4-svg-surface-stroke" strokeWidth="1.8" />
          </g>

          {/* Baseline labels (y = 99) */}
          <g fontSize="11" fontFamily="inherit">
            <text x="56" y="99" textAnchor="middle" className="lc4-svg-muted-text">你</text>
            <text x="174" y="99" textAnchor="middle" fill="#2563EB" fontWeight="500">你的分身</text>
            <text x="518" y="99" textAnchor="middle" fill="#147A5B" fontWeight="500">1 位对方分身</text>
            <text x="698" y="99" textAnchor="middle" className="lc4-svg-ink-text" fontWeight="500">真人见面</text>
          </g>
        </svg>
      </div>

      {/* Mobile simplified SVG Flow Diagram (342x108) */}
      <div className="lc4-hero-flow-mobile lc4-mobile-only" aria-hidden="true">
        <svg viewBox="0 0 342 108" width="100%" height="96" fill="none" xmlns="http://www.w3.org/2000/svg">
          <g stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" strokeDasharray="3 3" className="lc4-svg-ink">
            <path d="M 86 44 C 118 44, 128 14, 186 14" />
            <path d="M 86 44 C 118 44, 128 74, 186 74" />
            <path d="M 86 44 C 124 44, 144 24, 206 24" />
            <path d="M 86 44 C 124 44, 144 64, 206 64" />
          </g>
          <g stroke="#B45309" strokeOpacity="0.55" strokeWidth="1.2" strokeLinecap="round">
            <path d="M 188 12 L 192 16 M 192 12 L 188 16" />
            <path d="M 188 72 L 192 76 M 192 72 L 188 76" />
            <circle cx="209" cy="24" r="2" fill="#B45309" fillOpacity="0.5" stroke="none" />
            <circle cx="209" cy="64" r="2" fill="#B45309" fillOpacity="0.5" stroke="none" />
          </g>
          <line x1="34" y1="44" x2="72" y2="44" stroke="currentColor" strokeOpacity="0.24" strokeWidth="1.4" className="lc4-svg-ink" />
          <line x1="90" y1="44" x2="232" y2="44" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" />
          <line x1="248" y1="44" x2="278" y2="44" stroke="#147A5B" strokeOpacity="0.4" strokeWidth="1.3" strokeDasharray="3 3" />
          <line x1="286" y1="44" x2="306" y2="44" stroke="#147A5B" strokeWidth="2" strokeLinecap="round" />
          <rect x="122" y="32" width="72" height="24" rx="12" className="lc4-svg-surface-fill" stroke="#2563EB" strokeOpacity="0.28" strokeWidth="1" />
          <text x="158" y="47.5" textAnchor="middle" fill="#2563EB" fontSize="10" fontWeight="500">4轮 · 留1</text>
          <circle cx="26" cy="44" r="5" className="lc4-svg-surface-fill lc4-svg-ink-stroke" strokeWidth="1.5" />
          <circle cx="82" cy="44" r="9" className="lc4-svg-surface-fill" stroke="#2563EB" strokeOpacity="0.35" strokeWidth="1.2" />
          <circle cx="82" cy="44" r="4.2" fill="#2563EB" />
          <circle cx="240" cy="44" r="9" className="lc4-svg-surface-fill" stroke="#147A5B" strokeOpacity="0.36" strokeWidth="1.2" />
          <circle cx="240" cy="44" r="4" fill="#147A5B" />
          <g transform="translate(274, 44)">
            <circle r="8.5" className="lc4-svg-surface-fill" stroke="#147A5B" strokeOpacity="0.3" strokeWidth="1" />
            <rect x="-3.4" y="-0.6" width="6.8" height="4.8" rx="1.2" fill="#147A5B" fillOpacity="0.18" stroke="#147A5B" strokeWidth="1" />
            <path d="M -2.5 -0.6 V -2.2 A 2.5 2.5 0 0 1 2.5 -2.2 V -0.6" stroke="#147A5B" strokeWidth="1" strokeLinecap="round" />
          </g>
          <circle cx="309" cy="44" r="5" className="lc4-svg-ink-fill lc4-svg-surface-stroke" strokeWidth="1.5" />
          <circle cx="318" cy="44" r="5" fill="#147A5B" className="lc4-svg-surface-stroke" strokeWidth="1.5" />
          <g fontSize="10.5" fontFamily="inherit">
            <text x="26" y="96" textAnchor="middle" className="lc4-svg-muted-text">你</text>
            <text x="82" y="96" textAnchor="middle" fill="#2563EB" fontWeight="500">分身</text>
            <text x="240" y="96" textAnchor="middle" fill="#147A5B" fontWeight="500">1 位</text>
            <text x="313" y="96" textAnchor="middle" className="lc4-svg-ink-text" fontWeight="500">见面</text>
          </g>
        </svg>
      </div>

      {/* Centered White Main Composer */}
      <div
        ref={composerRef}
        className={`lc4-hero-composer ${composerFocused || openBlankKey ? 'is-focused' : ''}`}
      >
        <div className="lc4-composer-top">
          <div className="lc4-composer-top-left">
            {editingTwinName ? (
              <input
                ref={twinInputRef}
                type="text"
                className="lc4-twin-name-input"
                value={twinNameDraft}
                maxLength={14}
                aria-label="修改分身名字"
                onChange={(e) => setTwinNameDraft(e.target.value)}
                onBlur={commitTwinName}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitTwinName();
                  } else if (e.key === 'Escape') {
                    setTwinNameDraft(twinName);
                    setEditingTwinName(false);
                  }
                }}
              />
            ) : (
              <button
                type="button"
                className="lc4-twin-pill"
                onClick={() => setEditingTwinName(true)}
                title="点击修改分身名字"
              >
                <span className="lc4-twin-dot" aria-hidden="true" />
                <span>{twinName}</span>
                <IconEdit size={11} />
              </button>
            )}
            <button
              type="button"
              className="lc4-context-toggle"
              onClick={() => setContextOpen((v) => !v)}
            >
              {contextOpen ? '收起背景' : contextNote.trim() ? '背景 ✎' : '+ 背景'}
            </button>
          </div>

          <div className="lc4-mode-seg" role="group" aria-label="输入模式">
            <button
              type="button"
              className={`lc4-mode-seg-btn ${composerMode === 'madlibs' ? 'is-active' : ''}`}
              aria-pressed={composerMode === 'madlibs'}
              onClick={() => {
                setOpenBlankKey(null);
                setComposerMode('madlibs');
              }}
            >
              填空
            </button>
            <button
              type="button"
              className={`lc4-mode-seg-btn ${composerMode === 'freeform' ? 'is-active' : ''}`}
              aria-pressed={composerMode === 'freeform'}
              onClick={() => {
                setOpenBlankKey(null);
                setComposerMode('freeform');
                if (!inputValue.trim()) {
                  onInputChange(composePromptFromBlanks(blanks));
                }
                window.setTimeout(() => textareaRef.current?.focus(), 20);
              }}
            >
              自由输入
            </button>
          </div>
        </div>

        {contextOpen && (
          <div className="lc4-context-row">
            <input
              type="text"
              className="lc4-context-input"
              value={contextNote}
              onChange={(e) => onContextNoteChange(e.target.value)}
              placeholder="可选：补充你的当前阶段、一句话简介或公开链接…"
              onFocus={() => setComposerFocused(true)}
              onBlur={() => setComposerFocused(false)}
            />
            <span className="lc4-context-hint">结合你的背景生成四维度判断</span>
          </div>
        )}

        {composerMode === 'madlibs' ? (
          <div className="lc4-madlibs-area" aria-label="填空引导寻人句">
            <p className="lc4-madlibs-sentence">
              {BLANK_CONFIG.map((cfg) => {
                const isOpen = openBlankKey === cfg.key;
                const val = blanks[cfg.key];
                return (
                  <React.Fragment key={cfg.key}>
                    <span className="lc4-ml-text">{cfg.prefix}</span>
                    <span className="lc4-ml-anchor">
                      <button
                        type="button"
                        className={`lc4-ml-pill ${isOpen ? 'is-open' : ''} ${cfg.key === 'exclude' ? 'is-exclude' : ''}`}
                        aria-expanded={isOpen}
                        onClick={() => {
                          setCustomBlankDraft(val);
                          setOpenBlankKey((cur) => (cur === cfg.key ? null : cfg.key));
                        }}
                      >
                        <span>{val}</span>
                        <IconTinyCaret open={isOpen} />
                      </button>

                      {isOpen && (
                        <div className="lc4-ml-popover" role="dialog" aria-label={`选择${cfg.label}`}>
                          <div className="lc4-ml-pop-title">{cfg.label}</div>
                          <div className="lc4-ml-chips">
                            {cfg.suggestions.map((sug) => (
                              <button
                                key={sug}
                                type="button"
                                className={`lc4-ml-chip ${sug === val ? 'is-selected' : ''}`}
                                onClick={() => applyBlankValue(cfg.key, sug)}
                              >
                                {sug}
                              </button>
                            ))}
                          </div>
                          <div className="lc4-ml-custom-row">
                            <input
                              ref={customBlankInputRef}
                              type="text"
                              className="lc4-ml-custom-input"
                              value={customBlankDraft}
                              placeholder={cfg.placeholder}
                              onChange={(e) => setCustomBlankDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  applyBlankValue(cfg.key, customBlankDraft);
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="lc4-ml-custom-ok"
                              onClick={() => applyBlankValue(cfg.key, customBlankDraft)}
                            >
                              填入
                            </button>
                          </div>
                        </div>
                      )}
                    </span>
                  </React.Fragment>
                );
              })}
            </p>
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            className="lc4-composer-textarea"
            value={inputValue}
            onChange={(e) => onInputChange(e.target.value)}
            onFocus={() => setComposerFocused(true)}
            onBlur={() => setComposerFocused(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (canSend) onSubmit();
              }
            }}
            placeholder="说说你想见谁、想聊什么事，以及绝不想见的人…"
            rows={2}
          />
        )}

        <div className="lc4-composer-actions">
          <span className="lc4-composer-micro-hint lc4-desktop-only">
            {composerMode === 'freeform' ? '回车直接发送' : ''}
          </span>
          <div className="lc4-composer-btn-group">
            <button
              type="button"
              className={`lc4-mic-btn ${isListening ? 'is-listening' : ''}`}
              onClick={onToggleVoice}
              aria-label={isListening ? '停止语音输入' : '语音输入'}
              title={isListening ? '点击结束语音' : '语音输入'}
            >
              <IconMic size={16} />
            </button>
            <button
              type="button"
              className={`lc4-cta-obsidian lc4-hero-send ${canSend ? '' : 'is-empty'}`}
              disabled={!canSend}
              onClick={onSubmit}
            >
              <span>{busy ? '正在出发…' : '让分身先去聊 ↑'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3 Starter Scenario Capsules */}
      <div className="lc4-starter-row" role="group" aria-label="快捷场景示例">
        {STARTER_SCENARIOS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`lc4-starter-pill ${blanks.target === s.blanks.target ? 'is-active' : ''}`}
            onClick={() => applyStarter(s)}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Live Dual-Twin Activity Pulse Bar */}
      <LiveActivityPulseBar />
    </section>
  );
};

/* ──────────────────────────────────────────────────────────────
 * 2. Intent Review Card (4 crisp hairline rows + inline edit)
 * ────────────────────────────────────────────────────────────── */

export interface EditableIntentFields {
  who: string;
  why: string;
  exclude: string;
  boundary: string;
}

interface IntentReviewCardProps {
  livingIntent: LivingIntentSignal;
  fields: EditableIntentFields;
  activeRefinements: number[];
  onFieldChange: (key: keyof EditableIntentFields, value: string) => void;
  onToggleRefinement: (index: number) => void;
  onStartFunnel: () => void;
  onBackToHero: () => void;
  flashingRow?: keyof EditableIntentFields | null;
}

export const IntentReviewCard: React.FC<IntentReviewCardProps> = ({
  livingIntent,
  fields,
  activeRefinements,
  onFieldChange,
  onToggleRefinement,
  onStartFunnel,
  onBackToHero,
  flashingRow,
}) => {
  const [editingKey, setEditingKey] = useState<keyof EditableIntentFields | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const [savedKey, setSavedKey] = useState<keyof EditableIntentFields | null>(null);
  const editInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (editingKey) {
      window.setTimeout(() => editInputRef.current?.focus(), 20);
    }
  }, [editingKey]);

  const rows: Array<{ key: keyof EditableIntentFields; label: string; glyph?: 'exclude' | 'shield' }> = [
    { key: 'who', label: '想找谁' },
    { key: 'why', label: '为什么找' },
    { key: 'exclude', label: '不找谁', glyph: 'exclude' },
    { key: 'boundary', label: '绝不越界', glyph: 'shield' },
  ];

  const startEdit = (key: keyof EditableIntentFields) => {
    setEditingKey(key);
    setDraftValue(fields[key]);
  };

  const commitEdit = () => {
    if (!editingKey) return;
    const trimmed = draftValue.trim();
    if (trimmed) {
      onFieldChange(editingKey, trimmed);
      setSavedKey(editingKey);
      window.setTimeout(() => {
        setSavedKey((cur) => (cur === editingKey ? null : cur));
      }, 1200);
    }
    setEditingKey(null);
  };

  const refinements = livingIntent.structuredRefinements || [
    { label: livingIntent.quickRefinements[0], targetRow: 'who' as const, appliedText: `${fields.who}（${livingIntent.quickRefinements[0]}）` },
    { label: livingIntent.quickRefinements[1], targetRow: 'exclude' as const, appliedText: `${fields.exclude} · ${livingIntent.quickRefinements[1]}` },
  ];

  return (
    <div className="lc4-intent-stage">
      <section className="lc4-intent-card" aria-label="核对你的需求">
        <header className="lc4-intent-header">
          <div className="lc4-intent-title-group">
            <h2>你的分身听懂了</h2>
            <span>点任意一行就能改</span>
          </div>
          <span className="lc4-intent-lock-badge">
            <IconLock size={12} />
            仅筛选 · 不代承诺
          </span>
        </header>

        <div className="lc4-intent-rows">
          {rows.map((row) => {
            const isEditing = editingKey === row.key;
            const isFlashing = flashingRow === row.key;
            const isSaved = savedKey === row.key;
            return (
              <div
                key={row.key}
                className={`lc4-intent-row ${isEditing ? 'is-editing' : ''} ${isFlashing ? 'lc4-row-flash' : ''}`}
                onClick={() => {
                  if (!isEditing) startEdit(row.key);
                }}
                role="button"
                tabIndex={isEditing ? -1 : 0}
                onKeyDown={(e) => {
                  if (!isEditing && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    startEdit(row.key);
                  }
                }}
              >
                <span className="lc4-intent-label">{row.label}</span>
                <div className="lc4-intent-value-col">
                  {isEditing ? (
                    <textarea
                      ref={editInputRef}
                      className="lc4-intent-inline-input"
                      value={draftValue}
                      rows={2}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setDraftValue(e.target.value)}
                      onBlur={commitEdit}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          commitEdit();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingKey(null);
                        }
                      }}
                    />
                  ) : (
                    <p className="lc4-intent-value">
                      {row.glyph === 'exclude' && (
                        <span className="lc4-glyph-exclude" aria-hidden="true">×</span>
                      )}
                      {row.glyph === 'shield' && (
                        <span className="lc4-glyph-shield" aria-hidden="true">
                          <IconShield size={13} />
                        </span>
                      )}
                      <span>{fields[row.key]}</span>
                    </p>
                  )}
                </div>
                <div className="lc4-intent-row-trail">
                  {isSaved ? (
                    <span className="lc4-intent-saved">已改</span>
                  ) : !isEditing ? (
                    <span className="lc4-intent-edit-icon" aria-hidden="true">
                      <IconEdit size={13} />
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        <footer className="lc4-intent-footer">
          <div className="lc4-refinement-group">
            {refinements.slice(0, 2).map((ref, idx) => {
              const active = activeRefinements.includes(idx);
              return (
                <button
                  key={ref.label}
                  type="button"
                  className={`lc4-refine-pill ${active ? 'is-active' : ''}`}
                  onClick={() => onToggleRefinement(idx)}
                >
                  {active ? '✓ ' : '+ '}
                  {ref.label}
                </button>
              );
            })}
          </div>
          <div className="lc4-intent-cta-group">
            <button type="button" className="lc4-text-ghost" onClick={onBackToHero}>
              返回重写
            </button>
            <button type="button" className="lc4-cta-obsidian lc4-start-funnel-btn" onClick={onStartFunnel}>
              开始平行试探 →
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
};

export interface UnifiedContextCardProps {
  intentText: string;
  onEditIntent: () => void;
  stats?: FunnelStats;
  samples?: EliminatedSample[];
  showPipelineRow: boolean;
  loungeDone: boolean;
  loungeCollapsed: boolean;
  onToggleLounge?: () => void;
  onReplayFunnel: () => void;
  onReplayLounge?: () => void;
}

export const UnifiedContextCard: React.FC<UnifiedContextCardProps> = ({
  intentText,
  onEditIntent,
  stats = DEFAULT_FUNNEL_STATS,
  samples = DEFAULT_ELIM_SAMPLES,
  showPipelineRow,
  loungeDone,
  loungeCollapsed,
  onToggleLounge,
  onReplayFunnel,
  onReplayLounge,
}) => {
  const [elimOpen, setElimOpen] = useState(false);

  const statusNode = loungeDone ? (
    <>
      已从 <strong>{stats.total}</strong> 位中筛出 <strong>{stats.kept}</strong> 位，完成 <strong>4</strong> 轮深聊（守住底线 1 次）
    </>
  ) : (
    <>
      已从 <strong>{stats.total}</strong> 位中筛出 <strong>{stats.kept}</strong> 位，正在进行 <strong>4</strong> 轮深聊…
    </>
  );

  return (
    <div className="lc4-unified-ctx-wrap">
      <div className="lc4-unified-ctx" role="region" aria-label="本次任务摘要">
        {/* Row 1: Single-line intent summary with graceful ellipsis */}
        <div className="lc4-uctx-row is-top">
          <span className="lc4-uctx-tag">意图</span>
          <span className="lc4-uctx-text" title={intentText}>
            {intentText}
          </span>
          <button type="button" className="lc4-uctx-edit" onClick={onEditIntent}>
            微调
          </button>
        </div>

        {/* Row 2: Merged funnel + 4-round dialogue summary & quiet actions */}
        {showPipelineRow && (
          <div className="lc4-uctx-row is-bottom">
            <span className="lc4-uctx-status">
              <span className={`lc4-uctx-dot ${loungeDone ? 'is-emerald' : 'is-cobalt'}`} aria-hidden="true" />
              <span className="lc4-uctx-status-text">{statusNode}</span>
            </span>
            <nav className="lc4-uctx-actions" aria-label="记录操作">
              <button
                type="button"
                className={`lc4-uctx-link ${elimOpen ? 'is-active' : ''}`}
                onClick={() => setElimOpen((v) => !v)}
              >
                {elimOpen ? '收起明细' : '筛除明细'}
              </button>
              {loungeDone && onToggleLounge && (
                <>
                  <span className="lc4-uctx-sep" aria-hidden="true">·</span>
                  <button type="button" className="lc4-uctx-link" onClick={onToggleLounge}>
                    {loungeCollapsed ? '查看 4 轮对话' : '收起对话'}
                  </button>
                </>
              )}
              <span className="lc4-uctx-sep" aria-hidden="true">·</span>
              <button
                type="button"
                className="lc4-uctx-link"
                onClick={loungeDone && onReplayLounge ? onReplayLounge : onReplayFunnel}
              >
                重播
              </button>
            </nav>
          </div>
        )}
      </div>

      {elimOpen && (
        <div className="lc4-elim-drawer is-standalone lc4-uctx-drawer">
          <div className="lc4-elim-dist-inline">
            {stats.breakdown.map((b, i) => (
              <span key={b.label}>
                {i > 0 ? ' · ' : ''}
                {b.label} <strong>{b.count}</strong>
              </span>
            ))}
          </div>
          <ul className="lc4-elim-list">
            {samples.slice(0, 6).map((item) => (
              <li key={item.id}>
                <span className="lc4-elim-ch">{item.channel}</span>
                <span className="lc4-elim-role">{item.roleHint}</span>
                <span className="lc4-elim-reason">× {item.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

interface CollapsedIntentBarProps {
  summary: string;
  who?: string;
  exclude?: string;
  onEdit: () => void;
}

export const CollapsedIntentBar: React.FC<CollapsedIntentBarProps> = ({ summary, who, exclude, onEdit }) => (
  <div className="lc4-collapsed-intent" role="region" aria-label="你的需求摘要">
    <span className="lc4-collapsed-kicker">意图卡</span>
    <div className="lc4-collapsed-chips">
      {who ? (
        <>
          <span className="lc4-ci-item is-who">
            <em>想找</em>
            {who}
          </span>
          {exclude && (
            <span className="lc4-ci-item is-exclude lc4-desktop-only">
              <em>×</em>
              {exclude}
            </span>
          )}
        </>
      ) : (
        <span className="lc4-collapsed-summary">{summary}</span>
      )}
    </div>
    <button type="button" className="lc4-collapsed-btn" onClick={onEdit}>
      点击微调
    </button>
  </div>
);

/* ──────────────────────────────────────────────────────────────
 * 3. Parallel World Convergence Theater (Scene 2 · 128 → 1)
 * ────────────────────────────────────────────────────────────── */

const DEFAULT_FUNNEL_STATS: FunnelStats = {
  total: 128,
  eliminated: 127,
  kept: 1,
  breakdown: [
    { label: '方向不符', count: 49 },
    { label: '额度不符', count: 34 },
    { label: '非决策人', count: 26 },
    { label: '中介/竞品', count: 18 },
  ],
};

const DEFAULT_ELIM_SAMPLES: EliminatedSample[] = [
  { id: 'd1', channel: 'LinkedIn', roleHint: '早中期财务基金', reason: '仅小额跟投，不领投' },
  { id: 'd2', channel: 'X', roleHint: '软件赛道合伙人', reason: '近一年未投硬件' },
  { id: 'd3', channel: '行业库', roleHint: '融资财务顾问', reason: 'FA 中介' },
  { id: 'd4', channel: '共同人脉', roleHint: '机构投资经理', reason: '非最终决策人' },
  { id: 'd5', channel: 'LinkedIn', roleHint: '天使俱乐部', reason: '单笔上限低于 $1M' },
  { id: 'd6', channel: '行业库', roleHint: '硬科技基金', reason: '已投同赛道竞品' },
];

// Deterministic seeded ambient curves so render stays flicker-free at 60fps
function buildAmbientPaths(): string[] {
  const paths: string[] = [];
  const count = 30;
  for (let i = 0; i < count; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const rank = Math.floor(i / 2) / (count / 2 - 1); // 0..1
    const yEnd = 144 + side * (16 + rank * 124);
    const xEnd = Math.round(545 - rank * 270 + ((i * 37) % 41) - 20);
    const c1x = Math.round(118 + (i % 7) * 9);
    const c2x = Math.round(182 + (i % 9) * 11);
    paths.push(`M 48 144 C ${c1x} 144, ${c2x} ${Math.round(yEnd + side * 4)}, ${xEnd} ${Math.round(yEnd)}`);
  }
  return paths;
}

function buildMobileAmbientPaths(): string[] {
  const paths: string[] = [];
  for (let i = 0; i < 16; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const rank = Math.floor(i / 2) / 7;
    const xEnd = Math.round(167 + side * (28 + rank * 118));
    const yEnd = Math.round(108 + rank * 130);
    paths.push(`M 167 28 C 167 66, ${Math.round(167 + side * (22 + rank * 46))} ${Math.round(70 + rank * 38)}, ${xEnd} ${yEnd}`);
  }
  return paths;
}

interface ParallelFunnelStageProps {
  stats?: FunnelStats;
  samples?: EliminatedSample[];
  keptRoleLabel: string;
  playKey: number;
  replayMode?: boolean;
  onComplete: () => void;
  onRelaxCondition?: (label: string) => void;
}

export const ParallelFunnelStage: React.FC<ParallelFunnelStageProps> = ({
  stats = DEFAULT_FUNNEL_STATS,
  samples = DEFAULT_ELIM_SAMPLES,
  keptRoleLabel,
  playKey,
  replayMode = false,
  onComplete,
  onRelaxCondition,
}) => {
  const ambientPaths = useMemo(() => buildAmbientPaths(), []);
  const mobileAmbientPaths = useMemo(() => buildMobileAmbientPaths(), []);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const [beat, setBeat] = useState<1 | 2 | 3>(reducedMotion ? 3 : 1);
  const [counts, setCounts] = useState({
    total: reducedMotion ? stats.total : 0,
    dropped: reducedMotion ? stats.eliminated : 0,
    kept: reducedMotion ? stats.kept : stats.total,
  });
  const [heroStraight, setHeroStraight] = useState(reducedMotion);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const completedRef = useRef(false);

  // Clean skip handler
  const handleSkip = () => {
    setBeat(3);
    setHeroStraight(true);
    setCounts({ total: stats.total, dropped: stats.eliminated, kept: stats.kept });
    if (!completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
  };

  useEffect(() => {
    completedRef.current = false;
    setDetailsOpen(false);
    if (reducedMotion) {
      setBeat(3);
      setHeroStraight(true);
      setCounts({ total: stats.total, dropped: stats.eliminated, kept: stats.kept });
      const t = window.setTimeout(() => {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
      }, replayMode ? 900 : 750);
      return () => window.clearTimeout(t);
    }

    setBeat(1);
    setHeroStraight(false);
    setCounts({ total: 0, dropped: 0, kept: stats.total });

    const speed = replayMode ? 0.6 : 0.72;
    const tBeat2 = window.setTimeout(() => setBeat(2), Math.round(520 * speed));
    const tBeat3 = window.setTimeout(() => {
      setBeat(3);
      setHeroStraight(true);
    }, Math.round(1900 * speed));

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = (now - startTime) / speed;
      if (elapsed <= 520) {
        const p = Math.min(1, elapsed / 500);
        const eased = 1 - Math.pow(2, -10 * p);
        const totalVal = Math.round(stats.total * eased);
        const dropVal = Math.round(Math.min(12, stats.eliminated) * eased);
        setCounts({ total: totalVal, dropped: dropVal, kept: Math.max(stats.kept, totalVal - dropVal) });
      } else if (elapsed <= 1900) {
        const p = Math.min(1, (elapsed - 520) / 1380);
        const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const baseDrop = Math.min(12, stats.eliminated);
        const dropVal = Math.round(baseDrop + (stats.eliminated - baseDrop) * eased);
        setCounts({ total: stats.total, dropped: dropVal, kept: Math.max(stats.kept, stats.total - dropVal) });
      } else {
        setCounts({ total: stats.total, dropped: stats.eliminated, kept: stats.kept });
      }

      if (elapsed < 2100) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    const tDone = window.setTimeout(() => {
      if (!completedRef.current && !replayMode) {
        completedRef.current = true;
        onComplete();
      }
    }, 2200);

    return () => {
      window.clearTimeout(tBeat2);
      window.clearTimeout(tBeat3);
      window.clearTimeout(tDone);
      window.cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey, replayMode, stats.total, stats.eliminated, stats.kept, reducedMotion]);

  const speed = replayMode ? 0.6 : 0.72;
  const chipTiming = [
    { delay: 0.68, dur: 0.72 },
    { delay: 0.82, dur: 0.72 },
    { delay: 0.98, dur: 0.72 },
    { delay: 1.14, dur: 0.72 },
    { delay: 1.30, dur: 0.68 },
    { delay: 1.46, dur: 0.68 },
  ];

  // Esc or Space skips funnel animation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || (e.key === ' ' && document.activeElement === document.body)) {
        if (!replayMode) {
          e.preventDefault();
          handleSkip();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayMode]);

  const statusText =
    stats.kept === 0 && beat === 3
      ? `${stats.total} 位里暂未找到完全符合项`
      : beat === 1
        ? '兵分多路平行试探…'
        : beat === 2
          ? '正在逐一核验并筛除…'
          : `已锁定唯一 ${stats.kept} 位 · 准备 4 轮深聊`;

  const displaySamples = samples.slice(0, 6);
  const chipPositions = [
    { left: '19%', top: '9%' },
    { left: '19%', top: '82%' },
    { left: '38%', top: '18%' },
    { left: '35%', top: '74%' },
    { left: '51%', top: '27%' },
    { left: '43%', top: '65%' },
  ];
  const mobileChipSlots = [
    { side: 'left', top: '80px' },
    { side: 'right', top: '108px' },
    { side: 'left', top: '138px' },
    { side: 'right', top: '166px' },
    { side: 'left', top: '194px' },
    { side: 'right', top: '216px' },
  ] as const;

  const zeroKept = stats.kept === 0;
  const heroPathD = heroStraight
    ? 'M 48 144 C 190 144, 420 144, 602 144'
    : 'M 48 144 C 190 128, 390 160, 602 144';

  const cleanKeptTitle = keptRoleLabel.replace(/\s*·\s*匿名$/, '');

  return (
    <section
      className={`lc4-conv-stage ${replayMode ? 'is-replay' : ''} ${beat === 3 ? 'is-converged' : ''}`}
      role="region"
      aria-label="平行世界筛选过程"
      key={playKey}
    >
      <header className="lc4-conv-header">
        <div className="lc4-conv-status">
          <span className={`lc4-status-dot ${beat === 3 && !zeroKept ? 'is-emerald' : zeroKept && beat === 3 ? 'is-amber' : 'is-cobalt'}`} />
          <span className="lc4-conv-status-label" aria-live="polite">
            {statusText}
          </span>
        </div>

        <div className="lc4-conv-metrics">
          <span className="lc4-desktop-only">已平行试探 </span>
          <strong>{counts.total}</strong>
          <span className="lc4-desktop-only"> 位</span>
          <span className="lc4-sep">·</span>
          <span className="lc4-desktop-only">筛掉 </span>
          <strong className="is-amber">{counts.dropped}</strong>
          <span className="lc4-desktop-only"> 位</span>
          <span className="lc4-sep">·</span>
          <span className="lc4-desktop-only">留存 </span>
          <strong className={`is-emerald ${beat === 3 && !zeroKept ? 'lc4-pop-once' : ''}`}>
            {beat === 1 ? '—' : counts.kept}
          </strong>
          <span className="lc4-desktop-only"> 位</span>
        </div>

        <button type="button" className="lc4-conv-skip" onClick={handleSkip}>
          {replayMode ? '收起' : '直接看结果 →'}
        </button>
      </header>

      {/* Desktop horizontal wind tunnel */}
      <div className="lc4-conv-canvas lc4-desktop-only">
        <svg className="lc4-conv-svg" viewBox="0 0 712 288" width="100%" height="288" fill="none">
          <defs>
            <linearGradient id="lc4ConvHeroGrad" x1="48" y1="144" x2="602" y2="144" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2563EB" />
              <stop offset="78%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#147A5B" />
            </linearGradient>
            <linearGradient id="lc4EdgeFadeMask" x1="0" y1="0" x2="0" y2="288" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="white" stopOpacity="0" />
              <stop offset="12%" stopColor="white" stopOpacity="1" />
              <stop offset="88%" stopColor="white" stopOpacity="1" />
              <stop offset="100%" stopColor="white" stopOpacity="0" />
            </linearGradient>
            <mask id="lc4FieldMask">
              <rect width="712" height="288" fill="url(#lc4EdgeFadeMask)" />
            </mask>
          </defs>

          {/* Far ambient lines (30 seeded curves) */}
          <g className="lc4-ambient-field" mask="url(#lc4FieldMask)">
            {ambientPaths.map((d, i) => (
              <path
                key={i}
                className="lc4-amb-line"
                d={d}
                style={{ animationDelay: `${(i % 8) * 30}ms` }}
              />
            ))}
          </g>

          {/* 6 primary elimination paths */}
          <g className="lc4-elim-paths" strokeLinecap="round">
            <path className="lc4-ep ep-1" d="M 48 144 C 122 144, 134 42, 224 42" />
            <path className="lc4-ep ep-2" d="M 48 144 C 122 144, 134 246, 224 246" />
            <path className="lc4-ep ep-3" d="M 48 144 C 146 144, 206 68, 338 68" />
            <path className="lc4-ep ep-4" d="M 48 144 C 146 144, 206 220, 338 220" />
            <path className="lc4-ep ep-5" d="M 48 144 C 180 144, 260 99, 468 99" />
            <path className="lc4-ep ep-6" d="M 48 144 C 180 144, 260 189, 468 189" />
          </g>

          {/* Hero converging path */}
          {!zeroKept ? (
            <>
              <path
                className={`lc4-hero-halo ${heroStraight ? 'is-lit' : ''}`}
                d="M 48 144 C 190 144, 420 144, 602 144"
                stroke="#2563EB"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <path
                className={`lc4-hero-path ${heroStraight ? 'is-straight' : ''}`}
                d={heroPathD}
                stroke="url(#lc4ConvHeroGrad)"
                strokeWidth={heroStraight ? 2.5 : 1.5}
                strokeLinecap="round"
              />
              {beat === 3 && (
                <circle cx="-20" cy="-20" r="3.4" fill="#2563EB" opacity="0" className="lc4-motion-dot">
                  <animateMotion dur="0.52s" repeatCount="1" fill="freeze" path="M 48 144 L 602 144" />
                  <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.1;0.88;1" dur="0.52s" fill="freeze" />
                </circle>
              )}
              <line
                className={`lc4-kept-link ${beat === 3 ? 'is-visible' : ''}`}
                x1="618"
                y1="162"
                x2="618"
                y2="184"
                stroke="#147A5B"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
            </>
          ) : (
            <path
              d="M 48 144 C 180 144, 290 144, 380 144"
              stroke="#B45309"
              strokeWidth="2"
              strokeDasharray="5 5"
              strokeLinecap="round"
            />
          )}

          {/* Left source channel labels */}
          <g className="lc4-src-labels" fontSize="10">
            <text x="84" y="72">公开履历</text>
            <text x="84" y="114">近期动态</text>
            <text x="84" y="178">共同人脉</text>
            <text x="84" y="220">直连库</text>
          </g>

          {/* Left anchor node: My twin */}
          <g transform="translate(48, 144)">
            <circle className="lc4-sonar-wave w1" r="14" stroke="#2563EB" strokeOpacity="0.28" strokeWidth="1" fill="none" />
            <circle className="lc4-sonar-wave w2" r="14" stroke="#2563EB" strokeOpacity="0.18" strokeWidth="1" fill="none" />
            <circle r="16" className="lc4-svg-surface-fill" stroke="#2563EB" strokeWidth="1.4" strokeOpacity="0.34" />
            <circle r="6" fill="#2563EB" />
          </g>

          {/* Right anchor node: Kept peer twin */}
          {!zeroKept && (
            <g transform="translate(618, 144)">
              <circle className={`lc4-peer-ripple ${beat === 3 ? 'is-active' : ''}`} r="18" stroke="#147A5B" strokeWidth="1.3" fill="none" />
              <circle r="16" className="lc4-svg-surface-fill" stroke="#147A5B" strokeWidth="1.4" strokeOpacity="0.4" />
              <circle r="5.6" fill="#147A5B" />
            </g>
          )}
        </svg>

        {/* Wave-animated elimination chips (strict mutual exclusion: c-6 finishes 2.14s, kept-card starts 2.20s) */}
        {displaySamples.map((sample, idx) => (
          <div
            key={sample.id}
            className={`lc4-elim-chip c-${idx + 1} ${reducedMotion ? 'is-static-hidden' : ''}`}
            style={{
              left: chipPositions[idx].left,
              top: chipPositions[idx].top,
              animationDelay: `${(chipTiming[idx].delay * speed).toFixed(2)}s`,
              animationDuration: `${(chipTiming[idx].dur * speed).toFixed(2)}s`,
            }}
          >
            <i>×</i>
            <span>{sample.reason}</span>
          </div>
        ))}

        {/* Unique kept anchor card */}
        {!zeroKept ? (
          <aside className={`lc4-kept-card ${beat === 3 ? 'is-visible' : ''}`}>
            <div className="lc4-kept-badge">✓ 唯一留存</div>
            <div className="lc4-kept-title">{cleanKeptTitle}</div>
            <div className="lc4-kept-sub">匿名 · 硬条件全过 · 即将深聊 4 轮</div>
          </aside>
        ) : (
          <aside className="lc4-zero-kept-card">
            <div className="lc4-zero-kept-title">{stats.total} 位里暂未找到完全符合项</div>
            <div className="lc4-zero-kept-actions">
              <button type="button" onClick={() => onRelaxCondition?.('放宽至接受联合领投')}>放宽至接受联合领投</button>
              <button type="button" onClick={() => onRelaxCondition?.('放宽时间至近 18 个月')}>放宽时间至近 18 个月</button>
            </div>
          </aside>
        )}
      </div>

      {/* Mobile Vertical Funnel Waterfall (390px zero collision, 70px center cobalt column) */}
      <div className="lc4-conv-mobile lc4-mobile-only">
        <svg viewBox="0 0 334 332" width="100%" height="332" fill="none" className="lc4-conv-mobile-svg">
          <g className="lc4-ambient-field">
            {mobileAmbientPaths.map((d, i) => (
              <path key={i} className="lc4-amb-line" d={d} style={{ animationDelay: `${(i % 6) * 35}ms` }} />
            ))}
          </g>
          {/* Central 70px clear vertical light column (x = 167) */}
          <line
            x1="167"
            y1="38"
            x2="167"
            y2="226"
            stroke="#2563EB"
            strokeWidth={beat === 3 ? 2.4 : 1.5}
            strokeOpacity={beat === 3 ? 0.92 : 0.45}
            strokeLinecap="round"
          />
          <polygon points="163,218 171,218 167,226" fill={beat === 3 ? '#147A5B' : '#2563EB'} />
          <g transform="translate(167, 26)">
            <circle r="13" className="lc4-svg-surface-fill" stroke="#2563EB" strokeWidth="1.3" strokeOpacity="0.38" />
            <circle r="5" fill="#2563EB" />
          </g>
          <g transform="translate(167, 240)">
            <circle className={`lc4-peer-ripple ${beat === 3 ? 'is-active' : ''}`} r="14" stroke="#147A5B" strokeWidth="1.2" fill="none" />
            <circle r="12" className="lc4-svg-surface-fill" stroke="#147A5B" strokeWidth="1.3" strokeOpacity="0.4" />
            <circle r="4.8" fill="#147A5B" />
          </g>
        </svg>

        {displaySamples.map((sample, idx) => {
          const slot = mobileChipSlots[idx];
          return (
            <div
              key={sample.id}
              className={`lc4-elim-chip lc4-mobile-elim c-${idx + 1} ${reducedMotion ? 'is-static-hidden' : ''}`}
              style={{
                top: slot.top,
                left: slot.side === 'left' ? '10px' : undefined,
                right: slot.side === 'right' ? '10px' : undefined,
                animationDelay: `${(chipTiming[idx].delay * speed).toFixed(2)}s`,
                animationDuration: `${(chipTiming[idx].dur * speed).toFixed(2)}s`,
              }}
            >
              <i>×</i>
              <span>{sample.reason}</span>
            </div>
          );
        })}

        <aside className={`lc4-kept-card lc4-mobile-kept ${beat === 3 ? 'is-visible' : ''}`}>
          <div className="lc4-kept-badge">✓ 唯一留存 · 匿名</div>
          <div className="lc4-kept-title">{cleanKeptTitle}</div>
          <div className="lc4-kept-sub">硬条件全过 · 深聊 4 轮</div>
        </aside>
      </div>

      {/* Breakdown Footer */}
      <footer className="lc4-conv-footer">
        <span className="lc4-dist-text">
          <span className="lc4-desktop-only">筛除分布：</span>
          {stats.breakdown.map((b, i) => (
            <React.Fragment key={b.label}>
              {i > 0 && <span className="lc4-sep">·</span>}
              <span>
                {b.label} <strong>{b.count}</strong>
              </span>
            </React.Fragment>
          ))}
        </span>
        <button
          type="button"
          className="lc4-dist-toggle"
          onClick={() => setDetailsOpen((v) => !v)}
        >
          <span>{detailsOpen ? '收起明细' : '查看筛除明细'}</span>
          <IconChevronDown rotated={detailsOpen} />
        </button>
      </footer>

      {detailsOpen && (
        <div className="lc4-elim-drawer">
          <div className="lc4-elim-drawer-note">以下为本轮筛除的代表性匿名记录（保护隐私，不展示任何个人姓名）：</div>
          <ul className="lc4-elim-list">
            {displaySamples.map((item) => (
              <li key={item.id}>
                <span className="lc4-elim-ch">{item.channel}</span>
                <span className="lc4-elim-role">{item.roleHint}</span>
                <span className="lc4-elim-reason">× {item.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};

interface CollapsedFunnelBarProps {
  stats?: FunnelStats;
  samples?: EliminatedSample[];
  onReplay: () => void;
}

export const CollapsedFunnelBar: React.FC<CollapsedFunnelBarProps> = ({
  stats = DEFAULT_FUNNEL_STATS,
  samples = DEFAULT_ELIM_SAMPLES,
  onReplay,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="lc4-collapsed-funnel-wrap">
      <div className="lc4-collapsed-funnel">
        <span className="lc4-cf-summary">
          <span className="lc4-cf-dot" aria-hidden="true" />
          已筛掉 <strong>{stats.eliminated}</strong> 位 · 唯一留存 <strong>{stats.kept}</strong> 位进入 4 轮深聊
        </span>
        <div className="lc4-cf-actions">
          <button type="button" className="lc4-cf-btn" onClick={() => setOpen((v) => !v)}>
            筛除明细 <IconChevronDown rotated={open} />
          </button>
          <button type="button" className="lc4-cf-btn is-accent" onClick={onReplay}>
            回看筛人过程
          </button>
        </div>
      </div>
      {open && (
        <div className="lc4-elim-drawer is-standalone">
          <div className="lc4-elim-dist-inline">
            {stats.breakdown.map((b, i) => (
              <span key={b.label}>
                {i > 0 ? ' · ' : ''}
                {b.label} <strong>{b.count}</strong>
              </span>
            ))}
          </div>
          <ul className="lc4-elim-list">
            {samples.slice(0, 6).map((item) => (
              <li key={item.id}>
                <span className="lc4-elim-ch">{item.channel}</span>
                <span className="lc4-elim-role">{item.roleHint}</span>
                <span className="lc4-elim-reason">× {item.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
