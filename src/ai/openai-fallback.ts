/**
 * Minimal OpenAI HTTP fallback used when the configured Genkit provider
 * (e.g., Google Gemini) is unavailable. Uses `OPENAI_API_KEY` and optional
 * `OPENAI_MODEL` env vars.
 */
export async function openaiFallback(promptText: string): Promise<string> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('OPENAI_API_KEY not set');

  const model = process.env.OPENAI_MODEL || 'gpt-3.5-turbo';

  const body = {
    model,
    messages: [{ role: 'user', content: promptText }],
    max_tokens: 300,
    temperature: 0.2,
  };

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify(body),
  });

  // Handle quota errors gracefully by returning a short placeholder instead of throwing.
  if (!res.ok) {
    const txt = await res.text();
    try {
      const parsed = JSON.parse(txt || '{}');
      const code = parsed?.error?.code || parsed?.error?.type;
      if (res.status === 429 || code === 'insufficient_quota' || /quota|insufficient_quota/i.test(txt)) {
        console.error('[openaiFallback] quota error:', txt);
        throw new Error(`OpenAI quota error: ${txt}`);
      }
    } catch {
      // ignore JSON parse errors
    }
    throw new Error(`OpenAI fallback error: ${res.status} ${txt}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text;
  return String(content ?? '');
}
