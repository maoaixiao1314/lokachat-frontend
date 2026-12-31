import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  sendSmsAuthCode,
  updateAuthTwin,
  verifySmsAuthCode,
} from '../api/platform';
import { usePrivyBridge } from '../tv/PrivyStudioBridge';
import {
  BOARDY_CATEGORIES,
  buildMutualCcIntro,
  classifyMemoryRule,
  createCanvasReception,
  decideCanvasMoment,
  delegateCanvasMission,
  fetchCanvasMemory,
  fetchGuestReception,
  HARD_NEVER_GUARDRAILS,
  maskPhoneDisplay,
  readLocalCanvasMemory,
  readSafeJson,
  refineCanvasMission,
  respondGuestReception,
  updateCanvasMemory,
  type MomentCardData,
  type MutualCcIntro,
  type ScenarioKey,
  type TwinMemorySnapshot,
  type TwinToneStyle,
  type UserBackgroundInput,
} from './canvasApi';
import { type ImportedAiProfile } from './AIProfileImporter';
import {
  defaultMatchingConfig,
  defaultOnboardingState,
  readDraftProfile,
  readIntroRecords,
  readMatchingConfig,
  readOnboardingState,
  readSkipBannerDismissed,
  upsertIntroRecord,
  writeDraftProfile,
  writeIntroRecords,
  writeMatchingConfig,
  writeOnboardingState,
  writeSkipBannerDismissed,
  type CanvasIntroRecord,
  type CanvasMatchingConfig,
  type CanvasOnboardingState,
} from './canvasStorage';
import { ConnectDrawer, validateLinkedinUrl } from './ConnectDrawer';
import { GlobeHorizon } from './GlobeHorizon';
import { GuestCanvas } from './GuestCanvas';
import {
  normalizeCompareKey,
  normalizeRuleText,
  routeCanvasIntent,
} from './intentRouter';
import { MatchingSettingsDrawer } from './MatchingSettingsDrawer';
import { MemoryDrawer } from './MemoryDrawer';
import { OnboardingFlow, type OnboardingResultPayload } from './OnboardingFlow';
import {
  clearCanvasAuthStorage,
  persistCanvasUserProfile,
  readCanvasUserProfile,
  type CanvasUserProfile,
} from './RegistrationGate';
import {
  buildChatFeedFromRounds,
  cleanAnonymousRole,
  SentinelDecisionCard,
  type MissionCardState,
} from './SentinelDecisionCard';
import { TwinParticleOrb } from './TwinParticleOrb';
import { useDialogFocus } from './useDialogFocus';
import './canvas.css';

/* ── Core Single-Surface Types ── */
type CanvasPhase = 'horizon' | 'stream';
type ActiveDrawer = null | 'matching' | 'memory' | 'connect';

interface GuestUrlParams {
  receptionId: string;
  guestToken: string;
}

interface PendingApproval {
  msgId: string;
  mission: MissionCardState;
}

interface MemoryReceipt {
  kind: 'memory' | 'boundary' | 'bio' | 'tone' | 'forget';
  label: string;
  ruleValue?: string;
  newBio?: string;
  prevBio?: string;
  newTone?: TwinToneStyle;
  prevTone?: TwinToneStyle;
  associatedMissionMsgId?: string;
  undone?: boolean;
}

interface MuseMessage {
  id: string;
  role: 'user' | 'twin';
  text: string;
  timeLabel: string;
  receipt?: MemoryReceipt;
  clarifyRaw?: string;
  tonePicker?: boolean;
  mission?: MissionCardState;
}

interface LastMutationRecord {
  kind: 'preference' | 'boundary' | 'bio' | 'tone';
  value: string;
  prevValue?: string;
}

/* ── Constants ── */
const INTRO_STORAGE_KEY = 'lokachat_canvas4_intro_v1';
const TWIN_NAME_STORAGE_KEY = 'lokachat_twin_name';
const CHANNELS_STORAGE_KEY = 'lokachat_channels_v1';
const LINKEDIN_STORAGE_KEY = 'lokachat_linkedin_url_v1';
const MESSAGES_STORAGE_KEY = 'lokachat_canvas4_messages_v1';

const CATEGORY_SHORT_LABELS: Record<ScenarioKey, string> = {
  customer: '客户买方',
  fundraising: '投资人',
  talent: '核心人才',
  cofounder: '联合创始人',
  acquisition: '战略并购',
  expert: '行业专家',
};

const CATEGORY_BRIEF_HINTS: Record<ScenarioKey, string> = {
  customer: '有预算的终端企业买方或渠道',
  fundraising: '能直接上会的领投合伙人或天使',
  talent: '未挂简历的核心工程师与创始 CTO',
  cofounder: '技能互补、愿意全职共创的搭档',
  acquisition: '自有现金池的战略并购买方',
  expert: '刚跨过量产或出海门槛的一线操盘手',
};

const HERO_PLACEHOLDERS = [
  '想找谁？比如北美硬科技领投人、未挂简历的 AI 创始 CTO…',
  '也可以直接教分身：记住只看能直接拍板的决策人…',
  '或设一条底线：以后绝不提前报估值和底价…',
  '想认识有采购窗口的企业买方，或一线量产操盘手…',
] as const;

const DEFAULT_SUGGESTIONS: ReadonlyArray<{
  label: string;
  category: ScenarioKey;
  utterance: string;
  prompt: string;
}> = [
  {
    label: '北美硬科技领投人',
    category: 'fundraising',
    utterance: '帮我找 1 位北美具身智能领投人，单笔 $3M–$5M 能直接上会',
    prompt: BOARDY_CATEGORIES[1].prompt,
  },
  {
    label: '未挂简历的 AI 创始 CTO',
    category: 'talent',
    utterance: '帮我找 1 位没挂简历的 AI 创始 CTO，带过推理引擎团队',
    prompt: BOARDY_CATEGORIES[2].prompt,
  },
  {
    label: '有预算的企业买方',
    category: 'customer',
    utterance: '帮我找 1 位北美有自动化试点预算的企业买方决策人',
    prompt: BOARDY_CATEGORIES[0].prompt,
  },
  {
    label: '技能互补联合创始人',
    category: 'cofounder',
    utterance: '帮我找 1 位有商业化退出经历的联合创始人',
    prompt: BOARDY_CATEGORIES[3].prompt,
  },
];

const INVESTOR_SUGGESTIONS: ReadonlyArray<{
  label: string;
  category: ScenarioKey;
  utterance: string;
  prompt: string;
}> = [
  {
    label: '未公开路演的硬科技项目',
    category: 'fundraising',
    utterance: '帮我筛 1 个已完成种子轮、正推进北美硬件试产的未公开直投项目',
    prompt: '我想找未公开路演、已完成种子轮并推进北美工业试产的具身智能硬科技创始团队，优先有量产交付实绩，排除纯概念演示与融资中介',
  },
  {
    label: '一线量产供应链操盘手',
    category: 'expert',
    utterance: '帮我找 1 位刚跨过北美硬件量产门槛的一线操盘手',
    prompt: BOARDY_CATEGORIES[5].prompt,
  },
  {
    label: '有预算的企业买方',
    category: 'customer',
    utterance: '帮我找 1 位北美有自动化试点预算的企业买方决策人',
    prompt: BOARDY_CATEGORIES[0].prompt,
  },
  {
    label: '联合领投合伙人',
    category: 'fundraising',
    utterance: '帮我找 1 位专注北美硬科技试产的直投合伙人',
    prompt: BOARDY_CATEGORIES[1].prompt,
  },
];

const COUNTRY_CODES = [
  { code: '+86', label: '+86' },
  { code: '+1', label: '+1' },
  { code: '+852', label: '+852' },
  { code: '+65', label: '+65' },
  { code: '+44', label: '+44' },
  { code: '+81', label: '+81' },
] as const;

const TONE_LABELS: Record<TwinToneStyle, string> = {
  direct: '直接干练',
  warm: '温和开放',
  rigorous: '严谨务实',
};

/* ── Helpers ── */
function nowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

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
  if (profile?.userRole?.trim()) return profile.userRole.trim();
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(INTRO_STORAGE_KEY);
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // ignore
    }
  }
  return '';
}

function readPersistedMessages(): MuseMessage[] {
  const rawList = readSafeJson<MuseMessage[]>(
    MESSAGES_STORAGE_KEY,
    (v): v is MuseMessage[] =>
      Array.isArray(v) &&
      v.every(
        (item) =>
          item &&
          typeof item === 'object' &&
          typeof (item as MuseMessage).id === 'string' &&
          ((item as MuseMessage).role === 'user' || (item as MuseMessage).role === 'twin') &&
          typeof (item as MuseMessage).text === 'string',
      ),
    [],
  );
  // Heal any in-flight loading/chatting cards interrupted by page refresh
  return rawList.slice(-30).map((m) => {
    if (!m.mission) return m;
    if (m.mission.phase === 'loading') {
      return { ...m, mission: { ...m.mission, phase: 'skipped', busy: false } };
    }
    if (m.mission.phase === 'chatting' && m.mission.moment) {
      return {
        ...m,
        mission: {
          ...m.mission,
          phase: 'sentinel',
          visibleCount: m.mission.chatItems.length,
          busy: false,
        },
      };
    }
    if (m.mission.phase === 'outreach') {
      return {
        ...m,
        mission: {
          ...m.mission,
          phase: m.mission.ccIntro ? 'confirmed' : 'waiting_peer',
          busy: false,
        },
      };
    }
    return { ...m, mission: { ...m.mission, busy: false } };
  });
}

function copyTextWithFallback(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackExecCopy(text));
  }
  return Promise.resolve(fallbackExecCopy(text));
}

function fallbackExecCopy(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function toneCopy(tone: TwinToneStyle, variants: { direct: string; warm: string; rigorous: string }): string {
  return variants[tone] || variants.direct;
}

/* ── Minimal Precision SVG Icons ── */
const BrandMark: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 18 18" fill="none" aria-hidden="true">
    <circle cx="7.2" cy="9" r="4.1" stroke="#FFFFFF" strokeWidth="1.5" />
    <circle cx="10.8" cy="9" r="4.1" stroke="rgba(147,197,253,0.95)" strokeWidth="1.5" />
  </svg>
);

const IconPlusMini: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M8 3.2v9.6M3.2 8h9.6" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
  </svg>
);

const IconMemoryGlyph: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="8" cy="8" r="5.6" stroke="currentColor" strokeWidth="1.3" />
    <path d="M8 5.2v2.8l2 1.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconLinkGlyph: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M6.6 9.4 9.4 6.6M5.4 7.4 4.1 8.7a2.2 2.2 0 1 0 3.1 3.1l1.3-1.3M10.6 8.6l1.3-1.3a2.2 2.2 0 0 0-3.1-3.1L7.5 5.5"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
  </svg>
);

const IconArrowUp: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M8 12.6V3.6M4.2 7.2 8 3.4l3.8 3.8" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconArrowRight: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3.2 8h9.2M8.8 4.2 12.6 8l-3.8 3.8" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconChevronDown: React.FC<{ open?: boolean }> = ({ open }) => (
  <svg
    width={11}
    height={11}
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
    style={{
      transform: open ? 'rotate(180deg)' : 'none',
      transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
    }}
  >
    <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconClose: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="m4.2 4.2 7.6 7.6M11.8 4.2l-7.6 7.6" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
  </svg>
);

const IconShield: React.FC<{ size?: number }> = ({ size = 12 }) => (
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

const IconCheck: React.FC<{ size?: number }> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="m3.4 8.4 3 3 6.2-6.4" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconMailMini: React.FC = () => (
  <svg width={12} height={12} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="2" y="3.5" width="12" height="9" rx="1.7" stroke="currentColor" strokeWidth="1.35" />
    <path d="m2.6 4.4 5.4 4 5.4-4" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/* ── Main Single-Surface Component ── */
export const SingleCanvasApp: React.FC = () => {
  const privy = usePrivyBridge();
  const [directGuestParams] = useState<GuestUrlParams | null>(() => readGuestParamsFromLocation());

  /* ── Profile & Persistent Twin Memory ── */
  const [userProfile, setUserProfile] = useState<CanvasUserProfile | null>(() => readCanvasUserProfile());
  const [twinName, setTwinName] = useState<string>(() => readInitialTwinName(readCanvasUserProfile()));
  const [userIntro, setUserIntro] = useState<string>(() => readInitialUserIntro(readCanvasUserProfile()));
  const [memory, setMemory] = useState<TwinMemorySnapshot>(() => readLocalCanvasMemory());
  const [connectedChannels, setConnectedChannels] = useState<string[]>(() =>
    readSafeJson<string[]>(
      CHANNELS_STORAGE_KEY,
      (v): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string'),
      [],
    ),
  );
  const [linkedinUrl, setLinkedinUrl] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem(LINKEDIN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [mcpClient, setMcpClient] = useState<'claude' | 'chatgpt'>('claude');

  /* ── Single-Surface Canvas Phase (Horizon <-> Stream) + Persisted Messages ── */
  const [messages, setMessages] = useState<MuseMessage[]>(() => readPersistedMessages());
  const [viewHorizonOverride, setViewHorizonOverride] = useState<boolean>(() => readPersistedMessages().length === 0);
  const canvasPhase: CanvasPhase = messages.length > 0 && !viewHorizonOverride ? 'stream' : 'horizon';

  /* ── Unified Composer State (NEVER unmounts across Horizon <-> Stream!) ── */
  const [composerText, setComposerText] = useState('');
  const [composerFocused, setComposerFocused] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<ScenarioKey | null>(null);
  const [categoryPopoverOpen, setCategoryPopoverOpen] = useState(false);
  const [categoryFocusIdx, setCategoryFocusIdx] = useState(0);
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [anchorDismissed, setAnchorDismissed] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 680 : false,
  );

  /* ── Muse Onboarding, Boardy Matching Config & Intro History ── */
  const [onboardingState, setOnboardingState] = useState<CanvasOnboardingState>(() =>
    readOnboardingState(),
  );
  const [matchingConfig, setMatchingConfig] = useState<CanvasMatchingConfig>(() =>
    readMatchingConfig(),
  );
  const [introRecords, setIntroRecords] = useState<CanvasIntroRecord[]>(() => readIntroRecords());
  const [draftProfile, setDraftProfile] = useState(() => readDraftProfile());
  const [skipBannerDismissed, setSkipBannerDismissed] = useState<boolean>(() =>
    readSkipBannerDismissed(),
  );
  const [matchingAnchor, setMatchingAnchor] = useState<'settings' | 'history'>('settings');
  const [onboardingModal, setOnboardingModal] = useState<{
    open: boolean;
    mode: 'fresh' | 'recalibrate';
  }>(() => {
    if (typeof window === 'undefined') return { open: false, mode: 'fresh' };
    const params = new URLSearchParams(window.location.search);
    const hasGuest = Boolean(params.get('guest') && params.get('t'));
    if (hasGuest) return { open: false, mode: 'fresh' };
    const forceOb = params.get('onboarding') === '1';
    const existingOb = readOnboardingState();
    const existingUser = readCanvasUserProfile();
    const existingMsgs = readPersistedMessages();
    if (forceOb) {
      return {
        open: true,
        mode: existingOb.status === 'completed' || existingUser ? 'recalibrate' : 'fresh',
      };
    }
    const isBrandNew =
      existingOb.status === 'not_started' && !existingUser && existingMsgs.length === 0;
    return { open: isBrandNew, mode: 'fresh' };
  });

  /* ── Topbar & Overlays (Single Priority Stack) ── */
  const [scrolled, setScrolled] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>(null);
  const [highlightRule, setHighlightRule] = useState<string | null>(null);
  const [focusGuardrails, setFocusGuardrails] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [pendingApproval, setPendingApproval] = useState<PendingApproval | null>(null);
  const [toast, setToast] = useState<{ text: string; undoFn?: () => void } | null>(null);

  /* ── Just-In-Time Single-Step Contact Bind Form (Auto-prefilled from Step 2 Draft!) ── */
  const [formDisplayName, setFormDisplayName] = useState(
    () => readCanvasUserProfile()?.displayName || readDraftProfile()?.displayName || '',
  );
  const [formEmail, setFormEmail] = useState(
    () => readCanvasUserProfile()?.email || readDraftProfile()?.email || '',
  );
  const [formCc, setFormCc] = useState(() => readCanvasUserProfile()?.countryCode || '+86');
  const [formPhone, setFormPhone] = useState(() => readCanvasUserProfile()?.phone || '');
  const [formCode, setFormCode] = useState('');
  const [formCodeSent, setFormCodeSent] = useState(false);
  const [formDemoCode, setFormDemoCode] = useState('');
  const [formCountdown, setFormCountdown] = useState(0);
  const [formSending, setFormSending] = useState(false);
  const [formVerifying, setFormVerifying] = useState(false);
  const [formIntroDraft, setFormIntroDraft] = useState(() => readInitialUserIntro(readCanvasUserProfile()));
  const [formError, setFormError] = useState('');

  /* ── Concurrency, FLIP, Focus & Timer Refs ── */
  const sessionEpochRef = useRef(0);
  const msgSeqRef = useRef(1);
  const timersRef = useRef<Map<string, number[]>>(new Map());
  const toastTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const inflightOpsRef = useRef<Set<string>>(new Set());
  const undoneIdsRef = useRef<Set<string>>(new Set());
  const lastMutationRef = useRef<LastMutationRecord | null>(null);
  const modalAliveRef = useRef(false);
  const flipInFlightRef = useRef(false);
  const composerWrapRef = useRef<HTMLDivElement | null>(null);
  const prevComposerTopRef = useRef<number | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const codeInputRef = useRef<HTMLInputElement | null>(null);
  const contactModalRef = useRef<HTMLDivElement | null>(null);
  const accountAnchorRef = useRef<HTMLDivElement | null>(null);
  const categoryAnchorRef = useRef<HTMLDivElement | null>(null);
  const latestCardRef = useRef<HTMLDivElement | null>(null);

  modalAliveRef.current = contactModalOpen;
  useDialogFocus(contactModalOpen, contactModalRef);

  const nextId = (prefix: string) => {
    msgSeqRef.current += 1;
    return `${prefix}_${Date.now()}_${msgSeqRef.current}`;
  };

  /* ── Derived Data ── */
  const isVerified = Boolean(userProfile?.phoneVerified && userProfile?.email);

  const senderDisplayName = useMemo(() => {
    if (userProfile?.displayName?.trim()) return userProfile.displayName.trim();
    if (draftProfile?.displayName?.trim()) return draftProfile.displayName.trim();
    if (userProfile?.email) return userProfile.email.split('@')[0];
    if (draftProfile?.email) return draftProfile.email.split('@')[0];
    if (privy.privyHydratedProfile?.username) return privy.privyHydratedProfile.username;
    if (privy.privyUserEmail) return privy.privyUserEmail.split('@')[0];
    return '发起方';
  }, [
    userProfile?.displayName,
    userProfile?.email,
    draftProfile?.displayName,
    draftProfile?.email,
    privy.privyHydratedProfile?.username,
    privy.privyUserEmail,
  ]);

  /* ── Persist messages cleanly & sync Intro Records in-place ── */
  useEffect(() => {
    try {
      if (messages.length === 0) {
        window.localStorage.removeItem(MESSAGES_STORAGE_KEY);
      } else {
        window.localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(messages.slice(-24)));
      }
    } catch {
      // ignore quota errors
    }

    const tracked = messages.filter(
      (m) =>
        m.mission &&
        m.mission.moment &&
        (m.mission.phase === 'sentinel' ||
          m.mission.phase === 'waiting_peer' ||
          m.mission.phase === 'confirmed' ||
          m.mission.phase === 'skipped'),
    );
    if (tracked.length > 0) {
      setIntroRecords((prev) => {
        let next = prev;
        for (const m of tracked) {
          const mis = m.mission!;
          const mom = mis.moment!;
          const status =
            mis.phase === 'confirmed'
              ? 'confirmed'
              : mis.phase === 'waiting_peer'
                ? 'waiting_peer'
                : mis.phase === 'skipped'
                  ? 'skipped'
                  : 'sentinel';
          next = upsertIntroRecord(next, {
            id: mom.momentId || `${mis.missionId}_${m.id}`,
            msgId: m.id,
            missionId: mis.missionId,
            momentId: mom.momentId,
            receptionId: mis.receptionId,
            categoryLabel: mis.categoryLabel || mom.categoryLabel,
            peerDisplayMasked: cleanAnonymousRole(mom.anonymousRoleLabel, '已核验决策人'),
            peerUnlockedName: status === 'confirmed' ? mom.peer.name : undefined,
            peerUnlockedEmail:
              status === 'confirmed' ? mis.ccIntro?.peerEmail || mom.peer.email : undefined,
            peerOrg: status === 'confirmed' ? mom.peer.org : undefined,
            commonGround: mom.commercialOverlap,
            status,
            peerConfirmUrl: mis.guestUrl,
            isDemoSend: mis.isDemoSend,
            qualityFeedback: mis.qualityFeedback,
            senderSnapshot:
              status === 'confirmed' || status === 'waiting_peer'
                ? {
                    snapshotId: `snap_${m.id}`,
                    displayName: mis.confirmedSenderName || senderDisplayName,
                    email: mis.confirmedSenderEmail || userProfile?.email || draftProfile?.email || '',
                    userBio: mis.confirmedSenderBio || userIntro.trim() || '发起方决策人',
                    issuedAt: Date.now(),
                  }
                : undefined,
          });
        }
        writeIntroRecords(next);
        return next;
      });
    }
  }, [draftProfile?.email, messages, senderDisplayName, userIntro, userProfile?.email]);

  /* ── Track visualViewport height (--vv-height) & mobile width ── */
  useEffect(() => {
    const updateViewport = () => {
      const h = window.visualViewport?.height || window.innerHeight;
      document.documentElement.style.setProperty('--vv-height', `${Math.round(h)}px`);
      setIsMobileViewport(window.innerWidth <= 680);
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
    };
  }, []);

  const avatarInitial = useMemo(() => {
    if (userProfile?.displayName?.trim()) return userProfile.displayName.trim()[0].toUpperCase();
    if (userProfile?.email) return userProfile.email[0].toUpperCase();
    if (privy.privyUserEmail) return privy.privyUserEmail[0].toUpperCase();
    return userProfile?.phoneVerified ? '我' : '';
  }, [userProfile?.displayName, userProfile?.email, userProfile?.phoneVerified, privy.privyUserEmail]);

  const userBackground: UserBackgroundInput = useMemo(() => {
    const linkedinEnabled = connectedChannels.includes('linkedin') && Boolean(linkedinUrl.trim());
    const bioParts = [
      userIntro.trim() || userProfile?.userBio?.trim() || '',
      linkedinEnabled ? `LinkedIn: ${linkedinUrl.trim()}` : '',
    ].filter(Boolean);
    const bioJoined = bioParts.join(' · ');
    return {
      twinName,
      userRole: userIntro.trim() || userProfile?.userRole || undefined,
      userBio: bioJoined || undefined,
      toneStyle: memory.toneStyle || 'direct',
      neverRules: memory.boundaries.never,
      preferences: memory.preferences,
    };
  }, [
    twinName,
    userIntro,
    userProfile?.userBio,
    userProfile?.userRole,
    connectedChannels,
    linkedinUrl,
    memory.toneStyle,
    memory.boundaries.never,
    memory.preferences,
  ]);

  const activeMissionEntry = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.mission && m.mission.phase !== 'skipped') {
        return { msgId: m.id, mission: m.mission };
      }
    }
    return null;
  }, [messages]);

  const customNeverRules = useMemo(
    () => memory.boundaries.never.filter((r) => !HARD_NEVER_GUARDRAILS.includes(r)),
    [memory.boundaries.never],
  );

  const isInvestorBio = useMemo(() => {
    const corpus = [userIntro, userProfile?.userRole || '', ...memory.preferences].join(' ');
    return /(基金|投资|领投|直投|战投|合伙人|vc|gp|lp|买方|并购)/i.test(corpus);
  }, [userIntro, userProfile?.userRole, memory.preferences]);

  const horizonSuggestions = isInvestorBio ? INVESTOR_SUGGESTIONS : DEFAULT_SUGGESTIONS;

  const isAnyMissionBusy = useMemo(
    () =>
      messages.some(
        (m) => m.mission && (m.mission.phase === 'loading' || m.mission.phase === 'chatting'),
      ),
    [messages],
  );

  const showPendingSentinel =
    activeMissionEntry?.mission.phase === 'sentinel' ||
    activeMissionEntry?.mission.phase === 'waiting_peer';

  const activeTone: TwinToneStyle = memory.toneStyle || 'direct';

  /* ── Timer & Toast Helpers ── */
  const showToast = useCallback((text: string, undoFn?: () => void) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ text, undoFn });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur));
      toastTimerRef.current = null;
    }, undoFn ? 4200 : 2400);
  }, []);

  const clearTimersForKey = useCallback((key: string) => {
    const arr = timersRef.current.get(key);
    if (arr) {
      arr.forEach((id) => window.clearTimeout(id));
      timersRef.current.delete(key);
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((arr) => arr.forEach((id) => window.clearTimeout(id)));
    timersRef.current.clear();
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
  }, []);

  const scheduleForKey = useCallback((key: string, epoch: number, fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (epoch !== sessionEpochRef.current) return;
      fn();
    }, ms);
    const list = timersRef.current.get(key) || [];
    list.push(id);
    timersRef.current.set(key, list);
    return id;
  }, []);

  useEffect(() => () => clearAllTimers(), [clearAllTimers]);

  /* ── Background Memory Sync ── */
  useEffect(() => {
    let active = true;
    void fetchCanvasMemory().then((snap) => {
      if (active) setMemory(snap);
    });
    return () => {
      active = false;
    };
  }, []);

  /* ── Scroll Shadow, Placeholder Rotation & OTP Countdown ── */
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (canvasPhase !== 'horizon') return;
    const id = window.setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % HERO_PLACEHOLDERS.length);
    }, 3800);
    return () => window.clearInterval(id);
  }, [canvasPhase]);

  useEffect(() => {
    if (formCountdown <= 0) return;
    const id = window.setTimeout(() => setFormCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [formCountdown]);

  /* ── Single Overlay Priority Stack (Escape + pointerdown + Scroll Lock) ── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (categoryPopoverOpen) {
        setCategoryPopoverOpen(false);
      } else if (accountOpen) {
        setAccountOpen(false);
      } else if (contactModalOpen) {
        setContactModalOpen(false);
        setPendingApproval(null);
      } else if (onboardingModal.open) {
        if (onboardingState.status === 'not_started') {
          const nextOb: CanvasOnboardingState = {
            schemaVersion: 1,
            status: 'skipped',
            currentStep: 1,
            updatedAt: Date.now(),
          };
          setOnboardingState(nextOb);
          writeOnboardingState(nextOb);
        }
        setOnboardingModal({ open: false, mode: 'fresh' });
      } else if (activeDrawer) {
        setActiveDrawer(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [categoryPopoverOpen, accountOpen, contactModalOpen, onboardingModal.open, onboardingState.status, activeDrawer]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (accountOpen && accountAnchorRef.current && !accountAnchorRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
      if (categoryPopoverOpen && categoryAnchorRef.current && !categoryAnchorRef.current.contains(e.target as Node)) {
        setCategoryPopoverOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [accountOpen, categoryPopoverOpen]);

  useEffect(() => {
    if (!contactModalOpen && !activeDrawer && !onboardingModal.open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [contactModalOpen, activeDrawer, onboardingModal.open]);

  /* ── Bidirectional Smooth FLIP Dock Animation (Respects prefers-reduced-motion!) ── */
  useLayoutEffect(() => {
    const prevTop = prevComposerTopRef.current;
    const el = composerWrapRef.current;
    if (prevTop === null || !el) return;
    prevComposerTopRef.current = null;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const nextTop = el.getBoundingClientRect().top;
    const dy = prevTop - nextTop;
    if (Math.abs(dy) < 4) return;
    flipInFlightRef.current = true;
    el.style.transition = 'none';
    el.style.transform = `translateY(${dy}px)`;
    void el.offsetHeight;
    el.style.transition = 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)';
    el.style.transform = 'translateY(0)';
    const id = window.setTimeout(() => {
      flipInFlightRef.current = false;
      if (composerWrapRef.current) {
        composerWrapRef.current.style.transition = '';
        composerWrapRef.current.style.transform = '';
      }
    }, 380);
    return () => {
      flipInFlightRef.current = false;
      window.clearTimeout(id);
    };
  }, [canvasPhase]);

  /* ── Auto-Scroll Gently Without Fighting FLIP ── */
  const lastMsg = messages[messages.length - 1];
  const scrollSignal = lastMsg?.mission
    ? `${lastMsg.id}_${lastMsg.mission.phase}_${lastMsg.mission.visibleCount}_${lastMsg.mission.outreachStep}`
    : lastMsg?.id || '';

  useEffect(() => {
    if (canvasPhase !== 'stream') return;
    const delay = flipInFlightRef.current ? 390 : 0;
    const id = window.setTimeout(() => {
      window.requestAnimationFrame(() => {
        if (latestCardRef.current) {
          latestCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else {
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
        }
      });
    }, delay);
    return () => window.clearTimeout(id);
  }, [canvasPhase, messages.length, scrollSignal]);

  /* ── Capture FLIP Position Before Any Phase Switch ── */
  const captureComposerPosition = useCallback(() => {
    if (composerWrapRef.current) {
      prevComposerTopRef.current = composerWrapRef.current.getBoundingClientRect().top;
    }
  }, []);

  /* ── Profile & Memory Mutations ── */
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
          }).catch(() => {});
        }
      }
      showToast('已更新分身名字');
    },
    [userProfile, showToast],
  );

  const handleSaveUserIntro = useCallback(
    (nextIntro: string, silent = false) => {
      const clean = nextIntro.trim();
      setUserIntro(clean);
      setFormIntroDraft(clean);
      try {
        if (clean) window.localStorage.setItem(INTRO_STORAGE_KEY, clean);
        else window.localStorage.removeItem(INTRO_STORAGE_KEY);
      } catch {
        // ignore
      }
      if (userProfile) {
        const nextProfile = { ...userProfile, userRole: clean, userBio: clean };
        persistCanvasUserProfile(nextProfile);
        setUserProfile(nextProfile);
      }
      if (!silent) showToast('已更新个人背景');
    },
    [userProfile, showToast],
  );

  const handleChangeToneStyle = useCallback(
    (style: TwinToneStyle, silent = false) => {
      const epoch = sessionEpochRef.current;
      void updateCanvasMemory({
        toneStyle: style,
        expectedVersion: memory.version,
      }).then((next) => {
        if (epoch !== sessionEpochRef.current) return;
        setMemory(next);
        if (!silent) showToast(`已切换为「${TONE_LABELS[style]}」`);
      });
    },
    [memory.version, showToast],
  );

  /* Cross-list deduplicated persistence */
  const persistMemoryRule = useCallback(
    (
      ruleText: string,
      explicitKind?: 'boundary' | 'preference',
    ): { status: 'added' | 'duplicate'; kind: 'boundary' | 'preference'; rule: string } => {
      const cleaned = normalizeRuleText(ruleText);
      const kind = explicitKind ?? classifyMemoryRule(cleaned);
      const norm = normalizeCompareKey(cleaned);
      const allExisting = [...memory.preferences, ...memory.boundaries.never];
      const isDup = allExisting.some((item) => normalizeCompareKey(item) === norm);
      if (isDup) {
        return { status: 'duplicate', kind, rule: cleaned };
      }
      lastMutationRef.current = {
        kind: kind === 'boundary' ? 'boundary' : 'preference',
        value: cleaned,
      };
      const epoch = sessionEpochRef.current;
      void updateCanvasMemory(
        kind === 'boundary'
          ? { addNeverRule: cleaned, expectedVersion: memory.version }
          : { addPreference: cleaned, expectedVersion: memory.version },
      ).then((next) => {
        if (epoch !== sessionEpochRef.current) return;
        setMemory(next);
      });
      return { status: 'added', kind, rule: cleaned };
    },
    [memory],
  );

  const handleRemovePreference = useCallback(
    (pref: string, silent = false) => {
      const epoch = sessionEpochRef.current;
      void updateCanvasMemory({
        removePreference: pref,
        expectedVersion: memory.version,
      }).then((next) => {
        if (epoch !== sessionEpochRef.current) return;
        setMemory(next);
        if (!silent) {
          showToast('已移除该条偏好', () => {
            const restoreEpoch = sessionEpochRef.current;
            void updateCanvasMemory({ addPreference: pref, expectedVersion: next.version }).then((restored) => {
              if (restoreEpoch !== sessionEpochRef.current) return;
              setMemory(restored);
            });
          });
        }
      });
    },
    [memory.version, showToast],
  );

  const handleRemoveNeverRule = useCallback(
    (rule: string, silent = false) => {
      if (HARD_NEVER_GUARDRAILS.includes(rule)) {
        showToast('这是默认安全护栏，固定生效');
        return;
      }
      const epoch = sessionEpochRef.current;
      void updateCanvasMemory({
        removeNeverRule: rule,
        expectedVersion: memory.version,
      }).then((next) => {
        if (epoch !== sessionEpochRef.current) return;
        setMemory(next);
        if (!silent) {
          showToast('已移除该条底线', () => {
            const restoreEpoch = sessionEpochRef.current;
            void updateCanvasMemory({ addNeverRule: rule, expectedVersion: next.version }).then((restored) => {
              if (restoreEpoch !== sessionEpochRef.current) return;
              setMemory(restored);
            });
          });
        }
      });
    },
    [memory.version, showToast],
  );

  const handleToggleChannel = useCallback(
    (key: string) => {
      setConnectedChannels((prev) => {
        const exists = prev.includes(key);
        const next = exists ? prev.filter((k) => k !== key) : [...prev, key];
        try {
          window.localStorage.setItem(CHANNELS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        showToast(exists ? '已关闭同步' : '已开启同步');
        return next;
      });
    },
    [showToast],
  );

  const handleSaveLinkedinUrl = useCallback(
    (url: string) => {
      const validated = validateLinkedinUrl(url);
      if (validated === null) return;
      setLinkedinUrl(validated);
      try {
        if (validated) window.localStorage.setItem(LINKEDIN_STORAGE_KEY, validated);
        else window.localStorage.removeItem(LINKEDIN_STORAGE_KEY);
      } catch {
        // ignore
      }
      if (validated) showToast('已保存 LinkedIn 主页');
    },
    [showToast],
  );

  const handleCopyText = useCallback(
    async (text: string, msg: string): Promise<boolean> => {
      const ok = await copyTextWithFallback(text);
      showToast(ok ? msg : '请手动复制内容');
      return ok;
    },
    [showToast],
  );

  const openMemoryWithHighlight = useCallback((rule?: string) => {
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    setActiveDrawer('memory');
    if (rule) {
      setFocusGuardrails(false);
      setHighlightRule(rule);
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightRule((cur) => (cur === rule ? null : cur));
        highlightTimerRef.current = null;
      }, 1500);
    } else {
      setHighlightRule(null);
      setFocusGuardrails(true);
      highlightTimerRef.current = window.setTimeout(() => {
        setFocusGuardrails(false);
        highlightTimerRef.current = null;
      }, 1500);
    }
  }, []);

  /* ── Session Reset ("新对话") ── */
  const resetCanvasSession = useCallback(() => {
    captureComposerPosition();
    sessionEpochRef.current += 1;
    clearAllTimers();
    inflightOpsRef.current.clear();
    undoneIdsRef.current.clear();
    setMessages([]);
    setMemory(readLocalCanvasMemory());
    setViewHorizonOverride(true);
    setComposerText('');
    setToast(null);
    setActiveDrawer(null);
    setSelectedCategory(null);
    setCategoryPopoverOpen(false);
    setAnchorDismissed(false);
    setPendingApproval(null);
    setContactModalOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
    window.setTimeout(() => composerInputRef.current?.focus({ preventScroll: true }), 120);
  }, [captureComposerPosition, clearAllTimers]);

  /* ── Mission State Updaters & Paced Streaming ── */
  const updateMissionInMsg = useCallback(
    (msgId: string, updater: (cur: MissionCardState) => MissionCardState) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId && m.mission ? { ...m, mission: updater(m.mission) } : m)),
      );
    },
    [],
  );

  const startStreamingMission = useCallback(
    (msgId: string, epoch: number, chatItems: ReturnType<typeof buildChatFeedFromRounds>) => {
      clearTimersForKey(msgId);
      const total = chatItems.length;
      if (total === 0) {
        updateMissionInMsg(msgId, (cur) => ({ ...cur, phase: 'sentinel', visibleCount: 0 }));
        return;
      }
      let cumulativeMs = 0;
      for (let i = 0; i < total; i += 1) {
        const item = chatItems[i];
        cumulativeMs += item.delayMs ?? (item.kind === 'round' || item.kind === 'shield' ? 180 : 500);
        const countAfter = i + 1;
        scheduleForKey(
          msgId,
          epoch,
          () => {
            updateMissionInMsg(msgId, (cur) => ({ ...cur, visibleCount: countAfter }));
          },
          cumulativeMs,
        );
      }
      scheduleForKey(
        msgId,
        epoch,
        () => {
          updateMissionInMsg(msgId, (cur) => ({ ...cur, phase: 'sentinel', visibleCount: total }));
        },
        cumulativeMs + 360,
      );
    },
    [clearTimersForKey, scheduleForKey, updateMissionInMsg],
  );

  const enterStreamPhase = useCallback(() => {
    if (canvasPhase === 'horizon') {
      captureComposerPosition();
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    setViewHorizonOverride(false);
    setAnchorDismissed(false);
  }, [canvasPhase, captureComposerPosition]);

  /* ── Dispatch Fresh Boardy People-Finding Mission Inline ── */
  const dispatchNewMission = useCallback(
    async (
      userUtterance: string,
      promptForApi: string,
      overrideBg?: UserBackgroundInput,
      preNote?: { text: string; receipt?: MemoryReceipt },
    ) => {
      if (inflightOpsRef.current.has('dispatch_new')) return;
      inflightOpsRef.current.add('dispatch_new');
      const epoch = sessionEpochRef.current;

      enterStreamPhase();
      setSelectedCategory(null);
      setCategoryPopoverOpen(false);

      // Cleanly archive any unresolved prior chatting/sentinel card before spawning a new mission
      setMessages((prev) =>
        prev.map((m) => {
          if (m.mission && (m.mission.phase === 'chatting' || m.mission.phase === 'sentinel')) {
            clearTimersForKey(m.id);
            return { ...m, mission: { ...m.mission, phase: 'skipped', busy: false } };
          }
          return m;
        }),
      );

      const userMsgId = nextId('u');
      const twinMsgId = nextId('t');
      const initialMission: MissionCardState = {
        phase: 'loading',
        prompt: promptForApi,
        missionId: '',
        missionVersion: 1,
        candidateIndex: 0,
        seenPeerNames: [],
        moment: null,
        chatItems: [],
        visibleCount: 0,
        transcriptOpen: false,
        outreachStep: 0,
        ccIntro: null,
        busy: false,
      };

      const openingText =
        preNote?.text ||
        toneCopy(activeTone, {
          direct: '先帮你跨出二度关系网筛人，和对方分身私下聊完 4 轮再交给你拍板。',
          warm: '好的，我先替你去圈外找最契合的一位，私下聊透 4 轮后把关键结论交给你决定。',
          rigorous: '已启动圈外检索与 4 轮硬条件核验，完成后呈交核验结论待你确认。',
        });

      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', text: userUtterance, timeLabel: nowTime() },
        {
          id: twinMsgId,
          role: 'twin',
          text: openingText,
          timeLabel: nowTime(),
          receipt: preNote?.receipt,
          mission: initialMission,
        },
      ]);

      const bg = overrideBg || userBackground;
      const combined = bg.userBio ? `${promptForApi}（背景：${bg.userBio}）` : promptForApi;
      try {
        const res = await delegateCanvasMission(combined, undefined, bg);
        if (epoch !== sessionEpochRef.current) return;
        const chatItems = buildChatFeedFromRounds(
          res.moment.loungeRounds,
          res.moment.shieldExplanation || '敏感条款已留给两位真人直聊',
        );
        updateMissionInMsg(twinMsgId, (cur) => ({
          ...cur,
          phase: 'chatting',
          categoryLabel: res.moment.categoryLabel,
          missionId: res.missionId,
          missionVersion: res.version,
          seenPeerNames: [res.moment.peer.name],
          moment: res.moment,
          chatItems,
          visibleCount: 0,
        }));
        startStreamingMission(twinMsgId, epoch, chatItems);
      } catch {
        if (epoch !== sessionEpochRef.current) return;
        updateMissionInMsg(twinMsgId, (cur) => ({ ...cur, phase: 'skipped', busy: false }));
        showToast('筛人请求暂时超时，请重试');
      } finally {
        if (epoch === sessionEpochRef.current) {
          inflightOpsRef.current.delete('dispatch_new');
        }
      }
    },
    [activeTone, clearTimersForKey, enterStreamPhase, showToast, startStreamingMission, updateMissionInMsg, userBackground],
  );

  /* ── Immutable Next Candidate / Refinement (Unified Per-Mission Lock!) ── */
  const dispatchFollowupCandidate = useCallback(
    async (
      sourceMsgId: string,
      sourceMission: MissionCardState,
      deltaText: string,
      userUtterance?: string,
      preNote?: { text: string; receipt?: MemoryReceipt },
      overrideBg?: UserBackgroundInput,
    ): Promise<string | null> => {
      if (sourceMission.phase === 'loading' || sourceMission.phase === 'outreach') return null;
      const lockKey = `mission_op_${sourceMsgId}`;
      if (inflightOpsRef.current.has(lockKey)) return null;
      inflightOpsRef.current.add(lockKey);
      const epoch = sessionEpochRef.current;

      const prevPhase = sourceMission.phase;
      const twinMsgId = nextId('t');

      try {
        if (sourceMission.moment && sourceMission.phase === 'sentinel') {
          void decideCanvasMoment({
            moment: sourceMission.moment,
            decision: 'pass',
            pivotHint: deltaText,
          }).catch(() => {});
        }

        // Immutable archive: collapse sentinel/chatting to skipped, NEVER touch confirmed!
        if (sourceMission.phase === 'sentinel' || sourceMission.phase === 'chatting') {
          clearTimersForKey(sourceMsgId);
          updateMissionInMsg(sourceMsgId, (cur) => ({ ...cur, phase: 'skipped', busy: false }));
        }

        const nextIdx = sourceMission.candidateIndex + 1;
        const seenNames = Array.from(
          new Set([
            ...sourceMission.seenPeerNames,
            ...(sourceMission.moment?.peer.name ? [sourceMission.moment.peer.name] : []),
          ]),
        );

        const nextMission: MissionCardState = {
          phase: 'loading',
          prompt: sourceMission.prompt,
          categoryLabel: sourceMission.categoryLabel,
          missionId: sourceMission.missionId,
          missionVersion: sourceMission.missionVersion,
          candidateIndex: nextIdx,
          seenPeerNames: seenNames,
          moment: null,
          chatItems: [],
          visibleCount: 0,
          transcriptOpen: false,
          outreachStep: 0,
          ccIntro: null,
          busy: false,
        };

        const receiptWithMission = preNote?.receipt
          ? { ...preNote.receipt, associatedMissionMsgId: twinMsgId }
          : undefined;

        setMessages((prev) => [
          ...prev,
          ...(userUtterance
            ? [{ id: nextId('u'), role: 'user' as const, text: userUtterance, timeLabel: nowTime() }]
            : []),
          {
            id: twinMsgId,
            role: 'twin',
            text:
              preNote?.text ||
              toneCopy(activeTone, {
                direct: '跳过这一位，继续跨圈层筛下一位更对口的人选。',
                warm: '好的，先略过这一位，我继续替你找下一位更贴合的伙伴。',
                rigorous: '已排除当前候选人，正在按条件检索下一位未展示对象。',
              }),
            timeLabel: nowTime(),
            receipt: receiptWithMission,
            mission: nextMission,
          },
        ]);

        const bg = overrideBg || userBackground;
        const refined = await refineCanvasMission(
          sourceMission.missionId || sourceMission.moment?.missionId || 'mis_next',
          deltaText,
          sourceMission.missionVersion,
          nextIdx,
          sourceMission.prompt,
          bg,
          seenNames,
        );
        if (epoch !== sessionEpochRef.current) return null;

        const chatItems = buildChatFeedFromRounds(
          refined.moment.loungeRounds,
          refined.moment.shieldExplanation || '敏感条款已留给两位真人直聊',
        );
        updateMissionInMsg(twinMsgId, (cur) => ({
          ...cur,
          phase: 'chatting',
          categoryLabel: refined.moment.categoryLabel,
          missionId: refined.missionId,
          missionVersion: refined.version,
          seenPeerNames: Array.from(new Set([...seenNames, refined.moment.peer.name])),
          moment: refined.moment,
          chatItems,
          visibleCount: 0,
        }));
        startStreamingMission(twinMsgId, epoch, chatItems);
        return twinMsgId;
      } catch {
        if (epoch !== sessionEpochRef.current) return null;
        // Roll back failed loading card & restore previous sentinel if applicable
        setMessages((prev) =>
          prev
            .filter((m) => m.id !== twinMsgId)
            .map((m) =>
              m.id === sourceMsgId && m.mission && prevPhase === 'sentinel'
                ? { ...m, mission: { ...m.mission, phase: 'sentinel', busy: false } }
                : m,
            ),
        );
        showToast('换下一位暂时失败，请重试');
        return null;
      } finally {
        inflightOpsRef.current.delete(lockKey);
      }
    },
    [activeTone, clearTimersForKey, showToast, startStreamingMission, updateMissionInMsg, userBackground],
  );

  /* ── Step 1 of Double Opt-In: Send Masked Request -> Honest waiting_peer State ── */
  const executeApproveIntro = useCallback(
    async (
      msgId: string,
      mission: MissionCardState,
      overrideProfile?: { displayName: string; email?: string; bio: string },
    ) => {
      if (!mission.moment) return;
      const lockKey = `mission_op_${msgId}`;
      if (inflightOpsRef.current.has(lockKey)) return;
      inflightOpsRef.current.add(lockKey);
      const epoch = sessionEpochRef.current;

      clearTimersForKey(msgId);
      updateMissionInMsg(msgId, (cur) => ({ ...cur, busy: true }));

      try {
        const moment = mission.moment;
        const internalSlot = moment.proposedSlots[0];
        const decideRes = await decideCanvasMoment({ moment, decision: 'want' });
        if (epoch !== sessionEpochRef.current) return;

        const updatedMoment: MomentCardData = {
          ...moment,
          version: decideRes.version,
          state: 'waiting_peer',
        };
        const resolvedSender = overrideProfile?.displayName || senderDisplayName;
        const resolvedEmail = overrideProfile?.email ?? userProfile?.email;
        const resolvedOrg = overrideProfile?.bio || userIntro.trim() || '发起方决策人';

        const rcp = await createCanvasReception({
          moment: updatedMoment,
          selectedSlot: internalSlot,
          senderName: resolvedSender,
          senderEmail: resolvedEmail,
          senderOrg: resolvedOrg,
          intentSummary: mission.prompt,
          deliveryMode: 'email',
        });
        if (epoch !== sessionEpochRef.current) return;

        // Honest double opt-in: enter waiting_peer & lock immutable sender snapshot!
        updateMissionInMsg(msgId, (cur) => ({
          ...cur,
          moment: updatedMoment,
          phase: 'waiting_peer',
          guestUrl: rcp.guestUrl,
          receptionId: rcp.receptionId,
          guestToken: rcp.guestToken,
          receptionVersion: rcp.version,
          confirmedSenderName: resolvedSender,
          confirmedSenderEmail: resolvedEmail,
          confirmedSenderBio: resolvedOrg,
          isDemoSend: rcp.source === 'standalone',
          busy: false,
        }));

        // Increment weekly intro quota & softly notify if exceeding weekly cap
        let hitWeeklyCap: number | null = null;
        setMatchingConfig((prev) => {
          const expired = Date.now() - prev.weekWindowStart > 7 * 24 * 60 * 60 * 1000;
          const prevUsed = expired ? 0 : prev.weeklyUsedCount;
          if (prevUsed >= prev.weeklyCap) {
            hitWeeklyCap = prev.weeklyCap;
          }
          const next: CanvasMatchingConfig = {
            ...prev,
            weekWindowStart: expired ? Date.now() : prev.weekWindowStart,
            weeklyUsedCount: prevUsed + 1,
            updatedAt: Date.now(),
          };
          writeMatchingConfig(next);
          return next;
        });
        if (hitWeeklyCap !== null) {
          showToast(`本周已达 ${hitWeeklyCap} 位上限，本次已为你临时放宽发出`);
        }
      } catch {
        if (epoch !== sessionEpochRef.current) return;
        updateMissionInMsg(msgId, (cur) => ({ ...cur, phase: 'sentinel', busy: false }));
        showToast('发送脱敏引荐请求失败，请重试');
      } finally {
        if (epoch === sessionEpochRef.current) {
          inflightOpsRef.current.delete(lockKey);
        }
      }
    },
    [clearTimersForKey, senderDisplayName, showToast, updateMissionInMsg, userIntro, userProfile?.email],
  );

  /* ── Real Backend Waiting-Peer Status Refresh & Polling (V49 P0) ── */
  const handleRefreshWaitingStatus = useCallback(
    async (msgId: string, mission: MissionCardState, silent = false) => {
      if (!mission.moment || !mission.receptionId || !mission.guestToken) return;
      const lockKey = `poll_${msgId}`;
      if (inflightOpsRef.current.has(lockKey)) return;
      inflightOpsRef.current.add(lockKey);
      const epoch = sessionEpochRef.current;

      if (!silent) {
        updateMissionInMsg(msgId, (cur) => ({ ...cur, busy: true }));
      }
      try {
        const brief = await fetchGuestReception(mission.receptionId, mission.guestToken);
        if (epoch !== sessionEpochRef.current) return;

        if (brief.state === 'mutual_locked') {
          const moment = mission.moment;
          const lockedName = mission.confirmedSenderName || senderDisplayName;
          const lockedEmail =
            mission.confirmedSenderEmail !== undefined ? mission.confirmedSenderEmail : userProfile?.email;
          const lockedBio = mission.confirmedSenderBio || userIntro.trim() || '发起方决策人';
          const resolvedIntro =
            brief.ccIntro ||
            buildMutualCcIntro({
              senderName: lockedName,
              senderEmail: lockedEmail,
              senderOrg: lockedBio,
              peerName: moment.peer.name,
              peerTitle: moment.peer.title,
              peerOrg: moment.peer.org,
              peerEmail: moment.peer.email,
              slot: moment.proposedSlots[0],
              blockers: moment.preMeetingBlockers,
              categoryLabel: moment.categoryLabel,
              commitmentId: moment.commitmentId,
              defaultPromiseText: moment.defaultPromiseText,
              defaultPromiseDue: moment.defaultPromiseDue,
            });
          updateMissionInMsg(msgId, (cur) => ({
            ...cur,
            phase: 'confirmed',
            ccIntro: resolvedIntro,
            confirmedSenderName: lockedName,
            confirmedSenderEmail: lockedEmail,
            confirmedSenderBio: lockedBio,
            busy: false,
          }));
          showToast('对方已同意本次引荐，正式双人引荐信已就绪');
          return;
        }

        if (brief.state === 'declined') {
          updateMissionInMsg(msgId, (cur) => ({ ...cur, phase: 'skipped', busy: false }));
          showToast('对方暂未接受此次引荐，可直接让我帮你换一位');
          return;
        }

        if (!silent) {
          updateMissionInMsg(msgId, (cur) => ({ ...cur, busy: false }));
          showToast('对方尚未确认，确认后会自动更新为正式引荐信');
        }
      } catch {
        if (epoch === sessionEpochRef.current && !silent) {
          updateMissionInMsg(msgId, (cur) => ({ ...cur, busy: false }));
          showToast('暂时无法查询对方确认状态，请稍后再试');
        }
      } finally {
        if (epoch === sessionEpochRef.current) {
          inflightOpsRef.current.delete(lockKey);
        }
      }
    },
    [senderDisplayName, showToast, updateMissionInMsg, userIntro, userProfile?.email],
  );

  // Automatic background polling + tab-visibility recheck for real-backend waiting_peer missions
  useEffect(() => {
    const waitingTargets = messages.filter(
      (m) =>
        m.mission &&
        m.mission.phase === 'waiting_peer' &&
        !m.mission.isDemoSend &&
        Boolean(m.mission.receptionId && m.mission.guestToken),
    );
    if (waitingTargets.length === 0) return;

    const pollAll = () => {
      for (const item of waitingTargets) {
        if (item.mission) {
          void handleRefreshWaitingStatus(item.id, item.mission, true);
        }
      }
    };

    const intervalId = window.setInterval(pollAll, 8000);
    const onVis = () => {
      if (document.visibilityState === 'visible') pollAll();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [handleRefreshWaitingStatus, messages]);

  /* ── Explicit Demo Simulation Trigger (Only when user explicitly clicks in Demo mode!) ── */
  const handleSimulatePeerAccept = useCallback(
    async (msgId: string, mission: MissionCardState) => {
      if (!mission.moment || !mission.isDemoSend) return;
      const lockKey = `mission_op_${msgId}`;
      if (inflightOpsRef.current.has(lockKey)) return;
      inflightOpsRef.current.add(lockKey);
      const epoch = sessionEpochRef.current;

      updateMissionInMsg(msgId, (cur) => ({
        ...cur,
        phase: 'outreach',
        outreachStep: 2,
        busy: true,
      }));

      try {
        const moment = mission.moment;
        const internalSlot = moment.proposedSlots[0];
        const lockedName = mission.confirmedSenderName || senderDisplayName;
        const lockedEmail =
          mission.confirmedSenderEmail !== undefined ? mission.confirmedSenderEmail : userProfile?.email;
        const lockedBio = mission.confirmedSenderBio || userIntro.trim() || '发起方决策人';
        const rcpId = mission.receptionId || `rcp_demo_${Date.now()}`;
        const guestTok = mission.guestToken || 'gt_demo';

        const guestBriefStub = {
          receptionId: rcpId,
          guestToken: guestTok,
          senderCard: {
            name: lockedName,
            email: lockedEmail,
            title: '发起人 · 决策者本人',
            org: lockedBio,
            summary: mission.prompt,
          },
          categoryLabel: moment.categoryLabel,
          pathTrace: moment.discoveryPath || moment.pathTrace,
          commercialOverlap: moment.commercialOverlap,
          preMeetingBlockers: moment.preMeetingBlockers,
          prepTopics: moment.prepTopics,
          proposedSlots: moment.proposedSlots,
          remainingTurns: 3,
          circuitBroken: false,
          state: 'viewed' as const,
          version: mission.receptionVersion || 1,
          suggestedQuestions: ['方便先对齐下核心交集吗？', '双方最看重接下来哪一步？'] as [string, string],
          source: 'standalone' as const,
        };

        const resp = await respondGuestReception({
          receptionId: rcpId,
          guestToken: guestTok,
          decision: 'want',
          selectedSlot: internalSlot,
          expectedVersion: mission.receptionVersion || 1,
          guestBrief: guestBriefStub,
        });
        if (epoch !== sessionEpochRef.current) return;

        const intro =
          resp.ccIntro ||
          buildMutualCcIntro({
            senderName: lockedName,
            senderEmail: lockedEmail,
            senderOrg: lockedBio,
            peerName: moment.peer.name,
            peerTitle: moment.peer.title,
            peerOrg: moment.peer.org,
            peerEmail: moment.peer.email,
            slot: internalSlot,
            blockers: moment.preMeetingBlockers,
            categoryLabel: moment.categoryLabel,
            commitmentId: moment.commitmentId,
            defaultPromiseText: moment.defaultPromiseText,
            defaultPromiseDue: moment.defaultPromiseDue,
          });

        updateMissionInMsg(msgId, (cur) => ({
          ...cur,
          outreachStep: 3,
          ccIntro: intro,
          confirmedSenderName: lockedName,
          confirmedSenderEmail: lockedEmail,
          confirmedSenderBio: lockedBio,
        }));
        scheduleForKey(
          msgId,
          epoch,
          () => {
            updateMissionInMsg(msgId, (cur) => ({ ...cur, phase: 'confirmed', busy: false }));
            inflightOpsRef.current.delete(lockKey);
          },
          360,
        );
      } catch {
        if (epoch !== sessionEpochRef.current) return;
        updateMissionInMsg(msgId, (cur) => ({ ...cur, phase: 'waiting_peer', busy: false }));
        inflightOpsRef.current.delete(lockKey);
        showToast('生成预览失败，请重试');
      }
    },
    [scheduleForKey, senderDisplayName, showToast, updateMissionInMsg, userIntro, userProfile?.email],
  );

  /* ── Just-In-Time Gate on Sentinel Approval ── */
  const resetContactFormState = useCallback(
    (prefillIntro?: string) => {
      setFormDisplayName(userProfile?.displayName || draftProfile?.displayName || '');
      setFormEmail(userProfile?.email || draftProfile?.email || '');
      setFormCc(userProfile?.countryCode || '+86');
      setFormPhone(userProfile?.phone || '');
      setFormIntroDraft(prefillIntro ?? (userIntro || draftProfile?.userBio || ''));
      setFormCode('');
      setFormCodeSent(false);
      setFormDemoCode('');
      setFormCountdown(0);
      setFormError('');
    },
    [draftProfile?.displayName, draftProfile?.email, draftProfile?.userBio, userIntro, userProfile],
  );

  const handleRequestApprove = useCallback(
    (msgId: string, mission: MissionCardState) => {
      if (!mission.moment || mission.busy) return;
      if (!isVerified || userIntro.trim().length < 3) {
        setPendingApproval({ msgId, mission });
        // Prefill intro cleanly from saved userIntro (never fabricate unrelated bio)
        resetContactFormState(userIntro);
        setContactModalOpen(true);
        return;
      }
      void executeApproveIntro(msgId, mission);
    },
    [executeApproveIntro, isVerified, resetContactFormState, userIntro],
  );

  /* ── Undo Inline Memory Receipt (Sync Guard + Value Check + Compound Cancel) ── */
  const handleUndoReceipt = useCallback(
    (msgId: string, receipt: MemoryReceipt) => {
      if (receipt.undone || undoneIdsRef.current.has(msgId)) return;
      undoneIdsRef.current.add(msgId);

      if (receipt.kind === 'memory' && receipt.ruleValue) {
        handleRemovePreference(receipt.ruleValue, true);
      } else if (receipt.kind === 'boundary' && receipt.ruleValue) {
        handleRemoveNeverRule(receipt.ruleValue, true);
      } else if (receipt.kind === 'bio' && receipt.prevBio !== undefined) {
        if (!receipt.newBio || userIntro === receipt.newBio) {
          handleSaveUserIntro(receipt.prevBio, true);
        }
      } else if (receipt.kind === 'tone' && receipt.prevTone) {
        if (!receipt.newTone || (memory.toneStyle || 'direct') === receipt.newTone) {
          handleChangeToneStyle(receipt.prevTone, true);
        }
      }

      if (receipt.associatedMissionMsgId) {
        clearTimersForKey(receipt.associatedMissionMsgId);
        updateMissionInMsg(receipt.associatedMissionMsgId, (cur) =>
          cur.phase === 'confirmed' ? cur : { ...cur, phase: 'skipped', busy: false },
        );
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.receipt
            ? { ...m, receipt: { ...m.receipt, undone: true } }
            : m,
        ),
      );
      showToast('已撤销刚才的更新');
    },
    [
      clearTimersForKey,
      handleChangeToneStyle,
      handleRemoveNeverRule,
      handleRemovePreference,
      handleSaveUserIntro,
      memory.toneStyle,
      showToast,
      updateMissionInMsg,
      userIntro,
    ],
  );

  /* ── Boardy Matching Config Update + Intro Feedback / Withdraw / Onboarding Handlers ── */
  const handleUpdateMatchingConfig = useCallback(
    (patch: Partial<CanvasMatchingConfig>, syncSummary?: string) => {
      setMatchingConfig((prev) => {
        const next: CanvasMatchingConfig = { ...prev, ...patch, updatedAt: Date.now() };
        writeMatchingConfig(next);
        return next;
      });
      if (syncSummary) {
        showToast(syncSummary);
      }
    },
    [showToast],
  );

  const handleApplyAiProfile = useCallback(
    (profile: ImportedAiProfile) => {
      if (profile.bio) {
        handleSaveUserIntro(profile.bio, true);
      }
      if (profile.displayName) {
        const nextDraft = {
          displayName: profile.displayName,
          email: userProfile?.email || draftProfile?.email || '',
          userBio: profile.bio || userIntro,
          linkedinUrl,
          updatedAt: Date.now(),
        };
        setDraftProfile(nextDraft);
        writeDraftProfile(nextDraft);
      }
      for (const pref of profile.preferences) {
        persistMemoryRule(pref, 'preference');
      }
      for (const bound of profile.boundaries) {
        persistMemoryRule(bound, 'boundary');
      }
      showToast('已同步外部 AI 画像到你的分身记忆');
    },
    [draftProfile?.email, handleSaveUserIntro, linkedinUrl, persistMemoryRule, showToast, userIntro, userProfile?.email],
  );

  const handleCompleteOnboarding = useCallback(
    (payload: OnboardingResultPayload) => {
      handleSaveTwinName(payload.twinName);
      if (payload.userBio) {
        handleSaveUserIntro(payload.userBio, true);
      }
      if (payload.linkedinUrl) {
        handleSaveLinkedinUrl(payload.linkedinUrl);
      }
      handleChangeToneStyle(payload.toneStyle, true);
      for (const b of payload.boundaries) {
        persistMemoryRule(b, 'boundary');
      }
      for (const p of payload.preferences) {
        persistMemoryRule(p, 'preference');
      }

      // Save Step 2 profile draft so JIT Contact Modal pre-fills everything with zero re-typing!
      const nextDraft = {
        displayName: payload.displayName,
        email: payload.email,
        userBio: payload.userBio,
        rolePersona: payload.rolePersona,
        linkedinUrl: payload.linkedinUrl,
        updatedAt: Date.now(),
      };
      setDraftProfile(nextDraft);
      writeDraftProfile(nextDraft);

      // Persist Boardy matching settings
      const nextMatching: CanvasMatchingConfig = {
        ...matchingConfig,
        matchingPaused: false,
        pauseUntil: null,
        weeklyCap: payload.weeklyCap,
        approvalPolicy: payload.approvalPolicy,
        targetScenario: payload.targetScenario,
        targetSummary: payload.targetSummary,
        targetCriteria: {
          tags: payload.criteriaTags,
          rawText: payload.targetSummary,
          cofounderMatrix: payload.cofounderMatrix,
        },
        isDefaultProfile: true,
        updatedAt: Date.now(),
      };
      setMatchingConfig(nextMatching);
      writeMatchingConfig(nextMatching);

      const nextOb: CanvasOnboardingState = {
        schemaVersion: 1,
        status: 'completed',
        currentStep: 3,
        recalibratedAt: onboardingModal.mode === 'recalibrate' ? Date.now() : undefined,
        updatedAt: Date.now(),
      };
      setOnboardingState(nextOb);
      writeOnboardingState(nextOb);
      setOnboardingModal({ open: false, mode: 'fresh' });

      // Immediately enter stream with a living Twin greeting & launch Round 1 real screening!
      enterStreamPhase();
      const greetText =
        onboardingModal.mode === 'recalibrate'
          ? `已按你的最新校准更新画像与找人节奏（每周最多 ${payload.weeklyCap} 位），马上为你按新标准跨圈层筛人。`
          : `你好${payload.displayName ? `，${payload.displayName}` : ''}，我是${payload.twinName}。已记住你的背景、说话风格与底线，每周最多替你推 ${payload.weeklyCap} 位高信号决策人。现在先帮你找第 1 位。`;

      setMessages((prev) => [
        ...prev,
        {
          id: nextId('t'),
          role: 'twin',
          text: greetText,
          timeLabel: nowTime(),
        },
      ]);

      setSelectedCategory(payload.targetScenario);
      void dispatchNewMission(payload.targetSummary, payload.targetSummary);
    },
    [
      dispatchNewMission,
      enterStreamPhase,
      handleChangeToneStyle,
      handleSaveLinkedinUrl,
      handleSaveTwinName,
      handleSaveUserIntro,
      matchingConfig,
      onboardingModal.mode,
      persistMemoryRule,
    ],
  );

  const handleSkipOnboarding = useCallback(() => {
    if (onboardingState.status === 'not_started') {
      const nextOb: CanvasOnboardingState = {
        schemaVersion: 1,
        status: 'skipped',
        currentStep: 1,
        updatedAt: Date.now(),
      };
      setOnboardingState(nextOb);
      writeOnboardingState(nextOb);
    }
    setOnboardingModal({ open: false, mode: 'fresh' });
  }, [onboardingState.status]);

  const handleWithdrawWaitingMission = useCallback(
    (msgId: string, mission: MissionCardState) => {
      clearTimersForKey(msgId);
      updateMissionInMsg(msgId, (cur) => ({ ...cur, phase: 'skipped', busy: false }));
      setIntroRecords((prev) => {
        const next = upsertIntroRecord(prev, {
          id: mission.moment?.momentId || `${mission.missionId}_${msgId}`,
          msgId,
          missionId: mission.missionId,
          status: 'withdrawn',
        });
        writeIntroRecords(next);
        return next;
      });
      showToast('已撤回该条等待中的邀约，正在为你换下一位');
      void dispatchFollowupCandidate(msgId, { ...mission, phase: 'sentinel' }, '已撤回前一条等待请求，请换下一位更匹配的候选人');
    },
    [clearTimersForKey, dispatchFollowupCandidate, showToast, updateMissionInMsg],
  );

  const handleFeedbackConfirmed = useCallback(
    (msgId: string, mission: MissionCardState, feedback: 'spot_on' | 'off_target') => {
      if (mission.qualityFeedback === feedback) return;
      updateMissionInMsg(msgId, (cur) => ({ ...cur, qualityFeedback: feedback }));
      const roleHint = cleanAnonymousRole(mission.moment?.anonymousRoleLabel, '同类决策人');
      if (feedback === 'spot_on') {
        const rule = `优先推「${roleHint}」这类对口决策人`;
        const res = persistMemoryRule(rule, 'preference');
        if (res.status === 'added') {
          showToast('已记住你的正向反馈，后续优先按这类画像筛人', () => {
            handleRemovePreference(rule, true);
          });
        } else {
          showToast('已更新本次反馈：很对口');
        }
      } else {
        const rule = `减少推送偏离当前目标的「${roleHint}」`;
        const res = persistMemoryRule(rule, 'boundary');
        if (res.status === 'added') {
          showToast('已微调分身筛人标准，后续避开此类偏差', () => {
            handleRemoveNeverRule(rule, true);
          });
        } else {
          showToast('已更新本次反馈：偏了，微调标准');
        }
      }
    },
    [handleRemoveNeverRule, handleRemovePreference, persistMemoryRule, showToast, updateMissionInMsg],
  );

  const handleExportMemoryBackup = useCallback(() => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        twinName,
        userIntro,
        toneStyle: memory.toneStyle || 'direct',
        preferences: memory.preferences,
        boundaries: customNeverRules,
        matchingConfig,
        introRecords,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lokachat-twin-backup-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('已导出分身记忆与设置备份');
    } catch {
      showToast('导出失败，请稍后重试');
    }
  }, [customNeverRules, introRecords, matchingConfig, memory.preferences, memory.toneStyle, showToast, twinName, userIntro]);

  /* ── Unified Natural-Language Input Submission (8-Priority Router) ── */
  const handleUnifiedSubmit = useCallback(
    (rawText: string, explicitCat?: ScenarioKey | null) => {
      const text = rawText.trim();
      if (!text) return;
      setComposerText('');

      const effectiveCategory = explicitCat ?? selectedCategory;
      const routed = routeCanvasIntent(text, {
        hasActiveMission: Boolean(activeMissionEntry && !anchorDismissed),
        activeMissionPhase: activeMissionEntry?.mission.phase,
        explicitCategory: effectiveCategory,
        fromHorizon: canvasPhase === 'horizon',
      });

      /* 2.5 Natural-language Boardy Matching Settings & Panel Commands */
      if (routed.type === 'pause_matching') {
        const prevPaused = matchingConfig.matchingPaused;
        const prevUntil = matchingConfig.pauseUntil;
        const nextUntil = routed.pause && routed.oneWeek ? Date.now() + 7 * 24 * 60 * 60 * 1000 : null;
        handleUpdateMatchingConfig({ matchingPaused: routed.pause, pauseUntil: nextUntil });
        enterStreamPhase();
        setMessages((prev) => [
          ...prev,
          { id: nextId('u'), role: 'user', text, timeLabel: nowTime() },
          {
            id: nextId('t'),
            role: 'twin',
            text: routed.pause
              ? routed.oneWeek
                ? '好的，已为你暂停自动匹配 1 周，期间不会外发新的双盲请求。随时说「恢复匹配」或点顶部状态即可重启。'
                : '已暂停自动匹配，分身进入静修状态。想继续找人时随时告诉我或点顶部「恢复」。'
              : '已恢复自动匹配，分身重新回到活跃状态。',
            timeLabel: nowTime(),
          },
        ]);
        showToast(routed.pause ? '已暂停自动匹配' : '已恢复自动匹配', () => {
          handleUpdateMatchingConfig({ matchingPaused: prevPaused, pauseUntil: prevUntil });
        });
        return;
      }

      if (routed.type === 'set_weekly_cap') {
        const prevCap = matchingConfig.weeklyCap;
        handleUpdateMatchingConfig({ weeklyCap: routed.cap });
        enterStreamPhase();
        setMessages((prev) => [
          ...prev,
          { id: nextId('u'), role: 'user', text, timeLabel: nowTime() },
          {
            id: nextId('t'),
            role: 'twin',
            text: `已将每周引荐上限调整为「${routed.cap} 位/周」，超出额度的匹配会顺延至下周。`,
            timeLabel: nowTime(),
          },
        ]);
        showToast(`每周引荐上限已改为 ${routed.cap} 位/周`, () => {
          handleUpdateMatchingConfig({ weeklyCap: prevCap });
        });
        return;
      }

      if (routed.type === 'open_panel') {
        if (routed.panel === 'onboarding') {
          setOnboardingModal({ open: true, mode: 'recalibrate' });
        } else if (routed.panel === 'history') {
          setMatchingAnchor('history');
          setActiveDrawer('matching');
        } else if (routed.panel === 'matching') {
          setMatchingAnchor('settings');
          setActiveDrawer('matching');
        } else if (routed.panel === 'memory') {
          setActiveDrawer('memory');
        } else if (routed.panel === 'connect') {
          setActiveDrawer('connect');
        }
        return;
      }

      /* 8. Find People (Full 6 Boardy Categories — Preserves User Original Text!) */
      if (routed.type === 'find_people') {
        if (matchingConfig.matchingPaused) {
          handleUpdateMatchingConfig({ matchingPaused: false, pauseUntil: null }, '已为你自动恢复匹配并开始找人');
        }
        const catLabel = effectiveCategory ? CATEGORY_SHORT_LABELS[effectiveCategory] : '';
        const apiPrompt =
          effectiveCategory && !text.includes(catLabel)
            ? `${catLabel}方向：${routed.prompt}`
            : routed.prompt;
        void dispatchNewMission(text, apiPrompt);
        return;
      }

      /* 7. Active Mission Follow-up */
      if (routed.type === 'mission_followup' && activeMissionEntry) {
        if (routed.action === 'approve') {
          setMessages((prev) => [
            ...prev,
            { id: nextId('u'), role: 'user', text, timeLabel: nowTime() },
          ]);
          handleRequestApprove(activeMissionEntry.msgId, activeMissionEntry.mission);
          return;
        }
        if (routed.action === 'next') {
          void dispatchFollowupCandidate(
            activeMissionEntry.msgId,
            activeMissionEntry.mission,
            '请换下一位候选人',
            text,
          );
          return;
        }
        if (routed.action === 'refine') {
          void dispatchFollowupCandidate(
            activeMissionEntry.msgId,
            activeMissionEntry.mission,
            routed.deltaText || text,
            text,
            { text: `已按「${routed.deltaText || text}」收紧条件，我重新筛人并先聊 4 轮。` },
          );
          return;
        }
      }

      /* Everything below enters the living Muse stream cleanly */
      enterStreamPhase();
      const userMsg: MuseMessage = {
        id: nextId('u'),
        role: 'user',
        text,
        timeLabel: nowTime(),
      };

      /* 1. Recall Memory */
      if (routed.type === 'recall_memory') {
        const bioLine = userIntro.trim() || '暂未填写（直接告诉我你在做什么即可记住）';
        const prefLine =
          memory.preferences.length > 0 ? memory.preferences.join('；') : '暂无额外偏好';
        const neverLine =
          customNeverRules.length > 0 ? customNeverRules.join('；') : '仅启用默认安全护栏';
        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: nextId('t'),
            role: 'twin',
            text: `当前记住的背景：「${bioLine}」；代聊语气：「${TONE_LABELS[activeTone]}」；优先找：${prefLine}；自定义底线：${neverLine}。哪条不对直接告诉我改或忘掉。`,
            timeLabel: nowTime(),
          },
        ]);
        return;
      }

      /* 2. Forget Memory (User custom rules & bio FIRST, then default guardrails, NEVER misdelete!) */
      if (routed.type === 'forget_memory') {
        const kw = routed.targetKeyword;
        const normKw = normalizeCompareKey(kw);

        // 2a. Match user bio explicitly
        if (kw && /(背景|简介|人设|身份)/.test(kw) && userIntro.trim()) {
          const prevBio = userIntro;
          handleSaveUserIntro('', true);
          setMessages((prev) => [
            ...prev,
            userMsg,
            {
              id: nextId('t'),
              role: 'twin',
              text: `已清空你之前保存的个人背景「${prevBio}」。`,
              timeLabel: nowTime(),
              receipt: { kind: 'forget', label: '已清空个人背景' },
            },
          ]);
          return;
        }

        // 2b. Match user custom boundaries FIRST (before default hard guardrails!)
        const matchedNever = kw
          ? customNeverRules.find(
              (r) => r.includes(kw) || normalizeCompareKey(r).includes(normKw),
            )
          : undefined;
        if (matchedNever) {
          handleRemoveNeverRule(matchedNever, true);
          setMessages((prev) => [
            ...prev,
            userMsg,
            {
              id: nextId('t'),
              role: 'twin',
              text: `已从代聊底线里移除「${matchedNever}」。`,
              timeLabel: nowTime(),
              receipt: { kind: 'forget', label: `已忘掉 · 「${matchedNever}」` },
            },
          ]);
          return;
        }

        // 2c. Match user preferences
        const matchedPref = kw
          ? memory.preferences.find(
              (p) => p.includes(kw) || normalizeCompareKey(p).includes(normKw),
            )
          : undefined;
        if (matchedPref) {
          handleRemovePreference(matchedPref, true);
          setMessages((prev) => [
            ...prev,
            userMsg,
            {
              id: nextId('t'),
              role: 'twin',
              text: `已忘掉这条偏好：「${matchedPref}」。`,
              timeLabel: nowTime(),
              receipt: { kind: 'forget', label: `已忘掉 · 「${matchedPref}」` },
            },
          ]);
          return;
        }

        // 2d. Explicit "forget last one" uses lastMutationRef (NEVER deletes wrong category!)
        if (routed.isLastRequest) {
          const lastMut = lastMutationRef.current;
          if (lastMut?.kind === 'boundary' && customNeverRules.includes(lastMut.value)) {
            handleRemoveNeverRule(lastMut.value, true);
            lastMutationRef.current = null;
            setMessages((prev) => [
              ...prev,
              userMsg,
              {
                id: nextId('t'),
                role: 'twin',
                text: `已忘掉刚才设定的底线「${lastMut.value}」。`,
                timeLabel: nowTime(),
                receipt: { kind: 'forget', label: `已忘掉 · 「${lastMut.value}」` },
              },
            ]);
            return;
          }
          if (lastMut?.kind === 'preference' && memory.preferences.includes(lastMut.value)) {
            handleRemovePreference(lastMut.value, true);
            lastMutationRef.current = null;
            setMessages((prev) => [
              ...prev,
              userMsg,
              {
                id: nextId('t'),
                role: 'twin',
                text: `已忘掉刚才记住的偏好「${lastMut.value}」。`,
                timeLabel: nowTime(),
                receipt: { kind: 'forget', label: `已忘掉 · 「${lastMut.value}」` },
              },
            ]);
            return;
          }
          if (lastMut?.kind === 'bio') {
            handleSaveUserIntro(lastMut.prevValue || '', true);
            lastMutationRef.current = null;
            setMessages((prev) => [
              ...prev,
              userMsg,
              {
                id: nextId('t'),
                role: 'twin',
                text: '已撤回刚才更新的个人背景。',
                timeLabel: nowTime(),
                receipt: { kind: 'forget', label: '已撤回个人背景更新' },
              },
            ]);
            return;
          }
          if (lastMut?.kind === 'tone' && lastMut.prevValue) {
            const prevTone = lastMut.prevValue as TwinToneStyle;
            handleChangeToneStyle(prevTone, true);
            lastMutationRef.current = null;
            setMessages((prev) => [
              ...prev,
              userMsg,
              {
                id: nextId('t'),
                role: 'twin',
                text: `已将代聊语气恢复为「${TONE_LABELS[prevTone]}」。`,
                timeLabel: nowTime(),
                receipt: { kind: 'forget', label: `已恢复语气 · ${TONE_LABELS[prevTone]}` },
              },
            ]);
            return;
          }
        }

        // 2e. Check default hard guardrails (including alias "默认护栏 / 安全护栏")
        const hitGuardrail =
          kw &&
          (/(默认|安全)护栏/.test(kw)
            ? HARD_NEVER_GUARDRAILS[0]
            : HARD_NEVER_GUARDRAILS.find((g) => g.includes(kw) || kw.includes(g)));
        if (hitGuardrail) {
          setMessages((prev) => [
            ...prev,
            userMsg,
            {
              id: nextId('t'),
              role: 'twin',
              text: `「${hitGuardrail}」属于默认安全护栏，固定生效，不支持移除。`,
              timeLabel: nowTime(),
            },
          ]);
          return;
        }

        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: nextId('t'),
            role: 'twin',
            text: kw
              ? `我在记忆里没找到与「${kw}」匹配的条目，所以没有删错任何内容。点右上角「记忆」可以逐条移除。`
              : '请告诉我具体想忘掉哪一条，或者点右上角「记忆」逐条移除。',
            timeLabel: nowTime(),
          },
        ]);
        return;
      }

      /* 3. Update Bio */
      if (routed.type === 'update_bio') {
        const prevBio = userIntro;
        lastMutationRef.current = { kind: 'bio', value: routed.bio, prevValue: prevBio };
        handleSaveUserIntro(routed.bio, true);
        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: nextId('t'),
            role: 'twin',
            text: `已将你的对外背景更新为「${routed.bio}」。后续替你核验人选和拟写引荐信时会按这个最新方向介绍。`,
            timeLabel: nowTime(),
            receipt: {
              kind: 'bio',
              label: `已更新背景 · 「${routed.bio.slice(0, 18)}${routed.bio.length > 18 ? '…' : ''}」`,
              newBio: routed.bio,
              prevBio,
            },
          },
        ]);
        return;
      }

      /* 4. Change Tone */
      if (routed.type === 'change_tone') {
        if (!routed.tone) {
          setMessages((prev) => [
            ...prev,
            userMsg,
            {
              id: nextId('t'),
              role: 'twin',
              text: '你想让我替你聊人时用哪种语气？点一下即可切换：',
              timeLabel: nowTime(),
              tonePicker: true,
            },
          ]);
          return;
        }
        const nextTone = routed.tone;
        const prevTone = memory.toneStyle || 'direct';
        if (nextTone === prevTone) {
          setMessages((prev) => [
            ...prev,
            userMsg,
            {
              id: nextId('t'),
              role: 'twin',
              text: `当前代聊语气已经是「${TONE_LABELS[nextTone]}」。`,
              timeLabel: nowTime(),
            },
          ]);
          return;
        }
        lastMutationRef.current = { kind: 'tone', value: nextTone, prevValue: prevTone };
        handleChangeToneStyle(nextTone, true);
        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: nextId('t'),
            role: 'twin',
            text: `代聊语气已切为「${TONE_LABELS[nextTone]}」。`,
            timeLabel: nowTime(),
            receipt: {
              kind: 'tone',
              label: `代聊语气 · ${TONE_LABELS[nextTone]}`,
              newTone: nextTone,
              prevTone,
            },
          },
        ]);
        return;
      }

      /* 5 & 6. Set Boundary or Remember Preference (Supports Compound Rerun even on duplicate!) */
      if (routed.type === 'set_boundary' || routed.type === 'remember_preference') {
        const explicitKind = routed.type === 'set_boundary' ? 'boundary' : 'preference';
        const res = persistMemoryRule(routed.rule, explicitKind);

        if (res.status === 'duplicate') {
          if (routed.alsoRerunNext && activeMissionEntry) {
            void dispatchFollowupCandidate(
              activeMissionEntry.msgId,
              activeMissionEntry.mission,
              res.rule,
              text,
              { text: `「${res.rule}」已在记忆里，这就按这条标准为你重筛下一位。` },
            );
            return;
          }
          setMessages((prev) => [
            ...prev,
            userMsg,
            {
              id: nextId('t'),
              role: 'twin',
              text: `「${res.rule}」我之前已经记下来了，不用重复交代。`,
              timeLabel: nowTime(),
            },
          ]);
          return;
        }

        const receipt: MemoryReceipt = {
          kind: res.kind === 'boundary' ? 'boundary' : 'memory',
          label:
            res.kind === 'boundary'
              ? `已设底线 · 「${res.rule.slice(0, 18)}${res.rule.length > 18 ? '…' : ''}」`
              : `已记住 · 「${res.rule.slice(0, 18)}${res.rule.length > 18 ? '…' : ''}」`,
          ruleValue: res.rule,
        };

        if (routed.alsoRerunNext && activeMissionEntry) {
          const nextBg: UserBackgroundInput = {
            ...userBackground,
            neverRules:
              res.kind === 'boundary'
                ? [res.rule, ...(userBackground.neverRules || [])]
                : userBackground.neverRules,
            preferences:
              res.kind === 'preference'
                ? [res.rule, ...(userBackground.preferences || [])]
                : userBackground.preferences,
          };
          void dispatchFollowupCandidate(
            activeMissionEntry.msgId,
            activeMissionEntry.mission,
            res.rule,
            text,
            {
              text: `已记牢「${res.rule}」，并按这条新标准为你重筛下一位人选。`,
              receipt,
            },
            nextBg,
          );
          return;
        }

        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: nextId('t'),
            role: 'twin',
            text:
              res.kind === 'boundary'
                ? `「${res.rule}」已写入代聊底线，对方一旦试探到这条，我会当场拦下留给你拍板。`
                : `已记住「${res.rule}」。下次跨圈层筛人时会优先按这条标准挑。`,
            timeLabel: nowTime(),
            receipt,
          },
        ]);
        return;
      }

      /* Safe Clarify Fallback — NEVER silently writes memory! */
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: nextId('t'),
          role: 'twin',
          text: '你想让我按这句话去帮你找人，还是记为长期偏好或代聊底线？',
          timeLabel: nowTime(),
          clarifyRaw: text,
        },
      ]);
    },
    [
      activeMissionEntry,
      activeTone,
      anchorDismissed,
      canvasPhase,
      customNeverRules,
      dispatchFollowupCandidate,
      dispatchNewMission,
      enterStreamPhase,
      handleChangeToneStyle,
      handleRemoveNeverRule,
      handleRemovePreference,
      handleRequestApprove,
      handleSaveUserIntro,
      memory.preferences,
      memory.toneStyle,
      persistMemoryRule,
      selectedCategory,
      userBackground,
      userIntro,
    ],
  );

  /* ── Just-In-Time Single-Step Contact Bind Modal Handlers ── */
  const cleanEmail = formEmail.trim().toLowerCase();
  const cleanPhoneDigits = formPhone.replace(/[^\d]/g, '');
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
  const isPhoneValid = cleanPhoneDigits.length >= 6 && cleanPhoneDigits.length <= 15;
  const phoneUnchangedAndVerified =
    Boolean(userProfile?.phoneVerified) &&
    cleanPhoneDigits === (userProfile?.phone || '').replace(/[^\d]/g, '') &&
    formCc === (userProfile?.countryCode || '+86');

  const openBindModalDirect = () => {
    setAccountOpen(false);
    setPendingApproval(null);
    resetContactFormState(userIntro);
    setContactModalOpen(true);
  };

  const isLocalProxyUnavailable = (res: { fromBackend?: boolean; error?: string }) =>
    Boolean(
      res.fromBackend &&
        typeof window !== 'undefined' &&
        /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname) &&
        (!res.error ||
          /^(HTTP\s*5\d\d|Internal Server Error|发送验证码失败，请稍后重试|验证码校验失败，请稍后重试)$/i.test(
            res.error.trim(),
          )),
    );

  const handleSendOtp = async () => {
    setFormError('');
    if (!isEmailValid) {
      setFormError('请输入有效工作邮箱');
      return;
    }
    if (!isPhoneValid) {
      setFormError('请输入有效手机号');
      return;
    }
    setFormSending(true);
    const epoch = sessionEpochRef.current;
    try {
      const res = await sendSmsAuthCode(cleanEmail, cleanPhoneDigits, formCc);
      if (epoch !== sessionEpochRef.current || !modalAliveRef.current) return;
      if (res.ok) {
        setFormCodeSent(true);
        setFormCountdown(60);
        setFormDemoCode(res.devCode || '');
        window.setTimeout(() => codeInputRef.current?.focus(), 60);
      } else if (res.fromBackend && !isLocalProxyUnavailable(res)) {
        // Real backend 4xx/429 error — NEVER fake offline code!
        setFormError(res.error || '发送验证码失败，请稍后重试');
      } else {
        // Static demo host or local frontend-only dev fallback
        setFormCodeSent(true);
        setFormCountdown(60);
        setFormDemoCode(String(100000 + Math.floor(Math.random() * 899999)));
        window.setTimeout(() => codeInputRef.current?.focus(), 60);
      }
    } catch {
      if (epoch === sessionEpochRef.current && modalAliveRef.current) {
        setFormError('网络异常，请重试发送验证码');
      }
    } finally {
      if (epoch === sessionEpochRef.current) {
        setFormSending(false);
      }
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formSending || formVerifying) return;
    setFormError('');

    if (!isEmailValid) {
      setFormError('请输入有效工作邮箱');
      return;
    }
    if (!isPhoneValid) {
      setFormError('请输入有效手机号');
      return;
    }
    const finalIntro = formIntroDraft.trim();
    if (finalIntro.length < 3) {
      setFormError('请填写一句话介绍（至少 3 个字），便于写入双人引荐信');
      return;
    }

    const epoch = sessionEpochRef.current;
    let verifiedAccountId = userProfile?.accountId;
    let verifiedToken = userProfile?.sessionToken;
    let verifiedAt = userProfile?.phoneVerifiedAt;
    let resolvedTwinName = twinName || '我的分身';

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
    }

    setFormVerifying(true);
    try {
      if (!phoneUnchangedAndVerified) {
        const cleanCode = formCode.trim();
        const res = await verifySmsAuthCode(cleanEmail, cleanPhoneDigits, cleanCode, formCc);
        if (epoch !== sessionEpochRef.current || !modalAliveRef.current) return;

        if (res.ok) {
          verifiedAccountId = res.accountId;
          verifiedToken = res.sessionToken;
          verifiedAt = res.phoneVerifiedAt || new Date().toISOString();
          if (res.twinName) resolvedTwinName = res.twinName;
        } else if ((!res.fromBackend || isLocalProxyUnavailable(res)) && formDemoCode && cleanCode === formDemoCode) {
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
        // non-blocking
      }

      if (epoch !== sessionEpochRef.current || !modalAliveRef.current) return;

      const finalDisplayName = formDisplayName.trim() || cleanEmail.split('@')[0];
      const nextProfile: CanvasUserProfile = {
        displayName: finalDisplayName,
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
      handleSaveUserIntro(finalIntro, true);
      if (!connectedChannels.includes('email')) {
        const nextCh = ['email', ...connectedChannels];
        setConnectedChannels(nextCh);
        try {
          window.localStorage.setItem(CHANNELS_STORAGE_KEY, JSON.stringify(nextCh));
        } catch {
          // ignore
        }
      }
      setContactModalOpen(false);

      const pending = pendingApproval;
      setPendingApproval(null);
      if (pending) {
        void executeApproveIntro(pending.msgId, pending.mission, {
          displayName: finalDisplayName,
          email: cleanEmail,
          bio: finalIntro,
        });
      } else {
        showToast('已更新联络方式');
      }
    } finally {
      setFormVerifying(false);
    }
  };

  const handleLogoutReset = () => {
    clearCanvasAuthStorage();
    sessionEpochRef.current += 1;
    clearAllTimers();
    inflightOpsRef.current.clear();
    setUserProfile(null);
    setUserIntro('');
    setLinkedinUrl('');
    setConnectedChannels([]);
    setMessages([]);
    setMemory(readLocalCanvasMemory());
    setMatchingConfig(defaultMatchingConfig());
    setIntroRecords([]);
    setDraftProfile(null);
    setOnboardingState(defaultOnboardingState());
    setSkipBannerDismissed(false);
    setViewHorizonOverride(true);
    setFormDisplayName('');
    setFormEmail('');
    setFormPhone('');
    setFormCode('');
    setFormCodeSent(false);
    setFormDemoCode('');
    setFormCountdown(0);
    setContactModalOpen(false);
    setPendingApproval(null);
    setActiveDrawer(null);
    setAccountOpen(false);
    showToast('已退出当前账号并清理本地会话');
  };

  /* ── Direct Guest Invitation View (?guest=...) ── */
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

  /* ── Contextual Bottom Hints in Stream Mode ── */
  const streamHints = useMemo(() => {
    if (!activeMissionEntry) {
      return ['再帮我找一位企业买方', '绝不提前报估值和底价', '你现在记住我什么了？'];
    }
    if (activeMissionEntry.mission.phase === 'confirmed') {
      return ['再找下一位', '换找有预算的企业买方', '以后别推中介'];
    }
    if (
      activeMissionEntry.mission.phase === 'sentinel' ||
      activeMissionEntry.mission.phase === 'waiting_peer'
    ) {
      return [];
    }
    return ['只看直接拍板的决策人', '绝不提前报估值和底价', '你现在记住我什么了？'];
  }, [activeMissionEntry]);

  const previewSenderLabel = formDisplayName.trim() || (cleanEmail ? cleanEmail.split('@')[0] : '你的称呼');
  const previewBioLabel = formIntroDraft.trim() || '你填写的一句话介绍';
  const previewMoment = pendingApproval?.mission.moment || null;
  const previewPeerRole = previewMoment
    ? cleanAnonymousRole(previewMoment.anonymousRoleLabel, '已核验决策人')
    : '北美硬科技领投合伙人';
  const previewOverlap =
    previewMoment?.commercialOverlap || '双方分身核验方向契合、本人直接拍板，跳过公开名单与中间转手。';

  const categoryMenuItems: Array<{ id: ScenarioKey | null; short: string; desc: string }> = [
    { id: null, short: '不限场景', desc: '由分身根据你的话自动识别' },
    ...BOARDY_CATEGORIES.map((c) => ({
      id: c.id,
      short: CATEGORY_SHORT_LABELS[c.id],
      desc: CATEGORY_BRIEF_HINTS[c.id],
    })),
  ];

  const handleCategoryKeyDown = (e: React.KeyboardEvent) => {
    if (!categoryPopoverOpen) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCategoryFocusIdx((i) => (i + 1) % categoryMenuItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCategoryFocusIdx((i) => (i - 1 + categoryMenuItems.length) % categoryMenuItems.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const item = categoryMenuItems[categoryFocusIdx];
      setSelectedCategory(item.id);
      setCategoryPopoverOpen(false);
      composerInputRef.current?.focus();
    }
  };

  return (
    <div className={`lc4-root is-${canvasPhase}`}>
      {/* ── Single-Row Ultra-Minimal Header (ZERO Dual Tabs · ZERO Red Dots) ── */}
      <header className={`lc4-topbar ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="lc4-topbar-inner">
          <div className="lc4-topbar-left">
            <button
              type="button"
              className="lc4-brand"
              onClick={() => {
                setActiveDrawer(null);
                setAccountOpen(false);
                setCategoryPopoverOpen(false);
                if (messages.length > 0 && canvasPhase === 'stream') {
                  captureComposerPosition();
                  setViewHorizonOverride(true);
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }
              }}
              aria-label="LokaChat 主画布"
            >
              <span className="lc4-brand-mark" aria-hidden="true">
                <BrandMark size={15} />
              </span>
              <span className="lc4-brand-name">LokaChat</span>
              {canvasPhase === 'stream' && twinName !== '我的分身' && (
                <span className="lc4-brand-sub">· {twinName}</span>
              )}
            </button>

            <button
              type="button"
              className={`lc4-status-pill ${matchingConfig.matchingPaused ? 'is-paused' : ''}`}
              onClick={() => {
                if (matchingConfig.matchingPaused) {
                  handleUpdateMatchingConfig(
                    { matchingPaused: false, pauseUntil: null },
                    '已恢复自动匹配',
                  );
                } else {
                  setMatchingAnchor('settings');
                  setActiveDrawer('matching');
                }
              }}
              title={matchingConfig.matchingPaused ? '点击立即恢复自动匹配' : '查看找人节奏与状态'}
            >
              <i className={`lc4-status-dot ${matchingConfig.matchingPaused ? 'is-amber' : 'is-emerald'}`} aria-hidden="true" />
              <span>
                {matchingConfig.matchingPaused
                  ? '已暂停 · 点击恢复'
                  : `活跃中 · ${matchingConfig.weeklyCap}位/周`}
              </span>
            </button>
          </div>

          <div className="lc4-topbar-right">
            {messages.length > 0 && (
              <button
                type="button"
                className="lc4-top-ghost-btn"
                onClick={resetCanvasSession}
                aria-label="新对话"
                title="新对话"
              >
                <IconPlusMini />
                <span className="lc4-top-btn-label">新对话</span>
              </button>
            )}

            <button
              type="button"
              className={`lc4-top-ghost-btn ${activeDrawer === 'matching' ? 'is-active' : ''}`}
              aria-expanded={activeDrawer === 'matching'}
              onClick={() => {
                setAccountOpen(false);
                setMatchingAnchor('settings');
                setActiveDrawer((d) => (d === 'matching' ? null : 'matching'));
              }}
              aria-label="找人与引荐"
              title="Boardy 找人设置与引荐记录"
            >
              <IconShield size={14} />
              <span className="lc4-top-btn-label">找人</span>
              {introRecords.filter((r) => r.status === 'sentinel' || r.status === 'waiting_peer').length > 0 && (
                <span className="lc4-top-count-chip">
                  {introRecords.filter((r) => r.status === 'sentinel' || r.status === 'waiting_peer').length}
                </span>
              )}
            </button>

            <button
              type="button"
              className={`lc4-top-ghost-btn ${activeDrawer === 'memory' ? 'is-active' : ''}`}
              aria-expanded={activeDrawer === 'memory'}
              onClick={() => {
                setAccountOpen(false);
                setActiveDrawer((d) => (d === 'memory' ? null : 'memory'));
              }}
              aria-label="记忆"
              title="记忆与人设"
            >
              <IconMemoryGlyph />
              <span className="lc4-top-btn-label">记忆</span>
            </button>

            <button
              type="button"
              className={`lc4-top-ghost-btn ${activeDrawer === 'connect' ? 'is-active' : ''}`}
              aria-expanded={activeDrawer === 'connect'}
              onClick={() => {
                setAccountOpen(false);
                setActiveDrawer((d) => (d === 'connect' ? null : 'connect'));
              }}
              aria-label="连接"
              title="上下文与连接"
            >
              <IconLinkGlyph />
              <span className="lc4-top-btn-label">连接</span>
            </button>

            {isVerified ? (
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
                      <strong>{senderDisplayName}</strong>
                      <span>{userProfile?.email}</span>
                    </div>
                    <div className="lc4-acc-divider" />
                    <button
                      type="button"
                      role="menuitem"
                      className="lc4-acc-item"
                      onClick={openBindModalDirect}
                    >
                      修改联络方式与背景
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="lc4-acc-item is-muted"
                      onClick={handleLogoutReset}
                    >
                      退出当前账号
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                className="lc4-top-outline-btn"
                onClick={openBindModalDirect}
              >
                绑定联络
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ════════════════════════════════════════════════════════════════
          THE ONE SINGLE LIVING SURFACE (Persistent Single Composer DOM!)
         ════════════════════════════════════════════════════════════════ */}
      <main className={`lc4-surface is-${canvasPhase}`}>
        {/* Horizon Headline Block (Only visible in Horizon) */}
        {canvasPhase === 'horizon' && (
          <div className="lc4-horizon-head-block">
            {onboardingState.status === 'skipped' && !skipBannerDismissed && !isVerified && (
              <div className="lc4-skip-whisper-bar" role="status">
                <span>补充 30 秒分身画像与找人节奏，跨圈匹配准 3 倍</span>
                <button
                  type="button"
                  className="lc4-skip-whisper-cta"
                  onClick={() => setOnboardingModal({ open: true, mode: 'fresh' })}
                >
                  去唤醒 →
                </button>
                <button
                  type="button"
                  className="lc4-skip-whisper-close"
                  aria-label="不再提示唤醒引导"
                  onClick={() => {
                    setSkipBannerDismissed(true);
                    writeSkipBannerDismissed(true);
                  }}
                >
                  <IconClose size={11} />
                </button>
              </div>
            )}

            {/* Meta Muse Character-First Hero Living Twin Presence (Unmistakable Centerpiece!) */}
            <button
              type="button"
              className="lc4-hero-orb-stage"
              onClick={() => setActiveDrawer('memory')}
              aria-label={`查看 ${twinName} 的记忆与人设`}
              title="点击查看或调教你的分身"
            >
              <TwinParticleOrb
                variant="cobalt"
                size={isMobileViewport ? 76 : 104}
                state={
                  matchingConfig.matchingPaused
                    ? 'hibernating'
                    : onboardingModal.open || activeDrawer || contactModalOpen
                      ? 'frozen'
                      : composerFocused || composerText.trim().length > 0
                        ? 'listening'
                        : 'awakening'
                }
                ariaLabel={`${twinName} 活体分身`}
              />
              <span className="lc4-hero-orb-pill">
                <i
                  className={`lc4-status-dot ${matchingConfig.matchingPaused ? 'is-amber' : 'is-emerald'}`}
                  aria-hidden="true"
                />
                <span>
                  {twinName} ·{' '}
                  {matchingConfig.matchingPaused
                    ? '静修中'
                    : composerFocused || composerText.trim().length > 0
                      ? '正在听你说'
                      : '已就位'}
                </span>
              </span>
            </button>

            <h1 className="lc4-hero-title">
              <span>不用知道名字，</span>
              <span>直接认识对的人。</span>
            </h1>
            <p className="lc4-hero-sub">
              {matchingConfig.matchingPaused
                ? '分身当前正在静修（自动匹配已暂停），随时可一键恢复或直接找人。'
                : onboardingState.status === 'completed'
                  ? `${twinName} 已记住你的背景与 ${customNeverRules.length} 条底线，说清想找谁，先替你聊完 4 轮。`
                  : '说清你想找谁，分身先替你核对方向与条件。'}
            </p>
          </div>
        )}

        {/* Living Muse × Boardy Conversation Feed (Only visible in Stream) */}
        {canvasPhase === 'stream' && (
          <section className="lc4-stream-feed-wrap" aria-label="分身实时对话流">
            {/* Meta Muse Persistent Living Companion Presence (Floating Flank on Desktop / Sticky Strip on Narrow) */}
            <aside className="lc4-muse-companion-rail" aria-label="你的分身实时状态">
              <button
                type="button"
                className="lc4-muse-companion-card"
                onClick={() => setActiveDrawer('memory')}
                title="点击查看分身记忆与对外脱敏名片"
              >
                <TwinParticleOrb
                  variant="cobalt"
                  size={isMobileViewport ? 40 : 84}
                  state={
                    matchingConfig.matchingPaused
                      ? 'hibernating'
                      : onboardingModal.open || activeDrawer || contactModalOpen || isAnyMissionBusy
                        ? 'frozen'
                        : composerFocused || composerText.trim().length > 0
                          ? 'listening'
                          : 'awakening'
                  }
                  ariaLabel={`${twinName} 实时分身`}
                />
                <div className="lc4-muse-companion-copy">
                  <strong>{twinName}</strong>
                  <span className="lc4-muse-companion-bubble">
                    {matchingConfig.matchingPaused
                      ? '分身静修中，随时可恢复'
                      : isAnyMissionBusy
                        ? '正在跨圈层替你先聊核验…'
                        : activeMissionEntry?.mission.phase === 'sentinel'
                          ? '已聊完 4 轮，等你拍板'
                          : activeMissionEntry?.mission.phase === 'waiting_peer'
                            ? '已发脱敏请求，等对方同意'
                            : activeMissionEntry?.mission.phase === 'confirmed'
                              ? '双人引荐信已就绪'
                              : composerFocused || composerText.trim().length > 0
                                ? '我在听，说清想找谁就行'
                                : '已就位，随时帮你找人'}
                  </span>
                </div>
              </button>
            </aside>

            <div className="lc4-muse-feed" role="log" aria-live="polite">
              {messages.map((msg, idx) => {
                const isLast = idx === messages.length - 1;

                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="lc4-muse-row is-user">
                      <div className="lc4-muse-bubble is-user">{msg.text}</div>
                    </div>
                  );
                }

                const hasOverlayOpen = Boolean(onboardingModal.open || activeDrawer || contactModalOpen);
                const activeStreamingMsgId =
                  messages.find((m) => m.mission && (m.mission.phase === 'loading' || m.mission.phase === 'chatting'))
                    ?.id || null;
                const cardOwnsMotion = !hasOverlayOpen && activeStreamingMsgId === msg.id;

                return (
                  <div
                    key={msg.id}
                    id={`lc4-msg-${msg.id}`}
                    ref={isLast ? latestCardRef : null}
                    className={`lc4-muse-row is-twin ${msg.mission ? 'has-mission' : ''}`}
                  >
                    <div className="lc4-muse-avatar">
                      {/* Message avatar orbs stay crisp frozen so strictly ONE hero/active orb runs RAF */}
                      <TwinParticleOrb
                        variant="cobalt"
                        size={28}
                        state="frozen"
                      />
                    </div>

                    <div className="lc4-muse-twin-col">
                      <div className="lc4-muse-bubble is-twin">{msg.text}</div>

                      {msg.receipt && (
                        <div className={`lc4-muse-receipt-bar is-${msg.receipt.kind} ${msg.receipt.undone ? 'is-undone' : ''}`}>
                          <span className="lc4-muse-receipt-main">
                            {msg.receipt.kind === 'boundary' ? <IconShield size={12} /> : <IconCheck size={12} />}
                            <span>{msg.receipt.undone ? '已撤销' : msg.receipt.label}</span>
                          </span>
                          {!msg.receipt.undone && (
                            <span className="lc4-muse-receipt-ops">
                              {msg.receipt.kind !== 'forget' && (
                                <button
                                  type="button"
                                  className="lc4-receipt-op-btn"
                                  onClick={() => handleUndoReceipt(msg.id, msg.receipt!)}
                                >
                                  撤销
                                </button>
                              )}
                              <button
                                type="button"
                                className="lc4-receipt-op-btn"
                                onClick={() => openMemoryWithHighlight(msg.receipt?.ruleValue)}
                              >
                                查看 ›
                              </button>
                            </span>
                          )}
                        </div>
                      )}

                      {msg.tonePicker && (
                        <div className="lc4-inline-action-row">
                          {(['direct', 'warm', 'rigorous'] as const).map((t) => (
                            <button
                              key={t}
                              type="button"
                              className={`lc4-inline-chip ${activeTone === t ? 'is-active' : ''}`}
                              onClick={() => handleUnifiedSubmit(`代聊风格切换为${TONE_LABELS[t]}`)}
                            >
                              {TONE_LABELS[t]}
                            </button>
                          ))}
                        </div>
                      )}

                      {msg.clarifyRaw && (
                        <div className="lc4-inline-action-row">
                          <button
                            type="button"
                            className="lc4-inline-chip is-primary"
                            onClick={() => void dispatchNewMission(msg.clarifyRaw!, `我想认识${msg.clarifyRaw!}`)}
                          >
                            按这句帮我找人
                          </button>
                          <button
                            type="button"
                            className="lc4-inline-chip"
                            onClick={() => handleUnifiedSubmit(`记住：${msg.clarifyRaw!}`)}
                          >
                            记成长期偏好
                          </button>
                          <button
                            type="button"
                            className="lc4-inline-chip"
                            onClick={() => handleUnifiedSubmit(`底线：${msg.clarifyRaw!}`)}
                          >
                            设成代聊底线
                          </button>
                        </div>
                      )}

                      {msg.mission && (
                        <SentinelDecisionCard
                          msgId={msg.id}
                          twinName={twinName}
                          senderDisplayName={senderDisplayName}
                          senderEmail={userProfile?.email}
                          userIntro={userIntro}
                          mission={msg.mission}
                          activeNeverRule={customNeverRules[0]}
                          allowOrbMotion={cardOwnsMotion}
                          onSkipToResult={(id) => {
                            clearTimersForKey(id);
                            updateMissionInMsg(id, (cur) => ({
                              ...cur,
                              phase: 'sentinel',
                              visibleCount: cur.chatItems.length,
                            }));
                          }}
                          onToggleTranscript={(id) =>
                            updateMissionInMsg(id, (cur) => ({
                              ...cur,
                              transcriptOpen: !cur.transcriptOpen,
                            }))
                          }
                          onApprove={handleRequestApprove}
                          onSimulatePeerAccept={(id, mis) => void handleSimulatePeerAccept(id, mis)}
                          onRefreshWaitingStatus={(id, mis) => void handleRefreshWaitingStatus(id, mis, false)}
                          onWithdrawWaiting={(id, mis) => handleWithdrawWaitingMission(id, mis)}
                          onNextCandidate={(id, mis, reason) => {
                            if (reason) {
                              handleUpdateMatchingConfig({
                                negativeFilters: [
                                  { reason, weight: 1, createdAt: Date.now() },
                                  ...matchingConfig.negativeFilters,
                                ].slice(0, 20),
                              });
                            }
                            void dispatchFollowupCandidate(
                              id,
                              mis,
                              reason ? `排除「${reason}」，请换下一位更匹配的候选人` : '请换下一位更匹配的候选人',
                            );
                          }}
                          onFeedbackConfirmed={(id, mis, fb) => handleFeedbackConfirmed(id, mis, fb)}
                          onInspectBoundary={(rule) => openMemoryWithHighlight(rule)}
                          onCopyText={handleCopyText}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* SINGLE PERSISTENT UNIFIED COMPOSER (NEVER UNMOUNTS — KEEPS FOCUS & BIDIRECTIONAL FLIP!) */}
        <div
          ref={composerWrapRef}
          className={`lc4-unified-composer-wrap ${canvasPhase === 'stream' ? 'is-docked' : 'is-horizon'}`}
        >
          {canvasPhase === 'stream' && activeMissionEntry && !anchorDismissed && (
            <div className="lc4-context-anchor">
              <span className="lc4-context-anchor-text">
                当前承接：{activeMissionEntry.mission.categoryLabel || '圈外找人'}
              </span>
              <button
                type="button"
                className="lc4-context-anchor-clear"
                onClick={() => setAnchorDismissed(true)}
                aria-label="新开其他需求"
              >
                <span>新开需求</span>
                <IconClose size={11} />
              </button>
            </div>
          )}

          <form
            className={`lc4-muse-composer ${composerFocused ? 'is-focused' : ''}`}
            onSubmit={(e) => {
              e.preventDefault();
              handleUnifiedSubmit(composerText);
            }}
          >
            {/* Composer orb stays a vivid frozen badge so strictly ONE large Hero/Companion orb runs RAF */}
            <TwinParticleOrb
              variant="cobalt"
              size={isMobileViewport ? 28 : 32}
              state={matchingConfig.matchingPaused ? 'hibernating' : 'frozen'}
              className="lc4-composer-orb"
            />

            {/* Unified Pure-Selection 6-Category Selector (Cancelable + Arrow Key Accessible) */}
            <div
              className="lc4-cat-anchor"
              ref={categoryAnchorRef}
              onKeyDown={handleCategoryKeyDown}
            >
              <button
                type="button"
                className={`lc4-cat-trigger ${selectedCategory ? 'is-selected' : ''}`}
                aria-label="选择找人场景"
                aria-expanded={categoryPopoverOpen}
                aria-haspopup="listbox"
                onClick={() => {
                  setCategoryPopoverOpen((v) => !v);
                  const curIdx = categoryMenuItems.findIndex((x) => x.id === selectedCategory);
                  setCategoryFocusIdx(curIdx >= 0 ? curIdx : 0);
                }}
              >
                <span>{selectedCategory ? CATEGORY_SHORT_LABELS[selectedCategory] : '找人场景'}</span>
                <IconChevronDown open={categoryPopoverOpen} />
              </button>

              {categoryPopoverOpen && (
                <div
                  className={`lc4-cat-popover ${canvasPhase === 'stream' ? 'is-up' : 'is-down'}`}
                  role="listbox"
                  aria-label="选择找人场景"
                >
                  {categoryMenuItems.map((item, idx) => {
                    const active = selectedCategory === item.id;
                    const focused = categoryFocusIdx === idx;
                    return (
                      <button
                        key={item.short}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`lc4-cat-option ${active ? 'is-active' : ''} ${focused ? 'is-kbd' : ''}`}
                        onClick={() => {
                          setSelectedCategory(active ? null : item.id);
                          setCategoryPopoverOpen(false);
                          composerInputRef.current?.focus();
                        }}
                      >
                        <strong>{item.short}</strong>
                        <span>{item.desc}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <input
              ref={composerInputRef}
              type="text"
              maxLength={200}
              className="lc4-muse-input"
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) {
                  e.preventDefault();
                }
              }}
              onFocus={() => setComposerFocused(true)}
              onBlur={() => setComposerFocused(false)}
              placeholder={
                isMobileViewport
                  ? canvasPhase === 'horizon'
                    ? '说清想找谁，或记偏好…'
                    : '换一位、加条件或记偏好…'
                  : canvasPhase === 'horizon'
                    ? HERO_PLACEHOLDERS[placeholderIdx]
                    : '继续说：换一位、收紧条件、记住偏好，或新找一类人…'
              }
              aria-label="对分身说话"
            />

            <button
              type="submit"
              className={`lc4-muse-send-btn ${showPendingSentinel ? 'is-subdued' : ''}`}
              disabled={!composerText.trim()}
              aria-label="发送给分身"
            >
              <IconArrowUp size={15} />
            </button>
          </form>

          {canvasPhase === 'stream' && !showPendingSentinel && streamHints.length > 0 && (
            <div className="lc4-muse-hints" aria-label="快捷追问">
              {streamHints.map((hint, idx) => (
                <React.Fragment key={hint}>
                  <button
                    type="button"
                    className="lc4-teach-sugg-link"
                    onClick={() => handleUnifiedSubmit(hint)}
                  >
                    {hint}
                  </button>
                  {idx < streamHints.length - 1 && (
                    <span className="lc4-shortcut-dot" aria-hidden="true">·</span>
                  )}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>

        {/* Horizon Suggestion Chips & Quiet Resume Link (Only visible in Horizon) */}
        {canvasPhase === 'horizon' && (
          <div className="lc4-horizon-foot-block">
            <div className="lc4-horizon-sugg-row" aria-label="直接开始">
              {horizonSuggestions.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className="lc4-horizon-chip"
                  onClick={() => void dispatchNewMission(item.utterance, item.prompt)}
                >
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            {messages.length > 0 && viewHorizonOverride && (
              <button
                type="button"
                className="lc4-resume-link"
                onClick={enterStreamPhase}
              >
                <span>继续刚才的对话</span>
                <IconArrowRight size={13} />
              </button>
            )}
          </div>
        )}

        {/* Fixed-Anchor Rising 3D Cobalt Dot-Matrix Globe (Single RAF paused when overlay open!) */}
        <GlobeHorizon
          submerged={canvasPhase === 'stream'}
          paused={Boolean(onboardingModal.open || activeDrawer || contactModalOpen)}
          matchingPaused={matchingConfig.matchingPaused}
        />
      </main>

      {/* ── Muse × Boardy 3-Step First-Run Awakening & Recalibration Guide ── */}
      {onboardingModal.open && (
        <OnboardingFlow
          open={onboardingModal.open}
          mode={onboardingModal.mode}
          initialTwinName={twinName}
          initialDisplayName={userProfile?.displayName || draftProfile?.displayName || ''}
          initialEmail={userProfile?.email || draftProfile?.email || ''}
          initialBio={userIntro || draftProfile?.userBio || ''}
          initialLinkedinUrl={linkedinUrl}
          initialScenario={matchingConfig.targetScenario}
          initialTargetSummary={matchingConfig.targetSummary}
          initialCriteriaTags={matchingConfig.targetCriteria.tags}
          initialToneStyle={memory.toneStyle || 'direct'}
          initialBoundaries={customNeverRules}
          initialWeeklyCap={matchingConfig.weeklyCap}
          initialApprovalPolicy={matchingConfig.approvalPolicy}
          hasLinkedEmail={Boolean(userProfile?.email || draftProfile?.email)}
          hasLinkedPhone={Boolean(userProfile?.phoneVerified)}
          onComplete={handleCompleteOnboarding}
          onSkip={handleSkipOnboarding}
          onNotify={(msg) => showToast(msg)}
        />
      )}

      {/* ── Single-Step Just-In-Time Boardy Contact Bind Modal ── */}
      {contactModalOpen && (
        <div
          className="lc4-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="绑定接收引荐信的联络方式"
          onClick={() => {
            setContactModalOpen(false);
            setPendingApproval(null);
          }}
        >
          <div
            ref={contactModalRef}
            tabIndex={-1}
            className="lc4-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="lc4-modal-head">
              <span className="lc4-modal-step-num">
                {pendingApproval ? '正式发出前确认联络方式' : '联络方式与对外介绍'}
              </span>
              <button
                type="button"
                className="lc4-modal-close"
                onClick={() => {
                  setContactModalOpen(false);
                  setPendingApproval(null);
                }}
                aria-label="关闭弹窗"
              >
                <IconClose />
              </button>
            </div>

            <form
              className="lc4-modal-body"
              noValidate
              onSubmit={handleContactSubmit}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) {
                  e.preventDefault();
                }
              }}
            >
              <h2 className="lc4-modal-title">
                {pendingApproval ? '双方同意后，引荐信发到哪里？' : '更新你的联络方式'}
              </h2>

              <div className="lc4-field-row-2">
                <div className="lc4-field">
                  <label htmlFor="lc4-m-name">你的称呼</label>
                  <input
                    id="lc4-m-name"
                    type="text"
                    maxLength={24}
                    data-autofocus=""
                    className="lc4-input"
                    value={formDisplayName}
                    onChange={(e) => setFormDisplayName(e.target.value)}
                    placeholder="如：林墨 / Alex"
                  />
                </div>
                <div className="lc4-field">
                  <label htmlFor="lc4-m-email">工作邮箱</label>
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
                      setFormDemoCode('');
                      setFormCountdown(0);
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
                      setFormCodeSent(false);
                      setFormCode('');
                      setFormDemoCode('');
                      setFormCountdown(0);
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
                <label htmlFor="lc4-m-intro">一句话介绍（写入引荐信）</label>
                <input
                  id="lc4-m-intro"
                  type="text"
                  className="lc4-input"
                  value={formIntroDraft}
                  maxLength={120}
                  onChange={(e) => {
                    setFormIntroDraft(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder="例如：AI 硬件创始人 · A 轮融资中"
                />
              </div>

              <div className="lc4-live-intro-preview" aria-label="双人引荐信实时预览">
                <div className="lc4-lip-head">
                  <IconMailMini />
                  <span>引荐信实时预览</span>
                </div>
                <p>
                  <strong>{previewSenderLabel}</strong>，认识一下 <strong>{previewPeerRole}</strong>——{previewOverlap}
                </p>
                <p>
                  <strong>{previewPeerRole}</strong>，认识一下 <strong>{previewSenderLabel}</strong>——{previewBioLabel}。
                </p>
                <div className="lc4-lip-foot">
                  绑定后即向对方发送脱敏请求 · 双方同意后互换姓名邮箱
                </div>
              </div>

              {formError && <p className="lc4-form-error" role="alert">{formError}</p>}

              <button
                type="submit"
                className="lc4-cobalt-pill is-full"
                disabled={formSending || formVerifying}
              >
                <span>
                  {formVerifying
                    ? '验证中…'
                    : formSending
                      ? '发送验证码…'
                      : !phoneUnchangedAndVerified && !formCodeSent
                        ? '获取验证码并继续'
                        : pendingApproval
                          ? '绑定并发出引荐'
                          : '保存联络方式'}
                </span>
                <IconArrowRight size={14} />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── Slide-Over Drawers (Strictly Single Mutually Exclusive Drawer) ── */}
      <MatchingSettingsDrawer
        open={activeDrawer === 'matching'}
        initialAnchor={matchingAnchor}
        config={matchingConfig}
        neverRules={memory.boundaries.never}
        intros={introRecords}
        linkedEmail={userProfile?.email || draftProfile?.email}
        maskedPhone={userProfile?.maskedPhone}
        connectedChannels={connectedChannels}
        onClose={() => setActiveDrawer(null)}
        onUpdateConfig={handleUpdateMatchingConfig}
        onAddNeverRule={(rule) => {
          const res = persistMemoryRule(rule, 'boundary');
          if (res.status === 'duplicate') {
            showToast('这条排除项已经在底线里了');
            return false;
          }
          showToast('已加入绝对排除底线');
          return true;
        }}
        onRemoveNeverRule={(r) => handleRemoveNeverRule(r)}
        onOpenConnect={() => setActiveDrawer('connect')}
        onOpenOnboardingRecalibrate={() => setOnboardingModal({ open: true, mode: 'recalibrate' })}
        onJumpToIntroMsg={(rec) => {
          if (rec.msgId && messages.some((m) => m.id === rec.msgId)) {
            enterStreamPhase();
            window.setTimeout(() => {
              document
                .getElementById(`lc4-msg-${rec.msgId}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 80);
          } else {
            showToast('该历史记录的会话已归档');
          }
        }}
        onWithdrawIntro={(rec) => {
          const target = messages.find((m) => m.id === rec.msgId && m.mission);
          if (target?.mission) {
            handleWithdrawWaitingMission(target.id, target.mission);
          } else {
            setIntroRecords((prev) => {
              const next = upsertIntroRecord(prev, {
                id: rec.id,
                missionId: rec.missionId,
                status: 'withdrawn',
              });
              writeIntroRecords(next);
              return next;
            });
            showToast('已撤回该条邀约');
          }
        }}
        onRefreshIntroStatus={(rec) => {
          const target = messages.find((m) => m.id === rec.msgId && m.mission);
          if (target?.mission) {
            void handleRefreshWaitingStatus(target.id, target.mission, false);
          }
        }}
        onFeedbackIntro={(rec, fb) => {
          if (rec.qualityFeedback === fb) return;
          const target = messages.find((m) => m.id === rec.msgId && m.mission);
          if (target?.mission) {
            handleFeedbackConfirmed(target.id, target.mission, fb);
          } else {
            setIntroRecords((prev) => {
              const next = upsertIntroRecord(prev, {
                id: rec.id,
                missionId: rec.missionId,
                qualityFeedback: fb,
              });
              writeIntroRecords(next);
              return next;
            });
            showToast(fb === 'spot_on' ? '已记录：很对口' : '已微调后续筛人标准');
          }
        }}
        onCopyText={handleCopyText}
        onStartFindFromConfig={() => {
          const prompt =
            matchingConfig.targetSummary.trim() ||
            (matchingConfig.targetScenario
              ? `帮我找${CATEGORY_SHORT_LABELS[matchingConfig.targetScenario]}`
              : '帮我找一位最匹配的圈外决策人');
          if (matchingConfig.matchingPaused) {
            handleUpdateMatchingConfig({ matchingPaused: false, pauseUntil: null });
          }
          void dispatchNewMission(prompt, prompt);
        }}
      />

      <MemoryDrawer
        open={activeDrawer === 'memory'}
        twinName={twinName}
        userIntro={userIntro}
        targetSummary={matchingConfig.targetSummary}
        memory={memory}
        highlightRule={highlightRule}
        focusGuardrails={focusGuardrails}
        onClose={() => setActiveDrawer(null)}
        onSaveTwinName={handleSaveTwinName}
        onSaveUserIntro={(val) => handleSaveUserIntro(val)}
        onChangeToneStyle={(style) => handleChangeToneStyle(style)}
        onAddRule={(ruleText) => {
          const res = persistMemoryRule(ruleText);
          if (res.status === 'duplicate') {
            showToast('这条规则已经在列表里了');
            return false;
          }
          showToast(res.kind === 'boundary' ? '已加入代聊底线' : '已记住为长期偏好');
          return true;
        }}
        onRemovePreference={(p) => handleRemovePreference(p)}
        onRemoveNeverRule={(r) => handleRemoveNeverRule(r)}
        onOpenRecalibrate={() => setOnboardingModal({ open: true, mode: 'recalibrate' })}
        onExportBackup={handleExportMemoryBackup}
        onResetConversation={resetCanvasSession}
      />

      <ConnectDrawer
        open={activeDrawer === 'connect'}
        connectedChannels={connectedChannels}
        linkedEmail={userProfile?.email || draftProfile?.email}
        maskedPhone={userProfile?.maskedPhone}
        linkedinUrl={linkedinUrl}
        sessionToken={userProfile?.sessionToken}
        mcpClient={mcpClient}
        onClose={() => setActiveDrawer(null)}
        onToggleChannel={handleToggleChannel}
        onSaveLinkedinUrl={handleSaveLinkedinUrl}
        onApplyAiProfile={handleApplyAiProfile}
        onOpenBindContact={openBindModalDirect}
        onOpenRecalibrate={() => setOnboardingModal({ open: true, mode: 'recalibrate' })}
        onLogout={handleLogoutReset}
        onChangeMcpClient={setMcpClient}
        onCopyText={(val, msg) => {
          if (!val) showToast(msg);
          else void handleCopyText(val, msg);
        }}
      />

      {toast && (
        <div className="lc4-toast" role="status" aria-live="polite">
          <span>{toast.text}</span>
          {toast.undoFn && (
            <button
              type="button"
              className="lc4-toast-undo"
              onClick={() => {
                const fn = toast.undoFn;
                setToast(null);
                fn?.();
              }}
            >
              撤销
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default SingleCanvasApp;
