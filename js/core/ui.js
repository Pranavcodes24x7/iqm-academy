/* IQM Academy — UI primitives: icons, toasts, modals, confirm, delegated events. */
(function (global) {
  'use strict';
  const IQM = (global.IQM = global.IQM || {});
  const { esc } = IQM.util;

  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    book: '<path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z"/><path d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"/>',
    route: '<circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="5" r="2.2"/><path d="M8.2 19H16a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h7.8"/>',
    award: '<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 8 5-3 5 3-1.5-8"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4.2a4 4 0 0 1 0 7.6"/><path d="M22 21a7 7 0 0 0-4-6.3"/>',
    assign: '<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 4V2h6v2"/><path d="m9 13 2 2 4-4"/>',
    chart: '<path d="M3 3v18h18"/><path d="M8 17v-6"/><path d="M13 17V7"/><path d="M18 17v-4"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    right: '<path d="m9 6 6 6-6 6"/>', left: '<path d="m15 6-6 6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    arrowUp: '<path d="M12 19V5M5 12l7-7 7 7"/>', arrowDown: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    play: '<path d="M7 4.5v15a.5.5 0 0 0 .8.4l11.4-7.5a.5.5 0 0 0 0-.8L7.8 4.1a.5.5 0 0 0-.8.4z"/>',
    text: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h5"/>',
    pdf: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 15h1.5a1.5 1.5 0 0 0 0-3H8v5"/><path d="M13 12v5h1a2 2 0 0 0 2-2v-1a2 2 0 0 0-2-2z"/>',
    video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3.5v11L16 14"/>',
    slides: '<path d="M2 4h20"/><rect x="4" y="4" width="16" height="11" rx="1"/><path d="M12 15v3m-4 3 4-3 4 3"/>',
    link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
    quiz: '<path d="m3 6 2 2 3-3"/><path d="m3 13 2 2 3-3"/><path d="M12 7h9M12 14h9M3 20h18"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>',
    trash: '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13"/><path d="M9 7V4h6v3"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    sparkles: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z"/>',
    upload: '<path d="M12 16V4M6 10l6-6 6 6"/><path d="M4 20h16"/>',
    download: '<path d="M12 4v12M6 10l6 6 6-6"/><path d="M4 20h16"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.5 7.2L4 21l1.8-5.5A8 8 0 1 1 21 12z"/>',
    send: '<path d="m22 2-11 11"/><path d="M22 2 15 22l-4-9-9-4z"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    printer: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
    external: '<path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    flag: '<path d="M4 22V4"/><path d="M4 4h13l-2 4 2 4H4"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    eyeOff: '<path d="M2 2l20 20"/><path d="M6.7 6.7C3.9 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5-1.4"/><path d="M10.6 5.1c.5-.1.9-.1 1.4-.1 6.5 0 10 7 10 7s-.8 1.6-2.4 3.4"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    more: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    flame: '<path d="M12 2s5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-4-1-6.5 1-8.5z"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
  };
  const icon = (name, size = 16, cls = '') => `<svg class="i ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
  const lessonIcon = (type) => ({ text: 'text', video: 'video', pdf: 'pdf', slides: 'slides', link: 'link' }[type] || 'text');

  // ---------- toasts ----------
  function toast(msg, kind = 'ok') {
    let host = document.getElementById('toasts');
    if (!host) { host = document.createElement('div'); host.id = 'toasts'; document.body.appendChild(host); }
    const el = document.createElement('div');
    el.className = `toast toast-${kind}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `${icon(kind === 'error' ? 'alert' : kind === 'warn' ? 'alert' : 'check', 16)}<span>${esc(msg)}</span>`;
    host.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 250); }, kind === 'error' ? 6000 : 3200);
  }

  // ---------- modal ----------
  function modal({ title, body, size = 'md', actions = [], onMount, dismissable = true, subtitle }) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `<div class="modal modal-${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="modal-head"><div><h2>${esc(title)}</h2>${subtitle ? `<p class="muted sm">${esc(subtitle)}</p>` : ''}</div>
      ${dismissable ? `<button class="icon-btn" data-close aria-label="Close">${icon('x', 18)}</button>` : ''}</header>
      <div class="modal-body">${body}</div>
      ${actions.length ? `<footer class="modal-foot">${actions.map((a, i) => `<button class="btn ${a.kind ? 'btn-' + a.kind : 'btn-ghost'}" data-i="${i}">${a.icon ? icon(a.icon, 16) : ''}${esc(a.label)}</button>`).join('')}</footer>` : ''}
    </div>`;
    document.body.appendChild(wrap);
    const prevFocus = document.activeElement;
    const close = () => { wrap.classList.add('out'); setTimeout(() => wrap.remove(), 160); document.removeEventListener('keydown', onKey); prevFocus && prevFocus.focus && prevFocus.focus(); };
    const onKey = (e) => { if (e.key === 'Escape' && dismissable) close(); };
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap && dismissable) close(); });
    wrap.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    wrap.querySelectorAll('.modal-foot [data-i]').forEach((b) => b.addEventListener('click', async () => {
      const a = actions[Number(b.dataset.i)];
      if (!a.onClick) return close();
      b.disabled = true;
      try { const keep = await a.onClick(wrap.querySelector('.modal'), close); if (keep !== false) close(); }
      catch (err) { toast(err.message || String(err), 'error'); }
      finally { b.disabled = false; }
    }));
    const m = wrap.querySelector('.modal');
    if (onMount) onMount(m, close);
    setTimeout(() => { const f = m.querySelector('[autofocus], input, textarea, select'); f && f.focus(); }, 30);
    return { el: m, close };
  }

  function confirm({ title, message, confirmLabel = 'Confirm', danger = false }) {
    return new Promise((resolve) => {
      let done = false;
      const m = modal({ title, size: 'sm', body: `<p class="muted">${esc(message)}</p>`,
        actions: [{ label: 'Cancel', onClick: () => { done = true; resolve(false); } }, { label: confirmLabel, kind: danger ? 'danger' : 'primary', onClick: () => { done = true; resolve(true); } }] });
      const obs = new MutationObserver(() => { if (!document.body.contains(m.el)) { obs.disconnect(); if (!done) resolve(false); } });
      obs.observe(document.body, { childList: true });
    });
  }

  /**
   * Delegated events: bind(root, { actionName: (el, event) => … }) for elements with data-act="actionName".
   * One listener per root and event type; calling bind again on the same root REPLACES handlers with the
   * same name (re-renders never stack duplicate handlers).
   */
  function bind(root, handlers, type = 'click') {
    const key = '__iqmActs_' + type;
    if (!root[key]) {
      root[key] = {};
      root.addEventListener(type, (e) => {
        const el = e.target.closest('[data-act]');
        if (!el || !root.contains(el)) return;
        const fn = root[key][el.dataset.act];
        if (fn) { if (type === 'click' && el.tagName === 'A' && !el.getAttribute('href')) e.preventDefault(); fn(el, e); }
      });
    }
    Object.assign(root[key], handlers);
  }

  const formData = (el) => {
    const o = {};
    el.querySelectorAll('[name]').forEach((f) => { o[f.name] = f.type === 'checkbox' ? f.checked : f.value; });
    return o;
  };

  const progressBar = (p, cls = '') => `<div class="bar ${cls}" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><span style="width:${Math.max(0, Math.min(100, p))}%"></span></div>`;
  const avatar = (name, size = 32) => `<span class="avatar" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.38)}px">${esc(IQM.util.initials(name))}</span>`;
  const empty = (iconName, title, text, action = '') => `<div class="empty">${icon(iconName, 28)}<h3>${esc(title)}</h3><p class="muted">${esc(text)}</p>${action}</div>`;

  /** Branded geometric cover (echoes the diagonal cuts in the IQM wordmark). */
  function cover(color, seedText = '', h = 132) {
    const n = [...seedText].reduce((s, c) => s + c.charCodeAt(0), 0);
    const x = 40 + (n % 40);
    return `<svg class="cover" viewBox="0 0 320 ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="320" height="${h}" fill="${color}" opacity=".14"/>
      <path d="M${x + 150} 0h90L${x + 120} ${h}h-90z" fill="${color}" opacity=".55"/>
      <path d="M${x + 250} 0h34L${x + 164} ${h}h-34z" fill="${color}" opacity=".85"/>
      <path d="M${x + 300} 0h80l-120 ${h}h-80z" fill="${color}" opacity=".25"/>
    </svg>`;
  }

  const statusPill = (s) => {
    const map = { published: ['Published', 'green'], draft: ['Draft', 'gray'], in_review: ['In review', 'amber'] };
    const [label, c] = map[s] || [s, 'gray'];
    return `<span class="pill pill-${c}">${label}</span>`;
  };

  /**
   * Scroll-triggered reveal: elements with [data-reveal] (and common surfaces inside app pages)
   * fade/slide in once as they enter the viewport. Respects prefers-reduced-motion.
   */
  function reveal(root, auto = false) {
    if (auto) {
      let i = 0;
      root.querySelectorAll('.stat, .page-head, .card, .course-card2, .section-title, .bento-card, .cert, .lcard').forEach((el) => {
        if (el.closest('.modal') || el.hasAttribute('data-reveal')) return;
        el.setAttribute('data-reveal', ''); el.style.setProperty('--d', Math.min(i++, 8) * 55 + 'ms');
      });
    }
    const els = root.querySelectorAll('[data-reveal]:not(.in)');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
    els.forEach((e) => io.observe(e));
  }

  /** Animated number (count-up) for elements with data-count="123" (optional data-suffix). */
  function countUp(root) {
    root.querySelectorAll('[data-count]').forEach((el) => {
      const to = Number(el.dataset.count), suf = el.dataset.suffix || '', pre = el.dataset.prefix || '';
      if (!Number.isFinite(to) || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = pre + (Number.isFinite(to) ? to.toLocaleString() : el.dataset.count) + suf; return; }
      const t0 = performance.now(), d = 1000;
      const f = (now) => { const t = Math.min(1, (now - t0) / d), v = to * (1 - Math.pow(1 - t, 3)); el.textContent = pre + Math.round(v).toLocaleString() + suf; if (t < 1) requestAnimationFrame(f); };
      requestAnimationFrame(f);
    });
  }

  IQM.ui = { icon, lessonIcon, toast, modal, confirm, bind, formData, progressBar, avatar, empty, cover, statusPill, reveal, countUp };
})(window);
