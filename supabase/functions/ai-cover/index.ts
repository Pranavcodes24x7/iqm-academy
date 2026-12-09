// POST { courseId, title, summary, path } → { asset, course }
// Staff only. Generates a course-card image from the course title, stores it in the private
// 'course-assets' bucket, registers it in content_assets and sets it as the course cover.
// Secrets: OPENAI_API_KEY (required), AI_IMAGE_MODEL (optional, default gpt-image-1).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { cors, json, callerProfile } from '../_shared/common.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const me = await callerProfile(req);
    if (!me || !['admin', 'editor'].includes(me.role)) return json({ error: 'Only administrators and content editors can generate course images' }, 403);
    const { courseId, title, summary = '', path = '' } = await req.json();
    if (!courseId || !title) return json({ error: 'courseId and title are required' }, 400);
    const key = Deno.env.get('OPENAI_API_KEY');
    if (!key) return json({ error: 'Image generation is not configured' }, 501);

    const prompt = `Editorial illustration for an internal corporate training course titled "${String(title).slice(0, 120)}"` +
      (path ? ` in the "${String(path).slice(0, 80)}" learning path` : '') + (summary ? `. Course summary: ${String(summary).slice(0, 240)}` : '') +
      `. Modern, clean, professional, abstract-leaning scene that clearly suggests the topic. Wide landscape composition, soft lighting, ` +
      `rich colour with accents of coral red, amber and teal. No text, no letters, no logos, no real people's faces.`;

    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: Deno.env.get('AI_IMAGE_MODEL') ?? 'gpt-image-1', prompt, size: '1536x1024', n: 1 }),
    });
    if (!res.ok) throw new Error(`Image request failed (${res.status}): ${await res.text()}`);
    const out = await res.json();
    const b64 = out.data?.[0]?.b64_json;
    if (!b64) throw new Error('The image service returned no image');
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

    // Service role is used only after the caller has been verified as staff above.
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const path_ = `covers/${courseId}-${Date.now()}.png`;
    const up = await admin.storage.from('course-assets').upload(path_, bytes, { contentType: 'image/png', upsert: true });
    if (up.error) throw up.error;
    const { data: asset, error: e1 } = await admin.from('content_assets')
      .insert({ name: `${title} — cover.png`, kind: 'image', storage_path: path_, mime: 'image/png', size: bytes.length, created_by: me.id })
      .select().single();
    if (e1) throw e1;
    const { data: course, error: e2 } = await admin.from('courses')
      .update({ cover_asset_id: asset.id, cover_source: 'ai', updated_at: new Date().toISOString(), updated_by: me.id })
      .eq('id', courseId).select().single();
    if (e2) throw e2;
    return json({ asset, course });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
