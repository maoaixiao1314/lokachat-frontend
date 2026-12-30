import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  customAgentToPlatformPerson,
  deleteCustomExternalAgent,
  fetchUpstreamAgentSkill,
  formatCharsLabel,
  readCustomExternalAgents,
  saveCustomExternalAgent,
  type CustomExternalAgent,
  type ExternalAgentProtocol,
  type FetchedUpstreamSkill,
} from '../api/agentRuntime';
import {
  DIRECT_PROVIDER_PRESETS,
  hasConfiguredDirectLlm,
  testDirectLlmConnection,
  type DirectLlmTestResult,
} from '../api/directLlm';
import {
  TWIN_TRAINING_STORAGE_KEY,
  createPassportCommitment,
  fetchGitHubAgents,
  fetchSystemIntegrations,
  fetchTrustPassport,
  fetchTwinPermissions,
  listPeople,
  readByokConfig,
  readServerUrl,
  saveTwinPermissions,
  saveTwinTraining,
  verifyPassportCommitment,
  writeByokConfig,
  writeServerUrl,
  type ByokConfig,
  type PlatformPerson,
  type SystemIntegrationsStatus,
  type TrustPassportLedger,
  type TwinTrainingEntry,
} from '../api/platform';
import {
  nostrClient,
  type NostrConfig,
  type NostrEventRecord,
  type NostrIdentitySnapshot,
} from '../nostr/nostrClient';
import { searchLocalFounders } from './ideasData';
import {
  CONTEMPORARY_TITANS,
  GITHUB_OPEN_AGENTS,
  LEGENDS,
  legendToPlatformPerson,
} from './legendsData';
import { usePrivyBridge } from './PrivyStudioBridge';
import {
  IconBook,
  IconCheck,
  IconCopy,
  IconCpu,
  IconDownload,
  IconLock,
  IconLogOut,
  IconPhone,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconShield,
  IconSliders,
  IconTerminal,
  IconTrash,
  IconUnlock,
  IconX,
  IconZap,
} from './Icons';

export type ActiveModalType = null | 'nostr' | 'models' | 'sources' | 'directory';
export type SourcesTab = 'profile' | 'passport' | 'authorizations' | 'training';
type DirectoryCategory = 'all' | 'legends' | 'github' | 'founders';

interface StudioModalsProps {
  activeModal: ActiveModalType;
  onClose: () => void;
  activeRoomId: string;
  twinName: string;
  userEmail?: string;
  userPhone?: string;
  phoneVerified?: boolean;
  accountId?: string;
  walletAddress?: string;
  identityMode?: 'platform' | 'privy' | 'standalone';
  sealedCount?: number;
  onRenameTwin: (nextName: string) => void;
  onSignOutSetup?: () => void;
  initialSourcesTab?: SourcesTab;
  trainingEntries?: TwinTrainingEntry[];
  onAddTrainingConclusion?: (text: string) => Promise<void>;
  onDeleteTrainingConclusion?: (id: string) => Promise<void>;
  scopes: Record<string, boolean>;
  actions: Record<string, boolean>;
  onUpdatePermissions: (nextScopes: Record<string, boolean>, nextActions: Record<string, boolean>) => void;
  corpusCount: number;
  apiConnected: boolean;
  onPullPersonIntoCall: (person: PlatformPerson) => void;
  onByokUpdated?: (cfg: ByokConfig) => void;
  onToast: (msg: string) => void;
}

const READONLY_SCOPE_ITEMS = [
  { id: 'calendar_readonly', label: 'Calendar (Read-Only)', desc: 'Check open time blocks and meeting availability' },
  { id: 'email_readonly', label: 'Email (Read-Only)', desc: 'Understand past intros and ongoing conversations' },
  { id: 'notes_readonly', label: 'Notes & Docs (Read-Only)', desc: 'Reference your briefs, memos, and personal notes' },
  { id: 'github_readonly', label: 'GitHub & Contacts (Read-Only)', desc: 'See public projects and verified collaborators' },
  { id: 'social_readonly', label: 'Chats & Social (Read-Only)', desc: 'Understand your public posts and domain interests' },
] as const;

const ACTION_GRANT_ITEMS = [
  {
    id: 'auto_find_peers',
    label: 'Discover Matching People',
    desc: 'Let your Twin rank relevant people who fit your current goal',
  },
  {
    id: 'auto_send_invites',
    label: 'Prepare Warm Intro Invites',
    desc: 'Draft thoughtful double opt-in invites when matches are offline',
  },
  {
    id: 'auto_join_rooms',
    label: 'Join Scheduled Voice Rooms',
    desc: 'Allow your Twin to step into private voice rooms when invited',
  },
  {
    id: 'auto_sign_commitments',
    label: 'Draft Trust Commitments',
    desc: 'Let your Twin prepare verifiable commitments for your approval',
  },
] as const;

const PROVIDER_DEFAULTS: Record<
  ByokConfig['provider'],
  { label: string; baseUrl: string; model: string; placeholder: string; needsKey: boolean }
> = {
  '': {
    label: 'Auto',
    baseUrl: '',
    model: '',
    placeholder: '',
    needsKey: false,
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    placeholder: 'sk-...',
    needsKey: true,
  },
  openai_compatible: {
    label: 'OpenRouter / DeepSeek',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
    placeholder: 'sk-or-...',
    needsKey: true,
  },
  anthropic: {
    label: 'Anthropic (Claude)',
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-3-5-sonnet-latest',
    placeholder: 'sk-ant-...',
    needsKey: true,
  },
  gemini: {
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-2.5-flash',
    placeholder: 'AIza...',
    needsKey: true,
  },
  ollama: {
    label: 'Local Ollama',
    baseUrl: 'http://127.0.0.1:11434',
    model: 'llama3.2',
    placeholder: 'Not required for local Ollama',
    needsKey: false,
  },
};

function formatShortTime(sec: number): string {
  try {
    const d = new Date(sec * 1000);
    return d.toLocaleTimeString('en-US', { hour12: false });
  } catch {
    return '--:--:--';
  }
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'LC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function defaultDueDateStr(): string {
  const d = new Date(Date.now() + 7 * 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

function formatCommitmentStatus(status: string): string {
  if (status === 'fulfilled_on_time') return 'Completed on time';
  if (status === 'defaulted') return 'Defaulted';
  if (status === 'open') return 'In progress';
  return status.replace(/_/g, ' ');
}

function formatProviderDisplayName(provider: ByokConfig['provider']): string {
  if (!provider) return 'Auto';
  return PROVIDER_DEFAULTS[provider]?.label || provider;
}

function persistLocalTrainingEntries(entries: TwinTrainingEntry[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TWIN_TRAINING_STORAGE_KEY, JSON.stringify(entries.slice(0, 120)));
  } catch {
    // ignore storage errors
  }
}

export const StudioModals: React.FC<StudioModalsProps> = ({
  activeModal,
  onClose,
  activeRoomId,
  twinName,
  userEmail,
  userPhone,
  phoneVerified,
  accountId,
  walletAddress,
  identityMode,
  sealedCount = 0,
  onRenameTwin,
  onSignOutSetup,
  initialSourcesTab = 'profile',
  trainingEntries = [],
  onAddTrainingConclusion,
  onDeleteTrainingConclusion,
  scopes,
  actions,
  onUpdatePermissions,
  corpusCount,
  apiConnected,
  onPullPersonIntoCall,
  onByokUpdated,
  onToast,
}) => {
  const privy = usePrivyBridge();
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // ---------------- Privacy & End-to-End Encryption State ----------------
  const [nostrTab, setNostrTab] = useState<'overview' | 'stream' | 'relays' | 'api'>('overview');
  const [identity, setIdentity] = useState<NostrIdentitySnapshot>(() => nostrClient.getIdentity());
  const [nostrConfig, setNostrConfig] = useState<NostrConfig>(() => nostrClient.getConfig());
  const [events, setEvents] = useState<NostrEventRecord[]>(() => nostrClient.listEncryptedEvents());
  const [decryptedMap, setDecryptedMap] = useState<Record<string, string>>({});
  const [newRelayUrl, setNewRelayUrl] = useState('');
  const [testNote, setTestNote] = useState('');
  const [busyNostr, setBusyNostr] = useState(false);

  // ---------------- AI Models & Keys State ----------------
  const [integrations, setIntegrations] = useState<SystemIntegrationsStatus | null>(null);
  const [loadingIntegrations, setLoadingIntegrations] = useState(false);
  const [byok, setByok] = useState<ByokConfig>(() => readByokConfig());
  const [testingLlm, setTestingLlm] = useState(false);
  const [testResult, setTestResult] = useState<DirectLlmTestResult | null>(null);
  const [serverUrlInput, setServerUrlInput] = useState<string>(() => readServerUrl());
  const [searchKeysOpen, setSearchKeysOpen] = useState(false);
  const [accountServerInput, setAccountServerInput] = useState<string>(() => privy.accountServerUrl);
  const [privyOverrideInput, setPrivyOverrideInput] = useState<string>(() => privy.privyAppIdOverride);
  const [savingAccountServer, setSavingAccountServer] = useState(false);

  // ---------------- Personal Twin Center State ----------------
  const [sourcesTab, setSourcesTab] = useState<SourcesTab>(initialSourcesTab);
  const [twinInput, setTwinInput] = useState(twinName);

  // Twin Memory local mirror (supports both parent callback and standalone persistence)
  const [memoryItems, setMemoryItems] = useState<TwinTrainingEntry[]>(trainingEntries);
  const [memoryDraft, setMemoryDraft] = useState('');
  const [addingMemory, setAddingMemory] = useState(false);
  const [deletingMemoryId, setDeletingMemoryId] = useState<string | null>(null);

  useEffect(() => {
    setMemoryItems(trainingEntries);
  }, [trainingEntries]);

  const [passport, setPassport] = useState<TrustPassportLedger | null>(null);
  const [passportLoading, setPassportLoading] = useState(false);
  const [passportError, setPassportError] = useState('');
  const [cmtCounterparty, setCmtCounterparty] = useState('');
  const [cmtAmount, setCmtAmount] = useState('2500');
  const [cmtCriterion, setCmtCriterion] = useState('');
  const [cmtDueDate, setCmtDueDate] = useState(() => defaultDueDateStr());
  const [cmtBusy, setCmtBusy] = useState(false);
  const [verifyingCmtId, setVerifyingCmtId] = useState<string | null>(null);

  const [permsSaving, setPermsSaving] = useState(false);
  const [permsUpdatedAt, setPermsUpdatedAt] = useState<string | null>(null);

  // ---------------- Experts & Founders Directory State ----------------
  const [dirCategory, setDirCategory] = useState<DirectoryCategory>('all');
  const [dirQuery, setDirQuery] = useState('');
  const [dirPeople, setDirPeople] = useState<PlatformPerson[]>([]);
  const [dirTotal, setDirTotal] = useState(corpusCount);
  const [dirLoading, setDirLoading] = useState(false);
  const [customAgents, setCustomAgents] = useState<CustomExternalAgent[]>(() => readCustomExternalAgents());
  const [connectFormOpen, setConnectFormOpen] = useState(false);
  const [extKind, setExtKind] = useState<'external_endpoint' | 'github_skill' | 'hf_weights'>('external_endpoint');
  const [extName, setExtName] = useState('');
  const [extRole, setExtRole] = useState('');
  const [extEndpointUrl, setExtEndpointUrl] = useState('');
  const [extProtocol, setExtProtocol] = useState<ExternalAgentProtocol>('openai');
  const [extApiKey, setExtApiKey] = useState('');
  const [extModel, setExtModel] = useState('');
  const [extSkillUrl, setExtSkillUrl] = useState('');
  const [extHfModelId, setExtHfModelId] = useState('');
  const [extBusy, setExtBusy] = useState(false);
  const [previewSkillByKey, setPreviewSkillByKey] = useState<Record<string, FetchedUpstreamSkill | 'loading'>>({});

  const sanitizedSdkSnippet = useMemo(
    () =>
      nostrClient
        .getIntegrationSnippet()
        .replace(/window\.TianshenNostrChat/g, 'window.LokaNostrVault'),
    [],
  );

  useEffect(() => {
    setTwinInput(twinName);
  }, [twinName]);

  useEffect(() => {
    if (activeModal === 'sources') {
      setSourcesTab(initialSourcesTab);
    }
    if (activeModal === 'nostr') {
      setNostrTab('overview');
    }
  }, [activeModal, initialSourcesTab]);

  // Load backend integrations whenever Models modal opens
  const refreshIntegrations = useCallback(async () => {
    setLoadingIntegrations(true);
    try {
      const status = await fetchSystemIntegrations();
      if (mountedRef.current) setIntegrations(status);
    } catch {
      if (mountedRef.current) setIntegrations(null);
    } finally {
      if (mountedRef.current) setLoadingIntegrations(false);
    }
  }, []);

  useEffect(() => {
    if (activeModal === 'models') {
      setByok(readByokConfig());
      setServerUrlInput(readServerUrl());
      setTestResult(null);
      void refreshIntegrations();
    }
  }, [activeModal, refreshIntegrations]);

  // Load Trust Passport ledger
  const refreshPassport = useCallback(async () => {
    setPassportLoading(true);
    setPassportError('');
    try {
      const res = await fetchTrustPassport(accountId);
      if (!mountedRef.current) return;
      if (res.ok && res.passport) {
        setPassport(res.passport);
      } else {
        setPassport(null);
        setPassportError(res.error || 'Could not load Trust Passport right now.');
      }
    } catch {
      if (mountedRef.current) {
        setPassport(null);
        setPassportError('Could not load Trust Passport right now.');
      }
    } finally {
      if (mountedRef.current) setPassportLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    if (activeModal !== 'sources') return;
    void refreshPassport();
    void fetchTwinPermissions(accountId)
      .then((res) => {
        if (!mountedRef.current) return;
        if (res.ok) {
          onUpdatePermissions(res.scopes, res.actions);
          setPermsUpdatedAt(res.updated_at);
        }
      })
      .catch(() => {
        // ignore offline fallback
      });
  }, [activeModal, accountId, refreshPassport, onUpdatePermissions]);

  useEffect(() => {
    const syncNostr = () => {
      if (!mountedRef.current) return;
      setIdentity(nostrClient.getIdentity());
      setNostrConfig(nostrClient.getConfig());
      setEvents(nostrClient.listEncryptedEvents());
    };
    void nostrClient.ensureReady().then(syncNostr).catch(() => {});
    return nostrClient.subscribe(syncNostr);
  }, []);

  useEffect(() => {
    if (activeModal !== 'directory') return;
    let alive = true;
    const timer = window.setTimeout(async () => {
      setDirLoading(true);
      try {
        const q = dirQuery.trim().toLowerCase();
        const matchesQuery = (p: PlatformPerson) => {
          if (!q) return true;
          return `${p.name} ${p.org} ${p.role} ${p.domain || ''} ${p.bio} ${(p.tags || []).join(' ')} ${p.githubRepo || ''} ${p.hfModelId || ''} ${p.externalEndpointUrl || ''}`
            .toLowerCase()
            .includes(q);
        };

        const customList = customAgents.map(customAgentToPlatformPerson).filter(matchesQuery);
        const legendList = LEGENDS.map(legendToPlatformPerson).filter(matchesQuery);
        const titanList = CONTEMPORARY_TITANS.map(legendToPlatformPerson).filter(matchesQuery);
        const localGithubAgents = GITHUB_OPEN_AGENTS.map(legendToPlatformPerson).filter(matchesQuery);

        const [ghRes, peopleRes] = await Promise.all([
          dirCategory === 'all' || dirCategory === 'github'
            ? fetchGitHubAgents(dirQuery).catch(() => ({ ok: false, agents: [] as PlatformPerson[] }))
            : Promise.resolve({ ok: false, agents: [] as PlatformPerson[] }),
          dirCategory === 'all' || dirCategory === 'founders'
            ? listPeople(dirQuery, 32).catch(() => ({ ok: false, people: [] as PlatformPerson[], total: 0 }))
            : Promise.resolve({ ok: false, people: [] as PlatformPerson[], total: 0 }),
        ]);

        if (!alive || !mountedRef.current) return;

        const mergedGithub = [...localGithubAgents];
        if (ghRes.ok && ghRes.agents.length > 0) {
          const backendGithubOnly = ghRes.agents.filter(
            (remote) =>
              remote.agentTier === 'github_agent' ||
              (remote.domain || '').toLowerCase() === 'github_agent' ||
              (remote.tags || []).some((t) => t.toLowerCase() === 'github_agent'),
          );

          const normId = (k: string) =>
            k
              .replace(/^github:(?:legend|titan|agent)\|?/i, '')
              .replace(/^(?:legend|agent):/i, '')
              .trim()
              .toLowerCase();

          const localById = new Map<string, number>();
          const localBySkill = new Map<string, number>();
          mergedGithub.forEach((a, idx) => {
            localById.set(normId(a.key), idx);
            if (a.upstreamSkillUrl) localBySkill.set(a.upstreamSkillUrl.trim().toLowerCase(), idx);
          });

          for (const remote of backendGithubOnly) {
            const hitBySkill = remote.upstreamSkillUrl
              ? localBySkill.get(remote.upstreamSkillUrl.trim().toLowerCase())
              : undefined;
            const hitById = localById.get(normId(remote.key));
            const hitIdx = hitBySkill !== undefined ? hitBySkill : hitById;
            if (hitIdx !== undefined) {
              mergedGithub[hitIdx] = {
                ...mergedGithub[hitIdx],
                starsLabel: remote.starsLabel || mergedGithub[hitIdx].starsLabel,
                githubUrl: remote.githubUrl || mergedGithub[hitIdx].githubUrl,
                fromBackend: true,
              };
            } else if (matchesQuery(remote)) {
              mergedGithub.push(remote);
            }
          }
        }

        const founderResults =
          peopleRes.ok && peopleRes.people.length > 0
            ? peopleRes.people
            : dirCategory === 'all' || dirCategory === 'founders'
              ? searchLocalFounders(dirQuery)
              : [];
        const founderBaseTotal = q
          ? peopleRes.ok
            ? peopleRes.total || founderResults.length
            : founderResults.length
          : Math.max(peopleRes.total || 0, corpusCount);

        let combined: PlatformPerson[] = [];
        let totalCount = 0;

        if (dirCategory === 'legends') {
          combined = [...legendList, ...titanList];
          totalCount = combined.length;
        } else if (dirCategory === 'github') {
          combined = [...customList, ...mergedGithub];
          totalCount = combined.length;
        } else if (dirCategory === 'founders') {
          combined = founderResults;
          totalCount = founderBaseTotal;
        } else {
          const seen = new Set<string>();
          const pushUnique = (items: PlatformPerson[]) => {
            for (const item of items) {
              if (!seen.has(item.key)) {
                seen.add(item.key);
                combined.push(item);
              }
            }
          };
          pushUnique(customList);
          pushUnique(legendList);
          pushUnique(titanList);
          pushUnique(mergedGithub);
          pushUnique(founderResults);
          totalCount =
            founderBaseTotal +
            customList.length +
            legendList.length +
            titanList.length +
            mergedGithub.length;
        }

        setDirPeople(combined);
        setDirTotal(totalCount);
      } finally {
        if (alive && mountedRef.current) setDirLoading(false);
      }
    }, 150);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [activeModal, dirCategory, dirQuery, corpusCount, customAgents]);

  useEffect(() => {
    if (!activeModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal, onClose]);

  if (!activeModal) return null;

  const copyText = (text: string, label = 'Copied to clipboard') => {
    if (!text) return;
    navigator.clipboard?.writeText(text).then(
      () => onToast(label),
      () => onToast('Clipboard unavailable'),
    );
  };

  const handleToggleDecrypt = async (ev: NostrEventRecord) => {
    if (decryptedMap[ev.id] !== undefined) {
      setDecryptedMap((prev) => {
        const copy = { ...prev };
        delete copy[ev.id];
        return copy;
      });
      return;
    }
    try {
      const pt = await nostrClient.decryptEvent(ev);
      if (!mountedRef.current) return;
      setDecryptedMap((prev) => ({ ...prev, [ev.id]: pt }));
    } catch {
      onToast('Unable to unlock with your current device key.');
    }
  };

  const handleSendSealedTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = testNote.trim() || 'Private test note sealed on your device.';
    setBusyNostr(true);
    try {
      const rec = await nostrClient.saveEncryptedMessage({
        roomId: activeRoomId || 'studio:global',
        plaintext: text,
        senderName: 'You',
      });
      if (!mountedRef.current) return;
      setTestNote('');
      if (rec.relayAckCount > 0) {
        onToast(`Encrypted & synced to ${rec.relayAckCount} relay${rec.relayAckCount > 1 ? 's' : ''}`);
      } else {
        onToast('Encrypted and saved on your device');
      }
    } catch {
      onToast('Could not encrypt test note right now.');
    } finally {
      if (mountedRef.current) setBusyNostr(false);
    }
  };

  const handleExportBundle = () => {
    try {
      const json = nostrClient.exportSignedBundle();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lokachat-encrypted-backup-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('Downloaded encrypted backup');
    } catch {
      onToast('Could not export encrypted backup.');
    }
  };

  const handleCreateCommitment = async (e: React.FormEvent) => {
    e.preventDefault();
    const counterparty = cmtCounterparty.trim();
    const criterion = cmtCriterion.trim();
    const amount = Number(cmtAmount);
    if (!counterparty || !criterion || !Number.isFinite(amount) || amount <= 0) {
      onToast('Enter a person, positive amount, and clear milestone.');
      return;
    }
    setCmtBusy(true);
    try {
      const res = await createPassportCommitment({
        account_id: accountId || 'me',
        counterparty,
        amount_usd: amount,
        criterion,
        due_date: cmtDueDate || defaultDueDateStr(),
        predicted_prob: 0.85,
      });
      if (!mountedRef.current) return;
      if (res.ok && res.passport) {
        setPassport(res.passport);
        setCmtCounterparty('');
        setCmtCriterion('');
        onToast('Commitment added to your Trust Passport');
      } else {
        onToast(res.error || 'Could not create commitment');
      }
    } catch {
      onToast('Could not create commitment right now.');
    } finally {
      if (mountedRef.current) setCmtBusy(false);
    }
  };

  const handleVerifyCommitment = async (
    commitmentId: string,
    status: 'fulfilled_on_time' | 'defaulted',
  ) => {
    setVerifyingCmtId(commitmentId);
    try {
      const res = await verifyPassportCommitment(commitmentId, status);
      if (!mountedRef.current) return;
      if (res.ok && res.passport) {
        setPassport(res.passport);
        onToast(
          status === 'fulfilled_on_time'
            ? `Verified on time · Tier ${res.passport.tier} ($${res.passport.credit_limit_usd.toLocaleString()})`
            : `Updated record · Tier ${res.passport.tier} ($${res.passport.credit_limit_usd.toLocaleString()})`,
        );
      } else {
        onToast(res.error || 'Verification failed');
      }
    } catch {
      onToast('Verification failed. Please try again.');
    } finally {
      if (mountedRef.current) setVerifyingCmtId(null);
    }
  };

  const handlePersistToggle = async (kind: 'scope' | 'action', key: string) => {
    const nextScopes = kind === 'scope' ? { ...scopes, [key]: !scopes[key] } : { ...scopes };
    const nextActions = kind === 'action' ? { ...actions, [key]: !actions[key] } : { ...actions };
    onUpdatePermissions(nextScopes, nextActions);
    setPermsSaving(true);
    try {
      const res = await saveTwinPermissions(accountId || 'me', nextScopes, nextActions);
      if (!mountedRef.current) return;
      if (res.ok) {
        onUpdatePermissions(res.scopes, res.actions);
        setPermsUpdatedAt(res.updated_at);
      } else {
        onToast('Saved locally on this device');
      }
    } catch {
      onToast('Saved locally on this device');
    } finally {
      if (mountedRef.current) setPermsSaving(false);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = memoryDraft.trim();
    if (!clean || addingMemory) return;
    setAddingMemory(true);
    try {
      if (onAddTrainingConclusion) {
        await onAddTrainingConclusion(clean);
        if (!mountedRef.current) return;
        setMemoryDraft('');
        onToast(`Saved to ${twinName}'s memory`);
      } else {
        const res = await saveTwinTraining({
          account_id: accountId || 'me',
          twin_name: twinName,
          topic: 'Personal preference',
          room_id: activeRoomId || 'studio:memory',
          source: 'user',
          speaker_name: 'You',
          conclusion: clean,
        });
        if (!mountedRef.current) return;
        const nextList = [res.entry, ...memoryItems.filter((m) => m.id !== res.entry.id)];
        setMemoryItems(nextList);
        persistLocalTrainingEntries(nextList);
        setMemoryDraft('');
        onToast(`Saved to ${twinName}'s memory`);
      }
    } catch {
      onToast('Could not save memory right now.');
    } finally {
      if (mountedRef.current) setAddingMemory(false);
    }
  };

  const handleDeleteMemory = async (id: string) => {
    if (!id || deletingMemoryId) return;
    setDeletingMemoryId(id);
    try {
      if (onDeleteTrainingConclusion) {
        await onDeleteTrainingConclusion(id);
      }
      if (!mountedRef.current) return;
      const nextList = memoryItems.filter((m) => m.id !== id);
      setMemoryItems(nextList);
      if (!onDeleteTrainingConclusion) {
        persistLocalTrainingEntries(nextList);
      }
      onToast('Removed from memory');
    } catch {
      onToast('Could not remove memory right now.');
    } finally {
      if (mountedRef.current) setDeletingMemoryId(null);
    }
  };

  const enabledScopeCount = READONLY_SCOPE_ITEMS.filter((i) => Boolean(scopes[i.id])).length;
  const enabledActionCount = ACTION_GRANT_ITEMS.filter((i) => Boolean(actions[i.id])).length;

  const activeTier = passport?.tier ?? 0;
  const activeLimit = passport?.credit_limit_usd ?? 5000;
  const nextTier = activeTier + 1;
  const nextTierLimit = activeTier === 0 ? 15000 : 15000 * Math.pow(2, activeTier);
  const progressToNext = activeTier === 0 ? (passport?.fulfilled_count ?? 0) : (passport?.on_time_streak ?? 0) % 5;
  const targetForNext = activeTier === 0 ? 1 : 5;

  return (
    <div className="tv-modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="tv-modal" role="dialog" aria-modal="true">
        {/* ======================== 1. PRIVACY & END-TO-END ENCRYPTION MODAL ======================== */}
        {activeModal === 'nostr' && (
          <>
            <div className="tv-modal-header">
              <div className="tv-modal-title-row">
                <span className="tv-dot-live" />
                <IconLock size={15} />
                <h2>Privacy &amp; End-to-End Encryption</h2>
                <span className="tv-verified-pill">Protected</span>
              </div>
              <button type="button" className="tv-icon-btn" onClick={onClose} aria-label="Close">
                <IconX size={15} />
              </button>
            </div>

            <div className="tv-tabs">
              <button
                type="button"
                className={`tv-tab ${nostrTab === 'overview' ? 'is-active' : ''}`}
                onClick={() => setNostrTab('overview')}
              >
                Overview
              </button>
              <button
                type="button"
                className={`tv-tab ${nostrTab === 'stream' ? 'is-active' : ''}`}
                onClick={() => setNostrTab('stream')}
              >
                Encrypted Log ({events.length})
              </button>
              <button
                type="button"
                className={`tv-tab ${nostrTab === 'relays' ? 'is-active' : ''}`}
                onClick={() => setNostrTab('relays')}
              >
                Relays &amp; Keys
              </button>
              <button
                type="button"
                className={`tv-tab ${nostrTab === 'api' ? 'is-active' : ''}`}
                onClick={() => setNostrTab('api')}
              >
                Developer
              </button>
            </div>

            <div className="tv-modal-body">
              {nostrTab === 'overview' && (
                <div className="tv-stack">
                  <div className="tv-card tv-nostr-hero-card">
                    <div className="tv-nostr-hero-top">
                      <div className="tv-nostr-shield-orb" aria-hidden="true">
                        <IconShield size={18} />
                      </div>
                      <div className="tv-nostr-hero-copy">
                        <strong>Your conversations are end-to-end encrypted</strong>
                        <p>
                          Messages and Twin transcripts are encrypted directly on this device before leaving your browser. Only you hold the private key.
                        </p>
                      </div>
                    </div>

                    <div className="tv-nostr-overview-grid">
                      <div className="tv-passport-cell">
                        <span>Protection status</span>
                        <strong>Active on device</strong>
                      </div>
                      <div className="tv-passport-cell">
                        <span>Encrypted messages</span>
                        <strong>{events.length} sealed</strong>
                      </div>
                      <div className="tv-passport-cell">
                        <span>Public identity</span>
                        <code>{identity.npub.slice(0, 18)}…</code>
                      </div>
                    </div>

                    <div className="tv-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                      <div className="tv-btn-group">
                        <button type="button" className="tv-btn-primary tv-btn-sm" onClick={handleExportBundle}>
                          <IconDownload size={13} />
                          <span>Download encrypted backup</span>
                        </button>
                        <button
                          type="button"
                          className="tv-btn-ghost tv-btn-sm"
                          onClick={() => copyText(identity.npub, 'Copied public key')}
                        >
                          <IconCopy size={13} />
                          <span>Copy public key</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-xs"
                        onClick={() => setNostrTab('stream')}
                      >
                        Inspect log
                      </button>
                    </div>
                  </div>

                  <div className="tv-card">
                    <div className="tv-eyebrow">What this protects</div>
                    <div className="tv-kv-grid" style={{ marginTop: 8 }}>
                      <div className="tv-kv-row">
                        <span>Private chats &amp; Voice Rooms</span>
                        <strong>Encrypted locally</strong>
                      </div>
                      <div className="tv-kv-row">
                        <span>Double opt-in intros</span>
                        <strong>Shared only on mutual yes</strong>
                      </div>
                      <div className="tv-kv-row">
                        <span>Backup ownership</span>
                        <strong>Exportable anytime</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {nostrTab === 'stream' && (
                <div className="tv-stack">
                  <form className="tv-inline-form" onSubmit={(e) => void handleSendSealedTest(e)}>
                    <input
                      type="text"
                      className="tv-input"
                      placeholder="Write a test note to seal with local encryption…"
                      value={testNote}
                      onChange={(e) => setTestNote(e.target.value)}
                    />
                    <button type="submit" className="tv-btn-primary" disabled={busyNostr}>
                      <IconLock size={13} />
                      <span>{busyNostr ? 'Sealing…' : 'Seal Note'}</span>
                    </button>
                  </form>

                  <div className="tv-row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <span className="tv-caption">
                      Every message is encrypted on your device before storage or relay sync.
                    </span>
                    <div className="tv-btn-group">
                      <button type="button" className="tv-btn-ghost tv-btn-xs" onClick={handleExportBundle}>
                        <IconDownload size={12} />
                        <span>Backup</span>
                      </button>
                      <button
                        type="button"
                        className="tv-btn-danger-ghost tv-btn-xs"
                        onClick={() => {
                          void nostrClient
                            .clearLocalVault(true)
                            .then(() => {
                              if (!mountedRef.current) return;
                              setDecryptedMap({});
                              onToast('Cleared local encrypted log');
                            })
                            .catch(() => {
                              onToast('Could not clear encrypted log.');
                            });
                        }}
                      >
                        <IconTrash size={12} />
                        <span>Clear</span>
                      </button>
                    </div>
                  </div>

                  {events.length === 0 ? (
                    <div className="tv-empty-box">
                      No encrypted messages logged yet. Send a message in a room or tap <strong>Seal Note</strong> above to verify local encryption.
                    </div>
                  ) : (
                    <div className="tv-event-list">
                      {events.slice(0, 40).map((ev) => {
                        const plain = decryptedMap[ev.id];
                        const relayAcks = ev.relayAckCount ?? 0;
                        const persisted = ev.backendPersisted ?? ev.backendVerified;
                        return (
                          <div key={ev.id} className="tv-event-card">
                            <div className="tv-event-top">
                              <div className="tv-event-meta">
                                <strong>{ev.senderName}</strong>
                                {persisted ? (
                                  <span className="tv-verified-pill">
                                    <span className="tv-dot-live" />
                                    Synced
                                  </span>
                                ) : (
                                  <span className="tv-mono-pill">Saved on device</span>
                                )}
                                {relayAcks > 0 && (
                                  <span className="tv-verified-pill">
                                    {relayAcks} relay{relayAcks > 1 ? 's' : ''} confirmed
                                  </span>
                                )}
                              </div>
                              <span className="tv-time">{formatShortTime(ev.created_at)}</span>
                            </div>

                            <div className="tv-cipher-box">
                              {plain !== undefined ? (
                                <div className="tv-plain-text">{plain}</div>
                              ) : (
                                <code>{ev.content}</code>
                              )}
                            </div>

                            <div className="tv-event-actions">
                              <button
                                type="button"
                                className="tv-btn-ghost tv-btn-xs"
                                onClick={() => void handleToggleDecrypt(ev)}
                              >
                                {plain !== undefined ? <IconLock size={12} /> : <IconUnlock size={12} />}
                                <span>{plain !== undefined ? 'Hide message' : 'Unlock locally'}</span>
                              </button>
                              <button
                                type="button"
                                className="tv-btn-ghost tv-btn-xs"
                                onClick={() => copyText(ev.id, 'Copied message ID')}
                              >
                                <IconCopy size={12} />
                                <span>Copy ID</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {nostrTab === 'relays' && (
                <div className="tv-stack">
                  <div className="tv-card">
                    <div className="tv-row-between">
                      <div>
                        <div className="tv-eyebrow">Your Public Encryption Key</div>
                        <div className="tv-mono-value">{identity.npub}</div>
                      </div>
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-xs"
                        onClick={() => copyText(identity.npub, 'Copied public key')}
                      >
                        <IconCopy size={12} />
                        <span>Copy</span>
                      </button>
                    </div>
                    <div className="tv-btn-group" style={{ marginTop: 12 }}>
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-xs"
                        onClick={() => {
                          void nostrClient
                            .rotateLocalIdentity()
                            .then(() => {
                              if (mountedRef.current) onToast('Generated a fresh local encryption key');
                            })
                            .catch(() => {
                              onToast('Could not rotate encryption key.');
                            });
                        }}
                      >
                        <IconRefresh size={12} />
                        <span>Rotate Key</span>
                      </button>
                      {identity.nip07Connected ? (
                        <button
                          type="button"
                          className="tv-btn-ghost tv-btn-xs"
                          onClick={() => {
                            nostrClient.disconnectNip07();
                            onToast('Disconnected browser signer');
                          }}
                        >
                          Disconnect Extension
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="tv-btn-ghost tv-btn-xs"
                          onClick={() => {
                            void nostrClient
                              .connectNip07()
                              .then((res) => {
                                if (!mountedRef.current) return;
                                onToast(
                                  res.ok
                                    ? 'Connected browser signer'
                                    : res.reason || 'No Nostr browser extension found',
                                );
                              })
                              .catch(() => {
                                onToast('Could not connect browser signer.');
                              });
                          }}
                        >
                          <IconShield size={12} />
                          <span>
                            {identity.nip07Available ? 'Connect Browser Signer' : 'Check Browser Signer'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="tv-grid-2">
                    <div className="tv-card">
                      <div className="tv-eyebrow">Sync Mode</div>
                      <div className="tv-seg">
                        {(['vault', 'live-relay'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            className={`tv-seg-btn ${nostrConfig.mode === m ? 'is-active' : ''}`}
                            onClick={() => nostrClient.setMode(m)}
                          >
                            {m === 'vault' ? 'Device Vault' : 'Live Relay'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="tv-card">
                      <div className="tv-eyebrow">Message Format</div>
                      <div className="tv-seg">
                        {([4, 14, 30078] as const).map((k) => (
                          <button
                            key={k}
                            type="button"
                            className={`tv-seg-btn ${nostrConfig.eventKind === k ? 'is-active' : ''}`}
                            onClick={() => nostrClient.setEventKind(k)}
                          >
                            Kind {k}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="tv-card">
                    <div className="tv-eyebrow">Connected Relays</div>
                    <div className="tv-relay-list">
                      {nostrConfig.relays.map((r) => (
                        <div key={r.url} className="tv-relay-row">
                          <label className="tv-check-row">
                            <input
                              type="checkbox"
                              checked={r.enabled}
                              onChange={() => nostrClient.toggleRelay(r.url)}
                            />
                            <code>{r.url}</code>
                          </label>
                          <div className="tv-btn-group">
                            <span
                              className={r.lastStatus === 'ok' ? 'tv-verified-pill' : 'tv-mono-pill'}
                              title={r.lastMessage || r.lastStatus}
                            >
                              {r.lastStatus === 'ok'
                                ? 'Connected'
                                : r.lastStatus === 'error'
                                  ? 'Unavailable'
                                  : 'Standby'}
                            </span>
                            <button
                              type="button"
                              className="tv-icon-btn"
                              onClick={() => nostrClient.removeRelay(r.url)}
                              aria-label={`Remove ${r.url}`}
                            >
                              <IconTrash size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <form
                      className="tv-inline-form"
                      style={{ marginTop: 10 }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const res = nostrClient.addRelay(newRelayUrl);
                        if (res.ok) {
                          setNewRelayUrl('');
                          onToast('Added relay');
                        } else {
                          onToast('Enter a valid wss:// relay address');
                        }
                      }}
                    >
                      <input
                        type="text"
                        className="tv-input"
                        placeholder="wss://relay.example.com"
                        value={newRelayUrl}
                        onChange={(e) => setNewRelayUrl(e.target.value)}
                      />
                      <button type="submit" className="tv-btn-ghost">
                        <IconPlus size={13} />
                        <span>Add</span>
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {nostrTab === 'api' && (
                <div className="tv-stack">
                  <div className="tv-card">
                    <div className="tv-row-between">
                      <div>
                        <div className="tv-eyebrow">Runtime Encryption Adapter</div>
                        <div className="tv-caption" style={{ marginTop: 6 }}>
                          Global API: <code>window.LokaNostrVault</code> · Cipher:{' '}
                          <code>{identity.cipherName}</code>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-xs"
                        onClick={() => copyText(sanitizedSdkSnippet, 'Copied SDK snippet')}
                      >
                        <IconCopy size={12} />
                        <span>Copy</span>
                      </button>
                    </div>
                    <pre className="tv-code-block">{sanitizedSdkSnippet}</pre>
                  </div>

                  <div className="tv-caption">
                    <IconTerminal size={13} /> Plug in custom NIP-44 or Schnorr signers at runtime if you use a hardware wallet or browser signer extension.
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* ======================== 2. AI MODELS & KEYS MODAL ======================== */}
        {activeModal === 'models' && (
          <>
            <div className="tv-modal-header">
              <div className="tv-modal-title-row">
                <IconCpu size={15} />
                <h2>AI Models &amp; Keys</h2>
                {hasConfiguredDirectLlm(byok) ? (
                  <span className="tv-verified-pill">
                    <span className="tv-dot-live" />
                    <span>Connected · {formatProviderDisplayName(byok.provider)}</span>
                  </span>
                ) : integrations?.ok ? (
                  <span className="tv-verified-pill">
                    <span className="tv-dot-live" />
                    <span>
                      {integrations.llm.configured
                        ? `Connected · ${integrations.llm.active_provider}`
                        : 'Connected'}
                    </span>
                  </span>
                ) : (
                  <span className="tv-mono-pill">Optional key</span>
                )}
              </div>
              <button type="button" className="tv-icon-btn" onClick={onClose} aria-label="Close">
                <IconX size={15} />
              </button>
            </div>

            <div className="tv-modal-body">
              <div className="tv-stack">
                {/* Provider Presets + Test & Save */}
                <form
                  className="tv-card tv-stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleaned: ByokConfig = {
                      provider: byok.provider,
                      apiKey: byok.apiKey.trim(),
                      baseUrl: byok.baseUrl.trim(),
                      model: byok.model.trim(),
                      tavilyApiKey: (byok.tavilyApiKey || '').trim(),
                      serperApiKey: (byok.serperApiKey || '').trim(),
                      braveApiKey: (byok.braveApiKey || '').trim(),
                    };
                    writeByokConfig(cleaned);
                    onByokUpdated?.(cleaned);
                    onToast(
                      hasConfiguredDirectLlm(cleaned)
                        ? `AI key saved (${formatProviderDisplayName(cleaned.provider)})`
                        : 'Saved model preferences',
                    );
                    onClose();
                  }}
                >
                  <div className="tv-row-between">
                    <div className="tv-eyebrow">Choose an AI Provider</div>
                    <span className="tv-caption">Keys stay private in your browser</span>
                  </div>

                  <div className="tv-preset-grid" role="group" aria-label="AI Provider Presets">
                    {DIRECT_PROVIDER_PRESETS.map((preset) => {
                      const isActive =
                        byok.provider === preset.provider &&
                        (byok.baseUrl.trim() === preset.baseUrl ||
                          (preset.id === 'openai' && !byok.baseUrl.trim()) ||
                          (preset.id === 'anthropic' && !byok.baseUrl.trim()) ||
                          (preset.id === 'gemini' && !byok.baseUrl.trim()) ||
                          (preset.id === 'ollama' && !byok.baseUrl.trim()));
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          className={`tv-preset-card ${isActive ? 'is-active' : ''}`}
                          onClick={() => {
                            setByok((prev) => ({
                              ...prev,
                              provider: preset.provider,
                              baseUrl: preset.baseUrl,
                              model: preset.model,
                            }));
                            setTestResult(null);
                          }}
                        >
                          <strong>{preset.name}</strong>
                          <span>{preset.tagline}</span>
                        </button>
                      );
                    })}
                  </div>

                  {byok.provider !== '' && (
                    <>
                      {PROVIDER_DEFAULTS[byok.provider].needsKey && (
                        <label className="tv-field">
                          <span>API Key</span>
                          <input
                            type="password"
                            className="tv-input"
                            autoComplete="off"
                            placeholder={PROVIDER_DEFAULTS[byok.provider].placeholder}
                            value={byok.apiKey}
                            onChange={(e) => {
                              setByok((p) => ({ ...p, apiKey: e.target.value }));
                              setTestResult(null);
                            }}
                          />
                        </label>
                      )}

                      <div className="tv-grid-2">
                        <label className="tv-field">
                          <span>Model</span>
                          <input
                            type="text"
                            className="tv-input"
                            placeholder={PROVIDER_DEFAULTS[byok.provider].model}
                            value={byok.model}
                            onChange={(e) => {
                              setByok((p) => ({ ...p, model: e.target.value }));
                              setTestResult(null);
                            }}
                          />
                        </label>
                        <label className="tv-field">
                          <span>Endpoint URL</span>
                          <input
                            type="url"
                            className="tv-input"
                            placeholder={PROVIDER_DEFAULTS[byok.provider].baseUrl}
                            value={byok.baseUrl}
                            onChange={(e) => {
                              setByok((p) => ({ ...p, baseUrl: e.target.value }));
                              setTestResult(null);
                            }}
                          />
                        </label>
                      </div>
                    </>
                  )}

                  {testResult && (
                    <div
                      className={`tv-test-status ${testResult.ok ? 'is-ok' : 'is-err'}`}
                      role="status"
                    >
                      {testResult.ok ? <IconCheck size={13} /> : <IconZap size={13} />}
                      <span>{testResult.detail}</span>
                    </div>
                  )}

                  <div className="tv-row-between">
                    <button
                      type="button"
                      className="tv-btn-ghost tv-btn-sm"
                      onClick={() => {
                        const cleared: ByokConfig = {
                          provider: '',
                          apiKey: '',
                          baseUrl: '',
                          model: '',
                          tavilyApiKey: byok.tavilyApiKey || '',
                          serperApiKey: byok.serperApiKey || '',
                          braveApiKey: byok.braveApiKey || '',
                        };
                        setByok(cleared);
                        writeByokConfig(cleared);
                        setTestResult(null);
                        onByokUpdated?.(cleared);
                        onToast('Cleared saved AI key');
                      }}
                    >
                      Clear
                    </button>

                    <div className="tv-row-actions">
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-sm"
                        disabled={testingLlm || !hasConfiguredDirectLlm(byok)}
                        onClick={() => {
                          const cleaned: ByokConfig = {
                            provider: byok.provider,
                            apiKey: byok.apiKey.trim(),
                            baseUrl: byok.baseUrl.trim(),
                            model: byok.model.trim(),
                            tavilyApiKey: (byok.tavilyApiKey || '').trim(),
                            serperApiKey: (byok.serperApiKey || '').trim(),
                            braveApiKey: (byok.braveApiKey || '').trim(),
                          };
                          setTestingLlm(true);
                          setTestResult(null);
                          void testDirectLlmConnection(cleaned)
                            .then((res) => {
                              if (!mountedRef.current) return;
                              setTestResult(res);
                              if (res.ok) {
                                writeByokConfig(cleaned);
                                onByokUpdated?.(cleaned);
                                onToast(res.detail);
                              }
                            })
                            .catch(() => {
                              if (!mountedRef.current) return;
                              setTestResult({
                                ok: false,
                                provider: cleaned.provider,
                                model: cleaned.model || PROVIDER_DEFAULTS[cleaned.provider].model,
                                latencyMs: 0,
                                detail: 'Could not reach this AI provider. Please check your key.',
                              });
                            })
                            .finally(() => {
                              if (mountedRef.current) setTestingLlm(false);
                            });
                        }}
                      >
                        <IconZap size={12} />
                        <span>{testingLlm ? 'Testing…' : 'Test & Save'}</span>
                      </button>
                      <button type="submit" className="tv-btn-primary">
                        Save &amp; Apply
                      </button>
                    </div>
                  </div>
                </form>

                {/* Optional Live Web Search Key */}
                <div className="tv-card">
                  <div className="tv-row-between">
                    <div>
                      <div className="tv-eyebrow">Live Web Search Boost (Optional)</div>
                      <div className="tv-caption" style={{ marginTop: 2 }}>
                        {byok.tavilyApiKey || byok.serperApiKey || byok.braveApiKey
                          ? 'Live web discovery active for real-time X, LinkedIn & Reddit profiles'
                          : 'Add a Tavily key for richer real-time web discovery across X and LinkedIn'}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="tv-btn-ghost tv-btn-xs"
                      onClick={() => setSearchKeysOpen((o) => !o)}
                    >
                      <span>{searchKeysOpen ? 'Hide' : 'Configure'}</span>
                    </button>
                  </div>

                  {searchKeysOpen && (
                    <div className="tv-stack" style={{ marginTop: 12 }}>
                      <label className="tv-field">
                        <span>Tavily API Key (Recommended)</span>
                        <input
                          type="password"
                          className="tv-input"
                          autoComplete="off"
                          placeholder="tvly-..."
                          value={byok.tavilyApiKey || ''}
                          onChange={(e) => setByok((p) => ({ ...p, tavilyApiKey: e.target.value }))}
                        />
                      </label>
                      <div className="tv-grid-2">
                        <label className="tv-field">
                          <span>Serper API Key (Optional)</span>
                          <input
                            type="password"
                            className="tv-input"
                            autoComplete="off"
                            placeholder="Serper key…"
                            value={byok.serperApiKey || ''}
                            onChange={(e) => setByok((p) => ({ ...p, serperApiKey: e.target.value }))}
                          />
                        </label>
                        <label className="tv-field">
                          <span>Brave Search Key (Optional)</span>
                          <input
                            type="password"
                            className="tv-input"
                            autoComplete="off"
                            placeholder="BSA..."
                            value={byok.braveApiKey || ''}
                            onChange={(e) => setByok((p) => ({ ...p, braveApiKey: e.target.value }))}
                          />
                        </label>
                      </div>
                      <div className="tv-row-between">
                        <span className="tv-caption">Stored locally in your browser only.</span>
                        <button
                          type="button"
                          className="tv-btn-primary tv-btn-xs"
                          onClick={() => {
                            const next: ByokConfig = {
                              ...byok,
                              tavilyApiKey: (byok.tavilyApiKey || '').trim(),
                              serperApiKey: (byok.serperApiKey || '').trim(),
                              braveApiKey: (byok.braveApiKey || '').trim(),
                            };
                            writeByokConfig(next);
                            onByokUpdated?.(next);
                            onToast('Saved web search keys');
                          }}
                        >
                          Save Keys
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Advanced Developer Settings (Collapsed by default) */}
                <details className="tv-dev-details">
                  <summary className="tv-dev-summary">
                    <span>Advanced developer settings</span>
                    <span className="tv-mono-pill">
                      {integrations?.ok ? 'Custom server connected' : 'Local browser mode'}
                    </span>
                  </summary>
                  <div className="tv-dev-details-body tv-stack">
                    <div className="tv-inline-form">
                      <input
                        type="text"
                        className="tv-input"
                        placeholder="https://api.yourdomain.com"
                        value={serverUrlInput}
                        onChange={(e) => setServerUrlInput(e.target.value)}
                      />
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-sm"
                        disabled={loadingIntegrations}
                        onClick={() => {
                          writeServerUrl(serverUrlInput);
                          void refreshIntegrations();
                          onToast(
                            serverUrlInput.trim()
                              ? `Checking ${serverUrlInput.trim()}…`
                              : 'Reset to default server route',
                          );
                        }}
                      >
                        <IconRefresh size={12} />
                        <span>{loadingIntegrations ? 'Checking…' : 'Apply & Test'}</span>
                      </button>
                    </div>

                    {integrations ? (
                      <div className="tv-integrations-grid">
                        <div className="tv-int-cell">
                          <span>Storage Engine</span>
                          <strong className={integrations.database.ok ? 'is-ok' : 'is-off'}>
                            {integrations.database.ok ? 'Online' : 'Offline'}
                          </strong>
                        </div>
                        <div className="tv-int-cell">
                          <span>Match Engine</span>
                          <strong className={integrations.world_compiler.ok ? 'is-ok' : 'is-off'}>
                            {integrations.world_compiler.ok ? 'Ready' : 'Offline'}
                          </strong>
                        </div>
                        <div className="tv-int-cell">
                          <span>Server AI Gateway</span>
                          <strong className={integrations.llm.configured ? 'is-ok' : 'is-off'}>
                            {integrations.llm.configured
                              ? `${integrations.llm.active_provider}`
                              : 'Using browser key'}
                          </strong>
                        </div>
                        <div className="tv-int-cell">
                          <span>Email Delivery</span>
                          <strong className={integrations.email.configured ? 'is-ok' : 'is-off'}>
                            {integrations.email.configured ? `Live (${integrations.email.provider})` : 'Preview queue'}
                          </strong>
                        </div>
                        <div className="tv-int-cell">
                          <span>Voice Synthesis</span>
                          <strong
                            className={
                              integrations.tts.configured || (byok.provider === 'openai' && Boolean(byok.apiKey))
                                ? 'is-ok'
                                : 'is-off'
                            }
                          >
                            {integrations.tts.configured
                              ? integrations.tts.providers.join(' / ')
                              : byok.provider === 'openai' && byok.apiKey
                                ? 'OpenAI Voice'
                                : 'Browser Natural Voice'}
                          </strong>
                        </div>
                        <div className="tv-int-cell">
                          <span>Live Audio Signaling</span>
                          <strong className={integrations.webrtc_signaling.ok ? 'is-ok' : 'is-off'}>
                            {integrations.webrtc_signaling.ok ? 'Ready' : 'Offline'}
                          </strong>
                        </div>
                      </div>
                    ) : (
                      <div className="tv-caption">
                        No custom server configured. LokaChat works fully in your browser with your own AI key and encrypted local storage.
                      </div>
                    )}
                  </div>
                </details>
              </div>
            </div>
          </>
        )}

        {/* ======================== 3. MY PERSONAL TWIN CENTER ======================== */}
        {activeModal === 'sources' && (
          <>
            <div className="tv-modal-header">
              <div className="tv-modal-title-row">
                <IconSliders size={15} />
                <h2>My Twin · {twinName}</h2>
                <span className="tv-mono-pill">
                  Tier {activeTier} · ${activeLimit.toLocaleString()}
                </span>
              </div>
              <button type="button" className="tv-icon-btn" onClick={onClose} aria-label="Close">
                <IconX size={15} />
              </button>
            </div>

            <div className="tv-tabs">
              <button
                type="button"
                className={`tv-tab ${sourcesTab === 'profile' ? 'is-active' : ''}`}
                onClick={() => setSourcesTab('profile')}
              >
                Profile
              </button>
              <button
                type="button"
                className={`tv-tab ${sourcesTab === 'passport' ? 'is-active' : ''}`}
                onClick={() => setSourcesTab('passport')}
              >
                Trust Passport
              </button>
              <button
                type="button"
                className={`tv-tab ${sourcesTab === 'authorizations' ? 'is-active' : ''}`}
                onClick={() => setSourcesTab('authorizations')}
              >
                Permissions
              </button>
              <button
                type="button"
                className={`tv-tab ${sourcesTab === 'training' ? 'is-active' : ''}`}
                onClick={() => setSourcesTab('training')}
              >
                Memory ({memoryItems.length})
              </button>
            </div>

            <div className="tv-modal-body">
              {/* -------- TAB 1: PROFILE -------- */}
              {sourcesTab === 'profile' && (
                <div className="tv-stack">
                  <div className="tv-card tv-twin-profile-card">
                    <div className="tv-twin-profile-top">
                      <div className="tv-twin-plate-avatar">
                        <span>{twinName.slice(0, 2).toUpperCase()}</span>
                      </div>
                      <div className="tv-twin-profile-meta">
                        <div className="tv-row-between">
                          <strong>{twinName}</strong>
                          <span className={apiConnected || hasConfiguredDirectLlm(byok) ? 'tv-verified-pill' : 'tv-mono-pill'}>
                            <span className={apiConnected || hasConfiguredDirectLlm(byok) ? 'tv-dot-live' : 'tv-dot-muted'} />
                            <span>
                              {apiConnected || hasConfiguredDirectLlm(byok)
                                ? 'Active · Encrypted'
                                : 'Ready on device'}
                            </span>
                          </span>
                        </div>
                        <div className="tv-caption">
                          Personal AI Twin · {sealedCount} encrypted turns protected
                        </div>
                      </div>
                    </div>

                    <form
                      className="tv-inline-form"
                      style={{ marginTop: 12 }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = twinInput.trim();
                        if (!clean) return;
                        onRenameTwin(clean);
                        onToast(`Twin renamed to ${clean}`);
                      }}
                    >
                      <input
                        type="text"
                        className="tv-input"
                        maxLength={24}
                        value={twinInput}
                        onChange={(e) => setTwinInput(e.target.value)}
                        placeholder="Rename your Twin"
                      />
                      <button type="submit" className="tv-btn-primary">
                        Save Name
                      </button>
                    </form>
                  </div>

                  <div className="tv-card">
                    <div className="tv-eyebrow">Verified Account</div>
                    <div className="tv-kv-grid">
                      <div className="tv-kv-row">
                        <span>Email</span>
                        <strong>{userEmail || 'Not set'}</strong>
                      </div>
                      <div className="tv-kv-row">
                        <span>Mobile Phone</span>
                        <div className="tv-kv-copy-wrap">
                          <strong>{userPhone || 'Not verified'}</strong>
                          {phoneVerified && (
                            <span className="tv-sms-verified-tag">Verified</span>
                          )}
                        </div>
                      </div>
                      <div className="tv-kv-row">
                        <span>Account Mode</span>
                        <strong>
                          {identityMode === 'privy'
                            ? 'Privy Wallet Account'
                            : identityMode === 'standalone'
                              ? 'Private Device Account'
                              : 'Verified Loka Account'}
                        </strong>
                      </div>
                      {walletAddress && (
                        <div className="tv-kv-row">
                          <span>Wallet</span>
                          <div className="tv-kv-copy-wrap">
                            <code>
                              {walletAddress.slice(0, 6)}…{walletAddress.slice(-4)}
                            </code>
                            <button
                              type="button"
                              className="tv-btn-ghost tv-btn-xs"
                              onClick={() => copyText(walletAddress, 'Copied wallet address')}
                            >
                              <IconCopy size={11} />
                              <span>Copy</span>
                            </button>
                          </div>
                        </div>
                      )}
                      <div className="tv-kv-row">
                        <span>Public Key</span>
                        <div className="tv-kv-copy-wrap">
                          <code>{identity.npub.slice(0, 22)}…</code>
                          <button
                            type="button"
                            className="tv-btn-ghost tv-btn-xs"
                            onClick={() => copyText(identity.npub, 'Copied public key')}
                          >
                            <IconCopy size={11} />
                            <span>Copy</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="tv-overview-grid">
                    <button
                      type="button"
                      className="tv-overview-card"
                      onClick={() => setSourcesTab('passport')}
                    >
                      <span className="tv-eyebrow">Trust Limit</span>
                      <strong>${activeLimit.toLocaleString()}</strong>
                      <span className="tv-overview-sub">
                        Tier {activeTier} · {passport?.fulfilled_count ?? 0} verified
                      </span>
                    </button>
                    <button
                      type="button"
                      className="tv-overview-card"
                      onClick={() => setSourcesTab('authorizations')}
                    >
                      <span className="tv-eyebrow">Permissions</span>
                      <strong>{enabledScopeCount} / 5 Sources</strong>
                      <span className="tv-overview-sub">{enabledActionCount} / 4 actions active</span>
                    </button>
                    <button
                      type="button"
                      className="tv-overview-card"
                      onClick={() => setSourcesTab('training')}
                    >
                      <span className="tv-eyebrow">Twin Memory</span>
                      <strong>{memoryItems.length} Memories</strong>
                      <span className="tv-overview-sub">Shapes every intro &amp; reply</span>
                    </button>
                  </div>

                  {onSignOutSetup && (
                    <div className="tv-sources-footer">
                      <span className="tv-caption">
                        Switch accounts or start fresh with a new email and mobile number.
                      </span>
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-xs"
                        onClick={() => {
                          onClose();
                          onSignOutSetup();
                        }}
                      >
                        <IconLogOut size={12} />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* -------- TAB 2: TRUST PASSPORT -------- */}
              {sourcesTab === 'passport' && (
                <div className="tv-stack">
                  {passportError && (
                    <div className="tv-onboard-error">
                      <div className="tv-row-between">
                        <span>{passportError}</span>
                        <button
                          type="button"
                          className="tv-btn-ghost tv-btn-xs"
                          onClick={() => void refreshPassport()}
                        >
                          <IconRefresh size={11} />
                          <span>Retry</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="tv-card tv-limit-card">
                    <div className="tv-row-between">
                      <div>
                        <div className="tv-eyebrow">Verified Trust Limit</div>
                        <div className="tv-limit-hero">
                          <strong>${activeLimit.toLocaleString()}</strong>
                          <span className="tv-mono-pill">Tier {activeTier}</span>
                          <span className={activeTier >= 1 ? 'tv-verified-pill' : 'tv-mono-pill'}>
                            {activeTier === 0
                              ? 'Starter tier'
                              : `${Math.round(activeLimit / 5000)}x starter limit`}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="tv-btn-ghost tv-btn-xs"
                        disabled={passportLoading}
                        onClick={() => void refreshPassport()}
                      >
                        <IconRefresh size={11} />
                        <span>{passportLoading ? 'Refreshing…' : 'Refresh'}</span>
                      </button>
                    </div>

                    <div className="tv-limit-rules">
                      <strong>Tier 1 ($15,000)</strong> unlocks after your first completed commitment ·{' '}
                      <strong>+1 Tier (2x limit)</strong> every 5 on-time commitments in a row ·{' '}
                      <strong>Single-deal cap: ${(passport?.single_tx_cap_usd ?? 0).toLocaleString()}</strong>
                    </div>

                    <div className="tv-limit-progress-wrap">
                      <div className="tv-row-between">
                        <span className="tv-caption">
                          {progressToNext} / {targetForNext} on-time commitment
                          {targetForNext > 1 ? 's' : ''} to Tier {nextTier} ($
                          {nextTierLimit.toLocaleString()})
                        </span>
                        <span className="tv-time">
                          {Math.min(100, Math.round((progressToNext / targetForNext) * 100))}%
                        </span>
                      </div>
                      <div className="tv-limit-track" aria-hidden="true">
                        <div
                          className="tv-limit-fill"
                          style={{
                            width: `${Math.min(100, Math.round((progressToNext / targetForNext) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="tv-passport-grid">
                    <div className="tv-passport-cell">
                      <span>Completed Volume</span>
                      <strong>
                        {passport?.fulfilled_count ?? 0} completed · $
                        {(passport?.verified_volume_usd ?? 0).toLocaleString()}
                      </strong>
                    </div>
                    <div className="tv-passport-cell">
                      <span>On-Time Streak</span>
                      <strong>
                        {passport?.fulfilled_on_time_count ?? 0} on time · streak{' '}
                        {passport?.on_time_streak ?? 0}
                      </strong>
                    </div>
                    <div className="tv-passport-cell">
                      <span>Disputes</span>
                      <strong>
                        {passport?.disputed_count ?? 0} disputed · {passport?.defaulted_count ?? 0}{' '}
                        missed
                      </strong>
                    </div>
                    <div className="tv-passport-cell">
                      <span>Calibration Score</span>
                      <strong>
                        {passport?.brier_score !== null && passport?.brier_score !== undefined
                          ? passport.brier_score.toFixed(3)
                          : 'Not enough records yet'}
                      </strong>
                    </div>
                    <div className="tv-passport-cell">
                      <span>Unique Counterparties</span>
                      <strong>{passport?.unique_counterparties ?? 0} people</strong>
                    </div>
                    <div className="tv-passport-cell">
                      <span>Open Commitments</span>
                      <strong>{passport?.open_commitments ?? 0} in progress</strong>
                    </div>
                  </div>

                  <form className="tv-card tv-commitment-form" onSubmit={(e) => void handleCreateCommitment(e)}>
                    <div className="tv-eyebrow">Log a New Commitment</div>
                    <div className="tv-grid-2">
                      <label className="tv-field">
                        <span>Counterparty</span>
                        <input
                          type="text"
                          className="tv-input"
                          required
                          placeholder="e.g. Alex Chen / Acme"
                          value={cmtCounterparty}
                          onChange={(e) => setCmtCounterparty(e.target.value)}
                        />
                      </label>
                      <label className="tv-field">
                        <span>Amount (USD)</span>
                        <input
                          type="number"
                          className="tv-input"
                          required
                          min={1}
                          step="1"
                          value={cmtAmount}
                          onChange={(e) => setCmtAmount(e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="tv-grid-2">
                      <label className="tv-field">
                        <span>Milestone</span>
                        <input
                          type="text"
                          className="tv-input"
                          required
                          placeholder="e.g. Deliver design prototype & walkthrough"
                          value={cmtCriterion}
                          onChange={(e) => setCmtCriterion(e.target.value)}
                        />
                      </label>
                      <label className="tv-field">
                        <span>Due Date</span>
                        <input
                          type="date"
                          className="tv-input"
                          required
                          value={cmtDueDate}
                          onChange={(e) => setCmtDueDate(e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="tv-row-end">
                      <button type="submit" className="tv-btn-primary tv-btn-sm" disabled={cmtBusy}>
                        <IconPlus size={13} />
                        <span>{cmtBusy ? 'Saving…' : 'Create Commitment'}</span>
                      </button>
                    </div>
                  </form>

                  <div className="tv-commitment-list">
                    {!passport || passport.commitments.length === 0 ? (
                      <div className="tv-empty-box">
                        No commitments recorded yet. Add your first commitment above to start building your Trust Passport.
                      </div>
                    ) : (
                      passport.commitments.map((c) => (
                        <div key={c.commitment_id} className="tv-commitment-row">
                          <div className="tv-row-between">
                            <div className="tv-commitment-title">
                              <strong>{c.counterparty}</strong>
                              <span className="tv-mono-pill">${c.amount_usd.toLocaleString()}</span>
                              <span
                                className={
                                  c.status === 'fulfilled_on_time'
                                    ? 'tv-verified-pill'
                                    : c.status === 'defaulted'
                                      ? 'tv-danger-pill'
                                      : 'tv-mono-pill'
                                }
                              >
                                {formatCommitmentStatus(c.status)}
                              </span>
                            </div>
                            <span className="tv-time">Due {c.due_date}</span>
                          </div>
                          <div className="tv-commitment-crit">{c.criterion}</div>
                          <div className="tv-row-between">
                            <span className="tv-caption">Verified receipt #{c.digest_sha256.slice(0, 10)}</span>
                            {c.status === 'open' && (
                              <div className="tv-btn-group">
                                <button
                                  type="button"
                                  className="tv-btn-ghost tv-btn-xs"
                                  disabled={verifyingCmtId === c.commitment_id}
                                  onClick={() =>
                                    void handleVerifyCommitment(c.commitment_id, 'fulfilled_on_time')
                                  }
                                >
                                  <IconCheck size={11} />
                                  <span>Mark Completed</span>
                                </button>
                                <button
                                  type="button"
                                  className="tv-btn-danger-ghost tv-btn-xs"
                                  disabled={verifyingCmtId === c.commitment_id}
                                  onClick={() =>
                                    void handleVerifyCommitment(c.commitment_id, 'defaulted')
                                  }
                                >
                                  <span>Mark Missed</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* -------- TAB 3: PERMISSIONS -------- */}
              {sourcesTab === 'authorizations' && (
                <div className="tv-stack">
                  <div className="tv-row-between">
                    <div className="tv-eyebrow">
                      Read-Only Context ({enabledScopeCount} / 5 active)
                    </div>
                    <span className="tv-caption">
                      {permsSaving
                        ? 'Saving…'
                        : permsUpdatedAt
                          ? `Saved · ${new Date(permsUpdatedAt).toLocaleTimeString('en-US', { hour12: false })}`
                          : 'Saved privately'}
                    </span>
                  </div>

                  <div className="tv-scope-list">
                    {READONLY_SCOPE_ITEMS.map((item) => {
                      const enabled = Boolean(scopes[item.id]);
                      return (
                        <div key={item.id} className="tv-scope-row">
                          <div>
                            <div className="tv-scope-label">{item.label}</div>
                            <div className="tv-scope-desc">{item.desc}</div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            className={`tv-switch ${enabled ? 'is-on' : ''}`}
                            onClick={() => void handlePersistToggle('scope', item.id)}
                          >
                            <span className="tv-switch-thumb" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="tv-eyebrow" style={{ marginTop: 6 }}>
                    Twin Actions ({enabledActionCount} / 4 enabled)
                  </div>

                  <div className="tv-scope-list">
                    {ACTION_GRANT_ITEMS.map((perm) => {
                      const enabled = Boolean(actions[perm.id]);
                      return (
                        <div key={perm.id} className="tv-scope-row">
                          <div>
                            <div className="tv-scope-label">{perm.label}</div>
                            <div className="tv-scope-desc">{perm.desc}</div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            className={`tv-switch ${enabled ? 'is-on' : ''}`}
                            onClick={() => void handlePersistToggle('action', perm.id)}
                          >
                            <span className="tv-switch-thumb" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Developer Account Server & Backend Sync folded cleanly */}
                  <details className="tv-dev-details" style={{ marginTop: 6 }}>
                    <summary className="tv-dev-summary">
                      <span>Advanced developer settings</span>
                      <span className={privy.privyConfigured ? 'tv-verified-pill' : 'tv-mono-pill'}>
                        {privy.privyConfigured ? 'Privy active' : 'Default'}
                      </span>
                    </summary>
                    <div className="tv-dev-details-body tv-stack">
                      <div className="tv-grid-2">
                        <label className="tv-field">
                          <span>Account Server URL</span>
                          <input
                            type="url"
                            className="tv-input"
                            placeholder="https://account.yourdomain.com"
                            value={accountServerInput}
                            onChange={(e) => setAccountServerInput(e.target.value)}
                          />
                        </label>
                        <label className="tv-field">
                          <span>Privy App ID Override</span>
                          <input
                            type="text"
                            className="tv-input"
                            placeholder="cl..."
                            value={privyOverrideInput}
                            onChange={(e) => setPrivyOverrideInput(e.target.value)}
                          />
                        </label>
                      </div>
                      <label className="tv-field">
                        <span>Custom Platform Server URL</span>
                        <input
                          type="text"
                          className="tv-input"
                          placeholder="https://api.yourdomain.com"
                          value={serverUrlInput}
                          onChange={(e) => setServerUrlInput(e.target.value)}
                        />
                      </label>
                      <div className="tv-row-end">
                        <button
                          type="button"
                          className="tv-btn-ghost tv-btn-xs"
                          disabled={savingAccountServer}
                          onClick={() => {
                            setSavingAccountServer(true);
                            writeServerUrl(serverUrlInput);
                            void privy
                              .reconnectAccountServer(accountServerInput, privyOverrideInput)
                              .then((ok) => {
                                if (!mountedRef.current) return;
                                onToast(
                                  ok
                                    ? 'Connected custom account server'
                                    : 'Saved custom server settings',
                                );
                              })
                              .catch(() => {
                                onToast('Could not connect to custom server.');
                              })
                              .finally(() => {
                                if (mountedRef.current) setSavingAccountServer(false);
                              });
                          }}
                        >
                          <IconRefresh size={11} />
                          <span>{savingAccountServer ? 'Connecting…' : 'Save & Reconnect'}</span>
                        </button>
                      </div>
                    </div>
                  </details>
                </div>
              )}

              {/* -------- TAB 4: TWIN MEMORY (FULL ADD + DELETE LOOP) -------- */}
              {sourcesTab === 'training' && (
                <div className="tv-stack">
                  <form className="tv-memory-add-form" onSubmit={(e) => void handleAddMemory(e)}>
                    <input
                      type="text"
                      className="tv-input"
                      placeholder={`Teach ${twinName} something about you — e.g., "Only intro me to founders with live revenue"`}
                      value={memoryDraft}
                      onChange={(e) => setMemoryDraft(e.target.value)}
                      disabled={addingMemory}
                    />
                    <button
                      type="submit"
                      className="tv-btn-primary"
                      disabled={addingMemory || !memoryDraft.trim()}
                    >
                      <IconPlus size={13} />
                      <span>{addingMemory ? 'Adding…' : 'Add memory'}</span>
                    </button>
                  </form>

                  <div className="tv-row-between">
                    <div className="tv-caption">
                      <IconBook size={13} />
                      <span>
                        Everything here guides how <strong>{twinName}</strong> screens matches and speaks on your behalf.
                      </span>
                    </div>
                    <span className="tv-mono-pill">
                      {memoryItems.length} {memoryItems.length === 1 ? 'note' : 'notes'}
                    </span>
                  </div>

                  {memoryItems.length === 0 ? (
                    <div className="tv-empty-box">
                      No memories yet. Add a preference above — or finish any Voice Room conversation to teach <strong>{twinName}</strong> what matters to you.
                    </div>
                  ) : (
                    <div className="tv-training-list">
                      {memoryItems.map((entry) => {
                        const isUser = entry.source === 'user';
                        let timeLabel = '';
                        try {
                          timeLabel = new Date(entry.createdAt).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false,
                          });
                        } catch {
                          timeLabel = '';
                        }
                        return (
                          <article key={entry.id} className={`tv-training-card ${isUser ? 'is-user' : 'is-twin'}`}>
                            <div className="tv-training-head">
                              <div className="tv-training-badges">
                                <span className={`tv-training-badge ${isUser ? 'is-user' : 'is-twin'}`}>
                                  {isUser ? 'Your Note' : `${twinName} Learned`}
                                </span>
                                {entry.source === 'agent' && entry.speakerName && (
                                  <span className="tv-mono-pill">with {entry.speakerName}</span>
                                )}
                                {entry.topic && <span className="tv-training-topic">{entry.topic}</span>}
                              </div>
                              <div className="tv-training-head-right">
                                {timeLabel && <span className="tv-time">{timeLabel}</span>}
                                <button
                                  type="button"
                                  className="tv-memory-del-btn"
                                  disabled={deletingMemoryId === entry.id}
                                  aria-label="Delete memory"
                                  title="Delete memory"
                                  onClick={() => void handleDeleteMemory(entry.id)}
                                >
                                  <IconTrash size={12.5} />
                                </button>
                              </div>
                            </div>
                            <p className="tv-training-text">“{entry.conclusion}”</p>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* ======================== 4. EXPERTS & FOUNDERS DIRECTORY MODAL ======================== */}
        {activeModal === 'directory' && (
          <>
            <div className="tv-modal-header">
              <div className="tv-modal-title-row">
                <IconSearch size={15} />
                <h2>Experts &amp; Founders</h2>
                <span className="tv-mono-pill">{dirTotal.toLocaleString()} Profiles</span>
              </div>
              <button type="button" className="tv-icon-btn" onClick={onClose} aria-label="Close">
                <IconX size={15} />
              </button>
            </div>

            <div className="tv-modal-body">
              <div className="tv-stack">
                <div className="tv-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <div className="tv-dir-filters" role="tablist" aria-label="Directory Category">
                    {([
                      ['all', 'All'],
                      ['legends', 'Legends & Icons'],
                      ['github', 'Specialists'],
                      ['founders', 'Founders'],
                    ] as const).map(([catId, label]) => (
                      <button
                        key={catId}
                        type="button"
                        role="tab"
                        aria-selected={dirCategory === catId}
                        className={`tv-dir-filter-btn ${dirCategory === catId ? 'is-active' : ''}`}
                        onClick={() => setDirCategory(catId)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className={`tv-btn-ghost tv-btn-xs ${connectFormOpen ? 'is-pressed' : ''}`}
                    onClick={() => setConnectFormOpen((o) => !o)}
                  >
                    <IconPlus size={12} />
                    <span>{connectFormOpen ? 'Close' : 'Add Custom Agent'}</span>
                  </button>
                </div>

                {/* Connect External Agent Form */}
                {connectFormOpen && (
                  <form
                    className="tv-card tv-stack tv-ext-agent-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const cleanName = extName.trim();
                      if (!cleanName) {
                        onToast('Enter a name for the custom agent');
                        return;
                      }
                      if (extKind === 'external_endpoint' && !extEndpointUrl.trim()) {
                        onToast('Paste the agent endpoint URL');
                        return;
                      }
                      if (extKind === 'github_skill' && !extSkillUrl.trim()) {
                        onToast('Paste a GitHub skill or profile URL');
                        return;
                      }
                      if (extKind === 'hf_weights' && !extHfModelId.trim()) {
                        onToast('Enter a HuggingFace Model ID');
                        return;
                      }
                      setExtBusy(true);
                      try {
                        if (extKind === 'github_skill') {
                          const probe = await fetchUpstreamAgentSkill(extSkillUrl.trim(), true);
                          if (!mountedRef.current) return;
                          if (!probe.ok) {
                            onToast(`Could not load skill: ${probe.error}`);
                            return;
                          }
                          onToast(`Verified skill (${formatCharsLabel(probe.rawChars)})`);
                        }
                        const saved = await saveCustomExternalAgent({
                          name: cleanName,
                          role: extRole.trim() || undefined,
                          sourceKind: extKind,
                          externalEndpointUrl: extKind === 'external_endpoint' ? extEndpointUrl.trim() : undefined,
                          externalProtocol: extKind === 'external_endpoint' ? extProtocol : undefined,
                          externalApiKey: extKind === 'external_endpoint' ? extApiKey.trim() : undefined,
                          externalModel: extKind === 'external_endpoint' ? extModel.trim() : undefined,
                          upstreamSkillUrl: extKind === 'github_skill' ? extSkillUrl.trim() : undefined,
                          hfModelId: extKind === 'hf_weights' ? extHfModelId.trim() : undefined,
                        });
                        if (!mountedRef.current) return;
                        setCustomAgents(readCustomExternalAgents());
                        setExtName('');
                        setExtRole('');
                        setExtEndpointUrl('');
                        setExtApiKey('');
                        setExtModel('');
                        setExtSkillUrl('');
                        setExtHfModelId('');
                        setConnectFormOpen(false);
                        onToast(`Added ${saved.name} to directory`);
                      } catch {
                        onToast('Could not add custom agent right now.');
                      } finally {
                        if (mountedRef.current) setExtBusy(false);
                      }
                    }}
                  >
                    <div className="tv-eyebrow">Connect a Custom AI Agent</div>

                    <div className="tv-dir-filters" role="group" aria-label="External Agent Type">
                      {([
                        ['external_endpoint', 'API Endpoint'],
                        ['github_skill', 'GitHub Skill'],
                        ['hf_weights', 'HuggingFace Model'],
                      ] as const).map(([k, lbl]) => (
                        <button
                          key={k}
                          type="button"
                          className={`tv-dir-filter-btn ${extKind === k ? 'is-active' : ''}`}
                          onClick={() => setExtKind(k)}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>

                    <div className="tv-grid-2">
                      <label className="tv-field">
                        <span>Name</span>
                        <input
                          type="text"
                          className="tv-input"
                          required
                          placeholder="e.g. Research Advisor"
                          value={extName}
                          onChange={(e) => setExtName(e.target.value)}
                        />
                      </label>
                      <label className="tv-field">
                        <span>Specialty (optional)</span>
                        <input
                          type="text"
                          className="tv-input"
                          placeholder="e.g. Growth & Product Strategy"
                          value={extRole}
                          onChange={(e) => setExtRole(e.target.value)}
                        />
                      </label>
                    </div>

                    {extKind === 'external_endpoint' && (
                      <>
                        <div className="tv-grid-2">
                          <label className="tv-field">
                            <span>Endpoint URL</span>
                            <input
                              type="url"
                              className="tv-input"
                              required
                              placeholder="https://agent.example.com/v1"
                              value={extEndpointUrl}
                              onChange={(e) => setExtEndpointUrl(e.target.value)}
                            />
                          </label>
                          <label className="tv-field">
                            <span>Protocol</span>
                            <select
                              className="tv-input"
                              value={extProtocol}
                              onChange={(e) => setExtProtocol(e.target.value as ExternalAgentProtocol)}
                            >
                              <option value="openai">OpenAI-Compatible</option>
                              <option value="elizaos">ElizaOS REST</option>
                              <option value="custom">Custom JSON POST</option>
                            </select>
                          </label>
                        </div>
                        <div className="tv-grid-2">
                          <label className="tv-field">
                            <span>Model / Agent ID (optional)</span>
                            <input
                              type="text"
                              className="tv-input"
                              placeholder="default"
                              value={extModel}
                              onChange={(e) => setExtModel(e.target.value)}
                            />
                          </label>
                          <label className="tv-field">
                            <span>Auth Token (optional)</span>
                            <input
                              type="password"
                              className="tv-input"
                              placeholder="Stored in browser only"
                              value={extApiKey}
                              onChange={(e) => setExtApiKey(e.target.value)}
                            />
                          </label>
                        </div>
                      </>
                    )}

                    {extKind === 'github_skill' && (
                      <label className="tv-field">
                        <span>GitHub Raw URL (SKILL.md or character.json)</span>
                        <input
                          type="url"
                          className="tv-input"
                          required
                          placeholder="https://raw.githubusercontent.com/owner/repo/main/SKILL.md"
                          value={extSkillUrl}
                          onChange={(e) => setExtSkillUrl(e.target.value)}
                        />
                      </label>
                    )}

                    {extKind === 'hf_weights' && (
                      <label className="tv-field">
                        <span>HuggingFace Model ID</span>
                        <input
                          type="text"
                          className="tv-input"
                          required
                          placeholder="e.g. Weyaxi/Einstein-v6.1-Llama3-8B"
                          value={extHfModelId}
                          onChange={(e) => setExtHfModelId(e.target.value)}
                        />
                      </label>
                    )}

                    <div className="tv-row-end">
                      <button type="submit" className="tv-btn-primary tv-btn-sm" disabled={extBusy}>
                        <IconPlus size={12} />
                        <span>{extBusy ? 'Adding…' : 'Add to Directory'}</span>
                      </button>
                    </div>
                  </form>
                )}

                <div className="tv-search-wrap">
                  <IconSearch size={14} />
                  <input
                    type="text"
                    className="tv-search-input"
                    placeholder="Search experts, legends, or founders by name or specialty…"
                    value={dirQuery}
                    onChange={(e) => setDirQuery(e.target.value)}
                    autoFocus
                  />
                  {dirLoading && <span className="tv-mono-pill">Searching…</span>}
                </div>

                <div className="tv-dir-list">
                  {dirPeople.length === 0 ? (
                    <div className="tv-empty-box">No profiles matched &ldquo;{dirQuery}&rdquo;.</div>
                  ) : (
                    dirPeople.map((person) => {
                      const isCustom = person.key.startsWith('agent:custom:');
                      const customId = isCustom ? person.key.replace('agent:custom:', '') : '';
                      const previewEntry = previewSkillByKey[person.key];
                      const isGguf = Boolean(person.hfModelId && /gguf/i.test(person.hfModelId));
                      const sourceLabel = person.externalEndpointUrl
                        ? 'Custom Agent'
                        : person.upstreamSkillUrl
                          ? 'Open Skill'
                          : person.hfModelId
                            ? 'Open Model'
                            : null;
                      return (
                        <div key={person.key} className="tv-dir-row-wrap">
                          <div className="tv-dir-row">
                            <div className="tv-dir-avatar">
                              {person.avatarUrl ? (
                                <img
                                  src={person.avatarUrl}
                                  alt={person.name}
                                  onError={(e) => {
                                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                                  }}
                                />
                              ) : null}
                              <span>{initialsOf(person.name)}</span>
                            </div>
                            <div className="tv-dir-info">
                              <div className="tv-dir-name">
                                <strong>{person.name}</strong>
                                {person.org && <span>{person.org}</span>}
                                {sourceLabel && (
                                  <span className="tv-source-pill is-quiet">{sourceLabel}</span>
                                )}
                              </div>
                              <div className="tv-dir-role">{person.role}</div>
                              {person.bio && <div className="tv-dir-bio">{person.bio}</div>}

                              {(person.upstreamSkillUrl || isGguf || person.githubUrl) && (
                                <div className="tv-dir-source-actions">
                                  {person.upstreamSkillUrl && (
                                    <button
                                      type="button"
                                      className="tv-soft-pill-btn"
                                      onClick={() => {
                                        if (previewEntry && previewEntry !== 'loading') {
                                          setPreviewSkillByKey((prev) => {
                                            const copy = { ...prev };
                                            delete copy[person.key];
                                            return copy;
                                          });
                                          return;
                                        }
                                        setPreviewSkillByKey((prev) => ({
                                          ...prev,
                                          [person.key]: 'loading',
                                        }));
                                        void fetchUpstreamAgentSkill(person.upstreamSkillUrl!)
                                          .then((fetched) => {
                                            if (!mountedRef.current) return;
                                            setPreviewSkillByKey((prev) => ({
                                              ...prev,
                                              [person.key]: fetched,
                                            }));
                                          })
                                          .catch(() => {
                                            if (!mountedRef.current) return;
                                            setPreviewSkillByKey((prev) => {
                                              const copy = { ...prev };
                                              delete copy[person.key];
                                              return copy;
                                            });
                                            onToast('Could not load skill preview.');
                                          });
                                      }}
                                    >
                                      {previewEntry === 'loading'
                                        ? 'Loading…'
                                        : previewEntry
                                          ? 'Hide brief'
                                          : 'View skill'}
                                    </button>
                                  )}
                                  {person.githubUrl && (
                                    <a
                                      href={person.githubUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="tv-soft-pill-btn"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      GitHub ↗
                                    </a>
                                  )}
                                  {isGguf && person.hfModelId && (
                                    <button
                                      type="button"
                                      className="tv-soft-pill-btn"
                                      onClick={() =>
                                        copyText(
                                          `ollama run hf.co/${person.hfModelId}`,
                                          'Copied local run command',
                                        )
                                      }
                                    >
                                      Copy local command
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="tv-row-actions">
                              {isCustom && (
                                <button
                                  type="button"
                                  className="tv-icon-btn"
                                  title="Remove custom agent"
                                  aria-label={`Remove ${person.name}`}
                                  onClick={() => {
                                    setCustomAgents(deleteCustomExternalAgent(customId));
                                    onToast(`Removed ${person.name}`);
                                  }}
                                >
                                  <IconTrash size={12} />
                                </button>
                              )}
                              <button
                                type="button"
                                className="tv-btn-ghost tv-btn-xs"
                                onClick={() => {
                                  onPullPersonIntoCall(person);
                                  onClose();
                                }}
                              >
                                <IconPhone size={12} />
                                <span>Talk</span>
                              </button>
                            </div>
                          </div>

                          {previewEntry && previewEntry !== 'loading' && (
                            <div className="tv-skill-preview">
                              {previewEntry.ok ? (
                                <>
                                  <div className="tv-row-between">
                                    <span className="tv-caption">
                                      {previewEntry.repoSlug} · {formatCharsLabel(previewEntry.rawChars)}
                                    </span>
                                    <a
                                      href={previewEntry.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="tv-soft-pill-btn"
                                    >
                                      Source ↗
                                    </a>
                                  </div>
                                  <pre>{previewEntry.preview}…</pre>
                                </>
                              ) : (
                                <span className="tv-caption">Could not load preview: {previewEntry.error}</span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
