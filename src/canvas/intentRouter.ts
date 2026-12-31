import {
  classifyMemoryRule,
  detectScenarioKey,
  type ScenarioKey,
  type TwinToneStyle,
} from './canvasApi';

export type RoutedIntent =
  | { type: 'recall_memory' }
  | { type: 'forget_memory'; targetKeyword: string; isLastRequest: boolean }
  | { type: 'pause_matching'; pause: boolean; oneWeek?: boolean }
  | { type: 'set_weekly_cap'; cap: 1 | 3 | 5 }
  | { type: 'open_panel'; panel: 'matching' | 'history' | 'memory' | 'connect' | 'onboarding' }
  | { type: 'update_bio'; bio: string }
  | { type: 'change_tone'; tone: TwinToneStyle | null }
  | { type: 'set_boundary'; rule: string; alsoRerunNext: boolean }
  | { type: 'remember_preference'; rule: string; alsoRerunNext: boolean }
  | {
      type: 'mission_followup';
      action: 'approve' | 'next' | 'refine';
      deltaText?: string;
    }
  | {
      type: 'find_people';
      prompt: string;
      category: ScenarioKey;
    }
  | { type: 'clarify'; raw: string };

const PAUSE_MATCHING_RE = /(暂停(匹配|找人|引荐|外联)|先别推|这周太忙.*别推|停止匹配|休眠)/;
const RESUME_MATCHING_RE = /(恢复(匹配|找人|引荐|外联)|继续匹配|开启匹配|唤醒分身)/;
const WEEKLY_CAP_RE = /(?:每周|一周).*?(?:最多|上限|改到|设成|只推|推).*?([1-5一二两三四五])\s*(?:位|个|人|封)/;
const OPEN_PANEL_RE =
  /^(请)?(帮我)?(打开|看看|查看|进入|重开|重新)\s*(找人设置|匹配设置|设置|引荐记录|历史引荐|引荐历史|记忆|连接|渠道|唤醒引导|新手引导|校准引导|重新引导|引导)/;

const RECALL_RE =
  /(你记住.*什么|记住我什么|看下?记忆|我的(记忆|底线|偏好|人设|背景)|你知道我什么|记住了吗|给我看记忆)/;
const FORGET_PREFIX_RE = /^(请)?(帮我)?(忘掉|忘记|删掉|删除|去掉|移除|清除|取消记忆)\s*[：:，,]?\s*/;
const BIO_PREFIX_RE =
  /^(更新.*?(背景|简介|人设|身份)|我现在(在做|改做)|我目前在做|我改做|我的背景是|我是做|我在做|介绍一下我)\s*[：:，,]?\s*/;
const TONE_CONTEXT_RE =
  /(风格|语气|口吻|说话方式|聊得?更|换.*?(一点|风格|语气)|直接干练|温和开放|严谨务实)/;
const EXPLICIT_BOUNDARY_PREFIX_RE =
  /^(请)?(帮我)?(设定?底线|加条?底线|设红线|红线|底线)\s*[：:，,]?\s*/;
const STRONG_BOUNDARY_RE =
  /(绝不|绝对不|千万别|禁止|红线|底线|别提|别推|不推|不要透露|不能报|不接受|排除|屏蔽|不要报估值|不提前报)/;
const EXPLICIT_REMEMBER_PREFIX_RE =
  /^(请)?(帮我)?(记住|记一下|记下来|偏好|规矩|规则)\s*[：:，,]?\s*/;

const APPROVE_PHRASE_RE =
  /^(就这位|就他|就她|点头|同意|批准|发引荐|发引荐信|可以引荐|可以发引荐信|行[，,]?发|批准引荐|(?:就这位|就他|就她)[，,\s]*可以发引荐信?)$/;
const NEXT_PHRASE_RE =
  /^(换一位|换一个|换人|下一位|跳过|看下一位|再找一位|再找下一位|再换一位|pass)$/i;
const REFINE_PREFIX_RE =
  /^(收紧|缩小|限定|补充|只看|只要|优先看|优先|别找|不要.{1,10}的|换成|改成|再加个条件)/;
const SWITCH_TOPIC_FIND_RE = /(帮我找|想认识|引荐|换找|换成找|改找|改成找)/;
const COMPOUND_RERUN_RE = /[，,、\s]*(换一位|换人|重筛|重新筛|再筛一位|重新找)[。！!？?吧了啊呀啦]*$/;

const FIND_VERBS_OR_ROLES_RE =
  /(帮我找|帮我认识|找一|找个|找位|想认识|引荐|换找|换成找|改找|改成找|领投|投资人|项目|标的|创始人|融资|天使|vc|gp|lp|基金|客户|企业买方|买方|渠道|采购|bd|人才|工程师|cto|架构师|招聘|简历|联合创始人|联创|搭档|合伙人|并购|收购|卖公司|退出|现金流|专家|操盘手|顾问|供应链|量产|决策人|co-?founder|founder|investor|advisor|engineer|looking\s+for)/i;

const BIO_SIGNAL_RE = /(evt|dvt|量产|天使轮|pre-a|a\s*轮|b\s*轮|创业|研发|硬件团队|商业化)/i;
const GREETING_OR_CANCEL_RE =
  /^(你好|嗨|hi|hello|在吗|先不找|不用了|算了|没事|谢谢|好的|ok|okay|测试|test|不需要|不想找|不考虑|没兴趣|我不找了|暂时不用|暂不需要|不用找了|先不用)$/i;

function stripTailParticles(raw: string): string {
  return raw
    .trim()
    .replace(/[。！!？?；;，,\s]+$/g, '')
    .replace(/(吧|了|啊|呀|啦|呗|哦)+(?=[，,；;\s])/g, '')
    .replace(/(吧|了|啊|呀|啦|呗|哦)+$/g, '')
    .replace(/[。！!？?；;，,\s]+$/g, '')
    .trim();
}

function countMeaningfulChars(raw: string): number {
  const matches = raw.match(/[\p{L}\p{N}]/gu);
  return matches ? matches.length : 0;
}

export function normalizeRuleText(raw: string): string {
  return raw
    .replace(EXPLICIT_BOUNDARY_PREFIX_RE, '')
    .replace(EXPLICIT_REMEMBER_PREFIX_RE, '')
    .replace(COMPOUND_RERUN_RE, '')
    .replace(/^[：:，,、\s]+/, '')
    .replace(/[。！!；;，,\s]+$/, '')
    .trim();
}

export function normalizeCompareKey(raw: string): string {
  return raw.toLowerCase().replace(/[\s，,。！!？?：:；;、"'「」『』（）()]/g, '');
}

export interface RouteIntentOptions {
  hasActiveMission: boolean;
  activeMissionPhase?: 'loading' | 'chatting' | 'sentinel' | 'waiting_peer' | 'outreach' | 'confirmed' | 'skipped';
  explicitCategory?: ScenarioKey | null;
  fromHorizon?: boolean;
}

export function routeCanvasIntent(rawInput: string, opts: RouteIntentOptions): RoutedIntent {
  const text = rawInput.trim();
  if (!text || countMeaningfulChars(text) < 2) return { type: 'clarify', raw: text };

  const stripped = stripTailParticles(text);

  // Priority 1: Recall memory
  if (RECALL_RE.test(text)) {
    return { type: 'recall_memory' };
  }

  // Priority 2: Forget memory
  if (FORGET_PREFIX_RE.test(text)) {
    const rest = stripTailParticles(text.replace(FORGET_PREFIX_RE, ''));
    const isLastRequest = /^(上一条|刚才那条|最后一条|最近那条|刚才的|上一句)$/.test(rest);
    const cleanedTarget = rest.replace(/^(关于|这条|那条|那句|刚才记的)/, '').trim();
    return {
      type: 'forget_memory',
      targetKeyword: isLastRequest ? '' : cleanedTarget,
      isLastRequest,
    };
  }

  // Priority 2.5: Natural-language matching settings & panel commands (Boardy × Muse sync!)
  if (PAUSE_MATCHING_RE.test(text) && !RESUME_MATCHING_RE.test(text)) {
    const oneWeek = /(一周|1\s*周|这周|7\s*天)/.test(text);
    return { type: 'pause_matching', pause: true, oneWeek };
  }
  if (RESUME_MATCHING_RE.test(text) && text.length <= 16) {
    return { type: 'pause_matching', pause: false };
  }
  const capMatch = text.match(WEEKLY_CAP_RE);
  if (capMatch) {
    const rawNum = capMatch[1];
    const parsedNum =
      rawNum === '1' || rawNum === '一'
        ? 1
        : rawNum === '5' || rawNum === '五' || rawNum === '4' || rawNum === '四'
          ? 5
          : 3;
    return { type: 'set_weekly_cap', cap: parsedNum };
  }
  const panelMatch = text.match(OPEN_PANEL_RE);
  if (panelMatch) {
    const target = panelMatch[4] || '';
    if (/(引荐记录|历史引荐|引荐历史)/.test(target)) return { type: 'open_panel', panel: 'history' };
    if (/(引导|校准)/.test(target)) return { type: 'open_panel', panel: 'onboarding' };
    if (/(连接|渠道)/.test(target)) return { type: 'open_panel', panel: 'connect' };
    if (/记忆/.test(target)) return { type: 'open_panel', panel: 'memory' };
    return { type: 'open_panel', panel: 'matching' };
  }

  // Priority 3: Update user bio (ONLY when NOT also asking to find people!)
  const containsFindAsk =
    /(帮我找|帮我认识|想找|需要找|寻找|找人|想认识|找一|找个|找位|引荐|looking\s+for)/i.test(text);
  if (
    !containsFindAsk &&
    (BIO_PREFIX_RE.test(text) ||
      (!opts.explicitCategory &&
        !FIND_VERBS_OR_ROLES_RE.test(text) &&
        !STRONG_BOUNDARY_RE.test(text) &&
        !EXPLICIT_REMEMBER_PREFIX_RE.test(text) &&
        BIO_SIGNAL_RE.test(text) &&
        text.length >= 6))
  ) {
    const bio = text.replace(BIO_PREFIX_RE, '').replace(/[。！!]$/, '').trim();
    if (countMeaningfulChars(bio) >= 2) {
      return { type: 'update_bio', bio };
    }
  }

  // Priority 4: Change communication tone style (never hijack explicit remember/boundary!)
  const hasRulePrefix = EXPLICIT_BOUNDARY_PREFIX_RE.test(text) || EXPLICIT_REMEMBER_PREFIX_RE.test(text);
  if (!hasRulePrefix && TONE_CONTEXT_RE.test(text) && !FIND_VERBS_OR_ROLES_RE.test(text)) {
    if (/(温和|开放|委婉)/.test(text)) return { type: 'change_tone', tone: 'warm' };
    if (/(严谨|务实|谨慎)/.test(text)) return { type: 'change_tone', tone: 'rigorous' };
    if (/(直接|干练|简洁|利落)/.test(text)) return { type: 'change_tone', tone: 'direct' };
    return { type: 'change_tone', tone: null };
  }

  // Priority 5 & 6: Explicit boundary or preference rule (supports compound "记住别推中介，换一位！")
  const alsoRerunNext = opts.hasActiveMission && COMPOUND_RERUN_RE.test(text);
  const explicitBoundary = EXPLICIT_BOUNDARY_PREFIX_RE.test(text);
  const explicitRemember = EXPLICIT_REMEMBER_PREFIX_RE.test(text);

  if (explicitBoundary || explicitRemember) {
    const rule = normalizeRuleText(text);
    if (countMeaningfulChars(rule) < 2) {
      return { type: 'clarify', raw: text };
    }
    const kind = explicitBoundary ? 'boundary' : classifyMemoryRule(rule);
    if (kind === 'boundary') {
      return { type: 'set_boundary', rule, alsoRerunNext };
    }
    return { type: 'remember_preference', rule, alsoRerunNext };
  }

  // Strong standalone boundary ONLY when NOT asking to find people (e.g. "千万别找FA，帮我找早期VC" -> find_people!)
  if (STRONG_BOUNDARY_RE.test(text) && !containsFindAsk && !SWITCH_TOPIC_FIND_RE.test(text)) {
    const rule = normalizeRuleText(text);
    if (countMeaningfulChars(rule) >= 2) {
      return { type: 'set_boundary', rule, alsoRerunNext };
    }
  }

  // Priority 7: Active mission follow-up (stripped of trailing punctuation & oral particles!)
  if (opts.hasActiveMission && !opts.explicitCategory) {
    if (opts.activeMissionPhase === 'sentinel' && APPROVE_PHRASE_RE.test(stripped)) {
      return { type: 'mission_followup', action: 'approve' };
    }
    if (NEXT_PHRASE_RE.test(stripped)) {
      return { type: 'mission_followup', action: 'next' };
    }
    if (REFINE_PREFIX_RE.test(stripped) && !SWITCH_TOPIC_FIND_RE.test(stripped)) {
      return { type: 'mission_followup', action: 'refine', deltaText: text };
    }
  }

  // Priority 8: Full 6-category Boardy people-finding
  if (opts.explicitCategory) {
    return {
      type: 'find_people',
      prompt: text,
      category: opts.explicitCategory,
    };
  }

  if (FIND_VERBS_OR_ROLES_RE.test(text)) {
    return {
      type: 'find_people',
      prompt: text,
      category: detectScenarioKey(text),
    };
  }

  // On Horizon with a clean person description (exclude greetings, negations, questions)
  if (
    opts.fromHorizon &&
    countMeaningfulChars(stripped) >= 3 &&
    !/[？?吗呢]$/.test(text) &&
    !GREETING_OR_CANCEL_RE.test(stripped) &&
    !/^(先不|不用|不要|别|不想|不需要|不考虑|没兴趣|我不找|暂时不|暂不)/.test(stripped)
  ) {
    return {
      type: 'find_people',
      prompt: `我想认识${text}`,
      category: detectScenarioKey(text),
    };
  }

  // Safe clarify fallback — NEVER silently pollute memory!
  return { type: 'clarify', raw: text };
}
