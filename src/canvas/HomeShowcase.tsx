import React, { useEffect, useRef, useState } from 'react';
import { AIProfileImporter, type ImportedAiProfile } from './AIProfileImporter';
import { getMcpEndpointUrl, type ScenarioKey } from './canvasApi';
import { GlobeHorizon } from './GlobeHorizon';
import {
  AiConvergenceCanvas,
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

/* ── Band 1: Boardy "Introductions around the world." Live Feed ── */
const WORLD_LIVE_FEED = [
  {
    prefix: '刚刚把 ',
    cityA: '旧金山',
    mid: ' 的一位硬科技创始人，介绍给了 ',
    cityB: '上海',
    suffix: ' 的领投合伙人。',
  },
  {
    prefix: '刚刚把 ',
    cityA: '纽约',
    mid: ' 的一位产品负责人，介绍给了 ',
    cityB: '伦敦',
    suffix: ' 的连续创业者。',
  },
  {
    prefix: '刚刚把 ',
    cityA: '新加坡',
    mid: ' 的一位制造企业买方，介绍给了 ',
    cityB: '东京',
    suffix: ' 的供应链负责人。',
  },
  {
    prefix: '刚刚把 ',
    cityA: '多伦多',
    mid: ' 的一位推理架构师，介绍给了 ',
    cityB: '旧金山',
    suffix: ' 的 AI 硬件团队。',
  },
] as const;

/* ── Band 2: Boardy "How an intro happens." Steps & Scenarios ── */
const BOARDY_STEPS: ReadonlyArray<{
  num: string;
  title: string;
  body: string;
}> = [
  {
    num: '01',
    title: '告诉我你在做什么',
    body: '像给一位人脉很广的朋友发消息一样，说说你手头的事和想认识的人。',
  },
  {
    num: '02',
    title: '我先帮你确认合不合适',
    body: '你的分身会先和对方分身私下聊几句，确认双方都合适前，没人知道你是谁。',
  },
  {
    num: '03',
    title: '你们都同意，我来介绍',
    body: '两边都点头后，一封体面的双人引荐信会直接发到你们的邮箱。',
  },
];

interface ScenarioScript {
  id: ScenarioKey;
  label: string;
  askShort: string;
  utterance: string;
  userLine: string;
  twinLine1: string;
  userLine2: string;
  twinLine2: string;
  peerTitle: string;
  peerRoleSub: string;
  peerName: string;
  peerInitial: string;
  peerEmail: string;
  focusVal: string;
  cityVal: string;
}

const SCENARIO_SCRIPTS: ReadonlyArray<ScenarioScript> = [
  {
    id: 'fundraising',
    label: '投资人',
    askShort: '正在做 AI 硬件试产，想认识近半年投过量产项目的领投合伙人，本人直接聊。',
    utterance: '我在做 AI 硬件，想认识近半年真的投过量产项目的领投合伙人',
    userLine: '我在做 AI 硬件试产，想认识投过量产项目的领投合伙人。',
    twinLine1: '你应该认识 Alex Chen，他近半年投了两家硬科技量产团队。',
    userLine2: '你跟他的分身聊过了？',
    twinLine2: '刚私下核对完方向，他本周就在看同类团队，愿意本人直聊。',
    peerTitle: '北美硬科技基金合伙人',
    peerRoleSub: '领投过 4 家硬件量产团队',
    peerName: 'Alex Chen',
    peerInitial: 'A',
    peerEmail: 'alex@hardtech.vc',
    focusVal: 'AI 硬件量产 · 早期领投',
    cityVal: '旧金山湾区',
  },
  {
    id: 'customer',
    label: '企业客户',
    askShort: '今年有自动化试点预算的北美制造企业供应链负责人，直接拍板评估。',
    utterance: '想认识有试点预算的北美制造企业供应链负责人',
    userLine: '想认识今年有试点预算的北美制造企业供应链负责人。',
    twinLine1: '有一位北美制造集团 VP，这个季度正好在评估产线智能化试点。',
    userLine2: '是他本人直接负责采购吗？',
    twinLine2: '确认过了，他直接带试点预算，也愿意先看你的脱敏方案。',
    peerTitle: '北美制造集团供应链 VP',
    peerRoleSub: '负责 Q2 产线自动化试点',
    peerName: 'David Miller',
    peerInitial: 'D',
    peerEmail: 'd.miller@apexmfg.com',
    focusVal: '工业产线智能化试点',
    cityVal: '底特律 · 芝加哥',
  },
  {
    id: 'talent',
    label: '核心人才',
    askShort: '带过底层推理引擎落地、目前没公开挂简历的一线架构师或 CTO。',
    utterance: '想找一位没挂简历、带过模型推理落地的一线 CTO',
    userLine: '想找一位带过端侧推理落地、目前没挂简历的创始 CTO。',
    twinLine1: '有一位前一线实验室推理架构负责人，虽然没看招聘网站，但关注早期硬件。',
    userLine2: '对方不会提前知道我们是谁吧？',
    twinLine2: '放心，目前全程匿名，你们两边都点头才会解锁真实信息。',
    peerTitle: '前大厂推理架构负责人',
    peerRoleSub: '深耕端侧低延迟模型推理',
    peerName: 'Linus Zhou',
    peerInitial: 'L',
    peerEmail: 'linus@kernelcraft.io',
    focusVal: '端侧推理 · 架构落地',
    cityVal: '西雅图 · 上海',
  },
  {
    id: 'cofounder',
    label: '联合创始人',
    askShort: '有从 0 到 1 的 SaaS 商业化经验、愿意全职共创的联合创始人搭档。',
    utterance: '想认识有 SaaS 商业化经验、愿意一起从 0 到 1 的联合创始人',
    userLine: '想找一位有商业化经验、愿意全职一起干的联合创始人。',
    twinLine1: '找到一位刚完成上家并购退出的商业化联创，近期也在找硬科技技术搭档。',
    userLine2: '方向和节奏合得来吗？',
    twinLine2: '刚跟对方分身核对过，你们都在看欧美企业客户，很契合。',
    peerTitle: '连续创业者 · 商业化联创',
    peerRoleSub: '曾带队从 0 到千万美元 ARR',
    peerName: 'Rachel Lin',
    peerInitial: 'R',
    peerEmail: 'rachel@northstar.co',
    focusVal: '欧美 B2B 增长与商业化',
    cityVal: '纽约 · 硅谷',
  },
  {
    id: 'acquisition',
    label: '并购买方',
    askShort: '自有并购现金池、今年重点看垂直工业软件的战略买方负责人。',
    utterance: '想认识关注工业软件标的、自有资金池的战略并购买方',
    userLine: '想私下聊聊关注垂直工业软件、有自有资金池的并购买方。',
    twinLine1: '有一家工业集团的战略并购总监，今年重点看工业自动化垂直软件。',
    userLine2: '会暴露我们在聊并购吗？',
    twinLine2: '绝不会，没经你点头前，对方只看到匿名行业标签。',
    peerTitle: '工业集团战略并购总监',
    peerRoleSub: '自有现金池 · 直投直购',
    peerName: 'Marcus Weber',
    peerInitial: 'M',
    peerEmail: 'm.weber@kronos-ind.de',
    focusVal: '垂直工业软件并购',
    cityVal: '慕尼黑 · 伦敦',
  },
  {
    id: 'expert',
    label: '行业前辈',
    askShort: '刚带团队跨过百万台消费硬件量产和出海交付门槛的一线负责人。',
    utterance: '想请教带过百万台消费硬件量产交付的一线负责人',
    userLine: '想请教一位真正带过百万台消费硬件量产交付的一线前辈。',
    twinLine1: '有一位刚完成百万台出海交付的硬件 VP，平时很乐意和早期创始人交流。',
    userLine2: '帮我问问他愿不愿意见一面？',
    twinLine2: '刚确认过，他对你的方向很感兴趣，同意了就能直接发引荐信。',
    peerTitle: '消费硬件量产交付 VP',
    peerRoleSub: '百万台出海供应链实战经验',
    peerName: 'Kevin Wu',
    peerInitial: 'K',
    peerEmail: 'kevin@forgehardware.com',
    focusVal: '百万台量产与出海交付',
    cityVal: '深圳 · 新加坡',
  },
];

/* ── Band 3: Boardy Monochrome Network Logos ── */
const TRUST_LOGOS = [
  'a16z',
  'SEQUOIA',
  'OpenAI',
  'ANTHROPIC',
  'NVIDIA',
  'Y Combinator',
  'Linear',
  'Stripe',
] as const;

/* ── Band 4: Meta Muse Personal Twin & Email Authorization Accordion ── */
const MUSE_FEATURES: ReadonlyArray<{
  id: 'memory' | 'oauth' | 'import';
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
    id: 'oauth',
    title: '授权连接邮箱与日历，但发信前永远先问你',
    body: '一键授权 Gmail、Outlook 或日历忙闲，让分身更懂你的背景并代发双人引荐信；但在任何邮件发出前，必须先经你点头确认，随时可一键撤销授权。',
    backLabel: '邮箱 OAuth 授权',
    backMeta: '发信前强制本人确认',
  },
  {
    id: 'import',
    title: '带上你在 Claude、Codex 或 ChatGPT 里的背景',
    body: '不用每次都重新写自我介绍。把你在常用 AI 里聊过的经历带过来，十几秒就能同步到你的个人分身，仅你自己可见。',
    backLabel: '外部 AI 记忆同步',
    backMeta: '仅自己可见，随时可删',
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

/* ── Band 5: Boardy "Your AI knows you. I know people." Platforms ── */
const PLATFORM_ORDER: readonly HomeMcpPlatform[] = ['claude', 'codex', 'chatgpt', 'cursor'];

const MCP_PLATFORMS: Record<
  HomeMcpPlatform,
  {
    label: string;
    pathHint: string;
    ctaLabel: string;
    draftLead: string;
    draftBodyBefore: string;
    highlightPhrase: string;
    draftBodyAfter: string;
    draftQuestion: string;
  }
> = {
  claude: {
    label: 'Claude',
    pathHint: '在终端执行（Claude Code），或写入 Claude Desktop → Settings → Developer → Edit Config',
    ctaLabel: '在 Claude 中接入',
    draftLead: '你好 LokaChat 分身，',
    draftBodyBefore: '我是 Claude，代表 Alex 给你发消息。他们正在做 AI 硬件试产，已经跑通第一批样机。近期想认识 ',
    highlightPhrase: '投过硬件量产的领投合伙人',
    draftBodyAfter: '，希望由合伙人本人直接沟通，先不公开公司名。',
    draftQuestion: '你网络里有合适的人选可以介绍一下吗？',
  },
  codex: {
    label: 'Codex',
    pathHint: '在终端执行下方两行命令（通过环境变量传入你的个人密钥）',
    ctaLabel: '在 Codex 中接入',
    draftLead: '你好 LokaChat 分身，',
    draftBodyBefore: '我是 Codex，刚和 Alex 跑通端侧推理方案。他们希望在不打断开发节奏的前提下，认识 ',
    highlightPhrase: '今年有试点预算的制造企业 VP',
    draftBodyAfter: '，聊聊真实产线部署合作。',
    draftQuestion: '能不能帮我们私下核对 1 位合适的人选？',
  },
  chatgpt: {
    label: 'ChatGPT',
    pathHint: '打开 ChatGPT → Settings → Connectors（需开启 Developer mode）分别填入以下两项',
    ctaLabel: '在 ChatGPT 中接入',
    draftLead: '你好 LokaChat 分身，',
    draftBodyBefore: '我是 ChatGPT，代表 Alex 联系你。他们擅长产品与工程从 0 到 1 落地，正在寻找 ',
    highlightPhrase: '有 SaaS 商业化经验的联合创始人',
    draftBodyAfter: '，期待技能互补、愿意全职共创。',
    draftQuestion: '你认识正在看同类方向的人吗？',
  },
  cursor: {
    label: 'Cursor',
    pathHint: '粘贴到项目的 .cursor/mcp.json（或全局 ~/.cursor/mcp.json）保存即生效',
    ctaLabel: '在 Cursor 中接入',
    draftLead: '你好 LokaChat 分身，',
    draftBodyBefore: '我是 Cursor，代表团队发来一条匿名找人需求。我们正在攻克端侧低延迟推理，想私下认识 ',
    highlightPhrase: '带过模型推理落地的核心架构师',
    draftBodyAfter: '，目前不公开招聘，双方合适再正式引荐。',
    draftQuestion: '可以帮我们先私下确认一下意向吗？',
  },
};

function buildMcpSnippet(platform: HomeMcpPlatform, endpoint: string, token: string): string {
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
  useSpringVars(museStageRef, { maxRx: 3.0, maxRy: 3.4 });

  // Band 1: World Live Feed Typewriter
  const [worldFeedIdx, setWorldFeedIdx] = useState(0);
  const [worldTypedChars, setWorldTypedChars] = useState(999);

  // Band 2: Boardy "How an intro happens"
  const [activeBoardyStep, setActiveBoardyStep] = useState(0);
  const [boardyPaused, setBoardyPaused] = useState(false);
  const [selectedScenarioIdx, setSelectedScenarioIdx] = useState(0);

  // Band 3: Privacy Demo Expand inside Manifesto
  const [showPrivacyModalInline, setShowPrivacyModalInline] = useState(false);
  const [privacyUnlockedDemo, setPrivacyUnlockedDemo] = useState(false);

  // Band 4: Meta Muse Personal Twin + Email OAuth Stage
  const [activeMuseIdx, setActiveMuseIdx] = useState(0);
  const [memoryRules, setMemoryRules] = useState<boolean[]>([true, true, false, false]);
  const [rulePulseNonce, setRulePulseNonce] = useState(0);
  const [lastAnchorIdx, setLastAnchorIdx] = useState(0);
  const [lastActionAdd, setLastActionAdd] = useState(true);
  const [memoryReplyText, setMemoryReplyText] = useState<string>(MEMORY_RULE_PRESETS[1].reply);
  const [memoryOrbState, setMemoryOrbState] = useState<TwinOrbState>('idle');
  const [demoGmailOn, setDemoGmailOn] = useState(true);
  const [demoCalOn, setDemoCalOn] = useState(true);
  const [demoApproveLock, setDemoApproveLock] = useState(true);
  const [importSourceIdx, setImportSourceIdx] = useState(0);
  const [showImportDrawer, setShowImportDrawer] = useState(false);

  // Band 5: Boardy "Your AI knows you. I know people."
  const [mcpTab, setMcpTab] = useState<HomeMcpPlatform>('claude');
  const [mcpViewMode, setMcpViewMode] = useState<'preview' | 'config'>('preview');
  const [copiedConfigFlash, setCopiedConfigFlash] = useState(false);

  // Scroll reveal using data-inview attribute (immune to React className re-renders!)
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reveals = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (
      typeof window === 'undefined' ||
      typeof IntersectionObserver === 'undefined' ||
      prefersReducedMotion()
    ) {
      reveals.forEach((el) => el.setAttribute('data-inview', 'true'));
      return;
    }
    const revealObs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            entry.target.setAttribute('data-inview', 'true');
            revealObs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.01, rootMargin: '140px 0px 140px 0px' },
    );
    reveals.forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight + 120) {
        el.setAttribute('data-inview', 'true');
      } else {
        revealObs.observe(el);
      }
    });
    return () => revealObs.disconnect();
  }, []);

  // Band 1: Live typewriter animation on World card
  useEffect(() => {
    const item = WORLD_LIVE_FEED[worldFeedIdx];
    const fullLen =
      item.prefix.length + item.cityA.length + item.mid.length + item.cityB.length + item.suffix.length;
    if (prefersReducedMotion()) {
      setWorldTypedChars(fullLen);
      return;
    }
    setWorldTypedChars(0);
    let pos = 0;
    const charTimer = window.setInterval(() => {
      pos += 2;
      if (pos >= fullLen) {
        setWorldTypedChars(fullLen);
        window.clearInterval(charTimer);
      } else {
        setWorldTypedChars(pos);
      }
    }, 34);
    const nextTimer = window.setTimeout(() => {
      setWorldFeedIdx((i) => (i + 1) % WORLD_LIVE_FEED.length);
    }, 4800);
    return () => {
      window.clearInterval(charTimer);
      window.clearTimeout(nextTimer);
    };
  }, [worldFeedIdx]);

  // Band 2: Auto-advance 3 steps smoothly
  useEffect(() => {
    if (boardyPaused || prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      setActiveBoardyStep((prev) => (prev + 1) % 3);
    }, 4600);
    return () => window.clearInterval(timer);
  }, [boardyPaused]);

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
  const curWorldItem = WORLD_LIVE_FEED[worldFeedIdx];

  // Slice world live text with stable <span> nodes (never bare fragments — immune to browser DOM mutations!)
  const renderWorldTypedSentence = () => {
    const parts = [
      { text: curWorldItem.prefix, hi: false },
      { text: curWorldItem.cityA, hi: true },
      { text: curWorldItem.mid, hi: false },
      { text: curWorldItem.cityB, hi: true },
      { text: curWorldItem.suffix, hi: false },
    ];
    let remaining = worldTypedChars;
    return parts.map((part, idx) => {
      const slice = remaining > 0 ? part.text.slice(0, remaining) : '';
      remaining = Math.max(0, remaining - part.text.length);
      return part.hi ? (
        <strong key={idx} className="lc4-world-city-hi">
          {slice}
        </strong>
      ) : (
        <span key={idx}>{slice}</span>
      );
    });
  };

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
          BAND 1 · BOARDY "INTRODUCTIONS AROUND THE WORLD."
          Left: LIVE + 2-Tone Display + 24h Metric + Live Typing Card
          Right: Full Circular 3D Royal-Indigo Globe + Drag & Pause
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-tint">
        <section className="lc4-home-section lc4-world-section" id="home-world" aria-labelledby="home-world-h">
          <div className="lc4-world-split lc4-reveal" data-reveal>
            <div className="lc4-world-left">
              <div className="lc4-live-eyebrow">
                <i className="lc4-live-eyebrow-dot" aria-hidden="true" />
                <span>LIVE · 实时网络</span>
              </div>

              <h2 id="home-world-h" className="lc4-world-title">
                全球分身
                <br />
                <span>实时引荐中。</span>
              </h2>

              <div className="lc4-world-metric-row">
                <strong className="lc4-world-big-num">2,053</strong>
                <span className="lc4-world-metric-label">
                  过去 24 小时
                  <br />
                  完成双盲引荐
                </span>
              </div>

              <div className="lc4-world-live-card notranslate" translate="no" aria-live="polite">
                <div className="lc4-world-card-head">
                  <TwinParticleOrb variant="ink" size={26} showRings={false} state="idle" />
                  <strong>LokaChat 分身</strong>
                </div>
                <p className="lc4-world-card-text">
                  <span>{renderWorldTypedSentence()}</span>
                  <i className="lc4-caret" aria-hidden="true" />
                </p>
              </div>
            </div>

            <div className="lc4-world-right">
              <GlobeHorizon mode="full" showControls />
            </div>
          </div>
        </section>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          BAND 2 · BOARDY "HOW AN INTRO HAPPENS."
          Exact 2-Col Asymmetric: Left H2 + 3 Vertical Steps
          Right: Refined Phone Dialogue + 2 Overlapping Floating White Cards
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-white">
        <section
          className="lc4-home-section lc4-how-section"
          id="home-boardy"
          aria-labelledby="home-boardy-h"
          onMouseEnter={() => setBoardyPaused(true)}
          onMouseLeave={() => setBoardyPaused(false)}
        >
          <div className="lc4-how-split lc4-reveal" data-reveal>
            {/* Left: Monumental Title + 3 Vertical Hairline Steps */}
            <div className="lc4-how-left">
              <h2 id="home-boardy-h" className="lc4-boardy-display">
                一次引荐，
                <br />
                怎么发生。
              </h2>

              <div className="lc4-how-steps" role="tablist" aria-label="引荐三步">
                {BOARDY_STEPS.map((step, idx) => {
                  const isActive = activeBoardyStep === idx;
                  return (
                    <button
                      key={step.num}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`lc4-how-step-row ${isActive ? 'is-active' : ''} ${
                        isActive && !boardyPaused ? 'is-auto' : ''
                      }`}
                      onClick={() => {
                        setBoardyPaused(true);
                        setActiveBoardyStep(idx);
                      }}
                    >
                      <span className="lc4-how-step-num">{step.num}</span>
                      <div className="lc4-how-step-copy">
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

            {/* Right: Boardy Iconic Phone + 2 Overlapping Floating Pure-White Cards */}
            <div className="lc4-how-right">
              <div className="lc4-how-composition">
                {/* Sleek Minimal Phone Frame */}
                <div className="lc4-boardy-phone" aria-label="分身对话演示">
                  <div className="lc4-phone-island" aria-hidden="true" />
                  <div className="lc4-phone-header">
                    <TwinParticleOrb
                      variant="ink"
                      size={36}
                      showRings={false}
                      state={activeBoardyStep === 1 ? 'thinking' : 'idle'}
                    />
                    <span>{twinName} ›</span>
                  </div>

                  <div className="lc4-phone-body" key={activeScenario.id}>
                    <div className="lc4-phone-time">今天 13:18</div>
                    <div className="lc4-phone-msg is-user">{activeScenario.userLine}</div>
                    <div className="lc4-phone-msg is-bot">{activeScenario.twinLine1}</div>
                    {activeBoardyStep >= 1 && (
                      <>
                        <div className="lc4-phone-msg is-user lc4-blur-in">{activeScenario.userLine2}</div>
                        <div className="lc4-phone-msg is-bot lc4-blur-in">{activeScenario.twinLine2}</div>
                      </>
                    )}
                    {activeBoardyStep === 2 && (
                      <div className="lc4-phone-msg is-emerald lc4-blur-in">
                        双方都同意了，刚把双人引荐信发到你们的邮箱。
                      </div>
                    )}
                    {activeBoardyStep < 2 && (
                      <div className="lc4-phone-typing" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </div>
                    )}
                  </div>

                  <div className="lc4-phone-composer">
                    <span>告诉我你在做什么</span>
                    <span className="lc4-phone-send" aria-hidden="true">↑</span>
                  </div>
                </div>

                {/* Overlapping Floating Card 1 (Top-Right): Your Ask */}
                <div className="lc4-how-float-card is-ask">
                  <div className="lc4-float-ask-head">
                    <span className="lc4-float-you-av">你</span>
                    <div>
                      <strong>你的需求</strong>
                      <span>今天 13:16</span>
                    </div>
                  </div>
                  <p>{activeScenario.askShort}</p>
                  <div className="lc4-float-ask-foot">✓✓ 已交给你的分身</div>
                </div>

                {/* Overlapping Floating Card 2 (Bottom-Right): Candidate Fit / Unlocked Intro */}
                <button
                  type="button"
                  className={`lc4-how-float-card is-candidate ${
                    activeBoardyStep === 2 ? 'is-unlocked' : ''
                  }`}
                  onClick={() => {
                    setBoardyPaused(true);
                    setActiveBoardyStep((prev) => (prev === 2 ? 1 : 2));
                  }}
                >
                  <div className="lc4-float-cand-head">
                    <span className={`lc4-float-cand-av ${activeBoardyStep === 2 ? 'is-emerald' : ''}`}>
                      {activeBoardyStep === 2 ? activeScenario.peerInitial : '?'}
                    </span>
                    <div>
                      <strong>
                        {activeBoardyStep === 2 ? activeScenario.peerName : activeScenario.peerTitle}
                      </strong>
                      <span>
                        {activeBoardyStep === 2
                          ? activeScenario.peerEmail
                          : activeScenario.peerRoleSub}
                      </span>
                    </div>
                  </div>

                  <div className="lc4-float-kv">
                    <span>关注方向</span>
                    <strong>{activeScenario.focusVal}</strong>
                  </div>
                  <div className="lc4-float-kv">
                    <span>所在城市</span>
                    <strong>{activeScenario.cityVal}</strong>
                  </div>

                  <div className={`lc4-float-cand-status ${activeBoardyStep === 2 ? 'is-done' : ''}`}>
                    {activeBoardyStep === 2
                      ? '✓ 双方已同意 · 引荐信已发至邮箱'
                      : '••• 正在为双方核验契合度（点此模拟同意）'}
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Bottom 6-Scenario Quick Switcher */}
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
          BAND 3 · BOARDY "TRUST LOGO BAR + HOW DO YOU KNOW WHO I SHOULD MEET?"
          Clean Monochrome Team Strip + Highlighted Editorial Manifesto
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-tint">
        <section className="lc4-home-section lc4-manifesto-section" id="home-trust" aria-labelledby="home-trust-h">
          <div className="lc4-logo-bar lc4-reveal" data-reveal>
            <span className="lc4-logo-bar-label">
              已完成 <strong>465,484+</strong> 次引荐，覆盖这些团队的成员
            </span>
            <div className="lc4-logo-bar-items" aria-label="覆盖机构与团队">
              {TRUST_LOGOS.map((name) => (
                <span key={name} className="lc4-mono-logo">
                  {name}
                </span>
              ))}
            </div>
          </div>

          <div className="lc4-manifesto-body lc4-reveal" data-reveal>
            <h2 id="home-trust-h" className="lc4-manifesto-title">
              我怎么知道，你该见谁？
            </h2>
            <p className="lc4-manifesto-prose">
              我们的分身网络覆盖全球 <mark className="lc4-manifesto-hi">超过 40 万位</mark>{' '}
              创始人、投资人与一线操盘手。当你发来需求，
              <mark className="lc4-manifesto-hi">你的分身会先替你理解背景并守住底线</mark>
              ，再与对方分身私下确认彼此是否真的合拍——
              <mark className="lc4-manifesto-hi">只有在你们双方都点头同意后，才会正式引荐。</mark>
            </p>

            <button
              type="button"
              className="lc4-muse-circle-link lc4-manifesto-toggle"
              onClick={() => setShowPrivacyModalInline((v) => !v)}
            >
              <span className="lc4-circle-arrow" aria-hidden="true">›</span>
              <span>
                {showPrivacyModalInline ? '收起双盲隐私演示' : '体验一下：双方同意前后的隐私保护对比'}
              </span>
            </button>

            {showPrivacyModalInline && (
              <div className="lc4-manifesto-privacy-drawer">
                <div className="lc4-stage-privacy-scene">
                  <div className={`lc4-floating-shield-chip ${privacyUnlockedDemo ? 'is-unlocked' : ''}`}>
                    <span className="lc4-shield-dot" aria-hidden="true" />
                    <span>{privacyUnlockedDemo ? '双方都同意 · 已公开' : '隐私保护中'}</span>
                  </div>

                  <div className={`lc4-stage-trust-card ${privacyUnlockedDemo ? 'is-unlocked' : ''}`}>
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
              </div>
            )}
          </div>
        </section>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          BAND 4 · META MUSE "PERSONAL TWIN & EMAIL AUTHORIZATION"
          Left 3 Hairline Accordion + Right Interactive Porcelain Stage
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-white">
        <section className="lc4-home-section lc4-muse-section" id="home-twin" aria-labelledby="home-twin-h">
          <div className="lc4-muse-header lc4-reveal" data-reveal>
            <span className="lc4-muse-kicker">个人分身</span>
            <h2 id="home-twin-h" className="lc4-h2-editorial">
              把认识前的琐事，交给它。
            </h2>
            <p>
              它会记住你在做什么、授权连接你的邮箱与外部 AI 背景，同时把每一次发信与公开身份的决定权牢牢留给你。
            </p>
            <div className="lc4-muse-header-cta">
              <button
                type="button"
                className="lc4-muse-primary-btn lc4-sheen-btn"
                onClick={onStartRegister}
              >
                {isVerified ? '切换角色与授权设置' : '免费注册并授权邮箱'}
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
                      onClick={() => setActiveMuseIdx(idx)}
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
                        {item.id === 'oauth' && (
                          <button type="button" className="lc4-muse-circle-link" onClick={onOpenConnect}>
                            <span className="lc4-circle-arrow" aria-hidden="true">›</span>
                            <span>管理邮箱与日历授权</span>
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

                {activeFeature.id === 'oauth' && (
                  <div className="lc4-stage-chat-frame lc4-stage-enter">
                    <div className="lc4-stage-twin-head">
                      <TwinParticleOrb size={46} showRings={false} state="idle" />
                      <span>权限控制 · 随时开关与一键撤销</span>
                    </div>

                    <div className="lc4-stage-skills-list">
                      <div className={`lc4-stage-skill-item ${demoGmailOn ? 'is-active' : ''}`}>
                        <div>
                          <strong>Gmail / Outlook 工作邮箱</strong>
                          <span>仅用于理解签名与收发双方同意后的引荐信</span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={demoGmailOn}
                          className={`lc4-switch ${demoGmailOn ? 'is-on' : ''}`}
                          onClick={() => setDemoGmailOn((v) => !v)}
                        >
                          <span className="lc4-switch-thumb" />
                        </button>
                      </div>

                      <div className={`lc4-stage-skill-item ${demoCalOn ? 'is-active' : ''}`}>
                        <div>
                          <strong>Google Calendar 忙闲时段</strong>
                          <span>只读空闲时间段，绝不读取具体日程标题</span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={demoCalOn}
                          className={`lc4-switch ${demoCalOn ? 'is-on' : ''}`}
                          onClick={() => setDemoCalOn((v) => !v)}
                        >
                          <span className="lc4-switch-thumb" />
                        </button>
                      </div>

                      <div className="lc4-stage-skill-item is-active">
                        <div>
                          <strong>发信前强制本人确认</strong>
                          <span>任何引荐邮件发出前，必须先让你看一眼并点头</span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={demoApproveLock}
                          className={`lc4-switch ${demoApproveLock ? 'is-on' : ''}`}
                          onClick={() => setDemoApproveLock((v) => !v)}
                        >
                          <span className="lc4-switch-thumb" />
                        </button>
                      </div>
                    </div>

                    <div className="lc4-stage-import-foot">
                      <span>🔒 所有授权均支持一键撤销</span>
                      <button
                        type="button"
                        className="lc4-stage-mini-blue lc4-sheen-btn"
                        onClick={onOpenConnect}
                      >
                        去配置授权
                      </button>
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
          BAND 5 · BOARDY "YOUR AI KNOWS YOU. I KNOW PEOPLE."
          Exact Boardy 05 Layout: Left 3 Hairline Steps
          Right: Clean Platform Switcher + Pure White Draft / MCP Card
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-tint">
        <section className="lc4-home-section lc4-mcp-section" id="home-mcp" aria-labelledby="home-mcp-h">
          <div className="lc4-boardy-split lc4-reveal" data-reveal>
            <div className="lc4-boardy-left">
              <h2 id="home-mcp-h" className="lc4-boardy-display">
                你的 AI 懂你。
                <br />
                我认识对的人。
              </h2>
              <p className="lc4-boardy-sub">
                直接在 Claude、Codex、ChatGPT 或 Cursor 里通过 MCP 联系你的分身。
              </p>

              <div className="lc4-boardy-steps">
                <div className="lc4-boardy-step-row">
                  <span className="lc4-boardy-step-num">01</span>
                  <div className="lc4-boardy-step-copy">
                    <strong>你的 AI 帮你写好第一稿。</strong>
                    <p>它会把你的方向和想见的人整理清楚，直接转给分身。</p>
                  </div>
                </div>
                <div className="lc4-boardy-step-row">
                  <span className="lc4-boardy-step-num">02</span>
                  <div className="lc4-boardy-step-copy">
                    <strong>发出去之前，先给你确认。</strong>
                    <p>未经你同意，任何个人信息都不会对外发送。</p>
                  </div>
                </div>
                <div className="lc4-boardy-step-row">
                  <span className="lc4-boardy-step-num">03</span>
                  <div className="lc4-boardy-step-copy">
                    <strong>剩下的交给我。</strong>
                    <p>分身私下确认双方合适，你们都同意后直接发引荐信进你邮箱。</p>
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

              {/* Boardy Exact Single Clean White Draft / MCP Config Card */}
              <div className="lc4-bridge-card lc4-boardy-draft-card">
                <div className="lc4-bridge-card-bar">
                  <span className="lc4-draft-bar-title">
                    {mcpViewMode === 'preview'
                      ? '✉ 给分身的引荐请求'
                      : `${activePlatformMeta.label} · MCP 接入配置`}
                  </span>
                  <div className="lc4-bridge-mode-toggle">
                    <button
                      type="button"
                      className={mcpViewMode === 'preview' ? 'is-on' : ''}
                      onClick={() => setMcpViewMode('preview')}
                    >
                      示例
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
                  <div className="lc4-boardy-draft-body lc4-card-swap" key={`${mcpTab}-draft`}>
                    <div className="lc4-draft-to-row">
                      <span>发给</span>
                      <div className="lc4-draft-to-pill">
                        <TwinParticleOrb variant="ink" size={18} showRings={false} state="frozen" />
                        <strong>{twinName}</strong>
                        <em>mcp.lokachat.ai</em>
                      </div>
                    </div>

                    <div className="lc4-draft-prose">
                      <p>{activePlatformMeta.draftLead}</p>
                      <p>
                        {activePlatformMeta.draftBodyBefore}
                        <mark className="lc4-bridge-highlight">
                          {activePlatformMeta.highlightPhrase}
                        </mark>
                        {activePlatformMeta.draftBodyAfter}
                      </p>
                      <p>{activePlatformMeta.draftQuestion}</p>
                    </div>

                    <div className="lc4-bridge-card-foot">
                      <span className="lc4-auth-lock-tag">🔒 发出去前先由你确认</span>
                      <span>由 {activePlatformMeta.label} 起草</span>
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
                    document.getElementById('home-twin')?.scrollIntoView({ behavior: 'smooth', block: 'end' });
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
          BAND 6 · BOARDY "MESSAGE ME." CURVED ECOSYSTEM ARC + 4-COL FOOTER
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-white is-closing-band">
        <section className="lc4-home-closing lc4-reveal" data-reveal id="home-message" aria-label="开始对话">
          <h2 className="lc4-message-title">直接告诉我，你想见谁。</h2>
          <p className="lc4-message-sub">说说你正在做的事，剩下的交给你的分身。</p>

          {/* Boardy Signature Curved Ecosystem App Arc */}
          <div className="lc4-app-arc-stage" aria-label="支持的接入方式">
            <div className="lc4-app-arc-glow" aria-hidden="true" />
            <div className="lc4-app-arc-row">
              <button type="button" className="lc4-arc-tile is-pos-1" onClick={onOpenConnect} title="Claude MCP">
                <span className="lc4-arc-glyph">✳</span>
                <small>Claude</small>
              </button>
              <button type="button" className="lc4-arc-tile is-pos-2" onClick={onOpenConnect} title="ChatGPT">
                <span className="lc4-arc-glyph">◎</span>
                <small>ChatGPT</small>
              </button>
              <button type="button" className="lc4-arc-tile is-pos-3" onClick={onOpenConnect} title="Codex">
                <span className="lc4-arc-glyph">&gt;_</span>
                <small>Codex</small>
              </button>
              <button
                type="button"
                className="lc4-arc-tile is-center-orb"
                onClick={onStartRegister}
                title="直接对分身说话"
              >
                <TwinParticleOrb variant="ink" size={44} showRings={false} state="awakening" />
              </button>
              <button type="button" className="lc4-arc-tile is-pos-5" onClick={onOpenConnect} title="Cursor">
                <span className="lc4-arc-glyph">◇</span>
                <small>Cursor</small>
              </button>
              <button type="button" className="lc4-arc-tile is-pos-6" onClick={onOpenConnect} title="Gmail 授权">
                <span className="lc4-arc-glyph">✉</span>
                <small>Gmail</small>
              </button>
              <button type="button" className="lc4-arc-tile is-pos-7" onClick={onOpenConnect} title="日历授权">
                <span className="lc4-arc-glyph">◷</span>
                <small>日历</small>
              </button>
            </div>
          </div>

          <div className="lc4-home-closing-actions">
            <button
              type="button"
              className="lc4-muse-primary-btn lc4-sheen-btn lc4-closing-cta"
              onClick={onStartRegister}
            >
              {isVerified ? '切换角色并找下一位 →' : '免费开始，找第一位引荐 →'}
            </button>
          </div>
        </section>

        {/* Clean Boardy-Style Multi-Column Footer */}
        <footer className="lc4-boardy-footer">
          <div className="lc4-footer-grid">
            <div className="lc4-footer-brand-col">
              <button type="button" className="lc4-footer-brand-btn" onClick={onScrollToTop}>
                <TwinParticleOrb variant="ink" size={24} showRings={false} state="frozen" />
                <strong>LokaChat</strong>
              </button>
              <p>你的个人 AI 分身与双盲引荐网络。</p>
            </div>

            <div className="lc4-footer-col">
              <span>产品</span>
              <a href="#home-world">全球实时网络</a>
              <a href="#home-boardy">引荐方式</a>
              <a href="#home-twin">个人分身与授权</a>
              <a href="#home-mcp">开放 MCP</a>
            </div>

            <div className="lc4-footer-col">
              <span>常用场景</span>
              <button
                type="button"
                onClick={() => onStartScenario('fundraising', SCENARIO_SCRIPTS[0].utterance, SCENARIO_SCRIPTS[0].utterance)}
              >
                找投资人
              </button>
              <button
                type="button"
                onClick={() => onStartScenario('customer', SCENARIO_SCRIPTS[1].utterance, SCENARIO_SCRIPTS[1].utterance)}
              >
                找企业客户
              </button>
              <button
                type="button"
                onClick={() => onStartScenario('talent', SCENARIO_SCRIPTS[2].utterance, SCENARIO_SCRIPTS[2].utterance)}
              >
                找核心人才
              </button>
              <button
                type="button"
                onClick={() => onStartScenario('cofounder', SCENARIO_SCRIPTS[3].utterance, SCENARIO_SCRIPTS[3].utterance)}
              >
                找联合创始人
              </button>
            </div>

            <div className="lc4-footer-col">
              <span>连接与隐私</span>
              <button type="button" onClick={onOpenConnect}>邮箱与日历授权</button>
              <button type="button" onClick={onOpenMemory}>记忆与红线管理</button>
              <button type="button" onClick={onStartRegister}>注册 / 切换角色</button>
            </div>
          </div>

          <div className="lc4-footer-bottom">
            <span>© 2027 LokaChat · 仅在双方同意后引荐</span>
            <span>隐私优先 · 随时撤销授权</span>
          </div>
        </footer>
      </div>
    </div>
  );
};
