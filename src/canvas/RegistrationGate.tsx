import { maskPhoneDisplay, readSafeJson } from './canvasApi';

export const USER_PROFILE_STORAGE_KEY = 'lokachat_canvas4_user_v1';
export const JOURNEY_STORAGE_KEY = 'loka.web.journey.v1';

export interface CanvasUserProfile {
  displayName?: string;
  email: string;
  countryCode: string;
  phone: string;
  maskedPhone: string;
  phoneVerified: boolean;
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

export function readCanvasUserProfile(): CanvasUserProfile | null {
  if (typeof window === 'undefined') return null;

  const parsed = readSafeJson<Record<string, unknown> | null>(
    USER_PROFILE_STORAGE_KEY,
    isRecord,
    null,
  );
  if (parsed && parsed.phoneVerified === true && typeof parsed.phone === 'string' && parsed.phone.trim()) {
    const cc = typeof parsed.countryCode === 'string' && parsed.countryCode ? parsed.countryCode : '+86';
    const phone = parsed.phone.trim();
    return {
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : undefined,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      countryCode: cc,
      phone,
      maskedPhone:
        typeof parsed.maskedPhone === 'string' && parsed.maskedPhone
          ? parsed.maskedPhone
          : maskPhoneDisplay(cc, phone),
      phoneVerified: true,
      phoneVerifiedAt: typeof parsed.phoneVerifiedAt === 'string' ? parsed.phoneVerifiedAt : undefined,
      accountId: typeof parsed.accountId === 'string' ? parsed.accountId : undefined,
      sessionToken: typeof parsed.sessionToken === 'string' ? parsed.sessionToken : undefined,
      twinName: typeof parsed.twinName === 'string' && parsed.twinName.trim() ? parsed.twinName.trim() : '我的分身',
      userRole: typeof parsed.userRole === 'string' ? parsed.userRole : '',
      userBio: typeof parsed.userBio === 'string' ? parsed.userBio : '',
    };
  }

  const j = readSafeJson<Record<string, unknown> | null>(JOURNEY_STORAGE_KEY, isRecord, null);
  if (j && j.phoneVerified === true && typeof j.phone === 'string' && j.phone.trim()) {
    const cc = typeof j.countryCode === 'string' && j.countryCode ? j.countryCode : '+86';
    const phone = j.phone.trim();
    return {
      displayName: typeof j.displayName === 'string' ? j.displayName : undefined,
      email: typeof j.email === 'string' ? j.email : '',
      countryCode: cc,
      phone,
      maskedPhone: maskPhoneDisplay(cc, phone),
      phoneVerified: true,
      phoneVerifiedAt: typeof j.phoneVerifiedAt === 'string' ? j.phoneVerifiedAt : undefined,
      accountId: typeof j.accountId === 'string' ? j.accountId : undefined,
      sessionToken: typeof j.sessionToken === 'string' ? j.sessionToken : undefined,
      twinName:
        typeof j.twinName === 'string' && j.twinName.trim()
          ? j.twinName.trim()
          : window.localStorage.getItem('lokachat_twin_name') || '我的分身',
      userRole: typeof j.userRole === 'string' ? j.userRole : '',
      userBio: typeof j.userBio === 'string' ? j.userBio : '',
    };
  }

  return null;
}

export function clearCanvasAuthStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(USER_PROFILE_STORAGE_KEY);
    window.localStorage.removeItem('lokachat_canvas4_intro_v1');
    window.localStorage.removeItem('lokachat_canvas4_messages_v1');
    window.localStorage.removeItem('lokachat_canvas4_memory_v1');
    window.localStorage.removeItem('lokachat_linkedin_url_v1');
    window.localStorage.removeItem('lokachat_channels_v1');
    const existing = readSafeJson<Record<string, unknown> | null>(JOURNEY_STORAGE_KEY, isRecord, null);
    if (existing) {
      const cleaned = { ...existing };
      delete cleaned.email;
      delete cleaned.phone;
      delete cleaned.countryCode;
      delete cleaned.phoneVerified;
      delete cleaned.phoneVerifiedAt;
      delete cleaned.accountId;
      delete cleaned.sessionToken;
      delete cleaned.displayName;
      delete cleaned.userRole;
      delete cleaned.userBio;
      window.localStorage.setItem(JOURNEY_STORAGE_KEY, JSON.stringify(cleaned));
    }
  } catch {
    // ignore
  }
}

export function persistCanvasUserProfile(profile: CanvasUserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    if (profile.twinName.trim()) {
      window.localStorage.setItem('lokachat_twin_name', profile.twinName.trim());
    }
    const existing = readSafeJson<Record<string, unknown>>(JOURNEY_STORAGE_KEY, isRecord, {});
    window.localStorage.setItem(
      JOURNEY_STORAGE_KEY,
      JSON.stringify({
        ...existing,
        displayName: profile.displayName,
        email: profile.email,
        countryCode: profile.countryCode,
        phone: profile.phone,
        phoneVerified: profile.phoneVerified,
        phoneVerifiedAt: profile.phoneVerifiedAt,
        accountId: profile.accountId || existing.accountId,
        sessionToken: profile.sessionToken || existing.sessionToken,
        twinName: profile.twinName,
        userRole: profile.userRole,
        userBio: profile.userBio,
      }),
    );
  } catch {
    // ignore storage errors
  }
}
