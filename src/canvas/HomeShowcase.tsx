import React, { useState } from 'react';
import { AIProfileImporter, type ImportedAiProfile } from './AIProfileImporter';
import { getMcpEndpointUrl, type ScenarioKey } from './canvasApi';
import { TwinParticleOrb } from './TwinParticleOrb';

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
}> = [
  {
    id: 'memory',
    title: '懂你，聊两句就能记住',
    body: '像给身边助手交代事情一样，直接说「只见能拍板的人」或「别提前报估值」。它会自然记下来，你随时能改，也能让它忘掉。',
  },
  {
    id: 'privacy',
    title: '重要动作前，一定会先问过你',
    body: '在公开你的真实姓名、公司和邮箱之前，分身会先私下把关。只有你和对方都点头，才会正式引荐。',
  },
  {
    id: 'import',
    title: '接住你在其他 AI 里聊过的背景',
    body: '不用每次重新自我介绍。把 Claude、Codex 或 ChatGPT 里最懂你的那段背景带过来，分身十几秒就能认识你。',
  },
  {
    id: 'skills',
    title: '一个分身，慢慢接手更多事',
    body: '今天先替你跨圈找对的人；接下来约时间、发跟进，都会从同一个对话框里自然长出来。',
  },
];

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
    title: '分身先帮你确认合不合适',
    body: '它会先和对方分身私下聊清楚需求与意愿。在这之前，没人知道你是谁。',
  },
  {
    num: '03',
    title: '你们都点头，我来引荐',
    body: '两边都说可以见，一封体面的双人引荐信就会直接发到你们邮箱。',
  },
];

const QUICK_SCENARIOS: ReadonlyArray<{
  id: ScenarioKey;
  label: string;
  utterance: string;
}> = [
  { id: 'fundraising', label: '找领投投资人', utterance: '我在做 AI 硬件，想认识近半年真的投过量产项目的领投合伙人' },
  { id: 'customer', label: '找企业买方', utterance: '想认识有试点预算的北美制造企业供应链负责人' },
  { id: 'talent', label: '找核心人才', utterance: '想找一位没挂简历、带过模型推理落地的一线 CTO' },
  { id: 'cofounder', label: '找联合创始人', utterance: '想认识有 SaaS 商业化经验、愿意一起从 0 到 1 的联合创始人' },
  { id: 'acquisition', label: '找并购买方', utterance: '想认识关注工业软件标的、自有资金池的战略并购买方' },
  { id: 'expert', label: '找一线操盘手', utterance: '想请教带过百万台消费硬件量产交付的一线负责人' },
];

const MCP_PLATFORMS: Record<
  HomeMcpPlatform,
  {
    label: string;
    pathHint: string;
    ctaLabel: string;
    highlightPhrase: string;
    draftLine1: string;
    draftLine2Prefix: string;
    draftLine2Suffix: string;
    draftLine3: string;
  }
> = {
  claude: {
    label: 'Claude',
    pathHint: '在终端执行（Claude Code），或粘贴到 Claude Desktop → Settings → Developer → Edit Config',
    ctaLabel: '在 Claude 中接入',
    highlightPhrase: '投过硬科技量产的领投合伙人',
    draftLine1: '我刚在 Claude 里帮你梳理完这轮融资材料，直接替你把需求转给 LokaChat 分身了。',
    draftLine2Prefix: '你想认识 ',
    draftLine2Suffix: '，最好能本人直聊，不经过融资中介。',
    draftLine3: '我会先隐去你的公司和估值预期，确认双方都愿意见面后再把引荐信发给你。',
  },
  codex: {
    label: 'Codex',
    pathHint: '在终端执行下方两行命令（通过环境变量传入你的个人密钥）',
    ctaLabel: '在 Codex 中接入',
    highlightPhrase: '有试点预算的制造企业 VP',
    draftLine1: '写代码时顺手对 Codex 说一声，它就能通过 MCP 把找人任务交给你的分身。',
    draftLine2Prefix: '帮你寻找 ',
    draftLine2Suffix: '，先确认对方今年是否真的在看产线自动化方案。',
    draftLine3: '分身在后台替你聊完再汇报，不打断你手头的开发节奏。',
  },
  chatgpt: {
    label: 'ChatGPT',
    pathHint: '打开 ChatGPT → Settings → Connectors（需开启 Developer mode）分别填入以下两项',
    ctaLabel: '在 ChatGPT 中接入',
    highlightPhrase: '有 0–1 商业化经验的联合创始人',
    draftLine1: '我在 ChatGPT 里已经知道你正在做的方向和长板，不用你再写一遍自我介绍。',
    draftLine2Prefix: '准备帮你找一位 ',
    draftLine2Suffix: '，能和你互补产品与商业落地。',
    draftLine3: '先由你的分身私下聊一轮，合拍了再由你决定要不要交换邮箱。',
  },
  cursor: {
    label: 'Cursor',
    pathHint: '粘贴到项目的 .cursor/mcp.json（或全局 ~/.cursor/mcp.json）保存即生效',
    ctaLabel: '在 Cursor 中接入',
    highlightPhrase: '没挂简历的 AI 推理架构师',
    draftLine1: '在 Cursor 里改完核心模块，发现缺一位懂底层推理优化的伙伴，直接开口就行。',
    draftLine2Prefix: '已把需求发给你的分身，定向寻找 ',
    draftLine2Suffix: '。',
    draftLine3: '分身先替你匿名摸清意向与空档期，双方点头后再安排正式认识。',
  },
};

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
  const [activeMuseIdx, setActiveMuseIdx] = useState(0);
  const [activeBoardyStep, setActiveBoardyStep] = useState(0);
  const [mcpTab, setMcpTab] = useState<HomeMcpPlatform>('claude');
  const [mcpViewMode, setMcpViewMode] = useState<'preview' | 'config'>('preview');
  const [showImportDrawer, setShowImportDrawer] = useState(false);

  const endpoint = getMcpEndpointUrl();
  const hasToken = isVerified && Boolean(sessionToken);
  const realToken = hasToken ? (sessionToken as string) : '<YOUR_TOKEN>';
  const maskedToken = hasToken
    ? `${realToken.slice(0, 6)}••••${realToken.slice(-4)}`
    : '<YOUR_TOKEN>';

  const displaySnippet = buildMcpSnippet(mcpTab, endpoint, maskedToken);
  const copySnippet = buildMcpSnippet(mcpTab, endpoint, realToken);
  const activePlatformMeta = MCP_PLATFORMS[mcpTab];

  const handlePrimaryMcpAction = () => {
    if (mcpViewMode === 'preview') {
      setMcpViewMode('config');
      if (hasToken && mcpTab !== 'chatgpt') {
        void onCopyText(copySnippet, `已复制 ${activePlatformMeta.label} 接入配置`);
      }
      return;
    }
    if (!hasToken) {
      onOpenBindContact();
      return;
    }
    if (mcpTab === 'chatgpt') {
      void onCopyText(realToken, '已复制 Bearer Token，请与 Connector URL 一起填入 ChatGPT');
      return;
    }
    void onCopyText(copySnippet, `已复制 ${activePlatformMeta.label} 接入配置`);
  };

  const activeFeature = MUSE_FEATURES[activeMuseIdx];

  return (
    <div className="lc4-home-showcase" id="home-overview">
      {/* ══════════════════════════════════════════════════════════════
          SECTION 1 · META MUSE STYLE:
          Left 4 hairline accordion rows (- / +) + Right live product canvas
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-white">
        <section className="lc4-home-section lc4-muse-section" id="home-twin" aria-labelledby="home-twin-h">
          <div className="lc4-muse-header">
            <h2 id="home-twin-h">把找人前的琐事，交给分身。</h2>
            <p>
              它会慢慢记住你在做什么、想认识谁，以及绝不提前透露的事。像跟朋友发消息一样交代清楚，剩下的由它先替你出面。
            </p>
            <div className="lc4-muse-header-cta">
              <button
                type="button"
                className="lc4-muse-primary-btn"
                onClick={isVerified ? onOpenMemory : onStartRegister}
              >
                {isVerified ? '看看分身记住了什么' : '建立我的分身'}
              </button>
            </div>
          </div>

          <div className="lc4-muse-split">
            {/* Left: Clean hairline accordion (Meta Muse signature) */}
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
                      <span className="lc4-muse-acc-icon" aria-hidden="true">
                        {isOpen ? '−' : '+'}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="lc4-muse-acc-body">
                        <p>{item.body}</p>
                        {item.id === 'memory' && (
                          <button type="button" className="lc4-muse-circle-link" onClick={onOpenMemory}>
                            <span className="lc4-circle-arrow" aria-hidden="true">›</span>
                            <span>打开分身记忆</span>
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

            {/* Right: Meta Muse soft porcelain rounded product stage */}
            <div className="lc4-muse-stage" aria-live="polite">
              {activeFeature.id === 'memory' && (
                <div className="lc4-stage-chat-frame">
                  <div className="lc4-stage-twin-head">
                    <TwinParticleOrb size={42} state="idle" />
                    <span>{twinName}</span>
                  </div>
                  <div className="lc4-stage-bubbles">
                    <div className="lc4-stage-bubble is-user">
                      记住两条：只见能直接拍板的人，聊投资人时先别提估值。
                    </div>
                    <div className="lc4-stage-bubble is-twin">
                      记好了。以后替你先聊时，我都会守住这两条。
                    </div>
                    <div className="lc4-stage-receipt">
                      <span className="lc4-stage-receipt-tag is-green">✓ 已记住偏好 · 只见决策人</span>
                      <span className="lc4-stage-receipt-tag is-amber">⊘ 已设底线 · 不提前报估值</span>
                    </div>
                  </div>
                  <div className="lc4-stage-composer" onClick={onScrollToTop} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onScrollToTop()}>
                    <span className="lc4-stage-plus">+</span>
                    <span className="lc4-stage-placeholder">继续教它记住一件事，或开始找人…</span>
                    <span className="lc4-stage-send">↑</span>
                  </div>
                </div>
              )}

              {activeFeature.id === 'privacy' && (
                <div className="lc4-stage-trust-card">
                  <div className="lc4-stage-lock-icon" aria-hidden="true">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                      <path d="M12 2L4.5 5.2v5.3c0 4.9 3.2 9.4 7.5 10.9 4.3-1.5 7.5-6 7.5-10.9V5.2L12 2Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                      <rect x="9.5" y="10.5" width="5" height="4.2" rx="1" fill="currentColor" />
                      <path d="M10.5 10.5V9.2a1.5 1.5 0 0 1 3 0v1.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </div>
                  <strong>双方点头前，你的身份全程保密</strong>
                  <div className="lc4-stage-trust-rows">
                    <div className="lc4-stage-trust-row">
                      <span>真实姓名与公司</span>
                      <em>已隐藏</em>
                    </div>
                    <div className="lc4-stage-trust-row">
                      <span>工作邮箱</span>
                      <em>双方同意后解锁</em>
                    </div>
                    <div className="lc4-stage-trust-row">
                      <span>估值与底价红线</span>
                      <em>绝不对外透露</em>
                    </div>
                  </div>
                  <div className="lc4-stage-trust-actions">
                    <button type="button" className="lc4-stage-blue-btn" onClick={onStartRegister}>
                      同意这次引荐
                    </button>
                    <button type="button" className="lc4-stage-ghost-btn" onClick={onScrollToTop}>
                      先换一位
                    </button>
                  </div>
                </div>
              )}

              {activeFeature.id === 'import' && (
                <div className="lc4-stage-import-card">
                  <div className="lc4-stage-import-pills">
                    <span className="is-on">Claude</span>
                    <span>Codex</span>
                    <span>ChatGPT</span>
                  </div>
                  <div className="lc4-stage-import-note">
                    <small>从你常用 AI 带入的背景摘要</small>
                    <p>「正在做 AI 硬件产品，已完成小批量试产。近三个月重点找能拍板的北美渠道买方与硬科技领投合伙人。」</p>
                  </div>
                  <div className="lc4-stage-import-foot">
                    <span>✓ 仅保存为你自己可见的分身记忆</span>
                    <button
                      type="button"
                      className="lc4-stage-mini-blue"
                      onClick={() => setShowImportDrawer(true)}
                    >
                      立即导入
                    </button>
                  </div>
                </div>
              )}

              {activeFeature.id === 'skills' && (
                <div className="lc4-stage-chat-frame">
                  <div className="lc4-stage-twin-head">
                    <TwinParticleOrb size={42} state="idle" />
                    <span>{twinName} · 能力插槽</span>
                  </div>
                  <div className="lc4-stage-skills-list">
                    <div className="lc4-stage-skill-item is-active">
                      <div>
                        <strong>跨圈找对的人</strong>
                        <span>私下先聊 4 轮，双方点头再引荐</span>
                      </div>
                      <em>已开启</em>
                    </div>
                    <div className="lc4-stage-skill-item">
                      <div>
                        <strong>邮件自动约时间</strong>
                        <span>引荐成功后，自动协调双方空档</span>
                      </div>
                      <em>即将上线</em>
                    </div>
                    <div className="lc4-stage-skill-item">
                      <div>
                        <strong>长期记忆与跟进</strong>
                        <span>持续记住你的近况与筛选标准</span>
                      </div>
                      <em>已开启</em>
                    </div>
                  </div>
                </div>
              )}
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
          SECTION 2 · BOARDY STYLE:
          Left Giant Headline + 01/02/03 blue-line steps
          Right Real Phone Chat + Floating Ask & Match Cards
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-tint">
        <section className="lc4-home-section lc4-boardy-section" id="home-boardy" aria-labelledby="home-boardy-h">
          <div className="lc4-boardy-split">
            <div className="lc4-boardy-left">
              <h2 id="home-boardy-h" className="lc4-boardy-display">
                一次引荐，
                <br />
                怎么发生。
              </h2>

              <div className="lc4-boardy-steps" role="tablist" aria-label="引荐步骤">
                {BOARDY_STEPS.map((step, idx) => {
                  const isActive = activeBoardyStep === idx;
                  return (
                    <button
                      key={step.num}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`lc4-boardy-step-row ${isActive ? 'is-active' : ''}`}
                      onClick={() => setActiveBoardyStep(idx)}
                    >
                      <span className="lc4-boardy-step-num">{step.num}</span>
                      <div className="lc4-boardy-step-copy">
                        <strong>{step.title}</strong>
                        <p>{step.body}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lc4-boardy-quick-row">
                <span className="lc4-boardy-quick-lbl">或者直接选一类人试试：</span>
                <div className="lc4-boardy-quick-pills">
                  {QUICK_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      className="lc4-boardy-quick-pill"
                      onClick={() => onStartScenario(sc.id, sc.utterance, sc.utterance)}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Boardy-style Phone UI + Floating Ask & Match Cards */}
            <div className="lc4-boardy-visual" aria-live="polite">
              <div className="lc4-phone-mockup">
                <div className="lc4-phone-notch" aria-hidden="true" />
                <div className="lc4-phone-head">
                  <TwinParticleOrb size={34} state={activeBoardyStep === 1 ? 'thinking' : 'idle'} />
                  <strong>{twinName} ›</strong>
                  <time>今天 14:18</time>
                </div>

                <div className="lc4-phone-thread">
                  <div className="lc4-phone-msg is-me">
                    我在做 AI 硬件，想认识近半年真的投过量产项目的合伙人
                  </div>
                  <div className="lc4-phone-msg is-ai">
                    明白。我先去圈外找一找，帮你们各自的分身私下聊一轮再告诉你。
                  </div>
                  {activeBoardyStep >= 1 && (
                    <div className="lc4-phone-msg is-ai">
                      找到一位北美硬科技基金合伙人，本人直聊上会，刚确认过他这个季度就在看量产硬件。
                    </div>
                  )}
                  {activeBoardyStep === 2 && (
                    <>
                      <div className="lc4-phone-msg is-me">
                        挺合适的，可以帮我们引荐吗？
                      </div>
                      <div className="lc4-phone-msg is-ai">
                        对方也点头了。双人引荐信刚发到你们邮箱。
                      </div>
                    </>
                  )}
                </div>

                <div className="lc4-phone-input">
                  <span>说说你正在做什么</span>
                  <i aria-hidden="true">↑</i>
                </div>
              </div>

              {/* Floating Card 1: Your ask (Boardy signature overlay) */}
              <div className={`lc4-float-card is-ask ${activeBoardyStep === 0 ? 'is-focus' : ''}`}>
                <div className="lc4-float-card-head">
                  <span className="lc4-float-avatar">你</span>
                  <div>
                    <strong>你的需求</strong>
                    <time>刚刚</time>
                  </div>
                </div>
                <p>正在做 AI 硬件，想找投过量产的领投合伙人聊聊，不要中介。</p>
                <span className="lc4-float-status">✓ 已交给分身</span>
              </div>

              {/* Floating Card 2: Match / Double opt-in status */}
              <div className={`lc4-float-card is-match ${activeBoardyStep >= 1 ? 'is-focus' : ''}`}>
                <div className="lc4-float-card-head">
                  <span className="lc4-float-avatar is-match-av">
                    {activeBoardyStep === 2 ? 'A' : '?'}
                  </span>
                  <div>
                    <strong>{activeBoardyStep === 2 ? 'Alex Chen' : '北美硬科技基金合伙人'}</strong>
                    <time>{activeBoardyStep === 2 ? '已互换邮箱' : '匿名核验中'}</time>
                  </div>
                </div>
                <div className="lc4-float-kv">
                  <span>关注方向</span>
                  <strong>AI 硬件量产</strong>
                </div>
                <div className="lc4-float-kv">
                  <span>沟通方式</span>
                  <strong>合伙人本人直聊</strong>
                </div>
                <span className={`lc4-float-status ${activeBoardyStep === 2 ? 'is-done' : ''}`}>
                  {activeBoardyStep === 2 ? '✓ 双方已同意 · 引荐信已发出' : '••• 正在确认双方都合适'}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          SECTION 3 · BOARDY "YOUR AI KNOWS YOU. I KNOW PEOPLE." + OPEN MCP
          Left Giant Headline + 01/02/03 steps
          Right Platform Toggle Pill + Live Readable Preview / MCP Config + Blue CTA
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-white">
        <section className="lc4-home-section lc4-boardy-section" id="home-mcp" aria-labelledby="home-mcp-h">
          <div className="lc4-boardy-split is-ai-bridge">
            <div className="lc4-boardy-left">
              <h2 id="home-mcp-h" className="lc4-boardy-display">
                你的 AI 懂你。
                <br />
                我认识对的人。
              </h2>
              <p className="lc4-boardy-sub">
                在 Claude、Codex、ChatGPT 或 Cursor 里直接呼叫你的分身，不用离开你正在聊的窗口。
              </p>

              <div className="lc4-boardy-steps is-static">
                <div className="lc4-boardy-step-row is-plain">
                  <span className="lc4-boardy-step-num">01</span>
                  <div className="lc4-boardy-step-copy">
                    <strong>你的 AI 已经知道你在做什么。</strong>
                    <p>通过 MCP 一键连上分身，不用反复解释背景和要求。</p>
                  </div>
                </div>
                <div className="lc4-boardy-step-row is-plain">
                  <span className="lc4-boardy-step-num">02</span>
                  <div className="lc4-boardy-step-copy">
                    <strong>重要决定仍由你拍板。</strong>
                    <p>分身先在后台把关，没经你点头，不会把你的信息发给任何人。</p>
                  </div>
                </div>
                <div className="lc4-boardy-step-row is-plain">
                  <span className="lc4-boardy-step-num">03</span>
                  <div className="lc4-boardy-step-copy">
                    <strong>合适的人直接回到你面前。</strong>
                    <p>双方确认后，引荐信直接进邮箱，在常用 AI 里也能随时问进度。</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Boardy-style Platform Switcher + Clean Preview / MCP Card + Blue CTA */}
            <div className="lc4-bridge-right">
              <div className="lc4-platform-pill-bar" role="tablist" aria-label="选择你常用的 AI">
                {(['claude', 'codex', 'chatgpt', 'cursor'] as const).map((id) => (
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
                  <div className="lc4-bridge-preview-body">
                    <div className="lc4-bridge-to-row">
                      <span>调用</span>
                      <span className="lc4-bridge-to-chip">{twinName} · lokachat/mcp</span>
                    </div>

                    <div className="lc4-bridge-letter">
                      <p>你好，{twinName}：</p>
                      <p>{activePlatformMeta.draftLine1}</p>
                      <p>
                        {activePlatformMeta.draftLine2Prefix}
                        <mark className="lc4-bridge-highlight">
                          {activePlatformMeta.highlightPhrase}
                        </mark>
                        {activePlatformMeta.draftLine2Suffix}
                      </p>
                      <p>{activePlatformMeta.draftLine3}</p>
                    </div>

                    <div className="lc4-bridge-card-foot">
                      <span>🔒 需你亲自点头才发引荐信</span>
                      <span>由 {activePlatformMeta.label} 通过 MCP 发起</span>
                    </div>
                  </div>
                ) : (
                  <div className="lc4-bridge-config-body">
                    <p className="lc4-bridge-config-hint">{activePlatformMeta.pathHint}</p>

                    {mcpTab === 'chatgpt' ? (
                      <div className="lc4-home-gpt-kv-list">
                        <div className="lc4-home-gpt-kv-row">
                          <div className="lc4-home-gpt-kv-copy">
                            <small>Connector URL</small>
                            <code>{endpoint}</code>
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
                            <code>{maskedToken}</code>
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
                        <pre className="lc4-bridge-code">{displaySnippet}</pre>
                      </div>
                    )}

                    <div className="lc4-bridge-card-foot">
                      {hasToken ? (
                        <span className="lc4-home-token-ready">✓ 已填入你的个人密钥</span>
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
                  className="lc4-muse-primary-btn"
                  onClick={handlePrimaryMcpAction}
                >
                  {mcpViewMode === 'preview'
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
          SECTION 4 · CLOSING ("Message me." × Meta Muse serenity)
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-tint">
        <section className="lc4-home-closing" aria-label="开始对话">
          <TwinParticleOrb size={68} state="idle" />
          <h2>{isVerified ? '现在就派分身去。' : '跟我聊聊。'}</h2>
          <p>
            {isVerified
              ? '说说你手头的事，剩下的交给我先去替你敲门。'
              : '告诉我你在做什么，以及你最想认识谁。'}
          </p>
          <div className="lc4-home-closing-actions">
            <button
              type="button"
              className="lc4-muse-primary-btn"
              onClick={isVerified ? onScrollToTop : onStartRegister}
            >
              {isVerified ? '回到顶部直接开聊 ↑' : '建立我的分身 →'}
            </button>
          </div>
        </section>

        <footer className="lc4-home-footer">
          <span>LokaChat · 你的个人 AI 分身</span>
          <div className="lc4-home-footer-links">
            <a href="#home-twin">分身能力</a>
            <a href="#home-boardy">引荐流程</a>
            <a href="#home-mcp">接入 AI</a>
          </div>
        </footer>
      </div>
    </div>
  );
};
