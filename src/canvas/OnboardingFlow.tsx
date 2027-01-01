import React, { useEffect, useMemo, useRef, useState } from 'react';
import { sendAuthCode, verifyAuthCode } from '../api/platform';
import { usePrivyBridge } from '../tv/PrivyStudioBridge';
import { AIProfileImporter, type ImportedAiProfile } from './AIProfileImporter';
import { BOARDY_CATEGORIES, type ScenarioKey } from './canvasApi';
import { type CofounderMatrix } from './canvasStorage';
import { type CanvasUserProfile } from './RegistrationGate';
import { TwinParticleOrb } from './TwinParticleOrb';
import { useDialogFocus } from './useDialogFocus';

export interface OnboardingResultPayload {
  twinName: string;
  targetScenario: ScenarioKey;
  targetSummary: string;
  cofounderMatrix?: CofounderMatrix;
  displayName: string;
  email: string;
  userBio: string;
  linkedinUrl: string;
  boundaries: string[];
  preferences: string[];
  weeklyCap: 1 | 3 | 5;
  verifiedProfile?: CanvasUserProfile;
}

export interface OnboardingFlowProps {
  open: boolean;
  mode: 'fresh' | 'recalibrate';
  initialStep?: 1 | 2 | 3;
  initialIntroTab?: 'role' | 'import';
  initialTwinName: string;
  initialDisplayName: string;
  initialEmail: string;
  initialBio: string;
  initialLinkedinUrl: string;
  initialScenario: ScenarioKey | null;
  initialTargetSummary: string;
  initialWeeklyCap: 1 | 3 | 5;
  isAlreadyVerified?: boolean;
  onStepChange?: (step: 1 | 2 | 3) => void;
  onSwitchAccount?: () => void;
  onComplete: (payload: OnboardingResultPayload) => void;
  onSkip: () => void;
  onNotify?: (msg: string) => void;
}

const USER_ROLE_OPTIONS: ReadonlyArray<{ id: string; label: string; defaultBio: string }> = [
  { id: 'founder', label: '创始人 / CEO', defaultBio: '科技创业公司创始人，正在推进核心产品与业务拓展' },
  { id: 'investor', label: '投资人', defaultBio: '早期科技投资合伙人，持续寻找高质量一线创业团队' },
  { id: 'operator', label: '企业负责人 / VP', defaultBio: '企业业务与供应链负责人，关注新技术落地与合作伙伴' },
  { id: 'talent', label: '技术专家', defaultBio: '一线技术与架构专家，开放交流核心系统与联合共创机会' },
  { id: 'creator', label: '独立开发者 / 顾问', defaultBio: '独立产品创作者与行业顾问，持续链接高匹配合作伙伴' },
];

const TARGET_PILL_OPTIONS: ReadonlyArray<{ id: ScenarioKey; label: string; placeholder: string }> = [
  { id: 'customer', label: '客户与买方', placeholder: '例如：有今年试点预算的北美制造企业 VP' },
  { id: 'fundraising', label: '投资人', placeholder: '例如：投过硬科技量产、能本人直聊的领投合伙人' },
  { id: 'talent', label: '核心人才', placeholder: '例如：带过模型推理落地的架构师或创始 CTO' },
  { id: 'cofounder', label: '联合创始人', placeholder: '例如：擅长 0 到 1 商业化、愿意全职共创的搭档' },
  { id: 'acquisition', label: '并购 / 投资机会', placeholder: '例如：自有资金池、关注工业垂直软件的战略买方' },
  { id: 'expert', label: '行业专家', placeholder: '例如：刚带队跨过百万台硬件量产的一线负责人' },
];

const WEEKLY_CAPS: ReadonlyArray<1 | 3 | 5> = [1, 3, 5];

const IconClose: React.FC = () => (
  <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="m4.2 4.2 7.6 7.6M11.8 4.2l-7.6 7.6"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

const IconGoogle: React.FC = () => (
  <svg width={16} height={16} viewBox="0 0 18 18" fill="none" aria-hidden="true">
    <path
      d="M16.51 9.18c0-.57-.05-1.12-.15-1.64H9v3.1h4.21a3.6 3.6 0 0 1-1.56 2.36v1.96h2.52c1.48-1.36 2.34-3.36 2.34-5.78Z"
      fill="#4285F4"
    />
    <path
      d="M9 16.82c2.11 0 3.88-.7 5.17-1.86l-2.52-1.96c-.7.47-1.6.75-2.65.75-2.04 0-3.77-1.38-4.38-3.23H2.01v2.02A7.82 7.82 0 0 0 9 16.82Z"
      fill="#34A853"
    />
    <path
      d="M4.62 10.52a4.7 4.7 0 0 1 0-3.04V5.46H2.01a7.82 7.82 0 0 0 0 7.08l2.61-2.02Z"
      fill="#FBBC05"
    />
    <path
      d="M9 4.25c1.15 0 2.18.4 2.99 1.17l2.24-2.24A7.5 7.5 0 0 0 9 1.18a7.82 7.82 0 0 0-6.99 4.28l2.61 2.02C5.23 5.63 6.96 4.25 9 4.25Z"
      fill="#EA4335"
    />
  </svg>
);

function isLocalFallbackAllowed(res: { fromBackend?: boolean; error?: string }): boolean {
  if (!res.fromBackend) return true;
  if (typeof window === 'undefined') return false;
  return (
    /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname) &&
    (!res.error || /HTTP\s*5\d\d|Internal Server Error|unreachable/i.test(res.error))
  );
}

/**
 * Clean 3-Step Linear Onboarding State Machine:
 * 01 / 03 登录或注册 (Google OR Work Email + 6-digit OTP — zero OAuth/phone confusion!)
 * 02 / 03 简单介绍你自己 (Mutually exclusive Tabs: 选角色 | 从 AI 导入 — zero double-collapse!)
 * 03 / 03 你现在最想见谁 (6 Target Pills + optional note + weekly cap -> immediate Stream launch!)
 */
export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  open,
  mode,
  initialStep,
  initialIntroTab = 'role',
  initialTwinName,
  initialDisplayName,
  initialEmail,
  initialBio,
  initialLinkedinUrl,
  initialScenario,
  initialWeeklyCap,
  isAlreadyVerified = false,
  onStepChange,
  onSwitchAccount,
  onComplete,
  onSkip,
  onNotify,
}) => {
  const privy = usePrivyBridge();
  const resolvedDefaultStep: 1 | 2 | 3 =
    initialStep ?? (isAlreadyVerified || mode === 'recalibrate' ? 2 : 1);

  const [step, setStep] = useState<1 | 2 | 3>(resolvedDefaultStep);
  const [introTab, setIntroTab] = useState<'role' | 'import'>(initialIntroTab);

  // Step 1: Account auth (Google or Work Email + 6-digit OTP)
  const [email, setEmail] = useState(initialEmail || '');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devCodeHint, setDevCodeHint] = useState('');
  const [otpCountdown, setOtpCountdown] = useState(0);
  const [authBusy, setAuthBusy] = useState(false);
  const [step1Error, setStep1Error] = useState('');
  const [verifiedAccount, setVerifiedAccount] = useState<CanvasUserProfile | undefined>(undefined);

  // Step 2: Know you (Role + 1-line Bio OR Embedded AI Import)
  const [displayName, setDisplayName] = useState(initialDisplayName || '');
  const [selectedRoleId, setSelectedRoleId] = useState<string>('founder');
  const [userBio, setUserBio] = useState(initialBio || USER_ROLE_OPTIONS[0].defaultBio);
  const [importedPrefs, setImportedPrefs] = useState<string[]>([]);
  const [importedBounds, setImportedBounds] = useState<string[]>([]);

  // Step 3: Target + optional requirement + weekly cap
  const [scenario, setScenario] = useState<ScenarioKey>(initialScenario || 'fundraising');
  const [customNote, setCustomNote] = useState('');
  const [weeklyCap, setWeeklyCap] = useState<1 | 3 | 5>(initialWeeklyCap || 3);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const otpInputRef = useRef<HTMLInputElement | null>(null);
  useDialogFocus(open, cardRef);

  const goStep = (next: 1 | 2 | 3) => {
    setStep(next);
    onStepChange?.(next);
  };

  useEffect(() => {
    if (otpCountdown <= 0) return;
    const id = window.setTimeout(() => setOtpCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [otpCountdown]);

  // If Privy Google auth finishes while Step 1 is open, seamlessly advance to Step 2
  useEffect(() => {
    if (!open || step !== 1) return;
    if (privy.privyAuthenticated && privy.privyUserEmail) {
      const clean = privy.privyUserEmail.trim().toLowerCase();
      const name = privy.privyHydratedProfile?.username || clean.split('@')[0];
      const profile: CanvasUserProfile = {
        displayName: name,
        email: clean,
        emailVerified: true,
        accountId: privy.privyHydratedProfile?.accountId,
        sessionToken: privy.privyHydratedProfile?.sessionToken,
        twinName: privy.privyHydratedProfile?.twinName || initialTwinName || '我的分身',
        userRole: '',
        userBio: '',
      };
      setEmail(clean);
      setDisplayName((prev) => prev || name);
      setVerifiedAccount(profile);
      goStep(2);
    }
  }, [open, step, privy.privyAuthenticated, privy.privyUserEmail, privy.privyHydratedProfile, initialTwinName]);

  const selectedRoleMeta = useMemo(
    () => USER_ROLE_OPTIONS.find((r) => r.id === selectedRoleId) || USER_ROLE_OPTIONS[0],
    [selectedRoleId],
  );
  const selectedTargetMeta = useMemo(
    () => TARGET_PILL_OPTIONS.find((t) => t.id === scenario) || TARGET_PILL_OPTIONS[1],
    [scenario],
  );

  if (!open) return null;

  const cleanEmail = email.trim().toLowerCase();
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
  const twinName = initialTwinName || '我的分身';
  const hasSignedIn = isAlreadyVerified || Boolean(verifiedAccount?.emailVerified);

  const handleGoogleContinue = () => {
    setStep1Error('');
    if (privy.privyConfigured && privy.privyReady) {
      privy.loginWithPrivy();
      return;
    }
    // Static preview graceful Google sign-in fallback
    const fallbackEmail = cleanEmail && isEmailValid ? cleanEmail : 'alex@gmail.com';
    const fallbackName = displayName.trim() || fallbackEmail.split('@')[0];
    const profile: CanvasUserProfile = {
      displayName: fallbackName,
      email: fallbackEmail,
      emailVerified: true,
      accountId: `acct_google_${Date.now().toString(36)}`,
      sessionToken: `tok_local_${Date.now().toString(36)}`,
      twinName,
      userRole: '',
      userBio: '',
    };
    setEmail(fallbackEmail);
    setDisplayName(fallbackName);
    setVerifiedAccount(profile);
    onNotify?.(`已使用 ${fallbackEmail} 登录`);
    goStep(2);
  };

  const handleSendEmailCode = async () => {
    setStep1Error('');
    if (!isEmailValid) {
      setStep1Error('请输入有效的工作邮箱（如 alex@company.com）');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await sendAuthCode(cleanEmail);
      if (res.ok) {
        setOtpSent(true);
        setOtpCountdown(60);
        setDevCodeHint(res.devCode || '');
        window.setTimeout(() => otpInputRef.current?.focus(), 60);
      } else if (isLocalFallbackAllowed(res)) {
        const previewCode = String(100000 + Math.floor(Math.random() * 899999));
        setOtpSent(true);
        setOtpCountdown(60);
        setDevCodeHint(previewCode);
        window.setTimeout(() => otpInputRef.current?.focus(), 60);
      } else {
        setStep1Error(res.error || '发送验证码失败，请稍后重试');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    setStep1Error('');

    if (!isEmailValid) {
      setStep1Error('请输入有效的工作邮箱（如 alex@company.com）');
      return;
    }
    if (!otpSent) {
      await handleSendEmailCode();
      return;
    }

    const cleanCode = otpCode.trim();
    if (cleanCode.length !== 6) {
      setStep1Error('请输入 6 位数字验证码');
      return;
    }

    setAuthBusy(true);
    try {
      const res = await verifyAuthCode(cleanEmail, cleanCode);
      let accountId: string | undefined;
      let sessionToken: string | undefined;
      let resolvedName = displayName.trim() || cleanEmail.split('@')[0];

      if (res.ok) {
        accountId = res.accountId;
        sessionToken = res.sessionToken;
        if (res.username) resolvedName = res.username;
      } else if (isLocalFallbackAllowed(res) && devCodeHint && cleanCode === devCodeHint) {
        accountId = `acct_email_${Date.now().toString(36)}`;
        sessionToken = `tok_local_${Date.now().toString(36)}`;
      } else {
        setStep1Error(res.fromBackend && res.error ? res.error : '验证码不匹配，请核对 6 位数字');
        return;
      }

      const profile: CanvasUserProfile = {
        displayName: resolvedName,
        email: cleanEmail,
        emailVerified: true,
        accountId,
        sessionToken,
        twinName,
        userRole: '',
        userBio: '',
      };
      setDisplayName(resolvedName);
      setVerifiedAccount(profile);
      onNotify?.('验证通过，接下来简单认识你');
      goStep(2);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSelectRole = (roleId: string) => {
    const prevDefault = selectedRoleMeta.defaultBio;
    const nextMeta = USER_ROLE_OPTIONS.find((r) => r.id === roleId) || USER_ROLE_OPTIONS[0];
    setSelectedRoleId(roleId);
    if (!userBio.trim() || userBio.trim() === prevDefault) {
      setUserBio(nextMeta.defaultBio);
    }
  };

  const handleApplyAiProfile = (imported: ImportedAiProfile) => {
    if (imported.displayName) setDisplayName(imported.displayName);
    if (imported.bio) setUserBio(imported.bio);
    if (imported.preferences.length > 0) {
      setImportedPrefs((prev) => Array.from(new Set([...prev, ...imported.preferences])).slice(0, 6));
    }
    if (imported.boundaries.length > 0) {
      setImportedBounds((prev) => Array.from(new Set([...prev, ...imported.boundaries])).slice(0, 6));
    }
    goStep(3);
  };

  const handleFinishStep3 = () => {
    const cat = BOARDY_CATEGORIES.find((c) => c.id === scenario) || BOARDY_CATEGORIES[1];
    const finalBio = userBio.trim() || selectedRoleMeta.defaultBio;
    const finalName = displayName.trim() || (cleanEmail ? cleanEmail.split('@')[0] : '');
    const summaryText = customNote.trim()
      ? `${cat.prompt}；补充要求：${customNote.trim()}`
      : cat.prompt;

    const finalProfile: CanvasUserProfile | undefined = verifiedAccount
      ? {
          ...verifiedAccount,
          displayName: finalName || verifiedAccount.displayName,
          userRole: selectedRoleMeta.label,
          userBio: finalBio,
        }
      : undefined;

    onComplete({
      twinName,
      targetScenario: scenario,
      targetSummary: summaryText,
      displayName: finalName,
      email: cleanEmail,
      userBio: finalBio,
      linkedinUrl: initialLinkedinUrl || '',
      boundaries: importedBounds,
      preferences: importedPrefs,
      weeklyCap,
      verifiedProfile: finalProfile,
    });
  };

  return (
    <div
      className="lc4-onboard-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="创建个人分身"
      onClick={onSkip}
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        className="lc4-onboard-card lc4-ob-boardy"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lc4-ob-top-bar-track" aria-hidden="true">
          <div
            className="lc4-ob-top-bar-fill"
            style={{ width: `${Math.round((step / 3) * 100)}%` }}
          />
        </div>

        <div className="lc4-ob-minimal-head">
          <div className="lc4-ob-brand-lockup">
            <TwinParticleOrb variant="ink" size={32} showRings={false} state="idle" />
            <div className="lc4-ob-brand-text">
              <strong>LOKACHAT</strong>
              <span>你的个人 AI 分身</span>
            </div>
          </div>

          <div className="lc4-ob-head-right">
            <span className="lc4-ob-step-num">0{step} / 03</span>
            <button
              type="button"
              className="lc4-ob-close-x"
              onClick={onSkip}
              aria-label="关闭引导"
            >
              <IconClose />
            </button>
          </div>
        </div>

        {/* ── STEP 01 / 03: Account Login / Sign Up (Zero OAuth / Phone Confusion) ── */}
        {step === 1 && (
          <form className="lc4-ob-pane" onSubmit={(e) => void handleStep1Submit(e)} noValidate>
            <h2 className="lc4-ob-title">登录或注册</h2>
            <p className="lc4-ob-sub">用于保存偏好与接收引荐通知。</p>

            <button
              type="button"
              className="lc4-ob-google-btn"
              onClick={handleGoogleContinue}
              disabled={authBusy}
            >
              <IconGoogle />
              <span>用 Google 继续</span>
            </button>

            <div className="lc4-ob-divider">
              <span>或用工作邮箱</span>
            </div>

            <div className="lc4-ob-single-field">
              <label htmlFor="lc4-ob-email">工作邮箱</label>
              <div className="lc4-ob-email-inline">
                <input
                  id="lc4-ob-email"
                  type="email"
                  data-autofocus=""
                  className="lc4-ob-big-input"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setOtpSent(false);
                    setOtpCode('');
                    if (step1Error) setStep1Error('');
                  }}
                  placeholder="alex@company.com"
                />
                {otpSent && (
                  <button
                    type="button"
                    className="lc4-otp-btn"
                    disabled={authBusy || otpCountdown > 0}
                    onClick={() => void handleSendEmailCode()}
                  >
                    {otpCountdown > 0 ? `${otpCountdown}s` : '重发'}
                  </button>
                )}
              </div>
            </div>

            {otpSent && (
              <div className="lc4-ob-single-field">
                <label htmlFor="lc4-ob-otp">6 位验证码</label>
                <input
                  ref={otpInputRef}
                  id="lc4-ob-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  className="lc4-ob-big-input lc4-code-input"
                  value={otpCode}
                  onChange={(e) => {
                    setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (step1Error) setStep1Error('');
                  }}
                  placeholder="输入邮箱收到的 6 位数字"
                />
                {devCodeHint && (
                  <div className="lc4-demo-hint">
                    <span>预览验证码：</span>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpCode(devCodeHint);
                        setStep1Error('');
                      }}
                    >
                      {devCodeHint} · 点击填入
                    </button>
                  </div>
                )}
              </div>
            )}

            {step1Error && <p className="lc4-field-err">{step1Error}</p>}

            <button type="submit" className="lc4-muse-primary-btn is-full" disabled={authBusy}>
              {authBusy ? '请稍候…' : otpSent ? '验证并继续 →' : '发送验证码'}
            </button>

            <div className="lc4-ob-quiet-foot is-end">
              <button
                type="button"
                className="lc4-ob-back-link"
                onClick={() => goStep(2)}
              >
                跳过，先体验 →
              </button>
            </div>
          </form>
        )}

        {/* ── STEP 02 / 03: Know You (2 Mutually Exclusive Tabs — Zero Double Collapse) ── */}
        {step === 2 && (
          <div className="lc4-ob-pane">
            <div className="lc4-ob-title-row">
              <h2 className="lc4-ob-title">简单介绍你自己</h2>
              {hasSignedIn && email && onSwitchAccount && (
                <button
                  type="button"
                  className="lc4-ob-switch-acc"
                  onClick={onSwitchAccount}
                  title={`当前账号：${email}`}
                >
                  切换账号
                </button>
              )}
            </div>
            <p className="lc4-ob-sub">分身会按你的背景先替你摸底。</p>

            <div className="lc4-ob-seg-tabs" role="tablist" aria-label="选择填写方式">
              <button
                type="button"
                role="tab"
                aria-selected={introTab === 'role'}
                className={`lc4-ob-seg-tab ${introTab === 'role' ? 'is-active' : ''}`}
                onClick={() => setIntroTab('role')}
              >
                选角色
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={introTab === 'import'}
                className={`lc4-ob-seg-tab ${introTab === 'import' ? 'is-active' : ''}`}
                onClick={() => setIntroTab('import')}
              >
                从 AI 导入
              </button>
            </div>

            {introTab === 'role' ? (
              <div className="lc4-ob-role-form">
                <div className="lc4-ob-single-field">
                  <label htmlFor="lc4-ob-name">称呼</label>
                  <input
                    id="lc4-ob-name"
                    type="text"
                    maxLength={24}
                    className="lc4-ob-big-input"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="例如：Alex 或 陈明"
                  />
                </div>

                <div className="lc4-ob-role-block">
                  <span className="lc4-ob-field-lbl">我是</span>
                  <div className="lc4-ob-role-pills" role="radiogroup" aria-label="选择身份">
                    {USER_ROLE_OPTIONS.map((role) => (
                      <button
                        key={role.id}
                        type="button"
                        role="radio"
                        aria-checked={selectedRoleId === role.id}
                        className={`lc4-ob-role-pill ${selectedRoleId === role.id ? 'is-active' : ''}`}
                        onClick={() => handleSelectRole(role.id)}
                      >
                        {role.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lc4-ob-single-field">
                  <label htmlFor="lc4-ob-bio">一句话介绍</label>
                  <textarea
                    id="lc4-ob-bio"
                    rows={2}
                    maxLength={120}
                    className="lc4-ob-textarea"
                    value={userBio}
                    onChange={(e) => setUserBio(e.target.value)}
                    placeholder="你在做什么、目前进展如何（限 120 字）"
                  />
                </div>

                <button
                  type="button"
                  className="lc4-muse-primary-btn is-full"
                  onClick={() => goStep(3)}
                >
                  下一步 →
                </button>
              </div>
            ) : (
              <AIProfileImporter
                variant="embedded"
                submitLabel="识别并导入，继续 →"
                onApplyProfile={handleApplyAiProfile}
                onNotify={onNotify}
              />
            )}

            <div className="lc4-ob-quiet-foot">
              {!hasSignedIn ? (
                <button
                  type="button"
                  className="lc4-ob-back-link"
                  onClick={() => goStep(1)}
                >
                  返回上一步
                </button>
              ) : (
                <span className="lc4-ob-signed-tag">{email}</span>
              )}
              <button
                type="button"
                className="lc4-ob-back-link"
                onClick={() => goStep(3)}
              >
                跳过此步 →
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 03 / 03: Who You Want To Meet + Weekly Cap -> Launch Stream Immediately ── */}
        {step === 3 && (
          <div className="lc4-ob-pane">
            <h2 className="lc4-ob-title">你现在最想见谁</h2>
            <p className="lc4-ob-sub">选定方向后，分身马上开始第一轮筛选。</p>

            <div className="lc4-ob-role-block">
              <span className="lc4-ob-field-lbl">想见的人</span>
              <div className="lc4-ob-target-grid" role="radiogroup" aria-label="选择首批引荐方向">
                {TARGET_PILL_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={scenario === opt.id}
                    className={`lc4-ob-target-pill ${scenario === opt.id ? 'is-active' : ''}`}
                    onClick={() => setScenario(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lc4-ob-single-field">
              <label htmlFor="lc4-ob-note">补充要求（选填）</label>
              <input
                id="lc4-ob-note"
                type="text"
                maxLength={100}
                className="lc4-ob-big-input"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder={selectedTargetMeta.placeholder}
              />
            </div>

            <div className="lc4-ob-role-block">
              <span className="lc4-ob-field-lbl">每周引荐上限</span>
              <div className="lc4-seg-3" role="radiogroup" aria-label="每周引荐上限">
                {WEEKLY_CAPS.map((cap) => (
                  <button
                    key={cap}
                    type="button"
                    role="radio"
                    aria-checked={weeklyCap === cap}
                    className={`lc4-seg-btn ${weeklyCap === cap ? 'is-active' : ''}`}
                    onClick={() => setWeeklyCap(cap)}
                  >
                    {cap} 位 / 周
                  </button>
                ))}
              </div>
            </div>

            <p className="lc4-ob-privacy-note">
              双方都点头同意前，你的姓名与邮箱不会对外公开。
            </p>

            <button
              type="button"
              className="lc4-muse-primary-btn is-full"
              onClick={handleFinishStep3}
            >
              开始找第一位 →
            </button>

            <div className="lc4-ob-quiet-foot">
              <button
                type="button"
                className="lc4-ob-back-link"
                onClick={() => goStep(2)}
              >
                上一步
              </button>
              <span />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
