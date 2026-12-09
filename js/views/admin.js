/* IQM Academy — administrator: dashboard, users & teams, assignments, reports & knowledge gaps. */
(function (global) {
  'use strict';
  const IQM = global.IQM;
  const { esc, fmtDate, relTime, pct, toCsv, downloadText, nowIso } = IQM.util;
  const { icon, bind, empty, toast, modal, confirm, formData, progressBar, avatar, statusPill } = IQM.ui;
  const repo = IQM.repo;
  const V = (IQM.views = IQM.views || {});
  const scoreCls = (s) => (s === null || s === undefined ? 'faint' : s >= 80 ? 'good' : s >= 60 ? 'mid' : 'bad');
  const scoreTxt = (s) => (s === null || s === undefined ? '—' : `${s}%`);
  const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  const isOverdue = (d) => d && new Date(d + 'T23:59:59') < new Date();

  /** Every learner × course pair that is assigned or started, with status. */
  function pairs() {
    const out = [];
    repo.learners().forEach((u) => {
      const assigned = new Map(repo.assignmentsFor(u).map((a) => [a.course.id, a]));
      const ids = new Set([...assigned.keys(), ...repo.t('enrollments').filter((e) => e.user_id === u.id).map((e) => e.course_id)]);
      ids.forEach((cid) => {
        const c = repo.get('courses', cid); if (!c) return;
        const p = repo.progress(u.id, cid); const e = repo.enrollment(u.id, cid); const a = assigned.get(cid);
        const tree = repo.tree(cid);
        const finalBest = tree.final ? repo.bestScore(u.id, tree.final.id) : null;
        const ids2 = repo.t('assessments').filter((x) => x.course_id === cid).map((x) => x.id);
        const attempts = repo.t('attempts').filter((x) => x.user_id === u.id && ids2.includes(x.assessment_id));
        const status = p.complete ? 'Completed' : a && isOverdue(a.due_date) ? 'Overdue' : p.done || e ? 'In progress' : 'Not started';
        out.push({ u, c, p, e, a, due: a && a.due_date, finalBest, attempts: attempts.length, status, last: (e && e.last_activity_at) || null });
      });
    });
    return out;
  }
  const statusBadge = (s) => `<span class="pill ${{ Completed: 'pill-green', Overdue: 'pill-red', 'In progress': 'pill-amber', 'Not started': 'pill-gray' }[s]}">${s}</span>`;

  function hbars(rows, color = 'var(--teal)') {
    return rows.length ? rows.map((r) => `<div class="hbar"><span class="truncate" title="${esc(r.label)}">${esc(r.label)}</span><div class="track"><span style="width:${r.value}%;background:${r.color || color}"></span></div><span class="num sm"><strong>${r.value}%</strong></span></div>`).join('') : '<p class="muted sm">No data yet.</p>';
  }


  // ---------- Analytics bento data (all derived from the same tables as the reports) ----------
  function bentoData(P) {
    const DAY = 86400000, now = Date.now();
    const pctD = (a, b) => (b ? (((a - b) / b) * 100 >= 0 ? '+' : '-') + Math.abs(((a - b) / b) * 100).toFixed(1) + '%' : a ? '+100%' : '');
    const sum = (a) => a.reduce((x, y) => x + y.value, 0);
    const learners = repo.learners();
    // A — learning minutes per day
    const s60 = IQM.activity.orgSeries(60);
    const cur = s60.slice(30), prev = s60.slice(0, 30);
    const activeLearners = new Set(repo.t('progress').filter((p) => now - new Date(p.completed_at) < 30 * DAY).map((p) => p.user_id)).size;
    const trend = { label: 'Learning minutes', value: sum(cur), delta: pctD(sum(cur), sum(prev)), unit: 'min', tipLabel: 'Learning',
      note: `${activeLearners} of ${learners.length} learners active · 30 days`, caption: 'Minutes per day · last 30 days',
      series: cur.map((x) => ({ label: fmtDate(x.date + 'T12:00:00', { month: 'short', day: 'numeric' }), value: x.value })), colors: ['#64CEFB', '#3FD5AE'] };
    // B — learning events by hour of day (lessons above the line, assessments below)
    const bell = (x, m, sd) => Math.exp(-(((x - m) / sd) ** 2) / 2);
    const hourly = (rows, field, k) => {
      const lo = now - (k + 1) * 30 * DAY, hi = now - k * 30 * DAY, h = new Array(24).fill(0);
      rows.forEach((r) => { const t = new Date(r[field]).getTime(); if (t > lo && t <= hi) h[new Date(t).getHours()]++; });
      const sm = Array.from({ length: 25 }, (_, i) => h.reduce((a, v, j) => { const d = Math.min(Math.abs(i - j), 24 - Math.abs(i - j)); return a + v * bell(d, 0, 1.3); }, 0));
      if (repo.mode === 'demo') { const mins = sum(s60.slice(k ? 0 : 30, k ? 30 : 60)) * (k === 2 ? 0.6 : 1); sm.forEach((v, i) => { sm[i] = v + (field === 'completed_at' ? (bell(i, 11, 2.6) + bell(i, 15.5, 2.2) * 0.8) * mins / 90 : (bell(i, 16.5, 2.2) + bell(i, 10, 1.6) * 0.4) * mins / 160); }); }
      return sm.map((v) => Math.round(v * 10) / 10);
    };
    const up = [0, 1, 2].map((k) => hourly(repo.t('progress'), 'completed_at', k));
    const down = [0, 1, 2].map((k) => hourly(repo.t('attempts'), 'created_at', k));
    const evNow = repo.t('progress').filter((p) => now - new Date(p.completed_at) < 30 * DAY).length + repo.t('attempts').filter((a) => now - new Date(a.created_at) < 30 * DAY).length;
    const evPrev = repo.t('progress').filter((p) => { const d = now - new Date(p.completed_at); return d >= 30 * DAY && d < 60 * DAY; }).length + repo.t('attempts').filter((a) => { const d = now - new Date(a.created_at); return d >= 30 * DAY && d < 60 * DAY; }).length;
    const waves = { label: 'Learning events', value: evNow, delta: pctD(evNow, evPrev), note: 'By hour of day · last 30 days', up, down,
      labels: { up: 'Lessons completed', down: 'Assessments taken', prior: 'Prior periods', current: 'last 30 days' }, colors: { up: ['#3FD5AE', '#64CEFB'], down: ['#FFA400', '#FF5959'] } };
    // C — completions treemap by module, grouped by learning path
    const paths = repo.paths();
    const short = (t) => t.replace(/ Fundamentals$/, '').replace('IQM GTM & Sales Operations', 'GTM & Sales Ops');
    const groups = paths.map((p) => ({ id: p.id, name: short(p.title), color: p.color, ink: 'dark' }));
    const inWin = (iso, days, offset = 0) => { const d = now - new Date(iso).getTime(); return d >= offset * DAY && d < (offset + days) * DAY; };
    const lessonMod = new Map(repo.t('lessons').map((l) => [l.id, l.module_id]));
    const count = (pred) => repo.t('progress').filter(pred).length;
    const items = repo.t('modules').map((m) => { const c = repo.get('courses', m.course_id); const ps = repo.t('progress').filter((p) => lessonMod.get(p.lesson_id) === m.id);
      return { name: m.title, group: c ? c.path_id : '', values: [ps.filter((p) => inWin(p.completed_at, 7)).length, ps.filter((p) => inWin(p.completed_at, 30)).length, ps.length] }; }).filter((i) => groups.some((g) => g.id === i.group));
    const w7 = count((p) => inWin(p.completed_at, 7)), w7p = count((p) => inWin(p.completed_at, 7, 7));
    const w30 = count((p) => inWin(p.completed_at, 30)), w30p = count((p) => inWin(p.completed_at, 30, 30));
    const teamRow = (t) => { const ids = new Set(repo.t('profiles').filter((u) => u.team_id === t.id).map((u) => u.id)); const ps = repo.t('progress').filter((p) => ids.has(p.user_id));
      return { label: t.name, values: [ps.filter((p) => inWin(p.completed_at, 7)).length, ps.filter((p) => inWin(p.completed_at, 30)).length, ps.length].map(String), n: ps.length }; };
    const treemapD = { title: 'Lesson completions by module', unit: 'completions', groups, items,
      periods: [{ label: 'Last 7 days', total: w7, delta: pctD(w7, w7p), compare: `vs ${w7p} the week before` }, { label: 'Last 30 days', total: w30, delta: pctD(w30, w30p), compare: `vs ${w30p} the month before` }, { label: 'All time', total: repo.t('progress').length, delta: '', compare: 'since the pilot launched' }],
      table: { columns: ['Team', '7 days', '30 days', 'All time'], rows: repo.t('teams').map(teamRow).sort((a, b) => b.n - a.n).slice(0, 4) } };
    // D — module mastery radar per course
    const segments = repo.t('courses').filter((c) => c.status === 'published').map((c) => {
      const tree = repo.tree(c.id); if (!tree || tree.modules.length < 3) return null;
      const xs = P.filter((x) => x.c.id === c.id);
      const values = tree.modules.map((m, i) => pct(xs.filter((x) => x.p.modules[i] && x.p.modules[i].complete).length, xs.length));
      const fin = tree.final ? repo.t('attempts').filter((a) => a.assessment_id === tree.final.id) : [];
      const certs = repo.t('certificates').filter((x) => x.course_id === c.id).length;
      const rows = repo.t('teams').map((t) => { const ts = xs.filter((x) => x.u.team_id === t.id); return { label: t.name, n: ts.length, v: pct(ts.filter((x) => x.p.complete).length, ts.length) }; }).filter((r) => r.n).sort((a, b) => b.v - a.v).slice(0, 3).map((r) => ({ label: r.label, value: r.v + '% complete' }));
      return { label: short(repo.get('learning_paths', c.path_id)?.title || c.title).split(' ')[0], course: c.title, values, axisFull: tree.modules.map((m, i) => `M${i + 1} · ${m.title}`),
        stats: [{ label: 'Avg final score', value: avg(fin.map((a) => a.score)) || 0, suffix: '%', delta: '', note: `${fin.length} attempts` }, { label: 'Certificates', value: certs, delta: '', note: `${pct(xs.filter((x) => x.p.complete).length, xs.length)}% completion` }],
        rows: rows.length ? rows : [{ label: 'No enrolments yet', value: '—' }] };
    }).filter(Boolean);
    const maxN = Math.max(3, ...segments.map((s) => s.values.length));
    const radarD = { title: 'Module mastery', axis: Array.from({ length: maxN }, (_, i) => 'M' + (i + 1)), segments, color: '#3FD5AE', valueLabel: 'Learners completed', valueSuffix: '%' };
    radarD.axisFull = segments.map((s) => s.axisFull);
    return { trend, waves, treemap: treemapD, radar: radarD };
  }

  // ======================= Dashboard =======================
  V.adminHome = ({ root, setCrumbs }) => {
    setCrumbs([['Dashboard']]);
    const P = pairs(); const learners = repo.learners();
    const assignedPairs = P.filter((x) => x.a);
    const completion = pct(assignedPairs.filter((x) => x.p.complete).length, assignedPairs.length);
    const best = {}; repo.t('attempts').forEach((x) => { const k = x.user_id + x.assessment_id; best[k] = Math.max(best[k] || 0, x.score); });
    const avgScore = avg(Object.values(best));
    const overdue = P.filter((x) => x.status === 'Overdue');
    const active7 = new Set(repo.t('enrollments').filter((e) => e.last_activity_at && Date.now() - new Date(e.last_activity_at) < 7 * 86400000).map((e) => e.user_id)).size;
    const byTeam = repo.t('teams').map((t) => { const xs = assignedPairs.filter((x) => x.u.team_id === t.id); return { label: t.name, value: pct(xs.filter((x) => x.p.complete).length, xs.length), n: xs.length, color: t.color }; }).filter((x) => x.n);
    const byCourse = repo.t('courses').filter((c) => c.status === 'published').map((c) => { const xs = P.filter((x) => x.c.id === c.id); const path = repo.get('learning_paths', c.path_id); return { label: c.title, value: pct(xs.filter((x) => x.p.complete).length, xs.length), n: xs.length, color: path && path.color }; });
    const review = repo.t('courses').filter((c) => c.status === 'in_review');
    const events = [
      ...repo.t('certificates').map((c) => ({ t: c.issued_at, html: `${avatar(repo.userName(c.user_id), 28)}<div class="grow"><strong>${esc(repo.userName(c.user_id))}</strong> completed <strong>${esc(repo.get('courses', c.course_id)?.title || '')}</strong></div>`, ic: 'award' })),
      ...repo.t('attempts').map((x) => { const a = repo.get('assessments', x.assessment_id); return { t: x.created_at, html: `${avatar(repo.userName(x.user_id), 28)}<div class="grow"><strong>${esc(repo.userName(x.user_id))}</strong> scored <span class="score ${scoreCls(x.score)}">${x.score}%</span> on ${esc(a ? (a.kind === 'final' ? 'the final of ' + (repo.get('courses', a.course_id)?.title || '') : a.title) : 'an assessment')}</div>` }; }),
    ].sort((a, b) => (b.t || '').localeCompare(a.t || '')).slice(0, 8);

    root.innerHTML = `<div class="page">
      <div class="page-head"><div><h1>Dashboard</h1><p class="muted">Training completion and knowledge across IQM teams.</p></div>
        <div class="row"><a class="btn btn-secondary" href="#/admin/assignments">${icon('assign', 16)}Assign training</a><a class="btn btn-primary" href="#/studio">${icon('plus', 16)}Create course</a></div></div>
      <div class="stats">
        <div class="stat"><div class="k">${icon('users', 14)}Learners</div><div class="v" data-count="${learners.length}">${learners.length}</div><div class="d">${active7} active in the last 7 days</div></div>
        <div class="stat"><div class="k">${icon('check', 14)}Assigned completion</div><div class="v" data-count="${completion}" data-suffix="%">${completion}%</div><div class="d">${assignedPairs.filter((x) => x.p.complete).length} of ${assignedPairs.length} assignments</div></div>
        <div class="stat"><div class="k">${icon('target', 14)}Average score</div><div class="v score ${scoreCls(avgScore)}">${scoreTxt(avgScore)}</div><div class="d">Best attempt per learner & assessment</div></div>
        <div class="stat"><div class="k">${icon('alert', 14)}Overdue</div><div class="v" style="color:${overdue.length ? 'var(--err)' : 'inherit'}">${overdue.length}</div><div class="d">${repo.t('certificates').length} certificates issued</div></div>
      </div>
      <div class="section-title"><h2>Learning analytics</h2><span class="muted sm">Last 30 days</span></div>
      <div id="bento"></div>
      ${review.length ? `<div class="banner warn mt-16">${icon('flag', 16)}<div class="grow"><strong>${review.length} course${review.length === 1 ? '' : 's'} awaiting your review:</strong> ${review.map((c) => `<a class="link" href="#/studio/course/${c.id}">${esc(c.title)}</a>`).join(', ')}</div></div>` : ''}
      <div class="grid-2 mt-16" style="align-items:start">
        <div class="card"><div class="card-head"><h3>Completion by team</h3><a class="link sm" href="#/admin/reports?tab=teams">Details</a></div><div class="card-pad">${hbars(byTeam)}</div></div>
        <div class="card"><div class="card-head"><h3>Completion by course</h3><a class="link sm" href="#/admin/reports?tab=courses">Details</a></div><div class="card-pad">${hbars(byCourse)}</div></div>
      </div>
      <div class="grid-2 mt-16" style="align-items:start">
        <div class="card"><div class="card-head"><h3>Overdue training</h3><span class="muted sm">${overdue.length}</span></div>
          <div class="list">${overdue.slice(0, 6).map((x) => `<div class="list-item">${avatar(x.u.full_name, 30)}<div class="grow"><strong>${esc(x.u.full_name)}</strong><div class="muted xs">${esc(x.c.title)} · due ${fmtDate(x.due)}</div></div><span class="sm muted">${x.p.percent}%</span></div>`).join('') || `<div class="muted sm" style="padding:16px 20px">${icon('check', 14)} Nobody is overdue.</div>`}</div></div>
        <div class="card"><div class="card-head"><h3>Recent activity</h3></div>
          <div class="list">${events.map((e) => `<div class="list-item" style="padding:10px 20px">${e.html}<span class="muted xs">${relTime(e.t)}</span></div>`).join('') || `<div class="muted sm" style="padding:16px 20px">No activity yet.</div>`}</div></div>
      </div>
    </div>`;
    const segs = bentoData(P);
    if (segs.radar.segments.length) IQM.bento(root.querySelector('#bento'), segs); else root.querySelector('#bento').remove();
  };

  // ======================= Users & teams =======================
  V.users = ({ root, setCrumbs, query }) => {
    setCrumbs([['Users & teams']]);
    let tab = query.get('tab') || 'users'; let q = ''; let teamF = 'all';
    const draw = () => {
      const users = repo.t('profiles').filter((u) => (teamF === 'all' || u.team_id === teamF) && (!q || `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase())))
        .sort((a, b) => a.full_name.localeCompare(b.full_name));
      root.innerHTML = `<div class="page">
        <div class="page-head"><div><h1>Users & teams</h1><p class="muted">Manage roles, business-unit teams and access.</p></div>
          ${tab === 'users' ? `<button class="btn btn-primary" data-act="addUser">${icon('plus', 16)}Add user</button>` : `<button class="btn btn-primary" data-act="addTeam">${icon('plus', 16)}New team</button>`}</div>
        <div class="tabs"><button data-act="tab" data-t="users" class="${tab === 'users' ? 'on' : ''}">Users (${repo.t('profiles').length})</button><button data-act="tab" data-t="teams" class="${tab === 'teams' ? 'on' : ''}">Teams (${repo.t('teams').length})</button></div>
        ${tab === 'users' ? `
        <div class="row mb-16 wrap"><div class="search" style="margin:0;width:300px"><span class="i">${icon('search', 16)}</span><input class="input" id="uq" placeholder="Search name or email" value="${esc(q)}"></div>
          <select class="select" id="uteam" style="width:200px"><option value="all">All teams</option>${repo.t('teams').map((t) => `<option value="${t.id}" ${teamF === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div>
        <div class="card table-wrap"><table class="table"><thead><tr><th>User</th><th>Role</th><th>Team</th><th class="num">Completed</th><th>Last active</th><th></th></tr></thead><tbody>
          ${users.map((u) => { const done = repo.t('certificates').filter((c) => c.user_id === u.id).length; const last = repo.t('enrollments').filter((e) => e.user_id === u.id).map((e) => e.last_activity_at).sort().pop();
            const self = u.id === repo.me.id;
            return `<tr style="${u.deactivated ? 'opacity:.5' : ''}"><td><div class="row">${avatar(u.full_name, 32)}<div><strong>${esc(u.full_name)}</strong>${self ? ' <span class="pill pill-outline xs">You</span>' : ''}${u.deactivated ? ' <span class="pill pill-red xs">Deactivated</span>' : ''}<div class="muted xs">${esc(u.email)}${u.title ? ' · ' + esc(u.title) : ''}</div></div></div></td>
            <td><select class="select" data-role="${u.id}" style="width:160px;height:32px" ${self ? 'disabled title="You cannot change your own role"' : ''}>${['learner', 'editor', 'admin'].map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${{ learner: 'Learner', editor: 'Content editor', admin: 'Administrator' }[r]}</option>`).join('')}</select></td>
            <td><select class="select" data-team="${u.id}" style="width:170px;height:32px"><option value="">No team</option>${repo.t('teams').map((t) => `<option value="${t.id}" ${u.team_id === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></td>
            <td class="num">${done}</td><td class="muted sm">${last ? relTime(last) : 'Never'}</td>
            <td class="num"><div class="row" style="justify-content:flex-end"><button class="btn btn-sm btn-ghost" data-act="learner" data-id="${u.id}">${icon('chart', 14)}Progress</button>
            ${self ? '' : `<button class="icon-btn" data-act="toggleActive" data-id="${u.id}" title="${u.deactivated ? 'Reactivate' : 'Deactivate'}">${icon(u.deactivated ? 'refresh' : 'lock', 15)}</button>`}</div></td></tr>`; }).join('')}
        </tbody></table>${!users.length ? empty('users', 'No users match', '') : ''}</div>`
        : `<div class="card list">${repo.t('teams').map((t) => { const n = repo.t('profiles').filter((u) => u.team_id === t.id).length; return `<div class="list-item"><span style="width:10px;height:26px;background:${t.color};transform:skewX(-20deg);border-radius:2px"></span><div class="grow"><strong>${esc(t.name)}</strong><div class="muted xs">${n} member${n === 1 ? '' : 's'}</div></div>
          <button class="icon-btn" data-act="editTeam" data-id="${t.id}">${icon('edit', 15)}</button><button class="icon-btn danger" data-act="delTeam" data-id="${t.id}">${icon('trash', 15)}</button></div>`; }).join('') || empty('users', 'No teams', 'Create teams for each business unit.')}</div>`}
      </div>`;
      const uq = root.querySelector('#uq'); if (uq) uq.addEventListener('input', IQM.util.debounce(() => { q = uq.value; draw(); root.querySelector('#uq').focus(); }, 200));
      const ut = root.querySelector('#uteam'); if (ut) ut.addEventListener('change', () => { teamF = ut.value; draw(); });
      root.querySelectorAll('[data-role]').forEach((s) => s.addEventListener('change', async () => { await repo.patch('profiles', s.dataset.role, { role: s.value }); toast(`Role updated for ${repo.userName(s.dataset.role)}`); }));
      root.querySelectorAll('[data-team]').forEach((s) => s.addEventListener('change', async () => { await repo.patch('profiles', s.dataset.team, { team_id: s.value || null }); toast('Team updated — team assignments now apply'); }));
    };
    const teamModal = (t) => modal({
      title: t ? 'Edit team' : 'New team', size: 'sm',
      body: `<div class="field"><label>Team name</label><input class="input" name="name" value="${esc(t ? t.name : '')}" placeholder="e.g. Healthcare"></div><div class="field"><label>Colour</label><input type="color" name="color" value="${t ? t.color : '#7C8CFF'}" style="width:60px;height:36px;border:0;background:none"></div>`,
      actions: [{ label: 'Cancel' }, { label: 'Save', kind: 'primary', onClick: async (m) => { const d = formData(m); if (!d.name.trim()) throw new Error('Name is required.'); if (t) await repo.patch('teams', t.id, { name: d.name.trim(), color: d.color }); else await repo.create('teams', { name: d.name.trim(), color: d.color, created_at: nowIso() }); toast('Team saved'); draw(); } }],
    });
    bind(root, {
      tab: (el) => { tab = el.dataset.t; draw(); },
      addTeam: () => teamModal(null), editTeam: (el) => teamModal(repo.get('teams', el.dataset.id)),
      delTeam: async (el) => { const t = repo.get('teams', el.dataset.id); if (!(await confirm({ title: `Delete ${t.name}?`, message: 'Members will be moved to “No team” and team assignments removed.', confirmLabel: 'Delete team', danger: true }))) return;
        for (const u of repo.t('profiles').filter((u) => u.team_id === t.id)) await repo.patch('profiles', u.id, { team_id: null });
        for (const a of repo.t('assignments').filter((a) => a.target_type === 'team' && a.target_id === t.id)) await repo.destroy('assignments', a.id);
        await repo.destroy('teams', t.id); toast('Team deleted'); draw(); },
      addUser: () => {
        if (repo.mode === 'supabase') return modal({ title: 'Add users', size: 'sm', body: `<p class="muted">Colleagues join by signing in with their IQM email (or SSO). New accounts start as <strong>Learner</strong>; set their role and team here afterwards.</p><p class="muted sm">To pre-provision many users, use the Supabase dashboard → Authentication → Invite user.</p>`, actions: [{ label: 'Got it', kind: 'primary' }] });
        modal({ title: 'Add user', body: `<div class="grid-2"><div class="field"><label>Full name</label><input class="input" name="full_name"></div><div class="field"><label>Work email</label><input class="input" name="email" type="email" placeholder="name@iqm.com"></div></div>
          <div class="grid-2"><div class="field"><label>Role</label><select class="select" name="role"><option value="learner">Learner</option><option value="editor">Content editor</option><option value="admin">Administrator</option></select></div>
          <div class="field"><label>Team</label><select class="select" name="team_id"><option value="">No team</option>${repo.t('teams').map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></div></div>
          <div class="grid-2"><div class="field"><label>Job title</label><input class="input" name="title" placeholder="Optional"></div><div class="field"><label>Temporary password</label><input class="input" name="pw" type="password" minlength="8" placeholder="At least 8 characters"></div></div>`,
          actions: [{ label: 'Cancel' }, { label: 'Add user', kind: 'primary', onClick: async (m) => {
            const d = formData(m); if (!d.full_name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) throw new Error('Enter a name and a valid email.');
            if ((d.pw || '').length < 8) throw new Error('Set a temporary password of at least 8 characters.');
            const p = await repo.backend.createUser({ full_name: d.full_name.trim(), email: d.email, role: d.role, team_id: d.team_id || null, title: d.title.trim() }, d.pw);
            repo.s.profiles.push(p); toast(`${p.full_name} added`); draw();
          } }] });
      },
      toggleActive: async (el) => { const u = repo.get('profiles', el.dataset.id); if (!u.deactivated && !(await confirm({ title: `Deactivate ${u.full_name}?`, message: 'They will no longer be able to sign in. Their learning records are kept for reporting.', confirmLabel: 'Deactivate', danger: true }))) return; await repo.patch('profiles', u.id, { deactivated: !u.deactivated }); toast(u.deactivated ? 'User deactivated' : 'User reactivated'); draw(); },
      learner: (el) => learnerModal(el.dataset.id),
    });
    draw();
  };

  function learnerModal(userId) {
    const u = repo.get('profiles', userId); const P = pairs().filter((x) => x.u.id === userId);
    modal({
      title: u.full_name, subtitle: `${u.email} · ${repo.teamName(u.team_id)}`, size: 'lg',
      body: P.length ? `<div class="card table-wrap"><table class="table"><thead><tr><th>Course</th><th>Status</th><th>Progress</th><th class="num">Final score</th><th class="num">Attempts</th><th>Last activity</th></tr></thead><tbody>
        ${P.map((x) => `<tr><td><strong>${esc(x.c.title)}</strong>${x.due ? `<div class="muted xs">Due ${fmtDate(x.due)}</div>` : ''}</td><td>${statusBadge(x.status)}</td><td style="min-width:140px"><div class="row">${progressBar(x.p.percent)}<span class="xs muted">${x.p.percent}%</span></div></td><td class="num score ${scoreCls(x.finalBest)}">${scoreTxt(x.finalBest)}</td><td class="num">${x.attempts}</td><td class="muted sm">${x.last ? relTime(x.last) : '—'}</td></tr>`).join('')}
        </tbody></table></div>
        <h3>Assessment history</h3>
        <div class="card table-wrap"><table class="table"><thead><tr><th>Assessment</th><th>Date</th><th class="num">Score</th><th>Result</th></tr></thead><tbody>
        ${repo.t('attempts').filter((a) => a.user_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((x) => { const a = repo.get('assessments', x.assessment_id); return `<tr><td>${esc(a ? a.title : '—')}</td><td class="muted sm">${fmtDate(x.created_at)}</td><td class="num score ${scoreCls(x.score)}">${x.score}%</td><td>${x.passed ? '<span class="pill pill-green">Passed</span>' : '<span class="pill pill-red">Not passed</span>'}</td></tr>`; }).join('') || '<tr><td colspan="4" class="muted">No attempts yet.</td></tr>'}
        </tbody></table></div>` : empty('book', 'No training yet', 'This user has no assigned or started courses.'),
      actions: [{ label: 'Close' }, { label: 'View learning profile', kind: 'primary', icon: 'user', onClick: () => { location.hash = `#/profile/${userId}`; } }],
    });
  }

  // ======================= Assignments =======================
  V.assignments = ({ root, setCrumbs }) => {
    setCrumbs([['Assignments']]);
    const affected = (a) => repo.learners().filter((u) => a.target_type === 'all' || (a.target_type === 'team' && u.team_id === a.target_id) || (a.target_type === 'user' && u.id === a.target_id));
    const coursesOf = (a) => (a.item_type === 'course' ? [repo.get('courses', a.item_id)] : repo.where('courses', 'path_id', a.item_id)).filter(Boolean);
    const draw = () => {
      const rows = repo.t('assignments').slice().sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
      const published = repo.t('courses').filter((c) => c.status === 'published' && c.visibility === 'internal');
      root.innerHTML = `<div class="page">
        <div class="page-head"><div><h1>Assignments</h1><p class="muted">Assign courses or whole learning paths to individuals, teams or everyone.</p></div></div>
        <form class="card card-pad" id="assign-form"><h3 class="mb-16">New assignment</h3>
          <div class="grid-3" style="grid-template-columns:1.3fr 1fr 1fr 160px auto;align-items:end">
            <div class="field"><label>Training</label><select class="select" name="item"><optgroup label="Learning paths">${repo.paths().map((p) => `<option value="path:${p.id}">${esc(p.title)} (path)</option>`).join('')}</optgroup><optgroup label="Courses">${published.map((c) => `<option value="course:${c.id}">${esc(c.title)}</option>`).join('')}</optgroup></select></div>
            <div class="field"><label>Assign to</label><select class="select" name="ttype"><option value="team">A team</option><option value="user">A person</option><option value="all">Everyone</option></select></div>
            <div class="field" id="target-field"><label>&nbsp;</label><select class="select" name="target"></select></div>
            <div class="field"><label>Due date</label><input class="input" type="date" name="due"></div>
            <button class="btn btn-primary" type="submit" style="height:38px">${icon('assign', 16)}Assign</button>
          </div><p class="muted xs mt-8">Path assignments include every published course in the path — including courses added later.</p></form>
        <div class="section-title"><h2>Active assignments</h2><span class="muted sm">${rows.length}</span></div>
        <div class="card table-wrap">${rows.length ? `<table class="table"><thead><tr><th>Training</th><th>Assigned to</th><th>Due</th><th class="num">Learners</th><th style="width:200px">Completion</th><th>Assigned</th><th></th></tr></thead><tbody>
          ${rows.map((a) => { const us = affected(a); const cs = coursesOf(a); const total = us.length * cs.length; const done = us.reduce((s, u) => s + cs.filter((c) => repo.progress(u.id, c.id)?.complete).length, 0); const item = a.item_type === 'path' ? repo.get('learning_paths', a.item_id) : repo.get('courses', a.item_id);
            const target = a.target_type === 'all' ? 'Everyone' : a.target_type === 'team' ? repo.teamName(a.target_id) : repo.userName(a.target_id);
            return `<tr><td><strong>${esc(item ? item.title : 'Removed')}</strong><div class="muted xs">${a.item_type === 'path' ? `Learning path · ${cs.length} course${cs.length === 1 ? '' : 's'}` : 'Course'}</div></td>
            <td><span class="row gap-4">${icon(a.target_type === 'user' ? 'users' : a.target_type === 'team' ? 'layers' : 'grid', 14, 'faint')}${esc(target)}</span></td>
            <td>${a.due_date ? `<span class="${isOverdue(a.due_date) ? 'score bad' : ''}">${fmtDate(a.due_date)}</span>` : '<span class="faint">—</span>'}</td><td class="num">${us.length}</td>
            <td><div class="row">${progressBar(pct(done, total))}<span class="xs muted" style="width:34px">${pct(done, total)}%</span></div></td>
            <td class="muted sm">${fmtDate(a.created_at)}</td><td class="num"><button class="icon-btn danger" data-act="del" data-id="${a.id}" title="Remove">${icon('trash', 15)}</button></td></tr>`; }).join('')}
        </tbody></table>` : empty('assign', 'No assignments yet', 'Use the form above to assign training.')}</div></div>`;
      const f = root.querySelector('#assign-form');
      const fillTarget = () => {
        const t = f.ttype.value; const sel = f.target; root.querySelector('#target-field').style.visibility = t === 'all' ? 'hidden' : 'visible';
        sel.innerHTML = t === 'team' ? repo.t('teams').map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('') : t === 'user' ? repo.learners().sort((a, b) => a.full_name.localeCompare(b.full_name)).map((u) => `<option value="${u.id}">${esc(u.full_name)} — ${esc(repo.teamName(u.team_id))}</option>`).join('') : '';
      };
      f.ttype.addEventListener('change', fillTarget); fillTarget();
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); const d = formData(f); if (!d.item) return toast('Choose a course or path', 'error');
        const [item_type, item_id] = d.item.split(':');
        const dup = repo.t('assignments').find((a) => a.item_id === item_id && a.target_type === d.ttype && (d.ttype === 'all' || a.target_id === d.target));
        if (dup) return toast('That training is already assigned to this audience.', 'warn');
        await repo.create('assignments', { target_type: d.ttype, target_id: d.ttype === 'all' ? null : d.target, item_type, item_id, due_date: d.due || null, assigned_by: repo.me.id, created_at: nowIso() });
        toast('Training assigned'); draw();
      });
    };
    bind(root, { del: async (el) => { if (!(await confirm({ title: 'Remove assignment?', message: 'Learners keep any progress they have made.', confirmLabel: 'Remove', danger: true }))) return; await repo.destroy('assignments', el.dataset.id); toast('Assignment removed'); draw(); } });
    draw();
  };

  // ======================= Reports =======================
  V.reports = ({ root, setCrumbs, query }) => {
    let tab = query.get('tab') || 'learners'; let teamF = 'all'; let courseF = 'all';
    setCrumbs([['Reports', '#/admin/reports'], [{ learners: 'By learner', courses: 'By course', teams: 'By team', assessments: 'Assessments', gaps: 'Knowledge gaps' }[tab] || 'Reports']]);
    let csv = null;
    const draw = () => {
      const P = pairs().filter((x) => (teamF === 'all' || x.u.team_id === teamF) && (courseF === 'all' || x.c.id === courseF));
      let body = '';
      if (tab === 'learners') {
        csv = [['Learner', 'Email', 'Team', 'Course', 'Status', 'Progress %', 'Final score', 'Attempts', 'Due', 'Last activity'], ...P.map((x) => [x.u.full_name, x.u.email, repo.teamName(x.u.team_id), x.c.title, x.status, x.p.percent, x.finalBest ?? '', x.attempts, x.due || '', x.last || ''])];
        body = `<div class="card table-wrap"><table class="table"><thead><tr><th>Learner</th><th>Team</th><th>Course</th><th>Status</th><th style="width:160px">Progress</th><th class="num">Final score</th><th class="num">Attempts</th><th>Last activity</th></tr></thead><tbody>
          ${P.sort((a, b) => a.u.full_name.localeCompare(b.u.full_name)).map((x) => `<tr style="cursor:pointer" data-act="learner" data-id="${x.u.id}"><td><div class="row">${avatar(x.u.full_name, 28)}<strong>${esc(x.u.full_name)}</strong></div></td><td class="muted">${esc(repo.teamName(x.u.team_id))}</td><td>${esc(x.c.title)}</td><td>${statusBadge(x.status)}</td>
          <td><div class="row">${progressBar(x.p.percent)}<span class="xs muted" style="width:32px">${x.p.percent}%</span></div></td><td class="num score ${scoreCls(x.finalBest)}">${scoreTxt(x.finalBest)}</td><td class="num">${x.attempts}</td><td class="muted sm">${x.last ? relTime(x.last) : '—'}</td></tr>`).join('')}
        </tbody></table>${!P.length ? empty('chart', 'No data for these filters', '') : ''}</div>`;
      } else if (tab === 'courses') {
        const rows = repo.t('courses').filter((c) => courseF === 'all' || c.id === courseF).map((c) => { const xs = P.filter((x) => x.c.id === c.id); const fin = xs.map((x) => x.finalBest).filter((s) => s !== null);
          return { c, n: xs.length, started: xs.filter((x) => x.status !== 'Not started').length, done: xs.filter((x) => x.p.complete).length, overdue: xs.filter((x) => x.status === 'Overdue').length, avgFinal: avg(fin), avgProg: avg(xs.map((x) => x.p.percent)) }; });
        csv = [['Course', 'Status', 'Learners', 'Started', 'Completed', 'Completion %', 'Overdue', 'Avg progress %', 'Avg final score'], ...rows.map((r) => [r.c.title, r.c.status, r.n, r.started, r.done, pct(r.done, r.n), r.overdue, r.avgProg ?? '', r.avgFinal ?? ''])];
        body = `<div class="card table-wrap"><table class="table"><thead><tr><th>Course</th><th class="num">Learners</th><th class="num">Started</th><th class="num">Completed</th><th style="width:180px">Completion</th><th class="num">Overdue</th><th class="num">Avg final</th></tr></thead><tbody>
          ${rows.map((r) => `<tr><td><strong>${esc(r.c.title)}</strong><div>${statusPill(r.c.status)}</div></td><td class="num">${r.n}</td><td class="num">${r.started}</td><td class="num">${r.done}</td><td><div class="row">${progressBar(pct(r.done, r.n))}<span class="xs muted" style="width:32px">${pct(r.done, r.n)}%</span></div></td><td class="num ${r.overdue ? 'score bad' : ''}">${r.overdue}</td><td class="num score ${scoreCls(r.avgFinal)}">${scoreTxt(r.avgFinal)}</td></tr>`).join('')}</tbody></table></div>`;
      } else if (tab === 'teams') {
        const rows = repo.t('teams').filter((t) => teamF === 'all' || t.id === teamF).map((t) => { const xs = P.filter((x) => x.u.team_id === t.id); const ids = new Set(repo.learners().filter((u) => u.team_id === t.id).map((u) => u.id));
          const att = repo.t('attempts').filter((a) => ids.has(a.user_id)); return { t, members: ids.size, n: xs.length, done: xs.filter((x) => x.p.complete).length, overdue: xs.filter((x) => x.status === 'Overdue').length, avgScore: avg(att.map((a) => a.score)), passRate: pct(att.filter((a) => a.passed).length, att.length) }; });
        csv = [['Team', 'Learners', 'Assignments', 'Completed', 'Completion %', 'Overdue', 'Avg score', 'First-pass rate %'], ...rows.map((r) => [r.t.name, r.members, r.n, r.done, pct(r.done, r.n), r.overdue, r.avgScore ?? '', r.passRate])];
        body = `<div class="card table-wrap"><table class="table"><thead><tr><th>Team</th><th class="num">Learners</th><th class="num">Course enrolments</th><th style="width:180px">Completion</th><th class="num">Overdue</th><th class="num">Avg attempt score</th><th class="num">Attempt pass rate</th></tr></thead><tbody>
          ${rows.map((r) => `<tr><td><span class="tag"><span class="sw" style="background:${r.t.color}"></span><strong>${esc(r.t.name)}</strong></span></td><td class="num">${r.members}</td><td class="num">${r.n}</td><td><div class="row">${progressBar(pct(r.done, r.n))}<span class="xs muted" style="width:32px">${pct(r.done, r.n)}%</span></div></td><td class="num ${r.overdue ? 'score bad' : ''}">${r.overdue}</td><td class="num score ${scoreCls(r.avgScore)}">${scoreTxt(r.avgScore)}</td><td class="num">${r.passRate}%</td></tr>`).join('')}</tbody></table></div>`;
      } else if (tab === 'assessments') {
        const inTeam = (uid) => teamF === 'all' || repo.get('profiles', uid)?.team_id === teamF;
        const rows = repo.t('assessments').filter((a) => courseF === 'all' || a.course_id === courseF).map((a) => { const at = repo.t('attempts').filter((x) => x.assessment_id === a.id && inTeam(x.user_id)); const users = new Set(at.map((x) => x.user_id));
          const first = [...users].map((u) => at.filter((x) => x.user_id === u).sort((p, q) => p.created_at.localeCompare(q.created_at))[0]);
          return { a, c: repo.get('courses', a.course_id), m: a.module_id && repo.get('modules', a.module_id), n: at.length, users: users.size, avgScore: avg(at.map((x) => x.score)), firstPass: pct(first.filter((x) => x.passed).length, first.length), passedUsers: [...users].filter((u) => at.some((x) => x.user_id === u && x.passed)).length, q: repo.questionsFor(a.id).length }; })
          .sort((x, y) => (x.c?.title || '').localeCompare(y.c?.title || '') || (x.a.kind === 'final') - (y.a.kind === 'final'));
        csv = [['Assessment', 'Course', 'Type', 'Questions', 'Attempts', 'Learners', 'Avg score', 'First-attempt pass %', 'Learners passed'], ...rows.map((r) => [r.a.title, r.c?.title, r.a.kind, r.q, r.n, r.users, r.avgScore ?? '', r.firstPass, r.passedUsers])];
        body = `<div class="card table-wrap"><table class="table"><thead><tr><th>Assessment</th><th class="num">Questions</th><th class="num">Attempts</th><th class="num">Learners</th><th class="num">Avg score</th><th class="num">1st-attempt pass</th><th class="num">Passed</th></tr></thead><tbody>
          ${rows.map((r) => `<tr><td><strong>${esc(r.a.kind === 'final' ? 'Final assessment' : r.m ? r.m.title : r.a.title)}</strong><div class="muted xs">${esc(r.c ? r.c.title : '')} · ${r.a.kind === 'final' ? 'Final' : 'Knowledge check'}</div></td><td class="num">${r.q}</td><td class="num">${r.n}</td><td class="num">${r.users}</td><td class="num score ${scoreCls(r.avgScore)}">${scoreTxt(r.avgScore)}</td><td class="num">${r.users ? r.firstPass + '%' : '—'}</td><td class="num">${r.passedUsers}/${r.users}</td></tr>`).join('')}</tbody></table></div>`;
      } else if (tab === 'gaps') {
        body = gapsHtml(teamF, courseF);
      }
      const teamSel = `<select class="select" id="f-team" style="width:190px"><option value="all">All teams</option>${repo.t('teams').map((t) => `<option value="${t.id}" ${teamF === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`;
      const courseSel = `<select class="select" id="f-course" style="width:260px"><option value="all">All courses</option>${repo.t('courses').map((c) => `<option value="${c.id}" ${courseF === c.id ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select>`;
      root.innerHTML = `<div class="page wide" style="max-width:1320px">
        <div class="page-head"><div><h1>Reports</h1><p class="muted">Completion, scores and knowledge gaps by learner, course and team.</p></div>
          ${tab !== 'gaps' ? `<button class="btn btn-secondary" data-act="csv">${icon('download', 16)}Export CSV</button>` : `<button class="btn btn-secondary" data-act="csv">${icon('download', 16)}Export CSV</button>`}</div>
        <div class="tabs">${[['learners', 'By learner'], ['courses', 'By course'], ['teams', 'By team'], ['assessments', 'Assessments'], ['gaps', 'Knowledge gaps']].map(([k, l]) => `<button data-act="tab" data-t="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="row mb-16 wrap">${teamSel}${courseSel}</div>
        ${body}</div>`;
      root.querySelector('#f-team').addEventListener('change', (e) => { teamF = e.target.value; draw(); });
      root.querySelector('#f-course').addEventListener('change', (e) => { courseF = e.target.value; draw(); });
    };

    function gapsHtml(teamF, courseF) {
      const inTeam = (uid) => teamF === 'all' || repo.get('profiles', uid)?.team_id === teamF;
      const qstats = [];
      repo.t('assessments').filter((a) => courseF === 'all' || a.course_id === courseF).forEach((a) => {
        const at = repo.t('attempts').filter((x) => x.assessment_id === a.id && inTeam(x.user_id));
        repo.questionsFor(a.id).forEach((q) => {
          let n = 0, ok = 0; const wrong = {};
          at.forEach((x) => { const r = (x.results || []).find((r) => r.question_id === q.id); const chosen = r ? r.chosen : (x.answers && x.answers[q.id]) || [];
            if (!r && !(x.answers && x.answers[q.id])) return; n++; if (r ? r.correct : false) ok++; else chosen.forEach((o) => { wrong[o] = (wrong[o] || 0) + 1; }); });
          if (n) { const topWrong = Object.entries(wrong).sort((p, q2) => q2[1] - p[1])[0]; qstats.push({ q, a, n, rate: pct(ok, n), topWrong: topWrong && q.options.find((o) => o.id === topWrong[0]) }); }
        });
      });
      qstats.sort((x, y) => x.rate - y.rate);
      csv = [['Question', 'Assessment', 'Course', 'Responses', '% correct', 'Most common wrong answer'], ...qstats.map((s) => [s.q.prompt, s.a.title, repo.get('courses', s.a.course_id)?.title, s.n, s.rate, s.topWrong ? s.topWrong.text : ''])];
      // Heatmap: teams × module knowledge checks (avg best score)
      const mods = repo.t('assessments').filter((a) => a.kind === 'module' && (courseF === 'all' || a.course_id === courseF));
      const teams = repo.t('teams').filter((t) => teamF === 'all' || t.id === teamF);
      const cell = (t, a) => { const ids = new Set(repo.learners().filter((u) => u.team_id === t.id).map((u) => u.id)); const first = {}; repo.t('attempts').filter((x) => x.assessment_id === a.id && ids.has(x.user_id)).sort((p, q2) => p.created_at.localeCompare(q2.created_at)).forEach((x) => { if (!(x.user_id in first)) first[x.user_id] = x.score; }); return avg(Object.values(first)); };
      const heat = (v) => v === null ? 'var(--sunken)' : v >= 85 ? 'rgba(63,213,174,.55)' : v >= 70 ? 'rgba(63,213,174,.25)' : v >= 55 ? 'rgba(255,164,0,.35)' : 'rgba(255,89,89,.42)';
      return `<div class="grid-2" style="grid-template-columns:1.2fr 1fr;align-items:start">
        <div class="card"><div class="card-head"><div><h3>Hardest questions</h3><div class="muted xs">Lowest share of correct answers — candidates for re-teaching or rewording</div></div></div>
          <div class="list">${qstats.slice(0, 10).map((s) => `<div class="list-item" style="align-items:flex-start"><span class="score ${scoreCls(s.rate)}" style="width:44px;font-size:16px">${s.rate}%</span><div class="grow"><div style="font-weight:560">${esc(s.q.prompt)}</div>
            <div class="muted xs mt-8">${esc(repo.get('courses', s.a.course_id)?.title || '')} · ${esc(s.a.kind === 'final' ? 'Final' : repo.get('modules', s.a.module_id)?.title || '')} · ${s.n} responses</div>
            ${s.topWrong ? `<div class="xs mt-8"><span class="pill pill-red">Common wrong answer</span> ${esc(s.topWrong.text)}</div>` : ''}</div></div>`).join('') || `<div class="muted sm" style="padding:16px 20px">No assessment responses yet.</div>`}</div></div>
        <div class="card"><div class="card-head"><div><h3>Module mastery by team</h3><div class="muted xs">Average first-attempt knowledge-check score — shows what learners knew before retrying</div></div></div>
          <div class="table-wrap"><table class="table"><thead><tr><th>Module</th>${teams.map((t) => `<th class="num" title="${esc(t.name)}">${esc(t.name.length > 10 ? t.name.split(' ').map((w) => w[0]).join('') : t.name)}</th>`).join('')}</tr></thead><tbody>
          ${mods.map((a) => `<tr><td class="sm" style="min-width:190px"><strong>${esc(repo.get('modules', a.module_id)?.title || a.title)}</strong><div class="muted xs">${esc(repo.get('courses', a.course_id)?.title || '')}</div></td>${teams.map((t) => { const v = cell(t, a); return `<td class="num sm" style="background:${heat(v)};font-weight:600">${v === null ? '<span class="faint">—</span>' : v + '%'}</td>`; }).join('')}</tr>`).join('')}
          </tbody></table></div>
          <div class="row wrap muted xs" style="padding:12px 16px;gap:14px"><span class="row gap-4"><i style="width:12px;height:12px;background:rgba(255,89,89,.42);display:inline-block;border-radius:2px"></i>&lt;55%</span><span class="row gap-4"><i style="width:12px;height:12px;background:rgba(255,164,0,.35);display:inline-block;border-radius:2px"></i>55–69%</span><span class="row gap-4"><i style="width:12px;height:12px;background:rgba(63,213,174,.25);display:inline-block;border-radius:2px"></i>70–84%</span><span class="row gap-4"><i style="width:12px;height:12px;background:rgba(63,213,174,.55);display:inline-block;border-radius:2px"></i>85%+</span></div></div>
      </div>`;
    }

    bind(root, {
      tab: (el) => { tab = el.dataset.t; history.replaceState(null, '', `#/admin/reports?tab=${tab}`); setCrumbs([['Reports', '#/admin/reports'], [el.textContent]]); document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('on', tab === 'gaps' ? a.getAttribute('href').includes('tab=gaps') : a.getAttribute('href') === '#/admin/reports')); draw(); },
      csv: () => { if (!csv) return; downloadText(`iqm-academy-${tab}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(csv), 'text/csv'); toast('CSV exported'); },
      learner: (el) => learnerModal(el.dataset.id),
    });
    draw();
  };
})(window);
