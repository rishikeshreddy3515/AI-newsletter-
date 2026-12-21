import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase';
import { ai } from '@/lib/gemini';
import { isCronAuthorized } from '@/lib/cron-auth';
import { Type, Schema } from '@google/genai';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // Allow Vercel up to 5 minutes

const BATCH_SIZE = 10;
const MAX_BATCHES_PER_RUN = 2;
const TIME_BUDGET_MS = 90_000;
const MODEL_TIMEOUT_MS = 20_000;
const MODEL_CANDIDATES = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.5-flash',
] as const;

const responseSchema: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      article_id: { type: Type.STRING },
      category: { type: Type.STRING },
      importance_score: { type: Type.INTEGER },
      novelty_score: { type: Type.INTEGER },
      technical_relevance_score: { type: Type.INTEGER },
      research_value_score: { type: Type.INTEGER },
      industry_impact_score: { type: Type.INTEGER },
      short_headline: { type: Type.STRING },
      one_sentence_summary: { type: Type.STRING },
      detailed_summary: { type: Type.STRING },
      why_it_matters: { type: Type.STRING },
      key_technical_details: { type: Type.STRING },
      editorial_comment: { type: Type.STRING, nullable: true },
      related_topics: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      is_worth_including: { type: Type.BOOLEAN },
    },
    required: [
      'article_id',
      'category',
      'importance_score',
      'novelty_score',
      'technical_relevance_score',
      'research_value_score',
      'industry_impact_score',
      'short_headline',
      'one_sentence_summary',
      'detailed_summary',
      'why_it_matters',
      'key_technical_details',
      'related_topics',
      'is_worth_including',
    ],
  },
};

interface AnalysisRow {
  article_id: string;
  category: string;
  importance_score: number;
  novelty_score: number;
  technical_relevance_score: number;
  research_value_score: number;
  industry_impact_score: number;
  short_headline: string;
  one_sentence_summary: string;
  detailed_summary: string;
  why_it_matters: string;
  key_technical_details: string;
  editorial_comment?: string | null;
  related_topics: string[];
  is_worth_including: boolean;
}

function sanitizeBatchResults(raw: unknown, allowedIds: Set<string>): AnalysisRow[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const rows: AnalysisRow[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const articleId = typeof record.article_id === 'string' ? record.article_id : '';
    if (!allowedIds.has(articleId) || seen.has(articleId)) continue;
    seen.add(articleId);

    rows.push({
      article_id: articleId,
      category: String(record.category ?? 'AI'),
      importance_score: Number(record.importance_score ?? 0),
      novelty_score: Number(record.novelty_score ?? 0),
      technical_relevance_score: Number(record.technical_relevance_score ?? 0),
      research_value_score: Number(record.research_value_score ?? 0),
      industry_impact_score: Number(record.industry_impact_score ?? 0),
      short_headline: String(record.short_headline ?? ''),
      one_sentence_summary: String(record.one_sentence_summary ?? ''),
      detailed_summary: String(record.detailed_summary ?? ''),
      why_it_matters: String(record.why_it_matters ?? ''),
      key_technical_details: String(record.key_technical_details ?? ''),
      editorial_comment:
        typeof record.editorial_comment === 'string' && record.editorial_comment.trim().length > 0
          ? record.editorial_comment.trim()
          : null,
      related_topics: Array.isArray(record.related_topics)
        ? record.related_topics.map(String)
        : [],
      is_worth_including: Boolean(record.is_worth_including),
    });
  }

  return rows;
}

async function generateAnalysisJson(prompt: string): Promise<string> {
  let lastError: unknown;

  for (const model of MODEL_CANDIDATES) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema,
          temperature: 0.2,
          abortSignal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
          httpOptions: {
            timeout: MODEL_TIMEOUT_MS,
            retryOptions: { attempts: 1 },
          },
        },
      });

      if (response.text) {
        return response.text;
      }
      lastError = new Error(`Model ${model} returned an empty response.`);
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`Gemini model ${model} failed, trying fallback:`, msg);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('All Gemini models failed to analyze articles.');
}

async function runAnalyze(request: Request) {
  try {
    if (!isCronAuthorized(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const startedAt = Date.now();
    let totalAnalyzed = 0;
    let warning: string | undefined;

    for (let batch = 0; batch < MAX_BATCHES_PER_RUN; batch++) {
      if (Date.now() - startedAt > TIME_BUDGET_MS) break;

      // Filter unanalyzed articles directly in Postgres so .limit() applies after filtering
      const { data: articlesToAnalyze, error: fetchError } = await supabaseAdmin
        .from('articles')
        .select('id, title, description, category, url, publication_date, article_analysis(id)')
        .is('article_analysis', null)
        .order('publication_date', { ascending: false })
        .limit(BATCH_SIZE);

      if (fetchError) {
        throw new Error(`Fetch error: ${fetchError.message}`);
      }

      if (!articlesToAnalyze || articlesToAnalyze.length === 0) {
        break;
      }

      const prompt = `
      You are an expert AI and machine learning analyst and a witty, intelligent editorial companion. 
      Analyze the following list of articles and return a JSON array evaluating their importance.
      
      Articles:
      ${articlesToAnalyze
        .map(
          (a, i) => `
      [Article ${i}]
      ID: ${a.id}
      Title: ${a.title}
      Description: ${(a.description || 'No description available.').slice(0, 2000)}
      Category: ${a.category}
      URL: ${a.url}
      `
        )
        .join('\n')}

      Return a JSON array of objects. Each object must strictly follow the required schema, making sure to include the exact "article_id" provided above.
      For the "editorial_comment" field (optional), provide a short (3-10 words) witty, smart, or insightful comment from our AI mascot (e.g. 'Researchers cooked here.'). Leave null if the article is boring or standard PR.
      The "is_worth_including" boolean should be true ONLY if importance_score > 60 OR novelty_score > 75.
    `;

      try {
        const responseText = await generateAnalysisJson(prompt);

        const allowedIds = new Set(articlesToAnalyze.map((a) => a.id));
        const analysisResults = sanitizeBatchResults(JSON.parse(responseText), allowedIds);

        if (analysisResults.length === 0) {
          throw new Error('Gemini response did not contain any valid matching article_id rows.');
        }

        const { error: insertError } = await supabaseAdmin
          .from('article_analysis')
          .upsert(analysisResults, { onConflict: 'article_id', ignoreDuplicates: true });

        if (insertError) {
          console.error('DB Batch Insert Error:', insertError);
          throw new Error(`DB Insert Error: ${insertError.message}`);
        }

        totalAnalyzed += analysisResults.length;
      } catch (batchError: unknown) {
        if (totalAnalyzed > 0) {
          warning = batchError instanceof Error ? batchError.message : 'Batch stopped early';
          console.warn('Partial analysis completed before batch error:', warning);
          break;
        }
        throw batchError;
      }

      if (articlesToAnalyze.length < BATCH_SIZE) {
        break;
      }
    }

    const { count: remainingCount } = await supabaseAdmin
      .from('articles')
      .select('id, article_analysis(id)', { count: 'exact', head: true })
      .is('article_analysis', null);

    if (totalAnalyzed > 0) {
      revalidatePath('/');
    }

    return NextResponse.json({
      success: true,
      analyzed: totalAnalyzed,
      remaining: remainingCount ?? 0,
      ...(warning ? { warning } : {}),
      message:
        totalAnalyzed === 0
          ? 'No articles need analysis'
          : `Analyzed ${totalAnalyzed} articles`,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown analysis error';
    console.error('Analysis pipeline failed:', error);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return runAnalyze(request);
}

export async function GET(request: Request) {
  return runAnalyze(request);
}
