// Shared helpers for IQM Academy Edge Functions (Deno).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Read a key whether the project exposes legacy (anon/service_role) or new (publishable/secret) API keys. */
export function supabaseKey(kind: 'public' | 'secret'): string {
  const legacy = Deno.env.get(kind === 'public' ? 'SUPABASE_ANON_KEY' : 'SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  const raw = Deno.env.get(kind === 'public' ? 'SUPABASE_PUBLISHABLE_KEYS' : 'SUPABASE_SECRET_KEYS');
  try { return raw ? JSON.parse(raw).default ?? '' : ''; } catch { return ''; }
}

/** Resolve the caller's profile using their JWT (RLS applies). */
export async function callerProfile(req: Request) {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, supabaseKey('public'), {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('profiles').select('id, role, deactivated').eq('id', user.id).single();
  return data && !data.deactivated ? data : null;
}

/** Call the approved LLM (Anthropic Messages API). The key never leaves the server. */
export async function llm(system: string, user: string, maxTokens = 2000) {
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set for this function');
  const model = Deno.env.get('AI_MODEL') ?? 'claude-sonnet-5-5';
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
  });
  if (!res.ok) throw new Error(`LLM request failed (${res.status}): ${await res.text()}`);
  const data = await res.json();
  return { text: (data.content ?? []).map((c: { text?: string }) => c.text ?? '').join(''), model };
}
