/**
 * ideasData.ts — 100% English curated catalog of 15 breakthrough cross-disciplinary Ideas,
 * 6 Featured Founders, and 23 Paired Founders — all backed by verified local portraits (/portraits/*.jpg).
 */

import type { PlatformPerson } from '../api/platform';

export type ChannelId = 'all' | 'frontier' | 'humanity' | 'creation';
export type TonePreset = 'porcelain' | 'alabaster' | 'gallery' | 'studio';

export interface FounderProfile {
  key: string;
  name: string;
  short: string;
  role: string;
  org: string;
  initials: string;
  avatarUrl: string;
  bio: string;
  reasons: string[];
  matchPctDefault: number;
  passedChecksDefault: number;
  voicePitch?: number;
  voiceRate?: number;
  featured?: boolean;
}

export interface IdeaItem {
  id: string;
  channel: Exclude<ChannelId, 'all'>;
  title: string;
  hook: string;
  source: string;
  requiredScopes: string[];
  impossibleBefore: string;
  aiUnlock: string;
  firstStep: string;
  broadcastLine: string;
  query: string;
  pairKeys: [string, string];
  relLeft: string;
  relRight: string;
  isUserCreated?: boolean;
  /** High-signal outcome badge (e.g. FUNDRAISING, CASH-FLOW DEAL, CO-FOUNDER) */
  intentBadge?: string;
  /** Live feed recency label (e.g. "Live · 2m ago") */
  timestampLabel?: string;
  /** Concrete deal or match target (e.g. "$100K–$300K Seed", "Founding CTO") */
  dealTarget?: string;
  /** Crystal-clear 1-2 sentence statement of WHO is sought and WHAT the deal/collaboration outcome is */
  lookingFor?: string;
}

export const TONE_PRESETS: Array<{ id: TonePreset; label: string; temp: string }> = [
  { id: 'porcelain', label: 'Porcelain', temp: '5600K' },
  { id: 'alabaster', label: 'Alabaster', temp: '5400K' },
  { id: 'gallery', label: 'Gallery', temp: '5800K' },
  { id: 'studio', label: 'Studio', temp: '6000K' },
];

export const CHANNELS: Array<{ id: ChannelId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'frontier', label: 'Frontiers' },
  { id: 'humanity', label: 'Humanity' },
  { id: 'creation', label: 'Creation' },
];

export const FEATURED_FOUNDERS: FounderProfile[] = [
  {
    key: 'dir:angstrom-ai.com:jose-miguel-hernandez-lobato',
    name: 'Jose Miguel Hernandez Lobato',
    short: 'Miguel',
    role: 'Cambridge ML Professor · Ångström AI',
    org: 'Ångström AI',
    initials: 'JM',
    avatarUrl: '/portraits/23d7273e2fcfff56.jpg',
    bio: 'University of Cambridge ML professor and Ångström AI co-founder accelerating molecular free-energy simulation by orders of magnitude.',
    reasons: ['Generative molecular simulation', 'Drug binding free-energy benchmarks', 'Cambridge probabilistic ML lab'],
    matchPctDefault: 96,
    passedChecksDefault: 10,
    voicePitch: 0.88,
    voiceRate: 1.01,
    featured: true,
  },
  {
    key: 'dir:liquidenergy.world:sid-ravikumar',
    name: 'Sid Ravikumar',
    short: 'Sid',
    role: 'Founder & CEO · Liquid Energy',
    org: 'Liquid Energy',
    initials: 'SR',
    avatarUrl: '/portraits/2a33b2a1eca3c666.jpg',
    bio: 'Building factory-assembled, solar-coupled off-grid NanoDC compute modules that bypass multi-year grid interconnection queues.',
    reasons: ['Off-grid solar AI compute', 'Microgrid resilience architecture', 'Hardware deployment velocity'],
    matchPctDefault: 94,
    passedChecksDefault: 9,
    voicePitch: 0.94,
    voiceRate: 1.04,
    featured: true,
  },
  {
    key: 'dir:rasyn.ai:ansh-tiwari',
    name: 'Ansh Tiwari',
    short: 'Ansh',
    role: 'Founder & CEO · Rasyn',
    org: 'Rasyn',
    initials: 'AT',
    avatarUrl: '/portraits/70e98a74ba8f3b5a.jpg',
    bio: 'Caltech physicist and former NASA researcher building autonomous chemistry data, evaluation, and reaction reasoning infrastructure.',
    reasons: ['Autonomous reaction modeling', 'Caltech physics & NASA telemetry', 'Closed-loop wet-lab evaluation'],
    matchPctDefault: 95,
    passedChecksDefault: 9,
    voicePitch: 1.0,
    voiceRate: 1.04,
    featured: true,
  },
  {
    key: 'dir:koyal.ai:gauri-agarwal',
    name: 'Gauri Agarwal',
    short: 'Gauri',
    role: 'Co-Founder & CTO · Koyal AI',
    org: 'Koyal AI',
    initials: 'GA',
    avatarUrl: '/portraits/68cba071d28da28b.jpg',
    bio: 'MIT Media Lab and former Meta Video engineer turning audio scripts directly into cinema-grade AI narrative films.',
    reasons: ['Temporal consistency video pipelines', 'MIT Media Lab cinema tooling', 'Audio-to-film production stack'],
    matchPctDefault: 95,
    passedChecksDefault: 9,
    voicePitch: 1.12,
    voiceRate: 1.03,
    featured: true,
  },
  {
    key: 'dir:orcaaerospace.com:hakan-chunton',
    name: 'Hakan Chunton',
    short: 'Hakan',
    role: 'Founder & CTO · Orca Aerospace',
    org: 'Orca Aerospace',
    initials: 'HC',
    avatarUrl: '/portraits/9635bea0ad495c32.jpg',
    bio: 'MIT EECS & Aerospace engineer building onboard autonomous spacecraft navigators for millisecond orbital collision avoidance.',
    reasons: ['Orbital mechanics & trajectory control', 'Spacecraft telemetry processing', 'Real-time autonomous navigation'],
    matchPctDefault: 93,
    passedChecksDefault: 9,
    voicePitch: 0.91,
    voiceRate: 1.02,
    featured: true,
  },
  {
    key: 'dir:alterauth.com:srikar-dandamuraju',
    name: 'Srikar Dandamuraju',
    short: 'Srikar',
    role: 'Founder & CEO · Alter',
    org: 'Alter',
    initials: 'SD',
    avatarUrl: '/portraits/6399acf7bd055e92.jpg',
    bio: 'Architecting zero-trust identity and least-privilege cryptographic delegation infrastructure for autonomous AI agents.',
    reasons: ['Zero-trust cryptographic identity', 'Delegated key custody architecture', 'Agent permission enforcement'],
    matchPctDefault: 94,
    passedChecksDefault: 9,
    voicePitch: 0.96,
    voiceRate: 1.05,
    featured: true,
  },
];

export const PAIRED_FOUNDERS: FounderProfile[] = [
  {
    key: 'dir:research.repovive.com:shayan-chashm-jahan',
    name: 'Shayan Chashm Jahan',
    short: 'Shayan',
    role: 'CS PhD & IOI Gold Medalist · Repovive',
    org: 'Repovive',
    initials: 'SC',
    avatarUrl: '/portraits/2dbf9743217946fb.jpg',
    bio: 'University of Maryland CS PhD and national informatics olympiad gold medalist specializing in formal search and hard combinatorics.',
    reasons: ['Formal reasoning & proof search', 'Combinatorial optimization track record', 'IOI gold medalist algorithmic rigor'],
    matchPctDefault: 96,
    passedChecksDefault: 10,
  },
  {
    key: 'dir:conductorquantum.com:brandon-severin',
    name: 'Brandon Severin',
    short: 'Brandon',
    role: 'Oxford Quantum PhD & CEO · Conductor Quantum',
    org: 'Conductor Quantum',
    initials: 'BS',
    avatarUrl: '/portraits/8fa550ef3cfea9c4.jpg',
    bio: 'Oxford quantum physics PhD building high-precision mathematical modeling and complex system control engines.',
    reasons: ['Mathematical physics & state space search', 'Oxford quantum simulation background', 'High-precision optimization'],
    matchPctDefault: 93,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:daqstra.com:anchit-kumar',
    name: 'Anchit Kumar',
    short: 'Anchit',
    role: 'Founder & CTO · Daqstra',
    org: 'Daqstra',
    initials: 'AK',
    avatarUrl: '/portraits/bf40e6d95433b9fa.jpg',
    bio: 'YC founder specializing in automated multimodal research data orchestration and extracting high-confidence structure from noisy archives.',
    reasons: ['Noisy scientific dataset curation', 'Automated hypothesis pipelines', 'Multimodal archival indexing'],
    matchPctDefault: 92,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:deepreach.ai:chris-liu',
    name: 'Chris Liu',
    short: 'Chris',
    role: 'Founder & CTO · DeepReach',
    org: 'DeepReach',
    initials: 'CL',
    avatarUrl: '/portraits/2b630f11034f5621.jpg',
    bio: 'Former staff research engineer focused on multimodal visual reconstruction, unsupervised alignment, and cross-lingual knowledge graphs.',
    reasons: ['Unsupervised cross-lingual alignment', 'Visual glyph restoration models', 'Large-scale embedding clustering'],
    matchPctDefault: 95,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:pando.bio:will-cao',
    name: 'Will Cao',
    short: 'Will',
    role: 'PhD & CEO · Pando Bioscience',
    org: 'Pando Bioscience',
    initials: 'WC',
    avatarUrl: '/portraits/a68dd23e713776e8.jpg',
    bio: 'Molecular biology PhD combining high-throughput computation and synthetic biology to screen novel functional enzymes at scale.',
    reasons: ['High-throughput enzyme assay design', 'Synthetic biology wet-lab execution', 'Halophilic protein stability'],
    matchPctDefault: 94,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:tamarind.bio:sherry-liu',
    name: 'Sherry Liu',
    short: 'Sherry',
    role: 'Founder · Tamarind Bio',
    org: 'Tamarind Bio',
    initials: 'SL',
    avatarUrl: '/portraits/d7a25731b71ffad2.jpg',
    bio: 'Building turnkey generative protein design infrastructure that runs ESM and RFdiffusion enzyme campaigns in hours.',
    reasons: ['ESM & RFdiffusion compute orchestration', 'De novo catalytic site design', 'Rapid sequence-to-structure triage'],
    matchPctDefault: 96,
    passedChecksDefault: 10,
  },
  {
    key: 'dir:navier.ai:cameron-flannery',
    name: 'Cameron Flannery',
    short: 'Cameron',
    role: 'Aerospace Engineer & Founder · Navier AI',
    org: 'Navier AI',
    initials: 'CF',
    avatarUrl: '/portraits/d33571d9bb96ae2c.jpg',
    bio: 'Aerospace engineer who has built rocket engines and satellites, specializing in physics simulation and faint astronomical time-series signals.',
    reasons: ['Physics-informed signal denoising', 'Spacecraft & sensor telemetry', 'Transit light-curve anomaly detection'],
    matchPctDefault: 95,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:elbic.com:viktor-presber',
    name: 'Viktor Presber',
    short: 'Viktor',
    role: 'Founder · KugelAudio',
    org: 'KugelAudio',
    initials: 'VP',
    avatarUrl: '/portraits/bffa416dfb4754d4.jpg',
    bio: 'Foundation speech and bio-acoustic model founder clustering unlabeled acoustic streams into structured phoneme lexicons.',
    reasons: ['Self-supervised acoustic tokenization', 'Unlabeled bio-signal clustering', 'Low-SNR hydrophone modeling'],
    matchPctDefault: 95,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:willowvoice.com:allan-guo',
    name: 'Allan Guo',
    short: 'Allan',
    role: 'Stanford Neuro + ML · CEO, Willow',
    org: 'Willow',
    initials: 'AG',
    avatarUrl: '/portraits/c7e87083fd5b72df.jpg',
    bio: 'Stanford CS and Medical School neuroscience researcher focused on low-latency neural speech intent decoding and voice interfaces.',
    reasons: ['Non-invasive neural intent decoding', 'Stanford neuro + ML research', 'Sub-100ms speech interaction'],
    matchPctDefault: 96,
    passedChecksDefault: 10,
  },
  {
    key: 'dir:blank.bio:jonny-hsu',
    name: 'Jonny Hsu',
    short: 'Jonny',
    role: 'Founder & CEO · Blank Bio',
    org: 'Blank Bio',
    initials: 'JH',
    avatarUrl: '/portraits/ddb71bde1c403b0c.jpg',
    bio: 'Early Valence Discovery builder developing RNA foundation models and molecular target discovery for underserved rare diseases.',
    reasons: ['Rare disease molecular target screening', 'RNA & small-molecule repurposing', 'Preclinical validation network'],
    matchPctDefault: 95,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:elbic.com:kajo-kratzenstein',
    name: 'Kajo Kratzenstein',
    short: 'Kajo',
    role: 'Founder & CTO · KugelAudio',
    org: 'KugelAudio',
    initials: 'KK',
    avatarUrl: '/portraits/58a1ef0478282b87.jpg',
    bio: 'Real-time audio foundation model architect building zero-shot voice preservation and ultra-low-latency streaming synthesis.',
    reasons: ['Zero-shot voice cloning fidelity', 'Streaming millisecond audio synthesis', 'Assistive speech ergonomics'],
    matchPctDefault: 94,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:mousecat.ai:nicholas-aldridge',
    name: 'Nicholas Aldridge',
    short: 'Nicholas',
    role: 'MCP Core Maintainer & CEO · MouseCat',
    org: 'MouseCat',
    initials: 'NA',
    avatarUrl: '/portraits/95f3ced1b10cff99.jpg',
    bio: 'Core MCP maintainer dedicated to local-first memory protocols, durable personal archives, and sovereign user data ownership.',
    reasons: ['Local-first encrypted memory vaults', 'Long-horizon personal knowledge graphs', 'Sovereign key-backed storage'],
    matchPctDefault: 95,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:glass.health:dereck-paul',
    name: 'Dereck Paul',
    short: 'Dereck',
    role: 'MD & CEO · Glass Health',
    org: 'Glass Health',
    initials: 'DP',
    avatarUrl: '/portraits/dc867f917554c523.jpg',
    bio: 'Internal medicine physician building evidence-based clinical AI reasoning systems grounded in peer-reviewed trials.',
    reasons: ['Clinical trial evidence synthesis', 'MD-verified safety guardrails', 'N=1 biomarker protocol design'],
    matchPctDefault: 96,
    passedChecksDefault: 10,
  },
  {
    key: 'dir:askanatomic.com:abhishek-bhayana',
    name: 'Abhishek Bhayana',
    short: 'Abhishek',
    role: 'Founder & CEO · Anatomic',
    org: 'Anatomic',
    initials: 'AB',
    avatarUrl: '/portraits/9c923f2dc0831f7a.jpg',
    bio: 'Building real-world medical imaging, longitudinal biomarker, and verifiable clinical data pipelines.',
    reasons: ['Longitudinal biomarker telemetry', 'Lab & wearable data normalization', 'Empirical clinical validation'],
    matchPctDefault: 93,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:interfaze.ai:yoeven-d-khemlani',
    name: 'Yoeven D Khemlani',
    short: 'Yoeven',
    role: 'Founder & CEO · Interfaze',
    org: 'Interfaze',
    initials: 'YK',
    avatarUrl: '/portraits/7c3ea1a31dc48ecb.jpg',
    bio: '8-year edge computer vision researcher and repeat founder building ultra-low-power millisecond scene perception.',
    reasons: ['Edge vision under 1W power envelope', 'Sub-30ms obstacle segmentation', 'Compact micro-camera optics'],
    matchPctDefault: 94,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:markovstudios.com:harish-ashok',
    name: 'Harish Ashok',
    short: 'Harish',
    role: 'Founder & CTO · Markov',
    org: 'Markov',
    initials: 'HA',
    avatarUrl: '/portraits/5c4f329d99f7dc75.jpg',
    bio: 'Former robotics founder specializing in embedded AI hardware, bone-conduction spatial audio, and wearable haptic prototyping.',
    reasons: ['Sub-$150 BOM wearable prototyping', 'Spatial haptic & bone-conduction hardware', 'Open-source assistive manufacturing'],
    matchPctDefault: 93,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:wondercraft.ai:youssef-rizk',
    name: 'Youssef Rizk',
    short: 'Youssef',
    role: 'Co-Founder · Wondercraft',
    org: 'Wondercraft',
    initials: 'YR',
    avatarUrl: '/portraits/dbd329fb1215e2f5.jpg',
    bio: 'Former Palantir engineer building AI audio production studios that transform symbolic manuscripts into concert-ready spatial sound.',
    reasons: ['Symbolic-to-orchestral audio rendering', 'Multi-track acoustic mastering', 'Live spatial sound direction'],
    matchPctDefault: 94,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:summerengine.com:marcus-teller',
    name: 'Marcus Teller',
    short: 'Marcus',
    role: 'Co-Founder & CTO · Summer Engine',
    org: 'Summer Engine',
    initials: 'MT',
    avatarUrl: '/portraits/11520f2cfc47c310.jpg',
    bio: 'Building collaborative 3D world engines where solo directors and AI agents co-produce feature-length visual effects.',
    reasons: ['Real-time 3D scene & camera direction', 'Solo VFX pipeline compression', 'Agent-assisted world continuity'],
    matchPctDefault: 94,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:plumefinder.com:marc-w',
    name: 'Marc W',
    short: 'Marc',
    role: 'Founder & CEO · Plume',
    org: 'Plume',
    initials: 'MW',
    avatarUrl: '/portraits/5997e429859c0271.jpg',
    bio: 'Energy transition and geospatial climate risk modeler pinpointing vulnerable grid and flood nodes using open atmospheric data.',
    reasons: ['Geospatial flood & grid stress modeling', 'Neural surrogate weather ensembles', 'Substation vulnerability mapping'],
    matchPctDefault: 95,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:pangolin.net:owen-schwartz',
    name: 'Owen Schwartz',
    short: 'Owen',
    role: 'Co-Founder · Pangolin',
    org: 'Pangolin',
    initials: 'OS',
    avatarUrl: '/portraits/568d9e21b9e97d1c.jpg',
    bio: 'Open-source zero-trust networking and decentralized tunnel author building censorship-resistant peer-to-peer collaboration meshes.',
    reasons: ['Censorship-resistant P2P relays', 'Encrypted cross-border routing', 'Open-source protocol stewardship'],
    matchPctDefault: 95,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:decuff.ai:maceo-cardinale-kwik',
    name: 'Maceo Cardinale Kwik',
    short: 'Maceo',
    role: 'Founder & CEO · decuff',
    org: 'decuff',
    initials: 'MK',
    avatarUrl: '/portraits/4f4fcd44550c58b9.jpg',
    bio: 'Focused on open-weight multilingual inference networks that eliminate language barriers for independent inventors worldwide.',
    reasons: ['Low-resource language AI translation', 'Open-weight distributed inference', 'Cross-lingual technical alignment'],
    matchPctDefault: 93,
    passedChecksDefault: 9,
  },
  {
    key: 'dir:shepherdrobotics.ai:david-fang',
    name: 'David Fang',
    short: 'David',
    role: 'Ex-Dyna Robotics Scientist · Shepherd',
    org: 'Shepherd Robotics',
    initials: 'DF',
    avatarUrl: '/portraits/8285d07d6b01b27f.jpg',
    bio: 'Former Dyna Robotics research scientist specializing in embodied actuator control and rapid open-hardware robotics iteration.',
    reasons: ['Embodied motor control & kinematics', 'Rapid open-hardware assembly', 'Sim-to-real transfer validation'],
    matchPctDefault: 96,
    passedChecksDefault: 10,
  },
  {
    key: 'dir:outerport.com:towaki-takikawa',
    name: 'Towaki Takikawa',
    short: 'Towaki',
    role: 'Ex-NVIDIA Researcher & CEO · Outerport',
    org: 'Outerport',
    initials: 'TT',
    avatarUrl: '/portraits/adeb91bdbd8d067b.jpg',
    bio: 'Former NVIDIA neural fields and 3D physics simulation scientist enabling solo builders to ship manufacturable parametric CAD.',
    reasons: ['Parametric CAD & neural 3D geometry', 'Rigid-body physics verification', 'Direct-to-fab 3D printing pipeline'],
    matchPctDefault: 95,
    passedChecksDefault: 9,
  },
];

const ASSET_BASE = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
const withBase = (url: string) => (url.startsWith('/portraits/') ? `${ASSET_BASE}${url.slice(1)}` : url);

FEATURED_FOUNDERS.forEach((f) => {
  f.avatarUrl = withBase(f.avatarUrl);
});
PAIRED_FOUNDERS.forEach((f) => {
  f.avatarUrl = withBase(f.avatarUrl);
});

export const ALL_LOCAL_FOUNDERS: FounderProfile[] = [...FEATURED_FOUNDERS, ...PAIRED_FOUNDERS];

export const FOUNDER_BY_KEY: Record<string, FounderProfile> = Object.fromEntries(
  ALL_LOCAL_FOUNDERS.map((f) => [f.key, f]),
);

/**
 * 16 Crystal-Clear, High-Signal People-Finding, Deal-Matching & Frontier Collaboration Intents.
 * Distributed across 4 calm porcelain lanes (4 unique cards per lane, zero cryptic riddles).
 */
export const INITIAL_IDEAS: IdeaItem[] = [
  // ========== LANE 1: CASH-FLOW, LIQUIDITY & FUNDRAISING ==========
  {
    id: 'cashflow-saas-listing',
    channel: 'creation',
    intentBadge: 'CASH-FLOW DEAL',
    timestampLabel: 'Live · 2m ago',
    dealTarget: '$50K–$500K Cash-Flow',
    title: 'List Profitable AI SaaS Cash-Flow for Non-Dilutive Liquidity',
    lookingFor:
      'Seeking profitable B2B AI & SaaS founders ($20K–$200K MRR) who want to sell 12–24 months of verified recurring cash-flow directly to capital buyers without giving up equity.',
    hook: 'Match verified recurring-revenue founders with non-dilutive cash-flow buyers in 48 hours via Twin pre-qualification.',
    source: 'Cash-Flow Exchange · Revenue Listing',
    requiredScopes: [],
    impossibleBefore:
      'Profitable founders had to choose between slow 6-month VC dilution or predatory merchant cash advances with opaque terms.',
    aiUnlock:
      'AI Twins pre-verify Stripe/ARR unit economics and match founders directly with aligned yield buyers and credit funds.',
    firstStep:
      'Have your Twin pre-qualify 4 fintech and SaaS founders with verified MRR and open direct deal rooms today.',
    broadcastLine:
      'Cash-flow listing live: connecting profitable AI SaaS founders ($20K+ MRR) with non-dilutive liquidity buyers for $50K–$500K blocks.',
    query: 'saas founder revenue fintech payments billing treasury capital credit liquidity cash flow b2b',
    pairKeys: ['dir:alterauth.com:srikar-dandamuraju', 'dir:daqstra.com:anchit-kumar'],
    relLeft: 'Revenue Verification',
    relRight: 'Capital Matching',
  },
  {
    id: 'seed-ai-infra-round',
    channel: 'frontier',
    intentBadge: 'FUNDRAISING',
    timestampLabel: 'Active · 4m ago',
    dealTarget: '$100K–$300K Seed',
    title: 'AI Infrastructure Angels & Seed Funds Writing $100K–$300K Checks',
    lookingFor:
      'Raising a $2M seed round for low-latency agent runtime infrastructure. Looking for operator-angels and technical seed partners who have backed dev-tools or GPU cloud companies.',
    hook: 'Skip cold decks—let your 1:1 Twin pre-screen check size, thesis fit, and founder references before you take a single call.',
    source: 'Seed Fundraising · AI Infrastructure',
    requiredScopes: [],
    impossibleBefore:
      'Founders burned 4 months sending hundreds of cold investor emails with sub-3% response rates and mismatched check sizes.',
    aiUnlock:
      'Multi-platform hunting across X, LinkedIn, and 2,174 verified founders surfaces active check-writers, while Twin-to-Twin pre-chat confirms thesis alignment upfront.',
    firstStep:
      'Run Twin-to-Twin pre-qualification against 4 AI infra founders and operator angels to lock warm introductions.',
    broadcastLine:
      'Fundraising intent active: matching technical AI infrastructure founders with operator angels and seed leads writing $100K–$300K checks.',
    query: 'ai infrastructure cloud gpu compute distributed systems developer tools seed investor founder ceo',
    pairKeys: ['dir:mousecat.ai:nicholas-aldridge', 'dir:alterauth.com:srikar-dandamuraju'],
    relLeft: 'Infra Architecture',
    relRight: 'Operator Angels',
  },
  {
    id: 'pre-ipo-secondary-liquidity',
    channel: 'creation',
    intentBadge: 'LIQUIDITY',
    timestampLabel: 'Live · 7m ago',
    dealTarget: '$250K–$2M Blocks',
    title: 'Pre-IPO Secondary Liquidity Orderbook for AI & Robotics Shares',
    lookingFor:
      'Connecting early employees and seed angels holding late-stage AI, aerospace, and robotics equity with verified institutional buyers and family offices seeking direct secondary blocks.',
    hook: 'Direct peer-to-peer secondary discovery with cryptographic trust commitments and zero broker spam.',
    source: 'Secondary Liquidity · Direct Orderbook',
    requiredScopes: [],
    impossibleBefore:
      'Pre-IPO share transfers were trapped behind opaque 5% brokerage chains, stale spreadsheets, and unverified counterparties.',
    aiUnlock:
      'Proxy Twins anonymously pre-match block size, valuation band, and ROFR structure before either counterparty reveals identity.',
    firstStep:
      'Hunt verified robotics and aerospace founders/angels and pre-qualify secondary appetite via Twin negotiation.',
    broadcastLine:
      'Secondary liquidity match: pairing verified late-stage AI and robotics shareholders with direct $250K–$2M institutional buyers.',
    query: 'exchange trading liquidity secondary market finance venture capital aerospace robotics founder',
    pairKeys: ['dir:orcaaerospace.com:hakan-chunton', 'dir:shepherdrobotics.ai:david-fang'],
    relLeft: 'Direct Sellers',
    relRight: 'Verified Buyers',
  },
  {
    id: 'founding-cto-voice-ai',
    channel: 'frontier',
    intentBadge: 'CO-FOUNDER',
    timestampLabel: 'Urgent · 11m ago',
    dealTarget: 'Founding CTO · Equity',
    title: 'Founding CTO Wanted: Sub-200ms Real-Time Voice & Audio AI',
    lookingFor:
      'Seeking a hands-on Founding CTO with WebRTC, streaming ASR/TTS, or neural audio foundation model experience to co-lead a funded real-time voice agent platform.',
    hook: 'Find engineers who actually ship sub-200ms audio pipelines on GitHub and X—pre-qualified on equity, velocity, and stack.',
    source: 'Co-Founder Search · Voice AI',
    requiredScopes: [],
    impossibleBefore:
      'Traditional recruiting agencies flood founders with generic resumes while elite real-time audio builders never apply on job boards.',
    aiUnlock:
      'Live GitHub + X + Founder Graph discovery pinpoints active streaming-audio authors, and Twins pre-align on architecture and equity split.',
    firstStep:
      'Pre-match audio model founders Viktor and Kajo plus live GitHub WebRTC authors for a 15-minute technical deep dive.',
    broadcastLine:
      'Urgent co-founder search: hunting a hands-on Founding CTO who has shipped WebRTC and streaming neural voice systems.',
    query: 'voice audio speech realtime webrtc tts asr streaming synthesis foundation model cto founder',
    pairKeys: ['dir:elbic.com:viktor-presber', 'dir:elbic.com:kajo-kratzenstein'],
    relLeft: 'Audio Models',
    relRight: 'WebRTC Systems',
  },

  // ========== LANE 2: ENTERPRISE BUYERS, AI TALENT & BIOTECH DEALS ==========
  {
    id: 'enterprise-ciso-agent-auth',
    channel: 'frontier',
    intentBadge: 'ENTERPRISE',
    timestampLabel: 'Active · 14m ago',
    dealTarget: '10x Enterprise Intro',
    title: 'Enterprise Design Partners for Zero-Trust AI Agent Identity',
    lookingFor:
      'Looking for 10 security VPs, CISOs, and fintech platform leads deploying autonomous agents in production who need cryptographic permission boundaries and audit trails.',
    hook: 'Convert cold enterprise outreach into Twin-negotiated 30-day paid pilots with security decision-makers.',
    source: 'Enterprise GTM · Agent Security',
    requiredScopes: [],
    impossibleBefore:
      'Breaking into Fortune 500 security teams took 9 months of cold SDR cadences that CISOs delete on sight.',
    aiUnlock:
      'Your Twin pre-screens each target’s live compliance stack and negotiates a scoped pilot charter before requesting a 15-minute intro.',
    firstStep:
      'Run Twin pre-qualification on security founders Srikar and Owen to map warm CISO introductions and pilot criteria.',
    broadcastLine:
      'Enterprise pilot hunt: sourcing 10 CISOs and fintech security leads needing zero-trust identity for production AI agents.',
    query: 'security identity authentication zero trust cryptography compliance enterprise ciso fintech founder',
    pairKeys: ['dir:alterauth.com:srikar-dandamuraju', 'dir:pangolin.net:owen-schwartz'],
    relLeft: 'Zero-Trust Auth',
    relRight: 'Enterprise Security',
  },
  {
    id: 'principal-gpu-ml-systems',
    channel: 'frontier',
    intentBadge: 'AI TALENT',
    timestampLabel: 'Live · 17m ago',
    dealTarget: '$350K+ · Founding Eng',
    title: 'Principal ML Systems Engineer: CUDA Kernels & Inference Scaling',
    lookingFor:
      'Hiring a Principal ML Systems Engineer or research co-founder who has optimized vLLM, TensorRT, or custom CUDA kernels to cut multimodal inference latency by 5x.',
    hook: 'Source top 0.1% kernel and compiler engineers directly from GitHub commits, X threads, and founder networks.',
    source: 'Technical Recruiting · GPU Systems',
    requiredScopes: [],
    impossibleBefore:
      'Top ML systems engineers ignore LinkedIn InMail and rarely update resumes, leaving teams stuck for months.',
    aiUnlock:
      'Cross-platform GitHub + X hunting surfaces engineers publishing real kernel benchmarks, while Twins run an instant technical mutual-fit check.',
    firstStep:
      'Hunt GitHub and corpus builders in inference optimization and dispatch Twin-negotiated peer engineering notes.',
    broadcastLine:
      'AI talent hunt live: recruiting a Principal ML Systems Engineer with production CUDA kernel and distributed inference track record.',
    query: 'ml systems cuda kernel compiler gpu distributed inference optimization researcher engineer founder',
    pairKeys: ['dir:outerport.com:towaki-takikawa', 'dir:decuff.ai:maceo-cardinale-kwik'],
    relLeft: 'GPU Kernels',
    relRight: 'Distributed Inference',
  },
  {
    id: 'biotech-protein-assay-partners',
    channel: 'humanity',
    intentBadge: 'BIOTECH',
    timestampLabel: 'Active · 21m ago',
    dealTarget: 'Wet-Lab + Seed Co-Lead',
    title: 'Biotech Co-Development: Generative Protein Design & Wet-Lab Assays',
    lookingFor:
      'Seeking computational biology founders, cloud wet-lab partners, and bio-VCs to co-develop salt-tolerant industrial enzymes and novel therapeutic binders.',
    hook: 'Connect generative protein compute teams directly with high-throughput assay labs and biotech seed leads.',
    source: 'Biotech Deal · Synthetic Biology',
    requiredScopes: [],
    impossibleBefore:
      'Computational bio teams and wet-lab execution partners operated in siloed academic and pharma circles with slow BD cycles.',
    aiUnlock:
      'Twins pre-match assay throughput, IP split, and target class between protein-AI builders and synthetic biology labs in minutes.',
    firstStep:
      'Pair protein-AI founder Sherry with synthetic biology CEO Will and hunt active biotech seed partners.',
    broadcastLine:
      'Biotech collaboration active: matching generative protein design teams with high-throughput wet-lab assay partners and bio-VCs.',
    query: 'protein design enzyme synthetic biology biotech drug discovery wet lab pharma founder phd',
    pairKeys: ['dir:tamarind.bio:sherry-liu', 'dir:pando.bio:will-cao'],
    relLeft: 'Protein AI',
    relRight: 'Wet-Lab Assay',
  },
  {
    id: 'offgrid-solar-datacenter-finance',
    channel: 'frontier',
    intentBadge: 'DEEP TECH',
    timestampLabel: 'Live · 25m ago',
    dealTarget: '$1M–$5M Project Debt',
    title: 'Off-Grid Solar AI Data Centers: Project Finance & Compute Offtake',
    lookingFor:
      'Seeking infrastructure debt funds, energy project financiers, and AI labs looking to buy off-grid modular GPU compute that bypasses 4-year utility interconnection queues.',
    hook: 'Match off-grid NanoDC hardware founders with compute buyers and climate-infrastructure project capital.',
    source: 'Deep Tech · Energy & Compute',
    requiredScopes: [],
    impossibleBefore:
      'AI hardware founders struggled to bridge the language gap between GPU compute buyers and traditional energy project finance.',
    aiUnlock:
      'Twins pre-qualify MW capacity, $/kWh economics, and offtake creditworthiness before structuring live capital calls.',
    firstStep:
      'Connect off-grid compute CEO Sid with climate-grid founder Marc to line up project finance and compute offtake.',
    broadcastLine:
      'Deep-tech finance live: matching off-grid solar AI compute modules with $1M–$5M project debt and GPU offtake buyers.',
    query: 'energy solar grid datacenter compute hardware climate infrastructure project finance founder ceo',
    pairKeys: ['dir:liquidenergy.world:sid-ravikumar', 'dir:plumefinder.com:marc-w'],
    relLeft: 'Off-Grid Compute',
    relRight: 'Grid Finance',
  },

  // ========== LANE 3: BUYERS, CLINICAL PILOTS, STUDIO DEALS & RESEARCH ==========
  {
    id: 'cashflow-yield-buyers-b2b',
    channel: 'creation',
    intentBadge: 'CASH-FLOW DEAL',
    timestampLabel: 'Active · 29m ago',
    dealTarget: '18%–24% Target Yield',
    title: 'Capital Buyers Acquiring Verified B2B SaaS Recurring Revenue Streams',
    lookingFor:
      'Deploying $2M across 10–15 profitable software businesses with >85% gross margin and low churn. Seeking founders or micro-PE operators ready to list cash-flow tranches.',
    hook: 'Direct buyer-side mandate: pre-qualify revenue quality, retention cohorts, and payout cadence via Twin-to-Twin negotiation.',
    source: 'Cash-Flow Exchange · Buyer Mandate',
    requiredScopes: [],
    impossibleBefore:
      'Private yield buyers spent months on broker marketplaces sifting through unverified P&Ls and inflated projections.',
    aiUnlock:
      'Buyer Twins automatically screen founder portfolios across verified startup graphs and rank the highest-fit cash-flow deals.',
    firstStep:
      'Sweep profitable B2B SaaS founders across LinkedIn, X, and the 2,174 Graph and run parallel Twin pre-qualification.',
    broadcastLine:
      'Buyer mandate live: $2M capital pool hunting profitable B2B SaaS founders for direct recurring revenue cash-flow tranches.',
    query: 'b2b saas enterprise analytics automation workflow profitable recurring revenue founder ceo',
    pairKeys: ['dir:daqstra.com:anchit-kumar', 'dir:deepreach.ai:chris-liu'],
    relLeft: 'Yield Mandate',
    relRight: 'Verified SaaS',
  },
  {
    id: 'rare-disease-ai-preseed',
    channel: 'humanity',
    intentBadge: 'FUNDRAISING',
    timestampLabel: 'Live · 33m ago',
    dealTarget: 'Bio-VC Lead · $1M+',
    title: 'Lead Investor Search: AI Drug Repurposing for Rare Diseases ($3M Round)',
    lookingFor:
      'Raising $3M to validate 10 repurposed approved compounds for underserved orphan diseases. Looking for a life-science lead investor and translational clinical advisors.',
    hook: 'Connect computational drug-repurposing founders directly with biotech lead investors and clinical MDs.',
    source: 'Healthcare Fundraising · Rare Disease',
    requiredScopes: [],
    impossibleBefore:
      'Orphan drug programs lacked pharma backing and struggled to reach the small global set of thesis-aligned bio-investors.',
    aiUnlock:
      'Twins present molecular free-energy evidence and clinical trial feasibility directly to bio-VCs and physician-founders.',
    firstStep:
      'Match RNA therapeutics CEO Jonny with Cambridge molecular ML professor Miguel and hunt bio-seed investors.',
    broadcastLine:
      'Biotech seed round: hunting a $1M+ lead investor and clinical advisors for AI-accelerated orphan disease drug repurposing.',
    query: 'computational biology drug discovery molecular ml therapeutics rare disease biotech investor founder',
    pairKeys: ['dir:blank.bio:jonny-hsu', 'dir:angstrom-ai.com:jose-miguel-hernandez-lobato'],
    relLeft: 'Target Discovery',
    relRight: 'Molecular ML',
  },
  {
    id: 'founding-robotics-hardware-lead',
    channel: 'creation',
    intentBadge: 'CO-FOUNDER',
    timestampLabel: 'Urgent · 38m ago',
    dealTarget: 'Head of Mechatronics',
    title: 'Founding Robotics Lead: Embodied Actuators & Rapid Hardware Sprints',
    lookingFor:
      'Seeking a Founding Mechatronics / Robotics Lead who has shipped physical actuators, embedded PCBs, or sim-to-real control policies to build our flagship prototype in 14 days.',
    hook: 'Find hands-on hardware and robotics builders across GitHub, X, and founder networks—zero recruiting fluff.',
    source: 'Co-Founder Search · Embodied AI',
    requiredScopes: [],
    impossibleBefore:
      'Hardware leaders with both CAD fabrication and RL motor-control depth are rare and almost never visible to cold recruiters.',
    aiUnlock:
      'Multi-platform hunting locates open-hardware and robotics builders directly, while Twins pre-vet BOM, timeline, and equity expectations.',
    firstStep:
      'Pre-qualify robotics scientist David and neural-CAD founder Towaki alongside live GitHub robotics maintainers.',
    broadcastLine:
      'Urgent robotics search: recruiting a Founding Mechatronics Lead experienced in embodied actuators and sim-to-real hardware sprints.',
    query: 'robotics embodied ai hardware actuator mechatronics cad pcb drone control founder engineer',
    pairKeys: ['dir:shepherdrobotics.ai:david-fang', 'dir:outerport.com:towaki-takikawa'],
    relLeft: 'Embodied Control',
    relRight: 'Neural CAD',
  },
  {
    id: 'enterprise-clinical-biomarker-pilots',
    channel: 'humanity',
    intentBadge: 'ENTERPRISE',
    timestampLabel: 'Active · 42m ago',
    dealTarget: 'Health System Pilots',
    title: 'Clinical Buyers & Health Systems for Evidence-Based Biomarker AI',
    lookingFor:
      'Looking for chief medical officers, longevity clinic directors, and diagnostic lab executives ready to pilot automated clinical trial synthesis and longitudinal biomarker tracking.',
    hook: 'Bridge MD-verified clinical AI founders directly with healthcare buyers and diagnostic partners.',
    source: 'Enterprise Health · Clinical Pilots',
    requiredScopes: ['calendar'],
    impossibleBefore:
      'Selling clinical AI into medical groups required years of conference networking before reaching a single practicing CMO.',
    aiUnlock:
      'Twins pre-verify HIPAA readiness, clinical accuracy benchmarks, and EHR integration scope before booking physician calls.',
    firstStep:
      'Connect clinical AI physician Dereck with biomarker founder Abhishek and hunt healthcare operator buyers.',
    broadcastLine:
      'Healthcare enterprise match: connecting MD-verified clinical AI with longevity clinics and health system pilot buyers.',
    query: 'clinical ai medicine health tech biomarkers diagnostics longevity physician hospital founder md',
    pairKeys: ['dir:glass.health:dereck-paul', 'dir:askanatomic.com:abhishek-bhayana'],
    relLeft: 'Clinical AI',
    relRight: 'Biomarker Data',
  },

  // ========== LANE 4: CREATIVE FINANCING, FORMAL AI, NEURO & CLIMATE BUYERS ==========
  {
    id: 'ai-cinema-slate-financing',
    channel: 'creation',
    intentBadge: 'FUNDRAISING',
    timestampLabel: 'Live · 46m ago',
    dealTarget: '$500K–$1.5M Slate',
    title: 'AI Cinema & 3D World Studio: Co-Production & Media Financing Partners',
    lookingFor:
      'Seeking entertainment angels, media funds, and distribution executives to co-finance a 90-minute AI-native sci-fi feature produced by a 3-person team at 1/20th traditional VFX cost.',
    hook: 'Match AI filmmaking CTOs and 3D world-engine founders with bold media financiers and festival distributors.',
    source: 'Media Deal · AI Cinema Production',
    requiredScopes: [],
    impossibleBefore:
      'Independent sci-fi films needed $20M+ studio greenlights, shutting out small technical director teams.',
    aiUnlock:
      'Character-consistent video generation and real-time 3D world engines shrink budgets 20x, while Twins match creative tech teams with financiers.',
    firstStep:
      'Connect AI cinema CTO Gauri with 3D world engine founder Marcus and source media angels.',
    broadcastLine:
      'Media financing live: pairing AI filmmaking and 3D world-engine founders with $500K–$1.5M co-production partners.',
    query: 'ai video filmmaking cinema 3d world engine vfx creative media studio audio director founder',
    pairKeys: ['dir:koyal.ai:gauri-agarwal', 'dir:summerengine.com:marcus-teller'],
    relLeft: 'AI Cinema',
    relRight: '3D World Engine',
  },
  {
    id: 'formal-verification-research-cofounder',
    channel: 'frontier',
    intentBadge: 'AI TALENT',
    timestampLabel: 'Active · 51m ago',
    dealTarget: 'Research Co-Founder',
    title: 'Formal Verification & Lean 4 Proof-Search Co-Founder for Mission-Critical AI',
    lookingFor:
      'Seeking an IOI/IMO medalist, Lean 4 contributor, or formal methods PhD to co-found an AI verification engine guaranteeing bug-free smart contracts, aerospace code, and math proofs.',
    hook: 'Hunt proven theorem-proving and formal-verification builders across GitHub, X, and academic founder graphs.',
    source: 'Deep-Tech Co-Founder · Formal AI',
    requiredScopes: [],
    impossibleBefore:
      'Elite formal-methods researchers were scattered across small university labs and invisible to commercial founding teams.',
    aiUnlock:
      'Cross-platform discovery finds active Lean 4 and proof-search authors while Twins align on commercial use cases and compute grants.',
    firstStep:
      'Pre-qualify formal search PhD Shayan and quantum math CEO Brandon alongside live GitHub Lean 4 contributors.',
    broadcastLine:
      'Research co-founder search: hunting Lean 4 and formal verification PhDs to build mathematically verified AI code engines.',
    query: 'formal verification lean theorem proof math combinatorics cryptography quantum researcher phd founder',
    pairKeys: ['dir:research.repovive.com:shayan-chashm-jahan', 'dir:conductorquantum.com:brandon-severin'],
    relLeft: 'Formal Search',
    relRight: 'Math Modeling',
  },
  {
    id: 'assistive-neuro-hardware-angels',
    channel: 'humanity',
    intentBadge: 'BIOTECH',
    timestampLabel: 'Live · 56m ago',
    dealTarget: '$50K–$250K Angels',
    title: 'Non-Invasive Neural Voice & Sensory Wearables: Angel Syndicate & Advisors',
    lookingFor:
      'Building sub-$150 edge-vision sensory glasses and non-invasive EMG voice restoration for ALS patients. Seeking impact angels, hardware advisors, and FDA regulatory partners.',
    hook: 'Unite neuro-voice researchers, edge-vision hardware builders, and mission-driven angel syndicates.',
    source: 'Neuro-Hardware · Angel Syndicate',
    requiredScopes: [],
    impossibleBefore:
      'Assistive neuro-hardware fell into the funding gap between consumer electronics VCs and clinical med-device funds.',
    aiUnlock:
      'Twins rapidly surface mission-aligned hardware angels and clinical advisors who have navigated non-invasive wearable launches.',
    firstStep:
      'Match Stanford neuro-voice CEO Allan with edge-vision founder Yoeven and wearable CTO Harish.',
    broadcastLine:
      'Impact angel syndicate live: backing non-invasive neural voice restoration and $150 edge-vision assistive glasses.',
    query: 'neuroscience voice synthesis edge computer vision wearable hardware assistive medical angel founder',
    pairKeys: ['dir:willowvoice.com:allan-guo', 'dir:interfaze.ai:yoeven-d-khemlani'],
    relLeft: 'Neural Voice',
    relRight: 'Edge Hardware',
  },
  {
    id: 'utility-grid-storm-risk-buyers',
    channel: 'frontier',
    intentBadge: 'DEEP TECH',
    timestampLabel: 'Active · 1h ago',
    dealTarget: '5x Utility Contracts',
    title: 'Utility & Insurtech Buyers for AI Storm & Substation Risk Simulation',
    lookingFor:
      'Seeking electric utility executives, reinsurance underwriters, and municipal resilience directors who need 100,000-scenario local storm and grid-outage forecasting.',
    hook: 'Connect neural weather & geospatial physics founders with enterprise utility and insurance buyers.',
    source: 'Climate Enterprise · Grid Resilience',
    requiredScopes: ['email'],
    impossibleBefore:
      'Selling neural physics simulations into conservative utilities and insurers required warm industry credibility and ROI proof.',
    aiUnlock:
      'Twins run tailored regional outage-loss estimates during pre-qualification so utility buyers enter calls ready to pilot.',
    firstStep:
      'Pair climate-grid founder Marc with aerospace physics modeler Cameron and hunt utility/insurtech decision-makers.',
    broadcastLine:
      'Utility buyer hunt active: matching neural storm-risk simulation founders with 5 electric utility and reinsurance pilot contracts.',
    query: 'climate weather geospatial energy grid utility insurance physics simulation resilience founder',
    pairKeys: ['dir:plumefinder.com:marc-w', 'dir:navier.ai:cameron-flannery'],
    relLeft: 'Climate Grid',
    relRight: 'Signal Physics',
  },
];

export const IDEA_ITEMS = INITIAL_IDEAS;

export function founderToPlatformPerson(f: FounderProfile, rankBump = 0): PlatformPerson {
  return {
    key: f.key,
    name: f.name,
    role: f.role,
    org: f.org,
    avatarUrl: f.avatarUrl,
    bio: f.bio,
    matchPct: Math.max(84, Math.min(98, f.matchPctDefault - rankBump)),
    passedChecks: Math.max(8, Math.min(10, f.passedChecksDefault - (rankBump > 2 ? 1 : 0))),
    totalChecks: 10,
    reasons: f.reasons,
    fromBackend: false,
  };
}

export function fallbackMatchForIdea(idea: IdeaItem, offset = 0): [PlatformPerson, PlatformPerson] {
  const ordered: FounderProfile[] = [];
  for (const k of idea.pairKeys) {
    if (FOUNDER_BY_KEY[k]) ordered.push(FOUNDER_BY_KEY[k]);
  }
  const qTokens = idea.query
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);

  const rest = ALL_LOCAL_FOUNDERS.filter((f) => !idea.pairKeys.includes(f.key)).sort((a, b) => {
    const hayA = `${a.role} ${a.org} ${a.bio} ${a.reasons.join(' ')}`.toLowerCase();
    const hayB = `${b.role} ${b.org} ${b.bio} ${b.reasons.join(' ')}`.toLowerCase();
    const scoreA = qTokens.reduce((acc, tok) => acc + (hayA.includes(tok) ? 1 : 0), 0);
    const scoreB = qTokens.reduce((acc, tok) => acc + (hayB.includes(tok) ? 1 : 0), 0);
    return scoreB - scoreA;
  });

  const pool = [...ordered, ...rest];
  const idxA = (offset * 2) % pool.length;
  const idxB = (offset * 2 + 1) % pool.length;
  return [
    founderToPlatformPerson(pool[idxA], offset % 3),
    founderToPlatformPerson(pool[idxB], (offset + 1) % 3),
  ];
}

export function searchLocalFounders(q: string): PlatformPerson[] {
  const needle = q.trim().toLowerCase();
  if (!needle) {
    return ALL_LOCAL_FOUNDERS.map((f) => founderToPlatformPerson(f));
  }
  return ALL_LOCAL_FOUNDERS.filter((f) => {
    const hay = `${f.name} ${f.role} ${f.org} ${f.bio} ${f.reasons.join(' ')}`.toLowerCase();
    return hay.includes(needle);
  }).map((f) => founderToPlatformPerson(f));
}
