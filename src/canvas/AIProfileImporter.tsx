import React, { useState } from 'react';
import { copyTextWithFallback } from './canvasStorage';

export interface ImportedAiProfile {
  displayName?: string;
  bio: string;
  preferences: string[];
  boundaries: string[];
}

export interface AIProfileImporterProps {
  compact?: boolean;
  onApplyProfile: (profile: ImportedAiProfile) => void;
  onNotify?: (msg: string) => void;
}

const AI_INTRO_INSTRUCTION = `请根据我们平时的对话，帮我整理一段给个人分身使用的简洁自我介绍，按下面 4 行格式输出（不要加多余解释）：
称呼：
一句话介绍（我在做什么与核心优势，60 字内）：
希望结识的人与硬条件：
沟通底线（绝不提前透露或绝对排除的对象）：`;

function extractField(lines: string[], pattern: RegExp): string {
  for (const line of lines) {
    const m = line.match(pattern);
    if (m && m[1]?.trim()) {
      return m[1].trim().replace(/^["「『【]|["」』】]$/g, '').trim();
    }
  }
  return '';
}

function splitCleanItems(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[；;、\n]/)
    .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((s) => s.length >= 2 && s.length <= 60)
    .slice(0, 4);
}

export function parseAiImportedText(raw: string): ImportedAiProfile | null {
  const cleaned = raw.replace(/\r\n/g, '\n').trim();
  if (cleaned.length < 4) return null;

  // Tolerate JSON paste/upload too
  if (cleaned.startsWith('{') && cleaned.endsWith('}')) {
    try {
      const obj = JSON.parse(cleaned) as Record<string, unknown>;
      const bio =
        typeof obj.bio === 'string'
          ? obj.bio
          : typeof obj.userBio === 'string'
            ? obj.userBio
            : typeof obj.summary === 'string'
              ? obj.summary
              : '';
      const displayName =
        typeof obj.displayName === 'string'
          ? obj.displayName
          : typeof obj.name === 'string'
            ? obj.name
            : undefined;
      const preferences = Array.isArray(obj.preferences)
        ? obj.preferences.filter((x): x is string => typeof x === 'string' && x.trim().length >= 2).slice(0, 4)
        : [];
      const boundaries = Array.isArray(obj.boundaries)
        ? obj.boundaries.filter((x): x is string => typeof x === 'string' && x.trim().length >= 2).slice(0, 4)
        : [];
      if (bio.trim()) {
        return { displayName, bio: bio.trim().slice(0, 120), preferences, boundaries };
      }
    } catch {
      // fall back to text parser
    }
  }

  const lines = cleaned
    .split('\n')
    .map((l) => l.replace(/^[#>*\-\s]+/, '').trim())
    .filter(Boolean);

  const displayName = extractField(lines, /^(?:称呼|姓名|名字|我是)[：:]\s*(.+)$/);
  const bioExplicit = extractField(
    lines,
    /^(?:一句话介绍(?:（[^）]*）)?|简介|背景|我在做什么)[：:]\s*(.+)$/,
  );
  const prefRaw = extractField(
    lines,
    /^(?:希望结识的人(?:与硬条件)?|想找|偏好|目标人选)[：:]\s*(.+)$/,
  );
  const boundRaw = extractField(
    lines,
    /^(?:沟通底线(?:（[^）]*）)?|底线|红线|排除)[：:]\s*(.+)$/,
  );

  const fallbackBio =
    bioExplicit ||
    lines
      .filter((l) => !/^(?:称呼|希望结识|沟通底线|好的|当然|以下是)/.test(l))
      .join(' ')
      .slice(0, 120);

  if (!fallbackBio || fallbackBio.length < 3) return null;

  return {
    displayName: displayName ? displayName.slice(0, 24) : undefined,
    bio: fallbackBio.slice(0, 120),
    preferences: splitCleanItems(prefRaw),
    boundaries: splitCleanItems(boundRaw),
  };
}

export const AIProfileImporter: React.FC<AIProfileImporterProps> = ({
  compact = false,
  onApplyProfile,
  onNotify,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [parseError, setParseError] = useState('');

  const handleCopyInstruction = async () => {
    const ok = await copyTextWithFallback(AI_INTRO_INSTRUCTION);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
      onNotify?.('已复制提问口令，粘贴发给 ChatGPT 或 Claude 即可');
    } else {
      onNotify?.('请手动复制提问口令');
    }
  };

  const handleApply = () => {
    setParseError('');
    const parsed = parseAiImportedText(pasteText);
    if (!parsed) {
      setParseError('未能识别有效简介，请直接粘贴 AI 生成的自我介绍内容（至少 4 个字）');
      return;
    }
    onApplyProfile(parsed);
    setExpanded(false);
    setPasteText('');
    onNotify?.('已从外部 AI 导入你的背景与规则');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200 * 1024) {
      setParseError('文件过大，请选择 200KB 以内的文本或备份文件');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (content) {
        setPasteText(content.slice(0, 4000));
        setParseError('');
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className={`lc4-ai-import-box ${compact ? 'is-compact' : ''}`}>
      <div className="lc4-ai-import-head">
        <div className="lc4-ai-import-copy">
          <strong>让 ChatGPT / Claude 快速介绍你</strong>
          <span>不用从零手写，直接把你常用 AI 懂你的背景一键同步给分身</span>
        </div>
        <button
          type="button"
          className="lc4-mini-pill-btn"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? '收起' : '一键导入'}
        </button>
      </div>

      {expanded && (
        <div className="lc4-ai-import-body">
          <div className="lc4-ai-import-step">
            <span className="lc4-step-num">01</span>
            <span>把提问口令发给你的 ChatGPT 或 Claude</span>
            <button
              type="button"
              className={`lc4-mini-pill-btn ${copied ? 'is-accent' : ''}`}
              onClick={() => void handleCopyInstruction()}
            >
              {copied ? '已复制口令' : '复制提问口令'}
            </button>
          </div>

          <div className="lc4-ai-import-step is-col">
            <div className="lc4-ai-import-step-top">
              <span className="lc4-step-num">02</span>
              <span>粘贴 AI 回复内容（或导入 .md / .json）</span>
              <label className="lc4-file-upload-link">
                <span>选文件</span>
                <input
                  type="file"
                  accept=".txt,.md,.json,text/plain,application/json"
                  onChange={handleFileUpload}
                  className="lc4-sr-only"
                />
              </label>
            </div>
            <textarea
              className="lc4-ai-import-textarea"
              rows={3}
              maxLength={2000}
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value);
                if (parseError) setParseError('');
              }}
              placeholder="粘贴 ChatGPT / Claude 生成的自我介绍，我会自动提取简介、偏好与底线…"
              aria-label="粘贴外部 AI 生成的自我介绍"
            />
            {parseError && <p className="lc4-field-err">{parseError}</p>}
            <div className="lc4-ai-import-actions">
              <button
                type="button"
                className="lc4-mini-pill-btn is-accent"
                disabled={!pasteText.trim()}
                onClick={handleApply}
              >
                识别并填入分身画像
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
