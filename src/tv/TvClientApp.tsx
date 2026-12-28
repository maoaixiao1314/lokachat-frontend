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
import { realtimeVoiceClient, type RealtimeVoiceState } from './realtimeVoiceClient';
import { resolveVoiceProfile, voiceEngine } from './voiceEngine';
import { webrtcClient, type WebRtcConnectionState } from './webrtcClient';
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
  IconRefresh,
  IconSearch,
  IconSend,
  IconSettings,
  IconSpark,
  IconTranscript,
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
  const [selectedIdeaId, setSelectedIdeaId] = useState<string>(INITIAL_IDEAS[0].id);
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

  // Real SQLite-persisted Twin permissions
  const [scopes, setScopes] = useState<Record<string, boolean>>({});
  const [actionGrants, setActionGrants] = useState<Record<string, boolean>>({});

  // BYOK config (reactive for live chat turns)
  const [byokConfig, setByokConfig] = useState<ByokConfig>(() => readByokConfig());

  // Twin Training conclusions (SQLite + local mirror)
  const [trainingEntries, setTrainingEntries] = useState<TwinTrainingEntry[]>(() => readLocalTraining());
  const savedCallMessageIdsRef = useRef<Set<string>>(new Set());
  const [hangupSummary, setHangupSummary] = useState<HangupSummary | null>(null);

  // LokaChat 2.0 — Boardy × Biseoting × 100x Open-Web Superconnector State
  const [intentAmplifierInput, setIntentAmplifierInput] = useState('');
  const [swarmMode, setSwarmMode] = useState<SwarmMode>('100x');
  const [enabledPlatforms, setEnabledPlatforms] = useState<Record<ConcreteHuntPlatform, boolean>>({
    x: true,
    linkedin: true,
    reddit: true,
    github: true,
    corpus: true,
  });
  const [pipelineTab, setPipelineTab] = useState<'scouting' | 'decisions' | 'connected'>('scouting');
  const [dealPresetsOpen, setDealPresetsOpen] = useState(false);
  const [matrixExpanded, setMatrixExpanded] = useState(true);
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

  useEffect(() => {
    return () => {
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
    const updateCount = () => setSealedCount(nostrClient.getStats().totalEvents);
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

    // Sort as a live Deal Match Orderbook: Twin-prequalified matches on top by mutualFitScore desc!
    return [...filtered].sort((a, b) => {
      const pa = prechatByKey[a.key];
      const pb = prechatByKey[b.key];
      if (pa && pb) return pb.mutualFitScore - pa.mutualFitScore;
      if (pa && !pb) return -1;
      if (!pa && pb) return 1;
      return b.matchPct - a.matchPct;
    });
  }, [huntPlatformFilter, huntedPeople, prechatByKey]);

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

  // Auto-run 100x Open-Web Swarm on mount so Landing IMMEDIATELY displays 35-40+ real people + live 4-platform counts!
  // Dependency strictly [journeyProfile] (never apiConnected) so the boot hunt ALWAYS completes cleanly.
  useEffect(() => {
    if (!journeyProfile || homeHuntBootedRef.current) return;
    homeHuntBootedRef.current = true;
    const bootIdea = INITIAL_IDEAS[0];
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

  const executeInitialHunt = useCallback(
    async (
      idea: IdeaItem,
      expandDossier = false,
      overrideSwarmMode?: SwarmMode,
      seedPeople?: PlatformPerson[],
      seedSwarmReport?: SwarmReport | null,
    ) => {
      const reqId = ++huntSessionIdRef.current;
      const cfg = readByokConfig();
      const effectiveMode = overrideSwarmMode || swarmMode;
      const effectiveLimit = effectiveMode === '100x' ? 40 : effectiveMode === '10x' ? 24 : 12;

      setHuntLoading(!(seedPeople && seedPeople.length > 0));
      setHuntExpanding(false);
      setHuntPlatformFilter('all');
      setHuntPage(1);
      setExpandedTranscriptKey(null);
      setPrechatNeedsKeyBanner(false);
      setDossierExpanded(expandDossier);
      setPrechatByKey(getPreChatOrderbookForIntent(idea.id));
      setHuntXrayUrls(buildXrayUrls(idea.query || idea.title));

      if (seedPeople && seedPeople.length > 0) {
        setHuntedPeople(seedPeople);
        setMatchedBuilders(seedPeople.slice(0, 3));
        if (seedSwarmReport) setSwarmReport(seedSwarmReport);
      }

      setAmplifyingIntent(true);
      const amplifyPromise = amplifyIntent(idea.lookingFor || idea.title, twinName)
        .then((dossier) => {
          if (huntSessionIdRef.current !== reqId) return;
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
      const list = rawList.map((p) => {
        if (!p.avatarUrl && FOUNDER_BY_KEY[p.key]?.avatarUrl) {
          return { ...p, avatarUrl: FOUNDER_BY_KEY[p.key].avatarUrl };
        }
        return {
          ...p,
          avatarUrl: p.avatarUrl ? resolveStandalonePortraitUrl(p.avatarUrl, apiConnected) : '',
        };
      });
      setHuntedPeople(list);
      setMatchedBuilders(list.slice(0, 3));
      setHuntFromBackend(huntRes.fromBackend);
      setHuntHasMore(huntRes.hasMore);
      setHuntSourceStatus(huntRes.sourceStatus);
      setHuntXrayUrls(huntRes.xrayUrls);
      setSwarmReport(huntRes.swarmReport);
      setHuntLoading(false);
      void amplifyPromise;
    },
    [activePlatformList, apiConnected, swarmMode, twinName],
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

  const handleQuickPresetHunt = useCallback(
    (preset: { label: string; ideaId?: string; query: string }) => {
      const found = preset.ideaId ? ideas.find((i) => i.id === preset.ideaId) : null;
      if (found) {
        setSelectedIdeaId(found.id);
        setPipelineTab('scouting');
        setDealPresetsOpen(false);
        void executeInitialHunt(found, false, swarmMode);
        showToast(`⚡ ${twinName} deployed (${swarmMode}) · ${preset.label}`);
        return;
      }
      setIntentAmplifierInput(preset.query);
    },
    [executeInitialHunt, ideas, showToast, swarmMode, twinName],
  );

  const handleAmplifyAndHuntSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const raw = intentAmplifierInput.trim();
      if (!raw) {
        const target = selectedIdea || ideas[0];
        if (target) {
          setPipelineTab('scouting');
          void executeInitialHunt(target, false, swarmMode);
          showToast(
            `⚡ ${twinName} deployed (${swarmMode}) across X, LinkedIn, Reddit, GitHub & 2,174 Graph`,
          );
        }
        return;
      }
      const newIdea: IdeaItem = {
        id: `live-hunt-${Date.now().toString(36)}`,
        channel: 'frontier',
        intentBadge: 'LIVE HUNT',
        timestampLabel: 'Live · Just now',
        dealTarget: '100x Amplified',
        title: raw.length > 88 ? `${raw.slice(0, 85)}…` : raw,
        lookingFor: raw,
        hook: raw,
        source: '100x Open-Web Superconnector',
        requiredScopes: [],
        impossibleBefore: 'Finding and qualifying high-signal counterparties across fragmented platforms manually took weeks.',
        aiUnlock: '100x Open-Web Swarm expands your criteria across X, LinkedIn, Reddit, GitHub & 2,174 Verified Founders while your Twin pre-qualifies top matches.',
        firstStep: `Launch Twin-to-Twin pre-qualification with the top 4 matched people for "${raw.slice(0, 60)}".`,
        broadcastLine: `Live custom hunt: ${raw}`,
        query: raw,
        pairKeys: [FEATURED_FOUNDERS[0].key, FEATURED_FOUNDERS[1].key],
        relLeft: 'Multi-Platform Hunt',
        relRight: 'Twin Pre-Match',
        isUserCreated: true,
      };
      setIdeas((prev) => [newIdea, ...prev]);
      setSelectedIdeaId(newIdea.id);
      setHighlightedIdeaId(newIdea.id);
      setIntentAmplifierInput('');
      setDealPresetsOpen(false);
      setPipelineTab('scouting');
      void executeInitialHunt(newIdea, false, swarmMode);
      showToast(`⚡ ${twinName} deployed on "${newIdea.title.slice(0, 48)}"`);
    },
    [executeInitialHunt, ideas, intentAmplifierInput, selectedIdea, showToast, swarmMode, twinName],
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
    async (person: PlatformPerson) => {
      if (!selectedIdea || prechatRunningKeys[person.key]) return;
      const sid = huntSessionIdRef.current;
      setPrechatNeedsKeyBanner(false);
      setPrechatRunningKeys((prev) => ({ ...prev, [person.key]: true }));
      const roomUrl = `${window.location.origin}${window.location.pathname}?idea=${encodeURIComponent(selectedIdea.id)}`;
      try {
        const res = await runTwinPreChat({
          intentId: selectedIdea.id,
          intent: selectedIdea.title,
          dealGoal: selectedIdea.lookingFor || selectedIdea.hook,
          myTwin: {
            name: twinName,
            ownerName: journeyProfile?.username || journeyProfile?.email?.split('@')[0] || 'Founder',
            thesis: dossierByIdeaId[selectedIdea.id]?.deal_thesis,
          },
          candidate: person,
          rounds: 4,
          roomUrl,
        });
        if (huntSessionIdRef.current !== sid) return;
        if (res.requiresApiKey) {
          setPrechatNeedsKeyBanner(true);
          showToast('Connect a Model API key in Models & API to run live Twin-to-Twin pre-qualification.');
          return;
        }
        if (!res.ok) {
          showToast(res.error || res.message || 'Twin pre-qualification failed');
          return;
        }
        setPrechatByKey((prev) => ({ ...prev, [person.key]: res }));
        refreshSavedSessions(selectedIdea.id);
        setExpandedTranscriptKey(person.key);
        setPipelineTab('decisions');
        showToast(
          `${twinName} ↔ ${firstNameOf(person.name)}'s Twin finished · ${res.mutualFitScore} / 100 Chemistry — ready for your decision`,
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
      selectedIdea,
      showToast,
      twinName,
    ],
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
      },
    ) => {
      voiceEngine.stopBroadcastSpeech();
      stopAllActiveAudio();
      voiceEngine.startRoomSession();

      const epoch = ++callSessionEpochRef.current;

      setSelectedIdeaId(idea.id);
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
      const roomRes = await createRoom({
        account_id: journeyProfile?.accountId || 'me',
        idea_id: idea.id,
        topic: idea.title,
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
      } else if (hasConfiguredDirectLlm(readByokConfig())) {
        showToast('Standalone room ready · Direct API active');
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

      // 4. Honest multi-channel outreach for real builders not live yet
      const realGuests = !opts?.skipEmailInvite
        ? participants.filter((p) => !isLegendKey(p.key))
        : [];
      if (realGuests.length > 0) {
        void triggerAutoEmailInvites(roomId, idea, realGuests, epoch);
      } else {
        setDispatchState({
          status: 'idle',
          deliveryStatus: '',
          names: [],
          subject: '',
          inviteUrl: '',
          dispatched: [],
          fromBackend: false,
        });
      }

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
      showToast,
      stopAllActiveAudio,
      triggerAutoEmailInvites,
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
      } else {
        const targetIdea = screenState === 'broadcast' ? airingIdea : selectedIdea;
        const legend = legendToPlatformPerson(pickLegendsForIdea(targetIdea)[0]);
        const realTwo = fallbackMatchForIdea(targetIdea, 0).slice(0, 2);
        // Pass initialUserMessage directly into startCallSession to eliminate stale closure bug!
        void startCallSession(targetIdea, [legend, ...realTwo], {
          initialUserMessage: clean,
        });
        showToast(`Heard “${clean.slice(0, 48)}” — joining live room`);
      }
    },
    [airingIdea, handleSendCallMessage, screenState, selectedIdea, showToast, startCallSession],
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
    setScreenState('broadcast');

    if (totalAdded > 0) {
      setHangupSummary({
        topic: selectedIdea.title,
        twinName,
        totalAdded,
        userCount,
        twinCount,
        turnsCount: callMessages.length,
      });
      showToast(`Room ended · Persisted ${totalAdded} conclusions into SQLite`);
    } else {
      showToast('Room closed & archived in SQLite');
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
        window.setTimeout(() => {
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
            window.setTimeout(() => presentIncomingCall(confirmedCall, true), 550);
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
  const startStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (screenState !== 'broadcast') return;
    if ((e.target as HTMLElement).closest('button, a, input')) return;
    dragOriginRef.current = { x: e.clientX, y: e.clientY, person: null };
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

  if (!journeyProfile) {
    return (
      <OnboardingGate
        onComplete={(profile) => {
          setJourneyProfile(profile);
          setTwinName(profile.name);
          setByokConfig(readByokConfig());
          showToast(
            profile.phoneVerified
              ? `${profile.name} ready · Email & SMS verified — welcome to LokaChat 2.0`
              : profile.identityMode === 'standalone'
                ? `${profile.name} ready in On-Device Vault — welcome to LokaChat`
                : `${profile.name} persisted to SQLite — welcome to LokaChat`,
          );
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
      const swarmRes = await runTwinBatchSwarm({
        intentId: selectedIdea.id,
        intent: selectedIdea.title,
        dealGoal: selectedIdea.lookingFor || selectedIdea.hook,
        myTwin: {
          name: twinName,
          ownerName: journeyProfile?.username || journeyProfile?.email?.split('@')[0] || 'Founder',
          thesis: activeDossier?.deal_thesis,
        },
        candidates: targets,
        roomUrl,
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
        setPipelineTab('decisions');
        showToast('Connect a Model API key in Models & API to unleash Twin-to-Twin swarm pre-screening.');
      } else if (!swarmRes.ok) {
        showToast(swarmRes.error || 'Twin batch pre-qualification failed');
      } else if (swarmRes.results.length > 0) {
        const top = swarmRes.results[0];
        refreshSavedSessions(selectedIdea.id);
        setExpandedTranscriptKey(top.candidateKey);
        setPipelineTab('decisions');
        showToast(
          `Lounge ranked ${swarmRes.results.length} Chemistry Reports · #1 ${firstNameOf(top.candidateName)} (${top.mutualFitScore}/100)`,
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

  const handleApproveMatch = async (
    session: TwinPreChatResult,
    channel?: 'email' | 'x' | 'linkedin' | 'reddit',
  ) => {
    const chosenChannel = channel || session.recommendedChannel || 'email';
    await savePreChatDecision(
      session.intentId,
      session.candidateKey,
      session.sessionId,
      'approved',
      chosenChannel,
    );
    refreshSavedSessions(selectedIdea.id);
    setApprovedTraySessionId(session.sessionId);
    setPipelineTab('connected');
    showToast(`Approved ${session.candidateName} · Warm Intro unlocked in Matched & Connected`);
  };

  const handlePassMatchSilent = async (session: TwinPreChatResult) => {
    await savePreChatDecision(
      session.intentId,
      session.candidateKey,
      session.sessionId,
      'passed',
    );
    refreshSavedSessions(selectedIdea.id);
    showToast(`Passed silently · ${session.candidateName} was never notified`);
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

  const awaitingDecisionList = savedSessions.awaiting_decision;
  const matchedConnectedList = savedSessions.matched_connected;
  const activeNegotiatingCount = Object.keys(prechatRunningKeys).length;
  const llmReadyForPreChat = hasConfiguredDirectLlm(byokConfig) || apiConnected;

  const getPlatformBadgeInfo = (person: PlatformPerson): { label: string; cls: string } => {
    const sp = person.sourcePlatform;
    if (sp === 'x') return { label: 'X Live', cls: 'is-plat-x' };
    if (sp === 'linkedin') return { label: 'LinkedIn', cls: 'is-plat-li' };
    if (sp === 'reddit') return { label: 'Reddit Live', cls: 'is-plat-rd' };
    if (sp === 'github') return { label: 'GitHub Live', cls: 'is-plat-gh' };
    return { label: 'Verified Graph', cls: 'is-plat-graph' };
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

      {/* Architectural Ceramic White Desktop Chassis */}
      <div className="tv-chassis">
        {/* ======================== TOP TELEMETRY BAR ======================== */}
        <header className="tv-topbar">
          <div className="tv-brand-cluster">
            <button
              type="button"
              className="tv-brand-btn"
              onClick={() => setScreenState('broadcast')}
              title="Return to Broadcast"
            >
              <LokaBrandMark size={24} />
              <span className="tv-brand-name">LokaChat</span>
            </button>

            {apiConnected ? (
              <span
                className="tv-status-dot-label is-online"
                title={`API Connected · loka-platform SQLite WAL (${sseConnected ? 'SSE Live' : 'HTTP Ready'})`}
              >
                <span className="tv-dot-live" />
                <span>Live</span>
              </span>
            ) : hasConfiguredDirectLlm(byokConfig) ? (
              <button
                type="button"
                className="tv-status-dot-label is-online tv-status-btn"
                onClick={() => setActiveModal('models')}
                title={`Standalone Direct API Ready (${byokConfig.provider}${byokConfig.model ? ` · ${byokConfig.model}` : ''})`}
              >
                <span className="tv-dot-live" />
                <span>Direct API Ready</span>
              </button>
            ) : (
              <button
                type="button"
                className="tv-status-dot-label tv-status-btn"
                onClick={() => setActiveModal('models')}
                title="Plug in your OpenAI / OpenRouter / DeepSeek / Anthropic / Gemini / HuggingFace / Ollama key to run live"
              >
                <IconZap size={11} />
                <span>Add API Key</span>
              </button>
            )}

            <button
              type="button"
              className="tv-twin-top-chip"
              onClick={() => openTwinCenter('profile')}
              title="View My Twin · Trust Passport & Permissions"
            >
              <span className="tv-twin-mini-badge">{twinName.slice(0, 2).toUpperCase()}</span>
              <span className="tv-twin-chip-name">{twinName}</span>
            </button>
          </div>

          {/* 5 Pure Ceramic Circular Icon Buttons */}
          <div className="tv-toolbar">
            <button
              type="button"
              className="tv-icon-circle"
              onClick={() => void handleSimulateCall()}
              title="Trigger Live SSE Incoming Call"
              aria-label="Trigger Live SSE Incoming Call"
              data-tip="Test Call"
            >
              <IconBell size={15.5} />
            </button>

            <button
              type="button"
              className="tv-icon-circle"
              onClick={() => setActiveModal('nostr')}
              title={`Nostr E2EE Vault (${sealedCount} sealed)`}
              aria-label="Nostr E2EE Vault"
              data-tip="Nostr E2EE"
            >
              <IconLock size={15.5} />
              <span className="tv-icon-live-pip" aria-hidden="true" />
              {sealedCount > 0 && (
                <span className="tv-icon-badge">{sealedCount > 99 ? '99+' : sealedCount}</span>
              )}
            </button>

            <button
              type="button"
              className="tv-icon-circle"
              onClick={() => setActiveModal('models')}
              title="Models & API · Live Integrations"
              aria-label="Models & API"
              data-tip="Models & API"
            >
              <IconZap size={15.5} />
              {Boolean(byokConfig.provider) && <span className="tv-icon-live-pip" aria-hidden="true" />}
            </button>

            <button
              type="button"
              className="tv-icon-circle"
              onClick={() => openTwinCenter('profile')}
              title="View My Twin · Trust Passport & Permissions"
              aria-label="My 1:1 Twin Center"
              data-tip="My Twin"
            >
              <IconSettings size={15.5} />
              {trainingEntries.length > 0 && (
                <span className="tv-icon-badge">
                  {trainingEntries.length > 99 ? '99+' : trainingEntries.length}
                </span>
              )}
            </button>

            <button
              type="button"
              className="tv-icon-circle"
              onClick={() => setActiveModal('directory')}
              title={`Search Legends, GitHub Agents & ${corpusCount.toLocaleString()} Builders`}
              aria-label={`Search Legends, GitHub Agents & ${corpusCount.toLocaleString()} Builders`}
              data-tip={`Directory (${corpusCount.toLocaleString()})`}
            >
              <IconSearch size={15.5} />
            </button>
          </div>
        </header>

        {/* ======================== MAIN 2-COLUMN WORKSPACE ======================== */}
        <div className="tv-body">
          <section
            className={`tv-screen ${dragState.active ? 'is-dragging' : ''}`}
            onPointerDown={startStagePointerDown}
          >
            <div className="tv-screen-sheen" aria-hidden="true" />

            {/* ================= STATE 1: LOKACHAT 2.0 — BOARDY × BISEOTING × 100x OPEN-WEB SUPERCONNECTOR ================= */}
            {screenState === 'broadcast' && (
              <div className="tv-stage tv-stage-broadcast">
                {/* ZONE 1: BOARDY CONVERSATIONAL CONCIERGE HEADER */}
                <div className="tv-concierge-hero">
                  <div className="tv-concierge-head">
                    <div className="tv-concierge-title-row">
                      <button
                        type="button"
                        className="tv-twin-inline-trigger"
                        onClick={() => openTwinCenter('profile')}
                        title="View My Twin · Trust Passport & Permissions"
                      >
                        <span className="tv-dot-live" />
                        <strong className="tv-concierge-heading">
                          Tell {twinName} who you need to meet
                        </strong>
                      </button>
                      <span className="tv-sep">·</span>
                      <span className="tv-concierge-sub">
                        100x Open-Web Swarm (X · LinkedIn · Reddit · GitHub · {corpusCount.toLocaleString()} Graph)
                      </span>
                    </div>

                    <div className="tv-concierge-head-actions">
                      <button
                        type="button"
                        className={`tv-btn-ghost tv-btn-xs ${dealPresetsOpen ? 'is-pressed' : ''}`}
                        onClick={() => setDealPresetsOpen((o) => !o)}
                      >
                        <IconSpark size={12} />
                        <span>Deal Presets ({visibleIdeas.length})</span>
                      </button>
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-xs"
                        onClick={() => openFocus(selectedIdea, true, swarmMode, huntedPeople, swarmReport)}
                        title="Inspect full 100x Intent Dossier & Deal Thesis"
                      >
                        <span>100x Dossier</span>
                        <IconArrowRight size={11} />
                      </button>
                    </div>
                  </div>

                  {/* Prominent Porcelain Command Input with Inline Mic + Multiplier + Deploy CTA */}
                  <form className="tv-amplifier-bar tv-concierge-bar" onSubmit={handleAmplifyAndHuntSubmit}>
                    <button
                      type="button"
                      className={`tv-inline-mic-btn ${micListening ? 'is-live' : ''}`}
                      onClick={handleToggleMic}
                      title={micListening ? 'Stop voice input' : `Speak to ${twinName} (Boardy voice-first)`}
                      aria-label={micListening ? 'Stop voice input' : 'Start voice input'}
                    >
                      {micListening ? <IconMic size={14} /> : <IconMicOff size={14} />}
                    </button>

                    <div className="tv-amplifier-input-wrap">
                      <input
                        type="text"
                        className="tv-amplifier-input"
                        placeholder='e.g. "Find AI infra seed investors writing $100K checks" or "Profitable SaaS founders for cash-flow deals"...'
                        value={intentAmplifierInput}
                        onChange={(e) => setIntentAmplifierInput(e.target.value)}
                      />
                    </div>

                    <div className="tv-swarm-depth-seg" role="group" aria-label="Swarm Depth">
                      {(
                        [
                          ['standard', '1x'],
                          ['10x', '10x'],
                          ['100x', '⚡ 100x'],
                        ] as Array<[SwarmMode, string]>
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          className={`tv-depth-btn ${swarmMode === mode ? 'is-active' : ''}`}
                          onClick={() => handleSwitchSwarmMode(mode)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <button type="submit" className="tv-btn-primary tv-amplifier-cta">
                      <IconZap size={13} />
                      <span>Deploy {twinName} →</span>
                    </button>
                  </form>

                  {/* Compact Platform Toggles + 4 Quick-Scenario Pills */}
                  <div className="tv-finder-controls-row">
                    <div className="tv-plat-toggles" role="group" aria-label="Active Sourcing Platforms">
                      {(
                        [
                          ['x', 'X / Twitter'],
                          ['linkedin', 'LinkedIn'],
                          ['reddit', 'Reddit'],
                          ['github', 'GitHub'],
                          ['corpus', `${corpusCount.toLocaleString()} Graph`],
                        ] as Array<[ConcreteHuntPlatform, string]>
                      ).map(([pid, label]) => {
                        const isOn = enabledPlatforms[pid];
                        return (
                          <button
                            key={pid}
                            type="button"
                            className={`tv-plat-toggle ${isOn ? 'is-on' : ''}`}
                            onClick={() => handleToggleLandingPlatform(pid)}
                            aria-pressed={isOn}
                          >
                            <span className={isOn ? 'tv-dot-live' : 'tv-dot-muted'} />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="tv-quick-presets">
                      {[
                        { label: 'Cash-Flow SaaS', ideaId: 'cashflow-saas-listing', query: 'profitable B2B AI SaaS founders cash-flow listing' },
                        { label: 'Seed Investors', ideaId: 'seed-ai-infra-round', query: 'AI infrastructure seed investors $100K checks' },
                        { label: 'Founding CTO', ideaId: 'founding-cto-voice-ai', query: 'Founding CTO WebRTC real-time voice AI' },
                        { label: 'Enterprise Buyers', ideaId: 'enterprise-ciso-agent-auth', query: 'Enterprise CISO AI agent identity buyers' },
                      ].map((preset) => {
                        const isCurr = selectedIdea.id === preset.ideaId;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            className={`tv-preset-chip ${isCurr ? 'is-active' : ''}`}
                            onClick={() => handleQuickPresetHunt(preset)}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* COLLAPSIBLE DEAL PRESETS (16) DRAWER — Clean 2-Lane Porcelain Intent Wall on Demand */}
                {dealPresetsOpen && (
                  <div className="tv-presets-drawer">
                    <div className="tv-presets-drawer-head">
                      <div className="tv-stage-kicker">
                        <strong>Curated Deal &amp; Talent Intents ({visibleIdeas.length})</strong>
                        <span className="tv-sep">·</span>
                        <span>Click any card to deploy {twinName} on that deal immediately</span>
                      </div>
                      <div className="tv-presets-drawer-actions">
                        <button
                          type="button"
                          className="tv-btn-ghost tv-btn-xs"
                          onClick={() => {
                            const next = !soundOn;
                            setSoundOn(next);
                            if (!next) voiceEngine.stopBroadcastSpeech();
                            else if (airingIdea) voiceEngine.speakBroadcastLine(airingIdea.broadcastLine);
                          }}
                        >
                          {soundOn ? <IconVolume size={12} /> : <IconVolumeMute size={12} />}
                          <span>{soundOn ? 'Sound On' : 'Muted'}</span>
                        </button>
                        <button
                          type="button"
                          className="tv-btn-ghost tv-btn-xs"
                          onClick={() => setPaused((p) => !p)}
                        >
                          {paused ? <IconPlay size={12} /> : <IconPause size={12} />}
                          <span>{paused ? 'Resume' : 'Pause'}</span>
                        </button>
                        <button
                          type="button"
                          className="tv-icon-btn"
                          onClick={() => setDealPresetsOpen(false)}
                          aria-label="Close deal presets"
                        >
                          <IconX size={13} />
                        </button>
                      </div>
                    </div>

                    <div className={`tv-river tv-river-drawer ${paused || dragState.active ? 'is-all-paused' : ''}`}>
                      {tracks.map((laneIdeas, trackIdx) => {
                        const loopItems = laneIdeas.length > 0 ? [...laneIdeas, ...laneIdeas] : [];
                        const laneFrozen = hoveredTrack === trackIdx || paused || dragState.active;
                        const durations = [108, 122];
                        const durationSec = durations[trackIdx % durations.length];
                        return (
                          <div
                            key={trackIdx}
                            className={`tv-lane ${laneFrozen ? 'is-lane-paused' : ''}`}
                            onMouseEnter={() => setHoveredTrack(trackIdx)}
                            onMouseLeave={() =>
                              setHoveredTrack((prev) => (prev === trackIdx ? null : prev))
                            }
                          >
                            <div
                              className="tv-lane-track"
                              style={{
                                animationDuration: `${durationSec}s`,
                                animationDelay: `${-(trackIdx * 16 + (trackIdx % 2) * 8)}s`,
                              }}
                            >
                              {loopItems.map((idea, copyIdx) => {
                                const isCurr = selectedIdea?.id === idea.id;
                                const isTargeted = dragState.active && dragState.targetIdeaId === idea.id;
                                const badgeLabel = idea.intentBadge || 'DEAL INTENT';
                                const rightMeta = [idea.dealTarget, idea.timestampLabel]
                                  .filter(Boolean)
                                  .join(' · ');
                                return (
                                  <button
                                    key={`${idea.id}-${copyIdx}`}
                                    type="button"
                                    data-idea-id={idea.id}
                                    className={`tv-pill ${isCurr ? 'is-on-air' : ''} ${isTargeted ? 'is-targeted' : ''}`}
                                    onClick={() => {
                                      setSelectedIdeaId(idea.id);
                                      setDealPresetsOpen(false);
                                      setPipelineTab('scouting');
                                      void executeInitialHunt(idea, false, swarmMode);
                                      showToast(`⚡ ${twinName} deployed on "${idea.title.slice(0, 48)}"`);
                                    }}
                                  >
                                    <div className="tv-pill-head">
                                      <span className="tv-pill-channel">{badgeLabel}</span>
                                      <span className="tv-pill-meta">
                                        {rightMeta || idea.source.split('·')[0].trim()}
                                      </span>
                                    </div>
                                    <div className="tv-pill-title">{idea.title}</div>
                                    <div className="tv-pill-desc">{idea.lookingFor || idea.hook}</div>
                                    <div className="tv-pill-foot">
                                      <span className="tv-pill-sources">
                                        X · LinkedIn · Reddit · {corpusCount.toLocaleString()} Graph
                                      </span>
                                      <span className="tv-pill-cta">Deploy {twinName} →</span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {renderOutreachCapsule('broadcast')}

                {hangupSummary && (
                  <div className="tv-call-summary-card" role="status">
                    <div className="tv-call-summary-left">
                      <span className="tv-verified-pill">
                        <IconCheck size={11} />
                        <span>
                          Persisted to {hangupSummary.twinName} (+{hangupSummary.totalAdded}{' '}
                          conclusions in SQLite)
                        </span>
                      </span>
                      <span className="tv-call-summary-topic">{hangupSummary.topic}</span>
                    </div>
                    <div className="tv-call-summary-actions">
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-xs"
                        onClick={() => openTwinCenter('training')}
                      >
                        <IconBook size={12} />
                        <span>View Training</span>
                      </button>
                      <button
                        type="button"
                        className="tv-icon-btn"
                        onClick={() => setHangupSummary(null)}
                        aria-label="Dismiss summary"
                      >
                        <IconX size={13} />
                      </button>
                    </div>
                  </div>
                )}

                {/* ZONE 2: BISEOTING VIRTUAL TWIN LOUNGE STRIP + COMPACT 4-PLATFORM 100x MATRIX */}
                <div className="tv-twin-lounge-wrap">
                  <div className="tv-twin-lounge">
                    <div className="tv-lounge-left">
                      <div
                        className={`tv-lounge-orb ${huntLoading || batchSwarmRunning || activeNegotiatingCount > 0 ? 'is-busy' : ''}`}
                      >
                        <span>{twinName.slice(0, 2).toUpperCase()}</span>
                      </div>
                      <div className="tv-lounge-copy">
                        <div className="tv-lounge-status-line">
                          {huntLoading ? (
                            <>
                              <strong>{twinName}</strong> is fanning out 100x multi-angle queries across X, LinkedIn, Reddit, GitHub &amp; {corpusCount.toLocaleString()} Graph…
                            </>
                          ) : batchSwarmRunning && batchSwarmProgress ? (
                            <>
                              <strong>{twinName}</strong> is holding Twin ↔ Twin pre-chats in the Lounge (
                              <strong>
                                {batchSwarmProgress.done}/{batchSwarmProgress.total} completed
                              </strong>
                              )…
                            </>
                          ) : activeNegotiatingCount > 0 ? (
                            <>
                              <strong>{twinName}</strong> is pre-screening {activeNegotiatingCount} counterparty Twin
                              {activeNegotiatingCount > 1 ? 's' : ''} in the Lounge…
                            </>
                          ) : (
                            <>
                              <strong>{twinName} in Lounge</strong> ·{' '}
                              <span>
                                {swarmReport?.queriesExecuted ?? effectiveStage2Matrix.length} Queries
                              </span>{' '}
                              ·{' '}
                              <span>
                                {(swarmReport?.candidatesScanned ?? corpusCount).toLocaleString()} Scanned
                              </span>{' '}
                              ·{' '}
                              <span className="tv-lounge-reach">
                                X ({swarmReport?.reachableChannels.x ?? platformFilterCounts.x}) · LinkedIn (
                                {swarmReport?.reachableChannels.linkedin ?? platformFilterCounts.linkedin}) · GitHub (
                                {swarmReport?.reachableChannels.github ?? platformFilterCounts.github}) · Reddit
                              </span>
                            </>
                          )}
                        </div>
                        <div className="tv-lounge-intent-line">
                          Active Mandate: <span>{selectedIdea.title}</span>
                        </div>
                      </div>
                    </div>

                    <div className="tv-lounge-actions">
                      <button
                        type="button"
                        className="tv-btn-primary tv-btn-sm tv-swarm-cta"
                        disabled={huntLoading || batchSwarmRunning || visibleHuntedPeople.length === 0}
                        onClick={() => void handleRunBatchPreMatchTop4()}
                      >
                        <IconZap size={13} />
                        <span>
                          {batchSwarmRunning && batchSwarmProgress
                            ? `Pre-Screening (${batchSwarmProgress.done}/${batchSwarmProgress.total})…`
                            : 'Auto Pre-Screen Top 4 (Twin ↔ Twin)'}
                        </span>
                      </button>

                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-xs"
                        disabled={huntLoading || huntExpanding || !huntHasMore}
                        onClick={() => void handleExpandHuntMore()}
                      >
                        <IconRefresh size={11} />
                        <span>{huntExpanding ? 'Expanding…' : 'Expand (+15)'}</span>
                      </button>

                      <button
                        type="button"
                        className={`tv-btn-ghost tv-btn-xs ${matrixExpanded ? 'is-pressed' : ''}`}
                        onClick={() => setMatrixExpanded((m) => !m)}
                      >
                        <span>4-Platform 100x Matrix</span>
                      </button>
                    </div>
                  </div>

                  {/* Compact 1-Row 4-Column Architectural Platform Matrix */}
                  {matrixExpanded && (
                    <div className="tv-platform-matrix-grid tv-matrix-compact">
                      {(
                        [
                          {
                            id: 'x' as const,
                            name: 'X / Twitter',
                            count: swarmReport?.reachableChannels.x ?? platformFilterCounts.x,
                            unit: 'Handles',
                            sweepLabel: 'Live Sweep ↗',
                            sweepUrl: huntXrayUrls.x,
                            needsSearchKeyHint: !hasSearchApiKey,
                            cls: 'is-plat-x',
                          },
                          {
                            id: 'linkedin' as const,
                            name: 'LinkedIn',
                            count: swarmReport?.reachableChannels.linkedin ?? platformFilterCounts.linkedin,
                            unit: 'Profiles',
                            sweepLabel: 'Live Sweep ↗',
                            sweepUrl: huntXrayUrls.linkedin,
                            needsSearchKeyHint: !hasSearchApiKey,
                            cls: 'is-plat-li',
                          },
                          {
                            id: 'reddit' as const,
                            name: 'Reddit',
                            count: swarmReport?.reachableChannels.reddit ?? platformFilterCounts.reddit,
                            unit: 'Builders',
                            sweepLabel: 'Live Sweep ↗',
                            sweepUrl: huntXrayUrls.reddit,
                            needsSearchKeyHint: !hasSearchApiKey,
                            cls: 'is-plat-rd',
                          },
                          {
                            id: 'github' as const,
                            name: 'GitHub',
                            count: swarmReport?.reachableChannels.github ?? platformFilterCounts.github,
                            unit: 'Live API',
                            sweepLabel: 'Live Sweep ↗',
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
                            className={`tv-matrix-card tv-matrix-card-compact ${isFiltered ? 'is-selected' : ''}`}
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
                                onClick={() => {
                                  setPipelineTab('scouting');
                                  handleSelectPlatformFilter(isFiltered ? 'all' : card.id);
                                }}
                              >
                                {isFiltered ? 'All' : 'Filter'}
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
                                  title="Add an optional Tavily / Serper / Brave key for direct live scraping"
                                >
                                  Search Key
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* ZONE 3: BISEOTING SINGLE-SCREEN 3-STAGE MATCHMAKING PIPELINE */}
                <div className="tv-pipeline-section">
                  {/* Architectural 3-Stage Tab Bar */}
                  <div className="tv-pipeline-tabs-row">
                    <div className="tv-pipeline-tabs" role="tablist" aria-label="Matchmaking Pipeline">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={pipelineTab === 'scouting'}
                        className={`tv-pipeline-tab ${pipelineTab === 'scouting' ? 'is-active' : ''}`}
                        onClick={() => setPipelineTab('scouting')}
                      >
                        <span>① Scouting &amp; Pre-Screening</span>
                        <span className="tv-pipeline-count">{huntedPeople.length}</span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={pipelineTab === 'decisions'}
                        className={`tv-pipeline-tab ${pipelineTab === 'decisions' ? 'is-active' : ''}`}
                        onClick={() => setPipelineTab('decisions')}
                      >
                        <span>② Awaiting Your Decision</span>
                        <span
                          className={`tv-pipeline-count ${awaitingDecisionList.length > 0 ? 'is-highlight' : ''}`}
                        >
                          {awaitingDecisionList.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={pipelineTab === 'connected'}
                        className={`tv-pipeline-tab ${pipelineTab === 'connected' ? 'is-active' : ''}`}
                        onClick={() => setPipelineTab('connected')}
                      >
                        <span>③ Matched &amp; Connected</span>
                        <span
                          className={`tv-pipeline-count ${matchedConnectedList.length > 0 ? 'is-live' : ''}`}
                        >
                          {matchedConnectedList.length}
                        </span>
                      </button>
                    </div>

                    <div className="tv-pipeline-meta-right">
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-xs"
                        onClick={() => void startCallSession(selectedIdea, [])}
                      >
                        <IconMic size={11} />
                        <span>Brief {twinName} Live</span>
                      </button>
                    </div>
                  </div>

                  {/* Honest Zero-Fake API Key Banner when Pre-Chat Triggered Without Model Key */}
                  {prechatNeedsKeyBanner && (
                    <div className="tv-llm-error-banner" role="alert">
                      <div className="tv-llm-error-copy">
                        <IconCpu size={14} />
                        <span>
                          Connect a Model API key (OpenAI / Anthropic / DeepSeek / OpenRouter / Gemini / Ollama) so {twinName} can run real 4-round Twin ↔ Twin pre-chats and generate 100-Point Chemistry Reports.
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

                  {/* -------- TAB 1: SCOUTING & PRE-SCREENING -------- */}
                  {pipelineTab === 'scouting' && (
                    <div className="tv-pipeline-pane">
                      <div className="tv-scouting-subbar">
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
                        <span className="tv-inline-match-sub">
                          Showing {visibleHuntedPeople.length} verified profiles · Page {huntPage}
                        </span>
                      </div>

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
                          No profiles in this platform filter yet. Click <strong>Expand (+15)</strong> or use the <strong>Live Sweep ↗</strong> links in the 4-Platform Matrix above.
                        </div>
                      ) : (
                        <div className="tv-hunter-grid">
                          {visibleHuntedPeople.map((person) => {
                            const prechat = prechatByKey[person.key];
                            const isNegotiating = Boolean(prechatRunningKeys[person.key]);
                            const isQuickReachOpen = quickReachOpenKey === person.key;
                            const platBadge = getPlatformBadgeInfo(person);
                            const decision = prechat?.decisionStatus;

                            return (
                              <article
                                key={person.key}
                                className={`tv-hunter-card ${prechat ? 'has-prechat' : ''}`}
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
                                        {decision === 'approved' || decision === 'connected' ? (
                                          <span className="tv-verified-pill">✓ Matched</span>
                                        ) : prechat && decision !== 'passed' ? (
                                          <button
                                            type="button"
                                            className="tv-chemistry-chip"
                                            onClick={() => setPipelineTab('decisions')}
                                          >
                                            {prechat.mutualFitScore}/100 Ready →
                                          </button>
                                        ) : null}
                                      </div>
                                      <h3>{person.name}</h3>
                                      <div className="tv-builder-sub">{person.role}</div>
                                    </div>
                                  </div>

                                  {/* Verified Direct Social Profile Chips */}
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

                                {isNegotiating && (
                                  <div className="tv-negotiating-strip" role="status">
                                    <span className="tv-micro-spinner" aria-hidden="true" />
                                    <span>
                                      {twinName} ↔ {firstNameOf(person.name)}&apos;s Proxy Twin pre-screening (4 rounds)…
                                    </span>
                                  </div>
                                )}

                                {/* Inline Quick Reach Tray (Direct 1-click Outreach -> Matched & Connected) */}
                                {isQuickReachOpen && (
                                  <div className="tv-quick-reach-tray">
                                    <div className="tv-ms-index">
                                      Direct Quick Reach (Saves straight to ③ Matched &amp; Connected)
                                    </div>
                                    <div className="tv-warm-intro-actions">
                                      <button
                                        type="button"
                                        className="tv-btn-primary tv-btn-xs"
                                        onClick={() => handleQuickReachAction(person, 'email')}
                                      >
                                        <IconMail size={11} />
                                        <span>Email (Mail App)</span>
                                      </button>
                                      {person.twitterUrl && (
                                        <button
                                          type="button"
                                          className="tv-btn-ghost tv-btn-xs"
                                          onClick={() => handleQuickReachAction(person, 'x')}
                                        >
                                          <IconCopy size={11} />
                                          <span>X DM</span>
                                        </button>
                                      )}
                                      {person.linkedinUrl && (
                                        <button
                                          type="button"
                                          className="tv-btn-ghost tv-btn-xs"
                                          onClick={() => handleQuickReachAction(person, 'linkedin')}
                                        >
                                          <IconCopy size={11} />
                                          <span>LinkedIn DM</span>
                                        </button>
                                      )}
                                      {person.redditUrl && (
                                        <button
                                          type="button"
                                          className="tv-btn-ghost tv-btn-xs"
                                          onClick={() => handleQuickReachAction(person, 'reddit')}
                                        >
                                          <IconCopy size={11} />
                                          <span>Reddit DM</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                )}

                                <div className="tv-builder-foot">
                                  <button
                                    type="button"
                                    className="tv-btn-primary tv-btn-xs tv-btn-grow"
                                    disabled={isNegotiating}
                                    onClick={() => void handleRunSingleTwinPreChat(person)}
                                  >
                                    <IconZap size={12} />
                                    <span>
                                      {isNegotiating
                                        ? 'Pre-Screening…'
                                        : prechat
                                          ? `Re-Run Pre-Chat (${prechat.mutualFitScore}/100)`
                                          : 'Twin Pre-Chat'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    className={`tv-btn-ghost tv-btn-xs ${isQuickReachOpen ? 'is-pressed' : ''}`}
                                    onClick={() =>
                                      setQuickReachOpenKey((curr) =>
                                        curr === person.key ? null : person.key,
                                      )
                                    }
                                  >
                                    <IconSend size={11} />
                                    <span>Quick Reach</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="tv-btn-ghost tv-btn-xs"
                                    onClick={() => handleLaunchRoomWithHandshake(person, prechat)}
                                  >
                                    <IconPhone size={11} />
                                    <span>Call</span>
                                  </button>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* -------- TAB 2: BISEOTING 100-POINT CHEMISTRY & DOUBLE OPT-IN DECISIONS -------- */}
                  {pipelineTab === 'decisions' && (
                    <div className="tv-pipeline-pane">
                      {awaitingDecisionList.length === 0 ? (
                        <div className="tv-decision-empty-card">
                          <div className="tv-decision-empty-orb">
                            <span>{twinName.slice(0, 2).toUpperCase()}</span>
                          </div>
                          {llmReadyForPreChat ? (
                            <>
                              <h3>Ready to let {twinName} pre-screen top counterparties?</h3>
                              <p>
                                {twinName} will hold real 4-round Twin ↔ Twin pre-chats in the Lounge and deliver crisp 100-Point Chemistry Report Cards here for your silent Pass or Double Opt-In Approval.
                              </p>
                              <button
                                type="button"
                                className="tv-btn-primary tv-btn-sm"
                                disabled={batchSwarmRunning || visibleHuntedPeople.length === 0}
                                onClick={() => void handleRunBatchPreMatchTop4()}
                              >
                                <IconZap size={13} />
                                <span>
                                  {batchSwarmRunning
                                    ? 'Pre-Screening in Lounge…'
                                    : 'Auto Pre-Screen Top 4 Now'}
                                </span>
                              </button>
                            </>
                          ) : (
                            <>
                              <h3>Connect a Model API Key to Unlock Twin ↔ Twin Chemistry Reports</h3>
                              <p>
                                Connect any Model API key (OpenAI / Anthropic / DeepSeek / OpenRouter / Gemini / Ollama) so {twinName} can hold real 4-round Twin ↔ Twin pre-chats and build honest 100-Point Chemistry Reports for you. Zero fabricated scores or scripts.
                              </p>
                              <div className="tv-decision-empty-actions">
                                <button
                                  type="button"
                                  className="tv-btn-primary tv-btn-sm"
                                  onClick={() => setActiveModal('models')}
                                >
                                  <IconZap size={13} />
                                  <span>Connect Model API Key</span>
                                </button>
                                <button
                                  type="button"
                                  className="tv-btn-ghost tv-btn-sm"
                                  onClick={() => setPipelineTab('scouting')}
                                >
                                  <span>Browse Scouted People ({huntedPeople.length})</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ) : (
                        <div className="tv-chemistry-list">
                          {awaitingDecisionList.map((session) => {
                            const person = sessionToPlatformPerson(session);
                            const platBadge = getPlatformBadgeInfo(person);
                            const isExpanded = expandedTranscriptKey === session.candidateKey;
                            const verdictLabel =
                              session.verdict === 'strong_match'
                                ? '🔥 Strong Match'
                                : session.verdict === 'worth_exploring'
                                  ? '⚡ Worth Exploring'
                                  : '⏭️ Borderline';
                            const channelLabel =
                              session.recommendedChannel === 'x'
                                ? 'X DM'
                                : session.recommendedChannel === 'linkedin'
                                  ? 'LinkedIn DM'
                                  : session.recommendedChannel === 'reddit'
                                    ? 'Reddit DM'
                                    : 'Direct Email';

                            return (
                              <article key={session.sessionId} className="tv-chemistry-card">
                                <div className="tv-chemistry-top">
                                  <div className="tv-builder-top">
                                    <div className="tv-builder-avatar tv-chem-avatar">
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
                                        <span className="tv-mono-pill">Best Route: {channelLabel}</span>
                                        {session.model && (
                                          <span className="tv-mono-pill">{session.model}</span>
                                        )}
                                      </div>
                                      <h3>{person.name}</h3>
                                      <div className="tv-builder-sub">{person.role}</div>
                                    </div>
                                  </div>

                                  <div
                                    className={`tv-chemistry-score-box ${session.verdict === 'strong_match' ? 'is-strong' : ''}`}
                                  >
                                    <div className="tv-chemistry-score-num">
                                      <strong>{session.mutualFitScore}</strong>
                                      <span>/ 100</span>
                                    </div>
                                    <div className="tv-chemistry-score-label">{verdictLabel}</div>
                                  </div>
                                </div>

                                <div className="tv-chemistry-body">
                                  <div className="tv-chemistry-why">
                                    <span className="tv-ms-index">Why Meet (Synergy Summary)</span>
                                    <p>{session.synergySummary}</p>
                                  </div>

                                  {session.objectionsResolved.length > 0 && (
                                    <div className="tv-objection-pills">
                                      {session.objectionsResolved.map((ob, oi) => (
                                        <span key={oi} className="tv-objection-pill">
                                          <IconCheck size={10} />
                                          <span>{ob}</span>
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  {session.turns.length > 0 && (
                                    <div>
                                      <button
                                        type="button"
                                        className="tv-verdict-toggle"
                                        onClick={() =>
                                          setExpandedTranscriptKey((curr) =>
                                            curr === session.candidateKey ? null : session.candidateKey,
                                          )
                                        }
                                      >
                                        <IconTranscript size={11} />
                                        <span>
                                          {isExpanded
                                            ? 'Hide 4-Round Twin Transcript'
                                            : `Inspect ${session.turns.length}-Round Twin Transcript`}
                                        </span>
                                      </button>

                                      {isExpanded && (
                                        <div className="tv-prechat-drawer" style={{ marginTop: 10 }}>
                                          <div className="tv-prechat-turns">
                                            {session.turns.map((t, ti) => (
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
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {/* Big Boardy / Biseoting Double Opt-In Decision Bar */}
                                <div className="tv-decision-bar">
                                  <button
                                    type="button"
                                    className="tv-btn-ghost tv-decision-pass"
                                    onClick={() => void handlePassMatchSilent(session)}
                                  >
                                    <IconX size={13} />
                                    <span>Pass (Silent)</span>
                                  </button>

                                  <button
                                    type="button"
                                    className="tv-btn-primary tv-decision-approve"
                                    onClick={() => void handleApproveMatch(session)}
                                  >
                                    <IconCheck size={13} />
                                    <span>Approve &amp; Send Warm Intro</span>
                                  </button>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* -------- TAB 3: MATCHED & CONNECTED (APPROVED DOUBLE OPT-IN DEAL PIPELINE) -------- */}
                  {pipelineTab === 'connected' && (
                    <div className="tv-pipeline-pane">
                      {matchedConnectedList.length === 0 ? (
                        <div className="tv-decision-empty-card">
                          <h3>Your Approved Deal Pipeline is Ready</h3>
                          <p>
                            Approve any 100-Point Chemistry Card in <strong>② Awaiting Your Decision</strong> or trigger <strong>Quick Reach</strong> on any scouted person to unlock Warm Intros, Ring Alerts, and Encrypted Live Rooms here.
                          </p>
                          <button
                            type="button"
                            className="tv-btn-ghost tv-btn-sm"
                            onClick={() => setPipelineTab('scouting')}
                          >
                            <span>Go to ① Scouting &amp; Pre-Screening</span>
                          </button>
                        </div>
                      ) : (
                        <div className="tv-connected-list">
                          {matchedConnectedList.map((session) => {
                            const person = sessionToPlatformPerson(session);
                            const platBadge = getPlatformBadgeInfo(person);
                            const mailtoHref = buildPreChatMailtoUrl(person, session);
                            const isHighlighted = approvedTraySessionId === session.sessionId;
                            const statusPillText =
                              session.decisionStatus === 'connected'
                                ? 'Connected · Live Room'
                                : 'Approved · Warm Intro Ready';

                            return (
                              <article
                                key={session.sessionId}
                                className={`tv-connected-card ${isHighlighted ? 'is-highlighted' : ''}`}
                              >
                                <div className="tv-connected-top">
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
                                        <span className="tv-verified-pill">
                                          <span className="tv-dot-live" />
                                          <span>{statusPillText}</span>
                                        </span>
                                        <span className={`tv-plat-badge ${platBadge.cls}`}>
                                          {platBadge.label}
                                        </span>
                                        <span className="tv-fit-badge">
                                          {session.isQuickReach
                                            ? `Direct · ${session.mutualFitScore}% Fit`
                                            : `${session.mutualFitScore} / 100 Chemistry`}
                                        </span>
                                      </div>
                                      <h3>{person.name}</h3>
                                      <div className="tv-builder-sub">
                                        {person.role} · Mandate: {session.intent}
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                <p className="tv-connected-summary">{session.synergySummary}</p>

                                <div className="tv-connected-actions">
                                  <a
                                    className="tv-btn-primary tv-btn-xs"
                                    href={mailtoHref}
                                    onClick={() => {
                                      if (apiConnected) {
                                        void sendEmailInvites({
                                          room_id: `room_matched_${Date.now().toString(36)}`,
                                          topic: session.intent,
                                          idea_id: session.intentId,
                                          sender_name:
                                            journeyProfile?.username ||
                                            journeyProfile?.email?.split('@')[0] ||
                                            'Founder',
                                          sender_email: journeyProfile?.email,
                                          twin_name: twinName,
                                          invite_url: `${window.location.origin}${window.location.pathname}?idea=${encodeURIComponent(session.intentId)}`,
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
                                      showToast(`Opened Warm Intro Email for ${person.name}`);
                                    }}
                                  >
                                    <IconMail size={11} />
                                    <span>Send Email</span>
                                  </a>

                                  <button
                                    type="button"
                                    className="tv-btn-ghost tv-btn-xs"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(session.warmIntroXDm);
                                      window.open(
                                        person.twitterUrl || huntXrayUrls.x,
                                        '_blank',
                                        'noopener,noreferrer',
                                      );
                                      showToast(`Copied Warm Intro X DM & opened ${person.name}'s X`);
                                    }}
                                  >
                                    <IconCopy size={11} />
                                    <span>X DM</span>
                                  </button>

                                  <button
                                    type="button"
                                    className="tv-btn-ghost tv-btn-xs"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(session.warmIntroLinkedinDm);
                                      window.open(
                                        person.linkedinUrl || huntXrayUrls.linkedin,
                                        '_blank',
                                        'noopener,noreferrer',
                                      );
                                      showToast(`Copied LinkedIn Warm Intro & opened profile`);
                                    }}
                                  >
                                    <IconCopy size={11} />
                                    <span>LinkedIn DM</span>
                                  </button>

                                  <button
                                    type="button"
                                    className="tv-btn-ghost tv-btn-xs"
                                    onClick={() => void handleSimulateCall(person)}
                                    title={`Simulate counterparty acceptance ring from ${person.name}`}
                                  >
                                    <IconBell size={11} />
                                    <span>Ring Alert</span>
                                  </button>

                                  <button
                                    type="button"
                                    className="tv-btn-primary tv-btn-xs"
                                    onClick={() => handleEnterRoomFromSession(session)}
                                  >
                                    <IconPhone size={11} />
                                    <span>Enter Voice Room</span>
                                  </button>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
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
                      <span>Intent Wall</span>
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

            {/* ================= STATE 3: CALL (SQLite Room + W(q,t) + Real LLM + WebRTC) ================= */}
            {screenState === 'call' && selectedIdea && (
              <div className="tv-stage tv-stage-call">
                <div className="tv-stage-nav">
                  <div className="tv-call-left-meta">
                    <span className="tv-dot-live" />
                    <strong>{selectedIdea.title}</strong>
                    <span className="tv-call-timer">{formatElapsed(callElapsedSec)}</span>

                    {/* Real Compiled World Model W(q,t) Manifest Hash Pill */}
                    {worldManifestHash && (
                      <span className="tv-wqt-badge" title={wqtTooltip}>
                        W(q,t) · {worldManifestHash.slice(0, 8)}
                      </span>
                    )}

                    {/* Authentic Upstream Agent Provenance Pill (GitHub SKILL.md / External Endpoint / HF Weights) */}
                    {(() => {
                      const extPeer = callParticipants.find((p) => Boolean(p.externalEndpointUrl));
                      if (extPeer?.externalEndpointUrl) {
                        let host = extPeer.externalEndpointUrl;
                        try {
                          host = new URL(extPeer.externalEndpointUrl).host;
                        } catch {
                          // keep raw
                        }
                        return (
                          <span
                            className="tv-source-pill is-ext"
                            title={`Direct external agent endpoint: ${extPeer.externalEndpointUrl}`}
                          >
                            External Agent · {host}
                          </span>
                        );
                      }
                      const skillPeer = callParticipants.find((p) => Boolean(p.upstreamSkillUrl));
                      if (skillPeer?.upstreamSkillUrl) {
                        const loaded = roomLoadedSkills[skillPeer.key];
                        const slug = loaded?.repoSlug || extractGitHubRepoSlug(skillPeer.upstreamSkillUrl);
                        return (
                          <a
                            href={skillPeer.upstreamSkillUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tv-source-pill is-skill"
                            title={`Loaded live from ${skillPeer.upstreamSkillUrl}`}
                          >
                            Source: {slug}
                            {loaded?.ok ? ` (${formatCharsLabel(loaded.rawChars)} live)` : ' (fetching…)'}
                          </a>
                        );
                      }
                      const hfPeer = callParticipants.find((p) => Boolean(p.hfModelId));
                      if (hfPeer?.hfModelId) {
                        return (
                          <a
                            href={hfPeer.hfUrl || `https://huggingface.co/${hfPeer.hfModelId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tv-source-pill is-hf"
                            title={`HuggingFace trained weights: ${hfPeer.hfModelId}`}
                          >
                            HF Weights · {hfPeer.hfModelId}
                          </a>
                        );
                      }
                      return null;
                    })()}

                    {/* Real WebRTC Signaling State Pill */}
                    {webrtcLabel && (
                      <span
                        className={`tv-webrtc-pill ${webrtcState === 'audio_connected' ? 'is-live' : ''}`}
                      >
                        {webrtcLabel}
                      </span>
                    )}
                  </div>

                  <div className="tv-call-right-meta">
                    {/* Real Full-Duplex OpenAI Realtime WebRTC Voice Toggle */}
                    <button
                      type="button"
                      className={`tv-hw-toggle ${realtimeState === 'live' ? 'is-mic-on' : realtimeState === 'connecting' ? 'is-sound-on' : 'is-off'}`}
                      onClick={() => void handleToggleRealtimeVoice()}
                      title={
                        realtimeState === 'live'
                          ? 'Realtime Live · WebRTC active — click to disconnect'
                          : 'Start full-duplex low-latency OpenAI Realtime WebRTC voice'
                      }
                    >
                      {realtimeState === 'live' ? <span className="tv-dot-live" /> : null}
                      <IconZap size={12} />
                      <span>
                        {realtimeState === 'live'
                          ? 'Realtime Live · WebRTC'
                          : realtimeState === 'connecting'
                            ? 'Connecting…'
                            : 'Realtime Voice'}
                      </span>
                    </button>

                    <button
                      type="button"
                      className={`tv-hw-toggle ${micListening ? 'is-mic-on' : 'is-off'}`}
                      onClick={() => {
                        if (realtimeState === 'live') {
                          const nextMuted = micListening;
                          realtimeVoiceClient.setMuted(nextMuted);
                          setMicListening(!nextMuted);
                          showToast(nextMuted ? 'Realtime Mic muted' : 'Realtime Mic unmuted');
                        } else {
                          handleToggleMic();
                        }
                      }}
                      title={
                        micListening
                          ? 'Microphone On — click to stop listening'
                          : 'Microphone Off — click or hold Space to speak'
                      }
                    >
                      {micListening ? <span className="tv-dot-live" /> : null}
                      {micListening ? <IconMic size={13} /> : <IconMicOff size={13} />}
                      <span>{micListening ? 'Mic On' : 'Mic Off'}</span>
                    </button>

                    <button
                      type="button"
                      className={`tv-hw-toggle ${voiceLive ? 'is-sound-on' : 'is-off'}`}
                      onClick={() => {
                        const next = !voiceLive;
                        if (!next) stopAllActiveAudio();
                        voiceEngine.setEnabled(next);
                        if (realtimeState === 'live') {
                          realtimeVoiceClient.setSpeakerMuted(!next);
                        }
                        showToast(next ? 'Sound On — neural / natural voice ready' : 'Muted');
                      }}
                      title={voiceLive ? 'Mute room voices immediately' : 'Unmute room voices'}
                    >
                      {voiceLive ? <span className="tv-dot-live" /> : null}
                      {voiceLive ? <IconVolume size={13} /> : <IconVolumeMute size={13} />}
                      <span>{voiceLive ? 'Sound On' : 'Muted'}</span>
                    </button>

                    <button
                      type="button"
                      className="tv-btn-ghost tv-btn-sm"
                      onClick={() => {
                        const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(activeRoomId)}`;
                        navigator.clipboard?.writeText(url).then(
                          () => showToast(`Copied shareable room link${roomStreamConnected ? ' · Live SSE sync active' : ''}`),
                          () => showToast(url),
                        );
                      }}
                      title={`Copy shareable room link (${activeRoomId})`}
                    >
                      <IconCopy size={12} />
                      <span>Invite Link</span>
                    </button>

                    <button
                      type="button"
                      className="tv-e2ee-badge"
                      onClick={() => setActiveModal('nostr')}
                      title="Inspect AES-256-GCM Ciphertext Stream"
                    >
                      <IconLock size={12} />
                      <span>E2EE · {sealedCount}</span>
                    </button>

                    <button
                      type="button"
                      className={`tv-btn-ghost tv-btn-sm ${transcriptOpen ? 'is-pressed' : ''}`}
                      onClick={() => setTranscriptOpen((open) => !open)}
                      title="Toggle full encrypted transcript"
                    >
                      <IconTranscript size={13} />
                      <span>Transcript</span>
                      <span className="tv-pill-count">{callMessages.length}</span>
                    </button>

                    <button
                      type="button"
                      className="tv-btn-danger"
                      onClick={() => void handleEndAndSaveCall()}
                    >
                      <IconPhoneOff size={13} />
                      <span>End &amp; Save</span>
                    </button>
                  </div>
                </div>

                <div className={`tv-soundstage ${transcriptOpen ? 'has-transcript' : ''}`}>
                  {renderOutreachCapsule('call')}

                  {/* Honest 503 LLM_NOT_CONFIGURED / Error Banner (Zero Fake Replies!) */}
                  {llmError && (
                    <div className="tv-llm-error-banner" role="alert">
                      <div className="tv-llm-error-copy">
                        <IconCpu size={14} />
                        <span>
                          {llmError.code === 'LLM_NOT_CONFIGURED'
                            ? 'No live LLM connected — Add your API key in Models & API (OpenAI / Anthropic / Gemini / OpenRouter) or start local Ollama.'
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
                          <span>Connect Model</span>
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

                  {/* Honest Inline Notice for Realtime WebRTC Voice (e.g. OpenAI Key Required) */}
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
                          <span>Open Models</span>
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
                        title="View My Twin · Trust Passport & Permissions"
                      >
                        <div className="tv-orbit-avatar tv-guest-twin">
                          <span>{twinName.slice(0, 2).toUpperCase()}</span>
                          {speakingSpeaker === twinName && <i className="tv-voice-pulse" />}
                        </div>
                        <div className="tv-orbit-name">{twinName}</div>
                        <div className="tv-orbit-role">1:1 AI Twin</div>
                      </button>
                    </div>

                    {/* Center 104px Ink Fluid Particle Orb */}
                    <div className="tv-orbit-center">
                      <ParticleOrb
                        size={104}
                        speaking={Boolean(speakingSpeaker || micListening || llmThinking)}
                        label={`${twinName} Encrypted Voice Core`}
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

                  {/* Centerpiece Live Caption OR Expanded Full Encrypted Transcript */}
                  {!transcriptOpen ? (
                    <div className="tv-live-caption" aria-live="polite">
                      {realtimeStreamingText ? (
                        <>
                          <div className="tv-live-caption-meta">
                            <span className="tv-speaking-pill">
                              <span className="tv-dot-live" />
                              <span>Realtime WebRTC · {realtimeVoiceClient.getSpeakerName()}</span>
                            </span>
                          </div>
                          <p className="tv-live-caption-text">“{realtimeStreamingText}”</p>
                        </>
                      ) : llmThinking ? (
                        <p className="tv-live-caption-text is-idle">
                          {relayAll
                            ? 'Debate relay active — agents responding sequentially…'
                            : 'Waiting for live LLM response…'}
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
                            {latestMessage.loadedSkillRepo && (
                              <a
                                href={latestMessage.loadedSkillUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="tv-source-pill is-skill"
                                title={`Executed verbatim from ${latestMessage.loadedSkillUrl}`}
                              >
                                Source: {latestMessage.loadedSkillRepo}
                                {latestMessage.loadedSkillChars
                                  ? ` (${formatCharsLabel(latestMessage.loadedSkillChars)} live)`
                                  : ''}
                              </a>
                            )}
                            {latestMessage.externalAgentHost && (
                              <span className="tv-source-pill is-ext">
                                External Agent · {latestMessage.externalAgentHost}
                              </span>
                            )}
                            {latestMessage.hfModelId && (
                              <span className="tv-source-pill is-hf">
                                HF Weights · {latestMessage.hfModelId}
                              </span>
                            )}
                            {latestMessage.provider && latestMessage.model && (
                              <span className="tv-msg-model-tag">
                                {latestMessage.mode === 'direct_api' ? 'Direct API' : latestMessage.provider} ·{' '}
                                {latestMessage.model}
                                {typeof latestMessage.latencyMs === 'number'
                                  ? ` · ${latestMessage.latencyMs}ms`
                                  : ''}
                              </span>
                            )}
                            <span className="tv-live-caption-seal">
                              <IconLock size={10} />
                              {latestMessage.backendVerified ? 'SQLite Verified' : 'AES-256-GCM'}
                            </span>
                          </div>
                          <p className="tv-live-caption-text">“{latestMessage.text}”</p>
                        </>
                      ) : (
                        <p className="tv-live-caption-text is-idle">
                          {worldManifestHash
                            ? `SQLite room active · W(q,t) ${worldManifestHash.slice(0, 8)} compiled. Speak or type below to start a real LLM turn.`
                            : hasConfiguredDirectLlm(byokConfig)
                              ? `Standalone Direct API ready (${byokConfig.provider}${byokConfig.model ? ` · ${byokConfig.model}` : ''}). Speak or type below to start live.`
                              : 'Standalone room open — connect your API key in Models & API (OpenAI / OpenRouter / DeepSeek / Anthropic / Gemini / Ollama) to chat live.'}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="tv-call-feed" ref={chatScrollRef}>
                      {callMessages.length === 0 ? (
                        <div className="tv-empty-box">
                          No messages yet. Speak or type below to invoke your live model.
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
                              {msg.loadedSkillRepo && (
                                <a
                                  href={msg.loadedSkillUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="tv-source-pill is-skill"
                                >
                                  Source: {msg.loadedSkillRepo}
                                  {msg.loadedSkillChars
                                    ? ` (${formatCharsLabel(msg.loadedSkillChars)} live)`
                                    : ''}
                                </a>
                              )}
                              {msg.externalAgentHost && (
                                <span className="tv-source-pill is-ext">
                                  External Agent · {msg.externalAgentHost}
                                </span>
                              )}
                              {msg.hfModelId && (
                                <span className="tv-source-pill is-hf">
                                  HF Weights · {msg.hfModelId}
                                </span>
                              )}
                              {msg.provider && msg.model && (
                                <span className="tv-msg-model-tag">
                                  {msg.mode === 'direct_api' ? 'Direct API' : msg.provider} · {msg.model}
                                  {typeof msg.latencyMs === 'number' ? ` · ${msg.latencyMs}ms` : ''}
                                </span>
                              )}
                              <span className="tv-msg-seal">
                                <IconLock size={10} />
                                {msg.backendVerified ? 'SQLite Persisted' : 'AES-256-GCM'}
                              </span>
                            </div>
                            <p>{msg.text}</p>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {/* Addressing & Multi-Agent Debate Relay Control Strip */}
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
                    ) : (
                      <span className="tv-address-pill">Auto-Rotate</span>
                    );
                  })()}

                  {callParticipants.length > 1 && (
                    <button
                      type="button"
                      className={`tv-relay-toggle ${relayAll ? 'is-on' : ''}`}
                      onClick={() => setRelayAll((v) => !v)}
                      title="Sequential multi-agent debate: each agent hears and responds to the previous agent's fresh reply"
                    >
                      <span className={relayAll ? 'tv-dot-live' : 'tv-dot-muted'} />
                      <span>Relay All ({Math.min(3, callParticipants.length)})</span>
                    </button>
                  )}

                  {[
                    'Draft our 48-hour first milestone',
                    'What is the single biggest technical risk?',
                    'Split ownership across the room',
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

                {/* Voice / Text Composer */}
                <form className="tv-call-composer" onSubmit={(e) => void handleSendCallMessage(e)}>
                  <button
                    type="button"
                    className={`tv-mic-btn ${micListening ? 'is-live' : ''}`}
                    onClick={handleToggleMic}
                    title={
                      micListening
                        ? 'Mic On — click to stop listening'
                        : 'Mic Off — click or hold Space to speak'
                    }
                  >
                    {micListening ? <IconMic size={15} /> : <IconMicOff size={15} />}
                  </button>
                  <input
                    type="text"
                    className="tv-composer-input"
                    disabled={llmThinking}
                    placeholder={
                      llmThinking
                        ? 'Waiting for live LLM reply…'
                        : micListening
                          ? 'Listening to your voice… speak naturally'
                          : 'Click Mic, hold Space, or type — calls live LLM & seals with Nostr E2EE…'
                    }
                    value={callInput}
                    onChange={(e) => setCallInput(e.target.value)}
                  />
                  <button type="submit" className="tv-btn-primary" disabled={llmThinking}>
                    <IconSend size={13} />
                    <span>{llmThinking ? 'Thinking…' : 'Seal & Send'}</span>
                  </button>
                </form>
              </div>
            )}
          </section>

          {/* ---------------- RIGHT 74px ULTRA-SLIM CIRCULAR AVATAR RAIL ---------------- */}
          <aside className="tv-rail" aria-label="Verified Builders Rail">
            <button
              type="button"
              className="tv-rail-action"
              onClick={() => setActiveModal('directory')}
              title={`Search Legends, GitHub Agents & ${corpusCount.toLocaleString()} Builders`}
              aria-label={`Search ${corpusCount.toLocaleString()} Builders`}
            >
              <IconSearch size={15} />
              <span className="tv-rail-count">
                {corpusCount >= 1000 ? `${(corpusCount / 1000).toFixed(1)}k` : corpusCount}
              </span>
            </button>

            <div className="tv-rail-avatars">
              {railRoster.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`tv-rail-avatar-btn ${item.isLegend ? 'is-legend-avatar' : ''}`}
                  onPointerDown={(e) => startRailAvatarPointerDown(item, e)}
                  onClick={() => {
                    if (suppressAvatarClickRef.current) {
                      suppressAvatarClickRef.current = false;
                      return;
                    }
                    void startCallSession(selectedIdea, [item.person]);
                  }}
                  aria-label={`Call ${item.name} (${item.subtitle})`}
                >
                  <span className="tv-rail-avatar-img">
                    <img
                      src={item.avatarUrl}
                      alt={item.name}
                      draggable={false}
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                    <span className="tv-rail-initials">{item.initials}</span>
                  </span>
                  <i
                    className={`tv-rail-dot ${item.isLegend ? 'is-legend-dot' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="tv-rail-tooltip" role="tooltip">
                    <strong>{item.name}</strong>
                    <span>{item.subtitle}</span>
                  </span>
                </button>
              ))}
            </div>

            <button
              type="button"
              className="tv-rail-action tv-rail-dice"
              onClick={() => void handleSimulateCall()}
              title="Trigger Live SSE Call · Random verified builder rings you"
              aria-label="Test Incoming Call"
            >
              <IconDice size={15.5} />
            </button>
          </aside>
        </div>
      </div>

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
        scopes={scopes}
        actions={actionGrants}
        onUpdatePermissions={handleUpdatePermissions}
        corpusCount={corpusCount}
        apiConnected={apiConnected}
        onPullPersonIntoCall={(person) => void startCallSession(selectedIdea, [person])}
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
