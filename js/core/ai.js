/*
 * AI features (P1): quiz drafting and the course assistant.
 * - With Supabase connected, requests go to Edge Functions that call the approved LLM (API key stays server-side).
 * - Offline/demo, a deterministic local drafter builds questions directly from the lesson text, so the
 *   workflow (generate → review → edit → save) can be demonstrated without any API key.
 * Generated questions are ALWAYS drafts: an editor reviews them before they are saved.
 */
(function (global) {
  'use strict';
  const IQM = (global.IQM = global.IQM || {});
  const { stripMd, uuid, rng } = IQM.util;

  const STOP = new Set('a an the and or of to in on for with by is are be as at it this that from your you their they which what when how who why do does can should into than then also not more most less only over under each every about after before our we'.split(' '));
  const tokens = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));

  /** Gather the learning material for a course or a single module. */
  function materials(courseId, moduleId) {
    const repo = IQM.repo; const tree = repo.tree(courseId);
    const mods = moduleId ? tree.modules.filter((m) => m.id === moduleId) : tree.modules;
    const docs = [];
    mods.forEach((m) => m.lessons.forEach((l) => {
      const asset = l.asset_id ? repo.get('content_assets', l.asset_id) : null;
      const text = [l.body, asset && asset.extracted_text].filter(Boolean).join('\n\n');
      if (text.trim()) docs.push({ lessonId: l.id, courseId, title: l.title, module: m.title, text });
    }));
    return docs;
  }

  /** Pull "**Term** — definition" style facts and bolded terms out of markdown. */
  function extractFacts(docs) {
    const facts = [], terms = [];
    docs.forEach((d) => d.text.split('\n').forEach((line) => {
      const m = line.match(/\*\*(.+?)\*\*\s*(?:[—:-]|\s)\s*(.{12,})$/);
      if (m) {
        const term = m[1].replace(/[:]$/, '').trim(); const def = stripMd(m[2]).replace(/^[—:\-\s]+/, '').trim();
        if (term.length < 40 && def.length > 10) facts.push({ term, def, doc: d });
      }
      (line.match(/\*\*(.+?)\*\*/g) || []).forEach((b) => { const t = b.replace(/\*\*/g, '').replace(/:$/, '').trim(); if (t.length < 40) terms.push({ term: t, doc: d }); });
    }));
    return { facts, terms };
  }

  function localDraft({ courseId, moduleId, count = 5 }) {
    const docs = materials(courseId, moduleId);
    if (!docs.length) throw new Error('Add lesson content first — the generator reads your lessons and PDFs.');
    const outside = IQM.repo.t('courses').filter((c) => c.id !== courseId).flatMap((c) => materials(c.id));
    const { facts, terms } = extractFacts(docs);
    const outsideTerms = extractFacts(outside).terms.map((t) => t.term);
    const scopeTerms = [...new Set(terms.map((t) => t.term))];
    const r = rng(docs.length * 31 + count);
    const shuffle = (xs) => xs.map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const pick = (pool, n, exclude) => shuffle([...new Set(pool)].filter((x) => !exclude.includes(x))).slice(0, n);
    const out = [];

    shuffle(facts).forEach((f) => {
      if (out.length >= count) return;
      const distract = pick(scopeTerms.concat(outsideTerms), 3, [f.term]);
      if (distract.length < 3) return;
      const opts = shuffle([{ text: f.term, correct: true }, ...distract.map((t) => ({ text: t, correct: false }))]);
      out.push({ type: 'single', prompt: `Which term best matches this description: “${f.def.replace(/\.$/, '')}”?`, options: opts, explanation: `From “${f.doc.title}”: **${f.term}** — ${f.def}`, source: f.doc.title });
    });
    // Multi-select: which of these are covered in a lesson (distractors from other courses so the key stays correct)
    shuffle(docs).forEach((d) => {
      if (out.length >= count) return;
      const own = [...new Set(terms.filter((t) => t.doc === d).map((t) => t.term))];
      if (own.length < 2) return;
      const right = pick(own, Math.min(3, own.length), []);
      const wrong = pick(outsideTerms, 4 - right.length < 1 ? 1 : 4 - right.length, own);
      if (!wrong.length) return;
      out.push({ type: 'multi', prompt: `Which of the following are covered in the lesson “${d.title}”? Select all that apply.`, options: shuffle([...right.map((t) => ({ text: t, correct: true })), ...wrong.map((t) => ({ text: t, correct: false }))]), explanation: `“${d.title}” covers ${right.join(', ')}.`, source: d.title });
    });
    if (!out.length) throw new Error('Not enough structured content to draft questions. Use **bold terms** and bullet points in lessons, or connect the AI function.');
    return out.slice(0, count).map(normalize);
  }

  function normalize(q) {
    return { id: uuid(), type: q.type === 'multi' ? 'multi' : 'single', prompt: q.prompt, points: 1, explanation: q.explanation || '', source: q.source || '',
      options: (q.options || []).map((o) => ({ id: uuid().slice(0, 8), text: o.text, correct: !!o.correct })) };
  }

  /** Generate draft questions. Returns { questions, engine }. */
  async function generateQuestions(opts) {
    const repo = IQM.repo;
    if (repo.mode === 'supabase') {
      try {
        const docs = materials(opts.courseId, opts.moduleId);
        const data = await repo.backend.aiGenerate({ title: opts.title, count: opts.count, types: opts.types || ['single', 'multi'], materials: docs.map((d) => ({ title: d.title, module: d.module, text: d.text.slice(0, 6000) })) });
        if (data && Array.isArray(data.questions) && data.questions.length) return { questions: data.questions.map(normalize), engine: data.model || 'LLM' };
      } catch (e) { IQM.ui.toast('The AI service is busy — drafted questions from your lesson content instead.', 'warn'); }
    }
    return { questions: localDraft(opts), engine: 'IQM Academy drafter' };
  }

  /** Retrieve the most relevant passages from approved course material. */
  function retrieve(question, courseIds, k = 3) {
    const qt = new Set(tokens(question));
    const passages = [];
    const chunksOf = (text) => text.split(/\n\s*\n|(?=^## )/m).flatMap((c) => {
      const lines = c.split('\n').filter((l) => l.trim());
      const items = lines.filter((l) => /^\s*([-*]|\d+\.)\s|^\*\*/.test(l));
      // Definition-style lists are split so the assistant can quote the single relevant line.
      return items.length >= 3 && items.some((l) => /\*\*.+\*\*\s*[—:-]/.test(l)) ? lines : [c];
    });
    courseIds.forEach((cid) => materials(cid).forEach((d) => chunksOf(d.text).forEach((chunk) => {
      const clean = stripMd(chunk).trim(); if (clean.length < 20 || /^Sample content/i.test(clean) || /^\s*(Key terms|Hygiene rules|Habits)\s*$/i.test(clean)) return;
      const ct = tokens(clean + ' ' + d.title);
      const score = ct.reduce((s, w) => s + (qt.has(w) ? 1 : 0), 0) / Math.sqrt(ct.length + 4);
      if (score > 0) passages.push({ score, text: clean, lessonId: d.lessonId, courseId: d.courseId, title: d.title });
    })));
    return passages.sort((a, b) => b.score - a.score).slice(0, k);
  }

  async function answer(question, courseIds) {
    const hits = retrieve(question, courseIds, 4);
    if (!hits.length) return { text: "I couldn't find this in the approved course material. Try rephrasing, or ask your enablement lead.", sources: [] };
    if (IQM.repo.mode === 'supabase') {
      try {
        const data = await IQM.repo.backend.aiAnswer({ question, passages: hits.map((h) => ({ title: h.title, text: h.text })) });
        if (data && data.answer) return { text: data.answer, sources: hits, engine: data.model };
      } catch (e) { /* fall back to extractive answer */ }
    }
    return { text: hits[0].text, sources: hits, extractive: true };
  }

  IQM.ai = { generateQuestions, localDraft, retrieve, answer, materials };
})(window);
