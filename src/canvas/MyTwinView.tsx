import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BOARDY_CATEGORIES,
  buildMutualCcIntro,
  createCanvasReception,
  decideCanvasMoment,
  delegateCanvasMission,
  getMcpConfigSnippet,
  refineCanvasMission,
  respondGuestReception,
  type MomentCardData,
  type MutualCcIntro,
  type TwinLoungeRound,
  type TwinMemorySnapshot,
  type TwinToneStyle,
  type UserBackgroundInput,
} from './canvasApi';
import { TwinParticleOrb } from './TwinParticleOrb';

export interface MyTwinViewProps {
  isVisible?: boolean;
  twinName: string;
  senderDisplayName: string;
  userIntro: string;
  defaultUserIntro: string;
  userBackground: UserBackgroundInput;
  memory: TwinMemorySnapshot;
  connectedChannels: string[];
  mcpClient: 'claude' | 'chatgpt';
  onChangeMcpClient: (client: 'claude' | 'chatgpt') => void;
  onSaveTwinName: (name: string) => void;
  onSaveUserIntro: (intro: string) => void;
  onChangeToneStyle: (style: TwinToneStyle) => void;
  onTeachRule: (text: string) => void;
  onRemovePreference: (pref: string) => void;
  onRemoveNeverRule: (rule: string) => void;
  onToggleChannel: (channelKey: string) => void;
  onCopyText: (text: string, toastMsg: string) => void;
  onGoFindPeople: () => void;
}

type TwinDrawer = null | 'memory' | 'connect';

interface ChatFeedItem {
  id: string;
  kind: 'round' | 'peer' | 'mine' | 'shield';
  text: string;
}

interface KvRow {
  label: string;
  value: string;
  tone?: 'default' | 'emerald' | 'amber';
}

interface MissionCardState {
  phase: 'loading' | 'chatting' | 'sentinel' | 'outreach' | 'confirmed' | 'skipped';
  prompt: string;
  missionId: string;
  missionVersion: number;
  candidateIndex: number;
  moment: MomentCardData | null;
  chatItems: ChatFeedItem[];
  visibleCount: number;
  transcriptOpen: boolean;
  outreachStep: 0 | 1 | 2 | 3;
  ccIntro: MutualCcIntro | null;
  busy: boolean;
}

interface MuseMessage {
  id: string;
  role: 'twin' | 'user';
  text: string;
  timeLabel: string;
  receipt?: {
    kind: 'memory' | 'boundary' | 'bio' | 'tone' | 'forget';
    label: string;
  };
  showProactive?: boolean;
  mission?: MissionCardState;
}

const TONE_OPTIONS: ReadonlyArray<{ id: TwinToneStyle; label: string }> = [
  { id: 'direct', label: '直接干练' },
  { id: 'warm', label: '温和开放' },
  { id: 'rigorous', label: '严谨务实' },
];

const CONTEXT_CHANNELS: ReadonlyArray<{
  key: 'email' | 'linkedin' | 'whatsapp' | 'imessage';
  label: string;
  purpose: string;
}> = [
  { key: 'email', label: 'Email', purpose: '同步背景动态与双人引荐信' },
  { key: 'linkedin', label: 'LinkedIn', purpose: '核验公开履历与圈层交集' },
  { key: 'whatsapp', label: 'WhatsApp', purpose: '随时收到双分身进展通知' },
  { key: 'imessage', label: 'iMessage', purpose: '直接发消息派分身找人' },
];

const PROACTIVE_PROPOSALS: ReadonlyArray<{
  id: string;
  title: string;
  detail: string;
  userUtterance: string;
  prompt: string;
}> = [
  {
    id: 'prop_vc',
    title: '去圈外筛 1 位北美硬科技领投人',
    detail: '单笔 $3M–$5M 可直接上会，排除 FA 中介',
    userUtterance: '帮我找 1 位北美具身智能领投人，能直接上会，不要 FA 中介',
    prompt: BOARDY_CATEGORIES[1].prompt,
  },
  {
    id: 'prop_cto',
    title: '找 1 位未挂简历的 AI 创始 CTO',
    detail: '带过推理引擎团队，愿意 0-1 全职共创',
    userUtterance: '帮我找 1 位未挂简历的 AI 创始 CTO，优先带过推理引擎团队',
    prompt: BOARDY_CATEGORIES[2].prompt,
  },
  {
    id: 'prop_buyer',
    title: '直连 1 位有采购窗口的企业买方',
    detail: '北美产线自动化试点预算，本人直接拍板',
    userUtterance: '帮我找 1 位北美有自动化试点预算的企业买方决策人',
    prompt: BOARDY_CATEGORIES[0].prompt,
  },
];

const COMPOSER_HINTS = [
  '记住：只看能直接拍板的决策人',
  '底线：绝不提前报估值与底价',
  '你现在记住我什么了？',
] as const;

const BOUNDARY_RE = /(绝不|不要|禁止|底价|估值|排他|不找|别提|红线|底线)/;
const FORGET_RE = /^(忘掉|忘记|删掉|删除|去掉|清除)/;
const FIND_RE = /(帮我找|找一|找个|找位|想认识|引荐|领投|投资人|客户|买方|cto|人才|工程师|联合创始人|合伙人|并购|收购|操盘手|专家|候选)/i;
const BIO_RE = /^(我现在在做|我目前在做|我改做|我的背景是|我是做|我在做)/;
const RECALL_RE = /(你记住|记住我什么|我的记忆|我的底线|你知道我什么|关于我)/;

function nowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function cleanAnonymousRole(raw?: string, fallback?: string): string {
  if (!raw) return fallback || '已核验决策人';
  return raw.replace(/\s*·\s*匿名\s*$/g, '').trim();
}

function buildChatFeedFromRounds(rounds: TwinLoungeRound[], shieldText?: string): ChatFeedItem[] {
  const items: ChatFeedItem[] = [];
  for (const r of rounds) {
    items.push({ id: `r_${r.round}_lbl`, kind: 'round', text: `第 ${r.round} 轮 · ${r.stageTitle}` });
    if (r.firstSpeaker === 'peer_twin') {
      items.push({ id: `r_${r.round}_peer`, kind: 'peer', text: r.peerTwinLine });
      if (r.boundaryIntercept) {
        items.push({
          id: `r_${r.round}_shield`,
          kind: 'shield',
          text: shieldText || '敏感条款已留给两位真人直聊',
        });
      }
      items.push({ id: `r_${r.round}_mine`, kind: 'mine', text: r.myTwinLine });
    } else {
      items.push({ id: `r_${r.round}_mine`, kind: 'mine', text: r.myTwinLine });
      items.push({ id: `r_${r.round}_peer`, kind: 'peer', text: r.peerTwinLine });
      if (r.boundaryIntercept) {
        items.push({
          id: `r_${r.round}_shield`,
          kind: 'shield',
          text: shieldText || '敏感条款已留给两位真人直聊',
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

function cleanRulePrefix(raw: string): string {
  return raw
    .replace(/^(请帮我记住|帮我记住|请记住|记住|偏好|底线|红线|规则|以后)\s*[：:，,]?\s*/, '')
    .trim();
}

/* ── Minimal Precision SVG Icons ── */
const IconArrowUp: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M8 12.6V3.6M4.2 7.2 8 3.4l3.8 3.8"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconArrowRight: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M3.2 8h9.2M8.8 4.2 12.6 8l-3.8 3.8"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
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

const IconClose: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="m4.2 4.2 7.6 7.6M11.8 4.2l-7.6 7.6" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
  </svg>
);

const IconChevronDown: React.FC<{ open?: boolean }> = ({ open }) => (
  <svg
    width={12}
    height={12}
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
    style={{
      transform: open ? 'rotate(180deg)' : 'none',
      transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
    }}
  >
    <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconCopy: React.FC = () => (
  <svg width={12} height={12} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="5.4" y="5.4" width="7.8" height="7.8" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
    <path d="M10.4 5.4V3.8a1.4 1.4 0 0 0-1.4-1.4H3.8a1.4 1.4 0 0 0-1.4 1.4V9a1.4 1.4 0 0 0 1.4 1.4h1.6" stroke="currentColor" strokeWidth="1.3" />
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

const IconClaudeGlyph: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M8 1.8v12.4M1.8 8h12.4M3.6 3.6l8.8 8.8M12.4 3.6l-8.8 8.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const IconChatGptGlyph: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="8" cy="8" r="5.6" stroke="currentColor" strokeWidth="1.3" />
    <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.3" />
  </svg>
);

const IconChannelGlyph: React.FC<{ channel: string }> = ({ channel }) => {
  switch (channel) {
    case 'whatsapp':
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 2.2a5.5 5.5 0 0 0-4.7 8.4L2.5 13.5l3-.8A5.5 5.5 0 1 0 8 2.2Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
        </svg>
      );
    case 'imessage':
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 2.6c3.2 0 5.7 2.1 5.7 4.7s-2.5 4.7-5.7 4.7c-.8 0-1.6-.1-2.3-.4L2.8 13l.7-2.6A4.4 4.4 0 0 1 2.3 7.3C2.3 4.7 4.8 2.6 8 2.6Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.2" stroke="currentColor" strokeWidth="1.25" />
          <path d="M5.2 7v3.8M5.2 5v.1M7.8 10.8V7m0 1.4c0-1 1-1.5 1.8-1.5s1.4.6 1.4 1.7v2.2" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="3.5" width="12" height="9" rx="1.8" stroke="currentColor" strokeWidth="1.25" />
          <path d="m2.5 4.4 5.5 4 5.5-4" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

export const MyTwinView: React.FC<MyTwinViewProps> = ({
  isVisible = true,
  twinName,
  senderDisplayName,
  userIntro,
  defaultUserIntro,
  userBackground,
  memory,
  connectedChannels,
  mcpClient,
  onChangeMcpClient,
  onSaveTwinName,
  onSaveUserIntro,
  onChangeToneStyle,
  onTeachRule,
  onRemovePreference,
  onRemoveNeverRule,
  onToggleChannel,
  onCopyText,
}) => {
  const [drawer, setDrawer] = useState<TwinDrawer>(null);
  const [composerText, setComposerText] = useState('');
  const [composerFocused, setComposerFocused] = useState(false);

  /* Drawer drafts */
  const [nameDraft, setNameDraft] = useState(twinName);
  const [introDraft, setIntroDraft] = useState(userIntro);
  const [drawerRuleDraft, setDrawerRuleDraft] = useState('');

  /* Living Muse Feed */
  const [messages, setMessages] = useState<MuseMessage[]>(() => [
    {
      id: 'muse_welcome',
      role: 'twin',
      text: `我记着你现在的方向：「${userIntro || defaultUserIntro}」。想让我直接去圈外筛人、记住新偏好，还是调整代聊底线，直接跟我说就行。`,
      timeLabel: nowTime(),
      showProactive: true,
    },
  ]);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const timersByMsgRef = useRef<Map<string, number[]>>(new Map());

  const activeTone: TwinToneStyle = memory.toneStyle || 'direct';
  const totalMemoryCount = memory.preferences.length + memory.boundaries.never.length;
  const mcpSnippet = getMcpConfigSnippet();

  const clearTimersForMsg = useCallback((msgId: string) => {
    const arr = timersByMsgRef.current.get(msgId);
    if (arr) {
      arr.forEach((id) => window.clearTimeout(id));
      timersByMsgRef.current.delete(msgId);
    }
  }, []);

  const scheduleForMsg = useCallback((msgId: string, fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    const list = timersByMsgRef.current.get(msgId) || [];
    list.push(id);
    timersByMsgRef.current.set(msgId, list);
    return id;
  }, []);

  useEffect(() => {
    const map = timersByMsgRef.current;
    return () => {
      map.forEach((ids) => ids.forEach((id) => window.clearTimeout(id)));
      map.clear();
    };
  }, []);

  useEffect(() => {
    setNameDraft(twinName);
  }, [twinName]);

  useEffect(() => {
    setIntroDraft(userIntro);
  }, [userIntro]);

  useEffect(() => {
    if (!isVisible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawer(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isVisible]);

  const lastMsg = messages[messages.length - 1];
  const lastMissionKey = lastMsg?.mission
    ? `${lastMsg.id}_${lastMsg.mission.phase}_${lastMsg.mission.visibleCount}_${lastMsg.mission.outreachStep}`
    : lastMsg?.id || '';

  useEffect(() => {
    if (!isVisible) return;
    const id = window.requestAnimationFrame(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(id);
  }, [isVisible, messages.length, lastMissionKey]);

  const updateMissionInMsg = useCallback(
    (msgId: string, updater: (cur: MissionCardState) => MissionCardState) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId && m.mission ? { ...m, mission: updater(m.mission) } : m)),
      );
    },
    [],
  );

  const startStreamingMission = useCallback(
    (msgId: string, chatItems: ChatFeedItem[]) => {
      clearTimersForMsg(msgId);
      const total = chatItems.length;
      if (total === 0) {
        updateMissionInMsg(msgId, (cur) => ({ ...cur, phase: 'sentinel', visibleCount: 0 }));
        return;
      }
      const stepMs = Math.max(240, Math.round(3200 / total));
      for (let i = 1; i <= total; i += 1) {
        scheduleForMsg(
          msgId,
          () => {
            updateMissionInMsg(msgId, (cur) => ({ ...cur, visibleCount: i }));
          },
          i * stepMs,
        );
      }
      scheduleForMsg(
        msgId,
        () => {
          updateMissionInMsg(msgId, (cur) => ({ ...cur, phase: 'sentinel', visibleCount: total }));
        },
        total * stepMs + 420,
      );
    },
    [clearTimersForMsg, scheduleForMsg, updateMissionInMsg],
  );

  /* Dispatch a Boardy people-finding task right inside the Muse feed */
  const dispatchInlineMission = useCallback(
    async (userUtterance: string, promptForApi: string) => {
      const userMsgId = `u_${Date.now()}`;
      const twinMsgId = `t_${Date.now() + 1}`;
      const initialMission: MissionCardState = {
        phase: 'loading',
        prompt: promptForApi,
        missionId: '',
        missionVersion: 1,
        candidateIndex: 0,
        moment: null,
        chatItems: [],
        visibleCount: 0,
        transcriptOpen: false,
        outreachStep: 0,
        ccIntro: null,
        busy: false,
      };

      setMessages((prev) => [
        ...prev.map((m) => (m.showProactive ? { ...m, showProactive: false } : m)),
        { id: userMsgId, role: 'user', text: userUtterance, timeLabel: nowTime() },
        {
          id: twinMsgId,
          role: 'twin',
          text: '收到。我现在跨出你的现有关系网去筛人，先和对方分身私下聊 4 轮核验，聊透了再请你拍板。',
          timeLabel: nowTime(),
          mission: initialMission,
        },
      ]);

      const combined = userBackground.userBio
        ? `${promptForApi}（背景：${userBackground.userBio}）`
        : promptForApi;
      const res = await delegateCanvasMission(combined, undefined, userBackground);
      const chatItems = buildChatFeedFromRounds(
        res.moment.loungeRounds,
        res.moment.shieldExplanation || '敏感条款已留给两位真人直聊',
      );

      updateMissionInMsg(twinMsgId, (cur) => ({
        ...cur,
        phase: 'chatting',
        missionId: res.missionId,
        missionVersion: res.version,
        moment: res.moment,
        chatItems,
        visibleCount: 0,
      }));
      startStreamingMission(twinMsgId, chatItems);
    },
    [startStreamingMission, updateMissionInMsg, userBackground],
  );

  /* Sentinel Gate: Approve -> Real Double Opt-In Boardy Warm Intro Email */
  const handleApproveSentinel = useCallback(
    async (msgId: string, mission: MissionCardState) => {
      if (!mission.moment || mission.busy) return;
      clearTimersForMsg(msgId);

      updateMissionInMsg(msgId, (cur) => ({
        ...cur,
        phase: 'outreach',
        outreachStep: 1,
        busy: true,
      }));

      const moment = mission.moment;
      const internalSlot = moment.proposedSlots[0];
      const decideRes = await decideCanvasMoment({ moment, decision: 'want' });
      const updatedMoment: MomentCardData = {
        ...moment,
        version: decideRes.version,
        state: 'waiting_peer',
      };

      const senderOrg = userIntro.trim() || defaultUserIntro;
      const rcp = await createCanvasReception({
        moment: updatedMoment,
        selectedSlot: internalSlot,
        senderName: senderDisplayName,
        senderOrg,
        intentSummary: mission.prompt,
        deliveryMode: 'email',
      });

      updateMissionInMsg(msgId, (cur) => ({ ...cur, moment: updatedMoment, busy: false }));

      scheduleForMsg(
        msgId,
        () => {
          updateMissionInMsg(msgId, (cur) => ({ ...cur, outreachStep: 2 }));
        },
        750,
      );

      scheduleForMsg(
        msgId,
        async () => {
          const guestBriefStub = {
            receptionId: rcp.receptionId,
            guestToken: rcp.guestToken,
            senderCard: {
              name: senderDisplayName,
              title: '发起人 · 决策者本人',
              org: senderOrg,
              summary: mission.prompt,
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

          let intro: MutualCcIntro;
          try {
            const resp = await respondGuestReception({
              receptionId: rcp.receptionId,
              guestToken: rcp.guestToken,
              decision: 'want',
              selectedSlot: internalSlot,
              expectedVersion: rcp.version,
              guestBrief: guestBriefStub,
            });
            intro =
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
          } catch {
            intro = buildMutualCcIntro({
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
          }

          updateMissionInMsg(msgId, (cur) => ({ ...cur, outreachStep: 3, ccIntro: intro }));
          scheduleForMsg(
            msgId,
            () => {
              updateMissionInMsg(msgId, (cur) => ({ ...cur, phase: 'confirmed' }));
            },
            500,
          );
        },
        1700,
      );
    },
    [clearTimersForMsg, defaultUserIntro, scheduleForMsg, senderDisplayName, updateMissionInMsg, userIntro],
  );

  /* Sentinel Gate: Skip -> Next Candidate inline */
  const handleSkipCandidate = useCallback(
    async (msgId: string, mission: MissionCardState) => {
      if (!mission.moment || mission.busy) return;
      clearTimersForMsg(msgId);
      updateMissionInMsg(msgId, (cur) => ({
        ...cur,
        phase: 'loading',
        transcriptOpen: false,
        visibleCount: 0,
        busy: true,
      }));

      await decideCanvasMoment({
        moment: mission.moment,
        decision: 'pass',
        pivotHint: '换下一位更匹配的候选人',
      });

      const nextIdx = mission.candidateIndex + 1;
      const refined = await refineCanvasMission(
        mission.missionId || mission.moment.missionId,
        '请换下一位候选人',
        mission.missionVersion,
        nextIdx,
        mission.prompt,
        userBackground,
      );
      const chatItems = buildChatFeedFromRounds(
        refined.moment.loungeRounds,
        refined.moment.shieldExplanation || '敏感条款已留给两位真人直聊',
      );

      updateMissionInMsg(msgId, (cur) => ({
        ...cur,
        phase: 'chatting',
        missionId: refined.missionId,
        missionVersion: refined.version,
        candidateIndex: nextIdx,
        moment: refined.moment,
        chatItems,
        visibleCount: 0,
        ccIntro: null,
        outreachStep: 0,
        busy: false,
      }));
      startStreamingMission(msgId, chatItems);
    },
    [clearTimersForMsg, startStreamingMission, updateMissionInMsg, userBackground],
  );

  /* Natural Conversational Handler (Muse Living Agent) */
  const handleSendText = useCallback(
    (rawInput: string) => {
      const text = rawInput.trim();
      if (!text) return;
      setComposerText('');

      /* 1. People-finding intent -> Live inline Boardy execution */
      if (FIND_RE.test(text) && !FORGET_RE.test(text) && !RECALL_RE.test(text)) {
        void dispatchInlineMission(text, text);
        return;
      }

      const userMsg: MuseMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        text,
        timeLabel: nowTime(),
      };

      /* 2. Forget / remove memory */
      if (FORGET_RE.test(text)) {
        const keyword = text.replace(FORGET_RE, '').replace(/^(关于|这条|上一条|那条)?/, '').trim();
        const matchedNever = memory.boundaries.never.find((r) => keyword && r.includes(keyword));
        const matchedPref = memory.preferences.find((p) => keyword && p.includes(keyword));

        if (matchedNever) {
          onRemoveNeverRule(matchedNever);
          setMessages((prev) => [
            ...prev,
            userMsg,
            {
              id: `t_${Date.now() + 1}`,
              role: 'twin',
              text: `好，已从代聊底线里移除了「${matchedNever}」。`,
              timeLabel: nowTime(),
              receipt: { kind: 'forget', label: `已忘掉：${matchedNever}` },
            },
          ]);
          return;
        }
        if (matchedPref) {
          onRemovePreference(matchedPref);
          setMessages((prev) => [
            ...prev,
            userMsg,
            {
              id: `t_${Date.now() + 1}`,
              role: 'twin',
              text: `好，已忘掉这条偏好：「${matchedPref}」。`,
              timeLabel: nowTime(),
              receipt: { kind: 'forget', label: `已忘掉：${matchedPref}` },
            },
          ]);
          return;
        }
        if (memory.preferences.length > 0) {
          const last = memory.preferences[memory.preferences.length - 1];
          onRemovePreference(last);
          setMessages((prev) => [
            ...prev,
            userMsg,
            {
              id: `t_${Date.now() + 1}`,
              role: 'twin',
              text: `好，已忘掉最近记住的「${last}」。你也可以点右上角「记忆」随时增删任意一条。`,
              timeLabel: nowTime(),
              receipt: { kind: 'forget', label: `已忘掉：${last}` },
            },
          ]);
          return;
        }
        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: `t_${Date.now() + 1}`,
            role: 'twin',
            text: '目前没有待忘掉的自定义偏好。点右上角「记忆」可以查看并管理全部条目。',
            timeLabel: nowTime(),
          },
        ]);
        return;
      }

      /* 3. Recall what the Twin currently knows */
      if (RECALL_RE.test(text)) {
        const prefSummary =
          memory.preferences.length > 0 ? memory.preferences.join('；') : '暂无额外偏好';
        const neverSummary =
          memory.boundaries.never.length > 0 ? memory.boundaries.never.join('；') : '暂无自定义底线';
        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: `t_${Date.now() + 1}`,
            role: 'twin',
            text: `我当前记住的背景是「${userIntro}」；长期偏好：${prefSummary}；代聊底线：${neverSummary}。任何一条不对直接告诉我改或忘掉就行。`,
            timeLabel: nowTime(),
          },
        ]);
        return;
      }

      /* 4. Update user's current bio/project */
      if (BIO_RE.test(text)) {
        const cleanedBio = text.replace(BIO_RE, '').replace(/^[：:，,]\s*/, '').trim() || text;
        onSaveUserIntro(cleanedBio);
        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: `t_${Date.now() + 1}`,
            role: 'twin',
            text: `明白了，我已把你的对外背景更新为「${cleanedBio}」。接下来替你去聊人时会按这个最新方向介绍你。`,
            timeLabel: nowTime(),
            receipt: { kind: 'bio', label: `已更新背景：${cleanedBio}` },
          },
        ]);
        return;
      }

      /* 5. Adjust communication tone style (only when explicitly about tone/style) */
      const isExplicitRule = /^(请帮我记住|帮我记住|请记住|记住|偏好|底线|红线|规则)/.test(text);
      const isToneIntent =
        !isExplicitRule &&
        /(风格|语气|口吻|说话|聊.*更|换.*一点|直接干练|温和开放|严谨务实)/.test(text);
      if (isToneIntent && /(温和|开放|委婉)/.test(text)) {
        onChangeToneStyle('warm');
        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: `t_${Date.now() + 1}`,
            role: 'twin',
            text: '好的，接下来我替你跟对方分身聊时，会采用更温和开放的语气，先建立共识再推进细节。',
            timeLabel: nowTime(),
            receipt: { kind: 'tone', label: '沟通风格：温和开放' },
          },
        ]);
        return;
      }
      if (isToneIntent && /(严谨|务实|谨慎)/.test(text)) {
        onChangeToneStyle('rigorous');
        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: `t_${Date.now() + 1}`,
            role: 'twin',
            text: '收到。后面核验对方背景和权限时，我会更严谨务实，优先逐条核对硬条件。',
            timeLabel: nowTime(),
            receipt: { kind: 'tone', label: '沟通风格：严谨务实' },
          },
        ]);
        return;
      }
      if (isToneIntent && /(直接|干练|简洁|利落)/.test(text)) {
        onChangeToneStyle('direct');
        setMessages((prev) => [
          ...prev,
          userMsg,
          {
            id: `t_${Date.now() + 1}`,
            role: 'twin',
            text: '明白，保持直接干练的风格，不绕弯子，直奔合作前提与底线。',
            timeLabel: nowTime(),
            receipt: { kind: 'tone', label: '沟通风格：直接干练' },
          },
        ]);
        return;
      }

      /* 6. Boundary or Preference rule -> Persist into transparent memory */
      const cleanedRule = cleanRulePrefix(text);
      const isBoundary = BOUNDARY_RE.test(text);
      onTeachRule(cleanedRule || text);
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `t_${Date.now() + 1}`,
          role: 'twin',
          text: isBoundary
            ? `记牢了。我已经把「${cleanedRule || text}」写入代聊底线——以后任何对方试探到这条，我都会当场拦下并留给你本人拍板。`
            : `已记住：「${cleanedRule || text}」。下次替你去圈外筛人和先聊时，我会优先按这条标准筛选。`,
          timeLabel: nowTime(),
          receipt: {
            kind: isBoundary ? 'boundary' : 'memory',
            label: isBoundary ? `已设为代聊底线` : `已加入长期记忆`,
          },
        },
      ]);
    },
    [
      dispatchInlineMission,
      memory.boundaries.never,
      memory.preferences,
      onChangeToneStyle,
      onRemoveNeverRule,
      onRemovePreference,
      onSaveUserIntro,
      onTeachRule,
      userIntro,
    ],
  );

  const handleComposerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendText(composerText);
  };

  const commitName = () => {
    const trimmed = nameDraft.trim() || '我的分身';
    setNameDraft(trimmed);
    if (trimmed !== twinName) onSaveTwinName(trimmed);
  };

  const commitIntro = () => {
    const trimmed = introDraft.trim() || defaultUserIntro;
    setIntroDraft(trimmed);
    if (trimmed !== userIntro) onSaveUserIntro(trimmed);
  };

  const handleDrawerAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = drawerRuleDraft.trim();
    if (!cleaned) return;
    onTeachRule(cleaned);
    setDrawerRuleDraft('');
  };

  return (
    <main className="lc4-muse-page" aria-label="我的分身对话工作台">
      <div className="lc4-muse-shell">
        {/* Minimal Muse Header Strip (Identity Left · Memory & Connections Drawers Right) */}
        <div className="lc4-muse-head">
          <div className="lc4-muse-head-left">
            <TwinParticleOrb variant="cobalt" size={34} active ariaLabel={twinName || '我的分身'} />
            <div className="lc4-muse-head-meta">
              <div className="lc4-muse-head-title">
                <strong>{twinName}</strong>
                <span className="lc4-muse-online">
                  <i className="lc4-emerald-dot" aria-hidden="true" />
                  <span>在线 · 随时可派</span>
                </span>
              </div>
              <p className="lc4-muse-head-bio">{userIntro}</p>
            </div>
          </div>

          <div className="lc4-muse-head-actions">
            <button
              type="button"
              className={`lc4-muse-pill-btn ${drawer === 'memory' ? 'is-active' : ''}`}
              onClick={() => setDrawer((d) => (d === 'memory' ? null : 'memory'))}
            >
              <IconMemoryGlyph />
              <span>记忆</span>
              <span className="lc4-muse-pill-count">{totalMemoryCount}</span>
            </button>
            <button
              type="button"
              className={`lc4-muse-pill-btn ${drawer === 'connect' ? 'is-active' : ''}`}
              onClick={() => setDrawer((d) => (d === 'connect' ? null : 'connect'))}
            >
              <IconLinkGlyph />
              <span>连接</span>
              <span className="lc4-muse-pill-count">{connectedChannels.length}</span>
            </button>
          </div>
        </div>

        {/* Core Living Conversation Feed (Muse Feed + Live Inline Boardy Execution + Sentinel Gate) */}
        <div className="lc4-muse-feed" role="log" aria-live="polite">
          {messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="lc4-muse-row is-user">
                  <div className="lc4-muse-bubble is-user">{msg.text}</div>
                </div>
              );
            }

            const mission = msg.mission;
            const moment = mission?.moment;
            const kvRows = moment ? buildKvRows(moment) : [];
            const visibleItems = mission ? mission.chatItems.slice(0, mission.visibleCount) : [];
            const progressPct =
              mission && mission.chatItems.length > 0
                ? Math.min(100, Math.round((mission.visibleCount / mission.chatItems.length) * 100))
                : 14;
            const outreachPct =
              !mission
                ? 14
                : mission.outreachStep === 0
                  ? 18
                  : mission.outreachStep === 1
                    ? 42
                    : mission.outreachStep === 2
                      ? 76
                      : 100;

            const peerEmailResolved =
              moment?.peer.email ||
              mission?.ccIntro?.peerEmail ||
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
              ? `${moment.peer.name}，认识一下 ${senderDisplayName}——${userIntro}。双方分身已提前核对方向并守住底线，剩下的交给你们两位直接开聊。`
              : '';
            const topics: [string, string] = moment?.neutralConsensus
              ? moment.neutralConsensus
              : moment?.prepTopics
                ? [moment.prepTopics[0].title, moment.prepTopics[1].title]
                : ['目前最关键的合作切入点是什么？', '未来 6 个月最看重的里程碑是什么？'];
            const mailtoHref = `mailto:${encodeURIComponent(peerEmailResolved)}?subject=${encodeURIComponent(
              introSubject,
            )}&body=${encodeURIComponent(
              `${introParaOne}\n\n${introParaTwo}\n\n建议开场话题：\n1. ${topics[0]}\n2. ${topics[1]}`,
            )}`;

            return (
              <div key={msg.id} className="lc4-muse-row is-twin">
                <div className="lc4-muse-avatar">
                  <TwinParticleOrb variant="cobalt" size={24} active={mission?.phase === 'chatting' || mission?.phase === 'loading'} />
                </div>

                <div className="lc4-muse-twin-col">
                  <div className="lc4-muse-bubble is-twin">{msg.text}</div>

                  {/* Memory / Boundary / Bio Receipt Micro-Pill */}
                  {msg.receipt && (
                    <button
                      type="button"
                      className={`lc4-muse-receipt is-${msg.receipt.kind}`}
                      onClick={() => setDrawer('memory')}
                    >
                      {msg.receipt.kind === 'boundary' ? <IconShield size={12} /> : <IconCheck size={12} />}
                      <span>{msg.receipt.label}</span>
                      <span className="lc4-muse-receipt-link">查看记忆 →</span>
                    </button>
                  )}

                  {/* Proactive Suggestions (Muse signature — zero blank dead screen) */}
                  {msg.showProactive && (
                    <div className="lc4-muse-proactive" aria-label="分身主动建议">
                      <div className="lc4-muse-proactive-label">我可以直接替你做这几件事</div>
                      <div className="lc4-muse-proactive-list">
                        {PROACTIVE_PROPOSALS.map((prop) => (
                          <button
                            key={prop.id}
                            type="button"
                            className="lc4-muse-prop-card"
                            onClick={() => void dispatchInlineMission(prop.userUtterance, prop.prompt)}
                          >
                            <div className="lc4-muse-prop-copy">
                              <strong>{prop.title}</strong>
                              <span>{prop.detail}</span>
                            </div>
                            <span className="lc4-muse-prop-arrow">
                              <IconArrowRight size={14} />
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Inline Live Execution Card + Muse Sentinel Approval Gate + Warm Intro Email */}
                  {mission && (
                    <div className="lc4-muse-task-card">
                      {/* Stage 1: Loading / Live 4-Round Dual-Twin Screening */}
                      {(mission.phase === 'loading' || mission.phase === 'chatting') && (
                        <>
                          <div className="lc4-slim-track">
                            <div className="lc4-slim-fill" style={{ width: `${progressPct}%` }} />
                          </div>
                          <div className="lc4-muse-task-head">
                            <div className="lc4-head-status">
                              <div className="lc4-dual-orb-head" aria-hidden="true">
                                <TwinParticleOrb variant="cobalt" size={20} active />
                                <span className="lc4-dual-orb-sep" />
                                <TwinParticleOrb variant="emerald" size={20} active phaseOffset={1.2} />
                              </div>
                              <span>
                                {mission.phase === 'loading'
                                  ? '正在跨圈层筛人并接通对方分身…'
                                  : `已筛除 ${moment?.funnelStats?.eliminated ?? 127} 位 · 双分身 4 轮先聊核验中`}
                              </span>
                            </div>
                            {mission.phase === 'chatting' && (
                              <button
                                type="button"
                                className="lc4-quiet-action"
                                onClick={() => {
                                  clearTimersForMsg(msg.id);
                                  updateMissionInMsg(msg.id, (cur) => ({
                                    ...cur,
                                    phase: 'sentinel',
                                    visibleCount: cur.chatItems.length,
                                  }));
                                }}
                              >
                                直接看结果
                              </button>
                            )}
                          </div>

                          <div className="lc4-muse-task-stream">
                            {mission.phase === 'loading' ? (
                              <div className="lc4-muse-task-loading">
                                <TwinParticleOrb variant="cobalt" size={32} active />
                                <span>正在跨出二度关系网检索匹配对象…</span>
                              </div>
                            ) : (
                              <>
                                {visibleItems.map((item, idx) => {
                                  if (item.kind === 'round') {
                                    return (
                                      <div key={item.id} className="lc4-chat-round is-compact">
                                        <span>{item.text}</span>
                                      </div>
                                    );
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
                                  const isLatest = idx === visibleItems.length - 1;
                                  return (
                                    <div key={item.id} className={`lc4-chat-row is-compact ${isMine ? 'is-mine' : 'is-peer'}`}>
                                      {!isMine && (
                                        <TwinParticleOrb
                                          variant="emerald"
                                          size={18}
                                          active={isLatest}
                                          animated={isLatest}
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
                                          active={isLatest}
                                          animated={isLatest}
                                          phaseOffset={idx * 0.6}
                                          className="lc4-chat-row-orb"
                                        />
                                      )}
                                    </div>
                                  );
                                })}
                                {mission.visibleCount < mission.chatItems.length && (
                                  <div className="lc4-typing-row">
                                    <TwinParticleOrb variant="emerald" size={18} active phaseOffset={1.5} />
                                    <div className="lc4-typing-indicator" aria-label="双分身核验中">
                                      <i /><i /><i />
                                    </div>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </>
                      )}

                      {/* Stage 2: Muse Sentinel Approval Gate (Boardy Hairline Match Card + Approve/Skip) */}
                      {mission.phase === 'sentinel' && moment && (
                        <div className="lc4-muse-sentinel">
                          <div className="lc4-muse-sentinel-top">
                            <span className="lc4-muse-sentinel-badge">
                              <IconShield size={12} />
                              <span>需要你拍板 · 4 轮核验通过</span>
                            </span>
                            <button
                              type="button"
                              className="lc4-quiet-action"
                              onClick={() =>
                                updateMissionInMsg(msg.id, (cur) => ({
                                  ...cur,
                                  transcriptOpen: !cur.transcriptOpen,
                                }))
                              }
                            >
                              <span>{mission.transcriptOpen ? '收起记录' : '看 4 轮记录'}</span>
                              <IconChevronDown open={mission.transcriptOpen} />
                            </button>
                          </div>

                          <div className="lc4-muse-sentinel-person">
                            <h3>{cleanAnonymousRole(moment.anonymousRoleLabel, '北美硬科技合伙人')}</h3>
                            <p>匿名 · 你批准且对方也点头后，才互换姓名与邮箱</p>
                          </div>

                          <dl className="lc4-kv-table is-dense">
                            {kvRows.map((row) => (
                              <div key={row.label} className="lc4-kv-row">
                                <dt>{row.label}</dt>
                                <dd className={row.tone ? `is-${row.tone}` : ''}>{row.value}</dd>
                              </div>
                            ))}
                          </dl>

                          {mission.transcriptOpen && (
                            <div className="lc4-transcript-body is-inline">
                              <div className="lc4-transcript-legend">
                                <span className="lc4-tl-item">
                                  <TwinParticleOrb variant="cobalt" size={16} animated={false} />
                                  <span>{twinName}</span>
                                </span>
                                <span className="lc4-tl-item">
                                  <TwinParticleOrb variant="emerald" size={16} animated={false} phaseOffset={1.1} />
                                  <span>对方分身</span>
                                </span>
                              </div>
                              {mission.chatItems.map((item, idx) => {
                                if (item.kind === 'round') {
                                  return (
                                    <div key={item.id} className="lc4-chat-round is-compact">
                                      <span>{item.text}</span>
                                    </div>
                                  );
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
                                  <div key={item.id} className={`lc4-chat-row is-compact ${isMine ? 'is-mine' : 'is-peer'}`}>
                                    {!isMine && (
                                      <TwinParticleOrb variant="emerald" size={16} animated={false} phaseOffset={idx * 0.5} />
                                    )}
                                    <div className={`lc4-chat-bubble is-compact ${isMine ? 'is-mine' : 'is-peer'}`}>
                                      {item.text}
                                    </div>
                                    {isMine && (
                                      <TwinParticleOrb variant="cobalt" size={16} animated={false} phaseOffset={idx * 0.5} />
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <div className="lc4-muse-sentinel-actions">
                            <button
                              type="button"
                              className="lc4-cobalt-pill lc4-muse-approve-btn"
                              disabled={mission.busy}
                              onClick={() => void handleApproveSentinel(msg.id, mission)}
                            >
                              <span>批准发出双人引荐信</span>
                              <IconArrowRight size={14} />
                            </button>
                            <button
                              type="button"
                              className="lc4-muse-skip-btn"
                              disabled={mission.busy}
                              onClick={() => void handleSkipCandidate(msg.id, mission)}
                            >
                              跳过，换一位
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Stage 3: Double Opt-In Progress */}
                      {mission.phase === 'outreach' && moment && (
                        <div className="lc4-muse-outreach">
                          <div className="lc4-slim-track">
                            <div className="lc4-slim-fill" style={{ width: `${outreachPct}%` }} />
                          </div>
                          <div className="lc4-muse-outreach-inner">
                            <div className="lc4-muse-outreach-title">正在推进双向点头引荐</div>
                            <ul className="lc4-outreach-steps is-compact">
                              <li className={mission.outreachStep >= 1 ? 'is-done' : ''}>
                                <span className="lc4-os-icon">
                                  {mission.outreachStep >= 1 ? <IconCheck size={11} /> : <i />}
                                </span>
                                <span>已向对方分身发送你的脱敏项目背景</span>
                              </li>
                              <li className={mission.outreachStep >= 2 ? 'is-done' : mission.outreachStep === 1 ? 'is-active' : ''}>
                                <span className="lc4-os-icon">
                                  {mission.outreachStep >= 2 ? <IconCheck size={11} /> : <i />}
                                </span>
                                <span>等待对方独立点头同意本次引荐</span>
                              </li>
                              <li className={mission.outreachStep >= 3 ? 'is-done' : mission.outreachStep === 2 ? 'is-active' : ''}>
                                <span className="lc4-os-icon">
                                  {mission.outreachStep >= 3 ? <IconCheck size={11} /> : <i />}
                                </span>
                                <span>双方点头，正式发出双人引荐信</span>
                              </li>
                            </ul>
                          </div>
                        </div>
                      )}

                      {/* Stage 4: Boardy Double Opt-In Warm Intro Email inline */}
                      {mission.phase === 'confirmed' && moment && mission.ccIntro && (
                        <div className="lc4-muse-confirmed">
                          <div className="lc4-letter-top">
                            <span className="lc4-emerald-badge">
                              <IconCheck size={12} />
                              <span>双方已点头 · 正式双人引荐信已发出</span>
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
                                  onClick={() => onCopyText(peerEmailResolved, '已复制邮箱')}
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
                              {topics.map((q, idx) => (
                                <div key={idx} className="lc4-lq-row">
                                  <span className="lc4-step-num">0{idx + 1}</span>
                                  <span>{q}</span>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="lc4-muse-sentinel-actions">
                            <a className="lc4-cobalt-pill lc4-muse-approve-btn lc4-mailto-link" href={mailtoHref}>
                              <span>直接发邮件开聊</span>
                              <IconArrowRight size={14} />
                            </a>
                            <button
                              type="button"
                              className="lc4-muse-skip-btn"
                              disabled={mission.busy}
                              onClick={() => void handleSkipCandidate(msg.id, mission)}
                            >
                              再找下一位
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={feedEndRef} />
        </div>

        {/* Sticky Bottom Muse Composer Capsule */}
        <div className="lc4-muse-composer-dock">
          <form
            className={`lc4-muse-composer ${composerFocused ? 'is-focused' : ''}`}
            onSubmit={handleComposerSubmit}
          >
            <TwinParticleOrb
              variant="cobalt"
              size={26}
              active={composerFocused || composerText.trim().length > 0}
              className="lc4-teach-orb"
            />
            <input
              ref={composerInputRef}
              type="text"
              className="lc4-muse-input"
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              onFocus={() => setComposerFocused(true)}
              onBlur={() => setComposerFocused(false)}
              placeholder="对分身说话：帮我找人、记住偏好，或加一条底线…"
              aria-label="对分身说话"
            />
            <button
              type="submit"
              className="lc4-muse-send-btn"
              disabled={!composerText.trim()}
              aria-label="发送给分身"
            >
              <IconArrowUp size={15} />
            </button>
          </form>

          <div className="lc4-muse-hints" aria-label="快捷指令">
            {COMPOSER_HINTS.map((hint, idx) => (
              <React.Fragment key={hint}>
                <button
                  type="button"
                  className="lc4-teach-sugg-link"
                  onClick={() => handleSendText(hint)}
                >
                  {hint}
                </button>
                {idx < COMPOSER_HINTS.length - 1 && (
                  <span className="lc4-shortcut-dot" aria-hidden="true">·</span>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      {/* ── Slide-Over Drawer 1: 记忆与人设 (Transparent Editable Memory) ── */}
      {drawer === 'memory' && (
        <div
          className="lc4-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="分身记忆与人设"
          onClick={() => setDrawer(null)}
        >
          <div className="lc4-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="lc4-drawer-head">
              <strong>记忆与人设</strong>
              <button
                type="button"
                className="lc4-modal-close"
                onClick={() => setDrawer(null)}
                aria-label="关闭抽屉"
              >
                <IconClose />
              </button>
            </div>

            <div className="lc4-drawer-body">
              <div className="lc4-drawer-group">
                <span className="lc4-drawer-sublabel">分身名字</span>
                <input
                  type="text"
                  className="lc4-input"
                  value={nameDraft}
                  maxLength={24}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={commitName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  placeholder="我的分身"
                />
              </div>

              <div className="lc4-drawer-group">
                <span className="lc4-drawer-sublabel">一句话我在做什么</span>
                <input
                  type="text"
                  className="lc4-input"
                  value={introDraft}
                  maxLength={120}
                  onChange={(e) => setIntroDraft(e.target.value)}
                  onBlur={commitIntro}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                  }}
                  placeholder={defaultUserIntro}
                />
              </div>

              <div className="lc4-drawer-group">
                <span className="lc4-drawer-sublabel">代聊风格</span>
                <div className="lc4-tone-pills" role="radiogroup" aria-label="代聊风格">
                  {TONE_OPTIONS.map((opt) => {
                    const selected = activeTone === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`lc4-tone-pill ${selected ? 'is-active' : ''}`}
                        onClick={() => onChangeToneStyle(opt.id)}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lc4-drawer-divider" />

              <form className="lc4-drawer-add-row" onSubmit={handleDrawerAddRule}>
                <input
                  type="text"
                  className="lc4-input"
                  value={drawerRuleDraft}
                  onChange={(e) => setDrawerRuleDraft(e.target.value)}
                  placeholder="补一条偏好或底线…"
                  aria-label="新增偏好或底线"
                />
                <button
                  type="submit"
                  className="lc4-mini-pill-btn is-accent"
                  disabled={!drawerRuleDraft.trim()}
                >
                  记住
                </button>
              </form>

              <div className="lc4-drawer-group">
                <div className="lc4-mem-head">
                  <h2>分身记住的偏好</h2>
                  <span className="lc4-mem-count">{memory.preferences.length}</span>
                </div>
                {memory.preferences.length === 0 ? (
                  <p className="lc4-mem-empty">在对话里说「记住…」，分身就会自动写入这里。</p>
                ) : (
                  <ul className="lc4-mem-list">
                    {memory.preferences.map((pref) => (
                      <li key={pref} className="lc4-mem-row">
                        <span className="lc4-mem-text">{pref}</span>
                        <button
                          type="button"
                          className="lc4-mem-del"
                          onClick={() => onRemovePreference(pref)}
                          aria-label={`删除偏好：${pref}`}
                        >
                          <IconClose size={12} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="lc4-drawer-divider" />

              <div className="lc4-drawer-group">
                <div className="lc4-mem-head">
                  <h2>代聊底线 · 绝不越界</h2>
                  <span className="lc4-mem-count">{memory.boundaries.never.length}</span>
                </div>
                {memory.boundaries.never.length === 0 ? (
                  <p className="lc4-mem-empty">暂无自定义底线。</p>
                ) : (
                  <ul className="lc4-mem-list">
                    {memory.boundaries.never.map((rule) => (
                      <li key={rule} className="lc4-mem-row">
                        <span className="lc4-mem-text is-boundary">
                          <i className="lc4-amber-dot" aria-hidden="true" />
                          <span>{rule}</span>
                        </span>
                        <button
                          type="button"
                          className="lc4-mem-del"
                          onClick={() => onRemoveNeverRule(rule)}
                          aria-label={`删除底线：${rule}`}
                        >
                          <IconClose size={12} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Slide-Over Drawer 2: 上下文与 AI 接入 (Zero-Form Context + MCP) ── */}
      {drawer === 'connect' && (
        <div
          className="lc4-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="授权上下文与 AI 接入"
          onClick={() => setDrawer(null)}
        >
          <div className="lc4-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="lc4-drawer-head">
              <strong>上下文与连接</strong>
              <button
                type="button"
                className="lc4-modal-close"
                onClick={() => setDrawer(null)}
                aria-label="关闭抽屉"
              >
                <IconClose />
              </button>
            </div>

            <div className="lc4-drawer-body">
              <div className="lc4-ctx-list is-drawer">
                {CONTEXT_CHANNELS.map((ch) => {
                  const active = connectedChannels.includes(ch.key);
                  return (
                    <div key={ch.key} className="lc4-ctx-row is-drawer">
                      <div className="lc4-ctx-info">
                        <span className={`lc4-ctx-icon ${active ? 'is-active' : ''}`}>
                          <IconChannelGlyph channel={ch.key} />
                        </span>
                        <div className="lc4-ctx-copy">
                          <strong>{ch.label}</strong>
                          <span>{ch.purpose}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={active}
                        aria-label={`${active ? '断开' : '开启'} ${ch.label}`}
                        className={`lc4-switch ${active ? 'is-on' : ''}`}
                        onClick={() => onToggleChannel(ch.key)}
                      >
                        <span className="lc4-switch-thumb" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="lc4-drawer-divider" />

              <div className="lc4-drawer-group">
                <span className="lc4-drawer-sublabel">接入 Claude / ChatGPT (MCP)</span>
                <div className="lc4-mcp-collapse-bar">
                  <div className="lc4-mcp-segmented is-compact" role="tablist" aria-label="选择 AI 客户端">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mcpClient === 'claude'}
                      className={mcpClient === 'claude' ? 'is-active' : ''}
                      onClick={() => onChangeMcpClient('claude')}
                    >
                      <IconClaudeGlyph />
                      <span>Claude</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mcpClient === 'chatgpt'}
                      className={mcpClient === 'chatgpt' ? 'is-active' : ''}
                      onClick={() => onChangeMcpClient('chatgpt')}
                    >
                      <IconChatGptGlyph />
                      <span>ChatGPT</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    className="lc4-mini-pill-btn is-accent"
                    onClick={() => onCopyText(mcpSnippet, '已复制 MCP 配置')}
                  >
                    复制配置
                  </button>
                </div>
                <pre className="lc4-mcp-code is-compact">{mcpSnippet}</pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default MyTwinView;
