import React, { useEffect, useRef, useState } from 'react';
import { AIProfileImporter, type ImportedAiProfile } from './AIProfileImporter';
import {
  type CanvasCapabilitiesSnapshot,
  getMcpConfigSnippet,
  getMcpEndpointUrl,
} from './canvasApi';
import { useDialogFocus } from './useDialogFocus';

export interface ConnectDrawerProps {
  open: boolean;
  connectedChannels: string[];
  linkedEmail?: string;
  maskedPhone?: string;
  linkedinUrl: string;
  sessionToken?: string;
  capabilities?: CanvasCapabilitiesSnapshot | null;
  mcpClient: 'claude' | 'chatgpt';
  onClose: () => void;
  onToggleChannel: (channelKey: string) => void;
  onSaveLinkedinUrl: (url: string) => void;
  onApplyAiProfile?: (profile: ImportedAiProfile) => void;
  onOpenBindContact: () => void;
  onOpenRecalibrate?: () => void;
  onLogout?: () => void;
  onChangeMcpClient: (client: 'claude' | 'chatgpt') => void;
  onCopyText: (text: string, toastMsg: string) => void;
}

const IconClose: React.FC = () => (
  <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="m4.2 4.2 7.6 7.6M11.8 4.2l-7.6 7.6" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
  </svg>
);

const IconClaudeGlyph: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M8 1.8v12.4M1.8 8h12.4M3.6 3.6l8.8 8.8M12.4 3.6l-8.8 8.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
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
          <path d="M8 2.2a5.5 5.5 0 0 0-4.7 8.4L2.5 13.5l3-.8A5.5 5.5 0 1 0 8 2.2Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
        </svg>
      );
    case 'imessage':
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 2.6c3.2 0 5.7 2.1 5.7 4.7s-2.5 4.7-5.7 4.7c-.8 0-1.6-.1-2.3-.4L2.8 13l.7-2.6A4.4 4.4 0 0 1 2.3 7.3C2.3 4.7 4.8 2.6 8 2.6Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
        </svg>
      );
    case 'calendar':
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2.2" y="3.2" width="11.6" height="10.4" rx="2" stroke="currentColor" strokeWidth="1.25" />
          <path d="M5.2 1.8v2.6M10.8 1.8v2.6M2.2 6.6h11.6" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.2" stroke="currentColor" strokeWidth="1.25" />
          <path d="M5.2 7v3.8M5.2 5v.1M7.8 10.8V7m0 1.4c0-1 1-1.5 1.8-1.5s1.4.6 1.4 1.7v2.2" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="3.5" width="12" height="9" rx="1.8" stroke="currentColor" strokeWidth="1.25" />
          <path d="m2.5 4.4 5.5 4 5.5-4" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

export function validateLinkedinUrl(raw: string): string | null {
  const clean = raw.trim();
  if (!clean) return '';
  if (/\s/.test(clean)) return null;
  const candidate = /^https?:\/\//i.test(clean)
    ? clean
    : /^[a-z][a-z0-9+.-]*:/i.test(clean)
      ? ''
      : `https://${clean}`;
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) return null;
    if (!parsed.pathname || parsed.pathname === '/') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const AI_DISPATCH_PROMPT =
  '请根据我们刚才聊的方向，整理一段 80 字简介，通过 LokaChat 替我跨圈层找 1 位最匹配的决策人先聊 4 轮，你先给我看简介确认后再发出。';

export const ConnectDrawer: React.FC<ConnectDrawerProps> = ({
  open,
  connectedChannels,
  linkedEmail,
  maskedPhone,
  linkedinUrl,
  sessionToken,
  capabilities,
  mcpClient,
  onClose,
  onToggleChannel,
  onSaveLinkedinUrl,
  onApplyAiProfile,
  onOpenBindContact,
  onOpenRecalibrate,
  onLogout,
  onChangeMcpClient,
  onCopyText,
}) => {
  const [liDraft, setLiDraft] = useState(linkedinUrl);
  const [liError, setLiError] = useState('');
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(open);
  const liDraftRef = useRef(liDraft);
  const linkedinUrlRef = useRef(linkedinUrl);
  liDraftRef.current = liDraft;
  linkedinUrlRef.current = linkedinUrl;

  useDialogFocus(open, drawerRef);

  useEffect(() => {
    setLiDraft(linkedinUrl);
    setLiError('');
  }, [linkedinUrl]);

  const commitLinkedin = (raw: string) => {
    const validated = validateLinkedinUrl(raw);
    if (validated === null) {
      setLiError('请输入有效的 https://linkedin.com/in/... 主页链接');
      return;
    }
    setLiError('');
    if (validated !== linkedinUrl) onSaveLinkedinUrl(validated);
  };

  // Flush valid LinkedIn changes (including clearing) & reset invalid draft on ANY drawer close (backdrop/X/Esc/GoBind)
  useEffect(() => {
    if (wasOpenRef.current && !open) {
      const validated = validateLinkedinUrl(liDraftRef.current);
      if (validated !== null && validated !== linkedinUrlRef.current) {
        onSaveLinkedinUrl(validated);
      } else {
        setLiDraft(linkedinUrlRef.current);
      }
      setLiError('');
    }
    wasOpenRef.current = open;
  }, [open, onSaveLinkedinUrl]);

  // Persist valid LinkedIn URL smoothly on debounce so closing never loses draft
  useEffect(() => {
    if (!open) return;
    const validated = validateLinkedinUrl(liDraft);
    if (validated === null || !validated || validated === linkedinUrl) return;
    const id = window.setTimeout(() => {
      onSaveLinkedinUrl(validated);
    }, 600);
    return () => window.clearTimeout(id);
  }, [open, liDraft, linkedinUrl, onSaveLinkedinUrl]);

  if (!open) return null;

  const emailOn = Boolean(linkedEmail) && connectedChannels.includes('email');
  const linkedinOn = connectedChannels.includes('linkedin');
  const whatsappOn = Boolean(maskedPhone) && connectedChannels.includes('whatsapp');
  const imessageOn = Boolean(maskedPhone) && connectedChannels.includes('imessage');
  const effectiveActiveCount = [emailOn, linkedinOn, whatsappOn, imessageOn].filter(Boolean).length;

  const hasRealToken = Boolean(sessionToken && !sessionToken.startsWith('tok_local_'));
  const previewSnippet = getMcpConfigSnippet('claude', sessionToken, true);
  const copySnippet = getMcpConfigSnippet('claude', sessionToken, false);
  const endpointUrl = getMcpEndpointUrl();
  const maskedTokenDisplay = sessionToken
    ? `${sessionToken.slice(0, 6)}••••${sessionToken.slice(-4)}`
    : '完成联络绑定后生成';

  const handleCloseSafe = () => {
    onClose();
  };

  const handleCopyAuthSensitive = (text: string, msg: string) => {
    if (!sessionToken) {
      onClose();
      onOpenBindContact();
      return;
    }
    onCopyText(text, msg);
  };

  return (
    <div
      className="lc4-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="上下文来源与连接"
      onClick={handleCloseSafe}
    >
      <div
        ref={drawerRef}
        tabIndex={-1}
        className="lc4-drawer"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lc4-sheet-handle" aria-hidden="true" />
        <div className="lc4-drawer-head">
          <div className="lc4-drawer-title-group">
            <strong>连接与接入</strong>
            <span className="lc4-drawer-count">{effectiveActiveCount} 已开</span>
          </div>
          <button
            type="button"
            className="lc4-modal-close"
            onClick={handleCloseSafe}
            aria-label="关闭连接抽屉"
          >
            <IconClose />
          </button>
        </div>

        <div className="lc4-drawer-body">
          {/* Layer 0: AI Profile Importer (ChatGPT / Claude -> Twin DNA) */}
          {onApplyAiProfile && (
            <AIProfileImporter
              onApplyProfile={onApplyAiProfile}
              onNotify={(msg) => onCopyText('', msg)}
            />
          )}

          {/* Group 1: Meta Muse-Aligned Email & Calendar OAuth Authorization */}
          <div className="lc4-drawer-group">
            <span className="lc4-drawer-sublabel">邮箱与日历授权</span>
            <div className="lc4-ctx-list">
              <div className="lc4-ctx-row is-col">
                <div className="lc4-ctx-row-main">
                  <div className="lc4-ctx-info">
                    <span className={`lc4-ctx-icon ${emailOn ? 'is-active' : ''}`}>
                      <IconChannelGlyph channel="email" />
                    </span>
                    <div className="lc4-ctx-copy">
                      <strong>Gmail / Outlook 工作邮箱</strong>
                      <span>
                        {linkedEmail
                          ? `已授权 ${linkedEmail} · 发信前必须经你确认`
                          : '一键授权后接收双人引荐信，绝不擅自群发'}
                      </span>
                    </div>
                  </div>
                  {linkedEmail ? (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={emailOn}
                      aria-label="切换工作邮箱同步"
                      className={`lc4-switch ${emailOn ? 'is-on' : ''}`}
                      onClick={() => onToggleChannel('email')}
                    >
                      <span className="lc4-switch-thumb" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="lc4-mini-pill-btn is-accent"
                      onClick={() => {
                        onClose();
                        onOpenBindContact();
                      }}
                    >
                      授权连接
                    </button>
                  )}
                </div>
                <div className="lc4-conn-perm-tags">
                  <span>✓ 仅读公开背景与签名</span>
                  <span>✓ 发信前必须本人点头</span>
                  <span>✓ 随时撤销授权</span>
                </div>
              </div>

              <div className="lc4-ctx-row">
                <div className="lc4-ctx-info">
                  <span className={`lc4-ctx-icon ${connectedChannels.includes('calendar') ? 'is-active' : ''}`}>
                    <IconChannelGlyph channel="calendar" />
                  </span>
                  <div className="lc4-ctx-copy">
                    <strong>Google Calendar / 日历</strong>
                    <span>仅读取忙闲时段，不看具体日程内容</span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={connectedChannels.includes('calendar')}
                  aria-label="切换日历忙闲授权"
                  className={`lc4-switch ${connectedChannels.includes('calendar') ? 'is-on' : ''}`}
                  onClick={() => onToggleChannel('calendar')}
                >
                  <span className="lc4-switch-thumb" />
                </button>
              </div>

              <div className="lc4-ctx-row is-col">
                <div className="lc4-ctx-row-main">
                  <div className="lc4-ctx-info">
                    <span className={`lc4-ctx-icon ${linkedinOn ? 'is-active' : ''}`}>
                      <IconChannelGlyph channel="linkedin" />
                    </span>
                    <div className="lc4-ctx-copy">
                      <strong>LinkedIn 主页</strong>
                      <span>帮助分身核对公开履历与圈层交集</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={linkedinOn}
                    aria-label="切换 LinkedIn 同步"
                    className={`lc4-switch ${linkedinOn ? 'is-on' : ''}`}
                    onClick={() => onToggleChannel('linkedin')}
                  >
                    <span className="lc4-switch-thumb" />
                  </button>
                </div>
                {linkedinOn && (
                  <>
                    <input
                      type="url"
                      className="lc4-ctx-inline-url"
                      value={liDraft}
                      maxLength={180}
                      onChange={(e) => {
                        setLiDraft(e.target.value);
                        if (liError) setLiError('');
                      }}
                      onBlur={() => commitLinkedin(liDraft)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
                      }}
                      placeholder="粘贴你的 linkedin.com/in/... 链接"
                      aria-label="LinkedIn 主页链接"
                    />
                    {liError && <span className="lc4-form-error">{liError}</span>}
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="lc4-drawer-divider" />

          {/* Group 2: Reachability Channels (Strictly bound to verified phone) */}
          <div className="lc4-drawer-group">
            <span className="lc4-drawer-sublabel">进展通知通道</span>
            <div className="lc4-ctx-list">
              {(
                [
                  {
                    key: 'whatsapp',
                    label: 'WhatsApp',
                    desc: maskedPhone ? `已关联 ${maskedPhone}` : '绑定手机后可接收拍板通知',
                    on: whatsappOn,
                  },
                  {
                    key: 'imessage',
                    label: 'iMessage',
                    desc: maskedPhone ? `已关联 ${maskedPhone}` : '绑定手机后可发消息派分身找人',
                    on: imessageOn,
                  },
                ] as const
              ).map((ch) => (
                <div key={ch.key} className="lc4-ctx-row">
                  <div className="lc4-ctx-info">
                    <span className={`lc4-ctx-icon ${ch.on ? 'is-active' : ''}`}>
                      <IconChannelGlyph channel={ch.key} />
                    </span>
                    <div className="lc4-ctx-copy">
                      <strong>{ch.label}</strong>
                      <span>{ch.desc}</span>
                    </div>
                  </div>
                  {maskedPhone ? (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={ch.on}
                      aria-label={`切换 ${ch.label}`}
                      className={`lc4-switch ${ch.on ? 'is-on' : ''}`}
                      onClick={() => onToggleChannel(ch.key)}
                    >
                      <span className="lc4-switch-thumb" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="lc4-mini-pill-btn"
                      onClick={() => {
                        onClose();
                        onOpenBindContact();
                      }}
                    >
                      去绑定
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lc4-drawer-divider" />

          {/* Group 3: Real Differentiated Claude (Remote MCP) vs ChatGPT (Connector URL + Bearer) */}
          <div className="lc4-drawer-group">
            <span className="lc4-drawer-sublabel">在你的 AI 里直接派分身干活</span>
            <div className="lc4-mcp-collapse-bar">
              <div
                className="lc4-mcp-segmented is-compact"
                role="tablist"
                aria-label="选择 AI 客户端"
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    onChangeMcpClient(mcpClient === 'claude' ? 'chatgpt' : 'claude');
                  }
                }}
              >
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
              {mcpClient === 'claude' && (
                <button
                  type="button"
                  className="lc4-mini-pill-btn is-accent"
                  onClick={() => handleCopyAuthSensitive(copySnippet, '已复制 Claude 接入配置')}
                >
                  {sessionToken ? '复制配置' : '绑定后复制'}
                </button>
              )}
            </div>

            {mcpClient === 'claude' ? (
              <div role="tabpanel" aria-label="Claude MCP 配置">
                <pre className="lc4-mcp-code is-compact">{previewSnippet}</pre>
                {!hasRealToken && sessionToken && (
                  <p className="lc4-mem-empty" style={{ marginTop: 6 }}>
                    当前为本地演示令牌，连接线上服务后自动切换为正式密钥。
                  </p>
                )}
              </div>
            ) : (
              <div role="tabpanel" aria-label="ChatGPT 连接器配置" className="lc4-gpt-fields">
                <div className="lc4-gpt-field-row">
                  <div>
                    <small>服务地址（Connector URL）</small>
                    <code className="lc4-mono-val">{endpointUrl}</code>
                  </div>
                  <button
                    type="button"
                    className="lc4-mini-pill-btn"
                    onClick={() => onCopyText(endpointUrl, '已复制服务地址')}
                  >
                    复制
                  </button>
                </div>
                <div className="lc4-gpt-field-row">
                  <div>
                    <small>认证密钥（Bearer Token）</small>
                    <code className="lc4-mono-val">{maskedTokenDisplay}</code>
                  </div>
                  <button
                    type="button"
                    className="lc4-mini-pill-btn is-accent"
                    onClick={() =>
                      handleCopyAuthSensitive(sessionToken || '', '已复制认证密钥')
                    }
                  >
                    {sessionToken ? '复制密钥' : '去绑定'}
                  </button>
                </div>
              </div>
            )}

            <div className="lc4-mcp-prompt-row">
              <span>接入后直接对 AI 说：</span>
              <button
                type="button"
                className="lc4-mini-pill-btn"
                onClick={() => onCopyText(AI_DISPATCH_PROMPT, '已复制派活口令')}
              >
                复制派活口令
              </button>
            </div>
          </div>

          <div className="lc4-drawer-divider" />

          {/* Group 4: Honest Built-In Core & Reserved External API Ports Readiness */}
          {capabilities && (
            <>
              <div className="lc4-drawer-group">
                <div className="lc4-cap-header">
                  <span className="lc4-drawer-sublabel">底层引擎与外部接口状态</span>
                  <span className={`lc4-cap-mode-pill ${capabilities.source === 'backend' ? 'is-live' : ''}`}>
                    {capabilities.source === 'backend' ? '后端已联通' : '静态预览'}
                  </span>
                </div>
                <div className="lc4-cap-core-bar">
                  <span>
                    双边图谱 {capabilities.coreLive.bilateralNetworkMembers} 人 · 实名决策人库{' '}
                    {capabilities.coreLive.verifiedCorpusCount.toLocaleString()}+
                  </span>
                  <span>
                    {capabilities.coreLive.sqlitePersistence ? 'SQLite 持久化运行中' : '本地离线模式'}
                  </span>
                </div>
                <div className="lc4-cap-list">
                  {capabilities.ports.map((port) => (
                    <div key={port.id} className="lc4-cap-row">
                      <div className="lc4-cap-row-top">
                        <span className={`lc4-cap-dot ${port.configured ? 'is-live' : ''}`} aria-hidden="true" />
                        <strong className="lc4-cap-title">{port.title}</strong>
                        <span className={`lc4-cap-state ${port.configured ? 'is-live' : ''}`}>
                          {port.configured ? '已接入' : '预留槽位'}
                        </span>
                      </div>
                      <span className="lc4-cap-desc">{port.statusLabel}</span>
                      {!port.configured && port.envVars.length > 0 && (
                        <code className="lc4-cap-env">{port.envVars.slice(0, 3).join(' · ')}</code>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <div className="lc4-drawer-divider" />
            </>
          )}

          {/* Privacy Boundary & Account Sovereignty Footer */}
          <div className="lc4-drawer-group">
            <p className="lc4-conn-privacy-line">
              隐私红线：仅用于双盲核验与引荐投递，不替你群发、不改公开资料，双方同意前零联系方式暴露。
            </p>
            <div className="lc4-mem-sovereignty">
              {onOpenRecalibrate && (
                <button
                  type="button"
                  className="lc4-mini-pill-btn"
                  onClick={() => {
                    onClose();
                    onOpenRecalibrate();
                  }}
                >
                  重新引导与邮箱授权
                </button>
              )}
              {onLogout && (
                <button
                  type="button"
                  className="lc4-mini-pill-btn is-danger-ghost"
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                >
                  退出并清空本地会话
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
