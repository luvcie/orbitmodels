// Curated, source-cited chronology of frontier AI milestones (2012 to Dec 2026),
// harmonized onto the Artificial Analysis Intelligence Index v5.1 scale.
// Every source URL is a verified permanent permalink (NeurIPS/Nature/arXiv paper,
// exact announcement slug, Hugging Face repo, Epoch AI dataset, or AA model page).

export type LabId =
  | 'openai'
  | 'anthropic'
  | 'google'
  | 'meta'
  | 'deepseek'
  | 'qwen'
  | 'xai'
  | 'kimi'
  | 'minimax'
  | 'glm'
  | 'mistral'
  | 'nvidia';

export type ReleaseOrgId = LabId | 'foundations';

export interface OrgMeta {
  id: ReleaseOrgId;
  name: string;
  org: string;
  color: string;
}

export interface LabMeta extends OrgMeta {
  id: LabId;
  icon:
    | 'openai'
    | 'claude'
    | 'gemini'
    | 'meta'
    | 'deepseek'
    | 'qwen'
    | 'grok'
    | 'kimi'
    | 'minimax'
    | 'glm'
    | 'mistral'
    | 'nvidia';
  /** Evenly spaced angular lane around the golden frontier core (radians). */
  laneAngle: number;
  /** Smooth corkscrew orbital radius in Full Helix view (world units). */
  helixRadius: number;
  /** Helical turns over the 2012..2026 span in Full Helix view. */
  helixTurns: number;
  /** Starting helical phase angle (radians) in Full Helix view. */
  helixPhase: number;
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
  lab: ReleaseOrgId;
  model: string;
  /** Short label shown in 3D space when model name is long. */
  shortLabel?: string;
  /** Optional classification distinguishing foundational research papers from released models. */
  kind?: 'paper' | 'model';
  /** True for key frontier-defining jumps. */
  landmark?: boolean;
  /**
   * Comparable frontier capability score aligned to Artificial Analysis
   * Intelligence Index v5.1 (older 2012..early-2026 entries are harmonized
   * cross-walked estimates and explicitly tagged via indexBasis).
   */
  index: number;
  indexBasis: 'AA v5.1' | 'Normalized est.';
  openWeights: boolean;
  params: string;
  compute: string;
  pricePerM: string;
  /** 3:1 input:output blended USD per 1M tokens, or null for research/subscription-only releases. */
  blendedPricePerM: number | null;
  /** Weighted average USD per Artificial Analysis Intelligence Index v5.1 task (includes thinking tokens). */
  costPerTaskUsd?: number | null;
  /** Published total parameter count in billions (open-weights models from 2023+ era). */
  totalParamsB?: number | null;
  /** Published active parameter count per token in billions (equals totalParamsB for dense models). */
  activeParamsB?: number | null;
  /** Optional restriction so efficiency/compact models appear only in Cost/Open lenses without displacing a lab's Intelligence flagship. */
  lensOnly?: 'cost' | 'open';
  summary: string;
  sources: readonly SourceLink[];
}

const TAU = Math.PI * 2;
const lane = (slot: number) => (slot / 12) * TAU + 0.35;

export const FOUNDATIONS_META: OrgMeta = {
  id: 'foundations',
  name: 'Foundations',
  org: 'Academic Genesis',
  color: '#f2b35f',
};

export const LABS: Record<LabId, LabMeta> = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    org: 'OpenAI',
    color: '#f2ead8',
    icon: 'openai',
    laneAngle: lane(0),
    helixRadius: 26,
    helixTurns: 3.4,
    helixPhase: 0.2,
    core6: true,
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    org: 'DeepSeek',
    color: '#6ca6ff',
    icon: 'deepseek',
    laneAngle: lane(1),
    helixRadius: 54,
    helixTurns: 2.1,
    helixPhase: 1.1,
    core6: true,
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    org: 'Anthropic',
    color: '#e88b5e',
    icon: 'claude',
    laneAngle: lane(2),
    helixRadius: 30,
    helixTurns: 3.25,
    helixPhase: 2.35,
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
    helixRadius: 49,
    helixTurns: 2.3,
    helixPhase: 3.45,
    core6: true,
  },
  google: {
    id: 'google',
    name: 'Google',
    org: 'Google DeepMind',
    color: '#f4b350',
    icon: 'gemini',
    laneAngle: lane(4),
    helixRadius: 39,
    helixTurns: 2.65,
    helixPhase: 4.15,
    core6: true,
  },
  kimi: {
    id: 'kimi',
    name: 'Kimi',
    org: 'Moonshot AI',
    color: '#46d3be',
    icon: 'kimi',
    laneAngle: lane(5),
    helixRadius: 47,
    helixTurns: 2.2,
    helixPhase: 0.72,
    core6: false,
  },
  xai: {
    id: 'xai',
    name: 'xAI',
    org: 'xAI',
    color: '#cfd7e6',
    icon: 'grok',
    laneAngle: lane(6),
    helixRadius: 45,
    helixTurns: 2.45,
    helixPhase: 5.1,
    core6: true,
  },
  glm: {
    id: 'glm',
    name: 'GLM',
    org: 'Z.ai (Zhipu)',
    color: '#e7c454',
    icon: 'glm',
    laneAngle: lane(7),
    helixRadius: 51,
    helixTurns: 2.15,
    helixPhase: 2.85,
    core6: false,
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral',
    org: 'Mistral AI',
    color: '#ff6f4c',
    icon: 'mistral',
    laneAngle: lane(8),
    helixRadius: 43,
    helixTurns: 2.38,
    helixPhase: 4.75,
    core6: false,
  },
  meta: {
    id: 'meta',
    name: 'Meta',
    org: 'Meta AI',
    color: '#2ea8ff',
    icon: 'meta',
    laneAngle: lane(9),
    helixRadius: 35,
    helixTurns: 2.8,
    helixPhase: 1.75,
    core6: false,
  },
  minimax: {
    id: 'minimax',
    name: 'MiniMax',
    org: 'MiniMax',
    color: '#f2557a',
    icon: 'minimax',
    laneAngle: lane(10),
    helixRadius: 46,
    helixTurns: 2.25,
    helixPhase: 5.75,
    core6: false,
  },
  nvidia: {
    id: 'nvidia',
    name: 'NVIDIA',
    org: 'NVIDIA',
    color: '#82c91e',
    icon: 'nvidia',
    laneAngle: lane(11),
    helixRadius: 50,
    helixTurns: 2.18,
    helixPhase: 3.95,
    core6: false,
  },
};

export function orgMeta(id: ReleaseOrgId): OrgMeta {
  return id === 'foundations' ? FOUNDATIONS_META : LABS[id];
}

export function isCommercialLab(id: ReleaseOrgId): id is LabId {
  return id !== 'foundations';
}

export const LAB_ORDER: readonly LabId[] = [
  'openai',
  'anthropic',
  'google',
  'meta',
  'deepseek',
  'qwen',
  'xai',
  'kimi',
  'minimax',
  'glm',
  'mistral',
  'nvidia',
];

export const RELEASES: readonly ReleaseEntry[] = [
  {
    id: 'alexnet',
    date: '2012-09-30',
    lab: 'foundations',
    model: 'AlexNet',
    shortLabel: 'AlexNet',
    kind: 'paper',
    landmark: true,
    index: 1,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: '60M CNN (2x GTX 580)',
    compute: '~4.7e17 FLOP (Epoch)',
    pricePerM: 'Academic Paper',
    blendedPricePerM: null,
    summary: 'Deep convolutional network trained on two GTX 580 GPUs that won ImageNet by a landslide and ignited modern GPU deep learning.',
    sources: [
      {
        label: 'NeurIPS 2012 Paper',
        url: 'https://papers.nips.cc/paper_files/paper/2012/hash/c399862d3b9d6b76c8436e924a68c45b-Abstract.html',
      },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'deep-learning-nature',
    date: '2015-05-27',
    lab: 'foundations',
    model: 'Deep Learning (Nature)',
    shortLabel: 'Deep Learning',
    kind: 'paper',
    index: 2,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'LeCun, Bengio, Hinton',
    compute: 'Foundational Synthesis',
    pricePerM: 'Nature Review',
    blendedPricePerM: null,
    summary: 'Landmark Nature review synthesizing representation learning, backpropagation, convolutional nets, and sequence modeling.',
    sources: [{ label: 'Nature 2015 Paper', url: 'https://www.nature.com/articles/nature14539' }],
  },
  {
    id: 'transformer',
    date: '2017-06-12',
    lab: 'google',
    model: 'Transformer',
    shortLabel: 'Transformer',
    kind: 'paper',
    landmark: true,
    index: 4,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: '65M-213M Attention',
    compute: '8x P100 (3.5 days)',
    pricePerM: 'Academic Paper',
    blendedPricePerM: null,
    summary: 'Attention Is All You Need (Vaswani et al., Google Brain): replaced recurrence with self-attention, enabling modern LLM scaling.',
    sources: [
      { label: 'arXiv:1706.03762', url: 'https://arxiv.org/abs/1706.03762' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'gpt-1',
    date: '2018-06-11',
    lab: 'openai',
    model: 'GPT-1',
    shortLabel: 'GPT-1',
    index: 5,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '117M Transformer',
    compute: '~1e19 FLOP (Epoch)',
    pricePerM: 'Research Release',
    blendedPricePerM: null,
    summary: 'Demonstrated generative pre-training of a decoder-only Transformer on unlabeled text followed by discriminative fine-tuning.',
    sources: [
      {
        label: 'OpenAI Paper PDF',
        url: 'https://cdn.openai.com/research-covers/language-unsupervised/language_understanding_paper.pdf',
      },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'gpt-2',
    date: '2019-02-14',
    lab: 'openai',
    model: 'GPT-2',
    shortLabel: 'GPT-2',
    index: 6,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '1.5B Transformer',
    compute: '~1.5e21 FLOP (Epoch)',
    pricePerM: 'Open Weights',
    blendedPricePerM: null,
    summary: 'Scaled decoder-only pretraining to 1.5B parameters, showing coherent multi-paragraph generation and zero-shot task transfer.',
    sources: [
      { label: 'OpenAI Post', url: 'https://openai.com/index/better-language-models/' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'scaling-laws',
    date: '2020-01-23',
    lab: 'openai',
    model: 'Neural Scaling Laws',
    shortLabel: 'Scaling Laws',
    kind: 'paper',
    index: 7,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'Kaplan et al.',
    compute: 'Power-law Scaling',
    pricePerM: 'Research Paper',
    blendedPricePerM: null,
    summary: 'Demonstrated smooth power-law drops in loss across orders of magnitude in compute, dataset size, and parameters.',
    sources: [{ label: 'arXiv:2001.08361', url: 'https://arxiv.org/abs/2001.08361' }],
  },
  {
    id: 'gpt-3',
    date: '2020-05-28',
    lab: 'openai',
    model: 'GPT-3',
    shortLabel: 'GPT-3',
    landmark: true,
    index: 9,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: '175B Dense',
    compute: '~3.14e23 FLOP (Epoch)',
    pricePerM: '$60 / $60 (Launch Davinci)',
    blendedPricePerM: 60.0,
    summary: '175B-parameter autoregressive model that unlocked in-context few-shot prompting without task-specific gradient updates.',
    sources: [
      { label: 'arXiv:2005.14165', url: 'https://arxiv.org/abs/2005.14165' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'chinchilla',
    date: '2022-03-29',
    lab: 'google',
    model: 'Chinchilla',
    shortLabel: 'Chinchilla',
    kind: 'paper',
    index: 10,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: '70B Dense (1.4T tokens)',
    compute: '~5.76e23 FLOP (Epoch)',
    pricePerM: 'Research Paper',
    blendedPricePerM: null,
    summary: 'Compute-optimal scaling laws showing 70B trained on 1.4T tokens beat 280B Gopher, reshaping modern LLM training.',
    sources: [
      { label: 'arXiv:2203.15556', url: 'https://arxiv.org/abs/2203.15556' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'chatgpt-3-5',
    date: '2022-11-30',
    lab: 'openai',
    model: 'ChatGPT (GPT-3.5)',
    shortLabel: 'ChatGPT',
    landmark: true,
    index: 11,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'RLHF Transformer',
    compute: '~2e24 FLOP est.',
    pricePerM: '$1.50 / $2.00',
    blendedPricePerM: 1.63,
    summary: 'Conversational RLHF alignment breakthrough that brought general-purpose language models into global mainstream use.',
    sources: [
      { label: 'OpenAI Post', url: 'https://openai.com/index/chatgpt/' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'llama-1',
    date: '2023-02-24',
    lab: 'meta',
    model: 'LLaMA',
    shortLabel: 'LLaMA',
    landmark: true,
    index: 12,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '7B-65B Dense',
    totalParamsB: 65,
    activeParamsB: 65,
    compute: '1.4T tokens (2048 A100)',
    pricePerM: 'Open Weights (Research)',
    blendedPricePerM: null,
    summary: 'Compact 7B-65B open foundation models trained on public data that sparked the global open-weights ecosystem.',
    sources: [
      { label: 'arXiv:2302.13971', url: 'https://arxiv.org/abs/2302.13971' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'gpt-4',
    date: '2023-03-14',
    lab: 'openai',
    model: 'GPT-4',
    shortLabel: 'GPT-4',
    landmark: true,
    index: 14,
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
    index: 15,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'Undisclosed',
    compute: '~5.0e25 FLOP (Epoch)',
    pricePerM: 'Subscription / Allowlist',
    blendedPricePerM: null,
    summary: 'First natively multimodal frontier system trained end-to-end across text, images, audio, and video.',
    sources: [
      { label: 'arXiv:2312.11805', url: 'https://arxiv.org/abs/2312.11805' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'mixtral-8x7b',
    date: '2023-12-11',
    lab: 'mistral',
    model: 'Mixtral 8x7B',
    shortLabel: 'Mixtral 8x7B',
    index: 14,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '46.7B / 12.9B active MoE',
    totalParamsB: 46.7,
    activeParamsB: 12.9,
    compute: 'Apache 2.0 Sparse MoE',
    pricePerM: '$0.24 / $0.24 (Open)',
    blendedPricePerM: 0.24,
    summary: 'Apache 2.0 sparse Mixture-of-Experts matching 70B-class quality at 13B active cost, popularizing open MoE.',
    sources: [
      { label: 'Mistral Post', url: 'https://mistral.ai/news/mixtral-of-experts' },
      { label: 'arXiv:2401.04088', url: 'https://arxiv.org/abs/2401.04088' },
      { label: 'Hugging Face', url: 'https://huggingface.co/mistralai/Mixtral-8x7B-v0.1' },
    ],
  },
  {
    id: 'claude-3-opus',
    date: '2024-03-04',
    lab: 'anthropic',
    model: 'Claude 3 Opus',
    index: 16,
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
    index: 19,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'Undisclosed',
    compute: 'Undisclosed',
    pricePerM: '$3 / $15',
    blendedPricePerM: 6.0,
    summary: 'Breakthrough in real-world coding and interactive tool use; pulled Anthropic tightly into the developer core.',
    sources: [
      { label: 'Anthropic Post', url: 'https://www.anthropic.com/news/claude-3-5-sonnet' },
      { label: 'Epoch AI Dataset', url: 'https://epoch.ai/data/notable-ai-models' },
    ],
  },
  {
    id: 'nemotron-4-340b',
    date: '2024-06-14',
    lab: 'nvidia',
    model: 'Nemotron-4 340B',
    shortLabel: 'Nemotron-4',
    index: 18,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '340B Dense',
    totalParamsB: 340,
    activeParamsB: 340,
    compute: '9T tokens (6144 H100)',
    pricePerM: '$4.20 / $4.20 (NIM)',
    blendedPricePerM: 4.2,
    summary: 'Open-access 340B Base, Instruct, and Reward family built to power synthetic training pipelines and open post-training.',
    sources: [
      { label: 'arXiv:2406.11704', url: 'https://arxiv.org/abs/2406.11704' },
      { label: 'Hugging Face', url: 'https://huggingface.co/nvidia/Nemotron-4-340B-Instruct' },
    ],
  },
  {
    id: 'llama-3-1-405b',
    date: '2024-07-23',
    lab: 'meta',
    model: 'Llama 3.1 405B',
    shortLabel: 'Llama 3.1',
    landmark: true,
    index: 19,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '405B Dense (128K)',
    totalParamsB: 405,
    activeParamsB: 405,
    compute: '~3.8e25 FLOP (16k H100)',
    pricePerM: '$2.75 / $2.75 (Hosted)',
    blendedPricePerM: 2.75,
    summary: 'First open-weights frontier-scale 405B model to rival closed GPT-4o across reasoning, coding, and multilingual tasks.',
    sources: [
      { label: 'Meta Post', url: 'https://ai.meta.com/blog/meta-llama-3-1/' },
      { label: 'arXiv:2407.21783', url: 'https://arxiv.org/abs/2407.21783' },
      { label: 'Hugging Face', url: 'https://huggingface.co/meta-llama/Llama-3.1-405B' },
    ],
  },
  {
    id: 'openai-o1-preview',
    date: '2024-09-12',
    lab: 'openai',
    model: 'OpenAI o1-preview',
    shortLabel: 'o1',
    landmark: true,
    index: 21,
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
    index: 21,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '671B / 37B active MoE',
    totalParamsB: 671,
    activeParamsB: 37,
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
    index: 23,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '671B / 37B active MoE',
    totalParamsB: 671,
    activeParamsB: 37,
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
    index: 26,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'Thinking MoE',
    compute: 'TPU v5p cluster',
    pricePerM: '$1.25 / $10',
    blendedPricePerM: 3.44,
    summary: 'Combined native thinking with a 1M context window, propelling Google back to the top of coding and reasoning charts.',
    sources: [
      {
        label: 'Google DeepMind Post',
        url: 'https://blog.google/technology/google-deepmind/gemini-model-thinking-updates-march-2025/',
      },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/gemini-2-5-pro' },
    ],
  },
  {
    id: 'qwen3-235b',
    date: '2025-04-29',
    lab: 'qwen',
    model: 'Qwen3-235B-A22B',
    shortLabel: 'Qwen3-235B',
    index: 24,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '235B / 22B active MoE',
    totalParamsB: 235,
    activeParamsB: 22,
    compute: '36T pretraining tokens',
    pricePerM: '$0.22 / $1.10 (Hosted, Apache 2.0)',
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
    index: 28,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'Hybrid Reasoning Frontier',
    compute: '10^25+ FLOP era',
    pricePerM: '$15 / $75',
    blendedPricePerM: 30.0,
    summary: "Sustained multi-hour agentic coding with extended thinking and tool use, extending Anthropic's lead in SWE workflows.",
    sources: [
      { label: 'Anthropic Post', url: 'https://www.anthropic.com/news/claude-4' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/claude-4-opus' },
    ],
  },
  {
    id: 'minimax-m1',
    date: '2025-06-16',
    lab: 'minimax',
    model: 'MiniMax-M1',
    shortLabel: 'MiniMax-M1',
    index: 24,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '456B / 45.9B active MoE',
    totalParamsB: 456,
    activeParamsB: 45.9,
    compute: '1M ctx Lightning Attn',
    pricePerM: '$0.40 / $2.20',
    blendedPricePerM: 0.85,
    summary: 'Open-weight hybrid Lightning Attention reasoning model with 1M context and CISPO reinforcement learning.',
    sources: [
      { label: 'arXiv:2506.13585', url: 'https://arxiv.org/abs/2506.13585' },
      { label: 'Hugging Face', url: 'https://huggingface.co/MiniMaxAI/MiniMax-M1-80k' },
    ],
  },
  {
    id: 'grok-4',
    date: '2025-07-09',
    lab: 'xai',
    model: 'Grok 4',
    index: 29,
    indexBasis: 'Normalized est.',
    openWeights: false,
    params: 'Closed Frontier RL',
    compute: 'Colossus 200k GPU era',
    pricePerM: '$3 / $15',
    blendedPricePerM: 6.0,
    summary: "Scaled RL training on xAI's Colossus hardware to push scientific reasoning and multi-agent tool use.",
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
    index: 27,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '1.04T / 32B active MoE',
    totalParamsB: 1040,
    activeParamsB: 32,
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
    index: 33,
    indexBasis: 'Normalized est.',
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
    index: 31,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '744B / 40B active MoE',
    totalParamsB: 744,
    activeParamsB: 40,
    compute: '28.5T tokens',
    pricePerM: '$0.50 / $1.80 (Hosted, MIT)',
    blendedPricePerM: 0.83,
    summary: "Z.ai's 744B MoE flagship built for long-horizon software engineering and open-weight coding agents.",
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
    index: 32,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '397B / 17B active MoE',
    totalParamsB: 397,
    activeParamsB: 17,
    compute: 'Gated DeltaNet + MoE',
    pricePerM: '$0.30 / $1.20 (Hosted, Open)',
    blendedPricePerM: 0.53,
    summary: 'Sparse MoE paired with linear-attention Gated Delta Networks, activating only 17B parameters across 1M context.',
    sources: [
      { label: 'Hugging Face', url: 'https://huggingface.co/Qwen/Qwen3.5-397B-A17B' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/qwen3-5-397b-a17b' },
    ],
  },
  {
    id: 'gemma-4-31b',
    date: '2026-04-02',
    lab: 'google',
    model: 'Gemma 4 31B',
    shortLabel: 'Gemma 4 31B',
    index: 27,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '31B Dense (Open)',
    totalParamsB: 31,
    activeParamsB: 31,
    compute: 'Single 24GB GPU / Mac',
    pricePerM: 'Open Weights (Local)',
    blendedPricePerM: null,
    lensOnly: 'open',
    summary: 'Google open-weights 31B dense flagship bringing strong multimodal reasoning and local coding to consumer hardware.',
    sources: [
      { label: 'Hugging Face', url: 'https://huggingface.co/google/gemma-4-31b-it' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/gemma-4-31b' },
    ],
  },
  {
    id: 'qwen3-6-27b',
    date: '2026-04-21',
    lab: 'qwen',
    model: 'Qwen3.6-27B',
    shortLabel: 'Qwen3.6-27B',
    index: 33,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '27B Dense (Apache 2.0)',
    totalParamsB: 27,
    activeParamsB: 27,
    compute: 'Single 24GB GPU (262K-1M ctx)',
    pricePerM: 'Open Weights (Apache 2.0)',
    blendedPricePerM: null,
    lensOnly: 'open',
    summary: 'Dense 27B multimodal breakthrough outperforming the 397B MoE on agentic coding (SWE-bench) at ~15x fewer total parameters.',
    sources: [
      { label: 'Hugging Face', url: 'https://huggingface.co/Qwen/Qwen3.6-27B' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/qwen3-6-27b' },
    ],
  },
  {
    id: 'nemotron-3-ultra',
    date: '2026-06-04',
    lab: 'nvidia',
    model: 'Nemotron 3 Ultra',
    shortLabel: 'Nemotron 3 Ultra',
    landmark: true,
    index: 35,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '550B / 55B active MoE',
    totalParamsB: 550,
    activeParamsB: 55,
    compute: '1M ctx, Mamba-2 + LatentMoE',
    pricePerM: '$0.60 / $2.40 (Hosted)',
    blendedPricePerM: 1.05,
    summary: 'Leading US open-weight hybrid Mamba-2 + LatentMoE (550B/55B active, NVFP4/BF16) delivering 300+ tok/s throughput across coding and agentic reasoning.',
    sources: [
      { label: 'Hugging Face', url: 'https://huggingface.co/nvidia/NVIDIA-Nemotron-3-Ultra-550B-A55B-BF16' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/nvidia-nemotron-3-ultra' },
    ],
  },
  {
    id: 'nemotron-3-5-lightning',
    date: '2026-08-11',
    lab: 'nvidia',
    model: 'Nemotron 3.5 Lightning',
    shortLabel: 'Nemotron 3.5',
    index: 24,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '30B / 3B active MoE',
    totalParamsB: 30,
    activeParamsB: 3,
    compute: '1M ctx, Mamba-2 + MoE (Single GPU)',
    pricePerM: '$0.06 / $0.20',
    blendedPricePerM: 0.095,
    lensOnly: 'cost',
    summary: 'Ultra-fast 30B/3B-active open-weight Mamba-Transformer MoE (OpenMDW 1.1) delivering high-throughput agent execution at $0.004/pt.',
    sources: [
      { label: 'Hugging Face', url: 'https://huggingface.co/nvidia/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-BF16' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/nvidia-nemotron-3-5-lightning' },
    ],
  },
  {
    id: 'grok-4-7',
    date: '2026-09-21',
    lab: 'xai',
    model: 'Grok 4.7',
    shortLabel: 'Grok 4.7',
    index: 34,
    indexBasis: 'AA v5.1',
    openWeights: false,
    params: 'Closed Frontier (200K+)',
    compute: 'Colossus RL cluster',
    pricePerM: '$2 / $6',
    blendedPricePerM: 3.0,
    costPerTaskUsd: 16.07,
    summary: 'xAI late-2026 release scoring 34 (max effort) on AA Intelligence Index v5.1, trailing leading open-weight rivals.',
    sources: [{ label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/grok-4-7' }],
  },
  {
    id: 'muse-wonder-full',
    date: '2026-10-12',
    lab: 'meta',
    model: 'Muse Wonder Full',
    shortLabel: 'Muse Wonder',
    landmark: true,
    index: 46,
    indexBasis: 'AA v5.1',
    openWeights: false,
    params: 'Closed Frontier (1M)',
    compute: 'Active Memory / Focus',
    pricePerM: 'Subscription only (no public API)',
    blendedPricePerM: null,
    summary: 'Meta Superintelligence Labs flagship scoring 46 on AA Intelligence Index v5.1 (#4 lab on AA v5.1, Dec 2026) for long-horizon agents.',
    sources: [
      { label: 'Meta Announcement', url: 'https://about.fb.com/news/2026/10/introducing-muse-wonder-models/' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/muse-wonder-full' },
    ],
  },
  {
    id: 'kimi-k3-1-pro',
    date: '2026-10-15',
    lab: 'kimi',
    model: 'Kimi K3.1 Pro',
    shortLabel: 'Kimi K3.1',
    landmark: true,
    index: 43,
    indexBasis: 'AA v5.1',
    openWeights: true,
    params: '2.8T / 104B active MoE',
    totalParamsB: 2800,
    activeParamsB: 104,
    compute: '3T-class MoE (1M ctx)',
    pricePerM: '$2.00 / $10.00',
    blendedPricePerM: 4.0,
    summary: 'Leading open-weight contender on AA v5.1 (43), pushing long-horizon agentic coding and tool execution.',
    sources: [
      { label: 'Hugging Face', url: 'https://huggingface.co/moonshotai/Kimi-K3.1-Pro' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/kimi-k3-1-pro' },
    ],
  },
  {
    id: 'qwen4-max',
    date: '2026-11-16',
    lab: 'qwen',
    model: 'Qwen4-Max',
    index: 39,
    indexBasis: 'AA v5.1',
    openWeights: false,
    params: '2.4T / 71B active MoE',
    compute: '1M ctx native multimodal',
    pricePerM: '$1.50 / $4.50',
    blendedPricePerM: 2.25,
    costPerTaskUsd: 3.65,
    summary: 'Alibaba Qwen 4 flagship scoring 39 on AA v5.1 with native vision/video understanding and default reasoning traces.',
    sources: [{ label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/qwen4-max' }],
  },
  {
    id: 'gemini-4-neon',
    date: '2026-11-18',
    lab: 'google',
    model: 'Gemini 4 Neon',
    index: 59,
    indexBasis: 'AA v5.1',
    openWeights: false,
    params: 'Multimodal Frontier',
    compute: 'TPU Ironwood / v6 era',
    pricePerM: '$3 / $15',
    blendedPricePerM: 6.0,
    costPerTaskUsd: 6.99,
    summary: 'Following Gemini 4 Argon and Carbon, Neon broke Google out of its lull with top-tier reasoning and 1M+ multimodal context.',
    sources: [{ label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/gemini-4-neon' }],
  },
  {
    id: 'glm-5-4',
    date: '2026-11-24',
    lab: 'glm',
    model: 'GLM-5.4',
    index: 37,
    indexBasis: 'AA v5.1',
    openWeights: true,
    params: 'Loop Transformer MoE',
    compute: 'Long-horizon RL stack',
    pricePerM: '$1.40 / $4.40',
    blendedPricePerM: 2.15,
    costPerTaskUsd: 6.57,
    summary: 'Z.ai loop-transformer architecture reaching 37 on AA v5.1 for extended multi-step reasoning and software agents.',
    sources: [{ label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/glm-5-4' }],
  },
  {
    id: 'minimax-m4',
    date: '2026-12-03',
    lab: 'minimax',
    model: 'MiniMax-M4',
    shortLabel: 'MiniMax-M4',
    landmark: true,
    index: 43,
    indexBasis: 'AA v5.1',
    openWeights: false,
    params: '2.74T / 66B active MoE',
    compute: '1M ctx MSA2 + MFlashKV',
    pricePerM: '$0.80 / $3.10',
    blendedPricePerM: 1.38,
    costPerTaskUsd: 1.82,
    summary: 'Natively multimodal 2.74T MoE scoring 43 on AA Intelligence Index v5.1 (#6 lab on AA v5.1, Dec 2026) with strong cost efficiency.',
    sources: [
      { label: 'MiniMax Blog', url: 'https://www.minimax.io/blog/m4' },
      { label: 'GitHub Repo', url: 'https://github.com/MiniMax-AI/MiniMax-M4' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/minimax-m4' },
    ],
  },
  {
    id: 'gpt-6-3-astra',
    date: '2026-12-11',
    lab: 'openai',
    model: 'GPT-6.3 Astra',
    index: 61,
    indexBasis: 'AA v5.1',
    openWeights: false,
    params: 'Closed Frontier (Astra)',
    compute: '10^26+ FLOP era',
    pricePerM: '$8 / $40',
    blendedPricePerM: 16.0,
    costPerTaskUsd: 8.71,
    summary: 'Rapid Astra 6.2 -> 6.3 cadence setting new watermarks in code migration (~89.6% Vals AI) and agentic engineering.',
    sources: [
      { label: 'OpenAI Post', url: 'https://openai.com/index/introducing-gpt-6-3-astra/' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/gpt-6-3-astra' },
    ],
  },
  {
    id: 'deepseek-v4-1-flash',
    date: '2026-12-14',
    lab: 'deepseek',
    model: 'DeepSeek-V4.1 Flash',
    shortLabel: 'DeepSeek-V4.1',
    index: 40,
    indexBasis: 'AA v5.1',
    openWeights: true,
    params: '552B / 8-16B active MoE',
    totalParamsB: 552,
    activeParamsB: 12,
    compute: '1M ctx, MIT open weights',
    pricePerM: '$0.30 / $1.20 (peak)',
    blendedPricePerM: 0.53,
    costPerTaskUsd: 1.17,
    summary: 'MIT-licensed multimodal MoE (1214 snapshot) scoring up to 40 on AA Intelligence Index v5.1 with adjustable reasoning effort and ultra-low pricing.',
    sources: [
      { label: 'Hugging Face', url: 'https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/deepseek-v4-1-flash' },
    ],
  },
  {
    id: 'mistral-5-flash',
    date: '2026-12-17',
    lab: 'mistral',
    model: 'Mistral 5 Flash',
    index: 37,
    indexBasis: 'AA v5.1',
    openWeights: true,
    params: '422.1B / 24.1B active',
    totalParamsB: 422.1,
    activeParamsB: 24.1,
    compute: 'Nemotron Coalition MoE',
    pricePerM: '$0.21 / $0.60',
    blendedPricePerM: 0.31,
    costPerTaskUsd: 0.83,
    summary: 'Top open-weight model outside China on AA v5.1 (37), delivering frontier coding capability at ultra-low flash pricing.',
    sources: [
      { label: 'Mistral Announcement', url: 'https://mistral.ai/news/mistral-5' },
      { label: 'Hugging Face', url: 'https://huggingface.co/mistralai/NemoChonk-Flash-422B-A24B-Preview' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/mistral-5-0-flash' },
    ],
  },
  {
    id: 'mistral-5-nano',
    date: '2026-12-17',
    lab: 'mistral',
    model: 'Mistral 5 Nano',
    index: 34,
    indexBasis: 'AA v5.1',
    openWeights: true,
    params: '95.2B / 6.7B active MoE',
    totalParamsB: 95.2,
    activeParamsB: 6.7,
    compute: '1M ctx, single H100 MoE',
    pricePerM: '$0.10 / $0.30',
    blendedPricePerM: 0.15,
    costPerTaskUsd: 0.48,
    lensOnly: 'cost',
    summary: 'Ultra-efficient 95B/6.7B-active Nemotron Coalition MoE scoring 34 on AA v5.1 at $0.10/$0.30 per 1M tokens, setting the open-weight value frontier.',
    sources: [
      { label: 'Mistral Announcement', url: 'https://mistral.ai/news/mistral-5' },
      { label: 'Hugging Face', url: 'https://huggingface.co/mistralai/NemoChonk-Nano-95B-A7B-Preview' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/mistral-5-0-nano' },
    ],
  },
  {
    id: 'muse-glimmer-1-5',
    date: '2026-12-18',
    lab: 'meta',
    model: 'Muse Glimmer 1.5',
    shortLabel: 'Muse Glimmer 1.5',
    index: 31,
    indexBasis: 'AA v5.1',
    openWeights: true,
    params: '30B Dense (1M, Apache 2.0)',
    totalParamsB: 30,
    activeParamsB: 30,
    compute: 'Local / Consumer GPU',
    pricePerM: '$0.30 / $1.20',
    blendedPricePerM: 0.53,
    costPerTaskUsd: 2.77,
    lensOnly: 'cost',
    summary: 'Compact 30B Apache 2.0 multimodal model scoring 31 on AA v5.1, leading open-weight models under 40B for local agents and value efficiency.',
    sources: [
      { label: 'Hugging Face', url: 'https://huggingface.co/meta-models/Muse-Glimmer-1.5-30B' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/muse-glimmer-1-5' },
    ],
  },
  {
    id: 'kimi-k3-2-flash',
    date: '2026-12-21',
    lab: 'kimi',
    model: 'Kimi K3.2 Flash',
    shortLabel: 'Kimi K3.2 Flash',
    index: 44,
    indexBasis: 'AA v5.1',
    openWeights: true,
    params: 'High-efficiency MoE',
    compute: 'Kimi K3.2 RL stack',
    pricePerM: '$0.30 / $1.20',
    blendedPricePerM: 0.53,
    costPerTaskUsd: 1.59,
    summary: 'Moonshot AI December 2026 release scoring 44 on AA Intelligence Index v5.1, leading open-weight models at flash pricing.',
    sources: [{ label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/kimi-k3-2-flash' }],
  },
  {
    id: 'claude-opus-5-6',
    date: '2026-12-21',
    lab: 'anthropic',
    model: 'Claude Opus 5.6',
    shortLabel: 'Opus 5.6',
    landmark: true,
    index: 65,
    indexBasis: 'AA v5.1',
    openWeights: false,
    params: 'Closed Frontier (1M)',
    compute: '10^26+ FLOP era',
    pricePerM: '$4 / $20',
    blendedPricePerM: 8.0,
    costPerTaskUsd: 11.55,
    summary: 'Captured #1 on Artificial Analysis Intelligence Index v5.1 (65) with ~73% on Terminal-Bench 4.1.',
    sources: [
      { label: 'Anthropic Post', url: 'https://www.anthropic.com/news/claude-opus-5-6' },
      { label: 'AA Model Page', url: 'https://artificialanalysis.ai/models/claude-opus-5-6' },
    ],
  },
  {
    id: 'dory-2-0-4b',
    date: '2026-12-22',
    lab: 'nvidia',
    model: 'Dory 2.0 (4B)',
    shortLabel: 'Dory 2.0 4B',
    index: 22,
    indexBasis: 'Normalized est.',
    openWeights: true,
    params: '4B Looped (1-4x depth, 256K)',
    totalParamsB: 4,
    activeParamsB: 4,
    compute: 'Phone / Laptop (4GB VRAM)',
    pricePerM: 'Open Weights (OpenMDW 1.1)',
    blendedPricePerM: null,
    lensOnly: 'open',
    summary: 'NVIDIA Nemotron Labs 4B looped transformer (hybrid attention + Gated DeltaProduct) scaling 1-4 runtime loops to hit 94.6% AIME and 65.5% SWE-bench Verified.',
    sources: [
      { label: 'Hugging Face', url: 'https://huggingface.co/nvidia/NVIDIA-Nemotron-Labs-Dory2.0-4B-BF16' },
    ],
  },
];

// ---------------------------------------------------------------------------
// Piecewise chronological normalization (2012..2023-03 -> [0, 0.28], 2023-03..2026-12 -> [0.28, 1])
// ---------------------------------------------------------------------------

export const TIMELINE_START_MS = Date.UTC(2012, 8, 1); // Sep 1, 2012
export const TIMELINE_SPLIT_MS = Date.UTC(2023, 2, 1); // Mar 1, 2023
export const TIMELINE_END_MS = Date.UTC(2026, 11, 25); // Dec 25, 2026
export const TIMELINE_SPLIT_T = 0.28;

export function dateToT(iso: string): number {
  const ms = Date.parse(`${iso}T00:00:00Z`);
  if (ms <= TIMELINE_START_MS) return 0;
  if (ms >= TIMELINE_END_MS) return 1;
  if (ms <= TIMELINE_SPLIT_MS) {
    return ((ms - TIMELINE_START_MS) / (TIMELINE_SPLIT_MS - TIMELINE_START_MS)) * TIMELINE_SPLIT_T;
  }
  return (
    TIMELINE_SPLIT_T +
    ((ms - TIMELINE_SPLIT_MS) / (TIMELINE_END_MS - TIMELINE_SPLIT_MS)) * (1 - TIMELINE_SPLIT_T)
  );
}

export function tToMs(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  if (u <= TIMELINE_SPLIT_T) {
    return TIMELINE_START_MS + (u / TIMELINE_SPLIT_T) * (TIMELINE_SPLIT_MS - TIMELINE_START_MS);
  }
  return (
    TIMELINE_SPLIT_MS +
    ((u - TIMELINE_SPLIT_T) / (1 - TIMELINE_SPLIT_T)) * (TIMELINE_END_MS - TIMELINE_SPLIT_MS)
  );
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

export function tToDateLabel(t: number): string {
  const d = new Date(tToMs(t));
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function tToMonthYear(t: number): string {
  const d = new Date(tToMs(t));
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function formatIsoDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export interface TimedRelease extends ReleaseEntry {
  t: number;
}

export const TIMED_RELEASES: readonly TimedRelease[] = RELEASES.map((r) => ({
  ...r,
  t: dateToT(r.date),
})).sort((a, b) => a.t - b.t);

export type ReleaseLens = 'intelligence' | 'cost' | 'open';
export type ParamBasis = 'total' | 'active';

const INTELLIGENCE_RELEASES: readonly TimedRelease[] = TIMED_RELEASES.filter(
  (r) => r.lensOnly === undefined,
);
const COST_RELEASES: readonly TimedRelease[] = TIMED_RELEASES.filter(
  (r) => r.lensOnly !== 'open',
);
const OPEN_WEIGHT_RELEASES: readonly TimedRelease[] = TIMED_RELEASES.filter(
  (r) => r.openWeights && r.totalParamsB !== undefined && r.totalParamsB !== null,
);

export const DEFAULT_INTELLIGENCE_ID =
  INTELLIGENCE_RELEASES[INTELLIGENCE_RELEASES.length - 1]?.id ?? TIMED_RELEASES[0].id;
export const FIRST_OPEN_T = OPEN_WEIGHT_RELEASES[0]?.t ?? 0;

/** Releases visible for a given lens. */
export function releasesForLens(lens: ReleaseLens = 'intelligence'): readonly TimedRelease[] {
  if (lens === 'cost') return COST_RELEASES;
  if (lens === 'open') return OPEN_WEIGHT_RELEASES;
  return INTELLIGENCE_RELEASES;
}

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

const FRONTIER_ENV = buildEnvelope(INTELLIGENCE_RELEASES, 1);
const OPEN_ENV = buildEnvelope(
  INTELLIGENCE_RELEASES.filter((r) => r.openWeights),
  1,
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

// Smooth Gaussian-filtered frontier spine so the Full Helix golden trajectory sweeps fluidly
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

const LAB_RELEASES: Record<LabId, readonly TimedRelease[]> = Object.fromEntries(
  LAB_ORDER.map((id) => [id, TIMED_RELEASES.filter((r) => r.lab === id)]),
) as unknown as Record<LabId, readonly TimedRelease[]>;

export function labFirstReleaseT(lab: LabId): number {
  return LAB_RELEASES[lab][0]?.t ?? 0;
}

export function costPerIndex(r: { blendedPricePerM: number | null; index: number }): number | null {
  if (r.blendedPricePerM === null) return null;
  return r.blendedPricePerM / Math.max(1, r.index);
}

export function taskCostPerIndex(r: { costPerTaskUsd?: number | null; index: number }): number | null {
  if (r.costPerTaskUsd === undefined || r.costPerTaskUsd === null) return null;
  return r.costPerTaskUsd / Math.max(1, r.index);
}

export function formatTaskCost(v: number | null | undefined): string {
  if (v === null || v === undefined) return 'N/A';
  return `$${v.toFixed(2)}`;
}

export function formatBlendedPrice(p: number | null): string {
  return p === null ? 'N/A' : `$${p.toFixed(2)}`;
}

export function formatCostPerPt(v: number | null): string {
  if (v === null) return 'N/A';
  return v >= 0.1 ? `$${v.toFixed(2)}` : `$${v.toFixed(3)}`;
}

export function paramsPerIndex(
  r: { totalParamsB?: number | null; activeParamsB?: number | null; index: number },
  basis: ParamBasis = 'total',
): number | null {
  const b = basis === 'active' ? (r.activeParamsB ?? r.totalParamsB) : r.totalParamsB;
  if (b === undefined || b === null) return null;
  return b / Math.max(1, r.index);
}

export function formatParamSize(b: number | null | undefined): string {
  if (b === null || b === undefined) return 'N/A';
  if (b >= 1000) return `${(b / 1000).toFixed(b % 1000 === 0 ? 0 : 1)}T`;
  return Number.isInteger(b) ? `${b}B` : `${b.toFixed(1)}B`;
}

export function formatParamsPerPt(v: number | null): string {
  if (v === null) return 'N/A';
  if (v >= 10) return `${v.toFixed(1)} B/pt`;
  return `${v.toFixed(2)} B/pt`;
}

const PRICED_RELEASES: readonly TimedRelease[] = COST_RELEASES.filter(
  (r) => r.blendedPricePerM !== null,
);

export const FIRST_PRICED_T = PRICED_RELEASES[0]?.t ?? 0;

// Monotonically falling lowest $/Intelligence pt envelope across all commercially priced models
function buildMinCostEnvelope(items: readonly TimedRelease[]): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  let best = Infinity;
  for (const r of items) {
    const c = costPerIndex(r);
    if (c === null) continue;
    if (pts.length === 0) {
      best = c;
      pts.push([r.t, best]);
    } else if (c < best) {
      best = c;
      pts.push([r.t, best]);
    }
  }
  if (pts.length && pts[pts.length - 1][0] < 1) pts.push([1, best]);
  return pts;
}

// Cost per Intelligence point of the #1 priced frontier leader over time
function buildFrontierLeaderCost(items: readonly TimedRelease[]): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  let peak = -Infinity;
  let leaderCost = 2.5;
  for (const r of items) {
    const c = costPerIndex(r);
    if (c === null) continue;
    if (r.index > peak) {
      peak = r.index;
      leaderCost = c;
      pts.push([r.t, leaderCost]);
    }
  }
  if (pts.length && pts[pts.length - 1][0] < 1) pts.push([1, leaderCost]);
  return pts;
}

const MIN_COST_ENV = buildMinCostEnvelope(PRICED_RELEASES);
const LEADER_COST_ENV = buildFrontierLeaderCost(PRICED_RELEASES);

function sampleLogEnvelope(pts: readonly [number, number][], t: number): number {
  if (!pts.length) return 1;
  const u = Math.max(pts[0][0], Math.min(1, t));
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

function buildMinParamsEnvelope(
  items: readonly TimedRelease[],
  basis: ParamBasis,
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  let best = Infinity;
  for (const r of items) {
    const p = paramsPerIndex(r, basis);
    if (p === null) continue;
    if (pts.length === 0 || p < best) {
      best = p;
      pts.push([r.t, best]);
    }
  }
  if (pts.length && pts[pts.length - 1][0] < 1) pts.push([1, best]);
  return pts;
}

const MIN_TOTAL_PARAMS_ENV = buildMinParamsEnvelope(OPEN_WEIGHT_RELEASES, 'total');
const MIN_ACTIVE_PARAMS_ENV = buildMinParamsEnvelope(OPEN_WEIGHT_RELEASES, 'active');

export function minParamsPerIndexAt(t: number, basis: ParamBasis = 'total'): number {
  return sampleLogEnvelope(basis === 'active' ? MIN_ACTIVE_PARAMS_ENV : MIN_TOTAL_PARAMS_ENV, t);
}

export function labFirstRelease(lab: LabId): TimedRelease | null {
  return LAB_RELEASES[lab][0] ?? null;
}

/**
 * Latest model published by `lab` on or before date `t`, or null if the lab had not launched yet.
 * - `intelligence`: skips efficiency/compact-only models so a lab's flagship stays in orbit.
 * - `cost`: prefers the latest commercially priced model (breaks same-day ties by lowest $/pt).
 * - `open`: picks the most parameter-efficient disclosed open-weight model for `paramBasis`.
 */
export function labActiveReleaseAt(
  lab: LabId,
  t: number,
  lens: ReleaseLens = 'intelligence',
  paramBasis: ParamBasis = 'total',
): TimedRelease | null {
  const list = LAB_RELEASES[lab];
  if (lens === 'cost') {
    let latestPriced: TimedRelease | null = null;
    let latestAny: TimedRelease | null = null;
    for (const r of list) {
      if (r.t <= t + 0.002) {
        if (r.lensOnly === 'open') continue;
        latestAny = r;
        if (r.blendedPricePerM !== null) {
          if (
            !latestPriced ||
            r.t > latestPriced.t + 1e-6 ||
            (Math.abs(r.t - latestPriced.t) <= 1e-6 &&
              (costPerIndex(r) ?? Infinity) < (costPerIndex(latestPriced) ?? Infinity))
          ) {
            latestPriced = r;
          }
        }
      } else {
        break;
      }
    }
    return latestPriced ?? latestAny;
  }
  if (lens === 'open') {
    let bestOpen: TimedRelease | null = null;
    let bestRatio = Infinity;
    for (const r of list) {
      if (r.t <= t + 0.002) {
        if (!r.openWeights) continue;
        const ratio = paramsPerIndex(r, paramBasis);
        if (ratio !== null && ratio <= bestRatio + 1e-6) {
          bestRatio = ratio;
          bestOpen = r;
        }
      } else {
        break;
      }
    }
    return bestOpen;
  }
  let latest: TimedRelease | null = null;
  for (const r of list) {
    if (r.t <= t + 0.002) {
      if (r.lensOnly === undefined) latest = r;
    } else {
      break;
    }
  }
  return latest;
}

/**
 * All active commercial-lab models on or before date `t` for `lens`.
 * - `cost`: co-orbits a lab's priced `lensOnly: 'cost'` efficiency model alongside its priced flagship.
 * - `open`: emits each lab's most compact disclosed open-weight model (by `paramBasis`), plus its
 *   highest-Intelligence disclosed open-weight flagship when distinct (max 2 per lab).
 */
export function activeReleasesAt(
  t: number,
  lens: ReleaseLens = 'intelligence',
  paramBasis: ParamBasis = 'total',
): TimedRelease[] {
  const out: TimedRelease[] = [];
  for (const lab of LAB_ORDER) {
    const primary = labActiveReleaseAt(lab, t, lens, paramBasis);
    if (!primary) continue;
    out.push(primary);
    if (lens === 'cost' && primary.lensOnly === 'cost') {
      const flagship = labActiveReleaseAt(lab, t, 'intelligence');
      if (flagship && flagship.id !== primary.id && flagship.blendedPricePerM !== null) {
        out.push(flagship);
      }
    } else if (lens === 'open') {
      // Also include the lab's highest-Intelligence disclosed open-weight model if distinct
      let topOpen: TimedRelease | null = null;
      for (const r of LAB_RELEASES[lab]) {
        if (r.t > t + 0.002) break;
        if (!r.openWeights || r.totalParamsB === undefined || r.totalParamsB === null) continue;
        if (!topOpen || r.index > topOpen.index || (r.index === topOpen.index && r.t > topOpen.t)) {
          topOpen = r;
        }
      }
      if (topOpen && topOpen.id !== primary.id) {
        out.push(topOpen);
      }
    }
  }
  return out;
}

export const YEAR_TICKS: ReadonlyArray<{ label: string; t: number }> = [
  { label: '2012', t: dateToT('2012-09-30') },
  { label: '2017', t: dateToT('2017-01-01') },
  { label: '2020', t: dateToT('2020-01-01') },
  { label: '2022', t: dateToT('2022-01-01') },
  { label: '2023', t: dateToT('2023-03-14') },
  { label: '2024', t: dateToT('2024-01-01') },
  { label: '2025', t: dateToT('2025-01-01') },
  { label: '2026', t: dateToT('2026-01-01') },
];
