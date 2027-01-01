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
    title: '聊两句，它就懂你',
    body: '像跟身边的助手说话一样，随口提一句「只见能直接做决定的人」或「先别提估值」。它会自然记下来，随时可以改，也可以忘掉。',
    backLabel: '分身记忆 · 随时可改',
    backMeta: '每次代聊都会遵守',
  },
  {
    id: 'privacy',
    title: '每一步，都由你点头',
    body: '在把你的真实姓名、公司或邮箱告诉别人之前，分身会先确认对方真的合适。任何重要动作，都会先问过你。',
    backLabel: '隐私保护 · 默认开启',
    backMeta: '未经同意绝不公开',
  },
  {
    id: 'import',
    title: '带上你在其他 AI 里的背景',
    body: '不用每次都重新写自我介绍。把你在 Claude、Codex 或 ChatGPT 里聊过的经历带过来，它十几秒就能了解你。',
    backLabel: '外部 AI 记忆同步',
    backMeta: '仅自己可见，随时可删',
  },
  {
    id: 'skills',
    title: '从找人开始，慢慢帮你做更多',
    body: '现在先替你找到值得认识的人；接下来约时间、发跟进，都会在同一个窗口里自然用上。',
    backLabel: '持续扩展的能力',
    backMeta: '都在同一个对话框里',
  },
];

const MEMORY_RULE_PRESETS = [
  { label: '只见决策人', reply: '记住了。以后只帮你留意能直接做决定的人。' },
  { label: '先别提估值', reply: '记住了。在你们本人聊之前，我不会提估值或底价。' },
  { label: '不要中介', reply: '明白。遇到中介或转手介绍，我会替你直接婉拒。' },
  { label: '先不公开姓名', reply: '放心。没经你同意之前，没人会知道你的名字和公司。' },
] as const;

const IMPORT_SOURCES = [
  {
    id: 'claude',
    label: 'Claude',
    summary: '「正在做 AI 硬件产品，刚完成小批量试产。近期想认识投过硬件量产的领投合伙人，希望能本人直接聊。」',
  },
  {
    id: 'codex',
    label: 'Codex',
    summary: '「负责底层模型推理引擎和工程落地，近期想认识有试点预算的制造企业负责人，聊聊真实产线合作。」',
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    summary: '「擅长产品与技术从 0 到 1 落地，正在找有 SaaS 商业化经验、愿意全职共创的联合创始人。」',
  },
] as const;

const BOARDY_STEPS: ReadonlyArray<{
  num: string;
  title: string;
  body: string;
}> = [
  {
    num: '01',
    title: '告诉我你在做什么',
    body: '不用知道对方的名字，像给一位人脉很广的朋友发消息一样，说说你手头的事和想认识的人。',
  },
  {
    num: '02',
    title: '我先帮你确认合不合适',
    body: '你的分身会先和对方分身私下聊几句，确认双方都合适。在这之前，没人知道你是谁。',
  },
  {
    num: '03',
    title: '你们都同意，我来介绍',
    body: '两边都说可以见，一封体面的双人引荐信会直接发到你们邮箱。',
  },
];

const VERIFICATION_ROUNDS = [
  '确认对方近期关注方向',
  '确认是否本人直接沟通',
  '确认符合你的沟通要求',
  '双方都很契合，准备问你意见',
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
    label: '投资人',
    askShort: '投过硬件量产的领投合伙人，本人直接聊。',
    utterance: '我在做 AI 硬件，想认识近半年真的投过量产项目的领投合伙人',
    userLine: '我在做 AI 硬件，想认识最近投过量产项目的投资合伙人。',
    twinCheckLine: '找到一位很契合的合伙人，最近就在看硬件量产，本人直接聊。',
    peerTitle: '北美硬科技基金合伙人',
    peerName: 'Alex Chen',
    peerEmail: 'alex@hardtech.vc',
    focusVal: 'AI 硬件量产',
    modeVal: '合伙人本人直聊',
  },
  {
    id: 'customer',
    label: '企业客户',
    askShort: '今年有试点预算的北美制造企业供应链负责人。',
    utterance: '想认识有试点预算的北美制造企业供应链负责人',
    userLine: '想认识今年有试点预算的制造企业供应链负责人。',
    twinCheckLine: '找到一位北美制造集团 VP，这个季度就在评估产线智能化方案。',
    peerTitle: '北美制造集团供应链 VP',
    peerName: 'David Miller',
    peerEmail: 'd.miller@apexmfg.com',
    focusVal: '产线智能升级',
    modeVal: '负责人直接评估',
  },
  {
    id: 'talent',
    label: '核心人才',
    askShort: '没挂简历、带过模型推理落地的一线 CTO。',
    utterance: '想找一位没挂简历、带过模型推理落地的一线 CTO',
    userLine: '想认识一位带过底层推理落地、目前没在找工作的 CTO。',
    twinCheckLine: '对方目前在职，但对早期 AI 硬件很感兴趣，愿意先匿名聊聊。',
    peerTitle: '前大厂推理架构负责人',
    peerName: 'Linus Zhou',
    peerEmail: 'linus@kernelcraft.io',
    focusVal: '端侧模型推理',
    modeVal: '先匿名私下聊',
  },
  {
    id: 'cofounder',
    label: '联合创始人',
    askShort: '有 SaaS 商业化经验、愿意一起从 0 到 1 的搭档。',
    utterance: '想认识有 SaaS 商业化经验、愿意一起从 0 到 1 的联合创始人',
    userLine: '想找一位擅长 0 到 1 商业化的联合创始人搭档。',
    twinCheckLine: '找到一位刚完成上家并购退出的连续创业者，也在看 AI 硬件方向。',
    peerTitle: '连续创业者 · 商业化负责人',
    peerName: 'Rachel Lin',
    peerEmail: 'rachel@northstar.co',
    focusVal: '欧美市场增长',
    modeVal: '全职联合共创',
  },
  {
    id: 'acquisition',
    label: '并购买方',
    askShort: '自有资金池，持续关注工业软件标的。',
    utterance: '想认识关注工业软件标的、自有资金池的战略并购买方',
    userLine: '想认识关注工业软件标的、有自有资金池的战略并购买方。',
    twinCheckLine: '对方战投部今年重点看垂直工业软件团队，负责人愿意直接聊。',
    peerTitle: '工业集团战略并购总监',
    peerName: 'Marcus Weber',
    peerEmail: 'm.weber@kronos-ind.de',
    focusVal: '工业垂直软件',
    modeVal: '战略方直接沟通',
  },
  {
    id: 'expert',
    label: '行业前辈',
    askShort: '带过百万台消费硬件量产交付的一线负责人。',
    utterance: '想请教带过百万台消费硬件量产交付的一线负责人',
    userLine: '想请教一位带过百万台消费硬件量产交付的前辈。',
    twinCheckLine: '找到一位刚完成百万台出海交付的硬件 VP，愿意抽半小时聊聊。',
    peerTitle: '消费硬件量产交付 VP',
    peerName: 'Kevin Wu',
    peerEmail: 'kevin@forgehardware.com',
    focusVal: '百万台量产交付',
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
    pathHint: '在终端执行（Claude Code），或写入 Claude Desktop → Settings → Developer → Edit Config',
    ctaLabel: '在 Claude 中接入',
    userPrompt: '帮我找一位最近投过 AI 硬件量产的投资合伙人，先别提我公司名。',
    toolTag: '正在同步背景并帮你找人',
    replyPrefix: '收到，我已经知道你在做的方向了。这就去帮你找 ',
    highlightPhrase: '投过硬件量产的领投合伙人',
    replySuffix: '，先不透露你的公司，合适了马上问你。',
  },
  codex: {
    label: 'Codex',
    pathHint: '在终端执行下方两行命令（通过环境变量传入你的个人密钥）',
    ctaLabel: '在 Codex 中接入',
    userPrompt: '方案跑通了，帮我找一位今年有试点预算的北美制造 VP 聊聊。',
    toolTag: '正在筛选有预算的决策人',
    replyPrefix: '好的，不打断你写代码。我去帮你找 ',
    highlightPhrase: '有试点预算的制造企业 VP',
    replySuffix: '，确认对方今年有采购计划后再告诉你。',
  },
  chatgpt: {
    label: 'ChatGPT',
    pathHint: '打开 ChatGPT → Settings → Connectors（需开启 Developer mode）分别填入以下两项',
    ctaLabel: '在 ChatGPT 中接入',
    userPrompt: '你了解我现在的方向，帮我找一位擅长商业化的联合创始人吧。',
    toolTag: '正在带入你的背景寻找合适搭档',
    replyPrefix: '明白，不用你再写一遍自我介绍。我去帮你找 ',
    highlightPhrase: '有 SaaS 商业化经验的联合创始人',
    replySuffix: '，双方都合适再由你决定要不要见。',
  },
  cursor: {
    label: 'Cursor',
    pathHint: '粘贴到项目的 .cursor/mcp.json（或全局 ~/.cursor/mcp.json）保存即生效',
    ctaLabel: '在 Cursor 中接入',
    userPrompt: '团队缺一位懂端侧推理优化的架构师，帮我悄悄找找合适的人。',
    toolTag: '正在私下为你寻找合适人选',
    replyPrefix: '交给我。这就去私下联系 ',
    highlightPhrase: '带过模型推理落地的核心架构师',
    replySuffix: '，确认对方有意向聊再发给你看。',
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

  useSpringVars(museStageRef, { maxRx: 3.5, maxRy: 4.0 });
  useSpringVars(arenaStageRef, { maxRx: 2.8, maxRy: 3.2 });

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

  const [activeBoardyStep, setActiveBoardyStep] = useState(0);
  const [boardyPaused, setBoardyPaused] = useState(false);
  const [roundIdx, setRoundIdx] = useState(0);
  const [selectedScenarioIdx, setSelectedScenarioIdx] = useState(0);

  const [mcpTab, setMcpTab] = useState<HomeMcpPlatform>('claude');
  const [mcpViewMode, setMcpViewMode] = useState<'preview' | 'config'>('preview');
  const [streamPhase, setStreamPhase] = useState<'typing' | 'tool' | 'reply'>('reply');
  const [typedLen, setTypedLen] = useState(999);
  const [copiedConfigFlash, setCopiedConfigFlash] = useState(false);

  const [ctaHover, setCtaHover] = useState(false);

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

  useEffect(() => {
    if (boardyPaused || prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      setActiveBoardyStep((prev) => (prev + 1) % 3);
    }, 4600);
    return () => window.clearInterval(timer);
  }, [boardyPaused]);

  useEffect(() => {
    if (activeBoardyStep !== 1 || prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      setRoundIdx((prev) => (prev + 1) % VERIFICATION_ROUNDS.length);
    }, 1150);
    return () => window.clearInterval(timer);
  }, [activeBoardyStep]);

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
          : `好的，我已经忘掉「${MEMORY_RULE_PRESETS[idx].label}」了，随时可以再告诉我。`,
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
          SECTION 1 · META MUSE SPIRIT ("Take the busywork off your plate")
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
              把认识前的琐事，交给它。
            </h2>
            <p>
              它会记住你在做什么、想认识什么样的人，以及哪些信息不能提前说。你只管专心做事，需要你点头时它自然会来问你。
            </p>
            <div className="lc4-muse-header-cta">
              <button
                type="button"
                className="lc4-muse-primary-btn lc4-sheen-btn"
                onClick={isVerified ? onOpenMemory : onStartRegister}
              >
                {isVerified ? '看看它记住了什么' : '开始建立我的分身'}
              </button>
            </div>
          </div>

          <div className="lc4-muse-split lc4-reveal lc4-reveal-d1" data-reveal>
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
                            <span>查看分身记住的内容</span>
                          </button>
                        )}
                        {item.id === 'privacy' && (
                          <button
                            type="button"
                            className="lc4-muse-circle-link"
                            onClick={() => setPrivacyUnlockedDemo((v) => !v)}
                          >
                            <span className="lc4-circle-arrow" aria-hidden="true">›</span>
                            <span>{privacyUnlockedDemo ? '恢复保密预览' : '点这里试试：双方同意后的样子'}</span>
                          </button>
                        )}
                        {item.id === 'import' && (
                          <button
                            type="button"
                            className="lc4-muse-circle-link"
                            onClick={() => setShowImportDrawer((prev) => !prev)}
                          >
                            <span className="lc4-circle-arrow" aria-hidden="true">›</span>
                            <span>{showImportDrawer ? '收起导入面板' : '从 Claude / Codex / ChatGPT 导入'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="lc4-muse-stage" ref={museStageRef} aria-live="polite">
              <div className="lc4-stage-ambient-mesh" aria-hidden="true" />

              <div className="lc4-stage-back-card" aria-hidden="true">
                <span className="lc4-back-card-dot" />
                <div>
                  <strong>{activeFeature.backLabel}</strong>
                  <span>{activeFeature.backMeta}</span>
                </div>
              </div>

              <div className="lc4-stage-tilt-plane" key={activeFeature.id}>
                {activeFeature.id === 'memory' && (
                  <div className="lc4-stage-memory-scene lc4-stage-enter">
                    <div className="lc4-stage-chat-frame">
                      <div className="lc4-stage-twin-head">
                        <TwinParticleOrb size={48} showRings={false} state={memoryOrbState} />
                        <span>{twinName} · 点下面试试教它记住一件事</span>
                      </div>
                      <div className="lc4-stage-bubbles">
                        <div className="lc4-stage-bubble is-twin lc4-reply-sharpen" key={memoryReplyText}>
                          {memoryReplyText}
                        </div>
                      </div>
                      <div className="lc4-rule-pills" role="group" aria-label="试玩记忆偏好">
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

                    <div className="lc4-stage-lattice-card">
                      <div className="lc4-lattice-head">
                        <span>记住的习惯</span>
                        <em>{memoryRules.filter(Boolean).length} / 4 生效中</em>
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
                    <div className={`lc4-floating-shield-chip ${privacyUnlockedDemo ? 'is-unlocked' : ''}`}>
                      <span className="lc4-shield-dot" aria-hidden="true" />
                      <span>{privacyUnlockedDemo ? '双方都同意 · 已公开' : '隐私保护中'}</span>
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
                        {privacyUnlockedDemo ? '双方都说可以见，已为你公开联系方式' : '你们都同意前，身份完全保密'}
                      </strong>

                      <div className="lc4-stage-trust-rows">
                        <PrivacyScanCanvas unlocked={privacyUnlockedDemo} />

                        <div className={`lc4-stage-trust-row ${privacyUnlockedDemo ? 'is-revealed' : ''}`}>
                          <span>姓名与公司</span>
                          <div className="lc4-frost-slot">
                            <em className="lc4-real-val">Alex Chen · 硬科技基金</em>
                            <span className="lc4-frost-bar" aria-hidden="true">
                              <i>暂时保密</i>
                            </span>
                          </div>
                        </div>

                        <div className={`lc4-stage-trust-row is-delay-1 ${privacyUnlockedDemo ? 'is-revealed' : ''}`}>
                          <span>工作邮箱</span>
                          <div className="lc4-frost-slot">
                            <em className="lc4-real-val">alex@hardtech.vc</em>
                            <span className="lc4-frost-bar" aria-hidden="true">
                              <i>双方同意后可见</i>
                            </span>
                          </div>
                        </div>

                        <div className="lc4-stage-trust-row is-locked-forever">
                          <span>估值与底价</span>
                          <em>始终保密，绝不外泄</em>
                        </div>
                      </div>

                      <div className="lc4-stage-trust-actions">
                        <button
                          type="button"
                          className={`lc4-stage-blue-btn lc4-sheen-btn ${privacyUnlockedDemo ? 'is-done' : ''}`}
                          onClick={() => setPrivacyUnlockedDemo((v) => !v)}
                        >
                          {privacyUnlockedDemo ? '已发出引荐信 · 点此重置' : '点此模拟：双方都同意见面'}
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
                      <small>来自 {activeImportSource.label} 的背景</small>
                      <p>{activeImportSource.summary}</p>
                    </div>
                    <div className="lc4-stage-import-foot">
                      <span>✓ 仅你自己可见，随时可以删除</span>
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
                      <span>{twinName} · 正在帮你做的事</span>
                    </div>
                    <div className="lc4-stage-skills-list">
                      <div className="lc4-stage-skill-item is-active">
                        <div>
                          <strong>帮你认识对的人</strong>
                          <span>先私下确认合适，双方同意再介绍</span>
                        </div>
                        <em>已开启</em>
                      </div>
                      <div className="lc4-stage-skill-item">
                        <div>
                          <strong>记住你的习惯与偏好</strong>
                          <span>聊过就会记得，随时能改能删</span>
                        </div>
                        <em>已开启</em>
                      </div>
                      <div className="lc4-stage-skill-item is-soon">
                        <div>
                          <strong>引荐后自动约时间</strong>
                          <span>协调双方空档，直接发日程邀请</span>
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
          SECTION 2 · BOARDY SPIRIT ("How an intro happens.")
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
                一次引荐，怎么发生。
              </h2>
              <p>像给一位人脉很广的朋友发消息一样。剩下的，交给我。</p>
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

          <div
            className={`lc4-arena-stage is-beat-${activeBoardyStep} lc4-reveal lc4-reveal-d1`}
            data-reveal
            ref={arenaStageRef}
            aria-live="polite"
          >
            <div className="lc4-stage-ambient-mesh" aria-hidden="true" />

            <div className="lc4-arena-grid">
              <div className="lc4-arena-glass-card is-dialogue" data-depth="1">
                <div className="lc4-arena-card-head">
                  <TwinParticleOrb
                    size={36}
                    showRings={false}
                    state={activeBoardyStep === 1 ? 'thinking' : 'idle'}
                  />
                  <div>
                    <strong>{twinName}</strong>
                    <span>你的个人 AI</span>
                  </div>
                </div>

                <div className="lc4-arena-msgs" key={activeScenario.id}>
                  <div className="lc4-arena-msg is-me">{activeScenario.userLine}</div>
                  <div className="lc4-arena-msg is-twin">
                    好，我先去帮你找找，和对方分身私下确认合适再告诉你。
                  </div>
                  {activeBoardyStep >= 1 && (
                    <div className="lc4-arena-msg is-twin lc4-blur-in">
                      {activeScenario.twinCheckLine}
                    </div>
                  )}
                  {activeBoardyStep === 2 && (
                    <div className="lc4-arena-msg is-emerald lc4-blur-in">
                      对方也同意了，刚把双人引荐信发到你们邮箱。
                    </div>
                  )}
                </div>
              </div>

              <div className="lc4-arena-center-bridge">
                <div className="lc4-arena-orb-pair">
                  <div className="lc4-arena-orb-node">
                    <TwinParticleOrb
                      size={56}
                      showRings={false}
                      variant="ink"
                      state={activeBoardyStep === 1 ? 'speaking' : 'idle'}
                    />
                    <span>你的分身</span>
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
                      ? '正在帮你寻找合适的人'
                      : activeBoardyStep === 1
                        ? VERIFICATION_ROUNDS[roundIdx]
                        : '双方都同意 · 引荐信已发出'}
                  </span>
                </div>
              </div>

              <div className="lc4-arena-right-stack">
                <div className="lc4-arena-glass-card is-ask-mini">
                  <div className="lc4-mini-head">
                    <span>你的需求</span>
                    <em>仅分身可见</em>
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
                          : '点此试试：双方都同意见面'}
                      </span>
                    </div>
                  </div>
                  <div className="lc4-intro-kv">
                    <span>关注方向</span>
                    <strong>{activeScenario.focusVal}</strong>
                  </div>
                  <div className="lc4-intro-kv">
                    <span>沟通方式</span>
                    <strong>{activeScenario.modeVal}</strong>
                  </div>
                  <div className={`lc4-intro-foot ${activeBoardyStep === 2 ? 'is-done' : ''}`}>
                    {activeBoardyStep === 2
                      ? '✓ 双方已同意，引荐信已发出'
                      : '正在为双方确认是否合适'}
                  </div>
                </button>
              </div>
            </div>
          </div>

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
                帮我找这位 →
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          SECTION 3 · BOARDY SPIRIT ("Your AI knows you. I know people.")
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
                你的 AI 懂你。
                <br />
                我认识对的人。
              </h2>
              <p className="lc4-boardy-sub">
                不用离开 Claude、Codex、ChatGPT 或 Cursor，直接让它们通过 MCP 联系你的分身。
              </p>

              <div className="lc4-boardy-steps is-static">
                <div className="lc4-boardy-step-row is-plain">
                  <span className="lc4-boardy-step-num">01</span>
                  <div className="lc4-boardy-step-copy">
                    <strong>你的 AI 已经了解你在做什么。</strong>
                    <p>连上 MCP 后，它直接替你把需求转给分身，不用重新解释背景。</p>
                  </div>
                </div>
                <div className="lc4-boardy-step-row is-plain">
                  <span className="lc4-boardy-step-num">02</span>
                  <div className="lc4-boardy-step-copy">
                    <strong>发出去之前，先给你把关。</strong>
                    <p>没经你同意，任何个人信息都不会对外发送。</p>
                  </div>
                </div>
                <div className="lc4-boardy-step-row is-plain">
                  <span className="lc4-boardy-step-num">03</span>
                  <div className="lc4-boardy-step-copy">
                    <strong>剩下的交给我。</strong>
                    <p>分身在后台找人、确认合适，双方都愿意后把引荐信发进你邮箱。</p>
                  </div>
                </div>
              </div>
            </div>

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
                      ? `在 ${activePlatformMeta.label} 中调用分身`
                      : `${activePlatformMeta.label} · MCP 接入配置`}
                  </span>
                  <div className="lc4-bridge-mode-toggle">
                    <button
                      type="button"
                      className={mcpViewMode === 'preview' ? 'is-on' : ''}
                      onClick={() => setMcpViewMode('preview')}
                    >
                      示例效果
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
                          <strong>{twinName} 回复</strong>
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
                      <span className="lc4-auth-lock-tag">🔒 没经你同意，不会公开身份</span>
                      <span>由 {activePlatformMeta.label} 通过 MCP 发起</span>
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
                        {hasToken && <span className="lc4-home-code-mask-badge">预览脱敏</span>}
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
                        打开完整连接设置 ›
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
          SECTION 4 · BOARDY SPIRIT ("Message me.")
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
            {isVerified ? '随时找我介绍。' : '跟我聊聊。'}
          </h2>
          <p>告诉我你在做什么，以及你最想认识谁。</p>
          <div className="lc4-home-closing-actions">
            <button
              type="button"
              className="lc4-muse-primary-btn lc4-sheen-btn lc4-closing-cta"
              onMouseEnter={() => setCtaHover(true)}
              onMouseLeave={() => setCtaHover(false)}
              onClick={isVerified ? onScrollToTop : onStartRegister}
            >
              {isVerified ? '开始聊聊 →' : '建立我的分身 →'}
            </button>
          </div>
        </section>

        <footer className="lc4-home-footer">
          <span>LokaChat · 你的个人 AI 分身</span>
          <div className="lc4-home-footer-links">
            <a href="#home-twin">分身能力</a>
            <a href="#home-boardy">引荐方式</a>
            <a href="#home-mcp">接入常用 AI</a>
          </div>
        </footer>
      </div>
    </div>
  );
};
