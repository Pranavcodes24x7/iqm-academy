// POST { question, passages: [{title, text}] } → { answer, model }
// Any signed-in user. Answers strictly from the approved passages retrieved by the client.
import { cors, json, callerProfile, llm } from '../_shared/common.ts';

const SYSTEM = `You are the IQM Academy course assistant. Answer the learner's question using ONLY the provided course passages.
- If the passages do not contain the answer, say you couldn't find it in the course material and suggest asking their enablement lead.
- Be concise (2–5 sentences), practical and accurate. Do not invent facts, numbers or product claims.
- Mention which lesson the answer comes from.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const me = await callerProfile(req);
    if (!me) return json({ error: 'Sign in required' }, 401);
    const { question, passages = [] } = await req.json();
    if (!question || !passages.length) return json({ error: 'Question and passages are required' }, 400);
    const ctx = passages.slice(0, 6).map((p: { title: string; text: string }, i: number) => `[${i + 1}] ${p.title}\n${String(p.text).slice(0, 3000)}`).join('\n\n');
    const { text, model } = await llm(SYSTEM, `COURSE PASSAGES:\n${ctx}\n\nQUESTION: ${String(question).slice(0, 1000)}`, 600);
    return json({ answer: text.trim(), model });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});
