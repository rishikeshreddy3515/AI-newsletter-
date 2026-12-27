import type { ArticleView } from './brief-store';

export interface InterestOption {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  keywords: string[];
}

export const AI_TECH_INTERESTS: InterestOption[] = [
  {
    id: 'models-llms',
    label: 'Foundation Models & LLMs',
    shortLabel: 'Models & LLMs',
    description: 'Frontier model launches, reasoning, multimodal capabilities, and inference speed.',
    keywords: [
      'model', 'models', 'llm', 'gpt', 'claude', 'gemini', 'reasoning', 'multimodal',
      'speculative decoding', 'inference', 'token', 'context window', 'voice ai',
    ],
  },
  {
    id: 'ai-agents',
    label: 'AI Agents & Workflows',
    shortLabel: 'AI Agents',
    description: 'Autonomous coding agents, tool use, MCP, multi-agent teams, and automation.',
    keywords: [
      'agent', 'agents', 'agentic', 'autonomous', 'codex', 'mcp', 'tool use',
      'workflow', 'swe-bench', 'orchestration', 'swarm',
    ],
  },
  {
    id: 'ml-research',
    label: 'ML Research & Papers',
    shortLabel: 'Research',
    description: 'Breakthrough architectures, formal proofs, benchmarks, and arXiv preprints.',
    keywords: [
      'research', 'breakthrough', 'architecture', 'arxiv', 'paper', 'benchmark',
      'evaluation', 'neural', 'state space', 'attention', 'theorem', 'math',
    ],
  },
  {
    id: 'open-source-ai',
    label: 'Open Source & Open Weights',
    shortLabel: 'Open Source',
    description: 'Open-weight models, Hugging Face releases, fine-tuning, and local inference.',
    keywords: [
      'open source', 'open-source', 'open weights', 'hugging face', 'llama',
      'mistral', 'qwen', 'fine-tuning', 'lora', 'transformers', 'vllm', 'weights',
    ],
  },
  {
    id: 'ai-safety',
    label: 'AI Safety, Alignment & Security',
    shortLabel: 'Safety & Cyber',
    description: 'Mechanistic interpretability, cyber evaluations, safeguards, and AI policy.',
    keywords: [
      'safety', 'alignment', 'interpretability', 'cyber', 'security', 'safeguard',
      'policy', 'governance', 'ethics', 'mental health', 'circuits', 'red team',
    ],
  },
  {
    id: 'ai-infra',
    label: 'AI Hardware, Chips & Cloud Infra',
    shortLabel: 'Infra & Chips',
    description: 'GPUs, edge silicon, distributed clusters, compilers, and serving stacks.',
    keywords: [
      'hardware', 'gpu', 'nvidia', 'chip', 'chips', 'silicon', 'edge', 'cuda',
      'latency', 'compiler', 'cloud', 'infrastructure', 'cluster', 'serverless',
    ],
  },
  {
    id: 'devtools-eng',
    label: 'Developer Tools & Software Eng',
    shortLabel: 'DevTools',
    description: 'Coding assistants, APIs, SDKs, frameworks, and modern developer tooling.',
    keywords: [
      'developer', 'devtools', 'coding', 'programming', 'software engineering',
      'api', 'sdk', 'github', 'typescript', 'python', 'rust', 'framework', 'cli',
    ],
  },
  {
    id: 'ai-industry',
    label: 'AI Products & Tech Industry',
    shortLabel: 'Industry',
    description: 'Enterprise adoption, product launches, market shifts, and AI startups.',
    keywords: [
      'industry', 'enterprise', 'product', 'chatgpt', 'business', 'adoption',
      'startup', 'signals', 'education', 'work', 'lawsuit', 'market',
    ],
  },
];

export const INTEREST_BY_ID = new Map(AI_TECH_INTERESTS.map((i) => [i.id, i]));

export interface UserInterestProfile {
  interests: string[];
  custom_keywords?: string[];
  inferred_interests?: Record<string, number>;
}

export interface PersonalizedArticle extends ArticleView {
  relevance_score: number;
  matched_interests: string[];
}

function buildSearchText(article: ArticleView): string {
  const analysis = Array.isArray(article.analysis) ? article.analysis[0] : article.analysis;
  const parts = [
    article.category,
    article.title,
    article.source?.name,
    analysis?.category,
    analysis?.short_headline,
    analysis?.one_sentence_summary,
    ...(analysis?.related_topics ?? []),
  ];
  return parts
    .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    .join(' ')
    .toLowerCase();
}

/**
 * Infers matching AI_TECH_INTERESTS IDs for an article based on its topics/text.
 */
export function detectArticleInterestIds(article: ArticleView): string[] {
  const haystack = buildSearchText(article);
  const matched: string[] = [];

  for (const option of AI_TECH_INTERESTS) {
    if (option.keywords.some((kw) => haystack.includes(kw))) {
      matched.push(option.id);
    }
  }
  return matched;
}

/**
 * Ranks articles for a user based on explicit interests, custom keywords,
 * inferred engagement affinity, and editorial importance/novelty scores.
 */
export function rankArticlesForUser(
  articles: ArticleView[],
  profile: UserInterestProfile | null | undefined
): PersonalizedArticle[] {
  const selectedIds = new Set(profile?.interests ?? []);
  const customKeywords = (profile?.custom_keywords ?? [])
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length > 1);
  const inferred = profile?.inferred_interests ?? {};

  const scored = articles.map((article) => {
    const analysis = Array.isArray(article.analysis) ? article.analysis[0] : article.analysis;
    const baseQuality = (analysis?.importance_score || 0) + (analysis?.novelty_score || 0);
    const haystack = buildSearchText(article);
    const articleInterestIds = detectArticleInterestIds(article);

    let interestBoost = 0;
    const matchedLabels: string[] = [];

    for (const interestId of articleInterestIds) {
      const option = INTEREST_BY_ID.get(interestId);
      if (!option) continue;

      if (selectedIds.has(interestId)) {
        interestBoost += 22;
        matchedLabels.push(option.shortLabel);
      }

      const affinity = Number(inferred[interestId] || 0);
      if (affinity > 0) {
        interestBoost += Math.min(affinity * 3, 15);
      }
    }

    for (const kw of customKeywords) {
      if (haystack.includes(kw)) {
        interestBoost += 20;
        matchedLabels.push(kw);
      }
    }

    // Also inspect inferred raw topic strings stored from related_topics
    for (const topic of analysis?.related_topics ?? []) {
      const key = topic.trim().toLowerCase();
      const affinity = Number(inferred[key] || 0);
      if (affinity > 0) {
        interestBoost += Math.min(affinity * 2, 10);
      }
    }

    return {
      ...article,
      relevance_score: baseQuality + interestBoost,
      matched_interests: Array.from(new Set(matchedLabels)).slice(0, 3),
    };
  });

  // If user has explicit preferences, prioritize matching stories first, then quality
  const hasPrefs = selectedIds.size > 0 || customKeywords.length > 0;
  return scored.sort((a, b) => {
    if (hasPrefs) {
      const aHasMatch = a.matched_interests.length > 0 ? 1 : 0;
      const bHasMatch = b.matched_interests.length > 0 ? 1 : 0;
      if (aHasMatch !== bHasMatch) return bHasMatch - aHasMatch;
    }
    return b.relevance_score - a.relevance_score;
  });
}
