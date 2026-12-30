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

const IconLockTiny: React.FC<{ size?: number }> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.8 7h8.4c.55 0 1 .45 1 1v4.8c0 .55-.45 1-1 1H3.8c-.55 0-1-.45-1-1V8c0-.55.45-1 1-1Z"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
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

  return (
    <div className="lc4-reg-overlay" role="dialog" aria-modal="true" aria-label={editMode ? '修改资料与分身背景' : '开启你的私人分身'}>
      {/* Subtle porcelain top bar brand continuity */}
      {!editMode && (
        <header className="lc4-reg-topbar">
          <div className="lc4-brand">
            <span className="lc4-brand-mark" aria-hidden="true">L</span>
            <span className="lc4-brand-name">LokaChat</span>
          </div>
          <span className="lc4-idle-status">
            <i className="lc4-status-dot is-emerald" aria-hidden="true" />
            <span>私人分身 · 替你先聊再见</span>
          </span>
        </header>
      )}

      {/* Architectural converging hairlines behind the card (strictly matches 4.2 porcelain aesthetic) */}
      {!editMode && (
        <svg className="lc4-reg-arch-svg" viewBox="0 0 1200 220" preserveAspectRatio="none" fill="none" aria-hidden="true">
          <path d="M 0 190 C 260 185, 360 64, 600 64 C 840 64, 940 185, 1200 190" stroke="currentColor" strokeOpacity="0.06" strokeWidth="1" />
          <path d="M 40 140 C 280 140, 390 88, 600 88 C 810 88, 920 140, 1160 140" stroke="currentColor" strokeOpacity="0.045" strokeWidth="1" strokeDasharray="3 5" />
          <path d="M 160 20 C 340 20, 440 112, 600 112 C 760 112, 860 20, 1040 20" stroke="#2563EB" strokeOpacity="0.09" strokeWidth="1" />
        </svg>
      )}

      <div className="lc4-reg-card">
        {/* Stepper micro-rail */}
        <div className="lc4-reg-head">
          <div className="lc4-reg-steps" aria-label={`步骤 ${step} / 2`}>
            <button
              type="button"
              className={`lc4-reg-step-pill ${step === 1 ? 'is-active' : 'is-done'}`}
              onClick={() => setStep(1)}
            >
              <span>01</span>
              <strong>验证联络方式</strong>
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
              <strong>建档你的分身</strong>
            </button>
          </div>
          {editMode && onCancelEdit && (
            <button type="button" className="lc4-drawer-close" onClick={onCancelEdit} aria-label="关闭">×</button>
          )}
        </div>

        {step === 1 ? (
          <form className="lc4-reg-body" onSubmit={handleVerifyStep1}>
            <div className="lc4-reg-title-wrap">
              <h1>{editMode ? '更新邮箱与手机号' : '先绑定手机与邮箱，让好消息不错过'}</h1>
              <p className="lc4-reg-sub">
                <IconPhoneBell size={13} />
                <span>绑定手机号后，对方同意约见时分身将第一时间语音来电与消息通知你</span>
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
                  {sendingCode ? '发送中…' : countdown > 0 ? `${countdown}s 后重发` : codeSent ? '重新获取' : '获取验证码'}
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
                  placeholder="输入 6 位数字验证码"
                  className="lc4-reg-input lc4-reg-code-input"
                />
                <div className="lc4-reg-code-hint">
                  <span>
                    验证码已发至 {cleanEmail} / {maskedPreview}
                    {demoHintCode ? '，演示环境快捷码：' : '，请注意查收短信与邮件'}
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
              {verifyingCode ? '正在核验…' : '验证并继续 →'}
            </button>

            <div className="lc4-reg-privacy">
              <IconLockTiny size={12} />
              <span>仅用于对方点头后的约见通知，绝不对外公开或群发营销</span>
            </div>
          </form>
        ) : (
          <form className="lc4-reg-body" onSubmit={handleActivateTwin}>
            <div className="lc4-reg-title-wrap">
              <h1>{editMode ? '更新分身名字与个人背景' : '创建你的分身 & 一句话背景'}</h1>
              <p className="lc4-reg-sub">
                <span>分身会按你的真实身份与现状，为你做四维度深度判断，绝不编造数字</span>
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
              <label>一键选你的当前身份</label>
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
              <label htmlFor="lc4-reg-bio">一句话个人简介（用于四维度判断对照）</label>
              <textarea
                id="lc4-reg-bio"
                rows={2}
                value={userBio}
                onChange={(e) => setUserBio(e.target.value)}
                placeholder="例如：我负责具身智能灵巧手项目，已完成种子轮，正在推进北美试产"
                className="lc4-reg-textarea"
              />
            </div>

            <button
              type="submit"
              className="lc4-cta-obsidian lc4-reg-cta"
              disabled={savingProfile}
            >
              {savingProfile ? '正在激活…' : editMode ? '保存并更新分身 →' : '激活分身，开始找人 →'}
            </button>
          </form>
        )}

        {!editMode && (
          <footer className="lc4-reg-foot-links">
            <button type="button" onClick={onSkip}>已有账号直接进入</button>
            <span aria-hidden="true">·</span>
            <button type="button" onClick={onSkip}>暂不验证先体验</button>
          </footer>
        )}
      </div>
    </div>
  );
};
