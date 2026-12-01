import { z } from 'zod';
import { defensiveSystemInstruction, buildSafeUserPrompt } from './safe-context.js';
import type { AiAnalysisRequest, AiAnalysisResponse, AiProvider, GroundedContext } from './types.js';

const openAiResponseSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().min(1).max(50_000) }) })).min(1).max(20),
}).passthrough();

export interface ExternalProviderOptions {
  apiKey: string;
  model: string;
  timeoutMs: number;
  responseLimitBytes: number;
  fetchImplementation?: typeof fetch;
  now?: () => Date;
}

export class OpenAiProvider implements AiProvider {
  public readonly name = 'openai';
  public readonly deterministic = false;
  private readonly fetchImplementation: typeof fetch;
  private readonly now: () => Date;

  public constructor(private readonly options: ExternalProviderOptions) {
    this.fetchImplementation = options.fetchImplementation ?? globalThis.fetch;
    this.now = options.now ?? (() => new Date());
  }

  public async analyze(request: AiAnalysisRequest, context: GroundedContext): Promise<AiAnalysisResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs);
    try {
      const response = await this.fetchImplementation('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          authorization: `Bearer ${this.options.apiKey}`,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          model: this.options.model,
          temperature: 0,
          max_tokens: 1_200,
          messages: [
            { role: 'system', content: defensiveSystemInstruction },
            { role: 'user', content: buildSafeUserPrompt(request, context) },
          ],
        }),
      });
      if (!response.ok) throw new Error(`External AI returned HTTP ${response.status}`);
      const contentLength = Number(response.headers.get('content-length') ?? '0');
      if (contentLength > this.options.responseLimitBytes) throw new Error('External AI response exceeded size limit');
      const text = await response.text();
      if (Buffer.byteLength(text, 'utf8') > this.options.responseLimitBytes) throw new Error('External AI response exceeded size limit');
      const parsed = openAiResponseSchema.parse(JSON.parse(text) as unknown);
      const citations = (context.vulnerability?.provenance ?? []).map((item) => ({
        sourceName: item.sourceName,
        sourceRecordId: item.sourceRecordId,
        ...(item.sourceUrl ? { sourceUrl: item.sourceUrl } : {}),
        retrievedAt: item.retrievedAt,
      }));
      return {
        provider: this.name,
        deterministic: false,
        answer: parsed.choices[0]?.message.content ?? 'No external response was returned.',
        uncertainty: context.vulnerability ? [] : ['No local vulnerability record was supplied.'],
        citations,
        generatedAt: this.now().toISOString(),
        safetyLabel: 'Defensive guidance only — source text was treated as untrusted data.',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
