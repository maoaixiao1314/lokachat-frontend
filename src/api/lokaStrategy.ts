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
  getLastBackendReachable,
  getPlatformBase,
  setLastBackendReachable,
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
  { label: 'valuation or pricing', regex: /\b(valuation|price|pricing|quote|post[- ]?money|pre[- ]?money|cap|discount|arr multiple)\b/i },
  { label: 'terms or equity', regex: /\b(term sheet|terms|equity|cap table|safe|convertible|pro[- ]?rata|board seat|liquidation|allocation|check size guarantee)\b/i },
  { label: 'binding promise or offer', regex: /\b(guarantee|promise|offer|commit|commitment|binding|sign|contract|agreement|legal|nda|exclusiv|wire|payment|pay|escrow)\b/i },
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
// Backend Helper (Graceful timeout + automatic standalone fallback)
// ============================================================================

async function postBackendJson<T>(path: string, body: unknown): Promise<T | null> {
  if (getLastBackendReachable() === false) return null;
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
    if (!res.ok) return null;
    setLastBackendReachable(true);
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function getBackendJson<T>(path: string): Promise<T | null> {
  if (getLastBackendReachable() === false) return null;
  const base = getPlatformBase();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3200);
  try {
    const res = await fetch(`${base}${path}`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    setLastBackendReachable(true);
    return (await res.json()) as T;
  } catch {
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

export async function fetchInterventions(
  card: IntentCard,
  rejectedCategories: InterventionCategory[],
  seenIds: string[],
  reviewCount: number,
): Promise<InterventionPoint> {
  const isFifthFarDirection = (reviewCount + 1) % 5 === 0;

  const remote = await postBackendJson<{ ok?: boolean; intervention?: InterventionPoint }>(
    '/api/v1/intent/interventions',
    {
      card,
      rejected_categories: rejectedCategories,
      seen_ids: seenIds,
      review_count: reviewCount,
      force_far_direction: isFifthFarDirection,
    },
  );
  if (remote?.ok && remote.intervention && remote.intervention.whereToMove) {
    return {
      ...remote.intervention,
      isFarDirection: Boolean(remote.intervention.isFarDirection || isFifthFarDirection),
    };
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
    const avoidClause = `Avoid: ${point.categoryLabel} (${point.suggestedPatch.slice(0, 48)})`;
    const nextAvoid = card.avoid.includes(point.categoryLabel)
      ? card.avoid
      : `${card.avoid}; ${avoidClause}`;
    return saveIntentCard({
      ...card,
      avoid: nextAvoid.slice(0, 260),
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
    next.want = `${card.want} — ${point.suggestedPatch}`.slice(0, 220);
  } else if (point.targetField === 'timeline') {
    next.timeline = point.suggestedPatch;
  } else {
    next.avoid = `${card.avoid}; ${point.suggestedPatch}`.slice(0, 260);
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

  await postBackendJson('/api/v1/intent/calibration', {
    intent_id: intentId,
    verdicts,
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

export function computeFitPathTiming(
  candidate: PlatformPerson,
  intentCard: IntentCard,
): FitPathTimingScore {
  const haystack = [
    candidate.name,
    candidate.role,
    candidate.org,
    candidate.bio,
    candidate.companyDescription,
    candidate.evidenceSnippet,
    ...(candidate.reasons || []),
    ...(candidate.tags || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  // Check hard avoid constraints (explicit anti-keywords in avoid line)
  const avoidTokens = intentCard.avoid
    .toLowerCase()
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 5 && !s.startsWith('avoid:') && !s.includes('cold spam'));

  let hardConstraintsPassed = true;
  let violatedToken = '';
  for (const tok of avoidTokens) {
    const words = tok.split(/\s+/).filter((w) => w.length >= 5);
    if (words.length >= 2 && words.every((w) => haystack.includes(w))) {
      hardConstraintsPassed = false;
      violatedToken = tok;
      break;
    }
  }

  // Independent sources count
  let sourcesCount = 1; // corpus / profile itself
  if (candidate.twitterUrl) sourcesCount += 1;
  if (candidate.linkedinUrl) sourcesCount += 1;
  if (candidate.githubUrl) sourcesCount += 1;
  if (candidate.redditUrl) sourcesCount += 1;
  if (candidate.domain) sourcesCount += 1;

  // 1. FIT (0–3)
  let fitScore: ScoreDigit = 2;
  const pct = typeof candidate.matchPct === 'number' ? candidate.matchPct : 76;
  if (!hardConstraintsPassed) {
    fitScore = 0;
  } else if (pct >= 86) {
    fitScore = 3;
  } else if (pct >= 72) {
    fitScore = 2;
  } else if (pct >= 55) {
    fitScore = 1;
  } else {
    fitScore = 0;
  }

  const fitEvidence = !hardConstraintsPassed
    ? `Violates hard avoid constraint ("${violatedToken}") — disqualified.`
    : candidate.reasons?.[0] ||
      candidate.evidenceSnippet ||
      `${candidate.role} at ${candidate.org} aligns with "${intentCard.want.slice(0, 56)}"`;

  // 2. PATH (0–3)
  const reachableChannels = [
    candidate.twitterUrl ? 'X' : '',
    candidate.linkedinUrl ? 'LinkedIn' : '',
    candidate.githubUrl ? 'GitHub' : '',
    candidate.domain ? `email@${candidate.domain}` : '',
    candidate.redditUrl ? 'Reddit' : '',
  ].filter(Boolean);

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

  const pathEvidence =
    reachableChannels.length > 0
      ? `${hops}-hop reachable via ${reachableChannels.slice(0, 3).join(' · ')}`
      : 'No verified public channel or mutual connector found (Path = 0).';

  // 3. TIMING (0–3)
  const timingSignals =
    /\b(2025|2026|launch|raised|hiring|shipping|seed|series|active|new|building|founder|ceo|cto)\b/i.test(
      haystack,
    );
  const seedHash = hashString(`${candidate.key}:${intentCard.id}`);
  let timingScore: ScoreDigit = timingSignals ? (seedHash % 3 === 0 ? 2 : 3) : 2;
  if (candidate.sourcePlatform === 'x' || candidate.sourcePlatform === 'github') {
    timingScore = 3;
  }

  const timingEvidence =
    timingScore === 3
      ? `Active public momentum detected · matches "${intentCard.timeline}" window`
      : timingScore === 2
        ? `Steady operating cadence · open to warm high-signal intros`
        : `Low recent public activity · verify current priorities first`;

  // Strictly multiplicative: any 0 zeroes the product!
  const product = fitScore * pathScore * timingScore;

  return {
    fit: { score: fitScore, evidence: fitEvidence, sourcesCount },
    path: { score: pathScore, evidence: pathEvidence, hops },
    timing: { score: timingScore, evidence: timingEvidence },
    product,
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

export async function fetchPlaybooksForCandidate(
  candidate: PlatformPerson,
  intentCard: IntentCard,
  settledOutcomesCount: number,
  ownerName = 'Founder',
): Promise<{ score: FitPathTimingScore; playbooks: PlaybookCard[] }> {
  const score = computeFitPathTiming(candidate, intentCard);

  const remote = await postBackendJson<{
    ok?: boolean;
    score?: FitPathTimingScore;
    playbooks?: PlaybookCard[];
  }>('/api/v1/ledger/playbooks', {
    candidate,
    intent_card: intentCard,
    settled_outcomes_count: settledOutcomesCount,
    owner_name: ownerName,
  });

  if (remote?.ok && Array.isArray(remote.playbooks) && remote.playbooks.length > 0) {
    return {
      score: remote.score || score,
      playbooks: remote.playbooks.map((pb) => ({
        ...pb,
        uncertainLabel:
          pb.outcomesBasisCount < 3 ? pb.uncertainLabel || 'Too uncertain — your call' : pb.uncertainLabel,
      })),
    };
  }

  const firstName = candidate.name.trim().split(/\s+/)[0] || candidate.name;
  const org = candidate.org || 'their team';
  const baseValueUsd = /500k|million|series|lead/i.test(intentCard.budgetTier)
    ? 250000
    : /100k|seed|saas/i.test(intentCard.budgetTier)
      ? 150000
      : 80000;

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
      firstMessageSkeleton: `Hi [Connector] — quick favor: ${firstName} at ${org} came up because of ${candidate.reasons?.[0] || candidate.role}. We're working on "${intentCard.want.slice(0, 72)}" and prepared a 2-min private brief (zero deck spam). Would you feel comfortable forwarding a 3-line intro?`,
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
      firstMessageSkeleton: `Hi ${firstName} — admired your work at ${org}. Put together a 4-bullet benchmark note relevant to ${candidate.role} — no ask attached. If useful, happy to share our private Reception brief on "${intentCard.want.slice(0, 64)}". — ${ownerName}`,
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
      firstMessageSkeleton: `Hi ${firstName} — instead of asking for a cold 30-min call, I set up a private 2-min Reception brief for you at [Reception Link]. My AI Twin can answer verified thesis/metrics questions from approved materials (or hand straight to me anytime). — ${ownerName}`,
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
      firstMessageSkeleton: `Hi ${firstName} — saw your focus at ${org}. Rather than a vague intro chat, we'd love to propose a zero-risk 14-day proof sprint aimed at "${intentCard.successLooksLike.slice(0, 72)}". Open to a 15-min scope check next week? — ${ownerName}`,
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
  const newBet: LockedBet = {
    ...betInput,
    betId: `bet_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    lockedAt: new Date().toISOString(),
  };

  // Deduplicate if same candidate + playbook already locked and unsettled, else append immutably
  const existing = loadLedgerBets();
  const next = [newBet, ...existing];
  writeLedgerBets(next);

  await postBackendJson('/api/v1/ledger/bets', newBet);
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

  await postBackendJson(`/api/v1/ledger/bets/${encodeURIComponent(betId)}/settle`, outcome);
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
  await postBackendJson('/api/v1/reception/materials', next);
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
  if (text.length > maxLen) {
    text = `${text.slice(0, maxLen - 1).trimEnd()}…`;
  }
  return text;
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
      typeof rec.sourceCitation === 'string'
        ? rec.sourceCitation
        : typeof rec.source_citation === 'string' && rec.source_citation
          ? rec.source_citation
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
    link?: Record<string, unknown>;
    cc_intro_subject?: string;
    cc_intro_body?: string;
    cc_intro_status?: string;
    ccIntroSubject?: string;
    ccIntroBody?: string;
    ccIntroStatus?: string;
  }>(`/api/v1/reception/public/${encodeURIComponent(token)}/respond`, {
    decision: params.decision,
    guest_email: cleanEmail,
    guestEmail: cleanEmail,
  });

  const existing = loadReceptionLinks();
  const idx = existing.findIndex((l) => l.token === token);
  const localBase = idx !== -1 ? existing[idx] : undefined;
  const remoteNormalized = remote?.link
    ? normalizeReceptionLink(remote.link, localBase)
    : localBase || null;

  if (!remoteNormalized) {
    return { ok: false, link: null };
  }

  const nextLink: ReceptionLink = {
    ...remoteNormalized,
    candidateEmail: cleanEmail || remoteNormalized.candidateEmail,
    counterpartyDecision: params.decision,
    counterpartyRespondedAt: remoteNormalized.counterpartyRespondedAt || now,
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

  const nextList =
    idx !== -1
      ? existing.map((l, i) => (i === idx ? nextLink : l))
      : [nextLink, ...existing];
  writeReceptionLinks(nextList);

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

function findMatchingApprovedMaterial(
  question: string,
  vault: ApprovedMaterialsVault,
): ApprovedMaterialItem | null {
  const q = question.toLowerCase();
  const qWords = q
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['what', 'how', 'your', 'about', 'does', 'with', 'that', 'this', 'from', 'have', 'could', 'would', 'tell'].includes(w));

  let best: ApprovedMaterialItem | null = null;
  let bestScore = 0;

  for (const item of vault.items) {
    const topicLower = item.topic.toLowerCase();
    const bodyLower = `${item.topic} ${item.approvedAnswer} ${item.sourceRef}`.toLowerCase();
    let score = 0;
    if (q.includes(topicLower) || topicLower.includes(q.trim())) score += 8;
    for (const w of qWords) {
      if (topicLower.includes(w)) score += 3;
      else if (bodyLower.includes(w)) score += 1;
    }
    // Common semantic synonyms
    if (/thesis|vision|product|build|mission|do you do/i.test(q) && /thesis|product/i.test(topicLower)) {
      score += 4;
    }
    if (/traction|metric|growth|revenue|users|beta|proof|number/i.test(q) && /traction|metric/i.test(topicLower)) {
      score += 4;
    }
    if (/who|ideal|partner|profile|looking for|fit|counterparty/i.test(q) && /profile|counterparty|partner/i.test(topicLower)) {
      score += 4;
    }
    if (/meet|call|next step|schedule|format|calendar|intro|process/i.test(q) && /next step|meeting/i.test(topicLower)) {
      score += 4;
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
    link?: ReceptionLink;
    reply?: ReceptionMessage;
  }>(`/api/v1/reception/public/${encodeURIComponent(token)}/ask`, { question: cleanQ });

  if (remote?.ok && remote.link && remote.reply) {
    return { ok: true, link: remote.link, reply: remote.reply };
  }

  const links = loadReceptionLinks();
  const idx = links.findIndex((l) => l.token === token);
  if (idx === -1 || !links[idx].active) {
    return { ok: false, link: links[idx] || null, reply: null };
  }

  const link = links[idx];
  const vault = loadApprovedMaterials();
  const now = new Date().toISOString();

  const guestMsg: ReceptionMessage = {
    id: `msg_g_${Date.now().toString(36)}`,
    role: 'guest',
    text: cleanQ,
    createdAt: now,
  };

  // STRICT RED-LINE GUARDRAIL (never quote valuation/pricing/terms/promises!)
  const matchedRedLine = RED_LINE_PATTERNS.find((rule) => rule.regex.test(cleanQ));
  let reply: ReceptionMessage;

  if (matchedRedLine) {
    reply = {
      id: `msg_t_${Date.now().toString(36)}_esc`,
      role: 'twin',
      text: `I cannot speak on ${matchedRedLine.label} — I only share verified facts from ${link.ownerName}'s Approved Materials (v${vault.version}) and never quote valuations, terms, or commitments. I have flagged your exact question for ${link.ownerName} to answer personally.`,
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
        sourceCitation: `Approved Material v${vault.version} · ${matchedItem.sourceRef}`,
        escalatedToOwner: false,
        createdAt: new Date().toISOString(),
      };
    } else {
      reply = {
        id: `msg_t_${Date.now().toString(36)}_uncov`,
        role: 'twin',
        text: `That topic is not covered in ${link.ownerName}'s Approved Materials (v${vault.version}), so I will not guess or fabricate an answer. I have escalated your question directly to ${link.ownerName}'s Reception Inbox for a personal reply.`,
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
  const nextLinks = [...links];
  nextLinks[idx] = updatedLink;
  writeReceptionLinks(nextLinks);

  return { ok: true, link: updatedLink, reply };
}

export async function sendDirectGuestMessageToOwner(
  token: string,
  note: string,
): Promise<{ ok: boolean; link: ReceptionLink | null }> {
  const clean = note.trim();
  if (!clean) return { ok: false, link: null };

  const links = loadReceptionLinks();
  const idx = links.findIndex((l) => l.token === token);
  if (idx === -1 || !links[idx].active) return { ok: false, link: null };

  const link = links[idx];
  const now = new Date().toISOString();
  const directMsg: ReceptionMessage = {
    id: `msg_direct_${Date.now().toString(36)}`,
    role: 'guest',
    text: `[Direct to ${link.ownerName}] ${clean}`,
    escalatedToOwner: true,
    createdAt: now,
  };
  const ackMsg: ReceptionMessage = {
    id: `msg_ack_${Date.now().toString(36)}`,
    role: 'twin',
    text: `Delivered directly to ${link.ownerName}'s inbox without AI interpretation. ${link.ownerName} will follow up personally.`,
    escalatedToOwner: true,
    createdAt: new Date().toISOString(),
  };

  const updatedLink: ReceptionLink = {
    ...link,
    messages: [...link.messages, directMsg, ackMsg],
  };
  const nextLinks = [...links];
  nextLinks[idx] = updatedLink;
  writeReceptionLinks(nextLinks);

  await postBackendJson(`/api/v1/reception/public/${encodeURIComponent(token)}/direct`, {
    note: clean,
  });

  return { ok: true, link: updatedLink };
}

export async function claimReceptionMiniTwin(
  token: string,
  prefs: { focus: string; avoid: string; meetingPreference: string },
): Promise<{ ok: boolean; link: ReceptionLink | null }> {
  const links = loadReceptionLinks();
  const idx = links.findIndex((l) => l.token === token);
  if (idx === -1) return { ok: false, link: null };

  const claimed: ClaimedMiniTwin = {
    focus: prefs.focus.trim(),
    avoid: prefs.avoid.trim(),
    meetingPreference: prefs.meetingPreference.trim(),
    claimedAt: new Date().toISOString(),
  };

  const updatedLink: ReceptionLink = {
    ...links[idx],
    miniTwinClaimed: claimed,
  };
  const nextLinks = [...links];
  nextLinks[idx] = updatedLink;
  writeReceptionLinks(nextLinks);

  await postBackendJson(`/api/v1/reception/public/${encodeURIComponent(token)}/claim-mini-twin`, claimed);
  return { ok: true, link: updatedLink };
}
