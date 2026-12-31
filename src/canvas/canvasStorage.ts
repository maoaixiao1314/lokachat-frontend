import { type ScenarioKey } from './canvasApi';

export const ONBOARDING_STORAGE_KEY = 'lokachat_canvas4_onboarding_v1';
export const MATCHING_STORAGE_KEY = 'lokachat_canvas4_matching_v1';
export const INTROS_STORAGE_KEY = 'lokachat_canvas4_intros_v1';
export const DRAFT_PROFILE_STORAGE_KEY = 'lokachat_canvas4_draft_profile_v1';
export const SKIP_BANNER_DISMISSED_KEY = 'lokachat_skip_banner_dismissed_v1';

export type ApprovalPolicy = 'semi_auto' | 'full_auto' | 'manual_strict';
export type RolePersona = 'founder' | 'investor' | 'candidate' | 'bd';
export type IntroStatus =
  | 'sentinel'
  | 'waiting_peer'
  | 'confirmed'
  | 'skipped'
  | 'withdrawn'
  | 'timeout';

export interface CanvasOnboardingState {
  schemaVersion: 1;
  status: 'not_started' | 'in_progress' | 'completed' | 'skipped';
  currentStep: 1 | 2 | 3;
  recalibratedAt?: number;
  updatedAt: number;
}

export interface CofounderMatrix {
  iBring: string;
  iNeed: string;
  commitment: 'full_time' | 'part_time' | 'advisor';
}

export interface CanvasMatchingConfig {
  schemaVersion: 1;
  matchingPaused: boolean;
  pauseUntil?: number | null;
  weeklyCap: 1 | 3 | 5;
  weeklyUsedCount: number;
  weekWindowStart: number;
  approvalPolicy: ApprovalPolicy;
  targetScenario: ScenarioKey | null;
  targetSummary: string;
  targetCriteria: {
    tags: string[];
    rawText: string;
    cofounderMatrix?: CofounderMatrix;
  };
  negativeFilters: Array<{ reason: string; weight: number; createdAt: number }>;
  isDefaultProfile: boolean;
  updatedAt: number;
}

export interface IntroSenderSnapshot {
  snapshotId: string;
  displayName: string;
  email: string;
  userBio: string;
  issuedAt: number;
}

export interface CanvasIntroRecord {
  id: string;
  msgId?: string;
  missionId: string;
  momentId?: string;
  receptionId?: string;
  categoryLabel?: string;
  peerDisplayMasked: string;
  peerUnlockedName?: string;
  peerUnlockedEmail?: string;
  peerOrg?: string;
  commonGround: string;
  status: IntroStatus;
  peerConfirmUrl?: string;
  isDemoSend?: boolean;
  expiresAt?: number;
  senderSnapshot?: IntroSenderSnapshot;
  qualityFeedback?: 'spot_on' | 'off_target';
  followUpStage?: 'sent' | 'opened' | 'replied' | 'meeting_planned';
  createdAt: number;
  updatedAt: number;
}

export interface OnboardingDraftProfile {
  displayName: string;
  email: string;
  userBio: string;
  rolePersona?: RolePersona;
  linkedinUrl?: string;
  updatedAt: number;
}

export function safeReadLocalStorage<T>(
  key: string,
  validator: (v: unknown) => v is T,
  fallback: T,
): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (validator(parsed)) return parsed;
    window.localStorage.removeItem(key);
    return fallback;
  } catch {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return fallback;
  }
}

export function safeWriteLocalStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore QuotaExceededError / private mode
  }
}

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

export function defaultOnboardingState(): CanvasOnboardingState {
  return {
    schemaVersion: 1,
    status: 'not_started',
    currentStep: 1,
    updatedAt: Date.now(),
  };
}

export function readOnboardingState(): CanvasOnboardingState {
  const raw = safeReadLocalStorage<Record<string, unknown> | null>(
    ONBOARDING_STORAGE_KEY,
    isObj,
    null,
  );
  if (!raw) return defaultOnboardingState();
  const status =
    raw.status === 'not_started' ||
    raw.status === 'in_progress' ||
    raw.status === 'completed' ||
    raw.status === 'skipped'
      ? raw.status
      : 'not_started';
  const step = raw.currentStep === 2 || raw.currentStep === 3 ? raw.currentStep : 1;
  return {
    schemaVersion: 1,
    status,
    currentStep: step,
    recalibratedAt: typeof raw.recalibratedAt === 'number' ? raw.recalibratedAt : undefined,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

export function writeOnboardingState(next: CanvasOnboardingState): void {
  safeWriteLocalStorage(ONBOARDING_STORAGE_KEY, { ...next, updatedAt: Date.now() });
}

export function defaultMatchingConfig(): CanvasMatchingConfig {
  return {
    schemaVersion: 1,
    matchingPaused: false,
    pauseUntil: null,
    weeklyCap: 3,
    weeklyUsedCount: 0,
    weekWindowStart: Date.now(),
    approvalPolicy: 'semi_auto',
    targetScenario: null,
    targetSummary: '',
    targetCriteria: {
      tags: [],
      rawText: '',
    },
    negativeFilters: [],
    isDefaultProfile: true,
    updatedAt: Date.now(),
  };
}

export function readMatchingConfig(): CanvasMatchingConfig {
  const def = defaultMatchingConfig();
  const raw = safeReadLocalStorage<Record<string, unknown> | null>(
    MATCHING_STORAGE_KEY,
    isObj,
    null,
  );
  if (!raw) return def;

  const weeklyCap = raw.weeklyCap === 1 || raw.weeklyCap === 5 ? raw.weeklyCap : 3;
  const approvalPolicy: ApprovalPolicy =
    raw.approvalPolicy === 'full_auto' || raw.approvalPolicy === 'manual_strict'
      ? raw.approvalPolicy
      : 'semi_auto';
  const validScenarios: ScenarioKey[] = [
    'customer',
    'fundraising',
    'talent',
    'cofounder',
    'acquisition',
    'expert',
  ];
  const targetScenario =
    typeof raw.targetScenario === 'string' &&
    validScenarios.includes(raw.targetScenario as ScenarioKey)
      ? (raw.targetScenario as ScenarioKey)
      : null;

  const tcRaw = isObj(raw.targetCriteria) ? raw.targetCriteria : {};
  const tags = Array.isArray(tcRaw.tags)
    ? tcRaw.tags.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 12)
    : [];
  const rawText = typeof tcRaw.rawText === 'string' ? tcRaw.rawText : '';
  const cmRaw = isObj(tcRaw.cofounderMatrix) ? tcRaw.cofounderMatrix : null;
  const cofounderMatrix: CofounderMatrix | undefined = cmRaw
    ? {
        iBring: typeof cmRaw.iBring === 'string' ? cmRaw.iBring : '',
        iNeed: typeof cmRaw.iNeed === 'string' ? cmRaw.iNeed : '',
        commitment:
          cmRaw.commitment === 'part_time' || cmRaw.commitment === 'advisor'
            ? cmRaw.commitment
            : 'full_time',
      }
    : undefined;

  const negRaw = Array.isArray(raw.negativeFilters) ? raw.negativeFilters : [];
  const negativeFilters = negRaw
    .filter((item): item is Record<string, unknown> => isObj(item) && typeof item.reason === 'string')
    .slice(0, 20)
    .map((item) => ({
      reason: String(item.reason),
      weight: typeof item.weight === 'number' ? item.weight : 1,
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
    }));

  // Reset weekly counter if 7 days elapsed
  const now = Date.now();
  const weekStart = typeof raw.weekWindowStart === 'number' ? raw.weekWindowStart : now;
  const expiredWeek = now - weekStart > 7 * 24 * 60 * 60 * 1000;

  // Auto-resume if timed pause has elapsed
  const pauseUntil = typeof raw.pauseUntil === 'number' ? raw.pauseUntil : null;
  const matchingPaused =
    Boolean(raw.matchingPaused) && (!pauseUntil || pauseUntil > now);

  return {
    schemaVersion: 1,
    matchingPaused,
    pauseUntil: matchingPaused ? pauseUntil : null,
    weeklyCap,
    weeklyUsedCount: expiredWeek
      ? 0
      : typeof raw.weeklyUsedCount === 'number' && raw.weeklyUsedCount >= 0
        ? Math.min(99, Math.floor(raw.weeklyUsedCount))
        : 0,
    weekWindowStart: expiredWeek ? now : weekStart,
    approvalPolicy,
    targetScenario,
    targetSummary: typeof raw.targetSummary === 'string' ? raw.targetSummary : '',
    targetCriteria: { tags, rawText, cofounderMatrix },
    negativeFilters,
    isDefaultProfile: raw.isDefaultProfile !== false,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  };
}

export function writeMatchingConfig(cfg: CanvasMatchingConfig): void {
  safeWriteLocalStorage(MATCHING_STORAGE_KEY, { ...cfg, updatedAt: Date.now() });
}

export function readIntroRecords(): CanvasIntroRecord[] {
  const arr = safeReadLocalStorage<unknown[]>(
    INTROS_STORAGE_KEY,
    (v): v is unknown[] => Array.isArray(v),
    [],
  );
  const validStatuses: IntroStatus[] = [
    'sentinel',
    'waiting_peer',
    'confirmed',
    'skipped',
    'withdrawn',
    'timeout',
  ];
  return arr
    .filter((item): item is Record<string, unknown> => isObj(item) && typeof item.id === 'string')
    .slice(0, 60)
    .map((item) => {
      const status =
        typeof item.status === 'string' && validStatuses.includes(item.status as IntroStatus)
          ? (item.status as IntroStatus)
          : 'sentinel';
      const snapRaw = isObj(item.senderSnapshot) ? item.senderSnapshot : null;
      return {
        id: String(item.id),
        msgId: typeof item.msgId === 'string' ? item.msgId : undefined,
        missionId: typeof item.missionId === 'string' ? item.missionId : String(item.id),
        momentId: typeof item.momentId === 'string' ? item.momentId : undefined,
        receptionId: typeof item.receptionId === 'string' ? item.receptionId : undefined,
        categoryLabel: typeof item.categoryLabel === 'string' ? item.categoryLabel : undefined,
        peerDisplayMasked:
          typeof item.peerDisplayMasked === 'string' ? item.peerDisplayMasked : '已核验决策人',
        peerUnlockedName:
          typeof item.peerUnlockedName === 'string' ? item.peerUnlockedName : undefined,
        peerUnlockedEmail:
          typeof item.peerUnlockedEmail === 'string' ? item.peerUnlockedEmail : undefined,
        peerOrg: typeof item.peerOrg === 'string' ? item.peerOrg : undefined,
        commonGround: typeof item.commonGround === 'string' ? item.commonGround : '',
        status,
        peerConfirmUrl: typeof item.peerConfirmUrl === 'string' ? item.peerConfirmUrl : undefined,
        isDemoSend: Boolean(item.isDemoSend),
        expiresAt: typeof item.expiresAt === 'number' ? item.expiresAt : undefined,
        senderSnapshot: snapRaw
          ? {
              snapshotId: String(snapRaw.snapshotId || `snap_${Date.now()}`),
              displayName: String(snapRaw.displayName || ''),
              email: String(snapRaw.email || ''),
              userBio: String(snapRaw.userBio || ''),
              issuedAt: typeof snapRaw.issuedAt === 'number' ? snapRaw.issuedAt : Date.now(),
            }
          : undefined,
        qualityFeedback:
          item.qualityFeedback === 'spot_on' || item.qualityFeedback === 'off_target'
            ? item.qualityFeedback
            : undefined,
        followUpStage:
          item.followUpStage === 'sent' ||
          item.followUpStage === 'opened' ||
          item.followUpStage === 'replied' ||
          item.followUpStage === 'meeting_planned'
            ? item.followUpStage
            : undefined,
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
      };
    });
}

export function writeIntroRecords(list: CanvasIntroRecord[]): void {
  safeWriteLocalStorage(INTROS_STORAGE_KEY, list.slice(0, 60));
}

export function upsertIntroRecord(
  existing: CanvasIntroRecord[],
  patch: Partial<CanvasIntroRecord> & { id: string; missionId: string },
): CanvasIntroRecord[] {
  const now = Date.now();
  const idx = existing.findIndex(
    (r) =>
      r.id === patch.id ||
      (patch.momentId && r.momentId && r.momentId === patch.momentId) ||
      (patch.msgId && r.msgId && r.msgId === patch.msgId),
  );
  if (idx >= 0) {
    const cur = existing[idx];
    // Preserve immutable senderSnapshot once locked on confirmed!
    const nextSnapshot = cur.senderSnapshot || patch.senderSnapshot;
    const updated: CanvasIntroRecord = {
      ...cur,
      ...patch,
      senderSnapshot: nextSnapshot,
      createdAt: cur.createdAt,
      updatedAt: now,
    };
    const next = [...existing];
    next[idx] = updated;
    return next.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  const created: CanvasIntroRecord = {
    id: patch.id,
    msgId: patch.msgId,
    missionId: patch.missionId,
    momentId: patch.momentId,
    receptionId: patch.receptionId,
    categoryLabel: patch.categoryLabel,
    peerDisplayMasked: patch.peerDisplayMasked || '已核验决策人',
    peerUnlockedName: patch.peerUnlockedName,
    peerUnlockedEmail: patch.peerUnlockedEmail,
    peerOrg: patch.peerOrg,
    commonGround: patch.commonGround || '',
    status: patch.status || 'sentinel',
    peerConfirmUrl: patch.peerConfirmUrl,
    isDemoSend: patch.isDemoSend,
    expiresAt: patch.expiresAt,
    senderSnapshot: patch.senderSnapshot,
    qualityFeedback: patch.qualityFeedback,
    followUpStage: patch.followUpStage,
    createdAt: now,
    updatedAt: now,
  };
  return [created, ...existing].slice(0, 60);
}

export function readDraftProfile(): OnboardingDraftProfile | null {
  const raw = safeReadLocalStorage<Record<string, unknown> | null>(
    DRAFT_PROFILE_STORAGE_KEY,
    isObj,
    null,
  );
  if (!raw) return null;
  const rolePersona: RolePersona | undefined =
    raw.rolePersona === 'founder' ||
    raw.rolePersona === 'investor' ||
    raw.rolePersona === 'candidate' ||
    raw.rolePersona === 'bd'
      ? raw.rolePersona
      : undefined;
  return {
    displayName: typeof raw.displayName === 'string' ? raw.displayName : '',
    email: typeof raw.email === 'string' ? raw.email : '',
    userBio: typeof raw.userBio === 'string' ? raw.userBio : '',
    rolePersona,
    linkedinUrl: typeof raw.linkedinUrl === 'string' ? raw.linkedinUrl : '',
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

export function writeDraftProfile(profile: OnboardingDraftProfile): void {
  safeWriteLocalStorage(DRAFT_PROFILE_STORAGE_KEY, { ...profile, updatedAt: Date.now() });
}

export function readSkipBannerDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SKIP_BANNER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeSkipBannerDismissed(dismissed: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (dismissed) window.localStorage.setItem(SKIP_BANNER_DISMISSED_KEY, '1');
    else window.localStorage.removeItem(SKIP_BANNER_DISMISSED_KEY);
  } catch {
    // ignore
  }
}

/**
 * Privacy sanitizer for external masked Twin preview card.
 * Detects accidental Chinese phone numbers, emails, or WeChat IDs and masks them.
 */
export function sanitizeExternalPreview(raw: string): {
  sanitized: string;
  redactedCount: number;
} {
  let redactedCount = 0;
  let text = raw.trim();
  const patterns: RegExp[] = [
    /(?<!\d)(?:\+?86[\s-]?)?1[3-9]\d{9}(?!\d)/g,
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    /(?:微信|vx|wechat|wx)[\s:：]*[A-Za-z0-9_-]{4,24}/gi,
  ];
  for (const re of patterns) {
    text = text.replace(re, () => {
      redactedCount += 1;
      return '[已脱敏加密]';
    });
  }
  return { sanitized: text, redactedCount };
}

export async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function purgeAllCanvasStorage(): void {
  if (typeof window === 'undefined') return;
  const keys = [
    ONBOARDING_STORAGE_KEY,
    MATCHING_STORAGE_KEY,
    INTROS_STORAGE_KEY,
    DRAFT_PROFILE_STORAGE_KEY,
    SKIP_BANNER_DISMISSED_KEY,
    'lokachat_canvas4_user_v1',
    'lokachat_canvas4_intro_v1',
    'lokachat_canvas4_messages_v1',
    'lokachat_canvas4_memory_v1',
    'lokachat_canvas4_receptions_v1',
    'lokachat_canvas4_onboarded',
    'lokachat_linkedin_url_v1',
    'lokachat_channels_v1',
    'lokachat_twin_name',
    'lokachat_migration_completed_v2',
  ];
  for (const k of keys) {
    try {
      window.localStorage.removeItem(k);
    } catch {
      // ignore
    }
  }
  try {
    const journeyRaw = window.localStorage.getItem('loka.web.journey.v1');
    if (journeyRaw) {
      const parsed = JSON.parse(journeyRaw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        const cleaned = { ...parsed };
        for (const f of [
          'email',
          'phone',
          'countryCode',
          'phoneVerified',
          'phoneVerifiedAt',
          'accountId',
          'sessionToken',
          'displayName',
          'userRole',
          'userBio',
        ]) {
          delete cleaned[f];
        }
        window.localStorage.setItem('loka.web.journey.v1', JSON.stringify(cleaned));
      }
    }
  } catch {
    // ignore
  }
  try {
    window.sessionStorage.clear();
  } catch {
    // ignore
  }
}
