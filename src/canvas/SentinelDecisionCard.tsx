import React, { useState } from 'react';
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
  onSimulateInboundEmail?: (
    msgId: string,
    mission: MissionCardState,
    scenario: InboundEmailSimScenario,
  ) => void;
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
  onSimulateInboundEmail,
  onInspectBoundary,
  onCopyText,
}) => {
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [showSkipReasons, setShowSkipReasons] = useState(false);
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
              换一位
            </button>
            <button
              type="button"
              className="lc4-cobalt-pill lc4-muse-approve-btn"
              disabled={mission.busy}
              onClick={() => onApprove(msgId, mission)}
            >
              <span>{mission.busy ? '正在发出脱敏请求…' : '批准引荐'}</span>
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

  /* Stage 4a: Honest Double Opt-In Waiting State (No fake peer auto-impersonation!) */
  if (mission.phase === 'waiting_peer' && moment) {
    const anonRole = cleanAnonymousRole(moment.anonymousRoleLabel, '已核验决策人');
    return (
      <div className="lc4-muse-task-card">
        <div className="lc4-muse-outreach-inner">
          <div className="lc4-muse-sentinel-top">
            <span className="lc4-muse-sentinel-badge">
              <IconCheck size={12} />
              <span>
                {mission.isDemoSend
                  ? '演示模式 · 等待对方确认'
                  : '已发脱敏请求 · 等待对方确认'}
              </span>
            </span>
            <span className="lc4-muse-sentinel-meta">{anonRole}</span>
          </div>

          <ul className="lc4-outreach-steps is-compact">
            <li className="is-done">
              <span className="lc4-os-icon"><IconCheck size={11} /></span>
              <span>已向对方发送你的脱敏背景与重合点</span>
            </li>
            <li className="is-active">
              <span className="lc4-os-icon"><i /></span>
              <span>等待对方在免注册双盲页独立同意本次引荐</span>
            </li>
            <li>
              <span className="lc4-os-icon" />
              <span>双方都同意后，解锁真实姓名与邮箱并发出双人引荐信</span>
            </li>
          </ul>

          <div className="lc4-muse-sentinel-actions">
            {onWithdrawWaiting && (
              <button
                type="button"
                className="lc4-muse-skip-btn"
                disabled={mission.busy}
                onClick={() => onWithdrawWaiting(msgId, mission)}
              >
                撤回并换一位
              </button>
            )}
            {mission.isDemoSend ? (
              <button
                type="button"
                className="lc4-cobalt-pill lc4-muse-approve-btn"
                disabled={mission.busy}
                onClick={() => onSimulatePeerAccept(msgId, mission)}
              >
                <span>{mission.busy ? '正在生成引荐信…' : '模拟对方同意并预览引荐信'}</span>
                {!mission.busy && <IconArrowRight size={14} />}
              </button>
            ) : (
              onRefreshWaitingStatus && (
                <button
                  type="button"
                  className="lc4-cobalt-pill lc4-muse-approve-btn"
                  disabled={mission.busy}
                  onClick={() => onRefreshWaitingStatus(msgId, mission)}
                >
                  <span>{mission.busy ? '正在核验对方确认状态…' : '刷新确认状态'}</span>
                </button>
              )
            )}
          </div>

          {mission.guestUrl && (
            <div className="lc4-waiting-util-bar">
              <span className="lc4-waiting-util-label">对方免注册双盲页</span>
              <div className="lc4-waiting-util-links">
                <a
                  href={mission.guestUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="lc4-waiting-util-link"
                >
                  新标签打开预览 ↗
                </a>
                <span className="lc4-waiting-util-dot" aria-hidden="true">·</span>
                <button
                  type="button"
                  className="lc4-waiting-util-link"
                  onClick={() => void triggerCopy(mission.guestUrl!, '已复制对方双盲确认链接')}
                >
                  {copiedFlag ? '已复制链接 ✓' : '复制确认链接'}
                </button>
                {!mission.isDemoSend && (
                  <>
                    <span className="lc4-waiting-util-dot" aria-hidden="true">·</span>
                    <button
                      type="button"
                      className="lc4-waiting-util-link"
                      disabled={mission.busy}
                      onClick={() => onSimulatePeerAccept(msgId, mission)}
                    >
                      本地模拟对方同意
                    </button>
                  </>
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

  /* Stage 5: Authentic Boardy Double Opt-In Warm Intro Sent Receipt (No mailto cold-email, no Tinder "Next" bar!) */
  if (mission.phase === 'confirmed' && moment && mission.ccIntro) {
    const peerEmailResolved = resolvePeerEmail(moment, mission.ccIntro);
    const lockedSenderName = mission.confirmedSenderName || senderDisplayName;
    const lockedSenderEmail =
      mission.confirmedSenderEmail !== undefined ? mission.confirmedSenderEmail : senderEmail;
    const lockedSenderBio = mission.confirmedSenderBio || userIntro.trim() || '发起方决策人';
    const introSubject = `引荐：${lockedSenderName} ↔ ${moment.peer.name}（${moment.peer.org}）`;
    const introParaOne = `${lockedSenderName}，认识一下 ${moment.peer.name}（${moment.peer.title} · ${moment.peer.org}）——${moment.commercialOverlap}`;
    const introParaTwo = `${moment.peer.name}，认识一下 ${lockedSenderName}——${lockedSenderBio}。双方分身已提前核对方向并守住底线，剩下的交给你们两位直接开聊。`;
    const topics: [string, string] = moment.neutralConsensus
      ? moment.neutralConsensus
      : moment.prepTopics
        ? [moment.prepTopics[0].title, moment.prepTopics[1].title]
        : ['目前最关键的合作切入点是什么？', '未来 6 个月最看重的里程碑是什么？'];

    const resolveInboxUrl = (email?: string): { url: string; label: string } | null => {
      const domain = (email || '').trim().toLowerCase().split('@')[1] || '';
      if (domain === 'gmail.com' || domain === 'googlemail.com') {
        return { url: 'https://mail.google.com/mail/u/0/#inbox', label: '前往 Gmail 查收' };
      }
      if (domain === 'outlook.com' || domain === 'hotmail.com' || domain === 'live.com') {
        return { url: 'https://outlook.live.com/mail/', label: '前往 Outlook 查收' };
      }
      if (domain === 'icloud.com' || domain === 'me.com') {
        return { url: 'https://www.icloud.com/mail/', label: '前往 iCloud 邮箱' };
      }
      if (domain === 'qq.com') {
        return { url: 'https://mail.qq.com/', label: '前往 QQ 邮箱查收' };
      }
      if (domain === '163.com') {
        return { url: 'https://mail.163.com/', label: '前往网易邮箱查收' };
      }
      return null;
    };
    const inboxTarget = resolveInboxUrl(lockedSenderEmail);

    return (
      <>
        <div className="lc4-muse-task-card">
          <div className="lc4-muse-confirmed">
            <div className="lc4-letter-top">
              <span className="lc4-emerald-badge">
                <IconCheck size={12} />
                <span>
                  {mission.isDemoSend
                    ? '双方已同意 · 双人引荐信已发出（演示回执）'
                    : '双方已同意 · 已向双方收件箱发出双人引荐信'}
                </span>
              </span>
            </div>

            <dl className="lc4-email-meta-sheet">
              <div className="lc4-em-row">
                <dt>发件人</dt>
                <dd className="lc4-em-from">
                  <strong>{twinName}</strong>
                  <span className="lc4-mono-val">&lt;intro@lokachat.ai&gt;</span>
                </dd>
              </div>
              <div className="lc4-em-row">
                <dt>同时抄送</dt>
                <dd className="lc4-lkv-inline">
                  <span className="lc4-em-recipients">
                    <strong>{lockedSenderEmail ? `${lockedSenderName} (${lockedSenderEmail})` : lockedSenderName}</strong>
                    <span className="lc4-em-sep">与</span>
                    <span className="lc4-mono-val">
                      {peerEmailResolved || '待对方解锁邮箱'}
                    </span>
                  </span>
                  {peerEmailResolved && (
                    <button
                      type="button"
                      className={`lc4-mini-pill-btn ${copiedFlag ? 'is-accent' : ''}`}
                      onClick={() => void triggerCopy(peerEmailResolved, '已复制对方邮箱')}
                    >
                      {copiedFlag ? <IconCheck size={12} /> : <IconCopy size={12} />}
                      <span>{copiedFlag ? '已复制' : '复制对方邮箱'}</span>
                    </button>
                  )}
                </dd>
              </div>
              <div className="lc4-em-row">
                <dt>主题</dt>
                <dd className="lc4-em-subject">{introSubject}</dd>
              </div>
            </dl>

            <div className="lc4-email-body">
              <p>{introParaOne}</p>
              <p>{introParaTwo}</p>
            </div>

            <div className="lc4-letter-questions">
              <div className="lc4-lq-label">信中附带 2 个开场话题</div>
              <div className="lc4-lq-list">
                {topics.map((q, idx) => (
                  <div key={idx} className="lc4-lq-row">
                    <span className="lc4-step-num lc4-num">0{idx + 1}</span>
                    <span>{q}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lc4-inbox-delivery-note" role="status">
              <div className="lc4-inbox-note-main">
                <IconMail size={14} />
                <span>
                  {mission.isDemoSend
                    ? '正式环境下分身会直接把这封信送进你们俩的收件箱，在邮件里「回复全部」即可直接开聊。'
                    : '这封引荐信已送达你们两位的收件箱，在邮件里直接「回复全部（Reply All）」即可自然开聊。'}
                </span>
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

            {/* Authentic Boardy Post-Intro Email Thread Lifecycle Tracker */}
            {(() => {
              const thread = mission.emailThread;
              const threadState = thread?.state || 'intro_sent';
              const stateBadge =
                threadState === 'twin_bcc_exited'
                  ? '分身已移入密送（BCC）退场 · 不再打扰私聊'
                  : threadState === 'active_reply_all'
                    ? `收件箱直聊进行中 · 已同步 ${thread?.replyCount || 1} 条往来（分身静默不插话）`
                    : threadState === 'scheduling_requested'
                      ? '收到邮件内约时间请求 · 已触发日历排期端口'
                      : '已送达双方收件箱 · 等任一方 Reply All 开聊';
              const replyToAddr = thread?.replyToAddress || mission.ccIntro?.replyToAddress;
              const inboundMsgs = (thread?.messages || []).filter((m) => m.direction === 'inbound');

              return (
                <div className="lc4-email-thread-panel">
                  <div className="lc4-et-head">
                    <span className={`lc4-et-dot is-${threadState}`} aria-hidden="true" />
                    <strong className="lc4-et-status">{stateBadge}</strong>
                    {replyToAddr && (
                      <code className="lc4-et-replyto" title="线程同步地址（保持在抄送栏即可静默同步）">
                        {replyToAddr}
                      </code>
                    )}
                  </div>

                  {inboundMsgs.length > 0 && (
                    <ul className="lc4-et-timeline">
                      {inboundMsgs.slice(-3).map((em) => (
                        <li key={em.msgId} className="lc4-et-item">
                          <span className="lc4-et-role">
                            {em.eventTag === 'twin_moved_to_bcc'
                              ? '移入密送'
                              : em.eventTag === 'scheduling_requested'
                                ? '邮件约时间'
                                : em.senderRole === 'owner'
                                  ? '你的回信'
                                  : `${moment.peer.name} 回信`}
                          </span>
                          <span className="lc4-et-snippet">{em.snippet}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {onSimulateInboundEmail && (
                    <div className="lc4-et-sim-row">
                      <span className="lc4-et-sim-label">后续流转验收：</span>
                      <div className="lc4-et-sim-btns">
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
                          模拟邮件约时间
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
              );
            })()}

            {onFeedbackConfirmed && (
              <div className="lc4-confirmed-feedback">
                <span>这次引荐是否对口？</span>
                <div className="lc4-confirmed-fb-btns">
                  <button
                    type="button"
                    className={`lc4-skip-reason-pill ${mission.qualityFeedback === 'spot_on' ? 'is-selected' : ''}`}
                    onClick={() => onFeedbackConfirmed(msgId, mission, 'spot_on')}
                  >
                    {mission.qualityFeedback === 'spot_on' ? '已记录：很对口' : '很对口，多推这类'}
                  </button>
                  <button
                    type="button"
                    className={`lc4-skip-reason-pill ${mission.qualityFeedback === 'off_target' ? 'is-selected' : ''}`}
                    onClick={() => onFeedbackConfirmed(msgId, mission, 'off_target')}
                  >
                    {mission.qualityFeedback === 'off_target' ? '已记录：微调标准' : '偏了，微调标准'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="lc4-confirmed-closing-prose">
          引荐信已由我发出并抄送你和 {moment.peer.name}，去收件箱直接「回复全部」就能顺畅开聊。想继续找下一位，直接在下方告诉我即可。
        </p>
      </>
    );
  }

  return null;
};
