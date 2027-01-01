import React, { useEffect, useRef, useState } from 'react';
import { AIProfileImporter, type ImportedAiProfile } from './AIProfileImporter';
import { getMcpEndpointUrl, type ScenarioKey } from './canvasApi';
import {
  AiConvergenceCanvas,
  DualTwinFieldCanvas,
  FinaleConstellationCanvas,
  McpBridgeCanvas,
  MemoryLatticeCanvas,
  PrivacyScanCanvas,
  prefersReducedMotion,
  useSpringVars,
} from './HomeStageCanvas';
import { TwinParticleOrb, type TwinOrbState } from './TwinParticleOrb';

export type HomeMcpPlatform = 'claude' | 'codex' | 'chatgpt' | 'cursor';

export interface HomeShowcaseProps {
  twinName: string;
  sessionToken?: string;
  isVerified: boolean;
  onStartScenario: (scenario: ScenarioKey, utterance: string, prompt: string) => void;
  onStartRegister: () => void;
  onOpenMemory: () => void;
  onOpenConnect: () => void;
  onOpenBindContact: () => void;
  onApplyAiProfile: (profile: ImportedAiProfile) => void;
  onCopyText: (text: string, msg: string) => Promise<boolean> | void;
  onNotify: (msg: string) => void;
  onScrollToTop: () => void;
}

const MUSE_FEATURES: ReadonlyArray<{
  id: 'memory' | 'privacy' | 'import' | 'skills';
  title: string;
  body: string;
  backLabel: string;
  backMeta: string;
}> = [
  {
    id: 'memory',
    title: '一句记底线',
    body: '像跟身边副手交代规矩一样，点选或直说「只见拍板人」「先不报估值」。分身立刻锁进长期记忆，你随时可改、可抹除。',
    backLabel: '记忆晶格 · 实时生效',
    backMeta: '所有外联自动遵守',
  },
  {
    id: 'privacy',
    title: '未点头零泄露',
    body: '在公开你的真实姓名、公司与工作邮箱之前，分身先私下核验对方意愿。双方各自点头的那一刻，才会揭牌。',
    backLabel: '双盲护盾 · 默认开启',
    backMeta: '估值与底价永不外泄',
  },
  {
    id: 'import',
    title: '接住 AI 记忆',
    body: '把你在 Claude、Codex 或 ChatGPT 里沉淀的背景一键汇入分身，省去反复自我介绍，十几秒就能替你出面。',
    backLabel: '跨平台记忆汇入',
    backMeta: '仅自己可见可删',
  },
  {
    id: 'skills',
    title: '越用越像你',
    body: '今天先用它跨圈试探、筛掉中介；接下来自动约时间、跟进进展，都会从同一个分身自然长出来。',
    backLabel: '分身能力插槽',
    backMeta: '持续成长中',
  },
];

const MEMORY_RULE_PRESETS = [
  { label: '只见拍板人', reply: '记住了。过滤掉中间人与非决策层，只带能直聊拍板的人回来。' },
  { label: '先不报估值', reply: '红线已锁进记忆。双方真人直聊前，绝不提前报估值或底价。' },
  { label: '不要中介', reply: '收到。所有 FA 与融资中介试探，分身会在前两轮直接礼貌挡回。' },
  { label: '先匿名聊', reply: '明白。未获你亲自点头前，隐去公司名、真实姓名与工作邮箱。' },
] as const;

const IMPORT_SOURCES = [
  {
    id: 'claude',
    label: 'Claude',
    summary: '「正在推进 AI 硬件小批量试产，近三个月重点接触北美硬科技领投合伙人，要求本人直聊、不经过中介。」',
  },
  {
    id: 'codex',
    label: 'Codex',
    summary: '「主导底层推理引擎架构与工程落地，正在寻找有大规模制造试点预算的企业买方或一线供应链负责人。」',
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    summary: '「具备从 0 到 1 产品化能力，寻找有 SaaS 商业化或出海退出经验、可全职共创的互补联合创始人。」',
  },
] as const;

const BOARDY_STEPS: ReadonlyArray<{
  num: string;
  title: string;
  body: string;
}> = [
  {
    num: '01',
    title: '丢目标',
    body: '不用知道对方名字，像给熟人发微信一样说清你在做什么、想见谁。',
  },
  {
    num: '02',
    title: '双盲过招',
    body: '分身先与对方分身在加密通道过招 4 轮，核验权限与诚意，未点头无人知道你是谁。',
  },
  {
    num: '03',
    title: '点头直连',
    body: '双方各自确认值得见，毛玻璃立刻消融揭牌，双人引荐信直接落进邮箱。',
  },
];

const VERIFICATION_ROUNDS = [
  '第 1 轮 · 核验近期窗口',
  '第 2 轮 · 确认本人直聊权',
  '第 3 轮 · 守住估值红线',
  '第 4 轮 · 双方契合度达标',
] as const;

interface ScenarioScript {
  id: ScenarioKey;
  label: string;
  askShort: string;
  utterance: string;
  userLine: string;
  twinCheckLine: string;
  peerTitle: string;
  peerName: string;
  peerEmail: string;
  focusVal: string;
  modeVal: string;
}

const SCENARIO_SCRIPTS: ReadonlyArray<ScenarioScript> = [
  {
    id: 'fundraising',
    label: '找领投',
    askShort: '硬科技量产领投，要求合伙人本人直聊。',
    utterance: '我在做 AI 硬件，想认识近半年真的投过量产项目的领投合伙人',
    userLine: '找投过量产硬科技的领投合伙人。',
    twinCheckLine: '核验完毕：近期有美元额度，合伙人本人直聊上会。',
    peerTitle: '北美硬科技基金合伙人',
    peerName: 'Alex Chen',
    peerEmail: 'alex@hardtech.vc',
    focusVal: 'AI 硬件量产',
    modeVal: '本人直聊上会',
  },
  {
    id: 'customer',
    label: '企业买方',
    askShort: '有今年试点预算的北美制造企业 VP。',
    utterance: '想认识有试点预算的北美制造企业供应链负责人',
    userLine: '找有试点预算的制造企业供应链买方。',
    twinCheckLine: '核验完毕：Q2 已立项产线改造，采购负责人愿直接评估。',
    peerTitle: '北美制造集团供应链 VP',
    peerName: 'David Miller',
    peerEmail: 'd.miller@apexmfg.com',
    focusVal: '产线智能升级',
    modeVal: '带预算直采',
  },
  {
    id: 'talent',
    label: '核心人才',
    askShort: '没挂简历、带过推理引擎落地的一线 CTO。',
    utterance: '想找一位没挂简历、带过模型推理落地的一线 CTO',
    userLine: '找没挂简历的底层推理架构 CTO。',
    twinCheckLine: '核验完毕：目前在职看早期机会，愿意匿名先聊技术路线。',
    peerTitle: '前大厂推理架构负责人',
    peerName: 'Linus Zhou',
    peerEmail: 'linus@kernelcraft.io',
    focusVal: '端侧模型推理',
    modeVal: '匿名私下沟通',
  },
  {
    id: 'cofounder',
    label: '互补联创',
    askShort: '有 SaaS 退出经验、擅长 0–1 商业化。',
    utterance: '想认识有 SaaS 商业化经验、愿意一起从 0 到 1 的联合创始人',
    userLine: '找能补齐 0–1 商业化的联合创始人。',
    twinCheckLine: '核验完毕：刚完成上家并购退出，正在看 AI 硬件方向全职共创。',
    peerTitle: '连续创业者 · 商业化负责人',
    peerName: 'Rachel Lin',
    peerEmail: 'rachel@northstar.co',
    focusVal: '欧美 GTM 增长',
    modeVal: '全职联合共创',
  },
  {
    id: 'acquisition',
    label: '战略并购',
    askShort: '自有现金池，看工业软件标的。',
    utterance: '想认识关注工业软件标的、自有资金池的战略并购买方',
    userLine: '找自有资金池、关注工业软件的并购买方。',
    twinCheckLine: '核验完毕：战略投资部今年重点收并购垂直工业软件团队。',
    peerTitle: '工业集团战略并购总监',
    peerName: 'Marcus Weber',
    peerEmail: 'm.weber@kronos-ind.de',
    focusVal: '工业垂直软件',
    modeVal: '自有资金直投',
  },
  {
    id: 'expert',
    label: '一线操盘手',
    askShort: '带过百万台消费硬件量产交付。',
    utterance: '想请教带过百万台消费硬件量产交付的一线负责人',
    userLine: '找带过百万台硬件量产的一线操盘手。',
    twinCheckLine: '核验完毕：刚完成出海百万台交付，愿意分享供应链排雷经验。',
    peerTitle: '消费硬件量产交付 VP',
    peerName: 'Kevin Wu',
    peerEmail: 'kevin@forgehardware.com',
    focusVal: '百万台量产爬坡',
    modeVal: '一线实战交流',
  },
];

const PLATFORM_ORDER: readonly HomeMcpPlatform[] = ['claude', 'codex', 'chatgpt', 'cursor'];

const MCP_PLATFORMS: Record<
  HomeMcpPlatform,
  {
    label: string;
    pathHint: string;
    ctaLabel: string;
    userPrompt: string;
    toolTag: string;
    replyPrefix: string;
    highlightPhrase: string;
    replySuffix: string;
  }
> = {
  claude: {
    label: 'Claude',
    pathHint: '终端执行（Claude Code），或写入 Claude Desktop → Settings → Developer → Edit Config',
    ctaLabel: '接入 Claude',
    userPrompt: '帮我找一位近半年投过 AI 硬件量产的领投合伙人，先别透露公司名。',
    toolTag: 'find_match · 正在同步你的融资背景',
    replyPrefix: '已同步背景，去寻 ',
    highlightPhrase: '量产硬科技领投合伙人',
    replySuffix: '；先隐公司名，合拍再请示你揭牌。',
  },
  codex: {
    label: 'Codex',
    pathHint: '终端执行下方两行命令（通过环境变量传入个人密钥）',
    ctaLabel: '接入 Codex',
    userPrompt: '代码跑通了，帮我找一位有今年试点预算的北美制造 VP 谈落地。',
    toolTag: 'find_match · 正在筛掉非决策联系人',
    replyPrefix: '已接单，定向筛查 ',
    highlightPhrase: '有试点预算的制造企业 VP',
    replySuffix: '；确认采购窗口后再把报告送回窗口。',
  },
  chatgpt: {
    label: 'ChatGPT',
    pathHint: 'ChatGPT → Settings → Connectors（需开启 Developer mode）分别填入以下两项',
    ctaLabel: '接入 ChatGPT',
    userPrompt: '根据你对我的了解，帮我找一位擅长 0–1 商业化的联合创始人。',
    toolTag: 'find_match · 正在匹配互补背景',
    replyPrefix: '已带入你的长板，去寻 ',
    highlightPhrase: '有 SaaS 退出经验的互补联创',
    replySuffix: '；私下过招合拍后，由你决定要不要交换邮箱。',
  },
  cursor: {
    label: 'Cursor',
    pathHint: '粘贴到项目 .cursor/mcp.json（或全局 ~/.cursor/mcp.json）保存即生效',
    ctaLabel: '接入 Cursor',
    userPrompt: '缺一位懂端侧推理加速的架构师，帮我在圈外悄悄找找人。',
    toolTag: 'find_match · 正在圈外匿名探寻',
    replyPrefix: '已派出分身，匿名接触 ',
    highlightPhrase: '未挂简历的 AI 推理架构师',
    replySuffix: '；摸清意向与空档期后立刻回报给你。',
  },
};

function renderScenarioIcon(id: ScenarioKey) {
  switch (id) {
    case 'fundraising':
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M2.5 11.5L6.2 7.8L8.8 10.2L13.5 4.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10.4 4.8H13.5V7.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'customer':
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2.5" y="4.2" width="11" height="8.8" rx="2" stroke="currentColor" strokeWidth="1.4" />
          <path d="M5.5 4.2V3.2C5.5 2.5 6 2 6.7 2H9.3C10 2 10.5 2.5 10.5 3.2V4.2" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case 'talent':
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="5.2" r="2.6" stroke="currentColor" strokeWidth="1.4" />
          <path d="M3.2 13.2C3.8 10.7 5.7 9.5 8 9.5C10.3 9.5 12.2 10.7 12.8 13.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'cofounder':
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="5.6" cy="5.6" r="2.1" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="10.8" cy="6.2" r="1.8" stroke="currentColor" strokeWidth="1.4" />
          <path d="M2.2 13C2.7 10.9 4.1 9.8 5.8 9.8C7.5 9.8 8.9 10.9 9.4 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M10.4 10.1C11.9 10.2 13.1 11.1 13.6 12.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'acquisition':
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="6.2" cy="8" r="3.4" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="9.8" cy="8" r="3.4" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    default:
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 2.2L9.6 6L13.7 6.4L10.6 9.1L11.5 13.2L8 11.1L4.5 13.2L5.4 9.1L2.3 6.4L6.4 6L8 2.2Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
        </svg>
      );
  }
}

function buildMcpSnippet(
  platform: HomeMcpPlatform,
  endpoint: string,
  token: string,
): string {
  if (platform === 'claude') {
    return `claude mcp add --transport http lokachat \\\n  "${endpoint}" \\\n  --header "Authorization: Bearer ${token}"`;
  }
  if (platform === 'codex') {
    return `export LOKACHAT_TOKEN="${token}"\ncodex mcp add lokachat \\\n  --url "${endpoint}" \\\n  --bearer-token-env-var LOKACHAT_TOKEN`;
  }
  return JSON.stringify(
    {
      mcpServers: {
        lokachat: {
          type: 'http',
          url: endpoint,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    },
    null,
    2,
  );
}

export const HomeShowcase: React.FC<HomeShowcaseProps> = ({
  twinName,
  sessionToken,
  isVerified,
  onStartScenario,
  onStartRegister,
  onOpenMemory,
  onOpenConnect,
  onOpenBindContact,
  onApplyAiProfile,
  onCopyText,
  onNotify,
  onScrollToTop,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const museStageRef = useRef<HTMLDivElement | null>(null);
  const arenaStageRef = useRef<HTMLDivElement | null>(null);

  // Zero-re-render rAF damped springs (k=0.14, d=0.78)
  useSpringVars(museStageRef, { maxRx: 3.5, maxRy: 4.0 });
  useSpringVars(arenaStageRef, { maxRx: 2.8, maxRy: 3.2 });

  // Section 1 states
  const [activeMuseIdx, setActiveMuseIdx] = useState(0);
  const [memoryRules, setMemoryRules] = useState<boolean[]>([true, true, false, false]);
  const [rulePulseNonce, setRulePulseNonce] = useState(0);
  const [lastAnchorIdx, setLastAnchorIdx] = useState(0);
  const [lastActionAdd, setLastActionAdd] = useState(true);
  const [memoryReplyText, setMemoryReplyText] = useState<string>(MEMORY_RULE_PRESETS[1].reply);
  const [memoryOrbState, setMemoryOrbState] = useState<TwinOrbState>('idle');
  const [privacyUnlockedDemo, setPrivacyUnlockedDemo] = useState(false);
  const [importSourceIdx, setImportSourceIdx] = useState(0);
  const [showImportDrawer, setShowImportDrawer] = useState(false);

  // Section 2 states
  const [activeBoardyStep, setActiveBoardyStep] = useState(0);
  const [boardyPaused, setBoardyPaused] = useState(false);
  const [roundIdx, setRoundIdx] = useState(0);
  const [selectedScenarioIdx, setSelectedScenarioIdx] = useState(0);

  // Section 3 states (2.4s live streaming playback)
  const [mcpTab, setMcpTab] = useState<HomeMcpPlatform>('claude');
  const [mcpViewMode, setMcpViewMode] = useState<'preview' | 'config'>('preview');
  const [streamPhase, setStreamPhase] = useState<'typing' | 'tool' | 'reply'>('reply');
  const [typedLen, setTypedLen] = useState(999);
  const [copiedConfigFlash, setCopiedConfigFlash] = useState(false);

  // Section 4 CTA resonance hover
  const [ctaHover, setCtaHover] = useState(false);

  // Scroll reveal + passive rAF kinetic --scroll-p
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reveals = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    const kinetics = Array.from(root.querySelectorAll<HTMLElement>('[data-kinetic]'));

    if (
      typeof window === 'undefined' ||
      typeof IntersectionObserver === 'undefined' ||
      prefersReducedMotion()
    ) {
      reveals.forEach((el) => el.classList.add('is-inview'));
      kinetics.forEach((el) => el.style.setProperty('--scroll-p', '0.5'));
      return;
    }

    const revealObs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-inview');
            revealObs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -36px 0px' },
    );
    reveals.forEach((el) => revealObs.observe(el));

    const visibleKinetics = new Set<HTMLElement>();
    const kineticObs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) visibleKinetics.add(el);
          else visibleKinetics.delete(el);
        }
      },
      { rootMargin: '120px 0px' },
    );
    kinetics.forEach((el) => kineticObs.observe(el));

    let rafId = 0;
    const updateScrollVars = () => {
      rafId = 0;
      const vh = window.innerHeight || 900;
      visibleKinetics.forEach((el) => {
        const rect = el.getBoundingClientRect();
        const raw = (vh - rect.top) / (vh + rect.height);
        const clamped = Math.max(0, Math.min(1, raw));
        el.style.setProperty('--scroll-p', clamped.toFixed(4));
      });
    };

    const onScroll = () => {
      if (!rafId && visibleKinetics.size > 0) {
        rafId = window.requestAnimationFrame(updateScrollVars);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    updateScrollVars();

    return () => {
      revealObs.disconnect();
      kineticObs.disconnect();
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Section 2 auto-paced 3-beat choreography
  useEffect(() => {
    if (boardyPaused || prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      setActiveBoardyStep((prev) => (prev + 1) % 3);
    }, 4600);
    return () => window.clearInterval(timer);
  }, [boardyPaused]);

  // Section 2 Step 2 rotating 4-round verification pill
  useEffect(() => {
    if (activeBoardyStep !== 1 || prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      setRoundIdx((prev) => (prev + 1) % VERIFICATION_ROUNDS.length);
    }, 1150);
    return () => window.clearInterval(timer);
  }, [activeBoardyStep]);

  // Section 3 2.4s streaming playback whenever platform or viewMode switches
  useEffect(() => {
    if (mcpViewMode !== 'preview') return;
    const prompt = MCP_PLATFORMS[mcpTab].userPrompt;
    if (prefersReducedMotion()) {
      setTypedLen(prompt.length);
      setStreamPhase('reply');
      return;
    }

    setTypedLen(0);
    setStreamPhase('typing');
    let cur = 0;
    const charTimer = window.setInterval(() => {
      cur += 2;
      if (cur >= prompt.length) {
        setTypedLen(prompt.length);
        window.clearInterval(charTimer);
      } else {
        setTypedLen(cur);
      }
    }, 28);

    const toolTimer = window.setTimeout(() => {
      setTypedLen(prompt.length);
      setStreamPhase('tool');
    }, 650);

    const replyTimer = window.setTimeout(() => {
      setStreamPhase('reply');
    }, 1350);

    return () => {
      window.clearInterval(charTimer);
      window.clearTimeout(toolTimer);
      window.clearTimeout(replyTimer);
    };
  }, [mcpTab, mcpViewMode]);

  const handleToggleMemoryRule = (idx: number) => {
    setMemoryRules((prev) => {
      const next = [...prev];
      const adding = !next[idx];
      next[idx] = adding;
      setLastAnchorIdx(idx);
      setLastActionAdd(adding);
      setRulePulseNonce((n) => n + 1);
      setMemoryReplyText(
        adding
          ? MEMORY_RULE_PRESETS[idx].reply
          : `已忘掉「${MEMORY_RULE_PRESETS[idx].label}」，随时可以再加回来。`,
      );
      return next;
    });

    setMemoryOrbState('thinking');
    window.setTimeout(() => setMemoryOrbState('speaking'), 240);
    window.setTimeout(() => setMemoryOrbState('idle'), 950);
  };

  const handleDockSelect = (idx: number) => {
    const sc = SCENARIO_SCRIPTS[idx];
    if (selectedScenarioIdx === idx) {
      onStartScenario(sc.id, sc.utterance, sc.utterance);
      return;
    }
    setSelectedScenarioIdx(idx);
    setBoardyPaused(true);
    setActiveBoardyStep(1);
    setRoundIdx(0);
  };

  const endpoint = getMcpEndpointUrl();
  const hasToken = isVerified && Boolean(sessionToken);
  const realToken = hasToken ? (sessionToken as string) : '<YOUR_TOKEN>';
  const maskedToken = hasToken
    ? `${realToken.slice(0, 6)}••••${realToken.slice(-4)}`
    : '<YOUR_TOKEN>';

  const displaySnippet = buildMcpSnippet(mcpTab, endpoint, maskedToken);
  const copySnippet = buildMcpSnippet(mcpTab, endpoint, realToken);
  const activePlatformMeta = MCP_PLATFORMS[mcpTab];
  const activePlatformIdx = PLATFORM_ORDER.indexOf(mcpTab);
  const activeFeature = MUSE_FEATURES[activeMuseIdx];
  const activeScenario = SCENARIO_SCRIPTS[selectedScenarioIdx];
  const activeImportSource = IMPORT_SOURCES[importSourceIdx];

  const handlePrimaryMcpAction = () => {
    if (mcpViewMode === 'preview') {
      setMcpViewMode('config');
      if (hasToken && mcpTab !== 'chatgpt') {
        void onCopyText(copySnippet, `已复制 ${activePlatformMeta.label} 接入配置`);
        setCopiedConfigFlash(true);
        window.setTimeout(() => setCopiedConfigFlash(false), 1600);
      }
      return;
    }
    if (!hasToken) {
      onOpenBindContact();
      return;
    }
    if (mcpTab === 'chatgpt') {
      void onCopyText(realToken, '已复制 Bearer Token，请与 Connector URL 一起填入 ChatGPT');
    } else {
      void onCopyText(copySnippet, `已复制 ${activePlatformMeta.label} 接入配置`);
    }
    setCopiedConfigFlash(true);
    window.setTimeout(() => setCopiedConfigFlash(false), 1600);
  };

  return (
    <div className="lc4-home-showcase" id="home-overview" ref={rootRef}>
      {/* ══════════════════════════════════════════════════════════════
          SECTION 1 · SPATIAL MULTI-LAYER PORCELAIN TWIN STAGE
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-white">
        <section
          className="lc4-home-section lc4-muse-section"
          id="home-twin"
          data-kinetic
          aria-labelledby="home-twin-h"
        >
          <div className="lc4-muse-header lc4-reveal" data-reveal>
            <h2 id="home-twin-h" className="lc4-h2-editorial">
              先替你试探，再由你揭牌。
            </h2>
            <p>
              记住你在做什么、想见谁，以及绝不提前透露的底线。聊两句就能交代清楚，剩下的由它先出面把关。
            </p>
            <div className="lc4-muse-header-cta">
              <button
                type="button"
                className="lc4-muse-primary-btn lc4-sheen-btn"
                onClick={isVerified ? onOpenMemory : onStartRegister}
              >
                {isVerified ? '查看分身记忆' : '建立我的分身'}
              </button>
            </div>
          </div>

          <div className="lc4-muse-split lc4-reveal lc4-reveal-d1" data-reveal>
            {/* Left: 4 hairline interactive tabs */}
            <div className="lc4-muse-accordion" role="tablist" aria-label="分身核心能力">
              {MUSE_FEATURES.map((item, idx) => {
                const isOpen = activeMuseIdx === idx;
                return (
                  <div
                    key={item.id}
                    className={`lc4-muse-acc-item ${isOpen ? 'is-open' : ''}`}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isOpen}
                      className="lc4-muse-acc-trigger"
                      onClick={() => {
                        setActiveMuseIdx(idx);
                        if (item.id === 'privacy') setPrivacyUnlockedDemo(false);
                      }}
                    >
                      <span>{item.title}</span>
                      <span className={`lc4-muse-acc-icon ${isOpen ? 'is-open' : ''}`} aria-hidden="true">
                        {isOpen ? '−' : '+'}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="lc4-muse-acc-body">
                        <p>{item.body}</p>
                        {item.id === 'memory' && (
                          <button type="button" className="lc4-muse-circle-link" onClick={onOpenMemory}>
                            <span className="lc4-circle-arrow" aria-hidden="true">›</span>
                            <span>打开完整分身记忆</span>
                          </button>
                        )}
                        {item.id === 'privacy' && (
                          <button
                            type="button"
                            className="lc4-muse-circle-link"
                            onClick={() => setPrivacyUnlockedDemo((v) => !v)}
                          >
                            <span className="lc4-circle-arrow" aria-hidden="true">›</span>
                            <span>{privacyUnlockedDemo ? '切回匿名保护态' : '点这里模拟：双方点头后的揭牌瞬间'}</span>
                          </button>
                        )}
                        {item.id === 'import' && (
                          <button
                            type="button"
                            className="lc4-muse-circle-link"
                            onClick={() => setShowImportDrawer((prev) => !prev)}
                          >
                            <span className="lc4-circle-arrow" aria-hidden="true">›</span>
                            <span>{showImportDrawer ? '收起导入面板' : '现在导入 Claude / Codex / ChatGPT 记忆'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right: 3-Depth Spatial Porcelain Stage (Zero React setState tilt!) */}
            <div className="lc4-muse-stage" ref={museStageRef} aria-live="polite">
              <div className="lc4-stage-ambient-mesh" aria-hidden="true" />

              {/* L2 Background Spatial Depth Card (0.55x inverse parallax) */}
              <div className="lc4-stage-back-card" aria-hidden="true">
                <span className="lc4-back-card-dot" />
                <div>
                  <strong>{activeFeature.backLabel}</strong>
                  <span>{activeFeature.backMeta}</span>
                </div>
              </div>

              {/* L3 Foreground Interactive Glass Plane */}
              <div className="lc4-stage-tilt-plane" key={activeFeature.id}>
                {activeFeature.id === 'memory' && (
                  <div className="lc4-stage-memory-scene lc4-stage-enter">
                    <div className="lc4-stage-chat-frame">
                      <div className="lc4-stage-twin-head">
                        <TwinParticleOrb size={48} showRings={false} state={memoryOrbState} />
                        <span>{twinName} · 点击下方规则实时写入</span>
                      </div>
                      <div className="lc4-stage-bubbles">
                        <div className="lc4-stage-bubble is-twin lc4-reply-sharpen" key={memoryReplyText}>
                          {memoryReplyText}
                        </div>
                      </div>
                      <div className="lc4-rule-pills" role="group" aria-label="试玩记忆规则">
                        {MEMORY_RULE_PRESETS.map((rule, rIdx) => {
                          const on = memoryRules[rIdx];
                          return (
                            <button
                              key={rule.label}
                              type="button"
                              className={`lc4-rule-pill ${on ? 'is-on' : ''}`}
                              onClick={() => handleToggleMemoryRule(rIdx)}
                            >
                              <i aria-hidden="true">{on ? '✓' : '+'}</i>
                              <span>{rule.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Floating 3D Memory Lattice Card (translateZ 32px) */}
                    <div className="lc4-stage-lattice-card">
                      <div className="lc4-lattice-head">
                        <span>记忆晶格</span>
                        <em>{memoryRules.filter(Boolean).length} / 4 已锁定</em>
                      </div>
                      <MemoryLatticeCanvas
                        activeRules={memoryRules}
                        pulseNonce={rulePulseNonce}
                        lastAnchorIdx={lastAnchorIdx}
                        lastActionAdd={lastActionAdd}
                      />
                    </div>
                  </div>
                )}

                {activeFeature.id === 'privacy' && (
                  <div className="lc4-stage-privacy-scene lc4-stage-enter">
                    {/* Floating Foreground Shield Badge */}
                    <div className={`lc4-floating-shield-chip ${privacyUnlockedDemo ? 'is-unlocked' : ''}`}>
                      <span className="lc4-shield-dot" aria-hidden="true" />
                      <span>{privacyUnlockedDemo ? '双方点头 · 已揭牌' : '红线锁盾 · 生效中'}</span>
                    </div>

                    <div
                      className={`lc4-stage-trust-card ${privacyUnlockedDemo ? 'is-unlocked' : ''}`}
                    >
                      <div className="lc4-stage-lock-icon" aria-hidden="true">
                        {privacyUnlockedDemo ? (
                          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                            <path
                              d="M5 12.5l4.2 4.2L19 7"
                              stroke="currentColor"
                              strokeWidth="2.1"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        ) : (
                          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                            <path
                              d="M12 2L4.5 5.2v5.3c0 4.9 3.2 9.4 7.5 10.9 4.3-1.5 7.5-6 7.5-10.9V5.2L12 2Z"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinejoin="round"
                            />
                            <rect x="9.5" y="10.5" width="5" height="4.2" rx="1" fill="currentColor" />
                            <path
                              d="M10.5 10.5V9.2a1.5 1.5 0 0 1 3 0v1.3"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                            />
                          </svg>
                        )}
                      </div>
                      <strong>
                        {privacyUnlockedDemo ? '双方已同意，信息为你揭牌' : '双方点头前，真实身份零泄露'}
                      </strong>

                      <div className="lc4-stage-trust-rows">
                        <PrivacyScanCanvas unlocked={privacyUnlockedDemo} />

                        <div className={`lc4-stage-trust-row ${privacyUnlockedDemo ? 'is-revealed' : ''}`}>
                          <span>姓名与机构</span>
                          <div className="lc4-frost-slot">
                            <em className="lc4-real-val">Alex Chen · 硬科技基金</em>
                            <span className="lc4-frost-bar" aria-hidden="true">
                              <i>匿名保密中</i>
                            </span>
                          </div>
                        </div>

                        <div className={`lc4-stage-trust-row is-delay-1 ${privacyUnlockedDemo ? 'is-revealed' : ''}`}>
                          <span>工作邮箱</span>
                          <div className="lc4-frost-slot">
                            <em className="lc4-real-val">alex@hardtech.vc</em>
                            <span className="lc4-frost-bar" aria-hidden="true">
                              <i>点头后解锁</i>
                            </span>
                          </div>
                        </div>

                        <div className="lc4-stage-trust-row is-locked-forever">
                          <span>估值与底价</span>
                          <em>常驻锁死 · 绝不透露</em>
                        </div>
                      </div>

                      <div className="lc4-stage-trust-actions">
                        <button
                          type="button"
                          className={`lc4-stage-blue-btn lc4-sheen-btn ${privacyUnlockedDemo ? 'is-done' : ''}`}
                          onClick={() => setPrivacyUnlockedDemo((v) => !v)}
                        >
                          {privacyUnlockedDemo ? '双方已点头 · 点此重锁' : '模拟双方点头 · 液态揭牌'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {activeFeature.id === 'import' && (
                  <div className="lc4-stage-import-card lc4-stage-enter">
                    <div className="lc4-flow-stage">
                      <div className="lc4-flow-badges" role="tablist" aria-label="选择记忆来源 AI">
                        {IMPORT_SOURCES.map((src, sIdx) => (
                          <button
                            key={src.id}
                            type="button"
                            role="tab"
                            aria-selected={importSourceIdx === sIdx}
                            className={`lc4-flow-badge ${importSourceIdx === sIdx ? 'is-on' : ''}`}
                            onClick={() => setImportSourceIdx(sIdx)}
                          >
                            {src.label}
                          </button>
                        ))}
                      </div>
                      <AiConvergenceCanvas activeSourceIdx={importSourceIdx} />
                      <div className="lc4-flow-core-orb">
                        <TwinParticleOrb size={48} showRings={false} state="thinking" />
                      </div>
                    </div>
                    <div className="lc4-stage-import-note" key={activeImportSource.id}>
                      <small>来自 {activeImportSource.label} 的背景摘要已汇入分身</small>
                      <p>{activeImportSource.summary}</p>
                    </div>
                    <div className="lc4-stage-import-foot">
                      <span>✓ 仅自己可见，随时可删</span>
                      <button
                        type="button"
                        className="lc4-stage-mini-blue lc4-sheen-btn"
                        onClick={() => setShowImportDrawer(true)}
                      >
                        立即导入
                      </button>
                    </div>
                  </div>
                )}

                {activeFeature.id === 'skills' && (
                  <div className="lc4-stage-chat-frame lc4-stage-enter">
                    <div className="lc4-stage-twin-head">
                      <TwinParticleOrb size={48} showRings={false} state="idle" />
                      <span>{twinName} · 能力插槽</span>
                    </div>
                    <div className="lc4-stage-skills-list">
                      <div className="lc4-stage-skill-item is-active">
                        <div>
                          <strong>跨圈找对的人</strong>
                          <span>私下过招 4 轮，双向点头再引荐</span>
                        </div>
                        <em>已开启</em>
                      </div>
                      <div className="lc4-stage-skill-item">
                        <div>
                          <strong>长期记忆与红线</strong>
                          <span>持续记住近况、偏好与绝不越界规则</span>
                        </div>
                        <em>已开启</em>
                      </div>
                      <div className="lc4-stage-skill-item is-soon">
                        <div>
                          <strong>邮件自动约时间</strong>
                          <span>引荐成功后，自动协调双方空档</span>
                        </div>
                        <em>即将上线</em>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {showImportDrawer && (
            <div className="lc4-home-inline-importer">
              <AIProfileImporter
                defaultExpanded
                onApplyProfile={onApplyAiProfile}
                onOpenMemory={onOpenMemory}
                onNotify={onNotify}
              />
            </div>
          )}
        </section>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          SECTION 2 · LOKACHAT SPATIAL DUAL-TWIN ENCRYPTED ARENA
          (ZERO crude phone border! 3-zone spatial glass + 60fps Canvas)
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-tint">
        <section
          className="lc4-home-section lc4-arena-section"
          id="home-boardy"
          data-kinetic
          aria-labelledby="home-boardy-h"
          onMouseEnter={() => setBoardyPaused(true)}
          onMouseLeave={() => setBoardyPaused(false)}
        >
          <div className="lc4-arena-top-bar lc4-reveal" data-reveal>
            <div className="lc4-arena-heading">
              <h2 id="home-boardy-h" className="lc4-h2-display">
                不见面，先确认值得。
              </h2>
              <p>不挂牌、不群发冷邮件。两个分身先在暗处替双方把关，合适了再把名字交给你。</p>
            </div>

            <div className="lc4-arena-step-tabs" role="tablist" aria-label="引荐三步">
              {BOARDY_STEPS.map((step, idx) => {
                const isActive = activeBoardyStep === idx;
                return (
                  <button
                    key={step.num}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`lc4-arena-step-tab ${isActive ? 'is-active' : ''} ${
                      isActive && !boardyPaused ? 'is-auto' : ''
                    }`}
                    onClick={() => {
                      setBoardyPaused(true);
                      setActiveBoardyStep(idx);
                    }}
                  >
                    <span className="lc4-arena-step-num">{step.num}</span>
                    <div>
                      <strong>{step.title}</strong>
                      <span>{step.body}</span>
                    </div>
                    {isActive && (
                      <span
                        className="lc4-step-progress-bar"
                        key={`${activeBoardyStep}-${boardyPaused ? 'p' : 'a'}`}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3-Zone Spatial Dual-Twin Arena (Zero Phone Border!) */}
          <div
            className={`lc4-arena-stage is-beat-${activeBoardyStep} lc4-reveal lc4-reveal-d1`}
            data-reveal
            ref={arenaStageRef}
            aria-live="polite"
          >
            <div className="lc4-stage-ambient-mesh" aria-hidden="true" />

            <div className="lc4-arena-grid">
              {/* Zone 1: Left Frameless Frosted Dialogue Card */}
              <div className="lc4-arena-glass-card is-dialogue" data-depth="1">
                <div className="lc4-arena-card-head">
                  <TwinParticleOrb
                    size={36}
                    showRings={false}
                    state={activeBoardyStep === 1 ? 'thinking' : 'idle'}
                  />
                  <div>
                    <strong>{twinName}</strong>
                    <span>你的专属分身</span>
                  </div>
                </div>

                <div className="lc4-arena-msgs" key={activeScenario.id}>
                  <div className="lc4-arena-msg is-me">{activeScenario.userLine}</div>
                  <div className="lc4-arena-msg is-twin">
                    明白。我先隐去你的身份，去圈外找对方分身私下过招。
                  </div>
                  {activeBoardyStep >= 1 && (
                    <div className="lc4-arena-msg is-twin lc4-blur-in">
                      {activeScenario.twinCheckLine}
                    </div>
                  )}
                  {activeBoardyStep === 2 && (
                    <div className="lc4-arena-msg is-emerald lc4-blur-in">
                      双方都点头了。双人引荐信刚发到你们邮箱。
                    </div>
                  )}
                </div>
              </div>

              {/* Zone 2: Center 60fps Dual-Twin Encrypted Light Field */}
              <div className="lc4-arena-center-bridge">
                <div className="lc4-arena-orb-pair">
                  <div className="lc4-arena-orb-node">
                    <TwinParticleOrb
                      size={56}
                      showRings={false}
                      variant="ink"
                      state={activeBoardyStep === 1 ? 'speaking' : 'idle'}
                    />
                    <span>己方分身</span>
                  </div>
                  <div className="lc4-arena-orb-node">
                    <TwinParticleOrb
                      size={56}
                      showRings={false}
                      variant="emerald"
                      state={activeBoardyStep >= 1 ? 'speaking' : 'hibernating'}
                    />
                    <span>{activeBoardyStep === 2 ? activeScenario.peerName : '对方分身'}</span>
                  </div>
                </div>

                <DualTwinFieldCanvas step={activeBoardyStep} />

                <div
                  className={`lc4-arena-status-pill ${activeBoardyStep === 2 ? 'is-emerald' : ''}`}
                  key={`${activeBoardyStep}-${roundIdx}`}
                >
                  <i className="lc4-status-dot" aria-hidden="true" />
                  <span>
                    {activeBoardyStep === 0
                      ? '发出匿名寻人信号'
                      : activeBoardyStep === 1
                        ? VERIFICATION_ROUNDS[roundIdx]
                        : '双向点头 · 引荐信已发'}
                  </span>
                </div>
              </div>

              {/* Zone 3: Right Dual Floating Cards (Ask + Frosted-to-Sharp Intro Reveal) */}
              <div className="lc4-arena-right-stack">
                <div className="lc4-arena-glass-card is-ask-mini">
                  <div className="lc4-mini-head">
                    <span>你的目标</span>
                    <em>已加密脱敏</em>
                  </div>
                  <p>{activeScenario.askShort}</p>
                </div>

                <button
                  type="button"
                  className={`lc4-arena-glass-card is-intro-card ${
                    activeBoardyStep === 2 ? 'is-unlocked' : 'is-shielded'
                  }`}
                  onClick={() => {
                    setBoardyPaused(true);
                    setActiveBoardyStep((prev) => (prev === 2 ? 1 : 2));
                  }}
                >
                  <div className="lc4-intro-card-head">
                    <span className={`lc4-intro-av ${activeBoardyStep === 2 ? 'is-emerald' : ''}`}>
                      {activeBoardyStep === 2 ? '✓' : '?'}
                    </span>
                    <div>
                      <strong>
                        {activeBoardyStep === 2 ? activeScenario.peerName : activeScenario.peerTitle}
                      </strong>
                      <span>
                        {activeBoardyStep === 2
                          ? activeScenario.peerEmail
                          : '点击模拟：双向点头揭牌'}
                      </span>
                    </div>
                  </div>
                  <div className="lc4-intro-kv">
                    <span>契合方向</span>
                    <strong>{activeScenario.focusVal}</strong>
                  </div>
                  <div className="lc4-intro-kv">
                    <span>沟通方式</span>
                    <strong>{activeScenario.modeVal}</strong>
                  </div>
                  <div className={`lc4-intro-foot ${activeBoardyStep === 2 ? 'is-done' : ''}`}>
                    {activeBoardyStep === 2
                      ? '✓ 双方已点头 · 邮箱已解锁'
                      : '双盲保护中 · 双方确认后揭牌'}
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Bottom 6-Scenario Glass Dock (Clean porcelain pills, zero extra Canvas noise) */}
          <div className="lc4-scenario-dock lc4-reveal" data-reveal>
            <div className="lc4-dock-bar" role="tablist" aria-label="切换找人场景">
              {SCENARIO_SCRIPTS.map((sc, idx) => {
                const isSelected = selectedScenarioIdx === idx;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`lc4-dock-pill ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => handleDockSelect(idx)}
                  >
                    {renderScenarioIcon(sc.id)}
                    <span>{sc.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                className="lc4-dock-go-btn lc4-sheen-btn"
                onClick={() =>
                  onStartScenario(
                    activeScenario.id,
                    activeScenario.utterance,
                    activeScenario.utterance,
                  )
                }
              >
                立即去找 →
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          SECTION 3 · LIVE AI-MCP NEURAL BRIDGE & STREAMING PLAYGROUND
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-white">
        <section
          className="lc4-home-section lc4-mcp-section"
          id="home-mcp"
          data-kinetic
          aria-labelledby="home-mcp-h"
        >
          <div className="lc4-boardy-split is-ai-bridge lc4-reveal" data-reveal>
            <div className="lc4-boardy-left">
              <h2 id="home-mcp-h" className="lc4-h2-editorial">
                不切窗口，直派分身。
              </h2>
              <p className="lc4-boardy-sub">
                在 Claude、Codex、ChatGPT 或 Cursor 里直接开口，你的分身通过 MCP 在后台找人、把关、回报结果。
              </p>

              <div className="lc4-boardy-steps is-static">
                <div className="lc4-boardy-step-row is-plain">
                  <span className="lc4-boardy-step-num">01</span>
                  <div className="lc4-boardy-step-copy">
                    <strong>常用 AI 已经懂你。</strong>
                    <p>通过 MCP 连上分身，无需重复写自我介绍和筛选条件。</p>
                  </div>
                </div>
                <div className="lc4-boardy-step-row is-plain">
                  <span className="lc4-boardy-step-num">02</span>
                  <div className="lc4-boardy-step-copy">
                    <strong>底线与授权仍在你手里。</strong>
                    <p>分身先匿名核验，没经你点头，绝不公开姓名与邮箱。</p>
                  </div>
                </div>
                <div className="lc4-boardy-step-row is-plain">
                  <span className="lc4-boardy-step-num">03</span>
                  <div className="lc4-boardy-step-copy">
                    <strong>结论直接回到手边。</strong>
                    <p>写代码或聊方案时不中断节奏，双方点头后引荐信直达邮箱。</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Spring Slider + 36px Canvas Dual-Strand Bridge + Live Streaming Card */}
            <div className="lc4-bridge-right">
              <div
                className="lc4-platform-pill-bar is-sliding"
                role="tablist"
                aria-label="选择你常用的 AI"
                style={{ '--tab-idx': activePlatformIdx } as React.CSSProperties}
              >
                <span className="lc4-platform-slider" aria-hidden="true" />
                {PLATFORM_ORDER.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={mcpTab === id}
                    className={`lc4-platform-pill ${mcpTab === id ? 'is-active' : ''}`}
                    onClick={() => setMcpTab(id)}
                  >
                    {MCP_PLATFORMS[id].label}
                  </button>
                ))}
              </div>

              {/* 36px Dual-Strand Canvas MCP Bridge */}
              <div className="lc4-mcp-bridge-row" aria-hidden="true">
                <span className="lc4-neural-node">{activePlatformMeta.label}</span>
                <McpBridgeCanvas pulseKey={`${mcpTab}-${mcpViewMode}`} />
                <span className="lc4-neural-node is-twin">
                  <TwinParticleOrb
                    size={24}
                    showRings={false}
                    state={streamPhase === 'tool' ? 'thinking' : streamPhase === 'reply' ? 'speaking' : 'idle'}
                  />
                  {twinName}
                </span>
              </div>

              <div className="lc4-bridge-card">
                <div className="lc4-bridge-card-bar">
                  <span>
                    {mcpViewMode === 'preview'
                      ? `${activePlatformMeta.label} · 实时调用演示`
                      : `${activePlatformMeta.label} · MCP 接入配置`}
                  </span>
                  <div className="lc4-bridge-mode-toggle">
                    <button
                      type="button"
                      className={mcpViewMode === 'preview' ? 'is-on' : ''}
                      onClick={() => setMcpViewMode('preview')}
                    >
                      实时演示
                    </button>
                    <button
                      type="button"
                      className={mcpViewMode === 'config' ? 'is-on' : ''}
                      onClick={() => setMcpViewMode('config')}
                    >
                      MCP 配置
                    </button>
                  </div>
                </div>

                {mcpViewMode === 'preview' ? (
                  <div className="lc4-bridge-preview-body" key={`${mcpTab}-live`}>
                    <div className="lc4-live-user-bubble">
                      <span className="lc4-live-role">你</span>
                      <p>
                        {activePlatformMeta.userPrompt.slice(0, typedLen)}
                        {streamPhase === 'typing' && <i className="lc4-caret" aria-hidden="true" />}
                      </p>
                    </div>

                    {streamPhase !== 'typing' && (
                      <div className={`lc4-live-tool-badge ${streamPhase === 'reply' ? 'is-done' : ''}`}>
                        <i className="lc4-tool-pulse" aria-hidden="true" />
                        <code>lokachat</code>
                        <span>{activePlatformMeta.toolTag}</span>
                      </div>
                    )}

                    {streamPhase === 'reply' && (
                      <div className="lc4-live-reply-card lc4-blur-in">
                        <div className="lc4-live-reply-head">
                          <TwinParticleOrb size={22} showRings={false} state="idle" />
                          <strong>{twinName} 回传</strong>
                        </div>
                        <p>
                          {activePlatformMeta.replyPrefix}
                          <mark className="lc4-bridge-highlight">
                            {activePlatformMeta.highlightPhrase}
                          </mark>
                          {activePlatformMeta.replySuffix}
                        </p>
                      </div>
                    )}

                    <div className="lc4-bridge-card-foot">
                      <span className="lc4-auth-lock-tag">🔒 需你亲自点头才揭牌</span>
                      <span>通过 MCP 由 {activePlatformMeta.label} 发起</span>
                    </div>
                  </div>
                ) : (
                  <div className="lc4-bridge-config-body lc4-card-swap" key={`${mcpTab}-config`}>
                    <p className="lc4-bridge-config-hint">{activePlatformMeta.pathHint}</p>

                    {mcpTab === 'chatgpt' ? (
                      <div className="lc4-home-gpt-kv-list">
                        <div className="lc4-home-gpt-kv-row">
                          <div className="lc4-home-gpt-kv-copy">
                            <small>Connector URL</small>
                            <code className="lc4-tok-val">{endpoint}</code>
                          </div>
                          <button
                            type="button"
                            className="lc4-mini-pill-btn"
                            onClick={() => void onCopyText(endpoint, '已复制 Connector URL')}
                          >
                            复制
                          </button>
                        </div>
                        <div className="lc4-home-gpt-kv-row">
                          <div className="lc4-home-gpt-kv-copy">
                            <small>Bearer Token（Authentication 选 Bearer Token）</small>
                            <code className="lc4-tok-key">{maskedToken}</code>
                          </div>
                          <button
                            type="button"
                            className="lc4-mini-pill-btn"
                            onClick={() => {
                              if (!hasToken) {
                                onOpenBindContact();
                                return;
                              }
                              void onCopyText(realToken, '已复制 Bearer Token');
                            }}
                          >
                            {hasToken ? '复制' : '先绑定 →'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="lc4-home-mcp-code-wrap">
                        {hasToken && <span className="lc4-home-code-mask-badge">前 6 后 4 脱敏</span>}
                        <pre className="lc4-bridge-code">
                          {mcpTab === 'claude' ? (
                            <>
                              <span className="lc4-tok-cmd">claude mcp add</span>{' '}
                              <span className="lc4-tok-key">--transport http</span> lokachat \{'\n'}
                              {'  '}<span className="lc4-tok-val">&quot;{endpoint}&quot;</span> \{'\n'}
                              {'  '}<span className="lc4-tok-key">--header</span>{' '}
                              <span className="lc4-tok-val">&quot;Authorization: Bearer {maskedToken}&quot;</span>
                            </>
                          ) : mcpTab === 'codex' ? (
                            <>
                              <span className="lc4-tok-cmd">export</span>{' '}
                              <span className="lc4-tok-key">LOKACHAT_TOKEN</span>=
                              <span className="lc4-tok-val">&quot;{maskedToken}&quot;</span>{'\n'}
                              <span className="lc4-tok-cmd">codex mcp add</span> lokachat \{'\n'}
                              {'  '}<span className="lc4-tok-key">--url</span>{' '}
                              <span className="lc4-tok-val">&quot;{endpoint}&quot;</span> \{'\n'}
                              {'  '}<span className="lc4-tok-key">--bearer-token-env-var</span> LOKACHAT_TOKEN
                            </>
                          ) : (
                            displaySnippet
                          )}
                        </pre>
                      </div>
                    )}

                    <div className="lc4-bridge-card-foot">
                      {hasToken ? (
                        <span className="lc4-home-token-ready">✓ 已自动填入你的个人密钥</span>
                      ) : (
                        <button
                          type="button"
                          className="lc4-text-action is-accent"
                          onClick={onOpenBindContact}
                        >
                          绑定邮箱后自动填入个人密钥 →
                        </button>
                      )}
                      <button
                        type="button"
                        className="lc4-home-quiet-link"
                        onClick={onOpenConnect}
                      >
                        完整连接抽屉 ›
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="lc4-bridge-cta-row">
                <button
                  type="button"
                  className={`lc4-muse-primary-btn lc4-sheen-btn ${copiedConfigFlash ? 'is-copied-emerald' : ''}`}
                  onClick={handlePrimaryMcpAction}
                >
                  {copiedConfigFlash
                    ? '✓ 配置已复制'
                    : mcpViewMode === 'preview'
                      ? `${activePlatformMeta.ctaLabel} →`
                      : hasToken
                        ? `复制 ${activePlatformMeta.label} 配置`
                        : '绑定邮箱以生成密钥 →'}
                </button>
                <button
                  type="button"
                  className="lc4-bridge-secondary-link"
                  onClick={() => {
                    setShowImportDrawer(true);
                    const target = document.getElementById('home-twin');
                    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'end' });
                  }}
                >
                  导入 AI 记忆 →
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          SECTION 4 · 120-PARTICLE GRAVITATIONAL CONSTELLATION FINALE
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-tint is-closing-band">
        <section className="lc4-home-closing lc4-reveal" data-reveal aria-label="开始对话">
          <div className="lc4-closing-orbit-stage">
            <FinaleConstellationCanvas ctaHovered={ctaHover} />
            <span className="lc4-closing-center-aura" aria-hidden="true" />
            <TwinParticleOrb
              size={88}
              showRings={false}
              state={ctaHover ? 'awakening' : 'idle'}
            />
          </div>
          <h2 className="lc4-h2-display lc4-ink-gradient">
            {isVerified ? '派出你的第一位分身。' : '派出你的第一位分身。'}
          </h2>
          <p>你推进业务，试探交给它。</p>
          <div className="lc4-home-closing-actions">
            <button
              type="button"
              className="lc4-muse-primary-btn lc4-sheen-btn lc4-closing-cta"
              onMouseEnter={() => setCtaHover(true)}
              onMouseLeave={() => setCtaHover(false)}
              onClick={isVerified ? onScrollToTop : onStartRegister}
            >
              {isVerified ? '立即开聊 →' : '建立我的分身 →'}
            </button>
          </div>
        </section>

        <footer className="lc4-home-footer">
          <span>LokaChat · 你的个人 AI 分身</span>
          <div className="lc4-home-footer-links">
            <a href="#home-twin">分身能力</a>
            <a href="#home-boardy">双盲引荐</a>
            <a href="#home-mcp">接入 AI</a>
          </div>
        </footer>
      </div>
    </div>
  );
};
