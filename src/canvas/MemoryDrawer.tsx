import React, { useEffect, useRef, useState } from 'react';
import {
  HARD_NEVER_GUARDRAILS,
  type TwinMemorySnapshot,
  type TwinToneStyle,
} from './canvasApi';
import { normalizeRuleText } from './intentRouter';
import { TwinParticleOrb } from './TwinParticleOrb';
import { TwinSanitizedCardPreview } from './TwinSanitizedCardPreview';
import { useDialogFocus } from './useDialogFocus';

export interface MemoryDrawerProps {
  open: boolean;
  twinName: string;
  userIntro: string;
  targetSummary?: string;
  memory: TwinMemorySnapshot;
  highlightRule?: string | null;
  focusGuardrails?: boolean;
  onClose: () => void;
  onSaveTwinName: (name: string) => void;
  onSaveUserIntro: (intro: string) => void;
  onChangeToneStyle: (style: TwinToneStyle) => void;
  onAddRule: (text: string) => boolean;
  onRemovePreference: (pref: string) => void;
  onRemoveNeverRule: (rule: string) => void;
  onOpenRecalibrate?: () => void;
  onResetConversation?: () => void;
  onExportBackup?: () => void;
}

const TONE_OPTIONS: ReadonlyArray<{ id: TwinToneStyle; label: string; sample: string }> = [
  {
    id: 'direct',
    label: '直接干练',
    sample: '「先对齐两点硬条件：是否本人直聊拍板、近半年是否出手？对上再安排双方互换邮箱。」',
  },
  {
    id: 'warm',
    label: '温和开放',
    sample: '「很高兴替两边先打个照面，方便先聊聊您最近最关注的方向，看看有没有舒服的切入点？」',
  },
  {
    id: 'rigorous',
    label: '严谨务实',
    sample: '「正式引荐前先对齐客观前提与保密边界：估值与排他留给真人直聊，此处仅核验方向契合。」',
  },
];

const QUICK_SEED_PREFS = ['仅推可直接拍板的决策人', '优先一线实战背景'];
const QUICK_SEED_BOUNDS = ['绝不提前报估值或底价', '以后别推融资中介'];

const IconClose: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="m4.2 4.2 7.6 7.6M11.8 4.2l-7.6 7.6" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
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
    <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const MemoryDrawer: React.FC<MemoryDrawerProps> = ({
  open,
  twinName,
  userIntro,
  targetSummary,
  memory,
  highlightRule,
  focusGuardrails,
  onClose,
  onSaveTwinName,
  onSaveUserIntro,
  onChangeToneStyle,
  onAddRule,
  onRemovePreference,
  onRemoveNeverRule,
  onOpenRecalibrate,
  onResetConversation,
  onExportBackup,
}) => {
  const [nameDraft, setNameDraft] = useState(twinName);
  const [introDraft, setIntroDraft] = useState(userIntro);
  const [ruleDraft, setRuleDraft] = useState('');
  const [guardrailsOpen, setGuardrailsOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const highlightElRef = useRef<HTMLLIElement | null>(null);
  const guardrailsElRef = useRef<HTMLDivElement | null>(null);
  const skipBlurCommitRef = useRef<'name' | 'intro' | null>(null);

  useDialogFocus(open, drawerRef);

  useEffect(() => {
    setNameDraft(twinName);
  }, [twinName]);

  useEffect(() => {
    setIntroDraft(userIntro);
  }, [userIntro]);

  useEffect(() => {
    if (!open) return;
    if (focusGuardrails) {
      setGuardrailsOpen(true);
      window.setTimeout(() => {
        guardrailsElRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    } else if (highlightRule && highlightElRef.current) {
      highlightElRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [open, highlightRule, focusGuardrails]);

  if (!open) return null;

  const activeTone: TwinToneStyle = memory.toneStyle || 'direct';
  const customNeverRules = memory.boundaries.never.filter(
    (r) => !HARD_NEVER_GUARDRAILS.includes(r),
  );
  const totalUserRules = memory.preferences.length + customNeverRules.length;

  const commitName = () => {
    if (skipBlurCommitRef.current === 'name') {
      skipBlurCommitRef.current = null;
      return;
    }
    const clean = nameDraft.trim() || '我的分身';
    setNameDraft(clean);
    if (clean !== twinName) onSaveTwinName(clean);
  };

  const commitIntro = () => {
    if (skipBlurCommitRef.current === 'intro') {
      skipBlurCommitRef.current = null;
      return;
    }
    const clean = introDraft.trim();
    setIntroDraft(clean);
    if (clean !== userIntro) onSaveUserIntro(clean);
  };

  const handleSubmitRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRuleText(ruleDraft);
    const meaningful = (cleaned.match(/[\p{L}\p{N}]/gu) || []).length;
    if (meaningful < 2) return;
    const added = onAddRule(ruleDraft.trim());
    if (added) setRuleDraft('');
  };

  return (
    <div
      className="lc4-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="分身记忆与人设"
      onClick={onClose}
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
            <strong>记忆与人设</strong>
            <span className="lc4-drawer-count">
              {userIntro.trim() ? '背景已锚定' : '待补背景'} · {memory.preferences.length} 偏好 ·{' '}
              {customNeverRules.length} 底线
            </span>
          </div>
          <button
            type="button"
            className="lc4-modal-close"
            onClick={onClose}
            aria-label="关闭记忆抽屉"
          >
            <IconClose />
          </button>
        </div>

        <div className="lc4-drawer-body">
          {/* Non-Web2 AI Identity Card Header */}
          <div className="lc4-mem-id-card">
            <div className="lc4-mem-id-top">
              <TwinParticleOrb variant="cobalt" size={52} state="idle" ariaLabel="你的分身形象" />
              <div className="lc4-mem-id-fields">
                <input
                  type="text"
                  className="lc4-mem-inline-name"
                  value={nameDraft}
                  maxLength={24}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={commitName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      e.stopPropagation();
                      skipBlurCommitRef.current = 'name';
                      setNameDraft(twinName);
                      e.currentTarget.blur();
                    }
                  }}
                  aria-label="分身名字"
                  placeholder="我的分身"
                />
                <input
                  type="text"
                  className="lc4-mem-inline-bio"
                  value={introDraft}
                  maxLength={120}
                  onChange={(e) => setIntroDraft(e.target.value)}
                  onBlur={commitIntro}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                      e.currentTarget.blur();
                    } else if (e.key === 'Escape') {
                      e.stopPropagation();
                      skipBlurCommitRef.current = 'intro';
                      setIntroDraft(userIntro);
                      e.currentTarget.blur();
                    }
                  }}
                  aria-label="一句话介绍"
                  placeholder="点击补充你正在做什么（例如：AI 硬件创始人 · A 轮融资中）"
                />
              </div>
            </div>

            <div className="lc4-mem-id-tone">
              <span className="lc4-drawer-sublabel">代聊语气</span>
              <div className="lc4-tone-pills" role="radiogroup" aria-label="代聊语气">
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
            <p className="lc4-mem-tone-sample">
              {(TONE_OPTIONS.find((t) => t.id === activeTone) || TONE_OPTIONS[0]).sample}
            </p>
          </div>

          {/* Live External Masked Twin Card Preview */}
          <TwinSanitizedCardPreview
            twinName={twinName}
            userIntro={userIntro}
            neverCount={customNeverRules.length + HARD_NEVER_GUARDRAILS.length}
            targetSummary={targetSummary}
          />

          {/* Section 1: Preferences */}
          <div className="lc4-drawer-group">
            <div className="lc4-mem-head">
              <h2>它会优先找</h2>
              <span className="lc4-mem-count">{memory.preferences.length}</span>
            </div>
            {memory.preferences.length === 0 ? (
              <div className="lc4-mem-empty-box">
                <p className="lc4-mem-empty">在对话里直接说「记住…」，或点下方高频偏好一键补回：</p>
                <div className="lc4-ob-tag-row">
                  {QUICK_SEED_PREFS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      className="lc4-ob-mini-tag"
                      onClick={() => onAddRule(`记住：${p}`)}
                    >
                      + {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <ul className="lc4-mem-list">
                {memory.preferences.map((pref) => {
                  const isHl = highlightRule === pref;
                  return (
                    <li
                      key={pref}
                      ref={isHl ? highlightElRef : null}
                      className={`lc4-mem-row ${isHl ? 'is-highlighted' : ''}`}
                    >
                      <span className="lc4-mem-text">{pref}</span>
                      <button
                        type="button"
                        className="lc4-mem-del"
                        onClick={() => onRemovePreference(pref)}
                        aria-label={`移除偏好：${pref}`}
                      >
                        <IconClose size={13} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="lc4-drawer-divider" />

          {/* Section 2: Custom Boundaries */}
          <div className="lc4-drawer-group">
            <div className="lc4-mem-head">
              <h2>它绝不越界</h2>
              <span className="lc4-mem-count">{customNeverRules.length}</span>
            </div>
            {customNeverRules.length === 0 ? (
              <div className="lc4-mem-empty-box">
                <p className="lc4-mem-empty">
                  需要额外红线时，直接说「以后别推中介」或点下方常用底线：
                </p>
                <div className="lc4-ob-tag-row">
                  {QUICK_SEED_BOUNDS.map((b) => (
                    <button
                      key={b}
                      type="button"
                      className="lc4-ob-mini-tag"
                      onClick={() => onAddRule(`底线：${b}`)}
                    >
                      + {b}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <ul className="lc4-mem-list">
                {customNeverRules.map((rule) => {
                  const isHl = highlightRule === rule;
                  return (
                    <li
                      key={rule}
                      ref={isHl ? highlightElRef : null}
                      className={`lc4-mem-row ${isHl ? 'is-highlighted' : ''}`}
                    >
                      <span className="lc4-mem-text is-boundary">
                        <i className="lc4-amber-dot" aria-hidden="true" />
                        <span>{rule}</span>
                      </span>
                      <button
                        type="button"
                        className="lc4-mem-del"
                        onClick={() => onRemoveNeverRule(rule)}
                        aria-label={`移除底线：${rule}`}
                      >
                        <IconClose size={13} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="lc4-sys-guard-box" ref={guardrailsElRef}>
              <button
                type="button"
                className="lc4-sys-guard-toggle"
                aria-expanded={guardrailsOpen}
                onClick={() => setGuardrailsOpen((v) => !v)}
              >
                <span>默认安全护栏（{HARD_NEVER_GUARDRAILS.length} 条固定生效）</span>
                <IconChevronDown open={guardrailsOpen} />
              </button>
              {guardrailsOpen && (
                <ul className="lc4-sys-guard-list">
                  {HARD_NEVER_GUARDRAILS.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="lc4-drawer-divider" />

          {/* User Sovereignty Controls */}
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
                重新校准分身
              </button>
            )}
            {onExportBackup && (
              <button type="button" className="lc4-mini-pill-btn" onClick={onExportBackup}>
                导出记忆备份
              </button>
            )}
            {onResetConversation && (
              <button
                type="button"
                className="lc4-mini-pill-btn"
                onClick={() => {
                  onClose();
                  onResetConversation();
                }}
              >
                清空当前对话
              </button>
            )}
          </div>
        </div>

        <form className="lc4-drawer-foot-form" onSubmit={handleSubmitRule}>
          <input
            type="text"
            className="lc4-drawer-foot-input"
            value={ruleDraft}
            maxLength={80}
            onChange={(e) => setRuleDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) {
                e.preventDefault();
                return;
              }
              if (e.key === 'Escape' && ruleDraft) {
                e.stopPropagation();
                setRuleDraft('');
              }
            }}
            placeholder="补一句新偏好或底线…"
            aria-label="新增一条偏好或底线"
          />
          <button
            type="submit"
            className="lc4-mini-pill-btn is-accent"
            disabled={!ruleDraft.trim()}
          >
            记住
          </button>
        </form>
      </div>
    </div>
  );
};
