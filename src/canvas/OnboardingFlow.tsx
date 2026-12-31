import React, { useMemo, useRef, useState } from 'react';
import { AIProfileImporter, type ImportedAiProfile } from './AIProfileImporter';
import {
  BOARDY_CATEGORIES,
  HARD_NEVER_GUARDRAILS,
  type ScenarioKey,
  type TwinToneStyle,
} from './canvasApi';
import {
  type ApprovalPolicy,
  type CofounderMatrix,
  type RolePersona,
} from './canvasStorage';
import { validateLinkedinUrl } from './ConnectDrawer';
import { normalizeRuleText } from './intentRouter';
import { TwinParticleOrb } from './TwinParticleOrb';
import { useDialogFocus } from './useDialogFocus';

export interface OnboardingResultPayload {
  twinName: string;
  rolePersona: RolePersona;
  targetScenario: ScenarioKey;
  targetSummary: string;
  criteriaTags: string[];
  cofounderMatrix?: CofounderMatrix;
  displayName: string;
  email: string;
  userBio: string;
  linkedinUrl: string;
  toneStyle: TwinToneStyle;
  boundaries: string[];
  preferences: string[];
  weeklyCap: 1 | 3 | 5;
  approvalPolicy: ApprovalPolicy;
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
  initialCriteriaTags: string[];
  initialToneStyle: TwinToneStyle;
  initialBoundaries: string[];
  initialWeeklyCap: 1 | 3 | 5;
  initialApprovalPolicy: ApprovalPolicy;
  hasLinkedEmail: boolean;
  hasLinkedPhone: boolean;
  onComplete: (payload: OnboardingResultPayload) => void;
  onSkip: () => void;
  onNotify?: (msg: string) => void;
}

const ROLE_PERSONAS: Array<{ id: RolePersona; label: string; bioTemplate: string }> = [
  {
    id: 'founder',
    label: '创始人',
    bioTemplate: 'AI 硬件创始人，已完成种子轮，正在推进北美工业试产与 A 轮融资',
  },
  {
    id: 'investor',
    label: '投资人',
    bioTemplate: '早期科技基金合伙人，专注硬科技与 AI 基础设施直投，单笔 $2M–$5M 可直上投委会',
  },
  {
    id: 'bd',
    label: '业务与合作',
    bioTemplate: 'B2B 自动化增长负责人，正在拓展北美制造与供应链企业级试点客户',
  },
  {
    id: 'candidate',
    label: '核心高管 / 专家',
    bioTemplate: '曾主导多模态推理与规模化量产落地，正在评估 0-1 联合创业与高信号技术合作',
  },
];

const QUICK_CRITERIA_BY_SCENARIO: Record<ScenarioKey, string[]> = {
  customer: ['有独立试点预算', '直连业务拍板人', '排除询价代理'],
  fundraising: ['单笔 $2M+ 可领投', '投过硬件或 AI 实体', '排除融资中介'],
  talent: ['未挂简历的实战大牛', '0-1 全职共创', '排除传统猎头'],
  cofounder: ['商业化能力互补', '全职长期并肩', '有从 0 到 1 战绩'],
  acquisition: ['自有现金池交割', '产业协同买方', '高密保密直聊'],
  expert: ['一线实战操盘手', '可落地的量产经验', '排除付费咨询中介'],
};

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
    highlight: '合伙人直聊 · 排除中介与小额跟投',
  },
  talent: {
    role: '前一线实验室多模态推理架构师',
    blurb: '未公开挂简历，深耕推理引擎低延迟优化，正私下评估 0-1 创始 CTO 机会',
    highlight: '隐性供给 · 绕开招聘站与猎头',
  },
  cofounder: {
    role: '两度 SaaS 退出的商业化联合创始人',
    blurb: '擅长从零搭建 B2B 营收与北美大客户体系，正寻找硬核技术搭档全职共创',
    highlight: '能力互补 · 全职长期共创',
  },
  acquisition: {
    role: '产业集团战略并购董事总经理',
    blurb: '集团自有并购现金池可直接交割，近 18 个月有连续垂直软件收购实绩',
    highlight: '自有现金 · 非公开居间通道',
  },
  expert: {
    role: '百万台级消费硬件供应链操盘手',
    blurb: '现役一线量产负责人，擅长跨过小批量试产良率瓶颈与北美认证',
    highlight: '实战操盘 · 排除空谈咨询',
  },
};

const TONE_SAMPLES: Record<TwinToneStyle, { label: string; desc: string; sample: string }> = {
  direct: {
    label: '直接干练',
    desc: '直奔核心前提，不绕弯',
    sample: '「先核对两点硬条件：是否本人直聊拍板、近半年是否仍在出手？对上再安排双方互换邮箱。」',
  },
  warm: {
    label: '温和开放',
    desc: '亲和破冰，留出交流余地',
    sample: '「很高兴替我们两边先打个照面，方便先聊聊您最近最关注的方向，看看有没有舒服的合作切入点吗？」',
  },
  rigorous: {
    label: '严谨务实',
    desc: '重实证与底线，先排雷再见',
    sample: '「正式引荐前先对齐客观前提与保密边界：估值与排他条款留给两位真人直聊，此处仅核验方向匹配度。」',
  },
};

const BOUNDARY_PRESETS = [
  '绝不提前报估值或底价',
  '绝不接受排他期或代签承诺',
  '以后别推融资中介和外包推销',
  '严格保密核心客户与团队名单',
] as const;

const APPROVAL_POLICIES: Array<{ id: ApprovalPolicy; label: string; desc: string }> = [
  {
    id: 'semi_auto',
    label: '半托管轻确认（推荐）',
    desc: '分身先聊 4 轮排雷，正式发出引荐信前必须由你拍板',
  },
  {
    id: 'manual_strict',
    label: '严格全人工把关',
    desc: '每次外联前均先向你展示脱敏背景与重合点，确认后才触达',
  },
  {
    id: 'full_auto',
    label: '全条件命中自动推进',
    desc: '仅当全部硬条件命中且零触发底线时推进，依然遵守双盲同意',
  },
];

const IconArrowLeft: React.FC = () => (
  <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M10 3.5 5.5 8 10 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconArrowRight: React.FC = () => (
  <svg width={14} height={14} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3.5 8h9M8.5 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconCheckMini: React.FC = () => (
  <svg width={12} height={12} viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="m3.5 8.5 3 3 6-6.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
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
  initialCriteriaTags,
  initialToneStyle,
  initialBoundaries,
  initialWeeklyCap,
  initialApprovalPolicy,
  hasLinkedEmail,
  hasLinkedPhone,
  onComplete,
  onSkip,
  onNotify,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(initialStep);
  const [twinName, setTwinName] = useState(initialTwinName || '我的分身');
  const [rolePersona, setRolePersona] = useState<RolePersona>('founder');
  const [scenario, setScenario] = useState<ScenarioKey>(initialScenario || 'fundraising');
  const [targetSummary, setTargetSummary] = useState(initialTargetSummary || '');
  const [criteriaTags, setCriteriaTags] = useState<string[]>(initialCriteriaTags || []);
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

  const [toneStyle, setToneStyle] = useState<TwinToneStyle>(initialToneStyle || 'direct');
  const [selectedBoundaries, setSelectedBoundaries] = useState<string[]>(
    initialBoundaries.length > 0 ? initialBoundaries : [BOUNDARY_PRESETS[0], BOUNDARY_PRESETS[2]],
  );
  const [customBoundary, setCustomBoundary] = useState('');
  const [importedPrefs, setImportedPrefs] = useState<string[]>([]);
  const [weeklyCap, setWeeklyCap] = useState<1 | 3 | 5>(initialWeeklyCap || 3);
  const [approvalPolicy, setApprovalPolicy] = useState<ApprovalPolicy>(
    initialApprovalPolicy || 'semi_auto',
  );

  const cardRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(open, cardRef);

  const quickTags = QUICK_CRITERIA_BY_SCENARIO[scenario];
  const previewPeer = PREVIEW_PEER_BY_SCENARIO[scenario];
  const selectedScenarioMeta = useMemo(
    () => BOARDY_CATEGORIES.find((s) => s.id === scenario) || BOARDY_CATEGORIES[1],
    [scenario],
  );

  if (!open) return null;

  const toggleCriteriaTag = (tag: string) => {
    setCriteriaTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag].slice(0, 6),
    );
  };

  const toggleBoundary = (rule: string) => {
    setSelectedBoundaries((prev) =>
      prev.includes(rule) ? prev.filter((r) => r !== rule) : [...prev, rule],
    );
  };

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
      setSelectedBoundaries((prev) =>
        Array.from(new Set([...prev, ...imported.boundaries])).slice(0, 8),
      );
    }
    setStep2Error('');
  };

  const handleNextFromStep1 = () => {
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    setStep2Error('');
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setStep2Error('请输入有效的工作邮箱格式（如 name@company.com），或先留空稍后补填');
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
      new Set([
        ...selectedBoundaries,
        ...(cleanCustom.length >= 2 ? [cleanCustom] : []),
      ]),
    );
    const combinedTarget =
      targetSummary.trim() ||
      (scenario === 'cofounder' && (cofounderMatrix.iBring.trim() || cofounderMatrix.iNeed.trim())
        ? `寻找技能互补的联合创始人：我负责${cofounderMatrix.iBring.trim() || '核心产品与技术'}，希望互补${cofounderMatrix.iNeed.trim() || '商业化与增长'}`
        : selectedScenarioMeta.prompt);

    const finalTargetWithTags =
      criteriaTags.length > 0 && !criteriaTags.every((t) => combinedTarget.includes(t))
        ? `${combinedTarget}（重点条件：${criteriaTags.join('、')}）`
        : combinedTarget;

    onComplete({
      twinName: twinName.trim() || '我的分身',
      rolePersona,
      targetScenario: scenario,
      targetSummary: finalTargetWithTags,
      criteriaTags,
      cofounderMatrix: scenario === 'cofounder' ? cofounderMatrix : undefined,
      displayName: displayName.trim(),
      email: email.trim().toLowerCase(),
      userBio: userBio.trim(),
      linkedinUrl: linkedinUrl.trim(),
      toneStyle,
      boundaries: allBoundaries,
      preferences: importedPrefs,
      weeklyCap,
      approvalPolicy,
    });
  };

  const previewSenderName = displayName.trim() || '你';
  const previewSenderBio =
    userBio.trim() ||
    ROLE_PERSONAS.find((r) => r.id === rolePersona)?.bioTemplate ||
    '正在推进关键业务窗口的决策人';

  return (
    <div
      className="lc4-onboard-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'recalibrate' ? '重新校准你的分身与找人目标' : '唤醒你的专属分身'}
    >
      <div ref={cardRef} tabIndex={-1} className="lc4-onboard-card">
        {/* Progress bar */}
        <div className="lc4-onboard-progress" aria-hidden="true">
          <div
            className="lc4-onboard-progress-fill"
            style={{ width: step === 1 ? '33.3%' : step === 2 ? '66.6%' : '100%' }}
          />
        </div>

        {/* Header */}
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
              <div className="lc4-onboard-brand-pill">
                <TwinParticleOrb variant="cobalt" size={24} state="frozen" />
                <span>{mode === 'recalibrate' ? '重新校准分身' : '唤醒你的分身'}</span>
              </div>
            )}
          </div>

          <span className="lc4-onboard-step-pill">
            0{step} / 03 · {step === 1 ? '方向与分身' : step === 2 ? '关于你与预览' : '规矩与节奏'}
          </span>

          <button type="button" className="lc4-onboard-skip-top" onClick={onSkip}>
            {mode === 'recalibrate' ? '关闭' : '先跳过'}
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="lc4-onboard-body">
          {step === 1 && (
            <div className="lc4-onboard-step-pane">
              <div className="lc4-onboard-orb-stage">
                <TwinParticleOrb
                  variant="cobalt"
                  size={78}
                  state="awakening"
                  ariaLabel="正在唤醒你的专属分身"
                />
                <span className="lc4-onboard-orb-caption">
                  {twinName.trim() || '我的分身'} · 等待你的第一句指令
                </span>
              </div>

              <div className="lc4-onboard-intro is-centered">
                <h2>你想让分身先帮你认识哪类人？</h2>
                <p>不用知道对方名字。选一个方向或直接描述，你的分身会先跨圈层聊完 4 轮再交给你拍板。</p>
              </div>

              {/* Muse Twin Identity Strip */}
              <div className="lc4-onboard-twin-row">
                <div className="lc4-onboard-twin-name">
                  <label htmlFor="lc4-ob-twin-name">给你的分身起个名字</label>
                  <input
                    id="lc4-ob-twin-name"
                    type="text"
                    maxLength={24}
                    className="lc4-input"
                    value={twinName}
                    onChange={(e) => setTwinName(e.target.value)}
                    placeholder="如：我的分身 / Nora / 林墨分身"
                  />
                </div>
                <div className="lc4-onboard-persona">
                  <span className="lc4-ob-sublabel">你目前的身份</span>
                  <div className="lc4-ob-persona-pills" role="radiogroup" aria-label="选择你的身份">
                    {ROLE_PERSONAS.map((p) => {
                      const active = rolePersona === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`lc4-ob-chip ${active ? 'is-active' : ''}`}
                          onClick={() => {
                            setRolePersona(p.id);
                            if (p.id === 'investor' && scenario === 'fundraising') {
                              setScenario('acquisition');
                            }
                          }}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Boardy 01/03 Big Single-Row Scenario Options */}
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
                      onClick={() => {
                        setScenario(opt.id);
                        setCriteriaTags([]);
                      }}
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

              {/* Optional Co-founder 3-slot matrix */}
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
                        placeholder="如：AI 底层算法与产品架构"
                      />
                    </div>
                    <div className="lc4-field">
                      <label htmlFor="lc4-ob-cf-need">最缺哪类互补能力</label>
                      <input
                        id="lc4-ob-cf-need"
                        type="text"
                        maxLength={60}
                        className="lc4-input"
                        value={cofounderMatrix.iNeed}
                        onChange={(e) =>
                          setCofounderMatrix((cur) => ({ ...cur, iNeed: e.target.value }))
                        }
                        placeholder="如：北美 B2B 商业化与大客户成交"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Natural language refinement + 3 dynamic criteria tags */}
              <div className="lc4-field">
                <label htmlFor="lc4-ob-target-desc">补充一句更具体的目标（可选）</label>
                <input
                  id="lc4-ob-target-desc"
                  type="text"
                  maxLength={140}
                  className="lc4-input"
                  value={targetSummary}
                  onChange={(e) => setTargetSummary(e.target.value)}
                  placeholder="直接描述你想解决的问题或要找哪类人，不用知道具体名字…"
                />
                <div className="lc4-ob-tag-row">
                  {quickTags.map((tag) => {
                    const on = criteriaTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        className={`lc4-ob-mini-tag ${on ? 'is-active' : ''}`}
                        onClick={() => toggleCriteriaTag(tag)}
                      >
                        {on ? '✓ ' : '+ '}
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="lc4-onboard-step-pane">
              <div className="lc4-onboard-intro">
                <h2>让分身认识你，看看引荐信长什么样</h2>
                <p>填完称呼与一句话介绍，双方独立同意后，正式双人暖引荐信会直接发到你的邮箱。</p>
              </div>

              {/* Boardy / Muse AI Profile Importer */}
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
                  <label htmlFor="lc4-ob-email">工作邮箱（接收双人引荐信）</label>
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
                <div className="lc4-field-label-row">
                  <label htmlFor="lc4-ob-bio">一句话介绍（我是谁 / 在做什么 / 核心筹码）</label>
                  <button
                    type="button"
                    className="lc4-text-action"
                    onClick={() => {
                      const tpl =
                        ROLE_PERSONAS.find((r) => r.id === rolePersona)?.bioTemplate ||
                        ROLE_PERSONAS[0].bioTemplate;
                      setUserBio(tpl);
                    }}
                  >
                    填入示例
                  </button>
                </div>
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
                <label htmlFor="lc4-ob-linkedin">LinkedIn 主页（可选，帮助核对公开履历）</label>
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

              {/* Boardy 02/03 1:1 Live Warm Intro Email Preview */}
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
                  双盲同行：真实姓名与邮箱仅在双方独立同意后对等解锁，此前零暴露、零群发。
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="lc4-onboard-step-pane">
              <div className="lc4-onboard-intro">
                <h2>给分身定好说话风格、底线与找人节奏</h2>
                <p>这些设置随时可以在对话里一句话修改，或在「找人设置 / 记忆」里一键调整。</p>
              </div>

              {/* 1. Tone + Live Sample */}
              <div className="lc4-ob-section">
                <span className="lc4-ob-sublabel">代聊语气</span>
                <div className="lc4-tone-pills" role="radiogroup" aria-label="选择代聊语气">
                  {(['direct', 'warm', 'rigorous'] as TwinToneStyle[]).map((t) => {
                    const active = toneStyle === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`lc4-tone-pill ${active ? 'is-active' : ''}`}
                        onClick={() => setToneStyle(t)}
                      >
                        {TONE_SAMPLES[t].label}
                      </button>
                    );
                  })}
                </div>
                <div className="lc4-ob-tone-sample">
                  <span>{twinName.trim() || '我的分身'} 替你先聊时的口吻：</span>
                  <p>{TONE_SAMPLES[toneStyle].sample}</p>
                </div>
              </div>

              {/* 2. Commercial Boundaries */}
              <div className="lc4-ob-section">
                <span className="lc4-ob-sublabel">商业底线（触及即当场拦下，留给真人直聊）</span>
                <div className="lc4-ob-boundary-grid">
                  {BOUNDARY_PRESETS.map((rule) => {
                    const checked = selectedBoundaries.includes(rule);
                    return (
                      <button
                        key={rule}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        className={`lc4-ob-boundary-pill ${checked ? 'is-active' : ''}`}
                        onClick={() => toggleBoundary(rule)}
                      >
                        <i className="lc4-amber-dot" aria-hidden="true" />
                        <span>{rule}</span>
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  maxLength={80}
                  className="lc4-input"
                  value={customBoundary}
                  onChange={(e) => setCustomBoundary(e.target.value)}
                  placeholder="补充一条自定义底线（可选，如：避开某竞对机构）"
                  aria-label="补充自定义底线"
                />
              </div>

              {/* 3. Weekly Cadence & Approval Policy */}
              <div className="lc4-ob-section">
                <div className="lc4-ob-split-2">
                  <div>
                    <span className="lc4-ob-sublabel">每周引荐上限</span>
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
                  <div>
                    <span className="lc4-ob-sublabel">触达通道状态</span>
                    <div className="lc4-ob-ch-status">
                      <span className={email.trim() || hasLinkedEmail ? 'is-ready' : ''}>
                        邮箱 {email.trim() || hasLinkedEmail ? '已填' : '待绑'}
                      </span>
                      <span className={hasLinkedPhone ? 'is-ready' : ''}>
                        手机验证 {hasLinkedPhone ? '已核验' : '发信前确认'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lc4-ob-section">
                <span className="lc4-ob-sublabel">拍板审批策略</span>
                <div className="lc4-ob-policy-list" role="radiogroup" aria-label="拍板审批策略">
                  {APPROVAL_POLICIES.map((pol) => {
                    const active = approvalPolicy === pol.id;
                    return (
                      <button
                        key={pol.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`lc4-ob-policy-row ${active ? 'is-active' : ''}`}
                        onClick={() => setApprovalPolicy(pol.id)}
                      >
                        <strong>{pol.label}</strong>
                        <span>{pol.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lc4-ob-guardrail-note">
                默认安全护栏固定生效：{HARD_NEVER_GUARDRAILS.join(' · ')}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="lc4-onboard-foot">
          <button type="button" className="lc4-onboard-quiet-skip" onClick={onSkip}>
            跳过，直接自由输入
          </button>

          {step === 1 && (
            <button
              type="button"
              className="lc4-cobalt-pill lc4-onboard-cta"
              onClick={handleNextFromStep1}
            >
              <span>下一步：设置简介与预览</span>
              <IconArrowRight />
            </button>
          )}
          {step === 2 && (
            <button
              type="button"
              className="lc4-cobalt-pill lc4-onboard-cta"
              onClick={handleNextFromStep2}
            >
              <span>下一步：底线与找人节奏</span>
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
                {mode === 'recalibrate' ? '保存校准并重新筛人' : '唤醒分身，帮我找第 1 位'}
              </span>
              <IconArrowRight />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
