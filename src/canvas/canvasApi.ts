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

export interface LivingIntentSignal {
  who: string;
  boundary: string;
  statusLine: string;
  quickRefinements: [string, string];
}

export interface TwinLoungeRound {
  round: 1 | 2 | 3 | 4;
  stageTitle: string;
  myTwinLine: string;
  peerTwinLine: string;
  boundaryIntercept?: string;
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
  peer: PeerPublicCard;
  pathTrace: string;
  commercialOverlap: string;
  preMeetingBlockers: string[];
  loungeRounds: TwinLoungeRound[];
  proposedSlots: ProposedSlot[];
  version: number;
  state: 'ready' | 'waiting_peer' | 'mutual_locked' | 'closed';
  selectedSlot?: ProposedSlot;
  commitmentId?: string;
  defaultPromiseText?: string;
  defaultPromiseDue?: string;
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
  };
  categoryLabel: string;
  pathTrace: string;
  commercialOverlap: string;
  preMeetingBlockers: string[];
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
}

export const STARTER_SCENARIOS: StarterScenario[] = [
  {
    id: 'fundraising',
    tag: '融资',
    label: '融资找领投',
    prompt: '找投过北美具身智能硬件、能领投 $3M–$5M A 轮的基金合伙人，排除 FA 和纯财务跟投',
  },
  {
    id: 'cto',
    tag: '合伙人',
    label: '找 AI 创始 CTO',
    prompt: '找带过 20 人以上多模态推理引擎团队、愿意 0-1 共创的 AI 创始 CTO，接受北京或湾区',
  },
  {
    id: 'acquisition',
    tag: '现金流项目',
    label: '现金流项目找买方',
    prompt: '为年净利 $1.2M 的 B2B 垂直工作流 SaaS 找战略收购方，仅接触有并购决策权的实业方或产业基金',
  },
];

interface ScenarioBlueprint {
  id: 'fundraising' | 'cto' | 'acquisition';
  categoryLabel: string;
  livingIntent: LivingIntentSignal;
  candidates: Array<{
    peer: PeerPublicCard;
    openingBrief: string;
    pathTrace: string;
    commercialOverlap: string;
    preMeetingBlockers: string[];
    loungeRounds: TwinLoungeRound[];
    defaultPromiseText: string;
    suggestedGuestQuestions: [string, string];
  }>;
}

const SCENARIO_BLUEPRINTS: Record<'fundraising' | 'cto' | 'acquisition', ScenarioBlueprint> = {
  fundraising: {
    id: 'fundraising',
    categoryLabel: '融资 · A 轮直连',
    livingIntent: {
      who: '领投 $3M–$5M · 投过北美具身智能硬件的基金合伙人',
      boundary: '不代报底价估值 · 不代签排他 · 排除 FA 与中介',
      statusLine: '正在核验 2 条有效引荐路径，由双分身先谈 4 轮…',
      quickRefinements: ['只看愿意联合领投的', '优先有北美量产供应链资源'],
    },
    candidates: [
      {
        peer: {
          name: '林致远',
          title: '管理合伙人',
          org: '砺石前沿资本 (Granite Frontier)',
          city: '旧金山 / 上海',
          domain: 'granitefrontier.vc',
        },
        openingBrief: '替你核实过：他手握 $5M 专项硬件额度，唯一卡点在 Q4 良率实测，值得花 20 分钟直谈。',
        pathTrace: '经王明二度引荐 · 公开投研与近 60 天两笔机器人供应链出手记录已核实',
        commercialOverlap: '正在北美与深圳布局具身智能核心执行器，单笔领投 $3M–$5M，可直通 3 家北美汽车 Tier-1 试产线',
        preMeetingBlockers: [
          '重点核验毛利与量产底线：建议初谈直接带上 Q4 良率实测表与 BOM 拆解',
          '决策节奏偏快：希望 30 天内进入尽调，倾向独立领投，需先对齐老股东跟投额度',
        ],
        loungeRounds: [
          {
            round: 1,
            stageTitle: '商业痛点与诉求对齐',
            myTwinLine: '我们这轮要找的不是纯财务支票，而是懂硬件爬坡、能帮北美客户落地的 $3M–$5M 领投方。',
            peerTwinLine: '恰好对口。我们新设的硬件专项基金本季度还有 2 个领投席位，正重点看高扭矩关节与端侧控制方案。',
          },
          {
            round: 2,
            stageTitle: '轮次 / 预算 / 节奏核验',
            myTwinLine: '目前已完成首批 80 台工程机交付，目标是 6 周内敲定领投框架，全年不接受超过两轮漫长尽调。',
            peerTwinLine: '我们 IC 决策链极短，合伙人直判 30 天可出 TS，但进尽调前必须看到真实产线良率而非实验室数据。',
          },
          {
            round: 3,
            stageTitle: '隐性分歧与红线排雷',
            myTwinLine: '关于这一轮的投前估值底价与 60 天排他期要求，属于创始人的核心底线，我不能代为报价或承诺。',
            peerTwinLine: '明白，我们希望了解投前估值区间以及是否愿意给 45 天排他期，既然触及红线，留给两位真人见面直聊。',
            boundaryIntercept: '已按边界停住，留给真人亲谈',
          },
          {
            round: 4,
            stageTitle: '会前共识与见面前置建议',
            myTwinLine: '那我们把初谈压缩到 20 分钟：只核对 Q4 良率表、北美客户试产需求与领投节奏，合拍再谈条款。',
            peerTwinLine: '完全同意。请带一页 BOM 与良率曲线，我这边会提前准备好两家北美工业客户的落地窗口清单。',
          },
        ],
        defaultPromiseText: '周四 18:00 前发出 Q4 良率实测摘要与脱敏 BOM 表，对方反馈是否启动尽调',
        suggestedGuestQuestions: [
          '目前北美客户试产进展与交付周期如何？',
          '这轮最低能接受的投前估值和排他期是多少？',
        ],
      },
      {
        peer: {
          name: 'Claire Bennett',
          title: 'General Partner',
          org: 'Foundry Axis Ventures',
          city: 'Palo Alto',
          domain: 'foundryaxis.com',
        },
        openingBrief: '已换新方向核实：她刚完成 1.2 亿美元硬科技二期募集，支持联合领投，重点看北美售后体系。',
        pathTrace: '公开领投组合与斯坦福机器人实验室校友网络交叉核实',
        commercialOverlap: '专注工业与人形机器人商业化，单笔 $2.5M–$4.5M，愿意与亚洲产业方联合领投',
        preMeetingBlockers: [
          '高度关注北美本地合规与售后 SLA：建议提前准备 UL 认证时间表',
          '要求核心团队有明确北美商业化驻点计划，否则仅考虑观察席位',
        ],
        loungeRounds: [
          {
            round: 1,
            stageTitle: '商业痛点与诉求对齐',
            myTwinLine: '我们已调整诉求：优先寻找愿意联合领投、且在北美本土有工业渠道资源的硬件合伙人。',
            peerTwinLine: '我们常与供应链背景基金联合领投，近期帮两家被投公司敲定了中西部物流仓试运行订单。',
          },
          {
            round: 2,
            stageTitle: '轮次 / 预算 / 节奏核验',
            myTwinLine: '单笔目标 $3M–$4M，希望对方 2 周内明确是否愿意联合领投。',
            peerTwinLine: '额度在甜点区。我们需要先确认北美安规认证进度和首批 200 台备料周期。',
          },
          {
            round: 3,
            stageTitle: '隐性分歧与红线排雷',
            myTwinLine: '对方问到是否能绑定董事会一票否决权与清算优先权倍数，此类条款已按边界停住，需真人直谈。',
            peerTwinLine: '理解，公司治理与底价条款留到 20 分钟初谈后再由两位决策人直接确认。',
            boundaryIntercept: '已按边界停住，留给真人亲谈',
          },
          {
            round: 4,
            stageTitle: '会前共识与见面前置建议',
            myTwinLine: '初谈聚焦北美认证时间表与两家物流客户场景匹配度，不浪费彼此时间寒暄。',
            peerTwinLine: '已备好客户采购需求清单，周内任意 20 分钟窗口均可直连。',
          },
        ],
        defaultPromiseText: '周五 17:00 前同步北美 UL 认证节点表，双方确认是否安排联合领投合伙人复谈',
        suggestedGuestQuestions: [
          '首批硬件在北美的交付与维护团队如何配置？',
          '你们能接受的估值上限和董事会席位底线是什么？',
        ],
      },
    ],
  },
  cto: {
    id: 'cto',
    categoryLabel: '合伙人 · 创始 CTO 直连',
    livingIntent: {
      who: '带过 20+ 人多模态推理引擎团队 · 愿 0-1 共创的 AI 创始 CTO',
      boundary: '不代谈期权池比例 · 不代签竞业承诺 · 排除猎头中介',
      statusLine: '正在核验 2 位高信号技术负责人，双分身先对齐技术栈…',
      quickRefinements: ['必须有端云协同推理落地经验', '优先已在旧金山或北京驻地'],
    },
    candidates: [
      {
        peer: {
          name: '周砚深',
          title: '前多模态推理架构负责人',
          org: '原一线模型实验室 · 现独立筹备期',
          city: '北京 / 湾区往返',
          domain: 'github.com/yanshen-sys',
        },
        openingBrief: '替你核实过：他刚结束上一家锁定期、正在看 0-1 实战席位，唯一顾虑是产品商业化闭环是否清晰。',
        pathTrace: '开源推理内核核心提交记录 + 共同前同事李航二度背书核实',
        commercialOverlap: '曾主导 28 人团队将多模态首字延迟压低 62%，熟悉从底层 CUDA 算子到商业化上线的全链路',
        preMeetingBlockers: [
          '高度排斥“只讲宏大叙事无客户”的纯技术空转：建议带 2 位付费种子客户的真实工单与留存数据',
          '需明确 6 个月内的算力预算上限与技术决策权边界',
        ],
        loungeRounds: [
          {
            round: 1,
            stageTitle: '商业痛点与诉求对齐',
            myTwinLine: '我们不是招高级打工人，而是找能从第一天共同定义推理架构与产品节奏的创始 CTO。',
            peerTwinLine: '我刚走出竞业冷静期，下一站只考虑有真实商业收入验证、且创始人懂市场打法的 0-1 团队。',
          },
          {
            round: 2,
            stageTitle: '技术架构 / 节奏核验',
            myTwinLine: '核心痛点在长上下文多模态推理成本与稳定性，需要 90 天内把单次调用成本压到现有 40%。',
            peerTwinLine: '这正是我过去两年在产线解决的问题，KV-Cache 分层与量化调度可以在 6 周内跑出首批压测。',
          },
          {
            round: 3,
            stageTitle: '隐性分歧与红线排雷',
            myTwinLine: '关于创始股权比例、成熟期 Cliff 与现金年薪底线，已按边界停住，留给两位合伙人当面坦诚对齐。',
            peerTwinLine: '赞同，股权分配与权责界定必须两位创始人亲自面对面谈透，不经任何中间代理。',
            boundaryIntercept: '已按边界停住，留给真人亲谈',
          },
          {
            round: 4,
            stageTitle: '会前共识与见面前置建议',
            myTwinLine: '初谈 20 分钟直接看两家付费客户的真实推理瓶颈与未来 6 个月路线图。',
            peerTwinLine: '好，我也会带一份过往降本架构复盘，顺便聊聊我们对团队前 5 名工程师的画像共识。',
          },
        ],
        defaultPromiseText: '本周五前共同完成一次 2 小时白板架构评审，决定是否进入两周试共创',
        suggestedGuestQuestions: [
          '目前已有付费客户的核心推理瓶颈是什么？',
          '创始 CTO 对应的股权比例和现金薪资底线是多少？',
        ],
      },
      {
        peer: {
          name: 'Marcus Chen',
          title: 'Principal Systems Architect',
          org: 'Ex-Core Inference Group',
          city: 'San Francisco',
          domain: 'marcuschen.dev',
        },
        openingBrief: '已按新方向核实：长期驻旧金山、深耕端云协同推理，看重北美一线开发者生态。',
        pathTrace: '公开技术演讲 + 开源边缘推理框架维护者记录已核实',
        commercialOverlap: '主导过百万级终端设备的低延迟推理部署，可快速组建湾区 5–8 人核心工程班底',
        preMeetingBlockers: [
          '坚持先做 2 周真实代码共创再锁长期绑定，拒绝一上来签长协议',
          '期望 CEO 全面扛起北美大客户售前与融资节奏',
        ],
        loungeRounds: [
          {
            round: 1,
            stageTitle: '商业痛点与诉求对齐',
            myTwinLine: '我们已将焦点收紧到有端云协同落地经验、常驻湾区的核心技术合伙人。',
            peerTwinLine: '我对轻量化端侧推理加云端编排非常感兴趣，前提是产品有清晰的北美付费切口。',
          },
          {
            round: 2,
            stageTitle: '节奏与团队核验',
            myTwinLine: '未来 60 天要交付首个北美标杆客户 POC，希望技术合伙人能直接带队冲刺。',
            peerTwinLine: '完全符合我的工作风格，我更习惯用两周实战模块验证默契，而不是纯口头面试。',
          },
          {
            round: 3,
            stageTitle: '隐性分歧与红线排雷',
            myTwinLine: '涉及联合创始人头衔、股权归属加速条款及补偿底线，已按边界停住，由真人亲谈。',
            peerTwinLine: '同意，这些核心条款留给双方线下喝咖啡时直接敲定。',
            boundaryIntercept: '已按边界停住，留给真人亲谈',
          },
          {
            round: 4,
            stageTitle: '会前共识与见面前置建议',
            myTwinLine: '先花 20 分钟对齐产品架构与北美 POC 交付边界，合拍立即约两周共创任务。',
            peerTwinLine: '没问题，周内上午湾区时间都方便。',
          },
        ],
        defaultPromiseText: '下周一前确定 2 周实战共创模块边界，并安排首轮代码架构对齐',
        suggestedGuestQuestions: [
          '未来 6 个月的工程团队扩张节奏是怎么规划的？',
          '能给到创始 CTO 的最低股权比例和兑现条款是什么？',
        ],
      },
    ],
  },
  acquisition: {
    id: 'acquisition',
    categoryLabel: '现金流项目 · 战略买方直连',
    livingIntent: {
      who: '收购年净利 $1.2M 垂直 SaaS · 有直判权的实业或产业基金买方',
      boundary: '不代报估值倍数与底价 · 不泄露客户明细 · 排除纯通道 FA',
      statusLine: '正在核验 2 位有真实并购交割记录的买方决策人…',
      quickRefinements: ['只看全现金或 80% 以上首付', '优先同赛道北美上市公司战投'],
    },
    candidates: [
      {
        peer: {
          name: '沈明轩',
          title: '战略并购董事总经理',
          org: '恒纬工业软件集团 (Hengwei Software)',
          city: '新加坡 / 上海',
          domain: 'hengweisoft.com',
        },
        openingBrief: '替你核实过：他们近 18 个月交割了 3 笔 $5M–$15M 垂直 SaaS 收购，账上现金充足，决策链短。',
        pathTrace: '公开并购公告 + 过往被收购创始人二度核实（交割履约口碑清晰）',
        commercialOverlap: '正在补齐出海制造业垂直工作流板块，明确收购年净利 $1M–$3M、净留存 >110% 的盈利软件资产',
        preMeetingBlockers: [
          '核心卡点在老客户续费集中度：建议提前备好前五大客户收入占比与近 12 个月留存率（脱敏）',
          '需明确创始人交割后的过渡期留任时长（买方通常期望 6–12 个月平滑交接）',
        ],
        loungeRounds: [
          {
            round: 1,
            stageTitle: '商业痛点与诉求对齐',
            myTwinLine: '我们有一项年净利 $1.2M、持续三年正现金流的垂直工作流 SaaS，只找能直接拍板交割的战略买方。',
            peerTwinLine: '我们集团自有并购现金池，专门整合高毛利垂直 SaaS，无需外部过桥融资，看准即走 SPA。',
          },
          {
            round: 2,
            stageTitle: '规模 / 财务 / 交割节奏核验',
            myTwinLine: '团队精简、客户续费稳定，期望 90 天内走完框架协议到交割，不接受纯对赌空壳方案。',
            peerTwinLine: '过去 3 笔交割平均 75 天完成，首付现金比例高，但进核查前需要看脱敏的 MRR 曲线与流失率。',
          },
          {
            round: 3,
            stageTitle: '隐性分歧与红线排雷',
            myTwinLine: '对方追问具体利润倍数底价、Earn-out 对赌上限及客户名单，已按边界停住，留给创始人亲谈。',
            peerTwinLine: '完全尊重保密与底价红线，签署双向 NDA 后再由两位实控人直接商议估值倍数与支付结构。',
            boundaryIntercept: '已按边界停住，留给真人亲谈',
          },
          {
            round: 4,
            stageTitle: '会前共识与见面前置建议',
            myTwinLine: '20 分钟初谈仅对齐产品协同点、脱敏留存指标与过渡期预期，不碰客户隐私数据。',
            peerTwinLine: '同意，我会同步带来我们集团现有 400 家存量客户的交叉销售测算思路。',
          },
        ],
        defaultPromiseText: '周三 18:00 前互签标准双向 NDA，并交付脱敏近 12 个月收入与留存摘要',
        suggestedGuestQuestions: [
          '目前团队核心研发人员在交割后的稳定度如何？',
          '卖方心里能接受的最低利润倍数和首付底线是多少？',
        ],
      },
      {
        peer: {
          name: 'David Halvorsen',
          title: 'Managing Partner',
          org: 'Northstar Cashflow Holdings',
          city: 'Austin, TX',
          domain: 'northstarcashflow.com',
        },
        openingBrief: '已换方向核实：专注全现金收购 $1M–$2.5M EBITDA 盈利 SaaS，首付现金比例 ≥85%。',
        pathTrace: '公开永久资本基金持仓 + 北美 SaaS 并购播客访谈记录核实',
        commercialOverlap: '长期持有型永久资本，不裁撤原团队，专注将垂直 SaaS 利润率再提升 15%',
        preMeetingBlockers: [
          '要求财务账目具备可审计的 Stripe/银行流水核对口径',
          '对单一大客户占比超过 25% 的项目会重新压低现金首付比例',
        ],
        loungeRounds: [
          {
            round: 1,
            stageTitle: '商业痛点与诉求对齐',
            myTwinLine: '我们收紧了要求：优先接触支持 80% 以上现金首付的永久资本买方。',
            peerTwinLine: '这正是我们的核心优势，过去 5 笔收购全部 85%–100% 现金首付，不做激进业绩对赌。',
          },
          {
            round: 2,
            stageTitle: '财务口径与节奏核验',
            myTwinLine: '项目年净利 $1.2M，希望 3 周内出正式 LOI。',
            peerTwinLine: '只要脱敏损益表与收款流水清晰，我们 10 个工作日即可给出约束性框架报价。',
          },
          {
            round: 3,
            stageTitle: '隐性分歧与红线排雷',
            myTwinLine: '关于最低现金总价、托管尾款比例及税务架构，已按边界停住，留给真人直接拍板。',
            peerTwinLine: '没问题，价格与交割架构在 20 分钟初谈确认契合度后再由双方直接敲定。',
            boundaryIntercept: '已按边界停住，留给真人亲谈',
          },
          {
            round: 4,
            stageTitle: '会前共识与见面前置建议',
            myTwinLine: '先花 20 分钟核对增长归因与客户结构，合拍后立刻签 NDA 交换财务数据包。',
            peerTwinLine: '期待交流，已预留本周两个 20 分钟时段。',
          },
        ],
        defaultPromiseText: '本周四前签完 NDA 并发送脱敏 P&L 摘要，对方在 5 个工作日内反馈初步意向',
        suggestedGuestQuestions: [
          '过去 12 个月自然获客与付费获客的比例大致是多少？',
          '你们的心理底价倍数和最低现金首付要求是多少？',
        ],
      },
    ],
  },
};

function detectScenarioKey(intent: string): 'fundraising' | 'cto' | 'acquisition' {
  const lower = intent.toLowerCase();
  if (/(cto|技术合伙|架构|工程|多模态|研发|联合创始人|co-founder|engineer)/.test(lower)) {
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

  const conciseWho = trimmed.length > 44 ? `${trimmed.slice(0, 44)}…` : trimmed;
  return {
    who: conciseWho,
    boundary: base.boundary,
    statusLine: base.statusLine,
    quickRefinements: base.quickRefinements,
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

// ---------- Standalone Real-Person Enrichment (Reuses verified standalonePeople.ts) ----------

async function buildStandaloneMoment(
  intent: string,
  candidateIndex = 0,
  missionId?: string,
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
  const moment: MomentCardData = {
    momentId,
    missionId: finalMissionId,
    categoryLabel: blueprint.categoryLabel,
    openingBrief,
    opaquePeerId: makeId('peer'),
    peer,
    pathTrace,
    commercialOverlap,
    preMeetingBlockers: [...chosen.preMeetingBlockers],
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
): Promise<DelegateMissionResult> {
  const standalone = await buildStandaloneMoment(intent, 0);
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
          who: String(liRaw.who || standalone.livingIntent.who),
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
): Promise<DelegateMissionResult> {
  const combinedIntent = `${baseIntent}；补充要求：${deltaText}`;
  const standalone = await buildStandaloneMoment(combinedIntent, candidateIndex, missionId);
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
    `${moment.peer.name} 你好，经共同路径核对到你近期在看「${moment.categoryLabel.split('·')[0].trim()}」方向。`,
    `我们这边有直接商业交集，唯一需要会前对齐的是：${moment.preMeetingBlockers[0].replace(/：.*$/, '')}。`,
    `给你整理了一页免登录 20 分钟简报（已留好 ${selectedSlot.label} 窗口），看一眼合适再点头：${guestUrl}`,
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
      emailStatusLabel: '独立域直投已就绪（3 句线程锁，不含推销外链）',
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
      emailStatusLabel: '独立域直投已排队（3 句直击卡点，受邀方永久免费）',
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
      name: senderName || '发起方创始人',
      title: '发起人 · 决策者本人',
      org: senderOrg || 'LokaChat 认证发起方',
      summary: intentSummary,
    },
    categoryLabel: moment.categoryLabel,
    pathTrace: moment.pathTrace,
    commercialOverlap: moment.commercialOverlap,
    preMeetingBlockers: [...moment.preMeetingBlockers],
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
        name: String(senderRaw.name || local?.guestBrief.senderCard.name || '发起方创始人'),
        title: String(senderRaw.title || local?.guestBrief.senderCard.title || '发起人 · 决策者本人'),
        org: String(senderRaw.org || local?.guestBrief.senderCard.org || '认证商业项目'),
        summary: String(senderRaw.summary || local?.guestBrief.senderCard.summary || ''),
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
      name: '陈序',
      title: '创始人 & CEO',
      org: '星轴具身科技 (AxisMotion)',
      summary: 'A 轮 $3M–$5M 领投沟通 · 首批 80 台工业关节执行器已交付北美客户试产',
    },
    categoryLabel: '融资 · A 轮直连',
    pathTrace: fallbackBlueprint.pathTrace,
    commercialOverlap: fallbackBlueprint.commercialOverlap,
    preMeetingBlockers: [...fallbackBlueprint.preMeetingBlockers],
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
        '对方追问底价、估值或排他条款，已按发起方设定的硬边界自动停住——不会代为报价或承诺，请点击下方锁定 20 分钟时段由两位真人直谈。',
      remainingTurns: 0,
      circuitBroken: true,
      escalatedToOwner: true,
      boundaryTag: '已按边界停住，留给真人亲谈',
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
    `在 ${slot.label} 结束前 10 分钟，双方确认下一步带日期的明确动作或礼貌收口`,
  ];

  return {
    subject: `正式引荐：${senderName}（${senderOrg}）<> ${peerName}（${peerOrg}）· ${categoryLabel.split('·')[0].trim()}`,
    neutralOpening:
      '双方均已确认见面意愿，现由中立主持完成正式引荐，并将在发出日历邀请后退场，不再打扰后续沟通。',
    senderLine: `${senderName} · ${senderOrg}（发起方决策人）`,
    peerLine: `${peerName} · ${peerTitle} · ${peerOrg}`,
    alignmentChecklist: checklist,
    slot,
    ccRecipients: `${senderName} <founder@verified-sender>, ${peerName} <partner@${peerOrg.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'peer'}.com>`,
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

export function downloadMeetingIcs(intro: MutualCcIntro): void {
  const start = new Date(intro.slot.iso);
  const safeStart = Number.isNaN(start.getTime()) ? new Date(Date.now() + 86400_000) : start;
  const end = new Date(safeStart.getTime() + (intro.slot.durationMin || 20) * 60_000);

  const fmtUtc = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');

  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  const description = [
    intro.neutralOpening,
    '',
    '会前对齐清单：',
    ...intro.alignmentChecklist.map((item, idx) => `${idx + 1}. ${item}`),
  ].join('\n');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LokaChat//Living Concierge 4.0//CN',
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
