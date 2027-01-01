import React, { useEffect, useRef, useState } from 'react';
import { HARD_NEVER_GUARDRAILS, type TwinMemorySnapshot } from './canvasApi';
import { normalizeRuleText } from './intentRouter';
import { TwinParticleOrb } from './TwinParticleOrb';
import { useDialogFocus } from './useDialogFocus';

export interface MemoryDrawerProps {
  open: boolean;
  twinName: string;
  userIntro: string;
  memory: TwinMemorySnapshot;
  highlightRule?: string | null;
  onClose: () => void;
  onSaveTwinName: (name: string) => void;
  onSaveUserIntro: (intro: string) => void;
  onAddRule: (text: string) => boolean;
  onRemovePreference: (pref: string) => void;
  onRemoveNeverRule: (rule: string) => void;
  onOpenRecalibrate?: () => void;
  onResetConversation?: () => void;
}

const IconClose: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="m4.2 4.2 7.6 7.6M11.8 4.2l-7.6 7.6"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
    />
  </svg>
);

export const MemoryDrawer: React.FC<MemoryDrawerProps> = ({
  open,
  twinName,
  userIntro,
  memory,
  highlightRule,
  onClose,
  onSaveTwinName,
  onSaveUserIntro,
  onAddRule,
  onRemovePreference,
  onRemoveNeverRule,
  onOpenRecalibrate,
  onResetConversation,
}) => {
  const [nameDraft, setNameDraft] = useState(twinName);
  const [introDraft, setIntroDraft] = useState(userIntro);
  const [ruleDraft, setRuleDraft] = useState('');
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const highlightElRef = useRef<HTMLLIElement | null>(null);
  const skipBlurCommitRef = useRef<'name' | 'intro' | null>(null);

  useDialogFocus(open, drawerRef);

  useEffect(() => {
    setNameDraft(twinName);
  }, [twinName]);

  useEffect(() => {
    setIntroDraft(userIntro);
  }, [userIntro]);

  useEffect(() => {
    if (!open || !highlightRule || !highlightElRef.current) return;
    highlightElRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [open, highlightRule]);

  if (!open) return null;

  const customNeverRules = memory.boundaries.never.filter(
    (r) => !HARD_NEVER_GUARDRAILS.includes(r),
  );

  // Unified flat Muse-style Memory list (boundaries simply carry a subtle amber dot)
  const unifiedItems: Array<{ kind: 'preference' | 'boundary'; text: string }> = [
    ...customNeverRules.map((text) => ({ kind: 'boundary' as const, text })),
    ...memory.preferences.map((text) => ({ kind: 'preference' as const, text })),
  ];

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
      aria-label="分身记忆"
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
            <strong>记忆</strong>
            <span className="lc4-drawer-count">
              {unifiedItems.length > 0 ? `${unifiedItems.length} 条记忆` : '随时对话增删'}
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
          {/* Pure Meta Muse Twin Identity Header (No fake persona / tone / sanitized card!) */}
          <div className="lc4-mem-id-card">
            <div className="lc4-mem-id-top">
              <TwinParticleOrb
                variant="ink"
                size={46}
                state="idle"
                showRings={false}
                ariaLabel="你的分身"
              />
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
                  aria-label="关于你"
                  placeholder="补充一句你在做什么（如：AI 硬件创始人）"
                />
              </div>
            </div>
          </div>

          {/* Single Clean Flat Memory List (Pure Meta Muse MEMORY.md Philosophy) */}
          <div className="lc4-drawer-group">
            <div className="lc4-mem-head">
              <h2>它记住的关于你</h2>
              <span className="lc4-mem-count">{unifiedItems.length}</span>
            </div>

            {unifiedItems.length === 0 ? (
              <p className="lc4-mem-empty">
                暂无记忆。在对话里说「记住…」或直接在下方写一句，分身就会长期记牢。
              </p>
            ) : (
              <ul className="lc4-mem-list">
                {unifiedItems.map((item) => {
                  const isHl = highlightRule === item.text;
                  return (
                    <li
                      key={`${item.kind}_${item.text}`}
                      ref={isHl ? highlightElRef : null}
                      className={`lc4-mem-row ${isHl ? 'is-highlighted' : ''}`}
                    >
                      <span
                        className={`lc4-mem-text ${item.kind === 'boundary' ? 'is-boundary' : ''}`}
                      >
                        {item.kind === 'boundary' && (
                          <i className="lc4-amber-dot" title="底线红线" aria-hidden="true" />
                        )}
                        <span>{item.text}</span>
                      </span>
                      <button
                        type="button"
                        className="lc4-mem-del"
                        onClick={() =>
                          item.kind === 'boundary'
                            ? onRemoveNeverRule(item.text)
                            : onRemovePreference(item.text)
                        }
                        aria-label={`忘掉：${item.text}`}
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

          <div className="lc4-mem-sovereignty">
            {onOpenRecalibrate && (
              <button
                type="button"
                className="lc4-text-action"
                onClick={() => {
                  onClose();
                  onOpenRecalibrate();
                }}
              >
                重新引导
              </button>
            )}
            {onResetConversation && (
              <button
                type="button"
                className="lc4-text-action"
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
            placeholder="告诉分身记住一件事…"
            aria-label="告诉分身记住一件事"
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
