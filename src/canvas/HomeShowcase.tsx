import React, { useEffect, useRef, useState } from 'react';
import { getMcpEndpointUrl, type ScenarioKey } from './canvasApi';
import { MemoryLatticeCanvas, PrivacyScanCanvas, prefersReducedMotion } from './HomeStageCanvas';
import { TwinParticleOrb, type TwinOrbState } from './TwinParticleOrb';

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
  askLine: string;
  replyLine: string;
  peerAnon: string;
  peerName: string;
  peerEmail: string;
  fitTag: string;
}

const PREVIEW_SCENARIOS: ReadonlyArray<PreviewScenario> = [
  {
    id: 'fundraising',
    label: '找投资人',
    utterance: '我在做 AI 硬件，想认识投过量产项目的领投合伙人',
    askLine: '想认识近半年投过硬科技量产、本人直聊的领投合伙人。',
    replyLine: '刚与对方分身核对完方向，他本周正在看硬件量产团队，愿意本人直聊。',
    peerAnon: '北美硬科技基金领投合伙人',
    peerName: 'Alex Chen',
    peerEmail: 'alex@hardtech.vc',
    fitTag: '合伙人本人直聊',
  },
  {
    id: 'customer',
    label: '找客户',
    utterance: '想认识今年有自动化试点预算的北美制造企业供应链 VP',
    askLine: '想认识今年有产线自动化试点预算的制造企业供应链负责人。',
    replyLine: '对方 Q2 正在评估产线智能化试点，本人直接负责预算拍板。',
    peerAnon: '北美制造集团供应链 VP',
    peerName: 'David Miller',
    peerEmail: 'd.miller@apexmfg.com',
    fitTag: '自带本季度试点预算',
  },
  {
    id: 'cofounder',
    label: '找联创',
    utterance: '想认识有 SaaS 商业化经验、愿意全职共创的联合创始人',
    askLine: '想找一位擅长 0 到 1 商业化、愿意全职共创的联合创始人。',
    replyLine: '刚完成上家 B2B 退出，正在寻找硬科技与 AI 方向的技术搭档。',
    peerAnon: '连续创业者 · 商业化联创',
    peerName: 'Rachel Lin',
    peerEmail: 'rachel@northstar.co',
    fitTag: '全职联合共创',
  },
];

const MEMORY_PRESETS = [
  { label: '只见决策人', reply: '记住了。以后只帮你筛选能直接拍板的决策人。' },
  { label: '不提前报估值', reply: '记住了。在你们真人直聊前，绝不透露估值与底价。' },
  { label: '不要中介', reply: '明白。遇到中介或转手介绍，我会直接替你婉拒。' },
] as const;

const PLATFORM_ORDER: readonly HomeMcpPlatform[] = ['claude', 'codex', 'chatgpt', 'cursor'];

const MCP_META: Record<HomeMcpPlatform, { label: string; hint: string }> = {
  claude: {
    label: 'Claude',
    hint: '终端执行即可接入 Claude Code 或 Claude Desktop',
  },
  codex: {
    label: 'Codex',
    hint: '终端执行即可在 Codex 中直接调用你的分身',
  },
  chatgpt: {
    label: 'ChatGPT',
    hint: '在 ChatGPT → Settings → Connectors 中填入以下两项',
  },
  cursor: {
    label: 'Cursor',
    hint: '写入 .cursor/mcp.json 保存即生效',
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
          headers: { Authorization: `Bearer ${token}` },
        },
      },
    },
    null,
    2,
  );
}

const IconShieldMinimal: React.FC = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 2.5 4.8 5.5v5.2c0 4.7 3.1 9 7.2 10.6 4.1-1.6 7.2-5.9 7.2-10.6V5.5L12 2.5Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="m9.2 12 2 2 3.8-4"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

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

  // Screen 2: How an intro happens
  const [activeStep, setActiveStep] = useState(0);
  const [stepPaused, setStepPaused] = useState(false);
  const [scenarioIdx, setScenarioIdx] = useState(0);

  // Screen 3: Twin memory & boundaries (2 clean accordion tabs)
  const [twinTab, setTwinTab] = useState<'memory' | 'boundary'>('memory');
  const [memoryRules, setMemoryRules] = useState<boolean[]>([true, true, false]);
  const [rulePulseNonce, setRulePulseNonce] = useState(0);
  const [lastAnchorIdx, setLastAnchorIdx] = useState(0);
  const [lastActionAdd, setLastActionAdd] = useState(true);
  const [memoryReply, setMemoryReply] = useState<string>(MEMORY_PRESETS[1].reply);
  const [orbState, setOrbState] = useState<TwinOrbState>('idle');
  const [privacyUnlocked, setPrivacyUnlocked] = useState(false);

  // Screen 4: Open MCP
  const [mcpTab, setMcpTab] = useState<HomeMcpPlatform>('claude');
  const [copiedFlash, setCopiedFlash] = useState(false);

  // Scroll reveal immune to React className re-renders (data-inview attribute)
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
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            entry.target.setAttribute('data-inview', 'true');
            obs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.01, rootMargin: '120px 0px 120px 0px' },
    );
    reveals.forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight + 120) {
        el.setAttribute('data-inview', 'true');
      } else {
        obs.observe(el);
      }
    });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (stepPaused || prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      setActiveStep((s) => (s + 1) % 3);
    }, 4400);
    return () => window.clearInterval(timer);
  }, [stepPaused]);

  const handleToggleRule = (idx: number) => {
    setMemoryRules((prev) => {
      const next = [...prev];
      const adding = !next[idx];
      next[idx] = adding;
      setLastAnchorIdx(idx);
      setLastActionAdd(adding);
      setRulePulseNonce((n) => n + 1);
      setMemoryReply(
        adding
          ? MEMORY_PRESETS[idx].reply
          : `已忘掉「${MEMORY_PRESETS[idx].label}」，随时可以再告诉我。`,
      );
      onSaveDraftMemoryRule?.(MEMORY_PRESETS[idx].label, adding);
      return next;
    });
    setOrbState('thinking');
    window.setTimeout(() => setOrbState('speaking'), 200);
    window.setTimeout(() => setOrbState('idle'), 900);
  };

  const activeScenario = PREVIEW_SCENARIOS[scenarioIdx];
  const endpoint = getMcpEndpointUrl();
  const hasToken = isVerified && Boolean(sessionToken);
  const realToken = hasToken ? (sessionToken as string) : '<YOUR_TOKEN>';
  const maskedToken = hasToken
    ? `${realToken.slice(0, 6)}••••${realToken.slice(-4)}`
    : '<YOUR_TOKEN>';
  const displaySnippet = buildMcpSnippet(mcpTab, endpoint, maskedToken);
  const copySnippet = buildMcpSnippet(mcpTab, endpoint, realToken);
  const activePlatformIdx = PLATFORM_ORDER.indexOf(mcpTab);

  const handleMcpCopy = () => {
    if (!hasToken) {
      onStartRegister({ step: 1 });
      return;
    }
    const payload = mcpTab === 'chatgpt' ? realToken : copySnippet;
    const msg =
      mcpTab === 'chatgpt'
        ? '已复制 Bearer Token，请与 Connector URL 一起填入 ChatGPT'
        : `已复制 ${MCP_META[mcpTab].label} 配置`;
    void onCopyText(payload, msg);
    setCopiedFlash(true);
    window.setTimeout(() => setCopiedFlash(false), 1600);
  };

  return (
    <div className="lc4-home-showcase" id="home-overview" ref={rootRef}>
      {/* ══════════════════════════════════════════════════════════════
          SCREEN 2 · 一次引荐，如何发生（极简双栏，零拥挤）
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-white">
        <section
          className="lc4-home-section lc4-clean-section"
          id="home-boardy"
          aria-labelledby="home-boardy-h"
          onMouseEnter={() => setStepPaused(true)}
          onMouseLeave={() => setStepPaused(false)}
        >
          <div className="lc4-clean-split lc4-reveal" data-reveal>
            <div className="lc4-clean-left">
              <h2 id="home-boardy-h" className="lc4-h2-clean">
                一次引荐，如何发生。
              </h2>
              <p className="lc4-sub-clean">
                不群发、不打扰，双方分身先谈拢再见面。
              </p>

              <div className="lc4-clean-steps" role="tablist" aria-label="引荐三步">
                {INTRO_STEPS.map((step, idx) => {
                  const isActive = activeStep === idx;
                  return (
                    <button
                      key={step.num}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`lc4-how-step-row ${isActive ? 'is-active' : ''} ${
                        isActive && !stepPaused ? 'is-auto' : ''
                      }`}
                      onClick={() => {
                        setStepPaused(true);
                        setActiveStep(idx);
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
                          key={`${activeStep}-${stepPaused ? 'p' : 'a'}`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lc4-clean-right">
              <div className="lc4-intro-demo-card">
                <div className="lc4-intro-demo-top">
                  <div className="lc4-intro-scene-tabs" role="tablist" aria-label="切换场景">
                    {PREVIEW_SCENARIOS.map((sc, idx) => (
                      <button
                        key={sc.id}
                        type="button"
                        role="tab"
                        aria-selected={scenarioIdx === idx}
                        className={`lc4-intro-scene-tab ${scenarioIdx === idx ? 'is-active' : ''}`}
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
                  <span className="lc4-intro-step-tag">0{activeStep + 1} / 03</span>
                </div>

                <div className="lc4-intro-demo-chat" key={activeScenario.id}>
                  <div className="lc4-demo-msg is-user">{activeScenario.askLine}</div>

                  <div className="lc4-demo-twin-row">
                    <TwinParticleOrb
                      variant="ink"
                      size={28}
                      showRings={false}
                      state={activeStep === 1 ? 'thinking' : 'idle'}
                    />
                    <div className="lc4-demo-msg is-twin">{activeScenario.replyLine}</div>
                  </div>
                </div>

                <button
                  type="button"
                  className={`lc4-demo-result-strip ${activeStep === 2 ? 'is-unlocked' : ''}`}
                  onClick={() => {
                    setStepPaused(true);
                    setActiveStep((s) => (s === 2 ? 1 : 2));
                  }}
                >
                  <div className="lc4-demo-res-main">
                    <strong>
                      {activeStep === 2 ? activeScenario.peerName : activeScenario.peerAnon}
                    </strong>
                    <span>
                      {activeStep === 2
                        ? `${activeScenario.peerEmail} · 引荐信已直达邮箱`
                        : `${activeScenario.fitTag} · 同意前身份保密`}
                    </span>
                  </div>
                  <span className={`lc4-demo-res-badge ${activeStep === 2 ? 'is-emerald' : ''}`}>
                    {activeStep === 2 ? '双方已同意' : '点击模拟同意'}
                  </span>
                </button>

                <div className="lc4-intro-demo-foot">
                  <button
                    type="button"
                    className="lc4-muse-primary-btn lc4-sheen-btn"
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
        </section>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          SCREEN 3 · 越懂你，越准（2 项极简手风琴，无废话）
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-tint">
        <section
          className="lc4-home-section lc4-clean-section"
          id="home-twin"
          aria-labelledby="home-twin-h"
        >
          <div className="lc4-clean-split lc4-reveal" data-reveal>
            <div className="lc4-clean-left">
              <h2 id="home-twin-h" className="lc4-h2-clean">
                越懂你，越准。
              </h2>
              <p className="lc4-sub-clean">
                随时一句自然语言，改偏好或设底线。
              </p>

              <div className="lc4-muse-accordion lc4-clean-acc" role="tablist" aria-label="分身能力">
                <div className={`lc4-muse-acc-item ${twinTab === 'memory' ? 'is-open' : ''}`}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={twinTab === 'memory'}
                    className="lc4-muse-acc-trigger"
                    onClick={() => setTwinTab('memory')}
                  >
                    <span>记住你的标准</span>
                    <span className={`lc4-muse-acc-icon ${twinTab === 'memory' ? 'is-open' : ''}`}>
                      {twinTab === 'memory' ? '−' : '+'}
                    </span>
                  </button>
                  {twinTab === 'memory' && (
                    <div className="lc4-muse-acc-body">
                      <p>随口一句「只见能拍板的人」，分身自动记下并执行。</p>
                      <button type="button" className="lc4-muse-circle-link" onClick={onOpenMemory}>
                        <span className="lc4-circle-arrow" aria-hidden="true">›</span>
                        <span>管理分身记忆</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className={`lc4-muse-acc-item ${twinTab === 'boundary' ? 'is-open' : ''}`}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={twinTab === 'boundary'}
                    className="lc4-muse-acc-trigger"
                    onClick={() => setTwinTab('boundary')}
                  >
                    <span>守住你的边界</span>
                    <span className={`lc4-muse-acc-icon ${twinTab === 'boundary' ? 'is-open' : ''}`}>
                      {twinTab === 'boundary' ? '−' : '+'}
                    </span>
                  </button>
                  {twinTab === 'boundary' && (
                    <div className="lc4-muse-acc-body">
                      <p>估值、客户名单等敏感信息，未经你同意绝不透露。</p>
                      <button
                        type="button"
                        className="lc4-muse-circle-link"
                        onClick={() => setPrivacyUnlocked((v) => !v)}
                      >
                        <span className="lc4-circle-arrow" aria-hidden="true">›</span>
                        <span>{privacyUnlocked ? '恢复保密状态' : '模拟双方同意后'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="lc4-clean-right">
              {twinTab === 'memory' ? (
                <div className="lc4-clean-card lc4-stage-enter" key="tab-memory">
                  <div className="lc4-stage-twin-head">
                    <TwinParticleOrb size={44} showRings={false} state={orbState} />
                    <span>{twinName} · 点击试试教它记住</span>
                  </div>

                  <div className="lc4-stage-bubble is-twin lc4-reply-sharpen" key={memoryReply}>
                    {memoryReply}
                  </div>

                  <div className="lc4-rule-pills" role="group" aria-label="试玩记忆偏好">
                    {MEMORY_PRESETS.map((rule, idx) => {
                      const on = memoryRules[idx];
                      return (
                        <button
                          key={rule.label}
                          type="button"
                          className={`lc4-rule-pill ${on ? 'is-on' : ''}`}
                          onClick={() => handleToggleRule(idx)}
                        >
                          <i aria-hidden="true">{on ? '✓' : '+'}</i>
                          <span>{rule.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="lc4-clean-lattice-bar">
                    <div className="lc4-lattice-head">
                      <span>已记住标准</span>
                      <em>{memoryRules.filter(Boolean).length} / 3 生效中</em>
                    </div>
                    <MemoryLatticeCanvas
                      activeRules={[...memoryRules, false]}
                      pulseNonce={rulePulseNonce}
                      lastAnchorIdx={lastAnchorIdx}
                      lastActionAdd={lastActionAdd}
                    />
                  </div>
                </div>
              ) : (
                <div
                  className={`lc4-clean-card lc4-stage-enter ${privacyUnlocked ? 'is-unlocked' : ''}`}
                  key="tab-boundary"
                >
                  <div className="lc4-boundary-head">
                    <span className={`lc4-boundary-icon ${privacyUnlocked ? 'is-emerald' : ''}`}>
                      <IconShieldMinimal />
                    </span>
                    <div>
                      <strong>
                        {privacyUnlocked ? '双方已同意，联系方式已公开' : '同意前，身份完全保密'}
                      </strong>
                      <span>任何发信与解锁前都会先问过你</span>
                    </div>
                  </div>

                  <div className="lc4-stage-trust-rows">
                    <PrivacyScanCanvas unlocked={privacyUnlocked} />

                    <div className={`lc4-stage-trust-row ${privacyUnlocked ? 'is-revealed' : ''}`}>
                      <span>姓名与公司</span>
                      <div className="lc4-frost-slot">
                        <em className="lc4-real-val">Alex Chen · 硬科技基金</em>
                        <span className="lc4-frost-bar" aria-hidden="true">
                          <i>暂时保密</i>
                        </span>
                      </div>
                    </div>

                    <div className={`lc4-stage-trust-row is-delay-1 ${privacyUnlocked ? 'is-revealed' : ''}`}>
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
                      <em>始终保密</em>
                    </div>
                  </div>

                  <button
                    type="button"
                    className={`lc4-stage-blue-btn lc4-sheen-btn ${privacyUnlocked ? 'is-done' : ''}`}
                    onClick={() => setPrivacyUnlocked((v) => !v)}
                  >
                    {privacyUnlocked ? '已发出引荐信 · 点此重置' : '模拟：双方都同意见面'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          SCREEN 4 · 你的 AI 懂你，我来找人（开放 MCP + 极简收口 + 单行 Footer）
          ══════════════════════════════════════════════════════════════ */}
      <div className="lc4-home-band is-white">
        <section
          className="lc4-home-section lc4-clean-section"
          id="home-mcp"
          aria-labelledby="home-mcp-h"
        >
          <div className="lc4-clean-split lc4-reveal" data-reveal>
            <div className="lc4-clean-left">
              <h2 id="home-mcp-h" className="lc4-h2-clean">
                你的 AI 懂你，我来找人。
              </h2>
              <p className="lc4-sub-clean">
                接入 Claude、Codex、ChatGPT 或 Cursor，一键导入画像。
              </p>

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

            <div className="lc4-clean-right">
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

                <div className="lc4-clean-card lc4-mcp-code-card">
                  <p className="lc4-bridge-config-hint">{MCP_META[mcpTab].hint}</p>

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
                          <small>Bearer Token</small>
                          <code className="lc4-tok-key">{maskedToken}</code>
                        </div>
                        <button
                          type="button"
                          className="lc4-mini-pill-btn"
                          onClick={handleMcpCopy}
                        >
                          {hasToken ? '复制' : '去登录 →'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="lc4-home-mcp-code-wrap">
                      {hasToken && <span className="lc4-home-code-mask-badge">已填入密钥</span>}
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
                    <span>发出去前先由你确认</span>
                    <button type="button" className="lc4-home-quiet-link" onClick={onOpenConnect}>
                      连接与授权设置 ›
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Minimal Closing Strip (ZERO Unicode Grids!) */}
          <div className="lc4-clean-closing lc4-reveal" data-reveal>
            <TwinParticleOrb variant="ink" size={56} showRings={false} state="idle" />
            <h3>准备好见第一位了吗？</h3>
            <button
              type="button"
              className="lc4-muse-primary-btn lc4-sheen-btn"
              onClick={() => onStartRegister({ step: isVerified ? 2 : 1 })}
            >
              {isVerified ? '修改目标并找下一位 →' : '免费开始 →'}
            </button>
          </div>
        </section>

        {/* Single-Line Editorial Footer */}
        <footer className="lc4-home-footer">
          <button type="button" className="lc4-footer-logo-link" onClick={onScrollToTop}>
            LokaChat
          </button>
          <div className="lc4-home-footer-links">
            <a href="#home-boardy">引荐方式</a>
            <a href="#home-twin">个人分身</a>
            <a href="#home-mcp">连接 AI</a>
          </div>
          <span>双盲引荐 · 随时退出</span>
        </footer>
      </div>
    </div>
  );
};
