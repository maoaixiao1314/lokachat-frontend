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

  // Check if opened directly via B-side guest link (?guest=...&t=...)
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
  const [showSlotPicker, setShowSlotPicker] = useState(false);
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

  // 5. Right-Top Utility Drawer (···)
  const [drawerOpen, setDrawerOpen] = useState(false);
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
    window.setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2400);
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

  const startLoungePlayback = useCallback(
    (targetMoment: MomentCardData) => {
      clearStreamTimers();
      setStage('lounge_streaming');
      setIntentExpanded(true);
      setLoungeExpandedInCard(false);
      setShowSlotPicker(false);
      setVisibleRounds(1);
      if (targetMoment.proposedSlots[0]) {
        setSelectedSlotId(targetMoment.proposedSlots[0].id);
      }

      const t2 = window.setTimeout(() => setVisibleRounds(2), 950);
      const t3 = window.setTimeout(() => setVisibleRounds(3), 1950);
      const t4 = window.setTimeout(() => setVisibleRounds(4), 3050);
      const tDone = window.setTimeout(() => {
        setStage('moment_ready');
        setIntentExpanded(false);
      }, 4100);
      streamTimersRef.current = [t2, t3, t4, tDone];
    },
    [clearStreamTimers],
  );

  const skipToMomentCard = useCallback(() => {
    clearStreamTimers();
    setVisibleRounds(4);
    setStage('moment_ready');
    setIntentExpanded(false);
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
        // If we already have an active mission and user speaks a follow-up in bottom bar -> refine!
        if (missionId && stage !== 'idle' && stage !== 'calibrated') {
          const nextIdx = candidateIndex + 1;
          setCandidateIndex(nextIdx);
          const refined = await refineCanvasMission(missionId, clean, missionVersion, nextIdx, baseIntent || clean);
          setMissionVersion(refined.version);
          setLivingIntent(refined.livingIntent);
          setMoment(refined.moment);
          startLoungePlayback(refined.moment);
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
    [baseIntent, busyAction, candidateIndex, missionId, missionVersion, stage, startLoungePlayback],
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
      } finally {
        setBusyAction(false);
      }
    },
    [baseIntent, busyAction, candidateIndex, missionId, missionVersion, startLoungePlayback],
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
      setShowSlotPicker(false);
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
      showToast('已记下偏好，为你切换下一位合适人选');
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
    showToast('直接在底部说一句纠偏方向，例如“只看愿意联合领投的”');
  }, [showToast]);

  const handleEnterMutualLocked = useCallback(
    (intro: MutualCcIntro) => {
      setCcIntro(intro);
      setPromiseText(intro.defaultPromiseText);
      setPromiseDueIso(intro.defaultPromiseDue);
      setCommitmentVersion(1);
      setCommitmentLocked(false);
      setFulfillmentOutcome(null);
      setPreviewGuestMode(false);
      setStage('mutual_locked');
    },
    [],
  );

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
        showToast(fulfilled ? '已记录按期履约，对方已沉淀为可复用联系人' : '已记录延期调整，后续节奏会按此校准');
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
    setShowSlotPicker(false);
    setCommitmentLocked(false);
    setFulfillmentOutcome(null);
    setBaseIntent('');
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
      rec.onerror = () => {
        setIsListening(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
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

  const topStatusText = useMemo(() => {
    switch (stage) {
      case 'idle':
        return '私人经纪人就绪';
      case 'lounge_streaming':
        return visibleRounds < 4
          ? `双分身正在先聊第 ${Math.max(1, visibleRounds)}/4 轮…`
          : '正在提炼会前卡点…';
      case 'moment_ready':
        return '已为你核验好 1 位合适人选';
      case 'waiting_peer':
        return '已锁时段，等待对方确认';
      case 'mutual_locked':
        return '双方已确认，中立引荐已发出';
      case 'handshake':
        return commitmentLocked ? '带日期承诺已锁定' : '预约结束前 10 分钟 · 会面收口';
      case 'calibrated':
        return '本次闭环已完成';
      default:
        return '私人经纪人就绪';
    }
  }, [commitmentLocked, stage, visibleRounds]);

  const isBreathPulsing = stage === 'lounge_streaming' || busyAction;
  const hideBreathDot = stage === 'moment_ready' || stage === 'mutual_locked' || stage === 'calibrated';
  const selectedSlot = moment?.proposedSlots.find((s) => s.id === selectedSlotId) || moment?.proposedSlots[0];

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

  // Route 2: In-place Preview of B-side Guest View from A-side Waiting Card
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
      ? '直接说一句你想见谁，例如“找领投 $3M–$5M 具身智能硬件的合伙人”…'
      : '直接说一句纠偏方向，如“只看愿意联合领投的”…';

  return (
    <div className="lc4-root" data-theme={theme}>
      <div className="lc4-shell">
        {/* Minimal Top Bar: 6px Breath Dot + <=15-char Human Status + ··· */}
        <header className="lc4-topbar">
          <div className="lc4-status-cluster">
            <span
              className={`lc4-breath-dot ${isBreathPulsing ? 'is-pulsing' : ''} ${hideBreathDot ? 'is-hidden' : ''}`}
              aria-hidden="true"
            />
            <span className="lc4-status-text lc4-tabular">{topStatusText}</span>
          </div>

          <div className="lc4-topbar-actions">
            {stage !== 'idle' && (
              <button type="button" className="lc4-text-link" onClick={handleResetCanvas}>
                新委托
              </button>
            )}
            <button
              type="button"
              className="lc4-icon-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="边界、MCP 与账号设置"
              title="边界护栏与接入"
            >
              ···
            </button>
          </div>
        </header>

        {/* Central Single-Column Stage */}
        <main className={`lc4-stage ${stage !== 'idle' ? 'is-top-aligned' : ''}`}>
          {/* IDLE: Calm Concierge Greeting + 3 Commercial Starters */}
          {stage === 'idle' && (
            <section className="lc4-empty lc4-enter">
              <div>
                <div className="lc4-greeting-eyebrow">LokaChat · Living Concierge</div>
                <h1 className="lc4-greeting-title">
                  说一句你想见谁。
                  <br />
                  先替你聊透四轮，你只做最后拍板。
                </h1>
              </div>
              <p className="lc4-greeting-sub">
                不填表单，不刷列表。一次只交 1 位核验过的决策人与 2 条必须提前对齐的会前卡点。
              </p>

              <div className="lc4-starters">
                {STARTER_SCENARIOS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="lc4-starter-row"
                    disabled={busyAction}
                    onClick={() => void handleStartMission(item.prompt)}
                  >
                    <div className="lc4-starter-main">
                      <span className="lc4-starter-label">{item.label}</span>
                      <span className="lc4-starter-desc">{item.prompt}</span>
                    </div>
                    <span className="lc4-starter-arrow" aria-hidden="true">
                      →
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 1. LIVING INTENT CARD — Active (3 lines) or Collapsed 1-Line Top Bar */}
          {livingIntent && stage !== 'idle' && stage !== 'calibrated' && (
            intentExpanded || stage === 'lounge_streaming' ? (
              <section className="lc4-intent-card lc4-enter" aria-label="活意图卡">
                <div className="lc4-intent-header">
                  <span className="lc4-intent-eyebrow">活意图 · 实时生效</span>
                  {stage !== 'lounge_streaming' && (
                    <button
                      type="button"
                      className="lc4-intent-bar-action"
                      onClick={() => setIntentExpanded(false)}
                    >
                      收起
                    </button>
                  )}
                </div>

                <div className="lc4-intent-row">
                  <span className="lc4-intent-key">找谁</span>
                  <span className="lc4-intent-val lc4-tabular">{livingIntent.who}</span>
                </div>

                <div className="lc4-intent-row">
                  <span className="lc4-intent-key">边界</span>
                  <span className="lc4-intent-val is-boundary">{livingIntent.boundary}</span>
                </div>

                <div className="lc4-intent-row">
                  <span className="lc4-intent-key">动态</span>
                  <div className="lc4-intent-live">
                    <div className="lc4-intent-status-line">
                      <span
                        className={`lc4-breath-dot ${stage === 'lounge_streaming' ? 'is-pulsing' : ''}`}
                        aria-hidden="true"
                      />
                      <span>
                        {stage === 'lounge_streaming'
                          ? livingIntent.statusLine
                          : '人选已就绪，点下方短语或在底部说一句即可即时改方向'}
                      </span>
                    </div>
                    <div className="lc4-intent-refines">
                      {livingIntent.quickRefinements.map((phrase) => (
                        <button
                          key={phrase}
                          type="button"
                          className="lc4-refine-phrase"
                          disabled={busyAction}
                          onClick={() => void handleQuickRefine(phrase)}
                        >
                          改方向：{phrase}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              <button
                type="button"
                className="lc4-intent-bar lc4-enter"
                onClick={() => setIntentExpanded(true)}
              >
                <span className="lc4-intent-bar-text lc4-tabular">
                  <strong>找谁：</strong>
                  {livingIntent.who} · 边界已锁
                </span>
                <span className="lc4-intent-bar-action">展开微调</span>
              </button>
            )
          )}

          {/* 2. VIRTUAL TWIN LOUNGE — Live 4-Round Agent-to-Agent Stream */}
          {stage === 'lounge_streaming' && moment && (
            <section className="lc4-lounge lc4-enter" aria-label="双分身虚拟会客厅">
              <div className="lc4-lounge-head">
                <div className="lc4-lounge-title-wrap">
                  <span className="lc4-breath-dot is-pulsing" aria-hidden="true" />
                  <h2 className="lc4-lounge-title">双分身虚拟会客厅 · 替你先聊 4 轮</h2>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="lc4-lounge-progress">{Math.min(visibleRounds, 4)}/4</span>
                  <button type="button" className="lc4-intent-bar-action" onClick={skipToMomentCard}>
                    直看结论
                  </button>
                </div>
              </div>

              <div className="lc4-lounge-rounds">
                {moment.loungeRounds.slice(0, visibleRounds).map((r) => (
                  <div key={r.round} className="lc4-round-block lc4-enter">
                    <span className="lc4-round-label">
                      第 {r.round} 轮 · {r.stageTitle}
                    </span>
                    <div className="lc4-bubble is-my-twin">
                      <span className="lc4-bubble-speaker">你的分身</span>
                      <span>{r.myTwinLine}</span>
                    </div>
                    <div className="lc4-bubble is-peer-twin">
                      <span className="lc4-bubble-speaker">{moment.peer.name} 的分身</span>
                      <span>{r.peerTwinLine}</span>
                      {r.boundaryIntercept && (
                        <span className="lc4-redline-pill">{r.boundaryIntercept}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. THE MOMENT CARD — Sole High-Signal Decision Card */}
          {stage === 'moment_ready' && moment && (
            <article className="lc4-moment-card lc4-enter" aria-label="唯一推荐卡片">
              <div className="lc4-moment-meta">
                <span className="lc4-category-tag">{moment.categoryLabel}</span>
                <span className="lc4-category-tag">每周严控 ≤3 位 · 宁缺毋滥</span>
              </div>

              <p className="lc4-opening-brief lc4-tabular">{moment.openingBrief}</p>

              <div className="lc4-identity-row">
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

              <div className="lc4-fact-list">
                <div className="lc4-fact-item">
                  <span className="lc4-fact-key">路径</span>
                  <span className="lc4-fact-val">{moment.pathTrace}</span>
                </div>
                <div className="lc4-fact-item">
                  <span className="lc4-fact-key">交集</span>
                  <span className="lc4-fact-val lc4-tabular">{moment.commercialOverlap}</span>
                </div>
              </div>

              <div className="lc4-blockers">
                <p className="lc4-blockers-title">
                  会前卡点（谈之前必须对齐的 {moment.preMeetingBlockers.length} 件事）
                </p>
                <ul className="lc4-blockers-ul">
                  {moment.preMeetingBlockers.map((blocker, idx) => (
                    <li key={idx}>{blocker}</li>
                  ))}
                </ul>
              </div>

              {/* Embedded Collapsible / Replayable 4-Round Virtual Lounge */}
              <div className="lc4-embedded-lounge">
                <button
                  type="button"
                  className="lc4-embedded-lounge-trigger"
                  onClick={() => setLoungeExpandedInCard((v) => !v)}
                >
                  <span className="lc4-embedded-lounge-left">
                    <span className="lc4-breath-dot" aria-hidden="true" />
                    <span className="lc4-tabular">双分身 4 轮深聊实录 (4/4) · 含红线拦停</span>
                  </span>
                  <span>{loungeExpandedInCard ? '收起' : '展开实录'}</span>
                </button>

                {loungeExpandedInCard && (
                  <div className="lc4-embedded-lounge-body lc4-enter">
                    <div className="lc4-lounge-rounds">
                      {moment.loungeRounds.map((r) => (
                        <div key={r.round} className="lc4-round-block">
                          <span className="lc4-round-label">
                            第 {r.round} 轮 · {r.stageTitle}
                          </span>
                          <div className="lc4-bubble is-my-twin">
                            <span className="lc4-bubble-speaker">你的分身</span>
                            <span>{r.myTwinLine}</span>
                          </div>
                          <div className="lc4-bubble is-peer-twin">
                            <span className="lc4-bubble-speaker">{moment.peer.name} 的分身</span>
                            <span>{r.peerTwinLine}</span>
                            {r.boundaryIntercept && (
                              <span className="lc4-redline-pill">{r.boundaryIntercept}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="lc4-btn-quiet is-full"
                      onClick={() => startLoungePlayback(moment)}
                    >
                      重播 4 轮深聊
                    </button>
                  </div>
                )}
              </div>

              {/* Inline Slot Picker when human chooses 要 · 锁时段 */}
              {showSlotPicker && (
                <div className="lc4-slot-panel lc4-enter">
                  <p className="lc4-slot-title">
                    选一个 20 分钟初谈窗口，点击确认后将由你本人授权发出免登邀约
                  </p>
                  <div className="lc4-slot-grid">
                    {moment.proposedSlots.map((slot) => (
                      <button
                        key={slot.id}
                        type="button"
                        className={`lc4-slot-chip ${selectedSlot?.id === slot.id ? 'is-selected' : ''}`}
                        onClick={() => setSelectedSlotId(slot.id)}
                      >
                        {slot.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Sole 3 Sovereign Decision Buttons */}
              <div className="lc4-decision-row">
                {!showSlotPicker ? (
                  <button
                    type="button"
                    className="lc4-btn-sovereign"
                    disabled={busyAction}
                    onClick={() => setShowSlotPicker(true)}
                  >
                    要 · 锁 {selectedSlot?.label || '20 分钟'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="lc4-btn-sovereign"
                    disabled={busyAction}
                    onClick={() => void handleConfirmWant()}
                  >
                    {busyAction ? '正在锁定…' : `确认锁定 ${selectedSlot?.label || ''}`}
                  </button>
                )}
                <button
                  type="button"
                  className="lc4-btn-quiet"
                  disabled={busyAction}
                  onClick={() => void handlePass()}
                >
                  不要
                </button>
                <button
                  type="button"
                  className="lc4-btn-quiet"
                  disabled={busyAction}
                  onClick={handlePivotFocus}
                >
                  换方向
                </button>
              </div>
            </article>
          )}

          {/* 4. WAITING PEER — 3-Line Human Draft + Independent Email Status + Live B-Side Preview */}
          {stage === 'waiting_peer' && moment && reception && (
            <section className="lc4-section-card lc4-enter" aria-label="等待对方确认">
              <div className="lc4-moment-meta">
                <span className="lc4-category-tag">已锁时段 · 等待对方点头</span>
                <span className="lc4-category-tag lc4-tabular">
                  {moment.selectedSlot?.label || selectedSlot?.label}
                </span>
              </div>

              <h1 className="lc4-card-title">
                已为 {moment.peer.name} 备好免登简报与破冰草稿
              </h1>

              <div className="lc4-delivery-strip">
                <span>{reception.emailStatusLabel}</span>
                <span className="lc4-tabular">{reception.emailRecipientHint}</span>
              </div>

              <div>
                <p className="lc4-blockers-title" style={{ marginBottom: 8 }}>
                  3 句纯人话破冰草稿（一键复制，直接手转微信 / LinkedIn 转化率最高）
                </p>
                <div className="lc4-draft-box">
                  {reception.draft3Lines.map((line, idx) => (
                    <p key={idx}>{line}</p>
                  ))}
                </div>
              </div>

              <div className="lc4-decision-row">
                <button
                  type="button"
                  className="lc4-btn-sovereign"
                  onClick={() => setPreviewGuestMode(true)}
                >
                  体验对方视角（免登轻页）
                </button>
                <button
                  type="button"
                  className="lc4-btn-quiet"
                  onClick={() => void handleCopyText(reception.draft3Lines.join('\n'), ' 3 句破冰草稿')}
                >
                  复制草稿
                </button>
              </div>

              <button
                type="button"
                className="lc4-btn-quiet is-full"
                onClick={handleSimulatePeerAccept}
              >
                跳过演练，直接查看双方点头后的双人 CC 引荐 →
              </button>
            </section>
          )}

          {/* 5. MUTUAL LOCKED — Boardy-Style Neutral CC Intro + .ics Calendar (Zero Voice Room) */}
          {stage === 'mutual_locked' && ccIntro && (
            <section className="lc4-section-card lc4-enter" aria-label="双方正式引荐">
              <div className="lc4-moment-meta">
                <span className="lc4-category-tag">双向已确认 · 中立正式引荐</span>
                <span className="lc4-category-tag lc4-tabular">{ccIntro.slot.label}</span>
              </div>

              <h1 className="lc4-card-title">双方已点头，正式引荐邮件与日历已备妥</h1>
              <p className="lc4-card-sub">{ccIntro.neutralOpening}</p>

              <div className="lc4-cc-envelope">
                <div className="lc4-cc-subject">{ccIntro.subject}</div>
                <div className="lc4-cc-meta">
                  <span>抄送双方：{ccIntro.ccRecipients}</span>
                  <span>发起方：{ccIntro.senderLine}</span>
                  <span>受邀方：{ccIntro.peerLine}</span>
                  <span className="lc4-tabular">
                    会面方式：原生电话 / Zoom / 线下直连（会中零打扰，无录音）
                  </span>
                </div>

                <div className="lc4-blockers" style={{ paddingTop: 12 }}>
                  <p className="lc4-blockers-title">双方共同可见的 3 条会前对齐清单</p>
                  <ul className="lc4-checklist">
                    {ccIntro.alignmentChecklist.map((item, idx) => (
                      <li key={idx}>
                        <span className="lc4-checklist-num">{idx + 1}.</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="lc4-decision-row">
                <button
                  type="button"
                  className="lc4-btn-sovereign"
                  onClick={() => {
                    downloadMeetingIcs(ccIntro);
                    showToast('已下载原生日历 .ics 邀请');
                  }}
                >
                  下载原生日历 (.ics)
                </button>
                <button
                  type="button"
                  className="lc4-btn-quiet"
                  onClick={() => setStage('handshake')}
                >
                  预览末 10 分钟握手单
                </button>
              </div>
            </section>
          )}

          {/* 6. HANDSHAKE — Final 10-Min 3-Line Dated Commitment + 24h Calibration */}
          {stage === 'handshake' && ccIntro && (
            <section className="lc4-section-card lc4-enter" aria-label="三行带日期握手单">
              <div className="lc4-moment-meta">
                <span className="lc4-category-tag">本次会面收口（仅双方可见）</span>
                <span className="lc4-category-tag lc4-tabular">预约结束前 10 分钟</span>
              </div>

              <h1 className="lc4-card-title">
                {commitmentLocked
                  ? '承诺已锁成带日期的契约'
                  : '把刚对齐的共识，落成一条带日期的下一步'}
              </h1>

              {!editingPromise ? (
                <div className="lc4-draft-box">
                  <div className="lc4-fact-item">
                    <span className="lc4-fact-key">承诺</span>
                    <p className="lc4-handshake-promise">{promiseText}</p>
                  </div>
                  <div className="lc4-fact-item">
                    <span className="lc4-fact-key">截止</span>
                    <span className="lc4-fact-val lc4-tabular">
                      {formatReadableDateTime(promiseDueIso)}
                    </span>
                  </div>
                  <div className="lc4-fact-item">
                    <span className="lc4-fact-key">验收</span>
                    <span className="lc4-fact-val">到期后 24 小时原窗 1 句轻确认是否按期推进</span>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="lc4-handshake-field">
                    <label className="lc4-handshake-label" htmlFor="lc4-promise-text">
                      下一步具体承诺
                    </label>
                    <textarea
                      id="lc4-promise-text"
                      rows={2}
                      className="lc4-handshake-input"
                      value={promiseText}
                      onChange={(e) => setPromiseText(e.target.value)}
                    />
                  </div>
                  <div className="lc4-handshake-field">
                    <label className="lc4-handshake-label" htmlFor="lc4-promise-due">
                      兑现截止时间
                    </label>
                    <input
                      id="lc4-promise-due"
                      type="datetime-local"
                      className="lc4-handshake-input lc4-tabular"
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
                <div className="lc4-decision-row">
                  <button
                    type="button"
                    className="lc4-btn-sovereign"
                    disabled={busyAction || !promiseText.trim()}
                    onClick={() => void handleLockPromise()}
                  >
                    {busyAction ? '正在锁定…' : '确认此承诺'}
                  </button>
                  <button
                    type="button"
                    className="lc4-btn-quiet"
                    onClick={() => setEditingPromise((v) => !v)}
                  >
                    {editingPromise ? '完成修改' : '调整日期/内容'}
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <p className="lc4-card-sub">
                    T+24 小时轻确认：对方是否按期推进了这条承诺？你的真实反馈会让下一次找人更准。
                  </p>
                  <div className="lc4-decision-row">
                    <button
                      type="button"
                      className="lc4-btn-sovereign"
                      disabled={busyAction}
                      onClick={() => void handleConfirm24h(true)}
                    >
                      按期推进，已兑现
                    </button>
                    <button
                      type="button"
                      className="lc4-btn-quiet"
                      disabled={busyAction}
                      onClick={() => void handleConfirm24h(false)}
                    >
                      延期 / 未推进
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 7. CALIBRATED — Clean Closure & V2 Reusable Contact */}
          {stage === 'calibrated' && moment && (
            <section className="lc4-section-card lc4-enter" aria-label="履约收口完成">
              <span className="lc4-category-tag">本次引荐已收口</span>
              <h1 className="lc4-card-title">
                {fulfillmentOutcome === 'fulfilled'
                  ? `已记录履约，${moment.peer.name} 已沉淀为你的可复用联系人`
                  : '已记录本次节奏反馈，后续推荐将按此校准'}
              </h1>
              <p className="lc4-card-sub">
                {fulfillmentOutcome === 'fulfilled'
                  ? '下次有新的融资、合伙或业务协同需求时，可直接由分身唤醒直连，免去冷启动摩擦。'
                  : '未按期推进的信号已静默记录，下一次核验会更严格把关对方履约节奏。'}
              </p>
              <button
                type="button"
                className="lc4-btn-sovereign"
                onClick={handleResetCanvas}
              >
                发起下一条寻人委托
              </button>
            </section>
          )}
        </main>
      </div>

      {/* Bottom Frameless Conversation & Voice Axis — Sole Input */}
      <div className="lc4-input-dock">
        <form
          className="lc4-input-inner"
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
            title={isListening ? '点击停止录音' : '按住或点击说话'}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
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
            aria-label="发送"
          >
            ↑
          </button>
        </form>
      </div>

      {/* Minimal Right-Top Drawer (···): Boundaries, MCP Config, Theme, Privy Account, Global Opt-Out */}
      {drawerOpen && (
        <div
          className="lc4-drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside className="lc4-drawer" aria-label="边界与接入设置">
            <div className="lc4-drawer-head">
              <h2 className="lc4-drawer-title">边界与接入</h2>
              <button
                type="button"
                className="lc4-text-link"
                onClick={() => setDrawerOpen(false)}
              >
                关闭
              </button>
            </div>

            {/* Theme */}
            <div className="lc4-drawer-section">
              <span className="lc4-drawer-label">画布氛围</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className={`lc4-slot-chip ${theme === 'light' ? 'is-selected' : ''}`}
                  onClick={() => theme !== 'light' && toggleTheme()}
                >
                  日间 · 暖象牙
                </button>
                <button
                  type="button"
                  className={`lc4-slot-chip ${theme === 'dark' ? 'is-selected' : ''}`}
                  onClick={() => theme !== 'dark' && toggleTheme()}
                >
                  夜间 · 炭黑
                </button>
              </div>
            </div>

            {/* 3-Tier Boundaries (Tighten-only for Never) */}
            {memory && (
              <div className="lc4-drawer-section">
                <span className="lc4-drawer-label">三档边界护栏（硬红线不可放宽）</span>
                <div className="lc4-boundary-group">
                  <span className="lc4-boundary-tag">自定</span>
                  {memory.boundaries.auto.map((b, i) => (
                    <span key={i}>· {b}</span>
                  ))}
                </div>
                <div className="lc4-boundary-group">
                  <span className="lc4-boundary-tag">先问</span>
                  {memory.boundaries.ask.map((b, i) => (
                    <span key={i}>· {b}</span>
                  ))}
                </div>
                <div className="lc4-boundary-group">
                  <span className="lc4-boundary-tag">绝不做</span>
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
                    placeholder="再收紧一条绝不做红线…"
                  />
                  <button
                    type="submit"
                    className="lc4-qa-send"
                    disabled={!newNeverRule.trim()}
                  >
                    收紧
                  </button>
                </form>
              </div>
            )}

            {/* V2 Reusable Contacts */}
            {memory && memory.reusableContacts.length > 0 && (
              <div className="lc4-drawer-section">
                <span className="lc4-drawer-label">可复用联系人（已建立履约信任）</span>
                {memory.reusableContacts.map((c) => (
                  <div key={c.id} className="lc4-boundary-group">
                    <span className="lc4-boundary-tag">
                      {c.name} · {c.org}
                    </span>
                    <span>{c.lastOutcome}</span>
                  </div>
                ))}
              </div>
            )}

            {/* MCP Server Config for Claude Desktop / Cursor / Telegram */}
            <div className="lc4-drawer-section">
              <span className="lc4-drawer-label">MCP 直连（Claude Desktop / Cursor / Telegram）</span>
              <pre className="lc4-code-snippet">{getMcpConfigSnippet()}</pre>
              <button
                type="button"
                className="lc4-btn-quiet is-full"
                onClick={() => void handleCopyText(getMcpConfigSnippet(), ' MCP 接入配置')}
              >
                复制 POST /mcp/v1 配置
              </button>
            </div>

            {/* Optional Privy Email Identity (Zero-friction in 0-1A) */}
            <div className="lc4-drawer-section">
              <span className="lc4-drawer-label">邮箱身份（可选关联）</span>
              {privy.privyAuthenticated ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <span style={{ fontSize: 13.5 }}>{privy.privyUserEmail || privy.privyUserId}</span>
                  <button
                    type="button"
                    className="lc4-btn-quiet is-full"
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
                      className="lc4-btn-quiet is-full"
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
                  className="lc4-btn-quiet is-full"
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
