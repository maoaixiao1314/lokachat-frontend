import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePrivyBridge } from '../tv/PrivyStudioBridge';
import {
  buildMutualCcIntro,
  confirmCanvasCommitment,
  createCanvasReception,
  decideCanvasMoment,
  delegateCanvasMission,
  fetchCanvasMemory,
  formatReadableDateTime,
  getMcpConfigSnippet,
  refineCanvasMission,
  respondGuestReception,
  STARTER_SCENARIOS,
  updateCanvasMemory,
  type LivingIntentSignal,
  type MomentCardData,
  type MutualCcIntro,
  type PrivateIfThenTip,
  type ProposedSlot,
  type ReceptionData,
  type TwinMemorySnapshot,
  type UserBackgroundInput,
} from './canvasApi';
import { GuestCanvas } from './GuestCanvas';
import { IncomingCallOverlay } from './IncomingCallOverlay';
import {
  readCanvasUserProfile,
  RegistrationGate,
  type CanvasUserProfile,
} from './RegistrationGate';
import {
  composePromptFromBlanks,
  HeroScene,
  IntentReviewCard,
  ParallelFunnelStage,
  UnifiedContextCard,
  type EditableIntentFields,
  type HeroBlanks,
} from './SceneHeroAndFunnel';
import {
  DecisionMomentCard,
  MutualSanctuaryStage,
  TwinLoungeTheater,
} from './SceneLoungeAndSanctuary';
import './canvas.css';

type CanvasStage =
  | 'idle'
  | 'intent_review'
  | 'funnel_converging'
  | 'salon_playing'
  | 'decision_ready'
  | 'waiting_peer'
  | 'mutual_room';

interface GuestUrlParams {
  receptionId: string;
  guestToken: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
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

/* ── Minimalist inline icons ── */
const IconBellHeader: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M8 2a3.8 3.8 0 0 0-3.8 3.8v2.2c0 .6-.2 1.15-.6 1.6L2.8 10.5h10.4l-.8-.9a2.3 2.3 0 0 1-.6-1.6V5.8A3.8 3.8 0 0 0 8 2Z"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    <path d="M6.4 12.2a1.7 1.7 0 0 0 3.2 0" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

const IconPhoneTiny: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M4.2 2.4h2.1l.9 2.7-1.4 1a8.6 8.6 0 0 0 4.1 4.1l1-1.4 2.7.9v2.1a1.2 1.2 0 0 1-1.3 1.2C6.4 12.6 3.4 9.6 3 3.7a1.2 1.2 0 0 1 1.2-1.3Z"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
);

interface CanvasNotification {
  id: string;
  title: string;
  detail: string;
  timeLabel: string;
  read: boolean;
  action: 'mutual_room' | 'waiting_peer' | 'decision_ready' | 'profile';
}

function nowTimeLabel(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

const IconSliders: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M2.5 4h7M12.5 4h1M2.5 8h2M7.5 8h6M2.5 12h6M11.5 12h2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    <circle cx="11" cy="4" r="1.4" stroke="currentColor" strokeWidth="1.3" />
    <circle cx="6" cy="8" r="1.4" stroke="currentColor" strokeWidth="1.3" />
    <circle cx="10" cy="12" r="1.4" stroke="currentColor" strokeWidth="1.3" />
  </svg>
);

const IconMenuMobile: React.FC = () => (
  <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M2.5 4.8h11M2.5 8h11M2.5 11.2h11" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const IconChevronSmall: React.FC<{ rotated?: boolean }> = ({ rotated }) => (
  <svg
    width={11}
    height={11}
    viewBox="0 0 16 16"
    fill="none"
    style={{ transform: rotated ? 'rotate(180deg)' : 'none', transition: 'transform 180ms ease' }}
    aria-hidden="true"
  >
    <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const CHANNEL_ROWS = [
  { key: 'linkedin', label: 'LinkedIn', desc: '同步履历与近期动态' },
  { key: 'email', label: 'Email', desc: '读取往来背景与跟进' },
  { key: 'whatsapp', label: 'WhatsApp', desc: '接收分身简短通知' },
  { key: 'imessage', label: 'iMessage', desc: '接收分身简短通知' },
] as const;

export const SingleCanvasApp: React.FC = () => {
  const privy = usePrivyBridge();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    return window.localStorage.getItem('lokachat_canvas4_theme') === 'dark' ? 'dark' : 'light';
  });

  // Direct invited guest URL vs in-place demo preview
  const [directGuestParams] = useState<GuestUrlParams | null>(() => readGuestParamsFromLocation());
  const [previewGuestMode, setPreviewGuestMode] = useState(false);

  // Scrolled state for sticky topbar hairline
  const [scrolled, setScrolled] = useState(false);

  // User registration & personal background (Upgrade 1)
  const [userProfile, setUserProfile] = useState<CanvasUserProfile | null>(() => readCanvasUserProfile());
  const [regSkipped, setRegSkipped] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  // Twin identity (user editable inline, synced with registration!)
  const [twinName, setTwinName] = useState<string>(() => {
    if (typeof window === 'undefined') return '我的分身';
    const storedProfile = readCanvasUserProfile();
    if (storedProfile?.twinName) return storedProfile.twinName;
    return window.localStorage.getItem('lokachat_twin_name') || '我的分身';
  });
  const [contextNote, setContextNote] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return readCanvasUserProfile()?.userBio || '';
  });

  // Core flow state — prefilled hero defaults so CTA is immediately clickable!
  const [stage, setStage] = useState<CanvasStage>('idle');
  const [heroExiting, setHeroExiting] = useState(false);
  const [heroBlanks, setHeroBlanks] = useState<HeroBlanks>(() => ({ ...STARTER_SCENARIOS[0].blanks }));
  const [inputValue, setInputValue] = useState<string>(() => composePromptFromBlanks(STARTER_SCENARIOS[0].blanks));
  const [dockInputValue, setDockInputValue] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [baseIntent, setBaseIntent] = useState('');
  const [missionId, setMissionId] = useState('');
  const [missionVersion, setMissionVersion] = useState(1);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [busyAction, setBusyAction] = useState(false);

  // Intent card state
  const [livingIntent, setLivingIntent] = useState<LivingIntentSignal | null>(null);
  const [intentFields, setIntentFields] = useState<EditableIntentFields>({
    who: '',
    why: '',
    exclude: '',
    boundary: '',
  });
  const [intentBaselineFields, setIntentBaselineFields] = useState<EditableIntentFields>({
    who: '',
    why: '',
    exclude: '',
    boundary: '',
  });
  const [activeRefinements, setActiveRefinements] = useState<number[]>([]);
  const [flashingRow, setFlashingRow] = useState<keyof EditableIntentFields | null>(null);
  const [intentOverlayOpen, setIntentOverlayOpen] = useState(false);

  // Funnel state
  const [funnelPlayKey, setFunnelPlayKey] = useState(0);
  const [funnelReplayExpanded, setFunnelReplayExpanded] = useState(false);

  // Salon & Moment state
  const [moment, setMoment] = useState<MomentCardData | null>(null);
  const [salonPlayKey, setSalonPlayKey] = useState(0);
  const [salonJumpRound, setSalonJumpRound] = useState<number | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [loungeDone, setLoungeDone] = useState(false);
  const [loungeCollapsed, setLoungeCollapsed] = useState(false);

  // Automated outreach & incoming voice call state (Upgrade 5 & 6)
  const [outreachPhase, setOutreachPhase] = useState<0 | 1 | 2 | 3>(0);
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
  const outreachTimersRef = useRef<number[]>([]);

  // Reception, Mutual Sanctuary, Promise & Resonance state
  const [reception, setReception] = useState<ReceptionData | null>(null);
  const [ccIntro, setCcIntro] = useState<MutualCcIntro | null>(null);
  const [privateNudges, setPrivateNudges] = useState<PrivateIfThenTip[]>([]);
  const [promiseVisible, setPromiseVisible] = useState(false);
  const [promiseText, setPromiseText] = useState('');
  const [promiseDueIso, setPromiseDueIso] = useState('');
  const [commitmentVersion, setCommitmentVersion] = useState(1);
  const [myPromiseConfirmed, setMyPromiseConfirmed] = useState(false);
  const [peerPromiseConfirmed, setPeerPromiseConfirmed] = useState(false);
  const [resonanceVisible, setResonanceVisible] = useState(false);
  const [myResonance, setMyResonance] = useState<'felt_it' | 'talk_more' | null>(null);
  const [peerResonance, setPeerResonance] = useState<'felt_it' | 'talk_more' | null>(null);

  // Topbar Popovers & Drawers (strictly 3 items!)
  const [channelsOpen, setChannelsOpen] = useState(false);
  const [assistantExpanded, setAssistantExpanded] = useState(false);
  const [connectedChannels, setConnectedChannels] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('lokachat_channels_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [notifications, setNotifications] = useState<CanvasNotification[]>(() => {
    const initial = readCanvasUserProfile();
    if (initial?.phoneVerified && initial.maskedPhone) {
      return [
        {
          id: 'notif_init_phone',
          title: `已绑定 ${initial.maskedPhone}`,
          detail: '约见确认后将发送来电与站内提醒。',
          timeLabel: '已就绪',
          read: true,
          action: 'profile',
        },
      ];
    }
    return [
      {
        id: 'notif_welcome',
        title: '尚未绑定手机号',
        detail: '绑定后可接收约见确认来电。',
        timeLabel: '刚刚',
        read: false,
        action: 'profile',
      },
    ];
  });
  const [boundariesOpen, setBoundariesOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [memory, setMemory] = useState<TwinMemorySnapshot | null>(null);
  const [newNeverRule, setNewNeverRule] = useState('');

  // Bottom-right Experience Director capsule (collapsed by default!)
  const [directorOpen, setDirectorOpen] = useState(false);

  // Confirm reset banner (when user taps logo mid-flow)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Subtle toast
  const [toast, setToast] = useState('');

  const heroTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const decisionCardRef = useRef<HTMLDivElement | null>(null);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? '' : cur));
    }, 2400);
  }, []);

  const clearOutreachTimers = useCallback(() => {
    outreachTimersRef.current.forEach((id) => window.clearTimeout(id));
    outreachTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearOutreachTimers();
    };
  }, [clearOutreachTimers]);

  const pushNotification = useCallback((item: Omit<CanvasNotification, 'id' | 'timeLabel'>): string => {
    const id = `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setNotifications((prev) => [
      {
        ...item,
        id,
        timeLabel: nowTimeLabel(),
      },
      ...prev.slice(0, 19),
    ]);
    return id;
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const userBackground: UserBackgroundInput = useMemo(
    () => ({
      twinName,
      userRole: userProfile?.userRole || '',
      userBio: contextNote.trim() || userProfile?.userBio || '',
    }),
    [twinName, userProfile?.userRole, userProfile?.userBio, contextNote],
  );

  useEffect(() => {
    fetchCanvasMemory().then(setMemory).catch(() => {});
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Keyboard shortcut Cmd+Shift+D toggles Experience Director
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setDirectorOpen((v) => !v);
      }
      if (e.key === 'Escape') {
        setChannelsOpen(false);
        setMessagesOpen(false);
        setBoundariesOpen(false);
        setAccountOpen(false);
        setMobileMenuOpen(false);
        setEditProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('lokachat_canvas4_theme', next);
      }
      return next;
    });
  }, []);

  const handleTwinNameChange = useCallback((name: string) => {
    setTwinName(name);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('lokachat_twin_name', name);
    }
  }, []);

  const toggleChannel = (key: string) => {
    setConnectedChannels((prev) => {
      const exists = prev.includes(key);
      const next = exists ? prev.filter((k) => k !== key) : [...prev, key];
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('lokachat_channels_v1', JSON.stringify(next));
      }
      showToast(exists ? '已断开该渠道同步' : '已连接，仅同步必要公开背景');
      return next;
    });
  };

  // Resolve sender real display name (only after mutual consent or from registered profile/email)
  const senderDisplayName = useMemo(() => {
    if (userProfile?.email) return userProfile.email.split('@')[0];
    const hydratedName = privy.privyHydratedProfile?.username || privy.privyHydratedProfile?.twinName;
    if (hydratedName && hydratedName.trim()) return hydratedName.trim();
    if (privy.privyUserEmail) return privy.privyUserEmail.split('@')[0];
    if (twinName && twinName !== '我的分身') return twinName.replace(/的分身$/, '');
    return '匿名发起';
  }, [userProfile?.email, privy.privyHydratedProfile, privy.privyUserEmail, twinName]);

  const avatarInitial = useMemo(() => {
    if (userProfile?.email) return userProfile.email[0].toUpperCase();
    if (privy.privyUserEmail) return privy.privyUserEmail[0].toUpperCase();
    if (twinName && twinName !== '我的分身') return twinName[0];
    return '';
  }, [userProfile?.email, privy.privyUserEmail, twinName]);

  // Apply living intent + moment cleanly
  const hydrateMission = useCallback((res: Awaited<ReturnType<typeof delegateCanvasMission>>) => {
    setMissionId(res.missionId);
    setMissionVersion(res.version);
    setLivingIntent(res.livingIntent);
    const initialFields: EditableIntentFields = {
      who: res.livingIntent.who,
      why: res.livingIntent.why || '不止交换名片，更想确认彼此业务阶段与资源真对路',
      exclude: res.livingIntent.exclude || '中介、无决策权中间人、与当前方向明显不符者',
      boundary: res.livingIntent.boundary,
    };
    setIntentFields(initialFields);
    setIntentBaselineFields(initialFields);
    setActiveRefinements([]);
    setMoment(res.moment);
    setSelectedSlotId(res.moment.proposedSlots[0]?.id || '');
    setPromiseText(res.moment.defaultPromiseText || '约定下一步具体动作与交付物');
    setPromiseDueIso(res.moment.defaultPromiseDue || new Date(Date.now() + 3 * 86400_000).toISOString());
    setPrivateNudges(
      res.moment.privateIfThenTip ? [res.moment.privateIfThenTip] : [],
    );
    setReception(null);
    setCcIntro(null);
    setMyPromiseConfirmed(false);
    setPeerPromiseConfirmed(false);
    setPromiseVisible(false);
    setResonanceVisible(false);
    setMyResonance(null);
    setPeerResonance(null);
    setLoungeDone(false);
    setLoungeCollapsed(false);
    setOutreachPhase(0);
    setSalonJumpRound(null);
    setFunnelReplayExpanded(false);
    setIntentOverlayOpen(false);
  }, []);

  // Voice input
  const handleToggleVoice = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('当前浏览器暂不支持语音，请直接打字');
      return;
    }
    if (isListening && speechRef.current) {
      speechRef.current.stop();
      setIsListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'zh-CN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        if (stage === 'idle') {
          setInputValue((prev) => (prev ? `${prev} ${transcript}` : transcript));
        } else {
          setDockInputValue((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    speechRef.current = rec;
    setIsListening(true);
    rec.start();
  }, [isListening, stage, showToast]);

  // Submit from hero composer -> DIRECT start (no blocking intent_review pause!)
  const handleHeroSubmit = useCallback(async () => {
    const text = inputValue.trim() || composePromptFromBlanks(heroBlanks);
    if (!text || busyAction) return;
    clearOutreachTimers();
    setBusyAction(true);
    setHeroExiting(true);
    setBaseIntent(text);
    setCandidateIndex(0);

    const combined = contextNote.trim() ? `${text}（背景：${contextNote.trim()}）` : text;
    const [res] = await Promise.all([
      delegateCanvasMission(combined, undefined, userBackground),
      new Promise((r) => window.setTimeout(r, 180)),
    ]);

    hydrateMission(res);
    setHeroExiting(false);
    setFunnelPlayKey((k) => k + 1);
    setStage('funnel_converging');
    setBusyAction(false);
  }, [inputValue, heroBlanks, contextNote, busyAction, clearOutreachTimers, userBackground, hydrateMission]);

  // Quick helper to ensure we have a mission (used by Experience Director jump actions)
  const ensureMission = useCallback(async () => {
    if (moment && livingIntent) return { moment, livingIntent };
    const fallbackPrompt = STARTER_SCENARIOS[0].prompt;
    setHeroBlanks({ ...STARTER_SCENARIOS[0].blanks });
    setInputValue(fallbackPrompt);
    setBaseIntent(fallbackPrompt);
    const res = await delegateCanvasMission(fallbackPrompt, undefined, userBackground);
    hydrateMission(res);
    return { moment: res.moment, livingIntent: res.livingIntent };
  }, [moment, livingIntent, userBackground, hydrateMission]);

  // Reset cleanly back to Hero idle
  const handleResetHome = useCallback(() => {
    clearOutreachTimers();
    setResetConfirmOpen(false);
    setPreviewGuestMode(false);
    setIncomingCallOpen(false);
    setStage('idle');
    setHeroExiting(false);
    setLivingIntent(null);
    setMoment(null);
    setReception(null);
    setCcIntro(null);
    setLoungeDone(false);
    setLoungeCollapsed(false);
    setOutreachPhase(0);
    setFunnelReplayExpanded(false);
    setIntentOverlayOpen(false);
    setPromiseVisible(false);
    setResonanceVisible(false);
    setMyPromiseConfirmed(false);
    setPeerPromiseConfirmed(false);
    setMyResonance(null);
    setPeerResonance(null);
    setDockInputValue('');
    setChannelsOpen(false);
    setMessagesOpen(false);
    setBoundariesOpen(false);
    setAccountOpen(false);
    setMobileMenuOpen(false);
  }, [clearOutreachTimers]);

  const handleBrandClick = () => {
    if (stage === 'idle') return;
    if (stage === 'funnel_converging' || stage === 'salon_playing') {
      setResetConfirmOpen(true);
    } else {
      handleResetHome();
    }
  };

  // Toggle 1 of 2 quick refinement chips in Intent Card with 420ms soft cobalt row flash
  const handleToggleRefinement = (index: number) => {
    if (!livingIntent) return;
    const refs = livingIntent.structuredRefinements;
    const refItem = refs?.[index];
    const targetRow: keyof EditableIntentFields = refItem?.targetRow || (index === 0 ? 'who' : 'exclude');

    setActiveRefinements((prev) => {
      const exists = prev.includes(index);
      const next = exists ? prev.filter((i) => i !== index) : [...prev, index];

      setIntentFields((cur) => {
        if (exists) {
          return { ...cur, [targetRow]: intentBaselineFields[targetRow] };
        }
        const applied =
          refItem?.appliedText || `${cur[targetRow]}（${livingIntent.quickRefinements[index]}）`;
        return { ...cur, [targetRow]: applied };
      });

      setFlashingRow(targetRow);
      window.setTimeout(() => {
        setFlashingRow((cur) => (cur === targetRow ? null : cur));
      }, 450);

      return next;
    });
  };

  // Start Parallel World Convergence Theater (Scene 2)
  const handleStartFunnel = () => {
    setIntentOverlayOpen(false);
    setFunnelReplayExpanded(false);
    setFunnelPlayKey((k) => k + 1);
    setStage('funnel_converging');
  };

  // Transition seamlessly from funnel -> Dual-Twin 4-Round Lounge Theater (Scene 3)
  const handleFunnelComplete = useCallback(() => {
    setFunnelReplayExpanded(false);
    setLoungeDone(false);
    setLoungeCollapsed(false);
    setSalonJumpRound(null);
    setSalonPlayKey((k) => k + 1);
    setStage('salon_playing');
  }, []);

  // Salon completes -> gracefully collapse to 1-line emerald bar & reveal compact 4D Decision Card (NO SCROLL!)
  const handleSalonFinished = useCallback(() => {
    setLoungeDone(true);
    setLoungeCollapsed(true);
    setStage((cur) => {
      if (cur === 'salon_playing') {
        pushNotification({
          title: '双分身 4 轮深聊完成，四维判断通过',
          detail: '已守住底线 1 次，可直接查看推荐人选并一键约见。',
          read: false,
          action: 'decision_ready',
        });
        return 'decision_ready';
      }
      return cur;
    });
  }, [pushNotification]);

  // User clicks "一键约见" -> Automated email outreach + 3.2s auto-confirm + WeChat-style incoming call!
  const handleWantMeet = async (slot: ProposedSlot) => {
    if (!moment || busyAction) return;
    clearOutreachTimers();
    setBusyAction(true);
    setSelectedSlotId(slot.id);
    setOutreachPhase(0);
    setLoungeCollapsed(true);

    const decideRes = await decideCanvasMoment({
      moment,
      decision: 'want',
      selectedSlot: slot,
    });
    const updatedMoment = { ...moment, version: decideRes.version, selectedSlot: slot, state: 'waiting_peer' as const };
    setMoment(updatedMoment);

    const senderOrgText =
      userProfile?.userRole || (contextNote.trim() ? contextNote.trim().slice(0, 24) : '已核验商业团队');

    const rcp = await createCanvasReception({
      moment: updatedMoment,
      selectedSlot: slot,
      senderName: senderDisplayName,
      senderOrg: senderOrgText,
      intentSummary: intentFields.who || baseIntent,
      deliveryMode: 'email',
    });
    setReception(rcp);
    setStage('waiting_peer');
    setBusyAction(false);

    pushNotification({
      title: '已自动向对方发出直达邀约',
      detail: `已通过独立域邮件 + 公开渠道发送「${slot.label}」20 分钟邀约。`,
      read: true,
      action: 'waiting_peer',
    });

    const t1 = window.setTimeout(() => setOutreachPhase(1), 650);
    const t2 = window.setTimeout(() => setOutreachPhase(2), 1450);
    const t3 = window.setTimeout(async () => {
      try {
        const guestBriefStub = {
          receptionId: rcp.receptionId,
          guestToken: rcp.guestToken,
          senderCard: {
            name: senderDisplayName,
            title: '发起人 · 决策者本人',
            org: senderOrgText,
            summary: intentFields.who || baseIntent,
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
          selectedSlot: slot,
          expectedVersion: rcp.version,
          guestBrief: guestBriefStub,
        });
        const intro =
          resp.ccIntro ||
          buildMutualCcIntro({
            senderName: senderDisplayName,
            senderOrg: senderOrgText,
            peerName: updatedMoment.peer.name,
            peerTitle: updatedMoment.peer.title,
            peerOrg: updatedMoment.peer.org,
            slot,
            blockers: updatedMoment.preMeetingBlockers,
            categoryLabel: updatedMoment.categoryLabel,
            commitmentId: updatedMoment.commitmentId,
            defaultPromiseText: updatedMoment.defaultPromiseText,
            defaultPromiseDue: updatedMoment.defaultPromiseDue,
          });
        setCcIntro(intro);
        setPromiseText(intro.defaultPromiseText);
        setPromiseDueIso(intro.defaultPromiseDue);
        setOutreachPhase(3);

        const readable = formatReadableDateTime(slot.iso);
        const notifId = pushNotification({
          title: `对方已接受约见 · ${slot.label} 已锁定`,
          detail: `${updatedMoment.peer.name}（${updatedMoment.peer.title} · ${updatedMoment.peer.org}）已确认 ${readable} 与你见面，点击查看直连方式。`,
          read: false,
          action: 'mutual_room',
        });

        setPendingCallPayload({
          peerName: updatedMoment.peer.name,
          peerTitle: updatedMoment.peer.title,
          peerOrg: updatedMoment.peer.org,
          slotLabel: readable,
          intro,
          slot,
          notifId,
        });
        setIncomingCallOpen(true);
      } catch {
        // non-blocking fallback
      }
    }, 3200);

    outreachTimersRef.current = [t1, t2, t3];
  };

  // User clicks "换一位" with inline reason
  const handlePassAndNext = async (reason: string) => {
    if (!moment || busyAction) return;
    clearOutreachTimers();
    setBusyAction(true);
    await decideCanvasMoment({
      moment,
      decision: 'pass',
      pivotHint: reason,
    });
    const nextIdx = candidateIndex + 1;
    setCandidateIndex(nextIdx);
    const refined = await refineCanvasMission(
      missionId || moment.missionId,
      `跳过原因：${reason}，请换下一位`,
      missionVersion,
      nextIdx,
      baseIntent || STARTER_SCENARIOS[0].prompt,
      userBackground,
    );
    hydrateMission(refined);
    setFunnelPlayKey((k) => k + 1);
    setStage('funnel_converging');
    setBusyAction(false);
    showToast(`已记下「${reason}」，正在筛下一位`);
  };

  // Mutual lock transition (either from real guest response or Director simulation)
  const enterMutualRoom = useCallback(
    async (customIntro?: MutualCcIntro, customSlot?: ProposedSlot) => {
      const ensured = await ensureMission();
      const targetMoment = ensured.moment;
      const slot =
        customSlot ||
        targetMoment.proposedSlots.find((s) => s.id === selectedSlotId) ||
        targetMoment.proposedSlots[0];
      const intro =
        customIntro ||
        buildMutualCcIntro({
          senderName: senderDisplayName,
          senderOrg: contextNote.trim() ? contextNote.trim().slice(0, 24) : '发起方',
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
      setPromiseText(intro.defaultPromiseText);
      setPromiseDueIso(intro.defaultPromiseDue);
      setStage('mutual_room');
      setPreviewGuestMode(false);
    },
    [ensureMission, selectedSlotId, senderDisplayName, contextNote],
  );

  // Confirm promise via real API
  const handleConfirmPromise = async () => {
    if (!ccIntro || !moment) return;
    setMyPromiseConfirmed(true);
    const res = await confirmCanvasCommitment({
      commitmentId: ccIntro.commitmentId,
      stage: 'lock_promise',
      promiseText,
      dueAt: promiseDueIso,
      expectedVersion: commitmentVersion,
      peerForReuse: moment.peer,
    });
    setCommitmentVersion(res.version);
    showToast('已记下你的确认，等待对方同步记下');
  };

  // Contextual bottom dock submit (never blindly wipes view!)
  const handleDockSubmit = async () => {
    const text = dockInputValue.trim();
    if (!text) return;
    setDockInputValue('');

    if (stage === 'mutual_room') {
      if (privateNudges.length >= 3) {
        showToast('私密提醒最多保留 3 条，少才记得住');
        return;
      }
      const next: PrivateIfThenTip = {
        id: `u_${Date.now()}`,
        ifTrigger: text.includes('如果') ? text : `如果聊到「${text.slice(0, 14)}」`,
        thenAction: '就先温和停顿，把核心事实摊在桌上确认',
        source: 'user',
      };
      setPrivateNudges((prev) => [...prev, next]);
      showToast('已加为仅你可见的私密提醒');
      return;
    }

    if (stage === 'intent_review' || intentOverlayOpen) {
      setIntentFields((prev) => ({ ...prev, who: `${prev.who} · ${text}` }));
      setFlashingRow('who');
      window.setTimeout(() => setFlashingRow(null), 450);
      showToast('已补充进「想找谁」');
      return;
    }

    if (moment) {
      const nextIdx = candidateIndex + 1;
      setCandidateIndex(nextIdx);
      showToast('已按你的补充微调方向');
      const res = await refineCanvasMission(
        missionId || moment.missionId,
        text,
        missionVersion,
        nextIdx,
        baseIntent || STARTER_SCENARIOS[0].prompt,
        userBackground,
      );
      hydrateMission(res);
      setFunnelPlayKey((k) => k + 1);
      setStage('funnel_converging');
    }
  };

  // Add private rule in Boundaries drawer
  const handleAddNeverRule = async () => {
    const trimmed = newNeverRule.trim();
    if (!trimmed || !memory) return;
    setNewNeverRule('');
    const updated = await updateCanvasMemory({
      addNeverRule: trimmed,
      expectedVersion: memory.version,
    });
    setMemory(updated);
    showToast('已加入「绝不碰的底线」');
  };

  const handleToggleDnd = async () => {
    if (!memory) return;
    const updated = await updateCanvasMemory({
      optOutGlobal: !memory.optOutGlobal,
      expectedVersion: memory.version,
    });
    setMemory(updated);
    showToast(updated.optOutGlobal ? '已开启安静勿扰' : '已恢复接收新推荐');
  };

  const compactIntentSummary = useMemo(() => {
    if (livingIntent?.compactSummary) return livingIntent.compactSummary;
    const whoShort = intentFields.who.length > 26 ? `${intentFields.who.slice(0, 26)}…` : intentFields.who;
    return `${whoShort} · 敏感条款留给亲谈`;
  }, [livingIntent, intentFields.who]);

  const dockPlaceholder =
    stage === 'mutual_room'
      ? '加一条仅自己可见的私密提醒…'
      : stage === 'intent_review'
        ? '补充一句细节，实时微调本次条件…'
        : '问分身或微调方向…';

  // Soft 4-segment cursor state in header (hidden on idle!)
  const cursorInfo = useMemo(() => {
    switch (stage) {
      case 'idle':
        return { seg: 0, label: '分身待命' };
      case 'intent_review':
        return { seg: 2, label: '核对需求' };
      case 'funnel_converging':
        return { seg: 3, label: `平行试探 ${moment?.funnelStats?.total ?? 128} 位` };
      case 'salon_playing':
        return { seg: 4, label: '双分身深聊' };
      case 'decision_ready':
        return { seg: 4, label: '等你决定' };
      case 'waiting_peer':
        return { seg: 4, label: '等待对方点头' };
      case 'mutual_room':
        return { seg: 4, label: '两人专属时空' };
    }
  }, [stage, moment]);

  /* ── If cold guest link or Experience Director guest preview ── */
  if (directGuestParams || (previewGuestMode && reception)) {
    const rcpId = directGuestParams?.receptionId || reception!.receptionId;
    const tok = directGuestParams?.guestToken || reception!.guestToken;
    return (
      <div className="lc4-root" data-theme={theme}>
        <GuestCanvas
          receptionId={rcpId}
          guestToken={tok}
          onExitPreview={directGuestParams ? undefined : () => setPreviewGuestMode(false)}
          onMutualLock={(intro, slot) => {
            if (!directGuestParams) {
              enterMutualRoom(intro, slot);
            }
          }}
        />
      </div>
    );
  }

  // Director quick helpers
  const directorJumpSalon = async (roundJump: number | null) => {
    setDirectorOpen(false);
    await ensureMission();
    setSalonJumpRound(roundJump);
    setLoungeDone(roundJump === 4);
    setLoungeCollapsed(roundJump === 4);
    setSalonPlayKey((k) => k + 1);
    setStage(roundJump === 4 ? 'decision_ready' : 'salon_playing');
  };

  const directorJumpWaiting = async () => {
    setDirectorOpen(false);
    const { moment: m } = await ensureMission();
    const slot = m.proposedSlots.find((s) => s.id === selectedSlotId) || m.proposedSlots[0];
    setLoungeDone(true);
    setLoungeCollapsed(true);
    setSalonJumpRound(4);
    setOutreachPhase(2);
    if (!reception) {
      const rcp = await createCanvasReception({
        moment: m,
        selectedSlot: slot,
        senderName: senderDisplayName,
        senderOrg: userProfile?.userRole || '已核验商业团队',
        intentSummary: intentFields.who || STARTER_SCENARIOS[0].prompt,
        deliveryMode: 'email',
      });
      setReception(rcp);
    }
    setStage('waiting_peer');
  };

  const directorPreviewGuest = async () => {
    setDirectorOpen(false);
    clearOutreachTimers();
    const { moment: m } = await ensureMission();
    const slot = m.proposedSlots.find((s) => s.id === selectedSlotId) || m.proposedSlots[0];
    let rcp = reception;
    if (!rcp) {
      rcp = await createCanvasReception({
        moment: m,
        selectedSlot: slot,
        senderName: senderDisplayName,
        senderOrg: '已核验商业团队',
        intentSummary: intentFields.who || STARTER_SCENARIOS[0].prompt,
      });
      setReception(rcp);
    }
    setPreviewGuestMode(true);
  };

  const directorShowPromise = async () => {
    setDirectorOpen(false);
    if (stage !== 'mutual_room') {
      await enterMutualRoom();
    }
    setPromiseVisible(true);
  };

  const directorShowResonance = async () => {
    setDirectorOpen(false);
    if (stage !== 'mutual_room') {
      await enterMutualRoom();
    }
    setPromiseVisible(true);
    setResonanceVisible(true);
  };

  const triggerTestIncomingCall = async () => {
    setMessagesOpen(false);
    const ensured = await ensureMission();
    const targetMoment = ensured.moment;
    const slot =
      targetMoment.proposedSlots.find((s) => s.id === selectedSlotId) || targetMoment.proposedSlots[0];
    const intro =
      ccIntro ||
      buildMutualCcIntro({
        senderName: senderDisplayName,
        senderOrg: userProfile?.userRole || '发起方决策人',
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
    setPromiseText(intro.defaultPromiseText);
    setPromiseDueIso(intro.defaultPromiseDue);
    const readable = formatReadableDateTime(slot.iso);
    const notifId = pushNotification({
      title: `对方已接受约见 · ${slot.label} 已锁定`,
      detail: `${targetMoment.peer.name}（${targetMoment.peer.title} · ${targetMoment.peer.org}）已确认 ${readable} 与你见面。`,
      read: false,
      action: 'mutual_room',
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

  const handleAcceptIncomingCall = () => {
    setIncomingCallOpen(false);
    if (pendingCallPayload) {
      if (pendingCallPayload.notifId) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === pendingCallPayload.notifId ? { ...n, read: true } : n)),
        );
      }
      setCcIntro(pendingCallPayload.intro);
      setPromiseText(pendingCallPayload.intro.defaultPromiseText);
      setPromiseDueIso(pendingCallPayload.intro.defaultPromiseDue);
      setStage('mutual_room');
      setPreviewGuestMode(false);
      showToast('已接通，正在为你展示确认时间与对方直连方式');
    } else {
      void enterMutualRoom();
    }
  };

  const handleDeclineIncomingCall = () => {
    setIncomingCallOpen(false);
    showToast('已挂断 · 可随时点顶栏「消息」查看约见详情');
  };

  const handleRegistrationComplete = (profile: CanvasUserProfile) => {
    const wasEdit = editProfileOpen;
    setUserProfile(profile);
    setTwinName(profile.twinName || '我的分身');
    setContextNote(profile.userBio || '');
    setEditProfileOpen(false);
    setRegSkipped(false);
    pushNotification({
      title: profile.maskedPhone
        ? `已绑定手机号 ${profile.maskedPhone} 开启来电提醒`
        : '已更新你的分身档案与个人背景',
      detail: `分身「${profile.twinName}」将按你的身份「${profile.userRole}」做四维度深度判断。`,
      read: false,
      action: 'profile',
    });
    showToast(wasEdit ? '已保存个人背景与来电提醒' : `欢迎，${profile.twinName} 已就绪`);
  };

  const closeAllPopovers = () => {
    setChannelsOpen(false);
    setMessagesOpen(false);
    setBoundariesOpen(false);
    setAccountOpen(false);
    setMobileMenuOpen(false);
  };

  const isSanctuary = stage === 'mutual_room';
  const showRegistrationGate = !userProfile?.phoneVerified && !regSkipped;

  /* ── If first visit without verified phone record (bypassed for guest links!) ── */
  if (showRegistrationGate) {
    return (
      <div className="lc4-root" data-theme={theme}>
        <RegistrationGate
          initialProfile={userProfile}
          onComplete={handleRegistrationComplete}
          onSkip={() => {
            setRegSkipped(true);
            showToast('已进入体验模式，可随时在右上头像绑定手机');
          }}
        />
      </div>
    );
  }

  return (
    <div className={`lc4-root ${isSanctuary ? 'is-sanctuary-bg' : ''}`} data-theme={theme}>
      {/* Sticky 56px Ultra-Minimal Topbar (Strictly 3 right controls!) */}
      <header className={`lc4-topbar ${scrolled || stage !== 'idle' ? 'is-bordered' : ''}`}>
        <div className="lc4-topbar-inner">
          <div className="lc4-topbar-left">
            <button type="button" className="lc4-brand-btn" onClick={handleBrandClick}>
              <span className="lc4-brand-mark" aria-hidden="true">L</span>
              <span className="lc4-brand-name">LokaChat</span>
            </button>

            {/* Soft stage cursor — idle shows only dot + ready; grows into 4 tiny lines after submit */}
            <div className="lc4-stage-cursor" aria-live="polite">
              {stage === 'idle' ? (
                <span className="lc4-idle-status">
                  <i className="lc4-status-dot is-emerald" aria-hidden="true" />
                  <span className="lc4-desktop-only">{cursorInfo.label}</span>
                </span>
              ) : (
                <>
                  <div className="lc4-cursor-segs lc4-desktop-only" title="想法 → 听懂 → 筛选 → 深聊">
                    {[1, 2, 3, 4].map((seg) => {
                      const done = seg < cursorInfo.seg || (stage === 'mutual_room' && seg <= 4);
                      const now = seg === cursorInfo.seg && stage !== 'mutual_room';
                      return (
                        <button
                          key={seg}
                          type="button"
                          className={`lc4-cursor-seg ${done ? 'is-done' : now ? 'is-now' : ''}`}
                          aria-label={seg === 1 ? '回到想法' : seg === 2 ? '查看需求' : seg === 3 ? '回看筛选' : '回到深聊'}
                          onClick={() => {
                            if (seg === 1) handleResetHome();
                            if (seg === 2 && livingIntent) setIntentOverlayOpen(true);
                            if (seg === 3 && moment) {
                              setFunnelPlayKey((k) => k + 1);
                              setStage('funnel_converging');
                            }
                            if (seg === 4 && moment) {
                              setStage(loungeDone ? 'decision_ready' : 'salon_playing');
                            }
                          }}
                        />
                      );
                    })}
                  </div>
                  <span className="lc4-cursor-label lc4-desktop-only">{cursorInfo.label}</span>
                  <i className="lc4-status-dot is-cobalt lc4-mobile-only" aria-hidden="true" />
                </>
              )}
            </div>
          </div>

          {/* Right: strictly 3 lightweight controls on desktop, 2 on mobile */}
          <div className="lc4-topbar-right">
            {/* 1. Channels popover */}
            <div className="lc4-popover-anchor">
              <button
                type="button"
                className={`lc4-channel-pill ${channelsOpen ? 'is-open' : ''}`}
                onClick={() => {
                  const next = !channelsOpen;
                  closeAllPopovers();
                  setChannelsOpen(next);
                }}
              >
                <span className="lc4-channel-dots" aria-hidden="true">
                  <i className="d1" />
                  <i className="d2" />
                  <i className="d3" />
                </span>
                <span>
                  渠道{connectedChannels.length > 0 && <em className="lc4-ch-count"> · {connectedChannels.length}</em>}
                </span>
                <IconChevronSmall rotated={channelsOpen} />
              </button>

              {channelsOpen && (
                <div className="lc4-popover-card lc4-channels-popover" role="dialog" aria-label="同步你的常用渠道">
                  <div className="lc4-pop-head">
                    <strong>同步你的常用渠道</strong>
                    <span>让分身懂你真实经历，不换常用软件</span>
                  </div>
                  <div className="lc4-pop-divider" />
                  <div className="lc4-ch-list">
                    {CHANNEL_ROWS.map((ch) => {
                      const active = connectedChannels.includes(ch.key);
                      return (
                        <div key={ch.key} className="lc4-ch-row">
                          <span className={`lc4-ch-indicator ${active ? 'is-on' : ''}`} aria-hidden="true" />
                          <div className="lc4-ch-meta">
                            <strong>{ch.label}</strong>
                            <span>{ch.desc}</span>
                          </div>
                          <button
                            type="button"
                            className={`lc4-ch-btn ${active ? 'is-on' : ''}`}
                            onClick={() => toggleChannel(ch.key)}
                          >
                            {active ? '已连' : '连'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="lc4-pop-divider" />
                  <button
                    type="button"
                    className="lc4-assistant-toggle"
                    onClick={() => setAssistantExpanded((v) => !v)}
                  >
                    <span>{assistantExpanded ? '▾' : '▸'} 给 Claude 等桌面助手接入</span>
                    <small>在你的 AI 工具里直接派分身干活</small>
                  </button>
                  {assistantExpanded && (
                    <div className="lc4-assistant-code-wrap">
                      <pre className="lc4-assistant-code">{getMcpConfigSnippet()}</pre>
                      <button
                        type="button"
                        className="lc4-ch-btn"
                        onClick={() => {
                          navigator.clipboard?.writeText(getMcpConfigSnippet()).catch(() => {});
                          showToast('已复制接入配置');
                        }}
                      >
                        复制配置
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 2. Messages (replaces Boundaries on topbar!) */}
            <div className="lc4-popover-anchor">
              <button
                type="button"
                className={`lc4-ghost-top-btn lc4-msg-top-btn ${messagesOpen ? 'is-open' : ''}`}
                aria-label={unreadCount > 0 ? `消息，${unreadCount} 条未读` : '消息'}
                onClick={() => {
                  const next = !messagesOpen;
                  closeAllPopovers();
                  setMessagesOpen(next);
                }}
              >
                <IconBellHeader />
                <span className="lc4-desktop-only">消息</span>
                {unreadCount > 0 && (
                  <span className="lc4-unread-badge" aria-hidden="true">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            </div>

            {/* 3. Avatar (desktop — holds profile/phone edit & boundaries!) */}
            <div className="lc4-popover-anchor lc4-desktop-only">
              <button
                type="button"
                className="lc4-avatar-circle-btn"
                aria-label="个人设置"
                onClick={() => {
                  const next = !accountOpen;
                  closeAllPopovers();
                  setAccountOpen(next);
                }}
              >
                {avatarInitial ? (
                  <span>{avatarInitial}</span>
                ) : (
                  <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <circle cx="8" cy="5.5" r="2.7" stroke="currentColor" strokeWidth="1.35" />
                    <path d="M2.8 13.5a5.2 5.2 0 0 1 10.4 0" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
                  </svg>
                )}
              </button>

              {accountOpen && (
                <div className="lc4-popover-card lc4-account-popover" role="dialog" aria-label="个人偏好">
                  <div className="lc4-pop-head">
                    <strong>{userProfile?.email || privy.privyUserEmail || twinName}</strong>
                    <span>
                      {userProfile?.phoneVerified && userProfile.maskedPhone
                        ? `已绑定 ${userProfile.maskedPhone} · 来电已开启`
                        : '暂未绑定手机号 · 点击下方随时开启'}
                    </span>
                  </div>
                  <div className="lc4-pop-divider" />
                  <div className="lc4-acc-actions">
                    <button
                      type="button"
                      className="lc4-acc-item"
                      onClick={() => {
                        setAccountOpen(false);
                        setEditProfileOpen(true);
                      }}
                    >
                      <span>个人资料与手机号</span>
                      <span className="lc4-acc-val">{userProfile?.phoneVerified ? '修改' : '绑定'}</span>
                    </button>
                    <button
                      type="button"
                      className="lc4-acc-item"
                      onClick={() => {
                        setAccountOpen(false);
                        setBoundariesOpen(true);
                      }}
                    >
                      <span>分身边界设置</span>
                      <span className="lc4-acc-val">三条锁</span>
                    </button>
                    <button type="button" className="lc4-acc-item" onClick={toggleTheme}>
                      <span>外观</span>
                      <span className="lc4-acc-val">{theme === 'light' ? '瓷白' : '炭黑'}</span>
                    </button>
                    {privy.privyConfigured && (
                      <button
                        type="button"
                        className="lc4-acc-item"
                        onClick={() => {
                          setAccountOpen(false);
                          if (privy.privyAuthenticated) {
                            privy.logoutPrivy().catch(() => {});
                          } else {
                            privy.loginWithPrivy();
                          }
                        }}
                      >
                        <span>{privy.privyAuthenticated ? '退出邮箱' : '邮箱轻绑定'}</span>
                        <span className="lc4-acc-val">{privy.privyAuthenticated ? '→' : '去登录'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="lc4-acc-item"
                      onClick={() => {
                        setAccountOpen(false);
                        handleResetHome();
                      }}
                    >
                      <span>开启新对话</span>
                      <span className="lc4-acc-val">重置</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile merged menu button */}
            <button
              type="button"
              className="lc4-icon-top-btn lc4-mobile-only"
              aria-label="更多设置"
              onClick={() => {
                const next = !mobileMenuOpen;
                closeAllPopovers();
                setMobileMenuOpen(next);
              }}
            >
              <IconMenuMobile />
            </button>
          </div>
        </div>
      </header>

      {/* Lightweight reset confirm ribbon (if tapping logo mid-run) */}
      {resetConfirmOpen && (
        <div className="lc4-reset-ribbon" role="alertdialog" aria-label="确认回到首页">
          <span>正在推进本次筛选，确定回到首页吗？</span>
          <div>
            <button type="button" className="lc4-text-ghost" onClick={() => setResetConfirmOpen(false)}>继续看</button>
            <button type="button" className="lc4-ribbon-confirm" onClick={handleResetHome}>回到首页</button>
          </div>
        </div>
      )}

      {/* Messages Notification Drawer (Upgrade 6) */}
      {messagesOpen && (
        <div className="lc4-drawer-backdrop" onClick={closeAllPopovers}>
          <aside
            className="lc4-boundaries-drawer lc4-messages-drawer"
            onClick={(e) => e.stopPropagation()}
            aria-label="最新消息"
          >
            <div className="lc4-drawer-head">
              <div>
                <h3>最新消息 {unreadCount > 0 && <em className="lc4-msg-head-count">{unreadCount} 未读</em>}</h3>
              </div>
              <button type="button" className="lc4-drawer-close" onClick={closeAllPopovers} aria-label="关闭">×</button>
            </div>

            <div className="lc4-msg-top-actions">
              <button
                type="button"
                className="lc4-msg-test-call-btn"
                onClick={triggerTestIncomingCall}
              >
                <IconPhoneTiny />
                <span>测试语音来电通知</span>
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="lc4-text-ghost"
                  onClick={() =>
                    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                  }
                >
                  全部已读
                </button>
              )}
            </div>

            <ul className="lc4-msg-list">
              {notifications.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`lc4-msg-item ${item.read ? 'is-read' : 'is-unread'}`}
                    onClick={async () => {
                      setNotifications((prev) =>
                        prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)),
                      );
                      setMessagesOpen(false);
                      if (item.action === 'profile') {
                        setEditProfileOpen(true);
                      } else if (item.action === 'mutual_room') {
                        if (pendingCallPayload?.intro) {
                          setCcIntro(pendingCallPayload.intro);
                          setPromiseText(pendingCallPayload.intro.defaultPromiseText);
                          setPromiseDueIso(pendingCallPayload.intro.defaultPromiseDue);
                          setStage('mutual_room');
                        } else {
                          await enterMutualRoom();
                        }
                      } else if (item.action === 'waiting_peer' && moment) {
                        setLoungeCollapsed(true);
                        setStage('waiting_peer');
                      } else if (item.action === 'decision_ready' && moment) {
                        setLoungeCollapsed(true);
                        setStage('decision_ready');
                      }
                    }}
                  >
                    <span className={`lc4-msg-dot ${item.read ? 'is-read' : ''}`} aria-hidden="true" />
                    <div className="lc4-msg-content">
                      <div className="lc4-msg-row-top">
                        <strong>{item.title}</strong>
                        <time>{item.timeLabel}</time>
                      </div>
                      <p>{item.detail}</p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}

      {/* Boundaries & Acquaintances Drawer (accessible from Avatar menu & mobile menu) */}
      {(boundariesOpen || mobileMenuOpen) && (
        <div className="lc4-drawer-backdrop" onClick={closeAllPopovers}>
          <aside
            className="lc4-boundaries-drawer"
            onClick={(e) => e.stopPropagation()}
            aria-label="分身边界与偏好"
          >
            <div className="lc4-drawer-head">
              <div>
                <h3>分身边界</h3>
                <p>管理分身权限与底线规则</p>
              </div>
              <button type="button" className="lc4-drawer-close" onClick={closeAllPopovers} aria-label="关闭">×</button>
            </div>

            <button
              type="button"
              className="lc4-acc-item lc4-mobile-only"
              onClick={() => {
                setMobileMenuOpen(false);
                setEditProfileOpen(true);
              }}
            >
              <span>个人资料与手机号</span>
              <span className="lc4-acc-val">{userProfile?.phoneVerified ? '修改' : '绑定'}</span>
            </button>

            <div className="lc4-lock-group">
              <div className="lc4-lock-title is-auto">能直接代聊的</div>
              <ul>{(memory?.boundaries.auto || []).map((r) => <li key={r}>{r}</li>)}</ul>
            </div>

            <div className="lc4-lock-group">
              <div className="lc4-lock-title is-ask">必须先问我的</div>
              <ul>{(memory?.boundaries.ask || []).map((r) => <li key={r}>{r}</li>)}</ul>
            </div>

            <div className="lc4-lock-group">
              <div className="lc4-lock-title is-never">绝不碰的底线</div>
              <ul>{(memory?.boundaries.never || []).map((r) => <li key={r}>{r}</li>)}</ul>
              <div className="lc4-add-never-row">
                <input
                  type="text"
                  value={newNeverRule}
                  onChange={(e) => setNewNeverRule(e.target.value)}
                  placeholder="新增一条绝不碰的底线…"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddNeverRule();
                  }}
                />
                <button type="button" onClick={handleAddNeverRule}>添加</button>
              </div>
            </div>

            <div className="lc4-pop-divider" />

            <div className="lc4-drawer-section">
              <div className="lc4-drawer-sec-title">已建立信任的熟人名单</div>
              {(memory?.reusableContacts?.length || 0) === 0 ? (
                <p className="lc4-drawer-empty">双方完成约定或同时选「有那一刻」后，会自动留在这里，下次不用重新破冰。</p>
              ) : (
                <ul className="lc4-contact-list">
                  {memory!.reusableContacts.map((c) => (
                    <li key={c.id}>
                      <strong>{c.name}</strong>
                      <span>{c.org} · {c.title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="lc4-pop-divider" />

            <div className="lc4-drawer-foot-controls">
              <button type="button" className={`lc4-dnd-btn ${memory?.optOutGlobal ? 'is-on' : ''}`} onClick={handleToggleDnd}>
                {memory?.optOutGlobal ? '已开启安静勿扰（点击恢复）' : '一键安静勿扰'}
              </button>
              <button type="button" className="lc4-acc-item lc4-mobile-only" onClick={toggleTheme}>
                <span>外观</span>
                <span className="lc4-acc-val">{theme === 'light' ? '瓷白' : '炭黑'}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Stage Container */}
      <main
        className={`lc4-main ${stage === 'idle' ? 'is-hero' : ''} ${stage === 'decision_ready' || stage === 'waiting_peer' ? 'is-compact-viewport' : ''} ${isSanctuary ? 'is-sanctuary' : ''}`}
        onClick={() => {
          if (channelsOpen || accountOpen) closeAllPopovers();
        }}
      >
        {/* SCENE 1: Flagship Zero-Scroll Hero */}
        {stage === 'idle' && (
          <HeroScene
            twinName={twinName}
            onTwinNameChange={handleTwinNameChange}
            contextNote={contextNote}
            onContextNoteChange={setContextNote}
            blanks={heroBlanks}
            onBlanksChange={setHeroBlanks}
            inputValue={inputValue}
            onInputChange={setInputValue}
            onSubmit={handleHeroSubmit}
            isListening={isListening}
            onToggleVoice={handleToggleVoice}
            textareaRef={heroTextareaRef}
            exiting={heroExiting}
            busy={busyAction}
          />
        )}

        {/* SCENE 1B: 4-Row Hairline Intent Card */}
        {stage === 'intent_review' && livingIntent && (
          <IntentReviewCard
            livingIntent={livingIntent}
            fields={intentFields}
            activeRefinements={activeRefinements}
            onFieldChange={(key, val) => setIntentFields((prev) => ({ ...prev, [key]: val }))}
            onToggleRefinement={handleToggleRefinement}
            onStartFunnel={handleStartFunnel}
            onBackToHero={handleResetHome}
            flashingRow={flashingRow}
          />
        )}

        {/* Collapsed 44px Intent Summary Bar (when inside Funnel / Salon / Decision / Waiting) */}
        {(stage === 'funnel_converging' || stage === 'salon_playing' || stage === 'decision_ready' || stage === 'waiting_peer') &&
          livingIntent && (
            <div className="lc4-stage-stack">
              {intentOverlayOpen ? (
                <IntentReviewCard
                  livingIntent={livingIntent}
                  fields={intentFields}
                  activeRefinements={activeRefinements}
                  onFieldChange={(key, val) => setIntentFields((prev) => ({ ...prev, [key]: val }))}
                  onToggleRefinement={handleToggleRefinement}
                  onStartFunnel={handleStartFunnel}
                  onBackToHero={handleResetHome}
                  flashingRow={flashingRow}
                />
              ) : (
                <UnifiedContextCard
                  intentText={intentFields.who || compactIntentSummary}
                  onEditIntent={() => setIntentOverlayOpen(true)}
                  stats={moment?.funnelStats}
                  samples={moment?.eliminatedSamples}
                  showPipelineRow={
                    Boolean(moment) &&
                    (stage === 'salon_playing' || stage === 'decision_ready' || stage === 'waiting_peer') &&
                    !funnelReplayExpanded
                  }
                  loungeDone={loungeDone}
                  loungeCollapsed={loungeCollapsed}
                  onToggleLounge={() => setLoungeCollapsed((v) => !v)}
                  onReplayFunnel={() => {
                    setFunnelPlayKey((k) => k + 1);
                    setFunnelReplayExpanded(true);
                  }}
                  onReplayLounge={() => {
                    setSalonJumpRound(null);
                    setLoungeDone(false);
                    setLoungeCollapsed(false);
                    setSalonPlayKey((k) => k + 1);
                  }}
                />
              )}

              {/* SCENE 2: Parallel World Convergence Theater (128 → 1) */}
              {stage === 'funnel_converging' && moment && (
                <ParallelFunnelStage
                  stats={moment.funnelStats}
                  samples={moment.eliminatedSamples}
                  keptRoleLabel={moment.anonymousRoleLabel || `${moment.peer.title} · 匿名`}
                  playKey={funnelPlayKey}
                  onComplete={handleFunnelComplete}
                  onRelaxCondition={(label) => {
                    setIntentFields((prev) => ({ ...prev, who: `${prev.who}（${label}）` }));
                    setFunnelPlayKey((k) => k + 1);
                  }}
                />
              )}

              {/* Inline Replay when triggered from UnifiedContextCard */}
              {(stage === 'salon_playing' || stage === 'decision_ready' || stage === 'waiting_peer') &&
                moment &&
                funnelReplayExpanded && (
                  <ParallelFunnelStage
                    stats={moment.funnelStats}
                    samples={moment.eliminatedSamples}
                    keptRoleLabel={moment.anonymousRoleLabel || `${moment.peer.title} · 匿名`}
                    playKey={funnelPlayKey}
                    replayMode
                    onComplete={() => setFunnelReplayExpanded(false)}
                  />
                )}

              {/* SCENE 3: Dual-Twin 4-Round Virtual Salon Theater */}
              {(stage === 'salon_playing' || stage === 'decision_ready' || stage === 'waiting_peer') && moment && (
                <TwinLoungeTheater
                  twinName={twinName}
                  moment={moment}
                  playKey={salonPlayKey}
                  jumpToRound={salonJumpRound}
                  collapsed={loungeCollapsed}
                  hideCollapsedBar
                  onToggleCollapse={() => setLoungeCollapsed((v) => !v)}
                  onFinished={handleSalonFinished}
                  onScrollToDecision={() =>
                    decisionCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                />
              )}

              {/* Compact 4-Dimension Decision Card + Live Automated Outreach */}
              {(stage === 'decision_ready' || stage === 'waiting_peer') && moment && (
                <DecisionMomentCard
                  moment={moment}
                  reception={reception}
                  waitingMode={stage === 'waiting_peer'}
                  outreachPhase={outreachPhase}
                  maskedPhone={userProfile?.maskedPhone}
                  selectedSlotId={selectedSlotId}
                  onSelectSlot={setSelectedSlotId}
                  onWantMeet={handleWantMeet}
                  onPassAndNext={handlePassAndNext}
                  onEditIntent={() => setIntentOverlayOpen(true)}
                  onReplayLounge={() => {
                    setSalonJumpRound(null);
                    setLoungeDone(false);
                    setLoungeCollapsed(false);
                    setSalonPlayKey((k) => k + 1);
                  }}
                  busy={busyAction}
                  cardRef={decisionCardRef}
                />
              )}
            </div>
          )}

        {/* SCENE 4: Mutual Sanctuary (Physical Narrowing 740 → 640px) */}
        {stage === 'mutual_room' && moment && ccIntro && (
          <MutualSanctuaryStage
            meName={senderDisplayName === '匿名发起' ? '我' : senderDisplayName}
            meRole="发起方决策人"
            moment={moment}
            ccIntro={ccIntro}
            privateNudges={privateNudges}
            onAddPrivateNudge={(ifTrigger, thenAction) =>
              setPrivateNudges((prev) =>
                prev.length >= 3
                  ? prev
                  : [...prev, { id: `u_${Date.now()}`, ifTrigger, thenAction, source: 'user' }],
              )
            }
            promiseVisible={promiseVisible}
            promiseText={promiseText}
            onPromiseTextChange={setPromiseText}
            promiseDueIso={promiseDueIso}
            onPromiseDueChange={setPromiseDueIso}
            myPromiseConfirmed={myPromiseConfirmed}
            peerPromiseConfirmed={peerPromiseConfirmed}
            onConfirmPromise={handleConfirmPromise}
            onSkipPromise={() => {
              setPromiseVisible(false);
              showToast('已先收起，随时可在右下角重开');
            }}
            resonanceVisible={resonanceVisible}
            myResonance={myResonance}
            peerResonance={peerResonance}
            onChooseResonance={(choice) => {
              setMyResonance(choice);
              if (choice === 'felt_it' && peerResonance === 'felt_it') {
                showToast('两个人都感觉到了那一刻');
              }
            }}
            onBackHome={handleResetHome}
          />
        )}
      </main>

      {/* Dual-State Contextual Bottom Dock — ONLY shown after Hero submit (NEVER on idle!) */}
      {stage !== 'idle' && (
        <div className="lc4-dock-bar-wrap">
          <form
            className="lc4-dock-bar"
            onSubmit={(e) => {
              e.preventDefault();
              handleDockSubmit();
            }}
          >
            <input
              type="text"
              value={dockInputValue}
              onChange={(e) => setDockInputValue(e.target.value)}
              placeholder={dockPlaceholder}
            />
            <button
              type="submit"
              className={`lc4-dock-send ${dockInputValue.trim() ? 'is-ready' : ''}`}
              disabled={!dockInputValue.trim()}
              aria-label="发送微调"
            >
              ↑
            </button>
          </form>
        </div>
      )}

      {/* Bottom-right Frosted Glass "体验导演" Pill (Collapsed by default, ⌘+Shift+D) */}
      <div className="lc4-director-anchor">
        {directorOpen && (
          <div className="lc4-director-panel" role="menu" aria-label="体验导演控制器">
            <div className="lc4-director-note">仅供演示预览 · 正式产品无此栏</div>

            <div className="lc4-director-group">
              <div className="lc4-director-group-label">快速跳转画面</div>
              <button
                type="button"
                onClick={async () => {
                  setDirectorOpen(false);
                  await ensureMission();
                  setFunnelPlayKey((k) => k + 1);
                  setStage('funnel_converging');
                }}
              >
                重播平行世界收束
              </button>
              <button type="button" onClick={() => directorJumpSalon(null)}>
                会客厅 · 4 轮从头播
              </button>
              <button type="button" onClick={() => directorJumpSalon(3)}>
                第 3 轮 · 底线护盾拦截
              </button>
              <button type="button" onClick={() => directorJumpSalon(4)}>
                决策卡 · 愿不愿意见他
              </button>
              <button type="button" onClick={directorJumpWaiting}>
                等待对方点头态
              </button>
              <button type="button" onClick={directorPreviewGuest}>
                体验对方收到的邀请页
              </button>
              <button type="button" onClick={triggerTestIncomingCall}>
                模拟微信式语音来电通知
              </button>
              <button type="button" onClick={() => { setDirectorOpen(false); enterMutualRoom(); }}>
                模拟对方点头 · 进入两人小时空
              </button>
              <button type="button" onClick={directorShowPromise}>
                展开末 10 分钟承诺卡
              </button>
              <button type="button" onClick={directorShowResonance}>
                体验双人共鸣
              </button>
            </div>

            <div className="lc4-pop-divider" />

            <div className="lc4-director-group">
              <div className="lc4-director-group-label">触发对方回应</div>
              <button
                type="button"
                onClick={async () => {
                  setDirectorOpen(false);
                  await directorShowPromise();
                  setMyPromiseConfirmed(true);
                  setPeerPromiseConfirmed(true);
                  showToast('对方已同步记下这条约定');
                }}
              >
                模拟双方记下约定
              </button>
              <button
                type="button"
                onClick={async () => {
                  setDirectorOpen(false);
                  await directorShowResonance();
                  setMyResonance('felt_it');
                  setPeerResonance('felt_it');
                }}
              >
                模拟双选「有那一刻」
              </button>
              <button
                type="button"
                className="is-muted"
                onClick={() => {
                  setDirectorOpen(false);
                  handleResetHome();
                }}
              >
                重置回首屏
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          className={`lc4-director-pill ${directorOpen ? 'is-open' : ''}`}
          onClick={() => setDirectorOpen((v) => !v)}
          title="快捷键 ⌘+Shift+D"
        >
          <IconSliders />
          <span>体验导演</span>
        </button>
      </div>

      {/* Edit Profile & Phone Modal (from Avatar menu / Message Drawer) */}
      {editProfileOpen && (
        <div className="lc4-reg-modal-backdrop" onClick={() => setEditProfileOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="lc4-reg-modal-inner">
            <RegistrationGate
              initialProfile={userProfile}
              editMode
              onComplete={handleRegistrationComplete}
              onSkip={() => setEditProfileOpen(false)}
              onCancelEdit={() => setEditProfileOpen(false)}
            />
          </div>
        </div>
      )}

      {/* WeChat-Style Incoming Voice Call Overlay (Upgrade 6) */}
      {incomingCallOpen && pendingCallPayload && (
        <IncomingCallOverlay
          twinName={twinName}
          peerName={pendingCallPayload.peerName}
          peerTitle={pendingCallPayload.peerTitle}
          peerOrg={pendingCallPayload.peerOrg}
          slotLabel={pendingCallPayload.slotLabel}
          onAccept={handleAcceptIncomingCall}
          onDecline={handleDeclineIncomingCall}
        />
      )}

      {/* Subtle Toast (safe bottom anchor, never covers hero eyebrow!) */}
      {toast && (
        <div className={`lc4-toast ${stage !== 'idle' ? 'is-above-dock' : ''}`} role="status">
          {toast}
        </div>
      )}
    </div>
  );
};

export default SingleCanvasApp;
