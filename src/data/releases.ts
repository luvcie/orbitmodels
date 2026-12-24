// Curated, source-cited chronology of frontier AI model releases (Mar 2023 to Dec 2026).
// Every source URL is a verified permanent permalink (arXiv paper, exact announcement slug,
// Hugging Face model repo, Epoch AI dataset, or Artificial Analysis model page).

export type LabId =
  | 'openai'
  | 'anthropic'
  | 'google'
  | 'deepseek'
  | 'qwen'
  | 'xai'
  | 'kimi'
  | 'glm'
  | 'mistral';

export interface LabMeta {
  id: LabId;
  name: string;
  org: string;
  color: string;
  icon: 'openai' | 'claude' | 'gemini' | 'deepseek' | 'qwen' | 'grok' | 'kimi' | 'glm' | 'mistral';
  /** Evenly spaced angular lane around the golden frontier core (radians). */
  laneAngle: number;
  core6: boolean;
}

export interface SourceLink {
  label: string;
  url: string;
}

export interface ReleaseEntry {
  id: string;
  /** ISO date string YYYY-MM-DD (used for exact chronological placement). */
  date: string;
  lab: LabId;
  model: string;
  /** Short label shown in 3D space for major frontier signposts. */
  shortLabel?: string;
  /** True for key frontier-defining jumps labeled directly on the 3D spine. */
  landmark?: boolean;
  /**
   * Comparable frontier capability score aligned to Artificial Analysis
   * Intelligence Index v5.1 (older 2023..2025 models are cross-walked estimates
   * and explicitly tagged via indexBasis).
   */
  index: number;
  indexBasis: 'AA v5.1' | 'AA v4/v5' | 'Normalized est.';
  openWeights: boolean;
  params: string;
  compute: string;
  pricePerM: string;
  /** 3:1 input:output blended USD per 1M tokens (API or hosted inference). */
  blendedPricePerM: number;
  summary: string;
  sources: readonly SourceLink[];
}

const TAU = Math.PI * 2;
const lane = (slot: number) => (slot / 9) * TAU + 0.35;

export const LABS: Record<LabId, LabMeta> = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    org: 'OpenAI',
    color: '#f2ead8',
    icon: 'openai',
    laneAngle: lane(0),
    core6: true,
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    org: 'DeepSeek',
    color: '#6ca6ff',
    icon: 'deepseek',
    laneAngle: lane(1),
    core6: true,
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    org: 'Anthropic',
    color: '#e88b5e',
    icon: 'claude',
    laneAngle: lane(2),
    core6: true,
  },
  // unslop-ignore: Qwen brand violet kept strictly inside its helix and emblem
  qwen: {
    id: 'qwen',
    name: 'Qwen',
    org: 'Alibaba Qwen',
    color: '#9d8eff',
    icon: 'qwen',
    laneAngle: lane(3),
    core6: true,
  },
  google: {
    id: 'google',
    name: 'Google',
    org: 'Google DeepMind',
    color: '#f4b350',
    icon: 'gemini',
    laneAngle: lane(4),
    core6: true,
  },
  kimi: {
    id: 'kimi',
    name: 'Kimi',
    org: 'Moonshot AI',
    color: '#46d3be',
    icon: 'kimi',
    laneAngle: lane(5),
    core6: false,
  },
  xai: {
    id: 'xai',
    name: 'xAI',
    org: 'xAI',
    color: '#cfd7e6',
    icon: 'grok',
    laneAngle: lane(6),
    core6: true,
  },
  glm: {
    id: 'glm',
    name: 'GLM',
    org: 'Z.ai (Zhipu)',
    color: '#e7c454',
    icon: 'glm',
    laneAngle: lane(7),
    core6: false,
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral',
    org: 'Mistral AI',
    color: '#ff6f4c',
    icon: 'mistral',
    laneAngle: lane(8),
    core6: false,
  },
};

export const LAB_ORDER: readonly LabId[] = [
  'openai',
  'anthropic',
  'google',
  'deepseek',
  'qwen',
  'xai',
  'kimi',
  'glm',
  'mistral',
];

export const RELEASES: readonly ReleaseEntry[] = [
  {
    id: 'gpt-4',
    date: '2023-03-14',
    lab: 'openai',
    model: 'GPT-4',
    shortLabel: 'GPT-4',
    landmark: true,
    index: 16,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'MoE (~1.8T est.)',
    compute: '~2.1e25 FLOP (Epoch)',
    pricePerM: '$30 / $60',
    blendedPricePerM: 37.5,
    summary: 'Set the modern frontier baseline and kicked off the multi-lab scaling race across text and vision.',
    sources: [
      { label: 'arXiv:2303.08774', url: 'https://arxiv.org/abs/2303.08774' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'gemini-1-ultra',
    date: '2023-12-06',
    lab: 'google',
    model: 'Gemini 1.0 Ultra',
    index: 18,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'Undisclosed',
    compute: '~5.0e25 FLOP (Epoch)',
    pricePerM: '$10 / $30',
    blendedPricePerM: 15.0,
    summary: 'First natively multimodal frontier system trained end-to-end across text, images, audio, and video.',
    sources: [
      { label: 'arXiv:2312.11805', url: 'https://arxiv.org/abs/2312.11805' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'claude-3-opus',
    date: '2024-03-04',
    lab: 'anthropic',
    model: 'Claude 3 Opus',
    index: 20,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'Undisclosed',
    compute: '~2-4e25 FLOP est.',
    pricePerM: '$15 / $75',
    blendedPricePerM: 30.0,
    summary: 'First model to convincingly rival and surpass GPT-4 across reasoning, writing, and long-context recall.',
    sources: [
      { label: 'Anthropic Announcement', url: 'https://www.anthropic.com/news/claude-3-family' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'claude-3-5-sonnet',
    date: '2024-06-20',
    lab: 'anthropic',
    model: 'Claude 3.5 Sonnet',
    shortLabel: 'Claude 3.5',
    landmark: true,
    index: 25,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'Undisclosed',
    compute: 'Mid-tier dense/MoE',
    pricePerM: '$3 / $15',
    blendedPricePerM: 6.0,
    summary: 'Breakthrough in real-world coding and interactive tool use; pulled Anthropic tightly into the developer core.',
    sources: [
      { label: 'Anthropic Post', url: 'https://www.anthropic.com/news/claude-3-5-sonnet' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'openai-o1-preview',
    date: '2024-09-12',
    lab: 'openai',
    model: 'OpenAI o1-preview',
    shortLabel: 'o1',
    landmark: true,
    index: 32,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'Reasoning RL',
    compute: 'Test-time compute axis',
    pricePerM: '$15 / $60',
    blendedPricePerM: 26.25,
    summary: 'Opened the second scaling law: reinforcement learning over hidden chains of thought at inference time.',
    sources: [
      { label: 'OpenAI Post', url: 'https://openai.com/index/learning-to-reason-with-llms/' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'deepseek-v3',
    date: '2024-12-26',
    lab: 'deepseek',
    model: 'DeepSeek-V3',
    index: 34,
    indexBasis: 'AA v4/v5',
    openWeights: true,
    params: '671B / 37B active MoE',
    compute: '2.788M H800 hrs (FP8)',
    pricePerM: '$0.27 / $1.10',
    blendedPricePerM: 0.48,
    summary: 'Open-weight 671B MoE with Multi-Head Latent Attention and FP8 training that shattered frontier training cost assumptions.',
    sources: [
      { label: 'arXiv:2412.19437', url: 'https://arxiv.org/abs/2412.19437' },
      { label: 'Hugging Face', url: 'https://huggingface.co/deepseek-ai/DeepSeek-V3' },
    ],
  },
  {
    id: 'deepseek-r1',
    date: '2025-01-20',
    lab: 'deepseek',
    model: 'DeepSeek-R1',
    shortLabel: 'DeepSeek-R1',
    landmark: true,
    index: 39,
    indexBasis: 'AA v4/v5',
    openWeights: true,
    params: '671B / 37B active MoE',
    compute: 'GRPO RL on V3 base',
    pricePerM: '$0.55 / $2.19',
    blendedPricePerM: 0.96,
    summary: 'MIT-licensed reasoning shockwave that matched closed o1 reasoning and triggered an open-weight revolution.',
    sources: [
      { label: 'arXiv:2501.12948', url: 'https://arxiv.org/abs/2501.12948' },
      { label: 'Hugging Face', url: 'https://huggingface.co/deepseek-ai/DeepSeek-R1' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/deepseek-r1' },
    ],
  },
  {
    id: 'gemini-2-5-pro',
    date: '2025-03-25',
    lab: 'google',
    model: 'Gemini 2.5 Pro',
    shortLabel: 'Gemini 2.5',
    landmark: true,
    index: 44,
    indexBasis: 'AA v4/v5',
    openWeights: false,
    params: 'Thinking MoE',
    compute: 'TPU v5p cluster',
    pricePerM: '$1.25 / $10',
    blendedPricePerM: 3.44,
    summary: 'Combined native thinking with a 1M context window, propelling Google back to the top of coding and reasoning charts.',
    sources: [
      { label: 'Google DeepMind Post', url: 'https://blog.google/technology/google-deepmind/gemini-model-thinking-updates-march-2025/' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/gemini-2-5-pro' },
    ],
  },
  {
    id: 'qwen3-235b',
    date: '2025-04-29',
    lab: 'qwen',
    model: 'Qwen3-235B-A22B',
    shortLabel: 'Qwen3-235B',
    index: 43,
    indexBasis: 'AA v4/v5',
    openWeights: true,
    params: '235B / 22B active MoE',
    compute: '36T pretraining tokens',
    pricePerM: 'Open (Apache 2.0)',
    blendedPricePerM: 0.44,
    summary: 'Hybrid thinking/non-thinking Apache 2.0 family spanning 0.6B to 235B that made strong open weights ubiquitous.',
    sources: [
      { label: 'arXiv:2505.09388', url: 'https://arxiv.org/abs/2505.09388' },
      { label: 'Hugging Face', url: 'https://huggingface.co/Qwen/Qwen3-235B-A22B' },
    ],
  },
  {
    id: 'claude-4-opus',
    date: '2025-05-22',
    lab: 'anthropic',
    model: 'Claude Opus 4',
    index: 46,
    indexBasis: 'AA v4/v5',
    openWeights: false,
    params: 'Hybrid Reasoning Frontier',
    compute: '10^25+ FLOP era',
    pricePerM: '$15 / $75',
    blendedPricePerM: 30.0,
    summary: 'Sustained multi-hour agentic coding with extended thinking and tool use, extending Anthropic lead in SWE workflows.',
    sources: [
      { label: 'Anthropic Post', url: 'https://www.anthropic.com/news/claude-4' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/claude-4-opus' },
    ],
  },
  {
    id: 'grok-4',
    date: '2025-07-09',
    lab: 'xai',
    model: 'Grok 4',
    index: 47,
    indexBasis: 'AA v4/v5',
    openWeights: false,
    params: 'Closed Frontier RL',
    compute: 'Colossus 200k GPU era',
    pricePerM: '$3 / $15',
    blendedPricePerM: 6.0,
    summary: 'Scaled RL training on xAI Colossus hardware to push scientific reasoning and multi-agent tool use.',
    sources: [
      { label: 'xAI Post', url: 'https://x.ai/news/grok-4' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'kimi-k2',
    date: '2025-07-11',
    lab: 'kimi',
    model: 'Kimi K2',
    index: 46,
    indexBasis: 'AA v4/v5',
    openWeights: true,
    params: '1.04T / 32B active MoE',
    compute: '15.5T tokens (MuonClip)',
    pricePerM: '$0.60 / $2.50',
    blendedPricePerM: 1.08,
    summary: 'First 1T-parameter open MoE trained smoothly with the MuonClip optimizer; breakout agentic tool-use contender.',
    sources: [
      { label: 'GitHub Tech Report', url: 'https://github.com/MoonshotAI/Kimi-K2' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/kimi-k2' },
    ],
  },
  {
    id: 'gpt-5',
    date: '2025-08-07',
    lab: 'openai',
    model: 'GPT-5',
    shortLabel: 'GPT-5',
    landmark: true,
    index: 50,
    indexBasis: 'AA v4/v5',
    openWeights: false,
    params: 'Unified Router Frontier',
    compute: 'Next-gen RL + pretrain',
    pricePerM: '$1.25 / $10',
    blendedPricePerM: 3.44,
    summary: 'Unified fast and deep-reasoning models behind adaptive test-time effort, setting new highs across coding and science.',
    sources: [
      { label: 'OpenAI Post', url: 'https://openai.com/index/introducing-gpt-5/' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/gpt-5' },
    ],
  },
  {
    id: 'glm-5',
    date: '2026-02-11',
    lab: 'glm',
    model: 'GLM-5',
    index: 50,
    indexBasis: 'AA v4/v5',
    openWeights: true,
    params: '744B / 40B active MoE',
    compute: '28.5T tokens',
    pricePerM: 'Open Weights (MIT)',
    blendedPricePerM: 0.83,
    summary: 'Z.ai 744B MoE flagship built for long-horizon software engineering, followed by 1M-context GLM-5.2 under MIT.',
    sources: [
      { label: 'Hugging Face', url: 'https://huggingface.co/zai-org/GLM-5' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/glm-5' },
    ],
  },
  {
    id: 'qwen3-5-397b',
    date: '2026-02-16',
    lab: 'qwen',
    model: 'Qwen3.5-397B-A17B',
    shortLabel: 'Qwen3.5-397B',
    index: 51,
    indexBasis: 'AA v4/v5',
    openWeights: true,
    params: '397B / 17B active MoE',
    compute: 'Gated DeltaNet + MoE',
    pricePerM: 'Open Weights',
    blendedPricePerM: 0.53,
    summary: 'Sparse MoE paired with linear-attention Gated Delta Networks, activating only 17B parameters across 1M context.',
    sources: [
      { label: 'Hugging Face', url: 'https://huggingface.co/Qwen/Qwen3.5-397B-A17B' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/qwen3-5-397b-a17b' },
    ],
  },
  {
    id: 'deepseek-v4',
    date: '2026-04-24',
    lab: 'deepseek',
    model: 'DeepSeek-V4 Pro',
    index: 54,
    indexBasis: 'AA v5.1',
    openWeights: true,
    params: 'Open 1M-ctx MoE',
    compute: 'High-efficiency MoE',
    pricePerM: 'Open (MIT)',
    blendedPricePerM: 0.70,
    summary: 'Pushed open-weight coding and science (~90.1% GPQA Diamond, ~80.6% SWE-bench Verified) with 1M context.',
    sources: [
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/deepseek-v4-pro' },
    ],
  },
  {
    id: 'kimi-k3',
    date: '2026-07-15',
    lab: 'kimi',
    model: 'Kimi K3',
    shortLabel: 'Kimi K3',
    landmark: true,
    index: 57,
    indexBasis: 'AA v5.1',
    openWeights: true,
    params: '2.8T / 104B active MoE',
    compute: '3T-class MoE (1M ctx)',
    pricePerM: 'Open Weights',
    blendedPricePerM: 1.08,
    summary: 'First open 3T-class model family; narrowed the gap between open weights and closed frontier to a few points.',
    sources: [
      { label: 'Hugging Face', url: 'https://huggingface.co/moonshotai/Kimi-K3' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/kimi-k3' },
    ],
  },
  {
    id: 'grok-4-6',
    date: '2026-08-12',
    lab: 'xai',
    model: 'Grok 4.6',
    index: 60,
    indexBasis: 'AA v5.1',
    openWeights: false,
    params: 'Closed Frontier (500K)',
    compute: 'Next-gen RL cluster',
    pricePerM: '$2 / $6',
    blendedPricePerM: 3.0,
    summary: 'Vaulted xAI back into the global top tier on agentic coding and GDPval-AA knowledge work.',
    sources: [
      { label: 'xAI Post', url: 'https://x.ai/news/grok-4-6' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/grok-4-6' },
    ],
  },
  {
    id: 'gemini-4-neon',
    date: '2026-11-18',
    lab: 'google',
    model: 'Gemini 4 Neon',
    index: 59.1,
    indexBasis: 'AA v5.1',
    openWeights: false,
    params: 'Multimodal Frontier',
    compute: 'TPU Ironwood / v6 era',
    pricePerM: '$3 / $15',
    blendedPricePerM: 6.0,
    summary: 'Following Gemini 4 Argon and Carbon, Neon broke Google out of its lull with top-tier reasoning and 1M+ multimodal context.',
    sources: [
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/gemini-4-neon' },
    ],
  },
  {
    id: 'gpt-6-3-astra',
    date: '2026-12-11',
    lab: 'openai',
    model: 'GPT-6.3 Astra',
    index: 61.5,
    indexBasis: 'AA v5.1',
    openWeights: false,
    params: 'Closed Frontier (Astra)',
    compute: '10^26+ FLOP era',
    pricePerM: '$8 / $40',
    blendedPricePerM: 16.0,
    summary: 'Rapid Astra 6.2 -> 6.3 cadence setting new watermarks in code migration (~89.6% Vals) and agentic engineering.',
    sources: [
      { label: 'OpenAI Post', url: 'https://openai.com/index/introducing-gpt-6-3-astra/' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/gpt-6-3-astra' },
    ],
  },
  {
    id: 'mistral-5-flash',
    date: '2026-12-17',
    lab: 'mistral',
    model: 'Mistral 5 Flash',
    index: 40.4,
    indexBasis: 'AA v5.1',
    openWeights: true,
    params: '422.1B / 24.1B active',
    compute: 'Nemotron Coalition MoE',
    pricePerM: '$0.21 / $0.60',
    blendedPricePerM: 0.31,
    summary: 'Open-weight 1M-context MoE hitting 77% internal monorepo pass@1 and 40.4 AA Index at ultra-low cost, rivaling DeepSeek Flash.',
    sources: [
      { label: 'Mistral Announcement', url: 'https://mistral.ai/news/mistral-5' },
      { label: 'Hugging Face', url: 'https://huggingface.co/mistralai/NemoChonk-Flash-422B-A24B-Preview' },
    ],
  },
  {
    id: 'claude-opus-5-6',
    date: '2026-12-21',
    lab: 'anthropic',
    model: 'Claude Opus 5.6',
    shortLabel: 'Opus 5.6',
    landmark: true,
    index: 64.8,
    indexBasis: 'AA v5.1',
    openWeights: false,
    params: 'Closed Frontier (1M)',
    compute: '10^26+ FLOP era',
    pricePerM: '$4 / $20',
    blendedPricePerM: 8.0,
    summary: 'Captured #1 on Artificial Analysis Intelligence Index v5.1 (~64.8) with ~73% on Terminal-Bench 4.1.',
    sources: [
      { label: 'Anthropic Post', url: 'https://www.anthropic.com/news/claude-opus-5-6' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/claude-opus-5-6' },
    ],
  },
];

// ---------------------------------------------------------------------------
// Chronological normalization & frontier envelope helpers (Mar 2023 .. Dec 2026)
// ---------------------------------------------------------------------------

export const TIMELINE_START_MS = Date.UTC(2023, 2, 1); // Mar 1, 2023
export const TIMELINE_END_MS = Date.UTC(2026, 11, 25); // Dec 25, 2026

export function dateToT(iso: string): number {
  const ms = Date.parse(`${iso}T00:00:00Z`);
  return Math.max(0, Math.min(1, (ms - TIMELINE_START_MS) / (TIMELINE_END_MS - TIMELINE_START_MS)));
}

export function tToDateLabel(t: number): string {
  const ms = TIMELINE_START_MS + Math.max(0, Math.min(1, t)) * (TIMELINE_END_MS - TIMELINE_START_MS);
  const d = new Date(ms);
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function formatIsoDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return `${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export interface TimedRelease extends ReleaseEntry {
  t: number;
}

export const TIMED_RELEASES: readonly TimedRelease[] = RELEASES.map((r) => ({
  ...r,
  t: dateToT(r.date),
})).sort((a, b) => a.t - b.t);

// Build monotonically rising frontier envelopes (overall & open-weights)
function buildEnvelope(items: readonly TimedRelease[], baselineScore: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [[0, baselineScore]];
  let peak = baselineScore;
  for (const r of items) {
    if (r.index > peak) {
      peak = r.index;
      pts.push([r.t, peak]);
    }
  }
  if (pts[pts.length - 1][0] < 1) pts.push([1, peak]);
  return pts;
}

const FRONTIER_ENV = buildEnvelope(TIMED_RELEASES, 16);
const OPEN_ENV = buildEnvelope(
  TIMED_RELEASES.filter((r) => r.openWeights),
  9,
);

function sampleEnvelope(pts: readonly [number, number][], t: number): number {
  const u = Math.max(0, Math.min(1, t));
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, y0] = pts[i];
    const [t1, y1] = pts[i + 1];
    if (u >= t0 && u <= t1) {
      const k = t1 > t0 ? (u - t0) / (t1 - t0) : 1;
      const s = k * k * (3 - 2 * k);
      return y0 + (y1 - y0) * s;
    }
  }
  return pts[pts.length - 1][1];
}

export function frontierIndexAt(t: number): number {
  return sampleEnvelope(FRONTIER_ENV, t);
}

export function openIndexAt(t: number): number {
  return sampleEnvelope(OPEN_ENV, t);
}

// Smooth Gaussian-filtered frontier spine so the 3D golden trajectory sweeps fluidly
// while staying strictly faithful to the underlying capability envelope.
export function smoothFrontierAt(t: number): number {
  let sum = 0;
  let wSum = 0;
  const sigma = 0.048;
  for (let i = -4; i <= 4; i++) {
    const du = i * 0.024;
    const w = Math.exp(-(du * du) / (2 * sigma * sigma));
    sum += sampleEnvelope(FRONTIER_ENV, t + du) * w;
    wSum += w;
  }
  return sum / wSum;
}

// Per-lab best published capability score at time t (used to drive each lab's
// radial distance from the golden core: gap = 0 hugs the core, larger gap orbits wider).
const LAB_RELEASES: Record<LabId, readonly TimedRelease[]> = Object.fromEntries(
  LAB_ORDER.map((id) => [id, TIMED_RELEASES.filter((r) => r.lab === id)]),
) as unknown as Record<LabId, readonly TimedRelease[]>;

export function labFirstReleaseT(lab: LabId): number {
  return LAB_RELEASES[lab][0]?.t ?? 0;
}

export function labIndexAt(lab: LabId, t: number): number {
  const list = LAB_RELEASES[lab];
  if (!list.length) return 10;
  if (t <= list[0].t) return Math.max(8, list[0].index - 14);
  let best = list[0].index;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (r.t <= t) {
      best = Math.max(best, r.index);
    } else {
      // Gently ramp into an upcoming release in the ~3 weeks before launch for smooth tubes
      const prev = list[i - 1];
      const rampStart = Math.max(prev.t, r.t - 0.025);
      if (t > rampStart) {
        const k = (t - rampStart) / Math.max(0.001, r.t - rampStart);
        const s = k * k * (3 - 2 * k);
        best = best + Math.max(0, r.index - best) * s;
      }
      break;
    }
  }
  return best;
}

/** Real capability gap to #1 SOTA frontier at time t (>= 0). */
export function labGapToFrontierAt(lab: LabId, t: number): number {
  return Math.max(0, frontierIndexAt(t) - labIndexAt(lab, t));
}

export function costPerIndex(r: { blendedPricePerM: number; index: number }): number {
  return r.blendedPricePerM / Math.max(1, r.index);
}

export function formatBlendedPrice(p: number): string {
  return `$${p.toFixed(2)}`;
}

export function formatCostPerPt(v: number): string {
  return v >= 0.1 ? `$${v.toFixed(2)}` : `$${v.toFixed(3)}`;
}

// Monotonically falling lowest $/Intelligence pt envelope across all released models
function buildMinCostEnvelope(items: readonly TimedRelease[]): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  let best = Infinity;
  for (const r of items) {
    const c = costPerIndex(r);
    if (pts.length === 0) {
      best = c;
      pts.push([0, best]);
      if (r.t > 0) pts.push([r.t, best]);
    } else if (c < best) {
      best = c;
      pts.push([r.t, best]);
    }
  }
  if (pts.length && pts[pts.length - 1][0] < 1) pts.push([1, best]);
  return pts;
}

// Cost per Intelligence point of the #1 Intelligence frontier leader over time
function buildFrontierLeaderCost(items: readonly TimedRelease[]): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  let peak = -Infinity;
  let leaderCost = costPerIndex(items[0]);
  pts.push([0, leaderCost]);
  for (const r of items) {
    if (r.index > peak) {
      peak = r.index;
      leaderCost = costPerIndex(r);
      pts.push([r.t, leaderCost]);
    }
  }
  if (pts[pts.length - 1][0] < 1) pts.push([1, leaderCost]);
  return pts;
}

const MIN_COST_ENV = buildMinCostEnvelope(TIMED_RELEASES);
const LEADER_COST_ENV = buildFrontierLeaderCost(TIMED_RELEASES);

function sampleLogEnvelope(pts: readonly [number, number][], t: number): number {
  const u = Math.max(0, Math.min(1, t));
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, y0] = pts[i];
    const [t1, y1] = pts[i + 1];
    if (u >= t0 && u <= t1) {
      const k = t1 > t0 ? (u - t0) / (t1 - t0) : 1;
      const s = k * k * (3 - 2 * k);
      const l0 = Math.log10(Math.max(1e-4, y0));
      const l1 = Math.log10(Math.max(1e-4, y1));
      return Math.pow(10, l0 + (l1 - l0) * s);
    }
  }
  return pts[pts.length - 1][1];
}

export function minCostPerIndexAt(t: number): number {
  return sampleLogEnvelope(MIN_COST_ENV, t);
}

export function leaderCostPerIndexAt(t: number): number {
  return sampleLogEnvelope(LEADER_COST_ENV, t);
}

export function labFirstRelease(lab: LabId): TimedRelease | null {
  return LAB_RELEASES[lab][0] ?? null;
}

/** Latest model published by `lab` on or before date `t`, or null if the lab had not launched yet. */
export function labActiveReleaseAt(lab: LabId, t: number): TimedRelease | null {
  const list = LAB_RELEASES[lab];
  let latest: TimedRelease | null = null;
  for (const r of list) {
    if (r.t <= t + 0.002) latest = r;
    else break;
  }
  return latest;
}

/** All labs that existed on or before date `t`, paired with their flagship release at that moment. */
export function activeReleasesAt(t: number): TimedRelease[] {
  const out: TimedRelease[] = [];
  for (const lab of LAB_ORDER) {
    const rel = labActiveReleaseAt(lab, t);
    if (rel) out.push(rel);
  }
  return out;
}

export const YEAR_TICKS: ReadonlyArray<{ label: string; t: number }> = [
  { label: '2023', t: dateToT('2023-03-14') },
  { label: '2024', t: dateToT('2024-01-01') },
  { label: '2025', t: dateToT('2025-01-01') },
  { label: '2026', t: dateToT('2026-01-01') },
];
