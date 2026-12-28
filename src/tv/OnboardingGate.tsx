import React, { useEffect, useState } from 'react';
import {
  hasAccountBackendConfigured,
  saveAccountCompanion,
  saveAccountUsername,
  syncPrivyIdentityToPlatform,
} from '../api/accountBridge';
import { DIRECT_PROVIDER_PRESETS } from '../api/directLlm';
import {
  checkHealth,
  readByokConfig,
  readServerUrl,
  sendSmsAuthCode,
  updateAuthTwin,
  verifySmsAuthCode,
  writeByokConfig,
  writeServerUrl,
} from '../api/platform';
import { nostrClient } from '../nostr/nostrClient';
import {
  IconArrowRight,
  IconCheck,
  IconLock,
  IconMail,
  IconPhone,
  IconRefresh,
  IconShield,
  IconSpark,
  LokaBrandMark,
} from './Icons';
import { ParticleOrb } from './ParticleOrb';
import { usePrivyBridge } from './PrivyStudioBridge';

export const JOURNEY_STORAGE_KEY = 'loka.web.journey.v1';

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
  const [countryCode, setCountryCode] = useState<string>('+86');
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

  const isStaticHostedStandalone =
    typeof window !== 'undefined' &&
    !readServerUrl() &&
    /(github\.io|pages\.dev|netlify\.app|vercel\.app)$/i.test(window.location.hostname);

  const [backendOnline, setBackendOnline] = useState<boolean | null>(() =>
    isStaticHostedStandalone ? false : null,
  );
  const [serverConnectOpen, setServerConnectOpen] = useState(false);
  const [serverUrlDraft, setServerUrlDraft] = useState<string>(() => readServerUrl());
  const [serverConnectMsg, setServerConnectMsg] = useState('');

  // Optional fast API key setup inside Step 2
  const [quickApiOpen, setQuickApiOpen] = useState(false);
  const [quickPresetId, setQuickPresetId] = useState<string>('openai');
  const [quickApiKey, setQuickApiKey] = useState<string>(() => readByokConfig().apiKey);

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

  // Step 2 state
  const [twinDraft, setTwinDraft] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('lokachat_twin_name');
      return saved && saved.trim() ? saved.trim() : '';
    } catch {
      return '';
    }
  });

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

  // 60-second resend cooldown timer
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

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

  const handleSendSmsCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const digits = normalizeDigits(phoneInput);

    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Please enter a valid work or personal email address.');
      return;
    }
    if (digits.length < 7 || digits.length > 15) {
      setError('Please enter a valid mobile phone number (7–15 digits).');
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
          setError(res.error || 'Could not send SMS verification code. Please check your number and retry.');
          return;
        }
        // Backend unreachable -> fall through to honest Static Preview Mode
        setBackendOnline(false);
      }

      // 2. Honest Static Preview Mode (zero backend server reachable — e.g. GitHub Pages)
      // Generates a real ephemeral 6-digit preview OTP in component state (10-min expiry) and states honestly that no carrier SMS was sent.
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

  const handleVerifySms = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const fullE164 = formatFullE164(countryCode, phoneInput);
    const cleanCode = code.trim().replace(/\s+/g, '');

    if (!/^\d{6}$/.test(cleanCode)) {
      setError('Enter the 6-digit SMS verification code.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      await nostrClient.ensureReady();
      const id = nostrClient.getIdentity();

      if (smsDeliveryMode === 'static_preview' || backendOnline === false) {
        if (!previewOtp) {
          setError('Verification code expired — please request a new code.');
          return;
        }
        if (Date.now() > previewOtp.expiresAt) {
          setError('Preview code expired (10-minute limit) — please resend.');
          return;
        }
        if (cleanCode !== previewOtp.code) {
          setError('Incorrect 6-digit verification code. Please check and try again.');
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
        setError(res.error || 'SMS code verification failed. Please retry.');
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
      if (res.twinName && !twinDraft) {
        setTwinDraft(res.twinName);
      }
      setStep(2);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTwin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = twinDraft.trim();
    if (!cleanName) {
      setError('Give your 1:1 AI Twin a name to continue.');
      return;
    }
    if (!verifiedAccount?.accountId || !verifiedAccount.phoneVerified) {
      setError('Please complete Email + SMS verification first.');
      setStep(1);
      return;
    }

    setBusy(true);
    setError('');
    try {
      // Save optional Model API key right away if user entered one in Step 2
      const chosenPreset =
        DIRECT_PROVIDER_PRESETS.find((p) => p.id === quickPresetId) || DIRECT_PROVIDER_PRESETS[0];
      if (quickApiOpen && (quickApiKey.trim() || chosenPreset.provider === 'ollama')) {
        writeByokConfig({
          provider: chosenPreset.provider,
          apiKey: quickApiKey.trim(),
          baseUrl: chosenPreset.baseUrl,
          model: chosenPreset.model,
        });
      }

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
    } finally {
      setBusy(false);
    }
  };

  const previewName = twinDraft.trim() || 'Your Twin';
  const previewMonogram = previewName.slice(0, 2).toUpperCase();

  return (
    <div className="tv-root tv-onboard-backdrop" data-tone="porcelain">
      <div className="tv-onboard-card" role="dialog" aria-modal="true" aria-label="LokaChat Registration">
        {/* Nano Stepper Header */}
        <div className="tv-onboard-top">
          <div className="tv-onboard-brand">
            <LokaBrandMark size={24} />
            <span className="tv-brand-name">LokaChat</span>
          </div>

          <div className="tv-onboard-stepper" aria-label={`Step ${step} of 2`}>
            <span className="tv-onboard-step-num">
              {step === 1 ? '01 Verify Email & Phone SMS' : '02 Name Your 1:1 Twin'}
            </span>
            <div className="tv-nano-track" aria-hidden="true">
              <div className="tv-nano-fill" style={{ width: step === 1 ? '50%' : '100%' }} />
            </div>
          </div>
        </div>

        {/* ==================== STEP 01: MANDATORY EMAIL + MOBILE PHONE SMS VERIFICATION ==================== */}
        {step === 1 && (
          <div className="tv-onboard-body">
            <div className="tv-onboard-head">
              <div className="tv-eyebrow">Step 01 · Email &amp; Mobile SMS Registration</div>
              <h1>Create your verified account.</h1>
              <p>
                Verify your email and mobile number via 6-digit SMS code so your 1:1 AI Twin can scout, pre-qualify, and unlock trusted double opt-in introductions.
              </p>
            </div>

            {!codeSent ? (
              <form className="tv-stack" onSubmit={(e) => void handleSendSmsCode(e)}>
                <label className="tv-field">
                  <span>Email Address</span>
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
                  <span>Mobile Phone Number (SMS Verification)</span>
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
                  <IconPhone size={14} />
                  <span>{busy ? 'Sending SMS Code…' : 'Send SMS Verification Code'}</span>
                  <IconArrowRight size={14} />
                </button>

                {/* Subtle optional Backend Server connector when running in static preview */}
                {backendOnline === false && (
                  <div className="tv-onboard-quick-api">
                    <button
                      type="button"
                      className="tv-link-btn"
                      onClick={() => {
                        setServerConnectOpen((o) => !o);
                        setServerConnectMsg('');
                      }}
                    >
                      {serverConnectOpen
                        ? 'Hide Backend Server Connection'
                        : 'Connect Backend Server (for real Twilio / Vonage SMS)'}
                    </button>
                    {serverConnectOpen && (
                      <div className="tv-stack" style={{ marginTop: 8 }}>
                        <div className="tv-inline-form">
                          <input
                            type="url"
                            className="tv-input"
                            placeholder="https://api.yourdomain.com or http://127.0.0.1:8000"
                            value={serverUrlDraft}
                            onChange={(e) => setServerUrlDraft(e.target.value)}
                          />
                          <button
                            type="button"
                            className="tv-btn-ghost tv-btn-xs"
                            onClick={async () => {
                              writeServerUrl(serverUrlDraft);
                              const h = await checkHealth();
                              setBackendOnline(h.ok);
                              setServerConnectMsg(
                                h.ok
                                  ? 'Connected — live backend SMS gateway active.'
                                  : 'Server unreachable — continuing in honest Static Preview Mode.',
                              );
                            }}
                          >
                            <IconRefresh size={11} />
                            <span>Probe</span>
                          </button>
                        </div>
                        {serverConnectMsg && <div className="tv-caption">{serverConnectMsg}</div>}
                      </div>
                    )}
                  </div>
                )}

                {/* Optional Privy sign-in ONLY when :8780 Account Server is actively configured */}
                {privy.privyConfigured && hasAccountBackendConfigured() && (
                  <>
                    <div className="tv-onboard-divider">
                      <span>or sign in via connected Privy account</span>
                    </div>
                    <button
                      type="button"
                      className="tv-btn-ghost tv-btn-full"
                      disabled={!privy.privyReady || privy.privySyncing || busy}
                      onClick={() => privy.loginWithPrivy()}
                    >
                      <IconShield size={13} />
                      <span>Use Privy Embedded Wallet</span>
                    </button>
                  </>
                )}
              </form>
            ) : (
              <form className="tv-stack" onSubmit={(e) => void handleVerifySms(e)}>
                {/* Summary pill + Change Email / Phone reset link */}
                <div className="tv-onboard-email-pill">
                  <div className="tv-onboard-id-summary">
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
                      setCodeSent(false);
                      setCode('');
                      setError('');
                      setServerDevCode(null);
                      setPreviewOtp(null);
                      setSmsDeliveryMode('');
                    }}
                  >
                    Change email / phone
                  </button>
                </div>

                {/* Honest SMS Delivery Status Banner (Carrier Sent vs Local Dev vs Static Preview) */}
                {smsDeliveryMode === 'sent' && (
                  <div className="tv-onboard-dev-notice is-sent">
                    <span className="tv-dot-live" /> 6-digit SMS code sent to{' '}
                    <strong>{maskedPhoneLabel}</strong> via {smsProviderName || 'SMS Gateway'}.
                  </div>
                )}

                {smsDeliveryMode === 'dev_fallback' && (
                  <div className="tv-onboard-dev-notice">
                    <div className="tv-sms-notice-body">
                      <span>
                        <strong>Local Dev Mode</strong> — No SMS carrier configured on server yet (set{' '}
                        <code>TWILIO_*</code> or <code>SMS_WEBHOOK_URL</code> for live SMS).
                        {serverDevCode ? (
                          <>
                            {' '}
                            Test code: <code>{serverDevCode}</code>
                          </>
                        ) : null}
                      </span>
                      {serverDevCode && (
                        <button
                          type="button"
                          className="tv-dev-code-chip"
                          onClick={() => {
                            setCode(serverDevCode);
                            setError('');
                          }}
                        >
                          <IconSpark size={11} />
                          <span>Fill Test Code</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {smsDeliveryMode === 'static_preview' && previewOtp && (
                  <div className="tv-onboard-dev-notice">
                    <div className="tv-sms-notice-body">
                      <span>
                        <strong>Static Preview Mode</strong> — Connect Loka API server with Twilio / Vonage / SMS Webhook for real carrier SMS. Preview verification code:{' '}
                        <code>{previewOtp.code}</code>
                      </span>
                      <button
                        type="button"
                        className="tv-dev-code-chip"
                        onClick={() => {
                          setCode(previewOtp.code);
                          setError('');
                        }}
                      >
                        <IconSpark size={11} />
                        <span>Fill Preview Code</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 6-Digit SMS Code Input */}
                <div className="tv-field">
                  <div className="tv-row-between">
                    <span>6-Digit SMS Verification Code</span>
                    <button
                      type="button"
                      className="tv-link-subtle"
                      disabled={resendCooldown > 0 || busy}
                      onClick={() => void handleSendSmsCode()}
                    >
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend SMS Code'}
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
                    placeholder="Enter 6-digit SMS code"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.replace(/\D+/g, '').slice(0, 6));
                      if (error) setError('');
                    }}
                  />
                </div>

                {error && (
                  <div className="tv-onboard-error" role="alert">
                    {error}
                  </div>
                )}

                <button type="submit" className="tv-btn-primary tv-btn-lg tv-btn-full" disabled={busy}>
                  <IconCheck size={14} />
                  <span>{busy ? 'Verifying SMS…' : 'Verify SMS & Continue'}</span>
                  <IconArrowRight size={14} />
                </button>
              </form>
            )}

            <div className="tv-onboard-foot">
              <span className="tv-onboard-trust">
                <IconLock size={12} />
                <span>
                  {backendOnline
                    ? 'Email + SMS Verified · Local BIP-340 Nostr E2EE'
                    : 'BIP-340 Nostr E2EE Identity · Direct API Ready'}
                </span>
              </span>
            </div>
          </div>
        )}

        {/* ==================== STEP 02: NAME YOUR 1:1 TWIN ==================== */}
        {step === 2 && (
          <div className="tv-onboard-body">
            <div className="tv-onboard-head is-centered">
              <div className="tv-eyebrow">Step 02 · Name Your 1:1 Twin</div>
              <h1>Give your 1:1 AI Twin a name.</h1>
              <p>
                Your verified Twin scouts X, LinkedIn, Reddit, GitHub &amp; 2,174 founders and pre-screens every match before you decide.
              </p>
            </div>

            {/* Verified Email + SMS Identity Pills */}
            <div className="tv-verified-identity-pills">
              <span className="tv-verified-pill">
                <IconCheck size={11} />
                <span>{verifiedAccount?.email || email}</span>
              </span>
              <span className="tv-verified-pill">
                <IconCheck size={11} />
                <span>{maskedPhoneLabel || verifiedAccount?.phone} (SMS Verified)</span>
              </span>
            </div>

            <div className="tv-onboard-orb-wrap">
              <ParticleOrb size={64} speaking={Boolean(twinDraft.trim())} label="Your 1:1 AI Twin Core" />
            </div>

            <div className="tv-twin-plate" aria-live="polite">
              <div className="tv-twin-plate-avatar">
                <span>{previewMonogram}</span>
              </div>
              <div className="tv-twin-plate-info">
                <div className="tv-twin-plate-row">
                  <strong>{previewName}</strong>
                  <span className="tv-twin-plate-badge">
                    <span className="tv-dot-live" />
                    <span>1:1 AI Twin</span>
                  </span>
                </div>
                <div className="tv-twin-plate-sub">
                  Owned by {verifiedAccount?.email || email} ·{' '}
                  {verifiedAccount?.identityMode === 'platform'
                    ? 'Persisted to SQLite'
                    : 'BIP-340 Nostr Identity'}
                </div>
              </div>
            </div>

            <form className="tv-stack" onSubmit={(e) => void handleCreateTwin(e)}>
              <label className="tv-field">
                <span>Twin name</span>
                <input
                  type="text"
                  className="tv-input"
                  required
                  autoFocus
                  maxLength={24}
                  placeholder="e.g. Nora, Atlas, Sora, Lyra..."
                  value={twinDraft}
                  onChange={(e) => {
                    setTwinDraft(e.target.value);
                    if (error) setError('');
                  }}
                />
              </label>

              <div className="tv-onboard-chips" role="group" aria-label="Suggested twin names">
                {TWIN_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className={`tv-prompt-chip tv-suggest-chip ${twinDraft.trim() === suggestion ? 'is-chosen' : ''}`}
                    onClick={() => {
                      setTwinDraft(suggestion);
                      setError('');
                    }}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>

              {error && (
                <div className="tv-onboard-error" role="alert">
                  {error}
                </div>
              )}

              {/* Optional Collapsible 15-Second API Key Setup */}
              <div className="tv-onboard-quick-api">
                <button
                  type="button"
                  className="tv-link-btn"
                  onClick={() => setQuickApiOpen((o) => !o)}
                >
                  {quickApiOpen
                    ? 'Hide Model API Key'
                    : 'Plug in Model API Key (Optional — or set later in Models & API)'}
                </button>
                {quickApiOpen && (
                  <div className="tv-stack" style={{ marginTop: 8 }}>
                    <div className="tv-grid-2">
                      <label className="tv-field">
                        <span>Provider</span>
                        <select
                          className="tv-input"
                          value={quickPresetId}
                          onChange={(e) => setQuickPresetId(e.target.value)}
                        >
                          {DIRECT_PROVIDER_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.model})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="tv-field">
                        <span>API Key (browser-only)</span>
                        <input
                          type="password"
                          className="tv-input"
                          placeholder={
                            (
                              DIRECT_PROVIDER_PRESETS.find((p) => p.id === quickPresetId) ||
                              DIRECT_PROVIDER_PRESETS[0]
                            ).placeholder
                          }
                          value={quickApiKey}
                          onChange={(e) => setQuickApiKey(e.target.value)}
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <button type="submit" className="tv-btn-primary tv-btn-lg tv-btn-full" disabled={busy}>
                <IconSpark size={14} />
                <span>{busy ? 'Launching LokaChat 2.0…' : 'Enter LokaChat 2.0'}</span>
                <IconArrowRight size={14} />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
