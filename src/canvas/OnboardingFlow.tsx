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
  initialStep?: 1 | 2 | 3;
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

const STEP1_SIMPLE_OPTIONS: ReadonlyArray<{ id: ScenarioKey; label: string }> = [
  { id: 'customer', label: '客户与企业买方' },
  { id: 'fundraising', label: '投资人（领投 / 天使）' },
  { id: 'talent', label: '核心人才 / 创始 CTO' },
  { id: 'cofounder', label: '联合创始人' },
  { id: 'acquisition', label: '战略并购 / 投资机会' },
  { id: 'expert', label: '一线操盘手 / 行业专家' },
];

const COUNTRY_CODES = ['+86', '+1', '+852', '+65', '+44', '+81'] as const;

const PREVIEW_PEER_BY_SCENARIO: Record<
  ScenarioKey,
  { name: string; line: string }
> = {
  customer: {
    name: 'Sarah（北美制造企业供应链 VP）',
    line: '正在评估北美 3 座总装厂自动化试点，本人直接审批供应商入围。',
  },
  fundraising: {
    name: 'Sarah（硬科技基金领投合伙人）',
    line: '专注早期硬科技与 AI 实体团队，单笔 $3M–$6M 可直上投委会。',
  },
  talent: {
    name: 'Alex（前一线实验室推理架构师）',
    line: '未公开挂简历，深耕低延迟推理引擎，正在评估 0-1 创始 CTO 机会。',
  },
  cofounder: {
    name: 'Elena（两度退出的商业化联创）',
    line: '擅长从零搭建 B2B 营收与北美大客户体系，寻找技术搭档全职共创。',
  },
  acquisition: {
    name: 'David（产业集团并购董事总经理）',
    line: '自有并购现金池可直接交割，近 18 个月有连续垂直软件收购实绩。',
  },
  expert: {
    name: 'Ken（百万台级硬件量产负责人）',
    line: '刚跨过北美消费硬件量产良率与认证门槛的一线实战操盘手。',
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

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  open,
  mode,
  initialStep = 1,
  initialTwinName,
  initialDisplayName,
  initialEmail,
  initialBio,
  initialLinkedinUrl,
  initialScenario,
  initialTargetSummary,
  initialWeeklyCap,
  isAlreadyVerified = false,
  onComplete,
  onSkip,
  onNotify,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(initialStep);
  const [twinName, setTwinName] = useState(initialTwinName || '我的分身');
  const [scenario, setScenario] = useState<ScenarioKey>(initialScenario || 'fundraising');
  const [displayName, setDisplayName] = useState(initialDisplayName || '');
  const [email, setEmail] = useState(initialEmail || '');
  const [userBio, setUserBio] = useState(initialBio || '');
  const [step2Error, setStep2Error] = useState('');
  const [showAiImport, setShowAiImport] = useState(false);

  // Seamless inline phone OTP registration inside Step 02 (progressive reveal after email!)
  const [showPhoneVerify, setShowPhoneVerify] = useState(false);
  const [countryCode, setCountryCode] = useState<string>('+86');
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtp, setDemoOtp] = useState('');
  const [otpCountdown, setOtpCountdown] = useState(0);
  const [otpBusy, setOtpBusy] = useState(false);
  const [verifiedAccount, setVerifiedAccount] = useState<CanvasUserProfile | undefined>(undefined);

  const [importedPrefs, setImportedPrefs] = useState<string[]>([]);
  const [importedBounds, setImportedBounds] = useState<string[]>([]);
  const [importedOk, setImportedOk] = useState(false);
  const [weeklyCap, setWeeklyCap] = useState<1 | 3 | 5>(initialWeeklyCap || 3);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const otpInputRef = useRef<HTMLInputElement | null>(null);
  useDialogFocus(open, cardRef);

  useEffect(() => {
    if (otpCountdown <= 0) return;
    const id = window.setTimeout(() => setOtpCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [otpCountdown]);

  const previewPeer = PREVIEW_PEER_BY_SCENARIO[scenario];
  const selectedScenarioMeta = useMemo(
    () => BOARDY_CATEGORIES.find((s) => s.id === scenario) || BOARDY_CATEGORIES[1],
    [scenario],
  );

  if (!open) return null;

  const cleanEmail = email.trim().toLowerCase();
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
  const cleanPhoneDigits = phone.replace(/[^\d]/g, '');
  const isPhoneValid = cleanPhoneDigits.length >= 6 && cleanPhoneDigits.length <= 15;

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

  const handlePickScenario = (id: ScenarioKey) => {
    setScenario(id);
    setStep(2);
  };

  const handleSendOtp = async () => {
    setStep2Error('');
    if (!isEmailValid) {
      setStep2Error('请先输入有效的工作邮箱（如 alex@company.com）');
      return;
    }
    if (!isPhoneValid) {
      setStep2Error('请输入有效手机号以完成实名验证');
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
        setStep2Error(res.error || '发送验证码失败，请稍后重试');
      } else {
        setOtpSent(true);
        setOtpCountdown(60);
        setDemoOtp(String(100000 + Math.floor(Math.random() * 899999)));
        window.setTimeout(() => otpInputRef.current?.focus(), 60);
      }
    } catch {
      setStep2Error('网络异常，请重试发送验证码');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleContinueFromStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpBusy) return;
    setStep2Error('');

    // Allow browsing without email if left completely empty
    if (!cleanEmail) {
      setStep(3);
      return;
    }
    if (!isEmailValid) {
      setStep2Error('请输入有效的工作邮箱格式（如 alex@company.com），或留空先体验');
      return;
    }
    if (!displayName.trim()) {
      setDisplayName(cleanEmail.split('@')[0]);
    }

    // If already verified (recalibrate mode or previously verified in this flow), advance cleanly
    if (isAlreadyVerified || verifiedAccount?.phoneVerified) {
      setStep(3);
      return;
    }

    // Progressive step inside Step 02: reveal 1-line phone registration smoothly
    if (!showPhoneVerify) {
      setShowPhoneVerify(true);
      return;
    }

    if (!isPhoneValid) {
      setStep2Error('请输入有效手机号完成注册，或点击下方「暂不验证」先体验');
      return;
    }
    if (!otpSent) {
      await handleSendOtp();
      return;
    }
    const cleanCode = otpCode.trim();
    if (cleanCode.length !== 6) {
      setStep2Error('请输入 6 位数字验证码');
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
        setStep2Error(res.fromBackend && res.error ? res.error : '验证码不匹配，请核对 6 位数字');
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
        twinName: twinName.trim() || '我的分身',
        userRole: userBio.trim(),
        userBio: userBio.trim(),
      };
      setVerifiedAccount(profile);
      onNotify?.('账号注册验证成功');
      setStep(3);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleQuickDemoFill = () => {
    const code = String(100000 + Math.floor(Math.random() * 899999));
    setEmail('alex@lokachat.ai');
    setDisplayName('Alex');
    setPhone('13800138000');
    setShowPhoneVerify(true);
    setOtpSent(true);
    setDemoOtp(code);
    setOtpCode(code);
    setStep2Error('');
  };

  const handleFinish = () => {
    const finalBio =
      userBio.trim() ||
      (verifiedAccount ? 'AI 硬件创始人，正在推进北美试产与 A 轮融资' : '');
    const combinedTarget =
      mode === 'recalibrate' && initialTargetSummary.trim()
        ? initialTargetSummary.trim()
        : selectedScenarioMeta.prompt;

    const finalProfile: CanvasUserProfile | undefined = verifiedAccount
      ? {
          ...verifiedAccount,
          twinName: twinName.trim() || '我的分身',
          userRole: finalBio,
          userBio: finalBio,
        }
      : undefined;

    onComplete({
      twinName: twinName.trim() || '我的分身',
      targetScenario: scenario,
      targetSummary: combinedTarget,
      displayName: displayName.trim() || (cleanEmail ? cleanEmail.split('@')[0] : ''),
      email: cleanEmail,
      userBio: finalBio,
      linkedinUrl: initialLinkedinUrl || '',
      boundaries: importedBounds,
      preferences: importedPrefs,
      weeklyCap,
      verifiedProfile: finalProfile,
    });
  };

  const derivedName =
    displayName.trim() || (cleanEmail.includes('@') ? cleanEmail.split('@')[0] : '你');
  const previewBioShort = userBio.trim() || '正在推进关键业务窗口，希望结识高匹配度决策人。';

  return (
    <div
      className="lc4-onboard-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'recalibrate' ? '重新引导分身' : '注册并唤醒你的分身'}
      onClick={onSkip}
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        className="lc4-onboard-card lc4-ob-boardy"
        onClick={(e) => e.stopPropagation()}
      >
        {step > 1 && (
          <div className="lc4-ob-top-bar-track" aria-hidden="true">
            <div
              className="lc4-ob-top-bar-fill"
              style={{ width: step === 2 ? '66.6%' : '100%' }}
            />
          </div>
        )}

        <div className="lc4-ob-minimal-head">
          <div className="lc4-ob-brand-lockup">
            <TwinParticleOrb
              variant="ink"
              size={34}
              showRings={false}
              state="idle"
              ariaLabel="你的专属分身"
            />
            <div className="lc4-ob-brand-text">
              <strong>LOKACHAT</strong>
              <span>你的专属 AI 分身</span>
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

        {/* ── STEP 01/03: Exact Boardy 1-Click 6-Row Selector ── */}
        {step === 1 && (
          <div className="lc4-ob-pane">
            <h2 className="lc4-ob-title">你想先认识哪类人？</h2>
            <p className="lc4-ob-sub">选择你当下最想连接的圈层，点选立即继续。</p>

            <div className="lc4-ob-simple-list" role="list" aria-label="选择想认识的人">
              {STEP1_SIMPLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`lc4-ob-simple-row ${scenario === opt.id ? 'is-remembered' : ''}`}
                  onClick={() => handlePickScenario(opt.id)}
                >
                  <span>{opt.label}</span>
                  <IconChevronRight />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── STEP 02/03: Boardy 1-Field Email + Progressive Phone OTP Registration + Inbox Preview ── */}
        {step === 2 && (
          <form className="lc4-ob-pane" onSubmit={(e) => void handleContinueFromStep2(e)} noValidate>
            <div className="lc4-ob-title-row">
              <h2 className="lc4-ob-title">
                {showPhoneVerify ? '验证手机号完成注册' : '你的工作邮箱？'}
              </h2>
              {!isAlreadyVerified && !verifiedAccount && (
                <button
                  type="button"
                  className="lc4-ob-demo-fill"
                  onClick={handleQuickDemoFill}
                >
                  一键填入演示账号
                </button>
              )}
            </div>
            <p className="lc4-ob-sub">
              {showPhoneVerify
                ? '完成实名核验后，批准引荐时无需再次注册，直接发出双盲请求。'
                : '双方独立同意后，正式双人暖引荐信会直接发到这里。'}
            </p>

            <div className="lc4-ob-single-field">
              <label htmlFor="lc4-ob-email">工作邮箱</label>
              <input
                id="lc4-ob-email"
                type="email"
                data-autofocus=""
                className="lc4-ob-big-input"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (step2Error) setStep2Error('');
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
                        if (step2Error) setStep2Error('');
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
                        if (step2Error) setStep2Error('');
                      }}
                      placeholder="输入 6 位数字"
                    />
                    {demoOtp && (
                      <div className="lc4-demo-hint">
                        <span>演示环境快捷码：</span>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpCode(demoOtp);
                            setStep2Error('');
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

            {step2Error && <p className="lc4-field-err">{step2Error}</p>}

            <button type="submit" className="lc4-muse-primary-btn is-full" disabled={otpBusy}>
              {otpBusy
                ? '验证中…'
                : !cleanEmail
                  ? '先跳过邮箱，继续'
                  : showPhoneVerify && !otpSent
                    ? '获取验证码并继续'
                    : showPhoneVerify && otpSent
                      ? '验证并完成注册'
                      : '继续'}
            </button>

            {/* Authentic Boardy Inbox Warm Intro Preview Card */}
            {!showPhoneVerify && (
              <div className="lc4-ob-inbox-card" aria-label="双人暖引荐信预览">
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
                      <strong>{twinName.trim() || '我的分身'}</strong>
                      <span>发给 {previewPeer.name.split('（')[0]}, 我</span>
                    </div>
                    <time>9:41 AM</time>
                  </div>
                  <div className="lc4-ob-inbox-body">
                    <p>
                      {derivedName}，认识一下 {previewPeer.name}。{previewPeer.line}
                    </p>
                    <p>
                      {previewPeer.name.split('（')[0]}，认识一下 {derivedName}。{previewBioShort}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="lc4-ob-quiet-foot">
              <button
                type="button"
                className="lc4-ob-back-link"
                onClick={() => {
                  if (showPhoneVerify) setShowPhoneVerify(false);
                  else setStep(1);
                }}
              >
                返回
              </button>
              {showPhoneVerify ? (
                <button
                  type="button"
                  className="lc4-ob-back-link"
                  onClick={() => setStep(3)}
                >
                  暂不验证，先体验
                </button>
              ) : (
                <button
                  type="button"
                  className="lc4-ob-back-link"
                  onClick={() => setShowAiImport((v) => !v)}
                >
                  {showAiImport ? '收起 AI 导入' : '从 Claude / Codex / ChatGPT 导入'}
                </button>
              )}
            </div>

            {showAiImport && !showPhoneVerify && (
              <div className="lc4-ob-inline-import">
                <AIProfileImporter
                  compact
                  onApplyProfile={handleApplyAiProfile}
                  onNotify={onNotify}
                />
              </div>
            )}
          </form>
        )}

        {/* ── STEP 03/03: Muse Twin Awakening + 1-Click Claude/Codex/ChatGPT Profile Import ── */}
        {step === 3 && (
          <div className="lc4-ob-pane">
            <div className="lc4-ob-awake-orb">
              <TwinParticleOrb
                variant="ink"
                size={62}
                showRings
                state="awakening"
                ariaLabel="准备唤醒你的分身"
              />
            </div>

            <h2 className="lc4-ob-title is-centered">唤醒你的专属分身</h2>
            <p className="lc4-ob-sub is-centered">
              可直接发指令给 Claude / Codex / ChatGPT 一键导入你的信息，或手动填一句。
            </p>

            {/* Front-and-center 1-click AI Instruction Importer (Claude / Codex / ChatGPT) */}
            <AIProfileImporter
              compact
              onApplyProfile={handleApplyAiProfile}
              onNotify={onNotify}
            />

            {importedOk && (
              <div className="lc4-ob-imported-badge">
                ✓ 已导入你的背景{importedPrefs.length + importedBounds.length > 0 ? `与 ${importedPrefs.length + importedBounds.length} 条记忆规则` : ''}
              </div>
            )}

            <div className="lc4-ob-single-field">
              <label htmlFor="lc4-ob-twin-name">分身名字</label>
              <input
                id="lc4-ob-twin-name"
                type="text"
                maxLength={24}
                className="lc4-ob-big-input"
                value={twinName}
                onChange={(e) => setTwinName(e.target.value)}
                placeholder="我的分身"
              />
            </div>

            <div className="lc4-ob-single-field">
              <label htmlFor="lc4-ob-bio">一句话介绍你正在做什么</label>
              <input
                id="lc4-ob-bio"
                type="text"
                maxLength={120}
                className="lc4-ob-big-input"
                value={userBio}
                onChange={(e) => setUserBio(e.target.value)}
                placeholder="如：AI 硬件创始人，正在推进北美试产与 A 轮"
              />
            </div>

            <div className="lc4-ob-single-field">
              <span className="lc4-ob-field-lbl">每周最多引荐</span>
              <div className="lc4-seg-3" role="radiogroup" aria-label="每周引荐上限">
                {([1, 3, 5] as const).map((cap) => (
                  <button
                    key={cap}
                    type="button"
                    role="radio"
                    aria-checked={weeklyCap === cap}
                    className={`lc4-seg-btn ${weeklyCap === cap ? 'is-active' : ''}`}
                    onClick={() => setWeeklyCap(cap)}
                  >
                    {cap} 位/周
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="lc4-muse-primary-btn is-full"
              onClick={handleFinish}
            >
              {mode === 'recalibrate' ? '保存并开始找人' : '唤醒分身，找第 1 位 →'}
            </button>

            <div className="lc4-ob-quiet-foot is-center">
              <button
                type="button"
                className="lc4-ob-back-link"
                onClick={() => setStep(2)}
              >
                返回
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
