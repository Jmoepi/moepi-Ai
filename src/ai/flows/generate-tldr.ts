'use server';

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

/**
 * Production-grade TLDR flow
 * - No mock data: throws errors instead of returning fake summaries
 * - Input validation + size limits
 * - In-flight dedupe to prevent burst calls
 * - Short cache to cut costs + protect quota
 * - Retry with jitter (but never retries "hard quota/limit 0" cases)
 * - Consistent error codes for UI
 */

// -------------------- Schemas --------------------

const GenerateTLDRInputSchema = z.object({
  projectDescription: z
    .string()
    .trim()
    .min(20, 'Project description is too short to summarize.')
    .max(12_000, 'Project description is too long (max 12,000 chars).')
    .describe('The full description of the project to summarize.'),
});
export type GenerateTLDRInput = z.infer<typeof GenerateTLDRInputSchema>;

const GenerateTLDROutputSchema = z.object({
  tldrSummary: z.string().min(1).describe('A concise TL;DR summary.'),
});
export type GenerateTLDROutput = z.infer<typeof GenerateTLDROutputSchema>;

// -------------------- Errors --------------------

type TLDRErrorCode =
  | 'BAD_INPUT'
  | 'AI_QUOTA_EXCEEDED'
  | 'AI_RATE_LIMITED'
  | 'AI_UPSTREAM_FAILED'
  | 'AI_EMPTY_OUTPUT';

class TLDRFlowError extends Error {
  code: TLDRErrorCode;
  status: number;

  constructor(code: TLDRErrorCode, message: string, status = 500) {
    super(message);
    this.name = 'TLDRFlowError';
    this.code = code;
    this.status = status;
  }
}

const isTLDRFlowError = (e: unknown): e is TLDRFlowError =>
  typeof e === 'object' &&
  e !== null &&
  (e as any).name === 'TLDRFlowError' &&
  typeof (e as any).code === 'string';

// -------------------- Helpers --------------------

const formatErr = (e: unknown) => {
  if (!e) return String(e);
  if (typeof e === 'string') return e;
  if (e instanceof Error) return `${e.name}: ${e.message}\n${e.stack ?? ''}`;
  try {
    return JSON.stringify(e);
  } catch {
    return String(e);
  }
};

const normalizeText = (s: string) =>
  s
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 12_000); // keep aligned with schema max

// Lightweight stable key (good enough for dedupe/cache without crypto libs)
const makeKey = (text: string) => {
  const t = normalizeText(text);
  // FNV-1a-ish quick hash
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `tldr:${(h >>> 0).toString(16)}:${t.length}`;
};

// Parse provider hints
const getRetryMs = (msg: string, attempt: number) => {
  // "Please retry in 38.322243966s"
  const m1 = msg.match(/retry\s+in\s+(\d+(?:\.\d+)?)s/i);
  if (m1) return Math.ceil(parseFloat(m1[1]) * 1000);

  // JSON style: "retryDelay":"38s"
  const m2 = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
  if (m2) return parseInt(m2[1], 10) * 1000;

  // Exponential backoff + jitter
  const base = 600 * Math.pow(2, attempt - 1); // 600ms, 1200ms, 2400ms...
  const jitter = Math.floor(Math.random() * 250);
  return base + jitter;
};

const isHardQuota = (msg: string) =>
  /limit:\s*0\b/i.test(msg) ||
  /insufficient_quota/i.test(msg) ||
  /free_tier_requests/i.test(msg) ||
  /You exceeded your current quota/i.test(msg);

const isRateLimit = (msg: string) =>
  /429|too many requests|rate limit/i.test(msg);

const isQuota = (msg: string) =>
  /quota|insufficient_quota/i.test(msg) || isHardQuota(msg);

// -------------------- Cache + Dedupe (MVP-safe) --------------------
// Note: In-memory means per-instance. For multi-instance, use Redis/Upstash.

const inflight = new Map<string, Promise<GenerateTLDROutput>>();
const cache = new Map<string, { value: GenerateTLDROutput; expiresAt: number }>();

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours: free-tier quotas are small, so avoid regenerating

const getCached = (key: string) => {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    cache.delete(key);
    return null;
  }
  return hit.value;
};

const setCached = (key: string, value: GenerateTLDROutput) => {
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
};

// -------------------- Prompt --------------------

const generateTLDRPrompt = ai.definePrompt({
  name: 'generateTLDRPrompt',
  input: { schema: GenerateTLDRInputSchema },
  output: { schema: GenerateTLDROutputSchema },
  prompt: `You write ultra-clear TL;DR summaries.

Rules:
- Output ONE short paragraph (2–4 sentences).
- Keep it simple and specific.
- No bullets, no headings.
- No extra commentary.

Project Description:
{{{projectDescription}}}

TL;DR:`,
});

// -------------------- Flow --------------------

const generateTLDRFlow = ai.defineFlow(
  {
    name: 'generateTLDRFlow',
    inputSchema: GenerateTLDRInputSchema,
    outputSchema: GenerateTLDROutputSchema,
  },
  async (input) => {
    // Validate again defensively (in case callers bypass types)
    const parsed = GenerateTLDRInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new TLDRFlowError('BAD_INPUT', parsed.error.issues[0]?.message ?? 'Invalid input.', 400);
    }

    const desc = normalizeText(parsed.data.projectDescription);
    const key = makeKey(desc);

    // Cache
    const cached = getCached(key);
    if (cached) return cached;

    // In-flight dedupe
    const existing = inflight.get(key);
    if (existing) return existing;

    const task = (async (): Promise<GenerateTLDROutput> => {
      const maxAttempts = 3;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const { output } = await generateTLDRPrompt({ projectDescription: desc });
          if (!output?.tldrSummary?.trim()) {
            throw new TLDRFlowError('AI_EMPTY_OUTPUT', 'AI returned empty output.', 502);
          }

          const cleaned: GenerateTLDROutput = {
            tldrSummary: output.tldrSummary.trim(),
          };

          setCached(key, cleaned);
          return cleaned;
        } catch (err: unknown) {
          // If we already threw a typed error, rethrow
          if (isTLDRFlowError(err)) throw err;

          const msg = formatErr(err);

          // Hard quota: do NOT retry
          if (isHardQuota(msg) || isQuota(msg)) {
            console.error('[generateTLDR] quota error:', msg);
            throw new TLDRFlowError('AI_QUOTA_EXCEEDED', 'AI quota exceeded or not enabled.', 429);
          }

          // Rate limit: retry with provider hint if possible
          if (isRateLimit(msg)) {
            console.error('[generateTLDR] rate limited:', msg);

            if (attempt >= maxAttempts) {
              throw new TLDRFlowError('AI_RATE_LIMITED', 'Rate limited. Please try again.', 429);
            }

            const waitMs = getRetryMs(msg, attempt);
            await new Promise((r) => setTimeout(r, waitMs));
            continue;
          }

          // Other transient errors: retry a bit
          console.error('[generateTLDR] upstream error:', msg);

          if (attempt >= maxAttempts) {
            throw new TLDRFlowError('AI_UPSTREAM_FAILED', 'AI request failed. Please try again.', 502);
          }

          const waitMs = getRetryMs(msg, attempt);
          await new Promise((r) => setTimeout(r, waitMs));
        }
      }

      // Safety net
      throw new TLDRFlowError('AI_UPSTREAM_FAILED', 'AI request failed. Please try again.', 502);
    })().finally(() => inflight.delete(key));

    inflight.set(key, task);
    return task;
  }
);

// -------------------- Exported server action --------------------

export async function generateTLDR(input: GenerateTLDRInput): Promise<GenerateTLDROutput> {
  // READMEs can exceed the schema limit; truncate instead of failing.
  return generateTLDRFlow({ projectDescription: input.projectDescription.trim().slice(0, 12_000) });
}
