import React, { useEffect, useState } from 'react';
import {
  getMcpConfigSnippet,
  type TwinMemorySnapshot,
  type TwinToneStyle,
} from './canvasApi';
import { TwinParticleOrb } from './TwinParticleOrb';

export interface MyTwinViewProps {
  twinName: string;
  userIntro: string;
  defaultUserIntro: string;
  memory: TwinMemorySnapshot;
  connectedChannels: string[];
  mcpClient: 'claude' | 'chatgpt';
  onChangeMcpClient: (client: 'claude' | 'chatgpt') => void;
  onSaveTwinName: (name: string) => void;
  onSaveUserIntro: (intro: string) => void;
  onChangeToneStyle: (style: TwinToneStyle) => void;
  onTeachRule: (text: string) => void;
  onRemovePreference: (pref: string) => void;
  onRemoveNeverRule: (rule: string) => void;
  onToggleChannel: (channelKey: string) => void;
  onCopyText: (text: string, toastMsg: string) => void;
  onGoFindPeople: () => void;
}

const TONE_OPTIONS: ReadonlyArray<{ id: TwinToneStyle; label: string }> = [
  { id: 'direct', label: '直接干练' },
  { id: 'warm', label: '温和开放' },
  { id: 'rigorous', label: '严谨务实' },
];

const QUICK_TEACH_SUGGESTIONS = [
  '只看能直接拍板的决策人',
  '绝不代报估值与股权底价',
  '优先有北美落地经验的伙伴',
] as const;

const CONTEXT_CHANNELS: ReadonlyArray<{
  key: 'email' | 'linkedin' | 'whatsapp' | 'imessage';
  label: string;
  purpose: string;
}> = [
  { key: 'email', label: 'Email', purpose: '同步履历与动态' },
  { key: 'linkedin', label: 'LinkedIn', purpose: '核验公开背景与关系' },
  { key: 'whatsapp', label: 'WhatsApp', purpose: '接收双分身进展通知' },
  { key: 'imessage', label: 'iMessage', purpose: '随时一句话派分身找人' },
];

const IconArrowRight: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M3.2 8h9.2M8.8 4.2 12.6 8l-3.8 3.8"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconCloseMini: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="m4.5 4.5 7 7M11.5 4.5l-7 7"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
    />
  </svg>
);

const IconChevronDown: React.FC<{ open?: boolean }> = ({ open }) => (
  <svg
    width={12}
    height={12}
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
    style={{
      transform: open ? 'rotate(180deg)' : 'none',
      transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
    }}
  >
    <path
      d="m4 6 4 4 4-4"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconClaudeGlyph: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M8 1.8v12.4M1.8 8h12.4M3.6 3.6l8.8 8.8M12.4 3.6l-8.8 8.8"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);

const IconChatGptGlyph: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="8" cy="8" r="5.6" stroke="currentColor" strokeWidth="1.3" />
    <circle cx="8" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.3" />
  </svg>
);

const IconChannelGlyph: React.FC<{ channel: string }> = ({ channel }) => {
  switch (channel) {
    case 'whatsapp':
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M8 2.2a5.5 5.5 0 0 0-4.7 8.4L2.5 13.5l3-.8A5.5 5.5 0 1 0 8 2.2Z"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'imessage':
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M8 2.6c3.2 0 5.7 2.1 5.7 4.7s-2.5 4.7-5.7 4.7c-.8 0-1.6-.1-2.3-.4L2.8 13l.7-2.6A4.4 4.4 0 0 1 2.3 7.3C2.3 4.7 4.8 2.6 8 2.6Z"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'linkedin':
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.2" stroke="currentColor" strokeWidth="1.25" />
          <path
            d="M5.2 7v3.8M5.2 5v.1M7.8 10.8V7m0 1.4c0-1 1-1.5 1.8-1.5s1.4.6 1.4 1.7v2.2"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </svg>
      );
    default:
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="3.5" width="12" height="9" rx="1.8" stroke="currentColor" strokeWidth="1.25" />
          <path
            d="m2.5 4.4 5.5 4 5.5-4"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
};

export const MyTwinView: React.FC<MyTwinViewProps> = ({
  twinName,
  userIntro,
  defaultUserIntro,
  memory,
  connectedChannels,
  mcpClient,
  onChangeMcpClient,
  onSaveTwinName,
  onSaveUserIntro,
  onChangeToneStyle,
  onTeachRule,
  onRemovePreference,
  onRemoveNeverRule,
  onToggleChannel,
  onCopyText,
  onGoFindPeople,
}) => {
  const [nameDraft, setNameDraft] = useState(twinName);
  const [introDraft, setIntroDraft] = useState(userIntro);
  const [teachInput, setTeachInput] = useState('');
  const [teachFocused, setTeachFocused] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);

  const activeTone: TwinToneStyle = memory.toneStyle || 'direct';
  const mcpSnippet = getMcpConfigSnippet();

  useEffect(() => {
    setNameDraft(twinName);
  }, [twinName]);

  useEffect(() => {
    setIntroDraft(userIntro);
  }, [userIntro]);

  const commitName = () => {
    const trimmed = nameDraft.trim() || '我的分身';
    setNameDraft(trimmed);
    if (trimmed !== twinName) {
      onSaveTwinName(trimmed);
    }
  };

  const commitIntro = () => {
    const trimmed = introDraft.trim() || defaultUserIntro;
    setIntroDraft(trimmed);
    if (trimmed !== userIntro) {
      onSaveUserIntro(trimmed);
    }
  };

  const handleTeachSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = teachInput.trim();
    if (!cleaned) return;
    onTeachRule(cleaned);
    setTeachInput('');
  };

  return (
    <main className="lc4-twin-page" aria-label="我的分身">
      <div className="lc4-twin-wrap">
        {/* Card 1 · 分身身份与沟通风格 (Identity & Persona) */}
        <section className="lc4-twin-card lc4-twin-identity-card" aria-label="分身身份与沟通风格">
          <div className="lc4-twin-identity-top">
            <div className="lc4-twin-orb-slot">
              <TwinParticleOrb variant="cobalt" size={64} active ariaLabel={twinName || '我的分身'} />
            </div>

            <div className="lc4-twin-identity-fields">
              <div className="lc4-twin-name-row">
                <input
                  type="text"
                  className="lc4-twin-name-input"
                  value={nameDraft}
                  maxLength={24}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={commitName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  aria-label="分身名字"
                  placeholder="我的分身"
                />
                <span className="lc4-twin-status-badge">
                  <i className="lc4-emerald-dot" aria-hidden="true" />
                  <span>随时可代聊</span>
                </span>
              </div>

              <input
                type="text"
                className="lc4-twin-bio-input"
                value={introDraft}
                maxLength={120}
                onChange={(e) => setIntroDraft(e.target.value)}
                onBlur={commitIntro}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                aria-label="一句话我是谁或在做什么"
                placeholder={defaultUserIntro}
              />
            </div>
          </div>

          <div className="lc4-twin-tone-row">
            <span className="lc4-twin-tone-label">沟通风格</span>
            <div className="lc4-tone-pills" role="radiogroup" aria-label="沟通风格">
              {TONE_OPTIONS.map((opt) => {
                const selected = activeTone === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`lc4-tone-pill ${selected ? 'is-active' : ''}`}
                    onClick={() => onChangeToneStyle(opt.id)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Card 2 · 一句话教分身 (Quick Teach · Muse 持续学习) */}
        <section className="lc4-twin-teach-section" aria-label="一句话教分身">
          <form className={`lc4-teach-capsule ${teachFocused ? 'is-focused' : ''}`} onSubmit={handleTeachSubmit}>
            <TwinParticleOrb
              variant="cobalt"
              size={26}
              active={teachFocused || teachInput.trim().length > 0}
              className="lc4-teach-orb"
            />
            <input
              type="text"
              className="lc4-teach-input"
              value={teachInput}
              onChange={(e) => setTeachInput(e.target.value)}
              onFocus={() => setTeachFocused(true)}
              onBlur={() => setTeachFocused(false)}
              placeholder="教分身一句新偏好或底线，如：只看北美硬件，绝不提前报估值…"
              aria-label="教分身一句新偏好或底线"
            />
            <button
              type="submit"
              className="lc4-teach-submit"
              disabled={!teachInput.trim()}
            >
              记住
            </button>
          </form>

          <div className="lc4-teach-suggestions" aria-label="常用示例">
            {QUICK_TEACH_SUGGESTIONS.map((phrase, idx) => (
              <React.Fragment key={phrase}>
                <button
                  type="button"
                  className="lc4-teach-sugg-link"
                  onClick={() => onTeachRule(phrase)}
                >
                  {phrase}
                </button>
                {idx < QUICK_TEACH_SUGGESTIONS.length - 1 && (
                  <span className="lc4-shortcut-dot" aria-hidden="true">·</span>
                )}
              </React.Fragment>
            ))}
          </div>
        </section>

        {/* Card 3 · 透明记忆与代聊底线 (Editable Memory & Boundaries) */}
        <section className="lc4-twin-card lc4-mem-card" aria-label="透明记忆与代聊底线">
          <div className="lc4-mem-section">
            <div className="lc4-mem-head">
              <h2>分身记住的关于你</h2>
              <span className="lc4-mem-count">{memory.preferences.length}</span>
            </div>
            {memory.preferences.length === 0 ? (
              <p className="lc4-mem-empty">暂无长期偏好，在上方教分身一句即可记住。</p>
            ) : (
              <ul className="lc4-mem-list">
                {memory.preferences.map((pref) => (
                  <li key={pref} className="lc4-mem-row">
                    <span className="lc4-mem-text">{pref}</span>
                    <button
                      type="button"
                      className="lc4-mem-del"
                      onClick={() => onRemovePreference(pref)}
                      aria-label={`删除偏好：${pref}`}
                      title="删除"
                    >
                      <IconCloseMini />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="lc4-mem-section is-divided">
            <div className="lc4-mem-head">
              <h2>代聊底线 · 绝不越界</h2>
              <span className="lc4-mem-count">{memory.boundaries.never.length}</span>
            </div>
            {memory.boundaries.never.length === 0 ? (
              <p className="lc4-mem-empty">暂无自定义底线，输入含「绝不 / 不要 / 估值」的规则会自动归入这里。</p>
            ) : (
              <ul className="lc4-mem-list">
                {memory.boundaries.never.map((rule) => (
                  <li key={rule} className="lc4-mem-row">
                    <span className="lc4-mem-text is-boundary">
                      <i className="lc4-amber-dot" aria-hidden="true" />
                      <span>{rule}</span>
                    </span>
                    <button
                      type="button"
                      className="lc4-mem-del"
                      onClick={() => onRemoveNeverRule(rule)}
                      aria-label={`删除底线：${rule}`}
                      title="删除"
                    >
                      <IconCloseMini />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Card 4 · 授权上下文与 AI 接入 (Zero-Form Context) */}
        <section className="lc4-twin-card lc4-ctx-card" aria-label="授权上下文与 AI 接入">
          <div className="lc4-ctx-list">
            {CONTEXT_CHANNELS.map((ch) => {
              const active = connectedChannels.includes(ch.key);
              return (
                <div key={ch.key} className="lc4-ctx-row">
                  <div className="lc4-ctx-info">
                    <span className={`lc4-ctx-icon ${active ? 'is-active' : ''}`}>
                      <IconChannelGlyph channel={ch.key} />
                    </span>
                    <div className="lc4-ctx-copy">
                      <strong>{ch.label}</strong>
                      <span>{ch.purpose}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={active}
                    aria-label={`${active ? '断开' : '开启'} ${ch.label}`}
                    className={`lc4-switch ${active ? 'is-on' : ''}`}
                    onClick={() => onToggleChannel(ch.key)}
                  >
                    <span className="lc4-switch-thumb" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="lc4-mcp-collapse">
            <button
              type="button"
              className="lc4-mcp-collapse-toggle"
              aria-expanded={mcpOpen}
              onClick={() => setMcpOpen((v) => !v)}
            >
              <span>接入 Claude / ChatGPT (MCP)</span>
              <IconChevronDown open={mcpOpen} />
            </button>

            {mcpOpen && (
              <div className="lc4-mcp-collapse-body">
                <div className="lc4-mcp-collapse-bar">
                  <div className="lc4-mcp-segmented is-compact" role="tablist" aria-label="选择 AI 客户端">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mcpClient === 'claude'}
                      className={mcpClient === 'claude' ? 'is-active' : ''}
                      onClick={() => onChangeMcpClient('claude')}
                    >
                      <IconClaudeGlyph />
                      <span>Claude</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mcpClient === 'chatgpt'}
                      className={mcpClient === 'chatgpt' ? 'is-active' : ''}
                      onClick={() => onChangeMcpClient('chatgpt')}
                    >
                      <IconChatGptGlyph />
                      <span>ChatGPT</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    className="lc4-mini-pill-btn is-accent"
                    onClick={() => onCopyText(mcpSnippet, '已复制 MCP 配置')}
                  >
                    复制 MCP 配置
                  </button>
                </div>
                <pre className="lc4-mcp-code is-compact">{mcpSnippet}</pre>
              </div>
            )}
          </div>
        </section>

        {/* Bottom Clear Path Loop-Closure CTA */}
        <button
          type="button"
          className="lc4-cobalt-pill is-full lc4-twin-ready-cta"
          onClick={onGoFindPeople}
        >
          <span>分身已就绪，去帮我找人</span>
          <IconArrowRight size={15} />
        </button>
      </div>
    </main>
  );
};

export default MyTwinView;
