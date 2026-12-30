import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePrivyBridge } from '../tv/PrivyStudioBridge';
import {
  buildMutualCcIntro,
  confirmCanvasCommitment,
  createCanvasReception,
  decideCanvasMoment,
  delegateCanvasMission,
  downloadMeetingIcs,
  fetchCanvasMemory,
  formatReadableDateTime,
  getMcpConfigSnippet,
  refineCanvasMission,
  STARTER_SCENARIOS,
  updateCanvasMemory,
  type LivingIntentSignal,
  type MomentCardData,
  type MutualCcIntro,
  type ProposedSlot,
  type ReceptionData,
  type TwinMemorySnapshot,
} from './canvasApi';
import { GuestCanvas } from './GuestCanvas';
import './canvas.css';

type CanvasStage =
  | 'idle'
  | 'lounge_streaming'
  | 'moment_ready'
  | 'waiting_peer'
  | 'mutual_locked'
  | 'handshake'
  | 'calibrated';

interface GuestUrlParams {
  receptionId: string;
  guestToken: string;
}

const FIVE_STEPS = [
  { num: 1, label: '1. 需求与意图卡' },
  { num: 2, label: '2. 双分身4轮深聊' },
  { num: 3, label: '3. 简报拍板' },
  { num: 4, label: '4. 对方免登点头' },
  { num: 5, label: '5. 双人CC与握手单' },
] as const;

const IDLE_FLOW_GUIDES = [
  {
    num: '01',
    title: '推出活意图卡',
    desc: '自动拆解找谁、排除谁与不可触碰红线',
  },
  {
    num: '02',
    title: '双分身 4 轮深聊',
    desc: '虚拟会客厅替你对齐痛点、节奏与卡点',
  },
  {
    num: '03',
    title: '3 秒简报拍板',
    desc: '一次只看 1 位决策人，选「要 / 不要 / 换方向」',
  },
  {
    num: '04',
    title: '双盲点头建联',
    desc: '对方免登录点头后，中立发双人 CC 与握手单',
  },
] as const;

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

export const SingleCanvasApp: React.FC = () => {
  const privy = usePrivyBridge();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    return window.localStorage.getItem('lokachat_canvas4_theme') === 'dark' ? 'dark' : 'light';
  });

  // Direct B-side guest link (?guest=...&t=...) or in-place preview
  const [directGuestParams] = useState<GuestUrlParams | null>(() => readGuestParamsFromLocation());
  const [previewGuestMode, setPreviewGuestMode] = useState(false);

  // Core Single-Canvas State
  const [stage, setStage] = useState<CanvasStage>('idle');
  const [inputValue, setInputValue] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [baseIntent, setBaseIntent] = useState('');
  const [missionId, setMissionId] = useState('');
  const [missionVersion, setMissionVersion] = useState(1);
  const [candidateIndex, setCandidateIndex] = useState(0);

  // 1. Living Intent Card state
  const [livingIntent, setLivingIntent] = useState<LivingIntentSignal | null>(null);
  const [intentExpanded, setIntentExpanded] = useState(true);

  // 2. Virtual Twin Lounge (4-round live streaming + replay inside Moment Card)
  const [visibleRounds, setVisibleRounds] = useState(0);
  const [loungeExpandedInCard, setLoungeExpandedInCard] = useState(false);

  // 3. The Moment Card & Decision state
  const [moment, setMoment] = useState<MomentCardData | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    setAvatarBroken(false);
  }, [moment?.momentId]);

  // 4. Post-Decision In-Place Evolution (Waiting -> Mutual CC -> Handshake -> 24h Calibrated)
  const [reception, setReception] = useState<ReceptionData | null>(null);
  const [ccIntro, setCcIntro] = useState<MutualCcIntro | null>(null);
  const [promiseText, setPromiseText] = useState('');
  const [promiseDueIso, setPromiseDueIso] = useState('');
  const [editingPromise, setEditingPromise] = useState(false);
  const [commitmentVersion, setCommitmentVersion] = useState(1);
  const [commitmentLocked, setCommitmentLocked] = useState(false);
  const [fulfillmentOutcome, setFulfillmentOutcome] = useState<'fulfilled' | 'missed' | null>(null);

  // 5. Utility Drawer (···) & Quick MCP Modal
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mcpModalOpen, setMcpModalOpen] = useState(false);
  const [memory, setMemory] = useState<TwinMemorySnapshot | null>(null);
  const [newNeverRule, setNewNeverRule] = useState('');
  const [toast, setToast] = useState('');

  const inputRef = useRef<HTMLInputElement | null>(null);
  const streamTimersRef = useRef<number[]>([]);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('lokachat_canvas4_theme', next);
      }
      return next;
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2600);
  }, []);

  const clearStreamTimers = useCallback(() => {
    streamTimersRef.current.forEach((id) => window.clearTimeout(id));
    streamTimersRef.current = [];
  }, []);

  useEffect(() => {
    void fetchCanvasMemory().then(setMemory);
    return () => {
      clearStreamTimers();
    };
  }, [clearStreamTimers]);

  // Smooth 4-round streaming (~1.1s per round). Stops gracefully at round 4 with a clear CTA
  // instead of abruptly hiding the lounge before the user finishes reading!
  const startLoungePlayback = useCallback(
    (targetMoment: MomentCardData) => {
      clearStreamTimers();
      setStage('lounge_streaming');
      setIntentExpanded(true);
      setLoungeExpandedInCard(false);
      setVisibleRounds(1);
      if (targetMoment.proposedSlots[0]) {
        setSelectedSlotId(targetMoment.proposedSlots[0].id);
      }

      const t2 = window.setTimeout(() => setVisibleRounds(2), 1100);
      const t3 = window.setTimeout(() => setVisibleRounds(3), 2200);
      const t4 = window.setTimeout(() => setVisibleRounds(4), 3300);
      streamTimersRef.current = [t2, t3, t4];
    },
    [clearStreamTimers],
  );

  const enterMomentCard = useCallback(() => {
    clearStreamTimers();
    setVisibleRounds(4);
    setStage('moment_ready');
    setIntentExpanded(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [clearStreamTimers]);

  const handleStartMission = useCallback(
    async (rawText: string) => {
      const clean = rawText.trim();
      if (!clean || busyAction) return;
      setBusyAction(true);
      setInputValue('');
      setReception(null);
      setCcIntro(null);
      setCommitmentLocked(false);
      setFulfillmentOutcome(null);

      try {
        if (missionId && stage !== 'idle' && stage !== 'calibrated') {
          const nextIdx = candidateIndex + 1;
          setCandidateIndex(nextIdx);
          const refined = await refineCanvasMission(
            missionId,
            clean,
            missionVersion,
            nextIdx,
            baseIntent || clean,
          );
          setMissionVersion(refined.version);
          setLivingIntent(refined.livingIntent);
          setMoment(refined.moment);
          startLoungePlayback(refined.moment);
          showToast('活意图卡已更新，双分身正在按新方向重聊 4 轮');
          return;
        }

        setBaseIntent(clean);
        setCandidateIndex(0);
        const result = await delegateCanvasMission(clean);
        setMissionId(result.missionId);
        setMissionVersion(result.version);
        setLivingIntent(result.livingIntent);
        setMoment(result.moment);
        startLoungePlayback(result.moment);
      } finally {
        setBusyAction(false);
      }
    },
    [baseIntent, busyAction, candidateIndex, missionId, missionVersion, showToast, stage, startLoungePlayback],
  );

  const handleQuickRefine = useCallback(
    async (phrase: string) => {
      if (!missionId || busyAction) return;
      setBusyAction(true);
      try {
        const nextIdx = candidateIndex + 1;
        setCandidateIndex(nextIdx);
        const refined = await refineCanvasMission(missionId, phrase, missionVersion, nextIdx, baseIntent);
        setMissionVersion(refined.version);
        setLivingIntent(refined.livingIntent);
        setMoment(refined.moment);
        startLoungePlayback(refined.moment);
        showToast(`已按「${phrase}」微调方向，双分身重聊 4 轮`);
      } finally {
        setBusyAction(false);
      }
    },
    [baseIntent, busyAction, candidateIndex, missionId, missionVersion, showToast, startLoungePlayback],
  );

  const handleConfirmWant = useCallback(async () => {
    if (!moment || busyAction) return;
    const slot: ProposedSlot =
      moment.proposedSlots.find((s) => s.id === selectedSlotId) || moment.proposedSlots[0];
    setBusyAction(true);
    try {
      const decided = await decideCanvasMoment({
        moment,
        decision: 'want',
        selectedSlot: slot,
      });
      const updatedMoment: MomentCardData = {
        ...moment,
        version: decided.version,
        state: decided.state,
        selectedSlot: slot,
      };
      setMoment(updatedMoment);

      const senderName =
        privy.privyHydratedProfile?.username ||
        (privy.privyUserEmail ? privy.privyUserEmail.split('@')[0] : '') ||
        '陈序';
      const senderOrg = privy.privyHydratedProfile?.twinName
        ? `${privy.privyHydratedProfile.twinName} · 发起方`
        : '发起方决策人';

      const rcp = await createCanvasReception({
        moment: updatedMoment,
        selectedSlot: slot,
        senderName,
        senderOrg,
        intentSummary: livingIntent?.who || baseIntent,
        deliveryMode: 'human_forward',
      });
      setReception(rcp);
      setStage('waiting_peer');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast(`已锁定 ${slot.label}，破冰草稿与免登轻页已备好`);
    } finally {
      setBusyAction(false);
    }
  }, [baseIntent, busyAction, livingIntent?.who, moment, privy, selectedSlotId, showToast]);

  const handlePass = useCallback(async () => {
    if (!moment || !missionId || busyAction) return;
    setBusyAction(true);
    try {
      await decideCanvasMoment({ moment, decision: 'pass' });
      showToast('已记下偏好，为你切换下一位决策人');
      const nextIdx = candidateIndex + 1;
      setCandidateIndex(nextIdx);
      const nextRes = await refineCanvasMission(
        missionId,
        '换一位风格更互补的决策人',
        missionVersion,
        nextIdx,
        baseIntent,
      );
      setMissionVersion(nextRes.version);
      setLivingIntent(nextRes.livingIntent);
      setMoment(nextRes.moment);
      startLoungePlayback(nextRes.moment);
    } finally {
      setBusyAction(false);
    }
  }, [baseIntent, busyAction, candidateIndex, missionId, missionVersion, moment, showToast, startLoungePlayback]);

  const handlePivotFocus = useCallback(() => {
    setIntentExpanded(true);
    inputRef.current?.focus();
    showToast('点击活意图卡微调标签，或在底部直接说一句新方向');
  }, [showToast]);

  const handleEnterMutualLocked = useCallback((intro: MutualCcIntro) => {
    setCcIntro(intro);
    setPromiseText(intro.defaultPromiseText);
    setPromiseDueIso(intro.defaultPromiseDue);
    setCommitmentVersion(1);
    setCommitmentLocked(false);
    setFulfillmentOutcome(null);
    setPreviewGuestMode(false);
    setStage('mutual_locked');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSimulatePeerAccept = useCallback(() => {
    if (!moment) return;
    const slot = moment.selectedSlot || moment.proposedSlots[0];
    const senderName =
      privy.privyHydratedProfile?.username ||
      (privy.privyUserEmail ? privy.privyUserEmail.split('@')[0] : '') ||
      '陈序';
    const intro = buildMutualCcIntro({
      senderName,
      senderOrg: '发起方团队',
      peerName: moment.peer.name,
      peerTitle: moment.peer.title,
      peerOrg: moment.peer.org,
      slot,
      blockers: moment.preMeetingBlockers,
      categoryLabel: moment.categoryLabel,
      commitmentId: moment.commitmentId,
      defaultPromiseText: moment.defaultPromiseText,
      defaultPromiseDue: moment.defaultPromiseDue,
    });
    handleEnterMutualLocked(intro);
    showToast('对方已点头，双方正式引荐已就绪');
  }, [handleEnterMutualLocked, moment, privy, showToast]);

  const handleLockPromise = useCallback(async () => {
    if (!ccIntro || !promiseText.trim() || busyAction) return;
    setBusyAction(true);
    try {
      const res = await confirmCanvasCommitment({
        commitmentId: ccIntro.commitmentId,
        stage: 'lock_promise',
        promiseText: promiseText.trim(),
        dueAt: promiseDueIso || ccIntro.defaultPromiseDue,
        expectedVersion: commitmentVersion,
      });
      setCommitmentVersion(res.version);
      setCommitmentLocked(true);
      setEditingPromise(false);
      showToast('已锁成带日期的承诺，24 小时后轻确认履约');
    } finally {
      setBusyAction(false);
    }
  }, [busyAction, ccIntro, commitmentVersion, promiseDueIso, promiseText, showToast]);

  const handleConfirm24h = useCallback(
    async (fulfilled: boolean) => {
      if (!ccIntro || busyAction) return;
      setBusyAction(true);
      try {
        const res = await confirmCanvasCommitment({
          commitmentId: ccIntro.commitmentId,
          stage: 'confirm_24h',
          promiseText: promiseText.trim(),
          dueAt: promiseDueIso || ccIntro.defaultPromiseDue,
          fulfilled,
          expectedVersion: commitmentVersion,
          peerForReuse: moment?.peer,
        });
        setCommitmentVersion(res.version);
        setFulfillmentOutcome(fulfilled ? 'fulfilled' : 'missed');
        setStage('calibrated');
        if (res.reusableContactAdded) {
          void fetchCanvasMemory().then(setMemory);
        }
        showToast(
          fulfilled
            ? '已记录按期履约，对方已沉淀为可复用联系人'
            : '已记录延期调整，后续节奏会按此校准',
        );
      } finally {
        setBusyAction(false);
      }
    },
    [busyAction, ccIntro, commitmentVersion, moment?.peer, promiseDueIso, promiseText, showToast],
  );

  const handleResetCanvas = useCallback(() => {
    clearStreamTimers();
    setStage('idle');
    setMissionId('');
    setLivingIntent(null);
    setMoment(null);
    setReception(null);
    setCcIntro(null);
    setVisibleRounds(0);
    setCommitmentLocked(false);
    setFulfillmentOutcome(null);
    setBaseIntent('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [clearStreamTimers]);

  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(`已复制${label}`);
      } catch {
        showToast('复制失败，请手动选中复制');
      }
    },
    [showToast],
  );

  const handleToggleVoice = useCallback(() => {
    if (isListening && speechRef.current) {
      speechRef.current.stop();
      setIsListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      showToast('当前浏览器暂不支持语音输入，请直接打字');
      inputRef.current?.focus();
      return;
    }
    try {
      const rec = new Rec();
      rec.lang = 'zh-CN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          setInputValue((prev) => (prev ? `${prev} ${transcript.trim()}` : transcript.trim()));
        }
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      speechRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      showToast('未能启动麦克风，请直接打字');
    }
  }, [isListening, showToast]);

  const handleAddNeverBoundary = useCallback(async () => {
    const rule = newNeverRule.trim();
    if (!rule || !memory) return;
    const updated = await updateCanvasMemory({
      addNeverRule: rule,
      expectedVersion: memory.version,
    });
    setMemory(updated);
    setNewNeverRule('');
    showToast('已收紧一条硬边界');
  }, [memory, newNeverRule, showToast]);

  const handleToggleGlobalOptOut = useCallback(async () => {
    if (!memory) return;
    const nextOptOut = !memory.optOutGlobal;
    const updated = await updateCanvasMemory({
      optOutGlobal: nextOptOut,
      expectedVersion: memory.version,
    });
    setMemory(updated);
    showToast(nextOptOut ? '已开启全局退订，所有渠道立即静默' : '已恢复接收高信号引荐');
  }, [memory, showToast]);

  // Stepper active index mapping (1..5, or 6 when fully calibrated)
  const currentStepNum = useMemo(() => {
    switch (stage) {
      case 'idle':
        return 1;
      case 'lounge_streaming':
        return 2;
      case 'moment_ready':
        return 3;
      case 'waiting_peer':
        return 4;
      case 'mutual_locked':
      case 'handshake':
        return 5;
      case 'calibrated':
        return 6;
      default:
        return 1;
    }
  }, [stage]);

  const handleStepperClick = useCallback(
    (stepNum: number) => {
      if (stepNum === 2 && moment && (stage === 'moment_ready' || stage === 'waiting_peer')) {
        clearStreamTimers();
        setVisibleRounds(4);
        setIntentExpanded(true);
        setStage('lounge_streaming');
        return;
      }
      if (stepNum === 3 && moment && (stage === 'lounge_streaming' || stage === 'waiting_peer')) {
        enterMomentCard();
        return;
      }
      if (stepNum === 4 && reception && (stage === 'moment_ready' || stage === 'mutual_locked')) {
        setStage('waiting_peer');
      }
    },
    [clearStreamTimers, enterMomentCard, moment, reception, stage],
  );

  const topStatusText = useMemo(() => {
    switch (stage) {
      case 'idle':
        return '私人经纪人就绪';
      case 'lounge_streaming':
        return visibleRounds < 4
          ? `双分身正在深聊第 ${Math.max(1, visibleRounds)}/4 轮`
          : '4 轮深聊完毕 · 待你查看简报';
      case 'moment_ready':
        return '已核验 1 位决策人 · 待你拍板';
      case 'waiting_peer':
        return '已锁时段 · 等待对方免登点头';
      case 'mutual_locked':
        return '双方已确认 · 双人 CC 已就绪';
      case 'handshake':
        return commitmentLocked ? '带日期承诺已锁定' : '末 10 分钟 · 带日期握手单';
      case 'calibrated':
        return '本次闭环已完成';
      default:
        return '私人经纪人就绪';
    }
  }, [commitmentLocked, stage, visibleRounds]);

  const isStatusPulsing = (stage === 'lounge_streaming' && visibleRounds < 4) || busyAction;
  const isStatusEmerald =
    stage === 'moment_ready' ||
    stage === 'waiting_peer' ||
    stage === 'mutual_locked' ||
    stage === 'calibrated' ||
    (stage === 'lounge_streaming' && visibleRounds >= 4);

  const selectedSlot =
    moment?.proposedSlots.find((s) => s.id === selectedSlotId) || moment?.proposedSlots[0];

  // Route 1: Direct B-side Guest Link (?guest=...&t=...)
  if (directGuestParams) {
    return (
      <GuestCanvas
        receptionId={directGuestParams.receptionId}
        guestToken={directGuestParams.guestToken}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  // Route 2: In-place Preview of B-side Guest View from Step 4 Waiting Card
  if (previewGuestMode && reception) {
    return (
      <GuestCanvas
        receptionId={reception.receptionId}
        guestToken={reception.guestToken}
        theme={theme}
        onToggleTheme={toggleTheme}
        embeddedPreview
        onExitPreview={() => setPreviewGuestMode(false)}
        onMutualLocked={(intro) => handleEnterMutualLocked(intro)}
        onDeclined={() => {
          setPreviewGuestMode(false);
          showToast('对方已婉拒本次邀约，可直接换下一位');
        }}
      />
    );
  }

  const inputPlaceholder =
    stage === 'idle'
      ? '例：找投过北美具身智能硬件、能领投 $3M–$5M A 轮的基金合伙人，排除 FA…'
      : '说一句新方向即时改活意图，例如“只看愿意联合领投的”或“优先湾区”…';

  const inputHint =
    stage === 'idle'
      ? '直接输入你要找的人、阶段/预算，以及绝对不想见的类型'
      : '随时在此补充条件或排除项，活意图卡会立即更新并重派双分身深聊';

  return (
    <div className="lc4-root" data-theme={theme}>
      {/* Sticky Porcelain Glass Topbar + Global 5-Step Progress Stepper */}
      <div className="lc4-header-wrap">
        <div className="lc4-header-inner">
          <header className="lc4-topbar">
            <div className="lc4-brand-cluster">
              <span className="lc4-brand-mark" aria-hidden="true">
                L
              </span>
              <div className="lc4-brand-meta">
                <span className="lc4-brand-name">LokaChat</span>
                <span className="lc4-status-divider" aria-hidden="true">
                  /
                </span>
                <span className="lc4-status-pill">
                  <span
                    className={`lc4-breath-dot ${isStatusPulsing ? 'is-pulsing' : ''} ${isStatusEmerald ? 'is-emerald' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="lc4-status-text lc4-tabular">{topStatusText}</span>
                </span>
              </div>
            </div>

            <div className="lc4-topbar-actions">
              {stage !== 'idle' && (
                <button type="button" className="lc4-nav-btn" onClick={handleResetCanvas}>
                  + 新委托
                </button>
              )}
              <button
                type="button"
                className="lc4-nav-btn"
                onClick={() => setMcpModalOpen(true)}
                title="查看 Claude Desktop / Cursor / Telegram MCP 接入代码"
              >
                MCP 接入
              </button>
              <button
                type="button"
                className="lc4-nav-btn is-ghost"
                onClick={toggleTheme}
                aria-label="切换日间或夜间模式"
                title={theme === 'light' ? '切换至夜间模式' : '切换至瓷白日间模式'}
              >
                {theme === 'light' ? '夜间' : '日间'}
              </button>
              <button
                type="button"
                className="lc4-nav-btn"
                onClick={() => setDrawerOpen(true)}
                aria-label="边界与设置"
              >
                边界与设置 ···
              </button>
            </div>
          </header>

          {/* Persistent 5-Step Closed-Loop Stepper */}
          <nav className="lc4-stepper-bar" aria-label="寻人建联 5 步闭环进度">
            <div className="lc4-stepper-track">
              {FIVE_STEPS.map((step, idx) => {
                const isDone = currentStepNum > step.num;
                const isActive = currentStepNum === step.num;
                const isClickable =
                  (step.num === 2 && Boolean(moment) && (stage === 'moment_ready' || stage === 'waiting_peer')) ||
                  (step.num === 3 && Boolean(moment) && (stage === 'lounge_streaming' || stage === 'waiting_peer')) ||
                  (step.num === 4 && Boolean(reception) && (stage === 'moment_ready' || stage === 'mutual_locked'));

                return (
                  <React.Fragment key={step.num}>
                    <button
                      type="button"
                      disabled={!isClickable}
                      onClick={() => isClickable && handleStepperClick(step.num)}
                      className={`lc4-step-item ${isDone ? 'is-done' : ''} ${isActive ? 'is-active' : ''} ${isClickable ? 'is-clickable' : ''}`}
                    >
                      {isDone && (
                        <span className="lc4-step-check" aria-hidden="true">
                          ✓
                        </span>
                      )}
                      <span>{step.label}</span>
                    </button>
                    {idx < FIVE_STEPS.length - 1 && (
                      <span className="lc4-step-arrow" aria-hidden="true">
                        →
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </nav>
        </div>
      </div>

      {/* Main Single-Column Porcelain Stage (max-width: 760px) */}
      <main className="lc4-shell">
        {/* =================================================================
         * STEP 1: IDLE — Clear 30-Second Value Proposition & 4-Step Flow
         * ================================================================= */}
        {stage === 'idle' && (
          <section className="lc4-hero lc4-enter" aria-label="发起寻人委托">
            <div className="lc4-hero-head">
              <span className="lc4-eyebrow-pill">
                <span className="lc4-breath-dot is-emerald" aria-hidden="true" />
                LokaChat · 私人商业经纪人（免填表 · 严控双盲）
              </span>
              <h1 className="lc4-hero-title">说一句你想见谁，双分身先替你聊透 4 轮</h1>
              <p className="lc4-hero-sub">
                免填表、不刷列表。AI 自动提炼活意图卡并派分身先谈 4 轮排雷，只交给你 1
                位值得见的决策人；只有双方都点头，才互换联系方式。
              </p>
            </div>

            {/* Horizontal 4-Step Guide Strip */}
            <div className="lc4-flow-grid" aria-label="四步工作流程">
              {IDLE_FLOW_GUIDES.map((g) => (
                <div key={g.num} className="lc4-flow-card">
                  <span className="lc4-flow-num lc4-tabular">{g.num}</span>
                  <span className="lc4-flow-title">{g.title}</span>
                  <span className="lc4-flow-desc">{g.desc}</span>
                </div>
              ))}
            </div>

            {/* 3 Curated Commercial Starter Cards */}
            <div>
              <div className="lc4-section-kicker">
                <span className="lc4-section-kicker-title">点选一个真实商业场景，30 秒体验完整闭环</span>
                <span className="lc4-section-kicker-hint">也可直接在下方输入你的真实需求</span>
              </div>
              <div className="lc4-starter-list">
                {STARTER_SCENARIOS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="lc4-starter-card"
                    disabled={busyAction}
                    onClick={() => void handleStartMission(item.prompt)}
                  >
                    <div className="lc4-starter-body">
                      <div className="lc4-starter-top">
                        <span className="lc4-tag-pill is-cobalt">{item.tag}</span>
                        <span className="lc4-starter-title">{item.label}</span>
                      </div>
                      <span className="lc4-starter-prompt lc4-tabular">{item.prompt}</span>
                    </div>
                    <span className="lc4-starter-cta">立即体验 →</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* =================================================================
         * LIVING INTENT CARD — Rich 3-Box Expanded Card or Crisp Collapsed Bar
         * ================================================================= */}
        {livingIntent && stage !== 'idle' && stage !== 'calibrated' && (
          intentExpanded || stage === 'lounge_streaming' ? (
            <section className="lc4-card lc4-enter" aria-label="活意图卡">
              <div className="lc4-card-header">
                <div className="lc4-card-header-left">
                  <h2 className="lc4-card-title" style={{ fontSize: 16 }}>
                    活意图卡 · 本轮寻人规则已锁定
                  </h2>
                  <span className="lc4-tag-pill is-emerald">✓ 红线护栏已生效</span>
                </div>
                {stage !== 'lounge_streaming' && (
                  <button
                    type="button"
                    className="lc4-link-action"
                    onClick={() => setIntentExpanded(false)}
                  >
                    收起意图卡
                  </button>
                )}
              </div>

              <div className="lc4-intent-grid">
                <div className="lc4-signal-box">
                  <span className="lc4-signal-label">🎯 找谁（目标画像）</span>
                  <span className="lc4-signal-value lc4-tabular">{livingIntent.who}</span>
                </div>
                <div className="lc4-signal-box is-amber">
                  <span className="lc4-signal-label">🛡️ 红线（绝不代做）</span>
                  <span className="lc4-signal-value">{livingIntent.boundary}</span>
                </div>
                <div className="lc4-signal-box is-emerald">
                  <span className="lc4-signal-label">✓ 核验范围（公开实证）</span>
                  <span className="lc4-signal-value">
                    LinkedIn / X 公开履历 · 共同路径溯源 · 近期真实动态
                  </span>
                </div>
              </div>

              {/* Quick Refinement Chips */}
              <div className="lc4-refine-bar">
                <span className="lc4-refine-label">一键微调方向：</span>
                {livingIntent.quickRefinements.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    className="lc4-refine-chip"
                    disabled={busyAction}
                    onClick={() => void handleQuickRefine(phrase)}
                  >
                    + {phrase}
                  </button>
                ))}
              </div>

              {/* Clear Next-Step Guidance Banner */}
              {stage === 'lounge_streaming' && visibleRounds < 4 ? (
                <div className="lc4-banner is-cobalt">
                  <span className="lc4-banner-icon" aria-hidden="true">
                    ●
                  </span>
                  <span>
                    <strong>当前进度：</strong>
                    你的分身已携带以上意图进入下方「虚拟会客厅」，正在与对方分身进行 4 轮业务深聊…
                  </span>
                </div>
              ) : stage === 'lounge_streaming' && visibleRounds >= 4 ? (
                <div className="lc4-banner is-emerald">
                  <span className="lc4-banner-icon" aria-hidden="true">
                    ✓
                  </span>
                  <span>
                    <strong>深聊已完成：</strong>
                    下方 4 轮实录已全部就绪并完成红线排雷，请浏览后点击底部「查看人选简报并拍板」。
                  </span>
                </div>
              ) : (
                <div className="lc4-banner is-neutral">
                  <span className="lc4-banner-icon" aria-hidden="true">
                    ℹ
                  </span>
                  <span>
                    点上方任意微调胶囊或在页面底部输入新条件，活意图卡会立即更新并重派分身重新谈 4 轮。
                  </span>
                </div>
              )}
            </section>
          ) : (
            <button
              type="button"
              className="lc4-intent-collapsed lc4-enter"
              onClick={() => setIntentExpanded(true)}
            >
              <div className="lc4-intent-collapsed-left">
                <span className="lc4-tag-pill is-emerald">✓ 边界已锁</span>
                <span className="lc4-intent-collapsed-text lc4-tabular">
                  <strong>活意图：</strong>
                  {livingIntent.who}
                </span>
              </div>
              <span className="lc4-link-action">展开微调意图</span>
            </button>
          )
        )}

        {/* =================================================================
         * STEP 2: VIRTUAL TWIN LOUNGE — 4-Round Deep Conversation Room
         * ================================================================= */}
        {stage === 'lounge_streaming' && moment && (
          <section className="lc4-card lc4-enter" aria-label="双分身虚拟会客厅">
            <div className="lc4-card-header">
              <div className="lc4-card-header-left">
                <span
                  className={`lc4-breath-dot ${visibleRounds < 4 ? 'is-pulsing' : 'is-emerald'}`}
                  aria-hidden="true"
                />
                <h2 className="lc4-card-title" style={{ fontSize: 16.5 }}>
                  双分身虚拟会客厅 · 替你先聊 4 轮
                </h2>
                <span className="lc4-tag-pill is-cobalt lc4-tabular">
                  第 {Math.min(Math.max(1, visibleRounds), 4)} / 4 轮
                </span>
              </div>

              {visibleRounds < 4 ? (
                <button
                  type="button"
                  className="lc4-btn-secondary is-sm"
                  onClick={enterMomentCard}
                >
                  跳过动画，直看结论 →
                </button>
              ) : (
                <button
                  type="button"
                  className="lc4-btn-primary is-sm"
                  onClick={enterMomentCard}
                >
                  查看人选简报并拍板 →
                </button>
              )}
            </div>

            <div className="lc4-lounge-rounds">
              {moment.loungeRounds.slice(0, visibleRounds).map((r) => (
                <div key={r.round} className="lc4-round-block lc4-enter">
                  <div className="lc4-round-header">
                    <span className="lc4-round-badge lc4-tabular">第 {r.round} 轮</span>
                    <span className="lc4-round-topic">{r.stageTitle}</span>
                  </div>

                  <div className="lc4-bubble-row">
                    <div className="lc4-bubble is-my-twin">
                      <span className="lc4-bubble-speaker">你的分身</span>
                      <span>{r.myTwinLine}</span>
                    </div>

                    <div className="lc4-bubble is-peer-twin">
                      <span className="lc4-bubble-speaker">{moment.peer.name} 的分身</span>
                      <span>{r.peerTwinLine}</span>
                      {r.boundaryIntercept && (
                        <span className="lc4-redline-alert">
                          🛡️ 红线触发 · 已按边界停住，留给真人亲谈（不代报底价/估值）
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {visibleRounds >= 4 && (
              <div className="lc4-lounge-complete-bar lc4-enter">
                <div className="lc4-lounge-complete-copy">
                  <span className="lc4-lounge-complete-title">
                    ✓ 4 轮深聊已完成，提炼出核心商业交集与会前卡点
                  </span>
                  <span className="lc4-lounge-complete-sub">
                    接下来进入步骤 3：3 秒看完 {moment.peer.name} 的决策简报并拍板「要 / 不要 / 换方向」
                  </span>
                </div>
                <button
                  type="button"
                  className="lc4-btn-primary"
                  onClick={enterMomentCard}
                >
                  查看人选简报并拍板 →
                </button>
              </div>
            )}
          </section>
        )}

        {/* =================================================================
         * STEP 3: THE MOMENT CARD — Structured High-Signal Decision Brief
         * ================================================================= */}
        {stage === 'moment_ready' && moment && (
          <article className="lc4-card lc4-enter" aria-label="唯一决策人简报卡">
            {/* 1. Identity & Verified Trust Header */}
            <div className="lc4-identity-block">
              <div className="lc4-identity-main">
                {moment.peer.avatarUrl && !avatarBroken ? (
                  <img
                    className="lc4-avatar"
                    src={moment.peer.avatarUrl}
                    alt={moment.peer.name}
                    onError={() => setAvatarBroken(true)}
                  />
                ) : (
                  <div className="lc4-avatar" aria-hidden="true">
                    {moment.peer.name.slice(0, 1)}
                  </div>
                )}
                <div>
                  <h1 className="lc4-peer-name">{moment.peer.name}</h1>
                  <div className="lc4-peer-role">
                    {moment.peer.title} · {moment.peer.org}
                    {moment.peer.city ? ` · ${moment.peer.city}` : ''}
                  </div>
                </div>
              </div>

              <span className="lc4-tag-pill is-cobalt">{moment.categoryLabel}</span>
            </div>

            <div className="lc4-verify-badges">
              <span className="lc4-tag-pill is-emerald">✓ 公开履历已核实</span>
              <span className="lc4-tag-pill is-emerald">✓ 共同路径可溯源</span>
              <span className="lc4-tag-pill is-emerald">✓ 双分身已完成 4 轮深聊</span>
            </div>

            {/* 2. Chief of Staff 1-Line Verdict */}
            <div className="lc4-verdict-box lc4-tabular">
              <strong>幕僚判断：</strong>
              {moment.openingBrief}
            </div>

            {/* 3. Structured Commercial Facts — 2-Column Desktop Grid */}
            <div className="lc4-facts-grid">
              <div className="lc4-fact-card">
                <span className="lc4-fact-card-title">引荐路径与溯源</span>
                <span className="lc4-fact-card-body">{moment.pathTrace}</span>
              </div>
              <div className="lc4-fact-card">
                <span className="lc4-fact-card-title">核心商业交集</span>
                <span className="lc4-fact-card-body lc4-tabular">{moment.commercialOverlap}</span>
              </div>
            </div>

            {/* 4. Pre-Meeting Blockers (Amber High-Visibility Box) */}
            <div className="lc4-blockers-box">
              <div className="lc4-blockers-head">
                <p className="lc4-blockers-title">
                  ⚠️ 会前必须对齐的 {moment.preMeetingBlockers.length} 个卡点
                </p>
                <span className="lc4-tag-pill is-amber">先摊在桌面上，见面直切核心</span>
              </div>
              <ul className="lc4-blockers-list">
                {moment.preMeetingBlockers.map((blocker, idx) => (
                  <li key={idx} className="lc4-blocker-item">
                    <span className="lc4-blocker-num lc4-tabular">
                      0{idx + 1}
                    </span>
                    <span>{blocker}</span>
                  </li>
                ))}
              </ul>
              <div className="lc4-blocker-tip">
                <strong>见面建议：</strong>
                初谈仅 20 分钟，建议把上述卡点对应的关键数字或时间表浓缩成 1 页速览随身携带，避免无效寒暄。
              </div>
            </div>

            {/* 5. Embedded 4-Round Virtual Lounge Summary & Full Transcript */}
            <div className="lc4-embedded-lounge">
              <div className="lc4-embedded-head">
                <span className="lc4-embedded-title">
                  <span className="lc4-breath-dot is-emerald" aria-hidden="true" />
                  虚拟会客厅 · 双分身 4 轮深聊实录
                </span>
                <div className="lc4-embedded-actions">
                  <button
                    type="button"
                    className="lc4-btn-secondary is-sm"
                    onClick={() => setLoungeExpandedInCard((v) => !v)}
                  >
                    {loungeExpandedInCard ? '收起完整对话' : '展开查看完整 4 轮对话'}
                  </button>
                  <button
                    type="button"
                    className="lc4-btn-secondary is-sm"
                    onClick={() => startLoungePlayback(moment)}
                  >
                    重播 4 轮深聊
                  </button>
                </div>
              </div>

              <div className="lc4-round-pills">
                <span className="lc4-mini-stage-pill">1 业务对齐</span>
                <span className="lc4-mini-stage-pill">2 预算节奏</span>
                <span className="lc4-mini-stage-pill is-amber">3 红线拦停</span>
                <span className="lc4-mini-stage-pill is-emerald">4 达成共识</span>
              </div>

              {loungeExpandedInCard && (
                <div className="lc4-embedded-body lc4-enter">
                  <div className="lc4-lounge-rounds">
                    {moment.loungeRounds.map((r) => (
                      <div key={r.round} className="lc4-round-block">
                        <div className="lc4-round-header">
                          <span className="lc4-round-badge lc4-tabular">第 {r.round} 轮</span>
                          <span className="lc4-round-topic">{r.stageTitle}</span>
                        </div>
                        <div className="lc4-bubble-row">
                          <div className="lc4-bubble is-my-twin">
                            <span className="lc4-bubble-speaker">你的分身</span>
                            <span>{r.myTwinLine}</span>
                          </div>
                          <div className="lc4-bubble is-peer-twin">
                            <span className="lc4-bubble-speaker">{moment.peer.name} 的分身</span>
                            <span>{r.peerTwinLine}</span>
                            {r.boundaryIntercept && (
                              <span className="lc4-redline-alert">
                                🛡️ 红线触发 · 已按边界停住，留给真人亲谈（不代报底价/估值）
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 6. Transparent Pre-Decision Guide + Inline 3 Slots + Sole 3 Sovereign Buttons */}
            <div className="lc4-decision-zone">
              <div className="lc4-banner is-neutral">
                <span className="lc4-banner-icon" aria-hidden="true">
                  →
                </span>
                <span>
                  <strong>下一步会发生什么：</strong>
                  点击「要 · 锁时段」不会直接打扰对方。系统先生成 3 句人话草稿与 72
                  小时免登简报；只有对方也点头，中立主持才会发出双人 CC 正式引荐。
                </span>
              </div>

              <div className="lc4-slot-block">
                <span className="lc4-slot-label">
                  选择 20 分钟初谈时段（默认已选第 1 个，点击可即时切换）：
                </span>
                <div className="lc4-slot-grid">
                  {moment.proposedSlots.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      className={`lc4-slot-chip lc4-tabular ${selectedSlot?.id === slot.id ? 'is-selected' : ''}`}
                      onClick={() => setSelectedSlotId(slot.id)}
                    >
                      {selectedSlot?.id === slot.id ? '✓ ' : ''}
                      {slot.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lc4-btn-row">
                <button
                  type="button"
                  className="lc4-btn-primary is-flex lc4-tabular"
                  disabled={busyAction}
                  onClick={() => void handleConfirmWant()}
                >
                  {busyAction ? '正在锁定并生成破冰草稿…' : `要 · 锁 ${selectedSlot?.label || '20 分钟'}`}
                </button>
                <button
                  type="button"
                  className="lc4-btn-secondary"
                  disabled={busyAction}
                  onClick={() => void handlePass()}
                >
                  不要（看下一位）
                </button>
                <button
                  type="button"
                  className="lc4-btn-secondary"
                  disabled={busyAction}
                  onClick={handlePivotFocus}
                >
                  换方向纠偏
                </button>
              </div>
            </div>
          </article>
        )}

        {/* =================================================================
         * STEP 4: WAITING PEER — Double-Blind Status + 2 Outreach Channels
         * ================================================================= */}
        {stage === 'waiting_peer' && moment && reception && (
          <section className="lc4-card lc4-enter" aria-label="等待对方免登点头">
            {/* Emerald Double-Blind Status Banner */}
            <div className="lc4-banner is-emerald">
              <span className="lc4-banner-icon" aria-hidden="true">
                ✓
              </span>
              <span className="lc4-tabular">
                <strong>
                  您已锁定 {moment.selectedSlot?.label || selectedSlot?.label} · 正在等待 {moment.peer.name} 确认
                </strong>
                （双盲保护：对方点头前不暴露您的私人联系方式）
              </span>
            </div>

            <div className="lc4-card-header">
              <div>
                <h1 className="lc4-card-title">已为 {moment.peer.name} 备好 2 条零打扰触达通道</h1>
                <p className="lc4-card-subtitle" style={{ marginTop: 4 }}>
                  对方点开免登链接即可核对来意、向你的分身最多问 3 轮并决定见或不见，全程无需下载或注册。
                </p>
              </div>
            </div>

            {/* Channel 1: Recommended Human Forward 3-Line Draft */}
            <div className="lc4-channel-card">
              <div className="lc4-card-header">
                <div className="lc4-card-header-left">
                  <span className="lc4-tag-pill is-emerald">推荐 · 真人手转转化率最高</span>
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--lc4-ink)' }}>
                    3 句纯人话破冰草稿（适合微信 / LinkedIn / 短信）
                  </span>
                </div>
              </div>

              <div className="lc4-draft-lines">
                {reception.draft3Lines.map((line, idx) => (
                  <div key={idx} className="lc4-draft-line-item">
                    <span className="lc4-draft-num lc4-tabular">0{idx + 1}</span>
                    <span>{line}</span>
                  </div>
                ))}
              </div>

              <div className="lc4-btn-row">
                <button
                  type="button"
                  className="lc4-btn-secondary"
                  onClick={() => void handleCopyText(reception.draft3Lines.join('\n'), ' 3 句人话草稿')}
                >
                  一键复制 3 句草稿
                </button>
                <button
                  type="button"
                  className="lc4-btn-secondary"
                  onClick={() => void handleCopyText(reception.guestUrl, '免登简报链接')}
                >
                  复制免登简报链接
                </button>
              </div>
            </div>

            {/* Channel 2: Independent Domain Email Status */}
            <div className="lc4-email-strip">
              <span className="lc4-email-strip-left">
                <span>✓</span>
                <span>独立域 Email 3 句线程锁直投已就绪（受邀方永久免费，不含推销外链）</span>
              </span>
              <span className="lc4-tabular" style={{ fontSize: 12.5, color: 'var(--lc4-ink-muted)' }}>
                {reception.emailRecipientHint}
              </span>
            </div>

            {/* Next Step Action Panel */}
            <div className="lc4-next-step-panel">
              <p className="lc4-next-step-title">下一步：体验对方收到后的免登轻页，或直接预览双方点头</p>
              <div className="lc4-btn-row">
                <button
                  type="button"
                  className="lc4-btn-primary is-flex"
                  onClick={() => setPreviewGuestMode(true)}
                >
                  体验对方视角：打开 B 端免登轻页 →
                </button>
                <button
                  type="button"
                  className="lc4-btn-secondary"
                  onClick={handleSimulatePeerAccept}
                >
                  直接预览双方点头后的双人 CC 引荐
                </button>
              </div>
            </div>
          </section>
        )}

        {/* =================================================================
         * STEP 5A: MUTUAL LOCKED — Boardy-Style Neutral Double-CC Intro
         * ================================================================= */}
        {stage === 'mutual_locked' && ccIntro && (
          <section className="lc4-card lc4-enter" aria-label="双方正式引荐">
            <div className="lc4-banner is-emerald">
              <span className="lc4-banner-icon" aria-hidden="true">
                ✓
              </span>
              <span className="lc4-tabular">
                <strong>双向已确认 · 已锁定 {ccIntro.slot.label}（20 分钟）</strong>
                ，中立主持已发出双人 CC 正式引荐
              </span>
            </div>

            <div>
              <h1 className="lc4-card-title">Boardy 式双人 CC 正式引荐信</h1>
              <p className="lc4-card-subtitle" style={{ marginTop: 6 }}>
                {ccIntro.neutralOpening}
              </p>
            </div>

            <div className="lc4-cc-envelope">
              <div className="lc4-cc-subject">{ccIntro.subject}</div>

              <div className="lc4-cc-meta-grid">
                <div className="lc4-cc-meta-item">
                  <strong>抄送双方：</strong>
                  {ccIntro.ccRecipients}
                </div>
                <div className="lc4-cc-meta-item lc4-tabular">
                  <strong>约定时间：</strong>
                  {ccIntro.slot.label}（20 分钟）
                </div>
                <div className="lc4-cc-meta-item">
                  <strong>发起方：</strong>
                  {ccIntro.senderLine}
                </div>
                <div className="lc4-cc-meta-item">
                  <strong>受邀方：</strong>
                  {ccIntro.peerLine}
                </div>
              </div>

              <div className="lc4-banner is-neutral" style={{ padding: '10px 13px' }}>
                <span className="lc4-banner-icon" aria-hidden="true">
                  📞
                </span>
                <span>
                  <strong>会面方式：</strong>
                  原生电话 / Zoom / 线下直连，会中零打扰、无录音。
                </span>
              </div>

              <div>
                <p className="lc4-field-label" style={{ marginBottom: 10 }}>
                  双方共同可见的 3 条会前对齐清单
                </p>
                <ul className="lc4-checklist">
                  {ccIntro.alignmentChecklist.map((item, idx) => (
                    <li key={idx}>
                      <span className="lc4-checklist-badge lc4-tabular">{idx + 1}</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="lc4-btn-row">
              <button
                type="button"
                className="lc4-btn-secondary"
                onClick={() => {
                  downloadMeetingIcs(ccIntro);
                  showToast('已下载原生日历 .ics 邀请');
                }}
              >
                下载原生日历 (.ics)
              </button>
              <button
                type="button"
                className="lc4-btn-primary is-flex"
                onClick={() => {
                  setStage('handshake');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                进入末 10 分钟带日期握手单 →
              </button>
            </div>
          </section>
        )}

        {/* =================================================================
         * STEP 5B: HANDSHAKE — Final 10-Min 3-Line Dated Commitment + T+24h
         * ================================================================= */}
        {stage === 'handshake' && ccIntro && (
          <section className="lc4-card lc4-enter" aria-label="末 10 分钟带日期握手单">
            <div className="lc4-card-header">
              <div className="lc4-card-header-left">
                <span className="lc4-tag-pill is-cobalt">预约结束前 10 分钟 · 仅双方可见</span>
                {commitmentLocked && <span className="lc4-tag-pill is-emerald">✓ 承诺已落库</span>}
              </div>
              <button
                type="button"
                className="lc4-link-action"
                onClick={() => setStage('mutual_locked')}
              >
                ← 回看双人 CC 引荐信
              </button>
            </div>

            <div>
              <h1 className="lc4-card-title">
                {commitmentLocked
                  ? '带日期承诺已锁定，等待 T+24h 履约轻确认'
                  : '把刚对齐的共识，落成一张三行带日期握手单'}
              </h1>
              <p className="lc4-card-subtitle" style={{ marginTop: 5 }}>
                只留 1 条具体可验收的下一步和明确截止日期，避免好不容易见完面却石沉大海。
              </p>
            </div>

            {!editingPromise ? (
              <div className="lc4-handshake-rows">
                <div className="lc4-handshake-row">
                  <span className="lc4-handshake-key">1. 承诺事项</span>
                  <span className="lc4-handshake-val">{promiseText}</span>
                </div>
                <div className="lc4-handshake-row">
                  <span className="lc4-handshake-key">2. 截止日期</span>
                  <span className="lc4-handshake-val lc4-tabular">
                    {formatReadableDateTime(promiseDueIso)}
                  </span>
                </div>
                <div className="lc4-handshake-row">
                  <span className="lc4-handshake-key">3. T+24h 轻确认</span>
                  <span className="lc4-handshake-val">
                    到期后 24 小时原窗 1 句轻确认是否按期推进，履约后自动沉淀为可复用联系人
                  </span>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="lc4-field-group">
                  <label className="lc4-field-label" htmlFor="lc4-promise-text">
                    1. 承诺事项
                  </label>
                  <textarea
                    id="lc4-promise-text"
                    rows={2}
                    className="lc4-field-input"
                    value={promiseText}
                    onChange={(e) => setPromiseText(e.target.value)}
                  />
                </div>
                <div className="lc4-field-group">
                  <label className="lc4-field-label" htmlFor="lc4-promise-due">
                    2. 截止日期
                  </label>
                  <input
                    id="lc4-promise-due"
                    type="datetime-local"
                    className="lc4-field-input lc4-tabular"
                    value={promiseDueIso.slice(0, 16)}
                    onChange={(e) => {
                      const dt = new Date(e.target.value);
                      if (!Number.isNaN(dt.getTime())) {
                        setPromiseDueIso(dt.toISOString());
                      }
                    }}
                  />
                </div>
              </div>
            )}

            {!commitmentLocked ? (
              <div className="lc4-btn-row">
                <button
                  type="button"
                  className="lc4-btn-primary is-flex"
                  disabled={busyAction || !promiseText.trim()}
                  onClick={() => void handleLockPromise()}
                >
                  {busyAction ? '正在落库锁定…' : '确认此带日期承诺'}
                </button>
                <button
                  type="button"
                  className="lc4-btn-secondary"
                  onClick={() => setEditingPromise((v) => !v)}
                >
                  {editingPromise ? '完成修改' : '在线修改内容 / 日期'}
                </button>
              </div>
            ) : (
              <div className="lc4-next-step-panel lc4-enter">
                <p className="lc4-next-step-title">
                  T+24h 履约轻确认：对方是否按期推进了上述承诺？
                </p>
                <p className="lc4-card-subtitle" style={{ fontSize: 13 }}>
                  你的真实反馈会静默校准后续寻人标准；确认按期推进后，系统自动将其沉淀为「二版可复用联系人」。
                </p>
                <div className="lc4-btn-row">
                  <button
                    type="button"
                    className="lc4-btn-primary is-flex"
                    disabled={busyAction}
                    onClick={() => void handleConfirm24h(true)}
                  >
                    ✓ 已按期推进
                  </button>
                  <button
                    type="button"
                    className="lc4-btn-secondary"
                    disabled={busyAction}
                    onClick={() => void handleConfirm24h(false)}
                  >
                    未能推进 / 已延期
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* =================================================================
         * STEP 5C: CALIBRATED — Full Closure & V2 Reusable Contact Card
         * ================================================================= */}
        {stage === 'calibrated' && moment && (
          <section className="lc4-card lc4-enter" aria-label="本次引荐收口完成">
            <div className="lc4-banner is-emerald">
              <span className="lc4-banner-icon" aria-hidden="true">
                ✓
              </span>
              <span>
                <strong>全链路 5 步闭环已完成</strong>
                {fulfillmentOutcome === 'fulfilled'
                  ? ' · 履约信号已写入你的私人人脉记忆'
                  : ' · 延期校准信号已静默记录'}
              </span>
            </div>

            <div>
              <h1 className="lc4-card-title">
                {fulfillmentOutcome === 'fulfilled'
                  ? `${moment.peer.name} 已沉淀为你的「二版可复用联系人」`
                  : '已记录本次节奏反馈，后续推荐将按此校准'}
              </h1>
              <p className="lc4-card-subtitle" style={{ marginTop: 6 }}>
                {fulfillmentOutcome === 'fulfilled'
                  ? '下次有新的融资、合伙或商业协同需求时，可直接由分身免冷启动唤醒直连，跳过重复破冰。'
                  : '未按期推进的信号已静默记录，下一次核验会更严格把关对方履约节奏。'}
              </p>
            </div>

            {fulfillmentOutcome === 'fulfilled' && (
              <div className="lc4-reusable-card">
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--lc4-ink)' }}>
                    {moment.peer.name} · {moment.peer.title}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--lc4-ink-secondary)', marginTop: 2 }}>
                    {moment.peer.org} · 已完成一次按期履约合作
                  </div>
                </div>
                <span className="lc4-tag-pill is-emerald">✓ 下次免冷启动直连</span>
              </div>
            )}

            <div className="lc4-btn-row">
              <button
                type="button"
                className="lc4-btn-primary is-flex"
                onClick={handleResetCanvas}
              >
                发起下一条寻人委托
              </button>
              <button
                type="button"
                className="lc4-btn-secondary"
                onClick={() => setDrawerOpen(true)}
              >
                查看可复用联系人与边界
              </button>
            </div>
          </section>
        )}
      </main>

      {/* Bottom Floating Porcelain Command Bar */}
      <div className="lc4-input-dock">
        <div className="lc4-input-wrap">
          <span className="lc4-input-hint">{inputHint}</span>
          <form
            className="lc4-input-bar"
            onSubmit={(e) => {
              e.preventDefault();
              void handleStartMission(inputValue);
            }}
          >
            <button
              type="button"
              className={`lc4-voice-btn ${isListening ? 'is-listening' : ''}`}
              onClick={handleToggleVoice}
              aria-label={isListening ? '停止语音输入' : '开始语音输入'}
              title={isListening ? '点击停止录音' : '语音输入'}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="9" y="2" width="6" height="12" rx="3" />
                <path d="M5 10a7 7 0 0 0 14 0" />
                <line x1="12" y1="17" x2="12" y2="21" />
              </svg>
            </button>

            <input
              ref={inputRef}
              type="text"
              className="lc4-main-input"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={inputPlaceholder}
              disabled={busyAction}
            />

            <button
              type="submit"
              className="lc4-send-btn"
              disabled={busyAction || !inputValue.trim()}
              aria-label="发送委托"
            >
              <span>{stage === 'idle' ? '派分身去聊' : '更新方向'}</span>
              <span aria-hidden="true">↑</span>
            </button>
          </form>
        </div>
      </div>

      {/* Quick MCP Integration Modal */}
      {mcpModalOpen && (
        <div
          className="lc4-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMcpModalOpen(false);
          }}
        >
          <div className="lc4-modal lc4-enter" role="dialog" aria-label="MCP 接入配置">
            <div className="lc4-drawer-head">
              <h2 className="lc4-drawer-title">MCP 一键接入（Claude / Cursor / Telegram）</h2>
              <button
                type="button"
                className="lc4-nav-btn is-ghost"
                onClick={() => setMcpModalOpen(false)}
              >
                关闭
              </button>
            </div>
            <p className="lc4-card-subtitle" style={{ fontSize: 13.5 }}>
              复制下方配置到 Claude Desktop、Cursor 或你的 Telegram Agent，即可直接用自然语言调用 LokaChat
              私人经纪人完成找人、双分身 4 轮深聊与双盲锁时段。
            </p>
            <pre className="lc4-code-snippet">{getMcpConfigSnippet()}</pre>
            <div className="lc4-btn-row">
              <button
                type="button"
                className="lc4-btn-primary is-flex"
                onClick={() => void handleCopyText(getMcpConfigSnippet(), ' MCP 接入配置')}
              >
                一键复制 MCP 配置
              </button>
              <button
                type="button"
                className="lc4-btn-secondary"
                onClick={() => setMcpModalOpen(false)}
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Right-Side Utility Drawer (边界与设置 ···) */}
      {drawerOpen && (
        <div
          className="lc4-drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside className="lc4-drawer" aria-label="边界与设置">
            <div className="lc4-drawer-head">
              <h2 className="lc4-drawer-title">边界与设置</h2>
              <button
                type="button"
                className="lc4-nav-btn is-ghost"
                onClick={() => setDrawerOpen(false)}
              >
                关闭
              </button>
            </div>

            {/* Theme */}
            <div className="lc4-drawer-section">
              <span className="lc4-drawer-label">界面外观</span>
              <div className="lc4-slot-grid">
                <button
                  type="button"
                  className={`lc4-slot-chip ${theme === 'light' ? 'is-selected' : ''}`}
                  onClick={() => theme !== 'light' && toggleTheme()}
                >
                  日间 · 瓷白高定
                </button>
                <button
                  type="button"
                  className={`lc4-slot-chip ${theme === 'dark' ? 'is-selected' : ''}`}
                  onClick={() => theme !== 'dark' && toggleTheme()}
                >
                  夜间 · 曜石暗黑
                </button>
              </div>
            </div>

            {/* 3-Tier Boundaries (Tighten-only for Never) */}
            {memory && (
              <div className="lc4-drawer-section">
                <span className="lc4-drawer-label">三档边界护栏（硬红线只紧不松）</span>
                <div className="lc4-boundary-card">
                  <span className="lc4-boundary-tag">自定（分身可直接处理）</span>
                  {memory.boundaries.auto.map((b, i) => (
                    <span key={i}>· {b}</span>
                  ))}
                </div>
                <div className="lc4-boundary-card">
                  <span className="lc4-boundary-tag">先问（必须经你亲自点头）</span>
                  {memory.boundaries.ask.map((b, i) => (
                    <span key={i}>· {b}</span>
                  ))}
                </div>
                <div className="lc4-boundary-card is-amber">
                  <span className="lc4-boundary-tag">绝不做（触线即停，强制转真人）</span>
                  {memory.boundaries.never.map((b, i) => (
                    <span key={i}>· {b}</span>
                  ))}
                </div>
                <form
                  className="lc4-qa-input-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAddNeverBoundary();
                  }}
                >
                  <input
                    type="text"
                    value={newNeverRule}
                    onChange={(e) => setNewNeverRule(e.target.value)}
                    placeholder="再收紧一条「绝不做」红线…"
                  />
                  <button type="submit" className="lc4-qa-send" disabled={!newNeverRule.trim()}>
                    收紧
                  </button>
                </form>
              </div>
            )}

            {/* V2 Reusable Contacts */}
            {memory && memory.reusableContacts.length > 0 && (
              <div className="lc4-drawer-section">
                <span className="lc4-drawer-label">二版可复用联系人（已建立履约信任）</span>
                {memory.reusableContacts.map((c) => (
                  <div key={c.id} className="lc4-boundary-card">
                    <span className="lc4-boundary-tag">
                      {c.name} · {c.org}
                    </span>
                    <span>{c.lastOutcome}</span>
                  </div>
                ))}
              </div>
            )}

            {/* MCP Config */}
            <div className="lc4-drawer-section">
              <span className="lc4-drawer-label">MCP 直连（Claude Desktop / Cursor / Telegram）</span>
              <pre className="lc4-code-snippet">{getMcpConfigSnippet()}</pre>
              <button
                type="button"
                className="lc4-btn-secondary lc4-btn-full"
                onClick={() => void handleCopyText(getMcpConfigSnippet(), ' MCP 接入配置')}
              >
                复制 POST /mcp/v1 配置
              </button>
            </div>

            {/* Optional Privy Email Identity */}
            <div className="lc4-drawer-section">
              <span className="lc4-drawer-label">邮箱身份（可选关联）</span>
              {privy.privyAuthenticated ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 600 }}>
                    {privy.privyUserEmail || privy.privyUserId}
                  </span>
                  <button
                    type="button"
                    className="lc4-btn-secondary lc4-btn-full"
                    onClick={() => void privy.logoutPrivy()}
                  >
                    退出当前邮箱
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <span style={{ fontSize: 13, color: 'var(--lc4-ink-secondary)' }}>
                    当前免登录直用。如需跨 Claude / 邮件同步记忆，可按需关联邮箱。
                  </span>
                  {privy.privyConfigured && (
                    <button
                      type="button"
                      className="lc4-btn-secondary lc4-btn-full"
                      onClick={() => privy.loginWithPrivy()}
                    >
                      关联 Privy 邮箱账号
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Global One-Click Opt-Out */}
            {memory && (
              <div className="lc4-drawer-section">
                <span className="lc4-drawer-label">全局勿扰与隐私</span>
                <button
                  type="button"
                  className="lc4-btn-secondary lc4-btn-full"
                  onClick={() => void handleToggleGlobalOptOut()}
                >
                  {memory.optOutGlobal ? '已全局静默 · 点击恢复服务' : '一键全局退订（全渠道秒级静默）'}
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {toast && (
        <div className="lc4-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
};

export default SingleCanvasApp;
