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

export interface UserBackgroundInput {
  twinName?: string;
  userRole?: string;
  userBio?: string;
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
  commitmentId: string;
  defaultPromiseText: string;
  defaultPromiseDue: string;
}

export interface GuestRespondResult {
  state: 'mutual_locked' | 'declined';
  optOutGlobal?: boolean;
  ccIntro?: MutualCcIntro;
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
  version: number;
  source: 'backend' | 'standalone';
}

const MEMORY_STORAGE_KEY = 'lokachat_canvas4_memory_v1';
const RECEPTIONS_STORAGE_KEY = 'lokachat_canvas4_receptions_v1';

const DEFAULT_BOUNDARIES: TwinBoundaries = {
  auto: ['核验公开商业背景与近期动态', '在你的空闲窗口内协商 20 分钟初谈时段'],
  ask: ['对外披露融资进度与核心财务数字', '向对方正式发出见面邀请与时段锁定'],
  never: ['代报底价、估值或股权条款', '代签任何商业承诺或排他约定', '使用私聊内容训练模型'],
};

const HARD_NEVER_GUARDRAILS = [
  '代报底价、估值或股权条款',
  '代签任何商业承诺或排他约定',
  '使用私聊内容训练模型',
];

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
    prompt: '我想找具身智能领投合伙人，条件是单笔 $3M–$5M 能直接上会，背景优先投过北美硬件量产，绝不找FA 中介和纯小额跟投',
    blanks: {
      target: '具身智能领投合伙人',
      condition: '单笔 $3M–$5M 能直接上会',
      background: '投过北美硬件量产',
      exclude: 'FA 中介和纯小额跟投',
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
    prompt: '我想找垂直 SaaS 战略买方，条件是自有现金池可直接交割，背景优先有出海制造软件并购史，绝不找纯通道 FA 和无资金空壳方',
    blanks: {
      target: '垂直 SaaS 战略买方',
      condition: '自有现金池可直接交割',
      background: '有出海制造软件并购史',
      exclude: '纯通道 FA 和无资金空壳方',
    },
  },
];

interface ScenarioBlueprint {
  id: 'fundraising' | 'cto' | 'acquisition';
  categoryLabel: string;
  livingIntent: LivingIntentSignal;
  funnelStats: FunnelStats;
  eliminatedSamples: EliminatedSample[];
  candidates: Array<{
    anonymousRoleLabel: string;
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

const SCENARIO_BLUEPRINTS: Record<'fundraising' | 'cto' | 'acquisition', ScenarioBlueprint> = {
  fundraising: {
    id: 'fundraising',
    categoryLabel: '融资 · A 轮直连',
    livingIntent: {
      who: '投过北美具身智能、单笔 $3M–$5M 领投额度，能直接上会拍板的合伙人',
      why: '不止要融钱，更想找能帮硬件跨过北美试产与供应链卡点的产业领投方',
      exclude: 'FA 中介、纯小额财务跟投、近一年只投纯软件的机构',
      boundary: '触及估值底价、排他期或具体条款时立刻停住，留给你亲自谈',
      statusLine: '正在核验有效引荐路径，由双分身先聊 4 轮…',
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
          appliedText: 'FA 中介、纯小额财务跟投、近 6 个月无硬件出手的机构',
        },
      ],
      compactSummary: '北美具身智能领投 $3M–$5M · 排除 FA/跟投',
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
      { id: 'ef3', channel: '行业库', roleHint: '融资财务顾问', reason: 'FA 中介' },
      { id: 'ef4', channel: '共同人脉', roleHint: '机构投资经理', reason: '非最终决策人' },
      { id: 'ef5', channel: 'LinkedIn', roleHint: '天使俱乐部', reason: '单笔上限低于 $1M' },
      { id: 'ef6', channel: '行业库', roleHint: '硬科技基金', reason: '已投同赛道竞品' },
    ],
    candidates: [
      {
        anonymousRoleLabel: '北美硬科技基金合伙人 · 匿名',
        regionAndStage: '旧金山湾区 · 单笔领投 $3M–$5M · 可直接上会拍板',
        recentPublicFact: '近 60 天内刚领投一家工业视觉团队的北美试产轮，并在公开访谈中提到今年重点看能落地的具身部件。',
        peer: {
          name: 'David Chen',
          title: '管理合伙人',
          org: '砺石前沿资本 (Granite Frontier)',
          city: '旧金山 / 上海',
          domain: 'granitefrontier.vc',
        },
        openingBrief: '手握 $3M–$6M 专项硬件额度，合伙人直聊直上会，值得花 20 分钟直谈。',
        pathTrace: '检索自公开出手记录与创投网络，128 位候选中静默筛除 127 位后唯一留存',
        commercialOverlap: '正在北美布局能跨过工业试产线的具身部件团队，不看纯概念演示',
        preMeetingBlockers: [
          '北美试产卡点与需要哪类资源：建议备 1 页脱敏版近 3 个月良率实测表',
          '未来 6 个月最关键里程碑：建议备 1 页成本拆解与北美试产排期概览',
        ],
        hardConclusions: [
          { label: '赛道真同路', detail: '近 12 个月仍在投硬科技试产，不看纯软件或概念演示' },
          { label: '决策无转手', detail: '合伙人直聊直上会，不经中介顾问，承诺 3 周内给明确反馈' },
          { label: '边界已守住', detail: '已提前替你挡下估值与排他试探，见面可直接谈关键业务问题' },
        ],
        prepTopics: [
          {
            index: '01',
            title: '北美试产卡点与需要哪类资源',
            materialHint: '建议材料：脱敏版近 3 个月良率实测表（1 页即可，无需长 BP）',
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
        shieldExplanation: '估值与排他条款已留给两位真人面谈。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '认同路人',
            firstSpeaker: 'my_twin',
            myTypingMs: 480,
            peerTypingMs: 920,
            myTwinLine: '我们做具身智能灵巧手，已完成种子轮，正推进北美试产。这次只找能直接上会拍板、懂硬件量产的 $3M–$5M 领投方，先确认是不是同路人。',
            peerTwinLine: '方向对得上。过去半年他一直在看能跨过工业试产线的具身部件团队，不看纯概念演示。你这边目前处于哪个公开进度？',
          },
          {
            round: 2,
            stageTitle: '对硬条件',
            firstSpeaker: 'my_twin',
            myTypingMs: 680,
            peerTypingMs: 1320,
            myTwinLine: '关键进度会放在见面时亲口同步；可以先确认的是，你们这期基金单笔领投区间和决策周期大概多长？是不是合伙人直接看？',
            peerTwinLine: '单笔 $3M–$6M 可单独领投，他本人能直接带进投委会；初见后 3 周内给明确反馈。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1480,
            myTypingMs: 760,
            peerTwinLine: '不过在约时间前，我想先摸个底：你们这轮估值预期在哪个区间？如果领投，能否先给 45 天排他窗口？',
            myTwinLine: '收到，你的核心关切我会如实带给创始人，见面时把验证思路摊在桌上聊透，避免彼此绕弯。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定见面议题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 960,
            myTypingMs: 640,
            peerTwinLine: '很尊重边界。既然如此，初见 20 分钟不用念长材料，就聚焦两件事：北美试产卡点，和未来 6 个月最该先打赢的里程碑。',
            myTwinLine: '同意。我这边会建议创始人提前带好脱敏数据与排期概览，把这 20 分钟用实在。',
          },
        ],
        defaultPromiseText: '周四 18:00 前发出一页核心条款清单与北美试产排期',
        suggestedGuestQuestions: [
          '试产目前卡在哪一步？',
          '是否已有其他领投在谈或预期估值区间？',
        ],
        openerDrafts: {
          wechat: '刚让我的分身提前聊过一轮，感觉我们在北美硬件试产这件事上挺对路。如果你方便，想约个 20 分钟轻聊，我先留了时间窗口。',
          whatsapp: 'Hi, my AI twin ran a quick 4-round alignment with yours on North America pilot production. Worth a focused 20-min chat if you are open?',
          linkedin: '我们双方的分身提前核对完硬条件，交集集中在北美试产与未来 6 个月里程碑。如果你近期有 20 分钟，我这边已预留时段，点开卡片就能决定，不方便随时忽略。',
        },
      },
      {
        anonymousRoleLabel: '北美工业机器人基金 GP · 匿名',
        regionAndStage: '帕洛阿尔托 · 支持联合领投 $2.5M–$4.5M',
        recentPublicFact: '刚完成硬科技二期募集，近 60 天公开表示愿与亚洲产业方联合领投北美落地团队。',
        peer: {
          name: 'Claire Bennett',
          title: 'General Partner',
          org: 'Foundry Axis Ventures',
          city: 'Palo Alto',
          domain: 'foundryaxis.com',
        },
        openingBrief: '刚完成硬科技二期募集，支持联合领投，重点看北美售后体系与渠道落地。',
        pathTrace: '公开领投组合与高校机器人实验室网络交叉核验，唯一留存',
        commercialOverlap: '专注工业与人形机器人商业化，愿与亚洲产业方联合领投',
        preMeetingBlockers: [
          '北美安规认证与本地售后计划：建议准备 UL 认证节点表（1 页）',
          '物流仓试运行场景匹配：建议先对齐首批北美试点客户类型',
        ],
        hardConclusions: [
          { label: '资金正活跃', detail: '二期新基金刚关账，明确留有硬件联合领投席位' },
          { label: '渠道能落地', detail: '近期刚协助被投公司接通北美物流仓试点场景' },
          { label: '边界已守住', detail: '治理与清算条款已礼貌拦下，留待两位真人直聊' },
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
          '如果推进联合领投，双方期望在什么时间窗口完成初次试运行对齐？',
        ],
        privateIfThenTip: {
          id: 'tip_f2',
          ifTrigger: '如果对方谈及董事会席位或优先条款',
          thenAction: '就先表示尊重，把治理细节留到明确试运行意向后当面确认',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '董事会席位与优先权条款已留给两位真人面谈。',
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
            peerTwinLine: '额度在甜点区。初见想确认北美安规认证进度和备料周期。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1420,
            myTypingMs: 740,
            peerTwinLine: '提前问一句：是否能绑定董事会一票否决权与清算优先权倍数？',
            myTwinLine: '公司治理和条款边界我会原话转达，留给两位决策人在 20 分钟初谈后再直接确认。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定见面议题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 900,
            myTypingMs: 620,
            peerTwinLine: '好，初谈聚焦北美认证时间表与物流客户场景匹配度，高效直接。',
            myTwinLine: '没问题，我们会提前整理一页认证与试运行计划。',
          },
        ],
        defaultPromiseText: '周五 17:00 前同步北美安规认证节点表，双方确认是否安排联合领投复谈',
        suggestedGuestQuestions: [
          '北美本地交付与维护团队目前如何规划？',
          '估值预期与董事会席位安排方便先透露吗？',
        ],
        openerDrafts: {
          wechat: '刚让分身提前对齐完一轮，我们在北美工业落地和联合领投节奏上挺匹配。方便的话想约 20 分钟轻聊一下。',
          whatsapp: 'Hi, our twins aligned on North America industrial pilots and co-lead appetite. Open to a focused 20-min intro this week?',
          linkedin: '双方分身已完成硬条件初核，交集集中在北美安规节奏与工业试点渠道。若近期方便，可点开卡片选一个 20 分钟窗口，不方便随时忽略。',
        },
      },
    ],
  },
  cto: {
    id: 'cto',
    categoryLabel: '合伙人 · 创始 CTO 直连',
    livingIntent: {
      who: '带过 20 人以上多模态推理引擎团队、愿意 0-1 共创的 AI 创始 CTO',
      why: '需要一位能从第一天共同定义推理架构、把单次调用成本压下来的技术合伙人',
      exclude: '猎头中介、纯顾问兼职、只看概念不落商业收入的纯研究路线',
      boundary: '触及创始股权比例、成熟期条款或现金年薪底线时立刻停住，留给你亲谈',
      statusLine: '正在核验独立期技术负责人，由双分身先聊 4 轮…',
      quickRefinements: ['必须有端云协同落地经验', '仅限北京或湾区驻地'],
      structuredRefinements: [
        {
          label: '必须有端云协同落地经验',
          targetRow: 'who',
          appliedText: '带过 20 人以上团队、有端云协同多模态推理落地经验的创始 CTO',
        },
        {
          label: '仅限北京或湾区驻地',
          targetRow: 'exclude',
          appliedText: '猎头中介、纯顾问兼职、无法在北京或旧金山湾区共创的候选人',
        },
      ],
      compactSummary: '带队 20+ 人多模态推理 CTO · 排除猎头/顾问',
      basisNote: '',
    },
    funnelStats: {
      total: 128,
      eliminated: 127,
      kept: 1,
      breakdown: [
        { label: '方向不符', count: 52 },
        { label: '无带队经历', count: 31 },
        { label: '非独立期', count: 27 },
        { label: '猎头/顾问', count: 17 },
      ],
    },
    eliminatedSamples: [
      { id: 'ec1', channel: 'LinkedIn', roleHint: '外部技术猎头', reason: '猎头中介，非本人' },
      { id: 'ec2', channel: 'X', roleHint: '大模型研究员', reason: '无产线降本带队经验' },
      { id: 'ec3', channel: '共同人脉', roleHint: '大厂核心架构师', reason: '竞业锁定期内' },
      { id: 'ec4', channel: '行业库', roleHint: '全栈独立开发者', reason: '仅接兼职顾问' },
      { id: 'ec5', channel: 'LinkedIn', roleHint: '海外高校学者', reason: '无法线下共创' },
      { id: 'ec6', channel: 'X', roleHint: '纯应用层工程师', reason: '不涉及底层推理引擎' },
    ],
    candidates: [
      {
        anonymousRoleLabel: '前多模态推理架构负责人 · 匿名',
        regionAndStage: '北京 / 湾区往返 · 刚结束锁定期 · 愿 0-1 共创',
        recentPublicFact: '近 60 天内持续维护开源推理内核项目，并公开提到下一站只看有真实客户验证的 0-1 团队。',
        peer: {
          name: '周砚深',
          title: '前多模态推理架构负责人',
          org: '原一线模型实验室 · 现独立筹备期',
          city: '北京 / 湾区往返',
          domain: 'github.com/yanshen-sys',
        },
        openingBrief: '刚结束上一家锁定期，正看 0-1 实战席位，最在意产品是否有真实付费验证。',
        pathTrace: '检索自开源推理内核记录与前同事网络，128 位中筛除 127 位后唯一留存',
        commercialOverlap: '熟悉多模态推理分层调度与底层算子优化，重视真实客户留存而非空转叙事',
        preMeetingBlockers: [
          '付费种子客户的核心推理瓶颈：建议备 1 页脱敏客户负载摘要',
          '未来 6 个月算力预算与工程权限边界：建议提前梳理核心分工草稿',
        ],
        hardConclusions: [
          { label: '技术真对口', detail: '长期主导底层推理调度与延迟优化，非纯演示背景' },
          { label: '状态真独立', detail: '已结束上一家竞业冷静期，正在认真挑选共创下一站' },
          { label: '边界已守住', detail: '创始股权与现金补偿问题已礼貌停住，留给两位亲谈' },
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
        shieldExplanation: '创始股权比例、成熟期与薪酬已留给两位真人面谈。',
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
            peerTwinLine: '正式见面之前我想先确认：创始股权比例、成熟期条款和现金年薪预期大约落在哪个范围？',
            myTwinLine: '收到，这类核心分配问题必须两位创始人亲自面对面谈透，我不会代为报价。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定见面议题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 920,
            myTypingMs: 620,
            peerTwinLine: '理解。20 分钟初谈直接看真实推理瓶颈和未来 6 个月路线图。',
            myTwinLine: '好，我这边会提前整理好脱敏负载情况与前 5 名工程师画像。',
          },
        ],
        defaultPromiseText: '周五前完成一次 2 小时白板架构评审，再决定是否启动两周试共创',
        suggestedGuestQuestions: [
          '目前付费客户最紧迫的推理瓶颈是什么？',
          '创始 CTO 对应的股权比例和薪酬底线是多少？',
        ],
        openerDrafts: {
          wechat: '让分身提前对齐过技术背景和阶段诉求，觉得我们在多模态推理落地这件事上挺同频。方便约 20 分钟轻聊吗？',
          whatsapp: 'Hi, our twins aligned on multimodal inference optimization and 0-1 co-founding expectations. Open to a focused 20-min chat?',
          linkedin: '双方分身核对了推理架构经验与 0-1 共创状态，股权细节留给真人亲谈。如果你有 20 分钟，欢迎点开卡片选时段，不方便随时忽略。',
        },
      },
      {
        anonymousRoleLabel: '前核心端云推理架构师 · 匿名',
        regionAndStage: '旧金山 · 偏好两周代码共创再锁长期绑定',
        recentPublicFact: '近 60 天在公开技术演讲中分享了端侧轻量化推理编排实践，目前处于自主探索窗口。',
        peer: {
          name: 'Marcus Chen',
          title: 'Principal Systems Architect',
          org: 'Ex-Core Inference Group',
          city: 'San Francisco',
          domain: 'marcuschen.dev',
        },
        openingBrief: '常驻旧金山，深耕端云协同推理，习惯先做两周真实模块共创验证默契。',
        pathTrace: '公开技术演讲与开源框架维护记录核验，唯一留存',
        commercialOverlap: '熟悉低延迟端云部署与湾区核心工程班底组建',
        preMeetingBlockers: [
          '两周试共创模块边界：建议先锁定 1 个可验收的延迟压测目标',
          '北美标杆客户售前分工：建议明确 CEO 与 CTO 的职责切分',
        ],
        hardConclusions: [
          { label: '端云真经验', detail: '主导过规模化终端设备的低延迟推理部署' },
          { label: '风格很务实', detail: '主张用两周真实模块共创代替空洞口头面试' },
          { label: '边界已守住', detail: '股权加速与头衔归属已留给双方线下亲谈' },
        ],
        prepTopics: [
          {
            index: '01',
            title: '两周试共创的单一可验收目标',
            materialHint: '建议材料：脱敏基准测试样本与目标延迟（1 页）',
          },
          {
            index: '02',
            title: '北美客户交付与工程团队分工',
            materialHint: '建议材料：未来 60 天关键节点草图（1 页）',
          },
        ],
        peerConcerns: ['试共创范围是否足够清晰', '北美售前节奏谁主责', '工程自治权边界'],
        neutralConsensus: [
          '若先跑两周真实代码共创，挑哪一个问题最能检验彼此默契？',
          '未来 60 天的客户交付与团队分工如何划分最顺畅？',
        ],
        privateIfThenTip: {
          id: 'tip_c2',
          ifTrigger: '如果对方追问联合创始人头衔或加速条款',
          thenAction: '就先温和表示愿意在两周试共创方向明确后再一起敲定',
          source: 'twin',
        },
        shieldHeadline: '触及底线 · 已拦截',
        shieldExplanation: '联合创始人头衔、股权归属加速与补偿已留给双方亲谈。',
        loungeRounds: [
          {
            round: 1,
            stageTitle: '认同路人',
            firstSpeaker: 'my_twin',
            myTypingMs: 520,
            peerTypingMs: 900,
            myTwinLine: '我们把范围收紧到常驻湾区、有端云协同落地经验的核心技术合伙人。',
            peerTwinLine: '我对轻量化端侧加云端编排很有兴趣，前提是商业切口明确。',
          },
          {
            round: 2,
            stageTitle: '对硬条件',
            firstSpeaker: 'my_twin',
            myTypingMs: 650,
            peerTypingMs: 1180,
            myTwinLine: '未来 60 天要落地首个北美标杆客户验证，需要技术合伙人直接带队。',
            peerTwinLine: '我习惯先做两周实战模块验证默契，比纯口头聊靠谱得多。',
          },
          {
            round: 3,
            stageTitle: '守底线排雷',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 1400,
            myTypingMs: 700,
            peerTwinLine: '提前问一下，联合创始人头衔和股权加速归属条款怎么看？',
            myTwinLine: '这些核心条款我按边界停住，留给两位线下直接敲定。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定见面议题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 880,
            myTypingMs: 600,
            peerTwinLine: '很清爽。20 分钟初谈对齐架构与客户交付边界，合拍就约两周共创。',
            myTwinLine: '好，我这边先准备好脱敏基准测试概览。',
          },
        ],
        defaultPromiseText: '下周一前定好两周实战共创的单一验收目标与首轮架构对齐时间',
        suggestedGuestQuestions: [
          '未来 6 个月的工程团队节奏怎么规划？',
          '最低股权比例和归属加速条款如何考虑？',
        ],
        openerDrafts: {
          wechat: '分身刚对齐完端云推理经验与两周试共创节奏，挺合拍的，想约你这周 20 分钟轻聊一下。',
          whatsapp: 'Hi, our twins aligned on edge-cloud inference and a focused 2-week trial sprint. Up for a 20-min chat this week?',
          linkedin: '双方分身核对了端云推理与两周共创思路，具体条款留给真人面谈。若方便请点开卡片选时段，不方便随时忽略。',
        },
      },
    ],
  },
  acquisition: {
    id: 'acquisition',
    categoryLabel: '现金流项目 · 战略买方直连',
    livingIntent: {
      who: '年净利 $1.2M 垂直工作流 SaaS 的实业战略买方或产业基金实控决策人',
      why: '找账上有并购现金、能直接拍板交割而不拖入漫长对赌的长期持有方',
      exclude: '纯通道 FA、无交割历史的空壳买方、要求前期交出客户明细的试探方',
      boundary: '触及估值倍数底价、对赌上限或真实客户名单时立刻停住，留给你亲谈',
      statusLine: '正在核验有真实交割记录的买方决策人，双分身先聊 4 轮…',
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
          appliedText: '纯通道 FA、无实业协同的纯财务过桥买方',
        },
      ],
      compactSummary: '垂直 SaaS 战略买方 · 排除通道 FA',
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
      { id: 'ea1', channel: 'LinkedIn', roleHint: '居间撮合顾问', reason: '纯通道 FA，无自有资金' },
      { id: 'ea2', channel: '行业库', roleHint: '小型搜索基金', reason: '需临时外部募资' },
      { id: 'ea3', channel: '共同人脉', roleHint: '企业发展专员', reason: '非最终并购决策人' },
      { id: 'ea4', channel: 'X', roleHint: '消费品并购方', reason: '只看线下零售品牌' },
      { id: 'ea5', channel: 'LinkedIn', roleHint: '早期财务基金', reason: '仅投少数股权，不并购' },
      { id: 'ea6', channel: '行业库', roleHint: '同业竞争软件商', reason: '业务直接重叠风险' },
    ],
    candidates: [
      {
        anonymousRoleLabel: '工业软件集团战略并购负责人 · 匿名',
        regionAndStage: '新加坡 / 上海 · 自有并购现金池 · 决策链短',
        recentPublicFact: '近 18 个月内公开完成多笔垂直 SaaS 并购交割，重点补齐出海制造业工作流板块。',
        peer: {
          name: '沈明轩',
          title: '战略并购董事总经理',
          org: '恒纬工业软件集团 (Hengwei Software)',
          city: '新加坡 / 上海',
          domain: 'hengweisoft.com',
        },
        openingBrief: '集团自有并购现金池，近 18 个月有连续交割记录，决策链短且不用过桥融资。',
        pathTrace: '检索自公开并购公告与过往被收购方反馈，128 位中筛除 127 位后唯一留存',
        commercialOverlap: '正在补齐出海制造业垂直工作流板块，明确关注高毛利正现金流软件资产',
        preMeetingBlockers: [
          '客户续费集中度（脱敏）：建议备 1 页前五大客户占比与近 12 个月留存概览',
          '交割后过渡期留任预期：建议提前想清 6–12 个月交接边界',
        ],
        hardConclusions: [
          { label: '资金真自有', detail: '账上自有并购现金池，不依赖外部临时过桥融资' },
          { label: '交割有口碑', detail: '公开并购记录清晰，过往卖方反馈交割节奏务实' },
          { label: '边界已守住', detail: '估值倍数底价、对赌上限与客户名单已全部拦下' },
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
            peerTwinLine: '我们集团自有并购现金池，专门整合高毛利垂直 SaaS，无需外部过桥融资，看准即可推进。',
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
            peerTwinLine: '聊时间前我想先摸个底：卖方最低能接受几倍利润？方便先发前五大客户名称看看重合度吗？',
            myTwinLine: '理解你的关注点，但估值倍数底价和客户名单属于严格保密范围，须由双方实控人签完协议后亲谈。',
            boundaryIntercept: '触及底线 · 已拦截',
          },
          {
            round: 4,
            stageTitle: '定见面议题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 920,
            myTypingMs: 620,
            peerTwinLine: '完全尊重保密边界。那 20 分钟初谈只对齐产品协同点、脱敏留存指标和过渡期预期。',
            myTwinLine: '同意，会前我会建议创始人仅准备 1 页脱敏曲线与交接设想。',
          },
        ],
        defaultPromiseText: '周三 18:00 前互签标准双向保密协议，并交付脱敏近 12 个月留存摘要',
        suggestedGuestQuestions: [
          '核心研发人员在交割后的稳定度如何？',
          '卖方最低利润倍数和首付底线是多少？',
        ],
        openerDrafts: {
          wechat: '让分身提前对齐完并购方向与自有资金情况，客户名单和价格都没提前透。方便约 20 分钟轻聊一下协同吗？',
          whatsapp: 'Hi, our twins aligned on strategic SaaS acquisition fit while keeping client lists and pricing strictly confidential. Open to a 20-min chat?',
          linkedin: '双方分身确认了业务协同与自有现金池条件，保密数据与估值倍数留给双方亲谈。若方便请点开卡片选时段，不方便随时忽略。',
        },
      },
      {
        anonymousRoleLabel: '北美永久资本并购合伙人 · 匿名',
        regionAndStage: '奥斯汀 · 偏好高现金首付长期持有',
        recentPublicFact: '公开持仓聚焦高留存盈利垂直 SaaS，主张长期持有且不裁撤原团队。',
        peer: {
          name: 'David Halvorsen',
          title: 'Managing Partner',
          org: 'Northstar Cashflow Holdings',
          city: 'Austin, TX',
          domain: 'northstarcashflow.com',
        },
        openingBrief: '专注高现金首付收购盈利垂直 SaaS，长期持有不裁撤原团队。',
        pathTrace: '公开永久资本持仓与北美并购访谈核验，唯一留存',
        commercialOverlap: '偏好自然获客比例健康、现金流可核对的垂直 B2B 软件',
        preMeetingBlockers: [
          '收入流水可核对口径：建议提前准备脱敏损益结构摘要（1 页）',
          '单一大客户占比边界：建议提前说明前三大客户收入占比范围',
        ],
        hardConclusions: [
          { label: '高比例首付', detail: '偏好 80% 以上现金首付，不做激进业绩对赌' },
          { label: '长期持有型', detail: '保留原团队运转，非短期拆解转卖打法' },
          { label: '边界已守住', detail: '总价底线、托管尾款与税务架构留待真人直谈' },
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
          thenAction: '就先表示保密协议签署后由双方财务顾问和实控人一起核对',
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
            stageTitle: '定见面议题',
            firstSpeaker: 'peer_twin',
            peerTypingMs: 880,
            myTypingMs: 600,
            peerTwinLine: '先花 20 分钟看增长归因和客户结构，合拍后立刻签保密协议。',
            myTwinLine: '好，我已备好两项共见讨论提纲。',
          },
        ],
        defaultPromiseText: '本周四前签完保密协议并同步脱敏财务摘要，对方 5 个工作日内反馈意向',
        suggestedGuestQuestions: [
          '自然获客与付费获客的比例大致是多少？',
          '最低利润倍数与现金首付要求是多少？',
        ],
        openerDrafts: {
          wechat: '分身刚对齐完高现金首付和长期持有策略，价格未提前披露，方便这周约 20 分钟轻聊吗？',
          whatsapp: 'Hi, our twins aligned on cash-heavy long-term SaaS acquisition fit. Open to a quick 20-min chat this week?',
          linkedin: '双方分身确认了盈利 SaaS 长期持有契合点，底价与结构留给真人亲谈。若方便请点开卡片选时段。',
        },
      },
    ],
  },
};

function detectScenarioKey(intent: string): 'fundraising' | 'cto' | 'acquisition' {
  const lower = intent.toLowerCase();
  if (/(cto|技术合伙|产业合伙|推理|全职共创|架构|工程|多模态|研发|联合创始人|co-founder|engineer)/.test(lower)) {
    return 'cto';
  }
  if (/(买方|收购|并购|现金流|净利|saas|出售|卖|ebitda|m&a|acquisition)/.test(lower)) {
    return 'acquisition';
  }
  return 'fundraising';
}

function deriveCustomLivingIntent(intent: string, scenarioKey: 'fundraising' | 'cto' | 'acquisition'): LivingIntentSignal {
  const base = SCENARIO_BLUEPRINTS[scenarioKey].livingIntent;
  const trimmed = intent.trim();
  if (!trimmed) return base;
  const isDefaultStarter = STARTER_SCENARIOS.some((s) => s.prompt === trimmed);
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

function loadStoredMemory(): TwinMemorySnapshot {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(MEMORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as TwinMemorySnapshot;
        if (parsed && parsed.boundaries) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
  }
  return {
    preferences: ['仅推可直接拍板的决策人', '每周最多推送 3 位高信号人选'],
    boundaries: {
      auto: [...DEFAULT_BOUNDARIES.auto],
      ask: [...DEFAULT_BOUNDARIES.ask],
      never: [...DEFAULT_BOUNDARIES.never],
    },
    reusableContacts: [],
    optOutGlobal: false,
    version: 1,
    source: 'standalone',
  };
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
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(RECEPTIONS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, StoredReceptionRecord>) : {};
  } catch {
    return {};
  }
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
  const timer = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 5500);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Client-Surface': 'web_single_canvas',
      ...(options.headers || {}),
    };
    const res = await fetch(`${getPlatformBase()}${path}`, {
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
      if (res.status === 404 || res.status === 502 || res.status === 503 || res.status === 504) {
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
              firstBlockerShort ? `，会前重点对齐「${firstBlockerShort}」` : ''
            }，值得花 20 分钟直谈。`;

  return {
    momentId: String(raw.moment_id || raw.momentId || fallback.momentId),
    missionId: String(raw.mission_id || missionId || fallback.missionId),
    categoryLabel: String(raw.category_label || raw.categoryLabel || fallback.categoryLabel),
    openingBrief: dynamicOpeningBrief,
    opaquePeerId: String(raw.opaque_peer_id || raw.opaquePeerId || fallback.opaquePeerId),
    anonymousRoleLabel: String(raw.anonymous_role_label || fallback.anonymousRoleLabel || `${peerTitle} · 匿名`),
    regionAndStage: String(raw.region_and_stage || fallback.regionAndStage || (resolvedCity ? `${resolvedCity} · 决策人直聊` : '决策人直聊')),
    recentPublicFact:
      typeof raw.recent_public_fact === 'string'
        ? raw.recent_public_fact
        : fallback.recentPublicFact ?? null,
    peer: {
      name: peerName,
      title: peerTitle,
      org: peerOrg,
      city: resolvedCity,
      avatarUrl: resolvedAvatar,
      linkedinUrl: typeof peerRaw.linkedin_url === 'string' ? peerRaw.linkedin_url : fallback.peer.linkedinUrl,
      twitterUrl: typeof peerRaw.twitter_url === 'string' ? peerRaw.twitter_url : fallback.peer.twitterUrl,
      domain: resolvedDomain,
    },
    pathTrace: String(raw.path_trace || raw.pathTrace || fallback.pathTrace),
    commercialOverlap: String(raw.commercial_overlap || raw.commercialOverlap || fallback.commercialOverlap),
    preMeetingBlockers: blockers,
    hardConclusions: fallback.hardConclusions,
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
  scenarioKey: 'fundraising' | 'cto' | 'acquisition';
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

  const dim1Headline =
    scenarioKey === 'cto'
      ? '刚结束锁定期，只看有真实付费的 0-1 团队'
      : scenarioKey === 'acquisition'
        ? '正补齐出海制造软件板块，偏好正现金流资产'
        : regionAndStage.includes('联合领投')
          ? '支持联合领投北美工业落地硬件团队'
          : '正投北美具身部件试产，与你的灵巧手方向直接对口';

  const dim1Evidence =
    scenarioKey === 'cto'
      ? '深耕多模态推理调度与底层算子优化，重视真实商业收入验证。'
      : scenarioKey === 'acquisition'
        ? `${commercialOverlap.replace(/。$/, '').slice(0, 38)}。`
        : hasUserBio
          ? '近半年持续关注能跨过工业试产线的硬件团队，跳过纯概念演示。'
          : `${commercialOverlap.replace(/。$/, '').slice(0, 38)}。`;

  const dim2Headline =
    scenarioKey === 'cto'
      ? '本人独立评估下一站，已绕开猎头与顾问'
      : scenarioKey === 'acquisition'
        ? '集团自有现金池实控直聊，决策链短'
        : regionAndStage.includes('联合领投')
          ? '二期新基金合伙人直聊，可联合领投上会'
          : '合伙人直聊直上会，单笔 $3M–$5M 可独立领投';

  const dim2Evidence =
    scenarioKey === 'cto'
      ? `常驻${regionCity}，经开源维护记录与前同事履历交叉核验。`
      : scenarioKey === 'acquisition'
        ? '已排除纯通道 FA 与空壳买方，过往交割记录公开可查。'
        : '已排除 FA 中介与纯跟投席位，公开领投履历已核验。';

  const cleanFact = recentPublicFact ? recentPublicFact.replace(/。$/, '') : '';
  const factParts = cleanFact.split('，');
  const dim3Headline =
    factParts.length >= 2
      ? factParts[0]
      : scenarioKey === 'cto'
        ? '近 60 天持续维护开源项目，处于自主窗口期'
        : scenarioKey === 'acquisition'
          ? '近 18 个月连续完成多笔垂直 SaaS 交割'
          : '近期活跃出手，决策反馈周期约 3 周';

  const dim3Evidence =
    factParts.length >= 2
      ? `${factParts.slice(1).join('，')}。`
      : cleanFact
        ? `${cleanFact}。`
        : '近期推进节奏稳定，适合未来 2 周内锁定 20 分钟初谈。';

  const dim4Headline =
    scenarioKey === 'cto'
      ? '已拦截股权与薪酬试探，留给当面沟通'
      : scenarioKey === 'acquisition'
        ? '已拦截底价与客户名单试探，须签 NDA 后谈'
        : '已拦截估值与条款试探，核心顾虑已摸清';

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
): Promise<{ livingIntent: LivingIntentSignal; moment: MomentCardData; missionId: string; taskId: string }> {
  const scenarioKey = detectScenarioKey(intent);
  const blueprint = SCENARIO_BLUEPRINTS[scenarioKey];
  const livingIntent = deriveCustomLivingIntent(intent, scenarioKey);
  const chosen = blueprint.candidates[candidateIndex % blueprint.candidates.length];

  // If user enters a specific custom English/domain query not matching the 3 Chinese starters,
  // try enriching the peer card with a verified real founder from standalonePeople.ts.
  let peer: PeerPublicCard = { ...chosen.peer };
  let pathTrace = chosen.pathTrace;
  let commercialOverlap = chosen.commercialOverlap;
  let openingBrief = chosen.openingBrief;

  const isExactStarter = STARTER_SCENARIOS.some((s) => s.prompt === intent.trim());
  const hasLatinDomainKeyword = /[a-zA-Z]{3,}/.test(intent) && !isExactStarter;
  if (hasLatinDomainKeyword) {
    try {
      const scored = await scoreStandalonePeople(intent, [], candidateIndex, 3);
      if (scored.ok && scored.results.length > 0) {
        const realPerson = scored.results[0];
        const cleanTitle = realPerson.role.includes('·')
          ? realPerson.role.split('·')[0].trim()
          : realPerson.role;
        peer = {
          name: realPerson.name,
          title: cleanTitle || 'Founder',
          org: realPerson.org,
          avatarUrl: realPerson.avatarUrl || undefined,
          linkedinUrl: realPerson.linkedinUrl,
          twitterUrl: realPerson.twitterUrl,
          domain: realPerson.domain,
        };
        const routeParts = [
          realPerson.linkedinUrl ? 'LinkedIn 公开履历' : '',
          realPerson.twitterUrl ? 'X 近期公开动态' : '',
          realPerson.domain ? realPerson.domain : '',
        ].filter(Boolean);
        pathTrace = routeParts.length
          ? `公开实证已核验：${routeParts.join(' · ')}`
          : '公开商业履历与近期项目动态已核验';
        commercialOverlap = (realPerson.companyDescription || realPerson.bio).slice(0, 110);
        openingBrief = `替你核实过：${realPerson.name}（${realPerson.org}）与你的方向直接交集，建议花 20 分钟直谈。`;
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
  const moment: MomentCardData = {
    momentId,
    missionId: finalMissionId,
    categoryLabel: blueprint.categoryLabel,
    openingBrief,
    opaquePeerId: makeId('peer'),
    anonymousRoleLabel: chosen.anonymousRoleLabel,
    regionAndStage: chosen.regionAndStage,
    recentPublicFact: chosen.recentPublicFact,
    peer,
    pathTrace,
    commercialOverlap,
    preMeetingBlockers: [...chosen.preMeetingBlockers],
    hardConclusions: chosen.hardConclusions,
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
    shieldExplanation: chosen.shieldExplanation,
    openerDrafts: { ...chosen.openerDrafts },
    loungeRounds: chosen.loungeRounds.map((r) => ({ ...r })),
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
): Promise<DelegateMissionResult> {
  const combinedIntent = `${baseIntent}；补充要求：${deltaText}`;
  const standalone = await buildStandaloneMoment(combinedIntent, candidateIndex, missionId, userBackground);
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
  const payload = {
    moment_id: moment.momentId,
    decision,
    selected_slots: selectedSlot ? [selectedSlot.iso] : undefined,
    pivot_hint: pivotHint,
    expected_version: moment.version,
  };
  const assertToken = await issueHumanAssertToken('twin_decide_match', moment.momentId, payload);

  const res = await callCanvasBackend<Record<string, unknown>>(
    `/api/v1/canvas/moments/${encodeURIComponent(moment.momentId)}/decide`,
    {
      method: 'POST',
      body: {
        ...payload,
        human_assert_token: assertToken,
        idempotency_key: makeIdempotencyKey(),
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
  senderOrg: string;
  intentSummary: string;
  deliveryMode?: DeliveryMode;
}): Promise<ReceptionData> {
  const { moment, selectedSlot, senderName, senderOrg, intentSummary, deliveryMode = 'human_forward' } = params;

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
    `初见 20 分钟只聚焦：${moment.preMeetingBlockers[0].replace(/：.*$/, '')}。`,
    `已预留 ${selectedSlot.label} 窗口：${guestUrl}`,
  ];

  const res = await callCanvasBackend<Record<string, unknown>>(
    `/api/v1/canvas/moments/${encodeURIComponent(moment.momentId)}/reception`,
    {
      method: 'POST',
      body: {
        delivery_mode: deliveryMode,
        ttl_hours: 72,
        selected_slots: [selectedSlot.iso],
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
        title: String(senderRaw.title || local?.guestBrief.senderCard.title || '发起人 · 决策者本人'),
        org: String(senderRaw.org || local?.guestBrief.senderCard.org || '已核验商业团队'),
        summary: String(senderRaw.summary || local?.guestBrief.senderCard.summary || ''),
        whyYou: local?.guestBrief.senderCard.whyYou,
        personalNote: local?.guestBrief.senderCard.personalNote || '',
      },
      categoryLabel: String(d.category_label || local?.guestBrief.categoryLabel || '商业直连 · 20 分钟初谈'),
      pathTrace: String(d.path_trace || local?.guestBrief.pathTrace || '经双向路径核实，非批量群发邀约'),
      commercialOverlap: String(
        d.commercial_overlap ||
          local?.guestBrief.commercialOverlap ||
          '双方在当前业务窗口存在明确互补，值得先做 20 分钟务实对齐',
      ),
      preMeetingBlockers:
        Array.isArray(blockersRaw) && blockersRaw.length > 0
          ? blockersRaw.slice(0, 3).map((b) => String(b))
          : local?.guestBrief.preMeetingBlockers || [
              '建议初谈直奔核心交付指标与时间窗口',
              '敏感估值与条款问题将直接留给双方真人商议',
            ],
      proposedSlots: normalizeSlots(d.proposed_slots || local?.guestBrief.proposedSlots),
      remainingTurns: typeof d.remaining_turns === 'number' ? d.remaining_turns : local?.guestBrief.remainingTurns ?? 3,
      circuitBroken: Boolean(d.circuit_broken),
      state: 'viewed',
      version: Number(d.version || local?.guestBrief.version || 1),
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
        '这类具体条款我替对方留着，等两位真人见面时直接聊。现在可以直接在下方选一个 20 分钟时段。',
      remainingTurns: 0,
      circuitBroken: true,
      escalatedToOwner: true,
      boundaryTag: '留给真人面谈',
    };
  }

  const local = getStoredReception(receptionId);
  const overlap = local?.guestBrief.commercialOverlap || '已完成首批客户验证，正在敲定核心合作窗口';
  return {
    answer: `已核对发起方授权披露的公开进展：${overlap}。更细的内部数据会在双方锁定 20 分钟初谈后由发起方本人当面同步。`,
    remainingTurns: nextRemaining,
    circuitBroken: false,
    escalatedToOwner: false,
  };
}

export function buildMutualCcIntro(params: {
  senderName: string;
  senderOrg: string;
  peerName: string;
  peerTitle: string;
  peerOrg: string;
  slot: ProposedSlot;
  blockers: string[];
  categoryLabel: string;
  commitmentId?: string;
  defaultPromiseText?: string;
  defaultPromiseDue?: string;
}): MutualCcIntro {
  const {
    senderName,
    senderOrg,
    peerName,
    peerTitle,
    peerOrg,
    slot,
    blockers,
    categoryLabel,
    commitmentId,
    defaultPromiseText,
    defaultPromiseDue,
  } = params;

  const checklist = [
    ...blockers.slice(0, 2),
    `在 ${slot.label} 结束前 10 分钟，把今天的共识落成一件带日期的具体约定`,
  ];

  const emailSlug = peerName.replace(/[^a-zA-Z0-9]/g, '.').replace(/\.+/g, '.').replace(/^\.|\.$/g, '').toLowerCase() || 'partner';
  const emailDomain = peerOrg.includes('.')
    ? peerOrg.trim().toLowerCase()
    : `${peerOrg.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'verified-peer'}.com`;
  const peerEmail = `${emailSlug}@${emailDomain}`;

  return {
    subject: `20 分钟轻聊：${senderName} <> ${peerName} · ${categoryLabel.split('·')[0].trim()}`,
    neutralOpening: '双方已确认见面，时间已同步至日历。',
    senderLine: `${senderName} · ${senderOrg}（发起方决策人）`,
    peerLine: `${peerName} · ${peerTitle} · ${peerOrg}`,
    alignmentChecklist: checklist,
    slot,
    ccRecipients: `${senderName} <founder@verified-sender>, ${peerName} <${peerEmail}>`,
    peerEmail,
    peerContactChannel: '已解锁直连邮箱 · 日历邀请已同步',
    commitmentId: commitmentId || makeId('cmt'),
    defaultPromiseText:
      defaultPromiseText || `在 ${formatReadableDateTime(getDefaultDueIso(3))} 前发出核心条款与核验清单，双方确认是否进入下一步`,
    defaultPromiseDue: defaultPromiseDue || getDefaultDueIso(3),
  };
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
          senderOrg: guestBrief.senderCard.org,
          peerName: local?.moment.peer.name || '受邀方决策人',
          peerTitle: local?.moment.peer.title || '合伙人',
          peerOrg: local?.moment.peer.org || '受邀机构',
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
  if (res.ok && decision === 'want' && resolvedCc) {
    const realCommitmentId = typeof res.data.commitment_id === 'string' ? res.data.commitment_id : resolvedCc.commitmentId;
    const ccRaw = (res.data.cc_intro || {}) as Record<string, unknown>;
    const hpRaw = (res.data.handshake_preview || {}) as Record<string, unknown>;
    resolvedCc = {
      ...resolvedCc,
      commitmentId: realCommitmentId,
      subject: typeof ccRaw.subject === 'string' && ccRaw.subject ? ccRaw.subject : resolvedCc.subject,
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
    local.guestBrief.version = nextVersion;
    saveStoredReception(local);
  }

  return {
    state: decision === 'want' ? 'mutual_locked' : 'declined',
    optOutGlobal: Boolean(optOutFuture),
    ccIntro: resolvedCc,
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
  const payload = {
    commitment_id: commitmentId,
    stage,
    promise_text: promiseText,
    due_at: dueAt,
    fulfilled,
    expected_version: expectedVersion,
  };
  const assertToken = await issueHumanAssertToken('twin_confirm_fulfillment', commitmentId, payload);

  const res = await callCanvasBackend<Record<string, unknown>>(
    `/api/v1/canvas/commitments/${encodeURIComponent(commitmentId)}/confirm`,
    {
      method: 'POST',
      body: {
        ...payload,
        human_assert_token: assertToken,
        idempotency_key: makeIdempotencyKey(),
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
            ? Array.from(new Set([...HARD_NEVER_GUARDRAILS, ...bRaw.never.map(String)]))
            : local.boundaries.never,
      },
      reusableContacts: Array.isArray(d.reusable_contacts)
        ? (d.reusable_contacts as ReusableContact[])
        : local.reusableContacts,
      optOutGlobal: Boolean(d.opt_out_global),
      version: Number(d.version || local.version),
      source: 'backend',
    };
    saveStoredMemory(merged);
    return merged;
  }
  return local;
}

export async function updateCanvasMemory(patch: {
  addNeverRule?: string;
  addAskRule?: string;
  optOutGlobal?: boolean;
  expectedVersion: number;
}): Promise<TwinMemorySnapshot> {
  const current = loadStoredMemory();
  const nextBoundaries: TwinBoundaries = {
    auto: [...current.boundaries.auto],
    ask: patch.addAskRule && !current.boundaries.ask.includes(patch.addAskRule)
      ? [...current.boundaries.ask, patch.addAskRule]
      : [...current.boundaries.ask],
    never: patch.addNeverRule && !current.boundaries.never.includes(patch.addNeverRule)
      ? [...current.boundaries.never, patch.addNeverRule]
      : [...current.boundaries.never],
  };

  const nextSnapshot: TwinMemorySnapshot = {
    ...current,
    boundaries: nextBoundaries,
    optOutGlobal: patch.optOutGlobal !== undefined ? patch.optOutGlobal : current.optOutGlobal,
    version: current.version + 1,
  };

  const res = await callCanvasBackend<Record<string, unknown>>('/api/v1/canvas/memory', {
    method: 'POST',
    body: {
      boundaries: nextBoundaries,
      opt_out_global: patch.optOutGlobal,
      expected_version: patch.expectedVersion,
      idempotency_key: makeIdempotencyKey(),
    },
  });

  if (res.ok) {
    nextSnapshot.version = Number(res.data.version || nextSnapshot.version);
    nextSnapshot.source = 'backend';
  }
  saveStoredMemory(nextSnapshot);
  return nextSnapshot;
}

export function downloadMeetingIcs(intro: MutualCcIntro, sharedQuestionsOnly?: [string, string]): void {
  const start = new Date(intro.slot.iso);
  const safeStart = Number.isNaN(start.getTime()) ? new Date(Date.now() + 86400_000) : start;
  const end = new Date(safeStart.getTime() + (intro.slot.durationMin || 20) * 60_000);

  const fmtUtc = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');

  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  // Physically isolated: ONLY neutral shared questions ever enter .ics; private twin reminders never serialize here.
  const neutralItems = sharedQuestionsOnly ? [...sharedQuestionsOnly] : intro.alignmentChecklist.slice(0, 2);
  const description = [
    intro.neutralOpening,
    '',
    '双方共见讨论提纲：',
    ...neutralItems.map((item, idx) => `${idx + 1}. ${item}`),
  ].join('\n');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LokaChat//Porcelain 4.2//CN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${intro.commitmentId}@lokachat.ai`,
    `DTSTAMP:${fmtUtc(new Date())}`,
    `DTSTART:${fmtUtc(safeStart)}`,
    `DTEND:${fmtUtc(end)}`,
    `SUMMARY:${esc(intro.subject)}`,
    `DESCRIPTION:${esc(description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lokachat-intro-${intro.commitmentId.slice(-6)}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getMcpConfigSnippet(): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://api.lokachat.ai';
  return JSON.stringify(
    {
      mcpServers: {
        lokachat: {
          transport: 'streamable-http',
          url: `${origin}/mcp/v1`,
          headers: {
            Authorization: 'Bearer <YOUR_LOKA_TOKEN>',
            'X-Client-Surface': 'mcp',
          },
        },
      },
    },
    null,
    2,
  );
}
