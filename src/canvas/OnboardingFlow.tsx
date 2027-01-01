import React, { useMemo, useRef, useState } from 'react';
import { AIProfileImporter, type ImportedAiProfile } from './AIProfileImporter';
import { BOARDY_CATEGORIES, type ScenarioKey } from './canvasApi';
import { type CofounderMatrix } from './canvasStorage';
import { validateLinkedinUrl } from './ConnectDrawer';
import { normalizeRuleText } from './intentRouter';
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

const PREVIEW_PEER_BY_SCENARIO: Record<
  ScenarioKey,
  { role: string; blurb: string; highlight: string }
> = {
  customer: {
    role: '北美制造企业供应链 VP',
    blurb: '手握北美 3 座总装厂自动化试点预算，本人直接审批供应商入围',
    highlight: '真实采购窗口 · 非代理询价',
  },
  fundraising: {
    role: '北美硬科技基金领投合伙人',
    blurb: '专注能跨过工业试产线的实体科技团队，单笔 $3M–$6M 可直上投委会',
    highlight: '合伙人直聊 · 排除中介',
  },
  talent: {
    role: '前一线实验室多模态推理架构师',
    blurb: '未公开挂简历，深耕推理引擎低延迟优化，正私下评估 0-1 创始 CTO 机会',
    highlight: '隐性供给 · 绕开招聘站',
  },
  cofounder: {
    role: '两度 SaaS 退出的商业化联合创始人',
    blurb: '擅长从零搭建 B2B 营收与北美大客户体系，正寻找硬核技术搭档全职共创',
    highlight: '能力互补 · 全职长期共创',
  },
  acquisition: {
    role: '产业集团战略并购董事总经理',
    blurb: '集团自有并购现金池可直接交割，近 18 个月有连续垂直软件收购实绩',
    highlight: '自有现金 · 高密直聊',
  },
  expert: {
    role: '百万台级消费硬件供应链操盘手',
    blurb: '现役一线量产负责人，擅长跨过小批量试产良率瓶颈与北美认证',
    highlight: '一线实战 · 排除咨询中介',
  },
};

const IconArrowLeft: React.FC = () => (
  <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M10 3.5 5.5 8 10 12.5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconArrowRight: React.FC = () => (
  <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M3.5 8h9M8.5 4l4 4-4 4"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconCheckMini: React.FC = () => (
  <svg width={12} height={12} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="m3.5 8.5 3 3 6-6.5"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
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
  const [targetSummary, setTargetSummary] = useState(initialTargetSummary || '');
  const [cofounderMatrix, setCofounderMatrix] = useState<CofounderMatrix>({
    iBring: '',
    iNeed: '',
    commitment: 'full_time',
  });

  const [displayName, setDisplayName] = useState(initialDisplayName || '');
  const [email, setEmail] = useState(initialEmail || '');
  const [userBio, setUserBio] = useState(initialBio || '');
  const [linkedinUrl, setLinkedinUrl] = useState(initialLinkedinUrl || '');
  const [step2Error, setStep2Error] = useState('');

  const [customBoundary, setCustomBoundary] = useState('');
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
    setStep2Error('');
  };

  const handleNextFromStep2 = () => {
    setStep2Error('');
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setStep2Error('请输入有效的工作邮箱格式（如 name@company.com），或先留空');
      return;
    }
    const cleanLi = linkedinUrl.trim();
    if (cleanLi) {
      const validated = validateLinkedinUrl(cleanLi);
      if (validated === null) {
        setStep2Error('请输入有效的 https://linkedin.com/in/... 主页链接，或先留空');
        return;
      }
      setLinkedinUrl(validated);
    }
    setStep(3);
  };

  const handleFinish = () => {
    const cleanCustom = normalizeRuleText(customBoundary);
    const allBoundaries = Array.from(
      new Set([...importedBounds, ...(cleanCustom.length >= 2 ? [cleanCustom] : [])]),
    );
    const combinedTarget =
      targetSummary.trim() ||
      (scenario === 'cofounder' && (cofounderMatrix.iBring.trim() || cofounderMatrix.iNeed.trim())
        ? `寻找技能互补的联合创始人：我负责${cofounderMatrix.iBring.trim() || '核心产品与技术'}，希望互补${cofounderMatrix.iNeed.trim() || '商业化与增长'}`
        : selectedScenarioMeta.prompt);

    onComplete({
      twinName: twinName.trim() || '我的分身',
      targetScenario: scenario,
      targetSummary: combinedTarget,
      cofounderMatrix: scenario === 'cofounder' ? cofounderMatrix : undefined,
      displayName: displayName.trim(),
      email: email.trim().toLowerCase(),
      userBio: userBio.trim(),
      linkedinUrl: linkedinUrl.trim(),
      boundaries: allBoundaries,
      preferences: importedPrefs,
      weeklyCap,
    });
  };

  const previewSenderName = displayName.trim() || '你';
  const previewSenderBio = userBio.trim() || '正在推进关键业务窗口的决策人';

  return (
    <div
      className="lc4-onboard-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'recalibrate' ? '重新引导分身' : '唤醒你的分身'}
    >
      <div ref={cardRef} tabIndex={-1} className="lc4-onboard-card">
        <div className="lc4-onboard-progress" aria-hidden="true">
          <div
            className="lc4-onboard-progress-fill"
            style={{ width: step === 1 ? '33.3%' : step === 2 ? '66.6%' : '100%' }}
          />
        </div>

        <div className="lc4-onboard-head">
          <div className="lc4-onboard-head-left">
            {step > 1 ? (
              <button
                type="button"
                className="lc4-onboard-back-btn"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              >
                <IconArrowLeft />
                <span>上一步</span>
              </button>
            ) : (
              <span className="lc4-onboard-brand-pill">
                {mode === 'recalibrate' ? '重新引导' : '唤醒分身'}
              </span>
            )}
          </div>

          <span className="lc4-onboard-step-pill">
            0{step} / 03 · {step === 1 ? '方向与分身' : step === 2 ? '关于你与预览' : '节奏与开启'}
          </span>

          <button type="button" className="lc4-onboard-skip-top" onClick={onSkip}>
            {mode === 'recalibrate' ? '关闭' : '跳过'}
          </button>
        </div>

        <div className="lc4-onboard-body">
          {step === 1 && (
            <div className="lc4-onboard-step-pane">
              <div className="lc4-onboard-orb-stage">
                <TwinParticleOrb
                  variant="ink"
                  size={74}
                  state="awakening"
                  showRings
                  ariaLabel="正在唤醒你的专属分身"
                />
              </div>

              <div className="lc4-onboard-intro is-centered">
                <h2>你想让分身先帮你认识哪类人？</h2>
                <p>不用知道对方名字。选一个方向，你的分身会先跨圈层聊完 4 轮再交给你拍板。</p>
              </div>

              <div className="lc4-field">
                <label htmlFor="lc4-ob-twin-name">给你的分身起个名字</label>
                <input
                  id="lc4-ob-twin-name"
                  type="text"
                  maxLength={24}
                  className="lc4-input"
                  value={twinName}
                  onChange={(e) => setTwinName(e.target.value)}
                  placeholder="如：我的分身 / Nora"
                />
              </div>

              <div className="lc4-ob-scenario-list" role="radiogroup" aria-label="选择找人方向">
                {BOARDY_CATEGORIES.map((opt) => {
                  const active = scenario === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`lc4-ob-scenario-row ${active ? 'is-active' : ''}`}
                      onClick={() => setScenario(opt.id)}
                    >
                      <div className="lc4-ob-sc-copy">
                        <strong>{opt.title}</strong>
                        <span>{opt.previewPeerDesc}</span>
                      </div>
                      <span className="lc4-ob-sc-check" aria-hidden="true">
                        {active ? <IconCheckMini /> : <IconArrowRight />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {scenario === 'cofounder' && (
                <div className="lc4-ob-cofounder-box">
                  <div className="lc4-ob-cofounder-grid">
                    <div className="lc4-field">
                      <label htmlFor="lc4-ob-cf-bring">你负责什么</label>
                      <input
                        id="lc4-ob-cf-bring"
                        type="text"
                        maxLength={60}
                        className="lc4-input"
                        value={cofounderMatrix.iBring}
                        onChange={(e) =>
                          setCofounderMatrix((cur) => ({ ...cur, iBring: e.target.value }))
                        }
                        placeholder="如：AI 算法与产品架构"
                      />
                    </div>
                    <div className="lc4-field">
                      <label htmlFor="lc4-ob-cf-need">想找哪类互补搭档</label>
                      <input
                        id="lc4-ob-cf-need"
                        type="text"
                        maxLength={60}
                        className="lc4-input"
                        value={cofounderMatrix.iNeed}
                        onChange={(e) =>
                          setCofounderMatrix((cur) => ({ ...cur, iNeed: e.target.value }))
                        }
                        placeholder="如：北美 B2B 商业化"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="lc4-field">
                <label htmlFor="lc4-ob-target-desc">补充一句更具体的目标（可选）</label>
                <input
                  id="lc4-ob-target-desc"
                  type="text"
                  maxLength={140}
                  className="lc4-input"
                  value={targetSummary}
                  onChange={(e) => setTargetSummary(e.target.value)}
                  placeholder="直接描述你想解决的问题或要找哪类人…"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="lc4-onboard-step-pane">
              <div className="lc4-onboard-intro">
                <h2>让分身认识你，看看引荐信长什么样</h2>
                <p>双方独立同意后，正式双人暖引荐信会直接抄送到你的邮箱。</p>
              </div>

              <AIProfileImporter
                compact
                onApplyProfile={handleApplyAiProfile}
                onNotify={onNotify}
              />

              <div className="lc4-modal-row-2">
                <div className="lc4-field">
                  <label htmlFor="lc4-ob-display">你的称呼</label>
                  <input
                    id="lc4-ob-display"
                    type="text"
                    maxLength={24}
                    data-autofocus=""
                    className="lc4-input"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="如：林墨 / Alex"
                  />
                </div>
                <div className="lc4-field">
                  <label htmlFor="lc4-ob-email">工作邮箱（接收引荐信）</label>
                  <input
                    id="lc4-ob-email"
                    type="email"
                    className="lc4-input"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (step2Error) setStep2Error('');
                    }}
                    placeholder="name@company.com"
                  />
                </div>
              </div>

              <div className="lc4-field">
                <label htmlFor="lc4-ob-bio">一句话介绍（你在做什么）</label>
                <input
                  id="lc4-ob-bio"
                  type="text"
                  maxLength={120}
                  className="lc4-input"
                  value={userBio}
                  onChange={(e) => setUserBio(e.target.value)}
                  placeholder="例如：AI 硬件创始人，已完成种子轮，正在推进北美试产"
                />
              </div>

              <div className="lc4-field">
                <label htmlFor="lc4-ob-linkedin">LinkedIn 主页（可选）</label>
                <input
                  id="lc4-ob-linkedin"
                  type="url"
                  className="lc4-input"
                  value={linkedinUrl}
                  onChange={(e) => {
                    setLinkedinUrl(e.target.value);
                    if (step2Error) setStep2Error('');
                  }}
                  placeholder="https://linkedin.com/in/your-handle"
                />
              </div>

              {step2Error && <p className="lc4-field-err">{step2Error}</p>}

              <div className="lc4-ob-email-preview" aria-label="双人暖引荐信实时预览">
                <div className="lc4-ob-ep-head">
                  <span>双人暖引荐信实时预览</span>
                  <span className="lc4-ob-ep-badge">{previewPeer.highlight}</span>
                </div>
                <div className="lc4-ob-ep-subject">
                  主题：引荐：{previewSenderName} ↔ {previewPeer.role}
                </div>
                <div className="lc4-ob-ep-body">
                  <p>
                    <strong>{previewSenderName}</strong>，认识一下 <strong>{previewPeer.role}</strong>——
                    {previewPeer.blurb}。
                  </p>
                  <p>
                    <strong>{previewPeer.role}</strong>，认识一下 <strong>{previewSenderName}</strong>——
                    {previewSenderBio}。双方分身已提前核对方向并守住底线，剩下的交给你们两位直接开聊。
                  </p>
                </div>
                <div className="lc4-ob-ep-foot">
                  双盲同意：双方独立点头后才会互换真实姓名与邮箱。
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="lc4-onboard-step-pane">
              <div className="lc4-onboard-intro">
                <h2>设定引荐节奏，唤醒你的分身</h2>
                <p>随时可以在对话里一句话修改节奏，或告诉分身记住新规则。</p>
              </div>

              <div className="lc4-ob-section">
                <span className="lc4-ob-sublabel">每周最多引荐</span>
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

              <div className="lc4-field">
                <label htmlFor="lc4-ob-boundary">顺手交代一条底线（可选）</label>
                <input
                  id="lc4-ob-boundary"
                  type="text"
                  maxLength={80}
                  className="lc4-input"
                  value={customBoundary}
                  onChange={(e) => setCustomBoundary(e.target.value)}
                  placeholder="如：绝不提前报估值、以后别推融资中介"
                />
              </div>

              <p className="lc4-ob-guardrail-note">
                默认双盲保护：双方独立同意前，分身不会暴露你的真实姓名、邮箱与联系方式。
              </p>
            </div>
          )}
        </div>

        <div className="lc4-onboard-foot">
          <button type="button" className="lc4-onboard-quiet-skip" onClick={onSkip}>
            先跳过，直接对话
          </button>

          {step === 1 && (
            <button
              type="button"
              className="lc4-cobalt-pill lc4-onboard-cta"
              onClick={() => setStep(2)}
            >
              <span>下一步</span>
              <IconArrowRight />
            </button>
          )}

          {step === 2 && (
            <button
              type="button"
              className="lc4-cobalt-pill lc4-onboard-cta"
              onClick={handleNextFromStep2}
            >
              <span>下一步</span>
              <IconArrowRight />
            </button>
          )}

          {step === 3 && (
            <button
              type="button"
              className="lc4-cobalt-pill lc4-onboard-cta"
              onClick={handleFinish}
            >
              <span>
                {mode === 'recalibrate' ? '保存并按新方向找人' : '唤醒分身，帮我找第 1 位'}
              </span>
              <IconArrowRight />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
