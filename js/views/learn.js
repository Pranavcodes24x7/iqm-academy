/* IQM Academy — learner experience: home, catalog, paths, course overview, player, quiz, certificates. */
(function (global) {
  'use strict';
  const IQM = global.IQM;
  const { esc, fmtDate, fmtMinutes, relTime, md, toEmbedUrl, pct } = IQM.util;
  const { icon, bind, progressBar, empty, cover, toast, lessonIcon, modal } = IQM.ui;
  const repo = IQM.repo;
  const V = (IQM.views = IQM.views || {});

  const pathColor = (c) => { const p = c && repo.get('learning_paths', c.path_id); return (p && p.color) || '#A3A3AD'; };
  const pathTag = (c) => { const p = repo.get('learning_paths', c.path_id); return p ? `<span class="tag"><span class="sw" style="background:${p.color}"></span>${esc(p.title)}</span>` : ''; };
  const scoreCls = (s) => (s === null || s === undefined ? '' : s >= 80 ? 'good' : s >= 60 ? 'mid' : 'bad');
  const dueLabel = (d) => {
    if (!d) return '';
    const days = Math.ceil((new Date(d + 'T23:59:59') - Date.now()) / 86400000);
    if (days < 0) return `<span class="pill pill-red">${icon('clock', 12)}Overdue · ${fmtDate(d, { month: 'short', day: 'numeric' })}</span>`;
    if (days <= 7) return `<span class="pill pill-amber">${icon('clock', 12)}Due in ${days} day${days === 1 ? '' : 's'}</span>`;
    return `<span class="pill pill-gray">${icon('calendar', 12)}Due ${fmtDate(d, { month: 'short', day: 'numeric' })}</span>`;
  };
  const stepHref = (courseId, step) => step ? (step.type === 'lesson' ? `#/learn/${courseId}/${step.id}` : `#/quiz/${step.id}`) : `#/course/${courseId}`;

  const toneOf = (c) => ({ '#ff5959': 'red', '#ffa400': 'orange', '#3fd5ae': 'green' }[String(pathColor(c)).toLowerCase()] || 'blue');
  /** Modern course card (dark card, coloured progress, learner avatars and a countdown pill). */
  function courseCard(c) {
    const tree = repo.tree(c.id);
    const p = repo.progress(repo.me.id, c.id);
    const enr = repo.enrollment(repo.me.id, c.id);
    const started = enr || (p && p.done > 0);
    const assign = repo.assignmentsFor(repo.me).find((a) => a.course.id === c.id);
    const path = repo.get('learning_paths', c.path_id);
    const others = repo.t('enrollments').filter((e) => e.course_id === c.id).map((e) => repo.get('profiles', e.user_id)).filter(Boolean);
    let pill = `${fmtMinutes(c.est_minutes || tree.minutes)}`, pillCls = '';
    if (p && p.complete) { pill = 'Completed'; pillCls = 'done'; }
    else if (assign && assign.due_date) {
      const days = Math.ceil((new Date(assign.due_date + 'T23:59:59') - Date.now()) / 86400000);
      pill = days < 0 ? 'Overdue' : days === 0 ? 'Due today' : days < 14 ? `${days} day${days === 1 ? '' : 's'} left` : `${Math.round(days / 7)} weeks left`; if (days < 0) pillCls = 'late';
    } else if (repo.isStaff()) { pill = ({ published: 'Published', draft: 'Draft', in_review: 'In review' })[c.status] || c.status; }
    return `<a class="course-card2 tone-${toneOf(c)}" href="#/course/${c.id}">
      ${IQM.covers.html(c, 'cc-cover')}
      <div class="cc-head"><span class="cc-date">${icon('calendar', 13)}Updated ${fmtDate(c.updated_at, { month: 'short', day: 'numeric', year: 'numeric' })}</span><span class="cc-more" aria-hidden="true">${icon('more', 16)}</span></div>
      <div class="cc-body">
        <h3>${esc(c.title)}</h3>
        <span class="cc-tag">${esc(path ? path.title : c.level || 'Course')}</span>
        <p class="cc-sum">${esc(c.summary || '')}</p>
        <div class="cc-meta"><span>${icon('layers', 13)}${tree.modules.length} modules</span><span>${icon('text', 13)}${tree.lessonsFlat.length} lessons</span>${tree.final ? `<span>${icon('award', 13)}Final</span>` : ''}</div>
        <div class="cc-prog"><span>Progress</span><div class="cc-bar"><i style="width:${started ? p.percent : 0}%"></i></div><span class="cc-pct">${started ? p.percent : 0}%</span></div>
      </div>
      <div class="cc-foot">
        <ul class="cc-av">${others.slice(0, 3).map((u) => `<li title="${esc(u.full_name)}">${esc(IQM.util.initials(u.full_name))}</li>`).join('')}${others.length > 3 ? `<li class="n">+${others.length - 3}</li>` : ''}<li class="add" title="${started ? 'Continue' : 'Start course'}">${icon(started ? 'play' : 'plus', 13)}</li></ul>
        <span class="cc-pill ${pillCls}">${esc(pill)}</span>
      </div></a>`;
  }
  V.courseCard = courseCard;

  // ======================= Learner home =======================
  V.learnerHome = ({ root, setCrumbs }) => {
    setCrumbs([['Home']]);
    const me = repo.me;
    const assigned = repo.assignmentsFor(me);
    const myEnr = repo.t('enrollments').filter((e) => e.user_id === me.id);
    const courseIds = new Set([...assigned.map((a) => a.course.id), ...myEnr.map((e) => e.course_id)]);
    const prog = [...courseIds].map((id) => ({ c: repo.get('courses', id), p: repo.progress(me.id, id), e: repo.enrollment(me.id, id) })).filter((x) => x.c && repo.canSeeCourse(x.c));
    const completed = prog.filter((x) => x.p.complete);
    const inProgress = prog.filter((x) => !x.p.complete && (x.e || x.p.done > 0));
    const myAttempts = repo.t('attempts').filter((a) => a.user_id === me.id);
    const best = {}; myAttempts.forEach((a) => { best[a.assessment_id] = Math.max(best[a.assessment_id] || 0, a.score); });
    const avg = Object.values(best).length ? Math.round(Object.values(best).reduce((s, x) => s + x, 0) / Object.values(best).length) : null;
    const certs = repo.t('certificates').filter((c) => c.user_id === me.id);
    const resume = inProgress.slice().sort((a, b) => ((b.e && b.e.last_activity_at) || '').localeCompare((a.e && a.e.last_activity_at) || ''))[0]
      || prog.find((x) => !x.p.complete);
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

    const relevantPaths = repo.paths().filter((p) => repo.coursesInPath(p.id).some((c) => courseIds.has(c.id)));

    root.innerHTML = `<div class="page">
      <div class="page-head"><div><h1>${greet}, ${esc(me.full_name.split(' ')[0])}</h1><p class="muted">${esc(repo.teamName(me.team_id))} · ${esc(me.title || 'Learner')}</p></div>
        <a class="btn btn-secondary" href="#/catalog">${icon('book', 16)}Browse catalog</a></div>
      <div class="stats">
        <div class="stat"><div class="k">${icon('assign', 14)}Assigned courses</div><div class="v">${assigned.length}</div><div class="d">${assigned.filter((a) => !repo.progress(me.id, a.course.id).complete).length} still to finish</div></div>
        <div class="stat"><div class="k">${icon('play', 14)}In progress</div><div class="v">${inProgress.length}</div><div class="d">Pick up where you left off</div></div>
        <div class="stat"><div class="k">${icon('check', 14)}Completed</div><div class="v">${completed.length}</div><div class="d">${certs.length} certificate${certs.length === 1 ? '' : 's'} earned</div></div>
        <div class="stat"><div class="k">${icon('target', 14)}Average score</div><div class="v ${avg !== null ? 'score ' + scoreCls(avg) : ''}">${avg === null ? '—' : avg + '%'}</div><div class="d">Best score per assessment</div></div>
      </div>

      ${resume ? (() => {
        const step = repo.nextStep(me.id, resume.c.id);
        return `<div class="section-title"><h2>Continue learning</h2></div>
        <div class="card resume">${IQM.covers.html(resume.c, 'resume-cover')}
          <div class="body">${pathTag(resume.c)}<h2>${esc(resume.c.title)}</h2>
            <p class="muted">${step ? `Next: <strong style="color:var(--text)">${esc(step.title)}</strong>${step.module ? ` · ${esc(step.module.title)}` : ''}` : 'All done — review anytime.'}</p>
            <div class="row" style="max-width:420px">${progressBar(resume.p.percent, 'thick')}<span class="sm muted">${resume.p.percent}%</span></div>
            <div class="row mt-8"><a class="btn btn-primary" href="${stepHref(resume.c.id, step)}">${icon('play', 15)}${resume.p.done ? 'Resume' : 'Start course'}</a>
            ${resume.e ? `<span class="muted sm">Last activity ${relTime(resume.e.last_activity_at)}</span>` : ''}</div>
          </div></div>`;
      })() : ''}

      <div class="section-title"><h2>Assigned to you</h2><span class="muted sm">${assigned.length} course${assigned.length === 1 ? '' : 's'}</span></div>
      <div class="card list">${assigned.length ? assigned.map((a) => {
        const p = repo.progress(me.id, a.course.id);
        return `<a class="list-item" href="#/course/${a.course.id}">
          <span class="mod-num ${p.complete ? 'done' : ''}">${p.complete ? icon('check', 14) : icon('book', 14)}</span>
          <div class="grow"><div class="row wrap"><strong>${esc(a.course.title)}</strong>${p.complete ? '<span class="pill pill-green">Completed</span>' : dueLabel(a.due_date)}</div>
          <div class="muted sm mt-8">${esc(repo.get('learning_paths', a.course.path_id)?.title || '')}</div></div>
          <div style="width:180px" class="row">${progressBar(p.percent)}<span class="sm muted" style="width:36px;text-align:right">${p.percent}%</span></div>
          ${icon('right', 16, 'faint')}</a>`;
      }).join('') : empty('assign', 'Nothing assigned yet', 'Your manager or enablement team will assign training here. Meanwhile, explore the catalog.')}</div>

      ${relevantPaths.length ? `<div class="section-title"><h2>My learning paths</h2><a class="link sm" href="#/paths">View all</a></div>
      <div class="stack">${relevantPaths.map(pathCard).join('')}</div>` : ''}

      ${completed.length ? `<div class="section-title"><h2>Completed</h2><a class="link sm" href="#/certificates">Certificates</a></div>
      <div class="course-grid course-grid2">${completed.map((x) => courseCard(x.c)).join('')}</div>` : ''}
    </div>`;
  };

  function pathCard(p) {
    const courses = repo.coursesInPath(p.id);
    const ps = courses.map((c) => repo.progress(repo.me.id, c.id));
    const avg = ps.length ? Math.round(ps.reduce((s, x) => s + x.percent, 0) / ps.length) : 0;
    const mods = courses.reduce((s, c) => s + repo.where('modules', 'course_id', c.id).length, 0);
    return `<a class="card path-card" href="#/path/${p.id}"><span class="edge" style="background:${p.color}"></span>
      <div class="grow"><h3>${esc(p.title)}</h3><p class="muted sm mt-8">${esc(p.description || '')}</p>
        <div class="row mt-8 muted sm gap-16"><span class="row gap-4">${icon('book', 13)}${courses.length} course${courses.length === 1 ? '' : 's'}</span><span class="row gap-4">${icon('layers', 13)}${mods} modules</span></div></div>
      <div style="width:200px" class="stack gap-4"><div class="row-between sm"><span class="muted">Progress</span><strong>${avg}%</strong></div>${progressBar(avg)}</div></a>`;
  }

  // ======================= Catalog =======================
  V.catalog = ({ root, setCrumbs, query }) => {
    setCrumbs([['Course catalog']]);
    let filter = query.get('path') || 'all'; let q = '';
    const draw = () => {
      const courses = repo.visibleCourses().filter((c) => c.visibility === 'internal' || repo.isStaff())
        .filter((c) => filter === 'all' || c.path_id === filter)
        .filter((c) => !q || `${c.title} ${c.summary} ${c.description}`.toLowerCase().includes(q.toLowerCase()));
      root.querySelector('#grid').innerHTML = courses.length ? `<div class="course-grid course-grid2">${courses.map(courseCard).join('')}</div>` : empty('search', 'No courses found', 'Try a different search or learning path.');
      IQM.covers.hydrate(root);
      root.querySelectorAll('[data-act=filter]').forEach((b) => b.classList.toggle('on', b.dataset.id === filter));
    };
    root.innerHTML = `<div class="page">
      <div class="page-head"><div><h1>Course catalog</h1><p class="muted">${repo.isStaff() ? 'Preview of what learners see. Drafts are visible to staff only.' : 'Everything available to you across IQM business units.'}</p></div></div>
      <div class="row-between wrap mb-16">
        <div class="seg"><button data-act="filter" data-id="all">All</button>${repo.paths().map((p) => `<button data-act="filter" data-id="${p.id}"><span class="sw" style="width:8px;height:8px;border-radius:2px;transform:skewX(-20deg);background:${p.color};display:inline-block"></span>${esc(p.title)}</button>`).join('')}</div>
        <div class="search" style="margin:0;width:280px"><span class="i">${icon('search', 16)}</span><input class="input" id="cat-q" placeholder="Filter courses"></div>
      </div>
      <div id="grid"></div></div>`;
    bind(root, { filter: (el) => { filter = el.dataset.id; draw(); } });
    root.querySelector('#cat-q').addEventListener('input', (e) => { q = e.target.value; draw(); });
    draw();
  };

  // ======================= Paths =======================
  V.paths = ({ root, setCrumbs }) => {
    setCrumbs([['Learning paths']]);
    const paths = repo.paths().filter((p) => repo.isStaff() || repo.coursesInPath(p.id).length);
    root.innerHTML = `<div class="page"><div class="page-head"><div><h1>Learning paths</h1><p class="muted">Structured programs that group related courses by business unit.</p></div></div>
      <div class="stack">${paths.map(pathCard).join('') || empty('route', 'No learning paths yet', 'Paths appear here once published.')}</div></div>`;
  };

  V.path = ({ root, setCrumbs, params }) => {
    const p = repo.get('learning_paths', params.id);
    if (!p) { root.innerHTML = `<div class="page">${empty('alert', 'Learning path not found', 'It may have been removed.')}</div>`; return; }
    setCrumbs([['Learning paths', '#/paths'], [p.title]]);
    const courses = repo.coursesInPath(p.id);
    root.innerHTML = `<div class="page">
      <div class="card path-hero mb-16">
        <svg class="stripe" viewBox="0 0 280 200" preserveAspectRatio="none" aria-hidden="true"><path d="M150 0h70L130 200H60z" fill="${p.color}" opacity=".85"/><path d="M240 0h50l-90 200h-50z" fill="${p.color}" opacity=".35"/></svg>
        <div style="position:relative"><div class="eyebrow">Learning path</div><h1 class="mt-8">${esc(p.title)}</h1><p class="muted mt-8" style="max-width:620px">${esc(p.description || '')}</p>
          <div class="row mt-16 muted sm gap-16"><span class="row gap-4">${icon('book', 14)}${courses.length} courses</span><span class="row gap-4">${icon('users', 14)}${esc(repo.teamName(p.team_id))}</span></div></div>
      </div>
      <div class="section-title"><h2>Courses in this path</h2></div>
      ${courses.length ? `<div class="course-grid course-grid2">${courses.map(courseCard).join('')}</div>` : empty('book', 'No published courses yet', 'Check back soon.')}
    </div>`;
  };

  // ======================= Course overview =======================
  V.course = ({ root, setCrumbs, params }) => {
    const tree = repo.tree(params.id);
    if (!tree || !repo.canSeeCourse(tree.course)) { root.innerHTML = `<div class="page">${empty('lock', 'Course unavailable', 'This course does not exist or is not published yet.')}</div>`; return; }
    const { course, path } = tree;
    setCrumbs([['Catalog', '#/catalog'], [path ? path.title : 'Course', path ? `#/path/${path.id}` : '#/catalog'], [course.title]]);
    const me = repo.me; const p = repo.progress(me.id, course.id); const done = repo.doneLessons(me.id);
    const step = repo.nextStep(me.id, course.id);
    const cert = repo.certificate(me.id, course.id);
    const assign = repo.assignmentsFor(me).find((a) => a.course.id === course.id);
    const qCount = tree.modules.filter((m) => m.quiz).length;
    const finalBest = tree.final ? repo.bestScore(me.id, tree.final.id) : null;

    root.innerHTML = `<div class="page">
      ${repo.isStaff() ? `<div class="banner info mb-16">${icon('eye', 16)}<div>You are previewing this course as a learner. Quizzes open in preview mode and no progress is recorded for staff. <a class="link" href="#/studio/course/${course.id}">Edit in Studio</a></div></div>` : ''}
      <div class="course-hero">
        <div>
          ${pathTag(course)}
          <h1 class="mt-8" style="font-size:30px">${esc(course.title)}</h1>
          <p class="muted mt-8" style="font-size:15px;max-width:680px">${esc(course.summary || '')}</p>
          <div class="row wrap mt-16 gap-16 muted sm">
            <span class="row gap-4">${icon('layers', 14)}${tree.modules.length} modules</span><span class="row gap-4">${icon('text', 14)}${tree.lessonsFlat.length} lessons</span>
            <span class="row gap-4">${icon('quiz', 14)}${qCount} knowledge checks${tree.final ? ' + final' : ''}</span><span class="row gap-4">${icon('clock', 14)}${fmtMinutes(course.est_minutes || tree.minutes)}</span>
            <span class="pill pill-outline">${esc(course.level || 'All levels')}</span>
          </div>
          ${course.sme_review === 'pending' ? `<div class="banner warn mt-16">${icon('flag', 16)}<div><strong>Under review.</strong> This course is being reviewed by subject-matter experts and may be updated.</div></div>` : ''}
          <div class="section-title"><h2>Curriculum</h2><button class="link sm" data-act="expand">Expand all</button></div>
          <div class="card curriculum">${tree.modules.map((m, i) => {
            const mp = p.modules[i];
            return `<div class="mod" data-mod="${m.id}">
              <div class="mod-head" data-act="toggle"><span class="mod-num ${mp.complete ? 'done' : ''}">${mp.complete ? icon('check', 14) : i + 1}</span>
                <div class="grow"><strong>${esc(m.title)}</strong><div class="muted sm">${m.lessons.length} lesson${m.lessons.length === 1 ? '' : 's'}${m.quiz ? ' · knowledge check' : ''}</div></div>
                <span class="muted sm">${mp.lessonsDone}/${m.lessons.length}</span>${icon('down', 16, 'faint')}</div>
              <div class="mod-items ${i === 0 || (step && step.module && step.module.id === m.id) ? '' : 'hidden'}">
                ${m.lessons.map((l) => `<a class="item" href="#/learn/${course.id}/${l.id}"><span class="tick ${done.has(l.id) ? 'on' : ''}">${done.has(l.id) ? icon('check', 11) : ''}</span>${icon(lessonIcon(l.type), 15, 'faint')}<span class="grow truncate">${esc(l.title)}</span><span class="dur">${l.duration_min ? l.duration_min + ' min' : ''}</span></a>`).join('')}
                ${m.quiz ? `<a class="item" href="#/quiz/${m.quiz.id}"><span class="tick ${mp.quizPassed ? 'on' : ''}">${mp.quizPassed ? icon('check', 11) : ''}</span>${icon('quiz', 15, 'faint')}<span class="grow">Knowledge check</span><span class="dur">${repo.bestScore(me.id, m.quiz.id) !== null ? 'Best ' + repo.bestScore(me.id, m.quiz.id) + '%' : repo.questionsFor(m.quiz.id).length ? repo.questionsFor(m.quiz.id).length + ' questions' : ''}</span></a>` : ''}
              </div></div>`;
          }).join('')}
          ${tree.final ? `<div class="mod"><div class="mod-head" ${p.finalUnlocked || repo.isStaff() ? `onclick="location.hash='#/quiz/${tree.final.id}'"` : ''}>
            <span class="mod-num ${p.finalPassed ? 'done' : ''}">${p.finalPassed ? icon('check', 14) : icon(p.finalUnlocked ? 'award' : 'lock', 14)}</span>
            <div class="grow"><strong>Final assessment</strong><div class="muted sm">${p.finalUnlocked ? `Pass mark ${tree.final.passing_score}%${tree.final.max_attempts ? ` · ${tree.final.max_attempts} attempts` : ''}` : 'Unlocks when every module is complete'}</div></div>
            ${finalBest !== null ? `<span class="score ${scoreCls(finalBest)}">${finalBest}%</span>` : ''}</div></div>` : ''}
          </div>
        </div>
        <aside class="card card-pad side-card stack">
          ${IQM.covers.html(course, 'side-cover')}
          ${p.complete ? `<div class="row"><span class="pill pill-green">${icon('check', 12)}Completed</span>${cert ? `<span class="muted sm">${fmtDate(cert.issued_at)}</span>` : ''}</div>` : assign ? dueLabel(assign.due_date) : ''}
          <div><div class="row-between sm mb-8"><span class="muted">Your progress</span><strong>${p.percent}%</strong></div>${progressBar(p.percent, 'thick')}<div class="muted xs mt-8">${p.done} of ${p.units} items complete</div></div>
          <a class="btn btn-primary btn-lg btn-block" href="${stepHref(course.id, step) === '#/course/' + course.id ? `#/learn/${course.id}/${tree.lessonsFlat[0] ? tree.lessonsFlat[0].id : ''}` : stepHref(course.id, step)}">${icon(p.complete ? 'refresh' : 'play', 16)}${p.complete ? 'Review course' : p.done ? 'Resume' : 'Start course'}</a>
          ${cert ? `<a class="btn btn-secondary btn-block" href="#/certificate/${cert.id}">${icon('award', 16)}View certificate</a>` : ''}
          <div class="muted sm">${esc(course.description || '')}</div>
          <div class="muted xs">Version ${course.version || 1} · Updated ${fmtDate(course.updated_at)}</div>
        </aside>
      </div></div>`;
    bind(root, {
      toggle: (el) => el.nextElementSibling.classList.toggle('hidden'),
      expand: () => root.querySelectorAll('.mod-items').forEach((x) => x.classList.remove('hidden')),
    });
    assistant([course.id], course.title);
  };

  // ======================= Player =======================
  V.player = ({ root, setCrumbs, params }) => {
    const tree = repo.tree(params.courseId);
    if (!tree || !repo.canSeeCourse(tree.course)) { root.innerHTML = `<div class="page">${empty('lock', 'Course unavailable', '')}</div>`; return; }
    const lesson = tree.lessonsFlat.find((l) => l.id === params.lessonId) || tree.lessonsFlat[0];
    if (!lesson) { root.innerHTML = `<div class="page">${empty('text', 'No lessons yet', 'This course has no lessons.')}</div>`; return; }
    const { course } = tree; const me = repo.me; const staff = repo.isStaff();
    const mod = tree.modules.find((m) => m.id === lesson.module_id);
    setCrumbs([['Catalog', '#/catalog'], [course.title, `#/course/${course.id}`], [lesson.title]]);
    const done = repo.doneLessons(me.id); const p = repo.progress(me.id, course.id);
    // sequence: lessons + module quizzes + final
    const seq = []; tree.modules.forEach((m) => { m.lessons.forEach((l) => seq.push({ type: 'lesson', id: l.id })); if (m.quiz) seq.push({ type: 'quiz', id: m.quiz.id }); });
    if (tree.final) seq.push({ type: 'quiz', id: tree.final.id });
    const idx = seq.findIndex((s) => s.type === 'lesson' && s.id === lesson.id);
    const prev = seq[idx - 1], next = seq[idx + 1];
    const href = (s) => s ? (s.type === 'lesson' ? `#/learn/${course.id}/${s.id}` : `#/quiz/${s.id}`) : `#/course/${course.id}`;
    const asset = lesson.asset_id ? repo.get('content_assets', lesson.asset_id) : null;

    root.innerHTML = `<div class="player">
      <nav class="player-nav">
        <div class="head"><a class="muted sm row gap-4" href="#/course/${course.id}">${icon('left', 14)}Course overview</a><h3 class="mt-8">${esc(course.title)}</h3>
          <div class="row mt-8">${progressBar(p.percent)}<span class="sm muted">${p.percent}%</span></div></div>
        ${tree.modules.map((m, i) => `<div class="mod-title">${i + 1}. ${esc(m.title)}</div>
          ${m.lessons.map((l) => `<a class="item ${l.id === lesson.id ? 'on' : ''}" href="#/learn/${course.id}/${l.id}"><span class="tick ${done.has(l.id) ? 'on' : ''}">${done.has(l.id) ? icon('check', 11) : ''}</span><span class="grow truncate">${esc(l.title)}</span><span class="dur">${l.duration_min ? l.duration_min + 'm' : ''}</span></a>`).join('')}
          ${m.quiz ? `<a class="item" href="#/quiz/${m.quiz.id}"><span class="tick ${p.modules[i].quizPassed ? 'on' : ''}">${p.modules[i].quizPassed ? icon('check', 11) : ''}</span>${icon('quiz', 14, 'faint')}<span class="grow">Knowledge check</span></a>` : ''}`).join('')}
        ${tree.final ? `<div class="mod-title">Final</div><a class="item ${p.finalUnlocked || staff ? '' : 'locked'}" ${p.finalUnlocked || staff ? `href="#/quiz/${tree.final.id}"` : ''}><span class="tick ${p.finalPassed ? 'on' : ''}">${p.finalPassed ? icon('check', 11) : ''}</span>${icon(p.finalUnlocked ? 'award' : 'lock', 14, 'faint')}<span class="grow">Final assessment</span></a>` : ''}
        <div style="height:24px"></div>
      </nav>
      <article class="player-body">
        <div class="lesson-type">${icon(lessonIcon(lesson.type), 14)}${esc(lesson.type === 'text' ? 'Reading' : lesson.type)} · ${esc(mod ? mod.title : '')}</div>
        <h1 class="mt-8" style="font-size:28px">${esc(lesson.title)}</h1>
        ${lesson.duration_min ? `<div class="muted sm mt-8 row gap-4">${icon('clock', 13)}${lesson.duration_min} min</div>` : ''}
        <div id="lesson-media" class="mt-24"></div>
        <div class="prose mt-16">${md(lesson.body)}</div>
        <div class="player-foot">
          <a class="btn btn-ghost" href="${href(prev)}">${icon('left', 16)}${prev ? 'Previous' : 'Overview'}</a>
          ${staff ? `<a class="btn btn-primary" href="${href(next)}">Next${icon('right', 16)}</a>`
            : done.has(lesson.id) ? `<div class="row"><span class="pill pill-green">${icon('check', 12)}Completed</span><a class="btn btn-primary" href="${href(next)}">${next ? 'Next' : 'Finish'}${icon('right', 16)}</a></div>`
            : `<button class="btn btn-primary" data-act="complete">${icon('check', 16)}Mark complete${next ? ' & continue' : ''}</button>`}
        </div>
      </article></div>`;

    renderMedia(root.querySelector('#lesson-media'), lesson, asset);
    if (!staff) repo.touch(course.id, lesson.id).catch(() => {});
    bind(root, {
      complete: async (el) => {
        el.disabled = true;
        try {
          const cert = await repo.completeLesson(course.id, lesson.id);
          if (cert) celebrate(course, cert); else toast('Lesson complete');
          location.hash = href(next);
          if (!next) IQM.app.render();
        } catch (e) { toast(e.message, 'error'); el.disabled = false; }
      },
    });
    assistant([course.id], course.title);
  };

  async function renderMedia(el, lesson, asset) {
    const url = lesson.url;
    if (lesson.type === 'video') {
      const emb = toEmbedUrl(url);
      if (emb) { el.innerHTML = `<div class="media"><iframe src="${esc(emb)}" allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="${esc(lesson.title)}"></iframe></div>`; return; }
      const src = asset ? await repo.fileUrl(asset) : url;
      el.innerHTML = src ? `<div class="media"><video src="${esc(src)}" controls preload="metadata"></video></div>` : '<div class="banner warn">Video not available yet.</div>';
    } else if (lesson.type === 'pdf') {
      const src = asset ? await repo.fileUrl(asset) : url;
      el.innerHTML = src ? `<div class="row-between mb-8"><span class="muted sm row gap-4">${icon('pdf', 14)}${esc(asset ? asset.name : 'Document')}</span><a class="btn btn-sm btn-secondary" href="${esc(src)}" target="_blank" rel="noopener" download>${icon('download', 14)}Download</a></div><iframe class="doc-frame" src="${esc(src)}" title="${esc(lesson.title)}"></iframe>` : '<div class="banner warn">Document not available yet.</div>';
    } else if (lesson.type === 'slides') {
      const emb = toEmbedUrl(url);
      const src = asset ? await repo.fileUrl(asset) : url;
      if (emb) el.innerHTML = `<div class="media" style="background:var(--surface)"><iframe src="${esc(emb)}" allowfullscreen title="${esc(lesson.title)}"></iframe></div>`;
      else if (asset && /pdf/.test(asset.mime || '')) el.innerHTML = `<iframe class="doc-frame" src="${esc(src)}"></iframe>`;
      else el.innerHTML = src ? `<div class="card card-pad row-between"><div class="row">${icon('slides', 20)}<div><strong>${esc(asset ? asset.name : 'Presentation')}</strong><div class="muted sm">Opens in a new tab or downloads.</div></div></div><a class="btn btn-secondary" href="${esc(src)}" target="_blank" rel="noopener">${icon('external', 15)}Open</a></div>` : '';
    } else if (lesson.type === 'link' && url) {
      el.innerHTML = `<a class="card card-pad row-between" href="${esc(url)}" target="_blank" rel="noopener"><div class="row">${icon('link', 20)}<div><strong>External resource</strong><div class="muted sm truncate" style="max-width:520px">${esc(url)}</div></div></div>${icon('external', 16)}</a>`;
    }
  }

  function celebrate(course, cert) {
    modal({
      title: 'Course complete', size: 'sm',
      body: `<div style="text-align:center" class="stack"><div style="margin:4px auto">${icon('award', 44)}</div><h2>${esc(course.title)}</h2><p class="muted">You've completed every module and passed the final assessment. Your certificate is ready.</p></div>`,
      actions: [{ label: 'Close' }, { label: 'View certificate', kind: 'primary', onClick: () => { location.hash = `#/certificate/${cert.id}`; } }],
    });
  }

  // ======================= Quiz (learner) =======================
  V.quiz = ({ root, setCrumbs, params }) => {
    const a = repo.get('assessments', params.id);
    const course = a && repo.get('courses', a.course_id);
    if (!a || !course || !repo.canSeeCourse(course)) { root.innerHTML = `<div class="page">${empty('lock', 'Assessment unavailable', '')}</div>`; return; }
    const me = repo.me; const staff = repo.isStaff();
    const tree = repo.tree(course.id); const p = repo.progress(me.id, course.id);
    const mod = a.module_id ? repo.get('modules', a.module_id) : null;
    setCrumbs([['Catalog', '#/catalog'], [course.title, `#/course/${course.id}`], [a.kind === 'final' ? 'Final assessment' : 'Knowledge check']]);
    const attempts = repo.attemptsFor(me.id, a.id);
    const best = attempts.length ? Math.max(...attempts.map((x) => x.score)) : null;
    const passedAlready = attempts.some((x) => x.passed);
    const left = a.max_attempts ? Math.max(0, a.max_attempts - attempts.length) : Infinity;
    const locked = a.kind === 'final' && !p.finalUnlocked && !staff;
    const backHref = `#/course/${course.id}`;

    const intro = () => {
      const n = staff ? repo.questionsFor(a.id).length : null;
      root.innerHTML = `<div class="page"><div class="quiz-wrap" style="margin:0 auto">
        <div class="card card-pad stack">
          <div class="eyebrow">${a.kind === 'final' ? 'Final assessment' : 'Knowledge check'}${mod ? ' · ' + esc(mod.title) : ''}</div>
          <h1>${esc(a.title)}</h1>
          ${a.description ? `<p class="muted">${esc(a.description)}</p>` : ''}
          <div class="grid-3">
            <div class="stat"><div class="k">Pass mark</div><div class="v">${a.passing_score}%</div></div>
            <div class="stat"><div class="k">Attempts</div><div class="v">${a.max_attempts ? `${attempts.length}/${a.max_attempts}` : attempts.length}</div><div class="d">${a.max_attempts ? `${left} remaining` : 'Unlimited'}</div></div>
            <div class="stat"><div class="k">Best score</div><div class="v score ${scoreCls(best)}">${best === null ? '—' : best + '%'}</div></div>
          </div>
          ${locked ? `<div class="banner warn">${icon('lock', 16)}<div>Complete every module and knowledge check to unlock the final assessment.</div></div>` : ''}
          ${passedAlready ? `<div class="banner info">${icon('check', 16)}<div>You've passed this assessment. You can retake it to improve your score${a.max_attempts ? ' while attempts remain' : ''}.</div></div>` : ''}
          ${staff ? `<div class="banner info">${icon('eye', 16)}<div>Preview mode — correct answers are highlighted and nothing is recorded.</div></div>` : ''}
          <div class="row">
            <a class="btn btn-ghost" href="${backHref}">${icon('left', 16)}Back to course</a>
            <span class="grow"></span>
            ${staff ? `<button class="btn btn-primary" data-act="start">${icon('eye', 16)}Preview ${n} questions</button>`
              : `<button class="btn btn-primary" data-act="start" ${locked || left === 0 ? 'disabled' : ''}>${icon('play', 15)}${attempts.length ? 'Retake' : 'Start'}</button>`}
          </div>
        </div>
        ${attempts.length ? `<div class="section-title"><h2>Your attempts</h2></div><div class="card list">${attempts.slice().reverse().map((x, i) => `<div class="list-item"><span class="mod-num">${attempts.length - i}</span><div class="grow">${fmtDate(x.created_at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</div><span class="pill ${x.passed ? 'pill-green' : 'pill-red'}">${x.passed ? 'Passed' : 'Not passed'}</span><span class="score ${scoreCls(x.score)}" style="width:48px;text-align:right">${x.score}%</span></div>`).join('')}</div>` : ''}
      </div></div>`;
      bind(root, { start: () => take() });
    };

    const take = async () => {
      root.innerHTML = `<div class="page"><div class="empty">${icon('clock', 24)}<p>Loading questions…</p></div></div>`;
      let qs;
      try { qs = staff ? repo.questionsFor(a.id) : await repo.backend.learnerQuestions(a.id); }
      catch (e) { toast(e.message, 'error'); return intro(); }
      if (!qs.length) { root.innerHTML = `<div class="page">${empty('quiz', 'No questions yet', 'The course team has not added questions to this assessment.', `<a class="btn btn-secondary mt-8" href="${backHref}">Back to course</a>`)}</div>`; return; }
      if (a.shuffle) qs = qs.slice().sort(() => Math.random() - 0.5);
      const answers = {};
      root.innerHTML = `<div class="page"><div class="quiz-wrap" style="margin:0 auto">
        <div class="row-between mb-16"><div><div class="eyebrow">${a.kind === 'final' ? 'Final assessment' : 'Knowledge check'}</div><h2 class="mt-8">${esc(a.title)}</h2></div><span class="pill pill-outline" id="answered">0 / ${qs.length} answered</span></div>
        <form id="qform">${qs.map((q, i) => `<div class="card qcard" data-q="${q.id}">
          <div class="qnum">Question ${i + 1} of ${qs.length} · ${q.type === 'multi' ? 'Select all that apply' : 'Choose one'}</div>
          <div class="qprompt">${esc(q.prompt)}</div>
          ${q.options.map((o) => `<label class="opt ${staff && o.correct ? 'correct' : ''}"><input type="${q.type === 'multi' ? 'checkbox' : 'radio'}" name="${q.id}" value="${o.id}" ${staff ? 'disabled' : ''}><span>${esc(o.text)}</span>${staff && o.correct ? `<span class="why" style="color:var(--ok)">Correct</span>` : ''}</label>`).join('')}
          ${staff && q.explanation ? `<div class="explain">${esc(q.explanation)}</div>` : ''}
        </div>`).join('')}</form>
        <div class="row mt-24"><a class="btn btn-ghost" href="${backHref}">Cancel</a><span class="grow"></span>${staff ? `<a class="btn btn-secondary" href="#/studio/assessment/${a.id}">${icon('edit', 15)}Edit questions</a>` : `<button class="btn btn-primary btn-lg" data-act="submit">Submit answers</button>`}</div>
      </div></div>`;
      const form = root.querySelector('#qform');
      form.addEventListener('change', (e) => {
        const qid = e.target.name;
        answers[qid] = [...form.querySelectorAll(`input[name="${qid}"]:checked`)].map((x) => x.value);
        form.querySelectorAll(`input[name="${qid}"]`).forEach((x) => x.closest('.opt').classList.toggle('sel', x.checked));
        root.querySelector('#answered').textContent = `${Object.values(answers).filter((x) => x.length).length} / ${qs.length} answered`;
      });
      bind(root, {
        submit: async (el) => {
          const unanswered = qs.filter((q) => !(answers[q.id] || []).length).length;
          if (unanswered && !(await IQM.ui.confirm({ title: 'Submit with unanswered questions?', message: `${unanswered} question${unanswered === 1 ? ' is' : 's are'} unanswered and will be marked incorrect.`, confirmLabel: 'Submit anyway' }))) return;
          el.disabled = true; el.textContent = 'Scoring…';
          try { const r = await repo.submitAttempt(a.id, answers); results(qs, answers, r); }
          catch (e) { toast(e.message, 'error'); el.disabled = false; el.textContent = 'Submit answers'; }
        },
      });
    };

    const results = (qs, answers, r) => {
      const byQ = Object.fromEntries(r.results.map((x) => [x.question_id, x]));
      const C = 2 * Math.PI * 52;
      const nextStep = repo.nextStep(me.id, course.id);
      const remaining = a.max_attempts ? a.max_attempts - repo.attemptsFor(me.id, a.id).length : Infinity;
      root.innerHTML = `<div class="page"><div class="quiz-wrap" style="margin:0 auto">
        <div class="card result-hero">
          <div class="ring"><svg width="120" height="120"><circle cx="60" cy="60" r="52" fill="none" stroke="var(--sunken)" stroke-width="10"/><circle cx="60" cy="60" r="52" fill="none" stroke="${r.passed ? 'var(--teal)' : 'var(--coral)'}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - r.score / 100)}"/></svg><div class="val">${r.score}%</div></div>
          <h2>${r.passed ? 'Passed — nice work' : 'Not quite there yet'}</h2>
          <p class="muted mt-8">${r.results.filter((x) => x.correct).length} of ${r.results.length} correct · pass mark ${a.passing_score}%</p>
          <div class="row mt-16" style="justify-content:center">
            ${!r.passed && remaining > 0 ? `<button class="btn btn-secondary" data-act="retry">${icon('refresh', 15)}Try again${Number.isFinite(remaining) ? ` (${remaining} left)` : ''}</button>` : ''}
            ${r.courseCompleted ? `<a class="btn btn-primary" href="#/certificate/${r.courseCompleted.id}">${icon('award', 15)}View certificate</a>`
              : `<a class="btn btn-primary" href="${nextStep ? (nextStep.type === 'lesson' ? `#/learn/${course.id}/${nextStep.id}` : `#/quiz/${nextStep.id}`) : backHref}">${nextStep ? 'Continue' : 'Back to course'}${icon('right', 15)}</a>`}
          </div>
        </div>
        <div class="section-title"><h2>Review your answers</h2></div>
        ${qs.map((q, i) => { const x = byQ[q.id] || { correct_option_ids: [], chosen: [] }; return `<div class="card qcard">
          <div class="row-between"><div class="qnum">Question ${i + 1}</div><span class="pill ${x.correct ? 'pill-green' : 'pill-red'}">${x.correct ? 'Correct' : 'Incorrect'}</span></div>
          <div class="qprompt">${esc(q.prompt)}</div>
          ${q.options.map((o) => { const ok = x.correct_option_ids.includes(o.id); const ch = (answers[q.id] || []).includes(o.id);
            return `<div class="opt ${ok ? 'correct' : ch ? 'wrong' : ''}">${icon(ok ? 'check' : ch ? 'x' : 'right', 15, ok ? '' : 'faint')}<span>${esc(o.text)}</span>${ch ? `<span class="why muted">Your answer</span>` : ''}</div>`; }).join('')}
          ${x.explanation ? `<div class="explain">${icon('sparkles', 13)} ${esc(x.explanation)}</div>` : ''}
        </div>`; }).join('')}
      </div></div>`;
      bind(root, { retry: () => take() });
      if (r.courseCompleted) celebrate(course, r.courseCompleted);
    };

    intro();
  };

  // ======================= Certificates =======================
  function certHtml(cert, extra = '') {
    const c = repo.get('courses', cert.course_id); const path = c && repo.get('learning_paths', c.path_id);
        return `<div class="cert ${extra}">
      <svg class="bars" viewBox="0 0 200 400" preserveAspectRatio="none" aria-hidden="true"><path d="M90 0h60L60 400H0z" fill="#FF5959"/><path d="M160 0h40v40L110 400H70z" fill="#FFA400"/><path d="M200 120v280h-60z" fill="#3FD5AE"/></svg>
      <img class="logo" src="assets/iqm-logo.png" alt="IQM">
      <div class="ttl">Certificate of completion</div>
      <div class="who">${esc(repo.userName(cert.user_id))}</div>
      <div class="what">has successfully completed <b>${esc(c ? c.title : 'a course')}</b>${path ? ` in the <b>${esc(path.title)}</b> learning path` : ''} at IQM Academy.</div>
      <div class="foot"><div>Issued<b>${fmtDate(cert.issued_at, { month: 'long', day: 'numeric', year: 'numeric' })}</b></div><div>Credential ID<b>${esc(cert.credential_code)}</b></div><div>Learning path<b>${esc(path ? path.title : '—')}</b></div></div>
    </div>`;
  }

  V.certificates = ({ root, setCrumbs }) => {
    setCrumbs([['Certificates']]);
    const certs = repo.t('certificates').filter((c) => c.user_id === repo.me.id).sort((a, b) => b.issued_at.localeCompare(a.issued_at));
    root.innerHTML = `<div class="page"><div class="page-head"><div><h1>Certificates</h1><p class="muted">Earned by completing every module and passing the final assessment.</p></div></div>
      ${certs.length ? `<div class="cert-list">${certs.map((c) => `<a href="#/certificate/${c.id}">${certHtml(c, 'cert-mini')}</a>`).join('')}</div>`
        : `<div class="card">${empty('award', 'No certificates yet', 'Complete a course to earn your first certificate.', '<a class="btn btn-secondary mt-8" href="#/catalog">Browse courses</a>')}</div>`}</div>`;
  };

  V.certificate = ({ root, setCrumbs, params }) => {
    const cert = repo.get('certificates', params.id);
    if (!cert || (cert.user_id !== repo.me.id && !repo.isAdmin())) { root.innerHTML = `<div class="page">${empty('lock', 'Certificate not found', '')}</div>`; return; }
    setCrumbs([['Certificates', '#/certificates'], [repo.get('courses', cert.course_id)?.title || 'Certificate']]);
    root.innerHTML = `<div class="page" style="max-width:980px">
      <div class="row-between mb-16"><a class="btn btn-ghost" href="#/certificates">${icon('left', 16)}All certificates</a>
      <button class="btn btn-primary" data-act="print">${icon('printer', 16)}Download PDF</button></div>
      ${certHtml(cert, 'print-area')}
      <p class="muted sm mt-16">Tip: choose “Save as PDF” in the print dialog. Credential ${esc(cert.credential_code)} can be verified by an IQM Academy administrator.</p></div>`;
    bind(root, { print: () => window.print() });
  };


  // ======================= Learning profile (activity heat map) =======================
  V.profile = ({ root, setCrumbs, params }) => {
    const u = params.id ? repo.get('profiles', params.id) : repo.me;
    if (!u) { root.innerHTML = `<div class="page">${empty('alert', 'Profile not found', '')}</div>`; return; }
    const self = u.id === repo.me.id;
    setCrumbs(self ? [['My profile']] : [['Users & teams', '#/admin/users'], [u.full_name]]);
    const act = IQM.activity.forUser(u.id);
    const certs = repo.t('certificates').filter((c) => c.user_id === u.id);
    const atts = repo.t('attempts').filter((a) => a.user_id === u.id);
    const best = {}; atts.forEach((a) => { best[a.assessment_id] = Math.max(best[a.assessment_id] || 0, a.score); });
    const avgScore = Object.values(best).length ? Math.round(Object.values(best).reduce((a, b) => a + b, 0) / Object.values(best).length) : null;
    const lessons = repo.t('progress').filter((p) => p.user_id === u.id);
    const courseIds = [...new Set([...repo.t('enrollments').filter((e) => e.user_id === u.id).map((e) => e.course_id)])];
    const roleLabel = { admin: 'Administrator', editor: 'Content editor', learner: 'Learner' }[u.role];
    const recent = [
      ...lessons.map((p) => ({ t: p.completed_at, ic: 'check', html: `Completed <strong>${esc(repo.get('lessons', p.lesson_id)?.title || 'a lesson')}</strong>` })),
      ...atts.map((a) => ({ t: a.created_at, ic: a.passed ? 'award' : 'quiz', html: `Scored <span class="score ${a.score >= 80 ? 'good' : a.score >= 60 ? 'mid' : 'bad'}">${a.score}%</span> on ${esc(repo.get('assessments', a.assessment_id)?.title || 'an assessment')}` })),
      ...certs.map((c) => ({ t: c.issued_at, ic: 'award', html: `Earned a certificate in <strong>${esc(repo.get('courses', c.course_id)?.title || '')}</strong>` })),
    ].sort((a, b) => b.t.localeCompare(a.t)).slice(0, 8);

    root.innerHTML = `<div class="page">
      <div class="profile-hero card">
        <div class="ph-glow"></div>
        <div class="row gap-16" style="position:relative">${IQM.ui.avatar(u.full_name, 72)}
          <div class="grow"><div class="eyebrow">${esc(roleLabel)}</div><h1 class="mt-8">${esc(u.full_name)}</h1><p class="muted mt-8">${esc(u.title || '')}${u.title ? ' · ' : ''}${esc(repo.teamName(u.team_id))} · ${esc(u.email)}</p></div>
          <div class="ph-streak" id="streak"></div>
        </div>
      </div>
      <div class="stats mt-16">
        <div class="stat"><div class="k">${icon('clock', 14)}Minutes learned (year)</div><div class="v" id="tot">—</div><div class="d">From lessons and assessments</div></div>
        <div class="stat"><div class="k">${icon('check', 14)}Lessons completed</div><div class="v" data-count="${lessons.length}">${lessons.length}</div><div class="d">${courseIds.length} course${courseIds.length === 1 ? '' : 's'} started</div></div>
        <div class="stat"><div class="k">${icon('target', 14)}Average score</div><div class="v ${avgScore === null ? '' : 'score ' + (avgScore >= 80 ? 'good' : avgScore >= 60 ? 'mid' : 'bad')}">${avgScore === null ? '—' : avgScore + '%'}</div><div class="d">Best attempt per assessment</div></div>
        <div class="stat"><div class="k">${icon('award', 14)}Certificates</div><div class="v" data-count="${certs.length}">${certs.length}</div><div class="d">${certs.length ? 'Latest ' + fmtDate(certs.map((c) => c.issued_at).sort().pop()) : 'None yet'}</div></div>
      </div>
      <div class="section-title"><h2>Learning activity</h2><span class="muted sm">Minutes spent learning each day — darker green means more time</span></div>
      <div id="sky"></div>
      <div class="grid-2 mt-24" style="align-items:start">
        <div class="card"><div class="card-head"><h3>Courses</h3></div><div class="list">${courseIds.map((cid) => { const c = repo.get('courses', cid); if (!c) return ''; const p = repo.progress(u.id, cid);
          return `<a class="list-item" href="#/course/${cid}"><span class="mod-num ${p.complete ? 'done' : ''}">${p.complete ? icon('check', 14) : icon('book', 14)}</span><div class="grow"><strong>${esc(c.title)}</strong><div class="row mt-8">${progressBar(p.percent)}<span class="xs muted">${p.percent}%</span></div></div></a>`; }).join('') || `<div class="muted sm" style="padding:16px 20px">No courses started yet.</div>`}</div></div>
        <div class="card"><div class="card-head"><h3>Recent activity</h3></div><div class="list">${recent.map((e) => `<div class="list-item" style="padding:11px 20px"><span class="act-ic">${icon(e.ic, 14)}</span><div class="grow sm">${e.html}</div><span class="muted xs">${relTime(e.t)}</span></div>`).join('') || `<div class="muted sm" style="padding:16px 20px">Nothing yet — start a course to build your streak.</div>`}</div></div>
      </div></div>`;
    const sky = IQM.skyline(root.querySelector('#sky'), { data: act.days, unit: 'minute', defaultView: '2d', palette: 'github',
      footnote: 'Minutes are counted from completed lessons (their duration) and assessment attempts.' });
    const tot = root.querySelector('#tot'); tot.dataset.count = sky.stats.total; IQM.ui.countUp(root);
    const cs = sky.stats.current.days;
    root.querySelector('#streak').innerHTML = `<span class="flame ${cs ? 'on' : ''}">${icon('flame', 22)}</span><div><b>${cs}</b><span>day streak</span><small>Best ${sky.stats.longest.days} days</small></div>`;
  };

  // ======================= Course assistant (P1) =======================
  function assistant(courseIds, title) {
    const fab = document.createElement('button');
    fab.className = 'btn btn-primary assist-fab';
    fab.innerHTML = `${icon('chat', 16)}Ask about this course`;
    const dr = document.createElement('aside');
    dr.className = 'drawer'; dr.setAttribute('aria-label', 'Course assistant');
    dr.innerHTML = `<div class="drawer-head"><div><strong>Course assistant</strong><div class="muted xs">Answers only from approved material in ${esc(title)}</div></div><button class="icon-btn" data-x>${icon('x', 18)}</button></div>
      <div class="drawer-body" id="chat"><div class="msg bot">Hi! Ask me anything covered in this course — for example “What is GOTV?” or “When should I recommend managed service?”. I'll point you to the lesson it comes from.</div></div>
      <form class="drawer-foot"><input class="input" placeholder="Ask a question…" aria-label="Question"><button class="btn btn-primary" aria-label="Send">${icon('send', 15)}</button></form>`;
    document.body.append(fab, dr);
    fab.onclick = () => { dr.classList.add('open'); dr.querySelector('input').focus(); };
    dr.querySelector('[data-x]').onclick = () => dr.classList.remove('open');
    const chat = dr.querySelector('#chat');
    dr.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = dr.querySelector('input'); const qtext = input.value.trim(); if (!qtext) return;
      input.value = '';
      chat.insertAdjacentHTML('beforeend', `<div class="msg user">${esc(qtext)}</div><div class="msg bot" id="pending">Searching course material…</div>`);
      chat.scrollTop = chat.scrollHeight;
      const res = await IQM.ai.answer(qtext, courseIds);
      const pend = chat.querySelector('#pending'); pend.removeAttribute('id');
      const uniq = [...new Map(res.sources.map((s) => [s.lessonId, s])).values()].slice(0, 3);
      pend.innerHTML = `${res.extractive ? '<div class="muted xs mb-8">Most relevant passage:</div>' : ''}${esc(res.text)}
        ${uniq.length ? `<div class="src"><span class="muted">Sources</span>${uniq.map((s) => `<a href="#/learn/${s.courseId}/${s.lessonId}">${icon('text', 12)} ${esc(s.title)}</a>`).join('')}</div>` : ''}`;
      chat.scrollTop = chat.scrollHeight;
    });
  }

  V._pct = pct;
})(window);
