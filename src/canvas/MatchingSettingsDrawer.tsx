import React, { useEffect, useRef, useState } from 'react';
import { BOARDY_CATEGORIES, type ScenarioKey } from './canvasApi';
import {
  type CanvasIntroRecord,
  type CanvasMatchingConfig,
  type IntroStatus,
} from './canvasStorage';
import { useDialogFocus } from './useDialogFocus';

export interface MatchingSettingsDrawerProps {
  open: boolean;
  initialAnchor?: 'settings' | 'history';
  config: CanvasMatchingConfig;
  intros: CanvasIntroRecord[];
  onClose: () => void;
  onUpdateConfig: (patch: Partial<CanvasMatchingConfig>, syncSummary?: string) => void;
  onOpenOnboardingRecalibrate: () => void;
  onJumpToIntroMsg: (record: CanvasIntroRecord) => void;
  onWithdrawIntro: (record: CanvasIntroRecord) => void;
  onRefreshIntroStatus: (record: CanvasIntroRecord) => void;
  onFeedbackIntro: (record: CanvasIntroRecord, feedback: 'spot_on' | 'off_target') => void;
  onCopyText: (text: string, msg: string) => Promise<boolean> | void;
  onStartFindFromConfig: () => void;
}

const STATUS_FILTERS: Array<{ id: 'all' | IntroStatus; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'sentinel', label: '待拍板' },
  { id: 'waiting_peer', label: '等对方' },
  { id: 'confirmed', label: '已引荐' },
];

const STATUS_BADGE_MAP: Record<IntroStatus, { label: string; cls: string }> = {
  sentinel: { label: '待你拍板', cls: 'is-amber' },
  waiting_peer: { label: '等待对方确认', cls: 'is-cobalt' },
  confirmed: { label: '已发双人引荐信', cls: 'is-emerald' },
  skipped: { label: '已跳过', cls: 'is-muted' },
  withdrawn: { label: '已撤回', cls: 'is-muted' },
  timeout: { label: '超时未复', cls: 'is-muted' },
};

const IconClose: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const MatchingSettingsDrawer: React.FC<MatchingSettingsDrawerProps> = ({
  open,
  initialAnchor = 'settings',
  config,
  intros,
  onClose,
  onUpdateConfig,
  onOpenOnboardingRecalibrate,
  onJumpToIntroMsg,
  onWithdrawIntro,
  onRefreshIntroStatus,
  onFeedbackIntro,
  onCopyText,
  onStartFindFromConfig,
}) => {
  const [summaryDraft, setSummaryDraft] = useState(config.targetSummary);
  const [statusFilter, setStatusFilter] = useState<'all' | IntroStatus>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedPing, setSavedPing] = useState(false);

  const drawerRef = useRef<HTMLDivElement | null>(null);
  const historyAnchorRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(open);
  const summaryDraftRef = useRef(summaryDraft);
  const targetSummaryRef = useRef(config.targetSummary);
  summaryDraftRef.current = summaryDraft;
  targetSummaryRef.current = config.targetSummary;

  useDialogFocus(open, drawerRef);

  useEffect(() => {
    setSummaryDraft(config.targetSummary);
  }, [config.targetSummary]);

  // Flush uncommitted targetSummary draft on ANY close (including Escape key)
  useEffect(() => {
    if (wasOpenRef.current && !open) {
      const clean = summaryDraftRef.current.trim();
      if (clean !== targetSummaryRef.current) {
        onUpdateConfig({ targetSummary: clean });
      }
    }
    wasOpenRef.current = open;
  }, [open, onUpdateConfig]);

  useEffect(() => {
    if (!open || initialAnchor !== 'history') return;
    window.setTimeout(() => {
      historyAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, [open, initialAnchor]);

  if (!open) return null;

  const pulseSaved = () => {
    setSavedPing(true);
    window.setTimeout(() => setSavedPing(false), 1200);
  };

  const filteredIntros = intros.filter((item) => {
    if (statusFilter === 'all') return true;
    return item.status === statusFilter;
  });

  const handleTogglePause = (pause: boolean, oneWeek = false) => {
    const pauseUntil = pause && oneWeek ? Date.now() + 7 * 24 * 60 * 60 * 1000 : null;
    onUpdateConfig(
      { matchingPaused: pause, pauseUntil },
      pause ? (oneWeek ? '已暂停自动匹配 1 周' : '已暂停自动匹配') : '已恢复自动匹配',
    );
    pulseSaved();
  };

  const handleSetCap = (cap: 1 | 3 | 5) => {
    if (cap === config.weeklyCap) return;
    onUpdateConfig({ weeklyCap: cap }, `每周引荐上限已调整为 ${cap} 位`);
    pulseSaved();
  };

  const handleSelectScenario = (sc: ScenarioKey) => {
    const meta = BOARDY_CATEGORIES.find((s) => s.id === sc);
    onUpdateConfig(
      {
        targetScenario: sc,
        targetSummary: config.targetSummary || meta?.prompt || '',
      },
      `当前找人方向已切为「${meta?.title.split('（')[0] || sc}」`,
    );
    pulseSaved();
  };

  const handleCommitSummary = () => {
    const clean = summaryDraft.trim();
    if (clean !== config.targetSummary) {
      onUpdateConfig({ targetSummary: clean }, '已更新长期找人目标');
      pulseSaved();
    }
  };

  const handleCopyLink = async (id: string, val: string, msg: string) => {
    const ok = await onCopyText(val, msg);
    if (ok !== false) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    }
  };

  return (
    <div
      className="lc4-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="引荐节奏与记录"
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
            <strong>引荐</strong>
            {savedPing ? (
              <span className="lc4-drawer-saved-pill">已自动保存</span>
            ) : (
              <span className="lc4-drawer-count">
                {config.matchingPaused ? '已暂停' : `${config.weeklyUsedCount}/${config.weeklyCap} 位/周`}
              </span>
            )}
          </div>
          <button
            type="button"
            className="lc4-modal-close"
            onClick={onClose}
            aria-label="关闭引荐抽屉"
          >
            <IconClose />
          </button>
        </div>

        <div className="lc4-drawer-body">
          {/* 1. Active / Pause Switch (Pure Boardy Essential) */}
          <div className="lc4-drawer-group">
            <div className={`lc4-ms-status-card ${config.matchingPaused ? 'is-paused' : ''}`}>
              <div className="lc4-ms-status-top">
                <div>
                  <strong>{config.matchingPaused ? '自动匹配已暂停' : '分身活跃找人中'}</strong>
                  <span>
                    {config.matchingPaused
                      ? config.pauseUntil
                        ? '已暂停 1 周，期间不会外发新的双盲请求'
                        : '已暂停自动匹配，随时可一键恢复'
                      : `本周已推 ${config.weeklyUsedCount} / ${config.weeklyCap} 位 · 双盲确认后引荐`}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!config.matchingPaused}
                  aria-label="切换自动匹配开关"
                  className={`lc4-switch ${!config.matchingPaused ? 'is-on' : ''}`}
                  onClick={() => handleTogglePause(!config.matchingPaused, false)}
                >
                  <span className="lc4-switch-thumb" />
                </button>
              </div>
              <div className="lc4-ms-pause-bar">
                {!config.matchingPaused ? (
                  <button
                    type="button"
                    className="lc4-text-action"
                    onClick={() => handleTogglePause(true, true)}
                  >
                    太忙了？暂停 1 周
                  </button>
                ) : (
                  <button
                    type="button"
                    className="lc4-text-action is-accent"
                    onClick={() => handleTogglePause(false, false)}
                  >
                    立即恢复
                  </button>
                )}
                <button
                  type="button"
                  className="lc4-text-action"
                  onClick={() => {
                    onClose();
                    onOpenOnboardingRecalibrate();
                  }}
                >
                  重新引导
                </button>
              </div>
            </div>

            {/* 2. Weekly Cap */}
            <div className="lc4-ms-block">
              <div className="lc4-ms-block-head">
                <span className="lc4-drawer-sublabel">每周引荐上限</span>
                <span className="lc4-ms-meta">
                  本周 {config.weeklyUsedCount} / {config.weeklyCap} 位
                </span>
              </div>
              <div className="lc4-seg-3" role="radiogroup" aria-label="每周引荐上限">
                {([1, 3, 5] as const).map((cap) => (
                  <button
                    key={cap}
                    type="button"
                    role="radio"
                    aria-checked={config.weeklyCap === cap}
                    className={`lc4-seg-btn ${config.weeklyCap === cap ? 'is-active' : ''}`}
                    onClick={() => handleSetCap(cap)}
                  >
                    {cap} 位/周
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Current Target Direction */}
            <div className="lc4-ms-block">
              <div className="lc4-ms-block-head">
                <span className="lc4-drawer-sublabel">当前找人方向</span>
                <button
                  type="button"
                  className="lc4-text-action is-accent"
                  onClick={() => {
                    handleCommitSummary();
                    onClose();
                    onStartFindFromConfig();
                  }}
                >
                  按此立即找人 →
                </button>
              </div>
              <div className="lc4-ms-scenario-chips" role="radiogroup" aria-label="当前找人方向">
                {BOARDY_CATEGORIES.map((sc) => {
                  const active = config.targetScenario === sc.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`lc4-ob-chip ${active ? 'is-active' : ''}`}
                      onClick={() => handleSelectScenario(sc.id)}
                    >
                      {sc.title.split('（')[0].split(' / ')[0]}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                maxLength={140}
                className="lc4-input"
                value={summaryDraft}
                onChange={(e) => setSummaryDraft(e.target.value)}
                onBlur={handleCommitSummary}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                    e.currentTarget.blur();
                  }
                }}
                placeholder="一句话描述你想认识哪类人…"
                aria-label="当前找人目标描述"
              />
            </div>
          </div>

          <div className="lc4-drawer-divider" />

          {/* 4. Lightweight Intro History */}
          <div ref={historyAnchorRef} className="lc4-drawer-group">
            <div className="lc4-mem-head">
              <h2>引荐记录</h2>
              <span className="lc4-mem-count">{intros.length}</span>
            </div>

            {intros.length > 0 && (
              <div className="lc4-history-filters" role="group" aria-label="按状态筛选引荐记录">
                {STATUS_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`lc4-filter-pill ${statusFilter === f.id ? 'is-active' : ''}`}
                    onClick={() => setStatusFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {filteredIntros.length === 0 ? (
              <p className="lc4-mem-empty">
                {intros.length === 0
                  ? '暂无引荐记录。说出你想认识谁，分身会先跨圈层聊完 4 轮再交给你拍板。'
                  : '该状态下暂无记录。'}
              </p>
            ) : (
              <ul className="lc4-history-list">
                {filteredIntros.map((rec) => {
                  const badge = STATUS_BADGE_MAP[rec.status] || STATUS_BADGE_MAP.sentinel;
                  const titleText =
                    rec.status === 'confirmed' && rec.peerUnlockedName
                      ? `${rec.peerUnlockedName}${rec.peerOrg ? ` · ${rec.peerOrg}` : ''}`
                      : rec.peerDisplayMasked;
                  return (
                    <li key={rec.id} className="lc4-history-card">
                      <div
                        className="lc4-history-card-main"
                        onClick={() => {
                          onClose();
                          onJumpToIntroMsg(rec);
                        }}
                      >
                        <div className="lc4-history-top">
                          <strong>{titleText}</strong>
                          <span className={`lc4-hist-badge ${badge.cls}`}>{badge.label}</span>
                        </div>
                        {rec.commonGround && (
                          <p className="lc4-history-desc">{rec.commonGround}</p>
                        )}
                      </div>

                      <div className="lc4-history-ops">
                        {rec.status === 'waiting_peer' && (
                          <>
                            {rec.peerConfirmUrl && (
                              <button
                                type="button"
                                className="lc4-receipt-op-btn"
                                onClick={() =>
                                  void handleCopyLink(
                                    rec.id,
                                    rec.peerConfirmUrl!,
                                    '已复制对方确认链接',
                                  )
                                }
                              >
                                {copiedId === rec.id ? '已复制' : '复制确认链'}
                              </button>
                            )}
                            {!rec.isDemoSend && (
                              <button
                                type="button"
                                className="lc4-receipt-op-btn"
                                onClick={() => onRefreshIntroStatus(rec)}
                              >
                                刷新状态
                              </button>
                            )}
                            <button
                              type="button"
                              className="lc4-receipt-op-btn"
                              onClick={() => onWithdrawIntro(rec)}
                            >
                              撤回并换人
                            </button>
                          </>
                        )}

                        {rec.status === 'confirmed' && (
                          <>
                            {rec.peerUnlockedEmail && (
                              <button
                                type="button"
                                className="lc4-receipt-op-btn"
                                onClick={() =>
                                  void handleCopyLink(
                                    rec.id,
                                    rec.peerUnlockedEmail!,
                                    '已复制对方邮箱',
                                  )
                                }
                              >
                                {copiedId === rec.id ? '已复制' : '复制邮箱'}
                              </button>
                            )}
                            <button
                              type="button"
                              className={`lc4-receipt-op-btn ${rec.qualityFeedback === 'spot_on' ? 'is-active-fb' : ''}`}
                              onClick={() => onFeedbackIntro(rec, 'spot_on')}
                            >
                              {rec.qualityFeedback === 'spot_on' ? '很对口 ✓' : '很对口'}
                            </button>
                            <button
                              type="button"
                              className={`lc4-receipt-op-btn ${rec.qualityFeedback === 'off_target' ? 'is-active-fb' : ''}`}
                              onClick={() => onFeedbackIntro(rec, 'off_target')}
                            >
                              {rec.qualityFeedback === 'off_target' ? '已微调' : '偏了'}
                            </button>
                          </>
                        )}

                        {(rec.status === 'sentinel' || rec.status === 'skipped') && (
                          <button
                            type="button"
                            className="lc4-receipt-op-btn"
                            onClick={() => {
                              onClose();
                              onJumpToIntroMsg(rec);
                            }}
                          >
                            回画布查看 ›
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
