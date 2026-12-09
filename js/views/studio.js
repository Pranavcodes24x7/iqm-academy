/* IQM Academy — Studio: learning paths, courses, course builder, lesson editor, content library. */
(function (global) {
  'use strict';
  const IQM = global.IQM;
  const { esc, fmtDate, fmtBytes, fmtMinutes, relTime, md, nowIso } = IQM.util;
  const { icon, bind, empty, toast, modal, confirm, formData, statusPill, lessonIcon } = IQM.ui;
  const repo = IQM.repo;
  const V = (IQM.views = IQM.views || {});
  const COLORS = ['#FF5959', '#FFA400', '#3FD5AE', '#7C8CFF', '#E879F9', '#A3A3AD'];

  // ======================= Studio home =======================
  V.studio = ({ root, setCrumbs }) => {
    setCrumbs([['Studio', '#/studio'], ['Courses']]);
    const draw = () => {
      const paths = repo.paths();
      const unassigned = repo.t('courses').filter((c) => !repo.get('learning_paths', c.path_id));
      const nQ = repo.t('questions').length;
      root.innerHTML = `<div class="page">
        <div class="page-head"><div><h1>Courses</h1><p class="muted">Build learning paths, courses, modules, lessons and assessments — no code required.</p></div>
          <div class="row"><button class="btn btn-secondary" data-act="newPath">${icon('route', 16)}New learning path</button><button class="btn btn-primary" data-act="newCourse">${icon('plus', 16)}New course</button></div></div>
        <div class="stats mb-16">
          <div class="stat"><div class="k">${icon('route', 14)}Learning paths</div><div class="v">${paths.length}</div></div>
          <div class="stat"><div class="k">${icon('book', 14)}Courses</div><div class="v">${repo.t('courses').length}</div><div class="d">${repo.t('courses').filter((c) => c.status === 'published').length} published</div></div>
          <div class="stat"><div class="k">${icon('text', 14)}Lessons</div><div class="v">${repo.t('lessons').length}</div></div>
          <div class="stat"><div class="k">${icon('quiz', 14)}Assessment questions</div><div class="v">${nQ}</div></div>
        </div>
        ${paths.map((p) => pathSection(p, repo.where('courses', 'path_id', p.id).sort(IQM.util.byPos))).join('')}
        ${unassigned.length ? pathSection(null, unassigned) : ''}
        ${!paths.length && !unassigned.length ? `<div class="card">${empty('layers', 'No content yet', 'Create a learning path, then add your first course.')}</div>` : ''}
      </div>`;
      IQM.covers.hydrate(root);
    };
    const pathSection = (p, courses) => `<div class="card mb-16">
      <div class="card-head"><div class="row grow">${p ? `<span style="width:10px;height:22px;background:${p.color};transform:skewX(-20deg);border-radius:2px"></span>` : ''}
        <div class="grow"><h3>${esc(p ? p.title : 'Not in a learning path')}</h3>${p ? `<div class="muted sm truncate">${esc(p.description || '')}</div>` : ''}</div></div>
        ${p ? `<div class="row gap-4"><button class="btn btn-sm btn-ghost" data-act="newCourse" data-path="${p.id}">${icon('plus', 14)}Course</button><button class="icon-btn" data-act="editPath" data-id="${p.id}" title="Edit path">${icon('edit', 16)}</button>${repo.isAdmin() ? `<button class="icon-btn danger" data-act="delPath" data-id="${p.id}" title="Delete path">${icon('trash', 16)}</button>` : ''}</div>` : ''}</div>
      ${courses.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Course</th><th>Status</th><th class="num">Modules</th><th class="num">Lessons</th><th class="num">Questions</th><th>Visibility</th><th>Updated</th><th></th></tr></thead><tbody>
        ${courses.map((c) => { const t = repo.tree(c.id); const nq = repo.t('assessments').filter((a) => a.course_id === c.id).reduce((s, a) => s + repo.questionsFor(a.id).length, 0);
          return `<tr style="cursor:pointer" onclick="location.hash='#/studio/course/${c.id}'"><td><div class="row" style="gap:12px">${IQM.covers.html(c, 'thumb-cover')}<div><strong>${esc(c.title)}</strong><div class="muted xs">v${c.version || 1}</div></div></div></td><td>${statusPill(c.status)}</td><td class="num">${t.modules.length}</td><td class="num">${t.lessonsFlat.length}</td><td class="num">${nq}</td>
          <td><span class="pill pill-outline">${c.visibility === 'external' ? 'External' : 'Internal'}</span></td><td class="muted">${relTime(c.updated_at)}</td>
          <td class="num"><a class="btn btn-sm btn-ghost" href="#/course/${c.id}" onclick="event.stopPropagation()">${icon('eye', 14)}Preview</a></td></tr>`; }).join('')}
      </tbody></table></div>` : `<div class="muted sm" style="padding:16px 20px">No courses in this path yet.</div>`}
    </div>`;

    bind(root, {
      newPath: () => pathModal(null, draw),
      editPath: (el) => pathModal(repo.get('learning_paths', el.dataset.id), draw),
      delPath: async (el) => {
        const p = repo.get('learning_paths', el.dataset.id);
        const n = repo.where('courses', 'path_id', p.id).length;
        if (!(await confirm({ title: `Delete “${p.title}”?`, message: n ? `This also deletes its ${n} course(s), their modules, lessons, assessments and learner progress. This cannot be undone.` : 'This cannot be undone.', confirmLabel: 'Delete path', danger: true }))) return;
        await repo.destroy('learning_paths', p.id); toast('Learning path deleted'); draw();
      },
      newCourse: (el) => courseModal(el.dataset.path),
    });
    draw();
  };

  function pathModal(p, done) {
    modal({
      title: p ? 'Edit learning path' : 'New learning path',
      body: `<div class="field"><label>Title</label><input class="input" name="title" value="${esc(p ? p.title : '')}" placeholder="e.g. Healthcare Sales Enablement"></div>
        <div class="field"><label>Description</label><textarea class="textarea" name="description" rows="3">${esc(p ? p.description : '')}</textarea></div>
        <div class="grid-2"><div class="field"><label>Business unit / team</label><select class="select" name="team_id"><option value="">All teams</option>${repo.t('teams').map((t) => `<option value="${t.id}" ${p && p.team_id === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Colour</label><div class="row" id="colors">${COLORS.map((c) => `<button type="button" class="icon-btn" data-c="${c}" style="background:${c};width:28px;height:28px;border-radius:6px;outline:${(p ? p.color : COLORS[0]) === c ? '2px solid var(--text)' : 'none'};outline-offset:2px"></button>`).join('')}</div><input type="hidden" name="color" value="${p ? p.color : COLORS[0]}"></div></div>`,
      onMount: (m) => m.querySelector('#colors').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; m.querySelector('[name=color]').value = b.dataset.c; m.querySelectorAll('[data-c]').forEach((x) => { x.style.outline = x === b ? '2px solid var(--text)' : 'none'; }); }),
      actions: [{ label: 'Cancel' }, { label: p ? 'Save' : 'Create path', kind: 'primary', onClick: async (m) => {
        const d = formData(m); if (!d.title.trim()) throw new Error('Title is required.');
        const row = { title: d.title.trim(), description: d.description.trim(), team_id: d.team_id || null, color: d.color, updated_at: nowIso() };
        if (p) await repo.patch('learning_paths', p.id, row); else await repo.create('learning_paths', { ...row, position: repo.t('learning_paths').length, status: 'published', created_at: nowIso() });
        toast(p ? 'Learning path saved' : 'Learning path created'); done();
      } }],
    });
  }

  function courseModal(pathId) {
    if (!repo.paths().length) return toast('Create a learning path first.', 'warn');
    modal({
      title: 'New course',
      body: `<div class="field"><label>Course title</label><input class="input" name="title" placeholder="e.g. Introduction to Healthcare Advertising"></div>
        <div class="field"><label>One-line summary</label><input class="input" name="summary" placeholder="What learners will be able to do"></div>
        <div class="grid-2"><div class="field"><label>Learning path</label><select class="select" name="path_id">${repo.paths().map((p) => `<option value="${p.id}" ${p.id === pathId ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}</select></div>
        <div class="field"><label>Start with</label><select class="select" name="modules"><option value="3">3 empty modules</option><option value="1">1 empty module</option><option value="0">No modules</option></select></div></div>
        <div class="field"><label>Course card image <span class="muted" style="font-weight:400">(optional)</span></label><input class="input" type="file" name="cover" accept="image/*" style="padding:7px 10px;height:auto">
          <span class="hint">${IQM.covers.aiAvailable() ? 'Leave empty and an AI image will be generated from the course title.' : 'Leave empty to use an illustrated cover matched to the course topic.'}</span></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Create course', kind: 'primary', onClick: async (m) => {
        const d = formData(m); if (!d.title.trim()) throw new Error('Title is required.');
        const c = await repo.create('courses', { path_id: d.path_id, title: d.title.trim(), summary: d.summary.trim(), description: '', level: 'Foundation', est_minutes: 0, status: 'draft', visibility: 'internal', passing_score: 80, version: 0, position: repo.where('courses', 'path_id', d.path_id).length, sme_review: 'pending', created_at: nowIso(), updated_at: nowIso(), updated_by: repo.me.id });
        for (let i = 0; i < Number(d.modules); i++) await repo.create('modules', { course_id: c.id, title: `Module ${i + 1}`, summary: '', position: i });
        const file = m.querySelector('[name=cover]').files[0];
        if (file) { try { const a = await V.uploadFile(file); await repo.patch('courses', c.id, { cover_asset_id: a.id, cover_source: 'upload' }); } catch (e) { toast(e.message, 'error'); } }
        else if (IQM.covers.aiAvailable()) { IQM.covers.generate(repo.get('courses', c.id)).then((u) => { if (u) { toast('AI course image ready'); if (location.hash.includes(c.id)) IQM.app.render(); } }).catch(() => {}); }
        toast('Course created — add lessons and assessments'); location.hash = `#/studio/course/${c.id}`;
      } }],
    });
  }

  // ======================= Course builder =======================
  V.courseBuilder = ({ root, setCrumbs, params }) => {
    const draw = () => {
      const tree = repo.tree(params.id);
      if (!tree) { root.innerHTML = `<div class="page">${empty('alert', 'Course not found', '')}</div>`; return; }
      const { course, path } = tree;
      setCrumbs([['Studio', '#/studio'], [path ? path.title : 'Courses', '#/studio'], [course.title]]);
      const versions = repo.where('content_versions', 'course_id', course.id);
      root.innerHTML = `<div class="page wide" style="max-width:1320px">
        <div class="page-head"><div class="grow"><div class="row wrap">${statusPill(course.status)}<span class="pill pill-outline">v${course.version || 0}</span><span class="pill pill-outline">${course.visibility === 'external' ? 'External' : 'Internal'}</span>${course.sme_review === 'approved' ? `<span class="pill pill-green">${icon('check', 12)}SME approved</span>` : `<span class="pill pill-amber">${icon('flag', 12)}SME review pending</span>`}</div>
          <h1 class="mt-8">${esc(course.title)}</h1><p class="muted mt-8">Last edited ${relTime(course.updated_at)}${course.updated_by ? ' by ' + esc(repo.userName(course.updated_by)) : ''}</p></div>
          <div class="row wrap"><a class="btn btn-ghost" href="#/course/${course.id}">${icon('eye', 16)}Preview</a>
            <button class="btn btn-ghost" data-act="history">${icon('history', 16)}History${versions.length ? ` (${versions.length})` : ''}</button>
            ${repo.isAdmin() ? (course.status === 'published' ? `<button class="btn btn-secondary" data-act="unpublish">Unpublish</button><button class="btn btn-primary" data-act="publish">${icon('upload', 16)}Publish update</button>` : `<button class="btn btn-primary" data-act="publish">${icon('upload', 16)}Publish</button>`)
              : course.status === 'draft' ? `<button class="btn btn-primary" data-act="review">${icon('send', 15)}Submit for review</button>` : course.status === 'in_review' ? `<span class="pill pill-amber">Awaiting admin approval</span>` : ''}
          </div></div>
        <div class="studio-grid">
          <div>
            <div class="row-between mb-8"><h2>Curriculum</h2><span class="muted sm">${tree.modules.length} modules · ${tree.lessonsFlat.length} lessons · ${fmtMinutes(tree.minutes)}</span></div>
            ${tree.modules.map((m, i) => moduleCard(m, i, tree.modules.length)).join('')}
            <button class="btn btn-secondary btn-block mt-16" style="height:46px;border-style:dashed" data-act="addModule">${icon('plus', 16)}Add module</button>
            <div class="section-title"><h2>Final assessment</h2></div>
            <div class="card final-card ${tree.final ? 'has' : ''}">${tree.final ? assessRow(tree.final, 'Final assessment') + `<div class="module-foot"><button class="btn btn-sm btn-ai" data-act="ai" data-id="${tree.final.id}">${icon('sparkles', 14)}Generate questions with AI</button></div>`
              : `<div class="empty" style="padding:28px">${icon('award', 24)}<h3>No final assessment</h3><p class="muted sm">Learners take it after finishing every module. Passing it completes the course and issues a certificate.</p>
                <div class="row mt-8"><button class="btn btn-primary btn-sm" data-act="addFinal">${icon('plus', 14)}Create manually</button><button class="btn btn-sm btn-ai" data-act="addFinal" data-ai="1">${icon('sparkles', 14)}Generate with AI</button></div></div>`}</div>
          </div>
          <aside class="stack">
            <div class="card cover-editor"><div class="card-head"><h3>Course card image</h3><span class="muted xs">${course.cover_source === 'ai' ? 'AI generated' : course.cover_asset_id ? 'Uploaded' : 'Illustration'}</span></div>
              <div class="card-pad stack">${IQM.covers.html(course, 'editor-cover')}
                <div class="row wrap"><label class="btn btn-sm btn-secondary">${icon('upload', 14)}Upload image<input type="file" accept="image/*" id="cover-file" hidden></label>
                  ${IQM.covers.aiAvailable() ? `<button type="button" class="btn btn-sm btn-ai" data-act="coverAi">${icon('sparkles', 14)}Generate with AI</button>` : ''}
                  ${course.cover_asset_id ? `<button type="button" class="btn btn-sm btn-ghost" data-act="coverRemove">Remove</button>` : ''}</div>
                <span class="hint">Shown on course cards and the course page. Landscape images work best (at least 1200 × 600).</span></div></div>
            <form class="card" id="details"><div class="card-head"><h3>Course details</h3></div><div class="card-pad stack">
              <div class="field"><label>Title</label><input class="input" name="title" value="${esc(course.title)}"></div>
              <div class="field"><label>Summary</label><textarea class="textarea" name="summary" rows="2" style="min-height:64px">${esc(course.summary || '')}</textarea></div>
              <div class="field"><label>Description</label><textarea class="textarea" name="description" rows="3" style="min-height:80px">${esc(course.description || '')}</textarea></div>
              <div class="field"><label>Learning path</label><select class="select" name="path_id">${repo.paths().map((p) => `<option value="${p.id}" ${p.id === course.path_id ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}</select></div>
              <div class="grid-2"><div class="field"><label>Level</label><select class="select" name="level">${['Foundation', 'Intermediate', 'Advanced'].map((l) => `<option ${course.level === l ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
                <div class="field"><label>Est. minutes</label><input class="input" type="number" min="0" name="est_minutes" value="${course.est_minutes || tree.minutes}"></div></div>
              <div class="field"><label>Audience</label><select class="select" name="visibility"><option value="internal" ${course.visibility !== 'external' ? 'selected' : ''}>Internal — IQM employees</option><option value="external" ${course.visibility === 'external' ? 'selected' : ''}>External — kept separate (future portal)</option></select></div>
              <div class="field"><label>SME review</label><select class="select" name="sme_review"><option value="pending" ${course.sme_review !== 'approved' ? 'selected' : ''}>Pending review</option><option value="approved" ${course.sme_review === 'approved' ? 'selected' : ''}>Approved by SME</option></select></div>
              <button class="btn btn-primary" type="submit">Save details</button>
              ${repo.isAdmin() ? `<button class="btn btn-ghost" type="button" data-act="delCourse" style="color:var(--err)">${icon('trash', 15)}Delete course</button>` : ''}
            </div></form>
            <div class="card card-pad stack"><h3>Tips</h3><ul class="muted sm" style="margin:0;padding-left:18px;line-height:1.7">
              <li>Each module can have an optional knowledge check.</li><li>Use <strong>bold terms</strong> and bullet lists — the AI drafter uses them.</li><li>Publishing stores an immutable version for audit.</li></ul></div>
          </aside>
        </div></div>`;

      root.querySelector('#cover-file').addEventListener('change', async (e) => {
        const f = e.target.files[0]; if (!f) return;
        if (!/^image\//.test(f.type)) return toast('Choose an image file (JPG, PNG or WebP).', 'error');
        try { toast('Uploading image…'); const a = await V.uploadFile(f); await repo.patch('courses', course.id, { cover_asset_id: a.id, cover_source: 'upload', updated_at: nowIso(), updated_by: repo.me.id }); toast('Course image updated'); draw(); IQM.covers.hydrate(root); }
        catch (err) { toast(err.message, 'error'); }
      });
      root.querySelector('#details').addEventListener('submit', async (e) => {
        e.preventDefault(); const d = formData(e.target);
        if (!d.title.trim()) return toast('Title is required', 'error');
        await repo.patch('courses', course.id, { ...d, title: d.title.trim(), est_minutes: Number(d.est_minutes) || 0, updated_at: nowIso(), updated_by: repo.me.id });
        toast('Course details saved'); draw();
      });
      IQM.covers.hydrate(root);
      root.querySelectorAll('.title-input').forEach((inp) => inp.addEventListener('change', async () => {
        if (!inp.value.trim()) { inp.value = repo.get('modules', inp.dataset.id).title; return; }
        await repo.patch('modules', inp.dataset.id, { title: inp.value.trim() }); await repo.touchCourse(course.id); toast('Module renamed');
      }));
    };

    const moduleCard = (m, i, n) => `<div class="card module-card">
      <div class="mhead"><span class="mod-num">${i + 1}</span><input class="title-input" data-id="${m.id}" value="${esc(m.title)}" aria-label="Module title">
        <div class="row-actions"><button class="icon-btn" data-act="moveMod" data-id="${m.id}" data-dir="-1" ${i === 0 ? 'disabled' : ''} title="Move up">${icon('arrowUp', 15)}</button><button class="icon-btn" data-act="moveMod" data-id="${m.id}" data-dir="1" ${i === n - 1 ? 'disabled' : ''} title="Move down">${icon('arrowDown', 15)}</button><button class="icon-btn danger" data-act="delMod" data-id="${m.id}" title="Delete module">${icon('trash', 15)}</button></div></div>
      ${m.lessons.map((l, li) => `<div class="lesson-row"><span class="ico">${icon(lessonIcon(l.type), 15)}</span>
        <div class="grow" style="cursor:pointer" data-act="editLesson" data-id="${l.id}"><div class="truncate"><strong style="font-weight:560">${esc(l.title)}</strong></div><div class="muted xs">${({ text: 'Reading', video: 'Video', pdf: 'PDF document', slides: 'Presentation', link: 'External link' })[l.type] || l.type}${l.duration_min ? ' · ' + l.duration_min + ' min' : ''}</div></div>
        <div class="row-actions"><button class="icon-btn" data-act="moveLesson" data-id="${l.id}" data-dir="-1" ${li === 0 ? 'disabled' : ''}>${icon('arrowUp', 15)}</button><button class="icon-btn" data-act="moveLesson" data-id="${l.id}" data-dir="1" ${li === m.lessons.length - 1 ? 'disabled' : ''}>${icon('arrowDown', 15)}</button><button class="icon-btn" data-act="editLesson" data-id="${l.id}" title="Edit">${icon('edit', 15)}</button><button class="icon-btn danger" data-act="delLesson" data-id="${l.id}" title="Delete">${icon('trash', 15)}</button></div></div>`).join('')}
      ${!m.lessons.length ? `<div class="muted sm" style="padding:12px 16px;border-bottom:1px solid var(--border)">No lessons yet.</div>` : ''}
      ${m.quiz ? assessRow(m.quiz, 'Knowledge check') : ''}
      <div class="module-foot"><button class="btn btn-sm btn-ghost" data-act="addLesson" data-id="${m.id}">${icon('plus', 14)}Add lesson</button>
        ${m.quiz ? `<button class="btn btn-sm btn-ai" data-act="ai" data-id="${m.quiz.id}">${icon('sparkles', 14)}AI questions</button>` : `<button class="btn btn-sm btn-ghost" data-act="addQuiz" data-id="${m.id}">${icon('quiz', 14)}Add knowledge check</button><button class="btn btn-sm btn-ai" data-act="addQuiz" data-ai="1" data-id="${m.id}">${icon('sparkles', 14)}Generate with AI</button>`}</div>
    </div>`;

    const assessRow = (a, label) => { const n = repo.questionsFor(a.id).length; return `<div class="assess-row"><span class="ico">${icon(a.kind === 'final' ? 'award' : 'quiz', 15)}</span>
      <div class="grow" style="cursor:pointer" onclick="location.hash='#/studio/assessment/${a.id}'"><strong style="font-weight:580">${label}</strong><div class="muted xs">${n} question${n === 1 ? '' : 's'} · pass mark ${a.passing_score}%${a.max_attempts ? ` · ${a.max_attempts} attempts` : ' · unlimited attempts'}${!n ? ' · <span style="color:var(--warn)">needs questions</span>' : ''}</div></div>
      <div class="row-actions"><a class="btn btn-sm btn-secondary" href="#/studio/assessment/${a.id}">${icon('edit', 14)}Edit questions</a><button class="icon-btn danger" data-act="delQuiz" data-id="${a.id}" title="Remove assessment">${icon('trash', 15)}</button></div></div>`; };

    const reorder = async (table, id, dir, fk) => {
      const item = repo.get(table, id); const sibs = repo.where(table, fk, item[fk]).sort(IQM.util.byPos);
      const i = sibs.findIndex((x) => x.id === id); const j = i + Number(dir); if (j < 0 || j >= sibs.length) return;
      [sibs[i], sibs[j]] = [sibs[j], sibs[i]];
      for (let k = 0; k < sibs.length; k++) if (sibs[k].position !== k) await repo.patch(table, sibs[k].id, { position: k });
      await repo.touchCourse(params.id); draw();
    };
    const createAssessment = async (moduleId) => {
      const course = repo.get('courses', params.id); const mod = moduleId && repo.get('modules', moduleId);
      return repo.create('assessments', { course_id: course.id, module_id: moduleId || null, kind: moduleId ? 'module' : 'final', title: moduleId ? `${mod.title} — Knowledge check` : `${course.title} — Final assessment`, description: moduleId ? '' : 'Covers every module in this course.', passing_score: moduleId ? 70 : course.passing_score || 80, max_attempts: moduleId ? 0 : 3, shuffle: false });
    };

    bind(root, {
      addModule: async () => { const n = repo.where('modules', 'course_id', params.id).length; await repo.create('modules', { course_id: params.id, title: `Module ${n + 1}`, summary: '', position: n }); await repo.touchCourse(params.id); draw(); setTimeout(() => { const ins = root.querySelectorAll('.title-input'); const last = ins[ins.length - 1]; last && (last.focus(), last.select()); }, 30); },
      moveMod: (el) => reorder('modules', el.dataset.id, el.dataset.dir, 'course_id'),
      moveLesson: (el) => reorder('lessons', el.dataset.id, el.dataset.dir, 'module_id'),
      delMod: async (el) => { const m = repo.get('modules', el.dataset.id); if (!(await confirm({ title: `Delete “${m.title}”?`, message: 'Its lessons, knowledge check and related learner progress will be removed.', confirmLabel: 'Delete module', danger: true }))) return; await repo.destroy('modules', m.id); await repo.touchCourse(params.id); toast('Module deleted'); draw(); },
      addLesson: (el) => lessonModal(null, el.dataset.id, async () => { await repo.touchCourse(params.id); draw(); }),
      editLesson: (el) => lessonModal(repo.get('lessons', el.dataset.id), null, async () => { await repo.touchCourse(params.id); draw(); }),
      delLesson: async (el) => { const l = repo.get('lessons', el.dataset.id); if (!(await confirm({ title: `Delete “${l.title}”?`, message: 'Learner completion records for this lesson will also be removed.', confirmLabel: 'Delete lesson', danger: true }))) return; await repo.destroy('lessons', l.id); await repo.touchCourse(params.id); toast('Lesson deleted'); draw(); },
      addQuiz: async (el) => { const a = await createAssessment(el.dataset.id); await repo.touchCourse(params.id); if (el.dataset.ai) { draw(); V.aiGenerateModal(a, () => { location.hash = `#/studio/assessment/${a.id}`; }); } else location.hash = `#/studio/assessment/${a.id}`; },
      addFinal: async (el) => { const a = await createAssessment(null); await repo.touchCourse(params.id); if (el.dataset.ai) { draw(); V.aiGenerateModal(a, () => { location.hash = `#/studio/assessment/${a.id}`; }); } else location.hash = `#/studio/assessment/${a.id}`; },
      delQuiz: async (el) => { if (!(await confirm({ title: 'Remove this assessment?', message: 'All its questions and learner attempts will be deleted.', confirmLabel: 'Remove', danger: true }))) return; await repo.destroy('assessments', el.dataset.id); await repo.touchCourse(params.id); toast('Assessment removed'); draw(); },
      ai: (el) => V.aiGenerateModal(repo.get('assessments', el.dataset.id), () => { location.hash = `#/studio/assessment/${el.dataset.id}`; }),
      publish: () => publishModal(params.id, draw),
      unpublish: async () => { if (!(await confirm({ title: 'Unpublish course?', message: 'Learners will no longer see it. Their progress is kept.', confirmLabel: 'Unpublish' }))) return; await repo.patch('courses', params.id, { status: 'draft', updated_at: nowIso() }); toast('Course unpublished'); draw(); },
      review: async () => { await repo.patch('courses', params.id, { status: 'in_review', updated_at: nowIso(), updated_by: repo.me.id }); toast('Submitted — an administrator will review and publish'); draw(); },
      history: () => historyModal(params.id),
      coverRemove: async () => { await repo.patch('courses', params.id, { cover_asset_id: null, cover_source: null, updated_at: nowIso() }); toast('Image removed — the illustrated cover is shown instead'); draw(); },
      coverAi: async (el) => {
        el.disabled = true; el.innerHTML = `${icon('sparkles', 14)}Generating…`;
        try { const c = await IQM.covers.generate(repo.get('courses', params.id)); if (c) { toast('AI course image ready'); draw(); IQM.covers.hydrate(root); } else toast('Could not generate an image right now.', 'warn'); }
        catch (e) { toast(e.message, 'error'); el.disabled = false; el.innerHTML = `${icon('sparkles', 14)}Generate with AI`; }
      },
      delCourse: async () => { const c = repo.get('courses', params.id); if (!(await confirm({ title: `Delete “${c.title}”?`, message: 'All modules, lessons, assessments, learner progress and certificates for this course will be permanently deleted.', confirmLabel: 'Delete course', danger: true }))) return; await repo.destroy('courses', c.id); toast('Course deleted'); location.hash = '#/studio'; },
    });
    draw();
  };

  function publishModal(courseId, done) {
    const tree = repo.tree(courseId);
    const issues = [];
    if (!tree.modules.length) issues.push('Course has no modules.');
    tree.modules.forEach((m) => { if (!m.lessons.length) issues.push(`“${m.title}” has no lessons.`); if (m.quiz && !repo.questionsFor(m.quiz.id).length) issues.push(`Knowledge check in “${m.title}” has no questions.`); });
    if (tree.final && !repo.questionsFor(tree.final.id).length) issues.push('Final assessment has no questions.');
    modal({
      title: tree.course.status === 'published' ? 'Publish update' : 'Publish course', subtitle: `This will create version ${(tree.course.version || 0) + 1}.`,
      body: `${issues.length ? `<div class="banner warn">${icon('alert', 16)}<div><strong>Check before publishing</strong><ul style="margin:6px 0 0;padding-left:18px">${issues.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div>` : `<div class="banner info">${icon('check', 16)}<div>All modules have lessons and every assessment has questions.</div></div>`}
        ${tree.course.sme_review !== 'approved' ? `<div class="banner warn">${icon('flag', 16)}<div>SME review is still pending. Learners will see an “under review” notice.</div></div>` : ''}
        <div class="field"><label>Change note</label><input class="input" name="note" placeholder="e.g. Added Module 4 on data centers"></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Publish', kind: 'primary', icon: 'upload', onClick: async (m) => { await repo.publishCourse(courseId, formData(m).note.trim()); toast('Published — learners can now see the latest version'); done(); } }],
    });
  }

  function historyModal(courseId) {
    const vs = repo.where('content_versions', 'course_id', courseId).sort((a, b) => b.version - a.version);
    modal({
      title: 'Version history', size: 'md',
      body: vs.length ? `<div class="card list">${vs.map((v) => {
        const s = v.snapshot; const nMods = s ? s.modules.length : null; const nLessons = s ? s.modules.reduce((x, m) => x + m.lessons.length, 0) : null;
        return `<div class="list-item"><span class="mod-num">v${v.version}</span><div class="grow"><strong>${esc(v.note || 'Published')}</strong><div class="muted xs">${fmtDate(v.created_at, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${esc(repo.userName(v.created_by))}${nMods !== null ? ` · ${nMods} modules, ${nLessons} lessons` : ''}</div></div>
          ${s ? `<button class="btn btn-sm btn-ghost" data-snap="${v.id}">${icon('download', 14)}Snapshot</button>` : ''}</div>`; }).join('')}</div>`
        : empty('history', 'Not published yet', 'Each publish stores an immutable snapshot of the course here.'),
      onMount: (m) => m.querySelectorAll('[data-snap]').forEach((b) => b.addEventListener('click', () => { const v = repo.get('content_versions', b.dataset.snap); IQM.util.downloadText(`course-v${v.version}.json`, JSON.stringify(v.snapshot, null, 2), 'application/json'); })),
      actions: [{ label: 'Close' }],
    });
  }

  // ======================= Lesson editor =======================
  let pdfjsLoading = null;
  function loadPdfJs() {
    if (global.pdfjsLib) return Promise.resolve(global.pdfjsLib);
    if (!pdfjsLoading) pdfjsLoading = new Promise((res) => {
      const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';
      s.onload = () => { global.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'; res(global.pdfjsLib); };
      s.onerror = () => res(null); document.head.appendChild(s);
    });
    return pdfjsLoading;
  }
  /** Extract text from a PDF so the AI features can use it. Best effort — failures are silent. */
  async function pdfText(file) {
    try {
      const lib = await loadPdfJs(); if (!lib) return null;
      const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
      let out = '';
      for (let i = 1; i <= Math.min(doc.numPages, 40); i++) { const p = await doc.getPage(i); const c = await p.getTextContent(); out += c.items.map((x) => x.str).join(' ') + '\n\n'; }
      return out.trim().slice(0, 60000) || null;
    } catch (e) { return null; }
  }
  V.uploadFile = async (file) => {
    const MAX = 200 * 1024 * 1024;
    if (file.size > MAX) throw new Error('Files must be under 200 MB. Host long videos on YouTube/Vimeo/Loom and paste the link.');
    const text = /pdf/.test(file.type) ? await pdfText(file) : null;
    return repo.uploadAsset(file, text);
  };

  function lessonModal(lesson, moduleId, done) {
    let type = lesson ? lesson.type : 'text';
    let assetId = lesson ? lesson.asset_id : null;
    const assetsOf = (kinds) => repo.t('content_assets').filter((a) => kinds.includes(a.kind));
    const accept = { video: 'video/*', pdf: 'application/pdf', slides: '.ppt,.pptx,.key,.pdf,application/pdf' };
    const mediaHtml = () => {
      const a = assetId && repo.get('content_assets', assetId);
      const libKinds = { video: ['video'], pdf: ['pdf'], slides: ['slides', 'pdf'] }[type];
      const urlField = (label, ph, hint) => `<div class="field"><label>${label}</label><input class="input" name="url" value="${esc(lesson && lesson.type === type ? lesson.url || '' : '')}" placeholder="${ph}"><span class="hint">${hint}</span></div>`;
      if (type === 'text') return '';
      if (type === 'link') return urlField('Link URL', 'https://…', 'Opens in a new tab for learners.');
      return `${type === 'video' ? urlField('Video link', 'https://www.youtube.com/watch?v=…', 'YouTube, Vimeo, Loom or Google Drive links are embedded. Or upload a file below.')
          : type === 'slides' ? urlField('Google Slides link', 'https://docs.google.com/presentation/d/…', 'Paste a share link to embed, or upload a file below.') : ''}
        <div class="field"><label>${type === 'pdf' ? 'Document' : 'Or upload a file'}</label>
          ${a ? `<div class="card row" style="padding:10px 12px">${icon(lessonIcon(type), 18)}<div class="grow"><strong class="truncate">${esc(a.name)}</strong><div class="muted xs">${fmtBytes(a.size)}${a.extracted_text ? ' · text extracted for AI' : ''}</div></div><button type="button" class="btn btn-sm btn-ghost" data-m="clear">Remove</button></div>`
            : `<label class="dropzone" id="dz">${icon('upload', 20)}<div class="mt-8"><strong>Click to upload</strong> or drag and drop</div><div class="xs">${type === 'pdf' ? 'PDF' : type === 'video' ? 'MP4, MOV, WebM' : 'PPTX, KEY or PDF'} · up to 200 MB</div><input type="file" accept="${accept[type]}" hidden></label>`}
          ${!a && assetsOf(libKinds).length ? `<select class="select mt-8" data-m="pick"><option value="">…or choose from the content library</option>${assetsOf(libKinds).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>` : ''}
        </div>`;
    };
    const m = modal({
      title: lesson ? 'Edit lesson' : 'Add lesson', size: 'lg',
      body: `<div class="grid-2" style="grid-template-columns:1fr 140px"><div class="field"><label>Lesson title</label><input class="input" name="title" value="${esc(lesson ? lesson.title : '')}" placeholder="e.g. What is Public Affairs?"></div>
          <div class="field"><label>Minutes</label><input class="input" type="number" min="0" name="duration_min" value="${lesson ? lesson.duration_min || '' : 5}"></div></div>
        <div class="field"><label>Content type</label><div class="seg" id="types">${[['text', 'Text'], ['video', 'Video'], ['pdf', 'PDF'], ['slides', 'Presentation'], ['link', 'Link']].map(([k, l]) => `<button type="button" data-t="${k}" class="${type === k ? 'on' : ''}">${icon(lessonIcon(k), 14)}${l}</button>`).join('')}</div></div>
        <div id="media" class="stack"></div>
        <div class="field"><div class="row-between"><label id="body-label">${type === 'text' ? 'Lesson content' : 'Notes for learners (optional)'}</label><div class="seg"><button type="button" class="on" data-v="write">Write</button><button type="button" data-v="preview">Preview</button></div></div>
          <textarea class="textarea code" name="body" placeholder="## Heading&#10;Write in plain text. Supports ## headings, - bullets, **bold**, *italic*, [links](https://…) and > callouts.">${esc(lesson ? lesson.body || '' : '')}</textarea>
          <div class="prose card card-pad hidden" id="preview" style="max-width:none;min-height:260px"></div></div>`,
      actions: [{ label: 'Cancel' }, { label: lesson ? 'Save lesson' : 'Add lesson', kind: 'primary', onClick: async (el) => {
        const d = formData(el);
        if (!d.title.trim()) throw new Error('Lesson title is required.');
        if (type === 'text' && !d.body.trim()) throw new Error('Add some lesson content.');
        if (type === 'link' && !/^https?:\/\//.test(d.url || '')) throw new Error('Enter a valid link starting with https://');
        if ((type === 'video' || type === 'slides') && !assetId && !d.url) throw new Error('Add a link or upload a file.');
        if (type === 'pdf' && !assetId) throw new Error('Upload or choose a PDF.');
        const row = { title: d.title.trim(), type, body: d.body, url: d.url || null, asset_id: ['video', 'pdf', 'slides'].includes(type) ? assetId : null, duration_min: Number(d.duration_min) || 0 };
        if (lesson) await repo.patch('lessons', lesson.id, row);
        else await repo.create('lessons', { ...row, module_id: moduleId, position: repo.where('lessons', 'module_id', moduleId).length });
        toast(lesson ? 'Lesson saved' : 'Lesson added'); await done();
      } }],
    }).el;
    const drawMedia = () => {
      const box = m.querySelector('#media'); box.innerHTML = mediaHtml();
      m.querySelector('#body-label').textContent = type === 'text' ? 'Lesson content' : 'Notes for learners (optional)';
      const dz = box.querySelector('#dz');
      if (dz) {
        const input = dz.querySelector('input');
        const handle = async (file) => {
          if (!file) return;
          dz.innerHTML = `${icon('clock', 20)}<div class="mt-8">Uploading ${esc(file.name)}…</div>`;
          try { const a = await V.uploadFile(file); assetId = a.id; toast('File uploaded to the content library'); }
          catch (e) { toast(e.message, 'error'); }
          drawMedia();
        };
        input.addEventListener('change', () => handle(input.files[0]));
        dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('drag'); });
        dz.addEventListener('dragleave', () => dz.classList.remove('drag'));
        dz.addEventListener('drop', (e) => { e.preventDefault(); handle(e.dataTransfer.files[0]); });
      }
      const pick = box.querySelector('[data-m=pick]'); if (pick) pick.addEventListener('change', () => { assetId = pick.value || null; drawMedia(); });
      const clr = box.querySelector('[data-m=clear]'); if (clr) clr.addEventListener('click', () => { assetId = null; drawMedia(); });
    };
    m.querySelector('#types').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; type = b.dataset.t; if (lesson && lesson.type !== type) assetId = null; m.querySelectorAll('#types button').forEach((x) => x.classList.toggle('on', x === b)); drawMedia(); });
    m.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => {
      const prev = b.dataset.v === 'preview';
      m.querySelectorAll('[data-v]').forEach((x) => x.classList.toggle('on', x === b));
      m.querySelector('#preview').innerHTML = md(m.querySelector('[name=body]').value) || '<p class="muted">Nothing to preview yet.</p>';
      m.querySelector('#preview').classList.toggle('hidden', !prev); m.querySelector('[name=body]').classList.toggle('hidden', prev);
    }));
    drawMedia();
  }

  // ======================= Content library =======================
  V.library = ({ root, setCrumbs }) => {
    setCrumbs([['Studio', '#/studio'], ['Content library']]);
    let kind = 'all';
    const draw = () => {
      const usage = (id) => repo.t('lessons').filter((l) => l.asset_id === id);
      const assets = repo.t('content_assets').filter((a) => kind === 'all' || a.kind === kind).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
      root.innerHTML = `<div class="page">
        <div class="page-head"><div><h1>Content library</h1><p class="muted">Videos, PDFs and presentations stored in private storage and reusable across lessons.</p></div>
          <label class="btn btn-primary">${icon('upload', 16)}Upload files<input type="file" id="up" multiple accept="application/pdf,video/*,.ppt,.pptx,.key,image/*" hidden></label></div>
        <div class="seg mb-16">${[['all', 'All'], ['pdf', 'PDFs'], ['video', 'Videos'], ['slides', 'Presentations'], ['image', 'Images']].map(([k, l]) => `<button data-act="kind" data-k="${k}" class="${kind === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="card" id="drop">${assets.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Type</th><th class="num">Size</th><th>Used in</th><th>Uploaded</th><th></th></tr></thead><tbody>
          ${assets.map((a) => { const u = usage(a.id); return `<tr><td><div class="row">${icon(lessonIcon(a.kind === 'image' ? 'text' : a.kind), 16)}<strong class="truncate" style="max-width:340px">${esc(a.name)}</strong></div>${a.extracted_text ? '<div class="muted xs" style="margin-left:24px">Text indexed for AI</div>' : ''}</td>
            <td><span class="pill pill-outline">${esc(a.kind)}</span></td><td class="num muted">${fmtBytes(a.size)}</td>
            <td class="sm">${u.length ? u.map((l) => esc(l.title)).slice(0, 2).join(', ') + (u.length > 2 ? ` +${u.length - 2}` : '') : '<span class="faint">Not used</span>'}</td>
            <td class="muted sm">${fmtDate(a.created_at)}${a.created_by ? ' · ' + esc(repo.userName(a.created_by)) : ''}</td>
            <td class="num"><div class="row" style="justify-content:flex-end"><button class="icon-btn" data-act="open" data-id="${a.id}" title="Open">${icon('external', 15)}</button>
            <button class="icon-btn danger" data-act="del" data-id="${a.id}" title="Delete" ${u.length ? 'disabled' : ''}>${icon('trash', 15)}</button></div></td></tr>`; }).join('')}
          </tbody></table></div>` : empty('folder', 'No files yet', 'Upload PDFs, videos or presentations, or drag them here.')}</div></div>`;
      const up = root.querySelector('#up');
      const handle = async (files) => {
        for (const f of files) { try { toast(`Uploading ${f.name}…`); await V.uploadFile(f); } catch (e) { toast(`${f.name}: ${e.message}`, 'error'); } }
        draw();
      };
      up.addEventListener('change', () => handle([...up.files]));
      const drop = root.querySelector('#drop');
      drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.style.outline = '2px dashed var(--accent)'; });
      drop.addEventListener('dragleave', () => { drop.style.outline = ''; });
      drop.addEventListener('drop', (e) => { e.preventDefault(); drop.style.outline = ''; handle([...e.dataTransfer.files]); });
    };
    bind(root, {
      kind: (el) => { kind = el.dataset.k; draw(); },
      open: async (el) => { const url = await repo.fileUrl(repo.get('content_assets', el.dataset.id)); if (url) window.open(url, '_blank', 'noopener'); else toast('File not available', 'error'); },
      del: async (el) => { const a = repo.get('content_assets', el.dataset.id); if (!(await confirm({ title: `Delete ${a.name}?`, message: 'The file will be removed from the library.', confirmLabel: 'Delete', danger: true }))) return; await repo.destroy('content_assets', a.id); toast('File deleted'); draw(); },
    });
    draw();
  };
})(window);
