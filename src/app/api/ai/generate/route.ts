import { NextRequest, NextResponse } from 'next/server';
import { generateTLDR } from '@/ai/flows/generate-tldr';
import crypto from 'crypto';

// Simple in-memory cache and rate limiter for MVP.
const CACHE = new Map<string, { value: any; expiresAt: number }>();
const RATE = new Map<string, { count: number; resetAt: number }>();

const RATE_LIMIT_COUNT = Number(process.env.AI_RATE_LIMIT_COUNT || 5);
const RATE_LIMIT_WINDOW_MS = Number(process.env.AI_RATE_LIMIT_WINDOW_MS || 60_000); // 1 minute
const CACHE_TTL_MS = Number(process.env.AI_CACHE_TTL_MS || 24 * 60 * 60 * 1000); // 24h

function hashKey(...parts: string[]) {
  return crypto.createHash('sha256').update(parts.join('|')).digest('hex');
}

function getIp(req: NextRequest) {
  // Prefer standard forwarded header(s)
  const forwarded = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip');
  if (forwarded) return forwarded.split(',')[0].trim();

  // Cloudflare / edge providers sometimes set this header
  const cf = req.headers.get('cf-connecting-ip');
  if (cf) return cf;

  // NextRequest does not expose remote IP in all runtimes; fall back to host or 'local'
  return req.headers.get('host') ?? 'local';
}

export async function POST(req: NextRequest) {
  try {
    const ip = getIp(req);

    // Rate limiting per IP
    const now = Date.now();
    const rate = RATE.get(ip);
    if (!rate || rate.resetAt <= now) {
      RATE.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    } else {
      rate.count += 1;
      RATE.set(ip, rate);
      if (rate.count > RATE_LIMIT_COUNT) {
        const retryAfter = Math.ceil((rate.resetAt - now) / 1000);
        return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429, headers: { 'Retry-After': String(retryAfter) } });
      }
    }

    const body = await req.json();
    const { type } = body || {};
    if (type !== 'tldr') return NextResponse.json({ error: 'Unsupported type' }, { status: 400 });

    const projectDescription = String(body.projectDescription ?? '').trim();
    if (!projectDescription || projectDescription.length < 20) {
      return NextResponse.json({ error: 'projectDescription is required (min length 20)' }, { status: 400 });
    }

    const cacheKey = hashKey('tldr', projectDescription);
    const cached = CACHE.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return NextResponse.json({ tldrSummary: cached.value.tldrSummary, cached: true });
    }

    // Provider availability quick check
    const hasGoogleCreds = !!(process.env.GOOGLE_API_KEY || process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.GOOGLE_API_CREDENTIALS);
    const hasOpenAiKey = !!process.env.OPENAI_API_KEY;
    if (!hasGoogleCreds && !hasOpenAiKey) {
      return NextResponse.json({ error: 'No AI provider configured. Set GOOGLE_* or OPENAI_API_KEY.' }, { status: 503 });
    }

    // Call the existing flow which already contains retries/fallbacks.
    try {
      const result = await generateTLDR({ projectDescription });
      CACHE.set(cacheKey, { value: result, expiresAt: now + CACHE_TTL_MS });
      return NextResponse.json({ ...result, cached: false });
    } catch (err: any) {
      const msg = err?.message ?? String(err);
      // If provider reports quota=0, return friendly message and avoid attempting fallback
      if (/limit:\s*0|quota|rate limit|too many requests|insufficient_quota|429/i.test(msg)) {
        return NextResponse.json({ error: 'AI quota exhausted or rate limited. Please enable billing or try again later.' }, { status: 503 });
      }
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? String(e) }, { status: 500 });
  }
}
