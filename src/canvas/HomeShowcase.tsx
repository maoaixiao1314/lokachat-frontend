import React, { useEffect, useRef, useState } from 'react';
import { getMcpEndpointUrl, type ScenarioKey } from './canvasApi';
import { TwinParticleOrb } from './TwinParticleOrb';

export type HomeMcpPlatform = 'claude' | 'codex' | 'chatgpt' | 'cursor';

export interface HomeShowcaseProps {
  twinName: string;
  sessionToken?: string;
  isVerified: boolean;
  onStartScenario: (scenario: ScenarioKey, utterance: string, prompt: string) => void;
  onStartRegister: (opts?: { step?: 1 | 2 | 3; introTab?: 'role' | 'import' }) => void;
  onOpenMemory: () => void;
  onOpenConnect: () => void;
  onSaveDraftMemoryRule?: (rule: string, adding: boolean) => void;
  onCopyText: (text: string, msg: string) => Promise<boolean> | void;
  onScrollToTop: () => void;
}

const INTRO_STEPS = [
  {
    num: '01',
    title: '说清想见谁',
    body: '像发消息给朋友一样，说出你手头的事和标准。',
  },
  {
    num: '02',
    title: '分身匿名摸底',
    body: '双方分身先核对契合度，同意前没人知道你是谁。',
  },
  {
    num: '03',
    title: '双方点头再介绍',
    body: '两边确认后，一封体面的引荐信直达邮箱。',
  },
] as const;

interface PreviewScenario {
  id: ScenarioKey;
  label: string;
  utterance: string;
  phoneAsk: string;
  phoneReply: string;
  phoneFollowup: string;
  peerAnon: string;
  peerName: string;
  peerRole: string;
  peerRegion: string;
  peerEmail: string;
  fitTag: string;
}

const PREVIEW_SCENARIOS: ReadonlyArray<PreviewScenario> = [
  {
    id: 'fundraising',
    label: '找投资人',
    utterance: '我在做 AI 硬件，想认识投过量产项目的领投合伙人',
    phoneAsk: '在做 AI 硬件，想认识近半年投过量产的领投合伙人。',
    phoneReply: '帮你对接了一位北美硬科技领投合伙人，已先聊完 4 轮。',
    phoneFollowup: '他本人愿意直聊吗？',
    peerAnon: '北美硬科技基金领投合伙人',
    peerName: 'Alex Chen',
    peerRole: '领投合伙人 · HardTech Ventures',
    peerRegion: '旧金山湾区',
    peerEmail: 'alex@hardtech.vc',
    fitTag: '合伙人本人直聊 · 近半年有出手',
  },
  {
    id: 'customer',
    label: '找客户',
    utterance: '想认识今年有自动化试点预算的北美制造企业供应链 VP',
    phoneAsk: '想认识 Q2 有产线自动化预算的制造企业供应链 VP。',
    phoneReply: '筛到一位北美制造集团 VP，正在评估产线试点。',
    phoneFollowup: '预算和决策权都确认了？',
    peerAnon: '北美制造集团供应链 VP',
    peerName: 'David Miller',
    peerRole: '供应链副总裁 · Apex Mfg',
    peerRegion: '底特律 · 北美',
    peerEmail: 'd.miller@apexmfg.com',
    fitTag: '自带本季度试点预算 · 直接拍板',
  },
  {
    id: 'cofounder',
    label: '找联创',
    utterance: '想认识有 SaaS 商业化经验、愿意全职共创的联合创始人',
    phoneAsk: '想找擅长 0 到 1 商业化、愿意全职共创的联合创始人。',
    phoneReply: '有位刚完成 B2B 退出的连续创业者，方向高度重合。',
    phoneFollowup: '能先安排双方匿名看看吗？',
    peerAnon: '连续创业者 · 商业化联创',
    peerName: 'Rachel Lin',
    peerRole: '联合创始人 · 前 Northstar COO',
    peerRegion: '新加坡 / 上海',
    peerEmail: 'rachel@northstar.co',
    fitTag: '全职共创 · B2B 从 0 到千万营收',
  },
];

const TWIN_ACCORDION = [
  {
    id: 'memory' as const,
    title: '记住你的标准',
    body: '随口一句「只见能拍板的人」，分身自动记下并在每轮代聊里执行。',
  },
  {
    id: 'boundary' as const,
    title: '守住你的边界',
    body: '双方独立点头前，姓名、公司与邮箱全部锁定，绝不越界报底价。',
  },
  {
    id: 'always' as const,
    title: '全天候替你摸底',
    body: '不用翻名单、不用群发冷邮件，分身在后台先核验 4 轮再交给你拍板。',
  },
] as const;

const MEMORY_PRESETS = [
  { label: '只见决策人', reply: '记住了。以后只帮你筛能直接拍板的决策人。' },
  { label: '不提前报估值', reply: '记住了。在你们真人直聊前，绝不透露估值与底价。' },
  { label: '不要中介', reply: '明白。遇到中介或转手介绍，我会直接替你婉拒。' },
] as const;

const MCP_STEPS = [
  {
    num: '01',
    title: '你的 AI 写出初稿',
    body: '基于长期对话总结你的项目与想见的人，不用重复填表。',
  },
  {
    num: '02',
    title: '由你点头确认',
    body: '任何外联或引荐请求，未经你同意绝不擅自发出。',
  },
  {
    num: '03',
    title: '分身接手促成见面',
    body: '跨圈层匿名核验后，双方同意即在邮箱完成双人暖引荐。',
  },
] as const;

const PLATFORM_ORDER: readonly HomeMcpPlatform[] = ['claude', 'codex', 'chatgpt', 'cursor'];

const MCP_META: Record<
  HomeMcpPlatform,
  { label: string; hint: string; draftGreeting: string; draftBody: string; draftHighlight: string }
> = {
  claude: {
    label: 'Claude',
    hint: '终端执行即可接入 Claude Code 或 Claude Desktop',
    draftGreeting: '你好 LokaChat，我是 Claude，受用户委托发来画像：',
    draftBody: '他正在打造面向工业场景的 AI 硬件，已完成种子轮并进入量产试产阶段。',
    draftHighlight: '硬科技量产领投合伙人',
  },
  codex: {
    label: 'Codex',
    hint: '终端执行即可在本地 Codex CLI 调用找人工具',
    draftGreeting: '你好 LokaChat，我是 Codex，已结合本地仓库整理完画像：',
    draftBody: '团队正在推进具身智能灵巧手量产，核心控制系统已闭环。',
    draftHighlight: '北美制造企业供应链 VP',
  },
  chatgpt: {
    label: 'ChatGPT',
    hint: '在 ChatGPT 连接器中填入 MCP Endpoint 与 Bearer Token',
    draftGreeting: '你好 LokaChat，我是 ChatGPT，代表用户同步近期目标：',
    draftBody: '他正在从 0 到 1 商业化一款企业级 AI 工作流产品，寻求核心伙伴。',
    draftHighlight: '擅长商业化的联合创始人',
  },
  cursor: {
    label: 'Cursor',
    hint: '粘贴到 ~/.cursor/mcp.json 后重启 Cursor 即可生效',
    draftGreeting: '你好 LokaChat，我是 Cursor，已读取项目结构与开发里程碑：',
    draftBody: '产品刚完成 Beta 内测，准备拓展首批北美付费标杆客户。',
    draftHighlight: '自带试点预算的终端企业买方',
  },
};

function buildMcpSnippet(platform: HomeMcpPlatform, endpoint: string, token?: string): string {
  const tk = token || '<YOUR_TOKEN>';
  if (platform === 'claude') {
    return `claude mcp add --transport http lokachat \\\n  "${endpoint}" \\\n  --header "Authorization: Bearer ${tk}"`;
  }
  if (platform === 'codex') {
    return `codex mcp add lokachat --url "${endpoint}" \\\n  --bearer-token "${tk}"`;
  }
  if (platform === 'cursor') {
    return `{\n  "mcpServers": {\n    "lokachat": {\n      "url": "${endpoint}",\n      "headers": { "Authorization": "Bearer ${tk}" }\n    }\n  }\n}`;
  }
  return `Endpoint: ${endpoint}\nAuthorization: Bearer ${tk}`;
}

/* Crisp 1.6px Architectural Vector Icons (ZERO ugly Unicode glyphs!) */
const ShieldOutlineSvg: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z" />
    <path d="m9.5 12.2 1.8 1.8 3.6-3.8" />
  </svg>
);

const LockOutlineSvg: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4" y="11" width="16" height="10" rx="2.5" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

const MailOutlineSvg: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="m4 7 8 6 8-6" />
  </svg>
);

/* Clean Custom Monochrome/Brand Vector Badges for Closing Arc (Boardy-inspired polish!) */
const ArcEcosystemBadges: ReadonlyArray<{
  id: string;
  label: string;
  color: string;
  renderSvg: () => React.ReactNode;
}> = [
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    color: '#11131A',
    renderSvg: () => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 4.5a4 4 0 0 1 3.46 2l2.12 3.68a4 4 0 0 1-1.46 5.46l-3.68 2.12a4 4 0 0 1-5.46-1.46L4.86 12.6a4 4 0 0 1 1.46-5.46L10 5.02A4 4 0 0 1 12 4.5Z" />
        <circle cx="12" cy="12" r="2.2" />
      </svg>
    ),
  },
  {
    id: 'claude',
    label: 'Claude',
    color: '#C96442',
    renderSvg: () => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" />
      </svg>
    ),
  },
  {
    id: 'codex',
    label: 'Codex',
    color: '#4F46E5',
    renderSvg: () => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="m7 8 4 4-4 4" />
        <path d="M13 16h4" />
      </svg>
    ),
  },
  {
    id: 'cursor',
    label: 'Cursor',
    color: '#11131A',
    renderSvg: () => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3 20 7.5v9L12 21 4 16.5v-9L12 3Z" />
        <path d="M12 12 20 7.5M12 12v9M12 12 4 7.5" />
      </svg>
    ),
  },
  {
    id: 'mail',
    label: '工作邮箱',
    color: '#DC2626',
    renderSvg: () => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="5" width="18" height="14" rx="2.5" />
        <path d="m4 7 8 6 8-6" />
      </svg>
    ),
  },
  {
    id: 'calendar',
    label: '日程协同',
    color: '#0E7C5B',
    renderSvg: () => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="5" width="16" height="15" rx="2.5" />
        <path d="M8 3v4M16 3v4M4 10h16" />
      </svg>
    ),
  },
];

export const HomeShowcase: React.FC<HomeShowcaseProps> = ({
  twinName,
  sessionToken,
  isVerified,
  onStartScenario,
  onStartRegister,
  onOpenMemory,
  onOpenConnect,
  onSaveDraftMemoryRule,
  onCopyText,
  onScrollToTop,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Screen 2: Intro process steps + interactive Boardy phone/floating-cards stage
  const [activeStep, setActiveStep] = useState<0 | 1 | 2>(1);
  const [stepPaused, setStepPaused] = useState(false);
  const [scenarioIdx, setScenarioIdx] = useState(0);

  // Screen 3: Meta Muse 3-item hairline accordion + dual-layer floating sheets
  const [twinTab, setTwinTab] = useState<'memory' | 'boundary' | 'always'>('memory');
  const [selectedMemories, setSelectedMemories] = useState<string[]>([
    '只见决策人',
    '不提前报估值',
  ]);
  const [lastMemoryReply, setLastMemoryReply] = useState<string>(MEMORY_PRESETS[1].reply);

  // Screen 4: AI Draft × MCP dual-mode card
  const [mcpTab, setMcpTab] = useState<HomeMcpPlatform>('claude');
  const [mcpCardView, setMcpCardView] = useState<'draft' | 'mcp'>('draft');
  const [copiedFlash, setCopiedFlash] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const activeScenario = PREVIEW_SCENARIOS[scenarioIdx] ?? PREVIEW_SCENARIOS[0];
  const endpoint = getMcpEndpointUrl();
  const hasToken = Boolean(sessionToken && sessionToken.trim().length > 0);
  const mcpSnippet = buildMcpSnippet(mcpTab, endpoint, hasToken ? sessionToken : undefined);
  const activePlatformIdx = Math.max(0, PLATFORM_ORDER.indexOf(mcpTab));

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Gentle auto-cycle on Screen 2 steps unless user interacted
  useEffect(() => {
    if (stepPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const id = window.setInterval(() => {
      setActiveStep((prev) => ((prev + 1) % 3) as 0 | 1 | 2);
    }, 4800);
    return () => window.clearInterval(id);
  }, [stepPaused]);

  // Crisp GPU scroll reveals (never hides above-fold or blocks fast scroll)
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      nodes.forEach((el) => el.classList.add('is-revealed'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
    );
    nodes.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const handleToggleMemoryPill = (label: string, reply: string) => {
    setTwinTab('memory');
    const exists = selectedMemories.includes(label);
    setSelectedMemories((prev) => (exists ? prev.filter((item) => item !== label) : [...prev, label]));
    setLastMemoryReply(exists ? `已取消「${label}」，你可以随时再教我记住。` : reply);
    onSaveDraftMemoryRule?.(label, !exists);
  };

  const handleMcpCopy = async () => {
    if (!hasToken) {
      onStartRegister({ step: 1 });
      return;
    }
    const ok = await onCopyText(mcpSnippet, `已复制 ${MCP_META[mcpTab].label} 配置`);
    if (ok !== false) {
      setCopiedFlash(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedFlash(false), 1800);
    }
  };

  const isUnlockedStep = activeStep === 2;

  return (
    <div ref={rootRef} className="lc4-home-showcase notranslate" translate="no">
      {/* ══════════════════════════════════════════════════════════════
          SCREEN 2 · 一次引荐，如何发生（Boardy 手机主视窗 × 双层立体浮卡）
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-white">
        <section
          className="lc4-home-section lc4-luxury-section"
          id="home-boardy"
          aria-labelledby="home-boardy-h"
        >
          <div className="lc4-luxury-split lc4-reveal" data-reveal>
            <div className="lc4-luxury-left">
              <h2 id="home-boardy-h" className="lc4-h2-monument">
                一次引荐，
                <br />
                如何发生。
              </h2>
              <p className="lc4-sub-monument">
                不群发、不打扰，双方分身先谈拢再见面。
              </p>

              <div className="lc4-clean-steps" role="tablist" aria-label="引荐三步流程">
                {INTRO_STEPS.map((st, idx) => {
                  const isActive = activeStep === idx;
                  return (
                    <button
                      key={st.num}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`lc4-how-step-row ${isActive ? 'is-active' : ''}`}
                      onClick={() => {
                        setStepPaused(true);
                        setActiveStep(idx as 0 | 1 | 2);
                      }}
                    >
                      <span className="lc4-how-step-num">{st.num}</span>
                      <span className="lc4-how-step-copy">
                        <strong>{st.title}</strong>
                        <span>{st.body}</span>
                      </span>
                      {isActive && (
                        <span
                          className="lc4-step-progress-bar"
                          key={`${activeStep}-${stepPaused ? 'p' : 'a'}`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Boardy-inspired Phone Frame + Dual Layered Floating Cards */}
            <div className="lc4-luxury-right">
              <div className="lc4-boardy-stage-wrap">
                <div className="lc4-stage-scene-bar" role="tablist" aria-label="切换找人场景">
                  {PREVIEW_SCENARIOS.map((sc, idx) => (
                    <button
                      key={sc.id}
                      type="button"
                      role="tab"
                      aria-selected={scenarioIdx === idx}
                      className={`lc4-stage-scene-pill ${scenarioIdx === idx ? 'is-active' : ''}`}
                      onClick={() => {
                        setScenarioIdx(idx);
                        setStepPaused(true);
                        setActiveStep(1);
                      }}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>

                <div className="lc4-boardy-composition" key={activeScenario.id}>
                  {/* Sculpted Phone Viewport */}
                  <div className="lc4-phone-shell" aria-label="分身对话预览">
                    <div className="lc4-phone-notch" aria-hidden="true" />
                    <div className="lc4-phone-head">
                      <TwinParticleOrb
                        variant="ink"
                        size={30}
                        showRings={false}
                        state={activeStep === 1 ? 'thinking' : 'idle'}
                      />
                      <strong>{twinName} ›</strong>
                    </div>
                    <div className="lc4-phone-time">今天 14:18</div>
                    <div className="lc4-phone-chat">
                      <div className="lc4-phone-msg is-user">{activeScenario.phoneAsk}</div>
                      <div className="lc4-phone-msg is-twin">{activeScenario.phoneReply}</div>
                      <div className="lc4-phone-msg is-user is-short">{activeScenario.phoneFollowup}</div>
                      <div className="lc4-phone-typing" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </div>
                    </div>
                    <div className="lc4-phone-composer" aria-hidden="true">
                      <span>说说你想认识谁</span>
                      <span className="lc4-phone-send">↑</span>
                    </div>
                  </div>

                  {/* Overlapping Floating Card 1: Your Ask */}
                  <div className={`lc4-float-card is-ask ${activeStep === 0 ? 'is-focused' : ''}`}>
                    <div className="lc4-float-head">
                      <span className="lc4-float-av is-indigo">我</span>
                      <div>
                        <strong>你的需求</strong>
                        <span>今天 14:16</span>
                      </div>
                    </div>
                    <p className="lc4-float-copy">{activeScenario.phoneAsk}</p>
                    <div className="lc4-float-foot">✓ 已发送给分身</div>
                  </div>

                  {/* Overlapping Floating Card 2: Interactive Double-Blind Candidate Card */}
                  <div
                    className={`lc4-float-card is-match ${activeStep >= 1 ? 'is-focused' : ''} ${
                      isUnlockedStep ? 'is-unlocked' : ''
                    }`}
                  >
                    <div className="lc4-float-match-top">
                      <span className={`lc4-float-av ${isUnlockedStep ? 'is-emerald' : 'is-slate'}`}>
                        {isUnlockedStep ? activeScenario.peerName.slice(0, 1) : '匿'}
                      </span>
                      <div className="lc4-float-match-id">
                        <strong>{isUnlockedStep ? activeScenario.peerName : activeScenario.peerAnon}</strong>
                        <span>{isUnlockedStep ? activeScenario.peerRole : activeScenario.fitTag}</span>
                      </div>
                    </div>

                    <div className="lc4-float-kv">
                      <span>所在地区</span>
                      <strong>{activeScenario.peerRegion}</strong>
                    </div>
                    <div className="lc4-float-kv">
                      <span>双盲状态</span>
                      <strong className={isUnlockedStep ? 'is-emerald-txt' : ''}>
                        {isUnlockedStep ? activeScenario.peerEmail : '双方独立同意后解锁'}
                      </strong>
                    </div>

                    <div className="lc4-float-actions">
                      <button
                        type="button"
                        className={`lc4-float-toggle-btn ${isUnlockedStep ? 'is-unlocked' : ''}`}
                        onClick={() => {
                          setStepPaused(true);
                          setActiveStep((s) => (s === 2 ? 1 : 2));
                        }}
                      >
                        {isUnlockedStep ? '✓ 双方已同意 · 引荐信已发' : '点击模拟双方同意'}
                      </button>
                      <button
                        type="button"
                        className="lc4-float-go-btn"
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
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          SCREEN 3 · 越懂你，越准（Meta Muse 同款柔瓷双层展示舞台）
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-tint">
        <section
          className="lc4-home-section lc4-luxury-section"
          id="home-twin"
          aria-labelledby="home-twin-h"
        >
          <div className="lc4-luxury-split lc4-reveal" data-reveal>
            <div className="lc4-luxury-left">
              <h2 id="home-twin-h" className="lc4-h2-monument">
                越懂你，越准。
              </h2>
              <p className="lc4-sub-monument">
                随时一句自然语言，改偏好、设底线，把繁琐筛选交给分身。
              </p>

              <div className="lc4-muse-accordion lc4-clean-acc" role="tablist" aria-label="分身核心能力">
                {TWIN_ACCORDION.map((item) => {
                  const isOpen = twinTab === item.id;
                  return (
                    <div key={item.id} className={`lc4-acc-item-block ${isOpen ? 'is-open' : ''}`}>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={isOpen}
                        className="lc4-acc-trigger"
                        onClick={() => setTwinTab(item.id)}
                      >
                        <span>{item.title}</span>
                        <span className="lc4-acc-plus" aria-hidden="true">
                          {isOpen ? '−' : '+'}
                        </span>
                      </button>
                      {isOpen && (
                        <div className="lc4-acc-body">
                          <p>{item.body}</p>
                          {item.id === 'memory' && (
                            <button
                              type="button"
                              className="lc4-acc-link"
                              onClick={onOpenMemory}
                            >
                              <span className="lc4-acc-link-circle" aria-hidden="true">›</span>
                              <span>打开分身记忆抽屉</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Authentic Meta Muse Rounded Cool-Porcelain Dual-Layer Stage */}
            <div className="lc4-luxury-right">
              <div className={`lc4-muse-stage-canvas is-focus-${twinTab}`}>
                {/* Back Right Layered Sheet: Masked Privacy Card & Guardrails */}
                <div
                  className={`lc4-muse-sheet-back ${twinTab === 'boundary' ? 'is-front' : ''}`}
                  onClick={() => setTwinTab('boundary')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setTwinTab('boundary');
                    }
                  }}
                >
                  <div className="lc4-back-sheet-head">
                    <span className="lc4-back-shield-badge">
                      <ShieldOutlineSvg size={16} />
                    </span>
                    <div>
                      <strong>对外脱敏名片</strong>
                      <span>同意前自动隐藏</span>
                    </div>
                  </div>

                  <div className="lc4-back-blur-box">
                    <div className="lc4-back-blur-row">
                      <span>真实姓名</span>
                      <span className="lc4-blur-bar is-md" />
                    </div>
                    <div className="lc4-back-blur-row">
                      <span>工作邮箱</span>
                      <span className="lc4-blur-bar is-lg" />
                    </div>
                    <div className="lc4-back-blur-row">
                      <span>底价 / 估值</span>
                      <strong className="lc4-back-lock-tag">
                        <LockOutlineSvg size={11} /> 拦截保护
                      </strong>
                    </div>
                  </div>

                  <div className="lc4-back-rules">
                    <div className="lc4-back-rule-line">✓ 仅展示方向与核验重合点</div>
                    <div className="lc4-back-rule-line">✓ 双方独立点头才解锁联络</div>
                  </div>
                </div>

                {/* Front Left Layered Sheet: Meta Muse Floating Chat Window */}
                <div
                  className={`lc4-muse-sheet-front ${twinTab === 'boundary' ? 'is-receded' : ''}`}
                >
                  <div className="lc4-muse-sheet-avatar">
                    <TwinParticleOrb
                      variant="ink"
                      size={46}
                      showRings={false}
                      state={twinTab === 'always' ? 'thinking' : 'idle'}
                    />
                    <span>{twinName}</span>
                  </div>

                  <div className="lc4-muse-sheet-reply">{lastMemoryReply}</div>

                  {/* Embedded Interactive Memory Card (just like Muse's embedded form card!) */}
                  <div className="lc4-muse-embed-card">
                    <div className="lc4-muse-embed-head">
                      <span>长期偏好与底线</span>
                      <strong>{selectedMemories.length} / 3 生效中</strong>
                    </div>
                    <div className="lc4-muse-embed-pills">
                      {MEMORY_PRESETS.map((preset) => {
                        const on = selectedMemories.includes(preset.label);
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            aria-pressed={on}
                            className={`lc4-muse-mem-pill ${on ? 'is-on' : ''}`}
                            onClick={() => handleToggleMemoryPill(preset.label, preset.reply)}
                          >
                            <span>{on ? '✓' : '+'}</span>
                            <span>{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    {twinTab === 'always' && (
                      <div className="lc4-muse-auto-strip">
                        <i className="lc4-status-dot is-emerald" aria-hidden="true" />
                        <span>后台正在按你的标准跨圈层筛选 · 每周最多 3 位</span>
                      </div>
                    )}
                  </div>

                  {/* Authentic Meta Muse Mini Floating Composer (+ input ↑) */}
                  <button
                    type="button"
                    className="lc4-muse-sheet-composer"
                    onClick={onOpenMemory}
                  >
                    <span className="lc4-sheet-plus" aria-hidden="true">+</span>
                    <span className="lc4-sheet-placeholder">补一句新偏好或底线…</span>
                    <span className="lc4-sheet-send" aria-hidden="true">↑</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          SCREEN 4 · 你的 AI 懂你，我来找人（Boardy 草稿 × MCP 双视角 + 生态弧线收口）
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-white">
        <section
          className="lc4-home-section lc4-luxury-section"
          id="home-mcp"
          aria-labelledby="home-mcp-h"
        >
          <div className="lc4-luxury-split lc4-reveal" data-reveal>
            <div className="lc4-luxury-left">
              <h2 id="home-mcp-h" className="lc4-h2-monument">
                你的 AI 懂你，
                <br />
                我来找人。
              </h2>
              <p className="lc4-sub-monument">
                把你在 Claude、Codex、ChatGPT 或 Cursor 里的积累直接带给分身。
              </p>

              <div className="lc4-clean-steps lc4-mcp-steps">
                {MCP_STEPS.map((st) => (
                  <div key={st.num} className="lc4-how-step-row is-static">
                    <span className="lc4-how-step-num">{st.num}</span>
                    <span className="lc4-how-step-copy">
                      <strong>{st.title}</strong>
                      <span>{st.body}</span>
                    </span>
                  </div>
                ))}
              </div>

              <div className="lc4-clean-cta-row">
                <button
                  type="button"
                  className={`lc4-muse-primary-btn lc4-sheen-btn ${copiedFlash ? 'is-copied-emerald' : ''}`}
                  onClick={handleMcpCopy}
                >
                  {copiedFlash
                    ? '已复制配置 ✓'
                    : hasToken
                      ? `复制 ${MCP_META[mcpTab].label} 配置`
                      : '登录后获取密钥 →'}
                </button>
                <button
                  type="button"
                  className="lc4-clean-secondary-btn"
                  onClick={() => {
                    if (isVerified) {
                      onOpenConnect();
                    } else {
                      onStartRegister({ step: 2, introTab: 'import' });
                    }
                  }}
                >
                  导入 AI 画像 →
                </button>
              </div>
            </div>

            <div className="lc4-luxury-right">
              <div className="lc4-mcp-clean-stack">
                <div
                  className="lc4-platform-pill-bar is-sliding"
                  role="tablist"
                  aria-label="选择 AI 平台"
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
                      {MCP_META[id].label}
                    </button>
                  ))}
                </div>

                {/* Boardy-Crafted Dual-View Card: Human Draft Preview <-> MCP Config */}
                <div className="lc4-boardy-draft-card">
                  <div className="lc4-draft-card-bar">
                    <span className="lc4-draft-bar-title">
                      <MailOutlineSvg size={14} />
                      <span>给 LokaChat 分身的引荐画像</span>
                    </span>
                    <div className="lc4-draft-mode-switch" role="tablist" aria-label="切换预览模式">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mcpCardView === 'draft'}
                        className={mcpCardView === 'draft' ? 'is-active' : ''}
                        onClick={() => setMcpCardView('draft')}
                      >
                        协作草稿
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mcpCardView === 'mcp'}
                        className={mcpCardView === 'mcp' ? 'is-active' : ''}
                        onClick={() => setMcpCardView('mcp')}
                      >
                        MCP 命令
                      </button>
                    </div>
                  </div>

                  {mcpCardView === 'draft' ? (
                    <div className="lc4-draft-body" key={`draft-${mcpTab}`}>
                      <div className="lc4-draft-to-row">
                        <span>发给</span>
                        <span className="lc4-draft-to-chip">LokaChat · 个人分身</span>
                      </div>
                      <p className="lc4-draft-line">{MCP_META[mcpTab].draftGreeting}</p>
                      <p className="lc4-draft-line">{MCP_META[mcpTab].draftBody}</p>
                      <p className="lc4-draft-line">
                        他目前最希望结识{' '}
                        <mark className="lc4-draft-highlight">{MCP_META[mcpTab].draftHighlight}</mark>
                        ，方便先帮他匿名摸底并安排双盲引荐吗？
                      </p>
                    </div>
                  ) : (
                    <div className="lc4-draft-mcp-body" key={`mcp-${mcpTab}`}>
                      <p className="lc4-mcp-inline-hint">{MCP_META[mcpTab].hint}</p>
                      <pre className="lc4-mcp-preview-code">
                        <code>{mcpSnippet}</code>
                      </pre>
                    </div>
                  )}

                  <div className="lc4-draft-foot">
                    <span className="lc4-draft-lock">
                      <LockOutlineSvg size={13} />
                      <span>发出前先由你确认</span>
                    </span>
                    <button
                      type="button"
                      className="lc4-mcp-foot-link"
                      onClick={() => {
                        if (isVerified) onOpenConnect();
                        else onStartRegister({ step: 1 });
                      }}
                    >
                      连接与授权设置 ›
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Iconic Boardy-Style Closing Band with Vector Ecosystem Arc */}
          <div className="lc4-closing-finale lc4-reveal" data-reveal>
            <h3 className="lc4-closing-title">准备好见第一位了吗？</h3>
            <p className="lc4-closing-sub">说清你想见谁，剩下的交给分身。</p>

            <div className="lc4-ecosystem-arc" aria-label="支持接入的 AI 与协同工具">
              <svg className="lc4-arc-track" viewBox="0 0 640 110" fill="none" aria-hidden="true">
                <path
                  d="M 42 22 Q 320 124 598 22"
                  stroke="rgba(17, 19, 26, 0.14)"
                  strokeWidth="1.2"
                  strokeDasharray="4 6"
                />
              </svg>
              <div className="lc4-arc-badges">
                {ArcEcosystemBadges.map((b, idx) => (
                  <span
                    key={b.id}
                    className={`lc4-arc-badge is-pos-${idx}`}
                    style={{ color: b.color }}
                    title={b.label}
                    aria-label={b.label}
                  >
                    {b.renderSvg()}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="lc4-muse-primary-btn lc4-closing-cta lc4-sheen-btn"
              onClick={() => {
                if (isVerified) {
                  onScrollToTop();
                } else {
                  onStartRegister({ step: 1 });
                }
              }}
            >
              {isVerified ? '回到顶部，开始找人 →' : '免费开始 →'}
            </button>
          </div>
        </section>
      </div>

      {/* ── Ultra-Clean Single-Line Footer ── */}
      <footer className="lc4-home-footer">
        <div className="lc4-home-footer-inner">
          <button
            type="button"
            className="lc4-footer-logo-link"
            onClick={onScrollToTop}
          >
            LokaChat
          </button>

          <div className="lc4-footer-links">
            <button
              type="button"
              onClick={() =>
                document.getElementById('home-boardy')?.scrollIntoView({ behavior: 'smooth' })
              }
            >
              引荐方式
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('home-twin')?.scrollIntoView({ behavior: 'smooth' })
              }
            >
              个人分身
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('home-mcp')?.scrollIntoView({ behavior: 'smooth' })
              }
            >
              连接 AI
            </button>
          </div>

          <span className="lc4-footer-note">双盲引荐 · 随时退出</span>
        </div>
      </footer>
    </div>
  );
};
