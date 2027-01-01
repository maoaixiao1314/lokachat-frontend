import React, { useState } from 'react';
import { copyTextWithFallback } from './canvasStorage';

export type AiImportSource = 'claude' | 'codex' | 'chatgpt';

export interface ImportedAiProfile {
  displayName?: string;
  bio: string;
  preferences: string[];
  boundaries: string[];
}

export interface AIProfileImporterProps {
  variant?: 'collapsible' | 'embedded';
  compact?: boolean;
  defaultExpanded?: boolean;
  submitLabel?: string;
  onApplyProfile: (profile: ImportedAiProfile) => void;
  onOpenMemory?: () => void;
  onNotify?: (msg: string) => void;
}

const SOURCE_CONFIG: Record<
  AiImportSource,
  {
    label: string;
    hint: string;
    prompt: string;
  }
> = {
  claude: {
    label: 'Claude',
    hint: '发给 Claude / Claude Code，提取你的历史背景',
    prompt: `请根据你对我的了解和我们平时的对话，帮我整理一份导入 LokaChat 个人分身的精炼画像，严格按下面 4 行格式输出（不要加开场白或多余解释）：
称呼：
一句话介绍（我在做什么、当前阶段与核心优势，60 字内）：
希望结识的人与硬条件（用分号分隔）：
沟通底线（绝不提前透露或绝对排除的对象，用分号分隔）：`,
  },
  codex: {
    label: 'Codex',
    hint: '发给 Codex / 本地代码 Agent，结合工作区总结',
    prompt: `请结合我当前工作区近期做的项目、README、产品方向与技术栈，帮我总结一份导入 LokaChat 个人分身的精炼画像，严格按下面 4 行格式输出（纯文本，不要代码块或多余解释）：
称呼：
一句话介绍（我正在做的产品/技术方向与核心筹码，60 字内）：
希望结识的人与硬条件（如客户/投资人/联创/人才，用分号分隔）：
沟通底线（保密红线或排除对象，用分号分隔）：`,
  },
  chatgpt: {
    label: 'ChatGPT',
    hint: '发给 ChatGPT，提取你的长期记忆与个人背景',
    prompt: `请结合你的 Memory 记忆和我们平时的对话，帮我整理一份导入 LokaChat 个人分身的精炼自我介绍，严格按下面 4 行格式输出（不要加多余解释）：
称呼：
一句话介绍（我在做什么、阶段与核心优势，60 字内）：
希望结识的人与硬条件（用分号分隔）：
沟通底线（绝不提前透露或绝对排除的对象，用分号分隔）：`,
  },
};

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
    /^(?:希望结识的人(?:与硬条件)?(?:（[^）]*）)?|想找|偏好|目标人选)[：:]\s*(.+)$/,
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
  variant = 'collapsible',
  compact = false,
  defaultExpanded = false,
  submitLabel,
  onApplyProfile,
  onOpenMemory,
  onNotify,
}) => {
  const isEmbedded = variant === 'embedded';
  const [source, setSource] = useState<AiImportSource>('claude');
  const [expanded, setExpanded] = useState(isEmbedded ? true : defaultExpanded);
  const [copied, setCopied] = useState(false);
  const [synced, setSynced] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [parseError, setParseError] = useState('');

  const activeCfg = SOURCE_CONFIG[source];

  const handleCopyInstruction = async () => {
    const ok = await copyTextWithFallback(activeCfg.prompt);
    if (ok) {
      setCopied(true);
      setExpanded(true);
      window.setTimeout(() => setCopied(false), 1800);
      onNotify?.(`已复制 ${activeCfg.label} 指令，发给它后把 4 行结果贴回来`);
    } else {
      onNotify?.('请手动复制指令内容');
    }
  };

  const handleApply = () => {
    setParseError('');
    const parsed = parseAiImportedText(pasteText);
    if (!parsed) {
      setParseError('未识别到有效简介，请粘贴 AI 回复的 4 行结果（至少 4 个字）');
      return;
    }
    onApplyProfile(parsed);
    setSynced(true);
    if (!isEmbedded) setExpanded(false);
    setPasteText('');
    onNotify?.(`已从 ${activeCfg.label} 同步个人画像`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200 * 1024) {
      setParseError('文件过大，请选择 200KB 以内的文本或 Markdown 文件');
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

  /* ── Embedded Mode: Zero Nested Card, Zero Double Collapse, Single-Screen Fit ── */
  if (isEmbedded) {
    return (
      <div className="lc4-ai-embedded">
        <div className="lc4-ai-source-bar">
          <div className="lc4-ai-source-tabs" role="tablist" aria-label="选择 AI 助手">
            {(['claude', 'codex', 'chatgpt'] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={source === id}
                className={`lc4-ai-source-pill ${source === id ? 'is-active' : ''}`}
                onClick={() => {
                  setSource(id);
                  setCopied(false);
                }}
              >
                {SOURCE_CONFIG[id].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`lc4-mini-pill-btn ${copied ? 'is-accent' : ''}`}
            onClick={() => void handleCopyInstruction()}
          >
            {copied ? '已复制指令 ✓' : '复制指令'}
          </button>
        </div>

        <p className="lc4-ai-embedded-hint">
          {activeCfg.hint}，再把生成的 4 行结果贴在下方。
        </p>

        <div className="lc4-ai-import-step is-col">
          <div className="lc4-ai-import-step-top">
            <span>粘贴 {activeCfg.label} 回复</span>
            <label className="lc4-file-upload-link">
              <span>导入文件</span>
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
            rows={4}
            maxLength={2000}
            value={pasteText}
            onChange={(e) => {
              setPasteText(e.target.value);
              if (parseError) setParseError('');
            }}
            placeholder={`把 ${activeCfg.label} 回复的 4 行结果贴在这里，自动提取称呼、简介、偏好与底线…`}
            aria-label="粘贴外部 AI 生成的自我介绍"
          />
          {parseError && <p className="lc4-field-err">{parseError}</p>}
        </div>

        <button
          type="button"
          className="lc4-muse-primary-btn is-full"
          disabled={!pasteText.trim()}
          onClick={handleApply}
        >
          {submitLabel || '识别并导入 →'}
        </button>
      </div>
    );
  }

  /* ── Collapsible Mode (ConnectDrawer) ── */
  return (
    <div className={`lc4-ai-import-box ${compact ? 'is-compact' : ''}`}>
      <div className="lc4-ai-import-head">
        <div className="lc4-ai-import-copy">
          <strong>从 Claude / Codex / ChatGPT 导入画像</strong>
          <span>复制指令让最懂你的 AI 总结，结果贴回即同步</span>
        </div>
        <button
          type="button"
          className="lc4-ai-toggle-link"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? '收起' : '粘贴 ›'}
        </button>
      </div>

      <div className="lc4-ai-source-bar">
        <div className="lc4-ai-source-tabs" role="tablist" aria-label="选择 AI 助手">
          {(['claude', 'codex', 'chatgpt'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={source === id}
              className={`lc4-ai-source-pill ${source === id ? 'is-active' : ''}`}
              onClick={() => {
                setSource(id);
                setCopied(false);
              }}
            >
              {SOURCE_CONFIG[id].label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`lc4-mini-pill-btn ${copied ? 'is-accent' : ''}`}
          onClick={() => void handleCopyInstruction()}
        >
          {copied ? `已复制 ✓` : `复制指令`}
        </button>
      </div>

      {synced && !expanded && (
        <div className="lc4-ob-imported-badge is-row">
          <span>已同步到分身记忆</span>
          {onOpenMemory && (
            <button type="button" className="lc4-imported-view-link" onClick={onOpenMemory}>
              查看 ›
            </button>
          )}
        </div>
      )}

      {expanded && (
        <div className="lc4-ai-import-body">
          <div className="lc4-ai-import-step is-col">
            <div className="lc4-ai-import-step-top">
              <span>粘贴 {activeCfg.label} 回复</span>
              <label className="lc4-file-upload-link">
                <span>导入文件</span>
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
              placeholder={`粘贴 ${activeCfg.label} 生成的 4 行结果…`}
              aria-label="粘贴外部 AI 生成的自我介绍"
            />
            {parseError && <p className="lc4-field-err">{parseError}</p>}
            <div className="lc4-ai-import-actions">
              <button
                type="button"
                className="lc4-ai-submit-btn"
                disabled={!pasteText.trim()}
                onClick={handleApply}
              >
                {submitLabel || '识别并同步'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
