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

const SCENARIO_CARDS: ReadonlyArray<{
  id: ScenarioKey;
  title: string;
  example: string;
  utterance: string;
}> = [
  {
    id: 'fundraising',
    title: '领投合伙人',
    example: '$3M–5M 上会，投硬科技量产',
    utterance: '帮我找领投合伙人：偏好 $3M–5M 上会，投硬科技量产',
  },
  {
    id: 'customer',
    title: '企业买方',
    example: '有试点预算的制造 VP',
    utterance: '帮我找企业买方：有试点预算的制造 VP',
  },
  {
    id: 'talent',
    title: '隐身人才',
    example: '未挂简历的 AI 推理 CTO',
    utterance: '帮我找隐身人才：未挂简历的 AI 推理 CTO',
  },
  {
    id: 'cofounder',
    title: '互补联创',
    example: 'SaaS 退出经验，0–1 商业化',
    utterance: '帮我找互补联创：有 SaaS 退出经验，擅长 0–1 商业化',
  },
  {
    id: 'acquisition',
    title: '并购买方',
    example: '自有现金池，看工业软件',
    utterance: '帮我找并购买方：自有现金池，关注工业软件标的',
  },
  {
    id: 'expert',
    title: '一线操盘手',
    example: '百万台硬件量产负责人',
    utterance: '帮我找一线操盘手：带过百万台硬件量产的负责人',
  },
];

const MCP_TAB_META: Record<HomeMcpPlatform, { label: string; pathHint: string }> = {
  claude: {
    label: 'Claude',
    pathHint: '终端执行（Claude Code），或写入 Claude Desktop → Settings → Developer → Edit Config',
  },
  codex: {
    label: 'Codex',
    pathHint: '终端直接执行以下命令（通过环境变量传入个人密钥）',
  },
  chatgpt: {
    label: 'ChatGPT',
    pathHint: 'ChatGPT → Settings → Connectors（需开启 Developer mode）',
  },
  cursor: {
    label: 'Cursor',
    pathHint: '粘贴至项目 .cursor/mcp.json（或全局 ~/.cursor/mcp.json）',
  },
};

const MCP_TOOLS: ReadonlyArray<{ name: string; desc: string }> = [
  {
    name: 'find_decision_maker',
    desc: '在 Claude / Codex / ChatGPT / Cursor 内发起找人，代聊 4 轮带回结论',
  },
  {
    name: 'sync_twin_memory',
    desc: '同步手头近况、筛选偏好与沟通红线',
  },
  {
    name: 'check_intro_status',
    desc: '查询引荐进度，双方点头后取回邮箱',
  },
];

const DISPATCH_SAMPLE_PROMPT = '找北美买方决策人，代聊 4 轮摸清预算，绝不报底价。';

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
  const [mcpTab, setMcpTab] = useState<HomeMcpPlatform>('claude');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const hasToken = isVerified && Boolean(sessionToken?.trim());
  const endpointUrl = getMcpEndpointUrl();
  const maskedToken = hasToken
    ? `lk_••••${sessionToken!.trim().slice(-4)}`
    : '<YOUR_TOKEN>';
  const realToken = hasToken ? sessionToken!.trim() : '<YOUR_TOKEN>';

  const previewCode = buildMcpSnippet(mcpTab, endpointUrl, maskedToken);
  const copyCode = buildMcpSnippet(mcpTab, endpointUrl, realToken);
  const isCopiedPulse = copiedKey === 'mcp_cfg' || copiedKey === 'mcp_tok';

  const triggerCopy = async (key: string, text: string, msg: string) => {
    const ok = await onCopyText(text, msg);
    if (ok !== false) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    }
  };

  return (
    <div className="lc4-home-showcase">
      {/* ── SECTION 1: 个人分身能力 (#FFFFFF) ── */}
      <div className="lc4-home-band is-white">
        <section className="lc4-home-section" id="home-twin" aria-labelledby="home-twin-h">
          <div className="lc4-home-sec-head">
            <span className="lc4-home-kicker">01 · 个人分身</span>
            <h2 id="home-twin-h">记住你的标准，只把对的人带到面前。</h2>
            <p>不必填表。偏好与红线随聊随记，由它先替你出面。</p>
          </div>

          <div className="lc4-home-grid-3">
            <article className="lc4-home-card">
              <span className="lc4-home-card-idx">记忆</span>
              <h3>一句话记住，随时可改可忘</h3>
              <p>说句「只见拍板人」或「先不报估值」，每轮代聊自动守住。</p>

              {/* Micro-Visual 1: Live Boundary & Memory Receipt */}
              <button type="button" className="lc4-mem-receipt" onClick={onOpenMemory}>
                <span className="lc4-mem-receipt-quote">「不提前报估值」</span>
                <span className="lc4-mem-receipt-arrow" aria-hidden="true">→</span>
                <span className="lc4-mem-pill is-amber">⊘ 底线</span>
                <span className="lc4-mem-pill is-green">✓ 记忆</span>
              </button>

              <button type="button" className="lc4-home-card-link" onClick={onOpenMemory}>
                查看分身记忆 →
              </button>
            </article>

            <article className="lc4-home-card">
              <span className="lc4-home-card-idx">导入</span>
              <h3>十秒接管外部 AI 记忆</h3>
              <p>把 Claude、Codex、ChatGPT 里的背景直接迁入，省去重复自我介绍。</p>
            </article>

            <article className="lc4-home-card">
              <span className="lc4-home-card-idx">能力</span>
              <h3>一个入口，长出更多技能</h3>
              <p>先用「+ 能力」跨圈找人；日程协调与进展跟进随后接入。</p>
            </article>
          </div>

          <div className="lc4-home-import-band">
            <AIProfileImporter
              defaultExpanded={false}
              onApplyProfile={onApplyAiProfile}
              onOpenMemory={onOpenMemory}
              onNotify={onNotify}
            />
          </div>
        </section>
      </div>

      {/* ── SECTION 2: 双盲引荐 (#F7F8FA) ── */}
      <div className="lc4-home-band is-tint">
        <section className="lc4-home-section" id="home-boardy" aria-labelledby="home-boardy-h">
          <div className="lc4-home-sec-head">
            <span className="lc4-home-kicker">02 · 双盲引荐</span>
            <h2 id="home-boardy-h">跳过冷邮件，双方点头才揭牌。</h2>
            <p>不挂牌不群发，分身先核验，双同意才换邮箱。</p>
          </div>

          {/* Micro-Visual 2: 4-Round Dual-Twin Screening Pulse Rail */}
          <div className="lc4-blind-rail" aria-label="双盲 4 轮代聊示意">
            <span className="lc4-rail-node">己方分身</span>
            <div className="lc4-rail-track">
              {['R1 窗口', 'R2 权限', 'R3 排雷', 'R4 结论'].map((label, i) => (
                <span
                  key={label}
                  className="lc4-rail-dot-item"
                  style={{ '--idx': i } as React.CSSProperties}
                >
                  <i className="lc4-rail-dot" aria-hidden="true" />
                  <em>{label}</em>
                </span>
              ))}
            </div>
            <span className="lc4-rail-node">匿名分身</span>
            <span className="lc4-rail-unlock">✓ 双点头解锁邮箱</span>
          </div>

          <div className="lc4-home-steps">
            <div className="lc4-home-step-item">
              <span className="lc4-home-step-badge">01</span>
              <div>
                <h3>不用知道名字</h3>
                <p>定好门槛即可，不局限公开人脉库。</p>
              </div>
            </div>

            <div className="lc4-home-step-item">
              <span className="lc4-home-step-badge">02</span>
              <div>
                <h3>分身先聊 4 轮</h3>
                <p>逐轮核验拍板权与意愿，自动挡掉中介。</p>
              </div>
            </div>

            <div className="lc4-home-step-item">
              <span className="lc4-home-step-badge">03</span>
              <div>
                <h3>双方点头抄送</h3>
                <p>两边各自确认后，再揭牌解锁邮箱。</p>
              </div>
            </div>
          </div>

          <div className="lc4-home-scenario-bar">
            <span className="lc4-home-scenario-lbl">选一类人，立刻去聊：</span>
            <div className="lc4-home-sc-grid">
              {SCENARIO_CARDS.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  className="lc4-home-sc-card"
                  onClick={() => onStartScenario(card.id, card.utterance, card.utterance)}
                >
                  <div className="lc4-home-sc-card-top">
                    <strong>{card.title}</strong>
                    <span className="lc4-home-sc-arrow" aria-hidden="true">→</span>
                  </div>
                  <span className="lc4-home-sc-ex">{card.example}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* ── SECTION 3: 开放 MCP 接口 (#FFFFFF) ── */}
      <div className="lc4-home-band is-white">
        <section className="lc4-home-section" id="home-mcp" aria-labelledby="home-mcp-h">
          <div className="lc4-home-sec-head">
            <span className="lc4-home-kicker">03 · 开放 MCP</span>
            <h2 id="home-mcp-h">不用离开常用 AI，直接派分身敲门。</h2>
            <p>写代码或聊方案缺人时，对 AI 开口，{twinName}后台聊 4 轮再汇报。</p>
          </div>

          {/* Micro-Visual 3: Live MCP Call Flow Bar */}
          <div className={`lc4-mcp-flow-bar ${isCopiedPulse ? 'is-copied' : ''}`}>
            <span className="lc4-mcp-flow-dot" aria-hidden="true" />
            <strong className="lc4-mcp-flow-client">{MCP_TAB_META[mcpTab].label}</strong>
            <span className="lc4-mcp-flow-sep" aria-hidden="true">→</span>
            <code className="lc4-mcp-flow-fn">find_decision_maker()</code>
            <span className="lc4-mcp-flow-sep" aria-hidden="true">→</span>
            <span className="lc4-mcp-flow-out">
              {isCopiedPulse ? '配置已复制，粘贴即可呼叫' : '4 轮结论回传'}
            </span>
          </div>

          <div className="lc4-home-mcp-panel">
            <div className="lc4-home-mcp-left">
              <div className="lc4-home-mcp-top">
                <div className="lc4-ai-source-tabs" role="tablist" aria-label="选择调用平台">
                  {(['claude', 'codex', 'chatgpt', 'cursor'] as const).map((id) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={mcpTab === id}
                      className={`lc4-ai-source-pill ${mcpTab === id ? 'is-active' : ''}`}
                      onClick={() => setMcpTab(id)}
                    >
                      {MCP_TAB_META[id].label}
                    </button>
                  ))}
                </div>

                {mcpTab !== 'chatgpt' && (
                  <button
                    type="button"
                    className={`lc4-mini-pill-btn ${copiedKey === 'mcp_cfg' ? 'is-accent' : ''}`}
                    onClick={() => {
                      if (!hasToken) {
                        onOpenBindContact();
                        return;
                      }
                      void triggerCopy(
                        'mcp_cfg',
                        copyCode,
                        `已复制 ${MCP_TAB_META[mcpTab].label} 完整配置（含个人密钥）`,
                      );
                    }}
                  >
                    {!hasToken
                      ? '绑定后复制 →'
                      : copiedKey === 'mcp_cfg'
                        ? '已复制 ✓'
                        : '复制配置'}
                  </button>
                )}
              </div>

              <p className="lc4-home-mcp-path">{MCP_TAB_META[mcpTab].pathHint}</p>

              {mcpTab === 'chatgpt' ? (
                <div className="lc4-home-gpt-kv-list">
                  <div className="lc4-home-gpt-kv-row">
                    <div className="lc4-home-gpt-kv-copy">
                      <small>Connector URL</small>
                      <code>{endpointUrl}</code>
                    </div>
                    <button
                      type="button"
                      className={`lc4-mini-pill-btn ${copiedKey === 'gpt_url' ? 'is-accent' : ''}`}
                      onClick={() => void triggerCopy('gpt_url', endpointUrl, '已复制 Connector URL')}
                    >
                      {copiedKey === 'gpt_url' ? '已复制 ✓' : '复制'}
                    </button>
                  </div>

                  <div className="lc4-home-gpt-kv-row">
                    <div className="lc4-home-gpt-kv-copy">
                      <small>Bearer Token{hasToken ? '（预览脱敏）' : ''}</small>
                      <code>{maskedToken}</code>
                    </div>
                    <button
                      type="button"
                      className={`lc4-mini-pill-btn ${copiedKey === 'mcp_tok' ? 'is-accent' : ''}`}
                      onClick={() => {
                        if (!hasToken) {
                          onOpenBindContact();
                          return;
                        }
                        void triggerCopy('mcp_tok', realToken, '已复制个人 Bearer Token');
                      }}
                    >
                      {!hasToken
                        ? '绑定后复制 →'
                        : copiedKey === 'mcp_tok'
                          ? '已复制 ✓'
                          : '复制'}
                    </button>
                  </div>
                  <span className="lc4-home-gpt-note">Authentication 请选择 Bearer Token</span>
                </div>
              ) : (
                <div className="lc4-home-mcp-code-wrap">
                  {hasToken && <span className="lc4-home-code-mask-badge">预览脱敏</span>}
                  <pre className="lc4-home-mcp-code">{previewCode}</pre>
                </div>
              )}

              <div className="lc4-home-mcp-meta">
                <div className="lc4-home-mcp-ep-row">
                  <span className="lc4-home-mcp-endpoint">
                    Endpoint: <code>{endpointUrl}</code>
                  </span>
                  <button
                    type="button"
                    className={`lc4-mini-pill-btn ${copiedKey === 'ep_url' ? 'is-accent' : ''}`}
                    onClick={() => void triggerCopy('ep_url', endpointUrl, '已复制 MCP Endpoint')}
                  >
                    {copiedKey === 'ep_url' ? '已复制 ✓' : '复制'}
                  </button>
                </div>

                <div className="lc4-home-mcp-meta-foot">
                  {hasToken ? (
                    <span className="lc4-home-token-ready">个人密钥已就绪（复制时自动填入）</span>
                  ) : (
                    <button
                      type="button"
                      className="lc4-home-card-link"
                      onClick={onOpenBindContact}
                    >
                      绑定邮箱后自动填入个人密钥 →
                    </button>
                  )}
                  <button type="button" className="lc4-home-quiet-link" onClick={onOpenConnect}>
                    连接抽屉 →
                  </button>
                </div>
              </div>
            </div>

            <div className="lc4-home-mcp-right">
              <span className="lc4-home-mcp-sublbl">AI 可用能力</span>
              <ul className="lc4-home-mcp-tools">
                {MCP_TOOLS.map((tool) => (
                  <li key={tool.name}>
                    <code>{tool.name}</code>
                    <span>{tool.desc}</span>
                  </li>
                ))}
              </ul>

              <div className="lc4-home-mcp-prompt-box">
                <div className="lc4-home-mcp-prompt-head">
                  <span>接好直接说：</span>
                  <button
                    type="button"
                    className={`lc4-mini-pill-btn ${copiedKey === 'mcp_prompt' ? 'is-accent' : ''}`}
                    onClick={() =>
                      void triggerCopy('mcp_prompt', DISPATCH_SAMPLE_PROMPT, '已复制派活口令')
                    }
                  >
                    {copiedKey === 'mcp_prompt' ? '已复制 ✓' : '复制口令'}
                  </button>
                </div>
                <p>「{DISPATCH_SAMPLE_PROMPT}」</p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ── SECTION 4: Closing Awakening CTA & Minimal Footer (#F7F8FA) ── */}
      <div className="lc4-home-band is-tint">
        <section className="lc4-home-closing" aria-label="唤醒分身">
          <TwinParticleOrb variant="ink" size={64} showRings state="idle" ariaLabel="唤醒你的专属分身" />
          <h2>{isVerified ? `${twinName} 已就位，随时可以出面` : '把第一轮沟通交给分身'}</h2>
          <p>
            {isVerified
              ? '记忆与红线已同步，更新后下一次找人即刻生效。'
              : '同步背景与底线后，它就能替你先聊 4 轮。'}
          </p>
          <div className="lc4-home-closing-actions">
            {isVerified ? (
              <>
                <button type="button" className="lc4-muse-primary-btn" onClick={onScrollToTop}>
                  回顶部派它找人 ↑
                </button>
                <button type="button" className="lc4-muse-skip-btn" onClick={onStartRegister}>
                  校准分身设置
                </button>
              </>
            ) : (
              <>
                <button type="button" className="lc4-muse-primary-btn" onClick={onStartRegister}>
                  建立我的分身 →
                </button>
                <button type="button" className="lc4-muse-skip-btn" onClick={onScrollToTop}>
                  回顶部先试聊 ↑
                </button>
              </>
            )}
          </div>
        </section>

        <footer className="lc4-home-footer">
          <span>LokaChat · 让分身替你先聊 4 轮</span>
          <div className="lc4-home-footer-links">
            <a href="#home-twin">分身能力</a>
            <a href="#home-boardy">双盲引荐</a>
            <a href="#home-mcp">开放 MCP</a>
          </div>
        </footer>
      </div>
    </div>
  );
};
