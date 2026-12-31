import React, { useState } from 'react';
import { sanitizeExternalPreview } from './canvasStorage';

type ViewerPerspective = 'peer' | 'investor' | 'stranger';

const PERSPECTIVE_LABELS: Array<{ id: ViewerPerspective; label: string; badge: string }> = [
  { id: 'peer', label: '同行视角', badge: '仅见方向与核心能力' },
  { id: 'investor', label: '投资人视角', badge: '仅见阶段与交付进展' },
  { id: 'stranger', label: '陌生人视角', badge: '高密脱敏 · 零联系信息' },
];

export interface TwinSanitizedCardPreviewProps {
  twinName: string;
  userIntro: string;
  neverCount: number;
  targetSummary?: string;
}

export const TwinSanitizedCardPreview: React.FC<TwinSanitizedCardPreviewProps> = ({
  twinName,
  userIntro,
  neverCount,
  targetSummary,
}) => {
  const [perspective, setPerspective] = useState<ViewerPerspective>('peer');

  const rawBio = userIntro.trim() || '暂未填写一句话介绍（分身对外仅以匿名发起方代称）';
  const { sanitized, redactedCount } = sanitizeExternalPreview(rawBio);

  const visibleBio =
    perspective === 'stranger'
      ? sanitized.length > 42
        ? `${sanitized.slice(0, 42)}…`
        : sanitized
      : sanitized;

  const activePersp = PERSPECTIVE_LABELS.find((p) => p.id === perspective) || PERSPECTIVE_LABELS[0];

  return (
    <div className="lc4-sanitized-card">
      <div className="lc4-sanitized-head">
        <span className="lc4-drawer-sublabel">对外脱敏名片预览</span>
        <div className="lc4-persp-tabs" role="radiogroup" aria-label="切换访客视角">
          {PERSPECTIVE_LABELS.map((item) => {
            const active = perspective === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`lc4-persp-chip ${active ? 'is-active' : ''}`}
                onClick={() => setPerspective(item.id)}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="lc4-sanitized-surface">
        <div className="lc4-sanitized-top">
          <strong>{twinName || '我的分身'} · 匿名代表</strong>
          <span className="lc4-sanitized-tag">{activePersp.badge}</span>
        </div>

        <p className="lc4-sanitized-bio">{visibleBio}</p>

        {targetSummary && perspective !== 'stranger' && (
          <p className="lc4-sanitized-goal">当前寻找：{targetSummary.slice(0, 48)}</p>
        )}

        {redactedCount > 0 && (
          <p className="lc4-sanitized-warn">
            已自动拦截简介中的 {redactedCount} 处敏感联系方式并替换为 [已脱敏加密]
          </p>
        )}

        <div className="lc4-sanitized-lock-bar">
          <span>加密锁定：真实姓名、工作邮箱与手机号 · 仅双方独立同意后解锁</span>
          <span>护盾生效 {neverCount} 条</span>
        </div>
      </div>
    </div>
  );
};
