import { maskPhoneDisplay, readSafeJson } from './canvasApi';
import { purgeAllCanvasStorage } from './canvasStorage';

export const USER_PROFILE_STORAGE_KEY = 'lokachat_canvas4_user_v1';
export const JOURNEY_STORAGE_KEY = 'loka.web.journey.v1';

export interface CanvasUserProfile {
  displayName?: string;
  email: string;
  emailVerified?: boolean;
  countryCode?: string;
  phone?: string;
  maskedPhone?: string;
  phoneVerified?: boolean;
  phoneVerifiedAt?: string;
  accountId?: string;
  sessionToken?: string;
  twinName: string;
  userRole: string;
  userBio: string;
  skipped?: boolean;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function hydrateProfile(raw: Record<string, unknown>, fallbackTwin: string): CanvasUserProfile | null {
  const email = typeof raw.email === 'string' ? raw.email.trim() : '';
  const hasVerifiedIdentity =
    raw.emailVerified === true ||
    raw.phoneVerified === true ||
    (typeof raw.sessionToken === 'string' && raw.sessionToken.trim().length > 0);
  if (!email || !hasVerifiedIdentity) return null;

  const cc = typeof raw.countryCode === 'string' && raw.countryCode ? raw.countryCode : '+86';
  const phone = typeof raw.phone === 'string' ? raw.phone.trim() : '';
  const maskedPhone =
    typeof raw.maskedPhone === 'string' && raw.maskedPhone
      ? raw.maskedPhone
      : phone
        ? maskPhoneDisplay(cc, phone)
        : undefined;

  return {
    displayName: typeof raw.displayName === 'string' ? raw.displayName : undefined,
    email,
    emailVerified: raw.emailVerified === true || Boolean(email && hasVerifiedIdentity),
    countryCode: phone ? cc : undefined,
    phone: phone || undefined,
    maskedPhone,
    phoneVerified: raw.phoneVerified === true,
    phoneVerifiedAt: typeof raw.phoneVerifiedAt === 'string' ? raw.phoneVerifiedAt : undefined,
    accountId: typeof raw.accountId === 'string' ? raw.accountId : undefined,
    sessionToken: typeof raw.sessionToken === 'string' ? raw.sessionToken : undefined,
    twinName:
      typeof raw.twinName === 'string' && raw.twinName.trim() ? raw.twinName.trim() : fallbackTwin,
    userRole: typeof raw.userRole === 'string' ? raw.userRole : '',
    userBio: typeof raw.userBio === 'string' ? raw.userBio : '',
  };
}

export function readCanvasUserProfile(): CanvasUserProfile | null {
  if (typeof window === 'undefined') return null;

  const parsed = readSafeJson<Record<string, unknown> | null>(
    USER_PROFILE_STORAGE_KEY,
    isRecord,
    null,
  );
  if (parsed) {
    const profile = hydrateProfile(parsed, '我的分身');
    if (profile) return profile;
  }

  const j = readSafeJson<Record<string, unknown> | null>(JOURNEY_STORAGE_KEY, isRecord, null);
  if (j) {
    const fallbackTwin = window.localStorage.getItem('lokachat_twin_name') || '我的分身';
    const profile = hydrateProfile(j, fallbackTwin);
    if (profile) return profile;
  }

  return null;
}

export function clearCanvasAuthStorage(): void {
  purgeAllCanvasStorage();
}

export function persistCanvasUserProfile(profile: CanvasUserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized: CanvasUserProfile = {
      ...profile,
      emailVerified: profile.emailVerified ?? Boolean(profile.email),
    };
    window.localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify(normalized));
    if (normalized.twinName.trim()) {
      window.localStorage.setItem('lokachat_twin_name', normalized.twinName.trim());
    }
    const existing = readSafeJson<Record<string, unknown>>(JOURNEY_STORAGE_KEY, isRecord, {});
    window.localStorage.setItem(
      JOURNEY_STORAGE_KEY,
      JSON.stringify({
        ...existing,
        displayName: normalized.displayName,
        email: normalized.email,
        emailVerified: normalized.emailVerified,
        countryCode: normalized.countryCode,
        phone: normalized.phone,
        phoneVerified: normalized.phoneVerified,
        phoneVerifiedAt: normalized.phoneVerifiedAt,
        accountId: normalized.accountId || existing.accountId,
        sessionToken: normalized.sessionToken || existing.sessionToken,
        twinName: normalized.twinName,
        userRole: normalized.userRole,
        userBio: normalized.userBio,
      }),
    );
  } catch {
    // ignore storage errors
  }
}
