import React, { useMemo, useRef, useState } from 'react';
import { AIProfileImporter, type ImportedAiProfile } from './AIProfileImporter';
import { BOARDY_CATEGORIES, type ScenarioKey } from './canvasApi';
import { type CofounderMatrix } from './canvasStorage';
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
    <path d="m2.6 4.4 5.4 4 5.4-4" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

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

  const [importedPrefs, setImportedPrefs] = useState<string[]>([]);
  const [importedBounds, setImportedBounds] = useState<string[]>([]);
  const [weeklyCap, setWeeklyCap] = useState<1 | 3 | 5>(initialWeeklyCap || 3);

  const cardRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(open, cardRef);

  const previewPeer = PREVIEW_PEER_BY_SCENARIO[scenario];
  const selectedScenarioMeta = useMemo(
    () => BOARDY_CATEGORIES.find((s) => s.id === scenario) || BOARDY_CATEGORIES[1],
    [scenario],
  );

  if (!open) return null;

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
    setShowAiImport(false);
  };

  const handlePickScenario = (id: ScenarioKey) => {
    setScenario(id);
    setStep(2);
  };

  const handleContinueFromStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setStep2Error('');
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setStep2Error('请输入有效的工作邮箱格式（如 alex@company.com），或先留空');
      return;
    }
    if (cleanEmail && !displayName.trim()) {
      setDisplayName(cleanEmail.split('@')[0]);
    }
    setStep(3);
  };

  const handleFinish = () => {
    const combinedTarget =
      mode === 'recalibrate' && initialTargetSummary.trim()
        ? initialTargetSummary.trim()
        : selectedScenarioMeta.prompt;

    onComplete({
      twinName: twinName.trim() || '我的分身',
      targetScenario: scenario,
      targetSummary: combinedTarget,
      displayName: displayName.trim() || (email.trim() ? email.trim().split('@')[0] : ''),
      email: email.trim().toLowerCase(),
      userBio: userBio.trim(),
      linkedinUrl: initialLinkedinUrl || '',
      boundaries: importedBounds,
      preferences: importedPrefs,
      weeklyCap,
    });
  };

  const derivedName =
    displayName.trim() || (email.trim().includes('@') ? email.trim().split('@')[0] : '你');
  const previewBioShort = userBio.trim() || '正在推进关键业务窗口，希望结识高匹配度决策人。';

  return (
    <div
      className="lc4-onboard-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'recalibrate' ? '重新引导分身' : '唤醒你的分身'}
      onClick={onSkip}
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        className="lc4-onboard-card lc4-ob-boardy"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Minimal Boardy-style Top Header (Progress bar only on Steps 2 & 3, clean step counter on Step 1) */}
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

        {/* ── STEP 01/03: Exact Boardy 1-Click 6-Row Selector (Zero Form Feel · Zero Scroll!) ── */}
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

        {/* ── STEP 02/03: Exact Boardy 1-Field Email + Authentic Inbox Preview ── */}
        {step === 2 && (
          <form className="lc4-ob-pane" onSubmit={handleContinueFromStep2} noValidate>
            <h2 className="lc4-ob-title">你的工作邮箱？</h2>
            <p className="lc4-ob-sub">双方独立同意后，正式双人暖引荐信会直接发到这里。</p>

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
              {step2Error && <p className="lc4-field-err">{step2Error}</p>}
            </div>

            <button type="submit" className="lc4-muse-primary-btn is-full">
              {email.trim() ? '继续' : '先跳过邮箱，继续'}
            </button>

            {/* Authentic Boardy Inbox Warm Intro Preview Card */}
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
                    <strong>{twinName.trim() || 'LokaChat'}</strong>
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

            <div className="lc4-ob-quiet-foot">
              <button
                type="button"
                className="lc4-ob-back-link"
                onClick={() => setStep(1)}
              >
                返回
              </button>
              <button
                type="button"
                className="lc4-ob-back-link"
                onClick={() => setShowAiImport((v) => !v)}
              >
                {showAiImport ? '收起 AI 导入' : '从 ChatGPT / Claude 导入背景'}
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
          </form>
        )}

        {/* ── STEP 03/03: Muse Twin Awakening + Cadence (Ultra-Light, Zero Scroll!) ── */}
        {step === 3 && (
          <div className="lc4-ob-pane">
            <div className="lc4-ob-awake-orb">
              <TwinParticleOrb
                variant="ink"
                size={68}
                showRings
                state="awakening"
                ariaLabel="准备唤醒你的分身"
              />
            </div>

            <h2 className="lc4-ob-title is-centered">唤醒你的专属分身</h2>
            <p className="lc4-ob-sub is-centered">
              设定分身名字与每周引荐节奏，随时可在对话里一句话调整。
            </p>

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
              <label htmlFor="lc4-ob-bio">一句话介绍你正在做什么（可选）</label>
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
