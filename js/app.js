/* IQM Academy — app shell, router, sign-in, global search, theme. */
(function (global) {
  'use strict';
  const IQM = global.IQM;
  const { esc, debounce } = IQM.util;
  const { icon, toast, bind } = IQM.ui;
  const repo = IQM.repo;
  const V = (IQM.views = IQM.views || {});

  // ---------- theme ----------
  // Theme: public pages are always dark; inside the app dark is the default and users may switch to light.
  const theme = {
    get() { try { return localStorage.getItem('iqm-theme') === 'light' ? 'light' : 'dark'; } catch (e) { return 'dark'; } },
    apply(t) { document.documentElement.dataset.theme = t; },
    toggle() { const t = this.get() === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('iqm-theme', t); } catch (e) { /* private mode */ } app.render(); },
  };
  theme.apply('dark');

  // ---------- routes ----------
  // roles: which roles may open the route ('*' = any signed-in user)
  const routes = [
    ['/home', 'learnerHome', ['learner']],
    ['/catalog', 'catalog', '*'],
    ['/paths', 'paths', '*'],
    ['/path/:id', 'path', '*'],
    ['/course/:id', 'course', '*'],
    ['/learn/:courseId/:lessonId', 'player', '*'],
    ['/quiz/:id', 'quiz', '*'],
    ['/certificates', 'certificates', '*'],
    ['/profile', 'profile', '*'],
    ['/profile/:id', 'profile', ['admin']],
    ['/certificate/:id', 'certificate', '*'],
    ['/studio', 'studio', ['admin', 'editor']],
    ['/studio/course/:id', 'courseBuilder', ['admin', 'editor']],
    ['/studio/assessment/:id', 'quizBuilder', ['admin', 'editor']],
    ['/studio/library', 'library', ['admin', 'editor']],
    ['/admin', 'adminHome', ['admin']],
    ['/admin/users', 'users', ['admin']],
    ['/admin/assignments', 'assignments', ['admin']],
    ['/admin/reports', 'reports', ['admin']],
  ];
  const homeFor = (role) => ({ admin: '#/admin', editor: '#/studio', learner: '#/home' }[role] || '#/home');

  function match(hash) {
    const path = hash.replace(/^#/, '').split('?')[0] || '/';
    const query = new URLSearchParams(hash.split('?')[1] || '');
    for (const [pattern, view, roles] of routes) {
      const keys = [];
      const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
      const m = path.match(re);
      if (m) return { view, roles, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])), query, path };
    }
    return null;
  }

  function navFor(role) {
    const L = [
      { label: 'Learn', items: [['#/home', 'home', 'Home'], ['#/catalog', 'book', 'Course catalog'], ['#/paths', 'route', 'Learning paths'], ['#/certificates', 'award', 'Certificates'], ['#/profile', 'user', 'My profile']] },
    ];
    const studio = { label: 'Studio', items: [['#/studio', 'layers', 'Courses'], ['#/studio/library', 'folder', 'Content library']] };
    if (role === 'learner') return L;
    if (role === 'editor') return [studio, { label: 'Preview', items: [['#/catalog', 'eye', 'Learner catalog'], ['#/paths', 'route', 'Learning paths']] }];
    return [
      { label: 'Overview', items: [['#/admin', 'grid', 'Dashboard']] },
      studio,
      { label: 'People', items: [['#/admin/users', 'users', 'Users & teams'], ['#/admin/assignments', 'assign', 'Assignments']] },
      { label: 'Insights', items: [['#/admin/reports', 'chart', 'Reports'], ['#/admin/reports?tab=gaps', 'target', 'Knowledge gaps']] },
      { label: 'Preview', items: [['#/catalog', 'eye', 'Learner catalog']] },
    ];
  }

  const roleLabel = (r) => ({ admin: 'Administrator', editor: 'Content editor', learner: 'Learner' }[r] || r);

  function shellHtml() {
    const me = repo.me;
    const hash = location.hash || '';
    const isOn = (href) => {
      const h = href.replace('#', ''); const cur = hash.replace('#', '');
      if (h.includes('?')) return cur === h;
      if (cur.includes('?tab=gaps') && h === '/admin/reports') return false;
      return cur === h || (h !== '/studio' && h !== '/admin' && cur.startsWith(h + '/')) || (h === '/studio' && cur.startsWith('/studio/course')) || (h === '/studio' && cur.startsWith('/studio/assessment'));
    };
    return `<div class="shell">
      <aside class="sidebar" id="sidebar">
        <a class="brand" href="${homeFor(me.role)}"><img src="assets/iqm-logo.png" alt="IQM"><i class="divider"></i><span>Academy</span></a>
        <nav class="nav">${navFor(me.role).map((g) => `<div class="nav-group"><div class="nav-label">${g.label}</div>
          ${g.items.map(([href, ic, label]) => `<a href="${href}" class="${isOn(href) ? 'on' : ''}">${icon(ic, 17)}<span>${label}</span></a>`).join('')}</div>`).join('')}</nav>
        <div class="side-foot">
          <div class="me"><a href="#/profile" class="row grow" style="gap:10px;min-width:0">${IQM.ui.avatar(me.full_name, 32)}<div class="grow" style="min-width:0"><div class="name truncate">${esc(me.full_name)}</div><div class="role">${roleLabel(me.role)}</div></div></a>
            <button class="icon-btn theme-toggle" data-act="theme" title="${theme.get() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}" aria-label="Toggle theme">${icon(theme.get() === 'dark' ? 'sun' : 'moon', 17)}</button>
            <button class="icon-btn" data-act="signout" title="Sign out" aria-label="Sign out">${icon('logout', 17)}</button></div>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button class="icon-btn mobile-toggle" data-act="menu" aria-label="Menu">${icon('menu', 18)}</button>
          <div class="crumbs" id="crumbs"></div>
          <div class="search"><span class="i">${icon('search', 16)}</span><input class="input" id="search" placeholder="Search courses, modules, lessons…" autocomplete="off" aria-label="Search"><kbd>/</kbd><div class="search-results hidden" id="search-results"></div></div>
        </header>
        <div id="view"></div>
      </div>
    </div>`;
  }

  function setCrumbs(list) {
    const el = document.getElementById('crumbs'); if (!el) return;
    el.innerHTML = list.map((c, i) => i === list.length - 1 ? `<span class="cur truncate">${esc(c[0])}</span>` : `<a href="${c[1]}">${esc(c[0])}</a>${icon('right', 14)}`).join('');
    document.title = `${list[list.length - 1][0]} · IQM Academy`;
  }

  function wireShell(root) {
    bind(root, {
      theme: () => theme.toggle(),
      signout: async () => { await repo.signOut(); location.hash = '#/'; app.render(); },
      menu: () => document.getElementById('sidebar').classList.toggle('open'),
    });
    root.querySelectorAll('.nav a').forEach((a) => a.addEventListener('click', () => document.getElementById('sidebar').classList.remove('open')));
    const input = root.querySelector('#search'); const box = root.querySelector('#search-results');
    let sel = -1;
    const run = debounce(() => {
      const res = repo.search(input.value); sel = -1;
      if (!input.value.trim()) { box.classList.add('hidden'); return; }
      box.innerHTML = res.length ? res.map((r) => `<a href="${r.href}"><span class="type">${r.type}</span><span class="grow"><div class="t truncate">${esc(r.title)}</div><div class="muted sm truncate">${esc(IQM.util.stripMd(r.sub || ''))}</div></span></a>`).join('')
        : `<div class="muted sm" style="padding:14px">No results for “${esc(input.value)}”</div>`;
      box.classList.remove('hidden');
    }, 120);
    input.addEventListener('input', run);
    input.addEventListener('focus', () => input.value && run());
    input.addEventListener('keydown', (e) => {
      const links = [...box.querySelectorAll('a')];
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, Math.min(links.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))); links.forEach((l, i) => l.classList.toggle('on', i === sel)); }
      if (e.key === 'Enter' && links.length) { location.hash = (links[sel] || links[0]).getAttribute('href'); input.value = ''; box.classList.add('hidden'); input.blur(); }
      if (e.key === 'Escape') { box.classList.add('hidden'); input.blur(); }
    });
    box.addEventListener('click', () => { input.value = ''; box.classList.add('hidden'); });
  }
  document.addEventListener('mousedown', (e) => { const box = document.getElementById('search-results'); if (box && !e.target.closest('.search')) box.classList.add('hidden'); });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { const s = document.getElementById('search'); if (s) { e.preventDefault(); s.focus(); } }
  });

  // ---------- render loop ----------
  const app = {
    async start() {
      const host = document.getElementById('app');
      try { await repo.init(); }
      catch (e) { host.innerHTML = `<div class="empty" style="min-height:100vh;justify-content:center">${icon('alert', 28)}<h3>IQM Academy could not start</h3><p class="muted">${esc(e.message)}</p></div>`; return; }
      repo.backend.onAuthChange((evt) => { if (evt === 'SIGNED_IN' && !repo.me) repo.init().then(() => app.render()); });
      addEventListener('hashchange', () => app.render());
      app.render();
    },
    render() {
      const host = document.getElementById('app');
      document.querySelectorAll('.drawer, .assist-fab').forEach((n) => n.remove());
      if (!repo.me) {
        theme.apply('dark');
        const h = location.hash || '#/';
        if (h === '#/login') { V.login(host); return; }
        // Deep link to an app page while signed out → sign in first, then return there.
        if (h !== '#/' && match(h)) { sessionStorage.setItem('iqm-next', h); history.replaceState(null, '', '#/login'); V.login(host); return; }
        if (h !== '#/') history.replaceState(null, '', '#/');
        V.landing(host); return;
      }
      V._teardownPublic && V._teardownPublic();
      theme.apply(theme.get());
      if (!location.hash || location.hash === '#/' || location.hash === '#/login') { location.replace(homeFor(repo.me.role)); return; }
      const r = match(location.hash || '');
      if (!r) { location.replace(homeFor(repo.me.role)); return; }
      if (r.roles !== '*' && !r.roles.includes(repo.me.role)) { toast("You don't have access to that page.", 'warn'); location.replace(homeFor(repo.me.role)); return; }
      host.innerHTML = shellHtml();
      wireShell(host);
      const view = document.getElementById('view');
      try { V[r.view]({ params: r.params, query: r.query, root: view, setCrumbs }); IQM.ui.reveal(view, true); IQM.ui.countUp(view); IQM.covers.hydrate(view); }
      catch (e) { console.error(e); view.innerHTML = `<div class="page">${IQM.ui.empty('alert', 'Something went wrong', e.message)}</div>`; }
      window.scrollTo(0, 0);
    },
    homeFor,
  };
  IQM.app = app;
  document.addEventListener('DOMContentLoaded', () => app.start());
})(window);
