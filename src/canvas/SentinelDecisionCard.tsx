import React, { useEffect, useState } from 'react';
import {
  type EmailThreadSnapshot,
  type InboundEmailSimScenario,
  type MomentCardData,
  type MutualCcIntro,
  type TwinLoungeRound,
} from './canvasApi';
import {
  IconArrowRight,
  IconArrowUpRight,
  IconCheck,
  IconChevronDown,
  IconCopy,
  IconMail,
  IconShieldCheck as IconShield,
} from './CanvasIcons';
import { TwinParticleOrb } from './TwinParticleOrb';

export interface ChatFeedItem {
  id: string;
  kind: 'round' | 'peer' | 'mine' | 'shield';
  text: string;
  delayMs?: number;
}

export interface MissionCardState {
  phase: 'loading' | 'chatting' | 'sentinel' | 'waiting_peer' | 'outreach' | 'confirmed' | 'skipped';
  prompt: string;
  categoryLabel?: string;
  missionId: string;
  missionVersion: number;
  candidateIndex: number;
  seenPeerNames: string[];
  moment: MomentCardData | null;
  chatItems: ChatFeedItem[];
  visibleCount: number;
  transcriptOpen: boolean;
  outreachStep: 0 | 1 | 2 | 3;
  guestUrl?: string;
  receptionId?: string;
  guestToken?: string;
  receptionVersion?: number;
  ccIntro: MutualCcIntro | null;
  emailThread?: EmailThreadSnapshot | null;
  confirmedSenderName?: string;
  confirmedSenderEmail?: string;
  confirmedSenderBio?: string;
  qualityFeedback?: 'spot_on' | 'off_target';
  isDemoSend?: boolean;
  busy: boolean;
}

export interface SentinelDecisionCardProps {
  msgId: string;
  twinName: string;
  senderDisplayName: string;
  senderEmail?: string;
  userIntro: string;
  mission: MissionCardState;
  activeNeverRule?: string;
  allowOrbMotion?: boolean;
  onSkipToResult: (msgId: string) => void;
  onToggleTranscript: (msgId: string) => void;
  onApprove: (msgId: string, mission: MissionCardState) => void;
  onSimulatePeerAccept: (msgId: string, mission: MissionCardState) => void;
  onRefreshWaitingStatus?: (msgId: string, mission: MissionCardState) => void;
  onWithdrawWaiting?: (msgId: string, mission: MissionCardState) => void;
  onNextCandidate: (msgId: string, mission: MissionCardState, reason?: string) => void;
  onFeedbackConfirmed?: (msgId: string, mission: MissionCardState, feedback: 'spot_on' | 'off_target') => void;
  onReplyInEmailThread?: (
    msgId: string,
    mission: MissionCardState,
    text: string,
  ) => Promise<boolean> | void;
  onSimulateInboundEmail?: (
    msgId: string,
    mission: MissionCardState,
    scenario: InboundEmailSimScenario,
  ) => void;
  calendarConnected?: boolean;
  onOpenConnectCalendar?: () => void;
  onInspectBoundary: (rule?: string) => void;
  onCopyText: (text: string, msg: string) => Promise<boolean> | void;
}

interface KvRow {
  label: string;
  value: string;
  tone?: 'default' | 'emerald' | 'amber';
}

export function cleanAnonymousRole(raw?: string, fallback?: string): string {
  if (!raw) return fallback || '已核验决策人';
  return raw.replace(/\s*·\s*匿名\s*$/g, '').trim();
}

export function buildChatFeedFromRounds(
  rounds: TwinLoungeRound[],
  shieldText?: string,
): ChatFeedItem[] {
  const items: ChatFeedItem[] = [];
  for (const r of rounds) {
    items.push({
      id: `r_${r.round}_lbl`,
      kind: 'round',
      text: `第 ${r.round} 轮 · ${r.stageTitle}`,
      delayMs: 180,
    });
    const myMs = Math.max(460, Math.min(720, Math.round((r.myTypingMs || 560) * 0.72)));
    const peerMs = Math.max(480, Math.min(780, Math.round((r.peerTypingMs || 680) * 0.65)));
    if (r.firstSpeaker === 'peer_twin') {
      items.push({ id: `r_${r.round}_peer`, kind: 'peer', text: r.peerTwinLine, delayMs: peerMs });
      if (r.boundaryIntercept) {
        items.push({
          id: `r_${r.round}_shield`,
          kind: 'shield',
          text: shieldText || '敏感条款已留给两位真人直聊',
          delayMs: 180,
        });
      }
      items.push({ id: `r_${r.round}_mine`, kind: 'mine', text: r.myTwinLine, delayMs: myMs });
    } else {
      items.push({ id: `r_${r.round}_mine`, kind: 'mine', text: r.myTwinLine, delayMs: myMs });
      items.push({ id: `r_${r.round}_peer`, kind: 'peer', text: r.peerTwinLine, delayMs: peerMs });
      if (r.boundaryIntercept) {
        items.push({
          id: `r_${r.round}_shield`,
          kind: 'shield',
          text: shieldText || '敏感条款已留给两位真人直聊',
          delayMs: 180,
        });
      }
    }
  }
  return items;
}

export function resolvePeerEmail(moment: MomentCardData, ccIntro?: MutualCcIntro | null): string | null {
  if (moment.peer.email?.trim()) return moment.peer.email.trim();
  if (ccIntro?.peerEmail?.trim()) return ccIntro.peerEmail.trim();
  return null;
}

function buildKvRows(moment: MomentCardData): KvRow[] {
  const discoveryValue = moment.discoveryPath || moment.pathTrace || '圈外隐性匹配 · 未公开挂牌';
  const overlapValue =
    moment.hardConclusions && moment.hardConclusions.length >= 1
      ? moment.hardConclusions[0].detail
      : moment.commercialOverlap;
  const authorityValue =
    moment.hardConclusions && moment.hardConclusions.length >= 2
      ? moment.hardConclusions[1].detail
      : moment.regionAndStage || '本人直接拍板，无中介转手';
  const shieldValue =
    moment.hardConclusions && moment.hardConclusions.length >= 3
      ? moment.hardConclusions[2].detail
      : moment.shieldExplanation || '已拦下敏感试探，留给两位真人直聊';

  return [
    { label: '发现路径', value: discoveryValue, tone: 'default' },
    { label: '方向契合', value: overlapValue, tone: 'emerald' },
    { label: '决策权限', value: authorityValue, tone: 'default' },
    { label: '底线核验', value: shieldValue, tone: 'amber' },
  ];
}

const ShieldBlock: React.FC<{
  text: string;
  activeNeverRule?: string;
  onInspectBoundary: (rule?: string) => void;
}> = ({ text, activeNeverRule, onInspectBoundary }) => (
  <div className="lc4-chat-shield-wrap">
    <div className="lc4-chat-shield is-compact">
      <IconShield size={12} />
      <span><strong>底线护盾</strong> · {text}</span>
    </div>
    <button
      type="button"
      className="lc4-shield-trace-link"
      onClick={() => onInspectBoundary(activeNeverRule)}
    >
      {activeNeverRule
        ? `已按底线拦截 · 「${activeNeverRule}」 → 查看记忆`
        : '默认双盲保护生效 → 查看记忆'}
    </button>
  </div>
);

export const SentinelDecisionCard: React.FC<SentinelDecisionCardProps> = ({
  msgId,
  twinName,
  senderDisplayName,
  senderEmail,
  userIntro,
  mission,
  activeNeverRule,
  allowOrbMotion = true,
  onSkipToResult,
  onToggleTranscript,
  onApprove,
  onSimulatePeerAccept,
  onRefreshWaitingStatus,
  onWithdrawWaiting,
  onNextCandidate,
  onFeedbackConfirmed,
  onReplyInEmailThread,
  onSimulateInboundEmail,
  calendarConnected = false,
  onOpenConnectCalendar,
  onInspectBoundary,
  onCopyText,
}) => {
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [showSkipReasons, setShowSkipReasons] = useState(false);
  const [devPreviewOpen, setDevPreviewOpen] = useState(false);
  const [inlineReplyDraft, setInlineReplyDraft] = useState('');
  const [inlineReplySending, setInlineReplySending] = useState(false);

  useEffect(() => {
    setDevPreviewOpen(false);
  }, [mission.phase]);
  const moment = mission.moment;

  const triggerCopy = async (val: string, msg: string) => {
    const ok = await onCopyText(val, msg);
    if (ok !== false) {
      setCopiedFlag(true);
      window.setTimeout(() => setCopiedFlag(false), 1500);
    }
  };

  /* Immutable Skipped Archive Row */
  if (mission.phase === 'skipped') {
    const skippedLabel = cleanAnonymousRole(moment?.anonymousRoleLabel, '已跳过候选人');
    return (
      <div className="lc4-muse-archived-row">
        <span>已跳过 · {skippedLabel}</span>
      </div>
    );
  }

  const visibleItems = mission.chatItems.slice(0, mission.visibleCount);
  const progressPct =
    mission.chatItems.length > 0
      ? Math.min(100, Math.round((mission.visibleCount / mission.chatItems.length) * 100))
      : 14;

  const nextImmediateItem = mission.chatItems[mission.visibleCount];
  const showTypingRow =
    mission.phase === 'chatting' &&
    Boolean(nextImmediateItem && (nextImmediateItem.kind === 'mine' || nextImmediateItem.kind === 'peer'));
  const nextSpeakerVariant: 'ink' | 'emerald' =
    nextImmediateItem?.kind === 'mine' ? 'ink' : 'emerald';

  const latestBubble = [...visibleItems].reverse().find((it) => it.kind === 'mine' || it.kind === 'peer');
  const currentSpeaker: 'mine' | 'peer' | 'none' = showTypingRow
    ? nextImmediateItem.kind === 'mine'
      ? 'mine'
      : 'peer'
    : latestBubble?.kind === 'mine'
      ? 'mine'
      : latestBubble?.kind === 'peer'
        ? 'peer'
        : 'none';

  const outreachPct =
    mission.outreachStep === 0 ? 18 : mission.outreachStep === 1 ? 44 : mission.outreachStep === 2 ? 78 : 100;

  /* Stage 1 & 2: Loading / Live 4-Round Dual-Twin Screening */
  if (mission.phase === 'loading' || mission.phase === 'chatting') {
    const eliminated = moment?.funnelStats?.eliminated ?? 127;
    const sampleReason = moment?.eliminatedSamples?.[0]?.reason;
    return (
      <div className="lc4-muse-task-card">
        <div className="lc4-slim-track">
          <div className="lc4-slim-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="lc4-muse-task-head">
          <div className="lc4-head-status">
            <div className="lc4-dual-orb-head" aria-hidden="true">
              {/* Dual-Twin Encounter Stage: Ink <-> Emerald Fluid Orbs */}
              <TwinParticleOrb
                variant="ink"
                size={30}
                showRings={false}
                state="frozen"
              />
              {mission.phase === 'chatting' && (
                <>
                  <span className="lc4-dual-orb-sep" />
                  <TwinParticleOrb
                    variant="emerald"
                    size={30}
                    showRings={false}
                    state="frozen"
                    phaseOffset={1.2}
                    className="lc4-orb-enter"
                  />
                </>
              )}
            </div>
            <div className="lc4-head-status-copy">
              <span>
                {mission.phase === 'loading'
                  ? '正在跨出二度关系网筛人…'
                  : `已筛除 ${eliminated} 位 · 双分身 4 轮核验中`}
              </span>
              {mission.phase === 'chatting' && sampleReason && (
                <small>已过滤：{sampleReason}</small>
              )}
            </div>
          </div>

          {mission.phase === 'chatting' && (
            <button
              type="button"
              className="lc4-quiet-action"
              onClick={() => onSkipToResult(msgId)}
            >
              直接看结果
            </button>
          )}
        </div>

        <div className="lc4-muse-task-stream">
          {mission.phase === 'loading' ? (
            <div className="lc4-muse-task-loading">
              <TwinParticleOrb
                variant="ink"
                size={56}
                showRings
                state={allowOrbMotion ? 'thinking' : 'frozen'}
                ariaLabel="分身筛人中"
              />
              <span>正在核验圈外公开动态并接通对方分身…</span>
            </div>
          ) : (
            <>
              {visibleItems.map((item, idx) => {
                if (item.kind === 'round') {
                  return (
                    <div key={item.id} className="lc4-chat-round is-compact">
                      <span>{item.text}</span>
                    </div>
                  );
                }
                if (item.kind === 'shield') {
                  return (
                    <ShieldBlock
                      key={item.id}
                      text={item.text}
                      activeNeverRule={activeNeverRule}
                      onInspectBoundary={onInspectBoundary}
                    />
                  );
                }
                const isMine = item.kind === 'mine';
                // Single active orb principle: when typing indicator is active or backgrounded, ALL printed bubbles are frozen!
                const isOnlyActive = allowOrbMotion && !showTypingRow && idx === visibleItems.length - 1;
                return (
                  <div key={item.id} className={`lc4-chat-row is-compact ${isMine ? 'is-mine' : 'is-peer'}`}>
                    {!isMine && (
                      <TwinParticleOrb
                        variant="emerald"
                        size={24}
                        showRings={false}
                        state={isOnlyActive ? 'speaking' : 'frozen'}
                        phaseOffset={idx * 0.6}
                        className="lc4-chat-row-orb"
                      />
                    )}
                    <div className={`lc4-chat-bubble is-compact ${isMine ? 'is-mine' : 'is-peer'}`}>
                      {item.text}
                    </div>
                    {isMine && (
                      <TwinParticleOrb
                        variant="ink"
                        size={24}
                        showRings={false}
                        state={isOnlyActive ? 'speaking' : 'frozen'}
                        phaseOffset={idx * 0.6}
                        className="lc4-chat-row-orb"
                      />
                    )}
                  </div>
                );
              })}

              {showTypingRow && (
                <div className={`lc4-typing-row ${nextSpeakerVariant === 'ink' ? 'is-mine' : 'is-peer'}`}>
                  <TwinParticleOrb
                    variant={nextSpeakerVariant}
                    size={24}
                    showRings={false}
                    state={allowOrbMotion ? 'thinking' : 'frozen'}
                    phaseOffset={1.5}
                  />
                  <div
                    className="lc4-typing-indicator"
                    aria-label={nextSpeakerVariant === 'ink' ? '我的分身回复中' : '对方分身回复中'}
                  >
                    <i /><i /><i />
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  /* Stage 3: Sentinel Approval Gate */
  if (mission.phase === 'sentinel' && moment) {
    const kvRows = buildKvRows(moment);
    const regionHint = moment.regionAndStage?.split('·')[0]?.trim() || '圈外隐性匹配';

    return (
      <div className="lc4-muse-task-card">
        <div className="lc4-muse-sentinel">
          <div className="lc4-muse-sentinel-top">
            <span className="lc4-muse-sentinel-badge">
              <IconShield size={12} />
              <span>待你拍板 · 4 轮已核验</span>
            </span>
            <span className="lc4-muse-sentinel-meta">{regionHint} · 匿名保密中</span>
          </div>

          <div className="lc4-muse-sentinel-person">
            <h3>{cleanAnonymousRole(moment.anonymousRoleLabel, '已核验决策人')}</h3>
          </div>

          <dl className="lc4-kv-table is-dense">
            {kvRows.map((row) => (
              <div key={row.label} className="lc4-kv-row">
                <dt>{row.label}</dt>
                <dd className={row.tone ? `is-${row.tone}` : ''}>{row.value}</dd>
              </div>
            ))}
          </dl>

          <div className="lc4-sentinel-transcript-box">
            <button
              type="button"
              className="lc4-transcript-toggle"
              aria-expanded={mission.transcriptOpen}
              onClick={() => onToggleTranscript(msgId)}
            >
              <span>{mission.transcriptOpen ? '收起双分身 4 轮对话记录' : '查看双分身 4 轮对话记录'}</span>
              <IconChevronDown open={mission.transcriptOpen} />
            </button>

            {mission.transcriptOpen && (
              <div className="lc4-transcript-body is-flat">
                <div className="lc4-transcript-legend">
                  <span className="lc4-tl-item">
                    <TwinParticleOrb variant="ink" size={18} showRings={false} state="frozen" />
                    <span>{twinName}</span>
                  </span>
                  <span className="lc4-tl-item">
                    <TwinParticleOrb variant="emerald" size={18} showRings={false} state="frozen" phaseOffset={1.1} />
                    <span>对方分身</span>
                  </span>
                </div>
                {mission.chatItems.map((item, idx) => {
                  if (item.kind === 'round') {
                    return (
                      <div key={item.id} className="lc4-chat-round is-compact">
                        <span>{item.text}</span>
                      </div>
                    );
                  }
                  if (item.kind === 'shield') {
                    return (
                      <ShieldBlock
                        key={item.id}
                        text={item.text}
                        activeNeverRule={activeNeverRule}
                        onInspectBoundary={onInspectBoundary}
                      />
                    );
                  }
                  const isMine = item.kind === 'mine';
                  return (
                    <div key={item.id} className={`lc4-chat-row is-compact ${isMine ? 'is-mine' : 'is-peer'}`}>
                      {!isMine && (
                        <TwinParticleOrb variant="emerald" size={18} showRings={false} state="frozen" phaseOffset={idx * 0.5} />
                      )}
                      <div className={`lc4-chat-bubble is-compact ${isMine ? 'is-mine' : 'is-peer'}`}>
                        {item.text}
                      </div>
                      {isMine && (
                        <TwinParticleOrb variant="ink" size={18} showRings={false} state="frozen" phaseOffset={idx * 0.5} />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lc4-muse-sentinel-actions">
            <button
              type="button"
              className="lc4-muse-skip-btn"
              disabled={mission.busy}
              onClick={() => setShowSkipReasons((v) => !v)}
            >
              {showSkipReasons ? '收起' : '暂不，换一位'}
            </button>
            <button
              type="button"
              className="lc4-cobalt-pill lc4-muse-approve-btn"
              disabled={mission.busy}
              onClick={() => onApprove(msgId, mission)}
            >
              <span>{mission.busy ? '正在私下联系对方…' : '想认识，去问对方'}</span>
              {!mission.busy && <IconArrowRight size={14} />}
            </button>
          </div>

          {showSkipReasons && !mission.busy && (
            <div className="lc4-skip-reason-bar" role="group" aria-label="顺手告诉分身为什么换一位">
              <span>顺手校准：</span>
              {(['阶段不对', '决策权不够', '行业偏了'] as const).map((reason) => (
                <button
                  key={reason}
                  type="button"
                  className="lc4-skip-reason-pill"
                  onClick={() => {
                    setShowSkipReasons(false);
                    onNextCandidate(msgId, mission, reason);
                  }}
                >
                  {reason}
                </button>
              ))}
              <button
                type="button"
                className="lc4-skip-reason-pill is-plain"
                onClick={() => {
                  setShowSkipReasons(false);
                  onNextCandidate(msgId, mission);
                }}
              >
                直接换一位
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* Stage 4a: Authentic Boardy Private Peer Opt-In Waiting State (Zero manual link-forwarding or refresh CTA!) */
  if (mission.phase === 'waiting_peer' && moment) {
    const anonRole = cleanAnonymousRole(moment.anonymousRoleLabel, '已核验决策人');
    return (
      <div className="lc4-muse-task-card">
        <div className="lc4-muse-outreach-inner">
          <div className="lc4-muse-sentinel-top">
            <span className="lc4-muse-sentinel-badge">
              <IconCheck size={12} />
              <span>已私下询问对方意愿 · 等待对方同意</span>
            </span>
            <span className="lc4-muse-sentinel-meta">{anonRole}</span>
          </div>

          <ul className="lc4-outreach-steps is-compact">
            <li className="is-done">
              <span className="lc4-os-icon"><IconCheck size={11} /></span>
              <span>你已同意认识，分身已私下向对方发送脱敏介绍</span>
            </li>
            <li className="is-active">
              <span className="lc4-os-icon"><i /></span>
              <span>对方只需直接回复邮件「同意」或在免登页点头，同意前不透露你的姓名与邮箱</span>
            </li>
            <li>
              <span className="lc4-os-icon" />
              <span>双方都点头后，分身直接向你们两位的收件箱发出双人暖引荐信</span>
            </li>
          </ul>

          <p className="lc4-boardy-quiet-note">
            你现在什么都不用做——若对方暂不方便或 72 小时未回复，请求会自动静默关闭，零尴尬。
          </p>

          <div className="lc4-boardy-waiting-foot">
            {onWithdrawWaiting ? (
              <button
                type="button"
                className="lc4-quiet-action"
                disabled={mission.busy}
                onClick={() => onWithdrawWaiting(msgId, mission)}
              >
                撤回本次请求
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              className="lc4-dev-disclosure-btn"
              aria-expanded={devPreviewOpen}
              onClick={() => setDevPreviewOpen((v) => !v)}
            >
              <span>{devPreviewOpen ? '收起本地体验' : '本地体验对方视角'}</span>
              <IconChevronDown open={devPreviewOpen} />
            </button>
          </div>

          {devPreviewOpen && (
            <div className="lc4-boardy-dev-tray">
              <span className="lc4-bdt-label">本地验收快捷动作（真实环境下由对方在自己收件箱确认）：</span>
              <div className="lc4-bdt-actions">
                <button
                  type="button"
                  className="lc4-et-sim-btn is-primary"
                  disabled={mission.busy}
                  onClick={() => onSimulatePeerAccept(msgId, mission)}
                >
                  {mission.busy ? '正在发出双人引荐信…' : '模拟对方点头同意'}
                </button>
                {mission.guestUrl && (
                  <a
                    href={mission.guestUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lc4-et-sim-btn"
                  >
                    打开对方确认页 ↗
                  </a>
                )}
                {!mission.isDemoSend && onRefreshWaitingStatus && (
                  <button
                    type="button"
                    className="lc4-et-sim-btn"
                    disabled={mission.busy}
                    onClick={() => onRefreshWaitingStatus(msgId, mission)}
                  >
                    立即同步状态
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* Stage 4b: Brief Outreach Progress */
  if (mission.phase === 'outreach' && moment) {
    return (
      <div className="lc4-muse-task-card">
        <div className="lc4-slim-track">
          <div className="lc4-slim-fill" style={{ width: `${outreachPct}%` }} />
        </div>
        <div className="lc4-muse-outreach-inner">
          <div className="lc4-muse-outreach-title">正在由分身居中发出双人引荐信</div>
          <ul className="lc4-outreach-steps is-compact">
            <li className="is-done">
              <span className="lc4-os-icon"><IconCheck size={11} /></span>
              <span>已核验双方脱敏背景与边界</span>
            </li>
            <li className={mission.outreachStep >= 2 ? 'is-done' : 'is-active'}>
              <span className="lc4-os-icon">
                {mission.outreachStep >= 2 ? <IconCheck size={11} /> : <i />}
              </span>
              <span>双方均已独立同意本次引荐</span>
            </li>
            <li className={mission.outreachStep >= 3 ? 'is-done' : mission.outreachStep === 2 ? 'is-active' : ''}>
              <span className="lc4-os-icon">
                {mission.outreachStep >= 3 ? <IconCheck size={11} /> : <i />}
              </span>
              <span>正在向双方收件箱同时发信并抄送彼此</span>
            </li>
          </ul>
        </div>
      </div>
    );
  }

  /* Stage 5: 100% Authentic Boardy Post-Match Inbox Intro Receipt (Clean Inbox Card + Reply All + Agentic Scheduling + BCC Exit) */
  if (mission.phase === 'confirmed' && moment && mission.ccIntro) {
    const peerEmailResolved = resolvePeerEmail(moment, mission.ccIntro);
    const lockedSenderName = mission.confirmedSenderName || senderDisplayName;
    const lockedSenderEmail =
      mission.confirmedSenderEmail !== undefined ? mission.confirmedSenderEmail : senderEmail;
    const lockedSenderBio = mission.confirmedSenderBio || userIntro.trim() || '发起方决策人';
    const introSubject = `${lockedSenderName}，认识一下 ${moment.peer.name}`;
    const introParaOne = `${lockedSenderName}，认识一下 ${moment.peer.name}（${moment.peer.title} · ${moment.peer.org}）——${moment.commercialOverlap}`;
    const introParaTwo = `${moment.peer.name}，认识一下 ${lockedSenderName}——${lockedSenderBio}。两位都已经确认想认识，剩下的直接交给你们在邮件里聊。`;

    const resolveInboxUrl = (email?: string): { url: string; label: string } | null => {
      const domain = (email || '').trim().toLowerCase().split('@')[1] || '';
      if (domain === 'gmail.com' || domain === 'googlemail.com') {
        return { url: 'https://mail.google.com/mail/u/0/#inbox', label: '打开 Gmail' };
      }
      if (domain === 'outlook.com' || domain === 'hotmail.com' || domain === 'live.com') {
        return { url: 'https://outlook.live.com/mail/', label: '打开 Outlook' };
      }
      if (domain === 'icloud.com' || domain === 'me.com') {
        return { url: 'https://www.icloud.com/mail/', label: '打开 iCloud 邮箱' };
      }
      if (domain === 'qq.com') {
        return { url: 'https://mail.qq.com/', label: '打开 QQ 邮箱' };
      }
      if (domain === '163.com') {
        return { url: 'https://mail.163.com/', label: '打开网易邮箱' };
      }
      return null;
    };
    const inboxTarget = resolveInboxUrl(lockedSenderEmail);
    const thread = mission.emailThread;
    const threadState = thread?.state || 'intro_sent';
    const topStatusText =
      threadState === 'twin_bcc_exited'
        ? '已将分身移入密送退场 · 后续由你们直接推进'
        : threadState === 'active_reply_all'
          ? `双方正在同一邮件线程交流 · 已同步 ${thread?.replyCount || 1} 条回信`
          : threadState === 'scheduling_requested'
            ? '已收到邮件约时间请求 · 正在协调双方日历'
            : '双方已同意 · 双人引荐信已直达双方收件箱';
    const conversationMsgs = (thread?.messages || []).filter(
      (m) => m.eventTag !== 'dual_cc_intro_sent' && m.eventTag !== 'double_opt_in_invite',
    );

    const handleInlineReplySubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      const text = inlineReplyDraft.trim();
      if (!text || inlineReplySending || !onReplyInEmailThread) return;
      setInlineReplySending(true);
      try {
        const ok = await onReplyInEmailThread(msgId, mission, text);
        if (ok !== false) {
          setInlineReplyDraft('');
        }
      } finally {
        setInlineReplySending(false);
      }
    };

    return (
      <>
        <div className="lc4-muse-task-card">
          <div className="lc4-muse-confirmed">
            <div className="lc4-letter-top">
              <span className={`lc4-emerald-badge ${threadState === 'twin_bcc_exited' ? 'is-muted' : ''}`}>
                <IconCheck size={12} />
                <span>{topStatusText}</span>
              </span>
            </div>

            {/* Authentic Boardy Inbox Card + Dual-Track Live Thread & Direct Reply */}
            <div className="lc4-boardy-inbox-card">
              <div className="lc4-bic-bar">
                <span className="lc4-bic-bar-left">
                  <IconMail size={13} />
                  <span>同一邮件线程 · 邮箱与对话框实时同步</span>
                </span>
                {peerEmailResolved && (
                  <button
                    type="button"
                    className={`lc4-mini-pill-btn ${copiedFlag ? 'is-accent' : ''}`}
                    onClick={() => void triggerCopy(peerEmailResolved, '已复制对方邮箱')}
                  >
                    {copiedFlag ? <IconCheck size={11} /> : <IconCopy size={11} />}
                    <span>{copiedFlag ? '已复制邮箱' : '复制对方邮箱'}</span>
                  </button>
                )}
              </div>

              <div className="lc4-bic-content">
                <div className="lc4-bic-subject">{introSubject}</div>
                <div className="lc4-bic-sender-row">
                  <TwinParticleOrb variant="ink" size={26} showRings={false} state="frozen" />
                  <div className="lc4-bic-sender-meta">
                    <div className="lc4-bic-sender-line">
                      <strong>{twinName}</strong>
                      <span className="lc4-mono-val">&lt;intro@lokachat.ai&gt;</span>
                    </div>
                    <div className="lc4-bic-to-line">
                      收件人：{moment.peer.name}
                      {peerEmailResolved ? ` (${peerEmailResolved})` : ''}、
                      {lockedSenderEmail ? `${lockedSenderName} (${lockedSenderEmail})` : '你'}
                    </div>
                  </div>
                </div>

                <div className="lc4-bic-body">
                  <p>{introParaOne}</p>
                  <p>{introParaTwo}</p>
                </div>

                {/* Live Bidirectional Email Messages Synced Directly into Dialog */}
                {conversationMsgs.length > 0 && (
                  <div className="lc4-bic-thread-list" aria-label="邮件往来记录">
                    {conversationMsgs.map((em) => {
                      const isOwner = em.senderRole === 'owner';
                      const roleLabel =
                        em.eventTag === 'twin_moved_to_bcc'
                          ? '已将分身移入密送'
                          : em.eventTag === 'scheduling_requested'
                            ? `${moment.peer.name} · 邮件约时间`
                            : isOwner
                              ? `${lockedSenderName}（已发往对方邮箱）`
                              : `${moment.peer.name} · 邮件回信`;
                      return (
                        <div
                          key={em.msgId}
                          className={`lc4-bic-thread-msg ${isOwner ? 'is-owner' : 'is-peer'}`}
                        >
                          <div className="lc4-bic-tm-meta">
                            <span>{roleLabel}</span>
                          </div>
                          <p className="lc4-bic-tm-body">{em.bodyText || em.snippet}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Dual-Track Direct Reply Input: Reply Right Here OR in Gmail/Outlook */}
                {onReplyInEmailThread && (
                  <form className="lc4-bic-reply-form" onSubmit={(e) => void handleInlineReplySubmit(e)}>
                    <input
                      type="text"
                      className="lc4-bic-reply-input"
                      value={inlineReplyDraft}
                      maxLength={1000}
                      disabled={inlineReplySending || mission.busy}
                      onChange={(e) => setInlineReplyDraft(e.target.value)}
                      placeholder={`直接回复 ${moment.peer.name}（沿原邮件线程发往对方邮箱）…`}
                      aria-label={`直接邮件回复 ${moment.peer.name}`}
                    />
                    <button
                      type="submit"
                      className="lc4-bic-reply-btn"
                      disabled={!inlineReplyDraft.trim() || inlineReplySending || mission.busy}
                    >
                      {inlineReplySending ? '发送中…' : '发邮件回复'}
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Dual-Track Next Guide (Stay in Dialog OR Use Inbox + CC to Schedule) */}
            <div className="lc4-boardy-next-box">
              <div className="lc4-bnb-row">
                <div className="lc4-bnb-copy">
                  <strong>对方零门槛在邮箱回，你留在对话框里也能直回</strong>
                  <span>对方的每一封回信都会同步到上方卡片；你也可以去收件箱「回复全部」，聊顺后把分身移入密送（BCC）即可退场。</span>
                </div>
                {inboxTarget && (
                  <a
                    className="lc4-inbox-open-link lc4-inline-ic"
                    href={inboxTarget.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>{inboxTarget.label}</span>
                    <IconArrowUpRight size={12} />
                  </a>
                )}
              </div>

              <div className="lc4-bnb-row">
                <div className="lc4-bnb-copy">
                  <strong>约见面不用发预约链接</strong>
                  <span>回复里说一句「帮我们约个时间」，分身自动协调双方日历并发会议邀请。</span>
                </div>
                {calendarConnected ? (
                  <span className="lc4-bnb-ready">日历已就绪</span>
                ) : (
                  onOpenConnectCalendar && (
                    <button
                      type="button"
                      className="lc4-inbox-open-link"
                      onClick={onOpenConnectCalendar}
                    >
                      连接日历 ›
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Quiet Post-Intro Boardy Feedback + Collapsed Local Dev Verification */}
            <div className="lc4-boardy-confirmed-foot">
              {onFeedbackConfirmed ? (
                <div className="lc4-confirmed-feedback is-inline">
                  <span>这次介绍对口吗？</span>
                  <div className="lc4-confirmed-fb-btns">
                    <button
                      type="button"
                      className={`lc4-skip-reason-pill ${mission.qualityFeedback === 'spot_on' ? 'is-selected' : ''}`}
                      onClick={() => onFeedbackConfirmed(msgId, mission, 'spot_on')}
                    >
                      {mission.qualityFeedback === 'spot_on' ? '已记录：很对口' : '很对口'}
                    </button>
                    <button
                      type="button"
                      className={`lc4-skip-reason-pill ${mission.qualityFeedback === 'off_target' ? 'is-selected' : ''}`}
                      onClick={() => onFeedbackConfirmed(msgId, mission, 'off_target')}
                    >
                      {mission.qualityFeedback === 'off_target' ? '已记录：已微调' : '有点偏'}
                    </button>
                  </div>
                </div>
              ) : (
                <span />
              )}

              {onSimulateInboundEmail && (
                <button
                  type="button"
                  className="lc4-dev-disclosure-btn"
                  aria-expanded={devPreviewOpen}
                  onClick={() => setDevPreviewOpen((v) => !v)}
                >
                  <span>{devPreviewOpen ? '收起本地验收' : '本地验收回信流转'}</span>
                  <IconChevronDown open={devPreviewOpen} />
                </button>
              )}
            </div>

            {onSimulateInboundEmail && devPreviewOpen && (
              <div className="lc4-boardy-dev-tray">
                <span className="lc4-bdt-label">触发真实入站邮件 Webhook 状态（仅本地体验，生产由收件箱真实回信触发）：</span>
                <div className="lc4-bdt-actions">
                  <button
                    type="button"
                    className="lc4-et-sim-btn"
                    disabled={mission.busy}
                    onClick={() => onSimulateInboundEmail(msgId, mission, 'peer_reply_all')}
                  >
                    模拟对方 Reply All 回信
                  </button>
                  <button
                    type="button"
                    className="lc4-et-sim-btn"
                    disabled={mission.busy}
                    onClick={() => onSimulateInboundEmail(msgId, mission, 'scheduling_ask')}
                  >
                    模拟邮件内约时间
                  </button>
                  <button
                    type="button"
                    className="lc4-et-sim-btn"
                    disabled={mission.busy || threadState === 'twin_bcc_exited'}
                    onClick={() => onSimulateInboundEmail(msgId, mission, 'move_to_bcc')}
                  >
                    {threadState === 'twin_bcc_exited' ? '分身已退场' : '模拟移入密送退场'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="lc4-confirmed-closing-prose">
          双人引荐信已经发到你和 {moment.peer.name} 的收件箱了。剩下的交由你们在邮件里自然推进；想认识新的人时，随时回来告诉我。
        </p>
      </>
    );
  }

  return null;
};
