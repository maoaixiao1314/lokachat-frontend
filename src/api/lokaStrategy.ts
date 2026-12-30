/**
 * lokaStrategy.ts — Akasha LokaChat 1.0 Strategic Engine
 *
 * Implements the 3 core leaps with hybrid backend-first + deterministic local fallback:
 *  1. AI-Guessed Intent Card + One-at-a-Time Axiom Interventions (7 categories + every-5th Far Direction)
 *     + 5-Person Calibration Trial (Understand Score >= 4/5).
 *  2. Multiplicative Scoring (Fit × Path × Timing, 0–27 with 0 = Disqualified)
 *     + Playbook Cards (strictly showing "Too uncertain — your call" when outcomes < 3)
 *     + Immutable Prediction & Outcome Bet Ledger (Brier score, Slow Human vs Fast AI clocks).
 *  3. Invite-Only Reception Page (?reception=<token>) + Versioned Approved Materials Vault
 *     with strict non-fabrication red-line escalation guardrail + Guest 1-Minute Mini-Twin claim.
 */

import {
  getPlatformBase,
  setLastBackendReachable,
  shouldSkipBackendCalls,
  type PlatformPerson,
} from './platform';

// ============================================================================
// Storage Keys
// ============================================================================

export const INTENT_CARD_STORAGE_KEY = 'loka.web.intent_card.v1';
export const CALIBRATION_STORAGE_KEY = 'loka.web.calibration.v1';
export const BET_LEDGER_STORAGE_KEY = 'loka.web.bet_ledger.v1';
export const APPROVED_MATERIALS_STORAGE_KEY = 'loka.web.approved_materials.v1';
export const RECEPTION_LINKS_STORAGE_KEY = 'loka.web.reception_links.v1';

// ============================================================================
// Permanent Red-Line Boundaries (Non-Negotiable)
// ============================================================================

export const PERMANENT_RED_LINES = [
  'Never auto-send a first cold email or outreach message — you or your connector send the first word.',
  'Never quote valuations, pricing, equity terms, or make binding commercial promises.',
  'Never sign agreements, move funds, or accept commitments on your behalf.',
  'Never pretend to be human — every invited guest sees a mandatory AI disclosure banner.',
] as const;

const RED_LINE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'valuation or pricing',
    regex: /\b(valuation|price|pricing|quote|post[- ]?money|pre[- ]?money|cap|discount|arr multiple)\b|(?:估值|定价|报价|价格|折扣)/i,
  },
  {
    label: 'terms or equity',
    regex: /\b(term sheet|terms|equity|cap table|safe|convertible|pro[- ]?rata|board seat|liquidation|allocation|check size guarantee)\b|(?:条款|股权|融资条款|期权|份额|董事会席位)/i,
  },
  {
    label: 'binding promises or commitments',
    regex: /\b(guarantee|promise|offer|commit|commitment|binding|sign|contract|agreement|legal|nda|exclusiv|wire|payment|pay|escrow)\b|(?:承诺|保证|签约|合同|协议|保密协议|打款|付款|排他)/i,
  },
];

// ============================================================================
// Capability 1 Types: Intent Card + Axiom Interventions + 5-Person Calibration
// ============================================================================

export type InterventionCategory =
  | 'change_person'
  | 'change_order'
  | 'change_terms'
  | 'change_story'
  | 'change_goal'
  | 'change_timing'
  | 'give_first';

export interface IntentCard {
  id: string;
  want: string;
  forWhom: string;
  successLooksLike: string;
  avoid: string;
  leversToMove: string[];
  timeline: string;
  budgetTier: string;
  version: number;
}

export interface InterventionPoint {
  id: string;
  category: InterventionCategory;
  categoryLabel: string;
  whereToMove: string;
  whatChanges: string;
  cost: string;
  wrongIf: string;
  targetField: 'want' | 'forWhom' | 'successLooksLike' | 'avoid' | 'leversToMove' | 'timeline';
  suggestedPatch: string;
  evidenceBasis: string;
  isFarDirection?: boolean;
}

export type CalibrationRejectReason = 'Wrong stage' | 'Wrong sector' | 'No path' | 'Already know';

export interface CalibrationVerdict {
  candidateKey: string;
  candidateName: string;
  candidateOrg: string;
  verdict: 'right' | 'wrong';
  reason?: CalibrationRejectReason;
  isWildcard?: boolean;
}

export interface CalibrationTrialResult {
  intentId: string;
  verdicts: CalibrationVerdict[];
  agreedCount: number;
  totalCount: number;
  understandScore: number; // 0-100
  passed: boolean; // agreedCount >= 4
  savedAt: string;
}

// ============================================================================
// Capability 2 Types: Fit × Path × Timing + Playbook Cards + Bet Ledger
// ============================================================================

export type ScoreDigit = 0 | 1 | 2 | 3;

export interface FitPathTimingScore {
  fit: {
    score: ScoreDigit;
    evidence: string;
    sourcesCount: number;
  };
  path: {
    score: ScoreDigit;
    evidence: string;
    hops: number;
  };
  timing: {
    score: ScoreDigit;
    evidence: string;
  };
  product: number; // 0-27 strictly fit * path * timing
  tieBreaker?: number; // 0-100 dynamic relevance & approach tie-breaker
  gates: {
    hardConstraintsPassed: boolean;
    independentSourcesCount: number;
    dedupClear: boolean;
  };
}

export interface PlaybookCard {
  id: string;
  strategyType: 'warm_connector' | 'give_first' | 'reception_invite' | 'direct_artifact';
  title: string;
  probabilityPct: number;
  probabilityRange: [number, number] | null;
  outcomesBasisCount: number;
  uncertainLabel?: string;
  expectedValueUsd: number;
  expectedValueLabel: string;
  expectedWeightedUsd: number;
  downside: string;
  firstMessageSkeleton: string;
  boostLever: string;
  checkInDate: string;
  trustLevelRequired: 'say' | 'lend' | 'give';
  violatesBoundary?: boolean;
}

export type OutcomeStage =
  | 'met'
  | 'second_meeting'
  | 'written_intent'
  | 'wired'
  | 'no_response'
  | 'declined';

export type OutcomeReason = 'price' | 'trust' | 'timing' | 'other';

export interface LockedBet {
  betId: string;
  intentId: string;
  intentTitle: string;
  candidateKey: string;
  candidateName: string;
  candidateOrg: string;
  playbookId: string;
  playbookTitle: string;
  lockedProbPct: number;
  lockedProbRange: [number, number] | null;
  outcomesBasisCount: number;
  uncertainLabel?: string;
  expectedValueUsd: number;
  checkInDate: string;
  factsSnapshot: {
    fit: ScoreDigit;
    path: ScoreDigit;
    timing: ScoreDigit;
    product: number;
  };
  clockType: 'slow_human' | 'fast_ai';
  outcomeStage?: OutcomeStage;
  outcomeReason?: OutcomeReason;
  actorType?: 'human' | 'their_ai';
  auditorName?: string;
  outcomeNote?: string;
  lockedAt: string;
  settledAt?: string;
}

export interface LedgerCalibrationStats {
  totalBets: number;
  settledCount: number;
  metCount: number;
  avgLockedProb: number | null;
  actualHitRate: number | null;
  brierScore: number | null;
  fastClockCount: number;
  slowClockCount: number;
}

// ============================================================================
// Capability 3 Types: Approved Materials Vault + Invite-Only Reception
// ============================================================================

export interface ApprovedMaterialItem {
  id: string;
  topic: string;
  approvedAnswer: string;
  sourceRef: string;
  updatedAt: string;
}

export interface ApprovedMaterialsVault {
  version: number;
  items: ApprovedMaterialItem[];
  updatedAt: string;
}

export interface ReceptionMessage {
  id: string;
  role: 'guest' | 'twin' | 'owner';
  text: string;
  sourceCitation?: string;
  escalatedToOwner?: boolean;
  createdAt: string;
}

export interface ClaimedMiniTwin {
  focus: string;
  avoid: string;
  meetingPreference: string;
  claimedAt: string;
}

export type CounterpartyDecision = 'pending' | 'accepted' | 'declined';
export type CcIntroStatus = '' | 'sent_via_resend' | 'sent_via_smtp' | 'cc_draft_ready';

export interface ReceptionLink {
  token: string;
  ownerName: string;
  twinName: string;
  candidateKey: string;
  candidateName: string;
  candidateOrg: string;
  intentTitle: string;
  materialsVersion: number;
  active: boolean;
  messages: ReceptionMessage[];
  miniTwinClaimed?: ClaimedMiniTwin;
  createdAt: string;
  matchScore?: number;
  sharedHighlights?: string[];
  ownerEmail?: string;
  candidateEmail?: string;
  counterpartyDecision: CounterpartyDecision;
  counterpartyRespondedAt?: string;
  ccIntroSubject?: string;
  ccIntroBody?: string;
  ccIntroStatus?: CcIntroStatus;
}

// ============================================================================
// Smart Prose Clipping (Sentence-aware, Word-safe, Balanced Parens & Quotes)
// ============================================================================

export function smartClip(raw: string, maxLen: number): string {
  const clean = (raw || '').replace(/\s+/g, ' ').trim();
  if (!clean || maxLen <= 0) return '';
  if (clean.length <= maxLen) return clean;

  const isBalanced = (s: string): boolean => {
    const pairs: Record<string, string> = { '(': ')', '（': '）', '[': ']', '“': '”' };
    const closers = new Set(Object.values(pairs));
    const stack: string[] = [];
    let dq = 0;
    for (const ch of s) {
      if (ch === '"') {
        dq += 1;
      } else if (pairs[ch]) {
        stack.push(pairs[ch]);
      } else if (closers.has(ch)) {
        if (stack.length > 0 && stack[stack.length - 1] === ch) {
          stack.pop();
        }
      }
    }
    return stack.length === 0 && dq % 2 === 0;
  };

  // 1. Prefer a complete sentence ending cleanly within [45%, 100%] of maxLen
  const minSentenceLen = Math.max(16, Math.floor(maxLen * 0.45));
  const sentenceRegex = /[.!?。！？](?=\s|$)/g;
  let bestSentenceEnd = -1;
  let match: RegExpExecArray | null;
  while ((match = sentenceRegex.exec(clean)) !== null) {
    const endIdx = match.index + 1;
    if (endIdx > maxLen) break;
    if (endIdx >= minSentenceLen && isBalanced(clean.slice(0, endIdx))) {
      bestSentenceEnd = endIdx;
    }
  }
  if (bestSentenceEnd > 0) {
    return clean.slice(0, bestSentenceEnd).trim();
  }

  // 2. Cut within budget and back off to word boundary (never split mid-word)
  const budget = Math.max(12, maxLen - 1);
  let cut = clean.slice(0, budget);
  const nextChar = clean[budget] || '';
  if (nextChar && !/\s/.test(nextChar)) {
    const lastSpace = cut.lastIndexOf(' ');
    if (lastSpace >= Math.floor(budget * 0.4)) {
      cut = cut.slice(0, lastSpace);
    }
  }

  // 3. Remove any incomplete trailing hyphenated word (e.g. "for a high-")
  cut = cut.replace(/[\s,;:–—/&-]*\b[A-Za-z0-9]+-$/, '').trim();

  // 4. Balance unclosed parentheses, brackets, and quotes
  const findEarliestUnclosedIndex = (s: string): number => {
    const pairs: Record<string, string> = { '(': ')', '（': '）', '[': ']', '“': '”' };
    const closers = new Set(Object.values(pairs));
    const stack: Array<{ expected: string; idx: number }> = [];
    let lastDqIdx = -1;
    let dqCount = 0;

    for (let i = 0; i < s.length; i += 1) {
      const ch = s[i];
      if (ch === '"') {
        dqCount += 1;
        lastDqIdx = i;
      } else if (pairs[ch]) {
        stack.push({ expected: pairs[ch], idx: i });
      } else if (closers.has(ch)) {
        if (stack.length > 0 && stack[stack.length - 1].expected === ch) {
          stack.pop();
        }
      }
    }

    let earliest = stack.length > 0 ? stack[0].idx : -1;
    if (dqCount % 2 === 1 && lastDqIdx >= 0) {
      earliest = earliest === -1 ? lastDqIdx : Math.min(earliest, lastDqIdx);
    }
    return earliest;
  };

  let unclosedAt = findEarliestUnclosedIndex(cut);
  let guard = 0;
  const minPrefixBeforeParen = Math.min(10, Math.max(6, Math.floor(maxLen * 0.22)));
  while (unclosedAt !== -1 && guard < 6) {
    guard += 1;
    const before = cut.slice(0, unclosedAt).trim();
    if (before.length >= minPrefixBeforeParen) {
      cut = before;
    } else {
      cut = `${cut.slice(0, unclosedAt)}${cut.slice(unclosedAt + 1)}`.trim();
    }
    unclosedAt = findEarliestUnclosedIndex(cut);
  }

  // 5. Strip trailing punctuation, hyphens, and dangling short prepositions/articles
  cut = cut.replace(/[\s,;:–—/\\|&·(\[“"'…-]+$/g, '').trim();
  const trailingFiller =
    /\s+(?:a|an|the|for|of|to|in|on|at|with|and|or|by|as|from|that|which|who|whose)$/i;
  let fillerGuard = 0;
  while (trailingFiller.test(cut) && cut.length > 20 && fillerGuard < 3) {
    fillerGuard += 1;
    cut = cut.replace(trailingFiller, '').replace(/[\s,;:–—/\\|&·(\[“"'…-]+$/g, '').trim();
  }

  if (!cut) return `${clean.slice(0, budget).trim()}…`;
  if (/[.!?。！？…]$/.test(cut)) return cut;
  return `${cut}…`;
}

// ============================================================================
// Backend Helper (Graceful timeout + automatic standalone fallback)
// ============================================================================

async function postBackendJson<T>(path: string, body: unknown): Promise<T | null> {
  if (shouldSkipBackendCalls()) return null;
  const base = getPlatformBase();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3200);
  try {
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (
      contentType.includes('text/html') ||
      res.status === 404 ||
      res.status === 405 ||
      res.status === 502 ||
      res.status === 504
    ) {
      setLastBackendReachable(false);
      return null;
    }
    if (!res.ok) return null;
    const text = await res.text();
    const trimmed = text.trim().toLowerCase();
    if (!trimmed || trimmed.startsWith('<!doctype') || trimmed.startsWith('<html')) {
      setLastBackendReachable(false);
      return null;
    }
    try {
      const parsed = JSON.parse(text) as T;
      setLastBackendReachable(true);
      return parsed;
    } catch {
      setLastBackendReachable(false);
      return null;
    }
  } catch {
    setLastBackendReachable(false);
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function getBackendJson<T>(path: string): Promise<T | null> {
  if (shouldSkipBackendCalls()) return null;
  const base = getPlatformBase();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3200);
  try {
    const res = await fetch(`${base}${path}`, {
      method: 'GET',
      signal: controller.signal,
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (
      contentType.includes('text/html') ||
      res.status === 404 ||
      res.status === 405 ||
      res.status === 502 ||
      res.status === 504
    ) {
      setLastBackendReachable(false);
      return null;
    }
    if (!res.ok) return null;
    const text = await res.text();
    const trimmed = text.trim().toLowerCase();
    if (!trimmed || trimmed.startsWith('<!doctype') || trimmed.startsWith('<html')) {
      setLastBackendReachable(false);
      return null;
    }
    try {
      const parsed = JSON.parse(text) as T;
      setLastBackendReachable(true);
      return parsed;
    } catch {
      setLastBackendReachable(false);
      return null;
    }
  } catch {
    setLastBackendReachable(false);
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

// ============================================================================
// Capability 1: Intent Card + Axiom Interventions + 5-Person Calibration
// ============================================================================

export function buildDefaultIntentCard(seedQuery?: string): IntentCard {
  const clean = (seedQuery || '').trim();
  if (clean && /seed|investor|vc|fund|raise|capital/i.test(clean)) {
    return {
      id: `intent_${Date.now().toString(36)}`,
      want: clean,
      forWhom: 'Lead or high-conviction seed investors writing $100K–$500K checks in AI infrastructure',
      successLooksLike: '2 partner-level intro meetings with live diligence data room requests inside 14 days',
      avoid: 'Cold spray-and-pray decks, scout-only funds with no lead authority, non-technical generalists',
      leversToMove: ['Warm mutual founder path', 'Live product proof before deck'],
      timeline: 'Next 14 days',
      budgetTier: 'High-conviction ($100K–$500K)',
      version: 1,
    };
  }
  if (clean && /cto|engineer|cofounder|hiring|voice/i.test(clean)) {
    return {
      id: `intent_${Date.now().toString(36)}`,
      want: clean,
      forWhom: 'Founding-caliber technical leaders who have shipped real-time voice or agent infrastructure',
      successLooksLike: '1 technical working session leading to a paid 1-week architecture sprint',
      avoid: 'Recruiter middlemen, Big Tech managers without recent hands-on commits, agency contractors',
      leversToMove: ['Open-source commit overlap', 'Paid technical design trial'],
      timeline: 'Next 21 days',
      budgetTier: 'Founding equity + market comp',
      version: 1,
    };
  }
  return {
    id: `intent_${Date.now().toString(36)}`,
    want: clean || 'Meet 3 profitable B2B AI SaaS founders or seed investors for a high-signal strategic deal',
    forWhom: 'Hands-on founders ($50K+ MRR) or conviction investors actively backing AI workflows',
    successLooksLike: '3 warm double-opt-in meetings with clear mutual deal thesis within 14 days',
    avoid: 'Cold spam, unverified brokers, passive advisors with no current deal appetite',
    leversToMove: ['Give-first benchmark memo', 'Warm 1-hop mutual connector'],
    timeline: 'Next 14 days',
    budgetTier: '$100K–$500K deal scope',
    version: 1,
  };
}

export function loadIntentCard(): IntentCard {
  if (typeof window === 'undefined') return buildDefaultIntentCard();
  try {
    const raw = window.localStorage.getItem(INTENT_CARD_STORAGE_KEY);
    if (!raw) return buildDefaultIntentCard();
    const parsed = JSON.parse(raw) as Partial<IntentCard>;
    if (!parsed || typeof parsed.want !== 'string') return buildDefaultIntentCard();
    return {
      id: parsed.id || `intent_${Date.now().toString(36)}`,
      want: parsed.want,
      forWhom: parsed.forWhom || 'High-conviction founders and operators',
      successLooksLike: parsed.successLooksLike || '3 verified meetings with mutual fit in 14 days',
      avoid: parsed.avoid || 'Cold spam, unverified brokers, mismatched stage',
      leversToMove: Array.isArray(parsed.leversToMove) ? parsed.leversToMove : [],
      timeline: parsed.timeline || 'Next 14 days',
      budgetTier: parsed.budgetTier || '$100K–$500K deal scope',
      version: typeof parsed.version === 'number' && parsed.version >= 1 ? parsed.version : 1,
    };
  } catch {
    return buildDefaultIntentCard();
  }
}

export function saveIntentCard(card: IntentCard): IntentCard {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(INTENT_CARD_STORAGE_KEY, JSON.stringify(card));
    } catch {
      // ignore storage errors
    }
  }
  return card;
}

const AXIOM_LIBRARY: Array<
  Omit<InterventionPoint, 'id' | 'isFarDirection'> & { key: string; farDirectionVariant?: boolean }
> = [
  {
    key: 'give_first_memo',
    category: 'give_first',
    categoryLabel: 'Give First',
    whereToMove: 'Open with a 1-page benchmark or technical teardown tailored to their product before asking for a call.',
    whatChanges: 'Shifts response odds from cold ask (~6%) to reciprocal peer review (~28–38%) without spending social capital.',
    cost: '45 minutes of prep per top-3 target to craft a real, non-generic teardown.',
    wrongIf: 'The counterparty is strictly transactional and prefers a 3-bullet commercial offer immediately.',
    targetField: 'leversToMove',
    suggestedPatch: 'Lead with 1-page custom teardown before asking for calendar time',
    evidenceBasis: 'Reciprocity axiom · peer artifact opens 3.4× more replies than intro asks',
  },
  {
    key: 'change_person_operator',
    category: 'change_person',
    categoryLabel: 'Change Person',
    whereToMove: 'Target a recently exited operator-angel or VP Product instead of a crowded tier-1 GP.',
    whatChanges: 'Cuts calendar queue from 6 weeks to 72 hours and earns an internal champion who can forward upward.',
    cost: 'Smaller direct check or requires a second hop to reach the ultimate decision-maker.',
    wrongIf: 'You strictly need a single institutional lead signature within 10 days.',
    targetField: 'forWhom',
    suggestedPatch: 'Operator-angels & hands-on VPs who champion deals upward inside 72h',
    evidenceBasis: 'Path-compression axiom · 1-hop operators convert faster than congested GPs',
  },
  {
    key: 'change_order_reception',
    category: 'change_order',
    categoryLabel: 'Change Order',
    whereToMove: 'Send a private invite-only Reception link with verified metrics first, then book live call only after they ask.',
    whatChanges: 'Lets busy founders inspect approved facts asynchronously on their own clock before risking a 30-min slot.',
    cost: 'Requires keeping your Approved Materials Vault crisp and current (no fluff).',
    wrongIf: 'Your edge depends primarily on live charisma or whiteboard co-creation.',
    targetField: 'leversToMove',
    suggestedPatch: 'Share invite-only Reception brief before proposing a 20-min call',
    evidenceBasis: 'Async-trust axiom · pre-read consent filters out low-intent meetings',
  },
  {
    key: 'change_terms_pilot',
    category: 'change_terms',
    categoryLabel: 'Change Terms',
    whereToMove: 'Reframe the ask from an open-ended partnership to a bounded 14-day proof sprint with one measurable output.',
    whatChanges: 'Drops perceived downside near zero so cautious counterparties can say yes without committee sign-off.',
    cost: 'You absorb upfront scoping work and cap initial commitment size.',
    wrongIf: 'A tiny pilot cannot demonstrate your core differentiation.',
    targetField: 'successLooksLike',
    suggestedPatch: 'Bounded 14-day proof sprint with 1 measurable KPI before full commitment',
    evidenceBasis: 'Risk-reversal axiom · reversible first steps raise yes-rate 2.2×',
  },
  {
    key: 'change_timing_trigger',
    category: 'change_timing',
    categoryLabel: 'Change Timing',
    whereToMove: 'Restrict outreach strictly to people who shipped a release, hired a key role, or posted a thesis in the last 30 days.',
    whatChanges: 'Eliminates dormant profiles (Timing = 0) and anchors the opening line in live momentum.',
    cost: 'Shrinks eligible pool by ~65%, requiring tighter discipline.',
    wrongIf: 'Your ideal target operates in stealth with zero public digital footprint.',
    targetField: 'leversToMove',
    suggestedPatch: 'Require a <30-day public trigger (launch, hire, or post) before outreach',
    evidenceBasis: 'Multiplicative timing axiom · Timing = 0 zeroes total conversion',
  },
  {
    key: 'change_story_counter',
    category: 'change_story',
    categoryLabel: 'Change Story',
    whereToMove: 'Lead with the exact constraint you remove (hours or dollars lost today) instead of your AI architecture.',
    whatChanges: 'Separates your message from 95% of generic AI pitches hitting their inbox this week.',
    cost: 'Forces you to state one concrete, falsifiable number up front.',
    wrongIf: 'You are recruiting deep ML researchers who specifically care about model internals.',
    targetField: 'want',
    suggestedPatch: 'Anchor pitch on measurable bottleneck removed rather than AI stack',
    evidenceBasis: 'Contrast axiom · specific constraint beats category buzzwords',
  },
  {
    key: 'change_goal_far_direction',
    category: 'change_goal',
    categoryLabel: 'Change Goal',
    whereToMove: 'Instead of pitching directly, recruit 1 respected domain customer who already buys from your target.',
    whatChanges: 'Turns you from a cold vendor into a customer-pulled intro—flipping status and closing dynamics.',
    cost: 'Adds one extra step (~7 days) before touching your primary target.',
    wrongIf: 'You have an urgent hard deadline this week that cannot wait for a customer pull.',
    targetField: 'leversToMove',
    suggestedPatch: 'Win 1 mutual customer pull-intro to flip status dynamics (Far Direction)',
    evidenceBasis: 'Anti-echo-chamber Far Direction · indirect pull outperforms direct push in saturated markets',
    farDirectionVariant: true,
  },
  {
    key: 'change_person_far_adjacent',
    category: 'change_person',
    categoryLabel: 'Change Person',
    whereToMove: 'Step outside US/SF echo chambers and include profitable bootstrapped European or Asian AI founders.',
    whatChanges: 'Uncovers high-margin, under-pitched counterparties with 3× higher reply rates and lower valuation noise.',
    cost: 'Timezone coordination across +6 to +12 hours.',
    wrongIf: 'Regulatory or on-site presence strictly requires a single local metro.',
    targetField: 'forWhom',
    suggestedPatch: 'Include profitable global bootstrapped AI founders outside crowded SF networks',
    evidenceBasis: 'Anti-echo-chamber Far Direction · cross-cluster bridges hold higher untapped surplus',
    farDirectionVariant: true,
  },
];

const CATEGORY_LABELS: Record<InterventionCategory, string> = {
  change_person: 'Change Person',
  change_order: 'Change Order',
  change_terms: 'Change Terms',
  change_story: 'Change Story',
  change_goal: 'Change Goal',
  change_timing: 'Change Timing',
  give_first: 'Give First',
};

function mapBackendTargetField(raw: unknown): InterventionPoint['targetField'] {
  const f = String(raw || '').trim();
  if (
    f === 'want' ||
    f === 'forWhom' ||
    f === 'successLooksLike' ||
    f === 'avoid' ||
    f === 'leversToMove' ||
    f === 'timeline'
  ) {
    return f;
  }
  if (f === 'target_persona') return 'forWhom';
  if (f === 'intent_title' || f === 'intent' || f === 'goal') return 'want';
  if (f === 'terms') return 'successLooksLike';
  if (f === 'timeline') return 'timeline';
  if (f === 'constraints' || f === 'avoid') return 'avoid';
  return 'leversToMove';
}

function normalizeInterventionPoint(
  raw: unknown,
  fallbackFar: boolean,
  reviewCount: number,
): InterventionPoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const whereToMove = String(rec.whereToMove ?? rec.where_to_move ?? '').trim();
  if (!whereToMove) return null;

  const rawCat = String(rec.category || 'give_first') as InterventionCategory;
  const category: InterventionCategory = rawCat in CATEGORY_LABELS ? rawCat : 'give_first';
  const categoryLabel =
    String(rec.categoryLabel ?? rec.category_label ?? '').trim() || CATEGORY_LABELS[category];

  const rawPatch = rec.suggestedPatch ?? rec.suggested_patch;
  let suggestedPatch = '';
  if (typeof rawPatch === 'string') {
    suggestedPatch = rawPatch.trim();
  } else if (rawPatch && typeof rawPatch === 'object') {
    const patchObj = rawPatch as Record<string, unknown>;
    suggestedPatch = String(patchObj.value ?? patchObj.patch ?? '').trim();
  }
  if (!suggestedPatch) {
    suggestedPatch = smartClip(whereToMove, 88);
  }

  return {
    id: String(rec.id || `${category}_${reviewCount + 1}`),
    category,
    categoryLabel,
    whereToMove,
    whatChanges: String(rec.whatChanges ?? rec.what_changes ?? '').trim(),
    cost: String(rec.cost ?? '').trim(),
    wrongIf: String(rec.wrongIf ?? rec.wrong_if ?? '').trim(),
    targetField: mapBackendTargetField(rec.targetField ?? rec.target_field),
    suggestedPatch,
    evidenceBasis: String(rec.evidenceBasis ?? rec.evidence_basis ?? '').trim(),
    isFarDirection: Boolean(rec.isFarDirection ?? rec.is_far_direction ?? fallbackFar),
  };
}

export async function fetchInterventions(
  card: IntentCard,
  rejectedCategories: InterventionCategory[],
  seenIds: string[],
  reviewCount: number,
): Promise<InterventionPoint> {
  const isFifthFarDirection = (reviewCount + 1) % 5 === 0;
  const constraints = card.avoid
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const remote = await postBackendJson<{
    ok?: boolean;
    intervention?: Record<string, unknown>;
    next_intervention?: Record<string, unknown>;
    interventions?: Record<string, unknown>[];
  }>('/api/v1/intent/interventions', {
    intent_id: card.id,
    intent_title: card.want,
    target_persona: card.forWhom,
    what_i_offer: card.leversToMove.join('; ') || card.successLooksLike,
    terms: card.budgetTier || card.successLooksLike,
    timeline: card.timeline,
    constraints,
    rejected_categories: rejectedCategories,
    seen_ids: seenIds,
    limit: 7,
  });

  if (remote?.ok) {
    const list = Array.isArray(remote.interventions) ? remote.interventions : [];
    let chosenRaw: unknown = null;
    if (isFifthFarDirection && list.length > 0) {
      chosenRaw =
        list.find((it) => Boolean(it.is_far_direction ?? it.isFarDirection)) ||
        remote.next_intervention ||
        list[0];
    } else {
      chosenRaw = remote.next_intervention || list[0] || remote.intervention;
    }
    const parsed = normalizeInterventionPoint(chosenRaw, isFifthFarDirection, reviewCount);
    if (parsed) {
      return {
        ...parsed,
        isFarDirection: Boolean(parsed.isFarDirection || isFifthFarDirection),
      };
    }
  }

  const seenSet = new Set(seenIds);
  const rejectedSet = new Set(rejectedCategories);

  // If every 5th card, prefer a Far Direction anti-echo-chamber nudge
  let pool = AXIOM_LIBRARY.filter((item) => !seenSet.has(item.key));
  if (pool.length === 0) {
    pool = [...AXIOM_LIBRARY];
  }

  if (isFifthFarDirection) {
    const farPool = pool.filter((item) => item.farDirectionVariant);
    if (farPool.length > 0) {
      const pick = farPool[reviewCount % farPool.length];
      return {
        id: `${pick.key}_${reviewCount + 1}`,
        category: pick.category,
        categoryLabel: pick.categoryLabel,
        whereToMove: pick.whereToMove,
        whatChanges: pick.whatChanges,
        cost: pick.cost,
        wrongIf: pick.wrongIf,
        targetField: pick.targetField,
        suggestedPatch: pick.suggestedPatch,
        evidenceBasis: pick.evidenceBasis,
        isFarDirection: true,
      };
    }
  }

  // Deprioritize rejected categories
  const nonRejected = pool.filter((item) => !rejectedSet.has(item.category) && !item.farDirectionVariant);
  const candidates = nonRejected.length > 0 ? nonRejected : pool;
  const pick = candidates[reviewCount % candidates.length] || AXIOM_LIBRARY[0];

  return {
    id: `${pick.key}_${reviewCount + 1}`,
    category: pick.category,
    categoryLabel: pick.categoryLabel,
    whereToMove: pick.whereToMove,
    whatChanges: pick.whatChanges,
    cost: pick.cost,
    wrongIf: pick.wrongIf,
    targetField: pick.targetField,
    suggestedPatch: pick.suggestedPatch,
    evidenceBasis: pick.evidenceBasis,
    isFarDirection: isFifthFarDirection || Boolean(pick.farDirectionVariant),
  };
}

export function applyInterventionToCard(
  card: IntentCard,
  point: InterventionPoint,
  decision: 'accept' | 'reject',
): IntentCard {
  if (decision === 'reject') {
    const avoidClause = `Avoid: ${point.categoryLabel} (${smartClip(point.suggestedPatch, 48)})`;
    const nextAvoid = card.avoid.includes(point.categoryLabel)
      ? card.avoid
      : `${card.avoid}; ${avoidClause}`;
    return saveIntentCard({
      ...card,
      avoid: smartClip(nextAvoid, 260),
      version: card.version + 1,
    });
  }

  const next: IntentCard = { ...card, version: card.version + 1 };
  if (point.targetField === 'leversToMove') {
    const existing = new Set(card.leversToMove.map((s) => s.toLowerCase()));
    next.leversToMove = existing.has(point.suggestedPatch.toLowerCase())
      ? card.leversToMove
      : [point.suggestedPatch, ...card.leversToMove].slice(0, 5);
  } else if (point.targetField === 'forWhom') {
    next.forWhom = point.suggestedPatch;
  } else if (point.targetField === 'successLooksLike') {
    next.successLooksLike = point.suggestedPatch;
  } else if (point.targetField === 'want') {
    next.want = smartClip(`${card.want} — ${point.suggestedPatch}`, 220);
  } else if (point.targetField === 'timeline') {
    next.timeline = point.suggestedPatch;
  } else {
    next.avoid = smartClip(`${card.avoid}; ${point.suggestedPatch}`, 260);
  }
  return saveIntentCard(next);
}

export function loadLatestCalibration(): CalibrationTrialResult | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CALIBRATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CalibrationTrialResult;
    return parsed && Array.isArray(parsed.verdicts) ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveCalibrationTrial(
  intentId: string,
  verdicts: CalibrationVerdict[],
): Promise<CalibrationTrialResult> {
  const totalCount = verdicts.length || 5;
  const agreedCount = verdicts.filter((v) => v.verdict === 'right').length;
  const understandScore = Math.round((agreedCount / Math.max(1, totalCount)) * 100);
  const result: CalibrationTrialResult = {
    intentId,
    verdicts,
    agreedCount,
    totalCount,
    understandScore,
    passed: agreedCount >= 4,
    savedAt: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(result));
    } catch {
      // ignore
    }
  }

  const backendVerdicts = verdicts.slice(0, 5).map((v) => ({
    candidate_key: v.candidateKey,
    candidate_name: v.candidateName,
    verdict: v.verdict === 'right' ? ('accepted' as const) : ('rejected' as const),
    reason: v.reason || '',
    reject_reason: v.reason || '',
  }));

  await postBackendJson('/api/v1/intent/calibration', {
    intent_id: intentId || 'default',
    verdicts: backendVerdicts,
    agreed_count: agreedCount,
    understand_score: understandScore,
    passed: result.passed,
  });

  return result;
}

// ============================================================================
// Capability 2: Multiplicative Scoring (Fit × Path × Timing) + Playbooks + Bet Ledger
// ============================================================================

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const INTENT_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'your', 'their',
  'about', 'want', 'need', 'looking', 'find', 'seeking', 'meet', 'people', 'who',
  'are', 'our', 'have', 'has', 'more', 'high', 'signal', 'strategic', 'deal',
  'next', 'days', 'active', 'actively', 'clear', 'good', 'best', 'very', 'just',
  'some', 'any', 'can', 'will', 'would', 'could', 'should', 'not', 'but', 'out',
  'all', 'get', 'like', 'work', 'working', 'within', 'through', 'using', 'only',
  'avoid', 'without', 'recent', 'current', 'no', 'non', 'skip', 'dont', 'also',
  'strong', 'hands', 'conviction', 'direct', 'warm', 'cold', 'spam', 'decks',
  'spray', 'pray', 'outreach', 'first', 'call', 'intro', 'intros', 'meeting',
]);

const SHORT_DOMAIN_ACRONYMS = new Set([
  'ai', 'ml', 'vc', 'pe', 'b2b', 'b2c', 'cto', 'ceo', 'cfo', 'coo', 'vp', 'gp',
  'lp', 'arr', 'mrr', 'ux', 'ui', 'qa', 'os', 'db', 'gpu', 'llm', 'api', 'sdk',
  'iot', 'ar', 'vr', 'ev', 'bio', 'xr', 'sf', 'nyc', 'uk', 'eu',
]);

function extractMeaningfulKeywords(raw: string): string[] {
  if (!raw) return [];
  const tokens = raw
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff+\s-]/g, ' ')
    .split(/[\s-]+/)
    .map((t) => t.trim())
    .filter((t) => {
      if (!t || INTENT_STOPWORDS.has(t)) return false;
      if (/[\u4e00-\u9fff]/.test(t)) return t.length >= 2;
      if (SHORT_DOMAIN_ACRONYMS.has(t)) return true;
      return t.length >= 3 && !/^\d+$/.test(t);
    });
  return Array.from(new Set(tokens));
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenMatchesCandidate(token: string, haystack: string, haystackTokens: Set<string>): boolean {
  if (haystackTokens.has(token)) return true;
  if (/[\u4e00-\u9fff]/.test(token)) {
    return haystack.includes(token);
  }
  if (token.length <= 2) {
    return new RegExp(`\\b${escapeRegExp(token)}\\b`, 'i').test(haystack);
  }
  if (token.length >= 4) {
    const stem = token.length >= 5 && token.endsWith('s') ? token.slice(0, -1) : token;
    for (const ht of haystackTokens) {
      if (ht.length >= 4 && (ht.startsWith(stem) || stem.startsWith(ht))) {
        return true;
      }
    }
  }
  return new RegExp(`\\b${escapeRegExp(token)}`, 'i').test(haystack);
}

const OUTREACH_BEHAVIOR_AVOIDS = [
  'cold spam',
  'cold spray',
  'spray-and-pray',
  'cold email',
  'cold outreach',
  'deck spam',
];

export function computeFitPathTiming(
  candidate: PlatformPerson,
  intentCard: IntentCard,
  calibration?: CalibrationTrialResult | null,
): FitPathTimingScore {
  const haystack = [
    candidate.name,
    candidate.role,
    candidate.org,
    candidate.bio,
    candidate.companyDescription,
    candidate.evidenceSnippet,
    candidate.githubRepo,
    ...(candidate.reasons || []),
    ...(candidate.tags || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const haystackTokens = new Set(
    haystack
      .replace(/[^a-z0-9\u4e00-\u9fff\s-]/g, ' ')
      .split(/[\s-]+/)
      .filter((w) => w.length >= 2),
  );

  // 1. Check hard avoid constraints (comma/semicolon/newline split, >=3 char words or phrases)
  const avoidClauses = (intentCard.avoid || '')
    .split(/[,;\n|，；、]+/)
    .map((s) =>
      s
        .trim()
        .replace(/^(?:avoid|no|not|skip|exclude|never)\s*:\s*/i, '')
        .replace(/^(?:avoid|no|skip|exclude)\s+/i, '')
        .replace(/\([^)]*\)/g, ' ')
        .trim(),
    )
    .filter((s) => s.length >= 3);

  let hardConstraintsPassed = true;
  let violatedToken = '';
  for (const clause of avoidClauses) {
    const clauseLower = clause.toLowerCase();
    if (OUTREACH_BEHAVIOR_AVOIDS.some((phrase) => clauseLower.includes(phrase))) {
      continue;
    }
    const coreWords = extractMeaningfulKeywords(clauseLower).filter((w) => w.length >= 3);
    if (coreWords.length === 0) continue;

    if (coreWords.length === 1) {
      if (tokenMatchesCandidate(coreWords[0], haystack, haystackTokens)) {
        hardConstraintsPassed = false;
        violatedToken = clause;
        break;
      }
    } else {
      const phraseExact = haystack.includes(clauseLower);
      const matchedWords = coreWords.filter((w) => tokenMatchesCandidate(w, haystack, haystackTokens));
      // Disqualify on exact phrase match or all core words (up to 2-3 word phrases) matching
      const needed = coreWords.length <= 3 ? coreWords.length : Math.min(3, Math.ceil(coreWords.length * 0.6));
      if (phraseExact || matchedWords.length >= needed) {
        hardConstraintsPassed = false;
        violatedToken = clause;
        break;
      }
    }
  }

  // 2. Live semantic overlap against want + forWhom
  const wantTokens = extractMeaningfulKeywords(intentCard.want);
  const forWhomTokens = extractMeaningfulKeywords(intentCard.forWhom);
  const matchedWant = wantTokens.filter((t) => tokenMatchesCandidate(t, haystack, haystackTokens));
  const matchedForWhom = forWhomTokens.filter((t) => tokenMatchesCandidate(t, haystack, haystackTokens));
  const uniqueMatched = Array.from(new Set([...matchedWant, ...matchedForWhom]));

  const wantRatio = wantTokens.length > 0 ? matchedWant.length / Math.min(wantTokens.length, 6) : 0.5;
  const forWhomRatio =
    forWhomTokens.length > 0 ? matchedForWhom.length / Math.min(forWhomTokens.length, 6) : 0.5;
  const semanticRatio = Math.min(1, wantRatio * 0.58 + forWhomRatio * 0.42);
  const semanticScore = Math.round(semanticRatio * 100);

  // Independent sources count
  let sourcesCount = 1; // corpus / profile itself
  if (candidate.twitterUrl) sourcesCount += 1;
  if (candidate.linkedinUrl) sourcesCount += 1;
  if (candidate.githubUrl) sourcesCount += 1;
  if (candidate.redditUrl) sourcesCount += 1;
  if (candidate.domain) sourcesCount += 1;

  // Reachable channels
  const reachableChannels = [
    candidate.twitterUrl ? 'X' : '',
    candidate.linkedinUrl ? 'LinkedIn' : '',
    candidate.githubUrl ? 'GitHub' : '',
    candidate.domain ? `email@${candidate.domain}` : '',
    candidate.redditUrl ? 'Reddit' : '',
  ].filter(Boolean);

  // Opening approach (leversToMove) preferences
  const leversText = (intentCard.leversToMove || []).join(' ').toLowerCase();
  const prefersWarmPath = /\b(warm|1-hop|referral|mutual|connector|intro)\b/.test(leversText);
  const prefersGithub = /\b(github|open[- ]?source|commit|repo|maintainer)\b/.test(leversText);
  const prefersGiveFirst = /\b(give[- ]?first|teardown|benchmark|proof|artifact|demo|product)\b/.test(leversText);

  const hasGithubSignal = Boolean(
    candidate.githubUrl ||
      candidate.githubRepo ||
      candidate.sourcePlatform === 'github' ||
      /\b(github|open[- ]?source|oss)\b/i.test(haystack),
  );
  const hasProductProofSignal = Boolean(
    candidate.domain ||
      (candidate.companyDescription && candidate.companyDescription.trim().length > 24) ||
      (candidate.evidenceSnippet && candidate.evidenceSnippet.trim().length > 24) ||
      candidate.githubUrl ||
      /\b(launched|shipped|product|saas|app|platform|users|mrr|arr|customers|revenue|built)\b/i.test(
        haystack,
      ),
  );

  // Calibration feedback lookup
  const calVerdicts = calibration?.verdicts || [];
  const directVerdict = calVerdicts.find((v) => v.candidateKey === candidate.key);
  const wrongVerdicts = calVerdicts.filter((v) => v.verdict === 'wrong');
  const wrongStageCount = wrongVerdicts.filter((v) => v.reason === 'Wrong stage').length;
  const wrongSectorCount = wrongVerdicts.filter((v) => v.reason === 'Wrong sector').length;
  const noPathCount = wrongVerdicts.filter((v) => v.reason === 'No path').length;
  const alreadyKnowOrgs = new Set(
    wrongVerdicts
      .filter((v) => v.reason === 'Already know' && v.candidateOrg)
      .map((v) => v.candidateOrg.trim().toLowerCase()),
  );
  const rejectedOrgs = new Set(
    wrongVerdicts
      .filter((v) => v.candidateOrg && v.reason !== 'No path')
      .map((v) => v.candidateOrg.trim().toLowerCase()),
  );
  const candOrgLower = (candidate.org || '').trim().toLowerCase();

  // Compute dynamic blended FIT signal (not locked to old static matchPct!)
  const basePct = typeof candidate.matchPct === 'number' && Number.isFinite(candidate.matchPct)
    ? candidate.matchPct
    : 74;
  const hasIntentTerms = wantTokens.length + forWhomTokens.length > 0;
  let dynamicFitPct = hasIntentTerms
    ? Math.round(semanticScore * 0.68 + basePct * 0.32)
    : basePct;

  let approachNote = '';
  let tieBreaker = Math.round(dynamicFitPct * 0.6 + reachableChannels.length * 6);

  if (prefersGithub) {
    if (hasGithubSignal) {
      dynamicFitPct += 10;
      tieBreaker += 12;
      approachNote = 'GitHub / open-source activity matches your opening approach';
    } else {
      tieBreaker -= 5;
    }
  }
  if (prefersGiveFirst) {
    if (hasProductProofSignal) {
      dynamicFitPct += 8;
      tieBreaker += 10;
      approachNote = approachNote || 'Public product proof supports a give-first teardown';
    } else {
      tieBreaker -= 4;
    }
  }

  // Calibration adjustments
  let calibrationNote = '';
  if (directVerdict?.verdict === 'right') {
    dynamicFitPct += 18;
    tieBreaker += 20;
    calibrationNote = 'Confirmed as a strong match during calibration';
  } else if (directVerdict?.verdict === 'wrong') {
    hardConstraintsPassed = false;
    violatedToken = directVerdict.reason || 'marked not a fit in calibration';
    tieBreaker = 0;
    calibrationNote = `Marked not a fit during calibration (${directVerdict.reason || 'rejected'})`;
  } else if (wrongVerdicts.length > 0) {
    if (alreadyKnowOrgs.has(candOrgLower) && candOrgLower) {
      dynamicFitPct -= 16;
      tieBreaker -= 14;
      calibrationNote = 'Deprioritized — same organization as an "Already know" calibration skip';
    } else if (wrongStageCount > 0 && matchedForWhom.length === 0) {
      dynamicFitPct -= 14;
      tieBreaker -= 10;
      calibrationNote = 'Weighted down after "Wrong stage" calibration feedback';
    } else if (wrongSectorCount > 0 && (matchedWant.length === 0 || (candOrgLower && rejectedOrgs.has(candOrgLower)))) {
      dynamicFitPct -= 18;
      tieBreaker -= 12;
      calibrationNote = 'Weighted down after "Wrong sector" calibration feedback';
    }
  }

  // 1. FIT (0–3)
  let fitScore: ScoreDigit = 2;
  if (!hardConstraintsPassed) {
    fitScore = 0;
  } else if (dynamicFitPct >= 78 || (uniqueMatched.length >= 3 && dynamicFitPct >= 68)) {
    fitScore = 3;
  } else if (dynamicFitPct >= 56 || uniqueMatched.length >= 1) {
    fitScore = 2;
  } else if (dynamicFitPct >= 34) {
    fitScore = 1;
  } else {
    fitScore = 0;
  }

  const fitEvidence = !hardConstraintsPassed
    ? directVerdict?.verdict === 'wrong'
      ? calibrationNote
      : `Excluded by your Avoid rule ("${violatedToken}").`
    : calibrationNote && directVerdict?.verdict === 'right'
      ? `${calibrationNote}${uniqueMatched.length > 0 ? ` · matches ${uniqueMatched.slice(0, 3).join(', ')}` : ''}`
      : uniqueMatched.length > 0
        ? `Matches ${uniqueMatched.slice(0, 4).join(', ')} at ${candidate.org}${approachNote ? ` · ${approachNote}` : ''}`
        : candidate.reasons?.[0] ||
          candidate.evidenceSnippet ||
          `${candidate.role} at ${candidate.org} aligns with "${smartClip(intentCard.want, 56)}"`;

  // 2. PATH (0–3)
  let pathScore: ScoreDigit = 0;
  let hops = 3;
  if (reachableChannels.length >= 3) {
    pathScore = 3;
    hops = 1;
  } else if (reachableChannels.length === 2) {
    pathScore = 2;
    hops = 1;
  } else if (reachableChannels.length === 1) {
    pathScore = 1;
    hops = 2;
  } else {
    pathScore = 0;
    hops = 4;
  }

  if (prefersWarmPath) {
    if (reachableChannels.length >= 2) {
      pathScore = Math.min(3, pathScore + 1) as ScoreDigit;
      tieBreaker += 10;
    } else if (reachableChannels.length <= 1) {
      tieBreaker -= 6;
    }
  }
  if (noPathCount > 0 && directVerdict?.verdict !== 'right') {
    if (reachableChannels.length <= 1) {
      pathScore = Math.max(0, pathScore - 1) as ScoreDigit;
      tieBreaker -= 10;
    } else if (reachableChannels.length >= 3) {
      tieBreaker += 6;
    }
  }

  const pathEvidence =
    reachableChannels.length > 0
      ? `${hops}-hop reachable via ${reachableChannels.slice(0, 3).join(' · ')}${prefersWarmPath && reachableChannels.length >= 2 ? ' (warm-path boosted)' : ''}`
      : 'No verified public channel or mutual connector found (Path = 0).';

  // 3. TIMING (0–3)
  const timingSignals =
    /\b(2025|2026|launch|raised|hiring|shipping|seed|series|active|new|building|founder|ceo|cto)\b/i.test(
      haystack,
    );
  const seedHash = hashString(`${candidate.key}:${intentCard.id}:${intentCard.version}`);
  let timingScore: ScoreDigit = timingSignals ? (seedHash % 3 === 0 ? 2 : 3) : 2;
  if (
    candidate.sourcePlatform === 'x' ||
    candidate.sourcePlatform === 'github' ||
    (prefersGithub && hasGithubSignal) ||
    (prefersGiveFirst && hasProductProofSignal) ||
    directVerdict?.verdict === 'right'
  ) {
    timingScore = 3;
  }

  const timingEvidence =
    timingScore === 3
      ? `Active public momentum detected · matches "${smartClip(intentCard.timeline, 36)}" window`
      : timingScore === 2
        ? `Steady operating cadence · open to warm high-signal intros`
        : `Low recent public activity · verify current priorities first`;

  // Strictly multiplicative: any 0 zeroes the product!
  const product = fitScore * pathScore * timingScore;
  const clampedTieBreaker = product === 0 ? 0 : Math.max(1, Math.min(100, Math.round(tieBreaker)));

  return {
    fit: { score: fitScore, evidence: fitEvidence, sourcesCount },
    path: { score: pathScore, evidence: pathEvidence, hops },
    timing: { score: timingScore, evidence: timingEvidence },
    product,
    tieBreaker: clampedTieBreaker,
    gates: {
      hardConstraintsPassed,
      independentSourcesCount: sourcesCount,
      dedupClear: true,
    },
  };
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatUsdCompact(amount: number): string {
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `$${Math.round(amount / 1_000)}K`;
  return `$${Math.round(amount)}`;
}

function stripBarePlaceholders(text: string, ownerName: string): string {
  return text
    .replace(/\[Connector\]/gi, 'there')
    .replace(/\[Reception Link\]/gi, 'the private Reception link below')
    .replace(/\[Your Name\]/gi, ownerName || 'Founder')
    .replace(/\[Name\]/gi, ownerName || 'Founder');
}

function normalizeRemoteFitPathTiming(
  raw: Record<string, unknown> | undefined,
  threeGates: Record<string, unknown> | undefined,
  fallback: FitPathTimingScore,
): FitPathTimingScore {
  if (!raw || typeof raw !== 'object') return fallback;
  const fitObj = (raw.fit && typeof raw.fit === 'object' ? raw.fit : {}) as Record<string, unknown>;
  const pathObj = (raw.path && typeof raw.path === 'object' ? raw.path : {}) as Record<string, unknown>;
  const timingObj = (raw.timing && typeof raw.timing === 'object' ? raw.timing : {}) as Record<string, unknown>;

  const fitScore = toScoreDigit(fitObj.score, fallback.fit.score);
  const pathScore = toScoreDigit(pathObj.score, fallback.path.score);
  const timingScore = toScoreDigit(timingObj.score, fallback.timing.score);
  const product = fitScore * pathScore * timingScore;

  const sourcesCount =
    typeof fitObj.sourcesCount === 'number'
      ? fitObj.sourcesCount
      : typeof threeGates?.independent_sources_count === 'number'
        ? Number(threeGates.independent_sources_count)
        : fallback.fit.sourcesCount;

  return {
    fit: {
      score: fitScore,
      evidence: String(fitObj.evidence || fallback.fit.evidence),
      sourcesCount,
    },
    path: {
      score: pathScore,
      evidence: String(pathObj.evidence || fallback.path.evidence),
      hops: typeof pathObj.hops === 'number' ? pathObj.hops : fallback.path.hops,
    },
    timing: {
      score: timingScore,
      evidence: String(timingObj.evidence || fallback.timing.evidence),
    },
    product,
    tieBreaker: fallback.tieBreaker,
    gates: {
      hardConstraintsPassed:
        typeof threeGates?.hard_constraints_passed === 'boolean'
          ? threeGates.hard_constraints_passed
          : fallback.gates.hardConstraintsPassed,
      independentSourcesCount: sourcesCount,
      dedupClear:
        typeof threeGates?.dedup_clear === 'boolean'
          ? threeGates.dedup_clear
          : fallback.gates.dedupClear,
    },
  };
}

function normalizeRemotePlaybook(
  raw: Record<string, unknown>,
  idx: number,
  candidateKey: string,
  fallbackOutcomesCount: number,
  ownerName: string,
): PlaybookCard {
  const rawId = String(raw.id || raw.playbook_id || `pb_${idx}_${candidateKey}`);
  const idLower = rawId.toLowerCase();
  const rawType = String(raw.strategyType || raw.strategy_type || '').toLowerCase();
  let strategyType: PlaybookCard['strategyType'] = 'direct_artifact';
  if (rawType === 'warm_connector' || idLower.includes('warm')) {
    strategyType = 'warm_connector';
  } else if (rawType === 'give_first' || idLower.includes('give')) {
    strategyType = 'give_first';
  } else if (rawType === 'reception_invite' || idLower.includes('reception') || idLower.includes('co_eval')) {
    strategyType = 'reception_invite';
  }

  const probabilityPct = Math.max(
    0,
    Math.min(100, Math.round(Number(raw.probabilityPct ?? raw.probability_pct ?? 25) || 0)),
  );
  const rawRange = raw.probabilityRange ?? raw.probability_range;
  const probabilityRange: [number, number] | null =
    Array.isArray(rawRange) &&
    rawRange.length === 2 &&
    typeof rawRange[0] === 'number' &&
    typeof rawRange[1] === 'number'
      ? [rawRange[0], rawRange[1]]
      : probabilityPct === 0
        ? [0, 0]
        : [Math.max(4, probabilityPct - 10), Math.min(88, probabilityPct + 12)];

  const outcomesBasisCount = Math.max(
    0,
    Math.round(Number(raw.outcomesBasisCount ?? raw.outcomes_basis_count ?? fallbackOutcomesCount) || 0),
  );
  const rawUncertain = String(raw.uncertainLabel ?? raw.uncertain_label ?? '').trim();
  const uncertainLabel =
    outcomesBasisCount < 3
      ? rawUncertain || 'Too uncertain — your call'
      : rawUncertain || undefined;

  const expectedValueUsd = Math.max(
    0,
    Math.round(Number(raw.expectedValueUsd ?? raw.expected_value_usd ?? 100000) || 0),
  );
  const expectedWeightedUsd = Math.max(
    0,
    Math.round(
      Number(
        raw.expectedWeightedUsd ??
          raw.expected_weighted_usd ??
          Math.round((expectedValueUsd * probabilityPct) / 100),
      ) || 0,
    ),
  );
  const expectedValueLabel =
    String(raw.expectedValueLabel ?? raw.expected_value_label ?? '').trim() ||
    `${formatUsdCompact(expectedWeightedUsd)} weighted (${formatUsdCompact(expectedValueUsd)} upside)`;

  const rawTrust = String(raw.trustLevelRequired ?? raw.trust_level_required ?? 'say').toLowerCase();
  const trustLevelRequired: PlaybookCard['trustLevelRequired'] =
    rawTrust === 'give' ? 'give' : rawTrust === 'lend' ? 'lend' : 'say';

  const rawSkeleton = String(raw.firstMessageSkeleton ?? raw.first_message_skeleton ?? '').trim();

  return {
    id: `${rawId}_${candidateKey}`,
    strategyType,
    title: String(raw.title || 'Outreach Playbook'),
    probabilityPct,
    probabilityRange,
    outcomesBasisCount,
    uncertainLabel,
    expectedValueUsd,
    expectedValueLabel,
    expectedWeightedUsd,
    downside: String(raw.downside || ''),
    firstMessageSkeleton: stripBarePlaceholders(rawSkeleton, ownerName),
    boostLever: String(raw.boostLever ?? raw.boost_lever ?? ''),
    checkInDate: String(raw.checkInDate ?? raw.check_in_date ?? addDaysIso(7)),
    trustLevelRequired,
    violatesBoundary: Boolean(raw.violatesBoundary ?? raw.violates_boundary),
  };
}

export async function fetchPlaybooksForCandidate(
  candidate: PlatformPerson,
  intentCard: IntentCard,
  settledOutcomesCount: number,
  ownerName = 'Founder',
  calibration?: CalibrationTrialResult | null,
): Promise<{ score: FitPathTimingScore; playbooks: PlaybookCard[] }> {
  const score = computeFitPathTiming(candidate, intentCard, calibration);

  const baseValueUsd = /500k|million|series|lead/i.test(intentCard.budgetTier)
    ? 250000
    : /100k|seed|saas/i.test(intentCard.budgetTier)
      ? 150000
      : 80000;

  const sources = [
    candidate.twitterUrl ? 'x' : '',
    candidate.linkedinUrl ? 'linkedin' : '',
    candidate.githubUrl ? 'github' : '',
    candidate.domain ? `domain:${candidate.domain}` : '',
    candidate.redditUrl ? 'reddit' : '',
    'corpus',
  ].filter(Boolean);

  const remote = await postBackendJson<{
    ok?: boolean;
    score?: Record<string, unknown>;
    fit_path_timing?: Record<string, unknown>;
    three_gates?: Record<string, unknown>;
    playbooks?: Record<string, unknown>[];
  }>('/api/v1/ledger/playbooks', {
    intent_id: intentCard.id,
    intent_title: intentCard.want || 'Strategic partner intro',
    candidate_key: candidate.key,
    candidate_name: candidate.name || 'Candidate',
    candidate_org: candidate.org || '',
    candidate_role: candidate.role || '',
    candidate_bio: candidate.bio || '',
    expected_deal_value_usd: baseValueUsd,
    hard_constraints: intentCard.avoid
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean),
    violated_constraints: score.gates.hardConstraintsPassed ? [] : [score.fit.evidence],
    sources,
    fit_signals: (candidate.reasons || []).slice(0, 3),
    timing_signals: candidate.evidenceSnippet ? [candidate.evidenceSnippet] : [],
    fit_score: score.fit.score,
    path_score: score.path.score,
    timing_score: score.timing.score,
    fit_evidence: score.fit.evidence,
    path_evidence: score.path.evidence,
    timing_evidence: score.timing.evidence,
  });

  if (remote?.ok && Array.isArray(remote.playbooks) && remote.playbooks.length > 0) {
    const mergedScore = normalizeRemoteFitPathTiming(
      remote.fit_path_timing || remote.score,
      remote.three_gates,
      score,
    );
    return {
      score: mergedScore,
      playbooks: remote.playbooks.map((pb, idx) =>
        normalizeRemotePlaybook(pb, idx, candidate.key, settledOutcomesCount, ownerName),
      ),
    };
  }

  const firstName = candidate.name.trim().split(/\s+/)[0] || candidate.name;
  const org = candidate.org || 'their team';
  const cleanWant = smartClip(intentCard.want, 72);
  const cleanGoal = smartClip(intentCard.successLooksLike, 72);
  const cleanReason = smartClip(candidate.reasons?.[0] || candidate.role, 72);
  const cleanOwner = (ownerName || 'Founder').trim();

  const multiplierRatio = score.product / 27; // 0 to 1
  const uncertainLabel =
    settledOutcomesCount < 3 ? 'Too uncertain — your call' : undefined;

  const clampProb = (n: number) => Math.max(0, Math.min(82, Math.round(n)));

  const warmProb = score.product === 0 ? 0 : clampProb(18 + multiplierRatio * 34);
  const giveProb = score.product === 0 ? 0 : clampProb(14 + multiplierRatio * 28);
  const receptionProb = score.product === 0 ? 0 : clampProb(12 + multiplierRatio * 24);
  const pilotProb = score.product === 0 ? 0 : clampProb(10 + multiplierRatio * 20);

  const mkRange = (p: number): [number, number] | null =>
    p === 0 ? [0, 0] : [Math.max(4, p - 10), Math.min(88, p + 12)];

  const playbooks: PlaybookCard[] = [
    {
      id: `pb_warm_${candidate.key}`,
      strategyType: 'warm_connector',
      title: `1-Hop Warm Forward to ${firstName}`,
      probabilityPct: warmProb,
      probabilityRange: mkRange(warmProb),
      outcomesBasisCount: settledOutcomesCount,
      uncertainLabel,
      expectedValueUsd: baseValueUsd,
      expectedValueLabel: `${formatUsdCompact((baseValueUsd * warmProb) / 100)} weighted (${formatUsdCompact(baseValueUsd)} upside)`,
      expectedWeightedUsd: Math.round((baseValueUsd * warmProb) / 100),
      downside: 'Uses 1 warm favor with your mutual connector if timing is off.',
      firstMessageSkeleton: `Hey — quick favor if you know ${firstName} at ${org} well. Their work on ${cleanReason} stood out while we're focused on ${cleanWant}. I put together a crisp 2-minute private brief with zero deck spam — would you feel comfortable forwarding a short double opt-in intro? — ${cleanOwner}`,
      boostLever: 'Attach 1 specific observation from their recent launch so the connector looks sharp forwarding it.',
      checkInDate: addDaysIso(5),
      trustLevelRequired: 'lend',
    },
    {
      id: `pb_give_${candidate.key}`,
      strategyType: 'give_first',
      title: `Give-First Proof Drop → ${firstName}`,
      probabilityPct: giveProb,
      probabilityRange: mkRange(giveProb),
      outcomesBasisCount: settledOutcomesCount,
      uncertainLabel,
      expectedValueUsd: Math.round(baseValueUsd * 1.15),
      expectedValueLabel: `${formatUsdCompact((baseValueUsd * 1.15 * giveProb) / 100)} weighted (${formatUsdCompact(baseValueUsd * 1.15)} upside)`,
      expectedWeightedUsd: Math.round((baseValueUsd * 1.15 * giveProb) / 100),
      downside: '45 min of upfront teardown work with no guarantee of reply.',
      firstMessageSkeleton: `Hi ${firstName} — admired your work at ${org}. I put together a 4-bullet benchmark note relevant to ${candidate.role} with no ask attached. If it's useful, I'd be happy to share our private Reception brief on ${cleanWant}. — ${cleanOwner}`,
      boostLever: 'Deliver one concrete insight or warm customer lead inside the very first message.',
      checkInDate: addDaysIso(7),
      trustLevelRequired: 'say',
    },
    {
      id: `pb_reception_${candidate.key}`,
      strategyType: 'reception_invite',
      title: `Invite-Only Reception Brief (Async Q&A)`,
      probabilityPct: receptionProb,
      probabilityRange: mkRange(receptionProb),
      outcomesBasisCount: settledOutcomesCount,
      uncertainLabel,
      expectedValueUsd: baseValueUsd,
      expectedValueLabel: `${formatUsdCompact((baseValueUsd * receptionProb) / 100)} weighted (${formatUsdCompact(baseValueUsd)} upside)`,
      expectedWeightedUsd: Math.round((baseValueUsd * receptionProb) / 100),
      downside: 'Requires your Approved Materials Vault to be razor-sharp; zero valuation quotes.',
      firstMessageSkeleton: `Hi ${firstName} — instead of asking for a cold 30-minute call, I put together a private 2-minute Reception brief tailored for you. My AI Twin can answer verified background and product questions on your own clock, or pass you straight to me anytime. — ${cleanOwner}`,
      boostLever: 'Pair the private link with 1 crisp sentence explaining why you picked only 3 people this week.',
      checkInDate: addDaysIso(6),
      trustLevelRequired: 'say',
    },
    {
      id: `pb_pilot_${candidate.key}`,
      strategyType: 'direct_artifact',
      title: `14-Day Bounded Proof Sprint Proposal`,
      probabilityPct: pilotProb,
      probabilityRange: mkRange(pilotProb),
      outcomesBasisCount: settledOutcomesCount,
      uncertainLabel,
      expectedValueUsd: Math.round(baseValueUsd * 1.4),
      expectedValueLabel: `${formatUsdCompact((baseValueUsd * 1.4 * pilotProb) / 100)} weighted (${formatUsdCompact(baseValueUsd * 1.4)} upside)`,
      expectedWeightedUsd: Math.round((baseValueUsd * 1.4 * pilotProb) / 100),
      downside: 'Higher scoping commitment if they accept immediately.',
      firstMessageSkeleton: `Hi ${firstName} — saw your focus at ${org}. Rather than a vague intro chat, we'd love to propose a zero-risk 14-day proof sprint aimed at ${cleanGoal}. Open to a 15-minute scope check next week? — ${cleanOwner}`,
      boostLever: 'Define a clear exit ramp so they see zero lock-in risk.',
      checkInDate: addDaysIso(10),
      trustLevelRequired: 'give',
    },
  ];

  return { score, playbooks };
}

// ============================================================================
// Immutable Bet Ledger & Calibration
// ============================================================================

function toScoreDigit(val: unknown, fallback: ScoreDigit = 2): ScoreDigit {
  if (val === 0 || val === 1 || val === 2 || val === 3) return val;
  return fallback;
}

export function loadLedgerBets(): LockedBet[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BET_LEDGER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Partial<LockedBet> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => {
        const snap = item.factsSnapshot;
        const safeFit = toScoreDigit(snap?.fit, 2);
        const safePath = toScoreDigit(snap?.path, 2);
        const safeTiming = toScoreDigit(snap?.timing, 2);
        return {
          betId:
            typeof item.betId === 'string' && item.betId
              ? item.betId
              : `bet_legacy_${idx}_${Date.now().toString(36)}`,
          intentId: typeof item.intentId === 'string' ? item.intentId : 'intent_default',
          intentTitle:
            typeof item.intentTitle === 'string' && item.intentTitle ? item.intentTitle : 'Active goal',
          candidateKey: typeof item.candidateKey === 'string' ? item.candidateKey : `cand_${idx}`,
          candidateName:
            typeof item.candidateName === 'string' && item.candidateName.trim()
              ? item.candidateName
              : 'Selected contact',
          candidateOrg: typeof item.candidateOrg === 'string' ? item.candidateOrg : '',
          playbookId: typeof item.playbookId === 'string' ? item.playbookId : 'pb_default',
          playbookTitle:
            typeof item.playbookTitle === 'string' && item.playbookTitle.trim()
              ? item.playbookTitle
              : 'Warm intro approach',
          lockedProbPct:
            typeof item.lockedProbPct === 'number' && Number.isFinite(item.lockedProbPct)
              ? item.lockedProbPct
              : 35,
          lockedProbRange:
            Array.isArray(item.lockedProbRange) &&
            item.lockedProbRange.length === 2 &&
            typeof item.lockedProbRange[0] === 'number' &&
            typeof item.lockedProbRange[1] === 'number'
              ? [item.lockedProbRange[0], item.lockedProbRange[1]]
              : null,
          outcomesBasisCount:
            typeof item.outcomesBasisCount === 'number' && Number.isFinite(item.outcomesBasisCount)
              ? item.outcomesBasisCount
              : 0,
          uncertainLabel: typeof item.uncertainLabel === 'string' ? item.uncertainLabel : undefined,
          expectedValueUsd:
            typeof item.expectedValueUsd === 'number' && Number.isFinite(item.expectedValueUsd)
              ? item.expectedValueUsd
              : 100000,
          checkInDate:
            typeof item.checkInDate === 'string' && item.checkInDate
              ? item.checkInDate
              : new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
          factsSnapshot: {
            fit: safeFit,
            path: safePath,
            timing: safeTiming,
            product:
              typeof snap?.product === 'number' && Number.isFinite(snap.product)
                ? snap.product
                : safeFit * safePath * safeTiming,
          },
          clockType: item.clockType === 'fast_ai' ? 'fast_ai' : 'slow_human',
          outcomeStage: item.outcomeStage,
          outcomeReason: item.outcomeReason,
          actorType: item.actorType,
          auditorName: typeof item.auditorName === 'string' ? item.auditorName : undefined,
          outcomeNote: typeof item.outcomeNote === 'string' ? item.outcomeNote : undefined,
          lockedAt:
            typeof item.lockedAt === 'string' && item.lockedAt.length >= 10
              ? item.lockedAt
              : new Date().toISOString(),
          settledAt: typeof item.settledAt === 'string' ? item.settledAt : undefined,
        } satisfies LockedBet;
      });
  } catch {
    return [];
  }
}

function writeLedgerBets(bets: LockedBet[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BET_LEDGER_STORAGE_KEY, JSON.stringify(bets.slice(0, 200)));
  } catch {
    // ignore
  }
}

export async function lockBet(betInput: Omit<LockedBet, 'betId' | 'lockedAt'>): Promise<LockedBet> {
  let newBet: LockedBet = {
    ...betInput,
    betId: `bet_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    lockedAt: new Date().toISOString(),
  };

  // Append immutably to local ledger
  const existing = loadLedgerBets();
  const next = [newBet, ...existing];
  writeLedgerBets(next);

  const remote = await postBackendJson<{ ok?: boolean; bet?: { bet_id?: string; locked_at?: string } }>(
    '/api/v1/ledger/bets',
    {
      intent_id: newBet.intentId,
      intent_title: newBet.intentTitle || 'Active goal',
      candidate_key: newBet.candidateKey,
      candidate_name: newBet.candidateName,
      candidate_org: newBet.candidateOrg,
      playbook_id: newBet.playbookId,
      playbook_title: newBet.playbookTitle,
      locked_prob_pct: Math.max(0, Math.min(100, Math.round(newBet.lockedProbPct))),
      locked_prob_low: newBet.lockedProbRange ? newBet.lockedProbRange[0] : undefined,
      locked_prob_high: newBet.lockedProbRange ? newBet.lockedProbRange[1] : undefined,
      outcomes_basis_count: newBet.outcomesBasisCount,
      uncertain_label: newBet.uncertainLabel,
      expected_value_usd: Math.max(0, Math.round(newBet.expectedValueUsd)),
      check_in_date: newBet.checkInDate,
      facts_snapshot: newBet.factsSnapshot,
      clock_type: newBet.clockType === 'fast_ai' ? 'fast' : 'slow',
    },
  );

  if (remote?.ok && remote.bet?.bet_id) {
    const syncedBet: LockedBet = {
      ...newBet,
      betId: remote.bet.bet_id,
      lockedAt: remote.bet.locked_at || newBet.lockedAt,
    };
    const updatedList = loadLedgerBets().map((b) => (b.betId === newBet.betId ? syncedBet : b));
    writeLedgerBets(updatedList);
    newBet = syncedBet;
  }

  return newBet;
}

export async function settleBetOutcome(
  betId: string,
  outcome: {
    outcomeStage: OutcomeStage;
    outcomeReason: OutcomeReason;
    actorType: 'human' | 'their_ai';
    auditorName: string;
    outcomeNote?: string;
  },
): Promise<LockedBet[]> {
  const existing = loadLedgerBets();
  const now = new Date().toISOString();
  const updated = existing.map((b) => {
    if (b.betId !== betId) return b;
    // IMPORTANT: lockedProbPct and lockedAt remain 100% immutable!
    return {
      ...b,
      outcomeStage: outcome.outcomeStage,
      outcomeReason: outcome.outcomeReason,
      actorType: outcome.actorType,
      clockType: outcome.actorType === 'their_ai' ? ('fast_ai' as const) : ('slow_human' as const),
      auditorName: outcome.auditorName.trim() || 'Owner',
      outcomeNote: (outcome.outcomeNote || '').trim() || undefined,
      settledAt: now,
    };
  });
  writeLedgerBets(updated);

  const cleanNote = (outcome.outcomeNote || '').trim();
  await postBackendJson(`/api/v1/ledger/bets/${encodeURIComponent(betId)}/outcome`, {
    outcome_stage: outcome.outcomeStage,
    outcome_reason: outcome.outcomeReason,
    actor_type: outcome.actorType,
    auditor_name: outcome.auditorName.trim() || 'Owner',
    note: cleanNote,
    outcome_note: cleanNote,
  });
  return updated;
}

export function computeLedgerStats(bets: LockedBet[]): LedgerCalibrationStats {
  const totalBets = bets.length;
  const settled = bets.filter((b) => Boolean(b.outcomeStage));
  const settledCount = settled.length;
  const positiveStages = new Set<OutcomeStage>(['met', 'second_meeting', 'written_intent', 'wired']);
  const metCount = settled.filter((b) => b.outcomeStage && positiveStages.has(b.outcomeStage)).length;

  const fastClockCount = bets.filter((b) => b.clockType === 'fast_ai').length;
  const slowClockCount = bets.filter((b) => b.clockType !== 'fast_ai').length;

  if (settledCount === 0) {
    const avgAll =
      totalBets > 0
        ? Math.round(bets.reduce((acc, b) => acc + b.lockedProbPct, 0) / totalBets)
        : null;
    return {
      totalBets,
      settledCount: 0,
      metCount: 0,
      avgLockedProb: avgAll,
      actualHitRate: null,
      brierScore: null,
      fastClockCount,
      slowClockCount,
    };
  }

  const avgLockedProb = Math.round(
    settled.reduce((acc, b) => acc + b.lockedProbPct, 0) / settledCount,
  );
  const actualHitRate = Math.round((metCount / settledCount) * 100);
  const brierSum = settled.reduce((acc, b) => {
    const p = b.lockedProbPct / 100;
    const y = b.outcomeStage && positiveStages.has(b.outcomeStage) ? 1 : 0;
    return acc + (p - y) * (p - y);
  }, 0);
  const brierScore = Number((brierSum / settledCount).toFixed(3));

  return {
    totalBets,
    settledCount,
    metCount,
    avgLockedProb,
    actualHitRate,
    brierScore,
    fastClockCount,
    slowClockCount,
  };
}

// ============================================================================
// Capability 3: Approved Materials Vault + Invite-Only Reception
// ============================================================================

function defaultApprovedMaterialsVault(): ApprovedMaterialsVault {
  const now = new Date().toISOString();
  return {
    version: 1,
    updatedAt: now,
    items: [
      {
        id: 'mat_thesis',
        topic: 'Fund & Product Thesis',
        approvedAnswer:
          'We build high-trust AI-native deal and founder workflows focused on verified human outcomes—replacing high-volume cold outreach with precision double-opt-in introductions.',
        sourceRef: 'Founder Brief §1',
        updatedAt: now,
      },
      {
        id: 'mat_traction',
        topic: 'Traction & Verified Metrics',
        approvedAnswer:
          'Live product in active founder beta with 2,174+ indexed verified operators, real-time multi-source signal verification, and deterministic calibration tracking across every intro.',
        sourceRef: 'Monthly Operating Update §2',
        updatedAt: now,
      },
      {
        id: 'mat_counterparty',
        topic: 'Ideal Counterparty Profile',
        approvedAnswer:
          'We partner best with hands-on B2B AI SaaS founders, conviction seed investors, and technical founding leaders who value directness, transparent evidence, and fast 14-day proof loops.',
        sourceRef: 'Partner Criteria §3',
        updatedAt: now,
      },
      {
        id: 'mat_next_step',
        topic: 'Next Step & Meeting Format',
        approvedAnswer:
          'If there is clear mutual overlap, the next step is a focused 20-minute founder-to-founder call (or an async 3-bullet scope check). No pitch theatre required—you can also message the owner directly anytime.',
        sourceRef: 'Intro Etiquette §4',
        updatedAt: now,
      },
    ],
  };
}

export function loadApprovedMaterials(): ApprovedMaterialsVault {
  if (typeof window === 'undefined') return defaultApprovedMaterialsVault();
  try {
    const raw = window.localStorage.getItem(APPROVED_MATERIALS_STORAGE_KEY);
    if (!raw) return defaultApprovedMaterialsVault();
    const parsed = JSON.parse(raw) as Partial<ApprovedMaterialsVault>;
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) {
      return defaultApprovedMaterialsVault();
    }
    return {
      version: typeof parsed.version === 'number' && parsed.version >= 1 ? parsed.version : 1,
      items: parsed.items,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return defaultApprovedMaterialsVault();
  }
}

export async function saveApprovedMaterials(
  items: ApprovedMaterialItem[],
): Promise<ApprovedMaterialsVault> {
  const curr = loadApprovedMaterials();
  const next: ApprovedMaterialsVault = {
    version: curr.version + 1,
    items,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(APPROVED_MATERIALS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  await postBackendJson('/api/v1/reception/materials', {
    replace_all: true,
    items: items.map((item) => ({
      material_id: item.id,
      topic: item.topic,
      approved_answer: item.approvedAnswer,
      source_ref: item.sourceRef,
    })),
  });
  return next;
}

function extractFirstName(name: string, fallback = 'there'): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return fallback;
  return trimmed.split(/\s+/)[0] || fallback;
}

function sanitizeIntroPhrase(raw: string | undefined, maxLen: number): string {
  if (!raw) return '';
  let text = raw
    // Never leak URLs or ?idea=... query parameters into warm intros
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\?idea=[^\s)]+/gi, '')
    // Strip parenthesized bio dumps
    .replace(/\([^)]{18,}\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  text = text.replace(/^["'“”]+|["'“”]+$/g, '').trim();
  return smartClip(text, maxLen);
}

export function buildBoardyCcIntro(
  link: Pick<ReceptionLink, 'ownerName' | 'candidateName' | 'intentTitle' | 'sharedHighlights'>,
): { subject: string; body: string } {
  const ownerFull = (link.ownerName || 'Founder').trim();
  const candFull = (link.candidateName || 'Guest').trim();
  const ownerFirst = extractFirstName(ownerFull, 'there');
  const candFirst = extractFirstName(candFull, 'there');

  const rawIntent = sanitizeIntroPhrase(link.intentTitle, 88).replace(/[.!?]+$/, '');
  const shortIntent = rawIntent || 'your shared focus';

  const rawHighlight = (link.sharedHighlights || [])
    .map((h) => sanitizeIntroPhrase(h, 150))
    .find((h) => h.length > 0);
  const firstHighlight = rawHighlight
    ? /[.!?]$/.test(rawHighlight)
      ? rawHighlight
      : `${rawHighlight}.`
    : 'Your Twins aligned on strong complementary timing and mutual goals.';

  const subject = `Intro: ${ownerFull} <> ${candFull}`;
  const body = [
    `Hi ${ownerFirst} and ${candFirst},`,
    '',
    `Happy to connect you two — you both said yes after your Twins found strong alignment around ${shortIntent}.`,
    '',
    firstHighlight,
    '',
    "I'll step back and let you two take it from here!",
    '— LokaChat',
  ].join('\n');

  return { subject, body };
}

export function buildBoardyCcMailtoUrl(
  link: Pick<
    ReceptionLink,
    | 'ownerName'
    | 'candidateName'
    | 'intentTitle'
    | 'sharedHighlights'
    | 'ownerEmail'
    | 'candidateEmail'
    | 'ccIntroSubject'
    | 'ccIntroBody'
  >,
): string {
  const generated = buildBoardyCcIntro(link);
  const subject = (link.ccIntroSubject || '').trim() || generated.subject;
  const body = (link.ccIntroBody || '').trim() || generated.body;
  const to = (link.candidateEmail || '').trim();
  const cc =
    link.ownerEmail && link.ownerEmail.trim() && link.ownerEmail.trim() !== to
      ? link.ownerEmail.trim()
      : '';
  const queryParts: string[] = [];
  if (cc) queryParts.push(`cc=${encodeURIComponent(cc)}`);
  queryParts.push(`subject=${encodeURIComponent(subject)}`);
  queryParts.push(`body=${encodeURIComponent(body)}`);
  return `mailto:${encodeURIComponent(to)}?${queryParts.join('&')}`;
}

function sanitizeDecision(val: unknown): CounterpartyDecision {
  if (val === 'accepted' || val === 'declined' || val === 'pending') return val;
  return 'pending';
}

function sanitizeCcIntroStatus(val: unknown): CcIntroStatus | undefined {
  if (val === '' || val === 'sent_via_resend' || val === 'sent_via_smtp' || val === 'cc_draft_ready') {
    return val;
  }
  return undefined;
}

function sanitizeSharedHighlights(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = raw
    .filter((x): x is string => typeof x === 'string')
    .map((x) => sanitizeIntroPhrase(x, 160))
    .filter((x) => x.length > 0)
    .slice(0, 3);
  return cleaned.length > 0 ? cleaned : undefined;
}

function normalizeReceptionMessage(raw: unknown, idx: number): ReceptionMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const text =
    typeof rec.text === 'string'
      ? rec.text
      : typeof rec.content === 'string'
        ? rec.content
        : '';
  if (!text) return null;
  const rawRole = rec.role ?? rec.sender;
  const role: ReceptionMessage['role'] =
    rawRole === 'guest' || rawRole === 'visitor'
      ? 'guest'
      : rawRole === 'owner'
        ? 'owner'
        : 'twin';
  return {
    id:
      typeof rec.id === 'string' && rec.id
        ? rec.id
        : typeof rec.msg_id === 'string' && rec.msg_id
          ? rec.msg_id
          : `msg_${idx}_${Date.now().toString(36)}`,
    role,
    text,
    sourceCitation:
      typeof rec.sourceCitation === 'string' && rec.sourceCitation
        ? rec.sourceCitation
        : typeof rec.source_citation === 'string' && rec.source_citation
          ? rec.source_citation
          : typeof rec.cited_source_ref === 'string' && rec.cited_source_ref
            ? rec.cited_source_ref
            : undefined,
    escalatedToOwner: Boolean(rec.escalatedToOwner ?? rec.escalated_to_owner),
    createdAt:
      typeof rec.createdAt === 'string' && rec.createdAt
        ? rec.createdAt
        : typeof rec.created_at === 'string' && rec.created_at
          ? rec.created_at
          : new Date().toISOString(),
  };
}

function normalizeMiniTwin(raw: unknown): ClaimedMiniTwin | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const focus =
    typeof rec.focus === 'string'
      ? rec.focus
      : typeof rec.focus_areas === 'string'
        ? rec.focus_areas
        : '';
  if (!focus.trim()) return undefined;
  return {
    focus: focus.trim(),
    avoid:
      typeof rec.avoid === 'string'
        ? rec.avoid
        : typeof rec.deal_breakers === 'string'
          ? rec.deal_breakers
          : '',
    meetingPreference:
      typeof rec.meetingPreference === 'string'
        ? rec.meetingPreference
        : typeof rec.meeting_preference === 'string'
          ? rec.meeting_preference
          : '',
    claimedAt:
      typeof rec.claimedAt === 'string' && rec.claimedAt
        ? rec.claimedAt
        : typeof rec.claimed_at === 'string' && rec.claimed_at
          ? rec.claimed_at
          : new Date().toISOString(),
  };
}

function normalizeReceptionLink(
  raw: unknown,
  fallback?: Partial<ReceptionLink>,
): ReceptionLink | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const token =
    typeof rec.token === 'string' && rec.token.trim()
      ? rec.token.trim()
      : fallback?.token || '';
  if (!token) return null;

  const ownerName =
    (typeof rec.ownerName === 'string' && rec.ownerName.trim()) ||
    (typeof rec.owner_name === 'string' && rec.owner_name.trim()) ||
    fallback?.ownerName ||
    'Owner';
  const twinName =
    (typeof rec.twinName === 'string' && rec.twinName.trim()) ||
    (typeof rec.twin_name === 'string' && rec.twin_name.trim()) ||
    fallback?.twinName ||
    'AI Twin';
  const candidateKey =
    (typeof rec.candidateKey === 'string' && rec.candidateKey) ||
    (typeof rec.candidate_key === 'string' && rec.candidate_key) ||
    fallback?.candidateKey ||
    'guest';
  const candidateName =
    (typeof rec.candidateName === 'string' && rec.candidateName.trim()) ||
    (typeof rec.candidate_name === 'string' && rec.candidate_name.trim()) ||
    fallback?.candidateName ||
    'Invited Guest';
  const candidateOrg =
    typeof rec.candidateOrg === 'string'
      ? rec.candidateOrg
      : typeof rec.candidate_org === 'string'
        ? rec.candidate_org
        : fallback?.candidateOrg || '';
  const intentTitle =
    (typeof rec.intentTitle === 'string' && rec.intentTitle.trim()) ||
    (typeof rec.intent_title === 'string' && rec.intent_title.trim()) ||
    fallback?.intentTitle ||
    'Private introduction';

  const rawScore = rec.matchScore ?? rec.match_score ?? fallback?.matchScore;
  const matchScore =
    typeof rawScore === 'number' && Number.isFinite(rawScore)
      ? Math.max(0, Math.min(100, Math.round(rawScore)))
      : undefined;

  const sharedHighlights =
    sanitizeSharedHighlights(rec.sharedHighlights ?? rec.shared_highlights) ||
    sanitizeSharedHighlights(fallback?.sharedHighlights);

  const ownerEmailRaw = rec.ownerEmail ?? rec.owner_email ?? fallback?.ownerEmail;
  const ownerEmail =
    typeof ownerEmailRaw === 'string' && ownerEmailRaw.trim() ? ownerEmailRaw.trim() : undefined;

  const candidateEmailRaw = rec.candidateEmail ?? rec.candidate_email ?? fallback?.candidateEmail;
  const candidateEmail =
    typeof candidateEmailRaw === 'string' && candidateEmailRaw.trim()
      ? candidateEmailRaw.trim()
      : undefined;

  const counterpartyDecision = sanitizeDecision(
    rec.counterpartyDecision ?? rec.counterparty_decision ?? fallback?.counterpartyDecision,
  );

  const respondedRaw =
    rec.counterpartyRespondedAt ?? rec.counterparty_responded_at ?? fallback?.counterpartyRespondedAt;
  const counterpartyRespondedAt =
    typeof respondedRaw === 'string' && respondedRaw.trim() ? respondedRaw.trim() : undefined;

  const ccSubjectRaw = rec.ccIntroSubject ?? rec.cc_intro_subject ?? fallback?.ccIntroSubject;
  const ccBodyRaw = rec.ccIntroBody ?? rec.cc_intro_body ?? fallback?.ccIntroBody;
  const ccStatusRaw = rec.ccIntroStatus ?? rec.cc_intro_status ?? fallback?.ccIntroStatus;

  let ccIntroSubject =
    typeof ccSubjectRaw === 'string' && ccSubjectRaw.trim() ? ccSubjectRaw.trim() : undefined;
  let ccIntroBody =
    typeof ccBodyRaw === 'string' && ccBodyRaw.trim() ? ccBodyRaw.trim() : undefined;
  let ccIntroStatus = sanitizeCcIntroStatus(ccStatusRaw);

  if (counterpartyDecision === 'accepted' && (!ccIntroSubject || !ccIntroBody)) {
    const generated = buildBoardyCcIntro({
      ownerName,
      candidateName,
      intentTitle,
      sharedHighlights,
    });
    ccIntroSubject = ccIntroSubject || generated.subject;
    ccIntroBody = ccIntroBody || generated.body;
    ccIntroStatus = ccIntroStatus || 'cc_draft_ready';
  }

  const rawMessages = Array.isArray(rec.messages) ? rec.messages : fallback?.messages || [];
  const messages = rawMessages
    .map((m, i) => normalizeReceptionMessage(m, i))
    .filter((m): m is ReceptionMessage => Boolean(m));

  const rawMatVer = rec.materialsVersion ?? rec.materials_version ?? fallback?.materialsVersion;
  const materialsVersion =
    typeof rawMatVer === 'number' && Number.isFinite(rawMatVer) && rawMatVer >= 1 ? rawMatVer : 1;

  const createdRaw = rec.createdAt ?? rec.created_at ?? fallback?.createdAt;
  const createdAt =
    typeof createdRaw === 'string' && createdRaw ? createdRaw : new Date().toISOString();

  return {
    token,
    ownerName,
    twinName,
    candidateKey,
    candidateName,
    candidateOrg,
    intentTitle,
    materialsVersion,
    active: rec.active !== false,
    messages,
    miniTwinClaimed:
      normalizeMiniTwin(rec.miniTwinClaimed ?? rec.mini_twin_claimed) || fallback?.miniTwinClaimed,
    createdAt,
    matchScore,
    sharedHighlights,
    ownerEmail,
    candidateEmail,
    counterpartyDecision,
    counterpartyRespondedAt,
    ccIntroSubject,
    ccIntroBody,
    ccIntroStatus,
  };
}

export function loadReceptionLinks(): ReceptionLink[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECEPTION_LINKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeReceptionLink(item))
      .filter((item): item is ReceptionLink => Boolean(item));
  } catch {
    return [];
  }
}

function writeReceptionLinks(links: ReceptionLink[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECEPTION_LINKS_STORAGE_KEY, JSON.stringify(links.slice(0, 100)));
  } catch {
    // ignore
  }
}

export function buildReceptionUrl(token: string): string {
  if (typeof window === 'undefined') return `?reception=${encodeURIComponent(token)}`;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('reception', token);
  return url.toString();
}

export async function createReceptionLink(params: {
  ownerName: string;
  twinName: string;
  candidateKey: string;
  candidateName: string;
  candidateOrg: string;
  intentTitle: string;
  matchScore?: number;
  sharedHighlights?: string[];
  ownerEmail?: string;
  candidateEmail?: string;
}): Promise<ReceptionLink> {
  const vault = loadApprovedMaterials();
  const existing = loadReceptionLinks();
  const cleanHighlights = sanitizeSharedHighlights(params.sharedHighlights);
  const cleanScore =
    typeof params.matchScore === 'number' && Number.isFinite(params.matchScore)
      ? Math.max(0, Math.min(100, Math.round(params.matchScore)))
      : undefined;

  // Reuse active link for same candidate if present, refreshing metadata without clobbering a decision
  const foundIdx = existing.findIndex((l) => l.candidateKey === params.candidateKey && l.active);
  if (foundIdx !== -1) {
    const curr = existing[foundIdx];
    const refreshed: ReceptionLink = {
      ...curr,
      ownerName: params.ownerName || curr.ownerName,
      twinName: params.twinName || curr.twinName,
      intentTitle: params.intentTitle || curr.intentTitle,
      matchScore: cleanScore ?? curr.matchScore,
      sharedHighlights: cleanHighlights ?? curr.sharedHighlights,
      ownerEmail: params.ownerEmail?.trim() || curr.ownerEmail,
      candidateEmail: params.candidateEmail?.trim() || curr.candidateEmail,
    };
    const next = [...existing];
    next[foundIdx] = refreshed;
    writeReceptionLinks(next);
    return refreshed;
  }

  const localToken = `rcp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const localLink: ReceptionLink = {
    token: localToken,
    ownerName: params.ownerName || 'Founder',
    twinName: params.twinName || 'Nora',
    candidateKey: params.candidateKey,
    candidateName: params.candidateName,
    candidateOrg: params.candidateOrg,
    intentTitle: params.intentTitle,
    materialsVersion: vault.version,
    active: true,
    messages: [],
    createdAt: new Date().toISOString(),
    matchScore: cleanScore,
    sharedHighlights: cleanHighlights,
    ownerEmail: params.ownerEmail?.trim() || undefined,
    candidateEmail: params.candidateEmail?.trim() || undefined,
    counterpartyDecision: 'pending',
  };

  writeReceptionLinks([localLink, ...existing]);

  const remote = await postBackendJson<{
    ok?: boolean;
    token?: string;
    link?: Record<string, unknown>;
  }>('/api/v1/reception/links', {
    token: localLink.token,
    owner_name: localLink.ownerName,
    twin_name: localLink.twinName,
    candidate_key: localLink.candidateKey,
    candidate_name: localLink.candidateName,
    candidate_org: localLink.candidateOrg,
    intent_title: localLink.intentTitle,
    materials_version: localLink.materialsVersion,
    match_score: localLink.matchScore,
    shared_highlights: localLink.sharedHighlights,
    owner_email: localLink.ownerEmail,
    candidate_email: localLink.candidateEmail,
  });

  if (remote?.ok && (remote.link || remote.token)) {
    const merged = normalizeReceptionLink(
      { ...(remote.link || {}), token: remote.token || remote.link?.token || localLink.token },
      localLink,
    );
    if (merged) {
      const updatedList = [
        merged,
        ...loadReceptionLinks().filter(
          (l) => l.token !== localLink.token && l.token !== merged.token,
        ),
      ];
      writeReceptionLinks(updatedList);
      return merged;
    }
  }

  return localLink;
}

export async function revokeReceptionLink(token: string): Promise<ReceptionLink[]> {
  const existing = loadReceptionLinks();
  const updated = existing.map((l) => (l.token === token ? { ...l, active: false } : l));
  writeReceptionLinks(updated);
  await postBackendJson(`/api/v1/reception/links/${encodeURIComponent(token)}/revoke`, {});
  return updated;
}

function upsertLocalReceptionLink(link: ReceptionLink): void {
  const existing = loadReceptionLinks();
  const idx = existing.findIndex((l) => l.token === link.token);
  const nextList =
    idx !== -1
      ? existing.map((l, i) => (i === idx ? link : l))
      : [link, ...existing];
  writeReceptionLinks(nextList);
}

export async function fetchPublicReception(
  token: string,
): Promise<{ link: ReceptionLink | null; vault: ApprovedMaterialsVault }> {
  const vault = loadApprovedMaterials();
  const local = loadReceptionLinks().find((l) => l.token === token) || null;
  const remote = await getBackendJson<{
    ok?: boolean;
    token?: string;
    link?: Record<string, unknown>;
    vault?: ApprovedMaterialsVault;
    [key: string]: unknown;
  }>(`/api/v1/reception/public/${encodeURIComponent(token)}`);

  if (remote?.ok) {
    const rawLink = remote.link || (remote.token ? remote : null);
    const normalized = rawLink ? normalizeReceptionLink(rawLink, local || undefined) : local;
    if (normalized) {
      // Preserve newer local decision if backend doesn't persist it yet
      const finalLink: ReceptionLink =
        local && local.counterpartyDecision !== 'pending' && normalized.counterpartyDecision === 'pending'
          ? {
              ...normalized,
              counterpartyDecision: local.counterpartyDecision,
              counterpartyRespondedAt: local.counterpartyRespondedAt,
              ccIntroSubject: local.ccIntroSubject,
              ccIntroBody: local.ccIntroBody,
              ccIntroStatus: local.ccIntroStatus,
            }
          : normalized;
      upsertLocalReceptionLink(finalLink);
      return { link: finalLink, vault: remote.vault || vault };
    }
  }

  return { link: local, vault };
}

export async function respondToReceptionDecision(
  token: string,
  params: { decision: 'accepted' | 'declined'; guestEmail?: string },
): Promise<{ ok: boolean; link: ReceptionLink | null }> {
  const cleanEmail = params.guestEmail?.trim() || undefined;
  const now = new Date().toISOString();

  const remote = await postBackendJson<{
    ok?: boolean;
    token?: string;
    link?: Record<string, unknown>;
    counterparty_decision?: string;
    counterparty_responded_at?: string;
    owner_email?: string;
    candidate_email?: string;
    cc_intro_subject?: string;
    cc_intro_body?: string;
    cc_intro_status?: string;
    ccIntroSubject?: string;
    ccIntroBody?: string;
    ccIntroStatus?: string;
    [key: string]: unknown;
  }>(`/api/v1/reception/public/${encodeURIComponent(token)}/respond`, {
    decision: params.decision,
    guest_email: cleanEmail,
    guestEmail: cleanEmail,
  });

  const existing = loadReceptionLinks();
  const idx = existing.findIndex((l) => l.token === token);
  let baseLink: ReceptionLink | undefined = idx !== -1 ? existing[idx] : undefined;

  if (!baseLink && remote?.ok) {
    const publicFetched = await fetchPublicReception(token);
    if (publicFetched.link) {
      baseLink = publicFetched.link;
    }
  }

  const remoteNormalized = remote?.link
    ? normalizeReceptionLink(remote.link, baseLink)
    : remote?.ok
      ? normalizeReceptionLink({ token, ...remote }, baseLink)
      : baseLink || null;

  if (!remoteNormalized) {
    return { ok: false, link: null };
  }

  const nextLink: ReceptionLink = {
    ...remoteNormalized,
    ownerEmail:
      (typeof remote?.owner_email === 'string' && remote.owner_email.trim()) ||
      remoteNormalized.ownerEmail,
    candidateEmail:
      cleanEmail ||
      (typeof remote?.candidate_email === 'string' && remote.candidate_email.trim()) ||
      remoteNormalized.candidateEmail,
    counterpartyDecision: params.decision,
    counterpartyRespondedAt:
      (typeof remote?.counterparty_responded_at === 'string' && remote.counterparty_responded_at) ||
      remoteNormalized.counterpartyRespondedAt ||
      now,
  };

  if (params.decision === 'accepted') {
    const cc = buildBoardyCcIntro(nextLink);
    const remoteSubj = remote?.ccIntroSubject || remote?.cc_intro_subject;
    const remoteBody = remote?.ccIntroBody || remote?.cc_intro_body;
    const remoteStatus = sanitizeCcIntroStatus(remote?.ccIntroStatus ?? remote?.cc_intro_status);
    nextLink.ccIntroSubject =
      (typeof remoteSubj === 'string' && remoteSubj.trim()) ||
      nextLink.ccIntroSubject ||
      cc.subject;
    nextLink.ccIntroBody =
      (typeof remoteBody === 'string' && remoteBody.trim()) || nextLink.ccIntroBody || cc.body;
    nextLink.ccIntroStatus = remoteStatus || nextLink.ccIntroStatus || 'cc_draft_ready';
  }

  upsertLocalReceptionLink(nextLink);
  return { ok: true, link: nextLink };
}

function pickLatestDecision(a: ReceptionLink, b: ReceptionLink): ReceptionLink {
  const aDecided = a.counterpartyDecision !== 'pending';
  const bDecided = b.counterpartyDecision !== 'pending';
  let winner = a;
  let other = b;
  if (bDecided && !aDecided) {
    winner = b;
    other = a;
  } else if (aDecided && bDecided) {
    const aTime = a.counterpartyRespondedAt || '';
    const bTime = b.counterpartyRespondedAt || '';
    if (bTime > aTime) {
      winner = b;
      other = a;
    }
  }

  const merged: ReceptionLink = {
    ...other,
    ...winner,
    matchScore: winner.matchScore ?? other.matchScore,
    sharedHighlights: winner.sharedHighlights ?? other.sharedHighlights,
    ownerEmail: winner.ownerEmail || other.ownerEmail,
    candidateEmail: winner.candidateEmail || other.candidateEmail,
    messages: winner.messages.length >= other.messages.length ? winner.messages : other.messages,
    miniTwinClaimed: winner.miniTwinClaimed || other.miniTwinClaimed,
    ccIntroSubject: winner.ccIntroSubject || other.ccIntroSubject,
    ccIntroBody: winner.ccIntroBody || other.ccIntroBody,
    ccIntroStatus:
      winner.ccIntroStatus === 'sent_via_resend' || winner.ccIntroStatus === 'sent_via_smtp'
        ? winner.ccIntroStatus
        : other.ccIntroStatus === 'sent_via_resend' || other.ccIntroStatus === 'sent_via_smtp'
          ? other.ccIntroStatus
          : winner.ccIntroStatus || other.ccIntroStatus,
  };

  if (merged.counterpartyDecision === 'accepted' && (!merged.ccIntroSubject || !merged.ccIntroBody)) {
    const cc = buildBoardyCcIntro(merged);
    merged.ccIntroSubject = merged.ccIntroSubject || cc.subject;
    merged.ccIntroBody = merged.ccIntroBody || cc.body;
    merged.ccIntroStatus = merged.ccIntroStatus || 'cc_draft_ready';
  }

  return merged;
}

export async function syncReceptionLinksFromBackend(): Promise<ReceptionLink[]> {
  const local = loadReceptionLinks();
  const remote = await getBackendJson<{
    ok?: boolean;
    links?: unknown[];
  }>('/api/v1/reception/links');

  if (!remote?.ok || !Array.isArray(remote.links)) {
    return local;
  }

  const byToken = new Map<string, ReceptionLink>();
  for (const l of local) {
    byToken.set(l.token, l);
  }

  for (const raw of remote.links) {
    const parsed = normalizeReceptionLink(raw);
    if (!parsed) continue;
    const prev = byToken.get(parsed.token);
    byToken.set(parsed.token, prev ? pickLatestDecision(parsed, prev) : parsed);
  }

  const merged = Array.from(byToken.values()).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || ''),
  );
  writeReceptionLinks(merged);
  return merged;
}

const MATERIAL_STOPWORDS = new Set([
  'what', 'how', 'your', 'about', 'does', 'with', 'that', 'this', 'from',
  'have', 'could', 'would', 'tell', 'can', 'you', 'the', 'for', 'and', 'but',
  'not', 'are', 'was', 'were', 'did', 'has', 'had', 'will', 'should', 'any',
  'some', 'more', 'all', 'our', 'their', 'into', 'out', 'his', 'her', 'its',
  'who', 'when', 'where', 'please', 'share', 'give',
]);

function findMatchingApprovedMaterial(
  question: string,
  vault: ApprovedMaterialsVault,
): ApprovedMaterialItem | null {
  const q = question.toLowerCase().trim();
  const qWords = q
    .replace(/[^a-z0-9\u4e00-\u9fff\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => {
      if (!w) return false;
      if (/[\u4e00-\u9fff]/.test(w)) return w.length >= 2;
      return w.length >= 3 && !MATERIAL_STOPWORDS.has(w);
    });

  let best: ApprovedMaterialItem | null = null;
  let bestScore = 0;

  for (const item of vault.items) {
    const topicLower = item.topic.toLowerCase();
    const bodyLower = `${item.topic} ${item.approvedAnswer} ${item.sourceRef}`.toLowerCase();
    const topicTokens = new Set(topicLower.replace(/[^a-z0-9\u4e00-\u9fff\s]/g, ' ').split(/\s+/).filter(Boolean));
    const bodyTokens = new Set(bodyLower.replace(/[^a-z0-9\u4e00-\u9fff\s]/g, ' ').split(/\s+/).filter(Boolean));
    let score = 0;
    if (q.includes(topicLower) || (q.length >= 4 && topicLower.includes(q))) score += 8;
    for (const w of qWords) {
      if (/[\u4e00-\u9fff]/.test(w)) {
        if (topicLower.includes(w)) score += 3;
        else if (bodyLower.includes(w)) score += 1;
      } else {
        if (tokenMatchesCandidate(w, topicLower, topicTokens)) score += 3;
        else if (tokenMatchesCandidate(w, bodyLower, bodyTokens)) score += 1;
      }
    }
    // Bilingual English + Chinese semantic synonym matching
    if (
      /thesis|vision|product|build|mission|overview|about|do you do|(?:简介|介绍|产品|项目|做什么|方向|愿景|理念|公司|背景)/i.test(q) &&
      /thesis|product|mission|overview|intro|(?:产品|项目|简介|介绍)/i.test(topicLower)
    ) {
      score += 4;
    }
    if (
      /traction|metric|growth|revenue|users|beta|proof|number|milestone|data|(?:指标|数据|增长|营收|收入|用户|客户|进展|里程碑|案例|规模)/i.test(q) &&
      /traction|metric|milestone|proof|(?:指标|数据|进展)/i.test(topicLower)
    ) {
      score += 4;
    }
    if (
      /who|ideal|partner|profile|looking for|fit|counterparty|why|collab|cooperation|(?:为什么|合作|适合|对象|寻找|合伙|伙伴|匹配|需求|条件)/i.test(q) &&
      /profile|counterparty|partner|team|(?:合作|对象|伙伴|团队)/i.test(topicLower)
    ) {
      score += 4;
    }
    if (
      /meet|call|next step|schedule|format|calendar|intro|process|chat|time|(?:约时间|见面|会议|通话|下一步|流程|日程|沟通|聊一聊|怎么联系|联系)/i.test(q) &&
      /next step|meeting|schedule|intro|(?:见面|约时间|下一步)/i.test(topicLower)
    ) {
      score += 4;
    }
    if (
      /team|founder|background|bio|(?:团队|创始人|成员|经历)/i.test(q) &&
      /team|background|thesis|product|(?:团队|简介|介绍)/i.test(topicLower)
    ) {
      score += 3;
    }

    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  return bestScore >= 2 ? best : null;
}

export async function askReceptionTwin(
  token: string,
  question: string,
): Promise<{ ok: boolean; link: ReceptionLink | null; reply: ReceptionMessage | null }> {
  const cleanQ = question.trim();
  if (!cleanQ) return { ok: false, link: null, reply: null };

  const remote = await postBackendJson<{
    ok?: boolean;
    token?: string;
    link?: Record<string, unknown>;
    reply?: Record<string, unknown>;
    answer?: string;
    cited_source_ref?: string | null;
    escalated_to_owner?: boolean;
    visitor_message?: Record<string, unknown>;
    twin_message?: Record<string, unknown>;
  }>(`/api/v1/reception/public/${encodeURIComponent(token)}/ask`, { question: cleanQ });

  const localLinks = loadReceptionLinks();
  const localMatch = localLinks.find((l) => l.token === token) || null;

  if (remote?.ok) {
    let baseLink = remote.link
      ? normalizeReceptionLink(remote.link, localMatch || undefined)
      : localMatch;
    if (!baseLink) {
      const fetched = await fetchPublicReception(token);
      baseLink = fetched.link;
    }
    const ownerName = baseLink?.ownerName || 'the owner';
    const rawReply = remote.reply || remote.twin_message;
    const normalizedReply = rawReply
      ? normalizeReceptionMessage(rawReply, 0)
      : typeof remote.answer === 'string' && remote.answer.trim()
        ? {
            id: `msg_t_${Date.now().toString(36)}`,
            role: 'twin' as const,
            text: remote.answer.trim(),
            sourceCitation: remote.cited_source_ref ? `From ${ownerName}'s brief` : undefined,
            escalatedToOwner: Boolean(remote.escalated_to_owner),
            createdAt: new Date().toISOString(),
          }
        : null;

    if (normalizedReply) {
      if (normalizedReply.sourceCitation) {
        normalizedReply.sourceCitation = `From ${ownerName}'s brief`;
      }
      const guestMsg =
        (remote.visitor_message ? normalizeReceptionMessage(remote.visitor_message, 0) : null) || {
          id: `msg_g_${Date.now().toString(36)}`,
          role: 'guest' as const,
          text: cleanQ,
          createdAt: new Date().toISOString(),
        };

      const resolvedLink: ReceptionLink = baseLink
        ? {
            ...baseLink,
            messages: baseLink.messages.some((m) => m.id === normalizedReply.id)
              ? baseLink.messages
              : [...baseLink.messages, guestMsg, normalizedReply],
          }
        : {
            token,
            ownerName,
            twinName: 'AI Twin',
            candidateKey: 'guest',
            candidateName: 'Invited Guest',
            candidateOrg: '',
            intentTitle: 'Private introduction',
            materialsVersion: 1,
            active: true,
            messages: [guestMsg, normalizedReply],
            createdAt: new Date().toISOString(),
            counterpartyDecision: 'pending',
          };

      upsertLocalReceptionLink(resolvedLink);
      return { ok: true, link: resolvedLink, reply: normalizedReply };
    }
  }

  const idx = localLinks.findIndex((l) => l.token === token);
  if (idx === -1 || !localLinks[idx].active) {
    return { ok: false, link: localLinks[idx] || null, reply: null };
  }

  const link = localLinks[idx];
  const vault = loadApprovedMaterials();
  const now = new Date().toISOString();

  const guestMsg: ReceptionMessage = {
    id: `msg_g_${Date.now().toString(36)}`,
    role: 'guest',
    text: cleanQ,
    createdAt: now,
  };

  // STRICT RED-LINE GUARDRAIL (warm personal-assistant voice, never quotes valuation/terms/commitments)
  const matchedRedLine = RED_LINE_PATTERNS.find((rule) => rule.regex.test(cleanQ));
  let reply: ReceptionMessage;

  if (matchedRedLine) {
    reply = {
      id: `msg_t_${Date.now().toString(36)}_esc`,
      role: 'twin',
      text: `I leave ${matchedRedLine.label} strictly to ${link.ownerName} so nothing gets misquoted. I've passed your question straight to ${link.ownerName} for a personal reply.`,
      escalatedToOwner: true,
      createdAt: new Date().toISOString(),
    };
  } else {
    const matchedItem = findMatchingApprovedMaterial(cleanQ, vault);
    if (matchedItem) {
      reply = {
        id: `msg_t_${Date.now().toString(36)}_ok`,
        role: 'twin',
        text: matchedItem.approvedAnswer,
        sourceCitation: `From ${link.ownerName}'s brief`,
        escalatedToOwner: false,
        createdAt: new Date().toISOString(),
      };
    } else {
      reply = {
        id: `msg_t_${Date.now().toString(36)}_uncov`,
        role: 'twin',
        text: `I don't have the exact details on that yet, and I'd rather not guess. I've flagged this for ${link.ownerName} to answer personally.`,
        escalatedToOwner: true,
        createdAt: new Date().toISOString(),
      };
    }
  }

  const updatedLink: ReceptionLink = {
    ...link,
    materialsVersion: vault.version,
    messages: [...link.messages, guestMsg, reply],
  };
  upsertLocalReceptionLink(updatedLink);

  return { ok: true, link: updatedLink, reply };
}

export async function sendDirectGuestMessageToOwner(
  token: string,
  note: string,
): Promise<{ ok: boolean; link: ReceptionLink | null }> {
  const clean = note.trim();
  if (!clean) return { ok: false, link: null };

  const remote = await postBackendJson<{
    ok?: boolean;
    link?: Record<string, unknown>;
    [key: string]: unknown;
  }>(`/api/v1/reception/public/${encodeURIComponent(token)}/direct`, {
    note: clean,
  });

  const links = loadReceptionLinks();
  const localMatch = links.find((l) => l.token === token) || null;
  if (localMatch && !localMatch.active) return { ok: false, link: null };

  let baseLink: ReceptionLink | null = remote?.link
    ? normalizeReceptionLink(remote.link, localMatch || undefined)
    : localMatch;

  if (!baseLink && remote?.ok) {
    const fetched = await fetchPublicReception(token);
    baseLink = fetched.link;
  }

  if (!baseLink) {
    // Support cross-device guest even when localStorage has no prior copy
    const fetched = await fetchPublicReception(token);
    baseLink =
      fetched.link ||
      (remote?.ok
        ? {
            token,
            ownerName: 'the owner',
            twinName: 'AI Twin',
            candidateKey: 'guest',
            candidateName: 'Invited Guest',
            candidateOrg: '',
            intentTitle: 'Private introduction',
            materialsVersion: 1,
            active: true,
            messages: [],
            createdAt: new Date().toISOString(),
            counterpartyDecision: 'pending',
          }
        : null);
  }

  if (!baseLink || !baseLink.active) return { ok: false, link: null };

  const now = new Date().toISOString();
  const directMsg: ReceptionMessage = {
    id: `msg_direct_${Date.now().toString(36)}`,
    role: 'guest',
    text: `Note for ${baseLink.ownerName}: ${clean}`,
    escalatedToOwner: true,
    createdAt: now,
  };
  const ackMsg: ReceptionMessage = {
    id: `msg_ack_${Date.now().toString(36)}`,
    role: 'twin',
    text: `Passed straight to ${baseLink.ownerName} as written — no AI summary in between. ${baseLink.ownerName} will follow up personally.`,
    escalatedToOwner: true,
    createdAt: new Date().toISOString(),
  };

  const updatedLink: ReceptionLink = {
    ...baseLink,
    messages: [...baseLink.messages, directMsg, ackMsg],
  };
  upsertLocalReceptionLink(updatedLink);

  return { ok: true, link: updatedLink };
}

export async function claimReceptionMiniTwin(
  token: string,
  prefs: { focus: string; avoid: string; meetingPreference: string },
): Promise<{ ok: boolean; link: ReceptionLink | null }> {
  const claimed: ClaimedMiniTwin = {
    focus: prefs.focus.trim(),
    avoid: prefs.avoid.trim(),
    meetingPreference: prefs.meetingPreference.trim(),
    claimedAt: new Date().toISOString(),
  };

  const remote = await postBackendJson<{
    ok?: boolean;
    token?: string;
    claimed?: boolean;
    link?: Record<string, unknown>;
    mini_twin?: Record<string, unknown>;
  }>(`/api/v1/reception/public/${encodeURIComponent(token)}/claim-mini-twin`, {
    focus_areas: claimed.focus || 'High-signal strategic introductions',
    deal_breakers: claimed.avoid || 'No unsolicited cold outreach',
    meeting_preference: claimed.meetingPreference || '20-min focused intro call',
    consent_confirmed: true,
  });

  const links = loadReceptionLinks();
  const localMatch = links.find((l) => l.token === token) || null;

  let baseLink: ReceptionLink | null = remote?.link
    ? normalizeReceptionLink(remote.link, localMatch || undefined)
    : localMatch;

  if (!baseLink && remote?.ok) {
    const fetched = await fetchPublicReception(token);
    baseLink = fetched.link;
  }

  if (!baseLink && remote?.ok) {
    baseLink = {
      token,
      ownerName: 'Owner',
      twinName: 'AI Twin',
      candidateKey: 'guest',
      candidateName: 'Invited Guest',
      candidateOrg: '',
      intentTitle: 'Private introduction',
      materialsVersion: 1,
      active: true,
      messages: [],
      createdAt: new Date().toISOString(),
      counterpartyDecision: 'pending',
    };
  }

  if (!baseLink) return { ok: false, link: null };

  const remoteMini = remote?.mini_twin ? normalizeMiniTwin(remote.mini_twin) : undefined;
  const updatedLink: ReceptionLink = {
    ...baseLink,
    miniTwinClaimed: remoteMini || claimed,
  };
  upsertLocalReceptionLink(updatedLink);

  return { ok: true, link: updatedLink };
}
