import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  hasAccountBackendConfigured,
  saveAccountCompanion,
  syncPrivyIdentityToPlatform,
} from '../api/accountBridge';
import {
  extractGitHubRepoSlug,
  fetchUpstreamAgentSkill,
  formatCharsLabel,
  type FetchedUpstreamSkill,
} from '../api/agentRuntime';
import { hasConfiguredDirectLlm } from '../api/directLlm';
import {
  TWIN_TRAINING_STORAGE_KEY,
  acceptCall,
  acceptInvite,
  checkHealth,
  confirmInviteJoin,
  createRoom,
  declineCall,
  deleteTwinTraining,
  endCall,
  endRoom,
  fetchPendingCalls,
  fetchRoom,
  fetchTwinPermissions,
  fetchTwinTraining,
  inviteCall,
  postRoomMessage,
  readByokConfig,
  readServerUrl,
  requestNeuralTts,
  saveTwinTraining,
  searchPeople,
  sendChatTurn,
  sendEmailInvites,
  setLastBackendReachable,
  subscribeIncomingCalls,
  subscribeRoomStream,
  transcribeAudioViaStt,
  updateAuthTwin,
  type ByokConfig,
  type EmailInviteRecord,
  type IncomingCallPayload,
  type InviteChannelKey,
  type PlatformPerson,
  type TwinTrainingEntry,
  type WorldModelSummary,
} from '../api/platform';
import { evolveOutreachCopyWithLlm } from '../api/standaloneOutreach';
import { resolveStandalonePortraitUrl } from '../api/standalonePeople';
import {
  amplifyIntent,
  buildPlatformMatrix,
  buildPreChatMailtoUrl,
  buildXrayUrls,
  createQuickReachConnection,
  getPreChatOrderbookForIntent,
  huntPeopleInfinite,
  loadAllPreChatSessions,
  runTwinBatchSwarm,
  runTwinPreChat,
  savePreChatDecision,
  type AmplifiedIntentDossier,
  type ConcreteHuntPlatform,
  type GroupedPreChatSessions,
  type HuntPlatformId,
  type PlatformXrayUrls,
  type SwarmMode,
  type SwarmReport,
  type TwinPreChatResult,
} from '../api/twinMatchmaker';
import { nostrClient } from '../nostr/nostrClient';
import {
  ALL_LOCAL_FOUNDERS,
  FEATURED_FOUNDERS,
  FOUNDER_BY_KEY,
  INITIAL_IDEAS,
  fallbackMatchForIdea,
  founderToPlatformPerson,
  type FounderProfile,
  type IdeaItem,
} from './ideasData';
import {
  LEGEND_BY_KEY,
  RAIL_LEGENDS,
  RAIL_TITANS,
  findLegendByFlexibleKey,
  isLegendKey,
  legendToPlatformPerson,
  pickLegendsForIdea,
} from './legendsData';
import {
  INITIAL_IDEA_STORAGE_KEY,
  OnboardingGate,
  clearJourneyProfile,
  readJourneyProfile,
  writeJourneyProfile,
  type LokaJourneyProfile,
} from './OnboardingGate';
import { IncomingCallModal } from './IncomingCallModal';
import { StudioModals, type ActiveModalType, type SourcesTab } from './Modals';
import { ParticleOrb } from './ParticleOrb';
import { usePrivyBridge } from './PrivyStudioBridge';
import { ReceptionGuestView } from './ReceptionGuestView';
import { realtimeVoiceClient, type RealtimeVoiceState } from './realtimeVoiceClient';
import { resolveVoiceProfile, voiceEngine } from './voiceEngine';
import { webrtcClient, type WebRtcConnectionState } from './webrtcClient';
import {
  buildBoardyCcIntro,
  buildBoardyCcMailtoUrl,
  buildDefaultIntentCard,
  buildReceptionUrl,
  computeFitPathTiming,
  computeLedgerStats,
  createReceptionLink,
  fetchPlaybooksForCandidate,
  loadApprovedMaterials,
  loadIntentCard,
  loadLatestCalibration,
  loadLedgerBets,
  loadReceptionLinks,
  lockBet,
  revokeReceptionLink,
  saveApprovedMaterials,
  saveCalibrationTrial,
  saveIntentCard,
  settleBetOutcome,
  syncReceptionLinksFromBackend,
  type ApprovedMaterialItem,
  type ApprovedMaterialsVault,
  type CalibrationRejectReason,
  type CalibrationTrialResult,
  type FitPathTimingScore,
  type IntentCard,
  type LockedBet,
  type OutcomeReason,
  type OutcomeStage,
  type PlaybookCard,
  type ReceptionLink,
} from '../api/lokaStrategy';
import {
  IconArrowLeft,
  IconArrowRight,
  IconBell,
  IconBook,
  IconCheck,
  IconCopy,
  IconCpu,
  IconDice,
  IconLock,
  IconMail,
  IconMic,
  IconMicOff,
  IconPause,
  IconPhone,
  IconPhoneOff,
  IconPlay,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconSend,
  IconSettings,
  IconShield,
  IconSpark,
  IconTranscript,
  IconTrash,
  IconUsers,
  IconVolume,
  IconVolumeMute,
  IconX,
  IconZap,
  LokaBrandMark,
} from './Icons';
import './tv.css';

type ScreenState = 'broadcast' | 'focus' | 'call';

interface RailPersonItem {
  key: string;
  name: string;
  short: string;
  org: string;
  subtitle: string;
  initials: string;
  avatarUrl: string;
  isLegend: boolean;
  person: PlatformPerson;
}

interface CallMessage {
  id: string;
  senderName: string;
  senderRole: string;
  senderKey?: string;
  isUser: boolean;
  text: string;
  timestamp: string;
  eventId?: string;
  backendVerified?: boolean;
  provider?: string;
  model?: string;
  latencyMs?: number;
  mode?: 'backend' | 'direct_api';
  executionSource?: 'external_endpoint' | 'github_skill' | 'hf_weights' | 'backend' | 'direct_api';
  loadedSkillUrl?: string;
  loadedSkillRepo?: string;
  loadedSkillChars?: number;
  externalAgentHost?: string;
  hfModelId?: string;
}

interface DispatchInviteState {
  status: 'idle' | 'sending' | 'done';
  deliveryStatus: string;
  names: string[];
  subject: string;
  inviteUrl: string;
  dispatched: EmailInviteRecord[];
  fromBackend: boolean;
}

interface HangupSummary {
  topic: string;
  twinName: string;
  totalAdded: number;
  userCount: number;
  twinCount: number;
  turnsCount: number;
}

interface LlmErrorState {
  code: string;
  detail: string;
  lastUserText: string;
}

const LOCAL_USER_ID = 'me';
const LEGACY_TRAINING_KEY = 'loka.twin.training.v1';
const PASSED_CANDIDATES_STORAGE_KEY = 'loka.web.passed_candidates.v1';

function readPassedCandidates(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PASSED_CANDIDATES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function writePassedCandidates(map: Record<string, boolean>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PASSED_CANDIDATES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function readLocalTraining(): TwinTrainingEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TWIN_TRAINING_STORAGE_KEY);
    const current: TwinTrainingEntry[] = raw && Array.isArray(JSON.parse(raw)) ? JSON.parse(raw) : [];
    const legacyRaw = window.localStorage.getItem(LEGACY_TRAINING_KEY);
    if (legacyRaw) {
      try {
        const legacy = JSON.parse(legacyRaw);
        if (Array.isArray(legacy) && legacy.length > 0) {
          const seen = new Set(current.map((e) => `${e.source}:${e.conclusion.trim().toLowerCase()}`));
          for (const item of legacy as TwinTrainingEntry[]) {
            const sig = `${item.source}:${(item.conclusion || '').trim().toLowerCase()}`;
            if (item.conclusion && !seen.has(sig)) {
              seen.add(sig);
              current.push(item);
            }
          }
          window.localStorage.setItem(TWIN_TRAINING_STORAGE_KEY, JSON.stringify(current.slice(0, 120)));
        }
      } catch {
        // ignore
      }
      window.localStorage.removeItem(LEGACY_TRAINING_KEY);
    }
    return current;
  } catch {
    return [];
  }
}

function writeLocalTraining(entries: TwinTrainingEntry[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TWIN_TRAINING_STORAGE_KEY, JSON.stringify(entries.slice(0, 120)));
  } catch {
    // ignore
  }
}

function formatClock(): string {
  return new Date().toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'LC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function firstNameOf(name: string): string {
  const trimmed = name.trim();
  if (trimmed === 'Leonardo da Vinci') return 'da Vinci';
  if (trimmed === 'Albert Einstein') return 'Einstein';
  if (trimmed === 'Alan Turing') return 'Turing';
  if (trimmed === 'Marie Curie') return 'Curie';
  if (trimmed === 'Richard Feynman') return 'Feynman';
  if (trimmed === 'Ada Lovelace') return 'Lovelace';
  return trimmed.split(/\s+/)[0] || trimmed;
}

function formatNameList(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names[0]}, ${names[1]} +${names.length - 2}`;
}

function isEmailActuallySent(deliveryStatus?: string): boolean {
  return deliveryStatus === 'sent_via_resend' || deliveryStatus === 'sent_via_smtp';
}

function formatOutreachCapsuleText(state: DispatchInviteState): string {
  const names = formatNameList(state.names);
  const sent = isEmailActuallySent(state.deliveryStatus);
  const standaloneReady = state.deliveryStatus === 'ready_to_send_standalone';
  const first = state.dispatched[0];
  if (!first || first.channels.length === 0) {
    return sent
      ? `Outreach · ${names} (Email sent)`
      : standaloneReady
        ? `Outreach Ready · ${names} (Open Mail App)`
        : `Outreach · ${names} (Ready to send)`;
  }
  const best = first.channels.find((c) => c.channel === first.best_channel) || first.channels[0];
  if (sent) {
    return best.channel === 'email'
      ? `Outreach · ${names} (${best.label} ${best.reach_rate_pct}% · Email sent)`
      : `Outreach · ${names} (${best.label} ${best.reach_rate_pct}% + Email sent)`;
  }
  if (standaloneReady) {
    return `Outreach Ready · ${names} (${best.label} ${best.reach_rate_pct}% · Open Mail / Evolve)`;
  }
  return `Outreach · ${names} (${best.label} ${best.reach_rate_pct}% · Open Mail / Copy)`;
}

function buildFallbackMatches(idea: IdeaItem, offset: number): PlatformPerson[] {
  const basePair = fallbackMatchForIdea(idea, offset);
  const usedKeys = new Set(basePair.map((p) => p.key));
  const extraPool = FEATURED_FOUNDERS.filter((f) => !usedKeys.has(f.key));
  const third =
    extraPool.length > 0 ? founderToPlatformPerson(extraPool[offset % extraPool.length]) : null;
  return third ? [...basePair, third] : basePair;
}

function getVoiceProfileForSpeaker(senderKey: string | undefined, senderName: string) {
  if (senderKey && LEGEND_BY_KEY[senderKey]) {
    return LEGEND_BY_KEY[senderKey].voiceConfig;
  }
  if (senderKey && FOUNDER_BY_KEY[senderKey]) {
    const f = FOUNDER_BY_KEY[senderKey];
    if (f.voicePitch || f.voiceRate) {
      return resolveVoiceProfile(senderKey, senderName, {
        pitch: f.voicePitch ?? 1.0,
        rate: f.voiceRate ?? 1.0,
        voiceHint: /(gauri|sherry)/i.test(f.name) ? 'female' : 'male',
      });
    }
  }
  return resolveVoiceProfile(senderKey || 'peer', senderName);
}

function formatWebRtcLabel(state: WebRtcConnectionState): string {
  switch (state) {
    case 'requesting_mic':
      return 'Requesting Mic…';
    case 'mic_permission_needed':
      return 'Mic Permission Needed';
    case 'signaling':
      return 'WebRTC Signaling';
    case 'audio_connected':
      return 'Audio Connected';
    case 'disconnected':
      return 'WebRTC Disconnected';
    default:
      return '';
  }
}

function shapeIntentCardForRequest(rawQuery: string, matchedIdea?: IdeaItem | null): IntentCard {
  const clean = (rawQuery || matchedIdea?.lookingFor || matchedIdea?.title || '').trim();
  const base = buildDefaultIntentCard(clean);
  if (clean && /enterprise|ciso|buyer|security|agent auth|governance|procurement/i.test(clean)) {
    return saveIntentCard({
      ...base,
      want: clean,
      forWhom: 'Enterprise CISOs, VP Engineering, or AI security buyers actively evaluating agent governance',
      successLooksLike: '2 technical scoping calls with security leaders who own Q2/Q3 AI deployment budgets',
      avoid: 'Generic IT resellers, consultants without budget authority, and non-technical middlemen',
      leversToMove: [
        'Share a 1-page agent identity risk benchmark before asking for calendar time',
        'Warm 1-hop mutual founder path',
      ],
      timeline: 'Next 14 days',
      budgetTier: 'Enterprise pilot ($50K–$250K)',
    });
  }
  if (clean && /saas|profitable|mrr|arr|cash-flow|cashflow|listing|acquir/i.test(clean)) {
    return saveIntentCard({
      ...base,
      want: clean,
      forWhom: 'Profitable B2B AI SaaS founders ($50K+ MRR) open to high-signal strategic deals',
      successLooksLike: '3 warm double-opt-in meetings with clear mutual deal thesis within 14 days',
      avoid: 'Unverified brokers, pre-revenue pitch decks, and passive advisors with no deal appetite',
      leversToMove: [
        'Lead with a concise benchmark memo tailored to their product before proposing a call',
        'Warm 1-hop mutual founder connector',
      ],
      timeline: 'Next 14 days',
      budgetTier: '$100K–$500K deal scope',
    });
  }
  return saveIntentCard(base);
}

type AiFilterChipKind = 'include' | 'exclude';

interface AiFilterChip {
  id: string;
  label: string;
  kind: AiFilterChipKind;
}

interface AiSuggestedChip {
  id: string;
  label: string;
  kind: AiFilterChipKind;
}

function normalizeChipPhrase(raw: string, maxWords = 4): string {
  const cleaned = raw
    .replace(/["'“”‘’]/g, '')
    .replace(/[.,;:!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.split(/\s+/).slice(0, maxWords).join(' ');
}

function parseUserFilterInput(raw: string): AiFilterChip | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const excludeMatch = trimmed.match(/^(?:no|not|without|avoid|exclude|skip|-)\s+(.+)$/i);
  if (excludeMatch) {
    const core = normalizeChipPhrase(excludeMatch[1], 3);
    if (!core) return null;
    const cap = core.charAt(0).toUpperCase() + core.slice(1);
    const label = /^no\s/i.test(cap) ? cap : `No ${core.toLowerCase()}`;
    return {
      id: `exc_${label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      label,
      kind: 'exclude',
    };
  }
  const cleanInclude = trimmed.replace(/^(?:only|must\s+have|must|prefer|with|has|add|filter\s+by|filter|in)\s+/i, '');
  const core = normalizeChipPhrase(cleanInclude || trimmed, 4);
  if (!core) return null;
  const label = core.charAt(0).toUpperCase() + core.slice(1);
  return {
    id: `inc_${label.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    label,
    kind: 'include',
  };
}

function isRefinementFollowUp(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^(?:no|not|without|avoid|exclude|skip|only|must|prefer|with|has|add|filter|-)\b/i.test(trimmed)) {
    return true;
  }
  const words = trimmed.split(/\s+/).filter(Boolean);
  return words.length <= 5 && trimmed.length <= 44;
}

function deriveInitialAiChips(query: string, card: IntentCard): AiFilterChip[] {
  const raw = (query || card.want || '').trim();
  const lower = raw.toLowerCase();
  const chips: AiFilterChip[] = [];

  if (/(cto|co-?founder|webrtc|voice|engineer|principal|ml|robotics|hiring)/.test(lower)) {
    chips.push({
      id: 'inc_founding_cto',
      label: /co-?founder/.test(lower) ? 'Technical co-founder' : 'Founding CTO',
      kind: 'include',
    });
    chips.push({
      id: 'inc_domain_voice',
      label: /webrtc/.test(lower)
        ? 'Voice AI · WebRTC'
        : /robotics/.test(lower)
          ? 'Robotics systems'
          : /voice/.test(lower)
            ? 'Voice AI'
            : 'AI systems',
      kind: 'include',
    });
    chips.push({ id: 'inc_hands_on', label: 'Hands-on builder', kind: 'include' });
    chips.push({ id: 'exc_agencies', label: 'No agencies', kind: 'exclude' });
    chips.push({ id: 'exc_recruiters', label: 'No recruiters', kind: 'exclude' });
    return chips;
  }

  if (/(seed|investor|angel|vc|check|round|pre-seed|capital|fundrais)/.test(lower)) {
    chips.push({ id: 'inc_seed_inv', label: 'Seed investors', kind: 'include' });
    chips.push({
      id: 'inc_check_size',
      label: /100k|check/i.test(lower) ? '$100K+ checks' : 'Active check-writer',
      kind: 'include',
    });
    chips.push({
      id: 'inc_ai_infra',
      label: /infra/.test(lower) ? 'AI infra' : 'AI & deep tech',
      kind: 'include',
    });
    chips.push({ id: 'exc_scouts', label: 'No passive scouts', kind: 'exclude' });
    chips.push({ id: 'exc_brokers', label: 'No brokers', kind: 'exclude' });
    return chips;
  }

  if (/(saas|profitable|mrr|arr|cash-?flow|revenue|listing|acquir|yield)/.test(lower)) {
    chips.push({ id: 'inc_b2b_saas', label: 'B2B AI SaaS', kind: 'include' });
    chips.push({ id: 'inc_profitable', label: 'Profitable MRR', kind: 'include' });
    chips.push({ id: 'inc_direct_founder', label: 'Direct founder', kind: 'include' });
    chips.push({ id: 'exc_brokers', label: 'No brokers', kind: 'exclude' });
    chips.push({ id: 'exc_agencies', label: 'No agencies', kind: 'exclude' });
    return chips;
  }

  if (/(enterprise|ciso|buyer|security|agent auth|governance|procurement|pilot)/.test(lower)) {
    chips.push({ id: 'inc_ciso', label: 'Enterprise CISO', kind: 'include' });
    chips.push({
      id: 'inc_security',
      label: /auth|identity/.test(lower) ? 'AI agent auth' : 'AI security',
      kind: 'include',
    });
    chips.push({ id: 'inc_budget', label: 'Budget owner', kind: 'include' });
    chips.push({ id: 'exc_resellers', label: 'No resellers', kind: 'exclude' });
    chips.push({ id: 'exc_consultants', label: 'No consultants', kind: 'exclude' });
    return chips;
  }

  const stop = new Set([
    'find', 'looking', 'for', 'need', 'want', 'seeking', 'with', 'that', 'this',
    'who', 'are', 'and', 'the', 'our', 'your', 'about', 'into', 'from', 'best',
  ]);
  const tokens = raw
    .replace(/[^a-zA-Z0-9$+-/\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stop.has(w.toLowerCase()));
  if (tokens.length >= 2) {
    const firstPhrase = tokens.slice(0, 2).join(' ');
    chips.push({
      id: `inc_${firstPhrase.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      label: firstPhrase.charAt(0).toUpperCase() + firstPhrase.slice(1),
      kind: 'include',
    });
  } else if (tokens.length === 1) {
    chips.push({
      id: `inc_${tokens[0].toLowerCase()}`,
      label: tokens[0].charAt(0).toUpperCase() + tokens[0].slice(1),
      kind: 'include',
    });
  }
  if (tokens.length >= 4) {
    const secondPhrase = tokens.slice(2, 4).join(' ');
    chips.push({
      id: `inc_${secondPhrase.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      label: secondPhrase.charAt(0).toUpperCase() + secondPhrase.slice(1),
      kind: 'include',
    });
  }
  chips.push({ id: 'inc_direct_founder', label: 'Direct founder', kind: 'include' });
  chips.push({ id: 'exc_agencies', label: 'No agencies', kind: 'exclude' });
  return chips;
}

function deriveAiSuggestedChips(activeChips: AiFilterChip[], query: string): AiSuggestedChip[] {
  const activeLabels = new Set(activeChips.map((c) => c.label.toLowerCase()));
  const lower = (query || '').toLowerCase();
  const candidates: AiSuggestedChip[] = /(seed|investor|angel|vc|check|round|capital)/.test(lower)
    ? [
        { id: 'sug_ex_founder', label: 'Ex-founder', kind: 'include' },
        { id: 'sug_linkedin_warm', label: 'LinkedIn warm', kind: 'include' },
        { id: 'sug_series_a', label: 'Lead check', kind: 'include' },
        { id: 'sug_open_source', label: 'Open-source', kind: 'include' },
      ]
    : /(enterprise|ciso|buyer|security|pilot)/.test(lower)
      ? [
          { id: 'sug_linkedin_warm', label: 'LinkedIn warm', kind: 'include' },
          { id: 'sug_ex_founder', label: 'Ex-founder', kind: 'include' },
          { id: 'sug_fast_pilot', label: 'Fast pilot', kind: 'include' },
          { id: 'sug_open_source', label: 'Open-source', kind: 'include' },
        ]
      : [
          { id: 'sug_open_source', label: 'Open-source', kind: 'include' },
          { id: 'sug_ex_founder', label: 'Ex-founder', kind: 'include' },
          { id: 'sug_linkedin_warm', label: 'LinkedIn warm', kind: 'include' },
          { id: 'sug_shipped_ai', label: 'Shipped AI', kind: 'include' },
        ];

  return candidates.filter((c) => !activeLabels.has(c.label.toLowerCase())).slice(0, 2);
}

function expandChipKeywords(label: string): string[] {
  const clean = label.replace(/^no\s+/i, '').trim().toLowerCase();
  const out = new Set<string>(
    clean
      .replace(/[^a-z0-9$+-/\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2),
  );
  if (/open[- ]?source|oss|github/.test(clean)) {
    ['github', 'open-source', 'open source', 'oss', 'maintainer', 'repo'].forEach((w) => out.add(w));
  }
  if (/ex-?founder|founder/.test(clean)) {
    ['founder', 'co-founder', 'cofounder', 'ceo', 'cto', 'built', 'exited'].forEach((w) => out.add(w));
  }
  if (/linkedin/.test(clean)) {
    ['linkedin'].forEach((w) => out.add(w));
  }
  if (/voice|webrtc/.test(clean)) {
    ['voice', 'audio', 'speech', 'webrtc', 'realtime', 'real-time', 'ai'].forEach((w) => out.add(w));
  }
  if (/cto|hands-on|builder|technical/.test(clean)) {
    ['cto', 'engineer', 'architect', 'builder', 'principal', 'staff', 'github', 'ship'].forEach((w) => out.add(w));
  }
  if (/seed|investor|check|angel/.test(clean)) {
    ['seed', 'investor', 'angel', 'partner', 'vc', 'fund', 'capital', 'check'].forEach((w) => out.add(w));
  }
  if (/saas|mrr|profitable/.test(clean)) {
    ['saas', 'b2b', 'mrr', 'arr', 'revenue', 'profitable', 'ai', 'founder'].forEach((w) => out.add(w));
  }
  if (/ciso|enterprise|security|budget|pilot/.test(clean)) {
    ['ciso', 'security', 'enterprise', 'vp', 'head', 'chief', 'auth', 'identity', 'agent'].forEach((w) => out.add(w));
  }
  if (/agenc/.test(clean)) {
    ['agency', 'agencies', 'outsourcing', 'studio', 'dev shop'].forEach((w) => out.add(w));
  }
  if (/recruit/.test(clean)) {
    ['recruiter', 'recruiting', 'staffing', 'talent', 'headhunt'].forEach((w) => out.add(w));
  }
  if (/consult/.test(clean)) {
    ['consultant', 'consulting', 'advisory', 'advisor'].forEach((w) => out.add(w));
  }
  if (/broker|reseller|scout/.test(clean)) {
    ['broker', 'middleman', 'reseller', 'scout', 'intermediary'].forEach((w) => out.add(w));
  }
  return Array.from(out);
}

function scorePersonAgainstAiChips(
  person: PlatformPerson,
  chips: AiFilterChip[],
): { delta: number; matchedIncludes: number; hitExclude: boolean } {
  if (chips.length === 0) return { delta: 0, matchedIncludes: 0, hitExclude: false };
  const haystack = [
    person.name,
    person.role,
    person.org,
    person.bio,
    person.companyDescription,
    person.evidenceSnippet,
    ...(person.reasons || []),
    person.linkedinUrl ? 'linkedin warm' : '',
    person.githubUrl ? 'github open-source open source oss' : '',
    person.twitterUrl ? 'x twitter active' : '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  let delta = 0;
  let matchedIncludes = 0;
  let hitExclude = false;

  for (const chip of chips) {
    const kws = expandChipKeywords(chip.label);
    const matched = kws.some((kw) => haystack.includes(kw));
    if (chip.kind === 'include') {
      if (matched) {
        matchedIncludes += 1;
        delta += 14;
      }
    } else if (matched) {
      hitExclude = true;
      delta -= 40;
    }
  }

  return { delta, matchedIncludes, hitExclude };
}

function applyAiChipsToIntentCard(baseCard: IntentCard, chips: AiFilterChip[]): IntentCard {
  const includes = chips.filter((c) => c.kind === 'include').map((c) => c.label);
  const excludes = chips
    .filter((c) => c.kind === 'exclude')
    .map((c) => c.label.replace(/^no\s+/i, '').trim())
    .filter(Boolean);
  return saveIntentCard({
    ...baseCard,
    want: includes.length > 0 ? includes.join(' · ') : baseCard.want,
    avoid: excludes.length > 0 ? excludes.join(', ') : '',
    version: baseCard.version + 1,
  });
}

function extractCompactHighlightPills(
  person: PlatformPerson,
  prechat?: TwinPreChatResult,
): string[] {
  const raw = (prechat?.objectionsResolved || []).slice(0, 3);
  const pills: string[] = [];
  for (const item of raw) {
    const clean = item
      .replace(/^(confirmed|verified|filtered against|scoped to|cleanest warm route identified via)\s+/i, '')
      .replace(/\(.*?\)/g, '')
      .trim();
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length > 0 && words.length <= 3) {
      pills.push(words.join(' '));
    }
  }
  if (pills.length < 3) {
    const roleShort = (person.role || 'Founder').split(/[,|·/]/)[0].trim().split(/\s+/).slice(0, 2).join(' ');
    const fallbacks = [
      `${roleShort} fit`,
      person.githubUrl ? 'Active builder' : person.org ? `At ${person.org.split(/\s+/)[0]}` : 'Direct scope',
      person.linkedinUrl
        ? 'LinkedIn path'
        : person.twitterUrl
          ? 'Direct X path'
          : 'Direct email',
    ];
    for (const fb of fallbacks) {
      if (pills.length >= 3) break;
      if (!pills.some((p) => p.toLowerCase() === fb.toLowerCase())) {
        pills.push(fb);
      }
    }
  }
  return pills.slice(0, 3);
}

export const TvClientApp: React.FC = () => {
  const privy = usePrivyBridge();
  // ---------------- 2-Step Journey Onboarding Gate ----------------
  const [journeyProfile, setJourneyProfile] = useState<LokaJourneyProfile | null>(() =>
    readJourneyProfile(),
  );

  // ---------------- Global Studio State ----------------
  const [twinName, setTwinName] = useState<string>(() => {
    const prof = readJourneyProfile();
    if (prof?.name) return prof.name;
    try {
      return window.localStorage.getItem('lokachat_twin_name') || 'Nora';
    } catch {
      return 'Nora';
    }
  });
  const [screenState, setScreenState] = useState<ScreenState>('broadcast');
  const [ideas, setIdeas] = useState<IdeaItem[]>(INITIAL_IDEAS);
  const [paused, setPaused] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [airingIdx, setAiringIdx] = useState(0);
  const [selectedIdeaId, setSelectedIdeaId] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(INITIAL_IDEA_STORAGE_KEY);
      if (saved && INITIAL_IDEAS.some((i) => i.id === saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return INITIAL_IDEAS[0].id;
  });
  const [highlightedIdeaId, setHighlightedIdeaId] = useState<string | null>(null);
  const [hoveredTrack, setHoveredTrack] = useState<number | null>(null);

  // Drag-to-Drop targeting
  const [dragState, setDragState] = useState<{
    active: boolean;
    x: number;
    y: number;
    targetIdeaId: string | null;
    draggedPerson: RailPersonItem | null;
  }>({ active: false, x: 0, y: 0, targetIdeaId: null, draggedPerson: null });
  const dragOriginRef = useRef<{ x: number; y: number; person: RailPersonItem | null } | null>(null);
  const suppressAvatarClickRef = useRef(false);

  // Backend telemetry & SSE state
  const [apiConnected, setApiConnected] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [corpusCount, setCorpusCount] = useState(2174);
  const [sealedCount, setSealedCount] = useState(() => nostrClient.getStats().totalEvents);
  const [nostrShortNpub, setNostrShortNpub] = useState<string>(() => nostrClient.getIdentity().shortNpub);

  // Real SQLite-persisted Twin permissions
  const [scopes, setScopes] = useState<Record<string, boolean>>({});
  const [actionGrants, setActionGrants] = useState<Record<string, boolean>>({});

  // BYOK config (reactive for live chat turns)
  const [byokConfig, setByokConfig] = useState<ByokConfig>(() => readByokConfig());

  // Twin Training conclusions (SQLite + local mirror)
  const [trainingEntries, setTrainingEntries] = useState<TwinTrainingEntry[]>(() => readLocalTraining());
  const savedCallMessageIdsRef = useRef<Set<string>>(new Set());
  const [hangupSummary, setHangupSummary] = useState<HangupSummary | null>(null);

  // LokaChat Consumer Flow — Boardy Home × Happenstance Conversational Results × Double Opt-In Intros
  const [intentAmplifierInput, setIntentAmplifierInput] = useState('');
  const [swarmMode, setSwarmMode] = useState<SwarmMode>('100x');
  const [enabledPlatforms, setEnabledPlatforms] = useState<Record<ConcreteHuntPlatform, boolean>>({
    x: true,
    linkedin: true,
    reddit: true,
    github: true,
    corpus: true,
  });
  const [viewMode, setViewMode] = useState<'home' | 'results' | 'intros'>('home');
  const [introsTab, setIntrosTab] = useState<'review' | 'waiting' | 'mutual' | 'brief'>('waiting');

  // Public Invite-Only Reception Route (?reception=<token>) — accessible even without owner signup!
  const [activeReceptionToken, setActiveReceptionToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('reception');
  });
  const [isOwnerPreviewingReception, setIsOwnerPreviewingReception] = useState(false);

  // Capability 1: Happenstance-Style AI Live Filter Chips + 5-Person Calibration Modal
  const [intentCard, setIntentCard] = useState<IntentCard>(() => loadIntentCard());
  const intentCardRef = useRef<IntentCard>(intentCard);
  const [aiFilterChips, setAiFilterChips] = useState<AiFilterChip[]>(() =>
    deriveInitialAiChips(intentCard.want, intentCard),
  );
  const aiFilterChipsRef = useRef<AiFilterChip[]>(aiFilterChips);
  const [inlineChipInputOpen, setInlineChipInputOpen] = useState(false);
  const [inlineChipDraft, setInlineChipDraft] = useState('');
  const inlineChipInputRef = useRef<HTMLInputElement | null>(null);
  const [rerankingIntent, setRerankingIntent] = useState(false);
  const [followUpScanning, setFollowUpScanning] = useState(false);
  const [optInSpotlightModal, setOptInSpotlightModal] = useState<{
    person: PlatformPerson;
    session?: TwinPreChatResult;
    receptionLink: ReceptionLink;
  } | null>(null);
  const [optInLinkCopied, setOptInLinkCopied] = useState(false);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [calibrationVerdicts, setCalibrationVerdicts] = useState<
    Record<string, { verdict: 'right' | 'wrong'; reason?: CalibrationRejectReason }>
  >({});
  const [latestCalibration, setLatestCalibration] = useState<CalibrationTrialResult | null>(() =>
    loadLatestCalibration(),
  );
  const latestCalibrationRef = useRef<CalibrationTrialResult | null>(latestCalibration);

  // Capability 2: Virtual Twin Lounge (default first tab) + Outreach Approaches (decoupled from Biseoting)
  const [spotlightTab, setSpotlightTab] = useState<'lounge' | 'playbooks'>('lounge');
  const [selectedPlaybookByKey, setSelectedPlaybookByKey] = useState<Record<string, string>>({});
  const [passedCandidateKeys, setPassedCandidateKeys] = useState<Record<string, boolean>>(() =>
    readPassedCandidates(),
  );
  const [mutualAgreedKeys, setMutualAgreedKeys] = useState<Record<string, boolean>>({});
  const [playbookSort, setPlaybookSort] = useState<'ev' | 'prob'>('ev');
  const [expandedSkeletonId, setExpandedSkeletonId] = useState<string | null>(null);
  const [playbooksByKey, setPlaybooksByKey] = useState<
    Record<string, { score: FitPathTimingScore; playbooks: PlaybookCard[] }>
  >({});
  const [ledgerBets, setLedgerBets] = useState<LockedBet[]>(() => loadLedgerBets());
  const [settlingBetId, setSettlingBetId] = useState<string | null>(null);
  const [settleStage, setSettleStage] = useState<OutcomeStage>('met');
  const [settleReason, setSettleReason] = useState<OutcomeReason>('trust');
  const [settleNote, setSettleNote] = useState('');
  const [fullPoolExpanded, setFullPoolExpanded] = useState(false);
  const [voiceMoreMenuOpen, setVoiceMoreMenuOpen] = useState(false);
  const voiceMoreMenuRef = useRef<HTMLDivElement | null>(null);
  const [customCallTopic, setCustomCallTopic] = useState<string | null>(null);
  const pendingTimersRef = useRef<number[]>([]);
  const prevHuntScanActiveRef = useRef(false);

  // Capability 3: Approved Materials Vault + Per-Person Invite-Only Reception Links
  const [approvedVault, setApprovedVault] = useState<ApprovedMaterialsVault>(() =>
    loadApprovedMaterials(),
  );
  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(null);
  const [newMatTopic, setNewMatTopic] = useState('');
  const [newMatAnswer, setNewMatAnswer] = useState('');
  const [newMatSource, setNewMatSource] = useState('');
  const [receptionLinks, setReceptionLinks] = useState<ReceptionLink[]>(() =>
    loadReceptionLinks(),
  );
  const [hasSearched, setHasSearched] = useState(false);
  const [activeQueryLabel, setActiveQueryLabel] = useState('');
  const [expandedPersonKey, setExpandedPersonKey] = useState<string | null>(null);
  const [visibleResultLimit, setVisibleResultLimit] = useState(6);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [openWebMenuOpen, setOpenWebMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const openWebMenuRef = useRef<HTMLDivElement | null>(null);
  const resultsScrollRef = useRef<HTMLDivElement | null>(null);
  const [quickReachOpenKey, setQuickReachOpenKey] = useState<string | null>(null);
  const [approvedTraySessionId, setApprovedTraySessionId] = useState<string | null>(null);
  const [savedSessions, setSavedSessions] = useState<GroupedPreChatSessions>(() =>
    loadAllPreChatSessions(),
  );
  const [swarmReport, setSwarmReport] = useState<SwarmReport | null>(null);
  const [amplifyingIntent, setAmplifyingIntent] = useState(false);
  const [dossierByIdeaId, setDossierByIdeaId] = useState<Record<string, AmplifiedIntentDossier>>({});
  const [dossierExpanded, setDossierExpanded] = useState(false);
  const [huntPlatformFilter, setHuntPlatformFilter] = useState<HuntPlatformId>('all');
  const [huntedPeople, setHuntedPeople] = useState<PlatformPerson[]>(() =>
    FEATURED_FOUNDERS.map((f) => ({
      ...founderToPlatformPerson(f),
      sourcePlatform: 'corpus' as const,
      evidenceSnippet: f.reasons[0] || f.bio,
    })),
  );
  const [huntPage, setHuntPage] = useState(1);
  const [huntLoading, setHuntLoading] = useState(false);
  const [huntScanActive, setHuntScanActive] = useState(false);
  const [huntScanStep, setHuntScanStep] = useState(0);
  const huntScanTimersRef = useRef<number[]>([]);
  const [huntExpanding, setHuntExpanding] = useState(false);
  const [huntHasMore, setHuntHasMore] = useState(true);
  const [huntFromBackend, setHuntFromBackend] = useState(false);
  const [huntXrayUrls, setHuntXrayUrls] = useState<PlatformXrayUrls>(() =>
    buildXrayUrls(INITIAL_IDEAS[0].query),
  );
  const [huntSourceStatus, setHuntSourceStatus] = useState<Record<string, string>>({});
  const [prechatByKey, setPrechatByKey] = useState<Record<string, TwinPreChatResult>>(() =>
    getPreChatOrderbookForIntent(INITIAL_IDEAS[0].id),
  );
  const [prechatRunningKeys, setPrechatRunningKeys] = useState<Record<string, boolean>>({});
  const [expandedTranscriptKey, setExpandedTranscriptKey] = useState<string | null>(null);
  const [batchSwarmRunning, setBatchSwarmRunning] = useState(false);
  const [batchSwarmProgress, setBatchSwarmProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [prechatNeedsKeyBanner, setPrechatNeedsKeyBanner] = useState(false);
  // Virtual Twin Lounge (Spotlighted 4-Round Deep-Chat + 4-Dimension 100-Point Scorecard + Double Opt-In)
  const [activeLoungeKey, setActiveLoungeKey] = useState<string | null>(null);
  const [loungeCandidateKeys, setLoungeCandidateKeys] = useState<string[]>([]);
  const [loungeChatCollapsed, setLoungeChatCollapsed] = useState(false);
  const [loungeVisibleRounds, setLoungeVisibleRounds] = useState<number>(4);
  const loungeRevealTimersRef = useRef<number[]>([]);
  const loungeCardRef = useRef<HTMLDivElement | null>(null);
  const loungeChatScrollRef = useRef<HTMLDivElement | null>(null);
  const huntSessionIdRef = useRef(0);
  const homeHuntBootedRef = useRef(false);
  const apiConnectedRef = useRef(false);

  const [matchedBuilders, setMatchedBuilders] = useState<PlatformPerson[]>([]);

  // Call Room (SQLite Room + W(q,t) World Model + Real LLM + Real TTS + WebRTC Signaling)
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string>('room:studio-main');
  const [worldManifestHash, setWorldManifestHash] = useState<string>('');
  const [worldModelSummary, setWorldModelSummary] = useState<WorldModelSummary | null>(null);
  const [roomLoadedSkills, setRoomLoadedSkills] = useState<Record<string, FetchedUpstreamSkill>>({});
  const [callParticipants, setCallParticipants] = useState<PlatformPerson[]>([]);
  const [addressedParticipantKey, setAddressedParticipantKey] = useState<string | null>(null);
  const [relayAll, setRelayAll] = useState(false);
  const [roomStreamConnected, setRoomStreamConnected] = useState(false);
  const [realtimeState, setRealtimeState] = useState<RealtimeVoiceState>('idle');
  const [realtimeNotice, setRealtimeNotice] = useState<string | null>(null);
  const [realtimeStreamingText, setRealtimeStreamingText] = useState('');
  const [callMessages, setCallMessages] = useState<CallMessage[]>([]);
  const [callInput, setCallInput] = useState('');
  const [llmThinking, setLlmThinking] = useState(false);
  const [llmError, setLlmError] = useState<LlmErrorState | null>(null);
  const [speakingSpeaker, setSpeakingSpeaker] = useState<string | null>(null);
  const [voiceLive, setVoiceLive] = useState<boolean>(true);
  const [micListening, setMicListening] = useState(false);
  const [callElapsedSec, setCallElapsedSec] = useState(0);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [webrtcState, setWebrtcState] = useState<WebRtcConnectionState>('idle');
  const [dispatchState, setDispatchState] = useState<DispatchInviteState>({
    status: 'idle',
    deliveryStatus: '',
    names: [],
    subject: '',
    inviteUrl: '',
    dispatched: [],
    fromBackend: false,
  });
  const [dispatchPopoverOpen, setDispatchPopoverOpen] = useState(false);
  const [dispatchCopyTabByIdx, setDispatchCopyTabByIdx] = useState<Record<number, InviteChannelKey>>({});
  const [confirmingInviteId, setConfirmingInviteId] = useState<string | null>(null);
  const [evolvingInviteId, setEvolvingInviteId] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<BlobPart[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const hydratedSharedRoomRef = useRef<string | null>(null);
  const sendCallMessageRef = useRef<
    (
      e?: React.FormEvent,
      overrideText?: string,
      overrides?: {
        roomId?: string;
        participants?: PlatformPerson[];
        idea?: IdeaItem;
        allowWhileBusy?: boolean;
      },
    ) => Promise<void>
  >(async () => {});
  const activeNeuralAudioRef = useRef<HTMLAudioElement | null>(null);
  const callSessionEpochRef = useRef(0);

  // Incoming Call Modal
  const [incomingCall, setIncomingCall] = useState<IncomingCallPayload | null>(null);
  const seenIncomingIdsRef = useRef<Set<string>>(new Set());
  const simIdxRef = useRef(0);

  // Modals & Toast
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const [sourcesModalTab, setSourcesModalTab] = useState<SourcesTab>('profile');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const openTwinCenter = useCallback((tab: SourcesTab = 'profile') => {
    setSourcesModalTab(tab);
    setActiveModal('sources');
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const presentIncomingCall = useCallback((call: IncomingCallPayload, fromFallback = false) => {
    if (fromFallback && seenIncomingIdsRef.current.has(call.callId)) {
      return;
    }
    seenIncomingIdsRef.current.add(call.callId);
    setIncomingCall((curr) => (curr && curr.callId === call.callId ? curr : call));
  }, []);

  const stopAllActiveAudio = useCallback(() => {
    voiceEngine.interruptImmediately();
    if (activeNeuralAudioRef.current) {
      try {
        activeNeuralAudioRef.current.pause();
        activeNeuralAudioRef.current.src = '';
      } catch {
        // ignore
      }
      activeNeuralAudioRef.current = null;
    }
  }, []);

  // Isolate porcelain body canvas & scrollbar
  useEffect(() => {
    document.body.dataset.tvMode = '1';
    return () => {
      delete document.body.dataset.tvMode;
    };
  }, []);

  // Subscribe to Live Voice Engine & WebRTC Client
  useEffect(() => {
    const unsubVoice = voiceEngine.subscribe((snap) => {
      setVoiceLive(snap.enabled);
      setSpeakingSpeaker(snap.currentSpeaker);
    });
    const unsubRtc = webrtcClient.subscribe((st) => {
      setWebrtcState(st);
    });
    return () => {
      unsubVoice();
      unsubRtc();
    };
  }, []);

  // Stop voice, Realtime WebRTC & P2P WebRTC cleanly when leaving call view or unmounting
  useEffect(() => {
    if (screenState !== 'call') {
      stopAllActiveAudio();
      webrtcClient.close();
      realtimeVoiceClient.disconnect();
      if (mediaStreamRef.current) {
        for (const t of mediaStreamRef.current.getTracks()) {
          try {
            t.stop();
          } catch {
            // ignore
          }
        }
        mediaStreamRef.current = null;
      }
      setRealtimeState('idle');
      setRealtimeNotice(null);
      setRealtimeStreamingText('');
      setMicListening(false);
    }
  }, [screenState, stopAllActiveAudio]);

  const scheduleManagedTimeout = useCallback((fn: () => void, ms: number) => {
    const tid = window.setTimeout(() => {
      pendingTimersRef.current = pendingTimersRef.current.filter((id) => id !== tid);
      fn();
    }, ms);
    pendingTimersRef.current.push(tid);
    return tid;
  }, []);

  useEffect(() => {
    intentCardRef.current = intentCard;
  }, [intentCard]);

  useEffect(() => {
    aiFilterChipsRef.current = aiFilterChips;
  }, [aiFilterChips]);

  useEffect(() => {
    if (inlineChipInputOpen) {
      inlineChipInputRef.current?.focus();
    }
  }, [inlineChipInputOpen]);

  useEffect(() => {
    latestCalibrationRef.current = latestCalibration;
  }, [latestCalibration]);

  useEffect(() => {
    return () => {
      stopAllActiveAudio();
      webrtcClient.close();
      realtimeVoiceClient.disconnect();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      for (const tid of pendingTimersRef.current) {
        window.clearTimeout(tid);
      }
      pendingTimersRef.current = [];
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      mediaRecorderRef.current = null;
      if (mediaStreamRef.current) {
        for (const t of mediaStreamRef.current.getTracks()) {
          try {
            t.stop();
          } catch {
            // ignore
          }
        }
        mediaStreamRef.current = null;
      }
    };
  }, [stopAllActiveAudio]);

  // Handle shareable Room URL (?room=room_xxx) ONCE on load -> hydrate persisted room & messages
  useEffect(() => {
    if (typeof window === 'undefined' || !journeyProfile) return;
    const params = new URLSearchParams(window.location.search);
    const sharedRoomId = params.get('room');
    if (!sharedRoomId || hydratedSharedRoomRef.current === sharedRoomId) return;
    hydratedSharedRoomRef.current = sharedRoomId;

    // Clean ?room= from URL so subsequent state updates/re-renders never yank user back
    params.delete('room');
    const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
    window.history.replaceState({}, '', cleanUrl);

    void fetchRoom(sharedRoomId).then((res) => {
      if (!res.ok || !res.room) {
        showToast(`Opened room ${sharedRoomId} (standalone session)`);
        setActiveRoomId(sharedRoomId);
        setScreenState('call');
        return;
      }
      const room = res.room;
      const ideaId = typeof room.idea_id === 'string' ? room.idea_id : '';
      const matchedIdea = ideas.find((i) => i.id === ideaId);
      if (matchedIdea) {
        setSelectedIdeaId(matchedIdea.id);
      }
      const rawParts = Array.isArray(room.participants) ? room.participants : [];
      const hydratedParts: PlatformPerson[] = rawParts
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p, idx) => {
          const k = String(p.key || p.id || `peer_${idx}`);
          const nm = String(p.name || 'Participant');
          // Cross-platform participant resolution: matches Desktop keys, Mobile IDs, or names
          const known = findLegendByFlexibleKey(k, nm);
          if (known) return legendToPlatformPerson(known);
          return {
            key: k,
            name: nm,
            role: String(p.role || 'Guest'),
            org: String(p.org || 'Independent'),
            avatarUrl:
              (typeof p.avatar_url === 'string' && p.avatar_url) ||
              FOUNDER_BY_KEY[k]?.avatarUrl ||
              '',
            bio: String(p.bio || ''),
            matchPct: 95,
            passedChecks: 9,
            totalChecks: 10,
            reasons: [],
            upstreamSkillUrl:
              typeof p.upstream_skill_url === 'string' ? p.upstream_skill_url : undefined,
            hfModelId: typeof p.hf_model_id === 'string' ? p.hf_model_id : undefined,
            fromBackend: true,
          };
        });
      setActiveRoomId(sharedRoomId);
      setCallParticipants(hydratedParts);
      setWorldManifestHash(String(room.world_manifest_hash || res.worldModelSummary?.world_manifest_hash || ''));
      setWorldModelSummary(res.worldModelSummary || null);
      setCallMessages(
        res.messages.map((m) => ({
          id: m.message_id,
          senderName: m.sender_name,
          senderRole: m.role === 'user' || m.role === 'human' ? 'Participant' : 'Agent',
          senderKey: m.sender_key,
          isUser: m.role === 'user' || m.role === 'human',
          text: m.content,
          timestamp: m.created_at ? m.created_at.slice(11, 16) : formatClock(),
          eventId: m.nostr_event_id || undefined,
          backendVerified: true,
          provider: m.provider || undefined,
          model: m.model || undefined,
        })),
      );
      setScreenState('call');
      showToast(`Joined shared live room · ${sharedRoomId}`);
    });
  }, [ideas, journeyProfile, showToast]);

  // Real-Time Room SSE Sync (/api/v1/rooms/{id}/stream) — robust deduplication by ID, nostr_event_id & role+text
  useEffect(() => {
    if (screenState !== 'call' || !activeRoomId || !apiConnected) {
      setRoomStreamConnected(false);
      return;
    }
    const unsub = subscribeRoomStream(
      activeRoomId,
      (incoming) => {
        setCallMessages((prev) => {
          // 1. Primary dedup by message_id or nostr_event_id
          if (prev.some((m) => m.id === incoming.message_id)) return prev;
          if (incoming.nostr_event_id && prev.some((m) => m.eventId === incoming.nostr_event_id)) {
            return prev;
          }

          // 2. Role + text dedup within last 8 turns (local bubble uses 'You' while backend stores username!)
          const incomingTrimmed = incoming.content.trim();
          const incomingIsHuman =
            incoming.role.toLowerCase() === 'user' || incoming.role.toLowerCase() === 'human';
          const tail = prev.slice(-8);
          if (incomingIsHuman) {
            if (tail.some((m) => m.isUser && m.text.trim() === incomingTrimmed)) {
              return prev;
            }
          } else {
            if (tail.some((m) => !m.isUser && m.text.trim() === incomingTrimmed)) {
              return prev;
            }
          }

          return [
            ...prev,
            {
              id: incoming.message_id,
              senderName: incoming.sender_name,
              senderRole: incomingIsHuman ? 'Peer' : 'Agent',
              senderKey: incoming.sender_key,
              isUser: incomingIsHuman,
              text: incoming.content,
              timestamp: incoming.created_at ? incoming.created_at.slice(11, 16) : formatClock(),
              eventId: incoming.nostr_event_id || undefined,
              backendVerified: true,
              provider: incoming.provider || undefined,
              model: incoming.model || undefined,
            },
          ];
        });
      },
      (connected) => setRoomStreamConnected(connected),
    );
    return () => {
      unsub();
      setRoomStreamConnected(false);
    };
  }, [activeRoomId, apiConnected, screenState]);

  // Handle real URL invite accept (?accept_invite=<id>&token=<token>) on boot
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const inviteId = params.get('accept_invite');
    const token = params.get('token') || undefined;
    if (!inviteId) return;

    void acceptInvite(inviteId, token, LOCAL_USER_ID).then((res) => {
      if (res.ok) {
        if (res.call) {
          presentIncomingCall(res.call, true);
        }
        showToast('Invite accepted — incoming voice call triggered');
      } else if (res.error) {
        showToast(`Invite accept failed: ${res.error}`);
      }
      // Clean query params so refresh doesn't re-trigger
      params.delete('accept_invite');
      params.delete('token');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
    });
  }, [presentIncomingCall, showToast]);

  // Subscribe to Nostr vault stats
  useEffect(() => {
    void nostrClient.ensureReady();
    const updateCount = () => {
      setSealedCount(nostrClient.getStats().totalEvents);
      setNostrShortNpub(nostrClient.getIdentity().shortNpub);
    };
    updateCount();
    return nostrClient.subscribe(updateCount);
  }, []);

  // Hydrate real SQLite Twin Permissions & Twin Training on login
  useEffect(() => {
    if (!journeyProfile) return;
    let alive = true;
    void fetchTwinPermissions(journeyProfile.accountId).then((res) => {
      if (!alive || !res.ok) return;
      setScopes(res.scopes);
      setActionGrants(res.actions);
    });
    void fetchTwinTraining(twinName, journeyProfile.accountId).then((res) => {
      if (!alive || !res.ok) return;
      setTrainingEntries(res.entries);
      writeLocalTraining(res.entries);
    });
    return () => {
      alive = false;
    };
  }, [journeyProfile, twinName]);

  // Poll loka-platform /health (skip 404 spam on static hosted standalone origins unless user sets custom server URL)
  useEffect(() => {
    const isStaticHost =
      typeof window !== 'undefined' &&
      !readServerUrl() &&
      /(github\.io|pages\.dev|netlify\.app|vercel\.app)$/i.test(window.location.hostname);
    if (isStaticHost) {
      setLastBackendReachable(false);
      setApiConnected(false);
      return;
    }
    let alive = true;
    const poll = async () => {
      const h = await checkHealth();
      if (!alive) return;
      setApiConnected(h.ok);
      if (h.peopleCount && h.peopleCount > 0) {
        setCorpusCount(h.peopleCount);
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 12000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  // Subscribe to real SSE incoming calls + WebRTC signals ONLY when backend is confirmed connected (zero 404 retry spam on GitHub Pages!)
  useEffect(() => {
    if (!journeyProfile || !apiConnected) {
      setSseConnected(false);
      return;
    }
    let alive = true;
    void fetchPendingCalls(LOCAL_USER_ID).then((res) => {
      if (!alive) return;
      if (res.ok && res.calls.length > 0) {
        presentIncomingCall(res.calls[0], true);
      }
    });

    const unsub = subscribeIncomingCalls(LOCAL_USER_ID, {
      onConnectionChange: (connected) => {
        if (alive) setSseConnected(connected);
      },
      onIncoming: (call) => {
        if (!alive) return;
        presentIncomingCall(call, false);
      },
      onSignal: (signal) => {
        if (!alive) return;
        void webrtcClient.handleRemoteSignal(signal);
      },
      onCancelled: (call) => {
        if (!alive) return;
        setIncomingCall((curr) => (curr && curr.callId === call.callId ? null : curr));
        showToast('Incoming call cancelled');
      },
      onDeclined: (call) => {
        if (!alive) return;
        setIncomingCall((curr) => (curr && curr.callId === call.callId ? null : curr));
      },
    });

    return () => {
      alive = false;
      unsub();
    };
  }, [apiConnected, journeyProfile, presentIncomingCall, showToast]);

  const visibleIdeas = ideas;
  const airingIdea = visibleIdeas[airingIdx % Math.max(1, visibleIdeas.length)] || ideas[0];

  const selectedIdea = useMemo(
    () => ideas.find((it) => it.id === selectedIdeaId) || airingIdea || ideas[0],
    [ideas, selectedIdeaId, airingIdea],
  );

  // Ordered Right Avatar Rail: 5 Legends + 3 Contemporary Titans
  const railRoster = useMemo<RailPersonItem[]>(() => {
    const legends: RailPersonItem[] = RAIL_LEGENDS.map((l) => ({
      key: l.key,
      name: l.name,
      short: l.short,
      org: l.org,
      subtitle: l.domain,
      initials: l.initials,
      avatarUrl: l.avatarUrl,
      isLegend: true,
      person: legendToPlatformPerson(l),
    }));
    const titans: RailPersonItem[] = RAIL_TITANS.map((t) => ({
      key: t.key,
      name: t.name,
      short: t.short,
      org: t.org,
      subtitle: t.org,
      initials: t.initials,
      avatarUrl: t.avatarUrl,
      isLegend: false,
      person: legendToPlatformPerson(t),
    }));
    return [...legends, ...titans];
  }, []);

  const primaryLegendForIdea = useMemo(
    () => legendToPlatformPerson(pickLegendsForIdea(selectedIdea)[0]),
    [selectedIdea],
  );

  // Filtered + Orderbook-Sorted Hunted Candidates (completed Twin-to-Twin Pre-Matches float to top by Mutual Fit!)
  const platformFilterCounts = useMemo(() => {
    const counts: Record<HuntPlatformId, number> = {
      all: huntedPeople.length,
      x: 0,
      linkedin: 0,
      reddit: 0,
      github: 0,
      corpus: 0,
    };
    for (const p of huntedPeople) {
      if (p.sourcePlatform === 'x' || Boolean(p.twitterUrl)) counts.x += 1;
      if (p.sourcePlatform === 'linkedin' || Boolean(p.linkedinUrl)) counts.linkedin += 1;
      if (p.sourcePlatform === 'reddit' || Boolean(p.redditUrl)) counts.reddit += 1;
      if (p.sourcePlatform === 'github' || Boolean(p.githubUrl)) counts.github += 1;
      if ((p.sourcePlatform || 'corpus') === 'corpus') counts.corpus += 1;
    }
    return counts;
  }, [huntedPeople]);

  const visibleHuntedPeople = useMemo(() => {
    const filtered = huntedPeople.filter((p) => {
      if (huntPlatformFilter === 'all') return true;
      if (huntPlatformFilter === 'x') return p.sourcePlatform === 'x' || Boolean(p.twitterUrl);
      if (huntPlatformFilter === 'linkedin')
        return p.sourcePlatform === 'linkedin' || Boolean(p.linkedinUrl);
      if (huntPlatformFilter === 'reddit')
        return p.sourcePlatform === 'reddit' || Boolean(p.redditUrl);
      if (huntPlatformFilter === 'github')
        return p.sourcePlatform === 'github' || Boolean(p.githubUrl);
      return (p.sourcePlatform || 'corpus') === 'corpus';
    });

    const rightSet = new Set(
      (latestCalibration?.verdicts || [])
        .filter((v) => v.verdict === 'right')
        .map((v) => v.candidateKey),
    );
    const wrongSet = new Set(
      (latestCalibration?.verdicts || [])
        .filter((v) => v.verdict === 'wrong')
        .map((v) => v.candidateKey),
    );

    const scored = filtered.map((p) => {
      const fpt = computeFitPathTiming(p, intentCard, latestCalibration);
      const chipEval = scorePersonAgainstAiChips(p, aiFilterChips);
      const calBias = rightSet.has(p.key) ? 2 : wrongSet.has(p.key) ? -2 : 0;
      const pc = prechatByKey[p.key];
      return {
        person: p,
        product: fpt.product,
        tieBreaker: fpt.tieBreaker ?? 0,
        chipDelta: chipEval.delta,
        calBias,
        fitScore: pc ? pc.mutualFitScore : p.matchPct,
      };
    });

    return scored
      .sort((a, b) => {
        if (b.calBias !== a.calBias) return b.calBias - a.calBias;
        if (b.chipDelta !== a.chipDelta) return b.chipDelta - a.chipDelta;
        if (b.product !== a.product) return b.product - a.product;
        if (b.tieBreaker !== a.tieBreaker) return b.tieBreaker - a.tieBreaker;
        return b.fitScore - a.fitScore;
      })
      .map((item) => item.person);
  }, [aiFilterChips, huntPlatformFilter, huntedPeople, intentCard, latestCalibration, prechatByKey]);

  const funnelMatchedCount = useMemo(() => {
    const pool = visibleHuntedPeople;
    if (pool.length === 0) return 0;
    const includeChips = aiFilterChips.filter((c) => c.kind === 'include');
    const excludeChips = aiFilterChips.filter((c) => c.kind === 'exclude');
    let strongCount = 0;
    let nonExcludedCount = 0;
    for (const p of pool) {
      const ev = scorePersonAgainstAiChips(p, aiFilterChips);
      if (!ev.hitExclude) {
        nonExcludedCount += 1;
        if (includeChips.length === 0 || ev.matchedIncludes > 0) {
          strongCount += 1;
        }
      }
    }
    const base = strongCount > 0 ? strongCount : nonExcludedCount;
    const specificityFactor = Math.max(
      0.3,
      1 - Math.max(0, includeChips.length - 1) * 0.14 - excludeChips.length * 0.08,
    );
    const refined = Math.round(base * specificityFactor);
    return Math.max(Math.min(3, pool.length), Math.min(pool.length, refined));
  }, [aiFilterChips, visibleHuntedPeople]);

  const aiSuggestedChips = useMemo(
    () => deriveAiSuggestedChips(aiFilterChips, activeQueryLabel || intentCard.want),
    [activeQueryLabel, aiFilterChips, intentCard.want],
  );

  // 2 spacious, ultra-clean slow-gliding porcelain intent lanes (leaves generous room for 100x Finder + Live People Preview!)
  const tracks = useMemo(() => {
    const laneCount = 2;
    const total = visibleIdeas.length;
    if (total === 0) return Array.from({ length: laneCount }, () => [] as IdeaItem[]);
    const buckets: IdeaItem[][] = Array.from({ length: laneCount }, () => []);
    visibleIdeas.forEach((idea, idx) => {
      buckets[idx % laneCount].push(idea);
    });
    return buckets;
  }, [visibleIdeas]);

  const activePlatformList = useMemo<ConcreteHuntPlatform[]>(() => {
    const chosen = (Object.keys(enabledPlatforms) as ConcreteHuntPlatform[]).filter(
      (k) => enabledPlatforms[k],
    );
    return chosen.length > 0 ? chosen : ['corpus', 'x', 'linkedin', 'github', 'reddit'];
  }, [enabledPlatforms]);

  const effectiveStage2Matrix = useMemo(
    () =>
      swarmReport?.platformMatrix?.length
        ? swarmReport.platformMatrix
        : buildPlatformMatrix(selectedIdea.query || selectedIdea.title, swarmMode),
    [selectedIdea.query, selectedIdea.title, swarmMode, swarmReport?.platformMatrix],
  );

  useEffect(() => {
    apiConnectedRef.current = apiConnected;
  }, [apiConnected]);

  const refreshSavedSessions = useCallback((intentId?: string) => {
    setSavedSessions(loadAllPreChatSessions());
    if (intentId) {
      setPrechatByKey(getPreChatOrderbookForIntent(intentId));
    }
  }, []);

  // Close floating topbar / open-web / voice-room popovers & modals on outside click or Escape
  useEffect(() => {
    if (
      !profileMenuOpen &&
      !openWebMenuOpen &&
      !voiceMoreMenuOpen &&
      !calibrationOpen &&
      !optInSpotlightModal &&
      !inlineChipInputOpen
    ) {
      return;
    }
    const onPointerDown = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (profileMenuOpen && profileMenuRef.current && target && !profileMenuRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
      if (openWebMenuOpen && openWebMenuRef.current && target && !openWebMenuRef.current.contains(target)) {
        setOpenWebMenuOpen(false);
      }
      if (voiceMoreMenuOpen && voiceMoreMenuRef.current && target && !voiceMoreMenuRef.current.contains(target)) {
        setVoiceMoreMenuOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setProfileMenuOpen(false);
        setOpenWebMenuOpen(false);
        setVoiceMoreMenuOpen(false);
        setCalibrationOpen(false);
        setOptInSpotlightModal(null);
        setInlineChipInputOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    calibrationOpen,
    inlineChipInputOpen,
    openWebMenuOpen,
    optInSpotlightModal,
    profileMenuOpen,
    voiceMoreMenuOpen,
  ]);

  // Auto-run 100x Open-Web Swarm on mount so Landing IMMEDIATELY displays 35-40+ real people + live 4-platform counts!
  // Honors initial mandate saved from Onboarding Step 2 (`loka.web.initial_idea.v1`).
  useEffect(() => {
    if (!journeyProfile || homeHuntBootedRef.current) return;
    homeHuntBootedRef.current = true;
    let bootIdea = INITIAL_IDEAS[0];
    try {
      const savedGoalId = window.localStorage.getItem(INITIAL_IDEA_STORAGE_KEY);
      const matched = savedGoalId ? INITIAL_IDEAS.find((i) => i.id === savedGoalId) : null;
      if (matched) {
        bootIdea = matched;
        setSelectedIdeaId(matched.id);
      }
    } catch {
      // ignore
    }
    const reqId = ++huntSessionIdRef.current;
    const cfg = readByokConfig();
    setHuntLoading(true);
    setHuntXrayUrls(buildXrayUrls(bootIdea.query || bootIdea.title));
    setSavedSessions(loadAllPreChatSessions());
    setPrechatByKey(getPreChatOrderbookForIntent(bootIdea.id));

    void huntPeopleInfinite({
      query: bootIdea.query || bootIdea.title,
      platforms: ['corpus', 'x', 'linkedin', 'github', 'reddit'],
      limit: 40,
      page: 1,
      swarmMode: '100x',
      pairKeys: bootIdea.pairKeys,
      searchApiKeys: {
        tavily: cfg.tavilyApiKey,
        serper: cfg.serperApiKey,
        brave: cfg.braveApiKey,
      },
    })
      .then((res) => {
        if (huntSessionIdRef.current !== reqId) return;
        if (res.totalCorpus && res.totalCorpus > 0) {
          setCorpusCount(res.totalCorpus);
        }
        if (res.results.length > 0) {
          const hydrated = res.results.map((p) => ({
            ...p,
            avatarUrl: p.avatarUrl
              ? resolveStandalonePortraitUrl(p.avatarUrl, apiConnectedRef.current)
              : FOUNDER_BY_KEY[p.key]?.avatarUrl || '',
          }));
          setHuntedPeople(hydrated);
          setMatchedBuilders(hydrated.slice(0, 3));
          setHuntFromBackend(res.fromBackend);
          setHuntHasMore(res.hasMore);
          setHuntSourceStatus(res.sourceStatus);
          setHuntXrayUrls(res.xrayUrls);
          setSwarmReport(res.swarmReport);
        }
      })
      .finally(() => {
        if (huntSessionIdRef.current === reqId) setHuntLoading(false);
      });
  }, [journeyProfile]);

  // Auto-advance On Air broadcast headline
  useEffect(() => {
    if (!journeyProfile || screenState !== 'broadcast' || paused || dragState.active) return;
    const timer = window.setInterval(() => {
      setAiringIdx((prev) => (prev + 1) % Math.max(1, visibleIdeas.length));
    }, 6400);
    return () => window.clearInterval(timer);
  }, [journeyProfile, screenState, paused, dragState.active, visibleIdeas.length]);

  // Broadcast natural voiceover when Sound On
  useEffect(() => {
    if (journeyProfile && screenState === 'broadcast' && soundOn && !paused && airingIdea) {
      voiceEngine.speakBroadcastLine(airingIdea.broadcastLine);
    } else if (screenState === 'broadcast' && !soundOn) {
      voiceEngine.stopBroadcastSpeech();
    }
  }, [journeyProfile, airingIdea?.id, screenState, soundOn, paused]);

  // Call duration timer
  useEffect(() => {
    if (screenState !== 'call') {
      setCallElapsedSec(0);
      return;
    }
    const t = window.setInterval(() => setCallElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [screenState]);

  useEffect(() => {
    if (transcriptOpen && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [callMessages, transcriptOpen]);

  // ---------------- Twin Training Helpers ----------------
  const recordTrainingConclusion = useCallback(
    async (opts: {
      topic: string;
      ideaId?: string;
      roomId?: string;
      source: 'user' | 'twin' | 'agent';
      speakerName: string;
      conclusion: string;
    }): Promise<TwinTrainingEntry | null> => {
      const clean = opts.conclusion.trim();
      if (!clean) return null;
      const res = await saveTwinTraining({
        account_id: journeyProfile?.accountId,
        twin_name: twinName,
        topic: opts.topic,
        idea_id: opts.ideaId,
        room_id: opts.roomId,
        source: opts.source,
        speaker_name: opts.speakerName,
        conclusion: clean,
      });
      setTrainingEntries((prev) => {
        const sig = `${res.entry.source}:${res.entry.conclusion.trim().toLowerCase()}`;
        if (prev.some((e) => `${e.source}:${e.conclusion.trim().toLowerCase()}` === sig)) {
          return prev;
        }
        const next = [res.entry, ...prev];
        writeLocalTraining(next);
        return next;
      });
      return res.entry;
    },
    [journeyProfile?.accountId, twinName],
  );

  const handleAddTrainingConclusion = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      await recordTrainingConclusion({
        topic: activeQueryLabel || intentCardRef.current.want || 'Personal Preference',
        ideaId: selectedIdea?.id,
        source: 'user',
        speakerName: 'You',
        conclusion: clean,
      });
    },
    [activeQueryLabel, recordTrainingConclusion, selectedIdea?.id],
  );

  const handleDeleteTrainingConclusion = useCallback(async (id: string) => {
    await deleteTwinTraining(id);
    setTrainingEntries((prev) => {
      const next = prev.filter((e) => e.id !== id);
      writeLocalTraining(next);
      return next;
    });
  }, []);

  // ---------------- Actions ----------------
  const handleRenameTwin = (nextName: string) => {
    setTwinName(nextName);
    if (journeyProfile) {
      const updated: LokaJourneyProfile = { ...journeyProfile, name: nextName };
      setJourneyProfile(updated);
      writeJourneyProfile(updated);
      if (journeyProfile.identityMode === 'privy') {
        void (async () => {
          const token = await privy.getPrivyToken();
          if (token && hasAccountBackendConfigured()) {
            try {
              await saveAccountCompanion(token, nextName);
            } catch {
              // ignore if :8780 unavailable
            }
          }
          await syncPrivyIdentityToPlatform({
            privy_user_id: journeyProfile.privyUserId || journeyProfile.accountId,
            email: journeyProfile.email,
            wallet_address: journeyProfile.walletAddress || privy.privyWalletAddress || undefined,
            username: journeyProfile.username,
            twin_name: nextName,
            nostr_npub: journeyProfile.nostrNpub || nostrClient.getIdentity().npub,
            access_token: token || undefined,
          });
        })();
      } else {
        void updateAuthTwin(nextName, {
          sessionToken: journeyProfile.sessionToken,
          accountId: journeyProfile.accountId,
          email: journeyProfile.email,
        });
      }
    }
  };

  const handleSignOutSetup = () => {
    stopAllActiveAudio();
    webrtcClient.close();
    realtimeVoiceClient.disconnect();
    if (privy.privyAuthenticated) {
      void privy.logoutPrivy();
    }
    clearJourneyProfile();
    setJourneyProfile(null);
    setScreenState('broadcast');
    setViewMode('home');
    setHasSearched(false);
    setActiveQueryLabel('');
    setExpandedPersonKey(null);
    setProfileMenuOpen(false);
    setOpenWebMenuOpen(false);
    setHangupSummary(null);
  };

  const handleUpdatePermissions = useCallback(
    (nextScopes: Record<string, boolean>, nextActions: Record<string, boolean>) => {
      setScopes(nextScopes);
      setActionGrants(nextActions);
    },
    [],
  );

  const loadMatchesForIdea = useCallback(async (idea: IdeaItem, offset: number) => {
    const res = await searchPeople(idea.query, idea.pairKeys, offset, 3);
    if (res.ok && typeof res.total === 'number' && res.total > 0) {
      setCorpusCount(res.total);
    }
    if (res.ok && res.results.length >= 2) {
      const hydrated = res.results.slice(0, 3).map((p) => {
        if (!p.avatarUrl && FOUNDER_BY_KEY[p.key]) {
          return { ...p, avatarUrl: FOUNDER_BY_KEY[p.key].avatarUrl };
        }
        return p;
      });
      setMatchedBuilders(hydrated);
    } else {
      setMatchedBuilders(buildFallbackMatches(idea, offset));
    }
  }, []);

  const clearLoungeRevealTimers = useCallback(() => {
    for (const tid of loungeRevealTimersRef.current) {
      window.clearTimeout(tid);
    }
    loungeRevealTimersRef.current = [];
  }, []);

  const clearHuntScanTimers = useCallback(() => {
    for (const tid of huntScanTimersRef.current) {
      window.clearTimeout(tid);
    }
    huntScanTimersRef.current = [];
  }, []);

  const triggerLoungeRoundReveal = useCallback(
    (totalRounds = 4) => {
      clearLoungeRevealTimers();
      const rounds = Math.max(1, Math.min(4, totalRounds));
      setLoungeChatCollapsed(false);
      setLoungeVisibleRounds(1);
      for (let r = 2; r <= rounds; r++) {
        const delayMs = (r - 1) * 430;
        const tid = window.setTimeout(() => {
          setLoungeVisibleRounds(r);
        }, delayMs);
        loungeRevealTimersRef.current.push(tid);
      }
    },
    [clearLoungeRevealTimers],
  );

  useEffect(() => {
    return () => {
      clearLoungeRevealTimers();
      clearHuntScanTimers();
    };
  }, [clearLoungeRevealTimers, clearHuntScanTimers]);

  useEffect(() => {
    if (!loungeChatCollapsed && loungeChatScrollRef.current) {
      loungeChatScrollRef.current.scrollTo({
        top: loungeChatScrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [loungeVisibleRounds, activeLoungeKey, loungeChatCollapsed]);

  useEffect(() => {
    if (prevHuntScanActiveRef.current && !huntScanActive) {
      triggerLoungeRoundReveal(4);
    }
    prevHuntScanActiveRef.current = huntScanActive;
  }, [huntScanActive, triggerLoungeRoundReveal]);

  const executeInitialHunt = useCallback(
    async (
      idea: IdeaItem,
      expandDossier = false,
      overrideSwarmMode?: SwarmMode,
      seedPeople?: PlatformPerson[],
      seedSwarmReport?: SwarmReport | null,
      autoLaunchLounge = false,
      overrideIntentCard?: IntentCard,
      isFollowUpSearch = false,
    ) => {
      const reqId = ++huntSessionIdRef.current;
      const cfg = readByokConfig();
      const effectiveMode = overrideSwarmMode || swarmMode;
      const effectiveLimit = effectiveMode === '100x' ? 40 : effectiveMode === '10x' ? 24 : 12;
      const activeCard = overrideIntentCard || intentCardRef.current;
      const activeCal = latestCalibrationRef.current;
      const intentCardContext = {
        want: activeCard.want,
        avoid: activeCard.avoid,
        approach: activeCard.leversToMove[0] || activeCard.successLooksLike,
      };

      clearLoungeRevealTimers();
      clearHuntScanTimers();
      const shouldRunScanAnimation = !isFollowUpSearch && !(seedPeople && seedPeople.length > 0);
      const scanStartedAt = Date.now();
      setHuntLoading(shouldRunScanAnimation);
      setFollowUpScanning(isFollowUpSearch);
      if (shouldRunScanAnimation) {
        setHuntScanActive(true);
        setHuntScanStep(0);
        const stepDelays = [240, 480, 720, 980];
        stepDelays.forEach((delay, idx) => {
          const tid = window.setTimeout(() => {
            if (huntSessionIdRef.current !== reqId) return;
            setHuntScanStep(idx + 1);
          }, delay);
          huntScanTimersRef.current.push(tid);
        });
      } else {
        setHuntScanActive(false);
        setHuntScanStep(5);
      }
      setHuntExpanding(false);
      setHuntPlatformFilter('all');
      setHuntPage(1);
      setExpandedTranscriptKey(null);
      setPrechatNeedsKeyBanner(false);
      setDossierExpanded(expandDossier);
      const existingOrderbook = getPreChatOrderbookForIntent(idea.id);
      setPrechatByKey(existingOrderbook);
      setHuntXrayUrls(buildXrayUrls(idea.query || idea.title));

      if (seedPeople && seedPeople.length > 0) {
        setHuntedPeople(seedPeople);
        setMatchedBuilders(seedPeople.slice(0, 3));
        if (seedSwarmReport) setSwarmReport(seedSwarmReport);
      }

      setAmplifyingIntent(true);
      let resolvedThesis = dossierByIdeaId[idea.id]?.deal_thesis;
      const amplifyPromise = amplifyIntent(idea.lookingFor || idea.title, twinName)
        .then((dossier) => {
          if (huntSessionIdRef.current !== reqId) return;
          resolvedThesis = dossier.deal_thesis;
          setDossierByIdeaId((prev) => ({ ...prev, [idea.id]: dossier }));
          setHuntXrayUrls(dossier.xray_urls);
          setAmplifyingIntent(false);
        })
        .catch(() => {
          if (huntSessionIdRef.current === reqId) setAmplifyingIntent(false);
        });

      const huntRes = await huntPeopleInfinite({
        query: idea.query || idea.title,
        platforms: activePlatformList,
        limit: effectiveLimit,
        page: 1,
        swarmMode: effectiveMode,
        pairKeys: idea.pairKeys,
        searchApiKeys: {
          tavily: cfg.tavilyApiKey,
          serper: cfg.serperApiKey,
          brave: cfg.braveApiKey,
        },
      });

      if (huntSessionIdRef.current !== reqId) return;

      if (huntRes.totalCorpus && huntRes.totalCorpus > 0) {
        setCorpusCount(huntRes.totalCorpus);
      }

      const fallback = buildFallbackMatches(idea, 0).map((p) => ({
        ...p,
        sourcePlatform: 'corpus' as const,
        evidenceSnippet: p.reasons[0] || p.bio,
      }));
      const rawList = huntRes.results.length > 0 ? huntRes.results : fallback;
      const hydratedList = rawList.map((p) => {
        if (!p.avatarUrl && FOUNDER_BY_KEY[p.key]?.avatarUrl) {
          return { ...p, avatarUrl: FOUNDER_BY_KEY[p.key].avatarUrl };
        }
        return {
          ...p,
          avatarUrl: p.avatarUrl ? resolveStandalonePortraitUrl(p.avatarUrl, apiConnected) : '',
        };
      });
      // Immediately rank candidates against active Intent Card + Calibration
      const list = [...hydratedList]
        .map((p) => ({
          p,
          fpt: computeFitPathTiming(p, activeCard, activeCal),
        }))
        .sort(
          (a, b) =>
            b.fpt.product - a.fpt.product ||
            (b.fpt.tieBreaker ?? 0) - (a.fpt.tieBreaker ?? 0) ||
            b.p.matchPct - a.p.matchPct,
        )
        .map((item) => item.p);

      setHuntedPeople(list);
      setMatchedBuilders(list.slice(0, 3));
      setHuntFromBackend(huntRes.fromBackend);
      setHuntHasMore(huntRes.hasMore);
      setHuntSourceStatus(huntRes.sourceStatus);
      setHuntXrayUrls(huntRes.xrayUrls);
      setSwarmReport(huntRes.swarmReport);
      setHuntLoading(false);
      setFollowUpScanning(false);

      // Spotlight Top 3 in the Virtual Twin Lounge
      const top3 = list.slice(0, 3);
      setLoungeCandidateKeys(top3.map((p) => p.key));
      if (top3.length > 0) {
        setActiveLoungeKey(top3[0].key);
        setLoungeChatCollapsed(false);
      }

      if (autoLaunchLounge && top3.length > 0) {
        const latestBook = getPreChatOrderbookForIntent(idea.id);
        const firstExisting = latestBook[top3[0].key];
        if (firstExisting && !shouldRunScanAnimation) {
          setLoungeVisibleRounds(firstExisting.turns.length || 4);
        }
        const unscreenedTop3 = top3.filter((p) => !latestBook[p.key]);
        if (unscreenedTop3.length > 0) {
          const roomUrl = `${window.location.origin}${window.location.pathname}?idea=${encodeURIComponent(idea.id)}`;
          setPrechatRunningKeys((prev) => {
            const next = { ...prev };
            for (const c of unscreenedTop3) next[c.key] = true;
            return next;
          });
          let firstRevealed = Boolean(firstExisting);
          void runTwinBatchSwarm({
            intentId: idea.id,
            intent: activeCard.want || idea.title,
            dealGoal: activeCard.want || idea.lookingFor || idea.hook,
            myTwin: {
              name: twinName,
              ownerName: journeyProfile?.username || journeyProfile?.email?.split('@')[0] || 'Founder',
              thesis: resolvedThesis,
            },
            candidates: unscreenedTop3,
            roomUrl,
            intentCardContext,
            onProgress: (candidateKey, result) => {
              if (huntSessionIdRef.current !== reqId) return;
              setPrechatRunningKeys((prev) => {
                const next = { ...prev };
                delete next[candidateKey];
                return next;
              });
              if (result.ok) {
                setPrechatByKey((prev) => ({ ...prev, [candidateKey]: result }));
                refreshSavedSessions(idea.id);
                // Avoid double reveal flicker while initial scan card is still on screen
                if (!shouldRunScanAnimation && !firstRevealed) {
                  firstRevealed = true;
                  if (candidateKey !== top3[0].key) {
                    setActiveLoungeKey(candidateKey);
                  }
                  triggerLoungeRoundReveal(result.turns.length || 4);
                }
              }
            },
          }).finally(() => {
            if (huntSessionIdRef.current !== reqId) return;
            setPrechatRunningKeys((prev) => {
              const next = { ...prev };
              for (const c of unscreenedTop3) delete next[c.key];
              return next;
            });
          });
        }
      }

      if (shouldRunScanAnimation) {
        const elapsed = Date.now() - scanStartedAt;
        const minScanMs = 1350;
        const remainingMs = Math.max(0, minScanMs - elapsed);
        const completeTid = window.setTimeout(() => {
          if (huntSessionIdRef.current !== reqId) return;
          setHuntScanStep(5);
          const hideTid = window.setTimeout(() => {
            if (huntSessionIdRef.current !== reqId) return;
            setHuntScanActive(false);
          }, 140);
          huntScanTimersRef.current.push(hideTid);
        }, remainingMs);
        huntScanTimersRef.current.push(completeTid);
      }

      void amplifyPromise;
    },
    [
      activePlatformList,
      apiConnected,
      clearHuntScanTimers,
      clearLoungeRevealTimers,
      dossierByIdeaId,
      journeyProfile?.email,
      journeyProfile?.username,
      refreshSavedSessions,
      swarmMode,
      triggerLoungeRoundReveal,
      twinName,
    ],
  );

  const openFocus = useCallback(
    (
      idea: IdeaItem,
      expandDossier = false,
      overrideSwarmMode?: SwarmMode,
      seedPeople?: PlatformPerson[],
      seedSwarmReport?: SwarmReport | null,
    ) => {
      setSelectedIdeaId(idea.id);
      setScreenState('focus');
      void executeInitialHunt(idea, expandDossier, overrideSwarmMode, seedPeople, seedSwarmReport);
    },
    [executeInitialHunt],
  );

  const handleSwitchSwarmMode = useCallback(
    (nextMode: SwarmMode) => {
      setSwarmMode(nextMode);
      if (selectedIdea) {
        void executeInitialHunt(selectedIdea, dossierExpanded, nextMode);
        showToast(
          nextMode === '100x'
            ? '⚡ 100x Swarm active — fanning out multi-angle queries across X, LinkedIn, Reddit, GitHub & Graph'
            : nextMode === '10x'
              ? '10x Swarm active — expanding multi-platform search'
              : 'Standard mode active (12 ranked matches)',
        );
      }
    },
    [dossierExpanded, executeInitialHunt, selectedIdea, showToast],
  );

  const handleToggleLandingPlatform = useCallback((plat: ConcreteHuntPlatform) => {
    setEnabledPlatforms((prev) => {
      const next = { ...prev, [plat]: !prev[plat] };
      const anyOn = (Object.values(next) as boolean[]).some(Boolean);
      return anyOn ? next : prev;
    });
  }, []);

  const launchConsumerSearch = useCallback(
    (
      rawQuery: string,
      matchedIdea?: IdeaItem | null,
      displayLabel?: string,
      overrideCard?: IntentCard,
      isFollowUp = false,
    ) => {
      const clean = rawQuery.trim();
      let targetIdea = matchedIdea || null;
      if (!targetIdea) {
        if (!clean) {
          targetIdea = selectedIdea || ideas[0];
        } else {
          const newIdea: IdeaItem = {
            id: `live-hunt-${Date.now().toString(36)}`,
            channel: 'frontier',
            intentBadge: 'LIVE HUNT',
            timestampLabel: 'Live · Just now',
            dealTarget: '100x Amplified',
            title: clean.length > 88 ? `${clean.slice(0, 85)}…` : clean,
            lookingFor: clean,
            hook: clean,
            source: '100x Open-Web Superconnector',
            requiredScopes: [],
            impossibleBefore:
              'Finding and qualifying high-signal counterparties across fragmented platforms manually took weeks.',
            aiUnlock:
              '100x Open-Web Swarm expands your criteria across X, LinkedIn, Reddit, GitHub & 2,174 Verified Founders while your Twin pre-qualifies top matches.',
            firstStep: `Launch Twin-to-Twin pre-qualification with the top 4 matched people for "${clean.slice(0, 60)}".`,
            broadcastLine: `Live custom hunt: ${clean}`,
            query: clean,
            pairKeys: [FEATURED_FOUNDERS[0].key, FEATURED_FOUNDERS[1].key],
            relLeft: 'Multi-Platform Hunt',
            relRight: 'Twin Pre-Match',
            isUserCreated: true,
          };
          setIdeas((prev) => [newIdea, ...prev]);
          targetIdea = newIdea;
        }
      }

      if (!targetIdea) return;
      const bubbleText = (displayLabel || clean || targetIdea.title).trim();
      setSelectedIdeaId(targetIdea.id);
      setHighlightedIdeaId(targetIdea.id);
      setActiveQueryLabel(bubbleText);
      setHasSearched(true);
      setScreenState('broadcast');
      setViewMode('results');
      setSpotlightTab('lounge');
      setVisibleResultLimit(6);
      setExpandedPersonKey(null);
      setQuickReachOpenKey(null);
      setOpenWebMenuOpen(false);
      setProfileMenuOpen(false);
      setIntentAmplifierInput('');
      setSwarmMode('100x');
      window.requestAnimationFrame(() => {
        resultsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      });
      void executeInitialHunt(
        targetIdea,
        false,
        '100x',
        undefined,
        undefined,
        true,
        overrideCard,
        isFollowUp,
      );
    },
    [executeInitialHunt, ideas, selectedIdea],
  );

  // Zero-Intercept Direct Search: silently shapes Intent Card + derives AI Live Filter Chips + immediately enters Results!
  const prepareIntentAndSearch = useCallback(
    (
      rawQuery: string,
      matchedIdea?: IdeaItem | null,
      displayLabel?: string,
      isFollowUp = false,
    ) => {
      const clean = (rawQuery || displayLabel || intentCardRef.current.want || selectedIdea?.title || '').trim();
      const effectiveLabel = (displayLabel || clean || intentCardRef.current.want).trim();
      const shaped = shapeIntentCardForRequest(clean || effectiveLabel, matchedIdea);
      intentCardRef.current = shaped;
      setIntentCard(shaped);
      const nextChips = deriveInitialAiChips(clean || effectiveLabel, shaped);
      aiFilterChipsRef.current = nextChips;
      setAiFilterChips(nextChips);
      setInlineChipInputOpen(false);
      setInlineChipDraft('');
      setCalibrationOpen(false);

      launchConsumerSearch(clean || effectiveLabel, matchedIdea, effectiveLabel, shaped, isFollowUp);
    },
    [launchConsumerSearch, selectedIdea?.title],
  );

  const handleQuickPresetHunt = useCallback(
    (preset: { label: string; ideaId?: string; query: string }) => {
      const found = preset.ideaId ? ideas.find((i) => i.id === preset.ideaId) : null;
      prepareIntentAndSearch(preset.query, found, preset.label, false);
    },
    [ideas, prepareIntentAndSearch],
  );

  const handleHomeIntentSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const raw = intentAmplifierInput.trim();
      if (!raw) {
        prepareIntentAndSearch(
          intentCard.want || selectedIdea.title,
          selectedIdea,
          intentCard.want || selectedIdea.title,
          false,
        );
        return;
      }
      prepareIntentAndSearch(raw, null, raw, false);
    },
    [intentAmplifierInput, intentCard.want, prepareIntentAndSearch, selectedIdea],
  );

  // Instant in-place re-rank & Twin pre-chat refresh (no full-screen scan overlay!)
  const rerankAndRefreshLounge = useCallback(
    async (
      nextCard: IntentCard,
      nextCalibration: CalibrationTrialResult | null,
      toastMsg?: string,
      overrideChips?: AiFilterChip[],
    ) => {
      if (!selectedIdea) return;
      intentCardRef.current = nextCard;
      latestCalibrationRef.current = nextCalibration;
      const activeChips = overrideChips || aiFilterChipsRef.current;
      const sid = huntSessionIdRef.current;
      setRerankingIntent(true);

      const rightSet = new Set(
        (nextCalibration?.verdicts || [])
          .filter((v) => v.verdict === 'right')
          .map((v) => v.candidateKey),
      );
      const wrongSet = new Set(
        (nextCalibration?.verdicts || [])
          .filter((v) => v.verdict === 'wrong')
          .map((v) => v.candidateKey),
      );

      const scoredPool = huntedPeople.map((p) => {
        const fpt = computeFitPathTiming(p, nextCard, nextCalibration);
        const chipEval = scorePersonAgainstAiChips(p, activeChips);
        const calBias = rightSet.has(p.key) ? 2 : wrongSet.has(p.key) ? -2 : 0;
        return {
          person: p,
          product: fpt.product,
          tieBreaker: fpt.tieBreaker ?? 0,
          chipDelta: chipEval.delta,
          calBias,
        };
      });

      const reordered = scoredPool
        .sort(
          (a, b) =>
            b.calBias - a.calBias ||
            b.chipDelta - a.chipDelta ||
            b.product - a.product ||
            b.tieBreaker - a.tieBreaker ||
            b.person.matchPct - a.person.matchPct,
        )
        .map((x) => x.person);

      setHuntedPeople(reordered);
      setMatchedBuilders(reordered.slice(0, 3));

      const unpassed = reordered.filter(
        (p) => !passedCandidateKeys[p.key] && prechatByKey[p.key]?.decisionStatus !== 'passed',
      );
      const nextTop3 = (unpassed.length > 0 ? unpassed : reordered).slice(0, 3);
      setLoungeCandidateKeys(nextTop3.map((p) => p.key));
      if (nextTop3.length > 0) {
        setActiveLoungeKey(nextTop3[0].key);
        setLoungeChatCollapsed(false);
      }

      if (toastMsg) {
        showToast(toastMsg);
      }

      if (nextTop3.length === 0) {
        setRerankingIntent(false);
        return;
      }

      const roomUrl = `${window.location.origin}${window.location.pathname}?idea=${encodeURIComponent(selectedIdea.id)}`;
      const intentCardContext = {
        want: nextCard.want,
        avoid: nextCard.avoid,
        approach: nextCard.leversToMove[0] || nextCard.successLooksLike,
      };
      setPrechatRunningKeys((prev) => {
        const next = { ...prev };
        for (const c of nextTop3) next[c.key] = true;
        return next;
      });
      try {
        await runTwinBatchSwarm({
          intentId: selectedIdea.id,
          intent: nextCard.want || selectedIdea.title,
          dealGoal: nextCard.want || selectedIdea.lookingFor || selectedIdea.hook,
          myTwin: {
            name: twinName,
            ownerName: journeyProfile?.username || journeyProfile?.email?.split('@')[0] || 'Founder',
            thesis: dossierByIdeaId[selectedIdea.id]?.deal_thesis,
          },
          candidates: nextTop3,
          roomUrl,
          intentCardContext,
          onProgress: (candidateKey, result) => {
            if (huntSessionIdRef.current !== sid) return;
            setPrechatRunningKeys((prev) => {
              const next = { ...prev };
              delete next[candidateKey];
              return next;
            });
            if (result.ok) {
              setPrechatByKey((prev) => ({ ...prev, [candidateKey]: result }));
              refreshSavedSessions(selectedIdea.id);
              if (candidateKey === nextTop3[0].key) {
                triggerLoungeRoundReveal(result.turns.length || 4);
              }
            }
          },
        });
      } finally {
        if (huntSessionIdRef.current === sid) {
          setRerankingIntent(false);
          setPrechatRunningKeys((prev) => {
            const next = { ...prev };
            for (const c of nextTop3) delete next[c.key];
            return next;
          });
        }
      }
    },
    [
      dossierByIdeaId,
      huntedPeople,
      journeyProfile?.email,
      journeyProfile?.username,
      passedCandidateKeys,
      prechatByKey,
      refreshSavedSessions,
      selectedIdea,
      showToast,
      triggerLoungeRoundReveal,
      twinName,
    ],
  );

  const handleAmplifyAndHuntSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const raw = intentAmplifierInput.trim();
      if (!raw) {
        if (hasSearched && selectedIdea) {
          prepareIntentAndSearch(
            activeQueryLabel || selectedIdea.title,
            selectedIdea,
            activeQueryLabel || selectedIdea.title,
            true,
          );
        }
        return;
      }

      // In Results view, short/refinement follow-ups seamlessly become live AI Filter Chips & re-rank in place!
      if (viewMode === 'results' && hasSearched && huntedPeople.length > 0 && isRefinementFollowUp(raw)) {
        const parsedChip = parseUserFilterInput(raw);
        if (parsedChip) {
          const exists = aiFilterChipsRef.current.some(
            (c) => c.label.toLowerCase() === parsedChip.label.toLowerCase(),
          );
          const nextChips = exists
            ? aiFilterChipsRef.current
            : [...aiFilterChipsRef.current, parsedChip];
          aiFilterChipsRef.current = nextChips;
          setAiFilterChips(nextChips);
          setIntentAmplifierInput('');
          const nextCard = applyAiChipsToIntentCard(intentCardRef.current, nextChips);
          setIntentCard(nextCard);
          void rerankAndRefreshLounge(
            nextCard,
            latestCalibrationRef.current,
            `Added filter "${parsedChip.label}" — re-ranking matches`,
            nextChips,
          );
          return;
        }
      }

      prepareIntentAndSearch(raw, null, raw, hasSearched);
    },
    [
      activeQueryLabel,
      hasSearched,
      huntedPeople.length,
      intentAmplifierInput,
      prepareIntentAndSearch,
      rerankAndRefreshLounge,
      selectedIdea,
      viewMode,
    ],
  );

  const handleExpandHuntMore = useCallback(
    async (specificPlatform?: ConcreteHuntPlatform) => {
      if (huntExpanding || !selectedIdea) return;
      const reqId = huntSessionIdRef.current;
      const cfg = readByokConfig();
      const nextPage = huntPage + 1;
      const targetPlatforms: ConcreteHuntPlatform[] = specificPlatform
        ? [specificPlatform]
        : huntPlatformFilter === 'all'
          ? ['corpus', 'x', 'linkedin', 'github', 'reddit']
          : [huntPlatformFilter];

      setHuntExpanding(true);
      try {
        const res = await huntPeopleInfinite({
          query: selectedIdea.query || selectedIdea.title,
          platforms: targetPlatforms,
          limit: 15,
          page: nextPage,
          swarmMode,
          excludeKeys: huntedPeople.map((p) => p.key),
          searchApiKeys: {
            tavily: cfg.tavilyApiKey,
            serper: cfg.serperApiKey,
            brave: cfg.braveApiKey,
          },
        });
        if (huntSessionIdRef.current !== reqId) return;
        const normUrl = (u?: string) => (u || '').trim().toLowerCase().replace(/\/+$/, '');
        const normNameOrg = (p: PlatformPerson) =>
          `${p.name.trim().toLowerCase()}::${(p.org || '').trim().toLowerCase()}`;
        const existingKeys = new Set(huntedPeople.map((p) => p.key.toLowerCase()));
        const existingTwitter = new Set(huntedPeople.map((p) => normUrl(p.twitterUrl)).filter(Boolean));
        const existingLinkedin = new Set(huntedPeople.map((p) => normUrl(p.linkedinUrl)).filter(Boolean));
        const existingNameOrg = new Set(huntedPeople.map(normNameOrg));

        const freshUnique: PlatformPerson[] = [];
        for (const rawP of res.results) {
          const p =
            !rawP.avatarUrl && FOUNDER_BY_KEY[rawP.key]?.avatarUrl
              ? { ...rawP, avatarUrl: FOUNDER_BY_KEY[rawP.key].avatarUrl }
              : rawP;
          const k = p.key.toLowerCase();
          const tw = normUrl(p.twitterUrl);
          const li = normUrl(p.linkedinUrl);
          const no = normNameOrg(p);
          if (
            existingKeys.has(k) ||
            (tw && existingTwitter.has(tw)) ||
            (li && existingLinkedin.has(li)) ||
            existingNameOrg.has(no)
          ) {
            continue;
          }
          existingKeys.add(k);
          if (tw) existingTwitter.add(tw);
          if (li) existingLinkedin.add(li);
          existingNameOrg.add(no);
          freshUnique.push(p);
        }

        if (freshUnique.length > 0) {
          setHuntedPeople((prev) => [...prev, ...freshUnique]);
          setHuntPage(nextPage);
          if (!specificPlatform) {
            setHuntHasMore(res.hasMore);
          }
          setHuntSourceStatus((prev) => ({ ...prev, ...res.sourceStatus }));
          setSwarmReport((prev) =>
            prev
              ? {
                  ...prev,
                  queriesExecuted: prev.queriesExecuted + res.swarmReport.queriesExecuted,
                  candidatesScanned: prev.candidatesScanned + res.swarmReport.candidatesScanned,
                  candidatesReturned: prev.candidatesReturned + freshUnique.length,
                  reachableChannels: {
                    x: prev.reachableChannels.x + freshUnique.filter((p) => Boolean(p.twitterUrl)).length,
                    linkedin:
                      prev.reachableChannels.linkedin +
                      freshUnique.filter((p) => Boolean(p.linkedinUrl)).length,
                    github:
                      prev.reachableChannels.github +
                      freshUnique.filter((p) => Boolean(p.githubUrl)).length,
                    reddit:
                      prev.reachableChannels.reddit +
                      freshUnique.filter((p) => Boolean(p.redditUrl)).length,
                    email_domain:
                      prev.reachableChannels.email_domain +
                      freshUnique.filter((p) => Boolean(p.domain)).length,
                  },
                }
              : res.swarmReport,
          );
          showToast(`Expanded hunt · +${freshUnique.length} fresh candidates loaded`);
        } else {
          if (!specificPlatform) {
            setHuntHasMore(false);
          }
          showToast('Reached current page limit — use Live X-Ray links above to sweep infinite live feeds');
        }
      } finally {
        if (huntSessionIdRef.current === reqId) {
          setHuntExpanding(false);
        }
      }
    },
    [huntExpanding, huntPage, huntPlatformFilter, huntedPeople, selectedIdea, showToast],
  );

  const handleSelectPlatformFilter = useCallback(
    (plat: HuntPlatformId) => {
      setHuntPlatformFilter(plat);
      if (plat === 'all' || plat === 'corpus') {
        setHuntHasMore(true);
      }
      if (plat !== 'all') {
        const existingCount = huntedPeople.filter((p) => {
          if (plat === 'x') return p.sourcePlatform === 'x' || Boolean(p.twitterUrl);
          if (plat === 'linkedin') return p.sourcePlatform === 'linkedin' || Boolean(p.linkedinUrl);
          if (plat === 'github') return p.sourcePlatform === 'github' || Boolean(p.githubUrl);
          if (plat === 'reddit') return p.sourcePlatform === 'reddit' || Boolean(p.redditUrl);
          return (p.sourcePlatform || 'corpus') === 'corpus';
        }).length;
        if (existingCount < 2 && !huntExpanding) {
          void handleExpandHuntMore(plat);
        }
      }
    },
    [handleExpandHuntMore, huntExpanding, huntedPeople],
  );

  const handleRunSingleTwinPreChat = useCallback(
    async (person: PlatformPerson, opts?: { spotlightInLounge?: boolean }) => {
      if (!selectedIdea || prechatRunningKeys[person.key]) return;
      const sid = huntSessionIdRef.current;
      const spotlight = opts?.spotlightInLounge !== false;
      if (spotlight) {
        setLoungeCandidateKeys((prev) =>
          prev.includes(person.key) ? prev : [person.key, ...prev].slice(0, 5),
        );
        setActiveLoungeKey(person.key);
        setLoungeChatCollapsed(false);
        window.requestAnimationFrame(() => {
          loungeCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      } else {
        setExpandedPersonKey(person.key);
      }
      setPrechatNeedsKeyBanner(false);
      setPrechatRunningKeys((prev) => ({ ...prev, [person.key]: true }));
      const roomUrl = `${window.location.origin}${window.location.pathname}?idea=${encodeURIComponent(selectedIdea.id)}`;
      try {
        const activeCard = intentCardRef.current;
        const res = await runTwinPreChat({
          intentId: selectedIdea.id,
          intent: activeCard.want || selectedIdea.title,
          dealGoal: activeCard.want || selectedIdea.lookingFor || selectedIdea.hook,
          myTwin: {
            name: twinName,
            ownerName: journeyProfile?.username || journeyProfile?.email?.split('@')[0] || 'Founder',
            thesis: dossierByIdeaId[selectedIdea.id]?.deal_thesis,
          },
          candidate: person,
          rounds: 4,
          roomUrl,
          intentCardContext: {
            want: activeCard.want,
            avoid: activeCard.avoid,
            approach: activeCard.leversToMove[0] || activeCard.successLooksLike,
          },
        });
        if (huntSessionIdRef.current !== sid) return;
        if (res.requiresApiKey) {
          setPrechatNeedsKeyBanner(true);
          showToast('Connect a Model API key in Models & API to run live Twin-to-Twin screening.');
          return;
        }
        if (!res.ok) {
          showToast(res.error || res.message || 'Twin pre-qualification failed');
          return;
        }
        setPrechatByKey((prev) => ({ ...prev, [person.key]: res }));
        refreshSavedSessions(selectedIdea.id);
        setExpandedTranscriptKey(null);
        if (spotlight) {
          triggerLoungeRoundReveal(res.turns.length || 4);
        }
        showToast(
          `${twinName} ↔ ${firstNameOf(person.name)}'s Twin finished · ${res.mutualFitScore} / 100 — ready for your decision`,
        );
      } finally {
        if (huntSessionIdRef.current === sid) {
          setPrechatRunningKeys((prev) => {
            const next = { ...prev };
            delete next[person.key];
            return next;
          });
        }
      }
    },
    [
      dossierByIdeaId,
      journeyProfile?.email,
      journeyProfile?.username,
      prechatRunningKeys,
      refreshSavedSessions,
      selectedIdea,
      showToast,
      triggerLoungeRoundReveal,
      twinName,
    ],
  );

  const handleSpotlightInLounge = useCallback(
    (person: PlatformPerson) => {
      setLoungeCandidateKeys((prev) =>
        prev.includes(person.key) ? prev : [person.key, ...prev].slice(0, 5),
      );
      setActiveLoungeKey(person.key);
      setLoungeChatCollapsed(false);
      const existing = prechatByKey[person.key];
      if (existing) {
        clearLoungeRevealTimers();
        setLoungeVisibleRounds(existing.turns.length || 4);
        window.requestAnimationFrame(() => {
          loungeCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      } else {
        void handleRunSingleTwinPreChat(person, { spotlightInLounge: true });
      }
    },
    [clearLoungeRevealTimers, handleRunSingleTwinPreChat, prechatByKey],
  );

  const handleReAmplifyDossier = useCallback(async () => {
    if (!selectedIdea || amplifyingIntent) return;
    const sid = huntSessionIdRef.current;
    setAmplifyingIntent(true);
    try {
      const dossier = await amplifyIntent(selectedIdea.lookingFor || selectedIdea.title, twinName);
      if (huntSessionIdRef.current !== sid) return;
      setDossierByIdeaId((prev) => ({ ...prev, [selectedIdea.id]: dossier }));
      setHuntXrayUrls(dossier.xray_urls);
      setDossierExpanded(true);
      showToast(
        dossier.amplifiedBy === 'heuristic'
          ? 'Intent Dossier refreshed (connect an API key for LLM-deepened thesis)'
          : '100x Intent Dossier amplified with live LLM',
      );
    } finally {
      if (huntSessionIdRef.current === sid) {
        setAmplifyingIntent(false);
      }
    }
  }, [amplifyingIntent, selectedIdea, showToast, twinName]);

  // Speak a real LLM reply via Neural TTS (POST /api/v1/voice/tts) first, falling back to natural browser voice only on 503.
  // Returns a Promise that resolves once playback completes (or is canceled) so Relay All speaks sequentially!
  const speakRealReply = useCallback(
    async (speakerName: string, speakerKey: string | undefined, text: string, epoch: number): Promise<void> => {
      if (!voiceEngine.isEnabled() || realtimeVoiceClient.getState() === 'live') return;
      const blob = await requestNeuralTts(text, 'alloy', readByokConfig());
      if (callSessionEpochRef.current !== epoch || !voiceEngine.isEnabled()) return;

      if (blob) {
        await new Promise<void>((resolve) => {
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          activeNeuralAudioRef.current = audio;
          setSpeakingSpeaker(speakerName);
          const finish = () => {
            URL.revokeObjectURL(url);
            if (activeNeuralAudioRef.current === audio) activeNeuralAudioRef.current = null;
            setSpeakingSpeaker((curr) => (curr === speakerName ? null : curr));
            resolve();
          };
          audio.onended = finish;
          audio.onerror = finish;
          audio.play().catch(finish);
        });
        return;
      }

      // 503 TTS unconfigured -> natural browser voice (zero novelty voices)
      voiceEngine.enqueueTurn({
        speakerName,
        text,
        voice: getVoiceProfileForSpeaker(speakerKey, speakerName),
      });
    },
    [],
  );

  // Honest Multi-Channel Email Invite Dispatch (never disguises queued/unconfigured as sent!)
  const triggerAutoEmailInvites = useCallback(
    async (roomId: string, idea: IdeaItem, realGuests: PlatformPerson[], epoch: number) => {
      if (realGuests.length === 0) {
        setDispatchState({
          status: 'idle',
          deliveryStatus: '',
          names: [],
          subject: '',
          inviteUrl: '',
          dispatched: [],
          fromBackend: false,
        });
        setDispatchPopoverOpen(false);
        return;
      }

      const shortNames = realGuests.map((p) => firstNameOf(p.name));
      const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomId)}&idea=${encodeURIComponent(idea.id)}`;

      setDispatchPopoverOpen(false);
      setDispatchState({
        status: 'sending',
        deliveryStatus: '',
        names: shortNames,
        subject: '',
        inviteUrl,
        dispatched: [],
        fromBackend: false,
      });

      const res = await sendEmailInvites({
        room_id: roomId,
        topic: idea.title,
        idea_id: idea.id,
        sender_name: journeyProfile?.username || journeyProfile?.email?.split('@')[0] || 'Founder',
        sender_email: journeyProfile?.email,
        twin_name: twinName,
        invite_url: inviteUrl,
        recipients: realGuests.map((p) => ({
          key: p.key,
          name: p.name,
          org: p.org,
          role: p.role,
          domain: p.domain,
          bio: p.bio,
          company_description: p.companyDescription,
          twitter_url: p.twitterUrl,
          linkedin_url: p.linkedinUrl,
        })),
      });

      if (callSessionEpochRef.current !== epoch) return;

      if (!res.ok || res.dispatched.length === 0) {
        return;
      }

      setDispatchState({
        status: 'done',
        deliveryStatus: res.delivery_status,
        names: shortNames,
        subject: res.subject,
        inviteUrl: res.inviteUrl,
        dispatched: res.dispatched,
        fromBackend: res.fromBackend,
      });
    },
    [journeyProfile?.email, journeyProfile?.username, twinName],
  );

  /**
   * Enter Real Room:
   *  1. Calls POST /api/v1/rooms to persist room in SQLite & compile real W(q,t) World Model!
   *  2. Zero canned scripts or fabricated bot speeches!
   *  3. Dispatches honest outreach for offline real builders.
   */
  const startCallSession = useCallback(
    async (
      idea: IdeaItem,
      participants: PlatformPerson[],
      opts?: {
        existingCallId?: string | null;
        existingRoomId?: string;
        skipEmailInvite?: boolean;
        startWebRtcTarget?: string;
        initialUserMessage?: string;
        customTopic?: string;
      },
    ) => {
      voiceEngine.stopBroadcastSpeech();
      stopAllActiveAudio();
      voiceEngine.startRoomSession();

      const epoch = ++callSessionEpochRef.current;

      setSelectedIdeaId(idea.id);
      setCustomCallTopic(opts?.customTopic ?? null);
      setVoiceMoreMenuOpen(false);
      setActiveCallId(opts?.existingCallId || null);
      setCallParticipants(participants);
      setAddressedParticipantKey(null);
      setRealtimeNotice(null);
      setRealtimeStreamingText('');
      setCallMessages([]);
      setLlmError(null);
      setLlmThinking(false);
      setTranscriptOpen(false);
      setHangupSummary(null);
      setWorldManifestHash('');
      setWorldModelSummary(null);
      setRoomLoadedSkills({});
      savedCallMessageIdsRef.current = new Set();
      setScreenState('call');

      // Pre-fetch real upstream GitHub SKILL.md / AGENT.md / ElizaOS character.json for participants in parallel
      const skillTargets = participants.filter((p) => Boolean(p.upstreamSkillUrl));
      if (skillTargets.length > 0) {
        void Promise.all(
          skillTargets.map(async (p) => {
            const fetched = await fetchUpstreamAgentSkill(p.upstreamSkillUrl!);
            return [p.key, fetched] as const;
          }),
        ).then((entries) => {
          if (callSessionEpochRef.current !== epoch) return;
          const nextMap: Record<string, FetchedUpstreamSkill> = {};
          for (const [k, f] of entries) {
            if (f.ok) nextMap[k] = f;
          }
          setRoomLoadedSkills(nextMap);
        });
      }

      // 1. Real SQLite room creation + native W(q,t) World Model compilation
      const effectiveTopic = opts?.customTopic || idea.title;
      const roomRes = await createRoom({
        account_id: journeyProfile?.accountId || 'me',
        idea_id: idea.id,
        topic: effectiveTopic,
        twin_name: twinName,
        user_name: journeyProfile?.username || journeyProfile?.email?.split('@')[0] || 'Founder',
        room_id: opts?.existingRoomId,
        participants: participants.map((p) => ({
          key: p.key,
          name: p.name,
          role: p.role,
          org: p.org,
          category: p.domain || '',
          bio: p.bio,
          kind: isLegendKey(p.key) ? 'agent' : 'person',
        })),
      });

      if (callSessionEpochRef.current !== epoch) return;

      const roomId = roomRes.roomId;
      setActiveRoomId(roomId);
      if (roomRes.ok) {
        setWorldManifestHash(roomRes.worldManifestHash);
        setWorldModelSummary(roomRes.worldModelSummary || null);
      }

      // 2. If accepting an incoming live call, start real WebRTC signaling!
      if (opts?.existingCallId) {
        void webrtcClient.startCall({
          callId: opts.existingCallId,
          senderId: LOCAL_USER_ID,
          targetId: opts.startWebRtcTarget,
          initiator: true,
        });
      }

      // 3. Kick off real builder matching in background if needed
      if (matchedBuilders.length === 0) {
        void loadMatchesForIdea(idea, 0);
      }

      // 4. Respect double-blind privacy: never auto-dispatch outreach invites from Voice Room
      setDispatchState({
        status: 'idle',
        deliveryStatus: '',
        names: [],
        subject: '',
        inviteUrl: '',
        dispatched: [],
        fromBackend: false,
      });

      // 5. If launched via voice dictation from Broadcast/Focus, dispatch initial user message with fresh roomId & participants!
      if (opts?.initialUserMessage && opts.initialUserMessage.trim()) {
        void sendCallMessageRef.current(undefined, opts.initialUserMessage.trim(), {
          roomId,
          participants,
          idea,
          allowWhileBusy: true,
        });
      }
    },
    [
      journeyProfile?.accountId,
      journeyProfile?.email,
      journeyProfile?.username,
      loadMatchesForIdea,
      matchedBuilders.length,
      stopAllActiveAudio,
      twinName,
    ],
  );

  // Send Real Message -> Seal Nostr E2EE -> POST /api/v1/chat/turn (Zero Fake Replies!)
  const handleSendCallMessage = useCallback(
    async (
      e?: React.FormEvent,
      overrideText?: string,
      overrides?: {
        roomId?: string;
        participants?: PlatformPerson[];
        idea?: IdeaItem;
        allowWhileBusy?: boolean;
      },
    ) => {
      if (e) e.preventDefault();
      const text = (overrideText ?? callInput).trim();
      if (!text || (llmThinking && !overrides?.allowWhileBusy)) return;

      const effectiveRoomId = overrides?.roomId ?? activeRoomId;
      const effectiveParticipants = overrides?.participants ?? callParticipants;
      const effectiveIdea = overrides?.idea ?? selectedIdea;

      stopAllActiveAudio();
      setCallInput('');
      setLlmError(null);

      const epoch = callSessionEpochRef.current;

      // 1. Seal user's utterance with AES-256-GCM + NIP-01 SHA-256 + real WebSocket relay attempt
      const userRec = await nostrClient.saveEncryptedMessage({
        roomId: effectiveRoomId,
        plaintext: text,
        senderName: 'You',
        senderRole: 'Host',
      });

      const userMsg: CallMessage = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        senderName: 'You',
        senderRole: 'Host',
        senderKey: 'user',
        isUser: true,
        text,
        timestamp: formatClock(),
        eventId: userRec.id,
        backendVerified: userRec.backendPersisted,
      };
      if (callSessionEpochRef.current !== epoch) return;
      setCallMessages((prev) => [...prev, userMsg]);

      // Persist user's conclusion to Twin Training
      if (text.length >= 12) {
        savedCallMessageIdsRef.current.add(userMsg.id);
        void recordTrainingConclusion({
          topic: effectiveIdea.title,
          ideaId: effectiveIdea.id,
          roomId: effectiveRoomId,
          source: 'user',
          speakerName: 'You',
          conclusion: text,
        });
      }

      // 2. Build speaker queue: Relay All (up to 3 active Agents sequentially debating!) OR Click-to-Address OR Auto-Rotate
      type SpeakerTarget = {
        key: string;
        name: string;
        role: string;
        org: string;
        bio: string;
        person: PlatformPerson | null;
      };

      const toTarget = (p: PlatformPerson): SpeakerTarget => ({
        key: p.key,
        name: p.name,
        role: p.role,
        org: p.org,
        bio: p.bio,
        person: p,
      });

      const twinTarget: SpeakerTarget = {
        key: 'twin',
        name: twinName,
        role: '1:1 Personal AI Twin',
        org: '1:1 AI Twin',
        bio: `Personal 1:1 AI Twin of ${journeyProfile?.username || 'Founder'}.`,
        person: null,
      };

      let targetQueue: SpeakerTarget[];
      if (relayAll && effectiveParticipants.length > 0) {
        // Put addressed participant first if selected, then remaining participants (up to 3 total)
        const ordered = addressedParticipantKey
          ? [
              ...effectiveParticipants.filter((p) => p.key === addressedParticipantKey),
              ...effectiveParticipants.filter((p) => p.key !== addressedParticipantKey),
            ]
          : effectiveParticipants;
        targetQueue = ordered.slice(0, 3).map(toTarget);
      } else if (addressedParticipantKey) {
        const picked = effectiveParticipants.find((p) => p.key === addressedParticipantKey);
        targetQueue = [picked ? toTarget(picked) : twinTarget];
      } else if (effectiveParticipants.length > 0) {
        targetQueue = [toTarget(effectiveParticipants[callMessages.length % effectiveParticipants.length])];
      } else {
        targetQueue = [twinTarget];
      }

      // 3. Execute single turn or sequential Multi-Agent Debate Relay (each next Agent receives prior Agent's fresh reply!)
      const rollingHistory = [
        ...callMessages.slice(-12).map((m) => ({
          role: m.isUser ? ('user' as const) : ('assistant' as const),
          senderName: m.senderName,
          content: m.text,
        })),
        { role: 'user' as const, senderName: 'You', content: text },
      ];

      const trainingConclusions = trainingEntries
        .slice(0, 6)
        .map((t) => `[${t.source === 'user' ? 'User' : t.speakerName} on ${t.topic}]: ${t.conclusion}`);

      setLlmThinking(true);
      try {
        for (let stepIdx = 0; stepIdx < targetQueue.length; stepIdx++) {
          if (callSessionEpochRef.current !== epoch) return;
          const target = targetQueue[stepIdx];
          const responder = target.person;
          const turnPrompt =
            stepIdx === 0
              ? text
              : `The host asked: "${text}". Respond directly to the points just raised above by ${targetQueue[stepIdx - 1].name}—build on, sharpen, or challenge them from your own distinct perspective.`;

          const res = await sendChatTurn({
            room_id: effectiveRoomId,
            account_id: journeyProfile?.accountId || 'me',
            speaker_key: target.key,
            speaker_name: target.name,
            speaker_role: target.role,
            speaker_bio: target.bio,
            topic: effectiveIdea.title,
            user_message: turnPrompt,
            user_name: journeyProfile?.username || 'You',
            nostr_event_id: stepIdx === 0 ? userRec.id : '',
            persist_user_message: stepIdx === 0,
            byok: readByokConfig(),
            history: rollingHistory.slice(-12),
            training_conclusions: trainingConclusions,
            upstream_skill_url: responder?.upstreamSkillUrl,
            hf_model_id: responder?.hfModelId,
            external_endpoint_url: responder?.externalEndpointUrl,
            external_protocol: responder?.externalProtocol,
            external_api_key: responder?.externalApiKey,
            external_model: responder?.externalModel,
          });

          if (callSessionEpochRef.current !== epoch) return;

          if (!res.ok || !res.replyMessage) {
            setLlmError({
              code: res.code || 'LLM_NOT_CONFIGURED',
              detail:
                res.detail ||
                'No live LLM connected — Add your API key in Models & API (OpenAI / OpenRouter / DeepSeek / Anthropic / Gemini / HuggingFace / Ollama) to start.',
              lastUserText: text,
            });
            return;
          }

          const replyText = res.replyMessage.content;
          const replyRec = await nostrClient.saveEncryptedMessage({
            roomId: effectiveRoomId,
            plaintext: replyText,
            senderName: target.name,
            senderRole: target.org,
          });

          if (callSessionEpochRef.current !== epoch) return;

          const replyMsg: CallMessage = {
            id: res.replyMessage.message_id || `${Date.now()}-reply-${stepIdx}`,
            senderName: target.name,
            senderRole: target.org,
            senderKey: target.key,
            isUser: false,
            text: replyText,
            timestamp: formatClock(),
            eventId: replyRec.id,
            backendVerified: replyRec.backendPersisted,
            provider: res.provider,
            model: res.model,
            latencyMs: res.latencyMs,
            mode: res.mode,
            executionSource: res.executionSource,
            loadedSkillUrl: res.loadedSkillUrl,
            loadedSkillRepo: res.loadedSkillRepo,
            loadedSkillChars: res.loadedSkillChars,
            externalAgentHost: res.externalAgentHost,
            hfModelId: res.hfModelId,
          };

          setCallMessages((prev) => {
            if (prev.some((m) => m.id === replyMsg.id)) return prev;
            return [...prev, replyMsg];
          });

          // Feed this participant's actual fresh reply into rollingHistory so Participant #2 genuinely debates it!
          rollingHistory.push({
            role: 'assistant',
            senderName: target.name,
            content: replyText,
          });

          // If routed via Direct API while backend is reachable, mirror into room SSE log for remote guests
          if (res.mode === 'direct_api' && apiConnected && !effectiveRoomId.startsWith('room_local_')) {
            void postRoomMessage(effectiveRoomId, {
              sender_key: target.key,
              sender_name: target.name,
              role: 'assistant',
              content: replyText,
              provider: res.provider,
              model: res.model,
              nostr_event_id: replyRec.id,
            });
          }

          // Speak sequentially when Relay All is active; non-blocking for single turn
          if (targetQueue.length > 1) {
            await speakRealReply(target.name, target.key, replyText, epoch);
          } else {
            void speakRealReply(target.name, target.key, replyText, epoch);
          }
        }
      } finally {
        if (callSessionEpochRef.current === epoch) {
          setLlmThinking(false);
        }
      }
    },
    [
      activeRoomId,
      addressedParticipantKey,
      apiConnected,
      callInput,
      callMessages,
      callParticipants,
      journeyProfile?.accountId,
      journeyProfile?.username,
      llmThinking,
      recordTrainingConclusion,
      relayAll,
      selectedIdea,
      speakRealReply,
      stopAllActiveAudio,
      trainingEntries,
      twinName,
    ],
  );

  useEffect(() => {
    sendCallMessageRef.current = handleSendCallMessage;
  }, [handleSendCallMessage]);

  // Full-Duplex Low-Latency OpenAI Realtime WebRTC Voice Toggle
  const handleToggleRealtimeVoice = useCallback(async () => {
    if (realtimeState === 'live' || realtimeState === 'connecting') {
      realtimeVoiceClient.disconnect();
      setRealtimeState('idle');
      setRealtimeStreamingText('');
      setSpeakingSpeaker(null);
      setMicListening(false);
      showToast('Realtime WebRTC Voice disconnected');
      return;
    }

    stopAllActiveAudio();
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setMicListening(false);
    setRealtimeNotice(null);

    const activePeer =
      (addressedParticipantKey
        ? callParticipants.find((p) => p.key === addressedParticipantKey)
        : callParticipants[0]) || null;

    const targetName = activePeer ? activePeer.name : twinName;
    const targetOrg = activePeer ? activePeer.org : '1:1 AI Twin';
    const targetKey = activePeer ? activePeer.key : 'twin';

    const res = await realtimeVoiceClient.start({
      speakerName: targetName,
      speakerRole: activePeer?.role || '1:1 Personal AI Twin',
      speakerBio: activePeer?.bio,
      upstreamSkillUrl: activePeer?.upstreamSkillUrl,
      topic: selectedIdea?.title,
      callbacks: {
        onStateChange: (st, detail) => {
          setRealtimeState(st);
          if (st === 'live') {
            setRealtimeNotice(null);
            setMicListening(true);
            showToast(detail || `Realtime Live · WebRTC (${targetName})`);
          } else if (st === 'idle') {
            setMicListening(false);
          } else if (st === 'error') {
            setMicListening(false);
            if (detail) setRealtimeNotice(detail);
          }
        },
        onSpeakingChange: (who) => {
          if (who === 'assistant') setSpeakingSpeaker(targetName);
          else if (who === 'user') setSpeakingSpeaker('You');
          else setSpeakingSpeaker(null);
        },
        onUserTranscript: (text) => {
          void nostrClient
            .saveEncryptedMessage({
              roomId: activeRoomId,
              plaintext: text,
              senderName: 'You',
              senderRole: 'Host · Realtime',
            })
            .then((rec) => {
              const msg: CallMessage = {
                id: `rt_u_${Date.now().toString(36)}`,
                senderName: 'You',
                senderRole: 'Host · Realtime',
                senderKey: 'user',
                isUser: true,
                text,
                timestamp: formatClock(),
                eventId: rec.id,
                backendVerified: rec.backendPersisted,
              };
              setCallMessages((prev) => [...prev, msg]);
              if (apiConnected && !activeRoomId.startsWith('room_local_')) {
                void postRoomMessage(activeRoomId, {
                  sender_key: 'user',
                  sender_name: 'You',
                  role: 'user',
                  content: text,
                  nostr_event_id: rec.id,
                });
              }
            });
        },
        onAssistantDelta: (_delta, accumulated) => {
          setRealtimeStreamingText(accumulated);
        },
        onAssistantDone: (finalText) => {
          setRealtimeStreamingText('');
          void nostrClient
            .saveEncryptedMessage({
              roomId: activeRoomId,
              plaintext: finalText,
              senderName: targetName,
              senderRole: `${targetOrg} · Realtime`,
            })
            .then((rec) => {
              const msg: CallMessage = {
                id: `rt_a_${Date.now().toString(36)}`,
                senderName: targetName,
                senderRole: targetOrg,
                senderKey: targetKey,
                isUser: false,
                text: finalText,
                timestamp: formatClock(),
                eventId: rec.id,
                backendVerified: rec.backendPersisted,
                provider: 'openai-realtime',
                model: 'gpt-4o-realtime',
                mode: 'direct_api',
              };
              setCallMessages((prev) => [...prev, msg]);
              if (apiConnected && !activeRoomId.startsWith('room_local_')) {
                void postRoomMessage(activeRoomId, {
                  sender_key: targetKey,
                  sender_name: targetName,
                  role: 'assistant',
                  content: finalText,
                  provider: 'openai-realtime',
                  model: 'gpt-4o-realtime',
                  nostr_event_id: rec.id,
                });
              }
            });
        },
      },
    });

    if (!res.ok && res.detail) {
      setRealtimeNotice(res.detail);
    }
  }, [
    activeRoomId,
    addressedParticipantKey,
    apiConnected,
    callParticipants,
    realtimeState,
    selectedIdea?.title,
    showToast,
    stopAllActiveAudio,
    twinName,
  ]);

  const dispatchVoiceTranscript = useCallback(
    (transcript: string) => {
      const clean = transcript.trim();
      if (!clean) return;
      if (screenState === 'call') {
        void handleSendCallMessage(undefined, clean);
      } else if (viewMode === 'home') {
        prepareIntentAndSearch(clean, null, clean, false);
        showToast(`Finding matches for “${clean.slice(0, 48)}”`);
      } else {
        prepareIntentAndSearch(clean, null, clean, hasSearched);
        showToast(`Refining matches for “${clean.slice(0, 48)}”`);
      }
    },
    [handleSendCallMessage, hasSearched, prepareIntentAndSearch, screenState, showToast, viewMode],
  );

  // Fallback MediaRecorder -> Real STT (/api/v1/voice/stt or Direct OpenAI Whisper, ZERO fake transcripts!)
  const startMediaRecorderFallback = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      showToast('Microphone capture unavailable in this browser — type directly below');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      mediaChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          mediaChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const chunks = mediaChunksRef.current;
        mediaChunksRef.current = [];
        mediaRecorderRef.current = null;
        if (mediaStreamRef.current) {
          for (const t of mediaStreamRef.current.getTracks()) {
            try {
              t.stop();
            } catch {
              // ignore
            }
          }
          mediaStreamRef.current = null;
        }
        setMicListening(false);
        if (chunks.length === 0) return;

        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 250) return;
        showToast('Transcribing audio via STT…');
        void transcribeAudioViaStt(blob, 'voice-clip.webm').then((res) => {
          if (res.ok && res.text) {
            dispatchVoiceTranscript(res.text);
          } else {
            showToast(res.error || 'Could not transcribe audio clip');
          }
        });
      };

      recorder.start();
      setMicListening(true);
      showToast('Recording audio… Tap Mic again to transcribe');
    } catch {
      setMicListening(false);
      showToast('Microphone permission denied — allow mic access or type directly below');
    }
  }, [dispatchVoiceTranscript, showToast]);

  // Mic / Voice Recognition (cancels audio <150ms!, falls back cleanly to MediaRecorder + Whisper STT)
  const startSpeechCapture = useCallback(() => {
    stopAllActiveAudio();
    voiceEngine.stopBroadcastSpeech();

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      void startMediaRecorderFallback();
      return;
    }
    try {
      const recognition = new Rec();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognitionRef.current = recognition;
      setMicListening(true);
      recognition.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          dispatchVoiceTranscript(transcript);
        }
      };
      recognition.onerror = (ev) => {
        const code = String(ev?.error || '');
        setMicListening(false);
        recognitionRef.current = null;
        if (code === 'network' || code === 'service-not-allowed' || code === 'not-allowed') {
          void startMediaRecorderFallback();
        }
      };
      recognition.onend = () => {
        setMicListening(false);
        recognitionRef.current = null;
      };
      recognition.start();
    } catch {
      setMicListening(false);
      recognitionRef.current = null;
      void startMediaRecorderFallback();
    }
  }, [dispatchVoiceTranscript, startMediaRecorderFallback, stopAllActiveAudio]);

  const stopSpeechCapture = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
      return;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setMicListening(false);
  }, []);

  const handleToggleMic = useCallback(() => {
    if (micListening) {
      stopSpeechCapture();
    } else {
      startSpeechCapture();
    }
  }, [micListening, startSpeechCapture, stopSpeechCapture]);

  // Hold Spacebar in Call Room for Push-to-Talk
  useEffect(() => {
    if (screenState !== 'call') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      e.preventDefault();
      if (!micListening) {
        startSpeechCapture();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (micListening) {
        stopSpeechCapture();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [screenState, micListening, startSpeechCapture, stopSpeechCapture]);

  const handleEndAndSaveCall = async () => {
    stopAllActiveAudio();
    stopSpeechCapture();
    webrtcClient.close();
    realtimeVoiceClient.disconnect();
    setRealtimeState('idle');
    setRealtimeStreamingText('');

    if (activeCallId) {
      void endCall(activeCallId);
      setActiveCallId(null);
    }
    if (activeRoomId) {
      void endRoom(activeRoomId);
    }

    let userCount = 0;
    let twinCount = 0;

    for (const msg of callMessages) {
      if (msg.isUser) {
        userCount += 1;
        if (!savedCallMessageIdsRef.current.has(msg.id)) {
          savedCallMessageIdsRef.current.add(msg.id);
          await recordTrainingConclusion({
            topic: selectedIdea.title,
            ideaId: selectedIdea.id,
            roomId: activeRoomId,
            source: 'user',
            speakerName: 'You',
            conclusion: msg.text,
          });
        }
      }
    }

    const peerMsgs = callMessages.filter((m) => !m.isUser);
    const keyPeerConclusion = peerMsgs[peerMsgs.length - 1] || null;
    if (keyPeerConclusion) {
      twinCount += 1;
      await recordTrainingConclusion({
        topic: selectedIdea.title,
        ideaId: selectedIdea.id,
        roomId: activeRoomId,
        source: keyPeerConclusion.senderKey === 'twin' ? 'twin' : 'agent',
        speakerName: keyPeerConclusion.senderName,
        conclusion: keyPeerConclusion.text,
      });
    }

    const totalAdded = userCount + twinCount;

    if (callMessages.length > 0) {
      const guestSummary =
        callParticipants.length > 0
          ? callParticipants.map((p) => firstNameOf(p.name)).join(' + ')
          : twinName;
      const distilledIdea: IdeaItem = {
        ...selectedIdea,
        id: `saved-${Date.now()}`,
        title: `${selectedIdea.title} · Live Brief (${guestSummary})`,
        source: `Sealed Room · ${callMessages.length} E2EE Turns`,
        broadcastLine: `Recorded from your E2EE room with ${guestSummary}: ${selectedIdea.firstStep}`,
        isUserCreated: true,
      };
      setIdeas((prev) => [distilledIdea, ...prev]);
      setHighlightedIdeaId(distilledIdea.id);
      setAiringIdx(0);
    }

    setDispatchPopoverOpen(false);
    setVoiceMoreMenuOpen(false);
    const savedTopic = customCallTopic || selectedIdea.title;
    setCustomCallTopic(null);
    setScreenState('broadcast');

    if (totalAdded > 0) {
      setHangupSummary({
        topic: savedTopic,
        twinName,
        totalAdded,
        userCount,
        twinCount,
        turnsCount: callMessages.length,
      });
      showToast(
        `Session saved · ${totalAdded} takeaway${totalAdded === 1 ? '' : 's'} added to ${twinName}'s memory`,
      );
    } else {
      showToast('Voice session ended');
    }
  };

  // ---------------- Simulate Call (Real Backend Invite -> SSE Push) ----------------
  const handleSimulateCall = async (specificFounder?: PlatformPerson) => {
    const founder =
      specificFounder ||
      founderToPlatformPerson(FEATURED_FOUNDERS[simIdxRef.current % FEATURED_FOUNDERS.length]);
    const idea = ideas[simIdxRef.current % ideas.length];
    simIdxRef.current += 1;

    const roomId = `room_call_${Date.now().toString(36)}`;
    const res = await inviteCall({
      caller_key: founder.key,
      caller_name: founder.name,
      caller_role: founder.role,
      caller_org: founder.org,
      avatar_url: founder.avatarUrl,
      callee_id: LOCAL_USER_ID,
      topic: idea.title,
      idea_id: idea.id,
      room_id: roomId,
    });
    if (res.ok && res.call) {
      const invitedCall = res.call;
      if (!sseConnected) {
        presentIncomingCall(invitedCall, true);
      } else {
        scheduleManagedTimeout(() => {
          presentIncomingCall(invitedCall, true);
        }, 600);
      }
      showToast(`Ringing via loka-platform SSE · ${founder.name}`);
    } else {
      // Standalone local incoming call modal (works cleanly without :8000 backend!)
      presentIncomingCall(
        {
          callId: `local_call_${Date.now().toString(36)}`,
          callerKey: founder.key,
          callerName: founder.name,
          callerRole: founder.role,
          callerOrg: founder.org,
          callerAvatar: founder.avatarUrl,
          calleeUserId: LOCAL_USER_ID,
          ideaId: idea.id,
          ideaTitle: idea.title,
          roomId,
          status: 'ringing',
          createdAt: Date.now(),
          e2ee: true,
          fromBackend: false,
        },
        false,
      );
      showToast(`Incoming call · ${founder.name}`);
    }
  };

  // Evolve Outreach Copy with User's Real Connected LLM (v2, v3...)
  const handleEvolveOutreachCopy = async (item: EmailInviteRecord, idx: number) => {
    setEvolvingInviteId(item.invite_id);
    try {
      const peerObj =
        callParticipants.find((p) => p.key === item.recipient_key || p.name === item.name) ||
        matchedBuilders.find((p) => p.key === item.recipient_key || p.name === item.name);
      const res = await evolveOutreachCopyWithLlm(item, {
        topic: selectedIdea?.title || 'Live Roundtable',
        senderName: journeyProfile?.username || journeyProfile?.email?.split('@')[0] || 'Founder',
        twinName,
        bio: peerObj?.bio,
        companyDescription: peerObj?.companyDescription,
        role: peerObj?.role,
      });
      if (res.ok) {
        setDispatchState((prev) => ({
          ...prev,
          dispatched: prev.dispatched.map((d, i) => (i === idx ? res.record : d)),
        }));
        showToast(`AI evolved copy to v${res.record.evolutionRound || 2} for ${item.name}`);
      } else {
        showToast(res.error || 'Connect an API key in Models & API to AI-evolve copy');
      }
    } finally {
      setEvolvingInviteId(null);
    }
  };

  // Dev Test: Trigger Invite Accept -> Ring! (Works via backend SSE OR cleanly in standalone mode)
  const handleSimulateInviteAccepted = async (item: EmailInviteRecord) => {
    setConfirmingInviteId(item.invite_id);
    try {
      const res = await confirmInviteJoin(item.invite_id, LOCAL_USER_ID, item.accept_token);
      setDispatchPopoverOpen(false);
      if (res.ok) {
        if (res.call) {
          const confirmedCall = res.call;
          if (!sseConnected) {
            presentIncomingCall(confirmedCall, true);
          } else {
            scheduleManagedTimeout(() => presentIncomingCall(confirmedCall, true), 550);
          }
        }
        showToast(`Dev Test: ${item.name} accepted invite — ringing via SSE`);
      } else {
        const peerObj =
          callParticipants.find((p) => p.key === item.recipient_key || p.name === item.name) ||
          matchedBuilders.find((p) => p.key === item.recipient_key || p.name === item.name);
        presentIncomingCall(
          {
            callId: `local_acc_${Date.now().toString(36)}`,
            callerKey: item.recipient_key,
            callerName: item.name,
            callerRole: peerObj?.role || `Founder · ${item.org}`,
            callerOrg: item.org,
            callerAvatar: peerObj?.avatarUrl || '',
            calleeUserId: LOCAL_USER_ID,
            ideaId: selectedIdea?.id,
            ideaTitle: selectedIdea?.title || 'Live E2EE Roundtable',
            roomId: activeRoomId,
            status: 'ringing',
            createdAt: Date.now(),
            e2ee: true,
            fromBackend: false,
          },
          false,
        );
        showToast(`${item.name} accepted — ringing now`);
      }
    } finally {
      setConfirmingInviteId(null);
    }
  };

  const handleAcceptIncoming = async (call: IncomingCallPayload) => {
    setIncomingCall(null);
    if (call.fromBackend) {
      await acceptCall(call.callId);
    }
    const matchedIdea =
      ideas.find((i) => i.id === call.ideaId || i.title === call.ideaTitle) || {
        ...ideas[0],
        id: call.ideaId || `call-idea-${Date.now()}`,
        title: call.ideaTitle,
      };
    const founderProfile =
      (call.callerKey && FOUNDER_BY_KEY[call.callerKey]) ||
      ALL_LOCAL_FOUNDERS.find((f) => f.name === call.callerName);

    const participant: PlatformPerson = founderProfile
      ? founderToPlatformPerson(founderProfile)
      : {
          key: call.callerKey || `caller:${call.callId}`,
          name: call.callerName,
          role: call.callerRole,
          org: call.callerOrg,
          avatarUrl: call.callerAvatar,
          bio: `${call.callerRole} joining encrypted roundtable.`,
          matchPct: 95,
          passedChecks: 9,
          totalChecks: 10,
          reasons: ['Direct encrypted invite'],
          fromBackend: Boolean(call.fromBackend),
        };

    await startCallSession(matchedIdea, [participant], {
      existingCallId: call.callId,
      existingRoomId: call.roomId,
      skipEmailInvite: true,
      startWebRtcTarget: call.callerKey,
    });
    showToast(`Accepted call with ${call.callerName} · WebRTC signaling started`);
  };

  const handleDeclineIncoming = async (call: IncomingCallPayload) => {
    setIncomingCall(null);
    if (call.fromBackend) {
      await declineCall(call.callId);
    }
    showToast(`Declined call from ${call.callerName}`);
  };

  // ---------------- Global Pointer Drag ----------------
  const startStagePointerDown = (_e: React.PointerEvent<HTMLDivElement>) => {
    // Keep text selection & scrolling effortless in the consumer workspace
    return;
  };

  const startRailAvatarPointerDown = (
    item: RailPersonItem,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (e.button !== 0) return;
    dragOriginRef.current = { x: e.clientX, y: e.clientY, person: item };
    suppressAvatarClickRef.current = false;
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragOriginRef.current) return;
      const dx = e.clientX - dragOriginRef.current.x;
      const dy = e.clientY - dragOriginRef.current.y;
      if (!dragState.active && Math.hypot(dx, dy) < 10) return;

      if (dragOriginRef.current.person) {
        suppressAvatarClickRef.current = true;
      }

      const el = document.elementFromPoint(e.clientX, e.clientY);
      const pill = el?.closest('[data-idea-id]') as HTMLElement | null;
      const targetIdeaId = pill?.getAttribute('data-idea-id') || null;
      setDragState({
        active: true,
        x: e.clientX,
        y: e.clientY,
        targetIdeaId,
        draggedPerson: dragOriginRef.current.person,
      });
    };

    const onUp = () => {
      if (!dragOriginRef.current) return;
      const draggedPerson = dragOriginRef.current.person;
      const droppedIdeaId = dragState.active ? dragState.targetIdeaId : null;
      dragOriginRef.current = null;

      if (dragState.active) {
        setDragState({ active: false, x: 0, y: 0, targetIdeaId: null, draggedPerson: null });
      }

      if (droppedIdeaId) {
        const found = ideas.find((i) => i.id === droppedIdeaId);
        if (found) {
          const guest = draggedPerson
            ? draggedPerson.person
            : fallbackMatchForIdea(found, 0)[0];
          void startCallSession(found, [guest]);
          showToast(`Opened live room with ${guest.name} on "${found.title}"`);
        }
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragState.active, dragState.targetIdeaId, ideas, showToast, startCallSession]);

  // Virtual Twin Lounge Spotlight Derivations (must remain above early OnboardingGate return per Rules of Hooks)
  const peopleByKeyMap = useMemo(() => {
    const m = new Map<string, PlatformPerson>();
    for (const p of huntedPeople) m.set(p.key, p);
    return m;
  }, [huntedPeople]);

  // Dynamically rank Top 3 in the background using computeFitPathTiming + calibration bias (zero math shown in UI)
  const loungeTabsPeople = useMemo<PlatformPerson[]>(() => {
    const rightSet = new Set(
      (latestCalibration?.verdicts || [])
        .filter((v) => v.verdict === 'right')
        .map((v) => v.candidateKey),
    );
    const wrongSet = new Set(
      (latestCalibration?.verdicts || [])
        .filter((v) => v.verdict === 'wrong')
        .map((v) => v.candidateKey),
    );

    const pinned: PlatformPerson[] = [];
    const pinnedSet = new Set<string>();
    for (const k of loungeCandidateKeys) {
      const p = peopleByKeyMap.get(k);
      if (p && !pinnedSet.has(p.key)) {
        pinnedSet.add(p.key);
        pinned.push(p);
      }
    }

    const pool: PlatformPerson[] = [...pinned];
    for (const p of visibleHuntedPeople) {
      if (!pinnedSet.has(p.key)) {
        pinnedSet.add(p.key);
        pool.push(p);
      }
    }

    // If user pinned a specific 3-person batch (e.g. "Bring in next 3 matches"), keep them in front while ranking internally
    const scoreOne = (p: PlatformPerson, idx: number) => {
      const fpt = computeFitPathTiming(p, intentCard, latestCalibration);
      const chipEval = scorePersonAgainstAiChips(p, aiFilterChips);
      const calBias = rightSet.has(p.key) ? 2 : wrongSet.has(p.key) ? -2 : 0;
      const isPinned = loungeCandidateKeys.includes(p.key) ? 1 : 0;
      return {
        person: p,
        idx,
        isPinned,
        calBias,
        chipDelta: chipEval.delta,
        product: fpt.product,
        tieBreaker: fpt.tieBreaker ?? 0,
      };
    };

    const scored = pool.map((p, idx) => scoreOne(p, idx));
    const qualified = scored.filter((item) => item.product > 0 || item.isPinned > 0);
    const ranked = (qualified.length > 0 ? qualified : scored).sort((a, b) => {
      if (b.isPinned !== a.isPinned) return b.isPinned - a.isPinned;
      if (b.calBias !== a.calBias) return b.calBias - a.calBias;
      if (b.chipDelta !== a.chipDelta) return b.chipDelta - a.chipDelta;
      if (b.product !== a.product) return b.product - a.product;
      if (b.tieBreaker !== a.tieBreaker) return b.tieBreaker - a.tieBreaker;
      return a.idx - b.idx;
    });
    return ranked.slice(0, 5).map((item) => item.person);
  }, [aiFilterChips, intentCard, latestCalibration, loungeCandidateKeys, peopleByKeyMap, visibleHuntedPeople]);

  const activeLoungePerson: PlatformPerson | null = useMemo(() => {
    if (activeLoungeKey) {
      const direct = peopleByKeyMap.get(activeLoungeKey);
      if (direct) return direct;
    }
    return loungeTabsPeople[0] || visibleHuntedPeople[0] || null;
  }, [activeLoungeKey, loungeTabsPeople, peopleByKeyMap, visibleHuntedPeople]);

  // Strategy Hooks (strictly above early returns per React Rules of Hooks)
  const ledgerStats = useMemo(() => computeLedgerStats(ledgerBets), [ledgerBets]);

  const calibrationCandidates = useMemo(() => {
    const basePool = huntedPeople.length >= 4 ? huntedPeople : FEATURED_FOUNDERS.map(founderToPlatformPerson);
    const primary4 = basePool.slice(0, 4).map((p) => ({ person: p, isWildcard: false }));
    const used = new Set(primary4.map((x) => x.person.key));
    const wildcardSource = ALL_LOCAL_FOUNDERS.find((f) => !used.has(f.key));
    const wildcardPerson = wildcardSource
      ? founderToPlatformPerson(wildcardSource)
      : basePool[4] || basePool[0];
    return [
      ...primary4,
      ...(wildcardPerson ? [{ person: wildcardPerson, isWildcard: true }] : []),
    ].slice(0, 5);
  }, [huntedPeople]);

  // Compute / fetch Playbook Cards + Multiplicative Fit × Path × Timing for the active Precision Top 3 candidate
  useEffect(() => {
    if (!activeLoungePerson) return;
    let cancelled = false;
    const owner = journeyProfile?.username || journeyProfile?.email?.split('@')[0] || twinName || 'Founder';
    void fetchPlaybooksForCandidate(
      activeLoungePerson,
      intentCard,
      ledgerStats.settledCount,
      owner,
    ).then((res) => {
      if (cancelled) return;
      setPlaybooksByKey((prev) => ({
        ...prev,
        [activeLoungePerson.key]: res,
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [
    activeLoungePerson,
    intentCard,
    journeyProfile?.email,
    journeyProfile?.username,
    ledgerStats.settledCount,
    twinName,
  ]);

  // Keep Guessed Intent Card aligned when user submits a fresh search query
  useEffect(() => {
    const q = activeQueryLabel.trim();
    if (!q) return;
    setIntentCard((curr) => {
      if (curr.want.toLowerCase() === q.toLowerCase()) return curr;
      const next = saveIntentCard({
        ...curr,
        want: q,
        version: curr.version + 1,
      });
      return next;
    });
  }, [activeQueryLabel]);

  // Ensure Virtual Twin Lounge always has 4-round chat + 4D 100-point scorecard whenever visible on Results
  useEffect(() => {
    if (
      screenState !== 'broadcast' ||
      viewMode !== 'results' ||
      huntScanActive ||
      huntLoading ||
      !activeLoungePerson
    ) {
      return;
    }
    if (!prechatByKey[activeLoungePerson.key] && !prechatRunningKeys[activeLoungePerson.key]) {
      void handleRunSingleTwinPreChat(activeLoungePerson, { spotlightInLounge: true });
    }
  }, [
    activeLoungePerson,
    handleRunSingleTwinPreChat,
    huntLoading,
    huntScanActive,
    prechatByKey,
    prechatRunningKeys,
    screenState,
    viewMode,
  ]);

  // Sync real counterparty double opt-in decisions from backend when reachable (strictly above early return!)
  useEffect(() => {
    if (activeReceptionToken) return;
    let cancelled = false;
    void syncReceptionLinksFromBackend().then((synced) => {
      if (cancelled) return;
      setReceptionLinks(synced);
      const acceptedKeys = synced
        .filter((l) => l.counterpartyDecision === 'accepted')
        .map((l) => l.candidateKey);
      if (acceptedKeys.length > 0) {
        setMutualAgreedKeys((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const k of acceptedKeys) {
            if (!next[k]) {
              next[k] = true;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeReceptionToken, apiConnected, viewMode]);

  // Public Invite-Only Reception Route (?reception=<token>) bypasses owner signup gate!
  if (activeReceptionToken) {
    return (
      <ReceptionGuestView
        token={activeReceptionToken}
        isOwnerPreview={isOwnerPreviewingReception}
        onExitPreview={() => {
          const exitedToken = activeReceptionToken;
          setActiveReceptionToken(null);
          setIsOwnerPreviewingReception(false);
          const latestLinks = loadReceptionLinks();
          setReceptionLinks(latestLinks);

          // Automatically unlock Step 3 if counterparty accepted on the decision page
          const visitedLink = exitedToken
            ? latestLinks.find((l) => l.token === exitedToken)
            : undefined;
          if (visitedLink?.counterpartyDecision === 'accepted') {
            setMutualAgreedKeys((prev) => ({ ...prev, [visitedLink.candidateKey]: true }));
            const existingSession =
              prechatByKey[visitedLink.candidateKey] ||
              savedSessions.all.find((s) => s.candidateKey === visitedLink.candidateKey);
            if (existingSession) {
              setPrechatByKey((prev) => {
                const curr = prev[visitedLink.candidateKey];
                if (!curr) return prev;
                return {
                  ...prev,
                  [visitedLink.candidateKey]: { ...curr, decisionStatus: 'connected' },
                };
              });
              void savePreChatDecision(
                existingSession.intentId,
                existingSession.candidateKey,
                existingSession.sessionId,
                'connected',
                existingSession.approvedChannel || existingSession.recommendedChannel || 'email',
              ).then(() => {
                refreshSavedSessions(selectedIdea.id);
              });
            }
            showToast(
              `Mutual match unlocked with ${firstNameOf(visitedLink.candidateName)}! Double opt-in CC intro ready.`,
            );
          } else if (visitedLink?.counterpartyDecision === 'declined') {
            showToast(`${firstNameOf(visitedLink.candidateName)} passed privately — nothing was shared.`);
          }

          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            if (url.searchParams.has('reception')) {
              url.searchParams.delete('reception');
              window.history.replaceState({}, '', `${url.pathname}${url.search}`);
            }
          }
        }}
      />
    );
  }

  if (!journeyProfile) {
    return (
      <OnboardingGate
        onComplete={(profile) => {
          setJourneyProfile(profile);
          setTwinName(profile.name);
          setByokConfig(readByokConfig());
          showToast(`Meet ${profile.name}, your personal Twin.`);
        }}
      />
    );
  }

  const formatElapsed = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const latestMessage = callMessages.length > 0 ? callMessages[callMessages.length - 1] : null;
  const activeDossier = dossierByIdeaId[selectedIdea.id] || null;
  const completedPrechatCount = Object.keys(prechatByKey).length;

  const handleRunBatchPreMatchTop4 = async () => {
    if (batchSwarmRunning || !selectedIdea) return;
    const sid = huntSessionIdRef.current;
    const pool = visibleHuntedPeople.length > 0 ? visibleHuntedPeople : huntedPeople;
    const unrun = pool.filter((p) => !prechatByKey[p.key]);
    const targets = (unrun.length >= 2 ? unrun : pool).slice(0, 4);
    if (targets.length === 0) {
      showToast('No candidates loaded yet — click Expand Hunt first.');
      return;
    }

    setPrechatNeedsKeyBanner(false);
    setBatchSwarmRunning(true);
    setBatchSwarmProgress({ done: 0, total: targets.length });
    setPrechatRunningKeys((prev) => {
      const next = { ...prev };
      for (const t of targets) next[t.key] = true;
      return next;
    });

    const roomUrl = `${window.location.origin}${window.location.pathname}?idea=${encodeURIComponent(selectedIdea.id)}`;

    try {
      const activeCard = intentCardRef.current;
      const swarmRes = await runTwinBatchSwarm({
        intentId: selectedIdea.id,
        intent: activeCard.want || selectedIdea.title,
        dealGoal: activeCard.want || selectedIdea.lookingFor || selectedIdea.hook,
        myTwin: {
          name: twinName,
          ownerName: journeyProfile?.username || journeyProfile?.email?.split('@')[0] || 'Founder',
          thesis: activeDossier?.deal_thesis,
        },
        candidates: targets,
        roomUrl,
        intentCardContext: {
          want: activeCard.want,
          avoid: activeCard.avoid,
          approach: activeCard.leversToMove[0] || activeCard.successLooksLike,
        },
        onProgress: (candidateKey, result, done, total) => {
          if (huntSessionIdRef.current !== sid) return;
          setBatchSwarmProgress({ done, total });
          setPrechatRunningKeys((prev) => {
            const next = { ...prev };
            delete next[candidateKey];
            return next;
          });
          if (result.ok) {
            setPrechatByKey((prev) => ({ ...prev, [candidateKey]: result }));
            refreshSavedSessions(selectedIdea.id);
          }
        },
      });

      if (huntSessionIdRef.current !== sid) return;
      if (swarmRes.requiresApiKey) {
        setPrechatNeedsKeyBanner(true);
        showToast('Add your AI key in AI Model & Search Keys to run live Twin ↔ Twin conversations.');
      } else if (!swarmRes.ok) {
        showToast(swarmRes.error || 'Twin pre-screening failed');
      } else if (swarmRes.results.length > 0) {
        const top = swarmRes.results[0];
        refreshSavedSessions(selectedIdea.id);
        setLoungeCandidateKeys((prev) => {
          const merged = Array.from(new Set([...swarmRes.results.map((r) => r.candidateKey), ...prev]));
          return merged.slice(0, 5);
        });
        setActiveLoungeKey(top.candidateKey);
        triggerLoungeRoundReveal(top.turns.length || 4);
        setExpandedTranscriptKey(null);
        showToast(
          `${twinName} screened ${swarmRes.results.length} matches · Top fit: ${firstNameOf(top.candidateName)} (${top.mutualFitScore}/100)`,
        );
      }
    } finally {
      if (huntSessionIdRef.current === sid) {
        setBatchSwarmRunning(false);
        setBatchSwarmProgress(null);
        setPrechatRunningKeys((prev) => {
          const next = { ...prev };
          for (const t of targets) delete next[t.key];
          return next;
        });
      }
    }
  };

  const handleLaunchRoomWithHandshake = (person: PlatformPerson, prechat?: TwinPreChatResult) => {
    const handshakePrompt = prechat
      ? `Twin Handshake Brief (${twinName} ↔ ${firstNameOf(person.name)}'s Proxy Twin · ${prechat.mutualFitScore}% Mutual Fit): ${prechat.synergySummary} Objections resolved: ${prechat.objectionsResolved.join('; ')}. Let's align on our concrete 48-hour next step.`
      : undefined;
    void startCallSession(selectedIdea, [person], {
      initialUserMessage: handshakePrompt,
    });
  };

  const hasSearchApiKey = Boolean(
    byokConfig.tavilyApiKey?.trim() ||
      byokConfig.serperApiKey?.trim() ||
      byokConfig.braveApiKey?.trim(),
  );

  const sessionToPlatformPerson = (session: TwinPreChatResult): PlatformPerson => {
    const live = huntedPeople.find((p) => p.key === session.candidateKey);
    if (live) return live;
    const localF = FOUNDER_BY_KEY[session.candidateKey];
    if (localF) return founderToPlatformPerson(localF);
    return {
      key: session.candidateKey,
      name: session.candidateName,
      role: session.candidateRole || `Founder · ${session.candidateOrg}`,
      org: session.candidateOrg,
      domain: session.candidateDomain,
      avatarUrl: session.candidateAvatarUrl
        ? resolveStandalonePortraitUrl(session.candidateAvatarUrl, apiConnected)
        : '',
      bio: session.synergySummary || `${session.candidateName} at ${session.candidateOrg}`,
      twitterUrl: session.candidateTwitterUrl,
      linkedinUrl: session.candidateLinkedinUrl,
      githubUrl: session.candidateGithubUrl,
      redditUrl: session.candidateRedditUrl,
      sourcePlatform: session.candidateSourcePlatform || 'corpus',
      matchPct: session.mutualFitScore,
      passedChecks: 9,
      totalChecks: 10,
      reasons: [session.synergySummary],
      fromBackend: Boolean(session.fromBackend),
    };
  };

  const extractSharedHighlights = (
    person: PlatformPerson,
    session?: TwinPreChatResult,
  ): string[] => {
    const raw: string[] = [];
    if (session?.objectionsResolved && session.objectionsResolved.length > 0) {
      raw.push(...session.objectionsResolved);
    }
    if (session?.synergySummary) {
      raw.push(session.synergySummary);
    }
    if (person.reasons && person.reasons.length > 0) {
      raw.push(...person.reasons);
    }
    const deduped: string[] = [];
    const seen = new Set<string>();
    for (const item of raw) {
      const clean = (item || '').trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push(clean);
      if (deduped.length >= 3) break;
    }
    if (deduped.length === 0) {
      deduped.push(
        `Aligned around ${intentCard.want || selectedIdea.title}`,
        `${person.role}${person.org ? ` at ${person.org}` : ''} matches your current goal`,
      );
    }
    return deduped;
  };

  const markCandidatePassed = (candidateKey: string, passed: boolean) => {
    setPassedCandidateKeys((prev) => {
      const next = { ...prev };
      if (passed) next[candidateKey] = true;
      else delete next[candidateKey];
      writePassedCandidates(next);
      return next;
    });
  };

  const handlePassMatchSilent = async (session: TwinPreChatResult) => {
    markCandidatePassed(session.candidateKey, true);
    await savePreChatDecision(
      session.intentId,
      session.candidateKey,
      session.sessionId,
      'passed',
    );
    refreshSavedSessions(selectedIdea.id);
    // Smoothly advance activeLoungeKey to next unpassed candidate if we just passed the active spotlight
    if (activeLoungeKey === session.candidateKey) {
      const nextCandidateKey = loungeTabsPeople
        .slice(0, 3)
        .map((p) => p.key)
        .find((k) => {
          if (k === session.candidateKey) return false;
          if (passedCandidateKeys[k]) return false;
          const pc = prechatByKey[k];
          return !pc || pc.decisionStatus !== 'passed';
        });
      if (nextCandidateKey) {
        setActiveLoungeKey(nextCandidateKey);
        const nextPc = prechatByKey[nextCandidateKey];
        if (nextPc) {
          clearLoungeRevealTimers();
          setLoungeVisibleRounds(nextPc.turns.length || 4);
        }
      }
    }
    showToast(`Passed silently · ${session.candidateName} was never notified`);
  };

  const handleUndoPassMatch = async (session: TwinPreChatResult) => {
    markCandidatePassed(session.candidateKey, false);
    await savePreChatDecision(
      session.intentId,
      session.candidateKey,
      session.sessionId,
      'pending_review',
    );
    refreshSavedSessions(selectedIdea.id);
    showToast(`Restored ${session.candidateName} to your approval desk`);
  };

  const handleQuickReachAction = (
    person: PlatformPerson,
    channel: 'email' | 'x' | 'linkedin' | 'reddit',
  ) => {
    const roomUrl = `${window.location.origin}${window.location.pathname}?idea=${encodeURIComponent(selectedIdea.id)}`;
    const rec = createQuickReachConnection({
      intentId: selectedIdea.id,
      intent: selectedIdea.title,
      myTwinName: twinName,
      ownerName: journeyProfile?.username || journeyProfile?.email?.split('@')[0] || 'Founder',
      candidate: person,
      channel,
      roomUrl,
    });
    refreshSavedSessions(selectedIdea.id);
    setQuickReachOpenKey(null);
    setApprovedTraySessionId(rec.sessionId);

    if (channel === 'email') {
      const href = buildPreChatMailtoUrl(person, rec);
      window.location.href = href;
      showToast(`Opened Mail draft for ${person.name} & saved to Matched & Connected`);
    } else if (channel === 'x') {
      navigator.clipboard?.writeText(rec.warmIntroXDm);
      window.open(person.twitterUrl || huntXrayUrls.x, '_blank', 'noopener,noreferrer');
      showToast(`Copied X intro & opened ${person.name}'s X · Saved to Matched & Connected`);
    } else if (channel === 'linkedin') {
      navigator.clipboard?.writeText(rec.warmIntroLinkedinDm);
      window.open(person.linkedinUrl || huntXrayUrls.linkedin, '_blank', 'noopener,noreferrer');
      showToast(`Copied LinkedIn note & opened ${person.name}'s profile · Saved to Matched & Connected`);
    } else {
      navigator.clipboard?.writeText(rec.warmIntroRedditDm);
      window.open(person.redditUrl || huntXrayUrls.reddit, '_blank', 'noopener,noreferrer');
      showToast(`Copied Reddit DM & opened ${person.name}'s profile · Saved to Matched & Connected`);
    }
  };

  const handleEnterRoomFromSession = (session: TwinPreChatResult) => {
    const person = sessionToPlatformPerson(session);
    void savePreChatDecision(
      session.intentId,
      session.candidateKey,
      session.sessionId,
      'connected',
      session.approvedChannel || session.recommendedChannel,
    ).then(() => refreshSavedSessions(selectedIdea.id));
    handleLaunchRoomWithHandshake(person, session);
  };

  // ---------------- AI Live Filter Chips & Strategy Handlers (No Hooks Below Early Return) ----------------
  const ownerDisplayName =
    journeyProfile?.username || journeyProfile?.email?.split('@')[0] || twinName || 'Founder';

  const commitAiFilterChips = (nextChips: AiFilterChip[], toastMsg: string) => {
    aiFilterChipsRef.current = nextChips;
    setAiFilterChips(nextChips);
    const nextCard = applyAiChipsToIntentCard(intentCardRef.current, nextChips);
    setIntentCard(nextCard);
    if (huntedPeople.length > 0 && viewMode === 'results') {
      void rerankAndRefreshLounge(nextCard, latestCalibration, toastMsg, nextChips);
    } else {
      showToast(toastMsg);
    }
  };

  const handleRemoveAiChip = (chipId: string) => {
    const removed = aiFilterChips.find((c) => c.id === chipId);
    const nextChips = aiFilterChips.filter((c) => c.id !== chipId);
    commitAiFilterChips(
      nextChips,
      removed ? `Removed "${removed.label}" — updating matches` : 'Filter removed — updating matches',
    );
  };

  const handleAddSuggestedAiChip = (chip: AiSuggestedChip) => {
    if (aiFilterChips.some((c) => c.label.toLowerCase() === chip.label.toLowerCase())) return;
    const nextChips: AiFilterChip[] = [
      ...aiFilterChips,
      { id: chip.id, label: chip.label, kind: chip.kind },
    ];
    commitAiFilterChips(nextChips, `Added "${chip.label}" — re-ranking top matches`);
  };

  const handleInlineFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseUserFilterInput(inlineChipDraft);
    setInlineChipDraft('');
    setInlineChipInputOpen(false);
    if (!parsed) return;
    if (aiFilterChips.some((c) => c.label.toLowerCase() === parsed.label.toLowerCase())) {
      showToast(`"${parsed.label}" is already active`);
      return;
    }
    const nextChips = [...aiFilterChips, parsed];
    commitAiFilterChips(nextChips, `Added "${parsed.label}" — re-ranking top matches`);
  };

  const handleSaveCalibrationAndHunt = async () => {
    const verdicts = calibrationCandidates.map(({ person, isWildcard }) => {
      const entry = calibrationVerdicts[person.key];
      return {
        candidateKey: person.key,
        candidateName: person.name,
        candidateOrg: person.org,
        verdict: entry?.verdict || 'right',
        reason: entry?.verdict === 'wrong' ? entry.reason : undefined,
        isWildcard,
      };
    });
    const res = await saveCalibrationTrial(intentCard.id, verdicts);
    setLatestCalibration(res);
    setCalibrationOpen(false);

    if (huntedPeople.length > 0) {
      await rerankAndRefreshLounge(
        intentCard,
        res,
        'Calibration saved — re-ranked your top 3',
      );
      return;
    }

    showToast('Preferences saved — finding your top 3');
    launchConsumerSearch(intentCard.want, null, intentCard.want, intentCard, false);
  };

  // Decoupled from Biseoting double opt-in: selecting an opening angle NEVER marks 'approved' or sends invites!
  const handleSelectPlaybookAngle = (person: PlatformPerson, playbook: PlaybookCard) => {
    setSelectedPlaybookByKey((prev) => ({ ...prev, [person.key]: playbook.id }));
    setExpandedSkeletonId(playbook.id);
    showToast(`Selected opening angle for ${firstNameOf(person.name)}`);
  };

  // Advance spotlight cleanly to the next unpassed candidate in Top 3 (or next unpassed from pool)
  const handleAdvanceToNextMatch = (currentKey: string) => {
    const top3 = loungeTabsPeople.slice(0, 3);
    const nextInBatch = top3.find((p) => {
      if (p.key === currentKey) return false;
      const pc = prechatByKey[p.key];
      const rec = receptionByCandidateKey.get(p.key);
      return (
        !passedCandidateKeys[p.key] &&
        pc?.decisionStatus !== 'passed' &&
        rec?.counterpartyDecision !== 'declined'
      );
    });
    if (nextInBatch) {
      handleSpotlightInLounge(nextInBatch);
      return;
    }
    const nextFromPool = visibleHuntedPeople.find((p) => {
      if (p.key === currentKey) return false;
      const pc = prechatByKey[p.key];
      const rec = receptionByCandidateKey.get(p.key);
      return (
        !passedCandidateKeys[p.key] &&
        pc?.decisionStatus !== 'passed' &&
        rec?.counterpartyDecision !== 'declined'
      );
    });
    if (nextFromPool) {
      handleSpotlightInLounge(nextFromPool);
      return;
    }
    setInlineChipInputOpen(true);
    showToast('No more unreviewed matches — adjust your filter chips to expand');
  };

  // Auto-refill next 3 matches when user passes all 3 in current batch
  const handleBringInNext3Matches = async () => {
    if (!selectedIdea) return;
    const currentBatchSet = new Set(loungeTabsPeople.slice(0, 3).map((p) => p.key));
    const freshPool = visibleHuntedPeople.filter((p) => {
      if (currentBatchSet.has(p.key)) return false;
      if (passedCandidateKeys[p.key]) return false;
      const pc = prechatByKey[p.key];
      const rec = receptionByCandidateKey.get(p.key);
      if (pc?.decisionStatus === 'passed' || rec?.counterpartyDecision === 'declined') return false;
      return true;
    });

    const next3 = freshPool.slice(0, 3);
    if (next3.length === 0) {
      if (huntHasMore && !huntExpanding) {
        await handleExpandHuntMore();
      } else {
        setInlineChipInputOpen(true);
        showToast('Reached end of current pool — adjust your filter chips to widen matches');
      }
      return;
    }

    const sid = huntSessionIdRef.current;
    setLoungeCandidateKeys(next3.map((p) => p.key));
    setActiveLoungeKey(next3[0].key);
    setLoungeChatCollapsed(false);
    setSpotlightTab('lounge');
    showToast(`Brought in next ${next3.length} matches — starting Twin pre-chat`);

    const activeCard = intentCardRef.current;
    const roomUrl = `${window.location.origin}${window.location.pathname}?idea=${encodeURIComponent(selectedIdea.id)}`;
    const unscreened = next3.filter((p) => !prechatByKey[p.key]);
    if (unscreened.length === 0) {
      const firstPc = prechatByKey[next3[0].key];
      if (firstPc) triggerLoungeRoundReveal(firstPc.turns.length || 4);
      return;
    }

    setPrechatRunningKeys((prev) => {
      const next = { ...prev };
      for (const c of unscreened) next[c.key] = true;
      return next;
    });
    try {
      await runTwinBatchSwarm({
        intentId: selectedIdea.id,
        intent: activeCard.want || selectedIdea.title,
        dealGoal: activeCard.want || selectedIdea.lookingFor || selectedIdea.hook,
        myTwin: {
          name: twinName,
          ownerName: journeyProfile?.username || journeyProfile?.email?.split('@')[0] || 'Founder',
          thesis: activeDossier?.deal_thesis,
        },
        candidates: unscreened,
        roomUrl,
        intentCardContext: {
          want: activeCard.want,
          avoid: activeCard.avoid,
          approach: activeCard.leversToMove[0] || activeCard.successLooksLike,
        },
        onProgress: (candidateKey, result) => {
          if (huntSessionIdRef.current !== sid) return;
          setPrechatRunningKeys((prev) => {
            const next = { ...prev };
            delete next[candidateKey];
            return next;
          });
          if (result.ok) {
            setPrechatByKey((prev) => ({ ...prev, [candidateKey]: result }));
            refreshSavedSessions(selectedIdea.id);
            if (candidateKey === next3[0].key) {
              triggerLoungeRoundReveal(result.turns.length || 4);
            }
          }
        },
      });
    } finally {
      if (huntSessionIdRef.current === sid) {
        setPrechatRunningKeys((prev) => {
          const next = { ...prev };
          for (const c of unscreened) delete next[c.key];
          return next;
        });
      }
    }
  };

  // Direct Voice Room launcher (enters live call screen immediately)
  const handleOpenVoiceRoom = (
    specificPerson?: PlatformPerson,
    prechat?: TwinPreChatResult,
  ) => {
    const target = specificPerson || activeLoungePerson || matchedBuilders[0];
    if (target) {
      const effectivePrechat = prechat || prechatByKey[target.key];
      handleLaunchRoomWithHandshake(target, effectivePrechat);
    } else {
      void startCallSession(selectedIdea, []);
    }
  };

  // Safe exit from Voice Room back to workspace (stops active audio cleanly)
  const handleLeaveCallView = () => {
    stopAllActiveAudio();
    stopSpeechCapture();
    setDispatchPopoverOpen(false);
    setVoiceMoreMenuOpen(false);
    setCustomCallTopic(null);
    setScreenState('broadcast');
  };

  // Pull an external expert/agent or founder into the active room (or start a clean topic room if not in call)
  const handlePullPersonIntoCall = (person: PlatformPerson) => {
    if (screenState === 'call') {
      const exists = callParticipants.some((p) => p.key === person.key);
      if (exists) {
        setAddressedParticipantKey(person.key);
        showToast(`${person.name} is already in this Voice Room`);
        return;
      }
      setCallParticipants((prev) => [...prev, person]);
      setAddressedParticipantKey(person.key);
      if (person.upstreamSkillUrl) {
        void fetchUpstreamAgentSkill(person.upstreamSkillUrl).then((fetched) => {
          if (fetched.ok) {
            setRoomLoadedSkills((prev) => ({ ...prev, [person.key]: fetched }));
          }
        });
      }
      showToast(`Added ${person.name} to live Voice Room`);
      return;
    }
    const expertTopic = `Session with ${person.name}`;
    void startCallSession(
      { ...selectedIdea, title: expertTopic },
      [person],
      { customTopic: expertTopic },
    );
  };

  // Double Opt-In Step 1 -> Step 2 (Biseoting + Boardy):
  // Unified entry for Results main card, More people, and Intros -> Needs review.
  // Silently records approval + mints private decision card link + opens centered confirmation spotlight modal!
  const handleDoubleOptInApprove = async (
    person: PlatformPerson,
    recommendedPlaybook?: PlaybookCard,
    fptScore?: FitPathTimingScore,
    existingSession?: TwinPreChatResult,
  ) => {
    const resolvedFpt = fptScore || computeFitPathTiming(person, intentCard, latestCalibration);
    const resolvedPlaybook =
      recommendedPlaybook || playbooksByKey[person.key]?.playbooks?.[0];

    if (resolvedPlaybook && !ledgerBets.some((b) => b.candidateKey === person.key)) {
      const locked = await lockBet({
        intentId: intentCard.id,
        intentTitle: intentCard.want,
        candidateKey: person.key,
        candidateName: person.name,
        candidateOrg: person.org,
        playbookId: resolvedPlaybook.id,
        playbookTitle: resolvedPlaybook.title,
        lockedProbPct: resolvedPlaybook.probabilityPct,
        lockedProbRange: resolvedPlaybook.probabilityRange,
        outcomesBasisCount: resolvedPlaybook.outcomesBasisCount,
        uncertainLabel: resolvedPlaybook.uncertainLabel,
        expectedValueUsd: resolvedPlaybook.expectedValueUsd,
        checkInDate: resolvedPlaybook.checkInDate,
        factsSnapshot: {
          fit: resolvedFpt.fit.score,
          path: resolvedFpt.path.score,
          timing: resolvedFpt.timing.score,
          product: resolvedFpt.product,
        },
        clockType: 'slow_human',
      });
      setLedgerBets((prev) => [locked, ...prev]);
    }

    let resolvedSession = existingSession;
    if (existingSession) {
      await savePreChatDecision(
        existingSession.intentId,
        existingSession.candidateKey,
        existingSession.sessionId,
        'approved',
        existingSession.recommendedChannel || 'email',
      );
      refreshSavedSessions(selectedIdea.id);
    } else {
      const roomUrl = `${window.location.origin}${window.location.pathname}?idea=${encodeURIComponent(selectedIdea.id)}`;
      resolvedSession = createQuickReachConnection({
        intentId: selectedIdea.id,
        intent: intentCard.want || selectedIdea.title,
        myTwinName: twinName,
        ownerName: ownerDisplayName,
        candidate: person,
        channel: 'email',
        roomUrl,
      });
      refreshSavedSessions(selectedIdea.id);
    }

    const matchScore = Math.max(
      62,
      Math.min(99, Math.round(resolvedSession?.mutualFitScore ?? person.matchPct ?? 86)),
    );
    const existingActiveLink = receptionLinks.find(
      (r) => r.candidateKey === person.key && r.active,
    );
    const createdLink =
      existingActiveLink ||
      (await createReceptionLink({
        ownerName: ownerDisplayName,
        twinName,
        candidateKey: person.key,
        candidateName: person.name,
        candidateOrg: person.org,
        intentTitle: resolvedSession?.intent || intentCard.want || selectedIdea.title,
        matchScore,
        sharedHighlights: extractSharedHighlights(person, resolvedSession),
        ownerEmail: journeyProfile?.email,
      }));
    setReceptionLinks(loadReceptionLinks());
    if (resolvedSession?.sessionId) {
      setApprovedTraySessionId(resolvedSession.sessionId);
    }
    if (viewMode === 'intros') {
      setIntrosTab('waiting');
    }

    setOptInLinkCopied(false);
    setOptInSpotlightModal({
      person,
      session: resolvedSession,
      receptionLink: createdLink,
    });
  };

  // Pass candidate cleanly & persistently (works even if prechat session hasn't finished yet)
  const handlePassCandidate = async (
    person: PlatformPerson,
    existingSession?: TwinPreChatResult,
  ) => {
    markCandidatePassed(person.key, true);
    if (existingSession) {
      await handlePassMatchSilent(existingSession);
      return;
    }
    const nextCandidateKey = loungeTabsPeople
      .slice(0, 3)
      .map((p) => p.key)
      .find((k) => k !== person.key && !passedCandidateKeys[k]);
    if (nextCandidateKey) {
      setActiveLoungeKey(nextCandidateKey);
    }
    showToast(`Passed silently · ${person.name} was never notified`);
  };

  const ensureReceptionLinkForPerson = async (
    person: PlatformPerson,
    existingSession?: TwinPreChatResult,
  ): Promise<ReceptionLink> => {
    const existing = receptionLinks.find((r) => r.candidateKey === person.key && r.active);
    if (existing) return existing;
    const matchScore = Math.max(
      62,
      Math.min(99, Math.round(existingSession?.mutualFitScore ?? person.matchPct ?? 86)),
    );
    const link = await createReceptionLink({
      ownerName: ownerDisplayName,
      twinName,
      candidateKey: person.key,
      candidateName: person.name,
      candidateOrg: person.org,
      intentTitle: existingSession?.intent || intentCard.want || selectedIdea.title,
      matchScore,
      sharedHighlights: extractSharedHighlights(person, existingSession),
      ownerEmail: journeyProfile?.email,
    });
    setReceptionLinks(loadReceptionLinks());
    return link;
  };

  const handleCopyPrivateMatchLink = async (
    person: PlatformPerson,
    existingSession?: TwinPreChatResult,
  ) => {
    const link = await ensureReceptionLinkForPerson(person, existingSession);
    const url = buildReceptionUrl(link.token);
    void navigator.clipboard?.writeText(url).catch(() => {});
    showToast(`Copied private match card link for ${firstNameOf(person.name)}`);
  };

  const handlePreviewDecisionCard = async (
    person: PlatformPerson,
    existingSession?: TwinPreChatResult,
  ) => {
    const link = await ensureReceptionLinkForPerson(person, existingSession);
    handlePreviewReceptionToken(link.token);
  };

  const handlePreviewReceptionToken = (token: string) => {
    setIsOwnerPreviewingReception(true);
    setActiveReceptionToken(token);
  };

  const handleRevokeReceptionLink = async (token: string) => {
    const updated = await revokeReceptionLink(token);
    setReceptionLinks(updated);
    showToast('Invite link turned off');
  };

  const handleSettleBetSubmit = async (betId: string) => {
    const updated = await settleBetOutcome(betId, {
      outcomeStage: settleStage,
      outcomeReason: settleReason,
      actorType: 'human',
      auditorName: ownerDisplayName,
      outcomeNote: settleNote,
    });
    setLedgerBets(updated);
    setSettlingBetId(null);
    setSettleNote('');
    showToast('Status updated');
  };

  const handleEnsureAndSettleCandidate = async (person: PlatformPerson, existingBet?: LockedBet) => {
    if (existingBet) {
      await handleSettleBetSubmit(existingBet.betId);
      return;
    }
    const fpt = computeFitPathTiming(person, intentCard, latestCalibration);
    const created = await lockBet({
      intentId: intentCard.id,
      intentTitle: intentCard.want || selectedIdea.title,
      candidateKey: person.key,
      candidateName: person.name,
      candidateOrg: person.org,
      playbookId: selectedPlaybookByKey[person.key] || 'mutual_intro',
      playbookTitle: 'Mutual Double Opt-In Intro',
      lockedProbPct: Math.max(50, Math.min(95, person.matchPct || 80)),
      lockedProbRange: null,
      outcomesBasisCount: 0,
      expectedValueUsd: 0,
      checkInDate: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
      factsSnapshot: {
        fit: fpt.fit.score,
        path: fpt.path.score,
        timing: fpt.timing.score,
        product: fpt.product,
      },
      clockType: 'slow_human',
    });
    const updated = await settleBetOutcome(created.betId, {
      outcomeStage: settleStage,
      outcomeReason: settleReason,
      actorType: 'human',
      auditorName: ownerDisplayName,
      outcomeNote: settleNote,
    });
    setLedgerBets(updated);
    setSettlingBetId(null);
    setSettleNote('');
    showToast('Follow-up status saved');
  };

  const handleSaveMaterialItem = async (itemId: string, patch: Partial<ApprovedMaterialItem>) => {
    const now = new Date().toISOString();
    const nextItems = approvedVault.items.map((it) =>
      it.id === itemId ? { ...it, ...patch, updatedAt: now } : it,
    );
    const updatedVault = await saveApprovedMaterials(nextItems);
    setApprovedVault(updatedVault);
    setEditingMaterialId(null);
    showToast('Saved topic');
  };

  const handleAddMaterialItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMatTopic.trim() || !newMatAnswer.trim()) return;
    const now = new Date().toISOString();
    const nextItem: ApprovedMaterialItem = {
      id: `mat_${Date.now().toString(36)}`,
      topic: newMatTopic.trim(),
      approvedAnswer: newMatAnswer.trim(),
      sourceRef: newMatSource.trim() || 'Owner Brief',
      updatedAt: now,
    };
    const updatedVault = await saveApprovedMaterials([...approvedVault.items, nextItem]);
    setApprovedVault(updatedVault);
    setNewMatTopic('');
    setNewMatAnswer('');
    setNewMatSource('');
    showToast('Added topic for your Twin');
  };

  const handleDeleteMaterialItem = async (itemId: string) => {
    if (approvedVault.items.length <= 1) {
      showToast('Keep at least one topic for your Twin.');
      return;
    }
    const nextItems = approvedVault.items.filter((it) => it.id !== itemId);
    const updatedVault = await saveApprovedMaterials(nextItems);
    setApprovedVault(updatedVault);
    showToast('Removed topic');
  };

  const receptionByCandidateKey = new Map<string, ReceptionLink>();
  for (const rl of receptionLinks) {
    const prev = receptionByCandidateKey.get(rl.candidateKey);
    if (!prev || (!prev.active && rl.active) || rl.counterpartyDecision === 'accepted') {
      receptionByCandidateKey.set(rl.candidateKey, rl);
    }
  }

  const awaitingDecisionList = savedSessions.awaiting_decision;
  const matchedConnectedList = savedSessions.matched_connected;
  const mutualMatchesList = matchedConnectedList.filter((s) => {
    const rl = receptionByCandidateKey.get(s.candidateKey);
    return (
      s.decisionStatus === 'connected' ||
      Boolean(mutualAgreedKeys[s.candidateKey]) ||
      rl?.counterpartyDecision === 'accepted'
    );
  });
  const mutualMatchKeySet = new Set(mutualMatchesList.map((s) => s.candidateKey));
  const waitingOnThemList = matchedConnectedList.filter((s) => {
    if (mutualMatchKeySet.has(s.candidateKey)) return false;
    const rl = receptionByCandidateKey.get(s.candidateKey);
    if (rl?.counterpartyDecision === 'declined') return false;
    return true;
  });
  const declinedByCounterpartySessions = matchedConnectedList.filter((s) => {
    if (mutualMatchKeySet.has(s.candidateKey)) return false;
    const rl = receptionByCandidateKey.get(s.candidateKey);
    return rl?.counterpartyDecision === 'declined';
  });
  const passedIntrosList = [...savedSessions.passed, ...declinedByCounterpartySessions];
  const activeNegotiatingCount = Object.keys(prechatRunningKeys).length;
  const llmReadyForPreChat = hasConfiguredDirectLlm(byokConfig) || apiConnected;

  const getPlatformBadgeInfo = (person: PlatformPerson): { label: string; cls: string } => {
    const sp = person.sourcePlatform;
    if (sp === 'x') return { label: 'X', cls: 'is-plat-x' };
    if (sp === 'linkedin') return { label: 'LinkedIn', cls: 'is-plat-li' };
    if (sp === 'reddit') return { label: 'Reddit', cls: 'is-plat-rd' };
    if (sp === 'github') return { label: 'GitHub', cls: 'is-plat-gh' };
    return { label: 'Founders', cls: 'is-plat-graph' };
  };

  const getWarmSignalLine = (person: PlatformPerson): { glyph: string; text: string } => {
    if (person.twitterUrl && person.linkedinUrl) {
      return { glyph: '𝕏', text: 'Active on X & LinkedIn · Ready for Twin intro' };
    }
    if (person.sourcePlatform === 'x' || person.twitterUrl) {
      return { glyph: '𝕏', text: 'Active on X · Ready for Twin intro' };
    }
    if (person.sourcePlatform === 'linkedin' || person.linkedinUrl) {
      return { glyph: 'in', text: 'Verified founder · LinkedIn reachable' };
    }
    if (person.sourcePlatform === 'github' || person.githubUrl) {
      return { glyph: 'GH', text: 'Active builder on GitHub · Open-source verified' };
    }
    if (person.sourcePlatform === 'reddit' || person.redditUrl) {
      return { glyph: 'r/', text: 'Active on Reddit · Ready for Twin intro' };
    }
    return { glyph: '✦', text: 'Verified founder in network · Ready for Twin intro' };
  };

  const getSubtleRoleSuffix = (person: PlatformPerson): string => {
    const rawRole = (person.role || '').trim();
    const rawOrg = (person.org || '').trim();
    if (rawRole && rawOrg) {
      if (rawRole.toLowerCase().includes(rawOrg.toLowerCase())) return rawRole;
      return `${rawRole} at ${rawOrg}`;
    }
    return rawRole || rawOrg;
  };

  const buildPlainWhyLine = (person: PlatformPerson): string => {
    const parts: string[] = [];
    const role = getSubtleRoleSuffix(person);
    if (role) parts.push(role);
    const channels: string[] = [];
    if (person.twitterUrl || person.sourcePlatform === 'x') channels.push('X');
    if (person.linkedinUrl || person.sourcePlatform === 'linkedin') channels.push('LinkedIn');
    if (person.githubUrl || person.sourcePlatform === 'github') channels.push('GitHub');
    if (person.redditUrl || person.sourcePlatform === 'reddit') channels.push('Reddit');
    if (channels.length > 0) {
      parts.push(`Active on ${channels.slice(0, 2).join(' & ')}`);
    } else {
      parts.push('Reachable via warm intro');
    }
    return parts.join(' · ');
  };

  const formatOutcomeStageLabel = (stage?: OutcomeStage): string => {
    switch (stage) {
      case 'met':
        return 'Met';
      case 'second_meeting':
        return '2nd meeting';
      case 'written_intent':
        return 'Moving forward';
      case 'wired':
        return 'Closed';
      case 'no_response':
        return 'No reply';
      case 'declined':
        return 'Not a fit';
      default:
        return 'In progress';
    }
  };

  const homePromptChips = [
    {
      label: 'Profitable AI SaaS founders',
      ideaId: 'cashflow-saas-listing',
      query: 'profitable B2B AI SaaS founders cash-flow listing',
    },
    {
      label: 'AI infra seed investors',
      ideaId: 'seed-ai-infra-round',
      query: 'AI infrastructure seed investors $100K checks',
    },
    {
      label: 'Founding Voice AI CTO',
      ideaId: 'founding-cto-voice-ai',
      query: 'Founding CTO WebRTC real-time voice AI',
    },
    {
      label: 'Enterprise AI buyers',
      ideaId: 'enterprise-ciso-agent-auth',
      query: 'Enterprise CISO AI agent identity buyers',
    },
  ] as const;

  const homePortraitFounders = FEATURED_FOUNDERS.slice(0, 6);
  const introsTotalCount = waitingOnThemList.length + mutualMatchesList.length;
  const displayedHuntedPeople = visibleHuntedPeople.slice(0, visibleResultLimit);
  const remainingLocalCount = Math.max(0, visibleHuntedPeople.length - visibleResultLimit);
  const nonEmptySourceFilters: Array<{ id: HuntPlatformId; label: string; count?: number }> = [
    { id: 'all', label: 'All' },
    ...(platformFilterCounts.x > 0
      ? [{ id: 'x' as HuntPlatformId, label: 'X', count: platformFilterCounts.x }]
      : []),
    ...(platformFilterCounts.linkedin > 0
      ? [{ id: 'linkedin' as HuntPlatformId, label: 'LinkedIn', count: platformFilterCounts.linkedin }]
      : []),
    ...(platformFilterCounts.github > 0
      ? [{ id: 'github' as HuntPlatformId, label: 'GitHub', count: platformFilterCounts.github }]
      : []),
    ...(platformFilterCounts.reddit > 0
      ? [{ id: 'reddit' as HuntPlatformId, label: 'Reddit', count: platformFilterCounts.reddit }]
      : []),
    ...(platformFilterCounts.corpus > 0
      ? [{ id: 'corpus' as HuntPlatformId, label: 'Founders', count: platformFilterCounts.corpus }]
      : []),
  ];

  // Virtual Twin Lounge runtime flags (memos hoisted above OnboardingGate return)

  const activeLoungePrechat = activeLoungePerson ? prechatByKey[activeLoungePerson.key] : undefined;
  const isLoungeActiveNegotiating = Boolean(
    activeLoungePerson && prechatRunningKeys[activeLoungePerson.key],
  );
  const isAnyLoungeNegotiating =
    batchSwarmRunning || activeNegotiatingCount > 0 || (activeLoungePrechat && loungeVisibleRounds < activeLoungePrechat.turns.length);
  const screenedCountForIntent = Object.values(prechatByKey).filter((r) => r && r.ok).length;

  const renderEngineBadge = (session?: TwinPreChatResult) => {
    if (session?.engineMode === 'live_llm' || hasConfiguredDirectLlm(byokConfig)) {
      return <span className="tv-lounge-liveai-quiet">Live AI</span>;
    }
    return (
      <button
        type="button"
        className="tv-lounge-liveai-link"
        onClick={() => setActiveModal('models')}
        title="Connect an AI key for live Twin conversations"
      >
        Preview · Connect AI key
      </button>
    );
  };

  // Clean 3-Step Light Progress Bar (1. Search → 2. Twin Lounge → 3. Mutual Intro)
  const renderGlobalStepper = () => {
    const activeLpRec = activeLoungePerson ? receptionByCandidateKey.get(activeLoungePerson.key) : undefined;
    const activeLpPc = activeLoungePerson ? prechatByKey[activeLoungePerson.key] : undefined;
    const isActiveCandidateOptedIn = Boolean(
      activeLoungePerson &&
        (activeLpRec?.counterpartyDecision === 'accepted' ||
          activeLpPc?.decisionStatus === 'connected' ||
          activeLpPc?.decisionStatus === 'approved' ||
          Boolean(mutualAgreedKeys[activeLoungePerson.key]) ||
          Boolean(activeLpRec && activeLpRec.counterpartyDecision !== 'declined')),
    );
    const isScanning = huntScanActive || huntLoading;
    const isStep3Active = !isScanning && (isActiveCandidateOptedIn || mutualMatchesList.length > 0);
    const canJumpToIntros = introsTotalCount > 0 || awaitingDecisionList.length > 0;

    return (
      <nav className="tv-global-stepper" aria-label="Matchmaking journey steps">
        {/* Step 1: Search */}
        <button
          type="button"
          className="tv-gstep-pill is-done is-clickable"
          onClick={() => {
            setIntentAmplifierInput(intentCard.want || activeQueryLabel || '');
            setViewMode('home');
          }}
          title="Return to search"
        >
          <span className="tv-gstep-check" aria-hidden="true">✓</span>
          <span>1. Search</span>
        </button>

        <span className="tv-gstep-sep" aria-hidden="true">→</span>

        {/* Step 2: Twin Lounge */}
        <span
          className={`tv-gstep-pill ${isScanning ? 'is-live' : isStep3Active ? 'is-done' : 'is-current'}`}
          aria-current={!isStep3Active ? 'step' : undefined}
        >
          {isScanning ? (
            <span className="tv-gstep-dot is-pulsing" aria-hidden="true" />
          ) : isStep3Active ? (
            <span className="tv-gstep-check" aria-hidden="true">✓</span>
          ) : (
            <span className={`tv-gstep-dot ${isAnyLoungeNegotiating ? 'is-pulsing' : 'is-light'}`} aria-hidden="true" />
          )}
          <span>{isScanning ? '2. Scanning…' : '2. Twin Lounge'}</span>
        </span>

        <span className="tv-gstep-sep" aria-hidden="true">→</span>

        {/* Step 3: Mutual Intro */}
        <button
          type="button"
          className={`tv-gstep-pill is-clickable ${isStep3Active ? 'is-optin-live' : canJumpToIntros ? 'is-ready' : 'is-upcoming'}`}
          aria-current={isStep3Active ? 'step' : undefined}
          onClick={() => {
            if (canJumpToIntros) {
              setIntrosTab(
                mutualMatchesList.length > 0
                  ? 'mutual'
                  : waitingOnThemList.length > 0
                    ? 'waiting'
                    : 'review',
              );
              setViewMode('intros');
            } else {
              const doiEl = document.querySelector('.tv-doi-panel');
              doiEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }}
        >
          {isStep3Active && <span className="tv-gstep-dot is-emerald" aria-hidden="true" />}
          <span>3. Mutual Intro</span>
        </button>
      </nav>
    );
  };

  const webrtcLabel = formatWebRtcLabel(webrtcState);
  const wqtTooltip = worldModelSummary
    ? `Compiled W(q,t) · ${worldModelSummary.entity_count} entities · ${worldModelSummary.relation_count} relations · Ω v${worldModelSummary.omega_version || '1.0'} · ${worldManifestHash}`
    : worldManifestHash;

  // Honest Outreach Capsule + Popover (never claims unsent emails were sent!)
  const renderOutreachCapsule = (placement: 'call' | 'broadcast') => {
    if (dispatchState.status === 'idle') return null;
    const anySent = isEmailActuallySent(dispatchState.deliveryStatus);
    return (
      <div className={`tv-dispatch-wrap is-${placement}`}>
        <button
          type="button"
          className={`tv-dispatch-capsule ${anySent ? 'is-sent' : 'is-queued'}`}
          onClick={() => setDispatchPopoverOpen((o) => !o)}
          title={
            anySent
              ? 'Email outreach dispatched — inspect reachability & copy'
              : 'Queued locally — configure RESEND_API_KEY or SMTP_HOST for live email sending, or copy invite manually'
          }
        >
          {dispatchState.status === 'sending' ? (
            <>
              <span className="tv-micro-spinner" aria-hidden="true" />
              <span>Preparing multi-channel outreach…</span>
            </>
          ) : (
            <>
              <span className={anySent ? 'tv-dot-live' : 'tv-dot-muted'} />
              <IconMail size={12} />
              <span>{formatOutreachCapsuleText(dispatchState)}</span>
            </>
          )}
        </button>

        {dispatchPopoverOpen && dispatchState.status === 'done' && (
          <div className="tv-dispatch-popover" role="dialog" aria-label="Outreach Progress Details">
            <div className="tv-dispatch-pop-head">
              <div className="tv-row-between">
                <strong>Outreach Reachability &amp; Invites</strong>
                <button
                  type="button"
                  className="tv-icon-btn"
                  onClick={() => setDispatchPopoverOpen(false)}
                  aria-label="Close outreach details"
                >
                  <IconX size={12} />
                </button>
              </div>
              <div className="tv-dispatch-subject">
                {anySent
                  ? 'Live email dispatched. You will receive an incoming call notification as soon as they accept.'
                  : 'Ready to send directly via your Mail app, X, or LinkedIn — or click AI Evolve Copy to sharpen the pitch with your connected LLM.'}
              </div>
            </div>

            <div className="tv-dispatch-recipients">
              {dispatchState.dispatched.map((item, idx) => {
                const activeTab: InviteChannelKey =
                  dispatchCopyTabByIdx[idx] || item.best_channel || 'email';
                const topChannel = item.channels[0];
                const previewText =
                  activeTab === 'x'
                    ? item.x_dm
                    : activeTab === 'linkedin'
                      ? item.linkedin_dm
                      : `Subject: ${item.subject}\n\n${item.body_preview}`;
                const isConfirming = confirmingInviteId === item.invite_id;
                const isEvolving = evolvingInviteId === item.invite_id;
                const itemSent = isEmailActuallySent(item.delivery_status);
                const roundBadge = item.evolutionRound && item.evolutionRound > 1 ? `v${item.evolutionRound}` : null;
                return (
                  <div key={`${item.email || item.name}-${idx}`} className="tv-dispatch-card">
                    <div className="tv-dispatch-row-head">
                      <div>
                        <div className="tv-dispatch-name">
                          <strong>{item.name}</strong>
                          {item.org && <span>{item.org}</span>}
                          <span className={itemSent ? 'tv-verified-pill' : 'tv-queued-pill'}>
                            {itemSent ? 'Email sent' : 'Ready to send'}
                          </span>
                          {roundBadge && (
                            <span className="tv-mono-pill">
                              {item.llmEvolved ? `AI ${roundBadge}` : roundBadge}
                            </span>
                          )}
                        </div>
                        <div className="tv-dispatch-email">
                          {item.email || 'Direct mailto draft (fill recipient in Mail app)'}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-xs"
                        disabled={isConfirming}
                        onClick={() => void handleSimulateInviteAccepted(item)}
                        title="Test incoming call notification when recipient accepts"
                      >
                        <IconPhone size={11} />
                        <span>{isConfirming ? 'Ringing…' : 'Simulate Ring'}</span>
                      </button>
                    </div>

                    {item.channels.length > 0 && (
                      <div className="tv-reach-list">
                        {item.channels.map((ch) => {
                          const isBest = ch.channel === item.best_channel;
                          const isEmail = ch.channel === 'email';
                          return (
                            <div
                              key={ch.channel}
                              className={`tv-reach-row ${isBest ? 'is-best' : ''} ${!ch.available ? 'is-dim' : ''}`}
                            >
                              <div className="tv-reach-meta">
                                <span className="tv-reach-label">
                                  {ch.label} · <strong>{ch.reach_rate_pct}%</strong>
                                </span>
                                <span className="tv-reach-tag">
                                  {isBest
                                    ? 'Best'
                                    : isEmail
                                      ? itemSent
                                        ? 'Sent'
                                        : 'Queued'
                                      : ch.available
                                        ? 'Ready'
                                        : 'No handle'}
                                </span>
                              </div>
                              <div className="tv-reach-track" aria-hidden="true">
                                <div
                                  className="tv-reach-fill"
                                  style={{ width: `${Math.max(4, ch.reach_rate_pct)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                        {topChannel?.rationale && (
                          <p className="tv-reach-rationale">{topChannel.rationale}</p>
                        )}
                      </div>
                    )}

                    <div className="tv-copy-pack">
                      <div className="tv-copy-pack-top">
                        <div className="tv-copy-tabs" role="tablist">
                          {([
                            ['email', 'Email'],
                            ['x', 'X DM'],
                            ['linkedin', 'LinkedIn'],
                          ] as const).map(([tabKey, label]) => (
                            <button
                              key={tabKey}
                              type="button"
                              role="tab"
                              aria-selected={activeTab === tabKey}
                              className={`tv-copy-tab ${activeTab === tabKey ? 'is-active' : ''}`}
                              onClick={() =>
                                setDispatchCopyTabByIdx((prev) => ({
                                  ...prev,
                                  [idx]: tabKey,
                                }))
                              }
                            >
                              {label}
                            </button>
                          ))}
                        </div>

                        <div className="tv-copy-actions">
                          {item.mailto_url && (
                            <a
                              className="tv-btn-primary tv-btn-xs"
                              href={item.mailto_url}
                              title="Open macOS Mail / Gmail / Outlook with pre-filled subject, body & room link"
                            >
                              <IconMail size={11} />
                              <span>Open Mail App</span>
                            </a>
                          )}
                          <button
                            type="button"
                            className="tv-btn-ghost tv-btn-xs"
                            disabled={isEvolving}
                            onClick={() => void handleEvolveOutreachCopy(item, idx)}
                            title="Use your connected LLM to evolve higher-conversion outreach copy"
                          >
                            <IconZap size={11} />
                            <span>{isEvolving ? 'Evolving…' : 'AI Evolve Copy'}</span>
                          </button>
                          <button
                            type="button"
                            className="tv-btn-ghost tv-btn-xs"
                            onClick={() => {
                              navigator.clipboard?.writeText(previewText);
                              showToast(
                                `Copied ${activeTab === 'x' ? 'X DM' : activeTab === 'linkedin' ? 'LinkedIn' : 'Email'} invite copy`,
                              );
                            }}
                          >
                            <IconCopy size={11} />
                            <span>Copy Email</span>
                          </button>
                          {item.x_url && (
                            <a
                              className="tv-dispatch-ext-link"
                              href={item.x_url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Open X
                            </a>
                          )}
                          {item.linkedin_url && (
                            <a
                              className="tv-dispatch-ext-link"
                              href={item.linkedin_url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Open LinkedIn
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="tv-copy-preview">{previewText}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="tv-dispatch-link-box">
              <code>{dispatchState.inviteUrl}</code>
              <button
                type="button"
                className="tv-btn-ghost tv-btn-xs"
                onClick={() => {
                  navigator.clipboard?.writeText(dispatchState.inviteUrl);
                  showToast('Copied encrypted room invite link');
                }}
              >
                <IconCopy size={11} />
                <span>Copy Link</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="tv-root" data-tone="porcelain">
      {/* Dynamic Island Top Incoming Call Pill */}
      <IncomingCallModal
        call={incomingCall}
        onAccept={(c) => void handleAcceptIncoming(c)}
        onDecline={(c) => void handleDeclineIncoming(c)}
      />

      {/* Global Drag-to-Drop Reticle */}
      {dragState.active && (
        <div className="tv-drag-reticle" style={{ left: dragState.x, top: dragState.y }}>
          {dragState.draggedPerson ? (
            <div className="tv-drag-reticle-avatar">
              <img src={dragState.draggedPerson.avatarUrl} alt={dragState.draggedPerson.name} />
            </div>
          ) : (
            <span className="tv-drag-reticle-ring" />
          )}
          <span className="tv-drag-reticle-label">
            {dragState.targetIdeaId
              ? `Drop to Call${dragState.draggedPerson ? ` · ${dragState.draggedPerson.short}` : ''}`
              : 'Drop onto any Idea'}
          </span>
        </div>
      )}

      {/* Full-Bleed Warm Editorial App Shell */}
      <div className="tv-chassis">
        {/* ======================== ULTRA-MINIMAL CONSUMER TOPBAR (64px · Hidden in Immersive Voice Room) ======================== */}
        {screenState !== 'call' && (
          <header className="tv-topbar tv-c-topbar">
            <button
              type="button"
              className="tv-brand-btn tv-c-brand"
              onClick={() => {
                setScreenState('broadcast');
                setViewMode('home');
                setProfileMenuOpen(false);
                setOpenWebMenuOpen(false);
              }}
              title="LokaChat Home"
            >
              <LokaBrandMark size={22} />
              <span className="tv-brand-name">LokaChat</span>
            </button>

            <div className="tv-c-top-right">
              {viewMode !== 'home' && (
                <button
                  type="button"
                  className="tv-c-top-link tv-c-hide-mobile"
                  onClick={() => {
                    setScreenState('broadcast');
                    setViewMode('home');
                    setIntentAmplifierInput('');
                    setProfileMenuOpen(false);
                    setOpenWebMenuOpen(false);
                  }}
                >
                  New search
                </button>
              )}

              {(() => {
                const introsBadgeCount =
                  awaitingDecisionList.length + waitingOnThemList.length + mutualMatchesList.length;
                const isIntrosActive = screenState === 'broadcast' && viewMode === 'intros';
                return (
                  <button
                    type="button"
                    className={`${introsBadgeCount > 0 ? 'tv-c-intros-pill' : 'tv-c-top-link'} ${isIntrosActive ? 'is-active' : ''}`}
                    onClick={() => {
                      setScreenState('broadcast');
                      setViewMode('intros');
                      setReceptionLinks(loadReceptionLinks());
                      if (mutualMatchesList.length > 0 && awaitingDecisionList.length === 0 && waitingOnThemList.length === 0) {
                        setIntrosTab('mutual');
                      } else if (awaitingDecisionList.length > 0 && waitingOnThemList.length === 0) {
                        setIntrosTab('review');
                      } else if (waitingOnThemList.length > 0) {
                        setIntrosTab('waiting');
                      } else {
                        setIntrosTab('review');
                      }
                      setProfileMenuOpen(false);
                      setOpenWebMenuOpen(false);
                    }}
                  >
                    {introsBadgeCount > 0 && <span className="tv-c-intros-dot" aria-hidden="true" />}
                    <span>Intros</span>
                    {introsBadgeCount > 0 && (
                      <span className="tv-c-intros-count">{introsBadgeCount}</span>
                    )}
                  </button>
                );
              })()}

              <button
                type="button"
                className="tv-c-top-link tv-c-hide-mobile"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setOpenWebMenuOpen(false);
                  handleOpenVoiceRoom(activeLoungePerson || matchedBuilders[0] || undefined);
                }}
                title="Enter live Voice Room"
              >
                Voice Room
              </button>

              <button
                type="button"
                className={`tv-c-top-link tv-c-hide-mobile ${activeModal === 'directory' ? 'is-active' : ''}`}
                onClick={() => {
                  setProfileMenuOpen(false);
                  setOpenWebMenuOpen(false);
                  setActiveModal('directory');
                }}
                title="Browse 46 external experts & agents"
              >
                <span>Experts</span>
                <span className="tv-c-nav-num">· 46</span>
              </button>

              <span className="tv-c-top-divider tv-c-hide-mobile" aria-hidden="true" />

              <div className="tv-c-menu-wrap" ref={profileMenuRef}>
                <button
                  type="button"
                  className={`tv-c-avatar-pill ${profileMenuOpen ? 'is-open' : ''}`}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => {
                    setProfileMenuOpen((open) => !open);
                    setOpenWebMenuOpen(false);
                  }}
                >
                  <span className="tv-c-avatar-mono">{twinName.slice(0, 2).toUpperCase()}</span>
                  <span className="tv-c-avatar-sep" aria-hidden="true">·</span>
                  <span className="tv-c-avatar-name">{twinName}</span>
                </button>

                {profileMenuOpen && (
                  <div className="tv-c-popover" role="menu" aria-label="Account and settings">
                    <div className="tv-c-popover-head">
                      <strong>{twinName}</strong>
                      <span>{journeyProfile?.email || 'Verified member'}</span>
                    </div>

                    <button
                      type="button"
                      role="menuitem"
                      className="tv-c-popover-item"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setScreenState('broadcast');
                        setViewMode('intros');
                        setIntrosTab('brief');
                        setReceptionLinks(loadReceptionLinks());
                      }}
                    >
                      <IconShield size={14} />
                      <span>Twin Reception Brief</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      className="tv-c-popover-item"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        openTwinCenter('training');
                      }}
                    >
                      <IconBook size={14} />
                      <span>Twin Memory ({trainingEntries.length})</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      className="tv-c-popover-item"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setActiveModal('nostr');
                      }}
                    >
                      <IconLock size={14} />
                      <span>Privacy &amp; Encryption</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      className="tv-c-popover-item"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setActiveModal('models');
                      }}
                    >
                      <IconZap size={14} />
                      <span>AI Models &amp; Keys</span>
                      {llmReadyForPreChat ? (
                        <span className="tv-c-menu-dot" aria-label="Ready" />
                      ) : (
                        <span className="tv-c-menu-badge">Setup</span>
                      )}
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      className="tv-c-popover-item"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        openTwinCenter('profile');
                      }}
                    >
                      <IconSettings size={14} />
                      <span>Account &amp; Profile</span>
                    </button>

                    <div className="tv-c-popover-sep" role="separator" />

                    <button
                      type="button"
                      role="menuitem"
                      className="tv-c-popover-item is-danger"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        handleSignOutSetup();
                      }}
                    >
                      <IconX size={14} />
                      <span>Sign out</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>
        )}

        {/* ======================== FULL-BLEED CONSUMER CANVAS ======================== */}
        <div className="tv-body">
          <section className="tv-screen">
            {/* ================= CONSUMER WORKSPACE (HOME / RESULTS / INTROS) ================= */}
            {screenState === 'broadcast' && (
              <div className="tv-c-stage">
                {/* -------- STEP 1: PURE ONE-SCREEN HOME CANVAS (Boardy × Happenstance) -------- */}
                {viewMode === 'home' && (
                  <div className="tv-c-home">
                    <div className="tv-c-home-inner">
                      <div className="tv-c-avatar-stack" aria-hidden="true">
                        {homePortraitFounders.map((founder) => (
                          <div key={founder.key} className="tv-c-stack-avatar">
                            <img
                              src={resolveStandalonePortraitUrl(founder.avatarUrl, apiConnected)}
                              alt={founder.name}
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
                            />
                            <span>{founder.initials}</span>
                          </div>
                        ))}
                      </div>

                      <h1 className="tv-c-home-title">Who do you want to meet?</h1>

                      <p className="tv-c-home-sub">
                        Tell {twinName} who you need — {twinName} scans 5 sources, pre-chats with their Twin, and only introduces once you both say yes.
                      </p>

                      <form className="tv-c-home-pill" onSubmit={handleHomeIntentSubmit}>
                        <button
                          type="button"
                          className={`tv-c-mic-btn ${micListening ? 'is-live' : ''}`}
                          onClick={handleToggleMic}
                          title={micListening ? 'Stop voice input' : `Speak to ${twinName}`}
                          aria-label={micListening ? 'Stop voice input' : 'Start voice input'}
                        >
                          {micListening ? <IconMic size={16} /> : <IconMicOff size={16} />}
                        </button>

                        <input
                          type="text"
                          className="tv-c-home-input"
                          placeholder="Connect me with profitable AI SaaS founders or seed investors…"
                          value={intentAmplifierInput}
                          onChange={(e) => setIntentAmplifierInput(e.target.value)}
                          autoFocus
                        />

                        <button type="submit" className="tv-c-find-btn">
                          <span>Find matches</span>
                          <IconArrowRight size={14} />
                        </button>
                      </form>

                      <div className="tv-c-prompt-chips" role="group" aria-label="Suggested searches">
                        {homePromptChips.map((chip) => (
                          <button
                            key={chip.label}
                            type="button"
                            className="tv-c-prompt-chip"
                            onClick={() => handleQuickPresetHunt(chip)}
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>

                      {/* Quiet Studio Capabilities Bar — Linear SVG icons, zero crypto hashes */}
                      <nav className="tv-c-cap-bar" aria-label="Studio capabilities">
                        <button
                          type="button"
                          className="tv-c-cap-pill"
                          onClick={() =>
                            handleOpenVoiceRoom(activeLoungePerson || matchedBuilders[0] || undefined)
                          }
                        >
                          <IconMic size={13} />
                          <span>Voice Room</span>
                        </button>
                        <button
                          type="button"
                          className="tv-c-cap-pill"
                          onClick={() => setActiveModal('directory')}
                        >
                          <IconSpark size={13} />
                          <span>46 Experts</span>
                        </button>
                        <button
                          type="button"
                          className="tv-c-cap-pill"
                          onClick={() => openTwinCenter('training')}
                        >
                          <IconBook size={13} />
                          <span>Twin Memory · {trainingEntries.length}</span>
                        </button>
                        <button
                          type="button"
                          className="tv-c-cap-pill"
                          onClick={() => setActiveModal('nostr')}
                          title="Private end-to-end encrypted vault"
                        >
                          <IconLock size={13} />
                          <span>Nostr E2E</span>
                        </button>
                      </nav>

                      {hasSearched && activeQueryLabel && (
                        <button
                          type="button"
                          className="tv-c-resume-link"
                          onClick={() => setViewMode('results')}
                        >
                          <span>Return to “{activeQueryLabel.slice(0, 44)}”</span>
                          <IconArrowRight size={12.5} />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* -------- RESULTS THREAD: LIVE INTENT STRIP + VIRTUAL TWIN LOUNGE + DOUBLE OPT-IN -------- */}
                {viewMode === 'results' && (
                  <div className="tv-c-results-wrap">
                    <div className="tv-c-results-scroll" ref={resultsScrollRef}>
                      <div className="tv-c-results-col">
                        {/* 1. Light 3-Step Global Progress Bar */}
                        {renderGlobalStepper()}

                        {/* 1.5. Sleek 36px Micro-Scan Strip on Follow-Up / Secondary Searches (never unmounts results) */}
                        {followUpScanning && (
                          <div className="tv-rescan-bar" role="status" aria-live="polite">
                            <span className="tv-micro-spinner" aria-hidden="true" />
                            <span>{twinName} is refining matches…</span>
                          </div>
                        )}

                        {/* 2. Right-Aligned Obsidian User Prompt Bubble */}
                        <div className="tv-c-prompt-row">
                          <div className="tv-c-prompt-bubble">
                            {activeQueryLabel || selectedIdea.title}
                          </div>
                        </div>

                        {/* 2.2. Happenstance-Style AI Live Filter Chips Bar (Zero Drawer Clutter, Real-Time Funnel + Re-Rank) */}
                        <section className="tv-ai-chips-bar" aria-label="AI live search filters">
                          <div className="tv-ai-chips-flow">
                            <span
                              className="tv-ai-funnel-pill"
                              title="Live funnel: total network scanned → active filter matches → Top 3"
                            >
                              <span className="tv-ai-funnel-star" aria-hidden="true">✦</span>
                              <span>
                                {corpusCount.toLocaleString()} → <strong>{funnelMatchedCount}</strong> → Top{' '}
                                {Math.min(3, loungeTabsPeople.length)}
                              </span>
                              {rerankingIntent && (
                                <span className="tv-micro-spinner" aria-hidden="true" />
                              )}
                            </span>

                            {aiFilterChips.map((chip) => (
                              <span
                                key={chip.id}
                                className={`tv-ai-chip ${chip.kind === 'exclude' ? 'is-exclude' : 'is-include'}`}
                              >
                                <span className="tv-ai-chip-glyph" aria-hidden="true">
                                  {chip.kind === 'exclude' ? '⊘' : '✦'}
                                </span>
                                <span className="tv-ai-chip-label">{chip.label}</span>
                                <button
                                  type="button"
                                  className="tv-ai-chip-del"
                                  onClick={() => handleRemoveAiChip(chip.id)}
                                  aria-label={`Remove ${chip.label}`}
                                  title={`Remove ${chip.label}`}
                                >
                                  ×
                                </button>
                              </span>
                            ))}

                            {aiSuggestedChips.map((sug) => (
                              <button
                                key={sug.id}
                                type="button"
                                className="tv-ai-chip-suggest"
                                disabled={rerankingIntent}
                                onClick={() => handleAddSuggestedAiChip(sug)}
                                title={`Click to add "${sug.label}" and re-rank`}
                              >
                                <span className="tv-ai-chip-spark" aria-hidden="true">✨</span>
                                <span>+ {sug.label}</span>
                              </button>
                            ))}

                            {inlineChipInputOpen ? (
                              <form
                                className="tv-ai-inline-filter-form"
                                onSubmit={handleInlineFilterSubmit}
                              >
                                <input
                                  ref={inlineChipInputRef}
                                  type="text"
                                  className="tv-ai-inline-filter-input"
                                  value={inlineChipDraft}
                                  onChange={(e) => setInlineChipDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Escape') {
                                      setInlineChipInputOpen(false);
                                      setInlineChipDraft('');
                                    }
                                  }}
                                  onBlur={() => {
                                    if (!inlineChipDraft.trim()) {
                                      setInlineChipInputOpen(false);
                                    }
                                  }}
                                  placeholder='e.g. Series A or no agencies'
                                  aria-label="Add filter chip"
                                />
                                <button type="submit" className="tv-ai-inline-filter-go">
                                  Add
                                </button>
                              </form>
                            ) : (
                              <button
                                type="button"
                                className="tv-ai-chip-add"
                                onClick={() => setInlineChipInputOpen(true)}
                              >
                                + Filter
                              </button>
                            )}

                            <button
                              type="button"
                              className={`tv-ai-check-btn ${latestCalibration ? 'is-active' : ''}`}
                              onClick={() => setCalibrationOpen(true)}
                            >
                              {latestCalibration ? 'Calibrated ✓' : '5-person check'}
                            </button>
                          </div>
                        </section>

                        {/* 2.5. Crisp 1.35s Warm-Grey 100x Web Scan Card — First Search Only */}
                        {(huntScanActive || huntLoading) && (() => {
                          const scanLogItems = [
                            'Checking founder graph & X/LinkedIn profiles…',
                            'Scanning GitHub builders & public signals…',
                            'Ranking top matches against your brief…',
                            'Opening private Virtual Twin Lounge…',
                            'Preparing 4-round Twin pre-chat…',
                          ];
                          const scanPlatformCapsules = [
                            { id: 'x', label: 'X' },
                            { id: 'linkedin', label: 'LinkedIn' },
                            { id: 'reddit', label: 'Reddit' },
                            { id: 'github', label: 'GitHub' },
                            { id: 'corpus', label: `${corpusCount.toLocaleString()} Founders` },
                          ];
                          const clampedStep = Math.min(huntScanStep, scanLogItems.length);
                          const progressPct = Math.min(100, Math.round(((clampedStep + 0.4) / scanLogItems.length) * 100));

                          return (
                            <section
                              className="tv-scan-card"
                              role="status"
                              aria-live="polite"
                              aria-label="Scanning open web and curated founder directory"
                            >
                              <div className="tv-scan-head">
                                <div className="tv-scan-head-left">
                                  <span className="tv-scan-pulse-dot" aria-hidden="true" />
                                  <strong className="tv-scan-title">
                                    {twinName} is running a 100x live scan across 5 sources…
                                  </strong>
                                </div>
                                <span className="tv-scan-step-counter">
                                  {Math.min(clampedStep + 1, scanLogItems.length)} / {scanLogItems.length}
                                </span>
                              </div>

                              <div className="tv-scan-progress-track" aria-hidden="true">
                                <div
                                  className="tv-scan-progress-fill"
                                  style={{ width: `${progressPct}%` }}
                                />
                              </div>

                              <div className="tv-scan-log-window">
                                <div
                                  className="tv-scan-log-rail"
                                  style={{
                                    transform: `translateY(-${Math.max(0, Math.min(clampedStep, scanLogItems.length - 1) - 1) * 30}px)`,
                                  }}
                                >
                                  {scanLogItems.map((line, idx) => {
                                    const isDone = idx < clampedStep;
                                    const isCurrent = idx === clampedStep || (clampedStep >= scanLogItems.length && idx === scanLogItems.length - 1);
                                    const isUpcoming = idx > clampedStep;
                                    return (
                                      <div
                                        key={line}
                                        className={`tv-scan-log-row ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''} ${isUpcoming ? 'is-upcoming' : ''}`}
                                      >
                                        <span className="tv-scan-row-marker" aria-hidden="true">
                                          {isDone ? '✓' : isCurrent ? '•' : '·'}
                                        </span>
                                        <span className="tv-scan-row-text">{line}</span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="tv-scan-platforms" aria-label="Source scan progress">
                                {scanPlatformCapsules.map((plat, idx) => {
                                  const isDone = idx < clampedStep;
                                  const isCurrent = idx === clampedStep;
                                  return (
                                    <span
                                      key={plat.id}
                                      className={`tv-scan-plat-pill ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
                                    >
                                      {isDone ? (
                                        <span className="tv-scan-plat-check" aria-hidden="true">✓</span>
                                      ) : isCurrent ? (
                                        <span className="tv-scan-plat-dot" aria-hidden="true" />
                                      ) : null}
                                      <span>{plat.label}</span>
                                    </span>
                                  );
                                })}
                              </div>
                            </section>
                          );
                        })()}

                        {/* 3. THE CENTERPIECE: Virtual Twin Lounge (4-Round Deep-Chat + 4D 100-Point Scorecard + Double Opt-In) */}
                        {!huntScanActive && !huntLoading && activeLoungePerson && (() => {
                          const lp = activeLoungePerson;
                          const lpc = activeLoungePrechat;
                          const lDecision = lpc?.decisionStatus;
                          const lTotalTurns = lpc?.turns.length || 4;
                          const lShownCount = Math.min(loungeVisibleRounds, lTotalTurns);
                          const lVisibleTurns = lpc ? lpc.turns.slice(0, lShownCount) : [];
                          const lRevealing = Boolean(lpc && lShownCount < lTotalTurns);
                          const lNextSpeaker =
                            lpc && lpc.turns[lShownCount]
                              ? lpc.turns[lShownCount].speakerName
                              : `${firstNameOf(lp.name)}'s Twin`;

                          const pbPack = playbooksByKey[lp.key];
                          const fptScore = pbPack?.score || computeFitPathTiming(lp, intentCard, latestCalibration);
                          const rawPlaybooks = pbPack?.playbooks || [];
                          const sortedPlaybooks = [...rawPlaybooks].sort((a, b) =>
                            playbookSort === 'ev'
                              ? b.expectedWeightedUsd - a.expectedWeightedUsd
                              : b.probabilityPct - a.probabilityPct,
                          );
                          const selectedAngleId = selectedPlaybookByKey[lp.key];
                          const preferredPlaybook =
                            sortedPlaybooks.find((pb) => pb.id === selectedAngleId) || sortedPlaybooks[0];
                          const linkedReception =
                            receptionLinks.find((r) => r.candidateKey === lp.key && r.active) ||
                            receptionLinks.find((r) => r.candidateKey === lp.key);
                          const precisionTop3Tabs = loungeTabsPeople.slice(0, 3);
                          const sharedHighlightsForLp = extractSharedHighlights(lp, lpc);

                          const allBatchPassed =
                            precisionTop3Tabs.length > 0 &&
                            precisionTop3Tabs.every((p) => {
                              const pc = prechatByKey[p.key];
                              const rec = receptionByCandidateKey.get(p.key);
                              return (
                                Boolean(passedCandidateKeys[p.key]) ||
                                pc?.decisionStatus === 'passed' ||
                                rec?.counterpartyDecision === 'declined'
                              );
                            });

                          if (allBatchPassed) {
                            return (
                              <section
                                ref={loungeCardRef}
                                className="tv-lounge-card tv-lounge-batch-empty"
                                aria-label="All matches in batch passed"
                              >
                                <div className="tv-lounge-batch-empty-inner">
                                  <div className="tv-c-empty-orb">{twinName.slice(0, 2).toUpperCase()}</div>
                                  <h3>You passed on this batch of 3</h3>
                                  <p>
                                    None of them were notified and your details stayed private. Bring in the next 3 matches or refine your brief.
                                  </p>
                                  <div className="tv-lounge-batch-empty-actions">
                                    <button
                                      type="button"
                                      className="tv-c-obsidian-btn"
                                      onClick={() => void handleBringInNext3Matches()}
                                    >
                                      <span>Bring in next 3 matches</span>
                                      <IconArrowRight size={13.5} />
                                    </button>
                                    <button
                                      type="button"
                                      className="tv-c-hairline-btn"
                                      onClick={() => {
                                        setInlineChipInputOpen(true);
                                        resultsScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                                      }}
                                    >
                                      <span>Adjust filters</span>
                                    </button>
                                  </div>
                                </div>
                              </section>
                            );
                          }

                          // Compact 4-Dimension Micro-Metrics (single crisp row inside Hero)
                          const totalScore = Math.max(
                            62,
                            Math.min(99, Math.round(lpc?.mutualFitScore ?? lp.matchPct ?? 86)),
                          );
                          const rawDims = lpc?.dimensions;
                          const scoreDimensions = [
                            {
                              id: 'domain',
                              label: 'Domain',
                              value: Math.max(55, Math.min(99, Math.round(rawDims?.domainFit ?? Math.min(98, totalScore + 3)))),
                            },
                            {
                              id: 'stage',
                              label: 'Stage',
                              value: Math.max(55, Math.min(99, Math.round(rawDims?.stageAlignment ?? Math.max(68, totalScore - 2)))),
                            },
                            {
                              id: 'urgency',
                              label: 'Timing',
                              value: Math.max(55, Math.min(99, Math.round(rawDims?.dealUrgency ?? Math.max(66, totalScore - 4)))),
                            },
                            {
                              id: 'warmPath',
                              label: 'Path',
                              value: Math.max(55, Math.min(99, Math.round(rawDims?.warmPath ?? Math.max(64, totalScore - 1)))),
                            },
                          ];
                          const compactHighlights = extractCompactHighlightPills(lp, lpc);
                          const aiOneLineInsight =
                            lpc?.synergySummary?.trim() || buildPlainWhyLine(lp);

                          // Clear 3-State Biseoting + Boardy Double Opt-In Machine
                          const isCounterpartyDeclined =
                            linkedReception?.counterpartyDecision === 'declined';
                          const isMutualAgreed = Boolean(
                            linkedReception?.counterpartyDecision === 'accepted' ||
                              lDecision === 'connected' ||
                              mutualAgreedKeys[lp.key],
                          );
                          const isUserApproved = Boolean(
                            !isMutualAgreed &&
                              !isCounterpartyDeclined &&
                              (lDecision === 'approved' || Boolean(linkedReception)),
                          );
                          const isPassed = Boolean(
                            !isMutualAgreed &&
                              !isUserApproved &&
                              !isCounterpartyDeclined &&
                              (lDecision === 'passed' || Boolean(passedCandidateKeys[lp.key])),
                          );
                          const lpFirstName = firstNameOf(lp.name);

                          // Boardy-style dual-CC warm intro (only surfaced in Step 3 after mutual opt-in!)
                          const ccIntroSeed = {
                            ownerName: ownerDisplayName,
                            candidateName: lp.name,
                            intentTitle: linkedReception?.intentTitle || intentCard.want || selectedIdea.title,
                            sharedHighlights: linkedReception?.sharedHighlights || sharedHighlightsForLp,
                            ownerEmail: linkedReception?.ownerEmail || journeyProfile?.email,
                            candidateEmail: linkedReception?.candidateEmail,
                            ccIntroSubject: linkedReception?.ccIntroSubject,
                            ccIntroBody: linkedReception?.ccIntroBody,
                          };
                          const generatedCc = buildBoardyCcIntro(ccIntroSeed);
                          const ccIntroSubject = ccIntroSeed.ccIntroSubject || generatedCc.subject;
                          const ccIntroBody = ccIntroSeed.ccIntroBody || generatedCc.body;
                          const ccMailtoUrl = buildBoardyCcMailtoUrl(ccIntroSeed);

                          return (
                            <section
                              ref={loungeCardRef}
                              className="tv-lounge-card is-compact-spotlight"
                              aria-label="Virtual Twin Lounge"
                            >
                              {/* 1. Single Merged Top Row: Top 3 Real-Avatar Tabs + Quiet Preview / Live AI Badge */}
                              <div className="tv-lounge-topbar is-slim">
                                <div className="tv-lounge-top-left">
                                  <span className="tv-lounge-top3-label">
                                    <span
                                      className={`tv-lounge-live-dot ${isLoungeActiveNegotiating || lRevealing ? 'is-pulsing' : ''}`}
                                      aria-hidden="true"
                                    />
                                    <span>Top 3</span>
                                  </span>

                                  {precisionTop3Tabs.length > 0 && (
                                    <div className="tv-lounge-tabs" role="tablist" aria-label="Top 3 matches">
                                      {precisionTop3Tabs.map((tabP) => {
                                        const tabPc = prechatByKey[tabP.key];
                                        const isSelected = tabP.key === lp.key;
                                        const tabRec = receptionByCandidateKey.get(tabP.key);
                                        const tabMutual =
                                          tabRec?.counterpartyDecision === 'accepted' ||
                                          tabPc?.decisionStatus === 'connected' ||
                                          Boolean(mutualAgreedKeys[tabP.key]);
                                        const tabChosen =
                                          tabMutual ||
                                          tabPc?.decisionStatus === 'approved' ||
                                          Boolean(tabRec && tabRec.counterpartyDecision !== 'declined');
                                        const tabPassed =
                                          Boolean(passedCandidateKeys[tabP.key]) ||
                                          tabPc?.decisionStatus === 'passed' ||
                                          tabRec?.counterpartyDecision === 'declined';
                                        return (
                                          <button
                                            key={tabP.key}
                                            type="button"
                                            role="tab"
                                            aria-selected={isSelected}
                                            className={`tv-lounge-tab ${isSelected ? 'is-active' : ''} ${tabPassed ? 'is-passed' : ''}`}
                                            onClick={() => handleSpotlightInLounge(tabP)}
                                          >
                                            <span className="tv-lounge-tab-avatar">
                                              {tabP.avatarUrl ? (
                                                <img
                                                  src={tabP.avatarUrl}
                                                  alt={tabP.name}
                                                  onError={(e) => {
                                                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                                                  }}
                                                />
                                              ) : null}
                                              <span>{getInitials(tabP.name)}</span>
                                            </span>
                                            <span className="tv-lounge-tab-name">
                                              {firstNameOf(tabP.name)}
                                            </span>
                                            {tabPc?.mutualFitScore ? (
                                              <span className="tv-lounge-tab-score">
                                                {tabPc.mutualFitScore}
                                              </span>
                                            ) : null}
                                            {tabChosen && (
                                              <span className="tv-lounge-tab-check" aria-label={tabMutual ? 'Mutual match' : 'Approved'}>
                                                ✓
                                              </span>
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>

                                <div className="tv-lounge-top-right">
                                  {renderEngineBadge(lpc)}
                                </div>
                              </div>

                              {/* 2. Merged Person Hero + Light Editorial Match % + Single-Row 4D Micro-Metrics */}
                              <div className="tv-lounge-person-hero">
                                <div className="tv-lounge-hero-left">
                                  <div className="tv-lounge-target-avatar is-hero">
                                    {lp.avatarUrl ? (
                                      <img
                                        src={lp.avatarUrl}
                                        alt={lp.name}
                                        onError={(e) => {
                                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                                        }}
                                      />
                                    ) : null}
                                    <span>{getInitials(lp.name)}</span>
                                  </div>
                                  <div className="tv-lounge-hero-id">
                                    <h3 className="tv-lounge-hero-name">{lp.name}</h3>
                                    <div className="tv-lounge-hero-subrow">
                                      <span className="tv-lounge-target-role">
                                        {getSubtleRoleSuffix(lp)}
                                      </span>
                                      {lp.twitterUrl && (
                                        <>
                                          <span className="tv-hero-dot" aria-hidden="true">·</span>
                                          <a
                                            href={lp.twitterUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="tv-hero-ext-link"
                                          >
                                            X ↗
                                          </a>
                                        </>
                                      )}
                                      {lp.linkedinUrl && (
                                        <>
                                          <span className="tv-hero-dot" aria-hidden="true">·</span>
                                          <a
                                            href={lp.linkedinUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="tv-hero-ext-link"
                                          >
                                            LinkedIn ↗
                                          </a>
                                        </>
                                      )}
                                      {lp.githubUrl && (
                                        <>
                                          <span className="tv-hero-dot" aria-hidden="true">·</span>
                                          <a
                                            href={lp.githubUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="tv-hero-ext-link"
                                          >
                                            GitHub ↗
                                          </a>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="tv-lounge-hero-right" aria-label="Match score breakdown">
                                  <div className="tv-hero-match-headline">
                                    <span className="tv-hero-match-pct">{totalScore}%</span>
                                    <span className="tv-hero-match-word">Match</span>
                                  </div>
                                  <div className="tv-hero-micro-dims">
                                    {scoreDimensions.map((dim) => (
                                      <div key={dim.id} className="tv-hero-micro-dim">
                                        <span className="tv-hero-micro-dim-text">
                                          {dim.label} <strong>{dim.value}</strong>
                                        </span>
                                        <span className="tv-hero-micro-bar" aria-hidden="true">
                                          <i style={{ width: `${dim.value}%` }} />
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>

                              {/* 3. Single Crisp AI Insight + 3 Two-Word Highlight Pills (No Duplicate Key Takeaway Card) */}
                              <div className="tv-lounge-insight-strip">
                                <p className="tv-lounge-insight-line">{aiOneLineInsight}</p>
                                <div className="tv-lounge-highlight-pills">
                                  {compactHighlights.map((item) => (
                                    <span key={item} className="tv-lounge-highlight-pill">
                                      <IconCheck size={10} />
                                      <span>{item}</span>
                                    </span>
                                  ))}
                                </div>
                              </div>

                              {/* 4. Lightweight Switcher: Twin chat (4) | Intro angles */}
                              <div className="tv-spot-tabs-bar is-slim">
                                <div className="tv-c-segmented is-compact" role="tablist" aria-label="Spotlight view">
                                  <button
                                    type="button"
                                    role="tab"
                                    aria-selected={spotlightTab === 'lounge'}
                                    className={`tv-c-seg-btn ${spotlightTab === 'lounge' ? 'is-active' : ''}`}
                                    onClick={() => setSpotlightTab('lounge')}
                                  >
                                    <span>Twin chat ({lTotalTurns})</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="tab"
                                    aria-selected={spotlightTab === 'playbooks'}
                                    className={`tv-c-seg-btn ${spotlightTab === 'playbooks' ? 'is-active' : ''}`}
                                    onClick={() => setSpotlightTab('playbooks')}
                                  >
                                    <span>Intro angles</span>
                                  </button>
                                </div>

                                {spotlightTab === 'playbooks' ? (
                                  <div className="tv-pb-sort-toggle" role="group" aria-label="Sort approaches">
                                    <button
                                      type="button"
                                      className={`tv-pb-sort-btn ${playbookSort === 'ev' ? 'is-active' : ''}`}
                                      onClick={() => setPlaybookSort('ev')}
                                    >
                                      Recommended
                                    </button>
                                    <button
                                      type="button"
                                      className={`tv-pb-sort-btn ${playbookSort === 'prob' ? 'is-active' : ''}`}
                                      onClick={() => setPlaybookSort('prob')}
                                    >
                                      Easiest yes
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="tv-c-text-action"
                                    disabled={Boolean(isLoungeActiveNegotiating)}
                                    onClick={() =>
                                      void handleRunSingleTwinPreChat(lp, { spotlightInLounge: true })
                                    }
                                    title="Re-run the 4-round Twin conversation"
                                  >
                                    <IconRefresh size={11.5} />
                                    <span>
                                      {isLoungeActiveNegotiating ? 'Screening…' : 'Re-run'}
                                    </span>
                                  </button>
                                )}
                              </div>

                              {/* TAB 1 (DEFAULT): COMPACT 4-ROUND TWIN CHAT (All 4 Short Turns Visible Above Fold, Zero Nested Scroll) */}
                              {spotlightTab === 'lounge' && (
                                <div className="tv-lounge-chat-section is-slim">
                                  <div className="tv-lounge-chat-well is-slim" ref={loungeChatScrollRef}>
                                    {isLoungeActiveNegotiating && !lpc ? (
                                      <div className="tv-lounge-typing-row">
                                        <span className="tv-lounge-typing-dots" aria-hidden="true">
                                          <i />
                                          <i />
                                          <i />
                                        </span>
                                        <span>
                                          {twinName} &amp; {lpFirstName}&apos;s Twin are running a 4-round check…
                                        </span>
                                      </div>
                                    ) : lpc && lVisibleTurns.length > 0 ? (
                                      <div className="tv-lounge-bubbles is-slim">
                                        {lVisibleTurns.map((turn, idx) => {
                                          const isMine = turn.speaker === 'my_twin';
                                          const speakerLabel = isMine
                                            ? twinName
                                            : `${lpFirstName}'s Twin`;
                                          return (
                                            <div
                                              key={`${lpc.sessionId}-r${turn.round}-${idx}`}
                                              className={`tv-lounge-bubble-row ${isMine ? 'is-mine' : 'is-theirs'}`}
                                            >
                                              <div className={`tv-lounge-bubble is-slim ${isMine ? 'is-mine' : 'is-theirs'}`}>
                                                <div className="tv-lounge-bubble-meta is-slim">
                                                  <span className="tv-lounge-round-tag">R{turn.round}</span>
                                                  <strong>{speakerLabel}</strong>
                                                </div>
                                                <p>{turn.message}</p>
                                              </div>
                                            </div>
                                          );
                                        })}
                                        {lRevealing && (
                                          <div className="tv-lounge-bubble-row is-theirs">
                                            <div className="tv-lounge-typing-pill">
                                              <span className="tv-lounge-typing-dots" aria-hidden="true">
                                                <i />
                                                <i />
                                                <i />
                                              </span>
                                              <span>{lNextSpeaker} is replying…</span>
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="tv-lounge-idle-prompt">
                                        <p>
                                          Let {twinName} run a quick 4-round check with {lpFirstName}&apos;s Twin before you decide.
                                        </p>
                                        <button
                                          type="button"
                                          className="tv-c-obsidian-sm"
                                          onClick={() => void handleRunSingleTwinPreChat(lp, { spotlightInLounge: true })}
                                        >
                                          <span>Start 4-round Twin chat</span>
                                          <IconArrowRight size={12.5} />
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}

                              {/* TAB 2: WAYS TO REACH OUT (Strictly decoupled from Biseoting double opt-in) */}
                              {spotlightTab === 'playbooks' && (
                                <div className="tv-pb-section">
                                  <div className="tv-pb-list">
                                    {sortedPlaybooks.map((pb, pbIdx) => {
                                      const isSkeletonOpen = expandedSkeletonId === pb.id;
                                      const isThisSelected = selectedPlaybookByKey[lp.key] === pb.id;
                                      const isTopRec = pbIdx === 0;
                                      const stratLabel =
                                        pb.strategyType === 'warm_connector'
                                          ? 'Warm intro'
                                          : pb.strategyType === 'give_first'
                                            ? 'Give first'
                                            : pb.strategyType === 'reception_invite'
                                              ? 'Invite page'
                                              : 'Direct';
                                      return (
                                        <article
                                          key={pb.id}
                                          className={`tv-pb-card ${isThisSelected ? 'is-locked' : ''}`}
                                        >
                                          <div className="tv-pb-clean-head">
                                            <h4>{pb.title}</h4>
                                            <span className="tv-pb-strat-tag">{stratLabel}</span>
                                          </div>

                                          <p className="tv-pb-clean-sub">
                                            {pb.boostLever || pb.downside}
                                          </p>

                                          <div className="tv-pb-actions-row">
                                            <button
                                              type="button"
                                              className="tv-c-text-action"
                                              onClick={() =>
                                                setExpandedSkeletonId((curr) =>
                                                  curr === pb.id ? null : pb.id,
                                                )
                                              }
                                            >
                                              <IconTranscript size={12} />
                                              <span>
                                                {isSkeletonOpen
                                                  ? 'Hide draft message'
                                                  : 'Draft first message'}
                                              </span>
                                            </button>

                                            {isThisSelected ? (
                                              <span className="tv-pb-locked-pill">
                                                <IconCheck size={12} />
                                                <span>Selected angle ✓</span>
                                              </span>
                                            ) : (
                                              <button
                                                type="button"
                                                className={isTopRec ? 'tv-c-obsidian-sm' : 'tv-c-hairline-btn'}
                                                onClick={() => handleSelectPlaybookAngle(lp, pb)}
                                              >
                                                <span>Select angle</span>
                                                <IconArrowRight size={12.5} />
                                              </button>
                                            )}
                                          </div>

                                          {isSkeletonOpen && (
                                            <div className="tv-pb-skeleton-box">
                                              <div className="tv-pb-skeleton-head">
                                                <span>
                                                  You send the first message — never auto-sent
                                                </span>
                                                <button
                                                  type="button"
                                                  className="tv-c-hairline-btn"
                                                  onClick={() => {
                                                    navigator.clipboard?.writeText(pb.firstMessageSkeleton);
                                                    showToast('Copied draft message');
                                                  }}
                                                >
                                                  <IconCopy size={11.5} />
                                                  <span>Copy</span>
                                                </button>
                                              </div>
                                              <p>{pb.firstMessageSkeleton}</p>
                                            </div>
                                          )}
                                        </article>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* DOUBLE OPT-IN INTRO PANEL — Biseoting (Private Yes/Pass) × Boardy (Dual-CC Warm Intro after Both Say Yes) */}
                              <div className="tv-doi-panel" aria-label="Double Opt-In Introduction">
                                {/* 3-Step Status Indicator */}
                                <div className="tv-doi-stepper" role="list" aria-label="Double opt-in progress">
                                  <span
                                    role="listitem"
                                    className={`tv-doi-step ${isUserApproved || isMutualAgreed ? 'is-done' : !isPassed && !isCounterpartyDeclined ? 'is-current' : ''}`}
                                  >
                                    {isUserApproved || isMutualAgreed ? '✓ 1. You said yes' : '1. Your pick'}
                                  </span>
                                  <span className="tv-doi-arrow" aria-hidden="true">→</span>
                                  <span
                                    role="listitem"
                                    className={`tv-doi-step ${isMutualAgreed ? 'is-done' : isUserApproved ? 'is-current' : ''}`}
                                  >
                                    {isMutualAgreed
                                      ? `✓ 2. ${lpFirstName} said yes`
                                      : isUserApproved
                                        ? `2. Waiting on ${lpFirstName}`
                                        : `2. ${lpFirstName} decides`}
                                  </span>
                                  <span className="tv-doi-arrow" aria-hidden="true">→</span>
                                  <span
                                    role="listitem"
                                    className={`tv-doi-step ${isMutualAgreed ? 'is-done is-unlocked' : ''}`}
                                  >
                                    {isMutualAgreed
                                      ? '✓ 3. Double opt-in intro unlocked'
                                      : '3. Double opt-in CC intro'}
                                  </span>
                                </div>

                                {isPassed ? (
                                  <div className="tv-doi-passed-row">
                                    <span>Passed silently — {lpFirstName} was never notified.</span>
                                    <div className="tv-doi-passed-actions">
                                      <button
                                        type="button"
                                        className="tv-c-hairline-btn"
                                        onClick={() => {
                                          if (lpc) {
                                            void handleUndoPassMatch(lpc);
                                          } else {
                                            markCandidatePassed(lp.key, false);
                                            showToast(`Restored ${lp.name}`);
                                          }
                                        }}
                                      >
                                        Undo
                                      </button>
                                      <button
                                        type="button"
                                        className="tv-c-text-action"
                                        onClick={() => handleAdvanceToNextMatch(lp.key)}
                                      >
                                        <span>See next match</span>
                                        <IconArrowRight size={12} />
                                      </button>
                                    </div>
                                  </div>
                                ) : isCounterpartyDeclined ? (
                                  <div className="tv-doi-passed-row">
                                    <span>
                                      Not a match this time — contact details stayed private.
                                    </span>
                                    <button
                                      type="button"
                                      className="tv-c-hairline-btn"
                                      onClick={() => handleAdvanceToNextMatch(lp.key)}
                                    >
                                      <span>See next match</span>
                                      <IconArrowRight size={12} />
                                    </button>
                                  </div>
                                ) : isMutualAgreed ? (
                                  /* STEP 3: Both Sides Said Yes -> Boardy Dual-CC Warm Intro + Live Voice Room Unlocked */
                                  <div className="tv-doi-state-c">
                                    <div className="tv-doi-mutual-banner">
                                      <span className="tv-doi-badge is-mutual">
                                        <IconCheck size={12.5} />
                                        <span>Mutual Match · Both sides said yes</span>
                                      </span>
                                      <span className="tv-doi-sub-hint">
                                        {linkedReception?.ccIntroStatus === 'sent_via_resend' ||
                                        linkedReception?.ccIntroStatus === 'sent_via_smtp'
                                          ? 'Double opt-in CC email sent · Live Voice Room unlocked'
                                          : 'Double opt-in CC intro ready · Live Voice Room unlocked'}
                                      </span>
                                    </div>

                                    {/* Boardy-style Dual-CC Warm Intro Preview Card */}
                                    <div className="tv-doi-cc-card">
                                      <div className="tv-doi-cc-meta">
                                        <div>
                                          <span className="tv-doi-cc-key">From</span>
                                          <strong>LokaChat Matchmaker</strong>
                                        </div>
                                        <div>
                                          <span className="tv-doi-cc-key">To</span>
                                          <span>You &amp; {lpFirstName}</span>
                                        </div>
                                        <div>
                                          <span className="tv-doi-cc-key">Subject</span>
                                          <strong>{ccIntroSubject}</strong>
                                        </div>
                                      </div>
                                      <p className="tv-doi-cc-body">{ccIntroBody}</p>
                                    </div>

                                    <div className="tv-doi-actions-row">
                                      <button
                                        type="button"
                                        className="tv-c-obsidian-btn"
                                        onClick={() => handleOpenVoiceRoom(lp, lpc)}
                                      >
                                        <IconMic size={13.5} />
                                        <span>Enter Live Voice Room</span>
                                      </button>
                                      <a
                                        href={ccMailtoUrl}
                                        className="tv-c-hairline-btn tv-doi-link-btn"
                                        onClick={() => {
                                          void navigator.clipboard
                                            ?.writeText(`Subject: ${ccIntroSubject}\n\n${ccIntroBody}`)
                                            .catch(() => {});
                                          showToast(`Opened & copied double opt-in CC intro for ${lpFirstName}`);
                                        }}
                                      >
                                        <IconMail size={13} />
                                        <span>Send CC Intro Email ↗</span>
                                      </a>
                                    </div>
                                  </div>
                                ) : isUserApproved ? (
                                  /* STEP 2: You Said Yes -> Quiet Restrained Waiting Card (Zero Cold Email, Zero Fake Agree Button) */
                                  <div className="tv-doi-waiting-card">
                                    <div className="tv-doi-waiting-head">
                                      <span className="tv-doi-waiting-dot" aria-hidden="true" />
                                      <div className="tv-doi-waiting-copy">
                                        <strong>Waiting for {lpFirstName} to decide privately</strong>
                                        <p>
                                          LokaChat prepared a private match card for {lpFirstName} — no contact info is shared until they also click &ldquo;Want to meet&rdquo;.
                                        </p>
                                      </div>
                                    </div>

                                    <div className="tv-doi-waiting-actions">
                                      <button
                                        type="button"
                                        className="tv-c-hairline-btn"
                                        onClick={() => void handleCopyPrivateMatchLink(lp, lpc)}
                                      >
                                        <IconCopy size={12} />
                                        <span>Copy private match card link</span>
                                      </button>
                                      <button
                                        type="button"
                                        className="tv-c-hairline-btn"
                                        onClick={() => void handlePreviewDecisionCard(lp, lpc)}
                                      >
                                        <span>Preview {lpFirstName}&apos;s decision card ↗</span>
                                      </button>
                                      <button
                                        type="button"
                                        className="tv-c-text-action tv-doi-next-link"
                                        onClick={() => handleAdvanceToNextMatch(lp.key)}
                                      >
                                        <span>Review next match</span>
                                        <IconArrowRight size={12} />
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  /* STEP 1: Undecided -> Pure Biseoting Minimalism (Want to meet / Pass) */
                                  <div className="tv-doi-state-a">
                                    <p className="tv-doi-prompt">
                                      Both sides decide privately. Contact details stay hidden until {lpFirstName} also says yes.
                                    </p>
                                    <div className="tv-doi-decision-btns">
                                      <button
                                        type="button"
                                        className="tv-c-hairline-btn"
                                        onClick={() => void handlePassCandidate(lp, lpc)}
                                      >
                                        Pass
                                      </button>
                                      <button
                                        type="button"
                                        className="tv-c-obsidian-btn"
                                        onClick={() =>
                                          void handleDoubleOptInApprove(
                                            lp,
                                            preferredPlaybook,
                                            fptScore,
                                            lpc,
                                          )
                                        }
                                      >
                                        <span>Want to meet</span>
                                        <IconArrowRight size={13.5} />
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </section>
                          );
                        })()}

                        {/* 4. Quiet Collapsed Toggle for More People */}
                        {!huntScanActive && !huntLoading && (
                        <div className="tv-pool-toggle-row">
                          <button
                            type="button"
                            className="tv-pool-toggle-btn"
                            aria-expanded={fullPoolExpanded}
                            onClick={() => setFullPoolExpanded((e) => !e)}
                          >
                            <span>
                              More people ({huntLoading ? '…' : visibleHuntedPeople.length})
                            </span>
                            <span aria-hidden="true">{fullPoolExpanded ? '▴' : '▾'}</span>
                          </button>
                          <button
                            type="button"
                            className="tv-c-text-action"
                            onClick={() => {
                              setScreenState('broadcast');
                              setViewMode('intros');
                              setIntrosTab(
                                mutualMatchesList.length > 0
                                  ? 'mutual'
                                  : waitingOnThemList.length > 0
                                    ? 'waiting'
                                    : 'review',
                              );
                            }}
                          >
                            <span>
                              Open Intros{introsTotalCount > 0 ? ` (${introsTotalCount})` : ''} →
                            </span>
                          </button>
                        </div>
                        )}

                        {!huntScanActive && !huntLoading && fullPoolExpanded && (
                        <>
                        {/* Compact "All matches" Section Header + Happenstance "Searched" Filters */}
                        <div className="tv-c-searched-row">
                          <div className="tv-c-searched-left">
                            <span className="tv-c-searched-label">
                              {huntLoading ? (
                                <>
                                  <span className="tv-micro-spinner" aria-hidden="true" />
                                  <span>Searching…</span>
                                </>
                              ) : (
                                <strong>All matches ({visibleHuntedPeople.length})</strong>
                              )}
                            </span>

                            <div className="tv-c-source-pills" role="tablist" aria-label="Filter matches by platform">
                              {nonEmptySourceFilters.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  role="tab"
                                  aria-selected={huntPlatformFilter === item.id}
                                  className={`tv-c-source-pill ${huntPlatformFilter === item.id ? 'is-active' : ''}`}
                                  onClick={() => {
                                    handleSelectPlatformFilter(item.id);
                                    setVisibleResultLimit(6);
                                    setExpandedPersonKey(null);
                                  }}
                                >
                                  <span>{item.label}</span>
                                  {typeof item.count === 'number' && (
                                    <span className="tv-c-source-count">{item.count}</span>
                                  )}
                                </button>
                              ))}
                            </div>

                            <div className="tv-c-openweb-wrap" ref={openWebMenuRef}>
                              <button
                                type="button"
                                className={`tv-c-openweb-btn ${openWebMenuOpen ? 'is-open' : ''}`}
                                aria-expanded={openWebMenuOpen}
                                onClick={() => {
                                  setOpenWebMenuOpen((o) => !o);
                                  setProfileMenuOpen(false);
                                }}
                              >
                                + Open Web ↗
                              </button>

                              {openWebMenuOpen && (
                                <div className="tv-c-openweb-popover" role="dialog" aria-label="Live open-web sweeps">
                                  <div className="tv-c-openweb-title">Live open-web sweeps</div>
                                  <div className="tv-c-openweb-links">
                                    {(
                                      [
                                        { id: 'x', label: 'X ↗', url: huntXrayUrls.x },
                                        { id: 'linkedin', label: 'LinkedIn ↗', url: huntXrayUrls.linkedin },
                                        { id: 'reddit', label: 'Reddit ↗', url: huntXrayUrls.reddit },
                                        { id: 'github', label: 'GitHub ↗', url: huntXrayUrls.github },
                                      ] as const
                                    ).map((src) => (
                                      <a
                                        key={src.id}
                                        href={src.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="tv-c-openweb-link"
                                      >
                                        {src.label}
                                      </a>
                                    ))}
                                  </div>
                                  <div className="tv-c-openweb-foot">
                                    {!hasSearchApiKey && (
                                      <button
                                        type="button"
                                        className="tv-c-text-action"
                                        onClick={() => {
                                          setOpenWebMenuOpen(false);
                                          setActiveModal('models');
                                        }}
                                      >
                                        Add Search Key
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="tv-c-text-action"
                                      onClick={() => {
                                        setOpenWebMenuOpen(false);
                                        openFocus(selectedIdea, true, '100x', huntedPeople, swarmReport);
                                      }}
                                    >
                                      Full search brief →
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            className="tv-c-prescreen-link"
                            disabled={huntLoading || batchSwarmRunning || visibleHuntedPeople.length === 0}
                            onClick={() => void handleRunBatchPreMatchTop4()}
                          >
                            {batchSwarmRunning && batchSwarmProgress ? (
                              <>
                                <span className="tv-micro-spinner" aria-hidden="true" />
                                <span>
                                  Screening {batchSwarmProgress.done}/{batchSwarmProgress.total}…
                                </span>
                              </>
                            ) : (
                              <span>Deep-chat next 4</span>
                            )}
                          </button>
                        </div>

                        {renderOutreachCapsule('broadcast')}

                        {hangupSummary && (
                          <div className="tv-call-summary-card" role="status">
                            <div className="tv-call-summary-left">
                              <span className="tv-verified-pill">
                                <IconCheck size={11} />
                                <span>
                                  Saved to {hangupSummary.twinName} (+{hangupSummary.totalAdded} notes)
                                </span>
                              </span>
                              <span className="tv-call-summary-topic">{hangupSummary.topic}</span>
                            </div>
                            <div className="tv-call-summary-actions">
                              <button
                                type="button"
                                className="tv-v3-hairline-btn"
                                onClick={() => openTwinCenter('training')}
                              >
                                <IconBook size={12} />
                                <span>View Training</span>
                              </button>
                              <button
                                type="button"
                                className="tv-v3-icon-btn"
                                onClick={() => setHangupSummary(null)}
                                aria-label="Dismiss summary"
                              >
                                <IconX size={13} />
                              </button>
                            </div>
                          </div>
                        )}

                        {prechatNeedsKeyBanner && !expandedPersonKey && (
                          <div className="tv-c-key-callout" role="alert">
                            <span>Add your AI key to run live Twin ↔ Twin conversations.</span>
                            <div className="tv-c-key-callout-actions">
                              <button
                                type="button"
                                className="tv-c-obsidian-sm"
                                onClick={() => setActiveModal('models')}
                              >
                                Connect AI Key
                              </button>
                              <button
                                type="button"
                                className="tv-v3-icon-btn"
                                onClick={() => setPrechatNeedsKeyBanner(false)}
                                aria-label="Dismiss notice"
                              >
                                <IconX size={13} />
                              </button>
                            </div>
                          </div>
                        )}

                        {/* 3. Single Pure White Rounded Results Card */}
                        <div className="tv-c-results-card">
                          {huntLoading ? (
                            <div className="tv-c-skeleton-list">
                              {[1, 2, 3, 4, 5, 6].map((n) => (
                                <div key={n} className="tv-c-skeleton-row">
                                  <div className="tv-c-skeleton-avatar" />
                                  <div className="tv-c-skeleton-lines">
                                    <div className="tv-skeleton-line short" />
                                    <div className="tv-skeleton-line" />
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : displayedHuntedPeople.length === 0 ? (
                            <div className="tv-c-empty-card">
                              <p>No matches on this source filter yet.</p>
                              <div className="tv-c-empty-actions">
                                <button
                                  type="button"
                                  className="tv-c-hairline-btn"
                                  onClick={() => handleSelectPlatformFilter('all')}
                                >
                                  Show all matches
                                </button>
                                <button
                                  type="button"
                                  className="tv-c-obsidian-sm"
                                  disabled={huntExpanding}
                                  onClick={() => void handleExpandHuntMore()}
                                >
                                  {huntExpanding ? 'Searching…' : 'Search more people'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="tv-c-person-list">
                              {displayedHuntedPeople.map((person) => {
                                const prechat = prechatByKey[person.key];
                                const isNegotiating = Boolean(prechatRunningKeys[person.key]);
                                const isExpanded = expandedPersonKey === person.key;
                                const isQuickReachOpen = quickReachOpenKey === person.key;
                                const isTranscriptOpen = expandedTranscriptKey === person.key;
                                const decision = prechat?.decisionStatus;
                                const signal = getWarmSignalLine(person);
                                const roleSuffix = getSubtleRoleSuffix(person);
                                const bioLine =
                                  person.evidenceSnippet || person.reasons[0] || person.bio || '';
                                const verdictLabel =
                                  prechat?.verdict === 'strong_match'
                                    ? 'Strong match'
                                    : prechat?.verdict === 'worth_exploring'
                                      ? 'Worth exploring'
                                      : 'Borderline';
                                const channelLabel =
                                  prechat?.recommendedChannel === 'x'
                                    ? 'X DM'
                                    : prechat?.recommendedChannel === 'linkedin'
                                      ? 'LinkedIn DM'
                                      : prechat?.recommendedChannel === 'reddit'
                                        ? 'Reddit DM'
                                        : 'Email';

                                return (
                                  <div
                                    key={person.key}
                                    className={`tv-c-person-item ${isExpanded ? 'is-expanded' : ''}`}
                                  >
                                    <div
                                      role="button"
                                      tabIndex={0}
                                      aria-expanded={isExpanded}
                                      className="tv-c-person-row"
                                      onClick={() =>
                                        setExpandedPersonKey((curr) =>
                                          curr === person.key ? null : person.key,
                                        )
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          setExpandedPersonKey((curr) =>
                                            curr === person.key ? null : person.key,
                                          );
                                        }
                                      }}
                                    >
                                      <div className="tv-c-person-avatar">
                                        {person.avatarUrl ? (
                                          <img
                                            src={person.avatarUrl}
                                            alt={person.name}
                                            onError={(e) => {
                                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                                            }}
                                          />
                                        ) : null}
                                        <span>{getInitials(person.name)}</span>
                                      </div>

                                      <div className="tv-c-person-main">
                                        <div className="tv-c-person-head">
                                          <span className="tv-c-person-name">{person.name}</span>
                                          {roleSuffix && (
                                            <span className="tv-c-person-role"> · {roleSuffix}</span>
                                          )}
                                        </div>

                                        <div className="tv-c-person-signal">
                                          <span className="tv-c-signal-glyph" aria-hidden="true">
                                            {signal.glyph}
                                          </span>
                                          <span>{signal.text}</span>
                                        </div>

                                        {bioLine && <p className="tv-c-person-bio">{bioLine}</p>}
                                      </div>

                                      <div className="tv-c-person-cue">
                                        {decision === 'approved' ||
                                        decision === 'connected' ||
                                        Boolean(
                                          receptionByCandidateKey.get(person.key) &&
                                            receptionByCandidateKey.get(person.key)?.counterpartyDecision !== 'declined',
                                        ) ? (
                                          <button
                                            type="button"
                                            className="tv-c-cue is-emerald"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleSpotlightInLounge(person);
                                            }}
                                          >
                                            ✓ Chosen
                                          </button>
                                        ) : prechat && decision !== 'passed' && !passedCandidateKeys[person.key] ? (
                                          <button
                                            type="button"
                                            className="tv-c-cue is-emerald"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleSpotlightInLounge(person);
                                            }}
                                          >
                                            Ready
                                          </button>
                                        ) : isNegotiating ? (
                                          <span className="tv-c-cue is-busy">
                                            <span className="tv-micro-spinner" aria-hidden="true" />
                                            <span>Preparing…</span>
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            className="tv-c-cue is-hairline"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleSpotlightInLounge(person);
                                            }}
                                          >
                                            View →
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    {/* Smooth Inline Expandable Drawer */}
                                    {isExpanded && (
                                      <div className="tv-c-person-drawer">
                                        <div className="tv-c-drawer-about">
                                          {person.bio && person.bio.trim() !== bioLine.trim() && (
                                            <p className="tv-c-drawer-bio">{person.bio}</p>
                                          )}

                                          {(person.twitterUrl ||
                                            person.linkedinUrl ||
                                            person.githubUrl ||
                                            person.redditUrl) && (
                                            <div className="tv-c-drawer-links">
                                              {person.twitterUrl && (
                                                <a
                                                  href={person.twitterUrl}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="tv-c-social-link"
                                                >
                                                  X ↗
                                                </a>
                                              )}
                                              {person.linkedinUrl && (
                                                <a
                                                  href={person.linkedinUrl}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="tv-c-social-link"
                                                >
                                                  LinkedIn ↗
                                                </a>
                                              )}
                                              {person.githubUrl && (
                                                <a
                                                  href={person.githubUrl}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="tv-c-social-link"
                                                >
                                                  GitHub ↗
                                                </a>
                                              )}
                                              {person.redditUrl && (
                                                <a
                                                  href={person.redditUrl}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="tv-c-social-link"
                                                >
                                                  Reddit ↗
                                                </a>
                                              )}
                                            </div>
                                          )}
                                        </div>

                                        {/* Private Twin-to-Twin Screening Area */}
                                        <div className="tv-c-drawer-screening">
                                          {prechatNeedsKeyBanner && (
                                            <div className="tv-c-key-callout" role="alert">
                                              <span>
                                                Add your AI key to run live Twin ↔ Twin conversations.
                                              </span>
                                              <div className="tv-c-key-callout-actions">
                                                <button
                                                  type="button"
                                                  className="tv-c-obsidian-sm"
                                                  onClick={() => setActiveModal('models')}
                                                >
                                                  Connect AI Key
                                                </button>
                                                <button
                                                  type="button"
                                                  className="tv-v3-icon-btn"
                                                  onClick={() => setPrechatNeedsKeyBanner(false)}
                                                  aria-label="Dismiss notice"
                                                >
                                                  <IconX size={13} />
                                                </button>
                                              </div>
                                            </div>
                                          )}

                                          {isNegotiating ? (
                                            <div className="tv-c-live-screening" role="status">
                                              <div className="tv-c-pulse-badge">
                                                {twinName.slice(0, 2).toUpperCase()}
                                              </div>
                                              <div className="tv-c-live-text">
                                                <strong>
                                                  {twinName} &amp; {firstNameOf(person.name)}&apos;s Twin are chatting privately…
                                                </strong>
                                                <span>
                                                  Checking timing, mutual fit &amp; warm intro angle across 4 rounds.
                                                </span>
                                              </div>
                                            </div>
                                          ) : prechat ? (
                                            <div className="tv-c-chem-box">
                                              <div className="tv-c-chem-top">
                                                <div className="tv-c-chem-score-row">
                                                  <span
                                                    className={`tv-c-verdict ${prechat.verdict === 'strong_match' ? 'is-strong' : ''}`}
                                                  >
                                                    {verdictLabel}
                                                  </span>
                                                  {renderEngineBadge(prechat)}
                                                </div>
                                                <span className="tv-c-route-hint">
                                                  Best route: {channelLabel}
                                                </span>
                                              </div>

                                              <div className="tv-c-chem-why">
                                                <span className="tv-c-micro-label">Why you should meet</span>
                                                <p>{prechat.synergySummary}</p>
                                              </div>

                                              {prechat.objectionsResolved.length > 0 && (
                                                <div className="tv-c-checkpoints">
                                                  {prechat.objectionsResolved.map((ob, oi) => (
                                                    <div key={oi} className="tv-c-checkpoint">
                                                      <IconCheck size={12.5} />
                                                      <span>{ob}</span>
                                                    </div>
                                                  ))}
                                                </div>
                                              )}

                                              {prechat.turns.length > 0 && (
                                                <div className="tv-c-transcript-wrap">
                                                  <button
                                                    type="button"
                                                    className="tv-c-text-action"
                                                    onClick={() =>
                                                      setExpandedTranscriptKey((curr) =>
                                                        curr === person.key ? null : person.key,
                                                      )
                                                    }
                                                  >
                                                    <IconTranscript size={12.5} />
                                                    <span>
                                                      {isTranscriptOpen
                                                        ? 'Hide Twin chat'
                                                        : `Read ${prechat.turns.length}-round Twin chat`}
                                                    </span>
                                                  </button>

                                                  {isTranscriptOpen && (
                                                    <div className="tv-c-transcript-list">
                                                      {prechat.turns.map((t, ti) => (
                                                        <div
                                                          key={ti}
                                                          className={`tv-c-turn ${t.speaker === 'my_twin' ? 'is-mine' : ''}`}
                                                        >
                                                          <div className="tv-c-turn-head">
                                                            <strong>{t.speakerName}</strong>
                                                            <span>Round {t.round}</span>
                                                          </div>
                                                          <p>{t.message}</p>
                                                        </div>
                                                      ))}
                                                    </div>
                                                  )}
                                                </div>
                                              )}

                                              {(() => {
                                                const personRec = receptionByCandidateKey.get(person.key);
                                                const isRowMutual =
                                                  decision === 'connected' ||
                                                  Boolean(mutualAgreedKeys[person.key]) ||
                                                  personRec?.counterpartyDecision === 'accepted';
                                                const isRowDeclined =
                                                  personRec?.counterpartyDecision === 'declined';
                                                if (isRowMutual) {
                                                  const rowCcSeed = {
                                                    ownerName: ownerDisplayName,
                                                    candidateName: person.name,
                                                    intentTitle:
                                                      personRec?.intentTitle ||
                                                      prechat.intent ||
                                                      intentCard.want ||
                                                      selectedIdea.title,
                                                    sharedHighlights:
                                                      personRec?.sharedHighlights ||
                                                      extractSharedHighlights(person, prechat),
                                                    ownerEmail:
                                                      personRec?.ownerEmail || journeyProfile?.email,
                                                    candidateEmail: personRec?.candidateEmail,
                                                    ccIntroSubject: personRec?.ccIntroSubject,
                                                    ccIntroBody: personRec?.ccIntroBody,
                                                  };
                                                  const rowCcMailto = buildBoardyCcMailtoUrl(rowCcSeed);
                                                  return (
                                                    <div className="tv-c-approved-strip">
                                                      <div className="tv-c-approved-label">
                                                        <span className="tv-dot-live" />
                                                        <span>Mutual Match · Double opt-in CC intro unlocked</span>
                                                      </div>
                                                      <div className="tv-c-approved-btns">
                                                        <button
                                                          type="button"
                                                          className="tv-c-obsidian-sm"
                                                          onClick={() => handleEnterRoomFromSession(prechat)}
                                                        >
                                                          <IconMic size={12.5} />
                                                          <span>Enter Live Voice Room</span>
                                                        </button>
                                                        <a
                                                          className="tv-c-hairline-btn tv-doi-link-btn"
                                                          href={rowCcMailto}
                                                          onClick={() =>
                                                            showToast(
                                                              `Opened double opt-in CC intro for ${firstNameOf(person.name)}`,
                                                            )
                                                          }
                                                        >
                                                          <IconMail size={12.5} />
                                                          <span>Send CC Intro Email ↗</span>
                                                        </a>
                                                      </div>
                                                    </div>
                                                  );
                                                }
                                                if (isRowDeclined) {
                                                  return (
                                                    <div className="tv-c-passed-strip">
                                                      <span>
                                                        {firstNameOf(person.name)} passed privately · nothing was shared
                                                      </span>
                                                    </div>
                                                  );
                                                }
                                                if (decision === 'approved') {
                                                  return (
                                                    <div className="tv-c-approved-strip">
                                                      <div className="tv-c-approved-label">
                                                        <span className="tv-doi-waiting-dot" aria-hidden="true" />
                                                        <span>
                                                          Waiting for {firstNameOf(person.name)} to decide privately
                                                        </span>
                                                      </div>
                                                      <div className="tv-c-approved-btns">
                                                        <button
                                                          type="button"
                                                          className="tv-c-hairline-btn"
                                                          onClick={() =>
                                                            void handleCopyPrivateMatchLink(person, prechat)
                                                          }
                                                        >
                                                          <IconCopy size={12} />
                                                          <span>Copy private match card link</span>
                                                        </button>
                                                        <button
                                                          type="button"
                                                          className="tv-c-hairline-btn"
                                                          onClick={() =>
                                                            void handlePreviewDecisionCard(person, prechat)
                                                          }
                                                        >
                                                          <span>
                                                            Preview {firstNameOf(person.name)}&apos;s decision card ↗
                                                          </span>
                                                        </button>
                                                      </div>
                                                    </div>
                                                  );
                                                }
                                                if (decision === 'passed') {
                                                  return (
                                                    <div className="tv-c-passed-strip">
                                                      <span>Passed silently · not notified</span>
                                                      <button
                                                        type="button"
                                                        className="tv-c-text-action"
                                                        onClick={() => void handleUndoPassMatch(prechat)}
                                                      >
                                                        Undo
                                                      </button>
                                                    </div>
                                                  );
                                                }
                                                return (
                                                  <div className="tv-c-decision-row">
                                                    <button
                                                      type="button"
                                                      className="tv-c-quiet-pass"
                                                      onClick={() => void handlePassMatchSilent(prechat)}
                                                    >
                                                      Pass
                                                    </button>
                                                    <button
                                                      type="button"
                                                      className="tv-c-obsidian-btn"
                                                      onClick={() =>
                                                        void handleDoubleOptInApprove(
                                                          person,
                                                          undefined,
                                                          undefined,
                                                          prechat,
                                                        )
                                                      }
                                                    >
                                                      <span>Want to meet</span>
                                                      <IconArrowRight size={13.5} />
                                                    </button>
                                                  </div>
                                                );
                                              })()}
                                            </div>
                                          ) : (
                                            <div className="tv-c-unscreened-box">
                                              <p className="tv-c-unscreened-copy">
                                                {twinName} can talk privately to {firstNameOf(person.name)}&apos;s Twin first to check mutual fit before any intro is sent.
                                              </p>

                                              <div className="tv-c-unscreened-actions">
                                                <button
                                                  type="button"
                                                  className="tv-c-obsidian-btn"
                                                  onClick={() => void handleRunSingleTwinPreChat(person)}
                                                >
                                                  <span>Ask {twinName} to pre-screen</span>
                                                  <IconArrowRight size={13.5} />
                                                </button>

                                                <div className="tv-c-inline-links">
                                                  <button
                                                    type="button"
                                                    className={`tv-c-text-action ${isQuickReachOpen ? 'is-active' : ''}`}
                                                    onClick={() =>
                                                      setQuickReachOpenKey((curr) =>
                                                        curr === person.key ? null : person.key,
                                                      )
                                                    }
                                                  >
                                                    <IconSend size={12} />
                                                    <span>Reach directly</span>
                                                  </button>

                                                  <span className="tv-c-sep-dot" aria-hidden="true">·</span>

                                                  <button
                                                    type="button"
                                                    className="tv-c-text-action"
                                                    onClick={() => handleLaunchRoomWithHandshake(person, prechat)}
                                                  >
                                                    <IconPhone size={12} />
                                                    <span>Voice call</span>
                                                  </button>
                                                </div>
                                              </div>

                                              {isQuickReachOpen && (
                                                <div className="tv-c-quick-reach">
                                                  <button
                                                    type="button"
                                                    className="tv-c-hairline-btn"
                                                    onClick={() => handleQuickReachAction(person, 'email')}
                                                  >
                                                    <IconMail size={12} />
                                                    <span>Email</span>
                                                  </button>
                                                  {person.twitterUrl && (
                                                    <button
                                                      type="button"
                                                      className="tv-c-hairline-btn"
                                                      onClick={() => handleQuickReachAction(person, 'x')}
                                                    >
                                                      <IconCopy size={12} />
                                                      <span>X DM</span>
                                                    </button>
                                                  )}
                                                  {person.linkedinUrl && (
                                                    <button
                                                      type="button"
                                                      className="tv-c-hairline-btn"
                                                      onClick={() => handleQuickReachAction(person, 'linkedin')}
                                                    >
                                                      <IconCopy size={12} />
                                                      <span>LinkedIn DM</span>
                                                    </button>
                                                  )}
                                                  {person.redditUrl && (
                                                    <button
                                                      type="button"
                                                      className="tv-c-hairline-btn"
                                                      onClick={() => handleQuickReachAction(person, 'reddit')}
                                                    >
                                                      <IconCopy size={12} />
                                                      <span>Reddit DM</span>
                                                    </button>
                                                  )}
                                                </div>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Calm "Show more matches" Footer */}
                          {!huntLoading &&
                            displayedHuntedPeople.length > 0 &&
                            (remainingLocalCount > 0 || huntHasMore) && (
                              <div className="tv-c-card-more">
                                <button
                                  type="button"
                                  className="tv-c-more-btn"
                                  disabled={huntExpanding}
                                  onClick={() => {
                                    if (remainingLocalCount > 0) {
                                      setVisibleResultLimit((n) => n + 6);
                                    } else {
                                      setVisibleResultLimit((n) => n + 15);
                                      void handleExpandHuntMore();
                                    }
                                  }}
                                >
                                  {huntExpanding ? (
                                    <>
                                      <span className="tv-micro-spinner" aria-hidden="true" />
                                      <span>Finding more matches…</span>
                                    </>
                                  ) : (
                                    <span>
                                      Show more matches
                                      {remainingLocalCount > 0 ? ` (${remainingLocalCount} more)` : ''}
                                    </span>
                                  )}
                                </button>
                              </div>
                            )}
                        </div>
                        </>
                        )}
                      </div>
                    </div>

                    {/* 4. Sticky Bottom Conversational Follow-Up Pill */}
                    <div className="tv-c-followup-dock">
                      <form className="tv-c-followup-bar" onSubmit={handleAmplifyAndHuntSubmit}>
                        <button
                          type="button"
                          className={`tv-c-mic-btn ${micListening ? 'is-live' : ''}`}
                          onClick={handleToggleMic}
                          title={micListening ? 'Stop voice input' : `Speak to ${twinName}`}
                          aria-label={micListening ? 'Stop voice input' : 'Start voice input'}
                        >
                          {micListening ? <IconMic size={15.5} /> : <IconMicOff size={15.5} />}
                        </button>

                        <input
                          type="text"
                          className="tv-c-followup-input"
                          placeholder={`Refine with ${twinName} (e.g. "no consultants", "only Series A") or search someone new…`}
                          value={intentAmplifierInput}
                          onChange={(e) => setIntentAmplifierInput(e.target.value)}
                        />

                        <button
                          type="submit"
                          className="tv-c-followup-send"
                          disabled={huntLoading}
                          aria-label="Send search"
                          title="Search"
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M8 12.5V3.5M8 3.5L4 7.5M8 3.5L12 7.5"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>
                      </form>
                    </div>
                  </div>
                )}

                {/* -------- UNIFIED INTROS CENTER (4 CRISP TABS: Needs review · Waiting · Mutual & Follow-up · Twin Brief & Passed) -------- */}
                {viewMode === 'intros' && (
                  <div className="tv-c-intros-scroll">
                    <div className="tv-c-intros-col">
                      <div className="tv-c-intros-head">
                        <div className="tv-c-intros-title-row">
                          <button
                            type="button"
                            className="tv-c-back-link"
                            onClick={() => setViewMode(hasSearched ? 'results' : 'home')}
                          >
                            <IconArrowLeft size={14} />
                            <span>Back</span>
                          </button>
                          <h1>Intros</h1>
                        </div>

                        <div className="tv-c-segmented" role="tablist" aria-label="Intro sections">
                          <button
                            type="button"
                            role="tab"
                            aria-selected={introsTab === 'review'}
                            className={`tv-c-seg-btn ${introsTab === 'review' ? 'is-active' : ''}`}
                            onClick={() => setIntrosTab('review')}
                          >
                            <span>Needs review</span>
                            {awaitingDecisionList.length > 0 && (
                              <span className="tv-c-seg-count">{awaitingDecisionList.length}</span>
                            )}
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={introsTab === 'waiting'}
                            className={`tv-c-seg-btn ${introsTab === 'waiting' ? 'is-active' : ''}`}
                            onClick={() => {
                              setIntrosTab('waiting');
                              setReceptionLinks(loadReceptionLinks());
                            }}
                          >
                            <span>Waiting</span>
                            {waitingOnThemList.length > 0 && (
                              <span className="tv-c-seg-count">{waitingOnThemList.length}</span>
                            )}
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={introsTab === 'mutual'}
                            className={`tv-c-seg-btn ${introsTab === 'mutual' ? 'is-active' : ''}`}
                            onClick={() => setIntrosTab('mutual')}
                          >
                            <span>Mutual &amp; Follow-up</span>
                            {mutualMatchesList.length > 0 && (
                              <span className="tv-c-seg-count">{mutualMatchesList.length}</span>
                            )}
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={introsTab === 'brief'}
                            className={`tv-c-seg-btn ${introsTab === 'brief' ? 'is-active' : ''}`}
                            onClick={() => setIntrosTab('brief')}
                          >
                            <span>Twin Brief &amp; Passed</span>
                            {passedIntrosList.length > 0 && (
                              <span className="tv-c-seg-count">{passedIntrosList.length}</span>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* TAB 1: NEEDS REVIEW */}
                      {introsTab === 'review' && (
                        <>
                          {prechatNeedsKeyBanner && (
                            <div className="tv-c-key-callout" role="alert">
                              <span>Connect an AI key to run live Twin-to-Twin conversations.</span>
                              <div className="tv-c-key-callout-actions">
                                <button
                                  type="button"
                                  className="tv-c-obsidian-sm"
                                  onClick={() => setActiveModal('models')}
                                >
                                  Connect AI Key
                                </button>
                                <button
                                  type="button"
                                  className="tv-v3-icon-btn"
                                  onClick={() => setPrechatNeedsKeyBanner(false)}
                                  aria-label="Dismiss notice"
                                >
                                  <IconX size={13} />
                                </button>
                              </div>
                            </div>
                          )}

                          {awaitingDecisionList.length === 0 ? (
                            <div className="tv-c-intros-empty">
                              <div className="tv-c-empty-orb">{twinName.slice(0, 2).toUpperCase()}</div>
                              <h2>All caught up</h2>
                              <p>
                                Matches screened by {twinName} in the Virtual Twin Lounge appear here when they need your private yes or pass.
                              </p>
                              <div className="tv-c-empty-actions">
                                <button
                                  type="button"
                                  className="tv-c-obsidian-btn"
                                  onClick={() => setViewMode(hasSearched ? 'results' : 'home')}
                                >
                                  <span>{hasSearched ? 'Back to Twin Lounge' : 'Find matches'}</span>
                                  <IconArrowRight size={13.5} />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="tv-c-intros-list">
                              {awaitingDecisionList.map((session) => {
                                const person = sessionToPlatformPerson(session);
                                const isTranscriptOpen =
                                  expandedTranscriptKey === session.candidateKey;
                                const verdictLabel =
                                  session.verdict === 'strong_match'
                                    ? 'Strong match'
                                    : session.verdict === 'worth_exploring'
                                      ? 'Worth exploring'
                                      : 'Borderline';

                                return (
                                  <article key={session.sessionId} className="tv-c-intro-card">
                                    <div className="tv-c-intro-top">
                                      <div className="tv-c-intro-person">
                                        <div className="tv-c-person-avatar">
                                          {person.avatarUrl ? (
                                            <img
                                              src={person.avatarUrl}
                                              alt={person.name}
                                              onError={(e) => {
                                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                                              }}
                                            />
                                          ) : null}
                                          <span>{getInitials(person.name)}</span>
                                        </div>
                                        <div className="tv-c-intro-id">
                                          <div className="tv-c-intro-name-row">
                                            <h3>{person.name}</h3>
                                            {renderEngineBadge(session)}
                                          </div>
                                          <p>{getSubtleRoleSuffix(person)}</p>
                                        </div>
                                      </div>

                                      <div className="tv-c-intro-score">
                                        <span
                                          className={`tv-c-verdict ${session.verdict === 'strong_match' ? 'is-strong' : ''}`}
                                        >
                                          {verdictLabel}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="tv-c-chem-why">
                                      <span className="tv-c-micro-label">Why you should meet</span>
                                      <p>{session.synergySummary}</p>
                                    </div>

                                    {session.objectionsResolved.length > 0 && (
                                      <div className="tv-c-checkpoints">
                                        {session.objectionsResolved.slice(0, 3).map((ob, oi) => (
                                          <div key={oi} className="tv-c-checkpoint">
                                            <IconCheck size={12.5} />
                                            <span>{ob}</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    {session.turns.length > 0 && (
                                      <div className="tv-c-transcript-wrap">
                                        <button
                                          type="button"
                                          className="tv-c-text-action"
                                          onClick={() =>
                                            setExpandedTranscriptKey((curr) =>
                                              curr === session.candidateKey
                                                ? null
                                                : session.candidateKey,
                                            )
                                          }
                                        >
                                          <IconTranscript size={12.5} />
                                          <span>
                                            {isTranscriptOpen
                                              ? 'Hide Twin chat'
                                              : `Read ${session.turns.length}-round Twin chat`}
                                          </span>
                                        </button>

                                        {isTranscriptOpen && (
                                          <div className="tv-c-transcript-list">
                                            {session.turns.map((t, ti) => (
                                              <div
                                                key={ti}
                                                className={`tv-c-turn ${t.speaker === 'my_twin' ? 'is-mine' : ''}`}
                                              >
                                                <div className="tv-c-turn-head">
                                                  <strong>{t.speakerName}</strong>
                                                  <span>Round {t.round}</span>
                                                </div>
                                                <p>{t.message}</p>
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    )}

                                    <div className="tv-c-decision-row">
                                      <button
                                        type="button"
                                        className="tv-c-quiet-pass"
                                        onClick={() => void handlePassMatchSilent(session)}
                                      >
                                        Pass
                                      </button>
                                      <button
                                        type="button"
                                        className="tv-c-obsidian-btn"
                                        onClick={() =>
                                          void handleDoubleOptInApprove(
                                            person,
                                            undefined,
                                            undefined,
                                            session,
                                          )
                                        }
                                      >
                                        <span>Want to meet</span>
                                        <IconArrowRight size={13.5} />
                                      </button>
                                    </div>
                                  </article>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}

                      {/* TAB 2: WAITING (You said yes — waiting on counterparty's private decision) */}
                      {introsTab === 'waiting' && (
                        <>
                          {waitingOnThemList.length === 0 ? (
                            <div className="tv-c-intros-empty">
                              <div className="tv-c-empty-orb">{twinName.slice(0, 2).toUpperCase()}</div>
                              <h2>No pending private invites</h2>
                              <p>
                                Click &ldquo;Want to meet&rdquo; on someone in your Virtual Twin Lounge. LokaChat prepares a private match card and keeps contact details hidden until they also say yes.
                              </p>
                              <div className="tv-c-empty-actions">
                                <button
                                  type="button"
                                  className="tv-c-obsidian-btn"
                                  onClick={() => setViewMode(hasSearched ? 'results' : 'home')}
                                >
                                  <span>{hasSearched ? 'Back to Twin Lounge' : 'Find matches'}</span>
                                  <IconArrowRight size={13.5} />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="tv-c-intros-list">
                              {waitingOnThemList.map((session) => {
                                const person = sessionToPlatformPerson(session);
                                const candFirst = firstNameOf(person.name);
                                const isHighlighted = approvedTraySessionId === session.sessionId;
                                const rl = receptionByCandidateKey.get(person.key);
                                const safeMessages = Array.isArray(rl?.messages) ? rl.messages : [];
                                const escalations = safeMessages.filter(
                                  (m, idx) =>
                                    m.role === 'guest' &&
                                    (m.escalatedToOwner || safeMessages[idx + 1]?.escalatedToOwner),
                                );
                                return (
                                  <article
                                    key={session.sessionId}
                                    className={`tv-c-intro-card ${isHighlighted ? 'is-highlighted' : ''}`}
                                  >
                                    <div className="tv-c-intro-top">
                                      <div className="tv-c-intro-person">
                                        <div className="tv-c-person-avatar">
                                          {person.avatarUrl ? (
                                            <img
                                              src={person.avatarUrl}
                                              alt={person.name}
                                              onError={(e) => {
                                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                                              }}
                                            />
                                          ) : null}
                                          <span>{getInitials(person.name)}</span>
                                        </div>
                                        <div className="tv-c-intro-id">
                                          <div className="tv-c-intro-name-row">
                                            <h3>{person.name}</h3>
                                            <span className="tv-doi-badge is-waiting">
                                              Waiting on {candFirst}
                                            </span>
                                            {rl && !rl.active && (
                                              <span className="tv-rcp-status-pill is-revoked">
                                                Link off
                                              </span>
                                            )}
                                          </div>
                                          <p>
                                            {getSubtleRoleSuffix(person)}
                                            {session.intent ? ` · ${session.intent}` : ''}
                                          </p>
                                        </div>
                                      </div>

                                      <span className="tv-c-score-pill">
                                        {session.mutualFitScore} / 100
                                      </span>
                                    </div>

                                    <p className="tv-c-intro-summary">
                                      Waiting for {candFirst} to decide privately — no contact info is shared until they also click &ldquo;Want to meet&rdquo;.
                                    </p>

                                    {escalations.length > 0 && (
                                      <div className="tv-rcp-esc-box">
                                        <strong>
                                          Question forwarded to you ({escalations.length}) — needs your reply:
                                        </strong>
                                        {escalations.map((msg) => (
                                          <p key={msg.id}>&ldquo;{msg.text}&rdquo;</p>
                                        ))}
                                      </div>
                                    )}

                                    {rl?.miniTwinClaimed && (
                                      <div className="tv-rcp-claimed-box">
                                        <strong>✓ {candFirst} set up their mini-Twin</strong>
                                        <span>
                                          Focus: {rl.miniTwinClaimed.focus} · Prefers: {rl.miniTwinClaimed.meetingPreference}
                                        </span>
                                      </div>
                                    )}

                                    <div className="tv-doi-waiting-actions">
                                      <button
                                        type="button"
                                        className="tv-c-hairline-btn"
                                        onClick={() => void handleCopyPrivateMatchLink(person, session)}
                                      >
                                        <IconCopy size={12} />
                                        <span>Copy private match card link</span>
                                      </button>
                                      <button
                                        type="button"
                                        className="tv-c-hairline-btn"
                                        onClick={() => void handlePreviewDecisionCard(person, session)}
                                      >
                                        <span>Preview {candFirst}&apos;s decision card ↗</span>
                                      </button>
                                      {rl?.active && (
                                        <button
                                          type="button"
                                          className="tv-c-hairline-btn is-danger"
                                          onClick={() => void handleRevokeReceptionLink(rl.token)}
                                        >
                                          Turn off link
                                        </button>
                                      )}
                                    </div>
                                  </article>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}

                      {/* TAB 3: MUTUAL & FOLLOW-UP (Boardy Dual-CC Intro + Voice Room + Meeting/Deal Status Tracking) */}
                      {introsTab === 'mutual' && (
                        <>
                          {mutualMatchesList.length > 0 && (
                            <div className="tv-ledger-stats-grid is-three">
                              <div className="tv-ledger-stat">
                                <span>Mutual matches</span>
                                <strong>{mutualMatchesList.length}</strong>
                              </div>
                              <div className="tv-ledger-stat">
                                <span>Meetings booked</span>
                                <strong>{ledgerStats.metCount}</strong>
                              </div>
                              <div className="tv-ledger-stat">
                                <span>Outcomes logged</span>
                                <strong>{ledgerStats.settledCount}</strong>
                              </div>
                            </div>
                          )}

                          {mutualMatchesList.length === 0 ? (
                            <div className="tv-c-intros-empty">
                              <h2>No mutual matches yet</h2>
                              <p>
                                Once both you and the other person click &ldquo;Want to meet&rdquo;, LokaChat unlocks a warm double opt-in CC intro, live Voice Room, and follow-up tracker here.
                              </p>
                              <div className="tv-c-empty-actions">
                                <button
                                  type="button"
                                  className="tv-c-obsidian-btn"
                                  onClick={() => setViewMode(hasSearched ? 'results' : 'home')}
                                >
                                  <span>Back to Twin Lounge</span>
                                  <IconArrowRight size={13.5} />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="tv-c-intros-list">
                              {mutualMatchesList.map((session) => {
                                const person = sessionToPlatformPerson(session);
                                const candFirst = firstNameOf(person.name);
                                const linkedRec = receptionByCandidateKey.get(person.key);
                                const betForCand = ledgerBets.find((b) => b.candidateKey === person.key);
                                const settleKey = betForCand?.betId || `cand:${person.key}`;
                                const isSettling = settlingBetId === settleKey;
                                const ccSeed = {
                                  ownerName: ownerDisplayName,
                                  candidateName: person.name,
                                  intentTitle:
                                    linkedRec?.intentTitle ||
                                    session.intent ||
                                    intentCard.want ||
                                    selectedIdea.title,
                                  sharedHighlights:
                                    linkedRec?.sharedHighlights ||
                                    extractSharedHighlights(person, session),
                                  ownerEmail: linkedRec?.ownerEmail || journeyProfile?.email,
                                  candidateEmail: linkedRec?.candidateEmail,
                                  ccIntroSubject: linkedRec?.ccIntroSubject,
                                  ccIntroBody: linkedRec?.ccIntroBody,
                                };
                                const genCc = buildBoardyCcIntro(ccSeed);
                                const ccSubj = ccSeed.ccIntroSubject || genCc.subject;
                                const ccBody = ccSeed.ccIntroBody || genCc.body;
                                const ccMailto = buildBoardyCcMailtoUrl(ccSeed);
                                const isHighlighted = approvedTraySessionId === session.sessionId;

                                return (
                                  <article
                                    key={session.sessionId}
                                    className={`tv-c-intro-card ${isHighlighted ? 'is-highlighted' : ''}`}
                                  >
                                    <div className="tv-c-intro-top">
                                      <div className="tv-c-intro-person">
                                        <div className="tv-c-person-avatar">
                                          {person.avatarUrl ? (
                                            <img
                                              src={person.avatarUrl}
                                              alt={person.name}
                                              onError={(e) => {
                                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                                              }}
                                            />
                                          ) : null}
                                          <span>{getInitials(person.name)}</span>
                                        </div>
                                        <div className="tv-c-intro-id">
                                          <div className="tv-c-intro-name-row">
                                            <h3>{person.name}</h3>
                                            <span className="tv-c-cue is-emerald">
                                              Mutual Match ✓
                                            </span>
                                          </div>
                                          <p>
                                            {getSubtleRoleSuffix(person)}
                                            {session.intent ? ` · ${session.intent}` : ''}
                                          </p>
                                        </div>
                                      </div>

                                      <span className="tv-c-score-pill">
                                        {session.mutualFitScore} / 100
                                      </span>
                                    </div>

                                    <div className="tv-doi-cc-card">
                                      <div className="tv-doi-cc-meta">
                                        <div>
                                          <span className="tv-doi-cc-key">From</span>
                                          <strong>LokaChat Matchmaker</strong>
                                        </div>
                                        <div>
                                          <span className="tv-doi-cc-key">To</span>
                                          <span>You &amp; {candFirst}</span>
                                        </div>
                                        <div>
                                          <span className="tv-doi-cc-key">Subject</span>
                                          <strong>{ccSubj}</strong>
                                        </div>
                                      </div>
                                      <p className="tv-doi-cc-body">{ccBody}</p>
                                    </div>

                                    <div className="tv-doi-actions-row">
                                      <button
                                        type="button"
                                        className="tv-c-obsidian-btn"
                                        onClick={() => handleEnterRoomFromSession(session)}
                                      >
                                        <IconMic size={13.5} />
                                        <span>Enter Live Voice Room</span>
                                      </button>
                                      <a
                                        className="tv-c-hairline-btn tv-doi-link-btn"
                                        href={ccMailto}
                                        onClick={() => {
                                          void navigator.clipboard
                                            ?.writeText(`Subject: ${ccSubj}\n\n${ccBody}`)
                                            .catch(() => {});
                                          showToast(`Opened & copied double opt-in CC intro for ${candFirst}`);
                                        }}
                                      >
                                        <IconMail size={13} />
                                        <span>Send CC Intro Email ↗</span>
                                      </a>
                                    </div>

                                    {/* Integrated Follow-Up Status Tracker (100% synced with ledgerBets) */}
                                    <div className="tv-mutual-followup-block">
                                      {betForCand?.outcomeStage && !isSettling ? (
                                        <div className="tv-ledger-settled-strip">
                                          <div className="tv-ledger-settled-info">
                                            <span className={`tv-ledger-outcome-pill is-${betForCand.outcomeStage}`}>
                                              {formatOutcomeStageLabel(betForCand.outcomeStage)}
                                            </span>
                                            {betForCand.outcomeNote && (
                                              <span className="tv-ledger-outcome-note">{betForCand.outcomeNote}</span>
                                            )}
                                          </div>
                                          <button
                                            type="button"
                                            className="tv-c-text-action"
                                            onClick={() => {
                                              setSettlingBetId(settleKey);
                                              setSettleStage(betForCand.outcomeStage || 'met');
                                              setSettleReason(betForCand.outcomeReason || 'trust');
                                              setSettleNote(betForCand.outcomeNote || '');
                                            }}
                                          >
                                            Edit status
                                          </button>
                                        </div>
                                      ) : isSettling ? (
                                        <div className="tv-ledger-settle-form">
                                          <div className="tv-ledger-form-row is-two">
                                            <label>
                                              <span>Follow-up status</span>
                                              <select
                                                value={settleStage}
                                                onChange={(e) => setSettleStage(e.target.value as OutcomeStage)}
                                              >
                                                <option value="met">Met</option>
                                                <option value="second_meeting">2nd meeting</option>
                                                <option value="written_intent">Moving forward</option>
                                                <option value="wired">Closed</option>
                                                <option value="no_response">No reply</option>
                                                <option value="declined">Not a fit</option>
                                              </select>
                                            </label>
                                            <label>
                                              <span>Main factor</span>
                                              <select
                                                value={settleReason}
                                                onChange={(e) => setSettleReason(e.target.value as OutcomeReason)}
                                              >
                                                <option value="trust">Trust &amp; rapport</option>
                                                <option value="timing">Timing</option>
                                                <option value="price">Terms / fit</option>
                                                <option value="other">Other</option>
                                              </select>
                                            </label>
                                          </div>
                                          <input
                                            type="text"
                                            className="tv-ledger-note-input"
                                            value={settleNote}
                                            onChange={(e) => setSettleNote(e.target.value)}
                                            placeholder="Optional quick note…"
                                          />
                                          <div className="tv-ledger-settle-actions">
                                            <button
                                              type="button"
                                              className="tv-c-hairline-btn"
                                              onClick={() => setSettlingBetId(null)}
                                            >
                                              Cancel
                                            </button>
                                            <button
                                              type="button"
                                              className="tv-c-obsidian-sm"
                                              onClick={() =>
                                                void handleEnsureAndSettleCandidate(person, betForCand)
                                              }
                                            >
                                              <span>Save status</span>
                                            </button>
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="tv-ledger-bet-foot">
                                          <span>Follow-up · In progress</span>
                                          <button
                                            type="button"
                                            className="tv-c-hairline-btn"
                                            onClick={() => {
                                              setSettlingBetId(settleKey);
                                              setSettleStage('met');
                                              setSettleReason('trust');
                                              setSettleNote('');
                                            }}
                                          >
                                            Update status
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </article>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}

                      {/* TAB 4: TWIN BRIEF & PASSED (Approved Materials Vault + Passed Records) */}
                      {introsTab === 'brief' && (
                        <div className="tv-rec-mgr">
                          {/* Quiet Built-In Safety Note */}
                          <section className="tv-redline-card is-compact" aria-label="Twin privacy guardrails">
                            <div className="tv-redline-head">
                              <IconShield size={14} />
                              <span>
                                Your Twin only shares the topics below on private match cards — it never discusses valuation, pricing, or makes commitments, and forwards anything else straight to you.
                              </span>
                            </div>
                          </section>

                          {/* Upper Section: What my Twin can share */}
                          <section className="tv-vault-card">
                            <div className="tv-vault-head">
                              <div>
                                <h2>What my Twin can share</h2>
                                <p>
                                  Curate the talking points {twinName} uses when someone opens your private match card.
                                </p>
                              </div>
                            </div>

                            <div className="tv-vault-list">
                              {approvedVault.items.map((item) => {
                                const isEditing = editingMaterialId === item.id;
                                return (
                                  <div key={item.id} className="tv-vault-item">
                                    {isEditing ? (
                                      <form
                                        className="tv-vault-edit-form"
                                        onSubmit={(e) => {
                                          e.preventDefault();
                                          const fd = new FormData(e.currentTarget);
                                          void handleSaveMaterialItem(item.id, {
                                            topic: String(fd.get('topic') || item.topic),
                                            approvedAnswer: String(fd.get('answer') || item.approvedAnswer),
                                            sourceRef: String(fd.get('sourceRef') || item.sourceRef),
                                          });
                                        }}
                                      >
                                        <input name="topic" defaultValue={item.topic} required />
                                        <textarea name="answer" rows={3} defaultValue={item.approvedAnswer} required />
                                        <div className="tv-vault-edit-foot">
                                          <input name="sourceRef" defaultValue={item.sourceRef} placeholder="Source note (optional)" />
                                          <div className="tv-vault-edit-btns">
                                            <button
                                              type="button"
                                              className="tv-c-hairline-btn"
                                              onClick={() => setEditingMaterialId(null)}
                                            >
                                              Cancel
                                            </button>
                                            <button type="submit" className="tv-c-obsidian-sm">
                                              Save
                                            </button>
                                          </div>
                                        </div>
                                      </form>
                                    ) : (
                                      <>
                                        <div className="tv-vault-item-head">
                                          <div>
                                            <strong>{item.topic}</strong>
                                          </div>
                                          <div className="tv-vault-item-btns">
                                            <button
                                              type="button"
                                              className="tv-c-text-action"
                                              onClick={() => setEditingMaterialId(item.id)}
                                            >
                                              Edit
                                            </button>
                                            <button
                                              type="button"
                                              className="tv-c-text-action"
                                              onClick={() => void handleDeleteMaterialItem(item.id)}
                                              aria-label={`Delete ${item.topic}`}
                                            >
                                              <IconTrash size={12.5} />
                                            </button>
                                          </div>
                                        </div>
                                        <p>{item.approvedAnswer}</p>
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <form className="tv-vault-add-form" onSubmit={handleAddMaterialItem}>
                              <strong>Add a topic</strong>
                              <input
                                type="text"
                                placeholder="Topic (e.g., Product overview)"
                                value={newMatTopic}
                                onChange={(e) => setNewMatTopic(e.target.value)}
                              />
                              <textarea
                                rows={2}
                                placeholder="What should your Twin say when asked about this?"
                                value={newMatAnswer}
                                onChange={(e) => setNewMatAnswer(e.target.value)}
                              />
                              <div className="tv-vault-add-foot">
                                <button
                                  type="submit"
                                  className="tv-c-obsidian-sm"
                                  disabled={!newMatTopic.trim() || !newMatAnswer.trim()}
                                >
                                  <IconPlus size={12.5} />
                                  <span>Add topic</span>
                                </button>
                              </div>
                            </form>
                          </section>

                          {/* Lower Section: Passed Records */}
                          <section className="tv-vault-card">
                            <div className="tv-vault-head">
                              <div>
                                <h2>Passed ({passedIntrosList.length})</h2>
                                <p>
                                  Anyone you pass on stays strictly private — they are never notified.
                                </p>
                              </div>
                            </div>

                            {passedIntrosList.length === 0 ? (
                              <p className="tv-vault-empty">No passed matches right now.</p>
                            ) : (
                              <div className="tv-c-intros-list">
                                {passedIntrosList.map((session) => {
                                  const person = sessionToPlatformPerson(session);
                                  const rl = receptionByCandidateKey.get(session.candidateKey);
                                  const declinedByThem = rl?.counterpartyDecision === 'declined';
                                  return (
                                    <article key={session.sessionId} className="tv-c-intro-card">
                                      <div className="tv-c-intro-top">
                                        <div className="tv-c-intro-person">
                                          <div className="tv-c-person-avatar">
                                            {person.avatarUrl ? (
                                              <img
                                                src={person.avatarUrl}
                                                alt={person.name}
                                                onError={(e) => {
                                                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                                                }}
                                              />
                                            ) : null}
                                            <span>{getInitials(person.name)}</span>
                                          </div>
                                          <div className="tv-c-intro-id">
                                            <div className="tv-c-intro-name-row">
                                              <h3>{person.name}</h3>
                                            </div>
                                            <p>{getSubtleRoleSuffix(person)}</p>
                                          </div>
                                        </div>

                                        {!declinedByThem && (
                                          <button
                                            type="button"
                                            className="tv-c-hairline-btn"
                                            onClick={() => void handleUndoPassMatch(session)}
                                          >
                                            Undo
                                          </button>
                                        )}
                                      </div>
                                      <p className="tv-c-intro-summary">
                                        {declinedByThem
                                          ? 'Not a match this time — contact details stayed private.'
                                          : `Passed silently — ${firstNameOf(person.name)} was never notified.`}
                                      </p>
                                    </article>
                                  );
                                })}
                              </div>
                            )}
                          </section>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ================= STATE 2: 1000x PEOPLE HUNTER & TWIN-TO-TWIN PRE-MATCH ENGINE ================= */}
            {screenState === 'focus' && selectedIdea && (
              <div className="tv-stage tv-stage-focus">
                <div className="tv-stage-nav">
                  <div className="tv-focus-nav-left">
                    <button
                      type="button"
                      className="tv-btn-ghost tv-btn-sm"
                      onClick={() => setScreenState('broadcast')}
                    >
                      <IconArrowLeft size={14} />
                      <span>Back</span>
                    </button>
                    <span className="tv-pill-channel">
                      {selectedIdea.intentBadge || 'ACTIVE INTENT'}
                    </span>
                    {selectedIdea.dealTarget && (
                      <span className="tv-mono-pill">{selectedIdea.dealTarget}</span>
                    )}
                    {selectedIdea.timestampLabel && (
                      <span className="tv-focus-time">{selectedIdea.timestampLabel}</span>
                    )}
                  </div>

                  {/* Secondary AI Advisor / Twin Direct Call Controls */}
                  <div className="tv-focus-nav-right">
                    <button
                      type="button"
                      className="tv-btn-ghost tv-btn-xs"
                      onClick={() => void startCallSession(selectedIdea, [primaryLegendForIdea])}
                      title={`Invite domain AI Advisor (${primaryLegendForIdea.name})`}
                    >
                      <IconSpark size={12} />
                      <span>Invite AI Advisor ({firstNameOf(primaryLegendForIdea.name)})</span>
                    </button>
                    <button
                      type="button"
                      className="tv-btn-ghost tv-btn-xs"
                      onClick={() => void startCallSession(selectedIdea, [])}
                    >
                      <IconMic size={12} />
                      <span>Talk with {twinName}</span>
                    </button>
                  </div>
                </div>

                <div className="tv-focus-scroll">
                  {/* Hero + Collapsible 100x Intent Dossier + Live X-Ray Launch Links */}
                  <div className="tv-focus-hero-card">
                    <div className="tv-focus-hero-top">
                      <div className="tv-focus-hero">
                        <h1>{selectedIdea.title}</h1>
                        <p>{selectedIdea.lookingFor || selectedIdea.hook}</p>
                      </div>
                      <div className="tv-dossier-toggle-cluster">
                        <button
                          type="button"
                          className="tv-btn-ghost tv-btn-xs"
                          onClick={() => setDossierExpanded((v) => !v)}
                        >
                          <IconSpark size={12} />
                          <span>
                            {dossierExpanded ? 'Hide 100x Dossier' : '100x Intent Dossier'}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="tv-btn-ghost tv-btn-xs"
                          disabled={amplifyingIntent}
                          onClick={() => void handleReAmplifyDossier()}
                          title="Re-amplify targeting criteria with your connected LLM"
                        >
                          <IconRefresh size={11} />
                          <span>{amplifyingIntent ? 'Amplifying…' : 'Amplify'}</span>
                        </button>
                      </div>
                    </div>

                    {dossierExpanded && activeDossier && (
                      <div className="tv-dossier-grid">
                        <div className="tv-dossier-cell">
                          <div className="tv-ms-index">Target Persona</div>
                          <p>{activeDossier.target_persona}</p>
                        </div>
                        <div className="tv-dossier-cell">
                          <div className="tv-ms-index">Deal Thesis</div>
                          <p>{activeDossier.deal_thesis}</p>
                        </div>
                        <div className="tv-dossier-cell">
                          <div className="tv-ms-index">Must-Have Signals</div>
                          <ul className="tv-dossier-list">
                            {activeDossier.must_have_signals.map((sig, i) => (
                              <li key={i}>{sig}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}

                    {/* Live X-Ray Launch Links */}
                    <div className="tv-xray-strip">
                      <span className="tv-xray-label">Live X-Ray Sweep:</span>
                      <a
                        className="tv-xray-link"
                        href={huntXrayUrls.x}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Search Live on X ↗
                      </a>
                      <a
                        className="tv-xray-link"
                        href={huntXrayUrls.linkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Search Live on LinkedIn ↗
                      </a>
                      <a
                        className="tv-xray-link"
                        href={huntXrayUrls.reddit}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Search Live on Reddit ↗
                      </a>
                      <a
                        className="tv-xray-link"
                        href={huntXrayUrls.github}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Search Live on GitHub ↗
                      </a>
                    </div>
                  </div>

                  {/* 100x SWARM TELEMETRY BAR + 4-PLATFORM AMPLIFICATION MATRIX */}
                  <div className="tv-swarm-matrix-panel">
                    <div className="tv-swarm-telemetry-bar">
                      <div className="tv-swarm-telemetry-left">
                        <span className="tv-dot-live" />
                        <strong>
                          ⚡ {swarmMode === '100x' ? '100x Swarm' : swarmMode === '10x' ? '10x Swarm' : 'Standard'} Active
                        </strong>
                        <span className="tv-sep">·</span>
                        <span>
                          {swarmReport?.queriesExecuted ?? effectiveStage2Matrix.length} Parallel Queries Executed
                        </span>
                        <span className="tv-sep">·</span>
                        <span>
                          {(swarmReport?.candidatesScanned ?? corpusCount).toLocaleString()}+ Profiles Scanned
                        </span>
                        <span className="tv-sep">·</span>
                        <span>{huntedPeople.length} Candidates Ranked</span>
                      </div>

                      <div className="tv-swarm-multiplier-pills" role="group" aria-label="Swarm Depth Multiplier">
                        {(
                          [
                            ['standard', 'Standard (12)'],
                            ['10x', '10x Swarm (24)'],
                            ['100x', '⚡ 100x Swarm (40+)'],
                          ] as Array<[SwarmMode, string]>
                        ).map(([m, label]) => (
                          <button
                            key={m}
                            type="button"
                            className={`tv-mult-pill ${swarmMode === m ? 'is-active' : ''}`}
                            disabled={huntLoading}
                            onClick={() => handleSwitchSwarmMode(m)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 4-Column Architectural Multi-Platform Sourcing Grid */}
                    <div className="tv-platform-matrix-grid">
                      {(
                        [
                          {
                            id: 'x' as const,
                            name: 'X / Twitter',
                            count: swarmReport?.reachableChannels.x ?? platformFilterCounts.x,
                            unit: 'Reachable Handles',
                            sweepLabel: 'Live X Sweep ↗',
                            sweepUrl: huntXrayUrls.x,
                            needsSearchKeyHint: !hasSearchApiKey,
                            cls: 'is-plat-x',
                          },
                          {
                            id: 'linkedin' as const,
                            name: 'LinkedIn',
                            count: swarmReport?.reachableChannels.linkedin ?? platformFilterCounts.linkedin,
                            unit: 'Verified Profiles',
                            sweepLabel: 'Live LinkedIn Sweep ↗',
                            sweepUrl: huntXrayUrls.linkedin,
                            needsSearchKeyHint: !hasSearchApiKey,
                            cls: 'is-plat-li',
                          },
                          {
                            id: 'reddit' as const,
                            name: 'Reddit',
                            count: swarmReport?.reachableChannels.reddit ?? platformFilterCounts.reddit,
                            unit: 'Active Builders',
                            sweepLabel: 'Live Reddit Sweep ↗',
                            sweepUrl: huntXrayUrls.reddit,
                            needsSearchKeyHint: !hasSearchApiKey,
                            cls: 'is-plat-rd',
                          },
                          {
                            id: 'github' as const,
                            name: 'GitHub',
                            count: swarmReport?.reachableChannels.github ?? platformFilterCounts.github,
                            unit: 'Live Builders',
                            sweepLabel: 'Live GitHub Sweep ↗',
                            sweepUrl: huntXrayUrls.github,
                            needsSearchKeyHint: false,
                            cls: 'is-plat-gh',
                          },
                        ] as const
                      ).map((card) => {
                        const queriesForPlat = effectiveStage2Matrix.filter((m) => m.platform === card.id);
                        const primaryQuery = queriesForPlat[0]?.query || selectedIdea.query;
                        const isFiltered = huntPlatformFilter === card.id;
                        return (
                          <div
                            key={card.id}
                            className={`tv-matrix-card ${isFiltered ? 'is-selected' : ''}`}
                          >
                            <div className="tv-matrix-card-top">
                              <span className={`tv-plat-badge ${card.cls}`}>{card.name}</span>
                              <span className="tv-matrix-count">
                                <strong>{card.count}</strong> {card.unit}
                              </span>
                            </div>

                            <div className="tv-matrix-query" title={primaryQuery}>
                              <code>{primaryQuery}</code>
                            </div>

                            <div className="tv-matrix-card-foot">
                              <button
                                type="button"
                                className={`tv-btn-ghost tv-btn-xs ${isFiltered ? 'is-pressed' : ''}`}
                                onClick={() =>
                                  handleSelectPlatformFilter(isFiltered ? 'all' : card.id)
                                }
                              >
                                {isFiltered ? `All` : `Filter ${card.id === 'x' ? 'X' : card.name}`}
                              </button>
                              <a
                                href={card.sweepUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="tv-matrix-sweep-link"
                              >
                                {card.sweepLabel}
                              </a>
                              {card.needsSearchKeyHint && (
                                <button
                                  type="button"
                                  className="tv-link-btn tv-matrix-key-hint"
                                  onClick={() => setActiveModal('models')}
                                  title="Add an optional Tavily / Serper / Brave key to scrape unlimited live profiles directly"
                                >
                                  Connect Search Key
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Multi-Platform Filter Bar + Infinite Expansion + Auto Pre-Match Top 4 CTA */}
                  <div className="tv-hunter-engine">
                    <div className="tv-hunter-toolbar">
                      <div className="tv-platform-filters" role="tablist" aria-label="Platform source filters">
                        {(
                          [
                            ['all', 'All'],
                            ['x', 'X / Twitter'],
                            ['linkedin', 'LinkedIn'],
                            ['reddit', 'Reddit'],
                            ['github', 'GitHub'],
                            ['corpus', `${corpusCount.toLocaleString()} Graph`],
                          ] as Array<[HuntPlatformId, string]>
                        ).map(([pid, label]) => (
                          <button
                            key={pid}
                            type="button"
                            role="tab"
                            aria-selected={huntPlatformFilter === pid}
                            className={`tv-plat-pill ${huntPlatformFilter === pid ? 'is-active' : ''}`}
                            onClick={() => handleSelectPlatformFilter(pid)}
                          >
                            <span>{label}</span>
                            <span className="tv-plat-count">{platformFilterCounts[pid]}</span>
                          </button>
                        ))}
                      </div>

                      <div className="tv-hunter-ctas">
                        <button
                          type="button"
                          className="tv-btn-ghost tv-btn-sm"
                          disabled={huntLoading || huntExpanding || !huntHasMore}
                          onClick={() => void handleExpandHuntMore()}
                        >
                          <IconRefresh size={12} />
                          <span>
                            {huntExpanding ? 'Hunting More…' : 'Expand Hunt (+15 More)'}
                          </span>
                        </button>

                        <button
                          type="button"
                          className="tv-btn-primary tv-btn-sm tv-swarm-cta"
                          disabled={huntLoading || batchSwarmRunning || visibleHuntedPeople.length === 0}
                          onClick={() => void handleRunBatchPreMatchTop4()}
                        >
                          <IconZap size={13} />
                          <span>
                            {batchSwarmRunning && batchSwarmProgress
                              ? `Twin Negotiating (${batchSwarmProgress.done}/${batchSwarmProgress.total})…`
                              : 'Auto Pre-Match Top 4 (Twin ↔ Twin)'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="tv-orderbook-subbar">
                      <div className="tv-inline-match-title">
                        <span className={huntFromBackend || Object.keys(huntSourceStatus).length > 0 ? 'tv-dot-live' : 'tv-dot-muted'} />
                        <strong>
                          {completedPrechatCount > 0
                            ? `Live Deal Match Orderbook (${completedPrechatCount} Twin-Verified)`
                            : '1000x Multi-Platform People Hunter'}
                        </strong>
                        <span className="tv-inline-match-sub">
                          Showing {visibleHuntedPeople.length} verified profiles · Page {huntPage}
                          {huntSourceStatus.github?.startsWith('live_') ? ' · GitHub API Live' : ''}
                          {huntSourceStatus.tavily?.startsWith('tavily_live_') ? ' · Tavily Web Live' : ''}
                        </span>
                      </div>
                    </div>

                    {/* Clean Inline Ceramic Callout when LLM API Key is Needed for Twin Pre-Chat */}
                    {prechatNeedsKeyBanner && (
                      <div className="tv-llm-error-banner" role="alert">
                        <div className="tv-llm-error-copy">
                          <IconCpu size={14} />
                          <span>
                            Connect a Model API key (OpenAI / OpenRouter / DeepSeek / Anthropic / Gemini / Ollama) to run live 4-round Twin-to-Twin pre-qualification.
                          </span>
                        </div>
                        <div className="tv-llm-error-actions">
                          <button
                            type="button"
                            className="tv-btn-primary tv-btn-xs"
                            onClick={() => setActiveModal('models')}
                          >
                            <IconZap size={11} />
                            <span>Connect Model API Key</span>
                          </button>
                          <button
                            type="button"
                            className="tv-btn-ghost tv-btn-xs"
                            onClick={() => setPrechatNeedsKeyBanner(false)}
                          >
                            <IconX size={11} />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 2-Column Architectural Ceramic Candidate Grid + Inline Twin Negotiation Drawer */}
                    {huntLoading ? (
                      <div className="tv-hunter-grid">
                        {[1, 2, 3, 4].map((n) => (
                          <div key={n} className="tv-hunter-card is-loading">
                            <div className="tv-skeleton-line" />
                            <div className="tv-skeleton-line short" />
                            <div className="tv-skeleton-line" />
                          </div>
                        ))}
                      </div>
                    ) : visibleHuntedPeople.length === 0 ? (
                      <div className="tv-empty-box">
                        No profiles loaded in this platform tab yet. Click <strong>Expand Hunt (+10 More)</strong> or use the <strong>Live X-Ray Sweep</strong> links above (or add an optional Tavily key in Models &amp; API for live X &amp; LinkedIn scraping).
                      </div>
                    ) : (
                      <div className="tv-hunter-grid">
                        {visibleHuntedPeople.map((person) => {
                          const prechat = prechatByKey[person.key];
                          const isNegotiating = Boolean(prechatRunningKeys[person.key]);
                          const isExpanded = expandedTranscriptKey === person.key;
                          const platBadge = getPlatformBadgeInfo(person);
                          const verdictLabel =
                            prechat?.verdict === 'strong_match'
                              ? '🔥 Strong Match'
                              : prechat?.verdict === 'worth_exploring'
                                ? '⚡ Worth Exploring'
                                : '⏭️ Pass';
                          const verdictCls =
                            prechat?.verdict === 'strong_match'
                              ? 'is-strong'
                              : prechat?.verdict === 'worth_exploring'
                                ? 'is-explore'
                                : 'is-pass';
                          const mailtoHref = prechat ? buildPreChatMailtoUrl(person, prechat) : '';

                          return (
                            <article
                              key={person.key}
                              className={`tv-hunter-card ${prechat ? 'has-prechat' : ''} ${isExpanded ? 'is-expanded' : ''}`}
                            >
                              <div className="tv-hunter-card-head">
                                <div className="tv-builder-top">
                                  <div className="tv-builder-avatar">
                                    {person.avatarUrl ? (
                                      <img
                                        src={person.avatarUrl}
                                        alt={person.name}
                                        onError={(e) => {
                                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                                        }}
                                      />
                                    ) : null}
                                    <span>{getInitials(person.name)}</span>
                                  </div>
                                  <div className="tv-builder-id">
                                    <div className="tv-hunter-badges-row">
                                      <span className={`tv-plat-badge ${platBadge.cls}`}>
                                        {platBadge.label}
                                      </span>
                                      <span className="tv-fit-badge">{person.matchPct}% Fit</span>
                                    </div>
                                    <h3>{person.name}</h3>
                                    <div className="tv-builder-sub">{person.role}</div>
                                  </div>
                                </div>

                                {/* Direct Social Profile Links */}
                                <div className="tv-social-links">
                                  {person.twitterUrl && (
                                    <a
                                      href={person.twitterUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="tv-social-chip"
                                      title="Open X / Twitter profile"
                                    >
                                      X
                                    </a>
                                  )}
                                  {person.linkedinUrl && (
                                    <a
                                      href={person.linkedinUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="tv-social-chip"
                                      title="Open LinkedIn profile"
                                    >
                                      in
                                    </a>
                                  )}
                                  {person.githubUrl && (
                                    <a
                                      href={person.githubUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="tv-social-chip"
                                      title="Open GitHub profile"
                                    >
                                      GH
                                    </a>
                                  )}
                                  {person.redditUrl && (
                                    <a
                                      href={person.redditUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="tv-social-chip"
                                      title="Open Reddit profile"
                                    >
                                      r/
                                    </a>
                                  )}
                                </div>
                              </div>

                              <p className="tv-hunter-evidence">
                                {person.evidenceSnippet || person.reasons[0] || person.bio}
                              </p>

                              {/* Live Negotiating Pulse */}
                              {isNegotiating && (
                                <div className="tv-negotiating-strip" role="status">
                                  <span className="tv-micro-spinner" aria-hidden="true" />
                                  <span>
                                    {twinName} ↔ {firstNameOf(person.name)}&apos;s Proxy Twin negotiating (4 rounds)…
                                  </span>
                                </div>
                              )}

                              {/* Pre-Match Verdict Strip */}
                              {prechat && !isNegotiating && (
                                <div className={`tv-verdict-strip ${verdictCls}`}>
                                  <div className="tv-verdict-top">
                                    <span className="tv-verdict-score">
                                      <strong>{prechat.mutualFitScore}% Mutual Fit</strong> · {verdictLabel}
                                    </span>
                                    <button
                                      type="button"
                                      className="tv-verdict-toggle"
                                      onClick={() =>
                                        setExpandedTranscriptKey((curr) =>
                                          curr === person.key ? null : person.key,
                                        )
                                      }
                                    >
                                      <IconTranscript size={11} />
                                      <span>
                                        {isExpanded
                                          ? 'Hide Transcript'
                                          : `View Twin Transcript (${prechat.turns.length} turns)`}
                                      </span>
                                    </button>
                                  </div>
                                  <p className="tv-verdict-summary">{prechat.synergySummary}</p>
                                </div>
                              )}

                              {/* Expanded Inline Twin-to-Twin Negotiation Panel + One-Click Twin-Backed Warm Intros */}
                              {prechat && isExpanded && (
                                <div className="tv-prechat-drawer">
                                  <div className="tv-prechat-turns">
                                    {prechat.turns.map((t, ti) => (
                                      <div
                                        key={ti}
                                        className={`tv-prechat-turn ${t.speaker === 'my_twin' ? 'is-mine' : 'is-target'}`}
                                      >
                                        <div className="tv-prechat-turn-head">
                                          <strong>{t.speakerName}</strong>
                                          <span>
                                            {t.role} · R{t.round}
                                          </span>
                                        </div>
                                        <p>{t.message}</p>
                                      </div>
                                    ))}
                                  </div>

                                  {prechat.objectionsResolved.length > 0 && (
                                    <div className="tv-objections-box">
                                      <div className="tv-ms-index">Objections Resolved</div>
                                      <div className="tv-objection-pills">
                                        {prechat.objectionsResolved.map((ob, oi) => (
                                          <span key={oi} className="tv-objection-pill">
                                            <IconCheck size={10} />
                                            <span>{ob}</span>
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  <div className="tv-warm-intro-box">
                                    <div className="tv-ms-index">
                                      One-Click Twin-Backed Warm Intro (Recommended: {prechat.recommendedChannel.toUpperCase()})
                                    </div>
                                    <div className="tv-warm-intro-actions">
                                      <a
                                        className="tv-btn-primary tv-btn-xs"
                                        href={mailtoHref}
                                        onClick={() => {
                                          if (apiConnected) {
                                            void sendEmailInvites({
                                              room_id: `room_prechat_${Date.now().toString(36)}`,
                                              topic: selectedIdea.title,
                                              idea_id: selectedIdea.id,
                                              sender_name:
                                                journeyProfile?.username ||
                                                journeyProfile?.email?.split('@')[0] ||
                                                'Founder',
                                              sender_email: journeyProfile?.email,
                                              twin_name: twinName,
                                              invite_url: `${window.location.origin}${window.location.pathname}?idea=${encodeURIComponent(selectedIdea.id)}`,
                                              recipients: [
                                                {
                                                  key: person.key,
                                                  name: person.name,
                                                  org: person.org,
                                                  role: person.role,
                                                  domain: person.domain,
                                                  bio: person.bio,
                                                  twitter_url: person.twitterUrl,
                                                  linkedin_url: person.linkedinUrl,
                                                },
                                              ],
                                            });
                                          }
                                          showToast(`Opened Mail draft with Twin-negotiated intro for ${person.name}`);
                                        }}
                                      >
                                        <IconMail size={11} />
                                        <span>Send Email (Mail App)</span>
                                      </a>

                                      <button
                                        type="button"
                                        className="tv-btn-ghost tv-btn-xs"
                                        onClick={() => {
                                          navigator.clipboard?.writeText(prechat.warmIntroXDm);
                                          const targetUrl = person.twitterUrl || huntXrayUrls.x;
                                          window.open(targetUrl, '_blank', 'noopener,noreferrer');
                                          showToast(`Copied Twin-negotiated X DM & opened ${person.name}'s X`);
                                        }}
                                      >
                                        <IconCopy size={11} />
                                        <span>Send X DM</span>
                                      </button>

                                      <button
                                        type="button"
                                        className="tv-btn-ghost tv-btn-xs"
                                        onClick={() => {
                                          navigator.clipboard?.writeText(prechat.warmIntroLinkedinDm);
                                          const targetUrl = person.linkedinUrl || huntXrayUrls.linkedin;
                                          window.open(targetUrl, '_blank', 'noopener,noreferrer');
                                          showToast(`Copied LinkedIn note & opened ${person.name}'s LinkedIn`);
                                        }}
                                      >
                                        <IconCopy size={11} />
                                        <span>Send LinkedIn DM</span>
                                      </button>

                                      {person.redditUrl && (
                                        <button
                                          type="button"
                                          className="tv-btn-ghost tv-btn-xs"
                                          onClick={() => {
                                            navigator.clipboard?.writeText(prechat.warmIntroRedditDm);
                                            window.open(person.redditUrl, '_blank', 'noopener,noreferrer');
                                            showToast(`Copied Reddit DM & opened ${person.name}'s Reddit`);
                                          }}
                                        >
                                          <IconCopy size={11} />
                                          <span>Open Reddit</span>
                                        </button>
                                      )}

                                      <button
                                        type="button"
                                        className="tv-btn-ghost tv-btn-xs"
                                        onClick={() => handleLaunchRoomWithHandshake(person, prechat)}
                                      >
                                        <IconPhone size={11} />
                                        <span>Call / Live Room</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* Candidate Card Footer Actions */}
                              <div className="tv-builder-foot">
                                <button
                                  type="button"
                                  className={`${prechat ? 'tv-btn-ghost' : 'tv-btn-primary'} tv-btn-xs tv-btn-grow`}
                                  disabled={isNegotiating}
                                  onClick={() => void handleRunSingleTwinPreChat(person)}
                                >
                                  <IconZap size={12} />
                                  <span>
                                    {isNegotiating
                                      ? 'Negotiating…'
                                      : prechat
                                        ? 'Re-Run Twin Pre-Chat'
                                        : 'Twin Pre-Chat'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className={`${prechat ? 'tv-btn-primary' : 'tv-btn-ghost'} tv-btn-xs`}
                                  onClick={() => handleLaunchRoomWithHandshake(person, prechat)}
                                >
                                  <IconPhone size={12} />
                                  <span>Call / Room</span>
                                </button>
                                <button
                                  type="button"
                                  className="tv-btn-ghost tv-btn-xs"
                                  onClick={() => void handleSimulateCall(person)}
                                  title={`Trigger live SSE ring from ${person.name}`}
                                >
                                  <IconBell size={12} />
                                  <span>Ring</span>
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ================= STATE 3: IMMERSIVE APPLE / CHATGPT VOICE ROOM ================= */}
            {screenState === 'call' && selectedIdea && (
              <div className="tv-stage tv-stage-call">
                <div className="tv-stage-nav tv-voice-topbar">
                  <div className="tv-call-left-meta">
                    <button
                      type="button"
                      className="tv-btn-ghost tv-btn-sm tv-call-back-btn"
                      onClick={handleLeaveCallView}
                      title="Return to workspace"
                    >
                      <IconArrowLeft size={13} />
                      <span>Back</span>
                    </button>
                    <span className="tv-dot-live" aria-hidden="true" />
                    <strong className="tv-voice-topic">{customCallTopic || selectedIdea.title}</strong>
                    <span className="tv-call-timer">{formatElapsed(callElapsedSec)}</span>
                  </div>

                  <div className="tv-call-right-meta">
                    <button
                      type="button"
                      className="tv-btn-ghost tv-btn-sm"
                      onClick={() => {
                        const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(activeRoomId)}`;
                        navigator.clipboard?.writeText(url).then(
                          () => showToast('Room invite link copied'),
                          () => showToast(url),
                        );
                      }}
                      title="Copy shareable room invite link"
                    >
                      <IconCopy size={12} />
                      <span>Invite</span>
                    </button>

                    <button
                      type="button"
                      className="tv-btn-ghost tv-btn-sm"
                      onClick={() => setActiveModal('directory')}
                      title="Invite an expert or agent to join this Voice Room"
                    >
                      <IconPlus size={12.5} />
                      <span>Expert (46)</span>
                    </button>

                    <button
                      type="button"
                      className={`tv-btn-ghost tv-btn-sm ${transcriptOpen ? 'is-pressed' : ''}`}
                      onClick={() => setTranscriptOpen((open) => !open)}
                      title="Toggle room transcript"
                    >
                      <IconTranscript size={13} />
                      <span>Transcript ({callMessages.length})</span>
                    </button>

                    <div className="tv-c-menu-wrap" ref={voiceMoreMenuRef}>
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-sm tv-voice-more-btn"
                        aria-expanded={voiceMoreMenuOpen}
                        aria-haspopup="menu"
                        aria-label="More voice room options"
                        onClick={() => setVoiceMoreMenuOpen((open) => !open)}
                      >
                        ···
                      </button>

                      {voiceMoreMenuOpen && (
                        <div className="tv-c-popover" role="menu" aria-label="Voice room options">
                          <button
                            type="button"
                            role="menuitem"
                            className="tv-c-popover-item"
                            onClick={() => {
                              setVoiceMoreMenuOpen(false);
                              openTwinCenter('training');
                            }}
                          >
                            <IconBook size={14} />
                            <span>Twin Memory ({trainingEntries.length})</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="tv-c-popover-item"
                            onClick={() => {
                              setVoiceMoreMenuOpen(false);
                              setActiveModal('nostr');
                            }}
                          >
                            <IconLock size={14} />
                            <span>Privacy &amp; Encryption</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="tv-c-popover-item"
                            onClick={() => {
                              setVoiceMoreMenuOpen(false);
                              void handleToggleRealtimeVoice();
                            }}
                          >
                            <IconZap size={14} />
                            <span>
                              {realtimeState === 'live'
                                ? 'Disconnect Realtime Voice'
                                : 'Start Realtime Voice'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className={`tv-soundstage ${transcriptOpen ? 'has-transcript' : ''}`}>
                  {/* Clean Model Key Notice */}
                  {llmError && (
                    <div className="tv-llm-error-banner" role="alert">
                      <div className="tv-llm-error-copy">
                        <IconCpu size={14} />
                        <span>
                          {llmError.code === 'LLM_NOT_CONFIGURED'
                            ? 'Connect an AI key in Settings to talk live in the Voice Room.'
                            : llmError.detail}
                        </span>
                      </div>
                      <div className="tv-llm-error-actions">
                        <button
                          type="button"
                          className="tv-btn-primary tv-btn-xs"
                          onClick={() => setActiveModal('models')}
                        >
                          <IconZap size={11} />
                          <span>Connect AI Key</span>
                        </button>
                        <button
                          type="button"
                          className="tv-btn-ghost tv-btn-xs"
                          onClick={() => void handleSendCallMessage(undefined, llmError.lastUserText)}
                        >
                          <IconRefresh size={11} />
                          <span>Retry</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {realtimeNotice && (
                    <div className="tv-llm-error-banner" role="status">
                      <div className="tv-llm-error-copy">
                        <IconZap size={14} />
                        <span>{realtimeNotice}</span>
                      </div>
                      <div className="tv-llm-error-actions">
                        <button
                          type="button"
                          className="tv-btn-primary tv-btn-xs"
                          onClick={() => setActiveModal('models')}
                        >
                          <span>AI Settings</span>
                        </button>
                        <button
                          type="button"
                          className="tv-btn-ghost tv-btn-xs"
                          onClick={() => setRealtimeNotice(null)}
                        >
                          <IconX size={11} />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="tv-gravity-arena">
                    <div className="tv-gravity-orbit tv-gravity-orbit-outer" aria-hidden="true" />
                    <div className="tv-gravity-orbit tv-gravity-orbit-mid" aria-hidden="true" />

                    {/* Left Orbit: Clickable 1:1 AI Twin */}
                    <div className="tv-orbit-side tv-orbit-left">
                      <button
                        type="button"
                        className={`tv-orbit-guest tv-orbit-guest-btn ${speakingSpeaker === twinName ? 'is-speaking' : ''}`}
                        onClick={() => openTwinCenter('profile')}
                        title={`View ${twinName}`}
                      >
                        <div className="tv-orbit-avatar tv-guest-twin">
                          <span>{twinName.slice(0, 2).toUpperCase()}</span>
                          {speakingSpeaker === twinName && <i className="tv-voice-pulse" />}
                        </div>
                        <div className="tv-orbit-name">{twinName}</div>
                        <div className="tv-orbit-role">Your Twin</div>
                      </button>
                    </div>

                    {/* Center 104px Ink Fluid Particle Orb */}
                    <div className="tv-orbit-center">
                      <ParticleOrb
                        size={104}
                        speaking={Boolean(speakingSpeaker || micListening || llmThinking)}
                        label={`${twinName} Voice Core`}
                      />
                    </div>

                    {/* Right Orbit Guests — Click-to-Address any Participant */}
                    <div className="tv-orbit-side tv-orbit-right">
                      {callParticipants.length > 0 ? (
                        callParticipants.map((p) => {
                          const isAddressed = addressedParticipantKey === p.key;
                          return (
                            <button
                              key={p.key}
                              type="button"
                              className={`tv-orbit-guest tv-orbit-guest-btn ${speakingSpeaker === p.name ? 'is-speaking' : ''} ${isAddressed ? 'is-addressed' : ''}`}
                              onClick={() => {
                                setAddressedParticipantKey((curr) => (curr === p.key ? null : p.key));
                              }}
                              title={
                                isAddressed
                                  ? `Addressing ${p.name} — click to return to Auto-Rotate`
                                  : `Click to address ${p.name} directly`
                              }
                            >
                              <div className="tv-orbit-avatar">
                                {p.avatarUrl ? (
                                  <img
                                    src={p.avatarUrl}
                                    alt={p.name}
                                    onError={(e) => {
                                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                                    }}
                                  />
                                ) : null}
                                <span>{getInitials(p.name)}</span>
                                {speakingSpeaker === p.name && <i className="tv-voice-pulse" />}
                              </div>
                              <div className="tv-orbit-name">{firstNameOf(p.name)}</div>
                              <div className="tv-orbit-role">
                                {isAddressed ? 'Addressed' : p.org}
                              </div>
                            </button>
                          );
                        })
                      ) : (
                        <div className="tv-orbit-guest">
                          <div className="tv-orbit-avatar tv-orbit-you">
                            <span>YOU</span>
                          </div>
                          <div className="tv-orbit-name">You</div>
                          <div className="tv-orbit-role">Host</div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Centerpiece Live Caption OR Expanded Transcript (Zero Dev Jargon!) */}
                  {!transcriptOpen ? (
                    <div className="tv-live-caption" aria-live="polite">
                      {realtimeStreamingText ? (
                        <>
                          <div className="tv-live-caption-meta">
                            <span className="tv-speaking-pill">
                              <span className="tv-dot-live" />
                              <span>{realtimeVoiceClient.getSpeakerName()}</span>
                            </span>
                          </div>
                          <p className="tv-live-caption-text">“{realtimeStreamingText}”</p>
                        </>
                      ) : llmThinking ? (
                        <p className="tv-live-caption-text is-idle">
                          {relayAll ? 'Participants are responding…' : 'Thinking…'}
                        </p>
                      ) : latestMessage ? (
                        <>
                          <div className="tv-live-caption-meta">
                            {speakingSpeaker && (
                              <span className="tv-speaking-pill">
                                <span className="tv-dot-live" />
                                <span>Speaking · {speakingSpeaker}</span>
                              </span>
                            )}
                            <strong>{latestMessage.senderName}</strong>
                            <span>·</span>
                            <span>{latestMessage.senderRole}</span>
                          </div>
                          <p className="tv-live-caption-text">“{latestMessage.text}”</p>
                        </>
                      ) : (
                        <p className="tv-live-caption-text is-idle">
                          {worldManifestHash || hasConfiguredDirectLlm(byokConfig)
                            ? `Voice room ready · Speak or type below to talk with ${twinName}.`
                            : 'Voice room ready · Connect an AI key in Settings to start talking live.'}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="tv-call-feed" ref={chatScrollRef}>
                      {callMessages.length === 0 ? (
                        <div className="tv-empty-box">
                          No messages yet. Speak or type below to start the conversation.
                        </div>
                      ) : (
                        callMessages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`tv-msg ${msg.isUser ? 'is-user' : 'is-peer'}`}
                          >
                            <div className="tv-msg-meta">
                              <strong>{msg.senderName}</strong>
                              <span>{msg.senderRole}</span>
                              <span className="tv-msg-time">{msg.timestamp}</span>
                            </div>
                            <p>{msg.text}</p>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {/* Floating Centered Acoustic Control Dock (Sound · Unified Mic / Voice · End & Save) */}
                <div className="tv-voice-dock" role="toolbar" aria-label="Voice controls">
                  <button
                    type="button"
                    className={voiceLive ? 'is-sound-on' : ''}
                    onClick={() => {
                      const next = !voiceLive;
                      if (!next) stopAllActiveAudio();
                      voiceEngine.setEnabled(next);
                      if (realtimeState === 'live') {
                        realtimeVoiceClient.setSpeakerMuted(!next);
                      }
                      showToast(next ? 'Sound on' : 'Sound muted');
                    }}
                    title={voiceLive ? 'Mute room voices' : 'Unmute room voices'}
                  >
                    {voiceLive ? <IconVolume size={14} /> : <IconVolumeMute size={14} />}
                    <span>{voiceLive ? 'Sound On' : 'Muted'}</span>
                  </button>

                  <button
                    type="button"
                    className={micListening || realtimeState === 'live' ? 'is-mic-on' : ''}
                    onClick={() => {
                      if (realtimeState === 'live') {
                        const nextMuted = micListening;
                        realtimeVoiceClient.setMuted(nextMuted);
                        setMicListening(!nextMuted);
                        showToast(nextMuted ? 'Microphone muted' : 'Microphone live');
                      } else {
                        handleToggleMic();
                      }
                    }}
                    title={
                      micListening
                        ? 'Microphone live — click to stop listening'
                        : 'Click or hold Space to speak'
                    }
                  >
                    {micListening ? <IconMic size={14} /> : <IconMicOff size={14} />}
                    <span>
                      {realtimeState === 'live'
                        ? micListening
                          ? 'Live Voice On'
                          : 'Live Voice Muted'
                        : micListening
                          ? 'Listening…'
                          : 'Speak'}
                    </span>
                  </button>

                  <button
                    type="button"
                    className="tv-voice-dock-hangup"
                    onClick={() => void handleEndAndSaveCall()}
                  >
                    <IconPhoneOff size={14} />
                    <span>End &amp; Save</span>
                  </button>
                </div>

                {/* Addressing & Quick Prompt Strip */}
                <div className="tv-call-prompts">
                  {(() => {
                    const addressedObj = addressedParticipantKey
                      ? callParticipants.find((p) => p.key === addressedParticipantKey)
                      : null;
                    return addressedObj ? (
                      <button
                        type="button"
                        className="tv-address-pill is-active"
                        onClick={() => setAddressedParticipantKey(null)}
                        title="Click to clear and return to Auto-Rotate"
                      >
                        <span>Addressing: {addressedObj.name}</span>
                        <IconX size={11} />
                      </button>
                    ) : null;
                  })()}

                  {callParticipants.length > 1 && (
                    <button
                      type="button"
                      className={`tv-relay-toggle ${relayAll ? 'is-on' : ''}`}
                      onClick={() => setRelayAll((v) => !v)}
                      title="Have all participants respond sequentially"
                    >
                      <span className={relayAll ? 'tv-dot-live' : 'tv-dot-muted'} />
                      <span>Group Reply ({Math.min(3, callParticipants.length)})</span>
                    </button>
                  )}

                  {[
                    'Draft our 48-hour first milestone',
                    'What is the single biggest risk?',
                    'How should we split next steps?',
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="tv-prompt-chip"
                      disabled={llmThinking}
                      onClick={() => void handleSendCallMessage(undefined, prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                {/* Minimal Text Composer (Single Mic lives in floating Voice Dock above) */}
                <form className="tv-call-composer" onSubmit={(e) => void handleSendCallMessage(e)}>
                  <input
                    type="text"
                    className="tv-composer-input"
                    disabled={llmThinking}
                    placeholder={
                      llmThinking
                        ? 'Thinking…'
                        : micListening
                          ? 'Listening… speak naturally'
                          : 'Speak or type a message…'
                    }
                    value={callInput}
                    onChange={(e) => setCallInput(e.target.value)}
                  />
                  <button type="submit" className="tv-btn-primary" disabled={llmThinking || !callInput.trim()}>
                    <IconSend size={13} />
                    <span>{llmThinking ? 'Thinking…' : 'Send'}</span>
                  </button>
                </form>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Centered Private Match Activated Spotlight Modal (500px — Instant Step 2 Double Opt-In Confirmation) */}
      {optInSpotlightModal && (() => {
        const modalPerson = optInSpotlightModal.person;
        const modalFirst = firstNameOf(modalPerson.name);
        const modalToken = optInSpotlightModal.receptionLink.token;
        const modalUrl = buildReceptionUrl(modalToken);
        return (
          <div
            className="tv-modal-overlay tv-optin-overlay"
            role="presentation"
            onClick={() => setOptInSpotlightModal(null)}
          >
            <div
              className="tv-modal tv-optin-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`Private match activated for ${modalPerson.name}`}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="tv-icon-btn tv-optin-close"
                onClick={() => setOptInSpotlightModal(null)}
                aria-label="Close confirmation"
              >
                <IconX size={15} />
              </button>

              {/* 1. Top 3-Step Double Opt-In Bar */}
              <div className="tv-optin-stepper" role="list" aria-label="Double opt-in status">
                <span role="listitem" className="tv-optin-step is-done">
                  ✓ 1. You said yes
                </span>
                <span className="tv-optin-sep" aria-hidden="true">→</span>
                <span role="listitem" className="tv-optin-step is-current">
                  ● 2. Waiting on {modalFirst}
                </span>
                <span className="tv-optin-sep" aria-hidden="true">→</span>
                <span role="listitem" className="tv-optin-step">
                  3. Mutual CC Intro
                </span>
              </div>

              {/* 2. Dual-Avatar Private Bridge Visual */}
              <div className="tv-optin-bridge">
                <div className="tv-optin-actor">
                  <div className="tv-optin-twin-orb" aria-hidden="true">
                    {twinName.slice(0, 2).toUpperCase()}
                  </div>
                  <span className="tv-optin-actor-label">{twinName} · Your Twin</span>
                </div>

                <div className="tv-optin-bridge-mid">
                  <div className="tv-optin-bridge-track" aria-hidden="true">
                    <span className="tv-optin-dash" />
                    <span className="tv-optin-lock-pill">
                      <span aria-hidden="true">🔒</span>
                      <span>Private match card ready</span>
                    </span>
                    <span className="tv-optin-dash" />
                  </div>
                </div>

                <div className="tv-optin-actor">
                  <div className="tv-optin-person-avatar">
                    {modalPerson.avatarUrl ? (
                      <img
                        src={modalPerson.avatarUrl}
                        alt={modalPerson.name}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    ) : null}
                    <span>{getInitials(modalPerson.name)}</span>
                  </div>
                  <span className="tv-optin-actor-label">{modalFirst}</span>
                </div>
              </div>

              {/* 3. Clear 1-Sentence Human Copy */}
              <p className="tv-optin-copy">
                Contact details stay private until <strong>{modalFirst}</strong> also clicks &ldquo;Want to meet&rdquo;. As soon as both say yes, LokaChat sends a double opt-in CC email and unlocks your Voice Room.
              </p>

              {/* 4. Three Crystal-Clear Action Buttons */}
              <div className="tv-optin-actions">
                <button
                  type="button"
                  className="tv-c-obsidian-btn tv-optin-primary-btn"
                  onClick={() => {
                    setOptInSpotlightModal(null);
                    handlePreviewReceptionToken(modalToken);
                  }}
                >
                  <span>Preview {modalFirst}&apos;s decision card ↗</span>
                </button>

                <button
                  type="button"
                  className="tv-c-hairline-btn tv-optin-secondary-btn"
                  onClick={() => {
                    void navigator.clipboard?.writeText(modalUrl).catch(() => {});
                    setOptInLinkCopied(true);
                    showToast(`Copied private match link for ${modalFirst}`);
                  }}
                >
                  <IconCopy size={13} />
                  <span>{optInLinkCopied ? 'Copied private match link ✓' : 'Copy private match link'}</span>
                </button>

                <button
                  type="button"
                  className="tv-c-text-action tv-optin-done-btn"
                  onClick={() => {
                    setOptInSpotlightModal(null);
                    if (viewMode === 'results') {
                      handleAdvanceToNextMatch(modalPerson.key);
                    }
                  }}
                >
                  <span>Done · Review next match →</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Centered 5-Person Calibration Modal (560px) */}
      {calibrationOpen && (() => {
        const markedCount = Object.keys(calibrationVerdicts).length;
        const rejectReasons: CalibrationRejectReason[] = [
          'Wrong stage',
          'Wrong sector',
          'No path',
          'Already know',
        ];
        return (
          <div
            className="tv-modal-overlay"
            role="presentation"
            onClick={() => setCalibrationOpen(false)}
          >
            <div
              className="tv-modal tv-cal-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Quick 5-person check"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="tv-modal-header">
                <div>
                  <h2 style={{ margin: 0, fontSize: 16 }}>Quick 5-person check</h2>
                  <p style={{ margin: '3px 0 0', fontSize: 12.6, color: 'var(--tv-ink-secondary)' }}>
                    Tell {twinName} who fits — your top matches re-rank right away.
                  </p>
                </div>
                <button
                  type="button"
                  className="tv-icon-btn"
                  onClick={() => setCalibrationOpen(false)}
                  aria-label="Close calibration modal"
                >
                  <IconX size={15} />
                </button>
              </div>

              <div className="tv-modal-body">
                <div className="tv-cal-list">
                  {calibrationCandidates.map(({ person }) => {
                    const state = calibrationVerdicts[person.key];
                    const verdict = state?.verdict || 'right';
                    const whyLine =
                      person.reasons?.[0] ||
                      person.evidenceSnippet ||
                      person.bio ||
                      `${person.role} at ${person.org}`;
                    return (
                      <div key={person.key} className="tv-cal-row">
                        <div className="tv-cal-person">
                          <div className="tv-cal-name-row">
                            <strong>{person.name}</strong>
                            <span>{getSubtleRoleSuffix(person)}</span>
                          </div>
                          <p>{whyLine}</p>
                          {verdict === 'wrong' && (
                            <div className="tv-cal-reasons">
                              {rejectReasons.map((r) => (
                                <button
                                  key={r}
                                  type="button"
                                  className={`tv-cal-reason-chip ${state?.reason === r ? 'is-selected' : ''}`}
                                  onClick={() =>
                                    setCalibrationVerdicts((prev) => ({
                                      ...prev,
                                      [person.key]: { verdict: 'wrong', reason: r },
                                    }))
                                  }
                                >
                                  {r}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="tv-cal-toggle">
                          <button
                            type="button"
                            className={`tv-cal-btn ${verdict === 'right' ? 'is-right' : ''}`}
                            onClick={() =>
                              setCalibrationVerdicts((prev) => ({
                                ...prev,
                                [person.key]: { verdict: 'right' },
                              }))
                            }
                          >
                            ✓ Good fit
                          </button>
                          <button
                            type="button"
                            className={`tv-cal-btn ${verdict === 'wrong' ? 'is-wrong' : ''}`}
                            onClick={() =>
                              setCalibrationVerdicts((prev) => ({
                                ...prev,
                                [person.key]: {
                                  verdict: 'wrong',
                                  reason: prev[person.key]?.reason || 'Wrong stage',
                                },
                              }))
                            }
                          >
                            ✕ Skip
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="tv-cal-foot">
                  <span className="tv-cal-foot-hint">
                    {markedCount > 0
                      ? 'Your picks will re-rank your top 3 immediately.'
                      : 'Mark anyone who isn’t a fit, then save.'}
                  </span>
                  <div className="tv-cal-foot-btns">
                    <button
                      type="button"
                      className="tv-c-hairline-btn"
                      onClick={() => setCalibrationOpen(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="tv-c-obsidian-sm"
                      onClick={() => void handleSaveCalibrationAndHunt()}
                    >
                      <span>Save &amp; re-rank</span>
                      <IconArrowRight size={13} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Studio Modals */}
      <StudioModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        activeRoomId={activeRoomId}
        twinName={twinName}
        userEmail={journeyProfile.email}
        userPhone={journeyProfile.phone}
        phoneVerified={journeyProfile.phoneVerified}
        accountId={journeyProfile.accountId}
        walletAddress={journeyProfile.walletAddress || privy.privyWalletAddress || undefined}
        identityMode={journeyProfile.identityMode}
        sealedCount={sealedCount}
        onRenameTwin={handleRenameTwin}
        onSignOutSetup={handleSignOutSetup}
        initialSourcesTab={sourcesModalTab}
        trainingEntries={trainingEntries}
        onAddTrainingConclusion={handleAddTrainingConclusion}
        onDeleteTrainingConclusion={handleDeleteTrainingConclusion}
        scopes={scopes}
        actions={actionGrants}
        onUpdatePermissions={handleUpdatePermissions}
        corpusCount={corpusCount}
        apiConnected={apiConnected}
        onPullPersonIntoCall={handlePullPersonIntoCall}
        onByokUpdated={(cfg) => {
          setByokConfig(cfg);
          setLlmError(null);
        }}
        onToast={showToast}
      />

      {toast && (
        <div className="tv-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
};

export default TvClientApp;
