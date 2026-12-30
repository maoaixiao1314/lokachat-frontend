import React, { useEffect, useRef, useState } from 'react';
import {
  sendSmsAuthCode,
  updateAuthTwin,
  verifySmsAuthCode,
} from '../api/platform';
import { maskPhoneDisplay } from './canvasApi';

export const USER_PROFILE_STORAGE_KEY = 'lokachat_canvas4_user_v1';
export const JOURNEY_STORAGE_KEY = 'loka.web.journey.v1';

export interface CanvasUserProfile {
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

const COUNTRY_CODES = [
  { code: '+86', label: '+86 中国' },
  { code: '+1', label: '+1 美国' },
  { code: '+852', label: '+852 香港' },
  { code: '+65', label: '+65 新加坡' },
  { code: '+82', label: '+82 韩国' },
  { code: '+44', label: '+44 英国' },
  { code: '+81', label: '+81 日本' },
] as const;

const TWIN_NAME_SUGGESTIONS = ['汉娜', 'Nora', 'Atlas'] as const;

const ROLE_PRESETS = [
  {
    role: 'AI 硬件创始人 · A 轮融资中',
    bio: '我负责具身智能灵巧手项目，已完成种子轮，正在推进北美试产',
  },
  {
    role: '科技基金合伙人 · 关注硬科技',
    bio: '负责北美与亚洲早成长期硬科技领投，关注能跨过试产线的实体团队',
  },
  {
    role: 'B2B SaaS 创始人 · 寻战略合作',
    bio: '深耕高留存垂直工作流 SaaS，正评估产业协同与战略合作机会',
  },
] as const;

export function readCanvasUserProfile(): CanvasUserProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CanvasUserProfile>;
      if (parsed && typeof parsed === 'object') {
        const cc = parsed.countryCode || '+86';
        const phone = parsed.phone || '';
        if (parsed.phoneVerified && phone) {
          return {
            email: parsed.email || '',
            countryCode: cc,
            phone,
            maskedPhone: parsed.maskedPhone || maskPhoneDisplay(cc, phone),
            phoneVerified: true,
            phoneVerifiedAt: parsed.phoneVerifiedAt,
            accountId: parsed.accountId,
            sessionToken: parsed.sessionToken,
            twinName: parsed.twinName || '我的分身',
            userRole: parsed.userRole || '',
            userBio: parsed.userBio || '',
          };
        }
      }
    }

    // Also inspect shared journey record for cross-surface verification continuity
    const journeyRaw = window.localStorage.getItem(JOURNEY_STORAGE_KEY);
    if (journeyRaw) {
      const j = JSON.parse(journeyRaw) as Record<string, unknown>;
      if (j && j.phoneVerified === true && typeof j.phone === 'string' && j.phone.trim()) {
        const cc = typeof j.countryCode === 'string' && j.countryCode ? j.countryCode : '+86';
        const phone = j.phone.trim();
        return {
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
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function persistCanvasUserProfile(profile: CanvasUserProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
    if (profile.twinName.trim()) {
      window.localStorage.setItem('lokachat_twin_name', profile.twinName.trim());
    }
    const existingRaw = window.localStorage.getItem(JOURNEY_STORAGE_KEY);
    let existing: Record<string, unknown> = {};
    if (existingRaw) {
      try {
        existing = JSON.parse(existingRaw) as Record<string, unknown>;
      } catch {
        existing = {};
      }
    }
    window.localStorage.setItem(
      JOURNEY_STORAGE_KEY,
      JSON.stringify({
        ...existing,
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

interface RegistrationGateProps {
  initialProfile?: CanvasUserProfile | null;
  editMode?: boolean;
  onComplete: (profile: CanvasUserProfile) => void;
  onSkip: () => void;
  onCancelEdit?: () => void;
}

function getPreviewInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '分';
  if (/^[A-Za-z\s]+$/.test(cleaned)) {
    return cleaned
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('');
  }
  return cleaned.slice(0, 1);
}

const PREVIEW_DIMENSIONS = [
  { idx: '01', label: '需求契合', tone: 'cobalt' },
  { idx: '02', label: '决策权', tone: 'emerald' },
  { idx: '03', label: '活跃窗口', tone: 'ink' },
  { idx: '04', label: '底线护盾', tone: 'amber' },
] as const;

const IconPhoneBell: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M4.2 2.4h2.1l.9 2.7-1.4 1a8.6 8.6 0 0 0 4.1 4.1l1-1.4 2.7.9v2.1a1.2 1.2 0 0 1-1.3 1.2C6.4 12.6 3.4 9.6 3 3.7a1.2 1.2 0 0 1 1.2-1.3Z"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
);

const IconMailMini: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="2" y="3.5" width="12" height="9" rx="1.6" stroke="currentColor" strokeWidth="1.3" />
    <path d="m2.5 4.3 5.5 4.2 5.5-4.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconCallAcceptMini: React.FC = () => (
  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M6.6 4.2h3l1.3 3.8-2 1.5a12.3 12.3 0 0 0 5.6 5.6l1.5-2 3.8 1.3v3a1.7 1.7 0 0 1-1.9 1.7C9.6 18.6 5.4 14.4 4.9 6.1A1.7 1.7 0 0 1 6.6 4.2Z"
      fill="currentColor"
    />
  </svg>
);

const IconCallHangupMini: React.FC = () => (
  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4.2 14.3c4.7-3.4 10.9-3.4 15.6 0 .7.5.9 1.4.4 2.1l-1.3 1.7c-.4.6-1.2.8-1.8.5l-2.3-1.1a1.2 1.2 0 0 1-.7-1.1v-1.5a11.3 11.3 0 0 0-4.2 0v1.5c0 .5-.3.9-.7 1.1l-2.3 1.1c-.6.3-1.4.1-1.8-.5l-1.3-1.7c-.5-.7-.3-1.6.4-2.1Z"
      fill="currentColor"
    />
  </svg>
);

export const RegistrationGate: React.FC<RegistrationGateProps> = ({
  initialProfile,
  editMode = false,
  onComplete,
  onSkip,
  onCancelEdit,
}) => {
  const [step, setStep] = useState<1 | 2>(editMode && initialProfile?.phoneVerified ? 2 : 1);
  const [email, setEmail] = useState(initialProfile?.email || '');
  const [countryCode, setCountryCode] = useState(initialProfile?.countryCode || '+86');
  const [phone, setPhone] = useState(initialProfile?.phone || '');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [demoHintCode, setDemoHintCode] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [verifiedData, setVerifiedData] = useState<{
    accountId?: string;
    sessionToken?: string;
    phoneVerifiedAt?: string;
  }>({
    accountId: initialProfile?.accountId,
    sessionToken: initialProfile?.sessionToken,
    phoneVerifiedAt: initialProfile?.phoneVerifiedAt,
  });

  const [twinName, setTwinName] = useState(initialProfile?.twinName || '我的分身');
  const [userRole, setUserRole] = useState(initialProfile?.userRole || ROLE_PRESETS[0].role);
  const [userBio, setUserBio] = useState(initialProfile?.userBio || ROLE_PRESETS[0].bio);
  const [savingProfile, setSavingProfile] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const codeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = window.setTimeout(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [countdown]);

  const cleanEmail = email.trim().toLowerCase();
  const cleanPhoneDigits = phone.replace(/[^\d]/g, '');
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
  const isPhoneValid = cleanPhoneDigits.length >= 6 && cleanPhoneDigits.length <= 15;

  const handleSendCode = async () => {
    setErrorMsg('');
    if (!isEmailValid) {
      setErrorMsg('请输入有效的工作或常用邮箱');
      return;
    }
    if (!isPhoneValid) {
      setErrorMsg('请输入有效的手机号（仅数字即可）');
      return;
    }
    setSendingCode(true);
    const res = await sendSmsAuthCode(cleanEmail, cleanPhoneDigits, countryCode);
    setSendingCode(false);

    setCodeSent(true);
    setCountdown(60);

    if (res.ok) {
      if (res.devCode) {
        setDemoHintCode(res.devCode);
      } else {
        setDemoHintCode('');
      }
    } else {
      // Static GitHub Pages or local environment without third-party SMS gateway:
      // surface a soft 6-digit verification code so the user can proceed in 1 second.
      const fallbackCode = String(100000 + Math.floor(Math.random() * 899999));
      setDemoHintCode(fallbackCode);
    }

    window.setTimeout(() => codeInputRef.current?.focus(), 60);
  };

  const handleVerifyStep1 = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg('');
    if (!isEmailValid || !isPhoneValid) {
      setErrorMsg('请先填写有效的邮箱和手机号');
      return;
    }
    const cleanCode = code.trim();
    if (cleanCode.length !== 6) {
      setErrorMsg('请输入 6 位数字验证码');
      return;
    }

    setVerifyingCode(true);
    const res = await verifySmsAuthCode(cleanEmail, cleanPhoneDigits, cleanCode, countryCode);
    setVerifyingCode(false);

    if (res.ok) {
      setVerifiedData({
        accountId: res.accountId,
        sessionToken: res.sessionToken,
        phoneVerifiedAt: res.phoneVerifiedAt || new Date().toISOString(),
      });
      if (res.twinName && (!initialProfile?.twinName || initialProfile.twinName === '我的分身')) {
        setTwinName(res.twinName);
      }
      setStep(2);
      return;
    }

    // In static/demo fallback mode accept the softly displayed 6-digit code
    if (demoHintCode && cleanCode === demoHintCode) {
      setVerifiedData({
        accountId: initialProfile?.accountId || `acct_local_${Date.now().toString(36)}`,
        sessionToken: initialProfile?.sessionToken || `tok_local_${Date.now().toString(36)}`,
        phoneVerifiedAt: new Date().toISOString(),
      });
      setStep(2);
      return;
    }

    setErrorMsg(res.error && res.fromBackend ? res.error : '验证码不匹配，请核对 6 位数字');
  };

  const handleActivateTwin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const finalTwinName = twinName.trim() || '我的分身';
    const finalRole = userRole.trim() || ROLE_PRESETS[0].role;
    const finalBio = userBio.trim() || ROLE_PRESETS[0].bio;

    setSavingProfile(true);
    try {
      await updateAuthTwin(finalTwinName, {
        sessionToken: verifiedData.sessionToken,
        accountId: verifiedData.accountId,
        email: cleanEmail,
      });
    } catch {
      // non-blocking in static mode
    }

    const profile: CanvasUserProfile = {
      email: cleanEmail || initialProfile?.email || '',
      countryCode,
      phone: cleanPhoneDigits || initialProfile?.phone || '',
      maskedPhone: maskPhoneDisplay(countryCode, cleanPhoneDigits || initialProfile?.phone || ''),
      phoneVerified: Boolean(cleanPhoneDigits || initialProfile?.phoneVerified),
      phoneVerifiedAt: verifiedData.phoneVerifiedAt || initialProfile?.phoneVerifiedAt || new Date().toISOString(),
      accountId: verifiedData.accountId || initialProfile?.accountId,
      sessionToken: verifiedData.sessionToken || initialProfile?.sessionToken,
      twinName: finalTwinName,
      userRole: finalRole,
      userBio: finalBio,
    };

    persistCanvasUserProfile(profile);
    setSavingProfile(false);
    onComplete(profile);
  };

  const maskedPreview = maskPhoneDisplay(countryCode, cleanPhoneDigits || '13800008000');
  const displayTwinName = twinName.trim() || '我的分身';
  const displayRole = userRole.trim() || ROLE_PRESETS[0].role;
  const displayBio = userBio.trim() || ROLE_PRESETS[0].bio;
  const emailPreview = cleanEmail || 'name@company.com';

  return (
    <div
      className="lc4-reg-dual-shell"
      role="dialog"
      aria-modal="true"
      aria-label={editMode ? '修改资料与分身背景' : '绑定联络方式并激活分身'}
    >
      {onCancelEdit && (
        <button
          type="button"
          className="lc4-drawer-close lc4-reg-modal-close"
          onClick={onCancelEdit}
          aria-label="关闭弹窗"
        >
          ×
        </button>
      )}

      <div className="lc4-reg-dual-grid">
        {/* Left column: minimal 2-step form */}
        <div className="lc4-reg-col-form">
          <div className="lc4-reg-head">
            <div className="lc4-reg-steps" aria-label={`步骤 ${step} / 2`}>
              <button
                type="button"
                className={`lc4-reg-step-pill ${step === 1 ? 'is-active' : 'is-done'}`}
                onClick={() => setStep(1)}
              >
                <span>01</span>
                <strong>验证联络</strong>
              </button>
              <i className={`lc4-reg-step-line ${step === 2 ? 'is-done' : ''}`} aria-hidden="true" />
              <button
                type="button"
                className={`lc4-reg-step-pill ${step === 2 ? 'is-active' : ''}`}
                onClick={() => {
                  if (editMode && initialProfile?.phoneVerified) setStep(2);
                }}
              >
                <span>02</span>
                <strong>建档分身</strong>
              </button>
            </div>
          </div>

          {step === 1 ? (
            <form className="lc4-reg-body" onSubmit={handleVerifyStep1}>
              <div className="lc4-reg-title-wrap">
                <h1>{editMode ? '更新邮箱与手机号' : '绑定手机与邮箱，立即出发'}</h1>
                <p className="lc4-reg-sub">
                  <IconPhoneBell size={13} />
                  <span>对方点头约见时，分身通过来电与邮件通知你</span>
                </p>
              </div>

              <div className="lc4-reg-field">
                <label htmlFor="lc4-reg-email">工作 / 常用邮箱</label>
                <input
                  id="lc4-reg-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder="name@company.com"
                  className="lc4-reg-input"
                />
              </div>

              <div className="lc4-reg-field">
                <label htmlFor="lc4-reg-phone">手机号</label>
                <div className="lc4-reg-phone-row">
                  <select
                    aria-label="选择国家或地区区号"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="lc4-reg-cc-select"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>{c.label}</option>
                    ))}
                  </select>
                  <input
                    id="lc4-reg-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value.replace(/[^\d\s-]/g, ''));
                      setErrorMsg('');
                    }}
                    placeholder="138 0000 8000"
                    className="lc4-reg-input"
                  />
                  <button
                    type="button"
                    className={`lc4-reg-send-btn ${countdown > 0 ? 'is-counting' : ''}`}
                    disabled={sendingCode || countdown > 0}
                    onClick={handleSendCode}
                  >
                    {sendingCode ? '发送中…' : countdown > 0 ? `${countdown}s` : codeSent ? '重发' : '获取验证码'}
                  </button>
                </div>
              </div>

              {codeSent && (
                <div className="lc4-reg-field">
                  <label htmlFor="lc4-reg-code">6 位验证码</label>
                  <input
                    ref={codeInputRef}
                    id="lc4-reg-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      setErrorMsg('');
                    }}
                    placeholder="输入 6 位数字"
                    className="lc4-reg-input lc4-reg-code-input"
                  />
                  <div className="lc4-reg-code-hint">
                    <span>
                      已发至 {maskedPreview}
                      {demoHintCode ? ' · 快捷码：' : '，请查收短信'}
                    </span>
                    {demoHintCode && (
                      <button
                        type="button"
                        className="lc4-reg-demo-code"
                        onClick={() => {
                          setCode(demoHintCode);
                          setErrorMsg('');
                        }}
                        title="点击自动填入验证码"
                      >
                        {demoHintCode} · 点我填入
                      </button>
                    )}
                  </div>
                </div>
              )}

              {errorMsg && <p className="lc4-reg-error" role="alert">{errorMsg}</p>}

              <button
                type="submit"
                className={`lc4-cta-obsidian lc4-reg-cta ${!codeSent || code.length !== 6 ? 'is-empty' : ''}`}
                disabled={verifyingCode || !codeSent || code.length !== 6}
              >
                {verifyingCode ? '核验中…' : '验证并继续 →'}
              </button>
            </form>
          ) : (
            <form className="lc4-reg-body" onSubmit={handleActivateTwin}>
              <div className="lc4-reg-title-wrap">
                <h1>{editMode ? '更新分身名字与背景' : '给你的分身起名并留句话'}</h1>
                <p className="lc4-reg-sub">
                  <span>用于自动代入四维度匹配判断</span>
                </p>
              </div>

              <div className="lc4-reg-field">
                <label htmlFor="lc4-reg-twin-name">分身名字</label>
                <div className="lc4-reg-name-row">
                  <input
                    id="lc4-reg-twin-name"
                    type="text"
                    maxLength={14}
                    value={twinName}
                    onChange={(e) => setTwinName(e.target.value)}
                    placeholder="我的分身"
                    className="lc4-reg-input"
                  />
                  <div className="lc4-reg-sugg-pills">
                    {TWIN_NAME_SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`lc4-reg-chip ${twinName === s ? 'is-active' : ''}`}
                        onClick={() => setTwinName(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lc4-reg-field">
                <label>一键选当前身份</label>
                <div className="lc4-reg-preset-grid">
                  {ROLE_PRESETS.map((preset) => {
                    const active = userRole === preset.role;
                    return (
                      <button
                        key={preset.role}
                        type="button"
                        className={`lc4-reg-role-pill ${active ? 'is-active' : ''}`}
                        onClick={() => {
                          setUserRole(preset.role);
                          setUserBio(preset.bio);
                        }}
                      >
                        {preset.role}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lc4-reg-field">
                <label htmlFor="lc4-reg-bio">一句话背景</label>
                <textarea
                  id="lc4-reg-bio"
                  rows={2}
                  value={userBio}
                  onChange={(e) => setUserBio(e.target.value)}
                  placeholder="例如：具身智能灵巧手项目，种子轮已完成，推进北美试产"
                  className="lc4-reg-textarea"
                />
              </div>

              <button
                type="submit"
                className="lc4-cta-obsidian lc4-reg-cta"
                disabled={savingProfile}
              >
                {savingProfile ? '正在激活…' : editMode ? '保存并更新分身 →' : '激活分身并立即出发 →'}
              </button>
            </form>
          )}

          {!editMode && (
            <footer className="lc4-reg-foot-links">
              <button type="button" onClick={onSkip} className="lc4-reg-skip-btn">
                暂不验证，直接看分身先聊 →
              </button>
            </footer>
          )}
        </div>

        {/* Right column: live reactive preview card (surpasses Boardy static email preview) */}
        <aside className="lc4-reg-col-preview" aria-label="实时预览">
          {step === 1 ? (
            <div className="lc4-reg-preview-stack">
              <div className="lc4-reg-prev-kicker">
                <i className="lc4-status-dot is-emerald" aria-hidden="true" />
                <span>实时预览 · 微信式语音来电</span>
              </div>

              <div className="lc4-reg-call-mock">
                <div className="lc4-rcm-top">
                  <span className="lc4-rcm-pill">
                    <i aria-hidden="true" />
                    <span>{displayTwinName} · 来电通知</span>
                  </span>
                  <span className="lc4-rcm-time">刚刚</span>
                </div>

                <div className="lc4-rcm-avatar-wrap">
                  <span className="lc4-rcm-ring r1" aria-hidden="true" />
                  <span className="lc4-rcm-ring r2" aria-hidden="true" />
                  <div className="lc4-rcm-avatar">{getPreviewInitials(displayTwinName)}</div>
                </div>

                <strong className="lc4-rcm-title">对方确认周四 10:00 见面</strong>
                <p className="lc4-rcm-sub">分身正在呼叫你 · 20 分钟初谈已预留</p>

                <div className="lc4-rcm-btns" aria-hidden="true">
                  <span className="lc4-rcm-circle is-decline"><IconCallHangupMini /></span>
                  <span className="lc4-rcm-circle is-accept"><IconCallAcceptMini /></span>
                </div>
              </div>

              <div className="lc4-reg-receipt">
                <div className="lc4-reg-receipt-row">
                  <span className="lc4-rr-label">
                    <IconPhoneBell size={12} />
                    <span>语音来电</span>
                  </span>
                  <strong className={`lc4-rr-val ${cleanPhoneDigits ? 'is-filled' : ''}`}>
                    {maskedPreview}
                  </strong>
                </div>
                <div className="lc4-reg-receipt-row">
                  <span className="lc4-rr-label">
                    <IconMailMini size={12} />
                    <span>直连邮件</span>
                  </span>
                  <strong className={`lc4-rr-val ${cleanEmail ? 'is-filled' : ''}`}>
                    {emailPreview}
                  </strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="lc4-reg-preview-stack">
              <div className="lc4-reg-prev-kicker">
                <i className="lc4-status-dot is-cobalt" aria-hidden="true" />
                <span>实时预览 · 你的分身档案</span>
              </div>

              <div className="lc4-reg-profile-mock">
                <div className="lc4-rpm-head">
                  <div className="lc4-rpm-avatar">{getPreviewInitials(displayTwinName)}</div>
                  <div className="lc4-rpm-meta">
                    <strong>{displayTwinName}</strong>
                    <span>{displayRole}</span>
                  </div>
                </div>

                <p className="lc4-rpm-bio">{displayBio}</p>

                <div className="lc4-rpm-divider" />

                <div className="lc4-rpm-4d-label">自动代入 · 四维度深度判断</div>
                <div className="lc4-rpm-4d-grid">
                  {PREVIEW_DIMENSIONS.map((d) => (
                    <div key={d.idx} className={`lc4-rpm-4d-cell is-${d.tone}`}>
                      <span className="lc4-rpm-4d-idx">{d.idx}</span>
                      <i className="lc4-rpm-4d-dot" aria-hidden="true" />
                      <strong>{d.label}</strong>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lc4-reg-receipt-note">
                <span>联络方式：{maskedPreview} · {emailPreview}</span>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
