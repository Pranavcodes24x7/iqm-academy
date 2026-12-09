/* IQM Academy — Google-Forms–style assessment builder + AI question generation (review before save). */
(function (global) {
  'use strict';
  const IQM = global.IQM;
  const { esc, uuid } = IQM.util;
  const { icon, bind, toast, modal, confirm, empty } = IQM.ui;
  const { validateQuestion } = IQM.scoring;
  const repo = IQM.repo;
  const V = (IQM.views = IQM.views || {});

  const blankQuestion = (type = 'single') => ({ id: uuid(), type, prompt: '', points: 1, explanation: '', options: [{ id: uuid().slice(0, 8), text: '', correct: false }, { id: uuid().slice(0, 8), text: '', correct: false }], _new: true });

  V.quizBuilder = ({ root, setCrumbs, params }) => {
    const a = repo.get('assessments', params.id);
    if (!a) { root.innerHTML = `<div class="page">${empty('alert', 'Assessment not found', '')}</div>`; return; }
    const course = repo.get('courses', a.course_id); const mod = a.module_id && repo.get('modules', a.module_id);
    setCrumbs([['Studio', '#/studio'], [course.title, `#/studio/course/${course.id}`], [a.kind === 'final' ? 'Final assessment' : 'Knowledge check']]);

    // Local working copy; saved in one go.
    let settings = { title: a.title, description: a.description || '', passing_score: a.passing_score, max_attempts: a.max_attempts || 0, shuffle: !!a.shuffle };
    let qs = repo.questionsFor(a.id).map((q) => ({ ...q, options: q.options.map((o) => ({ ...o })) }));
    let active = qs.length ? -1 : 0;
    if (!qs.length) qs.push(blankQuestion());
    let dirty = false; let errors = {};
    const markDirty = () => { dirty = true; const s = root.querySelector('#savebar-state'); if (s) s.innerHTML = `<span class="dot"></span>Unsaved changes`; };

    const qCard = (q, i) => {
      if (i !== active) {
        const opts = q.options.filter((o) => o.text);
        return `<div class="card bq bq-collapsed ${errors[q.id] ? 'err active' : ''} ${q._ai ? 'ai-q' : ''}" data-act="focus" data-i="${i}">
          <div class="row-between"><div class="qnum">Question ${i + 1} · ${q.type === 'multi' ? 'Checkboxes' : 'Multiple choice'}${q._ai ? ' · AI draft' : ''}</div><span class="muted xs">${q.points || 1} pt</span></div>
          <div class="qprompt" style="margin:6px 0 0">${esc(q.prompt) || '<span class="faint">Untitled question</span>'}</div>
          <div class="opts-preview">${opts.map((o) => `<div class="row" style="margin-top:4px">${icon(o.correct ? 'check' : q.type === 'multi' ? 'grid' : 'target', 14, o.correct ? '' : 'faint')}<span style="${o.correct ? 'color:var(--ok);font-weight:560' : ''}">${esc(o.text)}</span></div>`).join('')}</div>
          ${errors[q.id] ? `<div class="err-text mt-8">${esc(errors[q.id])}</div>` : ''}</div>`;
      }
      const mark = q.type === 'multi' ? 'box' : 'radio';
      return `<div class="card bq active ${errors[q.id] ? 'err' : ''} ${q._ai ? 'ai-q' : ''}" data-i="${i}">
        <div class="bq-top"><textarea class="bq-prompt" data-f="prompt" rows="1" placeholder="Question">${esc(q.prompt)}</textarea>
          <select class="select" data-f="type"><option value="single" ${q.type === 'single' ? 'selected' : ''}>◉  Multiple choice</option><option value="multi" ${q.type === 'multi' ? 'selected' : ''}>☑  Checkboxes (multi-select)</option></select></div>
        <div class="mt-16">${q.options.map((o, oi) => `<div class="bq-opt ${o.correct ? 'correct' : ''}">
            <span class="mark ${mark} ${o.correct ? 'on' : ''}" data-act="toggleCorrect" data-o="${oi}" title="${o.correct ? 'Correct answer' : 'Mark as correct'}" role="checkbox" aria-checked="${o.correct}" tabindex="0">${icon('check', 11)}</span>
            <input data-o="${oi}" value="${esc(o.text)}" placeholder="Option ${oi + 1}" aria-label="Option ${oi + 1}">
            ${o.correct ? `<span class="pill pill-green xs">Correct</span>` : ''}
            <button class="icon-btn" data-act="delOpt" data-o="${oi}" title="Remove option" ${q.options.length <= 2 ? 'disabled' : ''}>${icon('x', 15)}</button></div>`).join('')}
          <div class="bq-add"><span class="mark"></span><button class="link" data-act="addOpt" style="color:var(--muted);font-weight:500">Add option</button></div>
          <p class="muted xs mt-8">Click the ${mark === 'radio' ? 'circle' : 'box'} next to an option to mark it correct.${q.type === 'multi' ? ' Learners must select every correct option (all-or-nothing).' : ''}</p>
        </div>
        <div class="field mt-16"><label class="label">${icon('sparkles', 13)} Answer feedback <span class="muted" style="font-weight:400">— shown after submission</span></label><input class="input" data-f="explanation" value="${esc(q.explanation || '')}" placeholder="Explain why the correct answer is right"></div>
        ${errors[q.id] ? `<div class="err-text mt-8">${esc(errors[q.id])}</div>` : ''}
        <div class="bq-foot"><span class="muted xs" style="margin-right:auto">${q.source ? 'Drafted from “' + esc(q.source) + '”' : ''}</span>
          <label class="row sm muted">Points <input class="input" data-f="points" type="number" min="1" max="10" value="${q.points || 1}" style="width:64px;height:32px"></label><span class="sep"></span>
          <button class="icon-btn" data-act="move" data-d="-1" title="Move up" ${i === 0 ? 'disabled' : ''}>${icon('arrowUp', 17)}</button>
          <button class="icon-btn" data-act="move" data-d="1" title="Move down" ${i === qs.length - 1 ? 'disabled' : ''}>${icon('arrowDown', 17)}</button>
          <button class="icon-btn" data-act="dup" title="Duplicate">${icon('copy', 17)}</button>
          <button class="icon-btn danger" data-act="del" title="Delete">${icon('trash', 17)}</button></div>
      </div>`;
    };

    const draw = (focusSel) => {
      const used = repo.t('attempts').filter((x) => x.assessment_id === a.id).length;
      root.innerHTML = `<div class="page wide">
        <div class="builder-layout"><div>
          <div class="card builder-head">
            <div class="eyebrow">${a.kind === 'final' ? 'Final assessment' : 'Knowledge check'} · ${esc(course.title)}${mod ? ' · ' + esc(mod.title) : ''}</div>
            <input class="title-in mt-8" data-s="title" value="${esc(settings.title)}" aria-label="Assessment title">
            <input class="input mt-8" data-s="description" value="${esc(settings.description)}" placeholder="Description (optional)" style="border:0;padding:0;height:28px;background:none;color:var(--muted)">
            <div class="grid-3 mt-16">
              <div class="field"><label>Passing score</label><div class="row"><input class="input" type="number" min="0" max="100" data-s="passing_score" value="${settings.passing_score}"><span class="muted">%</span></div></div>
              <div class="field"><label>Max attempts</label><input class="input" type="number" min="0" data-s="max_attempts" value="${settings.max_attempts}"><span class="hint">0 = unlimited</span></div>
              <div class="field"><label>Options</label><label class="check" style="height:38px"><input type="checkbox" data-s="shuffle" ${settings.shuffle ? 'checked' : ''}> Shuffle question order</label></div>
            </div>
            ${used ? `<div class="banner warn mt-16">${icon('alert', 16)}<div>${used} learner attempt${used === 1 ? ' has' : 's have'} been recorded. Editing questions changes analytics for future attempts only.</div></div>` : ''}
          </div>
          <div id="qs">${qs.map(qCard).join('')}</div>
          <div class="row mt-16"><button class="btn btn-secondary" data-act="add">${icon('plus', 16)}Add question</button><button class="btn btn-ai" data-act="ai">${icon('sparkles', 16)}Generate with AI</button></div>
          <div class="card row-between mt-24" style="padding:12px 16px;position:sticky;bottom:16px;box-shadow:var(--shadow)">
            <span class="row sm muted" id="savebar-state">${dirty ? '<span class="dot"></span>Unsaved changes' : `${icon('check', 14)}All changes saved`}</span>
            <div class="row"><span class="muted sm">${qs.length} question${qs.length === 1 ? '' : 's'} · ${qs.reduce((s, q) => s + (Number(q.points) || 1), 0)} pts</span>
            <a class="btn btn-ghost" href="#/studio/course/${course.id}">Back to course</a><button class="btn btn-primary" data-act="save">Save assessment</button></div>
          </div>
        </div>
        <div><div class="card float-tools"><button class="icon-btn" data-act="add" title="Add question">${icon('plus', 18)}</button><button class="icon-btn" data-act="ai" title="Generate with AI">${icon('sparkles', 18)}</button><a class="icon-btn" href="#/quiz/${a.id}" title="Preview as learner">${icon('eye', 18)}</a></div></div>
        </div></div>`;
      const ta = root.querySelector('.bq.active .bq-prompt');
      if (ta) { const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }; fit(); ta.addEventListener('input', fit); }
      if (focusSel) { const el = root.querySelector(focusSel); if (el) { el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length); } }
    };

    // ----- input handling (no re-render while typing) -----
    root.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.s) { settings[t.dataset.s] = t.type === 'checkbox' ? t.checked : t.type === 'number' ? Number(t.value) : t.value; markDirty(); return; }
      const card = t.closest('.bq.active'); if (!card) return;
      const q = qs[Number(card.dataset.i)];
      if (t.dataset.f) { q[t.dataset.f] = t.dataset.f === 'points' ? Math.max(1, Number(t.value) || 1) : t.value; }
      else if (t.dataset.o !== undefined && t.tagName === 'INPUT') q.options[Number(t.dataset.o)].text = t.value;
      markDirty();
    });
    root.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.s === 'shuffle') { settings.shuffle = t.checked; markDirty(); }
      if (t.dataset.f === 'type') {
        const q = qs[active]; q.type = t.value;
        if (q.type === 'single') { let seen = false; q.options.forEach((o) => { if (o.correct && seen) o.correct = false; if (o.correct) seen = true; }); }
        markDirty(); draw();
      }
    });
    root.addEventListener('keydown', (e) => {
      const t = e.target;
      if (e.key === 'Enter' && t.dataset.o !== undefined && t.tagName === 'INPUT') { // Enter adds a new option, like Google Forms
        e.preventDefault(); const q = qs[active]; const oi = Number(t.dataset.o);
        q.options.splice(oi + 1, 0, { id: uuid().slice(0, 8), text: '', correct: false }); markDirty(); draw(`.bq.active input[data-o="${oi + 1}"]`);
      }
      if ((e.key === ' ' || e.key === 'Enter') && t.classList.contains('mark')) { e.preventDefault(); t.click(); }
    });
    // Unsaved-changes guard for tab close and in-app navigation.
    window.onbeforeunload = () => (dirty ? true : undefined);
    const clickGuard = async (e) => {
      const link = e.target.closest('a[href^="#"]');
      if (!link || !dirty || link.getAttribute('href') === '#/studio/assessment/' + a.id) return;
      e.preventDefault(); e.stopPropagation();
      if (await confirm({ title: 'Leave without saving?', message: 'Your changes to this assessment will be lost.', confirmLabel: 'Discard changes', danger: true })) { dirty = false; location.hash = link.getAttribute('href'); }
    };
    document.addEventListener('click', clickGuard, true);
    const cleanup = () => { document.removeEventListener('click', clickGuard, true); window.onbeforeunload = null; window.removeEventListener('hashchange', cleanup); };
    window.addEventListener('hashchange', cleanup);

    bind(root, {
      focus: (el) => { active = Number(el.dataset.i); draw('.bq.active .bq-prompt'); },
      toggleCorrect: (el) => {
        const q = qs[active]; const oi = Number(el.dataset.o);
        if (q.type === 'single') q.options.forEach((o, i) => { o.correct = i === oi; }); else q.options[oi].correct = !q.options[oi].correct;
        delete errors[q.id]; markDirty(); draw();
      },
      addOpt: () => { const q = qs[active]; q.options.push({ id: uuid().slice(0, 8), text: '', correct: false }); markDirty(); draw(`.bq.active input[data-o="${q.options.length - 1}"]`); },
      delOpt: (el) => { const q = qs[active]; if (q.options.length <= 2) return; q.options.splice(Number(el.dataset.o), 1); markDirty(); draw(); },
      add: () => { const t = active >= 0 && qs[active] ? qs[active].type : 'single'; qs.splice(active + 1, 0, blankQuestion(t)); active = active + 1; markDirty(); draw('.bq.active .bq-prompt'); setTimeout(() => root.querySelector('.bq.active')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 30); },
      dup: () => { const q = qs[active]; const c = { ...JSON.parse(JSON.stringify(q)), id: uuid(), _new: true }; c.options.forEach((o) => { o.id = uuid().slice(0, 8); }); qs.splice(active + 1, 0, c); active++; markDirty(); draw(); },
      del: async () => { if (qs[active].prompt && !(await confirm({ title: 'Delete question?', message: 'It will be removed when you save.', confirmLabel: 'Delete', danger: true }))) return; qs.splice(active, 1); active = Math.min(active, qs.length - 1); markDirty(); draw(); },
      move: (el) => { const j = active + Number(el.dataset.d); if (j < 0 || j >= qs.length) return; [qs[active], qs[j]] = [qs[j], qs[active]]; active = j; markDirty(); draw(); },
      ai: () => V.aiGenerateModal(a, null, (drafts) => { qs = qs.filter((q) => q.prompt.trim() || q.options.some((o) => o.text.trim())); drafts.forEach((d) => qs.push({ ...d, _new: true, _ai: true })); active = qs.length - drafts.length; markDirty(); draw(); toast(`${drafts.length} draft question${drafts.length === 1 ? '' : 's'} added — review, then save`); }),
      save: async (el) => {
        if (!settings.title.trim()) return toast('Assessment title is required', 'error');
        if (settings.passing_score < 0 || settings.passing_score > 100) return toast('Passing score must be between 0 and 100', 'error');
        const keep = qs.filter((q) => q.prompt.trim() || q.options.some((o) => o.text.trim()));
        errors = {};
        keep.forEach((q) => { const err = validateQuestion(q); if (err) errors[q.id] = err; });
        if (Object.keys(errors).length) { qs = keep; active = qs.findIndex((q) => errors[q.id]); draw(); toast(`${Object.keys(errors).length} question(s) need attention`, 'error'); return; }
        el.disabled = true; el.textContent = 'Saving…';
        try {
          await repo.patch('assessments', a.id, { title: settings.title.trim(), description: settings.description.trim(), passing_score: Number(settings.passing_score), max_attempts: Number(settings.max_attempts) || 0, shuffle: !!settings.shuffle });
          const existing = repo.questionsFor(a.id); const keepIds = new Set(keep.map((q) => q.id));
          for (const old of existing) if (!keepIds.has(old.id)) await repo.destroy('questions', old.id);
          for (let i = 0; i < keep.length; i++) {
            const q = keep[i];
            const row = { assessment_id: a.id, position: i, type: q.type, prompt: q.prompt.trim(), points: Number(q.points) || 1, explanation: (q.explanation || '').trim(), options: q.options.filter((o) => o.text.trim()).map((o) => ({ id: o.id, text: o.text.trim(), correct: !!o.correct })) };
            if (existing.some((x) => x.id === q.id)) await repo.patch('questions', q.id, row); else await repo.create('questions', { id: q.id, ...row });
            delete q._new; delete q._ai;
          }
          await repo.touchCourse(course.id);
          qs = repo.questionsFor(a.id).map((q) => ({ ...q, options: q.options.map((o) => ({ ...o })) }));
          dirty = false; active = -1; draw(); toast('Assessment saved');
        } catch (e) { toast(e.message, 'error'); el.disabled = false; el.textContent = 'Save assessment'; }
      },
    });
    draw(active === 0 ? '.bq.active .bq-prompt' : null);
  };

  /**
   * AI generation modal. Scans the module's (or the whole course's) lessons and PDFs, drafts questions,
   * and lets the author pick which to keep. Nothing is saved without review.
   * @param onSaved  called after drafts are saved directly (from the course builder)
   * @param onPick   if provided, drafts are handed back to the builder instead of saved
   */
  V.aiGenerateModal = (a, onSaved, onPick) => {
    const course = repo.get('courses', a.course_id); const mod = a.module_id && repo.get('modules', a.module_id);
    const docs = IQM.ai.materials(course.id, a.module_id);
    let drafts = [];
    const m = modal({
      title: 'Generate questions with AI', size: 'lg', subtitle: `Source: ${mod ? `module “${mod.title}”` : `all ${repo.tree(course.id).modules.length} modules of “${course.title}”`}`,
      body: `<div class="banner info">${icon('sparkles', 16)}<div>The generator reads <strong>${docs.length} lesson${docs.length === 1 ? '' : 's'}</strong>${docs.some((d) => /PDF|pdf/.test(d.text)) ? ' and attached PDFs' : ''} and drafts questions. You review every question before it's added. </div></div>
        <div class="grid-3"><div class="field"><label>Number of questions</label><input class="input" type="number" name="count" min="1" max="20" value="${mod ? 3 : 5}"></div>
          <div class="field"><label>Question types</label><select class="select" name="types"><option value="mix">Mixed</option><option value="single">Multiple choice only</option><option value="multi">Checkboxes only</option></select></div>
          <div class="field"><label>&nbsp;</label><button class="btn btn-ai" type="button" data-g>${icon('sparkles', 16)}Generate drafts</button></div></div>
        <div id="drafts"></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Add selected questions', kind: 'primary', onClick: async (el) => {
        const chosen = drafts.filter((_, i) => el.querySelector(`[data-pick="${i}"]`)?.checked);
        if (!chosen.length) throw new Error('Generate drafts and select at least one question.');
        if (onPick) { onPick(chosen); return; }
        let pos = repo.questionsFor(a.id).length;
        for (const q of chosen) await repo.create('questions', { id: q.id, assessment_id: a.id, position: pos++, type: q.type, prompt: q.prompt, points: 1, explanation: q.explanation, options: q.options });
        await repo.touchCourse(course.id);
        toast(`${chosen.length} question${chosen.length === 1 ? '' : 's'} added`); onSaved && onSaved();
      } }],
    }).el;
    const box = m.querySelector('#drafts');
    m.querySelector('[data-g]').addEventListener('click', async (e) => {
      const btn = e.currentTarget; const count = Math.max(1, Math.min(20, Number(m.querySelector('[name=count]').value) || 5)); const t = m.querySelector('[name=types]').value;
      btn.disabled = true; box.innerHTML = `<div class="empty" style="padding:24px">${icon('sparkles', 22)}<p>Reading course material and drafting questions…</p></div>`;
      try {
        const res = await IQM.ai.generateQuestions({ courseId: course.id, moduleId: a.module_id, count: t === 'mix' ? count : count * 2, title: mod ? mod.title : course.title, types: t === 'mix' ? ['single', 'multi'] : [t] });
        drafts = res.questions.filter((q) => t === 'mix' || q.type === t).slice(0, count);
        if (!drafts.length) throw new Error('No questions of that type could be drafted from this content. Try “Mixed”.');
        box.innerHTML = `<div class="row-between"><strong>${drafts.length} draft${drafts.length === 1 ? '' : 's'}</strong><span class="muted xs">Engine: ${esc(res.engine)}</span></div>
          ${drafts.map((q, i) => `<label class="card card-pad ai-q" style="display:flex;gap:12px;cursor:pointer"><input type="checkbox" data-pick="${i}" checked style="margin-top:3px;accent-color:var(--text)">
            <div class="grow"><div class="qnum">${q.type === 'multi' ? 'Checkboxes' : 'Multiple choice'}${q.source ? ' · from “' + esc(q.source) + '”' : ''}</div><div style="font-weight:580;margin:4px 0 8px">${esc(q.prompt)}</div>
            ${q.options.map((o) => `<div class="row sm" style="margin-top:3px">${icon(o.correct ? 'check' : 'x', 13, o.correct ? '' : 'faint')}<span style="${o.correct ? 'color:var(--ok);font-weight:560' : 'color:var(--muted)'}">${esc(o.text)}</span></div>`).join('')}
            ${q.explanation ? `<div class="explain">${esc(IQM.util.stripMd(q.explanation))}</div>` : ''}</div></label>`).join('')}`;
      } catch (err) { box.innerHTML = `<div class="banner warn">${icon('alert', 16)}<div>${esc(err.message)}</div></div>`; }
      btn.disabled = false;
    });
  };
})(window);
