import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  hasAccountBackendConfigured,
  saveAccountCompanion,
  saveAccountUsername,
  syncPrivyIdentityToPlatform,
} from '../api/accountBridge';
import {
  checkHealth,
  readServerUrl,
  sendSmsAuthCode,
  updateAuthTwin,
  verifySmsAuthCode,
} from '../api/platform';
import { resolveStandalonePortraitUrl } from '../api/standalonePeople';
import { nostrClient } from '../nostr/nostrClient';
import { FEATURED_FOUNDERS } from './ideasData';
import {
  IconArrowRight,
  IconCheck,
  IconLock,
  IconMail,
  IconPhone,
  IconShield,
  LokaBrandMark,
} from './Icons';
import { usePrivyBridge } from './PrivyStudioBridge';

export const JOURNEY_STORAGE_KEY = 'loka.web.journey.v1';
export const INITIAL_IDEA_STORAGE_KEY = 'loka.web.initial_idea.v1';

export interface LokaJourneyProfile {
  accountId: string;
  email?: string;
  phone?: string;
  phoneVerified?: boolean;
  phoneVerifiedAt?: string;
  username?: string;
  name: string; // 1:1 Twin name (compatible with ExperienceIdentity.tsx)
  twinId?: string;
  sessionToken?: string;
  nostrNpub?: string;
  walletAddress?: string;
  privyUserId?: string;
  identityMode?: 'platform' | 'privy' | 'standalone';
  onboardedAt?: number;
}

const TWIN_SUGGESTIONS = ['Nora', 'Atlas', 'Sora', 'Lyra'] as const;

const COUNTRY_CODES = [
  { code: '+1', label: '+1 US/CA', placeholder: '415 555 0199' },
  { code: '+86', label: '+86 China', placeholder: '138 0013 8000' },
  { code: '+82', label: '+82 Korea', placeholder: '10 1234 5678' },
  { code: '+852', label: '+852 Hong Kong', placeholder: '9123 4567' },
  { code: '+65', label: '+65 Singapore', placeholder: '8123 4567' },
  { code: '+44', label: '+44 UK', placeholder: '7700 900123' },
  { code: '+81', label: '+81 Japan', placeholder: '90 1234 5678' },
  { code: '+49', label: '+49 Germany', placeholder: '151 23456789' },
  { code: '+33', label: '+33 France', placeholder: '6 12 34 56 78' },
  { code: '+61', label: '+61 Australia', placeholder: '412 345 678' },
  { code: '+91', label: '+91 India', placeholder: '98765 43210' },
] as const;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeDigits(raw: string): string {
  return raw.replace(/\D+/g, '');
}

function formatFullE164(countryCode: string, phoneInput: string): string {
  const digits = normalizeDigits(phoneInput);
  const ccDigits = normalizeDigits(countryCode) || '1';
  if (phoneInput.trim().startsWith('+')) {
    return `+${digits}`;
  }
  return `+${ccDigits}${digits}`;
}

function maskPhoneForDisplay(countryCode: string, phoneInput: string): string {
  const digits = normalizeDigits(phoneInput);
  if (digits.length < 6) return `${countryCode} ${digits}`;
  const head = digits.slice(0, 3);
  const tail = digits.slice(-4);
  return `${countryCode} ${head}****${tail}`;
}

function generateEphemeral6DigitOtp(): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function readJourneyProfile(): LokaJourneyProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('register') === '1') {
      return null;
    }
    const raw = window.localStorage.getItem(JOURNEY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LokaJourneyProfile>;
    // Enforce Email + SMS Verification before entering workspace
    const hasVerifiedEmailAndSms = Boolean(
      parsed &&
        typeof parsed === 'object' &&
        parsed.accountId &&
        parsed.name &&
        parsed.name.trim() &&
        typeof parsed.email === 'string' &&
        EMAIL_REGEX.test(parsed.email.trim()) &&
        typeof parsed.phone === 'string' &&
        parsed.phone.trim().length >= 6 &&
        parsed.phoneVerified === true,
    );
    if (hasVerifiedEmailAndSms) {
      return {
        accountId: String(parsed.accountId),
        email: parsed.email!.trim(),
        phone: parsed.phone!.trim(),
        phoneVerified: true,
        phoneVerifiedAt: typeof parsed.phoneVerifiedAt === 'string' ? parsed.phoneVerifiedAt : undefined,
        username: typeof parsed.username === 'string' ? parsed.username : undefined,
        name: parsed.name!.trim(),
        twinId: typeof parsed.twinId === 'string' ? parsed.twinId : undefined,
        sessionToken: typeof parsed.sessionToken === 'string' ? parsed.sessionToken : undefined,
        nostrNpub: typeof parsed.nostrNpub === 'string' ? parsed.nostrNpub : undefined,
        walletAddress: typeof parsed.walletAddress === 'string' ? parsed.walletAddress : undefined,
        privyUserId: typeof parsed.privyUserId === 'string' ? parsed.privyUserId : undefined,
        identityMode:
          parsed.identityMode === 'privy'
            ? 'privy'
            : parsed.identityMode === 'standalone'
              ? 'standalone'
              : 'platform',
        onboardedAt: typeof parsed.onboardedAt === 'number' ? parsed.onboardedAt : Date.now(),
      };
    }
  } catch {
    // ignore malformed storage
  }
  return null;
}

export function writeJourneyProfile(profile: LokaJourneyProfile) {
  if (typeof window === 'undefined') return;
  try {
    const existingRaw = window.localStorage.getItem(JOURNEY_STORAGE_KEY);
    const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
    const merged = {
      ...existing,
      ...profile,
    };
    window.localStorage.setItem(JOURNEY_STORAGE_KEY, JSON.stringify(merged));
    window.localStorage.setItem('lokachat_twin_name', profile.name);
  } catch {
    // ignore storage quota errors
  }
}

export function clearJourneyProfile() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(JOURNEY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

interface OnboardingGateProps {
  onComplete: (profile: LokaJourneyProfile) => void;
}

export const OnboardingGate: React.FC<OnboardingGateProps> = ({ onComplete }) => {
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1: Mandatory Email + Mobile Phone SMS Verification
  const [email, setEmail] = useState<string>(() => {
    try {
      const raw = window.localStorage.getItem(JOURNEY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LokaJourneyProfile>;
        if (parsed.email) return parsed.email;
      }
    } catch {
      // ignore
    }
    return '';
  });
  const [countryCode, setCountryCode] = useState<string>('+1');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [smsDeliveryMode, setSmsDeliveryMode] = useState<
    '' | 'sent' | 'dev_fallback' | 'static_preview'
  >('');
  const [smsProviderName, setSmsProviderName] = useState<string>('');
  const [maskedPhoneLabel, setMaskedPhoneLabel] = useState<string>('');
  const [serverDevCode, setServerDevCode] = useState<string | null>(null);
  // Ephemeral client preview OTP (ONLY used when static hosted with zero backend reachable)
  const [previewOtp, setPreviewOtp] = useState<{ code: string; expiresAt: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const verifyingRef = useRef(false);
  const autoVerifyTimerRef = useRef<number | null>(null);

  const isStaticHostedStandalone =
    typeof window !== 'undefined' &&
    !readServerUrl() &&
    /(github\.io|pages\.dev|netlify\.app|vercel\.app)$/i.test(window.location.hostname);

  const [backendOnline, setBackendOnline] = useState<boolean | null>(() =>
    isStaticHostedStandalone ? false : null,
  );

  const privy = usePrivyBridge();

  // Verified session data carried into Step 2
  const [verifiedAccount, setVerifiedAccount] = useState<{
    accountId: string;
    email: string;
    phone: string;
    phoneVerified: boolean;
    phoneVerifiedAt?: string;
    username?: string;
    sessionToken?: string;
    nostrNpub?: string;
    walletAddress?: string;
    privyUserId?: string;
    identityMode: 'platform' | 'standalone' | 'privy';
  } | null>(null);

  // Step 2 state: Personal Twin name
  const [twinDraft, setTwinDraft] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('lokachat_twin_name');
      return saved && saved.trim() ? saved.trim() : 'Nora';
    } catch {
      return 'Nora';
    }
  });

  useEffect(() => {
    return () => {
      if (autoVerifyTimerRef.current !== null) {
        window.clearTimeout(autoVerifyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isStaticHostedStandalone) {
      setBackendOnline(false);
      return;
    }
    let alive = true;
    void checkHealth().then((h) => {
      if (alive) setBackendOnline(h.ok);
    });
    return () => {
      alive = false;
    };
  }, [isStaticHostedStandalone]);

  // 60-second resend cooldown timer — single interval while cooling down
  const isCoolingDown = resendCooldown > 0;
  useEffect(() => {
    if (!isCoolingDown) return;
    const timer = window.setInterval(() => {
      setResendCooldown((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isCoolingDown]);

  // React if Privy (:8780) completes authentication
  useEffect(() => {
    const hydrated = privy.privyHydratedProfile;
    if (!hydrated) return;
    if (hydrated.email) {
      setEmail(hydrated.email);
    }
  }, [privy.privyHydratedProfile]);

  const activeCountry =
    COUNTRY_CODES.find((c) => c.code === countryCode) || COUNTRY_CODES[0];

  const backdropFounders = FEATURED_FOUNDERS.slice(0, 6);

  const clearPendingAutoVerify = useCallback(() => {
    if (autoVerifyTimerRef.current !== null) {
      window.clearTimeout(autoVerifyTimerRef.current);
      autoVerifyTimerRef.current = null;
    }
  }, []);

  const handleSendSmsCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    clearPendingAutoVerify();
    const cleanEmail = email.trim().toLowerCase();
    const digits = normalizeDigits(phoneInput);

    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid work or personal email address.');
      return;
    }
    if (digits.length < 7 || digits.length > 15) {
      setError('Please enter a valid mobile number (7–15 digits).');
      return;
    }

    const fullE164 = formatFullE164(countryCode, phoneInput);
    const masked = maskPhoneForDisplay(countryCode, phoneInput);

    setBusy(true);
    setError('');
    setServerDevCode(null);
    setPreviewOtp(null);

    try {
      // 1. Try real loka-platform backend (/api/v1/auth/send-sms-code) first whenever reachable
      if (backendOnline !== false) {
        const res = await sendSmsAuthCode(cleanEmail, fullE164, countryCode);
        if (res.ok) {
          setCodeSent(true);
          setResendCooldown(60);
          setMaskedPhoneLabel(res.maskedPhone || masked);
          setSmsProviderName(res.provider || 'SMS Carrier');
          setSmsDeliveryMode(res.deliveryStatus === 'sent' ? 'sent' : 'dev_fallback');
          setServerDevCode(res.devCode || null);
          return;
        }
        if (res.fromBackend) {
          setError(res.error || 'Could not send verification code. Please check your number and retry.');
          return;
        }
        // Backend unreachable -> fall through to demo access mode
        setBackendOnline(false);
      }

      // 2. Demo access mode (zero backend server reachable — e.g. static hosting)
      const ephemeral = generateEphemeral6DigitOtp();
      setPreviewOtp({ code: ephemeral, expiresAt: Date.now() + 10 * 60 * 1000 });
      setCodeSent(true);
      setResendCooldown(60);
      setMaskedPhoneLabel(masked);
      setSmsDeliveryMode('static_preview');
      setSmsProviderName('');
    } finally {
      setBusy(false);
    }
  };

  const verifyOtpCode = useCallback(
    async (rawCode: string) => {
      if (verifyingRef.current) return;
      clearPendingAutoVerify();
      const cleanEmail = email.trim().toLowerCase();
      const fullE164 = formatFullE164(countryCode, phoneInput);
      const cleanCode = rawCode.trim().replace(/\s+/g, '');

      if (!/^\d{6}$/.test(cleanCode)) {
        setError('Please enter all 6 digits of your verification code.');
        return;
      }

      verifyingRef.current = true;
      setBusy(true);
      setError('');
      try {
        await nostrClient.ensureReady();
        const id = nostrClient.getIdentity();

        if (smsDeliveryMode === 'static_preview' || backendOnline === false) {
          if (!previewOtp) {
            setError('Your code has expired — please request a new one.');
            return;
          }
          if (Date.now() > previewOtp.expiresAt) {
            setError('This one-time code expired — please tap Resend code.');
            return;
          }
          if (cleanCode !== previewOtp.code) {
            setError('That code does not match. Please double-check and try again.');
            return;
          }

          const nowIso = new Date().toISOString();
          const acct = {
            accountId: `local_${id.pubkeyHex.slice(0, 12)}`,
            email: cleanEmail,
            phone: fullE164,
            phoneVerified: true,
            phoneVerifiedAt: nowIso,
            username: cleanEmail.split('@')[0],
            nostrNpub: id.npub,
            identityMode: 'standalone' as const,
          };
          setVerifiedAccount(acct);
          setStep(2);
          return;
        }

        const res = await verifySmsAuthCode(
          cleanEmail,
          fullE164,
          cleanCode,
          countryCode,
          id.pubkeyHex,
        );
        if (!res.ok) {
          setError(res.error || 'Verification failed. Please check the code and try again.');
          return;
        }

        const acct = {
          accountId: res.accountId || `acct_${id.pubkeyHex.slice(0, 12)}`,
          email: res.email || cleanEmail,
          phone: res.phone || fullE164,
          phoneVerified: true,
          phoneVerifiedAt: res.phoneVerifiedAt || new Date().toISOString(),
          username: res.username || cleanEmail.split('@')[0],
          sessionToken: res.sessionToken,
          nostrNpub: id.npub,
          identityMode: 'platform' as const,
        };
        setVerifiedAccount(acct);
        if (res.twinName) {
          setTwinDraft(res.twinName);
        }
        setStep(2);
      } catch {
        setError('Unable to verify right now. Please try again.');
      } finally {
        verifyingRef.current = false;
        setBusy(false);
      }
    },
    [backendOnline, clearPendingAutoVerify, countryCode, email, phoneInput, previewOtp, smsDeliveryMode],
  );

  const handleVerifySms = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyOtpCode(code);
  };

  const handleTapFillDemoCode = (demoCode: string) => {
    clearPendingAutoVerify();
    setCode(demoCode);
    setError('');
    autoVerifyTimerRef.current = window.setTimeout(() => {
      autoVerifyTimerRef.current = null;
      void verifyOtpCode(demoCode);
    }, 250);
  };

  const handleCreateTwin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = twinDraft.trim();
    if (!cleanName) {
      setError('Give your personal Twin a name to continue.');
      return;
    }
    if (!verifiedAccount?.accountId || !verifiedAccount.phoneVerified) {
      setError('Please complete email and phone verification first.');
      setStep(1);
      return;
    }

    setBusy(true);
    setError('');
    try {
      await nostrClient.ensureReady();
      const id = nostrClient.getIdentity();

      // Clear ?register=1 from URL if present so refresh keeps the newly verified session
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.has('register')) {
          params.delete('register');
          const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
          window.history.replaceState({}, '', nextUrl);
        }
      }

      if (verifiedAccount.identityMode === 'privy') {
        const privyToken = await privy.getPrivyToken();
        const resolvedUsername = verifiedAccount.username || verifiedAccount.email.split('@')[0];
        let resolvedTwinId = `twin_${verifiedAccount.accountId}`;
        if (privyToken && hasAccountBackendConfigured()) {
          try {
            await saveAccountUsername(privyToken, resolvedUsername);
          } catch {
            // ignore
          }
          try {
            const comp = await saveAccountCompanion(privyToken, cleanName);
            if (comp.companion?.ai_id) resolvedTwinId = comp.companion.ai_id;
          } catch {
            // ignore
          }
        }
        await syncPrivyIdentityToPlatform({
          privy_user_id: verifiedAccount.privyUserId || verifiedAccount.accountId,
          email: verifiedAccount.email,
          wallet_address: verifiedAccount.walletAddress || privy.privyWalletAddress || undefined,
          username: resolvedUsername,
          twin_name: cleanName,
          nostr_npub: id.npub,
          access_token: privyToken || undefined,
        });
        const finalProfile: LokaJourneyProfile = {
          accountId: verifiedAccount.accountId,
          email: verifiedAccount.email,
          phone: verifiedAccount.phone,
          phoneVerified: true,
          phoneVerifiedAt: verifiedAccount.phoneVerifiedAt,
          username: resolvedUsername,
          name: cleanName,
          twinId: resolvedTwinId,
          sessionToken: verifiedAccount.sessionToken,
          nostrNpub: id.npub,
          walletAddress: verifiedAccount.walletAddress,
          privyUserId: verifiedAccount.privyUserId,
          identityMode: 'privy',
          onboardedAt: Date.now(),
        };
        writeJourneyProfile(finalProfile);
        onComplete(finalProfile);
        return;
      }

      if (verifiedAccount.identityMode === 'platform' && backendOnline !== false) {
        const res = await updateAuthTwin(cleanName, {
          sessionToken: verifiedAccount.sessionToken,
          accountId: verifiedAccount.accountId,
          email: verifiedAccount.email,
          nostrPubkey: id.pubkeyHex,
        });
        if (res.ok) {
          const finalProfile: LokaJourneyProfile = {
            accountId: res.accountId || verifiedAccount.accountId,
            email: verifiedAccount.email,
            phone: verifiedAccount.phone,
            phoneVerified: true,
            phoneVerifiedAt: verifiedAccount.phoneVerifiedAt,
            username: verifiedAccount.username,
            name: res.twinName || cleanName,
            twinId: res.twinId,
            sessionToken: verifiedAccount.sessionToken,
            nostrNpub: id.npub,
            identityMode: 'platform',
            onboardedAt: Date.now(),
          };
          writeJourneyProfile(finalProfile);
          onComplete(finalProfile);
          return;
        }
      }

      const finalProfile: LokaJourneyProfile = {
        accountId: verifiedAccount.accountId,
        email: verifiedAccount.email,
        phone: verifiedAccount.phone,
        phoneVerified: true,
        phoneVerifiedAt: verifiedAccount.phoneVerifiedAt,
        username: verifiedAccount.username,
        name: cleanName,
        twinId: `twin_${verifiedAccount.accountId}`,
        sessionToken: verifiedAccount.sessionToken,
        nostrNpub: verifiedAccount.nostrNpub || id.npub,
        identityMode: verifiedAccount.identityMode,
        onboardedAt: Date.now(),
      };
      writeJourneyProfile(finalProfile);
      onComplete(finalProfile);
    } catch {
      setError('Could not finish setup. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const demoCodeToFill =
    smsDeliveryMode === 'dev_fallback'
      ? serverDevCode
      : smsDeliveryMode === 'static_preview'
        ? previewOtp?.code || null
        : null;

  return (
    <div className="tv-root tv-onboard-stage" data-tone="porcelain">
      {/* Warm Ivory Atmospheric Paper Glow & Soft Blurred Avatars (zero duplicate logos or readable text) */}
      <div className="tv-onboard-ambient" aria-hidden="true">
        <div className="tv-ambient-aura is-top" />
        <div className="tv-ambient-aura is-bottom" />
        <div className="tv-ambient-center">
          <div className="tv-ambient-avatars">
            {backdropFounders.map((founder) => (
              <div key={founder.key} className="tv-ambient-avatar">
                <img
                  src={resolveStandalonePortraitUrl(founder.avatarUrl, false)}
                  alt=""
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
                <span>{founder.initials}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Frosted Editorial Registration Card */}
      <div className="tv-onboard-card" role="dialog" aria-modal="true" aria-label="LokaChat Registration">
        <div className="tv-onboard-top">
          <div className="tv-onboard-brand">
            <LokaBrandMark size={22} />
            <span className="tv-brand-name">LokaChat</span>
          </div>

          <span className="tv-onboard-counter" aria-label={`Step ${step} of 2`}>
            {step === 1 ? '01 / 02' : '02 / 02'}
          </span>
        </div>

        {/* ==================== STEP 01: EMAIL + MOBILE VERIFICATION ==================== */}
        {step === 1 && (
          <div className="tv-onboard-body">
            <div className="tv-onboard-head">
              <h1>Welcome to LokaChat</h1>
              <p>
                Confirm your email and phone so every warm intro is verified and spam-free.
              </p>
            </div>

            {!codeSent ? (
              <form className="tv-stack" noValidate onSubmit={(e) => void handleSendSmsCode(e)}>
                <label className="tv-field">
                  <span>Email</span>
                  <input
                    type="email"
                    className="tv-input"
                    required
                    autoFocus
                    autoComplete="email"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                    }}
                  />
                </label>

                <div className="tv-field">
                  <span>Mobile number</span>
                  <div className="tv-phone-row">
                    <select
                      className="tv-input tv-country-select"
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      className="tv-input tv-phone-input"
                      required
                      autoComplete="tel-national"
                      inputMode="tel"
                      placeholder={activeCountry.placeholder}
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value);
                        if (error) setError('');
                      }}
                    />
                  </div>
                </div>

                {error && (
                  <div className="tv-onboard-error" role="alert">
                    {error}
                  </div>
                )}

                <button type="submit" className="tv-btn-primary tv-btn-lg tv-btn-full" disabled={busy}>
                  <span>{busy ? 'Sending code…' : 'Continue'}</span>
                  <IconArrowRight size={14} />
                </button>

                {privy.privyConfigured && hasAccountBackendConfigured() && (
                  <>
                    <div className="tv-onboard-divider">
                      <span>or continue with Privy</span>
                    </div>
                    <button
                      type="button"
                      className="tv-btn-ghost tv-btn-full"
                      disabled={!privy.privyReady || privy.privySyncing || busy}
                      onClick={() => privy.loginWithPrivy()}
                    >
                      <IconShield size={13} />
                      <span>Continue with Privy</span>
                    </button>
                  </>
                )}
              </form>
            ) : (
              <form className="tv-stack" noValidate onSubmit={(e) => void handleVerifySms(e)}>
                <div className="tv-onboard-email-pill">
                  <div className="tv-onboard-id-inline">
                    <span>
                      <IconMail size={12} /> {email.trim().toLowerCase()}
                    </span>
                    <span className="tv-sep">·</span>
                    <span>
                      <IconPhone size={12} /> {maskedPhoneLabel}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="tv-link-subtle"
                    onClick={() => {
                      clearPendingAutoVerify();
                      setCodeSent(false);
                      setCode('');
                      setError('');
                      setServerDevCode(null);
                      setPreviewOtp(null);
                      setSmsDeliveryMode('');
                    }}
                  >
                    Edit
                  </button>
                </div>

                {smsDeliveryMode === 'sent' && (
                  <div className="tv-onboard-sms-banner is-sent">
                    <span className="tv-dot-live" />
                    <span>
                      Code sent to <strong>{maskedPhoneLabel}</strong>
                      {smsProviderName ? ` via ${smsProviderName}` : ''}.
                    </span>
                  </div>
                )}

                {(smsDeliveryMode === 'dev_fallback' || smsDeliveryMode === 'static_preview') && (
                  <div className="tv-onboard-sms-banner">
                    <span>Demo access · Tap to fill your one-time code</span>
                    {demoCodeToFill && (
                      <button
                        type="button"
                        className="tv-dev-code-chip"
                        disabled={busy}
                        onClick={() => handleTapFillDemoCode(demoCodeToFill)}
                      >
                        Fill <code>{demoCodeToFill}</code>
                      </button>
                    )}
                  </div>
                )}

                <div className="tv-field">
                  <div className="tv-row-between">
                    <span>6-digit verification code</span>
                    <button
                      type="button"
                      className="tv-link-subtle"
                      disabled={resendCooldown > 0 || busy}
                      onClick={() => void handleSendSmsCode()}
                    >
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
                    </button>
                  </div>
                  <input
                    type="text"
                    className="tv-input tv-code-input"
                    required
                    autoFocus
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    value={code}
                    onChange={(e) => {
                      const nextDigits = e.target.value.replace(/\D+/g, '').slice(0, 6);
                      setCode(nextDigits);
                      if (error) setError('');
                      if (nextDigits.length === 6) {
                        void verifyOtpCode(nextDigits);
                      }
                    }}
                  />
                </div>

                {error && (
                  <div className="tv-onboard-error" role="alert">
                    {error}
                  </div>
                )}

                <button type="submit" className="tv-btn-primary tv-btn-lg tv-btn-full" disabled={busy}>
                  <span>{busy ? 'Verifying…' : 'Verify & Continue'}</span>
                  <IconArrowRight size={14} />
                </button>
              </form>
            )}

            <div className="tv-onboard-foot">
              <span className="tv-onboard-trust">
                <IconLock size={12} />
                <span>Private &amp; encrypted · Double opt-in intros</span>
              </span>
            </div>
          </div>
        )}

        {/* ==================== STEP 02: NAME YOUR PERSONAL TWIN ==================== */}
        {step === 2 && (
          <div className="tv-onboard-body">
            <div className="tv-onboard-head">
              <h1>Name your personal Twin</h1>
              <p>
                Your Twin introduces you thoughtfully and screens every match privately before you meet.
              </p>
            </div>

            <div className="tv-onboard-email-pill">
              <div className="tv-verified-identity-pills">
                <span className="tv-verified-pill">
                  <IconCheck size={11} />
                  <span>{verifiedAccount?.email || email}</span>
                </span>
                <span className="tv-verified-pill">
                  <IconCheck size={11} />
                  <span>{maskedPhoneLabel || verifiedAccount?.phone}</span>
                </span>
              </div>
              <button
                type="button"
                className="tv-link-subtle"
                onClick={() => {
                  clearPendingAutoVerify();
                  setStep(1);
                  setCodeSent(false);
                  setCode('');
                  setError('');
                }}
              >
                Edit
              </button>
            </div>

            <form className="tv-stack" noValidate onSubmit={(e) => void handleCreateTwin(e)}>
              <div className="tv-field">
                <span>Twin name</span>
                <input
                  type="text"
                  className="tv-input"
                  required
                  autoFocus
                  maxLength={24}
                  placeholder="Nora"
                  value={twinDraft}
                  onChange={(e) => {
                    setTwinDraft(e.target.value);
                    if (error) setError('');
                  }}
                />
                <div className="tv-onboard-chips" role="group" aria-label="Suggested twin names">
                  {TWIN_SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      className={`tv-onboard-chip ${twinDraft.trim() === suggestion ? 'is-chosen' : ''}`}
                      onClick={() => {
                        setTwinDraft(suggestion);
                        setError('');
                      }}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <div className="tv-onboard-error" role="alert">
                  {error}
                </div>
              )}

              <button type="submit" className="tv-btn-primary tv-btn-lg tv-btn-full" disabled={busy}>
                <span>{busy ? 'Entering LokaChat…' : 'Enter LokaChat'}</span>
                <IconArrowRight size={14} />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
