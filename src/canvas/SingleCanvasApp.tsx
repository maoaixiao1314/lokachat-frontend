import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  sendSmsAuthCode,
  updateAuthTwin,
  verifySmsAuthCode,
} from '../api/platform';
import { usePrivyBridge } from '../tv/PrivyStudioBridge';
import {
  BOARDY_CATEGORIES,
  buildMutualCcIntro,
  createCanvasReception,
  decideCanvasMoment,
  delegateCanvasMission,
  fetchCanvasMemory,
  getMcpConfigSnippet,
  maskPhoneDisplay,
  readLocalCanvasMemory,
  refineCanvasMission,
  respondGuestReception,
  updateCanvasMemory,
  type MomentCardData,
  type MutualCcIntro,
  type ReceptionData,
  type ScenarioKey,
  type TwinLoungeRound,
  type TwinMemorySnapshot,
  type TwinToneStyle,
  type UserBackgroundInput,
} from './canvasApi';
import { GlobeHorizon } from './GlobeHorizon';
import { GuestCanvas } from './GuestCanvas';
import { MyTwinView } from './MyTwinView';
import { TwinParticleOrb } from './TwinParticleOrb';
import {
  persistCanvasUserProfile,
  readCanvasUserProfile,
  USER_PROFILE_STORAGE_KEY,
  type CanvasUserProfile,
} from './RegistrationGate';
import './canvas.css';

/* ── Types ── */
type AppView = 'landing' | 'studio' | 'twin';
type ModalStep = null | 'who' | 'contact';
type ModalOrigin = 'flow' | 'edit_profile';
type StudioPhase = 'chatting' | 'match_ready' | 'outreach' | 'confirmed';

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

interface KvRow {
  label: string;
  value: string;
  tone?: 'default' | 'emerald' | 'amber';
}

/* ── Editorial Copy Constants (100% Boardy + Twin Pure Intro) ── */
const HERO_PLACEHOLDERS = [
  '北美具身智能领投人',
  '没挂简历的 AI 创始 CTO',
  '有采购痛点的企业客户',
  '技能互补的联合创始人',
  '自有现金池的战略买方',
  '懂北美量产的一线操盘手',
] as const;

const HERO_SHORTCUTS: ReadonlyArray<{
  id: ScenarioKey;
  label: string;
  query: string;
  prompt: string;
}> = [
  {
    id: 'fundraising',
    label: '北美领投人',
    query: '北美具身智能领投人',
    prompt: BOARDY_CATEGORIES[1].prompt,
  },
  {
    id: 'customer',
    label: '企业买方客户',
    query: '有采购痛点的企业客户',
    prompt: BOARDY_CATEGORIES[0].prompt,
  },
  {
    id: 'talent',
    label: '隐性 AI 创始 CTO',
    query: '没挂简历的 AI 创始 CTO',
    prompt: BOARDY_CATEGORIES[2].prompt,
  },
  {
    id: 'acquisition',
    label: '战略买方',
    query: '自有现金池的战略买方',
    prompt: BOARDY_CATEGORIES[4].prompt,
  },
];

const HOW_STEPS = [
  {
    num: '01',
    title: '告诉分身你在做什么、缺什么人',
    desc: '不用知道对方名字，也不用去名单里海投。',
  },
  {
    num: '02',
    title: '双分身私下先聊 4 轮核验',
    desc: '跨出你的现有关系网筛人，核对方向并守住底线。',
  },
  {
    num: '03',
    title: '双方都点头，正式发信引荐',
    desc: '只有两头都同意，才互换姓名邮箱并发出双人引荐信。',
  },
] as const;

const AI_STEPS = [
  { num: '01', title: 'AI 替你写第一版简介' },
  { num: '02', title: '你批准才发给分身' },
  { num: '03', title: '双分身私下帮你找到对的人' },
] as const;

const CHANNEL_LIST = [
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'imessage', label: 'iMessage' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'email', label: 'Email' },
] as const;

const COUNTRY_CODES = [
  { code: '+86', label: '+86' },
  { code: '+1', label: '+1' },
  { code: '+852', label: '+852' },
  { code: '+65', label: '+65' },
  { code: '+44', label: '+44' },
  { code: '+81', label: '+81' },
] as const;

const DEFAULT_USER_INTRO = 'AI 硬件创始人 · A 轮融资中';
const INTRO_STORAGE_KEY = 'lokachat_canvas4_intro_v1';
const TWIN_NAME_STORAGE_KEY = 'lokachat_twin_name';
const BOUNDARY_RULE_RE = /(绝不|不要|禁止|底价|估值|排他|不找|别提|红线)/;

const TONE_LABELS: Record<TwinToneStyle, string> = {
  direct: '直接干练',
  warm: '温和开放',
  rigorous: '严谨务实',
};

function readInitialTwinName(profile: CanvasUserProfile | null): string {
  if (profile?.twinName?.trim()) return profile.twinName.trim();
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(TWIN_NAME_STORAGE_KEY);
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // ignore
    }
  }
  return '我的分身';
}

function readInitialUserIntro(profile: CanvasUserProfile | null): string {
  if (profile?.userBio?.trim()) return profile.userBio.trim();
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(INTRO_STORAGE_KEY);
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // ignore
    }
  }
  return DEFAULT_USER_INTRO;
}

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

function cleanAnonymousRole(raw?: string, fallback?: string): string {
  if (!raw) return fallback || '已核验决策人';
  return raw.replace(/\s*·\s*匿名\s*$/g, '').trim();
}

function guessCategoryFromText(text: string): ScenarioKey {
  const lower = text.toLowerCase();
  if (/(联合创始人|技能互补|co-founder|cofounder)/.test(lower)) return 'cofounder';
  if (/(战略买方|并购|收购|投资机会|现金流|净利|m&a|acquisition)/.test(lower)) return 'acquisition';
  if (/(领投|投资人|融资|天使|vc|基金|investor|fundrais)/.test(lower)) return 'fundraising';
  if (/(人才|工程师|cto|招聘|架构师|技术合伙|wellfound|简历)/.test(lower)) return 'talent';
  if (/(客户|企业买方|渠道|销售|采购|试点|poc|买方)/.test(lower)) return 'customer';
  if (/(专家|操盘手|顾问|量产|供应链负责人|避坑)/.test(lower)) return 'expert';
  if (/(合伙人)/.test(lower)) return 'cofounder';
  return 'fundraising';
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
          text: shieldText || '敏感条款已留给两位真人直聊',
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
          text: shieldText || '敏感条款已留给两位真人直聊',
          roundNumber: r.round,
        });
      }
    }
  }
  return items;
}

function buildKvRows(moment: MomentCardData): KvRow[] {
  const discoveryValue = moment.discoveryPath || moment.pathTrace || '圈外隐性匹配 · 未公开挂牌';
  const overlapValue =
    moment.hardConclusions && moment.hardConclusions.length >= 1
      ? moment.hardConclusions[0].detail
      : moment.commercialOverlap;
  const authorityValue =
    moment.hardConclusions && moment.hardConclusions.length >= 2
      ? moment.hardConclusions[1].detail
      : moment.regionAndStage || '本人直接拍板，无中介';
  const shieldValue =
    moment.hardConclusions && moment.hardConclusions.length >= 3
      ? moment.hardConclusions[2].detail
      : moment.shieldExplanation || '已拦截敏感试探，留给两位真人直聊';

  return [
    { label: '发现路径', value: discoveryValue, tone: 'default' },
    { label: '方向契合', value: overlapValue, tone: 'emerald' },
    { label: '决策权限', value: authorityValue, tone: 'default' },
    { label: '底线核验', value: shieldValue, tone: 'amber' },
  ];
}

/* ── Minimal Precision SVG Icons ── */
const BrandMark: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true">
    <circle cx="7.2" cy="9" r="4.1" stroke="#FFFFFF" strokeWidth="1.5" />
    <circle cx="10.8" cy="9" r="4.1" stroke="rgba(147,197,253,0.95)" strokeWidth="1.5" />
  </svg>
);

const IconArrowRight: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3.2 8h9.2M8.8 4.2 12.6 8l-3.8 3.8" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconArrowLeft: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M12.8 8H3.6M7.2 4.2 3.4 8l3.8 3.8" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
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
    style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)' }}
  >
    <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconClose: React.FC = () => (
  <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="m4.2 4.2 7.6 7.6M11.8 4.2l-7.6 7.6" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
  </svg>
);

const IconCopy: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="5.4" y="5.4" width="7.8" height="7.8" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
    <path d="M10.4 5.4V3.8a1.4 1.4 0 0 0-1.4-1.4H3.8a1.4 1.4 0 0 0-1.4 1.4V9a1.4 1.4 0 0 0 1.4 1.4h1.6" stroke="currentColor" strokeWidth="1.3" />
  </svg>
);

const IconMailMini: React.FC = () => (
  <svg width={12} height={12} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="2" y="3.5" width="12" height="9" rx="1.7" stroke="currentColor" strokeWidth="1.35" />
    <path d="m2.6 4.4 5.4 4 5.4-4" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconClaudeGlyph: React.FC = () => (
  <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M8 1.8v12.4M1.8 8h12.4M3.6 3.6l8.8 8.8M12.4 3.6l-8.8 8.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const IconChatGptGlyph: React.FC = () => (
  <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="8" cy="8" r="5.6" stroke="currentColor" strokeWidth="1.3" />
    <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.3" />
  </svg>
);

const IconChannelGlyph: React.FC<{ channel: string }> = ({ channel }) => {
  switch (channel) {
    case 'whatsapp':
      return (
        <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 2.2a5.5 5.5 0 0 0-4.7 8.4L2.5 13.5l3-.8A5.5 5.5 0 1 0 8 2.2Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
        </svg>
      );
    case 'imessage':
      return (
        <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 2.6c3.2 0 5.7 2.1 5.7 4.7s-2.5 4.7-5.7 4.7c-.8 0-1.6-.1-2.3-.4L2.8 13l.7-2.6A4.4 4.4 0 0 1 2.3 7.3C2.3 4.7 4.8 2.6 8 2.6Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.2" stroke="currentColor" strokeWidth="1.25" />
          <path d="M5.2 7v3.8M5.2 5v.1M7.8 10.8V7m0 1.4c0-1 1-1.5 1.8-1.5s1.4.6 1.4 1.7v2.2" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="3.5" width="12" height="9" rx="1.8" stroke="currentColor" strokeWidth="1.25" />
          <path d="m2.5 4.4 5.5 4 5.5-4" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

/* ── Main Component ── */
export const SingleCanvasApp: React.FC = () => {
  const privy = usePrivyBridge();

  /* ── Direct guest URL support (?guest=...) ── */
  const [directGuestParams] = useState<GuestUrlParams | null>(() => readGuestParamsFromLocation());

  /* ── Core View & Modal State ── */
  const [userProfile, setUserProfile] = useState<CanvasUserProfile | null>(() => readCanvasUserProfile());
  const [view, setView] = useState<AppView>('landing');
  const [modalStep, setModalStep] = useState<ModalStep>(null);
  const [modalOrigin, setModalOrigin] = useState<ModalOrigin>('flow');

  /* ── Landing State ── */
  const [heroQuery, setHeroQuery] = useState('');
  const [heroFocused, setHeroFocused] = useState(false);
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [howActiveIdx, setHowActiveIdx] = useState<0 | 1 | 2>(1);
  const [howPaused, setHowPaused] = useState(false);
  const [mcpClient, setMcpClient] = useState<'claude' | 'chatgpt'>('claude');
  const [mcpJsonOpen, setMcpJsonOpen] = useState(false);
  const [connectedChannels, setConnectedChannels] = useState<string[]>(() => {
    if (typeof window === 'undefined') return ['email'];
    try {
      const raw = window.localStorage.getItem('lokachat_channels_v1');
      return raw ? (JSON.parse(raw) as string[]) : ['email'];
    } catch {
      return ['email'];
    }
  });

  /* ── Mission / Studio State ── */
  const [selectedPrompt, setSelectedPrompt] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<ScenarioKey>('fundraising');
  const [missionId, setMissionId] = useState('');
  const [missionVersion, setMissionVersion] = useState(1);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [moment, setMoment] = useState<MomentCardData | null>(null);
  const [loadingMission, setLoadingMission] = useState(false);
  const [studioPhase, setStudioPhase] = useState<StudioPhase>('chatting');
  const [visibleChatCount, setVisibleChatCount] = useState(0);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [outreachStep, setOutreachStep] = useState<0 | 1 | 2 | 3>(0);
  const [reception, setReception] = useState<ReceptionData | null>(null);
  const [ccIntro, setCcIntro] = useState<MutualCcIntro | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  /* ── Contact Verification Form State (Modal 02/02) ── */
  const [formEmail, setFormEmail] = useState(() => readCanvasUserProfile()?.email || '');
  const [formCc, setFormCc] = useState(() => readCanvasUserProfile()?.countryCode || '+86');
  const [formPhone, setFormPhone] = useState(() => readCanvasUserProfile()?.phone || '');
  const [formCode, setFormCode] = useState('');
  const [formCodeSent, setFormCodeSent] = useState(false);
  const [formDemoCode, setFormDemoCode] = useState('');
  const [formCountdown, setFormCountdown] = useState(0);
  const [formSending, setFormSending] = useState(false);
  const [formVerifying, setFormVerifying] = useState(false);
  const [formIntro, setFormIntro] = useState(() => readInitialUserIntro(readCanvasUserProfile()));
  const [twinName, setTwinName] = useState(() => readInitialTwinName(readCanvasUserProfile()));
  const [memory, setMemory] = useState<TwinMemorySnapshot>(() => readLocalCanvasMemory());
  const [formError, setFormError] = useState('');

  /* ── Topbar Popovers (ZERO unread red dots on initial load!) ── */
  const [notifications, setNotifications] = useState<CanvasNotification[]>([]);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [mcpDrawerOpen, setMcpDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [toast, setToast] = useState('');

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const heroInputRef = useRef<HTMLInputElement | null>(null);
  const codeInputRef = useRef<HTMLInputElement | null>(null);
  const accountAnchorRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);

  /* ── Derived Data ── */
  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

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
      userRole: formIntro.trim() || userProfile?.userRole || DEFAULT_USER_INTRO,
      userBio: formIntro.trim() || userProfile?.userBio || DEFAULT_USER_INTRO,
      toneStyle: memory.toneStyle || 'direct',
      neverRules: memory.boundaries.never,
      preferences: memory.preferences,
    }),
    [twinName, userProfile?.userRole, userProfile?.userBio, formIntro, memory.toneStyle, memory.boundaries.never, memory.preferences],
  );

  const chatFeed = useMemo(() => {
    if (!moment) return [];
    return buildChatFeedFromRounds(
      moment.loungeRounds,
      moment.shieldExplanation || '敏感条款已留给两位真人直聊',
    );
  }, [moment]);

  const kvRows = useMemo(() => (moment ? buildKvRows(moment) : []), [moment]);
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

  /* ── Background Memory Sync (Non-blocking on static deployments) ── */
  useEffect(() => {
    let active = true;
    void fetchCanvasMemory().then((snap) => {
      if (active) setMemory(snap);
    });
    return () => {
      active = false;
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? '' : cur));
    }, 2400);
  }, []);

  const pushNotification = useCallback((item: Omit<CanvasNotification, 'id' | 'timeLabel'>): string => {
    const id = `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setNotifications((prev) => [{ ...item, id, timeLabel: nowTimeLabel() }, ...prev.slice(0, 12)]);
    return id;
  }, []);

  /* ── Smooth Hero Placeholder & Story Step Auto-Cycle ── */
  useEffect(() => {
    if (view !== 'landing') return;
    const id = window.setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % HERO_PLACEHOLDERS.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [view]);

  useEffect(() => {
    if (view !== 'landing' || howPaused) return;
    const id = window.setInterval(() => {
      setHowActiveIdx((prev) => (((prev + 1) % 3) as 0 | 1 | 2));
    }, 5200);
    return () => window.clearInterval(id);
  }, [view, howPaused]);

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
        setModalStep(null);
        setMessagesOpen(false);
        setMcpDrawerOpen(false);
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

  /* ── Lock body scroll when modal or call open ── */
  useEffect(() => {
    if (!modalStep && !mcpDrawerOpen && !messagesOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [modalStep, mcpDrawerOpen, messagesOpen]);

  /* ── Studio State A: 4-Round Twin Chat Auto-Stream (~4.2s) ── */
  useEffect(() => {
    if (view !== 'studio' || studioPhase !== 'chatting' || !moment || chatFeed.length === 0) return;
    setVisibleChatCount(0);
    const stepTimers: number[] = [];
    const total = chatFeed.length;
    const perItemMs = Math.max(280, Math.round(3700 / total));

    for (let i = 1; i <= total; i += 1) {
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
        setStudioPhase('match_ready');
        pushNotification({
          title: '双分身 4 轮核验通过',
          detail: `已跨出你现有关系网筛除 ${moment.funnelStats?.eliminated ?? 127} 位，锁定 1 位决策人，等待你的决定。`,
          read: false,
          action: 'match_ready',
        });
      }, total * perItemMs + 500),
    );

    return () => {
      stepTimers.forEach((id) => window.clearTimeout(id));
    };
  }, [view, studioPhase, moment, chatFeed.length, pushNotification]);

  /* ── Navigation & Mission Actions ── */
  const resetToLanding = useCallback(() => {
    clearAllTimers();
    setModalStep(null);
    setMessagesOpen(false);
    setMcpDrawerOpen(false);
    setAccountOpen(false);
    setView('landing');
    setStudioPhase('chatting');
    setTranscriptOpen(false);
    setOutreachStep(0);
    setMoment(null);
    setReception(null);
    setCcIntro(null);
    setCandidateIndex(0);
    setVisibleChatCount(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [clearAllTimers]);

  const openMyTwinView = useCallback(() => {
    setModalStep(null);
    setMessagesOpen(false);
    setMcpDrawerOpen(false);
    setAccountOpen(false);
    setView('twin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleGoFindPeople = useCallback(() => {
    setModalStep(null);
    setMessagesOpen(false);
    setMcpDrawerOpen(false);
    setAccountOpen(false);
    setView('landing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => {
      heroInputRef.current?.focus({ preventScroll: true });
    }, 220);
  }, []);

  const handleSaveTwinName = useCallback(
    (nextName: string) => {
      const clean = nextName.trim() || '我的分身';
      setTwinName(clean);
      try {
        window.localStorage.setItem(TWIN_NAME_STORAGE_KEY, clean);
      } catch {
        // ignore
      }
      if (userProfile) {
        const nextProfile = { ...userProfile, twinName: clean };
        persistCanvasUserProfile(nextProfile);
        setUserProfile(nextProfile);
        if (userProfile.sessionToken) {
          void updateAuthTwin(clean, {
            sessionToken: userProfile.sessionToken,
            accountId: userProfile.accountId,
            email: userProfile.email,
          }).catch(() => {
            // non-blocking
          });
        }
      }
      showToast('已更新分身名字');
    },
    [userProfile, showToast],
  );

  const handleSaveUserIntro = useCallback(
    (nextIntro: string) => {
      const clean = nextIntro.trim() || DEFAULT_USER_INTRO;
      setFormIntro(clean);
      try {
        window.localStorage.setItem(INTRO_STORAGE_KEY, clean);
      } catch {
        // ignore
      }
      if (userProfile) {
        const nextProfile = { ...userProfile, userRole: clean, userBio: clean };
        persistCanvasUserProfile(nextProfile);
        setUserProfile(nextProfile);
      }
      showToast('已更新个人简介');
    },
    [userProfile, showToast],
  );

  const handleChangeToneStyle = useCallback(
    (style: TwinToneStyle) => {
      void updateCanvasMemory({
        toneStyle: style,
        expectedVersion: memory.version,
      }).then((next) => {
        setMemory(next);
        showToast(`已切换为「${TONE_LABELS[style]}」`);
      });
    },
    [memory.version, showToast],
  );

  const handleTeachRule = useCallback(
    (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned) return;
      const isBoundary = BOUNDARY_RULE_RE.test(cleaned);
      if (isBoundary) {
        if (memory.boundaries.never.includes(cleaned)) {
          showToast('这条底线已在列表中');
          return;
        }
        void updateCanvasMemory({
          addNeverRule: cleaned,
          expectedVersion: memory.version,
        }).then((next) => {
          setMemory(next);
          showToast('已加入代聊底线');
        });
      } else {
        if (memory.preferences.includes(cleaned)) {
          showToast('这条偏好已在列表中');
          return;
        }
        void updateCanvasMemory({
          addPreference: cleaned,
          expectedVersion: memory.version,
        }).then((next) => {
          setMemory(next);
          showToast('已记住为长期偏好');
        });
      }
    },
    [memory, showToast],
  );

  const handleRemovePreference = useCallback(
    (pref: string) => {
      void updateCanvasMemory({
        removePreference: pref,
        expectedVersion: memory.version,
      }).then((next) => {
        setMemory(next);
        showToast('已删除该条偏好');
      });
    },
    [memory.version, showToast],
  );

  const handleRemoveNeverRule = useCallback(
    (rule: string) => {
      void updateCanvasMemory({
        removeNeverRule: rule,
        expectedVersion: memory.version,
      }).then((next) => {
        setMemory(next);
        showToast('已删除该条底线');
      });
    },
    [memory.version, showToast],
  );

  const scrollToSection = useCallback(
    (sectionId: string) => {
      setMessagesOpen(false);
      setAccountOpen(false);
      setMcpDrawerOpen(false);
      if (view !== 'landing') {
        setView('landing');
        window.setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
        return;
      }
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [view],
  );

  const startMissionChat = useCallback(
    async (promptText: string, overrideBg?: UserBackgroundInput) => {
      const cleanPrompt = promptText.trim() || BOARDY_CATEGORIES[1].prompt;
      clearAllTimers();
      setModalStep(null);
      setSelectedPrompt(cleanPrompt);
      setSelectedCategoryId(guessCategoryFromText(cleanPrompt));
      setLoadingMission(true);
      setView('studio');
      setStudioPhase('chatting');
      setTranscriptOpen(false);
      setVisibleChatCount(0);
      setOutreachStep(0);
      setReception(null);
      setCcIntro(null);
      setCandidateIndex(0);
      window.scrollTo({ top: 0, behavior: 'auto' });

      const bg = overrideBg || userBackground;
      const combined = bg.userBio ? `${cleanPrompt}（背景：${bg.userBio}）` : cleanPrompt;
      const res = await delegateCanvasMission(combined, undefined, bg);
      setMissionId(res.missionId);
      setMissionVersion(res.version);
      setMoment(res.moment);
      setLoadingMission(false);
    },
    [clearAllTimers, userBackground],
  );

  const openOnboardingModal = (prefillQuery?: string) => {
    if (prefillQuery !== undefined) {
      setHeroQuery(prefillQuery);
    }
    setModalOrigin('flow');
    setFormError('');
    setModalStep('who');
  };

  const handleHeroSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = heroQuery.trim();
    if (trimmed) {
      const cat = guessCategoryFromText(trimmed);
      const customPrompt = `我想认识${trimmed}`;
      setSelectedCategoryId(cat);
      setSelectedPrompt(customPrompt);
      if (userProfile?.phoneVerified) {
        void startMissionChat(customPrompt);
        return;
      }
      setModalOrigin('flow');
      setFormError('');
      setModalStep('contact');
      return;
    }
    openOnboardingModal();
  };

  const handleShortcutClick = (categoryId: ScenarioKey, query: string, prompt: string) => {
    setHeroQuery(query);
    setSelectedCategoryId(categoryId);
    setSelectedPrompt(prompt);
    if (userProfile?.phoneVerified) {
      void startMissionChat(prompt);
      return;
    }
    setModalOrigin('flow');
    setFormError('');
    setModalStep('contact');
  };

  const handlePickWho = (promptText: string, categoryId?: ScenarioKey) => {
    setSelectedPrompt(promptText);
    setSelectedCategoryId(categoryId || guessCategoryFromText(promptText));
    if (userProfile?.phoneVerified) {
      void startMissionChat(promptText);
      return;
    }
    setModalOrigin('flow');
    setFormError('');
    setModalStep('contact');
  };

  const openEditProfileModal = () => {
    setAccountOpen(false);
    setMessagesOpen(false);
    setModalOrigin('edit_profile');
    setFormEmail(userProfile?.email || '');
    setFormCc(userProfile?.countryCode || '+86');
    setFormPhone(userProfile?.phone || '');
    setFormIntro(userProfile?.userBio || DEFAULT_USER_INTRO);
    setFormCode('');
    setFormCodeSent(false);
    setFormDemoCode('');
    setFormError('');
    setModalStep('contact');
  };

  /* ── Contact Verification (SMS OTP + Profile Persist) ── */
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

  const handleContactSubmit = async (e: React.FormEvent) => {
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
    let resolvedTwinName = twinName || userProfile?.twinName || '我的分身';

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
    setTwinName(resolvedTwinName);
    try {
      window.localStorage.setItem(INTRO_STORAGE_KEY, finalIntro);
    } catch {
      // ignore
    }

    if (modalOrigin === 'flow') {
      void startMissionChat(
        selectedPrompt || (heroQuery.trim() ? `我想认识${heroQuery.trim()}` : BOARDY_CATEGORIES[1].prompt),
        {
          twinName: resolvedTwinName,
          userRole: finalIntro,
          userBio: finalIntro,
          toneStyle: memory.toneStyle || 'direct',
          neverRules: memory.boundaries.never,
          preferences: memory.preferences,
        },
      );
    } else {
      setModalStep(null);
      showToast('已更新联络方式');
    }
  };

  const handleLogoutReset = () => {
    try {
      window.localStorage.removeItem(USER_PROFILE_STORAGE_KEY);
      window.localStorage.removeItem(INTRO_STORAGE_KEY);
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
    setNotifications([]);
    setAccountOpen(false);
    resetToLanding();
    showToast('已重置本地资料');
  };

  /* ── Studio Actions ── */
  const handleNextCandidate = async () => {
    if (!moment || busyAction) return;
    clearAllTimers();
    setBusyAction(true);
    setTranscriptOpen(false);
    setStudioPhase('chatting');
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
      selectedPrompt || BOARDY_CATEGORIES[1].prompt,
      userBackground,
    );
    setMissionId(refined.missionId);
    setMissionVersion(refined.version);
    setMoment(refined.moment);
    setBusyAction(false);
    showToast('已切换下一位候选人');
  };

  const handleRequestIntro = async () => {
    if (!moment || busyAction) return;
    clearAllTimers();
    setBusyAction(true);
    setOutreachStep(1);
    setStudioPhase('outreach');

    const internalSlot = moment.proposedSlots[0];
    const decideRes = await decideCanvasMoment({
      moment,
      decision: 'want',
    });
    const updatedMoment = {
      ...moment,
      version: decideRes.version,
      state: 'waiting_peer' as const,
    };
    setMoment(updatedMoment);

    const senderOrg = userProfile?.userRole || formIntro.trim() || '发起方决策人';
    const rcp = await createCanvasReception({
      moment: updatedMoment,
      selectedSlot: internalSlot,
      senderName: senderDisplayName,
      senderOrg,
      intentSummary: selectedPrompt || BOARDY_CATEGORIES[1].prompt,
      deliveryMode: 'email',
    });
    setReception(rcp);
    setBusyAction(false);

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
            summary: selectedPrompt || BOARDY_CATEGORIES[1].prompt,
          },
          categoryLabel: updatedMoment.categoryLabel,
          pathTrace: updatedMoment.discoveryPath || updatedMoment.pathTrace,
          commercialOverlap: updatedMoment.commercialOverlap,
          preMeetingBlockers: updatedMoment.preMeetingBlockers,
          prepTopics: updatedMoment.prepTopics,
          proposedSlots: updatedMoment.proposedSlots,
          remainingTurns: 3,
          circuitBroken: false,
          state: 'viewed' as const,
          version: rcp.version,
          suggestedQuestions: ['方便先对齐下核心交集吗？', '双方最看重接下来哪一步？'] as [string, string],
          source: rcp.source,
        };
        const resp = await respondGuestReception({
          receptionId: rcp.receptionId,
          guestToken: rcp.guestToken,
          decision: 'want',
          selectedSlot: internalSlot,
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
            peerEmail: updatedMoment.peer.email,
            slot: internalSlot,
            blockers: updatedMoment.preMeetingBlockers,
            categoryLabel: updatedMoment.categoryLabel,
            commitmentId: updatedMoment.commitmentId,
            defaultPromiseText: updatedMoment.defaultPromiseText,
            defaultPromiseDue: updatedMoment.defaultPromiseDue,
          });
        setCcIntro(intro);
        setOutreachStep(3);

        pushNotification({
          title: '正式引荐信已发出',
          detail: `${updatedMoment.peer.name}（${updatedMoment.peer.title} · ${updatedMoment.peer.org}）已独立点头，双人引荐信已发出。`,
          read: false,
          action: 'confirmed',
        });

        scheduleTimer(() => {
          setView('studio');
          setStudioPhase('confirmed');
        }, 650);
      } catch {
        setStudioPhase('confirmed');
      }
    }, 2200);
  };

  const handleNotificationClick = (n: CanvasNotification) => {
    setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    setMessagesOpen(false);
    if (n.action === 'confirmed' && ccIntro) {
      setView('studio');
      setStudioPhase('confirmed');
      return;
    }
    if (n.action === 'outreach' && reception) {
      setView('studio');
      setStudioPhase('outreach');
      return;
    }
    if (n.action === 'match_ready' && moment) {
      setView('studio');
      setStudioPhase('match_ready');
      return;
    }
    if (n.action === 'bind') {
      openEditProfileModal();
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
      showToast(exists ? '已断开同步' : '已开启同步');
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

  /* ── Render Guest Invitation Page (?guest=...) ── */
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

  /* ── Derived Display Helpers ── */
  const previewCategory =
    BOARDY_CATEGORIES.find((c) => c.id === selectedCategoryId) || BOARDY_CATEGORIES[1];
  const previewSenderName = cleanEmail ? cleanEmail.split('@')[0] : '你';
  const previewIntroText = formIntro.trim() || DEFAULT_USER_INTRO;

  const suggestedTwoQuestions: [string, string] = moment?.neutralConsensus
    ? moment.neutralConsensus
    : moment?.prepTopics
      ? [moment.prepTopics[0].title, moment.prepTopics[1].title]
      : ['目前推进最卡的环节是什么？', '未来 6 个月最关键的里程碑是什么？'];

  const chatProgressPct =
    chatFeed.length > 0 ? Math.min(100, Math.round((visibleChatCount / chatFeed.length) * 100)) : 8;

  const outreachProgressPct =
    outreachStep === 0 ? 14 : outreachStep === 1 ? 38 : outreachStep === 2 ? 74 : 100;

  const visibleChatItems = useMemo(
    () => chatFeed.slice(0, visibleChatCount),
    [chatFeed, visibleChatCount],
  );

  const activeSpeaker = useMemo<'mine' | 'peer' | 'both'>(() => {
    for (let i = visibleChatItems.length - 1; i >= 0; i -= 1) {
      const k = visibleChatItems[i].kind;
      if (k === 'mine') return 'mine';
      if (k === 'peer') return 'peer';
    }
    return 'both';
  }, [visibleChatItems]);

  const roleHeadline = cleanAnonymousRole(moment?.anonymousRoleLabel, '北美硬科技基金合伙人');
  const peerEmailResolved =
    moment?.peer.email ||
    ccIntro?.peerEmail ||
    (moment?.peer.name
      ? `${moment.peer.name.replace(/\s+/g, '.').toLowerCase()}@granitefrontier.vc`
      : 'david.chen@granitefrontier.vc');

  const introSubject = moment
    ? `引荐：${senderDisplayName} ↔ ${moment.peer.name}（${moment.peer.org}）`
    : '正式双人引荐';
  const introParaOne = moment
    ? `${senderDisplayName}，认识一下 ${moment.peer.name}（${moment.peer.title} · ${moment.peer.org}）——${moment.commercialOverlap}`
    : '';
  const introParaTwo = moment
    ? `${moment.peer.name}，认识一下 ${senderDisplayName}——${previewIntroText}。双方分身已提前核对方向并对齐关键前提，剩下的交给你们两位直接开聊。`
    : '';
  const mailtoHref = `mailto:${encodeURIComponent(peerEmailResolved)}?subject=${encodeURIComponent(introSubject)}&body=${encodeURIComponent(
    `${introParaOne}\n\n${introParaTwo}\n\n建议开场话题：\n1. ${suggestedTwoQuestions[0]}\n2. ${suggestedTwoQuestions[1]}`,
  )}`;

  return (
    <div className={`lc4-root ${view === 'studio' ? 'is-studio' : view === 'twin' ? 'is-twin' : 'is-landing'}`}>
      {/* ── Ultra-Minimal 64px Header (2 Clear Paths: 找人引荐 · 我的分身) ── */}
      <header className="lc4-topbar">
        <div className="lc4-topbar-inner">
          <button type="button" className="lc4-brand" onClick={resetToLanding} aria-label="LokaChat 首页">
            <span className="lc4-brand-mark" aria-hidden="true">
              <BrandMark size={15} />
            </span>
            <span className="lc4-brand-name">LokaChat</span>
          </button>

          <nav className="lc4-top-switch" aria-label="主路径切换">
            <button
              type="button"
              className={`lc4-top-switch-btn ${view === 'landing' || view === 'studio' ? 'is-active' : ''}`}
              aria-current={view === 'landing' || view === 'studio' ? 'page' : undefined}
              onClick={() => {
                setMessagesOpen(false);
                setAccountOpen(false);
                setMcpDrawerOpen(false);
                if (view === 'twin') {
                  setView(moment ? 'studio' : 'landing');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else {
                  resetToLanding();
                }
              }}
            >
              找人引荐
            </button>
            <button
              type="button"
              className={`lc4-top-switch-btn is-twin ${view === 'twin' ? 'is-active' : ''}`}
              aria-current={view === 'twin' ? 'page' : undefined}
              onClick={openMyTwinView}
            >
              <TwinParticleOrb variant="cobalt" size={14} animated={false} className="lc4-switch-orb" />
              <span>我的分身</span>
            </button>
          </nav>

          <div className="lc4-topbar-right">
            {notifications.length > 0 && (
              <button
                type="button"
                className="lc4-nav-pill-msg"
                onClick={() => {
                  setMessagesOpen(true);
                  setAccountOpen(false);
                }}
              >
                <span>消息</span>
                {unreadCount > 0 && <i className="lc4-msg-dot" aria-label={`${unreadCount} 条未读`} />}
              </button>
            )}

            {userProfile?.phoneVerified ? (
              <div className="lc4-account-wrap" ref={accountAnchorRef}>
                <button
                  type="button"
                  className="lc4-avatar-btn"
                  onClick={() => setAccountOpen((o) => !o)}
                  aria-label="个人资料与账号"
                  aria-expanded={accountOpen}
                >
                  {avatarInitial || '我'}
                </button>
                {accountOpen && (
                  <div className="lc4-account-popover" role="menu">
                    <div className="lc4-acc-head">
                      <strong>{userProfile.maskedPhone}</strong>
                      <span>{userProfile.email}</span>
                    </div>
                    <div className="lc4-acc-divider" />
                    <button type="button" className="lc4-acc-item" onClick={openEditProfileModal}>
                      修改联络方式与背景
                    </button>
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        className="lc4-acc-item"
                        onClick={() => {
                          setAccountOpen(false);
                          setMessagesOpen(true);
                        }}
                      >
                        查看消息记录
                      </button>
                    )}
                    <button type="button" className="lc4-acc-item is-muted" onClick={handleLogoutReset}>
                      重置本地绑定
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                className="lc4-top-cta"
                onClick={() => openOnboardingModal()}
              >
                开始引荐
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ════════════════════════════════════════════════════════════════
          VIEW 1 · BOARDY-GRADE FLAGSHIP LANDING
         ════════════════════════════════════════════════════════════════ */}
      {view === 'landing' && (
        <main className="lc4-landing">
          {/* Chapter 1: Hero + Rising 3D Dotted Cobalt Globe Horizon */}
          <section className="lc4-hero" aria-label="首屏">
            <div className="lc4-hero-upper">
              <h1 className="lc4-hero-title">
                <span>不知道名字也没关系，</span>
                <span>让分身替你引荐对的人。</span>
              </h1>
              <p className="lc4-hero-sub">
                告诉分身你在做什么、缺什么人；双分身先聊透排雷，双方点头再引荐。
              </p>

              <form className="lc4-hero-capsule" onSubmit={handleHeroSubmit}>
                <button
                  type="button"
                  className="lc4-capsule-orb-btn"
                  onClick={openMyTwinView}
                  title="查看我的分身"
                  aria-label={`查看${twinName}`}
                >
                  <TwinParticleOrb
                    variant="cobalt"
                    size={32}
                    active={heroFocused || heroQuery.trim().length > 0}
                    className="lc4-capsule-orb"
                  />
                </button>
                <span className="lc4-capsule-prefix">帮我认识</span>
                <input
                  ref={heroInputRef}
                  type="text"
                  className="lc4-capsule-input"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  onFocus={() => setHeroFocused(true)}
                  onBlur={() => setHeroFocused(false)}
                  placeholder={HERO_PLACEHOLDERS[placeholderIdx]}
                  aria-label="你想认识什么人"
                />
                <button type="submit" className="lc4-capsule-cta">
                  <span>找第一位引荐</span>
                  <IconArrowRight size={14} />
                </button>
              </form>

              <div className="lc4-hero-trust-row">
                <div className="lc4-trust-avatars" aria-hidden="true">
                  <span className="lc4-t-ava a1">D</span>
                  <span className="lc4-t-ava a2">L</span>
                  <span className="lc4-t-ava a3">C</span>
                </div>
                <span className="lc4-trust-copy">
                  400,000+ 人脉网络 · 双方点头才交换联系
                </span>
                <span className="lc4-trust-sep" aria-hidden="true">|</span>
                <div className="lc4-shortcut-links">
                  {HERO_SHORTCUTS.map((s, idx) => (
                    <React.Fragment key={s.label}>
                      <button
                        type="button"
                        className="lc4-shortcut-link"
                        onClick={() => handleShortcutClick(s.id, s.query, s.prompt)}
                      >
                        {s.label}
                      </button>
                      {idx < HERO_SHORTCUTS.length - 1 && (
                        <span className="lc4-shortcut-dot" aria-hidden="true">·</span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            </div>

            <GlobeHorizon />
          </section>

          {/* Chapter 2: How an intro happens. */}
          <section
            id="how-it-works"
            className="lc4-editorial-section"
            onMouseEnter={() => setHowPaused(true)}
            onMouseLeave={() => setHowPaused(false)}
          >
            <div className="lc4-editorial-grid">
              <div className="lc4-ed-left">
                <h2 className="lc4-ed-title">
                  <span>一次引荐</span>
                  <span>如何发生。</span>
                </h2>

                <div className="lc4-step-list" role="tablist" aria-label="引荐流程步骤">
                  {HOW_STEPS.map((st, idx) => {
                    const active = howActiveIdx === idx;
                    return (
                      <button
                        key={st.num}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={`lc4-step-row ${active ? 'is-active' : ''}`}
                        onClick={() => setHowActiveIdx(idx as 0 | 1 | 2)}
                      >
                        <span className="lc4-step-rail" aria-hidden="true" />
                        <span className="lc4-step-num">{st.num}</span>
                        <div className="lc4-step-body">
                          <strong>{st.title}</strong>
                          <p>{st.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lc4-ed-right">
                <div className="lc4-phone-stage">
                  {/* Minimal Apple-grade phone frame */}
                  <div className="lc4-iphone-frame">
                    <div className="lc4-iphone-notch" aria-hidden="true" />
                    <div className="lc4-iphone-bar">
                      <div className="lc4-ip-orb-pair" aria-hidden="true">
                        <TwinParticleOrb
                          variant="cobalt"
                          size={howActiveIdx === 0 ? 28 : 24}
                          active={howActiveIdx === 0 || howActiveIdx === 1}
                        />
                        {howActiveIdx > 0 && (
                          <TwinParticleOrb
                            variant="emerald"
                            size={24}
                            active={howActiveIdx === 1}
                            phaseOffset={1.1}
                            className="lc4-orb-overlap"
                          />
                        )}
                      </div>
                      <div className="lc4-ip-title">
                        <strong>{howActiveIdx === 0 ? '你的分身' : '双分身对话'}</strong>
                        <span>
                          {howActiveIdx === 0
                            ? '正在接收意图'
                            : howActiveIdx === 1
                              ? '双分身 4 轮先聊中'
                              : '双方已点头确认'}
                        </span>
                      </div>
                    </div>

                    <div className="lc4-iphone-stream" key={howActiveIdx}>
                      {howActiveIdx === 0 && (
                        <>
                          <div className="lc4-mock-bubble is-mine">
                            我在做具身灵巧手，正推进北美试产；帮我找单笔 $3M–$5M 能直接上会的领投合伙人，不用我先知道名字。
                          </div>
                          <div className="lc4-mock-row is-peer">
                            <TwinParticleOrb variant="cobalt" size={18} animated={false} />
                            <div className="lc4-mock-bubble is-peer">
                              收到。我先跨出你现有关系网核验公开出手记录，找到 1 位最匹配的先替你私下聊透。
                            </div>
                          </div>
                          <div className="lc4-mock-status-pill">
                            <i className="lc4-pulse-dot" aria-hidden="true" />
                            <span>跨圈层静默筛查 128 位候选中…</span>
                          </div>
                        </>
                      )}

                      {howActiveIdx === 1 && (
                        <>
                          <div className="lc4-mock-row is-peer">
                            <TwinParticleOrb variant="emerald" size={18} animated={false} phaseOffset={0.9} />
                            <div className="lc4-mock-bubble is-peer">
                              单笔 $3M–$6M 可单独领投，合伙人本人直接带进投委会。
                            </div>
                          </div>
                          <div className="lc4-mock-row is-peer">
                            <TwinParticleOrb variant="emerald" size={18} animated={false} phaseOffset={1.6} />
                            <div className="lc4-mock-bubble is-peer">
                              引荐前想先摸个底：这轮估值预期和排他窗口怎么定？
                            </div>
                          </div>
                          <div className="lc4-mock-shield">
                            <IconShield size={12} />
                            <span>底线护盾 · 估值与排他条款已留给两位真人直聊</span>
                          </div>
                          <div className="lc4-mock-row is-mine">
                            <div className="lc4-mock-bubble is-mine">
                              核心条款等两位正式引荐后直聊，先对齐北美试产卡点与未来 6 个月里程碑。
                            </div>
                            <TwinParticleOrb variant="cobalt" size={18} animated={false} phaseOffset={0.4} />
                          </div>
                        </>
                      )}

                      {howActiveIdx === 2 && (
                        <>
                          <div className="lc4-mock-row is-peer">
                            <TwinParticleOrb variant="emerald" size={18} animated={false} phaseOffset={1.1} />
                            <div className="lc4-mock-bubble is-peer">
                              对方刚刚独立点头，同意正式认识你并互换姓名与邮箱。
                            </div>
                          </div>
                          <div className="lc4-mock-confirm-box">
                            <div className="lc4-mock-confirm-head">
                              <span className="lc4-emerald-badge">✓ 双方已点头</span>
                              <span>双人引荐信</span>
                            </div>
                            <strong>你 ↔ David Chen</strong>
                            <p>正式引荐信已发出，姓名与邮箱已解锁</p>
                          </div>
                          <div className="lc4-mock-row is-mine">
                            <div className="lc4-mock-bubble is-mine">
                              太省心了，我这就直接回信开聊。
                            </div>
                            <TwinParticleOrb variant="cobalt" size={18} animated={false} />
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Overlapping Boardy-style Key-Value Intro Card */}
                  <div className={`lc4-float-kv-card is-step-${howActiveIdx}`}>
                    <div className="lc4-fkv-title">北美硬科技合伙人</div>
                    <dl className="lc4-fkv-list">
                      <div className="lc4-fkv-row">
                        <dt>发现路径</dt>
                        <dd>圈外直投 · 未公开收 BP</dd>
                      </div>
                      <div className="lc4-fkv-row">
                        <dt>方向契合</dt>
                        <dd>具身智能北美试产</dd>
                      </div>
                    </dl>
                    <div className="lc4-fkv-foot">
                      <i className="lc4-emerald-dot" aria-hidden="true" />
                      <span>双分身已完成 4 轮核验</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Chapter 3: Your AI knows you. I know people. */}
          <section id="your-ai" className="lc4-editorial-section is-divided">
            <div className="lc4-editorial-grid">
              <div className="lc4-ed-left">
                <h2 className="lc4-ed-title">
                  <span>你的 AI 懂你。</span>
                  <span>分身懂人脉。</span>
                </h2>
                <p className="lc4-ed-sub">
                  直接通过 Claude、ChatGPT 或常用聊天软件派分身干活。
                </p>

                <div className="lc4-ai-hairlines">
                  {AI_STEPS.map((item) => (
                    <div key={item.num} className="lc4-ai-hairline-row">
                      <span className="lc4-step-num">{item.num}</span>
                      <strong>{item.title}</strong>
                    </div>
                  ))}
                </div>

                <div className="lc4-channel-row" aria-label="常用渠道连接">
                  {CHANNEL_LIST.map((ch) => {
                    const active = connectedChannels.includes(ch.key);
                    return (
                      <button
                        key={ch.key}
                        type="button"
                        className={`lc4-ch-chip ${active ? 'is-connected' : ''}`}
                        onClick={() => toggleChannel(ch.key)}
                        aria-pressed={active}
                      >
                        <IconChannelGlyph channel={ch.key} />
                        <span>{ch.label}</span>
                        {active && <i className="lc4-ch-dot" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lc4-ed-right">
                <div className="lc4-mcp-stage">
                  <div className="lc4-mcp-segmented" role="tablist" aria-label="选择 AI 客户端">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mcpClient === 'claude'}
                      className={mcpClient === 'claude' ? 'is-active' : ''}
                      onClick={() => setMcpClient('claude')}
                    >
                      <IconClaudeGlyph />
                      <span>Claude</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mcpClient === 'chatgpt'}
                      className={mcpClient === 'chatgpt' ? 'is-active' : ''}
                      onClick={() => setMcpClient('chatgpt')}
                    >
                      <IconChatGptGlyph />
                      <span>ChatGPT</span>
                    </button>
                  </div>

                  <div className="lc4-mcp-card">
                    <div className="lc4-mcp-card-head">
                      <span className="lc4-mcp-card-brand">LokaChat MCP · 委派示例</span>
                      <span className="lc4-mcp-card-client">
                        {mcpClient === 'claude' ? 'Claude Desktop' : 'ChatGPT Actions'}
                      </span>
                    </div>

                    <p className="lc4-mcp-card-body">
                      {mcpClient === 'claude' ? (
                        <>
                          根据你近期在做的{' '}
                          <mark className="lc4-hl">具身灵巧手北美试产</mark>
                          ，已为你拟好简介，准备委托 LokaChat 跨圈层找{' '}
                          <mark className="lc4-hl">未公开收 BP 的领投合伙人</mark>
                          {' '}，由双分身先私下聊透 4 轮排雷，双方点头再引荐。
                        </>
                      ) : (
                        <>
                          已整理好你的项目阶段与需求，准备委托 LokaChat 寻找{' '}
                          <mark className="lc4-hl">未挂简历的 AI 创始 CTO</mark>
                          {' '}或{' '}
                          <mark className="lc4-hl">技能互补联合创始人</mark>
                          {' '}，你批准后再启动双分身私下核验。
                        </>
                      )}
                    </p>

                    <div className="lc4-mcp-card-foot">
                      <span className="lc4-mcp-meta">工具：delegate_canvas_mission</span>
                      <span className="lc4-mcp-pending">待你确认</span>
                    </div>
                  </div>

                  <div className="lc4-mcp-actions">
                    <button
                      type="button"
                      className="lc4-cobalt-pill"
                      onClick={() => handleCopyText(mcpSnippet, '已复制 MCP 配置')}
                    >
                      <span>复制 MCP 配置</span>
                      <IconArrowRight size={14} />
                    </button>
                    <button
                      type="button"
                      className="lc4-text-link-quiet"
                      onClick={() => setMcpJsonOpen((v) => !v)}
                    >
                      {mcpJsonOpen ? '收起 JSON' : '查看 JSON'}
                    </button>
                  </div>

                  {mcpJsonOpen && (
                    <pre className="lc4-mcp-code">{mcpSnippet}</pre>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Quiet Architectural Footer */}
          <footer className="lc4-footer">
            <div className="lc4-footer-inner">
              <div className="lc4-brand is-quiet">
                <span className="lc4-brand-mark is-sm" aria-hidden="true">
                  <BrandMark size={12} />
                </span>
                <span className="lc4-brand-name">LokaChat</span>
              </div>
              <div className="lc4-footer-links">
                <button type="button" onClick={() => scrollToSection('how-it-works')}>工作方式</button>
                <button type="button" onClick={() => scrollToSection('your-ai')}>接入 AI</button>
                <button type="button" onClick={openMyTwinView}>我的分身</button>
              </div>
            </div>
          </footer>
        </main>
      )}

      {/* ════════════════════════════════════════════════════════════════
          VIEW 2 · MINIMAL MUSE-STYLE LIVING CONVERSATIONAL TWIN (Kept Alive Across Tab Switches)
         ════════════════════════════════════════════════════════════════ */}
      <div style={{ display: view === 'twin' ? 'contents' : 'none' }} aria-hidden={view !== 'twin'}>
        <MyTwinView
          isVisible={view === 'twin'}
          twinName={twinName}
          senderDisplayName={senderDisplayName}
          userIntro={formIntro}
          defaultUserIntro={DEFAULT_USER_INTRO}
          userBackground={userBackground}
          memory={memory}
          connectedChannels={connectedChannels}
          mcpClient={mcpClient}
          onChangeMcpClient={setMcpClient}
          onSaveTwinName={handleSaveTwinName}
          onSaveUserIntro={handleSaveUserIntro}
          onChangeToneStyle={handleChangeToneStyle}
          onTeachRule={handleTeachRule}
          onRemovePreference={handleRemovePreference}
          onRemoveNeverRule={handleRemoveNeverRule}
          onToggleChannel={toggleChannel}
          onCopyText={handleCopyText}
          onGoFindPeople={handleGoFindPeople}
        />
      </div>

      {/* ════════════════════════════════════════════════════════════════
          VIEW 3 · MINIMAL CRAFT MATCHING STUDIO (Single Centered Card)
         ════════════════════════════════════════════════════════════════ */}
      {view === 'studio' && (
        <main className="lc4-studio">
          <div className="lc4-studio-wrap">
            {/* State A: 4-Round Twin-to-Twin Conversation */}
            {studioPhase === 'chatting' && (
              <section className="lc4-craft-card" aria-label="双分身先聊中">
                <div className="lc4-slim-track">
                  <div
                    className="lc4-slim-fill"
                    style={{ width: `${loadingMission ? 16 : chatProgressPct}%` }}
                  />
                </div>

                <div className="lc4-card-head-row">
                  <div className="lc4-head-status">
                    <div className="lc4-dual-orb-head" aria-hidden="true">
                      <TwinParticleOrb
                        variant="cobalt"
                        size={24}
                        active={loadingMission || activeSpeaker === 'mine' || activeSpeaker === 'both'}
                      />
                      <span className="lc4-dual-orb-sep" />
                      <TwinParticleOrb
                        variant="emerald"
                        size={24}
                        active={!loadingMission && (activeSpeaker === 'peer' || activeSpeaker === 'both')}
                        phaseOffset={1.3}
                      />
                    </div>
                    <span>
                      已跨出你现有关系网筛除 {moment?.funnelStats?.eliminated ?? 127} 位 ·{' '}
                      {twinName === '我的分身' ? '双分身正在替你先聊核验' : `${twinName}正在替你先聊核验`}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="lc4-quiet-action"
                    disabled={!moment || loadingMission}
                    onClick={() => {
                      clearAllTimers();
                      setVisibleChatCount(chatFeed.length);
                      setStudioPhase('match_ready');
                    }}
                  >
                    直接看结果
                  </button>
                </div>

                <div className="lc4-chat-stream" ref={chatScrollRef}>
                  {loadingMission || !moment ? (
                    <div className="lc4-chat-loading">
                      <TwinParticleOrb variant="cobalt" size={44} active ariaLabel="分身检索中" />
                      <span>正在核验候选路径并开启双分身对话…</span>
                    </div>
                  ) : (
                    <>
                      {visibleChatItems.map((item, idx) => {
                        if (item.kind === 'round') {
                          return (
                            <div key={item.id} className="lc4-chat-round">
                              <span>{item.text}</span>
                            </div>
                          );
                        }
                        if (item.kind === 'shield') {
                          return (
                            <div key={item.id} className="lc4-chat-shield">
                              <IconShield size={13} />
                              <span><strong>底线护盾</strong> · {item.text}</span>
                            </div>
                          );
                        }
                        const isMine = item.kind === 'mine';
                        const isLatest = idx === visibleChatItems.length - 1;
                        return (
                          <div
                            key={item.id}
                            className={`lc4-chat-row ${isMine ? 'is-mine' : 'is-peer'}`}
                          >
                            {!isMine && (
                              <TwinParticleOrb
                                variant="emerald"
                                size={22}
                                active={isLatest}
                                animated={isLatest}
                                phaseOffset={idx * 0.7}
                                className="lc4-chat-row-orb"
                              />
                            )}
                            <div className={`lc4-chat-bubble ${isMine ? 'is-mine' : 'is-peer'}`}>
                              {item.text}
                            </div>
                            {isMine && (
                              <TwinParticleOrb
                                variant="cobalt"
                                size={22}
                                active={isLatest}
                                animated={isLatest}
                                phaseOffset={idx * 0.7}
                                className="lc4-chat-row-orb"
                              />
                            )}
                          </div>
                        );
                      })}
                      {visibleChatCount < chatFeed.length && (
                        <div className="lc4-typing-row">
                          <TwinParticleOrb
                            variant={activeSpeaker === 'mine' ? 'emerald' : 'cobalt'}
                            size={20}
                            active
                            phaseOffset={2.1}
                          />
                          <div className="lc4-typing-indicator" aria-label="对方输入中">
                            <i /><i /><i />
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </section>
            )}

            {/* State B: Boardy × Biseoting Minimal Decision Card (Fits 1440×900 zero scroll!) */}
            {studioPhase === 'match_ready' && moment && (
              <section className="lc4-craft-card lc4-decision-card" aria-label="匹配决策卡">
                <div className="lc4-card-head-row">
                  <div className="lc4-head-status is-emerald">
                    <i className="lc4-emerald-dot" aria-hidden="true" />
                    <span>双分身 4 轮核验通过</span>
                  </div>
                  <button
                    type="button"
                    className="lc4-quiet-action"
                    disabled={busyAction}
                    onClick={handleNextCandidate}
                  >
                    换一位
                  </button>
                </div>

                {/* Refined Anonymous Person Header */}
                <div className="lc4-person-header">
                  <div className="lc4-anon-emblem" aria-hidden="true">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                      <circle cx="9.8" cy="12" r="5" stroke="currentColor" strokeWidth="1.5" opacity="0.88" />
                      <circle cx="14.2" cy="12" r="5" stroke="#2563EB" strokeWidth="1.5" opacity="0.82" />
                    </svg>
                  </div>
                  <div className="lc4-person-meta">
                    <h2>{roleHeadline}</h2>
                    <p>匿名 · 双方都点头才互换姓名与邮箱</p>
                  </div>
                </div>

                {/* Boardy-style 1px Hairline Key-Value Verification Table */}
                <dl className="lc4-kv-table">
                  {kvRows.map((row) => (
                    <div key={row.label} className="lc4-kv-row">
                      <dt>{row.label}</dt>
                      <dd className={row.tone ? `is-${row.tone}` : ''}>{row.value}</dd>
                    </div>
                  ))}
                </dl>

                {/* Expandable 4-Round Transcript */}
                <div className="lc4-transcript-box">
                  <button
                    type="button"
                    className="lc4-transcript-toggle"
                    aria-expanded={transcriptOpen}
                    onClick={() => setTranscriptOpen((o) => !o)}
                  >
                    <span>查看双分身 4 轮对话记录</span>
                    <IconChevronDown open={transcriptOpen} />
                  </button>
                  {transcriptOpen && (
                    <div className="lc4-transcript-body">
                      <div className="lc4-transcript-legend">
                        <span className="lc4-tl-item">
                          <TwinParticleOrb variant="cobalt" size={16} animated={false} />
                          <span>{twinName}</span>
                        </span>
                        <span className="lc4-tl-item">
                          <TwinParticleOrb variant="emerald" size={16} animated={false} phaseOffset={1.2} />
                          <span>对方分身</span>
                        </span>
                      </div>
                      {chatFeed.map((item, idx) => {
                        if (item.kind === 'round') {
                          return <div key={item.id} className="lc4-chat-round is-compact"><span>{item.text}</span></div>;
                        }
                        if (item.kind === 'shield') {
                          return (
                            <div key={item.id} className="lc4-chat-shield is-compact">
                              <IconShield size={12} />
                              <span><strong>底线护盾</strong> · {item.text}</span>
                            </div>
                          );
                        }
                        const isMine = item.kind === 'mine';
                        return (
                          <div
                            key={item.id}
                            className={`lc4-chat-row is-compact ${isMine ? 'is-mine' : 'is-peer'}`}
                          >
                            {!isMine && (
                              <TwinParticleOrb
                                variant="emerald"
                                size={18}
                                animated={false}
                                phaseOffset={idx * 0.6}
                                className="lc4-chat-row-orb"
                              />
                            )}
                            <div className={`lc4-chat-bubble is-compact ${isMine ? 'is-mine' : 'is-peer'}`}>
                              {item.text}
                            </div>
                            {isMine && (
                              <TwinParticleOrb
                                variant="cobalt"
                                size={18}
                                animated={false}
                                phaseOffset={idx * 0.6}
                                className="lc4-chat-row-orb"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Single Primary CTA (Pure Double Opt-In Intro — Zero Slot Picker!) */}
                <button
                  type="button"
                  className="lc4-cobalt-pill is-full"
                  disabled={busyAction}
                  onClick={handleRequestIntro}
                >
                  <span>
                    {busyAction ? '正在发起双向引荐…' : '点头，请求双向引荐'}
                  </span>
                  <IconArrowRight size={15} />
                </button>

                <div className="lc4-card-foot-links">
                  <button type="button" onClick={handleNextCandidate} disabled={busyAction}>
                    换下一位
                  </button>
                  <span aria-hidden="true">·</span>
                  <button type="button" onClick={resetToLanding}>
                    重新找人
                  </button>
                </div>
              </section>
            )}

            {/* State C1: Double Opt-In Confirmation Progress */}
            {studioPhase === 'outreach' && moment && (
              <section className="lc4-craft-card lc4-outreach-card" aria-label="双向点头确认中">
                <div className="lc4-slim-track">
                  <div className="lc4-slim-fill" style={{ width: `${outreachProgressPct}%` }} />
                </div>

                <div className="lc4-outreach-head">
                  <h2>正在推进双向引荐</h2>
                  <p>只有双方都点头，才会解锁姓名与邮箱</p>
                </div>

                <ul className="lc4-outreach-steps">
                  <li className={outreachStep >= 1 ? 'is-done' : ''}>
                    <span className="lc4-os-icon">
                      {outreachStep >= 1 ? <IconCheck size={12} /> : <i />}
                    </span>
                    <span>已向对方分身发送你的脱敏项目背景</span>
                  </li>
                  <li className={outreachStep >= 2 ? 'is-done' : outreachStep === 1 ? 'is-active' : ''}>
                    <span className="lc4-os-icon">
                      {outreachStep >= 2 ? <IconCheck size={12} /> : <i />}
                    </span>
                    <span>等待对方独立点头同意本次引荐</span>
                  </li>
                  <li className={outreachStep >= 3 ? 'is-done' : outreachStep === 2 ? 'is-active' : ''}>
                    <span className="lc4-os-icon">
                      {outreachStep >= 3 ? <IconCheck size={12} /> : <i />}
                    </span>
                    <span>双方都点头后发出正式双人引荐信</span>
                  </li>
                </ul>
              </section>
            )}

            {/* State C2: Classic Boardy Double Opt-In CC Intro Email */}
            {studioPhase === 'confirmed' && moment && ccIntro && (
              <section className="lc4-craft-card lc4-letter-card" aria-label="正式双人引荐信">
                <div className="lc4-letter-top">
                  <span className="lc4-emerald-badge">
                    <IconCheck size={12} />
                    <span>双方已点头 · 正式引荐信已发出</span>
                  </span>
                </div>

                <dl className="lc4-email-meta-sheet">
                  <div className="lc4-em-row">
                    <dt>收件人</dt>
                    <dd className="lc4-lkv-inline">
                      <span className="lc4-em-recipients">
                        <strong>{senderDisplayName}</strong>
                        <span className="lc4-em-sep">与</span>
                        <span className="lc4-mono-val">{peerEmailResolved}</span>
                      </span>
                      <button
                        type="button"
                        className="lc4-mini-pill-btn"
                        onClick={() => handleCopyText(peerEmailResolved, '已复制邮箱')}
                      >
                        <IconCopy />
                        <span>复制邮箱</span>
                      </button>
                    </dd>
                  </div>
                  <div className="lc4-em-row">
                    <dt>主题</dt>
                    <dd className="lc4-em-subject">{introSubject}</dd>
                  </div>
                </dl>

                <div className="lc4-email-body">
                  <p>{introParaOne}</p>
                  <p>{introParaTwo}</p>
                </div>

                <div className="lc4-letter-questions">
                  <div className="lc4-lq-label">建议开场 2 个话题</div>
                  <div className="lc4-lq-list">
                    {suggestedTwoQuestions.map((q, idx) => (
                      <div key={idx} className="lc4-lq-row">
                        <span className="lc4-step-num">0{idx + 1}</span>
                        <span>{q}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lc4-letter-actions">
                  <a className="lc4-cobalt-pill is-full lc4-mailto-link" href={mailtoHref}>
                    <span>直接发邮件开聊</span>
                    <IconArrowRight size={15} />
                  </a>
                  <button
                    type="button"
                    className="lc4-quiet-full-btn"
                    disabled={busyAction}
                    onClick={handleNextCandidate}
                  >
                    继续找下一位对的人
                  </button>
                </div>
              </section>
            )}
          </div>
        </main>
      )}

      {/* ════════════════════════════════════════════════════════════════
          VIEW 2 · FLOATING 2-STEP ONBOARDING MODAL (Boardy-grade Frost)
         ════════════════════════════════════════════════════════════════ */}
      {modalStep && (
        <div
          className="lc4-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={modalStep === 'who' ? '选择你想认识的人' : '绑定联系方式'}
          onClick={() => setModalStep(null)}
        >
          <div className="lc4-modal-card" onClick={(e) => e.stopPropagation()}>
            {/* Slim Top Progress Track */}
            <div className="lc4-slim-track">
              <div
                className="lc4-slim-fill"
                style={{ width: modalStep === 'who' ? '50%' : '100%' }}
              />
            </div>

            <div className="lc4-modal-head">
              <div className="lc4-modal-head-left">
                {modalStep === 'contact' && modalOrigin === 'flow' && (
                  <button
                    type="button"
                    className="lc4-modal-back"
                    onClick={() => setModalStep('who')}
                  >
                    <IconArrowLeft size={13} />
                    <span>返回</span>
                  </button>
                )}
                <span className="lc4-modal-step-num">
                  {modalOrigin === 'edit_profile'
                    ? '联络设置'
                    : modalStep === 'who'
                      ? '01 / 02'
                      : '02 / 02'}
                </span>
              </div>
              <button
                type="button"
                className="lc4-modal-close"
                onClick={() => setModalStep(null)}
                aria-label="关闭弹窗"
              >
                <IconClose />
              </button>
            </div>

            {modalStep === 'who' ? (
              <div className="lc4-modal-body">
                <h2 className="lc4-modal-title">你想认识哪类人？</h2>

                <div className="lc4-who-list">
                  {heroQuery.trim() && (
                    <button
                      type="button"
                      className="lc4-who-row is-custom"
                      onClick={() => handlePickWho(`我想认识${heroQuery.trim()}`)}
                    >
                      <span className="lc4-who-custom-text">
                        <em>按你的描述直接找：</em>
                        <strong>{heroQuery.trim()}</strong>
                      </span>
                      <IconArrowRight size={14} />
                    </button>
                  )}

                  {BOARDY_CATEGORIES.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="lc4-who-row"
                      onClick={() => handlePickWho(opt.prompt, opt.id)}
                    >
                      <span>{opt.title}</span>
                      <IconArrowRight size={14} />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <form className="lc4-modal-body" onSubmit={handleContactSubmit}>
                <h2 className="lc4-modal-title">怎么联系到你？</h2>

                <div className="lc4-field">
                  <label htmlFor="lc4-m-email">邮箱</label>
                  <input
                    id="lc4-m-email"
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
                  <label htmlFor="lc4-m-phone">手机号</label>
                  <div className="lc4-phone-row">
                    <select
                      className="lc4-cc-select"
                      aria-label="选择区号"
                      value={formCc}
                      onChange={(e) => {
                        setFormCc(e.target.value);
                        setFormCodeSent(false);
                        setFormCode('');
                      }}
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>{c.label}</option>
                      ))}
                    </select>
                    <input
                      id="lc4-m-phone"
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
                        onClick={handleSendOtp}
                      >
                        {formSending
                          ? '发送中'
                          : formCountdown > 0
                            ? `${formCountdown}s`
                            : formCodeSent
                              ? '重发'
                              : '获取验证码'}
                      </button>
                    )}
                  </div>
                </div>

                {formCodeSent && !phoneUnchangedAndVerified && (
                  <div className="lc4-field is-expand">
                    <label htmlFor="lc4-m-code">6 位验证码</label>
                    <input
                      ref={codeInputRef}
                      id="lc4-m-code"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="one-time-code"
                      className="lc4-input lc4-code-input"
                      value={formCode}
                      onChange={(e) => {
                        setFormCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                        setFormError('');
                      }}
                      placeholder="输入 6 位数字"
                    />
                    {formDemoCode && (
                      <div className="lc4-demo-hint">
                        <span>当前环境快捷码：</span>
                        <button
                          type="button"
                          onClick={() => {
                            setFormCode(formDemoCode);
                            setFormError('');
                          }}
                        >
                          {formDemoCode} · 点击填入
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="lc4-field">
                  <label htmlFor="lc4-m-intro">你在做什么</label>
                  <input
                    id="lc4-m-intro"
                    type="text"
                    className="lc4-input"
                    value={formIntro}
                    onChange={(e) => setFormIntro(e.target.value)}
                    placeholder={DEFAULT_USER_INTRO}
                  />
                </div>

                {/* Embedded Boardy-style Live Double Opt-In CC Email Preview Card */}
                <div className="lc4-mini-preview-card">
                  <div className="lc4-mpc-head is-split">
                    <span className="lc4-mpc-title">
                      <span className="lc4-mpc-icons" aria-hidden="true">
                        <IconMailMini />
                      </span>
                      <span>引荐信预览</span>
                    </span>
                    <span className="lc4-mpc-badge">双向点头后发送</span>
                  </div>
                  <p>
                    「<strong>{previewSenderName}</strong>，认识一下{' '}
                    <strong>{previewCategory.previewPeerShort}</strong>——
                    {previewCategory.previewPeerDesc}。
                    <strong>{previewCategory.previewPeerShort}</strong>，认识一下{' '}
                    <strong>{previewSenderName}</strong>——{previewIntroText}。」
                  </p>
                </div>

                {formError && <p className="lc4-form-error" role="alert">{formError}</p>}

                <button
                  type="submit"
                  className="lc4-cobalt-pill is-full"
                  disabled={formVerifying || (!phoneUnchangedAndVerified && formCodeSent && formCode.length !== 6)}
                >
                  <span>
                    {formVerifying
                      ? '核验中…'
                      : modalOrigin === 'edit_profile' && phoneUnchangedAndVerified
                        ? '保存修改'
                        : '验证并开始找人'}
                  </span>
                  <IconArrowRight size={14} />
                </button>

                {modalOrigin === 'flow' && (
                  <button
                    type="button"
                    className="lc4-modal-skip"
                    onClick={() =>
                      void startMissionChat(
                        selectedPrompt || (heroQuery.trim() ? `我想认识${heroQuery.trim()}` : BOARDY_CATEGORIES[1].prompt),
                      )
                    }
                  >
                    暂不验证，先直接体验
                  </button>
                )}
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── MCP & Channels Drawer (opened from Studio header) ── */}
      {mcpDrawerOpen && (
        <div
          className="lc4-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="接入 AI 与渠道"
          onClick={() => setMcpDrawerOpen(false)}
        >
          <aside className="lc4-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="lc4-drawer-head">
              <strong>接入 AI 与渠道</strong>
              <button
                type="button"
                className="lc4-modal-close"
                onClick={() => setMcpDrawerOpen(false)}
                aria-label="关闭"
              >
                <IconClose />
              </button>
            </div>
            <div className="lc4-drawer-body">
              <div className="lc4-mcp-segmented is-drawer" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mcpClient === 'claude'}
                  className={mcpClient === 'claude' ? 'is-active' : ''}
                  onClick={() => setMcpClient('claude')}
                >
                  <IconClaudeGlyph />
                  <span>Claude</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mcpClient === 'chatgpt'}
                  className={mcpClient === 'chatgpt' ? 'is-active' : ''}
                  onClick={() => setMcpClient('chatgpt')}
                >
                  <IconChatGptGlyph />
                  <span>ChatGPT</span>
                </button>
              </div>
              <pre className="lc4-mcp-code is-drawer">{mcpSnippet}</pre>
              <button
                type="button"
                className="lc4-cobalt-pill is-full"
                onClick={() => handleCopyText(mcpSnippet, '已复制 MCP 配置')}
              >
                <span>复制 MCP 配置</span>
                <IconArrowRight size={14} />
              </button>

              <div className="lc4-drawer-divider" />
              <div className="lc4-drawer-sublabel">通知渠道</div>
              <div className="lc4-channel-row is-drawer">
                {CHANNEL_LIST.map((ch) => {
                  const active = connectedChannels.includes(ch.key);
                  return (
                    <button
                      key={ch.key}
                      type="button"
                      className={`lc4-ch-chip ${active ? 'is-connected' : ''}`}
                      onClick={() => toggleChannel(ch.key)}
                    >
                      <IconChannelGlyph channel={ch.key} />
                      <span>{ch.label}</span>
                      {active && <i className="lc4-ch-dot" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ── Messages Drawer (Only accessible once real notifications exist!) ── */}
      {messagesOpen && (
        <div
          className="lc4-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="消息"
          onClick={() => setMessagesOpen(false)}
        >
          <aside className="lc4-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="lc4-drawer-head">
              <strong>消息</strong>
              <button
                type="button"
                className="lc4-modal-close"
                onClick={() => setMessagesOpen(false)}
                aria-label="关闭"
              >
                <IconClose />
              </button>
            </div>
            <div className="lc4-drawer-body">
              <div className="lc4-notif-list">
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    className={`lc4-notif-item ${!n.read ? 'is-unread' : ''}`}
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
            </div>
          </aside>
        </div>
      )}

      {/* ── Soft Toast ── */}
      {toast && (
        <div className="lc4-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
};

export default SingleCanvasApp;
