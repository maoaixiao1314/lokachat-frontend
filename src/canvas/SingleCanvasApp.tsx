import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  sendSmsAuthCode,
  updateAuthTwin,
  verifySmsAuthCode,
} from '../api/platform';
import { usePrivyBridge } from '../tv/PrivyStudioBridge';
import {
  buildMutualCcIntro,
  createCanvasReception,
  decideCanvasMoment,
  delegateCanvasMission,
  downloadMeetingIcs,
  formatReadableDateTime,
  getMcpConfigSnippet,
  maskPhoneDisplay,
  refineCanvasMission,
  respondGuestReception,
  STARTER_SCENARIOS,
  type MomentCardData,
  type MutualCcIntro,
  type ProposedSlot,
  type ReceptionData,
  type TwinLoungeRound,
  type UserBackgroundInput,
} from './canvasApi';
import { GuestCanvas } from './GuestCanvas';
import { IncomingCallOverlay } from './IncomingCallOverlay';
import {
  persistCanvasUserProfile,
  readCanvasUserProfile,
  USER_PROFILE_STORAGE_KEY,
  type CanvasUserProfile,
} from './RegistrationGate';
import './canvas.css';

/* ── Types ── */
type FlowStep = 'hero' | 'step1' | 'step2' | 'step3';
type Step3Phase = 'chatting' | 'match_ready' | 'outreach' | 'confirmed';
type Step2Mode = 'flow' | 'bind_only' | 'edit_profile';

interface GuestUrlParams {
  receptionId: string;
  guestToken: string;
}

interface CanvasNotification {
  id: string;
  title: string;
  detail: string;
  timeLabel: string;
  read: boolean;
  action: 'confirmed' | 'outreach' | 'match_ready' | 'bind';
}

interface ChatFeedItem {
  id: string;
  kind: 'round' | 'peer' | 'mine' | 'shield';
  text: string;
  roundNumber?: number;
}

/* ── Static Minimal Copy ── */
const HERO_PLACEHOLDERS = [
  '北美具身智能领投人',
  'AI Agent 创始 CTO',
  '垂直 SaaS 战略买方',
] as const;

const HERO_QUICK_TAGS = [
  { label: '北美具身智能领投人', value: '北美具身智能领投人' },
  { label: 'AI 创始 CTO', value: 'AI Agent 创始 CTO' },
  { label: '现金流战略买方', value: '垂直 SaaS 战略买方' },
] as const;

const HERO_TICKERS = [
  '400,000+ 人脉网络 · 刚刚为旧金山与上海两位创始人完成双分身引荐',
  '400,000+ 人脉网络 · 刚刚筛除 127 位不匹配人选，锁定 1 位直投合伙人',
  '400,000+ 人脉网络 · 刚刚完成 1 次 AI 创始 CTO 匿名双向确认',
] as const;

const CATEGORY_OPTIONS = [
  {
    id: 'investor',
    title: '投资人 / 领投合伙人',
    sub: '找领投、上会拍板',
    prompt: STARTER_SCENARIOS[0].prompt,
  },
  {
    id: 'cto',
    title: '创始 CTO / 核心合伙人',
    sub: '0-1 联合创业',
    prompt: STARTER_SCENARIOS[1].prompt,
  },
  {
    id: 'customer',
    title: '商业客户 / 渠道合作',
    sub: '精准业务拓展',
    prompt: '我想找有北美落地需求的企业客户与核心渠道合伙人，能直接推进试点与合作拍板，排除中介代理',
  },
  {
    id: 'buyer',
    title: '战略买方 / 并购方',
    sub: '项目并购与合作',
    prompt: STARTER_SCENARIOS[2].prompt,
  },
  {
    id: 'expert',
    title: '行业专家 / 一线操盘手',
    sub: '关键问题深聊',
    prompt: '我想找刚跨过北美硬件量产或出海规模化门槛的一线操盘手，约 20 分钟深聊关键避坑点，排除空谈顾问',
  },
] as const;

const COUNTRY_CODES = [
  { code: '+86', label: '+86 中国' },
  { code: '+1', label: '+1 美国' },
  { code: '+852', label: '+852 香港' },
  { code: '+65', label: '+65 新加坡' },
] as const;

const DEFAULT_USER_INTRO = 'AI 硬件创始人 · A 轮融资中';

const CHANNEL_ROWS = [
  { key: 'whatsapp', label: 'WhatsApp', desc: '接收约见确认与关键动态' },
  { key: 'imessage', label: 'iMessage', desc: '分身进展直达提醒' },
  { key: 'linkedin', label: 'LinkedIn', desc: '同步公开履历与近期动态' },
  { key: 'email', label: 'Email', desc: '自动发送引荐信与日历邀请' },
] as const;

/* ── Helpers ── */
function readGuestParamsFromLocation(): GuestUrlParams | null {
  if (typeof window === 'undefined') return null;
  const search = new URLSearchParams(window.location.search);
  let rcp = search.get('guest');
  let token = search.get('t') || search.get('token');
  if (!rcp && window.location.hash.includes('guest=')) {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    rcp = hashParams.get('guest');
    token = hashParams.get('t') || hashParams.get('token');
  }
  if (rcp && rcp.trim()) {
    return { receptionId: rcp.trim(), guestToken: (token || 'guest_preview').trim() };
  }
  return null;
}

function nowTimeLabel(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function buildChatFeedFromRounds(rounds: TwinLoungeRound[], shieldText?: string): ChatFeedItem[] {
  const items: ChatFeedItem[] = [];
  for (const r of rounds) {
    items.push({
      id: `r_${r.round}_label`,
      kind: 'round',
      text: `第 ${r.round} 轮 · ${r.stageTitle}`,
      roundNumber: r.round,
    });
    if (r.firstSpeaker === 'peer_twin') {
      items.push({ id: `r_${r.round}_peer`, kind: 'peer', text: r.peerTwinLine, roundNumber: r.round });
      if (r.boundaryIntercept) {
        items.push({
          id: `r_${r.round}_shield`,
          kind: 'shield',
          text: shieldText || '估值与排他条款留给两位真人面谈',
          roundNumber: r.round,
        });
      }
      items.push({ id: `r_${r.round}_mine`, kind: 'mine', text: r.myTwinLine, roundNumber: r.round });
    } else {
      items.push({ id: `r_${r.round}_mine`, kind: 'mine', text: r.myTwinLine, roundNumber: r.round });
      items.push({ id: `r_${r.round}_peer`, kind: 'peer', text: r.peerTwinLine, roundNumber: r.round });
      if (r.boundaryIntercept) {
        items.push({
          id: `r_${r.round}_shield`,
          kind: 'shield',
          text: shieldText || '估值与排他条款留给两位真人面谈',
          roundNumber: r.round,
        });
      }
    }
  }
  return items;
}

function extractThreeReasons(moment: MomentCardData): Array<{ label: string; detail: string; tone: 'emerald' | 'cobalt' | 'amber' }> {
  if (moment.fourDimensions && moment.fourDimensions.length === 4) {
    const picked = [moment.fourDimensions[0], moment.fourDimensions[1], moment.fourDimensions[3]];
    return picked.map((item, idx) => ({
      label: item.title,
      detail: item.headline,
      tone: idx === 0 ? 'emerald' : idx === 1 ? 'cobalt' : 'amber',
    }));
  }
  if (moment.hardConclusions && moment.hardConclusions.length >= 3) {
    return moment.hardConclusions.slice(0, 3).map((item, idx) => ({
      label: item.label,
      detail: item.detail,
      tone: idx === 0 ? 'emerald' : idx === 1 ? 'cobalt' : 'amber',
    }));
  }
  return [
    { label: '方向契合', detail: moment.commercialOverlap, tone: 'emerald' },
    { label: '路径真实', detail: moment.pathTrace, tone: 'cobalt' },
    { label: '边界稳妥', detail: moment.shieldExplanation || '敏感条款已留给两位真人面谈', tone: 'amber' },
  ];
}

function shortSlotLabel(slot: ProposedSlot): string {
  return slot.label.replace(/^.*·\s*/, '');
}

/* ── Minimal Crisp Inline Icons ── */
const IconArrowRight: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3.2 8h9.2M8.8 4.2 12.6 8l-3.8 3.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconArrowLeft: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M12.8 8H3.6M7.2 4.2 3.4 8l3.8 3.8" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconLock: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="3.2" y="7" width="9.6" height="6.8" rx="1.9" stroke="currentColor" strokeWidth="1.35" />
    <path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
  </svg>
);

const IconShield: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M8 1.8 2.8 4v3.9c0 3.25 2.2 5.6 5.2 6.4 3-.8 5.2-3.15 5.2-6.4V4L8 1.8Z"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinejoin="round"
    />
    <path d="m5.8 8.1 1.5 1.5 3-3.1" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconCheck: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="m3.4 8.4 3 3 6.2-6.4" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconChevronDown: React.FC<{ open?: boolean }> = ({ open }) => (
  <svg
    width={12}
    height={12}
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
    style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 180ms ease' }}
  >
    <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconCopy: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="5.4" y="5.4" width="7.8" height="7.8" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
    <path d="M10.4 5.4V3.8a1.4 1.4 0 0 0-1.4-1.4H3.8a1.4 1.4 0 0 0-1.4 1.4V9a1.4 1.4 0 0 0 1.4 1.4h1.6" stroke="currentColor" strokeWidth="1.3" />
  </svg>
);

const IconCalendar: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="2.2" y="3.2" width="11.6" height="10.4" rx="1.8" stroke="currentColor" strokeWidth="1.3" />
    <path d="M2.2 6.6h11.6M5.2 1.8v2.6M10.8 1.8v2.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

const IconPhone: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M4.2 2.4h2.1l.9 2.7-1.4 1a8.6 8.6 0 0 0 4.1 4.1l1-1.4 2.7.9v2.1a1.2 1.2 0 0 1-1.3 1.2C6.4 12.6 3.4 9.6 3 3.7a1.2 1.2 0 0 1 1.2-1.3Z"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
);

const IconChannelGlyph: React.FC<{ channel: string }> = ({ channel }) => {
  switch (channel) {
    case 'whatsapp':
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 2.2a5.5 5.5 0 0 0-4.7 8.4L2.5 13.5l3-.8A5.5 5.5 0 1 0 8 2.2Z" stroke="#147A5B" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M6.2 6.1c.2 1.4 1.6 2.9 3.1 3.2l.7-.7c.2-.2.5-.2.7 0l.7.6" stroke="#147A5B" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
    case 'imessage':
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 2.6c3.2 0 5.7 2.1 5.7 4.7s-2.5 4.7-5.7 4.7c-.8 0-1.6-.1-2.3-.4L2.8 13l.7-2.6A4.4 4.4 0 0 1 2.3 7.3C2.3 4.7 4.8 2.6 8 2.6Z" stroke="#2563EB" strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.4" stroke="currentColor" strokeWidth="1.3" />
          <path d="M5.2 7v3.8M5.2 5v.1M7.8 10.8V7m0 1.4c0-1 1-1.5 1.8-1.5s1.4.6 1.4 1.7v2.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="3.5" width="12" height="9" rx="1.8" stroke="currentColor" strokeWidth="1.3" />
          <path d="m2.5 4.4 5.5 4 5.5-4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

/* ── Quiet Architectural Convergence SVG (Hero Footer) ── */
const HeroConvergenceLines: React.FC = () => (
  <svg
    className="lc4-hero-lines-svg"
    viewBox="0 0 640 56"
    fill="none"
    preserveAspectRatio="xMidYMid meet"
    aria-hidden="true"
  >
    {/* Subtle pale grey converging filaments */}
    <path d="M 24 8 C 120 8, 150 28, 224 28" stroke="rgba(23,35,53,0.09)" strokeWidth="1" />
    <path d="M 24 18 C 110 18, 148 28, 224 28" stroke="rgba(23,35,53,0.11)" strokeWidth="1" />
    <path d="M 24 38 C 110 38, 148 28, 224 28" stroke="rgba(23,35,53,0.11)" strokeWidth="1" />
    <path d="M 24 48 C 120 48, 150 28, 224 28" stroke="rgba(23,35,53,0.09)" strokeWidth="1" />
    {/* Soft cobalt converging thread */}
    <path d="M 24 28 L 570 28" stroke="url(#lc4LineGrad)" strokeWidth="1.35" strokeLinecap="round" />
    <defs>
      <linearGradient id="lc4LineGrad" x1="24" y1="28" x2="570" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="rgba(23,35,53,0.12)" />
        <stop offset="35%" stopColor="rgba(37,99,235,0.52)" />
        <stop offset="72%" stopColor="rgba(37,99,235,0.72)" />
        <stop offset="100%" stopColor="rgba(20,122,91,0.68)" />
      </linearGradient>
    </defs>
    {/* 3 calm nodes */}
    <circle cx="224" cy="28" r="4" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.6" />
    <circle cx="400" cy="28" r="4" fill="#FFFFFF" stroke="#2563EB" strokeWidth="1.6" />
    <circle cx="570" cy="28" r="4.5" fill="#147A5B" stroke="#FFFFFF" strokeWidth="1.5" />
    <text x="224" y="48" textAnchor="middle" fill="#6B7482" fontSize="11" fontWeight="500">你的分身</text>
    <text x="400" y="48" textAnchor="middle" fill="#6B7482" fontSize="11" fontWeight="500">1 位对方分身</text>
    <text x="570" y="48" textAnchor="middle" fill="#147A5B" fontSize="11" fontWeight="500">真人见面</text>
  </svg>
);

export const SingleCanvasApp: React.FC = () => {
  const privy = usePrivyBridge();

  /* ── Direct guest invite link ── */
  const [directGuestParams] = useState<GuestUrlParams | null>(() => readGuestParamsFromLocation());

  /* ── User Profile & Registration State ── */
  const [userProfile, setUserProfile] = useState<CanvasUserProfile | null>(() => readCanvasUserProfile());
  const [step, setStep] = useState<FlowStep>('hero');
  const [step2Mode, setStep2Mode] = useState<Step2Mode>('flow');
  const [returnStep, setReturnStep] = useState<FlowStep>('hero');

  /* ── Hero State ── */
  const [heroQuery, setHeroQuery] = useState('');
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [tickerIdx, setTickerIdx] = useState(0);
  const heroInputRef = useRef<HTMLInputElement | null>(null);

  /* ── Mission / Step 1 & Step 3 State ── */
  const [selectedPrompt, setSelectedPrompt] = useState('');
  const [missionId, setMissionId] = useState('');
  const [missionVersion, setMissionVersion] = useState(1);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [moment, setMoment] = useState<MomentCardData | null>(null);
  const [loadingMission, setLoadingMission] = useState(false);

  /* ── Step 2 Form State (Email + SMS OTP + 1-line intro) ── */
  const [formEmail, setFormEmail] = useState(() => readCanvasUserProfile()?.email || '');
  const [formCc, setFormCc] = useState(() => readCanvasUserProfile()?.countryCode || '+86');
  const [formPhone, setFormPhone] = useState(() => readCanvasUserProfile()?.phone || '');
  const [formCode, setFormCode] = useState('');
  const [formCodeSent, setFormCodeSent] = useState(false);
  const [formDemoCode, setFormDemoCode] = useState('');
  const [formCountdown, setFormCountdown] = useState(0);
  const [formSending, setFormSending] = useState(false);
  const [formVerifying, setFormVerifying] = useState(false);
  const [formIntro, setFormIntro] = useState(() => readCanvasUserProfile()?.userBio || DEFAULT_USER_INTRO);
  const [formError, setFormError] = useState('');
  const codeInputRef = useRef<HTMLInputElement | null>(null);

  /* ── Step 3 Sub-States ── */
  const [step3Phase, setStep3Phase] = useState<Step3Phase>('chatting');
  const [visibleChatCount, setVisibleChatCount] = useState(0);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [outreachStep, setOutreachStep] = useState<0 | 1 | 2 | 3>(0);
  const [reception, setReception] = useState<ReceptionData | null>(null);
  const [ccIntro, setCcIntro] = useState<MutualCcIntro | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);

  /* ── Incoming Call Overlay ── */
  const [incomingCallOpen, setIncomingCallOpen] = useState(false);
  const [pendingCallPayload, setPendingCallPayload] = useState<{
    peerName: string;
    peerTitle: string;
    peerOrg: string;
    slotLabel: string;
    intro: MutualCcIntro;
    slot: ProposedSlot;
    notifId?: string;
  } | null>(null);

  /* ── Header Popovers & Drawers (strictly Channels + Messages + Account) ── */
  const [channelsOpen, setChannelsOpen] = useState(false);
  const [channelsTab, setChannelsTab] = useState<'channels' | 'mcp'>('channels');
  const [mcpClient, setMcpClient] = useState<'claude' | 'chatgpt'>('claude');
  const [connectedChannels, setConnectedChannels] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('lokachat_channels_v1');
      return raw ? (JSON.parse(raw) as string[]) : ['email'];
    } catch {
      return ['email'];
    }
  });
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountAnchorRef = useRef<HTMLDivElement | null>(null);

  const [notifications, setNotifications] = useState<CanvasNotification[]>(() => {
    const initial = readCanvasUserProfile();
    if (initial?.phoneVerified && initial.maskedPhone) {
      return [
        {
          id: 'n_init_bound',
          title: `已绑定 ${initial.maskedPhone}`,
          detail: '对方点头后将通过邮件与语音来电通知你。',
          timeLabel: '已就绪',
          read: true,
          action: 'bind',
        },
      ];
    }
    return [
      {
        id: 'n_init_welcome',
        title: '尚未绑定手机号',
        detail: '绑定后可在对方确认时接收语音来电提醒。',
        timeLabel: '刚刚',
        read: false,
        action: 'bind',
      },
    ];
  });

  const [toast, setToast] = useState('');

  /* ── Derived Data ── */
  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const twinName = useMemo(
    () => userProfile?.twinName || '我的分身',
    [userProfile?.twinName],
  );

  const senderDisplayName = useMemo(() => {
    if (userProfile?.email) return userProfile.email.split('@')[0];
    if (privy.privyHydratedProfile?.username) return privy.privyHydratedProfile.username;
    if (privy.privyUserEmail) return privy.privyUserEmail.split('@')[0];
    return '你';
  }, [userProfile?.email, privy.privyHydratedProfile?.username, privy.privyUserEmail]);

  const avatarInitial = useMemo(() => {
    if (userProfile?.email) return userProfile.email[0].toUpperCase();
    if (privy.privyUserEmail) return privy.privyUserEmail[0].toUpperCase();
    return userProfile?.phoneVerified ? '我' : '';
  }, [userProfile?.email, userProfile?.phoneVerified, privy.privyUserEmail]);

  const userBackground: UserBackgroundInput = useMemo(
    () => ({
      twinName,
      userRole: userProfile?.userRole || formIntro.trim(),
      userBio: userProfile?.userBio || formIntro.trim(),
    }),
    [twinName, userProfile?.userRole, userProfile?.userBio, formIntro],
  );

  const chatFeed = useMemo(() => {
    if (!moment) return [];
    return buildChatFeedFromRounds(
      moment.loungeRounds,
      moment.shieldExplanation || '估值与排他条款留给两位真人面谈',
    );
  }, [moment]);

  const threeReasons = useMemo(() => (moment ? extractThreeReasons(moment) : []), [moment]);

  const displaySlots = useMemo(() => (moment ? moment.proposedSlots.slice(0, 2) : []), [moment]);

  const activeSlot = useMemo(
    () => displaySlots.find((s) => s.id === selectedSlotId) || displaySlots[0] || null,
    [displaySlots, selectedSlotId],
  );

  const mcpSnippet = useMemo(() => getMcpConfigSnippet(), []);

  /* ── Timers & Utility ── */
  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => () => clearAllTimers(), [clearAllTimers]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? '' : cur));
    }, 2300);
  }, []);

  const pushNotification = useCallback((item: Omit<CanvasNotification, 'id' | 'timeLabel'>): string => {
    const id = `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setNotifications((prev) => [{ ...item, id, timeLabel: nowTimeLabel() }, ...prev.slice(0, 14)]);
    return id;
  }, []);

  /* ── Soft Hero Rotators ── */
  useEffect(() => {
    if (step !== 'hero') return;
    const pTimer = window.setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % HERO_PLACEHOLDERS.length);
    }, 3600);
    const tTimer = window.setInterval(() => {
      setTickerIdx((i) => (i + 1) % HERO_TICKERS.length);
    }, 4500);
    return () => {
      window.clearInterval(pTimer);
      window.clearInterval(tTimer);
    };
  }, [step]);

  /* ── OTP Countdown ── */
  useEffect(() => {
    if (formCountdown <= 0) return;
    const id = window.setTimeout(() => setFormCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [formCountdown]);

  /* ── Escape & Outside Click ── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setChannelsOpen(false);
        setMessagesOpen(false);
        setAccountOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!accountOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (accountAnchorRef.current && !accountAnchorRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [accountOpen]);

  /* ── Step 3A: Stream 4-Round Chat Bubbles (~4.5s) ── */
  useEffect(() => {
    if (step !== 'step3' || step3Phase !== 'chatting' || !moment || chatFeed.length === 0) return;
    setVisibleChatCount(0);
    const stepTimers: number[] = [];
    const totalItems = chatFeed.length;
    const perItemMs = Math.max(300, Math.round(4100 / totalItems));

    for (let i = 1; i <= totalItems; i += 1) {
      stepTimers.push(
        window.setTimeout(() => {
          setVisibleChatCount(i);
          if (chatScrollRef.current) {
            chatScrollRef.current.scrollTo({
              top: chatScrollRef.current.scrollHeight,
              behavior: 'smooth',
            });
          }
        }, i * perItemMs),
      );
    }

    stepTimers.push(
      window.setTimeout(() => {
        setStep3Phase('match_ready');
        pushNotification({
          title: '双分身 4 轮深聊通过',
          detail: `已筛除 ${moment.funnelStats?.eliminated ?? 127} 位，已守住底线 1 次。`,
          read: false,
          action: 'match_ready',
        });
      }, totalItems * perItemMs + 550),
    );

    return () => {
      stepTimers.forEach((id) => window.clearTimeout(id));
    };
  }, [step, step3Phase, moment, chatFeed.length, pushNotification]);

  /* ── Actions ── */
  const resetToHero = useCallback(() => {
    clearAllTimers();
    setIncomingCallOpen(false);
    setChannelsOpen(false);
    setMessagesOpen(false);
    setAccountOpen(false);
    setStep('hero');
    setStep3Phase('chatting');
    setTranscriptOpen(false);
    setOutreachStep(0);
    setMoment(null);
    setReception(null);
    setCcIntro(null);
    setCandidateIndex(0);
    setVisibleChatCount(0);
  }, [clearAllTimers]);

  const startMissionChat = useCallback(
    async (promptText: string, overrideBg?: UserBackgroundInput) => {
      const cleanPrompt = promptText.trim() || STARTER_SCENARIOS[0].prompt;
      clearAllTimers();
      setSelectedPrompt(cleanPrompt);
      setLoadingMission(true);
      setStep('step3');
      setStep3Phase('chatting');
      setTranscriptOpen(false);
      setVisibleChatCount(0);
      setOutreachStep(0);
      setReception(null);
      setCcIntro(null);
      setCandidateIndex(0);

      const bg = overrideBg || userBackground;
      const combined = bg.userBio ? `${cleanPrompt}（背景：${bg.userBio}）` : cleanPrompt;
      const res = await delegateCanvasMission(combined, undefined, bg);
      setMissionId(res.missionId);
      setMissionVersion(res.version);
      setMoment(res.moment);
      setSelectedSlotId(res.moment.proposedSlots[0]?.id || '');
      setLoadingMission(false);
    },
    [clearAllTimers, userBackground],
  );

  const handleHeroSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    setStep('step1');
  };

  const handleSelectCategory = (promptText: string) => {
    setSelectedPrompt(promptText);
    if (userProfile?.phoneVerified) {
      void startMissionChat(promptText);
      return;
    }
    setStep2Mode('flow');
    setFormError('');
    setStep('step2');
  };

  const openBindPhoneStep = (mode: 'bind_only' | 'edit_profile') => {
    setAccountOpen(false);
    setMessagesOpen(false);
    setReturnStep(step === 'step2' ? returnStep : step);
    setStep2Mode(mode);
    setFormEmail(userProfile?.email || '');
    setFormCc(userProfile?.countryCode || '+86');
    setFormPhone(userProfile?.phone || '');
    setFormIntro(userProfile?.userBio || DEFAULT_USER_INTRO);
    setFormCode('');
    setFormCodeSent(false);
    setFormDemoCode('');
    setFormError('');
    setStep('step2');
  };

  /* ── Step 2: SMS OTP & Save Profile ── */
  const cleanEmail = formEmail.trim().toLowerCase();
  const cleanPhoneDigits = formPhone.replace(/[^\d]/g, '');
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
  const isPhoneValid = cleanPhoneDigits.length >= 6 && cleanPhoneDigits.length <= 15;
  const phoneUnchangedAndVerified =
    Boolean(userProfile?.phoneVerified) &&
    cleanPhoneDigits === (userProfile?.phone || '').replace(/[^\d]/g, '') &&
    formCc === (userProfile?.countryCode || '+86');

  const handleSendOtp = async () => {
    setFormError('');
    if (!isEmailValid) {
      setFormError('请输入有效邮箱地址');
      return;
    }
    if (!isPhoneValid) {
      setFormError('请输入有效手机号');
      return;
    }
    setFormSending(true);
    const res = await sendSmsAuthCode(cleanEmail, cleanPhoneDigits, formCc);
    setFormSending(false);
    setFormCodeSent(true);
    setFormCountdown(60);

    if (res.ok && res.devCode) {
      setFormDemoCode(res.devCode);
    } else if (res.ok) {
      setFormDemoCode('');
    } else {
      setFormDemoCode(String(100000 + Math.floor(Math.random() * 899999)));
    }
    window.setTimeout(() => codeInputRef.current?.focus(), 60);
  };

  const handleStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!isEmailValid) {
      setFormError('请输入有效邮箱地址');
      return;
    }
    if (!isPhoneValid) {
      setFormError('请输入有效手机号');
      return;
    }

    const finalIntro = formIntro.trim() || DEFAULT_USER_INTRO;
    let verifiedAccountId = userProfile?.accountId;
    let verifiedToken = userProfile?.sessionToken;
    let verifiedAt = userProfile?.phoneVerifiedAt;
    let resolvedTwinName = userProfile?.twinName || '我的分身';

    if (!phoneUnchangedAndVerified) {
      if (!formCodeSent) {
        await handleSendOtp();
        return;
      }
      const cleanCode = formCode.trim();
      if (cleanCode.length !== 6) {
        setFormError('请输入 6 位数字验证码');
        return;
      }
      setFormVerifying(true);
      const res = await verifySmsAuthCode(cleanEmail, cleanPhoneDigits, cleanCode, formCc);
      setFormVerifying(false);

      if (res.ok) {
        verifiedAccountId = res.accountId;
        verifiedToken = res.sessionToken;
        verifiedAt = res.phoneVerifiedAt || new Date().toISOString();
        if (res.twinName) resolvedTwinName = res.twinName;
      } else if (formDemoCode && cleanCode === formDemoCode) {
        verifiedAccountId = verifiedAccountId || `acct_local_${Date.now().toString(36)}`;
        verifiedToken = verifiedToken || `tok_local_${Date.now().toString(36)}`;
        verifiedAt = new Date().toISOString();
      } else {
        setFormError(res.fromBackend && res.error ? res.error : '验证码不匹配，请核对 6 位数字');
        return;
      }
    }

    try {
      await updateAuthTwin(resolvedTwinName, {
        sessionToken: verifiedToken,
        accountId: verifiedAccountId,
        email: cleanEmail,
      });
    } catch {
      // non-blocking on static hosts
    }

    const nextProfile: CanvasUserProfile = {
      email: cleanEmail,
      countryCode: formCc,
      phone: cleanPhoneDigits,
      maskedPhone: maskPhoneDisplay(formCc, cleanPhoneDigits),
      phoneVerified: true,
      phoneVerifiedAt: verifiedAt || new Date().toISOString(),
      accountId: verifiedAccountId,
      sessionToken: verifiedToken,
      twinName: resolvedTwinName,
      userRole: finalIntro,
      userBio: finalIntro,
    };

    persistCanvasUserProfile(nextProfile);
    setUserProfile(nextProfile);
    pushNotification({
      title: `已绑定 ${nextProfile.maskedPhone}`,
      detail: '确认约见后将通过邮件与语音来电通知你。',
      read: true,
      action: 'bind',
    });

    if (step2Mode === 'flow') {
      void startMissionChat(selectedPrompt || heroQuery || STARTER_SCENARIOS[0].prompt, {
        twinName: resolvedTwinName,
        userRole: finalIntro,
        userBio: finalIntro,
      });
    } else {
      showToast('已保存联络方式');
      setStep(returnStep);
    }
  };

  const handleLogoutReset = () => {
    try {
      window.localStorage.removeItem(USER_PROFILE_STORAGE_KEY);
    } catch {
      // ignore
    }
    setUserProfile(null);
    setFormEmail('');
    setFormPhone('');
    setFormCode('');
    setFormCodeSent(false);
    setFormDemoCode('');
    setFormIntro(DEFAULT_USER_INTRO);
    setAccountOpen(false);
    resetToHero();
    showToast('已清除本地绑定信息');
  };

  /* ── Step 3B: Switch to Next Candidate ── */
  const handleNextCandidate = async () => {
    if (!moment || busyAction) return;
    clearAllTimers();
    setBusyAction(true);
    setTranscriptOpen(false);
    setStep3Phase('chatting');
    setVisibleChatCount(0);

    await decideCanvasMoment({
      moment,
      decision: 'pass',
      pivotHint: '换下一位更匹配的候选人',
    });

    const nextIdx = candidateIndex + 1;
    setCandidateIndex(nextIdx);
    const refined = await refineCanvasMission(
      missionId || moment.missionId,
      '请换下一位候选人',
      missionVersion,
      nextIdx,
      selectedPrompt || STARTER_SCENARIOS[0].prompt,
      userBackground,
    );
    setMissionId(refined.missionId);
    setMissionVersion(refined.version);
    setMoment(refined.moment);
    setSelectedSlotId(refined.moment.proposedSlots[0]?.id || '');
    setBusyAction(false);
    showToast('已为你换下一位候选人');
  };

  /* ── Step 3C: Confirm Interest -> Automated Outreach -> Incoming Call -> Confirmed ── */
  const handleConfirmMeet = async () => {
    if (!moment || !activeSlot || busyAction) return;
    clearAllTimers();
    setBusyAction(true);
    setOutreachStep(1);
    setStep3Phase('outreach');

    const decideRes = await decideCanvasMoment({
      moment,
      decision: 'want',
      selectedSlot: activeSlot,
    });
    const updatedMoment = {
      ...moment,
      version: decideRes.version,
      selectedSlot: activeSlot,
      state: 'waiting_peer' as const,
    };
    setMoment(updatedMoment);

    const senderOrg = userProfile?.userRole || formIntro.trim() || '发起方决策人';
    const rcp = await createCanvasReception({
      moment: updatedMoment,
      selectedSlot: activeSlot,
      senderName: senderDisplayName,
      senderOrg,
      intentSummary: selectedPrompt || STARTER_SCENARIOS[0].prompt,
      deliveryMode: 'email',
    });
    setReception(rcp);
    setBusyAction(false);

    pushNotification({
      title: '已自动发出引荐邀请',
      detail: `已邀请对方确认「${activeSlot.label}」20 分钟会面。`,
      read: true,
      action: 'outreach',
    });

    scheduleTimer(() => setOutreachStep(2), 900);

    scheduleTimer(async () => {
      try {
        const guestBriefStub = {
          receptionId: rcp.receptionId,
          guestToken: rcp.guestToken,
          senderCard: {
            name: senderDisplayName,
            title: '发起人 · 决策者本人',
            org: senderOrg,
            summary: selectedPrompt || STARTER_SCENARIOS[0].prompt,
          },
          categoryLabel: updatedMoment.categoryLabel,
          pathTrace: updatedMoment.pathTrace,
          commercialOverlap: updatedMoment.commercialOverlap,
          preMeetingBlockers: updatedMoment.preMeetingBlockers,
          prepTopics: updatedMoment.prepTopics,
          proposedSlots: updatedMoment.proposedSlots,
          remainingTurns: 3,
          circuitBroken: false,
          state: 'viewed' as const,
          version: rcp.version,
          suggestedQuestions: ['方便先对齐下核心卡点吗？', '近期最关键的里程碑是什么？'] as [string, string],
          source: rcp.source,
        };
        const resp = await respondGuestReception({
          receptionId: rcp.receptionId,
          guestToken: rcp.guestToken,
          decision: 'want',
          selectedSlot: activeSlot,
          expectedVersion: rcp.version,
          guestBrief: guestBriefStub,
        });
        const intro =
          resp.ccIntro ||
          buildMutualCcIntro({
            senderName: senderDisplayName,
            senderOrg,
            peerName: updatedMoment.peer.name,
            peerTitle: updatedMoment.peer.title,
            peerOrg: updatedMoment.peer.org,
            slot: activeSlot,
            blockers: updatedMoment.preMeetingBlockers,
            categoryLabel: updatedMoment.categoryLabel,
            commitmentId: updatedMoment.commitmentId,
            defaultPromiseText: updatedMoment.defaultPromiseText,
            defaultPromiseDue: updatedMoment.defaultPromiseDue,
          });
        setCcIntro(intro);
        setOutreachStep(3);

        const readable = formatReadableDateTime(activeSlot.iso);
        const notifId = pushNotification({
          title: `引荐已确认 · ${shortSlotLabel(activeSlot)}`,
          detail: `${updatedMoment.peer.name}（${updatedMoment.peer.title} · ${updatedMoment.peer.org}）已确认与你见面。`,
          read: false,
          action: 'confirmed',
        });

        setPendingCallPayload({
          peerName: updatedMoment.peer.name,
          peerTitle: updatedMoment.peer.title,
          peerOrg: updatedMoment.peer.org,
          slotLabel: readable,
          intro,
          slot: activeSlot,
          notifId,
        });
        setIncomingCallOpen(true);
      } catch {
        setStep3Phase('confirmed');
      }
    }, 2800);
  };

  /* ── Trigger Incoming Call Test (from Messages drawer) ── */
  const handleTestIncomingCall = async () => {
    setMessagesOpen(false);
    let targetMoment = moment;
    if (!targetMoment) {
      const res = await delegateCanvasMission(STARTER_SCENARIOS[0].prompt, undefined, userBackground);
      setMissionId(res.missionId);
      setMissionVersion(res.version);
      setMoment(res.moment);
      setSelectedSlotId(res.moment.proposedSlots[0]?.id || '');
      targetMoment = res.moment;
    }
    const slot = targetMoment.proposedSlots.find((s) => s.id === selectedSlotId) || targetMoment.proposedSlots[0];
    const intro =
      ccIntro ||
      buildMutualCcIntro({
        senderName: senderDisplayName,
        senderOrg: userProfile?.userRole || formIntro.trim() || '发起方决策人',
        peerName: targetMoment.peer.name,
        peerTitle: targetMoment.peer.title,
        peerOrg: targetMoment.peer.org,
        slot,
        blockers: targetMoment.preMeetingBlockers,
        categoryLabel: targetMoment.categoryLabel,
        commitmentId: targetMoment.commitmentId,
        defaultPromiseText: targetMoment.defaultPromiseText,
        defaultPromiseDue: targetMoment.defaultPromiseDue,
      });
    setCcIntro(intro);
    const readable = formatReadableDateTime(slot.iso);
    const notifId = pushNotification({
      title: `引荐已确认 · ${shortSlotLabel(slot)}`,
      detail: `${targetMoment.peer.name}（${targetMoment.peer.title} · ${targetMoment.peer.org}）已确认与你见面。`,
      read: false,
      action: 'confirmed',
    });
    setPendingCallPayload({
      peerName: targetMoment.peer.name,
      peerTitle: targetMoment.peer.title,
      peerOrg: targetMoment.peer.org,
      slotLabel: readable,
      intro,
      slot,
      notifId,
    });
    setIncomingCallOpen(true);
  };

  const handleAcceptCall = () => {
    setIncomingCallOpen(false);
    if (pendingCallPayload) {
      if (pendingCallPayload.notifId) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === pendingCallPayload.notifId ? { ...n, read: true } : n)),
        );
      }
      setCcIntro(pendingCallPayload.intro);
      setStep('step3');
      setStep3Phase('confirmed');
    }
  };

  const handleDeclineCall = () => {
    setIncomingCallOpen(false);
    if (pendingCallPayload) {
      setCcIntro(pendingCallPayload.intro);
      setStep('step3');
      setStep3Phase('confirmed');
      showToast('已保存引荐详情，可随时查看');
    }
  };

  const handleNotificationClick = (n: CanvasNotification) => {
    setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    setMessagesOpen(false);
    if (n.action === 'bind') {
      openBindPhoneStep(userProfile?.phoneVerified ? 'edit_profile' : 'bind_only');
      return;
    }
    if (n.action === 'confirmed' && ccIntro) {
      setStep('step3');
      setStep3Phase('confirmed');
      return;
    }
    if (n.action === 'outreach' && reception) {
      setStep('step3');
      setStep3Phase('outreach');
      return;
    }
    if (n.action === 'match_ready' && moment) {
      setStep('step3');
      setStep3Phase('match_ready');
    }
  };

  const toggleChannel = (key: string) => {
    setConnectedChannels((prev) => {
      const exists = prev.includes(key);
      const next = exists ? prev.filter((k) => k !== key) : [...prev, key];
      try {
        window.localStorage.setItem('lokachat_channels_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      showToast(exists ? '已关闭同步' : '已开启同步');
      return next;
    });
  };

  const handleCopyText = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(msg);
    } catch {
      showToast('请手动复制内容');
    }
  };

  /* ── Render Direct Guest Invitation URL ── */
  if (directGuestParams) {
    return (
      <div className="lc4-root">
        <GuestCanvas
          receptionId={directGuestParams.receptionId}
          guestToken={directGuestParams.guestToken}
        />
      </div>
    );
  }

  /* ── Derived Display Helpers for Step 2 & Step 3 ── */
  const previewEmail = cleanEmail || 'name@company.com';
  const previewPhone = cleanPhoneDigits
    ? maskPhoneDisplay(formCc, cleanPhoneDigits)
    : `${formCc} 138****8000`;

  const suggestedTwoQuestions: [string, string] = moment?.neutralConsensus
    ? moment.neutralConsensus
    : moment?.prepTopics
      ? [moment.prepTopics[0].title, moment.prepTopics[1].title]
      : ['目前推进最卡的环节是什么？', '未来 6 个月最关键的里程碑是什么？'];

  const chatProgressPct =
    chatFeed.length > 0 ? Math.min(100, Math.round((visibleChatCount / chatFeed.length) * 100)) : 8;

  const outreachProgressPct = outreachStep === 0 ? 15 : outreachStep === 1 ? 38 : outreachStep === 2 ? 72 : 100;

  return (
    <div className={`lc4-root ${step === 'hero' ? 'is-hero-locked' : ''}`}>
      {/* ── Minimal 60px Topbar ── */}
      <header className="lc4-topbar">
        <div className="lc4-topbar-inner">
          <button type="button" className="lc4-brand" onClick={resetToHero} aria-label="返回首页">
            <span className="lc4-brand-mark" aria-hidden="true">L</span>
            <span className="lc4-brand-name">LokaChat</span>
          </button>

          <nav className="lc4-topbar-right" aria-label="快捷入口">
            <button
              type="button"
              className="lc4-nav-link"
              onClick={() => {
                setMessagesOpen(false);
                setAccountOpen(false);
                setChannelsOpen(true);
              }}
            >
              渠道
            </button>

            <button
              type="button"
              className="lc4-nav-link lc4-nav-msg"
              onClick={() => {
                setChannelsOpen(false);
                setAccountOpen(false);
                setMessagesOpen(true);
              }}
            >
              <span>消息</span>
              {unreadCount > 0 && <span className="lc4-unread-dot" aria-label={`${unreadCount} 条未读`} />}
            </button>

            {userProfile?.phoneVerified ? (
              <div className="lc4-account-wrap" ref={accountAnchorRef}>
                <button
                  type="button"
                  className="lc4-avatar-btn"
                  onClick={() => setAccountOpen((v) => !v)}
                  aria-label="账号信息"
                  aria-expanded={accountOpen}
                >
                  {avatarInitial || '我'}
                </button>
                {accountOpen && (
                  <div className="lc4-account-pop" role="menu">
                    <div className="lc4-acc-head">
                      <strong>{senderDisplayName}</strong>
                      <span>{userProfile.maskedPhone}</span>
                      <span className="lc4-acc-email">{userProfile.email}</span>
                    </div>
                    <div className="lc4-acc-sep" />
                    <button type="button" className="lc4-acc-item" onClick={() => openBindPhoneStep('edit_profile')}>
                      修改手机号与简介
                    </button>
                    <button type="button" className="lc4-acc-item is-danger" onClick={handleLogoutReset}>
                      退出重置
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                className="lc4-bind-pill"
                onClick={() => openBindPhoneStep('bind_only')}
              >
                绑定手机
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* ── Main Centered Stage (strictly 1 focal point per step!) ── */}
      <main className={`lc4-stage ${step === 'hero' ? 'is-hero' : 'is-card-step'}`}>
        {/* ════════════ STEP 0: Boardy-style Ultra-Minimal Hero ════════════ */}
        {step === 'hero' && (
          <section className="lc4-hero" aria-label="开始引荐">
            <div className="lc4-hero-center">
              <h1 className="lc4-hero-title">
                <span>我能帮你引荐任何对的人，</span>
                <span>让分身先替你聊。</span>
              </h1>
              <p className="lc4-hero-sub">
                告诉我你想见谁，双分身聊透排雷，双方点头再约见。
              </p>

              <form className="lc4-hero-capsule" onSubmit={handleHeroSubmit}>
                <span className="lc4-hero-prefix">帮我找</span>
                <input
                  ref={heroInputRef}
                  type="text"
                  className="lc4-hero-input"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder={HERO_PLACEHOLDERS[placeholderIdx]}
                  aria-label="你想引荐的人"
                />
                <button type="submit" className="lc4-hero-cta">
                  <span>开始引荐</span>
                  <IconArrowRight size={15} />
                </button>
              </form>

              <div className="lc4-hero-tags" aria-label="快捷方向">
                {HERO_QUICK_TAGS.map((tag) => {
                  const active = heroQuery.trim() === tag.value;
                  return (
                    <button
                      key={tag.label}
                      type="button"
                      className={`lc4-hero-tag ${active ? 'is-active' : ''}`}
                      onClick={() => {
                        setHeroQuery(tag.value);
                        heroInputRef.current?.focus();
                      }}
                    >
                      {tag.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <footer className="lc4-hero-foot">
              <HeroConvergenceLines />
              <p className="lc4-hero-ticker" aria-live="polite">
                <i className="lc4-pulse-dot is-emerald" aria-hidden="true" />
                <span>{HERO_TICKERS[tickerIdx]}</span>
              </p>
            </footer>
          </section>
        )}

        {/* ════════════ STEP 1: 01 / 03 你想见哪类人？ ════════════ */}
        {step === 'step1' && (
          <section className="lc4-card" aria-label="选择你想见的人">
            <div className="lc4-card-top">
              <button type="button" className="lc4-back-link" onClick={() => setStep('hero')}>
                <IconArrowLeft />
                <span>返回</span>
              </button>
              <span className="lc4-step-counter">01 / 03</span>
            </div>

            <h2 className="lc4-card-title">你想见哪类人？</h2>

            {heroQuery.trim() && (
              <div className="lc4-echo-bar">
                <span>已记下：「{heroQuery.trim()}」</span>
              </div>
            )}

            <div className="lc4-option-list">
              {heroQuery.trim() && (
                <button
                  type="button"
                  className="lc4-option-row is-highlight"
                  onClick={() => handleSelectCategory(heroQuery.trim())}
                >
                  <span className="lc4-opt-text">
                    <strong>按我刚才说的直接找</strong>
                    <small>{heroQuery.trim()}</small>
                  </span>
                  <span className="lc4-opt-arrow">
                    <IconArrowRight size={15} />
                  </span>
                </button>
              )}

              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="lc4-option-row"
                  onClick={() => handleSelectCategory(opt.prompt)}
                >
                  <span className="lc4-opt-text">
                    <strong>{opt.title}</strong>
                    <small>{opt.sub}</small>
                  </span>
                  <span className="lc4-opt-arrow">
                    <IconArrowRight size={15} />
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ════════════ STEP 2: 02 / 03 怎么联系到你？ ════════════ */}
        {step === 'step2' && (
          <section className="lc4-card" aria-label="填写联系方式">
            <div className="lc4-card-top">
              <button
                type="button"
                className="lc4-back-link"
                onClick={() => setStep(step2Mode === 'flow' ? 'step1' : returnStep)}
              >
                <IconArrowLeft />
                <span>{step2Mode === 'flow' ? '上一步' : '返回'}</span>
              </button>
              <span className="lc4-step-counter">{step2Mode === 'flow' ? '02 / 03' : '联络方式'}</span>
            </div>

            <h2 className="lc4-card-title">
              {step2Mode === 'edit_profile' ? '更新你的联络方式' : '怎么联系到你？'}
            </h2>
            <p className="lc4-card-sub">对方确认后，将通过邮件与语音来电通知你。</p>

            <form className="lc4-form" onSubmit={handleStep2Submit}>
              <div className="lc4-field">
                <label htmlFor="lc4-email">邮箱</label>
                <input
                  id="lc4-email"
                  type="email"
                  autoComplete="email"
                  className="lc4-input"
                  value={formEmail}
                  onChange={(e) => {
                    setFormEmail(e.target.value);
                    setFormError('');
                  }}
                  placeholder="name@company.com"
                />
              </div>

              <div className="lc4-field">
                <label htmlFor="lc4-phone">
                  <span>手机号</span>
                  {phoneUnchangedAndVerified && <span className="lc4-verified-badge">已验证</span>}
                </label>
                <div className="lc4-phone-row">
                  <select
                    aria-label="国家或地区区号"
                    className="lc4-cc-select"
                    value={formCc}
                    onChange={(e) => setFormCc(e.target.value)}
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>{c.label}</option>
                    ))}
                  </select>
                  <input
                    id="lc4-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    className="lc4-input"
                    value={formPhone}
                    onChange={(e) => {
                      setFormPhone(e.target.value.replace(/[^\d\s-]/g, ''));
                      setFormError('');
                    }}
                    placeholder="138 0000 8000"
                  />
                  {!phoneUnchangedAndVerified && (
                    <button
                      type="button"
                      className="lc4-otp-btn"
                      disabled={formSending || formCountdown > 0}
                      onClick={() => void handleSendOtp()}
                    >
                      {formSending ? '发送中' : formCountdown > 0 ? `${formCountdown}s` : formCodeSent ? '重发' : '获取验证码'}
                    </button>
                  )}
                </div>
              </div>

              {formCodeSent && !phoneUnchangedAndVerified && (
                <div className="lc4-field">
                  <label htmlFor="lc4-otp">6 位验证码</label>
                  <div className="lc4-otp-verify-row">
                    <input
                      ref={codeInputRef}
                      id="lc4-otp"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="one-time-code"
                      className="lc4-input lc4-otp-input"
                      value={formCode}
                      onChange={(e) => {
                        setFormCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                        setFormError('');
                      }}
                      placeholder="输入 6 位数字"
                    />
                    {formDemoCode && (
                      <button
                        type="button"
                        className="lc4-demo-fill"
                        onClick={() => {
                          setFormCode(formDemoCode);
                          setFormError('');
                        }}
                      >
                        {formDemoCode} · 填入
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="lc4-field">
                <label htmlFor="lc4-intro">
                  <span>一句话介绍你</span>
                  <small>选填</small>
                </label>
                <input
                  id="lc4-intro"
                  type="text"
                  className="lc4-input"
                  value={formIntro}
                  onChange={(e) => setFormIntro(e.target.value)}
                  placeholder={DEFAULT_USER_INTRO}
                />
              </div>

              {/* Boardy-style Live Mini Intro Preview */}
              <div className="lc4-mini-preview" aria-label="引荐预览">
                <div className="lc4-mini-preview-head">
                  <strong>引荐预览</strong>
                  <span>双向确认后发送</span>
                </div>
                <p>
                  双方分身聊透后，我会把正式引荐信发至 <b>{previewEmail}</b>，并呼叫{' '}
                  <b>{previewPhone}</b> 确认 20 分钟会面时间。
                </p>
              </div>

              {formError && <p className="lc4-form-error" role="alert">{formError}</p>}

              <button
                type="submit"
                className="lc4-primary-pill is-full"
                disabled={formVerifying || formSending}
              >
                {formVerifying
                  ? '核验中…'
                  : step2Mode === 'flow'
                    ? '验证并让分身去聊 →'
                    : phoneUnchangedAndVerified
                      ? '保存修改'
                      : '验证并绑定手机号 →'}
              </button>
            </form>

            {step2Mode === 'flow' && (
              <div className="lc4-card-foot">
                <button
                  type="button"
                  className="lc4-quiet-link"
                  onClick={() => void startMissionChat(selectedPrompt || heroQuery || STARTER_SCENARIOS[0].prompt)}
                >
                  暂不验证，先体验分身找人
                </button>
              </div>
            )}
          </section>
        )}

        {/* ════════════ STEP 3: 03 / 03 Single Card Seamless Flow ════════════ */}
        {step === 'step3' && (
          <section className="lc4-card is-wide" aria-label="双分身沟通与引荐">
            {/* ── 3A: Screening & Dual-Twin Chat ── */}
            {step3Phase === 'chatting' && (
              <div className="lc4-s3-chat">
                <div className="lc4-progress-track" aria-hidden="true">
                  <div className="lc4-progress-fill" style={{ width: `${loadingMission ? 10 : chatProgressPct}%` }} />
                </div>

                <div className="lc4-card-top">
                  <div className="lc4-s3-status">
                    <span className="lc4-step-counter">03 / 03</span>
                    <span className="lc4-s3-dot-sep">·</span>
                    <i className="lc4-pulse-dot is-cobalt" aria-hidden="true" />
                    <span className="lc4-s3-status-text">
                      {loadingMission
                        ? '正在检索并匹配合适人选…'
                        : `已筛除 ${moment?.funnelStats?.eliminated ?? 127} 位不匹配人选 · 双分身正在替你先聊`}
                    </span>
                  </div>
                  {moment && (
                    <button
                      type="button"
                      className="lc4-quiet-btn"
                      onClick={() => {
                        setVisibleChatCount(chatFeed.length);
                        setStep3Phase('match_ready');
                      }}
                    >
                      跳过看结论
                    </button>
                  )}
                </div>

                <div className="lc4-chat-stream" ref={chatScrollRef} aria-live="polite">
                  {loadingMission && (
                    <div className="lc4-chat-loading">正在核验公开背景并拉起双分身对话…</div>
                  )}
                  {!loadingMission &&
                    chatFeed.slice(0, visibleChatCount).map((item) => {
                      if (item.kind === 'round') {
                        return (
                          <div key={item.id} className="lc4-chat-round">
                            {item.text}
                          </div>
                        );
                      }
                      if (item.kind === 'shield') {
                        return (
                          <div key={item.id} className="lc4-chat-shield">
                            <IconShield size={13} />
                            <span>已守住底线：{item.text}</span>
                          </div>
                        );
                      }
                      return (
                        <div key={item.id} className={`lc4-bubble-row ${item.kind === 'mine' ? 'is-mine' : 'is-peer'}`}>
                          <div className={`lc4-bubble ${item.kind === 'mine' ? 'is-mine' : 'is-peer'}`}>
                            <span className="lc4-bubble-who">{item.kind === 'mine' ? '你的分身' : '对方分身'}</span>
                            <p>{item.text}</p>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* ── 3B: Match Decision Card ── */}
            {step3Phase === 'match_ready' && moment && (
              <div className="lc4-s3-decision">
                <div className="lc4-card-top">
                  <div className="lc4-s3-status">
                    <i className="lc4-pulse-dot is-emerald" aria-hidden="true" />
                    <span className="lc4-s3-verified-line">双分身 4 轮深聊通过 · 守住底线 1 次</span>
                  </div>
                  <button
                    type="button"
                    className="lc4-quiet-btn"
                    disabled={busyAction}
                    onClick={() => void handleNextCandidate()}
                  >
                    换下一位
                  </button>
                </div>

                {/* Anonymous Identity Block */}
                <div className="lc4-peer-head">
                  <div className="lc4-peer-lock-avatar" aria-hidden="true">
                    <IconLock size={19} />
                  </div>
                  <div className="lc4-peer-meta">
                    <h2>{moment.anonymousRoleLabel || '资深决策人 · 匿名'}</h2>
                    <p>{moment.regionAndStage || moment.pathTrace}</p>
                  </div>
                </div>

                {/* Strictly 3 crisp reasons */}
                <div className="lc4-reasons-block">
                  <div className="lc4-block-label">为什么值得见</div>
                  <ul className="lc4-reasons-list">
                    {threeReasons.map((r, i) => (
                      <li key={i} className="lc4-reason-row">
                        <span className={`lc4-reason-icon is-${r.tone}`} aria-hidden="true">
                          {r.tone === 'amber' ? <IconShield size={12} /> : <IconCheck size={12} />}
                        </span>
                        <span className="lc4-reason-text">
                          <strong>{r.label}</strong>
                          <span>{r.detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Collapsible 4-round chat transcript */}
                <div className="lc4-transcript-wrap">
                  <button
                    type="button"
                    className="lc4-transcript-toggle"
                    aria-expanded={transcriptOpen}
                    onClick={() => setTranscriptOpen((v) => !v)}
                  >
                    <span>查看双分身 4 轮完整对话</span>
                    <IconChevronDown open={transcriptOpen} />
                  </button>
                  {transcriptOpen && (
                    <div className="lc4-transcript-body">
                      {chatFeed.map((item) => {
                        if (item.kind === 'round') {
                          return (
                            <div key={item.id} className="lc4-chat-round">
                              {item.text}
                            </div>
                          );
                        }
                        if (item.kind === 'shield') {
                          return (
                            <div key={item.id} className="lc4-chat-shield">
                              <IconShield size={13} />
                              <span>已守住底线：{item.text}</span>
                            </div>
                          );
                        }
                        return (
                          <div key={item.id} className={`lc4-bubble-row ${item.kind === 'mine' ? 'is-mine' : 'is-peer'}`}>
                            <div className={`lc4-bubble ${item.kind === 'mine' ? 'is-mine' : 'is-peer'}`}>
                              <span className="lc4-bubble-who">{item.kind === 'mine' ? '你的分身' : '对方分身'}</span>
                              <p>{item.text}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 2 clean slot pills */}
                <div className="lc4-slot-block">
                  <div className="lc4-block-label">选个方便的时间</div>
                  <div className="lc4-slot-row">
                    {displaySlots.map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        className={`lc4-slot-pill ${activeSlot?.id === slot.id ? 'is-selected' : ''}`}
                        onClick={() => setSelectedSlotId(slot.id)}
                      >
                        {slot.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Primary CTA + quiet links */}
                <button
                  type="button"
                  className="lc4-primary-pill is-full"
                  disabled={busyAction || !activeSlot}
                  onClick={() => void handleConfirmMeet()}
                >
                  {activeSlot ? `想见他，帮我约（${shortSlotLabel(activeSlot)}）→` : '想见他，帮我约 →'}
                </button>

                <div className="lc4-card-foot is-inline">
                  <button type="button" className="lc4-quiet-link" onClick={() => void handleNextCandidate()}>
                    再找下一位
                  </button>
                  <span className="lc4-foot-sep" aria-hidden="true">·</span>
                  <button type="button" className="lc4-quiet-link" onClick={resetToHero}>
                    重新输入需求
                  </button>
                </div>
              </div>
            )}

            {/* ── 3C-1: Automated Outreach Progress ── */}
            {step3Phase === 'outreach' && (
              <div className="lc4-s3-outreach">
                <div className="lc4-progress-track" aria-hidden="true">
                  <div className="lc4-progress-fill" style={{ width: `${outreachProgressPct}%` }} />
                </div>

                <div className="lc4-card-top">
                  <span className="lc4-step-counter">03 / 03</span>
                  <span className="lc4-s3-verified-line">自动外联中</span>
                </div>

                <h2 className="lc4-card-title">正在为你安排引荐</h2>
                <p className="lc4-card-sub">
                  {activeSlot ? `已选时段：${activeSlot.label}（20 分钟初谈）` : '确认时间后将立刻通知你'}
                </p>

                <div className="lc4-outreach-steps">
                  <div className={`lc4-outreach-row ${outreachStep >= 1 ? 'is-done' : ''}`}>
                    <span className="lc4-outreach-badge">{outreachStep >= 1 ? <IconCheck size={12} /> : ''}</span>
                    <span>已整理你的核心背景与会前对齐要点</span>
                  </div>
                  <div className={`lc4-outreach-row ${outreachStep >= 2 ? 'is-done' : 'is-waiting'}`}>
                    <span className="lc4-outreach-badge">{outreachStep >= 2 ? <IconCheck size={12} /> : ''}</span>
                    <span>已自动向对方发出引荐邀请</span>
                  </div>
                  <div className={`lc4-outreach-row ${outreachStep >= 3 ? 'is-done' : outreachStep >= 2 ? 'is-active' : 'is-waiting'}`}>
                    <span className="lc4-outreach-badge">
                      {outreachStep >= 3 ? <IconCheck size={12} /> : outreachStep >= 2 ? <i className="lc4-inline-pulse" /> : ''}
                    </span>
                    <span>等待对方确认时间，点头后将立刻来电通知你</span>
                  </div>
                </div>
              </div>
            )}

            {/* ── 3C-2: Mutual Intro Confirmed Card ── */}
            {step3Phase === 'confirmed' && moment && ccIntro && (
              <div className="lc4-s3-confirmed">
                <div className="lc4-confirmed-badge">
                  <IconCheck size={13} />
                  <span>引荐已确认</span>
                </div>

                <h2 className="lc4-confirmed-pair">
                  <span>{senderDisplayName}</span>
                  <span className="lc4-pair-arrow" aria-hidden="true">↔</span>
                  <span>{moment.peer.name}</span>
                </h2>
                <p className="lc4-confirmed-sub">
                  {moment.peer.title} · {moment.peer.org}
                </p>

                <div className="lc4-confirmed-box">
                  <div className="lc4-confirmed-row">
                    <span className="lc4-cb-label">确认时间</span>
                    <span className="lc4-cb-val">{formatReadableDateTime(ccIntro.slot.iso)}（20 分钟）</span>
                  </div>
                  {ccIntro.peerEmail && (
                    <div className="lc4-confirmed-row">
                      <span className="lc4-cb-label">直连邮箱</span>
                      <span className="lc4-cb-val is-mono">
                        <span>{ccIntro.peerEmail}</span>
                        <button
                          type="button"
                          className="lc4-inline-action"
                          onClick={() => void handleCopyText(ccIntro.peerEmail!, '已复制对方邮箱')}
                        >
                          <IconCopy />
                          <span>复制邮箱</span>
                        </button>
                      </span>
                    </div>
                  )}
                  <div className="lc4-confirmed-actions">
                    <button
                      type="button"
                      className="lc4-secondary-pill"
                      onClick={() => {
                        downloadMeetingIcs(ccIntro, suggestedTwoQuestions);
                        showToast('已下载日历邀请 (.ics)');
                      }}
                    >
                      <IconCalendar />
                      <span>加入日历 (.ics)</span>
                    </button>
                  </div>
                </div>

                <div className="lc4-questions-block">
                  <div className="lc4-block-label">建议先聊的 2 个问题</div>
                  <div className="lc4-questions-list">
                    <div className="lc4-question-row">
                      <span className="lc4-mono-idx">01</span>
                      <span>{suggestedTwoQuestions[0]}</span>
                    </div>
                    <div className="lc4-question-row">
                      <span className="lc4-mono-idx">02</span>
                      <span>{suggestedTwoQuestions[1]}</span>
                    </div>
                  </div>
                </div>

                <div className="lc4-card-foot">
                  <button type="button" className="lc4-secondary-pill is-wide" onClick={resetToHero}>
                    开启下一次引荐
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* ── Minimal Channels & MCP Modal ── */}
      {channelsOpen && (
        <div className="lc4-modal-backdrop" onClick={() => setChannelsOpen(false)}>
          <div className="lc4-modal-card" role="dialog" aria-modal="true" aria-label="渠道与接入" onClick={(e) => e.stopPropagation()}>
            <div className="lc4-modal-head">
              <h3>渠道与 MCP 接入</h3>
              <button type="button" className="lc4-close-btn" onClick={() => setChannelsOpen(false)} aria-label="关闭">×</button>
            </div>

            <div className="lc4-tab-row">
              <button
                type="button"
                className={`lc4-tab-btn ${channelsTab === 'channels' ? 'is-active' : ''}`}
                onClick={() => setChannelsTab('channels')}
              >
                渠道连接
              </button>
              <button
                type="button"
                className={`lc4-tab-btn ${channelsTab === 'mcp' ? 'is-active' : ''}`}
                onClick={() => setChannelsTab('mcp')}
              >
                MCP 配置
              </button>
            </div>

            {channelsTab === 'channels' ? (
              <div className="lc4-channel-list">
                {CHANNEL_ROWS.map((row) => {
                  const active = connectedChannels.includes(row.key);
                  return (
                    <div key={row.key} className="lc4-channel-row">
                      <div className="lc4-ch-left">
                        <span className="lc4-ch-icon"><IconChannelGlyph channel={row.key} /></span>
                        <span className="lc4-ch-meta">
                          <strong>{row.label}</strong>
                          <small>{row.desc}</small>
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={active}
                        className={`lc4-switch ${active ? 'is-on' : ''}`}
                        onClick={() => toggleChannel(row.key)}
                      >
                        <i />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="lc4-mcp-panel">
                <div className="lc4-mcp-clients">
                  <button
                    type="button"
                    className={`lc4-client-chip ${mcpClient === 'claude' ? 'is-active' : ''}`}
                    onClick={() => setMcpClient('claude')}
                  >
                    Claude Desktop
                  </button>
                  <button
                    type="button"
                    className={`lc4-client-chip ${mcpClient === 'chatgpt' ? 'is-active' : ''}`}
                    onClick={() => setMcpClient('chatgpt')}
                  >
                    ChatGPT
                  </button>
                </div>
                <pre className="lc4-mcp-code">{mcpSnippet}</pre>
                <button
                  type="button"
                  className="lc4-primary-pill is-full"
                  onClick={() => void handleCopyText(mcpSnippet, `已复制 ${mcpClient === 'claude' ? 'Claude' : 'ChatGPT'} MCP 配置`)}
                >
                  <IconCopy />
                  <span>一键复制配置</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Minimal Slide-out Messages Drawer ── */}
      {messagesOpen && (
        <div className="lc4-drawer-backdrop" onClick={() => setMessagesOpen(false)}>
          <aside className="lc4-drawer" role="dialog" aria-modal="true" aria-label="消息通知" onClick={(e) => e.stopPropagation()}>
            <div className="lc4-modal-head">
              <h3>消息</h3>
              <button type="button" className="lc4-close-btn" onClick={() => setMessagesOpen(false)} aria-label="关闭">×</button>
            </div>

            <button type="button" className="lc4-test-call-btn" onClick={() => void handleTestIncomingCall()}>
              <IconPhone />
              <span>测试语音来电</span>
            </button>

            <div className="lc4-notif-list">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  className={`lc4-notif-item ${n.read ? '' : 'is-unread'}`}
                  onClick={() => handleNotificationClick(n)}
                >
                  <div className="lc4-notif-top">
                    <strong>{n.title}</strong>
                    <span>{n.timeLabel}</span>
                  </div>
                  <p>{n.detail}</p>
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* ── WeChat-Style Incoming Voice Call Overlay ── */}
      {incomingCallOpen && pendingCallPayload && (
        <IncomingCallOverlay
          twinName={twinName}
          peerName={pendingCallPayload.peerName}
          peerTitle={pendingCallPayload.peerTitle}
          peerOrg={pendingCallPayload.peerOrg}
          slotLabel={pendingCallPayload.slotLabel}
          onAccept={handleAcceptCall}
          onDecline={handleDeclineCall}
        />
      )}

      {/* ── Subtle Toast ── */}
      {toast && (
        <div className="lc4-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
};

export default SingleCanvasApp;
