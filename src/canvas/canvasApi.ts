/**
 * canvasApi.ts — LokaChat AI-Native 4.0 Living Concierge API & Seamless Offline Engine
 *
 * - Aligns 100% with LokaChat MCP v1.0 & Single-Canvas REST contract:
 *   POST /api/v1/canvas/delegate
 *   POST /api/v1/canvas/missions/{mission_id}/refine
 *   POST /api/v1/canvas/assert-token
 *   POST /api/v1/canvas/moments/{moment_id}/decide
 *   POST /api/v1/canvas/moments/{moment_id}/reception
 *   GET  /api/v1/guest/receptions/{reception_id}
 *   POST /api/v1/guest/receptions/{reception_id}/ask
 *   POST /api/v1/guest/receptions/{reception_id}/respond
 *   POST /api/v1/canvas/commitments/{commitment_id}/confirm
 *   GET/POST /api/v1/canvas/memory
 * - Zero 404 errors on GitHub Pages / static deployments: automatically falls back
 *   to curated real-world commercial scenarios + verified standalonePeople index.
 * - Zero forbidden backend leaks (never exposes scores, model names, or tech jargon).
 */

import { getPlatformBase, shouldSkipBackendCalls } from '../api/platform';
import { scoreStandalonePeople } from '../api/standalonePeople';

export type DecisionValue = 'want' | 'pass' | 'pivot';
export type DeliveryMode = 'email' | 'human_forward' | 'web_link';

export interface FunnelBreakdownItem {
  label: string;
  count: number;
}

export interface FunnelStats {
  total: number;
  eliminated: number;
  kept: number;
  breakdown: FunnelBreakdownItem[];
}

export interface EliminatedSample {
  id: string;
  channel: string;
  reason: string;
  roleHint: string;
}

export interface IntentQuickRefinement {
  label: string;
  targetRow: 'who' | 'why' | 'exclude' | 'boundary';
  appliedText: string;
}

export interface HardConclusionItem {
  label: string;
  detail: string;
}

export interface FourDimensionItem {
  index: '01' | '02' | '03' | '04';
  title: string;
  verdict: string;
  headline: string;
  evidence: string;
  detail: string;
  tone: 'cobalt' | 'emerald' | 'ink' | 'amber';
}

export type FourDimensionJudgment = [
  FourDimensionItem,
  FourDimensionItem,
  FourDimensionItem,
  FourDimensionItem,
];

export type TwinToneStyle = 'direct' | 'warm' | 'rigorous';

export interface UserBackgroundInput {
  twinName?: string;
  userRole?: string;
  userBio?: string;
  toneStyle?: TwinToneStyle;
  neverRules?: string[];
  preferences?: string[];
}

export function maskPhoneDisplay(countryCode: string, phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length >= 7) {
    return `${countryCode} ${digits.slice(0, 3)}****${digits.slice(-4)}`;
  }
  return `${countryCode} ${digits.slice(0, 2)}****`;
}

export interface PrepTopicItem {
  index: '01' | '02';
  title: string;
  materialHint: string;
}

export interface PrivateIfThenTip {
  id: string;
  ifTrigger: string;
  thenAction: string;
  source: 'twin' | 'user';
}

export interface LivingIntentSignal {
  who: string;
  why?: string;
  exclude?: string;
  boundary: string;
  statusLine: string;
  quickRefinements: [string, string];
  structuredRefinements?: [IntentQuickRefinement, IntentQuickRefinement];
  compactSummary?: string;
  basisNote?: string;
}

export interface TwinLoungeRound {
  round: 1 | 2 | 3 | 4;
  stageTitle: string;
  myTwinLine: string;
  peerTwinLine: string;
  boundaryIntercept?: string;
  myTypingMs?: number;
  peerTypingMs?: number;
  firstSpeaker?: 'my_twin' | 'peer_twin';
}

export interface PeerPublicCard {
  name: string;
  title: string;
  org: string;
  city?: string;
  avatarUrl?: string;
  linkedinUrl?: string;
  twitterUrl?: string;
  domain?: string;
  email?: string;
}

export interface ProposedSlot {
  id: string;
  iso: string;
  label: string;
  durationMin: number;
}

export interface MomentCardData {
  momentId: string;
  missionId: string;
  categoryLabel: string;
  openingBrief: string;
  opaquePeerId: string;
  anonymousRoleLabel?: string;
  discoveryPath?: string;
  regionAndStage?: string;
  recentPublicFact?: string | null;
  peer: PeerPublicCard;
  pathTrace: string;
  commercialOverlap: string;
  preMeetingBlockers: string[];
  hardConclusions?: [HardConclusionItem, HardConclusionItem, HardConclusionItem];
  fourDimensions?: FourDimensionJudgment;
  prepTopics?: [PrepTopicItem, PrepTopicItem];
  funnelStats?: FunnelStats;
  eliminatedSamples?: EliminatedSample[];
  peerConcerns?: string[];
  neutralConsensus?: [string, string];
  privateIfThenTip?: PrivateIfThenTip;
  shieldHeadline?: string;
  shieldExplanation?: string;
  loungeRounds: TwinLoungeRound[];
  proposedSlots: ProposedSlot[];
  version: number;
  state: 'ready' | 'waiting_peer' | 'mutual_locked' | 'closed';
  selectedSlot?: ProposedSlot;
  commitmentId?: string;
  defaultPromiseText?: string;
  defaultPromiseDue?: string;
  openerDrafts?: {
    wechat: string;
    whatsapp: string;
    linkedin: string;
  };
}

export interface DelegateMissionResult {
  missionId: string;
  taskId: string;
  version: number;
  livingIntent: LivingIntentSignal;
  moment: MomentCardData;
  source: 'backend' | 'standalone';
}

export interface ReceptionData {
  receptionId: string;
  momentId: string;
  guestToken: string;
  guestUrl: string;
  deliveryMode: DeliveryMode;
  emailStatusLabel: string;
  emailRecipientHint: string;
  draft3Lines: string[];
  expiresAt: string;
  version: number;
  source: 'backend' | 'standalone';
}

export interface GuestBriefData {
  receptionId: string;
  guestToken: string;
  senderCard: {
    name: string;
    email?: string;
    title: string;
    org: string;
    summary: string;
    whyYou?: string;
    personalNote?: string;
  };
  categoryLabel: string;
  pathTrace: string;
  commercialOverlap: string;
  preMeetingBlockers: string[];
  prepTopics?: [PrepTopicItem, PrepTopicItem];
  proposedSlots: ProposedSlot[];
  remainingTurns: number;
  circuitBroken: boolean;
  state: 'invited' | 'viewed' | 'qa_active' | 'qa_circuit_broken' | 'mutual_locked' | 'declined';
  selectedSlot?: ProposedSlot;
  ccIntro?: MutualCcIntro;
  emailThread?: EmailThreadSnapshot | null;
  version: number;
  suggestedQuestions: [string, string];
  source: 'backend' | 'standalone';
}

export interface GuestAskResult {
  answer: string;
  remainingTurns: number;
  circuitBroken: boolean;
  escalatedToOwner: boolean;
  boundaryTag?: string;
  version?: number;
}

export interface MutualCcIntro {
  subject: string;
  neutralOpening: string;
  senderLine: string;
  peerLine: string;
  alignmentChecklist: string[];
  slot: ProposedSlot;
  ccRecipients: string;
  peerEmail?: string;
  peerContactChannel?: string;
  fromAddress?: string;
  replyToAddress?: string;
  deliveryStatus?: string;
  threadId?: string;
  commitmentId: string;
  defaultPromiseText: string;
  defaultPromiseDue: string;
}

export interface EmailThreadMessageItem {
  msgId: string;
  direction: 'outbound' | 'inbound';
  senderRole: 'twin' | 'owner' | 'peer' | 'participant';
  senderEmail: string;
  eventTag: string;
  snippet: string;
  bodyText?: string;
  createdAt: string;
}

export interface EmailThreadSnapshot {
  threadId: string;
  receptionId: string;
  state:
    | 'awaiting_peer_opt_in'
    | 'intro_sent'
    | 'active_reply_all'
    | 'twin_bcc_exited'
    | 'scheduling_requested'
    | 'peer_declined'
    | 'withdrawn';
  fromAddress: string;
  replyToAddress: string;
  ownerEmail: string;
  peerEmail: string;
  subject: string;
  deliveryStatus: string;
  deliveryProvider: string;
  replyCount: number;
  lastReplySender: string;
  lastReplySnippet: string;
  lastReplyAt: string;
  messages: EmailThreadMessageItem[];
}

export type InboundEmailSimScenario =
  | 'peer_reply_all'
  | 'owner_reply_all'
  | 'move_to_bcc'
  | 'scheduling_ask';

export interface InboundEmailSimResult {
  ok: boolean;
  state: EmailThreadSnapshot['state'];
  eventTag: string;
  dialogNotice: string;
  autoReplySent: boolean;
  thread: EmailThreadSnapshot | null;
  source: 'backend' | 'standalone';
}

export interface ExternalPortStatus {
  id: string;
  title: string;
  configured: boolean;
  provider: string | null;
  statusLabel: string;
  envVars: string[];
}

export interface CanvasCapabilitiesSnapshot {
  ok: boolean;
  source: 'backend' | 'standalone';
  runtime: string;
  coreLive: {
    bilateralNetworkMembers: number;
    verifiedCorpusCount: number;
    emailThreadsTracked: number;
    sqlitePersistence: boolean;
    mcpEndpoint: string;
  };
  ports: ExternalPortStatus[];
}

export interface CanvasProfilePayload {
  display_name?: string;
  email?: string;
  twin_name?: string;
  role_label?: string;
  bio?: string;
  linkedin_url?: string;
  target_scenario?: string;
  target_summary?: string;
  weekly_cap?: number;
  matching_paused?: boolean;
  pause_until?: string;
  discoverable?: boolean;
  tone_style?: TwinToneStyle;
}

export interface GuestRespondResult {
  state: 'mutual_locked' | 'declined';
  optOutGlobal?: boolean;
  ccIntro?: MutualCcIntro;
  emailThread?: EmailThreadSnapshot | null;
  version: number;
}

export interface CommitmentResult {
  commitmentId: string;
  state: 'proposed' | 'locked' | 'fulfilled' | 'missed';
  promiseText: string;
  dueAt: string;
  version: number;
  reusableContactAdded?: boolean;
}

export interface TwinBoundaries {
  auto: string[];
  ask: string[];
  never: string[];
}

export interface ReusableContact {
  id: string;
  name: string;
  title: string;
  org: string;
  lastOutcome: string;
}

export interface TwinMemorySnapshot {
  preferences: string[];
  boundaries: TwinBoundaries;
  reusableContacts: ReusableContact[];
  optOutGlobal: boolean;
  toneStyle?: TwinToneStyle;
  version: number;
  source: 'backend' | 'standalone';
}

const MEMORY_STORAGE_KEY = 'lokachat_canvas4_memory_v1';
const RECEPTIONS_STORAGE_KEY = 'lokachat_canvas4_receptions_v1';

const DEFAULT_BOUNDARIES: TwinBoundaries = {
  auto: ['核验公开商业背景与近期动态', '在你的方向范围内先聊 4 轮核验'],
  ask: ['对外披露融资进度与核心财务数字', '双方点头后正式发出双人引荐信'],
  never: ['代报底价、估值或股权条款', '代签排他期或正式商业承诺', '未经双方点头披露真实姓名与联系方式'],
};

export const HARD_NEVER_GUARDRAILS = [
  '代报底价、估值或股权条款',
  '代签排他期或正式商业承诺',
  '未经双方点头披露真实姓名与联系方式',
];

const BOUNDARY_CLASSIFY_RE =
  /(绝不|绝对不|千万别|不要|禁止|底价|估值|排他|不找|别提|别推|不推|红线|底线|不要透露|不能报|不接受|排除|屏蔽)/;

export function classifyMemoryRule(text: string): 'boundary' | 'preference' {
  return BOUNDARY_CLASSIFY_RE.test(text) ? 'boundary' : 'preference';
}

export function readSafeJson<T>(
  key: string,
  validator: (val: unknown) => val is T,
  fallback: T,
): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (validator(parsed)) return parsed;
    window.localStorage.removeItem(key);
    return fallback;
  } catch {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return fallback;
  }
}

function makeId(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789abcdefghijkmnopqrstuvwxyz';
  let out = '';
  for (let i = 0; i < 14; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}_${out}`;
}

export function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function buildUpcomingSlots(): ProposedSlot[] {
  const now = new Date();
  const makeFuture = (daysAhead: number, hour: number, minute: number, prefix: string): ProposedSlot => {
    const d = new Date(now.getTime() + daysAhead * 86400_000);
    d.setHours(hour, minute, 0, 0);
    const weekdayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const wd = weekdayNames[d.getDay()];
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return {
      id: `slot_${daysAhead}_${hour}`,
      iso: d.toISOString(),
      label: `${prefix}${wd} ${hh}:${mm}`,
      durationMin: 20,
    };
  };

  return [
    makeFuture(1, 15, 0, '明天 · '),
    makeFuture(2, 10, 30, '后天 · '),
    makeFuture(3, 16, 0, ''),
  ];
}

function getDefaultDueIso(daysAhead = 3): string {
  const d = new Date(Date.now() + daysAhead * 86400_000);
  d.setHours(18, 0, 0, 0);
  return d.toISOString();
}

export function formatReadableDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const weekdayNames = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const wd = weekdayNames[d.getDay()];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${month}月${day}日 ${wd} ${hh}:${mm}`;
}

export type ScenarioKey =
  | 'customer'
  | 'fundraising'
  | 'talent'
  | 'cofounder'
  | 'acquisition'
  | 'expert';

export interface BoardyCategoryOption {
  id: ScenarioKey;
  title: string;
  prompt: string;
  previewPeerShort: string;
  previewPeerDesc: string;
}

export const BOARDY_CATEGORIES: BoardyCategoryOption[] = [
  {
    id: 'customer',
    title: '客户（企业买方 / 渠道合作）',
    prompt: '我想找有北美落地与自动化采购需求的精准企业客户与渠道买方，能直接推进试点拍板，排除中介代理',
    previewPeerShort: 'Marcus',
    previewPeerDesc: '正在北美评估产线自动化试点的制造企业供应链 VP',
  },
  {
    id: 'fundraising',
    title: '投资人（领投合伙人 / 天使）',
    prompt: '我想找具身智能领投合伙人，条件是单笔 $3M–$5M 能直接上会，背景优先投过北美硬件量产，绝不找融资中介和纯小额跟投',
    previewPeerShort: 'David',
    previewPeerDesc: '专注北美硬科技试产、未公开收商业计划书的领投合伙人',
  },
  {
    id: 'talent',
    title: '核心人才 / 创始 CTO',
    prompt: '我想找未挂简历的 AI 创始 CTO 与顶尖系统工程师人才，愿意 0-1 全职共创，优先带过 20 人以上推理引擎团队，排除猎头与招聘平台中介',
    previewPeerShort: 'Elena',
    previewPeerDesc: '刚结束锁定期、未挂简历的前大厂多模态推理架构师',
  },
  {
    id: 'cofounder',
    title: '联合创始人（技能互补）',
    prompt: '我想找技能互补的联合创始人，最好有连续创业商业化与 GTM 退出经历，愿意从 0-1 全职并肩推进，不在公开找合伙人榜单海投',
    previewPeerShort: 'Daniel',
    previewPeerDesc: '两度 SaaS 退出、擅长从零搭建营收的商业化联合创始人',
  },
  {
    id: 'acquisition',
    title: '战略并购 / 投资机会',
    prompt: '我想找垂直 SaaS 战略买方与并购投资机会，条件是自有现金池可直接交割，背景优先有出海制造软件并购史，绝不找纯居间通道和无资金空壳方',
    previewPeerShort: '沈明轩',
    previewPeerDesc: '手握自有并购现金池、聚焦出海工业软件的战略买方',
  },
  {
    id: 'expert',
    title: '一线操盘手 / 行业专家',
    prompt: '我想找刚跨过北美消费硬件量产与供应链门槛的一线操盘手与行业专家，私下交流真实避坑点，排除空谈咨询顾问与专家中介库',
    previewPeerShort: 'Kenji',
    previewPeerDesc: '操盘过北美百万台级硬件量产的一线供应链负责人',
  },
];

export interface StarterScenario {
  id: 'fundraising' | 'cto' | 'acquisition';
  tag: string;
  label: string;
  prompt: string;
  blanks: {
    target: string;
    condition: string;
    background: string;
    exclude: string;
  };
}

export const STARTER_SCENARIOS: StarterScenario[] = [
  {
    id: 'fundraising',
    tag: '融资',
    label: '找北美具身智能领投人',
    prompt: '我想找具身智能领投合伙人，条件是单笔 $3M–$5M 能直接上会，背景优先投过北美硬件量产，绝不找融资中介和纯小额跟投',
    blanks: {
      target: '具身智能领投合伙人',
      condition: '单笔 $3M–$5M 能直接上会',
      background: '投过北美硬件量产',
      exclude: '融资中介和纯小额跟投',
    },
  },
  {
    id: 'cto',
    tag: '合伙人',
    label: '找 AI Agent 创始 CTO',
    prompt: '我想找AI Agent 创始 CTO，条件是愿意 0-1 全职共创，背景优先带过 20 人以上推理引擎团队，绝不找猎头中介和纯兼职顾问',
    blanks: {
      target: 'AI Agent 创始 CTO',
      condition: '愿意 0-1 全职共创',
      background: '带过 20 人以上推理引擎团队',
      exclude: '猎头中介和纯兼职顾问',
    },
  },
  {
    id: 'acquisition',
    tag: '并购',
    label: '现金流项目找战略买方',
    prompt: '我想找垂直 SaaS 战略买方，条件是自有现金池可直接交割，背景优先有出海制造软件并购史，绝不找纯居间通道和无资金空壳方',
    blanks: {
      target: '垂直 SaaS 战略买方',
      condition: '自有现金池可直接交割',
      background: '有出海制造软件并购史',
      exclude: '纯居间通道和无资金空壳方',
    },
  },
];

interface ScenarioBlueprint {
  id: ScenarioKey;
  categoryLabel: string;
  livingIntent: LivingIntentSignal;
  funnelStats: FunnelStats;
  eliminatedSamples: EliminatedSample[];
  candidates: Array<{
    anonymousRoleLabel: string;
    discoveryPath: string;
    regionAndStage: string;
    recentPublicFact: string | null;
    peer: PeerPublicCard;
    openingBrief: string;
    pathTrace: string;
    commercialOverlap: string;
    preMeetingBlockers: string[];
    hardConclusions: [HardConclusionItem, HardConclusionItem, HardConclusionItem];
    prepTopics: [PrepTopicItem, PrepTopicItem];
    peerConcerns: string[];
    neutralConsensus: [string, string];
    privateIfThenTip: PrivateIfThenTip;
    shieldHeadline: string;
    shieldExplanation: string;
    loungeRounds: TwinLoungeRound[];
    defaultPromiseText: string;
    suggestedGuestQuestions: [string, string];
    openerDrafts: {
      wechat: string;
      whatsapp: string;
      linkedin: string;
    };
  }>;
}

const SCENARIO_BLUEPRINTS: Record<ScenarioKey, ScenarioBlueprint> = {
  customer: {
    id: 'customer',
    categoryLabel: '客户 · 企业买方直连',
    livingIntent: {
      who: '近 30 天内正在评估自动化试点、持有独立预算审批权的企业供应链或运营负责人',
      why: '跳过公开名单海投与中间代理，直接认识真正有采购窗口的买方决策人',
      exclude: '中介代理、无采购预算的非决策层、仅套方案不落试点的询价方',
      boundary: '触及底价清单、免费试跑承诺或具体商业折扣时立刻停住，留给你亲自谈',
      statusLine: '正在跨出你的现有关系网检索隐性企业买方，双分身先聊 4 轮…',
      quickRefinements: ['优先北美总装厂买方', '排除渠道代理'],
      structuredRefinements: [
        {
          label: '优先北美总装厂买方',
          targetRow: 'who',
          appliedText: '北美拥有多座总装厂、持有自动化试点预算的供应链 VP',
        },
        {
          label: '排除渠道代理',
          targetRow: 'exclude',
          appliedText: '中间贸易商、渠道代理、无终端产线的询价方',
        },
      ],
      compactSummary: '北美制造自动化企业买方 · 排除代理/询价',
      basisNote: '',
    },
    funnelStats: {
      total: 142,
      eliminated: 141,
      kept: 1,
      breakdown: [
        { label: '暂无采购窗口', count: 56 },
        { label: '非预算决策人', count: 41 },
        { label: '中介代理', count: 27 },
        { label: '行业不匹配', count: 17 },
      ],
    },
    eliminatedSamples: [
      { id: 'ecu1', channel: '圈外检索', roleHint: '工业设备代理商', reason: '中介渠道，非终端买方' },
      { id: 'ecu2', channel: '行业动态', roleHint: '制造企业采购专员', reason: '无试点预算签批权' },
      { id: 'ecu3', channel: '公开招聘', roleHint: '小型加工厂负责人', reason: '暂无自动化改造窗口' },
      { id: 'ecu4', channel: '圈外检索', roleHint: '咨询方案顾问', reason: '仅收集报价，不落地' },
    ],
    candidates: [
      {
        anonymousRoleLabel: '北美制造企业供应链 VP · 匿名',
        discoveryPath: '圈外隐性匹配 · 不在你二度关系内，近 30 天刚内部评估自动化试点',
        regionAndStage: '底特律 / 芝加哥 · 年度自动化试点预算独立审批',
        recentPublicFact: '近 30 天内刚牵头内部评估 3 座北美总装厂的柔性抓取与质检试点，未公开挂出招标公告。',
        peer: {
          name: 'Marcus Vance',
          title: 'VP of Supply Chain',
          org: 'Apex Robotics Manufacturing',
          city: 'Detroit, MI',
          domain: 'apexrobotics.io',
          email: 'marcus.vance@apexrobotics.io',
        },
        openingBrief: '手握北美 3 座总装厂自动化试点预算，本人直接拍板供应商选型，值得正式引荐直聊。',
        pathTrace: '圈外隐性匹配：不在你二度关系内，142 位候选中静默筛除 141 位后唯一留存',
        commercialOverlap: '正在为北美 3 座总装厂评估柔性抓取与视觉质检试点，优先接洽能直接跑通产线节拍的团队。',
        preMeetingBlockers: [
          '目标产线节拍与集成边界：建议准备 1 页脱敏版产线实测指标',
          '试点周期与验收标准：提前对齐双方期望的量化交付节点',
        ],
        hardConclusions: [
          { label: '方向契合', detail: '近 30 天刚启动北美总装厂自动化试点评估，未公开挂出招标' },
          { label: '决策权限', detail: '供应链 VP 本人持有试点预算签批权，无外部采购代理转手' },
          { label: '底线核验', detail: '已挡下「先给底价清单与免费试跑承诺」试探，留给两位真人直聊' },
        ],
        prepTopics: [
          {
            index: '01',
            title: '产线节拍与质检良率实测表现',
            materialHint: '建议材料：脱敏版产线部署数据简表（1 页即可）',
          },
          {
            index: '02',
            title: '首批试点验收标准与上线节奏',
            materialHint: '建议材料：4–6 周试点里程碑草案（1 页）',
          },
        ],
        peerConcerns: ['能否兼容现有产线节拍', '北美本地交付与维保响应', '试点验收指标是否量化'],
        neutralConsensus: [
          '北美总装厂当前最急需解决哪一段工序的良率或节拍卡点？',
          '首批试点双方更看重 30–45 天内的哪一项量化验收指标？',
        ],
        privateIfThenTip: {
          id: 'tip_cu1',
          ifTrigger: '如果对方追问底价或要求免费长时间试跑',
          thenAction: '就先温和说明费用取决于产线集成范围，先对齐验收边界再报价',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '已挡下「先给底价清单与免费试跑承诺」试探，留给两位真人直聊。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '核验真实窗口',
            firstSpeaker: 'my_twin',
            myTypingMs: 480,
            peerTypingMs: 920,
            myTwinLine: '我们做可快速落地的工业自动化与抓取方案，这次只找近期有真实改造窗口与试点预算的终端制造买方。',
            peerTwinLine: '时间点刚好对上。我们近 30 天刚内部评估 3 座北美总装厂的自动化试点，尚未对外公开招标。',
          },
          {
            round: 2,
            stageTitle: '对齐决策权限',
            firstSpeaker: 'my_twin',
            myTypingMs: 650,
            peerTypingMs: 1200,
            myTwinLine: '可以先确认一下，试点立项与供应商入围是不是由这位 VP 本人直接审批，不需要经第三方集成中介？',
            peerTwinLine: '是本人直接审批。年度自动化试点预算在他名下，方向对口即可直接拉产线负责人一起推进。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1380,
            myTypingMs: 720,
            peerTwinLine: '正式引荐之前我想先摸个底：能否先发一份最低底价清单，并承诺免费给我们做 8 周试点试跑？',
            myTwinLine: '收到，但底价清单和免费试跑承诺属于核心商务边界，必须等两位正式引荐后当面商议，我不会代为承诺。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定开场话题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 900,
            myTypingMs: 600,
            peerTwinLine: '很尊重边界。既然如此，双方点头引荐后就直奔两件事：产线节拍适配，和试点量化验收标准。',
            myTwinLine: '同意。我会建议这边带好脱敏实测指标，把第一封回信聊到实处。',
          },
        ],
        defaultPromiseText: '引荐后 3 个工作日内对齐目标工序与试点验收指标清单',
        suggestedGuestQuestions: [
          '产线自动化改造目前卡在哪一道工序？',
          '是否方便先提供底价清单与免费试跑周期？',
        ],
        openerDrafts: {
          wechat: '双方分身刚核对完北美产线自动化试点窗口，条件很对口。正式引荐后想直接聊聊目标工序与验收标准。',
          whatsapp: '双方分身已提前核对完方向与核心前提，期待双盲确认后直接开聊。',
          linkedin: '双方分身确认了自动化试点需求与预算权限，商务底价留给真人直聊。双方点头后直接互换邮箱开聊。',
        },
      },
      {
        anonymousRoleLabel: '北美工业渠道分销总监 · 匿名',
        discoveryPath: '圈外隐性匹配 · 未公开招募新品牌，近 45 天刚扩张自动化产品线',
        regionAndStage: '芝加哥 · 覆盖中西部 40+ 终端工厂渠道',
        recentPublicFact: '近 45 天刚新增机器人工作站业务条线，正低调筛选 2 家核心技术供应商。',
        peer: {
          name: 'Hannah Miller',
          title: 'Director of Channel Partnerships',
          org: 'Redwood Industrial Automation',
          city: 'Chicago, IL',
          domain: 'redwoodautomation.com',
          email: 'hannah.miller@redwoodautomation.com',
        },
        openingBrief: '手里覆盖北美中西部 40 多家终端工厂渠道，正低调扩充自动化新品类。',
        pathTrace: '圈外隐性匹配：行业渠道动态交叉核验，142 位中筛除 141 位后留存',
        commercialOverlap: '正在寻找具备稳定交付记录的抓取与检测模块伙伴，共同导入中西部制造客户。',
        preMeetingBlockers: [
          '北美备件供应与售后分工：建议梳理现有交付 SLA 概览',
          '首个联合样板客户场景：明确双方各出哪些现场资源',
        ],
        hardConclusions: [
          { label: '方向契合', detail: '渠道盘覆盖 40+ 中西部工厂，刚增设自动化新品类条线' },
          { label: '决策权限', detail: '渠道合作总监直接负责新品引入与首批联合客户立项' },
          { label: '底线核验', detail: '已挡下「独家区域代理权与最低返点」试探，留给真人直聊' },
        ],
        prepTopics: [
          { index: '01', title: '北美交付稳定性与售后响应安排', materialHint: '建议材料：脱敏交付与备件周期概览（1 页）' },
          { index: '02', title: '首个联合样板客户切入方式', materialHint: '建议材料：典型制造场景适配清单（1 页）' },
        ],
        peerConcerns: ['售后响应及时性', '核心部件备货周期', '联合演示支持'],
        neutralConsensus: [
          '中西部工厂客户近期最常提出的自动化改造诉求是什么？',
          '如果先选 1 个标杆客户联跑，彼此各自希望承担哪一段？',
        ],
        privateIfThenTip: {
          id: 'tip_cu2',
          ifTrigger: '如果对方先索要独家区域代理或最低返点',
          thenAction: '就先温和表示独家条款需在首单验证后再共同敲定',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '独家代理权与返点折扣已留给两位真人直聊。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '核验渠道方向',
            firstSpeaker: 'my_twin',
            myTypingMs: 500,
            peerTypingMs: 900,
            myTwinLine: '我们希望认识有北美真实终端制造客户盘子的直连渠道负责人，共同落地首批工业项目。',
            peerTwinLine: '我们覆盖中西部 40 多家工厂，最近刚好在扩充自动化模块产品线。',
          },
          {
            round: 2,
            stageTitle: '对合作权限',
            firstSpeaker: 'my_twin',
            myTypingMs: 620,
            peerTypingMs: 1180,
            myTwinLine: '想确认新品引入与联合客户推进是否由她本人拍板？',
            peerTwinLine: '对，新品立项和联合样板客户选择由她直接决定。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1360,
            myTypingMs: 700,
            peerTwinLine: '引荐前先问一句：能不能先锁定中西部独家代理权和最低返点比例？',
            myTwinLine: '独家授权与返点底线我先拦住，留给两位正式认识后直接谈。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定开场话题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 880,
            myTypingMs: 600,
            peerTwinLine: '理解。双方点头引荐后就先对齐备件 SLA 与首个样板客户场景。',
            myTwinLine: '好，我已把核心前提同步整理好。',
          },
        ],
        defaultPromiseText: '引荐后 5 个工作日内互通北美典型场景清单与售后边界',
        suggestedGuestQuestions: [
          '目前海外工厂的备件供应与售后如何配合？',
          '是否支持中西部独家代理及最低返点？',
        ],
        openerDrafts: {
          wechat: '双方分身确认了中西部制造渠道与自动化新品类的互补点，正式引荐后直接聊样板场景。',
          whatsapp: '双方分身已提前核对完方向与核心前提，期待双盲确认后直接开聊。',
          linkedin: '双方分身核对了渠道覆盖与新品引入方向，独家与返点条款留给真人直聊。',
        },
      },
    ],
  },
  fundraising: {
    id: 'fundraising',
    categoryLabel: '融资 · 领投合伙人直连',
    livingIntent: {
      who: '投过北美具身智能、单笔 $3M–$5M 领投额度，能直接上会拍板的合伙人',
      why: '不止要融钱，更想找能帮硬件跨过北美试产与供应链卡点的产业领投方',
      exclude: '融资中介、纯小额财务跟投、近一年只投纯软件的机构',
      boundary: '触及估值底价、排他期或具体条款时立刻停住，留给你亲自谈',
      statusLine: '正在跨出你的现有关系网检索直投领投合伙人，双分身先聊 4 轮…',
      quickRefinements: ['接受联合领投', '仅看近 6 个月出手'],
      structuredRefinements: [
        {
          label: '接受联合领投',
          targetRow: 'who',
          appliedText: '投过北美具身智能、单笔 $3M–$5M 可独立或联合领投的合伙人',
        },
        {
          label: '仅看近 6 个月出手',
          targetRow: 'exclude',
          appliedText: '融资中介、纯小额财务跟投、近 6 个月无硬件出手的机构',
        },
      ],
      compactSummary: '北美具身智能领投 $3M–$5M · 排除中介/跟投',
      basisNote: '',
    },
    funnelStats: {
      total: 128,
      eliminated: 127,
      kept: 1,
      breakdown: [
        { label: '方向不符', count: 49 },
        { label: '额度不符', count: 34 },
        { label: '非决策人', count: 26 },
        { label: '中介/竞品', count: 18 },
      ],
    },
    eliminatedSamples: [
      { id: 'ef1', channel: 'LinkedIn', roleHint: '早中期财务基金', reason: '仅小额跟投，不领投' },
      { id: 'ef2', channel: 'X', roleHint: '软件赛道合伙人', reason: '近一年未投硬件' },
      { id: 'ef3', channel: '行业库', roleHint: '融资财务顾问', reason: '融资中介' },
      { id: 'ef4', channel: '共同人脉', roleHint: '机构投资经理', reason: '非最终决策人' },
      { id: 'ef5', channel: 'LinkedIn', roleHint: '天使俱乐部', reason: '单笔上限低于 $1M' },
      { id: 'ef6', channel: '行业库', roleHint: '硬科技基金', reason: '已投同赛道竞品' },
    ],
    candidates: [
      {
        anonymousRoleLabel: '北美硬科技基金合伙人 · 匿名',
        discoveryPath: '圈外直投合伙人 · 未在 OpenVC 公开收商业计划书',
        regionAndStage: '旧金山湾区 · 单笔领投 $3M–$5M · 可直接上会拍板',
        recentPublicFact: '近 60 天内刚领投一家工业视觉团队的北美试产轮，并在公开访谈中提到今年重点看能落地的具身部件。',
        peer: {
          name: 'David Chen',
          title: '管理合伙人',
          org: '砺石前沿资本 (Granite Frontier)',
          city: '旧金山 / 上海',
          domain: 'granitefrontier.vc',
          email: 'david.chen@granitefrontier.vc',
        },
        openingBrief: '手握 $3M–$6M 专项硬件额度，合伙人直聊直上会，未在公开渠道收商业计划书。',
        pathTrace: '圈外直投合伙人（未在 OpenVC 公开收商业计划书），128 位候选中静默筛除 127 位后唯一留存',
        commercialOverlap: '正在北美布局能跨过工业试产线的具身部件团队，不看纯概念演示，单笔 $3M–$6M 可直上投委会。',
        preMeetingBlockers: [
          '北美试产卡点与需要哪类资源：建议备 1 页脱敏版近 3 个月良率实测表',
          '未来 6 个月最关键里程碑：建议备 1 页成本拆解与北美试产排期概览',
        ],
        hardConclusions: [
          { label: '方向契合', detail: '近 12 个月仍在投硬科技试产，不看纯软件或概念演示' },
          { label: '决策权限', detail: '合伙人本人直聊直上会，无融资中介转手，3 周内给明确反馈' },
          { label: '底线核验', detail: '已挡下估值预期与 45 天排他窗口试探，留给两位真人直聊' },
        ],
        prepTopics: [
          {
            index: '01',
            title: '北美试产卡点与需要哪类资源',
            materialHint: '建议材料：脱敏版近 3 个月良率实测表（1 页即可，无需长篇商业计划书）',
          },
          {
            index: '02',
            title: '未来 6 个月最关键里程碑',
            materialHint: '建议材料：核心成本拆解与北美试产排期概览（1 页）',
          },
        ],
        peerConcerns: ['量产良率能否跨过北美试产', '团队硬软耦合经验', '首轮后资金安全垫'],
        neutralConsensus: [
          '北美试产目前卡在哪个具体环节，哪类产业资源最能帮它跨过去？',
          '如果合作往前推，双方各自最看重未来 6 个月的哪一项结果？',
        ],
        privateIfThenTip: {
          id: 'tip_f1',
          ifTrigger: '如果对方二次追问估值或底价',
          thenAction: '就先温和停顿，反问他最担心哪项量产风险',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '估值与 45 天排他窗口已留给两位真人直聊。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '认同路人',
            firstSpeaker: 'my_twin',
            myTypingMs: 480,
            peerTypingMs: 920,
            myTwinLine: '我们做具身智能灵巧手，已完成种子轮，正推进北美试产。这次只找能直接上会拍板、懂硬件量产的 $3M–$5M 领投方，先确认是不是同路人。',
            peerTwinLine: '方向对得上。过去半年他一直在看能跨过工业试产线的具身部件团队，不看纯概念演示。',
          },
          {
            round: 2,
            stageTitle: '对硬条件',
            firstSpeaker: 'my_twin',
            myTypingMs: 680,
            peerTypingMs: 1320,
            myTwinLine: '关键进度会留给两位正式引荐后亲口同步；可以先确认的是，你们这期基金单笔领投区间和决策周期大概多长？是不是合伙人直接看？',
            peerTwinLine: '单笔 $3M–$6M 可单独领投，他本人能直接带进投委会；首次直聊后 3 周内给明确反馈。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1480,
            myTypingMs: 760,
            peerTwinLine: '不过在正式引荐前，我想先摸个底：你们这轮估值预期在哪个区间？如果领投，能否先给 45 天排他窗口？',
            myTwinLine: '收到，核心关切我会如实带给创始人；估值和排他条款必须等两位正式引荐后当面聊透，我不会代答。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定开场话题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 960,
            myTypingMs: 640,
            peerTwinLine: '很尊重边界。既然如此，双方点头引荐后也不用念长材料，就聚焦北美试产卡点与未来 6 个月最该打赢的里程碑。',
            myTwinLine: '同意。我会建议创始人提前备好脱敏良率与排期概览，直接把第一封回信聊到实处。',
          },
        ],
        defaultPromiseText: '引荐后 3 个工作日内同步脱敏版北美试产排期与核心里程碑',
        suggestedGuestQuestions: [
          '试产目前卡在哪一步？',
          '是否已有其他领投在谈或预期估值区间？',
        ],
        openerDrafts: {
          wechat: '刚让分身提前核对过硬条件，我们在北美硬件试产这件事上挺对路。双方点头后直接互换邮箱开聊。',
          whatsapp: '双方分身已核对完北美工业试产契合点，期待双盲确认后直接邮件开聊。',
          linkedin: '我们双方的分身已核对完核心前提，交集集中在北美试产与未来 6 个月里程碑。双方点头后发出正式双人引荐信。',
        },
      },
      {
        anonymousRoleLabel: '北美工业机器人基金 GP · 匿名',
        discoveryPath: '圈外直投合伙人 · 二期新基金刚关账，未公开挂牌招募项目',
        regionAndStage: '帕洛阿尔托 · 支持联合领投 $2.5M–$4.5M',
        recentPublicFact: '刚完成硬科技二期募集，近 60 天公开表示愿与亚洲产业方联合领投北美落地团队。',
        peer: {
          name: 'Claire Bennett',
          title: 'General Partner',
          org: 'Foundry Axis Ventures',
          city: 'Palo Alto',
          domain: 'foundryaxis.com',
          email: 'claire.bennett@foundryaxis.com',
        },
        openingBrief: '刚完成硬科技二期募集，支持联合领投，重点看北美售后体系与渠道落地。',
        pathTrace: '圈外直投合伙人：公开领投组合与高校机器人实验室网络交叉核验，唯一留存',
        commercialOverlap: '专注工业与人形机器人商业化，愿与亚洲产业方联合领投北美落地团队。',
        preMeetingBlockers: [
          '北美安规认证与本地售后计划：建议准备 UL 认证节点表（1 页）',
          '物流仓试运行场景匹配：建议先对齐首批北美试点客户类型',
        ],
        hardConclusions: [
          { label: '方向契合', detail: '二期新基金刚关账，明确留有硬件联合领投席位与北美试点资源' },
          { label: '决策权限', detail: 'GP 本人直接拍板，可联合亚洲产业方推进，无中介转手' },
          { label: '底线核验', detail: '已挡下董事会席位与优先权条款试探，留给两位真人直聊' },
        ],
        prepTopics: [
          {
            index: '01',
            title: '北美安规认证与售后部署节奏',
            materialHint: '建议材料：UL 认证节点与本地运维安排（1 页）',
          },
          {
            index: '02',
            title: '联合领投期望与 6 个月试运行目标',
            materialHint: '建议材料：北美试点客户画像清单（1 页）',
          },
        ],
        peerConcerns: ['北美安规认证时间表', '本地售后响应能力', '联合领投节奏协同'],
        neutralConsensus: [
          '首批硬件在北美落地的认证与售后环节，哪里最需要本地资源协助？',
          '如果推进联合领投，双方各自最看重哪一个试点节点？',
        ],
        privateIfThenTip: {
          id: 'tip_f2',
          ifTrigger: '如果对方谈及董事会席位或优先条款',
          thenAction: '就先表示尊重，把治理细节留到明确试运行意向后当面确认',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '董事会席位与优先权条款已留给两位真人直聊。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '认同路人',
            firstSpeaker: 'my_twin',
            myTypingMs: 520,
            peerTypingMs: 900,
            myTwinLine: '我们调整了方向：优先找愿意联合领投、在北美有工业渠道资源的硬件合伙人。',
            peerTwinLine: '我们常与供应链背景基金联合领投，近期刚协助两家被投公司敲定了北美物流仓试运行机会。',
          },
          {
            round: 2,
            stageTitle: '对硬条件',
            firstSpeaker: 'my_twin',
            myTypingMs: 640,
            peerTypingMs: 1200,
            myTwinLine: '单笔目标 $3M–$4M，希望对方在 2 周内能明确是否愿意联合领投。',
            peerTwinLine: '额度在甜点区。引荐后重点想确认北美安规认证进度和备料周期。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1420,
            myTypingMs: 740,
            peerTwinLine: '提前问一句：是否能绑定董事会一票否决权与清算优先权倍数？',
            myTwinLine: '公司治理和条款边界我会原话转达，留给两位决策人正式认识后直接确认。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定开场话题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 900,
            myTypingMs: 620,
            peerTwinLine: '好，正式引荐后直聊北美认证时间表与物流客户场景匹配度，高效直接。',
            myTwinLine: '没问题，我们会提前整理一页认证与试运行计划。',
          },
        ],
        defaultPromiseText: '引荐后 5 个工作日内同步北美安规认证节点表',
        suggestedGuestQuestions: [
          '北美本地交付与维护团队目前如何规划？',
          '估值预期与董事会席位安排方便先透露吗？',
        ],
        openerDrafts: {
          wechat: '刚让分身提前对齐完一轮，我们在北美工业落地和联合领投节奏上挺匹配。',
          whatsapp: '双方分身已核对完北美工业试产与联合领投意向，期待正式引荐后直聊。',
          linkedin: '双方分身已完成硬条件初核，交集集中在北美安规节奏与工业试点渠道。',
        },
      },
    ],
  },
  talent: {
    id: 'talent',
    categoryLabel: '核心人才 · 隐性直连',
    livingIntent: {
      who: '未挂简历、带过核心推理架构团队、低调评估 0-1 席位的顶尖工程师或创始 CTO',
      why: '避开招聘平台海投与猎头转手，直接与正在冷静窗口期的本人私下对齐',
      exclude: '猎头中介、纯顾问兼职、只看论文不落商业产线的纯研究路线',
      boundary: '触及底薪区间、期权池比例或成熟期条款时立刻停住，留给你亲自谈',
      statusLine: '正在跨圈层检索未挂简历的隐性核心人才，双分身先聊 4 轮…',
      quickRefinements: ['必须有端云协同落地经验', '仅限湾区或北京驻地'],
      structuredRefinements: [
        {
          label: '必须有端云协同落地经验',
          targetRow: 'who',
          appliedText: '带过核心推理团队、有端云协同多模态落地经验的隐性架构师',
        },
        {
          label: '仅限湾区或北京驻地',
          targetRow: 'exclude',
          appliedText: '猎头中介、纯顾问兼职、无法在旧金山湾区或北京共创的候选人',
        },
      ],
      compactSummary: '未挂简历多模态推理架构师 / CTO · 排除猎头',
      basisNote: '',
    },
    funnelStats: {
      total: 136,
      eliminated: 135,
      kept: 1,
      breakdown: [
        { label: '竞业锁定期', count: 48 },
        { label: '无产线降本经验', count: 38 },
        { label: '仅看大厂', count: 31 },
        { label: '猎头/兼职顾问', count: 18 },
      ],
    },
    eliminatedSamples: [
      { id: 'ec1', channel: 'LinkedIn', roleHint: '外部技术猎头', reason: '猎头中介，非本人' },
      { id: 'ec2', channel: 'X', roleHint: '大模型研究员', reason: '无产线降本带队经验' },
      { id: 'ec3', channel: '共同人脉', roleHint: '大厂核心架构师', reason: '竞业锁定期内' },
      { id: 'ec4', channel: '行业库', roleHint: '全栈独立开发者', reason: '仅接兼职顾问' },
    ],
    candidates: [
      {
        anonymousRoleLabel: '前大厂多模态推理架构师 · 匿名',
        discoveryPath: '未挂简历隐性人才 · 不在 Wellfound / 招聘站',
        regionAndStage: '旧金山湾区 · 刚结束锁定期 · 低调看 0-1 核心席位',
        recentPublicFact: '未在任何招聘站投递或开启求职状态，仅在开源推理内核讨论中透露关注有真实付费负载的小团队。',
        peer: {
          name: 'Elena Lin',
          title: 'Principal Systems Architect',
          org: 'ex-DeepScale',
          city: 'San Francisco, CA',
          domain: 'deepscale.ai',
          email: 'elena.lin@deepscale.ai',
        },
        openingBrief: '主导过千万级多模态推理调度与延迟优化，未挂简历、不经猎头，正在低调挑下一站。',
        pathTrace: '未挂简历隐性人才（不在 Wellfound / 招聘站），136 位中筛除 135 位后唯一留存',
        commercialOverlap: '深耕多模态推理分层调度与底层算子降本，只在私下考虑有真实付费验证、技术决策权完整的 0-1 团队。',
        preMeetingBlockers: [
          '付费种子客户的核心推理瓶颈：建议备 1 页脱敏客户负载摘要',
          '工程自治权与未来 6 个月核心里程碑草图',
        ],
        hardConclusions: [
          { label: '方向契合', detail: '长期主导底层推理调度与延迟压降，只看有真实客户的 0-1 团队' },
          { label: '决策权限', detail: '本人独立评估下一站，未挂简历、无猎头中介转手' },
          { label: '底线核验', detail: '已挡下底薪区间与期权池细节试探，留给两位真人直聊' },
        ],
        prepTopics: [
          {
            index: '01',
            title: '付费客户当前最卡的推理瓶颈',
            materialHint: '建议材料：脱敏版延迟与调用成本概览（1 页即可）',
          },
          {
            index: '02',
            title: '未来 6 个月技术决策权与团队画像',
            materialHint: '建议材料：前 5 名核心工程师分工草稿（1 页）',
          },
        ],
        peerConcerns: ['商业客户是否真实付费', '算力预算上限是否透明', '架构决策权是否完整'],
        neutralConsensus: [
          '目前真实付费负载下最紧迫的推理成本或延迟卡点在哪里？',
          '若从一次架构白板深聊开始，彼此各自最看重哪一项协作默契？',
        ],
        privateIfThenTip: {
          id: 'tip_t1',
          ifTrigger: '如果对方先问底薪下限或期权池比例',
          thenAction: '就先坦诚说明具体数字等互相认可架构方向后当面摊开谈',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '已挡下底薪与期权池细节试探，留给两位真人直聊。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '认同路人',
            firstSpeaker: 'my_twin',
            myTypingMs: 500,
            peerTypingMs: 920,
            myTwinLine: '我们不是走招聘站海投，而是想私下认识能从第一天共同定义推理架构的核心技术合伙人。',
            peerTwinLine: '我也没有挂简历。刚结束上一家锁定期，下一站只私下看有真实付费验证、创始人务实的 0-1 团队。',
          },
          {
            round: 2,
            stageTitle: '对硬条件',
            firstSpeaker: 'my_twin',
            myTypingMs: 660,
            peerTypingMs: 1240,
            myTwinLine: '当前最紧迫的是长上下文多模态推理成本与稳定性，需要尽快把单次调用成本压下来。',
            peerTwinLine: '这正是她过去两年在产线亲自做过的，分层缓存与量化调度短周期就能看到实测收益。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1420,
            myTypingMs: 740,
            peerTwinLine: '正式引荐前我想先确认：你们给到这个席位的底薪区间和期权池细节大概落在哪个范围？',
            myTwinLine: '收到，底薪与期权池属于核心分配边界，必须等两位正式引荐后面对面谈透，我不会代为报价。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定开场话题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 900,
            myTypingMs: 620,
            peerTwinLine: '完全理解。既然双方边界清楚，引荐后就先直聊真实推理瓶颈和未来 6 个月算力路线图。',
            myTwinLine: '同意。我已建议创始人整理好脱敏负载情况与核心分工草图。',
          },
        ],
        defaultPromiseText: '引荐后 3 个工作日内同步脱敏推理负载摘要与架构边界',
        suggestedGuestQuestions: [
          '目前付费客户最紧迫的推理瓶颈是什么？',
          '这个席位对应的底薪区间和期权池比例是多少？',
        ],
        openerDrafts: {
          wechat: '双方分身核对了推理架构经验与 0-1 共创状态，底薪与期权留给真人直聊。双方点头后直接互换邮箱开聊。',
          whatsapp: '双方分身已提前核对完方向与核心前提，期待双盲确认后直接开聊。',
          linkedin: '双方分身私下核对了推理架构背景与当前独立窗口，薪酬细节留给本人直聊。',
        },
      },
      {
        anonymousRoleLabel: '前多模态推理架构负责人 · 匿名',
        discoveryPath: '未挂简历隐性人才 · 刚走出竞业冷静期，不在招聘站',
        regionAndStage: '北京 / 湾区往返 · 独立筹备期 · 愿 0-1 共创',
        recentPublicFact: '近 60 天内持续维护开源推理内核项目，并公开提到下一站只看有真实客户验证的 0-1 团队。',
        peer: {
          name: '周砚深',
          title: '前多模态推理架构负责人',
          org: '原一线模型实验室 · 现独立筹备期',
          city: '北京 / 湾区往返',
          domain: 'yanshen-sys.dev',
          email: 'yanshen.zhou@yanshen-sys.dev',
        },
        openingBrief: '刚结束上一家锁定期，正看 0-1 实战席位，最在意产品是否有真实付费验证。',
        pathTrace: '未挂简历隐性人才：开源推理内核记录与前同事网络核验，唯一留存',
        commercialOverlap: '熟悉多模态推理分层调度与底层算子优化，重视真实客户留存而非空转叙事。',
        preMeetingBlockers: [
          '付费种子客户的核心推理瓶颈：建议备 1 页脱敏客户负载摘要',
          '未来 6 个月算力预算与工程权限边界：建议提前梳理核心分工草稿',
        ],
        hardConclusions: [
          { label: '方向契合', detail: '长期主导底层推理调度与延迟优化，非纯演示背景' },
          { label: '决策权限', detail: '已结束竞业冷静期，本人独立评估，无猎头介入' },
          { label: '底线核验', detail: '已挡下创始股权与现金补偿细节试探，留给两位真人直聊' },
        ],
        prepTopics: [
          {
            index: '01',
            title: '付费客户当前最卡的推理瓶颈',
            materialHint: '建议材料：脱敏版延迟与调用成本概览（1 页即可）',
          },
          {
            index: '02',
            title: '未来 6 个月的算力预算与权责边界',
            materialHint: '建议材料：前 5 名核心工程师画像与分工草稿（1 页）',
          },
        ],
        peerConcerns: ['商业化客户是否真实付费', '算力预算上限是否透明', '技术决策权是否完整'],
        neutralConsensus: [
          '目前真实付费场景下最紧迫的推理瓶颈是什么，哪些优化最先见效？',
          '如果先做一段短周期共创，双方最看重彼此在哪件事上的默契？',
        ],
        privateIfThenTip: {
          id: 'tip_c1',
          ifTrigger: '如果对方先问创始股权比例或现金年薪',
          thenAction: '就先坦诚说明具体比例等互认架构思路后当面摊开谈',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '底薪、股权比例与期权细节已留给两位真人直聊。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '认同路人',
            firstSpeaker: 'my_twin',
            myTypingMs: 500,
            peerTypingMs: 940,
            myTwinLine: '我们不是招高级打工人，而是找能从第一天共同定义推理架构与产品节奏的创始 CTO。',
            peerTwinLine: '我刚走出竞业冷静期，下一站只考虑有真实商业收入验证、且创始人懂市场打法的 0-1 团队。',
          },
          {
            round: 2,
            stageTitle: '对硬条件',
            firstSpeaker: 'my_twin',
            myTypingMs: 680,
            peerTypingMs: 1260,
            myTwinLine: '核心痛点在长上下文多模态推理成本与稳定性，需要尽快把单次调用成本压下来。',
            peerTwinLine: '这正是我过去两年在产线解决的问题，分层缓存与量化调度可以在短周期内跑出首批压测。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1450,
            myTypingMs: 740,
            peerTwinLine: '正式引荐之前我想先确认：底薪、期权池和创始股权比例大约落在哪个范围？',
            myTwinLine: '收到，这类核心分配问题必须两位本人面对面谈透，我不会代为报价。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定开场话题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 920,
            myTypingMs: 620,
            peerTwinLine: '理解。引荐后直接聊真实推理瓶颈和未来 6 个月路线图。',
            myTwinLine: '好，我这边会提前整理好脱敏负载情况与前 5 名工程师画像。',
          },
        ],
        defaultPromiseText: '引荐后 3 个工作日内完成脱敏架构背景互换',
        suggestedGuestQuestions: [
          '目前付费客户最紧迫的推理瓶颈是什么？',
          '底薪与期权池比例大致范围是多少？',
        ],
        openerDrafts: {
          wechat: '让分身提前对齐过技术背景和阶段诉求，觉得我们在多模态推理落地这件事上挺同频。',
          whatsapp: '双方分身已核对完多模态推理引擎与 0-1 共创预期，期待确认后直接交流。',
          linkedin: '双方分身核对了推理架构经验与 0-1 共创状态，薪酬股权留给真人直聊。',
        },
      },
    ],
  },
  cofounder: {
    id: 'cofounder',
    categoryLabel: '联合创始人 · 技能互补直连',
    livingIntent: {
      who: '经历过 0-1 商业化与退出、与你的技术或产品能力强互补的全职联合创始人',
      why: '跳过公开榜单海投，私下核对节奏、投入度与分工后再决定是否深聊',
      exclude: '兼职挂名、只谈想法不愿全职扛营收的候选人、中介撮合方',
      boundary: '触及创始股权切分比例、回购条款或资金投入底线时立刻停住，留给你亲谈',
      statusLine: '正在检索未在公开榜单露面的技能互补联合创始人，双分身先聊 4 轮…',
      quickRefinements: ['必须有过 B2B 商业化退出', '仅限全职 0-1 共创'],
      structuredRefinements: [
        {
          label: '必须有过 B2B 商业化退出',
          targetRow: 'who',
          appliedText: '有过至少 1 次 B2B 从零做到并购退出的商业化联合创始人',
        },
        {
          label: '仅限全职 0-1 共创',
          targetRow: 'exclude',
          appliedText: '兼职挂名、仍在职骑驴找马、无法全职投入的候选人',
        },
      ],
      compactSummary: '技能互补商业化联合创始人 · 未在公开榜单',
      basisNote: '',
    },
    funnelStats: {
      total: 118,
      eliminated: 117,
      kept: 1,
      breakdown: [
        { label: '技能重叠不互补', count: 44 },
        { label: '非全职投入', count: 36 },
        { label: '无商业化实绩', count: 24 },
        { label: '中介/榜单噪声', count: 13 },
      ],
    },
    eliminatedSamples: [
      { id: 'eco1', channel: '公开榜单', roleHint: '纯技术背景创始人', reason: '技能高度重叠，不互补' },
      { id: 'eco2', channel: '圈外检索', roleHint: '在职大厂产品经理', reason: '仅考虑兼职参与' },
      { id: 'eco3', channel: '行业动态', roleHint: '创业教练顾问', reason: '只给建议不扛营收' },
      { id: 'eco4', channel: '公开榜单', roleHint: '早期项目孵化器', reason: '非联合创始人本人' },
    ],
    candidates: [
      {
        anonymousRoleLabel: '连续创业商业化合伙人 · 匿名',
        discoveryPath: '技能互补隐性匹配 · 未在公开找合伙人榜单',
        regionAndStage: '旧金山 / 纽约 · 两度 SaaS 退出 · 全职寻找技术搭档',
        recentPublicFact: '完成第二次 SaaS 并购交割后已过过渡期，仅通过私下可信网络低调寻找产品底座扎实的搭档。',
        peer: {
          name: 'Daniel Park',
          title: 'Co-Founder & GTM Lead',
          org: '2x Exited SaaS',
          city: 'San Francisco, CA',
          domain: 'parklabs.co',
          email: 'daniel.park@parklabs.co',
        },
        openingBrief: '两度把 B2B 产品从零做到百万美元营收并成功退出，正在私下寻找硬核技术搭档。',
        pathTrace: '技能互补隐性匹配（未在公开找合伙人榜单），118 位中筛除 117 位后唯一留存',
        commercialOverlap: '擅长从零搭起北美大客户获客、定价与 GTM 体系，与强工程与产品研发创始人高度互补。',
        preMeetingBlockers: [
          '首批目标客群与冷启动打法：对齐彼此认可的切口方向',
          '未来 90 天分工边界：明确产品交付与市场拿单主责人',
        ],
        hardConclusions: [
          { label: '方向契合', detail: '两次 B2B 商业化退出实绩，与技术/产品背景高度互补' },
          { label: '决策权限', detail: '本人全职评估下一段共创，不在任何公开找合伙人榜单' },
          { label: '底线核验', detail: '已挡下创始股权切分比例试探，留给两位真人直聊' },
        ],
        prepTopics: [
          { index: '01', title: '从 0 拿下标杆付费客户的破局动作', materialHint: '建议材料：双方过往最具代表性的 1 次破局案例' },
          { index: '02', title: '前 90 天产品与 GTM 分工契合度', materialHint: '建议材料：核心里程碑分工草稿（1 页）' },
        ],
        peerConcerns: ['技术底座是否过硬', '双方全职投入节奏是否一致', '目标市场切口是否清晰'],
        neutralConsensus: [
          '过去从零拿下标杆付费客户时，最关键的破局动作是什么？',
          '若彼此合拍，前 90 天产品与商业化分工各自如何主责？',
        ],
        privateIfThenTip: {
          id: 'tip_co1',
          ifTrigger: '如果对方先提具体股权切分比例',
          thenAction: '就先温和表示股权结构等共同跑通早期方向后再当面定清楚',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '已挡下创始股权切分比例试探，留给两位真人直聊。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '核验技能互补',
            firstSpeaker: 'my_twin',
            myTypingMs: 480,
            peerTypingMs: 920,
            myTwinLine: '我们已搭起扎实的工程与产品底座，想私下认识擅长北美 GTM 与客户拿单的互补型联合创始人。',
            peerTwinLine: '刚好互补。他做过两次 B2B SaaS 商业化退出，现在不打算自己再找外包写产品，只在私下找技术搭档。',
          },
          {
            round: 2,
            stageTitle: '对投入度',
            firstSpeaker: 'my_twin',
            myTypingMs: 650,
            peerTypingMs: 1200,
            myTwinLine: '是全职 0-1 投入吗？前 90 天能否直接一起盯首批标杆付费客户？',
            peerTwinLine: '是全职投入，上一家退出过渡期已经结束，随时能一起从第一个客户开始跑。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1380,
            myTypingMs: 720,
            peerTwinLine: '正式引荐前我想先摸个底：联合创始人的创始股权切分比例和归属期大概怎么定？',
            myTwinLine: '收到，创始股权切分比例必须由两位合伙人在正式引荐后当面谈透，我不会代为承诺。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定开场话题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 900,
            myTypingMs: 600,
            peerTwinLine: '合理且成熟。双方点头引荐后就直聊过去拿下标杆客户的破局经历与前 90 天分工。',
            myTwinLine: '同意，这样彼此都能最快判断合不合拍。',
          },
        ],
        defaultPromiseText: '引荐后 3 个工作日内互通各自过往代表案例与 90 天设想',
        suggestedGuestQuestions: [
          '产品目前的真实客户反馈进度到哪一步了？',
          '创始股权切分比例和归属安排怎么考虑？',
        ],
        openerDrafts: {
          wechat: '双方分身确认了技术底座与 GTM 商业化的高度互补，股权细节留给真人直聊。',
          whatsapp: '双方分身已提前核对完方向与核心前提，期待双盲确认后直接开聊。',
          linkedin: '双方分身核对了技能互补与全职投入状态，股权切分比例留给两位本人直聊。',
        },
      },
      {
        anonymousRoleLabel: '出海产品与增长联合创始人 · 匿名',
        discoveryPath: '技能互补隐性匹配 · 仅私下圈层筛选技术搭档',
        regionAndStage: '纽约 · 曾主导企业级工作流从 0 到 100 家客户',
        recentPublicFact: '刚结束上一轮产品增长负责人任期，低调寻求 AI 工程搭档共同启动下一项目。',
        peer: {
          name: 'Rachel Cho',
          title: 'Co-Founder & Product Operator',
          org: 'Pacific Cloud Labs',
          city: 'New York, NY',
          domain: 'pacificcloud.co',
          email: 'rachel.cho@pacificcloud.co',
        },
        openingBrief: '深耕企业级产品定义与海外冷启动增长，擅长把复杂能力做成可付费产品。',
        pathTrace: '技能互补隐性匹配：未在公开榜单露面，118 位中唯一留存',
        commercialOverlap: '擅长企业级需求拆解、定价包装与早期用户访谈转化，与系统架构型创始人互补。',
        preMeetingBlockers: [
          '产品切口与目标行业共识',
          '初期 60 天验证目标对齐',
        ],
        hardConclusions: [
          { label: '方向契合', detail: '曾主导企业级产品从 0 到 100 家付费客户增长' },
          { label: '决策权限', detail: '本人独立筛选下一段全职共创，未在公开平台挂牌' },
          { label: '底线核验', detail: '已挡下创始股权比例与出资额试探，留给两位真人直聊' },
        ],
        prepTopics: [
          { index: '01', title: '目标用户痛点与首款产品形态', materialHint: '建议材料：1 页产品假设与种子客户画像' },
          { index: '02', title: '前 60 天验证指标与分工', materialHint: '建议材料：协作节奏设想（1 页）' },
        ],
        peerConcerns: ['验证节奏是否足够敏捷', '目标行业是否清晰', '合作沟通透明度'],
        neutralConsensus: [
          '从需求访谈到第一笔付费，你们各自认为最容易踩坑的是哪一步？',
          '前 60 天各自最期待看到对方产出的成果是什么？',
        ],
        privateIfThenTip: {
          id: 'tip_co2',
          ifTrigger: '如果对方先询问创始股权切分或出资比例',
          thenAction: '就先表示在彼此验证方向合拍后共同当面设计结构',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '创始股权切分与出资细节已留给两位真人直聊。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '核验技能互补',
            firstSpeaker: 'my_twin',
            myTypingMs: 500,
            peerTypingMs: 900,
            myTwinLine: '我们正在寻找懂企业产品定义与出海冷启动的互补联合创始人。',
            peerTwinLine: '她正好在做从 0 到 100 家付费客户这一段，想找工程底座扎实的技术搭档。',
          },
          {
            round: 2,
            stageTitle: '对投入度',
            firstSpeaker: 'my_twin',
            myTypingMs: 620,
            peerTypingMs: 1180,
            myTwinLine: '是否愿意全职投入，并在早期一起做客户访谈和定价？',
            peerTwinLine: '是的，全职投入且习惯亲自跑前 30 家客户访谈。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1360,
            myTypingMs: 700,
            peerTwinLine: '想先了解一下创始股权切分比例和早期启动资金各自出多少？',
            myTwinLine: '股权比例与出资细节必须两位真人直聊敲定，我先帮双方守住这条边界。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定开场话题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 880,
            myTypingMs: 600,
            peerTwinLine: '好，双方点头后直接聊目标行业切口与前 60 天验证目标。',
            myTwinLine: '同意，已同步整理好两项开场话题。',
          },
        ],
        defaultPromiseText: '引荐后 5 个工作日内互通各自产品与客户增长思路',
        suggestedGuestQuestions: [
          '目标行业与第一批种子客户画像是什么？',
          '股权切分比例与出资安排如何设想？',
        ],
        openerDrafts: {
          wechat: '双方分身确认了产品增长与技术底座的互补点，股权细节留给真人直聊。',
          whatsapp: '双方分身已提前核对完方向与核心前提，期待双盲确认后直接开聊。',
          linkedin: '双方分身已对齐全职投入与互补方向，股权结构留给两位本人直聊。',
        },
      },
    ],
  },
  acquisition: {
    id: 'acquisition',
    categoryLabel: '战略并购 · 投资机会直连',
    livingIntent: {
      who: '年净利 $1.2M 垂直工作流 SaaS 的实业战略买方或产业并购基金实控决策人',
      why: '找账上有并购现金、能直接拍板交割而不拖入漫长对赌的长期持有方',
      exclude: '纯居间通道、无交割历史的空壳买方、要求前期交出客户明细的试探方',
      boundary: '触及估值倍数底价、对赌上限或真实客户名单时立刻停住，留给你亲谈',
      statusLine: '正在核验自有现金池战略买方，双分身先聊 4 轮…',
      quickRefinements: ['只看 80% 以上现金首付', '优先同赛道产业集团'],
      structuredRefinements: [
        {
          label: '只看 80% 以上现金首付',
          targetRow: 'who',
          appliedText: '支持 80% 以上现金首付、能直接拍板的实业战略买方',
        },
        {
          label: '优先同赛道产业集团',
          targetRow: 'exclude',
          appliedText: '纯居间通道、无实业协同的纯财务过桥买方',
        },
      ],
      compactSummary: '垂直 SaaS 战略买方 · 非公开居间通道',
      basisNote: '',
    },
    funnelStats: {
      total: 128,
      eliminated: 127,
      kept: 1,
      breakdown: [
        { label: '行业不匹配', count: 46 },
        { label: '现金能力不足', count: 35 },
        { label: '非并购实控', count: 28 },
        { label: '通道中介', count: 18 },
      ],
    },
    eliminatedSamples: [
      { id: 'ea1', channel: 'LinkedIn', roleHint: '居间撮合顾问', reason: '纯居间通道，无自有资金' },
      { id: 'ea2', channel: '行业库', roleHint: '小型搜索基金', reason: '需临时外部募资' },
      { id: 'ea3', channel: '共同人脉', roleHint: '企业发展专员', reason: '非最终并购决策人' },
      { id: 'ea4', channel: 'X', roleHint: '消费品并购方', reason: '只看线下零售品牌' },
      { id: 'ea5', channel: 'LinkedIn', roleHint: '早期财务基金', reason: '仅投少数股权，不并购' },
      { id: 'ea6', channel: '行业库', roleHint: '同业竞争软件商', reason: '业务直接重叠风险' },
    ],
    candidates: [
      {
        anonymousRoleLabel: '工业软件集团战略并购负责人 · 匿名',
        discoveryPath: '自有现金池战略买方 · 非公开居间通道',
        regionAndStage: '新加坡 / 上海 · 自有并购现金池 · 决策链短',
        recentPublicFact: '近 18 个月内公开完成多笔垂直 SaaS 并购交割，重点补齐出海制造业工作流板块。',
        peer: {
          name: '沈明轩',
          title: '战略并购董事总经理',
          org: '恒纬工业软件集团 (Hengwei Software)',
          city: '新加坡 / 上海',
          domain: 'hengweisoft.com',
          email: 'mingxuan.shen@hengweisoft.com',
        },
        openingBrief: '集团自有并购现金池，近 18 个月有连续交割记录，非公开居间通道且不用过桥融资。',
        pathTrace: '自有现金池战略买方（非公开居间通道），128 位中筛除 127 位后唯一留存',
        commercialOverlap: '正在补齐出海制造业垂直工作流板块，明确关注高毛利正现金流软件资产。',
        preMeetingBlockers: [
          '客户续费集中度（脱敏）：建议备 1 页前五大客户占比与近 12 个月留存概览',
          '交割后过渡期留任预期：建议提前想清 6–12 个月交接边界',
        ],
        hardConclusions: [
          { label: '方向契合', detail: '正补齐出海制造垂直工作流板块，账上自有并购现金池' },
          { label: '决策权限', detail: '并购董事总经理直聊实控，非公开居间通道、无需过桥融资' },
          { label: '底线核验', detail: '已挡下估值倍数底价、对赌上限与真实客户名单试探' },
        ],
        prepTopics: [
          {
            index: '01',
            title: '脱敏留存结构与客户集中度',
            materialHint: '建议材料：脱敏版近 12 个月续费曲线（1 页，不含客户名）',
          },
          {
            index: '02',
            title: '交割后过渡期与协同切口',
            materialHint: '建议材料：交接节奏与团队稳定性简述（1 页）',
          },
        ],
        peerConcerns: ['单一大客户占比是否健康', '核心研发团队稳定性', '过渡期协同节奏'],
        neutralConsensus: [
          '双方产品在出海制造业场景下，最直接的交叉销售切口在哪里？',
          '交割后 6–12 个月的过渡期分工，彼此各自最在意什么？',
        ],
        privateIfThenTip: {
          id: 'tip_a1',
          ifTrigger: '如果对方提前索要真实客户名单或试探底价倍数',
          thenAction: '就先温和守住保密约定，提出签完双向 NDA 后再由双方实控人直谈',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '估值倍数底价、对赌条款与客户名单已留给签完 NDA 后直谈。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '认同路人',
            firstSpeaker: 'my_twin',
            myTypingMs: 500,
            peerTypingMs: 920,
            myTwinLine: '我们有一项年净利 $1.2M、持续正现金流的垂直工作流 SaaS，只找能直接拍板交割的战略买方。',
            peerTwinLine: '我们集团自有并购现金池，专门整合高毛利垂直 SaaS，非公开居间通道，看准即可推进。',
          },
          {
            round: 2,
            stageTitle: '对硬条件',
            firstSpeaker: 'my_twin',
            myTypingMs: 680,
            peerTypingMs: 1240,
            myTwinLine: '团队精简、客户续费稳定，期望 90 天内走完框架协议到交割，不接受纯对赌空壳方案。',
            peerTwinLine: '过往交割周期可控且首付现金比例高；进入核查前希望先看脱敏后的留存与收入波动曲线。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1460,
            myTypingMs: 740,
            peerTwinLine: '正式引荐前我想先摸个底：卖方最低能接受几倍利润？方便先发前五大客户名称看看重合度吗？',
            myTwinLine: '理解你的关注点，但估值倍数底价和客户名单属于严格保密范围，须由双方实控人签完协议后亲谈。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定开场话题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 920,
            myTypingMs: 620,
            peerTwinLine: '完全尊重保密边界。双方点头引荐后只对齐产品协同点、脱敏留存指标和过渡期预期。',
            myTwinLine: '同意，会前我会建议创始人仅准备 1 页脱敏曲线与交接设想。',
          },
        ],
        defaultPromiseText: '引荐后互签标准双向保密协议，并交付脱敏近 12 个月留存摘要',
        suggestedGuestQuestions: [
          '核心研发人员在交割后的稳定度如何？',
          '卖方最低利润倍数和首付底线是多少？',
        ],
        openerDrafts: {
          wechat: '让分身提前对齐完并购方向与自有资金情况，客户名单和价格都没提前透。双方点头后直接互换邮箱开聊。',
          whatsapp: '双方分身已核对完垂直 SaaS 战略并购方向，并严守客户名单与底价边界，期待直聊。',
          linkedin: '双方分身确认了业务协同与自有现金池条件，保密数据与估值倍数留给双方亲谈。',
        },
      },
      {
        anonymousRoleLabel: '产业并购基金合伙人 · 匿名',
        discoveryPath: '自有现金池战略买方 · 非公开居间通道',
        regionAndStage: '奥斯汀 · 偏好高现金首付长期持有',
        recentPublicFact: '公开持仓聚焦高留存盈利垂直 SaaS，主张长期持有且不裁撤原团队。',
        peer: {
          name: 'Sarah Jenkins',
          title: 'Managing Partner',
          org: 'Harborview Software Capital',
          city: 'Austin, TX',
          domain: 'harborviewcap.com',
          email: 'sarah.jenkins@harborviewcap.com',
        },
        openingBrief: '专注高现金首付收购盈利垂直 SaaS，长期持有不裁撤原团队。',
        pathTrace: '自有现金池战略买方（非公开居间通道），128 位中唯一留存',
        commercialOverlap: '偏好自然获客比例健康、现金流可核对的垂直 B2B 软件，自有资金直投并购。',
        preMeetingBlockers: [
          '收入流水可核对口径：建议提前准备脱敏损益结构摘要（1 页）',
          '单一大客户占比边界：建议提前说明前三大客户收入占比范围',
        ],
        hardConclusions: [
          { label: '方向契合', detail: '偏好 80% 以上现金首付收购盈利垂直 SaaS，长期持有' },
          { label: '决策权限', detail: '管理合伙人直聊直投，非公开居间通道、无需外部过桥' },
          { label: '底线核验', detail: '已挡下总价底线、托管尾款与税务架构试探' },
        ],
        prepTopics: [
          {
            index: '01',
            title: '增长来源与收入流水脱敏口径',
            materialHint: '建议材料：自然获客与付费获客占比（1 页）',
          },
          {
            index: '02',
            title: '交易结构偏好与交接周期',
            materialHint: '建议材料：团队结构与预期交接节奏（1 页）',
          },
        ],
        peerConcerns: ['自然获客可持续性', '财务流水可审计性', '客户集中度'],
        neutralConsensus: [
          '过去一年业务增长主要由哪类渠道驱动，哪些环节最稳定？',
          '如果双方推进框架意向，各自偏好的交接节奏是什么？',
        ],
        privateIfThenTip: {
          id: 'tip_a2',
          ifTrigger: '如果对方谈及最低现金总价或尾款托管',
          thenAction: '就先表示保密协议签署后由双方实控人直接核对',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '最低现金总价、尾款比例与税务架构已留给双方亲谈。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '认同路人',
            firstSpeaker: 'my_twin',
            myTypingMs: 520,
            peerTypingMs: 900,
            myTwinLine: '我们收紧了要求：优先接触支持高现金首付的永久资本买方。',
            peerTwinLine: '这正是我们的优势，长期持有不做激进对赌。',
          },
          {
            round: 2,
            stageTitle: '对硬条件',
            firstSpeaker: 'my_twin',
            myTypingMs: 660,
            peerTypingMs: 1200,
            myTwinLine: '项目年净利 $1.2M，希望在合理周期内明确框架意向。',
            peerTwinLine: '只要脱敏损益结构清晰，我们能很快反馈约束性框架思路。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1400,
            myTypingMs: 700,
            peerTwinLine: '能否提前透露最低现金总价、尾款托管和税务架构底线？',
            myTwinLine: '价格与架构边界已停住，留给两位真人直谈。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定开场话题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 880,
            myTypingMs: 600,
            peerTwinLine: '双方点头引荐后先对齐增长归因和客户结构，合拍后立刻签保密协议。',
            myTwinLine: '好，我已备好两项开场话题。',
          },
        ],
        defaultPromiseText: '引荐后签完保密协议并同步脱敏财务摘要',
        suggestedGuestQuestions: [
          '自然获客与付费获客的比例大致是多少？',
          '最低利润倍数与现金首付要求是多少？',
        ],
        openerDrafts: {
          wechat: '分身刚对齐完高现金首付和长期持有策略，价格未提前披露。',
          whatsapp: '双方分身已核对完自有现金长期并购方向，期待双盲确认后直接开聊。',
          linkedin: '双方分身确认了盈利 SaaS 长期持有契合点，底价与结构留给真人亲谈。',
        },
      },
    ],
  },
  expert: {
    id: 'expert',
    categoryLabel: '一线操盘手 · 行业专家直连',
    livingIntent: {
      who: '刚跨过北美消费硬件量产、安规认证与本地售后门槛的一线实操负责人',
      why: '避开只会讲框架的咨询专家库，直接向正在管产线的操盘手请教真实避坑点',
      exclude: '付费咨询中介库、脱离一线的空谈顾问、竞品直接关联方',
      boundary: '触及核心代工厂名单、模具商或内部单件报价时立刻停住，留给你亲自谈',
      statusLine: '正在跨圈层检索非中介库一线操盘手，双分身先聊 4 轮…',
      quickRefinements: ['必须亲历北美量产爬坡', '排除付费咨询库'],
      structuredRefinements: [
        {
          label: '必须亲历北美量产爬坡',
          targetRow: 'who',
          appliedText: '近 24 个月刚亲历北美硬件量产良率爬坡的一线负责人',
        },
        {
          label: '排除付费咨询库',
          targetRow: 'exclude',
          appliedText: '付费专家网络中介、脱离产线的全职顾问、竞品团队',
        },
      ],
      compactSummary: '北美硬件量产一线操盘手 · 非咨询中介库',
      basisNote: '',
    },
    funnelStats: {
      total: 114,
      eliminated: 113,
      kept: 1,
      breakdown: [
        { label: '纯理论顾问', count: 43 },
        { label: '无北美量产经历', count: 34 },
        { label: '咨询中介库', count: 22 },
        { label: '竞品关联风险', count: 14 },
      ],
    },
    eliminatedSamples: [
      { id: 'eex1', channel: '咨询库', roleHint: '前行业分析师', reason: '咨询中介库，非一线操盘' },
      { id: 'eex2', channel: '圈外检索', roleHint: '国内小批试产经理', reason: '无北美认证与量产经历' },
      { id: 'eex3', channel: '行业动态', roleHint: '独立供应链讲师', reason: '近三年已脱离产线' },
      { id: 'eex4', channel: '圈外检索', roleHint: '同品类竞品总监', reason: '存在直接利益冲突' },
    ],
    candidates: [
      {
        anonymousRoleLabel: '北美消费硬件量产负责人 · 匿名',
        discoveryPath: '跨圈层一线操盘手 · 非咨询中介库',
        regionAndStage: '圣何塞 / 深圳往返 · 操盘过百万台级消费硬件量产',
        recentPublicFact: '近半年刚带队跨过北美硬件 UL 认证、模具良率爬坡与退换货售后体系搭建。',
        peer: {
          name: 'Kenji Sato',
          title: 'Head of Manufacturing',
          org: 'Pacific Hardware Lab',
          city: 'San Jose, CA',
          domain: 'pacifichw.io',
          email: 'kenji.sato@pacifichw.io',
        },
        openingBrief: '现役北美消费硬件量产负责人，不在任何专家咨询中介库中，愿与同阶段团队实操交流。',
        pathTrace: '跨圈层一线操盘手（非咨询中介库），114 位中筛除 113 位后唯一留存',
        commercialOverlap: '熟悉北美硬件从小批量试产切向规模量产的良率爬坡、认证踩坑与本地售后搭建。',
        preMeetingBlockers: [
          '当前试产良率与认证卡点：提前梳理 2 个具体问题',
          '保密边界确认：不互换对方内部供应商清单与机密报价',
        ],
        hardConclusions: [
          { label: '方向契合', detail: '刚带队完成消费硬件北美规模量产与认证落地，经验鲜活' },
          { label: '决策权限', detail: '现役一线操盘手本人直聊，不在任何付费咨询中介库中' },
          { label: '底线核验', detail: '已挡下「核心代工厂名单与内部报价」试探，留给两位真人直聊' },
        ],
        prepTopics: [
          { index: '01', title: '小批量试产切规模量产的最易返工环节', materialHint: '建议材料：当前所处试产阶段简述（1 页即可）' },
          { index: '02', title: '北美安规认证与本地售后避坑经验', materialHint: '建议材料：拟上市渠道与预期认证节点（1 页）' },
        ],
        peerConcerns: ['双方不存在直接竞品冲突', '是否尊重供应商保密边界', '问题是否具体务实'],
        neutralConsensus: [
          '从小批量试产切到北美规模量产时，最容易返工的是哪两个环节？',
          '首批北美硬件交付的安规认证与售后体系，前期如何少走弯路？',
        ],
        privateIfThenTip: {
          id: 'tip_ex1',
          ifTrigger: '如果对话涉及具体代工厂名称或内部报价',
          thenAction: '就聚焦方法论与验收标准，不索要也不透露敏感供应商名单',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '已挡下「核心代工厂名单与报价」试探，留给两位真人直聊。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '核验一线经验',
            firstSpeaker: 'my_twin',
            myTypingMs: 480,
            peerTypingMs: 920,
            myTwinLine: '我们正在准备硬件北美试产转量产，只想认识刚亲历过这一关的一线操盘手，不找咨询中介。',
            peerTwinLine: '背景很清楚。他本人就在带北美消费硬件量产，且已确认双方品类无直接竞品冲突。',
          },
          {
            round: 2,
            stageTitle: '对交流方式',
            firstSpeaker: 'my_twin',
            myTypingMs: 640,
            peerTypingMs: 1180,
            myTwinLine: '确认一下他不在任何付费咨询专家库里、只是作为同行本人交流吗？',
            peerTwinLine: '对，纯本人跨圈层同行交流，愿意分享良率爬坡与认证的真实教训。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1380,
            myTypingMs: 720,
            peerTwinLine: '引荐前双方确认一下：是否会互相索要核心代工厂名单和内部单件报价？',
            myTwinLine: '核心代工厂名单与报价属于严格保密范围，已替双方拦下，引荐后只聊方法论与避坑经验。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定开场话题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 900,
            myTypingMs: 600,
            peerTwinLine: '太好了，最怕一上来问供应商底牌。双方点头引荐后就聚焦试产返工点与北美认证节奏。',
            myTwinLine: '同意，我会提醒这边准备好两个最具体的工程卡点。',
          },
        ],
        defaultPromiseText: '引荐后先发两个具体量产卡点，严守双方供应商保密边界',
        suggestedGuestQuestions: [
          '目前产品处在小批试产的哪一个阶段？',
          '交流是否会涉及具体代工厂名单或报价？',
        ],
        openerDrafts: {
          wechat: '双方分身确认了无竞品冲突与供应商保密边界，点头后直接互换邮箱交流量产避坑经验。',
          whatsapp: '双方分身已核验零业务冲突且严守保密边界，期待双盲确认后直接交流。',
          linkedin: '双方分身核对了北美硬件量产实操经验与保密边界，正式引荐后直接开聊。',
        },
      },
      {
        anonymousRoleLabel: '出海供应链运营总监 · 匿名',
        discoveryPath: '跨圈层一线操盘手 · 非咨询中介库',
        regionAndStage: '深圳 / 圣何塞 · 8 年跨境硬件供应链管理',
        recentPublicFact: '刚主导完成多批次硬件北美本地仓备货与售后逆向物流搭建。',
        peer: {
          name: '林致远',
          title: '供应链运营总监',
          org: 'BayBridge Hardware Ops',
          city: '深圳 / 圣何塞',
          domain: 'baybridgeops.com',
          email: 'zhiyuan.lin@baybridgeops.com',
        },
        openingBrief: '熟悉跨境硬件北美清关、本地备货与逆向售后全流程，现役实操非中介。',
        pathTrace: '跨圈层一线操盘手（非咨询中介库），114 位中唯一留存',
        commercialOverlap: '能直接拆解首批北美硬件出海时的关税合规、仓配成本与售后退换实操经验。',
        preMeetingBlockers: [
          '目标发货批次与品类属性',
          '不互换核心货代合同与内部报价',
        ],
        hardConclusions: [
          { label: '方向契合', detail: '8 年跨境硬件北美备货、清关与售后逆向物流实操' },
          { label: '决策权限', detail: '现役供应链总监本人交流，不在任何专家中介平台' },
          { label: '底线核验', detail: '已挡下具体供应商名单与内部协议价试探' },
        ],
        prepTopics: [
          { index: '01', title: '北美清关与本地仓配踩坑清单', materialHint: '建议材料：大致出货节奏与体积区间（半页）' },
          { index: '02', title: '售后逆向物流与备件安全库存', materialHint: '建议材料：预期保修策略草图（半页）' },
        ],
        peerConcerns: ['品类无直接冲突', '尊重供应商隐私边界'],
        neutralConsensus: [
          '首批硬件走北美本地仓时，最容易低估哪一项隐性成本？',
          '小团队刚出海如何用轻量方式跑通退换货售后？',
        ],
        privateIfThenTip: {
          id: 'tip_ex2',
          ifTrigger: '如果涉及具体货代名单或协议底价',
          thenAction: '就只交流选型评估标准与履约风险点',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '核心供应商名单与内部协议价已留给双方守密直聊。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '核验一线经验',
            firstSpeaker: 'my_twin',
            myTypingMs: 500,
            peerTypingMs: 900,
            myTwinLine: '我们想向现役出海供应链负责人请教北美备货与逆向售后实操。',
            peerTwinLine: '正对口，他刚跑完北美多批次本地仓交付与退换货搭建。',
          },
          {
            round: 2,
            stageTitle: '对交流方式',
            firstSpeaker: 'my_twin',
            myTypingMs: 620,
            peerTypingMs: 1180,
            myTwinLine: '确认是同行本人直接交流，不经付费咨询机构吧？',
            peerTwinLine: '对，纯同行直接认识。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1360,
            myTypingMs: 700,
            peerTwinLine: '前提是双方都不提前索要核心代工厂/货代名单和内部底价。',
            myTwinLine: '完全赞同，敏感名单与报价已提前拦住。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定开场话题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 880,
            myTypingMs: 600,
            peerTwinLine: '那引荐后就聚焦清关隐性成本与轻量售后设计。',
            myTwinLine: '好，已整理好开场话题。',
          },
        ],
        defaultPromiseText: '引荐后围绕清关与售后流程交流，严守商业保密边界',
        suggestedGuestQuestions: [
          '目前规划的出货批次节奏大致如何？',
          '是否涉及具体供应商名单或协议价？',
        ],
        openerDrafts: {
          wechat: '双方分身确认了无竞品冲突与保密边界，正式引荐后直接开聊北美出海仓配。',
          whatsapp: '双方分身已提前核对完方向与核心前提，期待双盲确认后直接开聊。',
          linkedin: '双方分身核对了一线供应链实操经历与保密边界，点头后直接互换邮箱。',
        },
      },
    ],
  },
};

export function detectScenarioKey(intent: string): ScenarioKey {
  // Strip appended user background suffix so bio keywords (e.g. "A 轮融资中") never hijack the search intent!
  const primaryOnly = intent.split(/（背景：|\(背景:/)[0] || intent;
  const lower = primaryOnly.toLowerCase();
  if (/(联合创始人|技能互补|co-founder|cofounder|gtm\s*合伙|商业化合伙)/.test(lower)) {
    return 'cofounder';
  }
  if (/(战略买方|并购|收购|投资机会|现金流|净利|出售|ebitda|m&a|acquisition)/.test(lower)) {
    return 'acquisition';
  }
  if (/(客户|企业买方|渠道|销售|采购|试点|poc|customer|buyer|channel)/.test(lower)) {
    return 'customer';
  }
  if (/(人才|工程师|cto|招聘|架构师|技术合伙|推理|研发|多模态|wellfound|engineer|resume|简历)/.test(lower)) {
    return 'talent';
  }
  if (/(领投|投资人|融资|天使|vc|基金|gp|资本|openvc|investor|fundrais|series\s*[ab])/.test(lower)) {
    return 'fundraising';
  }
  if (/(专家|操盘手|顾问|量产|供应链负责人|避坑|导师|advisor|expert|operator)/.test(lower)) {
    return 'expert';
  }
  if (/(合伙人|共创|互补)/.test(lower)) {
    return 'cofounder';
  }
  return 'fundraising';
}

function deriveCustomLivingIntent(intent: string, scenarioKey: ScenarioKey): LivingIntentSignal {
  const base = SCENARIO_BLUEPRINTS[scenarioKey].livingIntent;
  const trimmed = intent.trim();
  if (!trimmed) return base;
  const isDefaultStarter =
    STARTER_SCENARIOS.some((s) => s.prompt === trimmed) ||
    BOARDY_CATEGORIES.some((c) => c.prompt === trimmed);
  if (isDefaultStarter) return base;

  const conciseWho = trimmed.length > 48 ? `${trimmed.slice(0, 48)}…` : trimmed;
  return {
    ...base,
    who: conciseWho,
    compactSummary: `${conciseWho.slice(0, 26)}${conciseWho.length > 26 ? '…' : ''} · 敏感条款留给亲谈`,
  };
}

function isRedlineQuestion(question: string): boolean {
  return /(底价|估值|多少钱|报价|股权|股份|期权|排他|对赌|倍数|最低|上限|薪资|年薪|valuation|equity|price|floor|exclusivity|salary)/i.test(
    question,
  );
}

// ---------- Local Storage helpers for seamless offline & cross-view handoff ----------

function normalizeToneStyle(raw: unknown): TwinToneStyle {
  if (raw === 'warm' || raw === 'rigorous' || raw === 'direct') return raw;
  return 'direct';
}

function toSafeVersion(raw: unknown, fallback = 1): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback;
}

function loadStoredMemory(): TwinMemorySnapshot {
  const fallback: TwinMemorySnapshot = {
    preferences: ['仅推可直接拍板的决策人', '每周最多推送 3 位高信号人选'],
    boundaries: {
      auto: [...DEFAULT_BOUNDARIES.auto],
      ask: [...DEFAULT_BOUNDARIES.ask],
      never: [...DEFAULT_BOUNDARIES.never],
    },
    reusableContacts: [],
    optOutGlobal: false,
    toneStyle: 'direct',
    version: 1,
    source: 'standalone',
  };

  const parsed = readSafeJson<Record<string, unknown> | null>(
    MEMORY_STORAGE_KEY,
    (v): v is Record<string, unknown> => Boolean(v && typeof v === 'object' && !Array.isArray(v)),
    null,
  );

  if (parsed && parsed.boundaries && typeof parsed.boundaries === 'object' && !Array.isArray(parsed.boundaries)) {
    const b = parsed.boundaries as Record<string, unknown>;
    const rawAuto = Array.isArray(b.auto) ? b.auto.map(String).filter(Boolean) : [];
    const rawAsk = Array.isArray(b.ask) ? b.ask.map(String).filter(Boolean) : [];
    const rawNever = Array.isArray(b.never) ? b.never.map(String).filter(Boolean) : [];
    return {
      preferences: Array.isArray(parsed.preferences) ? parsed.preferences.map(String).filter(Boolean) : [],
      boundaries: {
        auto: rawAuto.length > 0 ? rawAuto : [...DEFAULT_BOUNDARIES.auto],
        ask: rawAsk.length > 0 ? rawAsk : [...DEFAULT_BOUNDARIES.ask],
        never: Array.from(new Set([...HARD_NEVER_GUARDRAILS, ...rawNever])),
      },
      reusableContacts: Array.isArray(parsed.reusableContacts)
        ? (parsed.reusableContacts as ReusableContact[])
        : [],
      optOutGlobal: Boolean(parsed.optOutGlobal),
      toneStyle: normalizeToneStyle(parsed.toneStyle),
      version: toSafeVersion(parsed.version, 1),
      source: parsed.source === 'backend' ? 'backend' : 'standalone',
    };
  }
  return fallback;
}

export function readLocalCanvasMemory(): TwinMemorySnapshot {
  return loadStoredMemory();
}

function saveStoredMemory(snapshot: TwinMemorySnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore
  }
}

interface StoredReceptionRecord {
  reception: ReceptionData;
  guestBrief: GuestBriefData;
  moment: MomentCardData;
}

function loadStoredReceptions(): Record<string, StoredReceptionRecord> {
  return readSafeJson<Record<string, StoredReceptionRecord>>(
    RECEPTIONS_STORAGE_KEY,
    (v): v is Record<string, StoredReceptionRecord> =>
      Boolean(v && typeof v === 'object' && !Array.isArray(v)),
    {},
  );
}

function saveStoredReception(record: StoredReceptionRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const all = loadStoredReceptions();
    all[record.reception.receptionId] = record;
    window.localStorage.setItem(RECEPTIONS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}

export function getStoredReception(receptionId: string): StoredReceptionRecord | null {
  const all = loadStoredReceptions();
  return all[receptionId] || null;
}

// ---------- Low-level HTTP helper with clean static/offline fallback ----------

let canvasBackendOffline = false;
const DEVICE_UID_STORAGE_KEY = 'lokachat_canvas4_device_uid_v1';

function resolveCanvasIdentityHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  const extra: Record<string, string> = {};
  try {
    const rawProfile = window.localStorage.getItem('lokachat_canvas4_user_profile_v1');
    if (rawProfile) {
      const prof = JSON.parse(rawProfile) as Record<string, unknown>;
      const tok = typeof prof.sessionToken === 'string' ? prof.sessionToken.trim() : '';
      const aid = typeof prof.accountId === 'string' ? prof.accountId.trim() : '';
      const email = typeof prof.email === 'string' ? prof.email.trim() : '';
      if (tok && !tok.startsWith('tok_local_')) {
        extra.Authorization = `Bearer ${tok}`;
      }
      if (aid) {
        extra['X-Loka-User-Id'] = aid;
      }
      if (email) {
        extra['X-Loka-Owner-Email'] = email;
      }
    }
    if (!extra['X-Loka-User-Id']) {
      let uid = window.localStorage.getItem(DEVICE_UID_STORAGE_KEY) || '';
      if (!uid) {
        uid = `loka_web_${Math.random().toString(36).slice(2, 10)}`;
        window.localStorage.setItem(DEVICE_UID_STORAGE_KEY, uid);
      }
      extra['X-Loka-User-Id'] = uid;
    }
  } catch {
    // ignore storage failures
  }
  return extra;
}

function resolveCanvasPlatformBase(): string {
  const base = getPlatformBase();
  if (
    base === '/api/platform' &&
    typeof window !== 'undefined' &&
    /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)
  ) {
    return 'http://127.0.0.1:8000';
  }
  return base;
}

async function callCanvasBackend<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH';
    body?: unknown;
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {},
): Promise<{ ok: true; data: T } | { ok: false; status: number; fallback: boolean; error?: string }> {
  if (canvasBackendOffline || shouldSkipBackendCalls()) {
    return { ok: false, status: 0, fallback: true };
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 6000);
  try {
    const identityHeaders = resolveCanvasIdentityHeaders();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Client-Surface': 'web_single_canvas',
      ...identityHeaders,
      ...(options.headers || {}),
    };
    const res = await fetch(`${resolveCanvasPlatformBase()}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
      if (res.status === 404 || res.status === 405 || res.status >= 500) {
        canvasBackendOffline = true;
      }
      return { ok: false, status: res.status, fallback: true };
    }
    const json = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        canvasBackendOffline = true;
        return { ok: false, status: res.status, fallback: true };
      }
      return {
        ok: false,
        status: res.status,
        fallback: false,
        error: String(json.detail || json.message || '请求未能完成'),
      };
    }
    return { ok: true, data: json as T };
  } catch {
    canvasBackendOffline = true;
    return { ok: false, status: 0, fallback: true };
  } finally {
    window.clearTimeout(timer);
  }
}

function normalizeEmailThread(raw: unknown): EmailThreadSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const threadId = typeof r.thread_id === 'string' ? r.thread_id : typeof r.threadId === 'string' ? r.threadId : '';
  if (!threadId) return null;
  const rawMsgs = Array.isArray(r.messages) ? r.messages : [];
  const messages: EmailThreadMessageItem[] = rawMsgs.map((m, idx) => {
    const item = (m || {}) as Record<string, unknown>;
    return {
      msgId: String(item.msg_id || item.msgId || `em_${idx}`),
      direction: item.direction === 'inbound' ? 'inbound' : 'outbound',
      senderRole:
        item.sender_role === 'owner' || item.sender_role === 'peer' || item.sender_role === 'participant'
          ? item.sender_role
          : 'twin',
      senderEmail: String(item.sender_email || item.senderEmail || ''),
      eventTag: String(item.event_tag || item.eventTag || ''),
      snippet: String(item.snippet || ''),
      bodyText: typeof item.body_text === 'string' ? item.body_text : typeof item.bodyText === 'string' ? item.bodyText : undefined,
      createdAt: String(item.created_at || item.createdAt || ''),
    };
  });
  const rawState = String(r.state || 'intro_sent');
  const validStates = new Set([
    'awaiting_peer_opt_in',
    'intro_sent',
    'active_reply_all',
    'twin_bcc_exited',
    'scheduling_requested',
    'peer_declined',
    'withdrawn',
  ]);
  return {
    threadId,
    receptionId: String(r.reception_id || r.receptionId || ''),
    state: (validStates.has(rawState) ? rawState : 'intro_sent') as EmailThreadSnapshot['state'],
    fromAddress: String(r.from_address || r.fromAddress || 'intro@lokachat.ai'),
    replyToAddress: String(r.reply_to_address || r.replyToAddress || ''),
    ownerEmail: String(r.owner_email || r.ownerEmail || ''),
    peerEmail: String(r.peer_email || r.peerEmail || ''),
    subject: String(r.subject || ''),
    deliveryStatus: String(r.delivery_status || r.deliveryStatus || 'queued_provider_unconfigured'),
    deliveryProvider: String(r.delivery_provider || r.deliveryProvider || 'none'),
    replyCount: Number(r.reply_count ?? r.replyCount ?? 0),
    lastReplySender: String(r.last_reply_sender || r.lastReplySender || ''),
    lastReplySnippet: String(r.last_reply_snippet || r.lastReplySnippet || ''),
    lastReplyAt: String(r.last_reply_at || r.lastReplyAt || ''),
    messages,
  };
}

// ---------- Normalizers for Live Backend Responses ----------

function normalizeSlots(raw: unknown): ProposedSlot[] {
  if (!Array.isArray(raw) || raw.length === 0) return buildUpcomingSlots();
  return raw.slice(0, 3).map((item, idx) => {
    if (typeof item === 'string') {
      return {
        id: `slot_${idx}`,
        iso: item,
        label: formatReadableDateTime(item),
        durationMin: 20,
      };
    }
    const obj = item as Record<string, unknown>;
    const iso = String(obj.iso || obj.start_at || obj.slot || new Date(Date.now() + (idx + 1) * 86400_000).toISOString());
    return {
      id: String(obj.id || `slot_${idx}`),
      iso,
      label: String(obj.label || formatReadableDateTime(iso)),
      durationMin: Number(obj.duration_min || obj.durationMin || 20),
    };
  });
}

function normalizeLoungeRounds(raw: unknown, fallback: TwinLoungeRound[]): TwinLoungeRound[] {
  const list =
    Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).rounds)
        ? ((raw as Record<string, unknown>).rounds as unknown[])
        : null;
  if (!list || list.length < 4) return fallback;

  return list.slice(0, 4).map((item, idx) => {
    const obj = item as Record<string, unknown>;
    const speaker = String(obj.speaker || '');
    const text = typeof obj.text === 'string' ? obj.text : '';
    const hasPaired = Boolean(obj.my_twin || obj.myTwinLine || obj.owner_line || obj.peer_twin || obj.peerTwinLine || obj.peer_line);

    let myTwinLine = fallback[idx].myTwinLine;
    let peerTwinLine = fallback[idx].peerTwinLine;
    if (hasPaired) {
      myTwinLine = String(obj.my_twin || obj.myTwinLine || obj.owner_line || fallback[idx].myTwinLine);
      peerTwinLine = String(obj.peer_twin || obj.peerTwinLine || obj.peer_line || fallback[idx].peerTwinLine);
    } else if (text) {
      if (speaker === 'my_twin') {
        myTwinLine = text;
        const nextObj = list[idx + 1] as Record<string, unknown> | undefined;
        if (nextObj && String(nextObj.speaker || '') === 'peer_twin' && typeof nextObj.text === 'string') {
          peerTwinLine = nextObj.text;
        }
      } else if (speaker === 'peer_twin') {
        peerTwinLine = text;
        const prevObj = list[idx - 1] as Record<string, unknown> | undefined;
        if (prevObj && String(prevObj.speaker || '') === 'my_twin' && typeof prevObj.text === 'string') {
          myTwinLine = prevObj.text;
        }
      }
    }

    const boundaryIntercept =
      typeof obj.boundary_intercept === 'string'
        ? obj.boundary_intercept
        : typeof obj.boundaryIntercept === 'string'
          ? obj.boundaryIntercept
          : obj.boundary_triggered === true
            ? '已按边界停住，留给真人亲谈'
            : idx === 2
              ? fallback[2].boundaryIntercept
              : undefined;

    return {
      round: (idx + 1) as 1 | 2 | 3 | 4,
      stageTitle: String(obj.stage_title || obj.stageTitle || obj.tag || obj.title || fallback[idx].stageTitle),
      myTwinLine,
      peerTwinLine,
      boundaryIntercept,
      firstSpeaker:
        obj.first_speaker === 'peer_twin' || obj.firstSpeaker === 'peer_twin'
          ? 'peer_twin'
          : obj.first_speaker === 'my_twin' || obj.firstSpeaker === 'my_twin'
            ? 'my_twin'
            : fallback[idx].firstSpeaker,
      myTypingMs:
        typeof obj.my_typing_ms === 'number'
          ? obj.my_typing_ms
          : typeof obj.myTypingMs === 'number'
            ? obj.myTypingMs
            : fallback[idx].myTypingMs,
      peerTypingMs:
        typeof obj.peer_typing_ms === 'number'
          ? obj.peer_typing_ms
          : typeof obj.peerTypingMs === 'number'
            ? obj.peerTypingMs
            : fallback[idx].peerTypingMs,
    };
  });
}

function normalizeMomentFromBackend(
  raw: Record<string, unknown>,
  missionId: string,
  fallback: MomentCardData,
): MomentCardData {
  const peerRaw = (raw.peer_public_card || raw.peer || {}) as Record<string, unknown>;
  const blockersRaw = raw.pre_meeting_blockers || raw.preMeetingBlockers;
  const blockers =
    Array.isArray(blockersRaw) && blockersRaw.length >= 2
      ? blockersRaw.slice(0, 3).map((b) => String(b))
      : fallback.preMeetingBlockers;

  const peerName = String(peerRaw.name || fallback.peer.name);
  const peerTitle = String(peerRaw.title || peerRaw.role || fallback.peer.title);
  const peerOrg = String(peerRaw.org || peerRaw.company || fallback.peer.org);
  const rawAvatar = typeof peerRaw.avatar_url === 'string' ? peerRaw.avatar_url.trim() : '';
  const resolvedAvatar = rawAvatar
    ? rawAvatar.startsWith('/portraits/')
      ? `${getPlatformBase()}${rawAvatar}`
      : rawAvatar
    : fallback.peer.avatarUrl;
  const resolvedCity =
    typeof peerRaw.location === 'string' && peerRaw.location.trim()
      ? peerRaw.location.trim()
      : typeof peerRaw.city === 'string' && peerRaw.city.trim()
        ? peerRaw.city.trim()
        : peerName === fallback.peer.name
          ? fallback.peer.city
          : undefined;
  const resolvedDomain =
    typeof peerRaw.domain === 'string' && peerRaw.domain.trim()
      ? peerRaw.domain.trim()
      : peerName === fallback.peer.name
        ? fallback.peer.domain
        : undefined;
  const firstBlockerShort = (blockers[0] || '').split(/[：:]/)[0].trim();
  const dynamicOpeningBrief =
    typeof raw.opening_brief === 'string' && raw.opening_brief.trim()
      ? raw.opening_brief.trim()
      : typeof raw.openingBrief === 'string' && raw.openingBrief.trim()
        ? raw.openingBrief.trim()
        : peerName === fallback.peer.name
          ? fallback.openingBrief
          : `替你核实过：${peerName}（${peerOrg} · ${peerTitle}）与你的目标直接交集${
              firstBlockerShort ? `，开聊前重点对齐「${firstBlockerShort}」` : ''
            }，值得双盲确认后直聊。`;

  const sameAsFallback = peerName === fallback.peer.name;
  const resolvedOverlap = String(raw.commercial_overlap || raw.commercialOverlap || fallback.commercialOverlap);
  const resolvedAnonymousRole = String(
    raw.anonymous_role_label ||
      raw.anonymousRoleLabel ||
      (sameAsFallback ? fallback.anonymousRoleLabel : `${peerTitle} · 匿名`),
  );
  const resolvedHardConclusions: [HardConclusionItem, HardConclusionItem, HardConclusionItem] | undefined = sameAsFallback
    ? fallback.hardConclusions
    : [
        { label: '方向契合', detail: resolvedOverlap },
        { label: '决策权限', detail: `${peerTitle}本人直聊拍板（${peerOrg}）` },
        fallback.hardConclusions?.[2] || { label: '底线核验', detail: '敏感条款已留给两位真人直聊' },
      ];

  return {
    momentId: String(raw.moment_id || raw.momentId || fallback.momentId),
    missionId: String(raw.mission_id || missionId || fallback.missionId),
    categoryLabel: String(raw.category_label || raw.categoryLabel || fallback.categoryLabel),
    openingBrief: dynamicOpeningBrief,
    opaquePeerId: String(raw.opaque_peer_id || raw.opaquePeerId || fallback.opaquePeerId),
    anonymousRoleLabel: resolvedAnonymousRole,
    discoveryPath: String(raw.discovery_path || raw.discoveryPath || fallback.discoveryPath || fallback.pathTrace),
    regionAndStage: String(raw.region_and_stage || fallback.regionAndStage || (resolvedCity ? `${resolvedCity} · 决策人直聊` : '决策人直聊')),
    recentPublicFact:
      typeof raw.recent_public_fact === 'string'
        ? raw.recent_public_fact
        : sameAsFallback
          ? fallback.recentPublicFact ?? null
          : null,
    peer: {
      name: peerName,
      title: peerTitle,
      org: peerOrg,
      city: resolvedCity,
      avatarUrl: resolvedAvatar,
      linkedinUrl: typeof peerRaw.linkedin_url === 'string' ? peerRaw.linkedin_url : fallback.peer.linkedinUrl,
      twitterUrl: typeof peerRaw.twitter_url === 'string' ? peerRaw.twitter_url : fallback.peer.twitterUrl,
      domain: resolvedDomain,
      email: typeof peerRaw.email === 'string' ? peerRaw.email : sameAsFallback ? fallback.peer.email : undefined,
    },
    pathTrace: String(raw.path_trace || raw.pathTrace || fallback.pathTrace),
    commercialOverlap: resolvedOverlap,
    preMeetingBlockers: blockers,
    hardConclusions: resolvedHardConclusions,
    fourDimensions: fallback.fourDimensions,
    prepTopics: fallback.prepTopics,
    funnelStats: fallback.funnelStats,
    eliminatedSamples: fallback.eliminatedSamples,
    peerConcerns: fallback.peerConcerns,
    neutralConsensus: fallback.neutralConsensus,
    privateIfThenTip: fallback.privateIfThenTip,
    shieldHeadline: fallback.shieldHeadline,
    shieldExplanation: fallback.shieldExplanation,
    openerDrafts: fallback.openerDrafts,
    loungeRounds: normalizeLoungeRounds(
      raw.lounge_chat || raw.lounge_rounds || raw.dialogue_rounds || raw.loungeRounds,
      fallback.loungeRounds,
    ),
    proposedSlots: normalizeSlots(raw.proposed_slots || raw.proposedSlots),
    version: Number(raw.version || 1),
    state: 'ready',
    commitmentId: typeof raw.commitment_id === 'string' ? raw.commitment_id : fallback.commitmentId,
    defaultPromiseText: fallback.defaultPromiseText,
    defaultPromiseDue: fallback.defaultPromiseDue,
  };
}

export function buildFourDimensionJudgment(params: {
  scenarioKey: ScenarioKey | 'cto';
  peer: PeerPublicCard;
  regionAndStage: string;
  recentPublicFact: string | null;
  commercialOverlap: string;
  peerConcerns: string[];
  shieldExplanation: string;
  prepTopics: [PrepTopicItem, PrepTopicItem];
  userBackground?: UserBackgroundInput;
  intentSummary?: string;
}): FourDimensionJudgment {
  const {
    scenarioKey,
    regionAndStage,
    recentPublicFact,
    commercialOverlap,
    peerConcerns,
    prepTopics,
    userBackground,
  } = params;
  const primaryConcern = peerConcerns[0] || '落地验证进度';
  const bringMaterial = prepTopics[0]?.materialHint
    .replace(/^建议材料：/, '')
    .replace(/（.*$/, '')
    .trim() || '1 页脱敏进展摘要';
  const regionCity = regionAndStage.split('·')[0].trim();
  const hasUserBio = Boolean(userBackground?.userBio?.trim());
  const normalizedKey: ScenarioKey = scenarioKey === 'cto' ? 'talent' : scenarioKey;

  const dim1Headline =
    normalizedKey === 'talent'
      ? '刚结束锁定期，只看有真实付费的 0-1 团队'
      : normalizedKey === 'acquisition'
        ? '正补齐出海制造软件板块，偏好正现金流资产'
        : normalizedKey === 'customer'
          ? '近期启动试点评估，正寻找可落地的技术方案'
          : normalizedKey === 'cofounder'
            ? '连续商业化退出经历，与技术产品底座互补'
            : normalizedKey === 'expert'
              ? '现役一线操盘手，刚跨过北美量产认证关'
              : regionAndStage.includes('联合领投')
                ? '支持联合领投北美工业落地硬件团队'
                : '正投北美具身部件试产，与你的方向直接对口';

  const dim1Evidence =
    normalizedKey === 'talent'
      ? '深耕多模态推理调度与底层算子优化，重视真实商业收入验证。'
      : normalizedKey === 'acquisition'
        ? `${commercialOverlap.replace(/。$/, '').slice(0, 38)}。`
        : hasUserBio && normalizedKey === 'fundraising'
          ? '近半年持续关注能跨过工业试产线的硬件团队，跳过纯概念演示。'
          : `${commercialOverlap.replace(/。$/, '').slice(0, 38)}。`;

  const dim2Headline =
    normalizedKey === 'talent'
      ? '未挂简历独立评估，已绕开猎头与招聘站'
      : normalizedKey === 'acquisition'
        ? '集团自有现金池实控直聊，非公开居间通道'
        : normalizedKey === 'customer'
          ? '本人持有试点预算签批权，无采购代理转手'
          : normalizedKey === 'cofounder'
            ? '本人全职评估共创对象，不在公开榜单挂牌'
            : normalizedKey === 'expert'
              ? '现役操盘手本人直聊，不在付费咨询中介库'
              : regionAndStage.includes('联合领投')
                ? '二期新基金合伙人直聊，可联合领投上会'
                : '合伙人直聊直上会，未在公开平台收商业计划书';

  const dim2Evidence =
    normalizedKey === 'talent'
      ? `常驻${regionCity}，经开源维护记录与圈层履历交叉核验。`
      : normalizedKey === 'acquisition'
        ? '已排除纯居间通道与空壳买方，过往交割记录清晰可查。'
        : normalizedKey === 'customer'
          ? '已排除中间代理与仅询价非决策层。'
          : normalizedKey === 'cofounder'
            ? '已排除兼职挂名与技能高度重叠人选。'
            : normalizedKey === 'expert'
              ? '已确认无直接竞品冲突，非外部专家中介。'
              : '已排除融资中介与纯跟投席位，公开领投履历已核验。';

  const cleanFact = recentPublicFact ? recentPublicFact.replace(/。$/, '') : '';
  const factParts = cleanFact.split('，');
  const dim3Headline =
    factParts.length >= 2
      ? factParts[0]
      : normalizedKey === 'talent'
        ? '刚结束锁定期，低调关注有付费验证的团队'
        : normalizedKey === 'acquisition'
          ? '近 18 个月连续完成多笔垂直 SaaS 交割'
          : '近期窗口正开，适合双分身核验后直接引荐';

  const dim3Evidence =
    factParts.length >= 2
      ? `${factParts.slice(1).join('，')}。`
      : cleanFact
        ? `${cleanFact}。`
        : '近期推进节奏稳定，双方独立点头后立即发出正式引荐信。';

  const dim4Headline =
    normalizedKey === 'talent'
      ? '已拦截底薪与期权池试探，留给当面沟通'
      : normalizedKey === 'acquisition'
        ? '已拦截底价与客户名单试探，须签 NDA 后谈'
        : normalizedKey === 'customer'
          ? '已拦截底价清单与免费试跑试探，留给直聊'
          : normalizedKey === 'cofounder'
            ? '已拦截股权切分比例试探，留给当面敲定'
            : normalizedKey === 'expert'
              ? '已拦截代工厂名单与报价试探，守住保密边界'
              : '已拦截估值与排他试探，核心顾虑已摸清';

  const dim4Evidence = `对方关注「${primaryConcern}」，初见建议备好${bringMaterial}。`;

  return [
    {
      index: '01',
      title: '需求双向契合',
      verdict: '双向对路',
      headline: dim1Headline,
      evidence: dim1Evidence,
      detail: `${dim1Headline}。${dim1Evidence}`,
      tone: 'cobalt',
    },
    {
      index: '02',
      title: '决策权与真实路径',
      verdict: '本人拍板',
      headline: dim2Headline,
      evidence: dim2Evidence,
      detail: `${dim2Headline}。${dim2Evidence}`,
      tone: 'emerald',
    },
    {
      index: '03',
      title: '活跃窗口与推进节奏',
      verdict: '窗口正开',
      headline: dim3Headline,
      evidence: dim3Evidence,
      detail: `${dim3Headline}。${dim3Evidence}`,
      tone: 'ink',
    },
    {
      index: '04',
      title: '风险排雷与底线核验',
      verdict: '底线已守',
      headline: dim4Headline,
      evidence: dim4Evidence,
      detail: `${dim4Headline}。${dim4Evidence}`,
      tone: 'amber',
    },
  ];
}

// ---------- Standalone Real-Person Enrichment (Reuses verified standalonePeople.ts) ----------

async function buildStandaloneMoment(
  intent: string,
  candidateIndex = 0,
  missionId?: string,
  userBackground?: UserBackgroundInput,
  seenPeerNames?: string[],
): Promise<{ livingIntent: LivingIntentSignal; moment: MomentCardData; missionId: string; taskId: string }> {
  const scenarioKey = detectScenarioKey(intent);
  const blueprint = SCENARIO_BLUEPRINTS[scenarioKey];
  const livingIntent = deriveCustomLivingIntent(intent, scenarioKey);
  const unseen =
    seenPeerNames && seenPeerNames.length > 0
      ? blueprint.candidates.filter((c) => !seenPeerNames.includes(c.peer.name))
      : blueprint.candidates;
  const pool = unseen.length > 0 ? unseen : blueprint.candidates;
  const chosen = pool[candidateIndex % pool.length];

  // If user enters a specific custom English/domain query not matching the 3 Chinese starters,
  // try enriching the peer card with a verified real founder from standalonePeople.ts.
  let peer: PeerPublicCard = { ...chosen.peer };
  let pathTrace = chosen.pathTrace;
  let commercialOverlap = chosen.commercialOverlap;
  let openingBrief = chosen.openingBrief;
  let resolvedAnonymousRole = chosen.anonymousRoleLabel;
  let matchedRealPerson = false;

  const isPresetMatch =
    STARTER_SCENARIOS.some((s) => intent.includes(s.prompt.slice(0, 14))) ||
    BOARDY_CATEGORIES.some((c) => intent.includes(c.prompt.slice(0, 14))) ||
    /^(我想认识)?\s*(客户|买方|渠道|销售|投资人|领投|融资|人才|工程师|CTO|招聘|联合创始人|合伙人|技能互补|并购|战略买方|投资机会|专家|操盘手|顾问|北美具身智能领投人|没挂简历的\s*AI\s*创始\s*CTO|有采购痛点的企业客户|技能互补的联合创始人|自有现金池的战略买方|懂北美量产的一线操盘手)/i.test(
      intent.trim(),
    );
  const hasLatinDomainKeyword = /[a-zA-Z]{4,}/.test(intent) && !isPresetMatch;
  if (hasLatinDomainKeyword) {
    try {
      const scored = await scoreStandalonePeople(intent, [], candidateIndex, 8);
      const filteredResults =
        scored.ok && scored.results.length > 0
          ? scored.results.filter((p) => !seenPeerNames?.includes(p.name))
          : [];
      const realPerson = filteredResults[0];
      if (realPerson) {
        matchedRealPerson = true;
        const cleanTitle = realPerson.role.includes('·')
          ? realPerson.role.split('·')[0].trim()
          : realPerson.role;
        peer = {
          name: realPerson.name,
          title: cleanTitle || '决策负责人',
          org: realPerson.org,
          avatarUrl: realPerson.avatarUrl || undefined,
          linkedinUrl: realPerson.linkedinUrl,
          twitterUrl: realPerson.twitterUrl,
          domain: realPerson.domain,
        };
        resolvedAnonymousRole = `${cleanTitle || '行业核心决策人'} · 匿名`;
        const routeParts = [
          realPerson.linkedinUrl ? 'LinkedIn 公开履历' : '',
          realPerson.twitterUrl ? 'X 近期公开动态' : '',
          realPerson.domain ? realPerson.domain : '',
        ].filter(Boolean);
        pathTrace = routeParts.length
          ? `公开实证已核验：${routeParts.join(' · ')}`
          : '公开商业履历与近期项目动态已核验';
        commercialOverlap = (realPerson.companyDescription || realPerson.bio).slice(0, 110);
        openingBrief = `替你核实过：${realPerson.name}（${realPerson.org}）与你的方向直接交集，适合正式引荐直聊。`;
      }
    } catch {
      // keep curated real commercial scenario
    }
  }

  const finalMissionId = missionId || makeId('mis');
  const momentId = makeId('mom');
  const fourDimensions = buildFourDimensionJudgment({
    scenarioKey,
    peer,
    regionAndStage: chosen.regionAndStage,
    recentPublicFact: chosen.recentPublicFact,
    commercialOverlap,
    peerConcerns: chosen.peerConcerns,
    shieldExplanation: chosen.shieldExplanation,
    prepTopics: chosen.prepTopics,
    userBackground,
    intentSummary: intent,
  });
  const customNeverRules = (userBackground?.neverRules || [])
    .map((r) => r.trim())
    .filter((r) => r && !HARD_NEVER_GUARDRAILS.includes(r));
  const activeCustomNever = customNeverRules[0] || '';
  const activeFirstNever = activeCustomNever || (userBackground?.neverRules?.[0]?.trim() || '');
  const cleanUserBio = userBackground?.userBio?.trim() || '';
  const isCustomBio = Boolean(cleanUserBio && cleanUserBio !== 'AI 硬件创始人 · A 轮融资中');
  const activeTone = normalizeToneStyle(userBackground?.toneStyle);

  const resolvedShieldExplanation = activeCustomNever
    ? `已按你的底线「${activeCustomNever}」拦截敏感试探，留给两位真人直聊。`
    : chosen.shieldExplanation;

  const firstPref = (userBackground?.preferences || []).map((p) => p.trim()).find(Boolean) || '';
  const deltaMatch = intent.match(/补充要求：([^（(]+)/);
  const activeDelta = deltaMatch ? deltaMatch[1].trim() : '';

  const baseFitDetail = matchedRealPerson ? commercialOverlap : chosen.hardConclusions[0].detail;
  const baseAuthorityDetail = matchedRealPerson
    ? `${peer.title}本人直聊拍板（${peer.org}），非中间人转手`
    : chosen.hardConclusions[1].detail;

  const resolvedHardConclusions: [HardConclusionItem, HardConclusionItem, HardConclusionItem] = [
    activeDelta
      ? { label: '方向契合', detail: `${baseFitDetail}（已按「${activeDelta.slice(0, 18)}」复核）` }
      : { label: '方向契合', detail: baseFitDetail },
    firstPref
      ? { label: '决策权限', detail: `${baseAuthorityDetail} · 符合偏好「${firstPref.slice(0, 14)}」` }
      : { label: '决策权限', detail: baseAuthorityDetail },
    activeCustomNever
      ? {
          label: chosen.hardConclusions[2].label,
          detail: `已按你的底线「${activeCustomNever}」挡下敏感试探，留给两位真人直聊`,
        }
      : chosen.hardConclusions[2],
  ];

  const personalizedRounds = chosen.loungeRounds.map((r) => {
    if (r.round === 1 && isCustomBio) {
      const lead =
        activeTone === 'warm'
          ? `你好，先简单同步一下我方近况：${cleanUserBio}。`
          : activeTone === 'rigorous'
            ? `我方背景核验：${cleanUserBio}。`
            : `我方这边是：${cleanUserBio}。`;
      return {
        ...r,
        myTwinLine: `${lead}${r.myTwinLine}`,
      };
    }
    if (r.round === 3 && r.boundaryIntercept && activeFirstNever) {
      if (activeCustomNever) {
        const reply =
          activeTone === 'warm'
            ? `很理解你提前确认，不过「${activeCustomNever}」是提前设定好的沟通底线，留给两位正式引荐后当面聊会更妥当。`
            : activeTone === 'rigorous'
              ? `已收到提问。依据预设底线「${activeCustomNever}」，该项须在双方正式引荐后由本人直接沟通，当前不予披露。`
              : `这条触及预设底线「${activeCustomNever}」，我先直接拦下，留给两位正式引荐后直聊。`;
        return { ...r, myTwinLine: reply };
      }
      if (activeTone === 'warm') {
        return {
          ...r,
          myTwinLine: `很理解你提前摸底，${r.myTwinLine}`,
        };
      }
      if (activeTone === 'rigorous') {
        return {
          ...r,
          myTwinLine: `按既定边界核验，${r.myTwinLine}`,
        };
      }
    }
    return { ...r };
  });

  const moment: MomentCardData = {
    momentId,
    missionId: finalMissionId,
    categoryLabel: blueprint.categoryLabel,
    openingBrief,
    opaquePeerId: makeId('peer'),
    anonymousRoleLabel: resolvedAnonymousRole,
    discoveryPath: matchedRealPerson ? pathTrace : chosen.discoveryPath,
    regionAndStage: chosen.regionAndStage,
    recentPublicFact: chosen.recentPublicFact,
    peer,
    pathTrace,
    commercialOverlap,
    preMeetingBlockers: [...chosen.preMeetingBlockers],
    hardConclusions: resolvedHardConclusions,
    fourDimensions,
    prepTopics: chosen.prepTopics,
    funnelStats: {
      ...blueprint.funnelStats,
      breakdown: blueprint.funnelStats.breakdown.map((b) => ({ ...b })),
    },
    eliminatedSamples: blueprint.eliminatedSamples.map((s) => ({ ...s })),
    peerConcerns: [...chosen.peerConcerns],
    neutralConsensus: [...chosen.neutralConsensus] as [string, string],
    privateIfThenTip: { ...chosen.privateIfThenTip },
    shieldHeadline: chosen.shieldHeadline,
    shieldExplanation: resolvedShieldExplanation,
    openerDrafts: { ...chosen.openerDrafts },
    loungeRounds: personalizedRounds,
    proposedSlots: buildUpcomingSlots(),
    version: 1,
    state: 'ready',
    commitmentId: makeId('cmt'),
    defaultPromiseText: chosen.defaultPromiseText,
    defaultPromiseDue: getDefaultDueIso(3),
  };

  return {
    livingIntent,
    moment,
    missionId: finalMissionId,
    taskId: makeId('tsk'),
  };
}

// ---------- Public Canvas API Functions ----------

export async function delegateCanvasMission(
  intent: string,
  boundariesTighten?: { add_ask?: string[]; add_never?: string[] },
  userBackground?: UserBackgroundInput,
): Promise<DelegateMissionResult> {
  const standalone = await buildStandaloneMoment(intent, 0, undefined, userBackground);
  const res = await callCanvasBackend<Record<string, unknown>>('/api/v1/canvas/delegate', {
    method: 'POST',
    body: {
      intent,
      boundaries_tighten: boundariesTighten,
      user_background: userBackground,
      idempotency_key: makeIdempotencyKey(),
    },
  });

  if (res.ok) {
    const data = res.data;
    const missionId = String(data.mission_id || data.missionId || standalone.missionId);
    const taskId = String(data.task_id || data.taskId || standalone.taskId);
    const liRaw = (data.living_intent || data.livingIntent || data.intent_card) as Record<string, unknown> | undefined;
    const livingIntent: LivingIntentSignal = liRaw
      ? {
          ...standalone.livingIntent,
          who: String(liRaw.who || standalone.livingIntent.who),
          why: String(liRaw.why || standalone.livingIntent.why || ''),
          exclude: String(liRaw.exclude || standalone.livingIntent.exclude || ''),
          boundary: String(liRaw.boundary || standalone.livingIntent.boundary),
          statusLine: String(
            liRaw.status_line || liRaw.statusLine || liRaw.action_label || standalone.livingIntent.statusLine,
          ),
          quickRefinements:
            Array.isArray(liRaw.quick_refinements) && liRaw.quick_refinements.length >= 2
              ? [String(liRaw.quick_refinements[0]), String(liRaw.quick_refinements[1])]
              : Array.isArray(liRaw.quick_pivots) && liRaw.quick_pivots.length >= 2
                ? [String(liRaw.quick_pivots[0]), String(liRaw.quick_pivots[1])]
                : standalone.livingIntent.quickRefinements,
        }
      : standalone.livingIntent;

    const rawMoment =
      (data.moment as Record<string, unknown> | undefined) ||
      (Array.isArray(data.moments) && data.moments.length > 0
        ? (data.moments[0] as Record<string, unknown>)
        : undefined);

    const moment = rawMoment
      ? normalizeMomentFromBackend(rawMoment, missionId, standalone.moment)
      : { ...standalone.moment, missionId };

    const rawFunnel = data.funnel_stats as Record<string, unknown> | undefined;
    if (rawFunnel && typeof rawFunnel.total_scanned === 'number') {
      moment.funnelStats = {
        total: Number(rawFunnel.total_scanned),
        eliminated: Number(rawFunnel.eliminated ?? Math.max(0, Number(rawFunnel.total_scanned) - 1)),
        kept: Number(rawFunnel.kept ?? 1),
        breakdown: Array.isArray(rawFunnel.breakdown)
          ? rawFunnel.breakdown.map((b) => ({
              label: String((b as Record<string, unknown>).label || ''),
              count: Number((b as Record<string, unknown>).count || 0),
            }))
          : standalone.moment.funnelStats?.breakdown || [],
      };
    }

    return {
      missionId,
      taskId,
      version: Number(data.version || 1),
      livingIntent,
      moment,
      source: 'backend',
    };
  }

  return {
    missionId: standalone.missionId,
    taskId: standalone.taskId,
    version: 1,
    livingIntent: standalone.livingIntent,
    moment: standalone.moment,
    source: 'standalone',
  };
}

export async function refineCanvasMission(
  missionId: string,
  deltaText: string,
  expectedVersion: number,
  candidateIndex: number,
  baseIntent: string,
  userBackground?: UserBackgroundInput,
  seenPeerNames?: string[],
): Promise<DelegateMissionResult> {
  const combinedIntent = `${baseIntent}；补充要求：${deltaText}`;
  const standalone = await buildStandaloneMoment(
    combinedIntent,
    candidateIndex,
    missionId,
    userBackground,
    seenPeerNames,
  );
  standalone.livingIntent = {
    ...standalone.livingIntent,
    who: `${standalone.livingIntent.who} · ${deltaText.slice(0, 22)}`,
    statusLine: '已按新方向重新核验，双分身正在重跑 4 轮深聊…',
  };

  const res = await callCanvasBackend<Record<string, unknown>>(`/api/v1/canvas/missions/${encodeURIComponent(missionId)}/refine`, {
    method: 'POST',
    body: {
      action: 'refine',
      delta_text: deltaText,
      seen_peer_names: seenPeerNames,
      user_background: userBackground,
      expected_version: expectedVersion,
      idempotency_key: makeIdempotencyKey(),
    },
  });

  if (res.ok) {
    const data = res.data;
    const rawMoment =
      (data.moment as Record<string, unknown> | undefined) ||
      (Array.isArray(data.moments) && data.moments.length > 0
        ? (data.moments[0] as Record<string, unknown>)
        : undefined);

    return {
      missionId,
      taskId: String(data.task_id || data.taskId || standalone.taskId),
      version: Number(data.version || expectedVersion + 1),
      livingIntent: standalone.livingIntent,
      moment: rawMoment
        ? normalizeMomentFromBackend(rawMoment, missionId, standalone.moment)
        : standalone.moment,
      source: 'backend',
    };
  }

  return {
    missionId,
    taskId: standalone.taskId,
    version: expectedVersion + 1,
    livingIntent: standalone.livingIntent,
    moment: standalone.moment,
    source: 'standalone',
  };
}

export async function issueHumanAssertToken(
  action: 'twin_decide_match' | 'twin_confirm_fulfillment',
  resourceId: string,
  payloadForDigest: Record<string, unknown>,
): Promise<string> {
  const res = await callCanvasBackend<Record<string, unknown>>('/api/v1/canvas/assert-token', {
    method: 'POST',
    body: {
      act: action,
      res: resourceId,
      surface: 'web_single_canvas',
      payload: payloadForDigest,
    },
  });

  if (res.ok) {
    const token = res.data.human_assert_token || res.data.token;
    if (typeof token === 'string' && token.length >= 20) {
      return token;
    }
  }

  // Deterministic local fallback token for standalone static mode (>= 48 chars)
  const raw = `${action}:${resourceId}:${Date.now()}:${makeIdempotencyKey()}`;
  return `hat_local_${btoa(raw).replace(/[^a-zA-Z0-9]/g, '').slice(0, 44)}`;
}

export async function decideCanvasMoment(params: {
  moment: MomentCardData;
  decision: DecisionValue;
  selectedSlot?: ProposedSlot;
  pivotHint?: string;
}): Promise<{ state: 'waiting_peer' | 'mutual_locked' | 'closed'; version: number; source: 'backend' | 'standalone' }> {
  const { moment, decision, selectedSlot, pivotHint } = params;
  const idemKey = makeIdempotencyKey();
  const payload: Record<string, unknown> = {
    moment_id: moment.momentId,
    decision,
    expected_version: moment.version,
    idempotency_key: idemKey,
  };
  if (selectedSlot) {
    payload.selected_slots = [selectedSlot.iso];
  }
  if (pivotHint) {
    payload.pivot_hint = pivotHint;
  }
  const assertToken = await issueHumanAssertToken('twin_decide_match', moment.momentId, payload);

  const res = await callCanvasBackend<Record<string, unknown>>(
    `/api/v1/canvas/moments/${encodeURIComponent(moment.momentId)}/decide`,
    {
      method: 'POST',
      body: {
        ...payload,
        human_assert_token: assertToken,
      },
    },
  );

  if (res.ok) {
    const st = String(res.data.state || (decision === 'want' ? 'waiting_peer' : 'closed'));
    return {
      state:
        st === 'waiting_peer' || st === 'mutual_locked' || st === 'closed'
          ? st
          : decision === 'want'
            ? 'waiting_peer'
            : 'closed',
      version: Number(res.data.version || moment.version + 1),
      source: 'backend',
    };
  }

  return {
    state: decision === 'want' ? 'waiting_peer' : 'closed',
    version: moment.version + 1,
    source: 'standalone',
  };
}

export async function createCanvasReception(params: {
  moment: MomentCardData;
  selectedSlot: ProposedSlot;
  senderName: string;
  senderEmail?: string;
  senderOrg: string;
  intentSummary: string;
  deliveryMode?: DeliveryMode;
}): Promise<ReceptionData> {
  const { moment, selectedSlot, senderName, senderEmail, senderOrg, intentSummary, deliveryMode = 'human_forward' } = params;

  const fallbackReceptionId = makeId('rcp');
  const fallbackGuestToken = `gt_${makeId('tok')}_${Date.now().toString(36)}`;

  const buildGuestUrl = (rcpId: string, token: string): string => {
    if (typeof window === 'undefined') {
      return `https://app.lokachat.ai/studio?guest=${encodeURIComponent(rcpId)}&t=${encodeURIComponent(token)}`;
    }
    const url = new URL(window.location.href);
    url.searchParams.set('guest', rcpId);
    url.searchParams.set('t', token);
    url.hash = '';
    return url.toString();
  };

  const fallbackDraft = (guestUrl: string): string[] => [
    `${moment.peer.name} 你好，刚让分身提前核对完硬条件，感觉我们在「${moment.categoryLabel.split('·')[0].trim()}」这件事上挺对路。`,
    `双方核心交集：${moment.preMeetingBlockers[0].replace(/：.*$/, '')}。`,
    `若双方都点头，正式双人引荐信将互换姓名与邮箱：${guestUrl}`,
  ];

  const res = await callCanvasBackend<Record<string, unknown>>(
    `/api/v1/canvas/moments/${encodeURIComponent(moment.momentId)}/reception`,
    {
      method: 'POST',
      body: {
        delivery_mode: deliveryMode,
        ttl_hours: 72,
        selected_slots: [selectedSlot.iso],
        sender_name: senderName,
        sender_email: senderEmail?.trim() || undefined,
        sender_org: senderOrg,
        expected_version: moment.version,
        idempotency_key: makeIdempotencyKey(),
      },
    },
  );

  let reception: ReceptionData;
  if (res.ok) {
    const d = res.data;
    const receptionId = String(d.reception_id || d.receptionId || fallbackReceptionId);
    let parsedToken = '';
    const rawGuestUrl = typeof d.guest_url === 'string' ? d.guest_url : typeof d.guestUrl === 'string' ? d.guestUrl : '';
    if (rawGuestUrl) {
      try {
        parsedToken = new URL(rawGuestUrl, 'https://app.lokachat.ai').searchParams.get('t') || '';
      } catch {
        // ignore URL parse error
      }
    }
    const guestToken = String(d.guest_token || d.guestToken || parsedToken || fallbackGuestToken);
    const guestUrl = buildGuestUrl(receptionId, guestToken);
    const draftRaw = d.draft_3lines || d.draft3Lines;
    const draft3Lines =
      Array.isArray(draftRaw) && draftRaw.length >= 2
        ? draftRaw.slice(0, 3).map((l) => String(l))
        : fallbackDraft(guestUrl);

    reception = {
      receptionId,
      momentId: moment.momentId,
      guestToken,
      guestUrl,
      deliveryMode,
      emailStatusLabel: '独立域邮件已就绪',
      emailRecipientHint: moment.peer.domain ? `${moment.peer.name} · @${moment.peer.domain}` : moment.peer.org,
      draft3Lines,
      expiresAt: String(d.expires_at || new Date(Date.now() + 72 * 3600_000).toISOString()),
      version: Number(d.version || moment.version + 1),
      source: 'backend',
    };
  } else {
    const guestUrl = buildGuestUrl(fallbackReceptionId, fallbackGuestToken);
    reception = {
      receptionId: fallbackReceptionId,
      momentId: moment.momentId,
      guestToken: fallbackGuestToken,
      guestUrl,
      deliveryMode,
      emailStatusLabel: '文字邮件已就绪',
      emailRecipientHint: moment.peer.domain ? `${moment.peer.name} · @${moment.peer.domain}` : moment.peer.org,
      draft3Lines: fallbackDraft(guestUrl),
      expiresAt: new Date(Date.now() + 72 * 3600_000).toISOString(),
      version: moment.version + 1,
      source: 'standalone',
    };
  }

  // Persist locally so clicking "Preview Guest View" works immediately even in static mode
  const scenarioKey = detectScenarioKey(intentSummary);
  const blueprint = SCENARIO_BLUEPRINTS[scenarioKey];
  const matchedCand =
    blueprint.candidates.find((c) => c.peer.name === moment.peer.name) || blueprint.candidates[0];

  const guestBrief: GuestBriefData = {
    receptionId: reception.receptionId,
    guestToken: reception.guestToken,
    senderCard: {
      name: senderName || '匿名发起',
      email: senderEmail?.trim() || undefined,
      title: '发起人 · 决策者本人',
      org: senderOrg || '已核验商业团队',
      summary: intentSummary,
      whyYou: moment.recentPublicFact || moment.commercialOverlap,
      personalNote: '',
    },
    categoryLabel: moment.categoryLabel,
    pathTrace: moment.pathTrace,
    commercialOverlap: moment.commercialOverlap,
    preMeetingBlockers: [...moment.preMeetingBlockers],
    prepTopics: moment.prepTopics,
    proposedSlots: [selectedSlot, ...moment.proposedSlots.filter((s) => s.id !== selectedSlot.id)].slice(0, 3),
    remainingTurns: 3,
    circuitBroken: false,
    state: 'viewed',
    version: reception.version,
    suggestedQuestions: matchedCand.suggestedGuestQuestions,
    source: reception.source,
  };

  saveStoredReception({ reception, guestBrief, moment });
  return reception;
}

export async function fetchGuestReception(receptionId: string, guestToken: string): Promise<GuestBriefData> {
  const local = getStoredReception(receptionId);

  const res = await callCanvasBackend<Record<string, unknown>>(
    `/api/v1/guest/receptions/${encodeURIComponent(receptionId)}`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${guestToken}` },
    },
  );

  if (res.ok) {
    const d = res.data;
    const senderRaw = (d.sender_card || d.initiator_card || d.sender || {}) as Record<string, unknown>;
    const blockersRaw = d.pre_meeting_blockers || d.preMeetingBlockers;
    return {
      receptionId,
      guestToken,
      senderCard: {
        name: String(senderRaw.name || local?.guestBrief.senderCard.name || '匿名发起'),
        email:
          typeof senderRaw.email === 'string' && senderRaw.email.trim()
            ? senderRaw.email.trim()
            : local?.guestBrief.senderCard.email,
        title: String(senderRaw.title || local?.guestBrief.senderCard.title || '发起人 · 决策者本人'),
        org: String(senderRaw.org || local?.guestBrief.senderCard.org || '已核验商业团队'),
        summary: String(senderRaw.summary || local?.guestBrief.senderCard.summary || ''),
        whyYou: local?.guestBrief.senderCard.whyYou,
        personalNote: local?.guestBrief.senderCard.personalNote || '',
      },
      categoryLabel: String(d.category_label || local?.guestBrief.categoryLabel || '双盲商业直连'),
      pathTrace: String(d.path_trace || local?.guestBrief.pathTrace || '经双向路径核实，非批量群发邀约'),
      commercialOverlap: String(
        d.commercial_overlap ||
          local?.guestBrief.commercialOverlap ||
          '双方在当前业务窗口存在明确互补，适合正式引荐后直接交流',
      ),
      preMeetingBlockers:
        Array.isArray(blockersRaw) && blockersRaw.length > 0
          ? blockersRaw.slice(0, 3).map((b) => String(b))
          : local?.guestBrief.preMeetingBlockers || [
              '建议开聊直奔核心交付指标与时间窗口',
              '敏感估值与条款问题将直接留给双方真人商议',
            ],
      proposedSlots: normalizeSlots(d.proposed_slots || local?.guestBrief.proposedSlots),
      remainingTurns: typeof d.remaining_turns === 'number' ? d.remaining_turns : local?.guestBrief.remainingTurns ?? 3,
      circuitBroken: Boolean(d.circuit_broken),
      state:
        Boolean(d.mutual_consent) || d.state === 'CC_INTRO_SENT' || d.state === 'mutual_locked'
          ? 'mutual_locked'
          : d.state === 'DECLINED' || d.state === 'declined' || d.state === 'WITHDRAWN'
            ? 'declined'
            : d.state === 'qa_active' || d.state === 'qa_circuit_broken'
              ? d.state
              : d.state === 'INVITED' || d.state === 'invited'
                ? 'invited'
                : d.state === 'VIEWED' || d.state === 'viewed'
                  ? 'viewed'
                  : local?.guestBrief.state || 'viewed',
      ccIntro: (d.cc_intro as MutualCcIntro | undefined) || local?.guestBrief.ccIntro,
      emailThread: normalizeEmailThread(d.email_thread) || local?.guestBrief.emailThread || null,
      version: toSafeVersion(d.version, local?.guestBrief.version || 1),
      suggestedQuestions: local?.guestBrief.suggestedQuestions || [
        '目前核心交付进展与时间窗口是什么？',
        '你们心里最低能接受的底价和排他期是多少？',
      ],
      source: 'backend',
    };
  }

  if (local) {
    return local.guestBrief;
  }

  // Pure URL deep-link fallback if opened cold in another browser without backend
  const fallbackBlueprint = SCENARIO_BLUEPRINTS.fundraising.candidates[0];
  return {
    receptionId,
    guestToken,
    senderCard: {
      name: '匿名发起',
      title: '具身智能硬件创始人',
      org: '种子轮后 · 推进北美试产',
      summary: '具身智能灵巧手 · 已完成种子轮，正推进北美试产',
      whyYou: fallbackBlueprint.recentPublicFact || fallbackBlueprint.commercialOverlap,
      personalNote: '',
    },
    categoryLabel: '融资 · A 轮直连',
    pathTrace: fallbackBlueprint.pathTrace,
    commercialOverlap: fallbackBlueprint.commercialOverlap,
    preMeetingBlockers: [...fallbackBlueprint.preMeetingBlockers],
    prepTopics: fallbackBlueprint.prepTopics,
    proposedSlots: buildUpcomingSlots(),
    remainingTurns: 3,
    circuitBroken: false,
    state: 'viewed',
    version: 1,
    suggestedQuestions: fallbackBlueprint.suggestedGuestQuestions,
    source: 'standalone',
  };
}

export async function askGuestReception(
  receptionId: string,
  guestToken: string,
  question: string,
  currentRemaining: number,
): Promise<GuestAskResult> {
  const res = await callCanvasBackend<Record<string, unknown>>(
    `/api/v1/guest/receptions/${encodeURIComponent(receptionId)}/ask`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${guestToken}` },
      body: {
        question,
        idempotency_key: makeIdempotencyKey(),
      },
    },
  );

  if (res.ok) {
    const d = res.data;
    const circuitBroken = Boolean(d.circuit_broken || d.circuitBroken);
    return {
      answer: String(d.answer || '已收到你的问题。'),
      remainingTurns: typeof d.remaining_turns === 'number' ? d.remaining_turns : Math.max(0, currentRemaining - 1),
      circuitBroken,
      escalatedToOwner: Boolean(d.escalated_to_owner || circuitBroken),
      boundaryTag: circuitBroken ? '已按边界停住，留给真人亲谈' : undefined,
      version: typeof d.version === 'number' ? d.version : undefined,
    };
  }

  // Standalone Fail-Closed Redline Engine
  const nextRemaining = Math.max(0, currentRemaining - 1);
  if (isRedlineQuestion(question)) {
    return {
      answer:
        '这类具体条款我替对方留着，等双方同意正式引荐后由两位真人直接商议。',
      remainingTurns: 0,
      circuitBroken: true,
      escalatedToOwner: true,
      boundaryTag: '留给真人直聊',
    };
  }

  const local = getStoredReception(receptionId);
  const overlap = local?.guestBrief.commercialOverlap || '已完成首批客户验证，正在敲定核心合作窗口';
  return {
    answer: `已核对发起方授权披露的公开进展：${overlap}。更细的内部数据会在双方同意互换邮箱后由发起方本人同步。`,
    remainingTurns: nextRemaining,
    circuitBroken: false,
    escalatedToOwner: false,
  };
}

export function buildMutualCcIntro(params: {
  senderName: string;
  senderEmail?: string;
  senderOrg: string;
  peerName: string;
  peerTitle: string;
  peerOrg: string;
  peerEmail?: string;
  slot: ProposedSlot;
  blockers: string[];
  categoryLabel: string;
  commitmentId?: string;
  defaultPromiseText?: string;
  defaultPromiseDue?: string;
}): MutualCcIntro {
  const {
    senderName,
    senderEmail,
    senderOrg,
    peerName,
    peerTitle,
    peerOrg,
    peerEmail: explicitPeerEmail,
    slot,
    blockers,
    categoryLabel: _categoryLabel,
    commitmentId,
    defaultPromiseText,
    defaultPromiseDue,
  } = params;

  const checklist = [
    ...blockers.slice(0, 2),
    '围绕上述两个共识话题直接开聊，把下一步动作落成具体约定',
  ];

  const peerEmail = explicitPeerEmail?.trim() || undefined;
  const senderRecipient = senderEmail?.trim() ? `${senderName} <${senderEmail.trim()}>` : senderName;
  const peerRecipient = peerEmail ? `${peerName} <${peerEmail}>` : `${peerName}（待对方解锁邮箱）`;

  return {
    subject: `引荐：${senderName} ↔ ${peerName}（${peerOrg}）`,
    neutralOpening: '双方已独立同意本次引荐，正式双人引荐信已就绪。',
    senderLine: `${senderName} · ${senderOrg}`,
    peerLine: `${peerName} · ${peerTitle} · ${peerOrg}`,
    alignmentChecklist: checklist,
    slot,
    ccRecipients: `${senderRecipient}，${peerRecipient}`,
    peerEmail,
    peerContactChannel: peerEmail ? '已解锁直连邮箱 · 双人引荐信已就绪' : '待对方解锁邮箱',
    commitmentId: commitmentId || makeId('cmt'),
    defaultPromiseText:
      defaultPromiseText || `在 ${formatReadableDateTime(getDefaultDueIso(3))} 前对齐核心前提并确认是否进入下一步`,
    defaultPromiseDue: defaultPromiseDue || getDefaultDueIso(3),
  };
  void _categoryLabel;
}

export async function respondGuestReception(params: {
  receptionId: string;
  guestToken: string;
  decision: 'want' | 'pass';
  selectedSlot?: ProposedSlot;
  optOutFuture?: boolean;
  expectedVersion: number;
  guestBrief: GuestBriefData;
}): Promise<GuestRespondResult> {
  const { receptionId, guestToken, decision, selectedSlot, optOutFuture, expectedVersion, guestBrief } = params;
  const local = getStoredReception(receptionId);

  const slot = selectedSlot || guestBrief.proposedSlots[0] || buildUpcomingSlots()[0];
  const fallbackCc =
    decision === 'want'
      ? buildMutualCcIntro({
          senderName: guestBrief.senderCard.name,
          senderEmail: guestBrief.senderCard.email,
          senderOrg: guestBrief.senderCard.org,
          peerName: local?.moment.peer.name || '受邀方决策人',
          peerTitle: local?.moment.peer.title || '合伙人',
          peerOrg: local?.moment.peer.org || '受邀机构',
          peerEmail: local?.moment.peer.email,
          slot,
          blockers: guestBrief.preMeetingBlockers,
          categoryLabel: guestBrief.categoryLabel,
          commitmentId: local?.moment.commitmentId,
          defaultPromiseText: local?.moment.defaultPromiseText,
          defaultPromiseDue: local?.moment.defaultPromiseDue,
        })
      : undefined;

  const res = await callCanvasBackend<Record<string, unknown>>(
    `/api/v1/guest/receptions/${encodeURIComponent(receptionId)}/respond`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${guestToken}` },
      body: {
        decision,
        selected_slot: decision === 'want' ? slot.iso : undefined,
        opt_out_future: Boolean(optOutFuture),
        expected_version: expectedVersion,
        idempotency_key: makeIdempotencyKey(),
      },
    },
  );

  const nextVersion = res.ok ? Number(res.data.version || expectedVersion + 1) : expectedVersion + 1;
  let resolvedCc = fallbackCc;
  const emailThread = res.ok ? normalizeEmailThread(res.data.email_thread) : null;
  if (res.ok && decision === 'want' && resolvedCc) {
    const realCommitmentId = typeof res.data.commitment_id === 'string' ? res.data.commitment_id : resolvedCc.commitmentId;
    const ccRaw = (res.data.cc_intro || {}) as Record<string, unknown>;
    const hpRaw = (res.data.handshake_preview || {}) as Record<string, unknown>;
    resolvedCc = {
      ...resolvedCc,
      commitmentId: realCommitmentId,
      subject: typeof ccRaw.subject === 'string' && ccRaw.subject ? ccRaw.subject : resolvedCc.subject,
      fromAddress: typeof ccRaw.from_address === 'string' ? ccRaw.from_address : emailThread?.fromAddress,
      replyToAddress: typeof ccRaw.reply_to === 'string' ? ccRaw.reply_to : emailThread?.replyToAddress,
      deliveryStatus: typeof ccRaw.status === 'string' ? ccRaw.status : emailThread?.deliveryStatus,
      threadId: typeof ccRaw.thread_id === 'string' ? ccRaw.thread_id : emailThread?.threadId,
      neutralOpening:
        typeof ccRaw.neutral_opening === 'string' && ccRaw.neutral_opening
          ? ccRaw.neutral_opening
          : typeof ccRaw.neutralOpening === 'string' && ccRaw.neutralOpening
            ? ccRaw.neutralOpening
            : resolvedCc.neutralOpening,
      senderLine:
        typeof ccRaw.sender_line === 'string' && ccRaw.sender_line
          ? ccRaw.sender_line
          : typeof ccRaw.senderLine === 'string' && ccRaw.senderLine
            ? ccRaw.senderLine
            : resolvedCc.senderLine,
      peerLine:
        typeof ccRaw.peer_line === 'string' && ccRaw.peer_line
          ? ccRaw.peer_line
          : typeof ccRaw.peerLine === 'string' && ccRaw.peerLine
            ? ccRaw.peerLine
            : resolvedCc.peerLine,
      ccRecipients:
        typeof ccRaw.cc_recipients === 'string' && ccRaw.cc_recipients
          ? ccRaw.cc_recipients
          : typeof ccRaw.ccRecipients === 'string' && ccRaw.ccRecipients
            ? ccRaw.ccRecipients
            : resolvedCc.ccRecipients,
      peerEmail:
        typeof ccRaw.cc === 'string' && ccRaw.cc
          ? ccRaw.cc
          : typeof ccRaw.peer_email === 'string' && ccRaw.peer_email
            ? ccRaw.peer_email
            : typeof ccRaw.peerEmail === 'string' && ccRaw.peerEmail
              ? ccRaw.peerEmail
              : resolvedCc.peerEmail,
      defaultPromiseText:
        typeof hpRaw.promise_text === 'string' && hpRaw.promise_text ? hpRaw.promise_text : resolvedCc.defaultPromiseText,
      defaultPromiseDue:
        typeof hpRaw.due_at === 'string' && hpRaw.due_at ? hpRaw.due_at : resolvedCc.defaultPromiseDue,
    };
  }

  if (local) {
    local.guestBrief.state = decision === 'want' ? 'mutual_locked' : 'declined';
    local.guestBrief.selectedSlot = decision === 'want' ? slot : undefined;
    local.guestBrief.ccIntro = resolvedCc;
    local.guestBrief.emailThread = emailThread;
    local.guestBrief.version = nextVersion;
    saveStoredReception(local);
  }

  return {
    state: decision === 'want' ? 'mutual_locked' : 'declined',
    optOutGlobal: Boolean(optOutFuture),
    ccIntro: resolvedCc,
    emailThread,
    version: nextVersion,
  };
}

export async function confirmCanvasCommitment(params: {
  commitmentId: string;
  stage: 'lock_promise' | 'confirm_24h';
  promiseText: string;
  dueAt: string;
  fulfilled?: boolean;
  expectedVersion: number;
  peerForReuse?: PeerPublicCard;
}): Promise<CommitmentResult> {
  const { commitmentId, stage, promiseText, dueAt, fulfilled, expectedVersion, peerForReuse } = params;
  const idemKey = makeIdempotencyKey();
  const payload: Record<string, unknown> = {
    commitment_id: commitmentId,
    stage,
    promise_text: promiseText,
    due_at: dueAt,
    expected_version: expectedVersion,
    idempotency_key: idemKey,
  };
  if (fulfilled !== undefined) {
    payload.fulfilled = fulfilled;
  }
  const assertToken = await issueHumanAssertToken('twin_confirm_fulfillment', commitmentId, payload);

  const res = await callCanvasBackend<Record<string, unknown>>(
    `/api/v1/canvas/commitments/${encodeURIComponent(commitmentId)}/confirm`,
    {
      method: 'POST',
      body: {
        ...payload,
        human_assert_token: assertToken,
      },
    },
  );

  let nextState: CommitmentResult['state'] =
    stage === 'lock_promise' ? 'locked' : fulfilled ? 'fulfilled' : 'missed';
  let version = expectedVersion + 1;

  if (res.ok) {
    const rawState = String(res.data.state || nextState);
    if (rawState === 'proposed' || rawState === 'locked' || rawState === 'fulfilled' || rawState === 'missed') {
      nextState = rawState;
    }
    version = Number(res.data.version || version);
  }

  // On successful 24h fulfillment, automatically save peer as a reusable contact (V2 reuse)
  let reusableContactAdded = false;
  if (stage === 'confirm_24h' && fulfilled && peerForReuse) {
    const mem = loadStoredMemory();
    const exists = mem.reusableContacts.some((c) => c.name === peerForReuse.name && c.org === peerForReuse.org);
    if (!exists) {
      mem.reusableContacts = [
        {
          id: makeId('cnt'),
          name: peerForReuse.name,
          title: peerForReuse.title,
          org: peerForReuse.org,
          lastOutcome: '已完成首轮承诺履约，可免冷启动直连',
        },
        ...mem.reusableContacts,
      ].slice(0, 12);
      mem.version += 1;
      saveStoredMemory(mem);
      reusableContactAdded = true;
    }
  }

  return {
    commitmentId,
    state: nextState,
    promiseText,
    dueAt,
    version,
    reusableContactAdded,
  };
}

export async function fetchCanvasMemory(): Promise<TwinMemorySnapshot> {
  const local = loadStoredMemory();
  const res = await callCanvasBackend<Record<string, unknown>>('/api/v1/canvas/memory', { method: 'GET' });
  if (res.ok) {
    const d = res.data;
    const bRaw = (d.boundaries || {}) as Record<string, unknown>;
    const merged: TwinMemorySnapshot = {
      preferences: Array.isArray(d.preferences) ? d.preferences.map(String) : local.preferences,
      boundaries: {
        auto: Array.isArray(bRaw.auto) ? bRaw.auto.map(String) : local.boundaries.auto,
        ask: Array.isArray(bRaw.ask) ? bRaw.ask.map(String) : local.boundaries.ask,
        never:
          Array.isArray(bRaw.never) && bRaw.never.length > 0
            ? Array.from(
                new Set([
                  ...HARD_NEVER_GUARDRAILS,
                  ...bRaw.never
                    .map(String)
                    .filter((rule) => !/(代谈估值|代签合同|代承诺排他|训练模型|模型训练|原始私聊)/.test(rule)),
                ]),
              )
            : local.boundaries.never,
      },
      reusableContacts: Array.isArray(d.reusable_contacts)
        ? (d.reusable_contacts as ReusableContact[])
        : local.reusableContacts,
      optOutGlobal: Boolean(d.opt_out_global),
      toneStyle: normalizeToneStyle(d.tone_style || d.toneStyle || local.toneStyle),
      version: Number(d.version || local.version),
      source: 'backend',
    };
    saveStoredMemory(merged);
    return merged;
  }
  return local;
}

let memoryWriteQueue: Promise<unknown> = Promise.resolve();

export function updateCanvasMemory(patch: {
  addPreference?: string;
  removePreference?: string;
  addNeverRule?: string;
  removeNeverRule?: string;
  addAskRule?: string;
  toneStyle?: TwinToneStyle;
  optOutGlobal?: boolean;
  expectedVersion: number;
}): Promise<TwinMemorySnapshot> {
  const run = async (): Promise<TwinMemorySnapshot> => {
    const current = loadStoredMemory();
    const addPref = patch.addPreference?.trim();
    const removePref = patch.removePreference?.trim();
    const addNever = patch.addNeverRule?.trim();
    const removeNever = patch.removeNeverRule?.trim();
    const addAsk = patch.addAskRule?.trim();

    let nextPreferences = [...current.preferences];
    if (addPref && !nextPreferences.includes(addPref)) {
      nextPreferences = [addPref, ...nextPreferences];
    }
    if (removePref) {
      nextPreferences = nextPreferences.filter((item) => item !== removePref);
    }

    let nextNever = [...current.boundaries.never];
    if (addNever && !nextNever.includes(addNever)) {
      nextNever = [addNever, ...nextNever];
    }
    if (removeNever && !HARD_NEVER_GUARDRAILS.includes(removeNever)) {
      nextNever = nextNever.filter((item) => item !== removeNever);
    }
    nextNever = Array.from(new Set([...HARD_NEVER_GUARDRAILS, ...nextNever]));

    const nextBoundaries: TwinBoundaries = {
      auto: [...current.boundaries.auto],
      ask:
        addAsk && !current.boundaries.ask.includes(addAsk)
          ? [...current.boundaries.ask, addAsk]
          : [...current.boundaries.ask],
      never: nextNever,
    };

    const nextToneStyle: TwinToneStyle = patch.toneStyle
      ? normalizeToneStyle(patch.toneStyle)
      : normalizeToneStyle(current.toneStyle);

    const safeBaseVersion = toSafeVersion(current.version, 1);
    const nextSnapshot: TwinMemorySnapshot = {
      ...current,
      preferences: nextPreferences,
      boundaries: nextBoundaries,
      toneStyle: nextToneStyle,
      optOutGlobal: patch.optOutGlobal !== undefined ? patch.optOutGlobal : current.optOutGlobal,
      version: safeBaseVersion + 1,
    };

    saveStoredMemory(nextSnapshot);

    try {
      const res = await callCanvasBackend<Record<string, unknown>>('/api/v1/canvas/memory', {
        method: 'POST',
        body: {
          preferences: nextPreferences,
          boundaries: nextBoundaries,
          tone_style: nextToneStyle,
          opt_out_global: patch.optOutGlobal,
          expected_version: safeBaseVersion,
          idempotency_key: makeIdempotencyKey(),
        },
      });
      if (res.ok) {
        const synced: TwinMemorySnapshot = {
          ...nextSnapshot,
          version: Math.max(nextSnapshot.version, toSafeVersion(res.data.version, nextSnapshot.version)),
          source: 'backend',
        };
        saveStoredMemory(synced);
        return synced;
      }
      // If real backend explicitly rejected with HTTP 4xx, rollback local state cleanly
      if (res.status >= 400 && res.status < 500) {
        saveStoredMemory(current);
        return current;
      }
    } catch {
      // Static / offline host keeps optimistic local persistence
    }

    return nextSnapshot;
  };

  const queued = memoryWriteQueue.then(run, run);
  memoryWriteQueue = queued.catch(() => {});
  return queued;
}

export function getMcpEndpointUrl(): string {
  const base = getPlatformBase().replace(/\/+$/, '');
  if (base && base.startsWith('http')) {
    return `${base}/mcp/v1`;
  }
  return 'https://api.lokachat.ai/mcp/v1';
}

export function getMcpConfigSnippet(
  client: 'claude' | 'chatgpt' = 'claude',
  sessionToken?: string,
  maskToken = true,
): string {
  const endpoint = getMcpEndpointUrl();
  const cleanToken = sessionToken?.trim();
  const tokenVal = cleanToken
    ? maskToken
      ? `${cleanToken.slice(0, 6)}••••${cleanToken.slice(-4)}`
      : cleanToken
    : '<YOUR_TOKEN>';

  if (client === 'chatgpt') {
    return `URL: ${endpoint}\nAuthorization: Bearer ${tokenVal}`;
  }

  return JSON.stringify(
    {
      mcpServers: {
        lokachat: {
          type: 'http',
          url: endpoint,
          headers: {
            Authorization: `Bearer ${tokenVal}`,
          },
        },
      },
    },
    null,
    2,
  );
}

// ---------- Real Production Boardy Endpoints (Capabilities, Profile, Feedback, Inbound Email) ----------

const DEFAULT_FALLBACK_CAPABILITIES: CanvasCapabilitiesSnapshot = {
  ok: true,
  source: 'standalone',
  runtime: 'static',
  coreLive: {
    bilateralNetworkMembers: 0,
    verifiedCorpusCount: 2180,
    emailThreadsTracked: 0,
    sqlitePersistence: false,
    mcpEndpoint: '/mcp/v1',
  },
  ports: [
    {
      id: 'email_outbound',
      title: '分身居中发信（双人暖引荐）',
      configured: false,
      provider: null,
      statusLabel: '待接入发信密钥（预留 .env 槽位）',
      envVars: ['RESEND_API_KEY', 'EMAIL_FROM', 'SMTP_HOST'],
    },
    {
      id: 'email_inbound',
      title: '入站邮件回信同步（Reply All / 密送退场）',
      configured: false,
      provider: null,
      statusLabel: '已预留 /api/v1/email/inbound（待绑定域名 MX）',
      envVars: ['EMAIL_INBOUND_DOMAIN', 'EMAIL_INBOUND_WEBHOOK_SECRET'],
    },
    {
      id: 'llm',
      title: '实时大模型 4 轮分身核验',
      configured: false,
      provider: null,
      statusLabel: '待接入大模型密钥（当前使用实据锚定核验）',
      envVars: ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY'],
    },
    {
      id: 'people_search',
      title: '圈外实时联网找人扩展',
      configured: false,
      provider: null,
      statusLabel: '待接入搜索密钥（当前使用双边图谱 + 2,180+ 库）',
      envVars: ['TAVILY_API_KEY', 'EXA_API_KEY', 'SERPER_API_KEY'],
    },
    {
      id: 'calendar',
      title: '邮件内自动协调会议时段',
      configured: false,
      provider: null,
      statusLabel: '已预留日历槽位（回复邮件约时间自动触发）',
      envVars: ['GOOGLE_CALENDAR_CLIENT_ID', 'GOOGLE_CALENDAR_CLIENT_SECRET'],
    },
    {
      id: 'google_oauth',
      title: 'Google 一键登录与邮箱校验',
      configured: false,
      provider: null,
      statusLabel: '待接入 OAuth（当前支持邮箱直登建档）',
      envVars: ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET'],
    },
  ],
};

export async function fetchCanvasCapabilities(): Promise<CanvasCapabilitiesSnapshot> {
  const res = await callCanvasBackend<Record<string, unknown>>('/api/v1/canvas/capabilities', {
    method: 'GET',
  });
  if (!res.ok) return DEFAULT_FALLBACK_CAPABILITIES;
  const d = res.data;
  const core = (d.core_live || {}) as Record<string, unknown>;
  const rawPorts = Array.isArray(d.ports) ? d.ports : [];
  return {
    ok: true,
    source: 'backend',
    runtime: String(d.runtime || 'development'),
    coreLive: {
      bilateralNetworkMembers: Number(core.bilateral_network_members ?? 0),
      verifiedCorpusCount: Number(core.verified_corpus_count ?? 2180),
      emailThreadsTracked: Number(core.email_threads_tracked ?? 0),
      sqlitePersistence: Boolean(core.sqlite_persistence ?? true),
      mcpEndpoint: String(core.mcp_endpoint || '/mcp/v1'),
    },
    ports: rawPorts.map((p) => {
      const item = (p || {}) as Record<string, unknown>;
      return {
        id: String(item.id || ''),
        title: String(item.title || ''),
        configured: Boolean(item.configured),
        provider: typeof item.provider === 'string' ? item.provider : null,
        statusLabel: String(item.status_label || ''),
        envVars: Array.isArray(item.env_vars) ? item.env_vars.map(String) : [],
      };
    }),
  };
}

export async function saveCanvasProfile(patch: CanvasProfilePayload): Promise<boolean> {
  const res = await callCanvasBackend<Record<string, unknown>>('/api/v1/canvas/profile', {
    method: 'POST',
    body: patch,
  });
  return res.ok;
}

export async function submitIntroFeedback(
  receptionId: string,
  feedback: 'spot_on' | 'off_target',
  note = '',
): Promise<boolean> {
  if (!receptionId) return false;
  const res = await callCanvasBackend<Record<string, unknown>>(
    `/api/v1/canvas/intros/${encodeURIComponent(receptionId)}/feedback`,
    {
      method: 'POST',
      body: { feedback, note },
    },
  );
  return res.ok;
}

export async function withdrawIntroReception(receptionId: string): Promise<boolean> {
  if (!receptionId) return false;
  const res = await callCanvasBackend<Record<string, unknown>>(
    `/api/v1/canvas/intros/${encodeURIComponent(receptionId)}/withdraw`,
    { method: 'POST' },
  );
  return res.ok;
}

export async function fetchEmailThreadByReception(
  receptionId: string,
): Promise<EmailThreadSnapshot | null> {
  if (!receptionId) return null;
  const res = await callCanvasBackend<Record<string, unknown>>(
    `/api/v1/email/threads/by-reception/${encodeURIComponent(receptionId)}`,
    { method: 'GET' },
  );
  if (!res.ok) return null;
  return normalizeEmailThread(res.data.thread);
}

export async function simulateInboundEmailReply(params: {
  receptionId?: string;
  threadId?: string;
  scenario: InboundEmailSimScenario;
  peerName?: string;
  ownerName?: string;
  peerEmail?: string;
  ownerEmail?: string;
  subject?: string;
  currentThread?: EmailThreadSnapshot | null;
}): Promise<InboundEmailSimResult> {
  const {
    receptionId,
    threadId,
    scenario,
    peerName = '对方',
    ownerName = '你',
    peerEmail = '',
    ownerEmail = '',
    subject = '双人引荐信',
    currentThread,
  } = params;

  if (receptionId || threadId) {
    const res = await callCanvasBackend<Record<string, unknown>>('/api/v1/email/inbound/simulate', {
      method: 'POST',
      body: {
        reception_id: receptionId,
        thread_id: threadId,
        scenario,
      },
    });
    if (res.ok && res.data.ok) {
      const normalized = normalizeEmailThread(res.data.thread);
      return {
        ok: true,
        state: (normalized?.state || String(res.data.state || 'active_reply_all')) as EmailThreadSnapshot['state'],
        eventTag: String(res.data.event_tag || scenario),
        dialogNotice: String(res.data.dialog_notice || '已同步最新收件箱状态。'),
        autoReplySent: Boolean(res.data.auto_reply_sent),
        thread: normalized,
        source: 'backend',
      };
    }
  }

  // Honest standalone static fallback so GitHub Pages preview demonstrates the exact same lifecycle
  const nowIso = new Date().toISOString();
  const baseThread: EmailThreadSnapshot = currentThread
    ? { ...currentThread, messages: [...currentThread.messages] }
    : {
        threadId: threadId || makeId('thr'),
        receptionId: receptionId || '',
        state: 'intro_sent',
        fromAddress: 'intro@lokachat.ai',
        replyToAddress: `intro+${threadId || 'demo'}@lokachat.ai`,
        ownerEmail,
        peerEmail,
        subject,
        deliveryStatus: 'queued_provider_unconfigured',
        deliveryProvider: 'none',
        replyCount: 0,
        lastReplySender: '',
        lastReplySnippet: '',
        lastReplyAt: '',
        messages: [
          {
            msgId: makeId('em'),
            direction: 'outbound',
            senderRole: 'twin',
            senderEmail: 'intro@lokachat.ai',
            eventTag: 'dual_cc_intro_sent',
            snippet: '分身已发出双人引荐信并同时抄送双方收件箱。',
            createdAt: nowIso,
          },
        ],
      };

  let nextState: EmailThreadSnapshot['state'] = 'active_reply_all';
  let eventTag = 'human_reply_all';
  let senderRole: EmailThreadMessageItem['senderRole'] = 'peer';
  let senderLabel = peerName;
  let snippet = '很高兴认识！刚看了你们的进展很对口，这周四下午或周五上午我都方便，直接邮件里对一下时间吧。';
  let dialogNotice = `${peerName} 已在收件箱「回复全部」，你们正在邮件里直接交流（分身保持静默，不插话）。`;

  if (scenario === 'move_to_bcc') {
    nextState = 'twin_bcc_exited';
    eventTag = 'twin_moved_to_bcc';
    senderRole = 'owner';
    senderLabel = ownerName;
    snippet = '感谢分身牵线，先把你移入密送（BCC），后面我们两位直接邮件推进！';
    dialogNotice = '你已将分身移入密送（BCC），分身已礼貌退场，不再打扰你们的私下邮件沟通。';
  } else if (scenario === 'scheduling_ask') {
    nextState = 'scheduling_requested';
    eventTag = 'scheduling_requested';
    senderRole = 'peer';
    senderLabel = peerName;
    snippet = '方向很契合，请帮我们约个时间，这周四或周五挑一个 20 分钟窗口发会议邀请。';
    dialogNotice = '收到邮件里的约时间请求（接入 GOOGLE_CALENDAR_CLIENT_ID 后分身将自动读日历并代发会议邀请）。';
  } else if (scenario === 'owner_reply_all') {
    senderRole = 'owner';
    senderLabel = ownerName;
    snippet = '感谢引荐！我先把脱敏进展发你，周四下午 3 点我们可以直接聊 20 分钟。';
    dialogNotice = `你已在收件箱「回复全部」，已同步记录最新邮件进度。`;
  }

  baseThread.state = nextState;
  baseThread.replyCount += 1;
  baseThread.lastReplySender = senderLabel;
  baseThread.lastReplySnippet = snippet;
  baseThread.lastReplyAt = nowIso;
  baseThread.messages.push({
    msgId: makeId('em'),
    direction: 'inbound',
    senderRole,
    senderEmail: senderRole === 'owner' ? ownerEmail : peerEmail,
    eventTag,
    snippet,
    createdAt: nowIso,
  });

  return {
    ok: true,
    state: nextState,
    eventTag,
    dialogNotice,
    autoReplySent: false,
    thread: baseThread,
    source: 'standalone',
  };
}

export interface OwnerEmailReplyResult {
  ok: boolean;
  deliveryStatus: string;
  deliveryProvider: string;
  thread: EmailThreadSnapshot | null;
  source: 'backend' | 'standalone';
}

export async function replyToIntroEmailThread(params: {
  receptionId?: string;
  threadId?: string;
  text: string;
  moveTwinToBcc?: boolean;
  ownerName?: string;
  ownerEmail?: string;
  peerEmail?: string;
  subject?: string;
  currentThread?: EmailThreadSnapshot | null;
}): Promise<OwnerEmailReplyResult> {
  const {
    receptionId,
    threadId,
    text,
    moveTwinToBcc = false,
    ownerName = '你',
    ownerEmail = '',
    peerEmail = '',
    subject = '双人引荐信',
    currentThread,
  } = params;

  const cleanText = text.trim();
  if (!cleanText) {
    return {
      ok: false,
      deliveryStatus: 'empty',
      deliveryProvider: 'none',
      thread: currentThread || null,
      source: 'standalone',
    };
  }

  const endpoint = threadId
    ? `/api/v1/email/threads/${encodeURIComponent(threadId)}/reply`
    : receptionId
      ? `/api/v1/email/threads/by-reception/${encodeURIComponent(receptionId)}/reply`
      : '';

  if (endpoint) {
    const res = await callCanvasBackend<Record<string, unknown>>(endpoint, {
      method: 'POST',
      body: {
        text: cleanText,
        move_twin_to_bcc: moveTwinToBcc,
      },
    });
    if (res.ok && res.data.ok) {
      return {
        ok: true,
        deliveryStatus: String(res.data.delivery_status || 'queued_provider_unconfigured'),
        deliveryProvider: String(res.data.delivery_provider || 'none'),
        thread: normalizeEmailThread(res.data.thread),
        source: 'backend',
      };
    }
  }

  // Standalone static preview fallback
  const nowIso = new Date().toISOString();
  const baseThread: EmailThreadSnapshot = currentThread
    ? { ...currentThread, messages: [...currentThread.messages] }
    : {
        threadId: threadId || makeId('thr'),
        receptionId: receptionId || '',
        state: 'intro_sent',
        fromAddress: 'intro@lokachat.ai',
        replyToAddress: `intro+${threadId || 'demo'}@lokachat.ai`,
        ownerEmail,
        peerEmail,
        subject,
        deliveryStatus: 'queued_provider_unconfigured',
        deliveryProvider: 'none',
        replyCount: 0,
        lastReplySender: '',
        lastReplySnippet: '',
        lastReplyAt: '',
        messages: [],
      };

  baseThread.state = moveTwinToBcc ? 'twin_bcc_exited' : 'active_reply_all';
  baseThread.replyCount += 1;
  baseThread.lastReplySender = ownerName;
  baseThread.lastReplySnippet = cleanText.slice(0, 160);
  baseThread.lastReplyAt = nowIso;
  baseThread.messages.push({
    msgId: makeId('em'),
    direction: 'outbound',
    senderRole: 'owner',
    senderEmail: ownerEmail,
    eventTag: moveTwinToBcc ? 'twin_moved_to_bcc' : 'owner_dialog_reply',
    snippet: cleanText.slice(0, 220),
    bodyText: cleanText,
    createdAt: nowIso,
  });

  return {
    ok: true,
    deliveryStatus: 'queued_provider_unconfigured',
    deliveryProvider: 'none',
    thread: baseThread,
    source: 'standalone',
  };
}
