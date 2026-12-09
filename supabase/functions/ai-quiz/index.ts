// POST { title, count, types: ['single'|'multi'], materials: [{title, module, text}] }
// → { questions: [{type, prompt, options:[{text, correct}], explanation, source}], model }
// Staff only. Output is a DRAFT: the Studio shows it for review before anything is saved.
import { cors, json, callerProfile, llm } from '../_shared/common.ts';

const SYSTEM = `You write assessment questions for IQM Academy, IQM's internal sales training platform.
Rules:
- Use ONLY facts stated in the provided course material. Never invent product claims, numbers or policies.
- Each question tests one idea that matters for a seller. Avoid trivia and "all of the above".
- "single" questions have exactly one correct option; "multi" questions have 2+ correct options and the prompt ends with "Select all that apply."
- 4 options per question, plausible distractors, similar length.
- explanation: one sentence citing why the answer is right, referencing the lesson.
Respond with JSON only: {"questions":[{"type":"single|multi","prompt":"...","options":[{"text":"...","correct":true}],"explanation":"...","source":"<lesson title>"}]}`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const me = await callerProfile(req);
    if (!me || !['admin', 'editor'].includes(me.role)) return json({ error: 'Only administrators and content editors can generate questions' }, 403);
    const { title = 'Course', count = 5, types = ['single', 'multi'], materials = [] } = await req.json();
    if (!Array.isArray(materials) || !materials.length) return json({ error: 'No course material provided' }, 400);
    const n = Math.max(1, Math.min(20, Number(count) || 5));
    const corpus = materials.slice(0, 40).map((m: { title: string; module?: string; text: string }) =>
      `### ${m.title}${m.module ? ` (module: ${m.module})` : ''}\n${String(m.text).slice(0, 6000)}`).join('\n\n').slice(0, 60000);
    const { text, model } = await llm(SYSTEM, `Assessment: ${title}\nWrite ${n} questions. Allowed types: ${types.join(', ')}.\n\nCOURSE MATERIAL:\n${corpus}`, 4000);
    const match = text.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : text);
    const questions = (parsed.questions ?? []).filter((q: any) =>
      q.prompt && Array.isArray(q.options) && q.options.length >= 2 && q.options.some((o: any) => o.correct) &&
      (q.type !== 'single' || q.options.filter((o: any) => o.correct).length === 1)).slice(0, n);
    return json({ questions, model });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
