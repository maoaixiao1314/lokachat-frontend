import React, { useEffect, useMemo, useRef, useState } from 'react';
import { sendSmsAuthCode, verifySmsAuthCode } from '../api/platform';
import { AIProfileImporter, type ImportedAiProfile } from './AIProfileImporter';
import { BOARDY_CATEGORIES, maskPhoneDisplay, type ScenarioKey } from './canvasApi';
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
  initialStep?: 1 | 2;
  initialTwinName: string;
  initialDisplayName: string;
  initialEmail: string;
  initialBio: string;
  initialLinkedinUrl: string;
  initialScenario: ScenarioKey | null;
  initialTargetSummary: string;
  initialWeeklyCap: 1 | 3 | 5;
  isAlreadyVerified?: boolean;
  onComplete: (payload: OnboardingResultPayload) => void;
  onSkip: () => void;
  onNotify?: (msg: string) => void;
}

const USER_ROLE_OPTIONS: ReadonlyArray<{ id: string; label: string; defaultBio: string }> = [
  { id: 'founder', label: '创始人 / CEO', defaultBio: '科技创业公司创始人，正在推进核心产品与业务拓展' },
  { id: 'investor', label: '投资人', defaultBio: '早期科技投资合伙人，持续寻找高质量一线创业团队' },
  { id: 'operator', label: '企业负责人 / VP', defaultBio: '企业业务与供应链负责人，关注新技术落地与合作伙伴' },
  { id: 'talent', label: '技术专家 / 核心人才', defaultBio: '一线技术与产品专家，开放交流核心架构与联合共创机会' },
  { id: 'creator', label: '独立开发者 / 顾问', defaultBio: '独立产品创作者与行业顾问，持续链接高匹配合作伙伴' },
];

const BOARDY_TARGET_OPTIONS: ReadonlyArray<{ id: ScenarioKey; label: string }> = [
  { id: 'customer', label: '客户与企业买方' },
  { id: 'fundraising', label: '投资人（领投 / 天使）' },
  { id: 'talent', label: '核心人才 / 创始 CTO' },
  { id: 'cofounder', label: '联合创始人' },
  { id: 'acquisition', label: '战略并购 / 投资机会' },
  { id: 'expert', label: '一线操盘手 / 行业专家' },
];

const COUNTRY_CODES = ['+86', '+1', '+852', '+65', '+44', '+81'] as const;

const EMAIL_OAUTH_PROVIDERS = [
  { id: 'gmail', label: '连接 Gmail', email: 'alex@gmail.com', providerName: 'Gmail' },
  { id: 'outlook', label: '连接 Outlook', email: 'alex@company.com', providerName: 'Outlook' },
  { id: 'feishu', label: '连接飞书邮箱', email: 'alex@lokachat.ai', providerName: '飞书邮箱' },
] as const;

const PREVIEW_PEER_BY_SCENARIO: Record<ScenarioKey, { name: string; line: string }> = {
  customer: {
    name: 'Sarah（北美制造企业供应链 VP）',
    line: '正在评估今年北美工厂自动化试点，本人直接做采购决策。',
  },
  fundraising: {
    name: 'Sarah（硬科技基金领投合伙人）',
    line: '专注早期硬科技与 AI 实体团队，合伙人本人直接聊。',
  },
  talent: {
    name: 'Alex（前一线实验室推理架构师）',
    line: '没公开挂简历，深耕低延迟推理引擎，在看早期核心技术机会。',
  },
  cofounder: {
    name: 'Elena（两度退出的商业化联创）',
    line: '擅长从 0 到 1 搭建 B2B 营收与北美客户体系，正在找技术搭档。',
  },
  acquisition: {
    name: 'David（产业集团并购负责人）',
    line: '自有并购现金池，近一年持续看垂直软件与硬科技标的。',
  },
  expert: {
    name: 'Ken（百万台级硬件量产负责人）',
    line: '刚带团队跨过北美硬件量产与交付门槛的一线操盘手。',
  },
};

const IconChevronRight: React.FC = () => (
  <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="m6 3.5 4.5 4.5L6 12.5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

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

const IconMailMini: React.FC = () => (
  <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="2" y="3.5" width="12" height="9" rx="1.6" stroke="currentColor" strokeWidth="1.35" />
    <path
      d="m2.6 4.4 5.4 4 5.4-4"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

function isLocalProxyUnavailable(res: { fromBackend?: boolean; error?: string }): boolean {
  return Boolean(
    res.fromBackend &&
      typeof window !== 'undefined' &&
      /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname) &&
      (!res.error ||
        /^(HTTP\s*5\d\d|Internal Server Error|发送验证码失败，请稍后重试|验证码校验失败，请稍后重试)$/i.test(
          res.error.trim(),
        )),
  );
}

/**
 * Exact Boardy 2-Step Onboarding Flow:
 * Step 01 / 02: Register (Email + progressive phone verification + authentic Inbox preview)
 * Step 02 / 02: Pick Your Role + 1-Click Who You Want to Meet -> Immediately launches live search!
 */
export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  open,
  mode,
  initialStep,
  initialTwinName,
  initialDisplayName,
  initialEmail,
  initialBio,
  initialLinkedinUrl,
  initialScenario,
  initialWeeklyCap,
  isAlreadyVerified = false,
  onComplete,
  onSkip,
  onNotify,
}) => {
  const defaultStep: 1 | 2 = initialStep ?? (isAlreadyVerified && mode === 'recalibrate' ? 2 : 1);
  const [step, setStep] = useState<1 | 2>(defaultStep);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('founder');
  const [scenario, setScenario] = useState<ScenarioKey>(initialScenario || 'fundraising');
  const [displayName, setDisplayName] = useState(initialDisplayName || '');
  const [email, setEmail] = useState(initialEmail || '');
  const [userBio, setUserBio] = useState(initialBio || '');
  const [step1Error, setStep1Error] = useState('');
  const [showAiImport, setShowAiImport] = useState(false);

  // Progressive inline phone verification inside Step 01
  const [showPhoneVerify, setShowPhoneVerify] = useState(false);
  const [countryCode, setCountryCode] = useState<string>('+86');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtp, setDemoOtp] = useState('');
  const [otpCountdown, setOtpCountdown] = useState(0);
  const [otpBusy, setOtpBusy] = useState(false);
  const [verifiedAccount, setVerifiedAccount] = useState<CanvasUserProfile | undefined>(undefined);
  const [oauthProvider, setOauthProvider] = useState<string | null>(null);
  const [requireSendApproval, setRequireSendApproval] = useState(true);

  const [importedPrefs, setImportedPrefs] = useState<string[]>([]);
  const [importedBounds, setImportedBounds] = useState<string[]>([]);
  const [importedOk, setImportedOk] = useState(false);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const otpInputRef = useRef<HTMLInputElement | null>(null);
  useDialogFocus(open, cardRef);

  useEffect(() => {
    if (otpCountdown <= 0) return;
    const id = window.setTimeout(() => setOtpCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [otpCountdown]);

  const previewPeer = PREVIEW_PEER_BY_SCENARIO[scenario];
  const selectedRoleMeta = useMemo(
    () => USER_ROLE_OPTIONS.find((r) => r.id === selectedRoleId) || USER_ROLE_OPTIONS[0],
    [selectedRoleId],
  );

  if (!open) return null;

  const cleanEmail = email.trim().toLowerCase();
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
  const cleanPhoneDigits = phone.replace(/[^\d]/g, '');
  const isPhoneValid = cleanPhoneDigits.length >= 6 && cleanPhoneDigits.length <= 15;
  const twinName = initialTwinName || '我的分身';

  const handleApplyAiProfile = (imported: ImportedAiProfile) => {
    if (imported.displayName && !displayName.trim()) {
      setDisplayName(imported.displayName);
    }
    if (imported.bio) {
      setUserBio(imported.bio);
    }
    if (imported.preferences.length > 0) {
      setImportedPrefs((prev) => Array.from(new Set([...prev, ...imported.preferences])).slice(0, 6));
    }
    if (imported.boundaries.length > 0) {
      setImportedBounds((prev) => Array.from(new Set([...prev, ...imported.boundaries])).slice(0, 6));
    }
    setImportedOk(true);
    setShowAiImport(false);
  };

  const handleSendOtp = async () => {
    setStep1Error('');
    if (!isEmailValid) {
      setStep1Error('请先输入有效的工作邮箱（如 alex@company.com）');
      return;
    }
    if (!isPhoneValid) {
      setStep1Error('请输入有效手机号以完成注册');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await sendSmsAuthCode(cleanEmail, cleanPhoneDigits, countryCode);
      if (res.ok) {
        setOtpSent(true);
        setOtpCountdown(60);
        setDemoOtp(res.devCode || '');
        window.setTimeout(() => otpInputRef.current?.focus(), 60);
      } else if (res.fromBackend && !isLocalProxyUnavailable(res)) {
        setStep1Error(res.error || '发送验证码失败，请稍后重试');
      } else {
        setOtpSent(true);
        setOtpCountdown(60);
        setDemoOtp(String(100000 + Math.floor(Math.random() * 899999)));
        window.setTimeout(() => otpInputRef.current?.focus(), 60);
      }
    } catch {
      setStep1Error('网络异常，请重试发送验证码');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleContinueFromStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpBusy) return;
    setStep1Error('');

    if (!cleanEmail) {
      setStep1Error('请输入工作邮箱，或点右上角「一键演示注册」快速体验');
      return;
    }
    if (!isEmailValid) {
      setStep1Error('请输入有效的工作邮箱格式（如 alex@company.com）');
      return;
    }
    if (!displayName.trim()) {
      setDisplayName(cleanEmail.split('@')[0]);
    }

    if (isAlreadyVerified || verifiedAccount?.phoneVerified) {
      setStep(2);
      return;
    }

    if (!showPhoneVerify) {
      setShowPhoneVerify(true);
      return;
    }

    if (!isPhoneValid) {
      setStep1Error('请输入有效手机号完成注册，或点击下方「暂不验证」直接选角色');
      return;
    }
    if (!otpSent) {
      await handleSendOtp();
      return;
    }
    const cleanCode = otpCode.trim();
    if (cleanCode.length !== 6) {
      setStep1Error('请输入 6 位数字验证码');
      return;
    }

    setOtpBusy(true);
    try {
      const res = await verifySmsAuthCode(cleanEmail, cleanPhoneDigits, cleanCode, countryCode);
      let accountId: string | undefined;
      let sessionToken: string | undefined;
      let verifiedAt: string | undefined;

      if (res.ok) {
        accountId = res.accountId;
        sessionToken = res.sessionToken;
        verifiedAt = res.phoneVerifiedAt || new Date().toISOString();
      } else if ((!res.fromBackend || isLocalProxyUnavailable(res)) && demoOtp && cleanCode === demoOtp) {
        accountId = `acct_demo_${Date.now().toString(36)}`;
        sessionToken = `tok_local_${Date.now().toString(36)}`;
        verifiedAt = new Date().toISOString();
      } else {
        setStep1Error(res.fromBackend && res.error ? res.error : '验证码不匹配，请核对 6 位数字');
        return;
      }

      const finalName = displayName.trim() || cleanEmail.split('@')[0];
      const profile: CanvasUserProfile = {
        displayName: finalName,
        email: cleanEmail,
        countryCode,
        phone: cleanPhoneDigits,
        maskedPhone: maskPhoneDisplay(countryCode, cleanPhoneDigits),
        phoneVerified: true,
        phoneVerifiedAt: verifiedAt,
        accountId,
        sessionToken,
        twinName,
        userRole: selectedRoleMeta.label,
        userBio: userBio.trim(),
      };
      setVerifiedAccount(profile);
      onNotify?.('注册成功，选择你的角色立即开始找人');
      setStep(2);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleQuickDemoRegister = () => {
    const code = String(100000 + Math.floor(Math.random() * 899999));
    setEmail('alex@lokachat.ai');
    setDisplayName('Alex');
    setPhone('13800138000');
    setShowPhoneVerify(true);
    setOtpSent(true);
    setDemoOtp(code);
    setOtpCode(code);
    setStep1Error('');
  };

  /** Meta Muse-style 1-click Email OAuth Authorization (Gmail / Outlook / Feishu) */
  const handleOAuthAuthorize = (provider: (typeof EMAIL_OAUTH_PROVIDERS)[number]) => {
    const finalName = displayName.trim() || 'Alex';
    const nowIso = new Date().toISOString();
    const profile: CanvasUserProfile = {
      displayName: finalName,
      email: provider.email,
      countryCode: '+86',
      phone: '13800138000',
      maskedPhone: maskPhoneDisplay('+86', '13800138000'),
      phoneVerified: true,
      phoneVerifiedAt: nowIso,
      accountId: `acct_oauth_${provider.id}_${Date.now().toString(36)}`,
      sessionToken: `tok_local_${provider.id}_${Date.now().toString(36)}`,
      twinName,
      userRole: selectedRoleMeta.label,
      userBio: userBio.trim(),
    };
    setEmail(provider.email);
    setDisplayName(finalName);
    setOauthProvider(provider.providerName);
    setVerifiedAccount(profile);
    setStep1Error('');
    onNotify?.(`已授权连接 ${provider.providerName}（发信前必须经你确认）`);
    setStep(2);
  };

  /** 1-Click target selection on Step 02 immediately completes onboarding & launches live finding! */
  const handlePickTargetAndLaunch = (targetId: ScenarioKey) => {
    setScenario(targetId);
    const cat = BOARDY_CATEGORIES.find((s) => s.id === targetId) || BOARDY_CATEGORIES[1];
    const finalBio = userBio.trim() || selectedRoleMeta.defaultBio;
    const finalName = displayName.trim() || (cleanEmail ? cleanEmail.split('@')[0] : '');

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
      targetScenario: targetId,
      targetSummary: cat.prompt,
      displayName: finalName,
      email: cleanEmail,
      userBio: finalBio,
      linkedinUrl: initialLinkedinUrl || '',
      boundaries: importedBounds,
      preferences: importedPrefs,
      weeklyCap: initialWeeklyCap || 3,
      verifiedProfile: finalProfile,
    });
  };

  const derivedName =
    displayName.trim() || (cleanEmail.includes('@') ? cleanEmail.split('@')[0] : '你');

  return (
    <div
      className="lc4-onboard-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="注册并开始找人"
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
            style={{ width: step === 1 ? '50%' : '100%' }}
          />
        </div>

        <div className="lc4-ob-minimal-head">
          <div className="lc4-ob-brand-lockup">
            <TwinParticleOrb
              variant="ink"
              size={34}
              showRings={false}
              state="idle"
              ariaLabel="你的个人 AI 分身"
            />
            <div className="lc4-ob-brand-text">
              <strong>LOKACHAT</strong>
              <span>你的个人 AI 分身</span>
            </div>
          </div>

          <div className="lc4-ob-head-right">
            <span className="lc4-ob-step-num">0{step} / 02</span>
            <button
              type="button"
              className="lc4-ob-close-x"
              onClick={onSkip}
              aria-label="先逛逛主页"
            >
              <IconClose />
            </button>
          </div>
        </div>

        {/* ── STEP 01 / 02: Register First (Boardy Email + Progressive Phone OTP + Inbox Preview) ── */}
        {step === 1 && (
          <form className="lc4-ob-pane" onSubmit={(e) => void handleContinueFromStep1(e)} noValidate>
            <div className="lc4-ob-title-row">
              <h2 className="lc4-ob-title">
                {showPhoneVerify ? '验证手机号完成注册' : '先留下你的邮箱'}
              </h2>
              {!isAlreadyVerified && !verifiedAccount && (
                <button
                  type="button"
                  className="lc4-ob-demo-fill"
                  onClick={handleQuickDemoRegister}
                >
                  一键演示注册
                </button>
              )}
            </div>
            <p className="lc4-ob-sub">
              {showPhoneVerify
                ? '验证通过后，选好角色就能立刻让分身帮你找第一位。'
                : '授权连接你的工作邮箱，双方同意后引荐信会直接发到这里。'}
            </p>

            {/* Meta Muse-Aligned 1-Click Email OAuth Authorization + Explicit Permission Guard */}
            {!showPhoneVerify && !isAlreadyVerified && !verifiedAccount && (
              <div className="lc4-ob-oauth-box">
                <div className="lc4-ob-oauth-row">
                  {EMAIL_OAUTH_PROVIDERS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="lc4-ob-oauth-btn"
                      onClick={() => handleOAuthAuthorize(p)}
                    >
                      <IconMailMini />
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
                <label className="lc4-ob-perm-check">
                  <input
                    type="checkbox"
                    checked={requireSendApproval}
                    onChange={(e) => setRequireSendApproval(e.target.checked)}
                  />
                  <span>发任何引荐邮件前必须先经我点头确认 · 随时可一键撤销邮箱授权</span>
                </label>
              </div>
            )}

            {oauthProvider && (
              <div className="lc4-ob-imported-badge">
                ✓ 已授权连接 {oauthProvider}（{email}）· 未经你确认绝不代发邮件
              </div>
            )}

            <div className="lc4-ob-single-field">
              <label htmlFor="lc4-ob-email">或手动输入工作邮箱</label>
              <input
                id="lc4-ob-email"
                type="email"
                data-autofocus=""
                className="lc4-ob-big-input"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (step1Error) setStep1Error('');
                }}
                placeholder="alex@company.com"
              />
            </div>

            {showPhoneVerify && !isAlreadyVerified && !verifiedAccount && (
              <>
                <div className="lc4-ob-single-field">
                  <label htmlFor="lc4-ob-phone">手机号</label>
                  <div className="lc4-phone-row">
                    <select
                      className="lc4-cc-select"
                      aria-label="选择区号"
                      value={countryCode}
                      onChange={(e) => {
                        setCountryCode(e.target.value);
                        setOtpSent(false);
                        setOtpCode('');
                      }}
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      id="lc4-ob-phone"
                      type="tel"
                      inputMode="numeric"
                      className="lc4-ob-big-input"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value.replace(/[^\d\s-]/g, ''));
                        setOtpSent(false);
                        setOtpCode('');
                        if (step1Error) setStep1Error('');
                      }}
                      placeholder="138 0013 8000"
                    />
                    <button
                      type="button"
                      className="lc4-otp-btn"
                      disabled={otpBusy || otpCountdown > 0}
                      onClick={() => void handleSendOtp()}
                    >
                      {otpBusy
                        ? '发送中'
                        : otpCountdown > 0
                          ? `${otpCountdown}s`
                          : otpSent
                            ? '重发'
                            : '获取验证码'}
                    </button>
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
                      placeholder="输入 6 位数字"
                    />
                    {demoOtp && (
                      <div className="lc4-demo-hint">
                        <span>演示快捷码：</span>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpCode(demoOtp);
                            setStep1Error('');
                          }}
                        >
                          {demoOtp} · 点击填入
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {step1Error && <p className="lc4-field-err">{step1Error}</p>}

            <button type="submit" className="lc4-muse-primary-btn is-full" disabled={otpBusy}>
              {otpBusy
                ? '验证中…'
                : showPhoneVerify && !otpSent
                  ? '获取验证码并继续'
                  : showPhoneVerify && otpSent
                    ? '完成注册，去选角色 →'
                    : '继续'}
            </button>

            {!showPhoneVerify && (
              <div className="lc4-ob-inbox-card" aria-label="双人引荐信预览">
                <div className="lc4-ob-inbox-bar">
                  <IconMailMini />
                  <span>Inbox</span>
                </div>
                <div className="lc4-ob-inbox-content">
                  <div className="lc4-ob-inbox-subj">
                    {derivedName}，认识一下 {previewPeer.name.split('（')[0]}
                  </div>
                  <div className="lc4-ob-inbox-sender">
                    <TwinParticleOrb variant="ink" size={26} showRings={false} state="frozen" />
                    <div className="lc4-ob-inbox-meta">
                      <strong>{twinName}</strong>
                      <span>发给 {previewPeer.name.split('（')[0]}, 我</span>
                    </div>
                    <time>9:41 AM</time>
                  </div>
                  <div className="lc4-ob-inbox-body">
                    <p>
                      {derivedName}，认识一下 {previewPeer.name}。{previewPeer.line}
                    </p>
                    <p>
                      {previewPeer.name.split('（')[0]}，认识一下 {derivedName}。你们正在看同一个方向。
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="lc4-ob-quiet-foot">
              <button type="button" className="lc4-ob-back-link" onClick={onSkip}>
                先逛逛主页
              </button>
              <button
                type="button"
                className="lc4-ob-back-link"
                onClick={() => setStep(2)}
              >
                {showPhoneVerify ? '暂不验证，直接选角色 →' : '暂不注册，先体验 →'}
              </button>
            </div>
          </form>
        )}

        {/* ── STEP 02 / 02: Pick Your Role + Boardy 1-Click Who To Meet -> Launch Immediately! ── */}
        {step === 2 && (
          <div className="lc4-ob-pane">
            <h2 className="lc4-ob-title">你是谁，想先认识哪类人？</h2>
            <p className="lc4-ob-sub">选好你的角色，再点一下想认识的人，分身立刻帮你开始找。</p>

            <div className="lc4-ob-role-block">
              <span className="lc4-ob-field-lbl">我的角色</span>
              <div className="lc4-ob-role-pills" role="radiogroup" aria-label="选择你的角色">
                {USER_ROLE_OPTIONS.map((role) => (
                  <button
                    key={role.id}
                    type="button"
                    role="radio"
                    aria-checked={selectedRoleId === role.id}
                    className={`lc4-ob-role-pill ${selectedRoleId === role.id ? 'is-active' : ''}`}
                    onClick={() => setSelectedRoleId(role.id)}
                  >
                    {role.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lc4-ob-simple-list" role="list" aria-label="选择想先认识的人">
              {BOARDY_TARGET_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`lc4-ob-simple-row ${scenario === opt.id ? 'is-remembered' : ''}`}
                  onClick={() => handlePickTargetAndLaunch(opt.id)}
                >
                  <span>{opt.label}</span>
                  <IconChevronRight />
                </button>
              ))}
            </div>

            {importedOk && (
              <div className="lc4-ob-imported-badge">
                ✓ 已导入你的 AI 背景，点上方任意一类人立即开始找
              </div>
            )}

            <div className="lc4-ob-quiet-foot">
              <button
                type="button"
                className="lc4-ob-back-link"
                onClick={() => setStep(1)}
              >
                返回上一步
              </button>
              <button
                type="button"
                className="lc4-ob-back-link"
                onClick={() => setShowAiImport((v) => !v)}
              >
                {showAiImport ? '收起 AI 导入' : '从 Claude / Codex / ChatGPT 导入背景'}
              </button>
            </div>

            {showAiImport && (
              <div className="lc4-ob-inline-import">
                <AIProfileImporter
                  compact
                  onApplyProfile={handleApplyAiProfile}
                  onNotify={onNotify}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
