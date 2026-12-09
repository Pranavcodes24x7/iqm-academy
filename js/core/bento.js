/*
 * Analytics Bento — vanilla port of the React "AnalyticsBento" (SVG only, no chart library).
 * Four live cards: trend line, two-sided activity waves, treemap with period switch, radar with segmented control.
 *   IQM.bento(host, { trend, waves, treemap, radar })   (shapes documented on each builder below)
 */
(function (global) {
  'use strict';
  const IQM = global.IQM;
  const { esc } = IQM.util;
  const NS = 'http://www.w3.org/2000/svg';
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
  let uid = 0;

  function smooth(P) {
    const n = P.length; if (n < 2) return '';
    const g = (i) => P[Math.max(0, Math.min(n - 1, i))];
    let d = `M${P[0][0]},${P[0][1]}`;
    for (let i = 0; i < n - 1; i++) {
      const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2), k = 0.18;
      d += `C${p1[0] + (p2[0] - p0[0]) * k},${p1[1] + (p2[1] - p0[1]) * k} ${p2[0] - (p3[0] - p1[0]) * k},${p2[1] - (p3[1] - p1[1]) * k} ${p2[0]},${p2[1]}`;
    }
    return d;
  }
  function countUp(el, value, { prefix = '', suffix = '', duration = 1100 } = {}) {
    const from = Number(el.dataset.v || 0); el.dataset.v = value;
    if (reduced()) { el.textContent = prefix + fmt(value) + suffix; return; }
    const t0 = performance.now();
    const f = (now) => { const t = Math.min(1, (now - t0) / duration); el.textContent = prefix + fmt(from + (value - from) * ease(t)) + suffix; if (t < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }
  const arrow = '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M6 10.5V1.5M2 5.5l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const delta = (d) => { if (!d) return ''; const neg = /^-/.test(d); return `<span class="bdelta ${neg ? 'neg' : ''}" style="${neg ? '' : ''}">${neg ? arrow.replace('M6 10.5V1.5M2 5.5l4-4 4 4', 'M6 1.5v9M2 6.5l4 4 4-4') : arrow}${esc(d.replace(/^[-+]/, ''))}</span>`; };

  // ---------- tooltip ----------
  let tipEl = null;
  const tip = {
    show(x, y, t) {
      if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'btip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
      tipEl.innerHTML = `<div class="tt">${esc(t.title)}</div>${t.rows.map((r) => `<div class="tr"><span>${r.color ? `<i style="background:${r.color}"></i>` : ''}${esc(r.label)}</span><b>${esc(r.value)}</b></div>`).join('')}`;
      tipEl.classList.add('on');
      const r = tipEl.getBoundingClientRect();
      let l = x + 14, tt = y - r.height - 12; if (l + r.width > innerWidth - 8) l = x - r.width - 14; if (tt < 8) tt = y + 16;
      tipEl.style.left = l + 'px'; tipEl.style.top = tt + 'px';
    },
    hide() { tipEl && tipEl.classList.remove('on'); },
  };
  addEventListener('hashchange', () => tip.hide());

  const svg = (w, h, label) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', w); s.setAttribute('height', h); s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); s.style.display = 'block'; return s; };

  // ---------- A: trend line ----------
  /** trend = { label, value, delta, note, caption, unit, series:[{label, value}], colors:[a,b] } */
  function trendChart(box, d) {
    const W = box.clientWidth, H = box.clientHeight; if (!W) return;
    const id = 'bt' + uid++; const vals = d.series.map((s) => s.value); const [ca, cb] = d.colors;
    const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
    const raw = span / 4, mag = Math.pow(10, Math.floor(Math.log10(raw || 1))), step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw || 1;
    const mn = lo - span * 0.45, mx = hi + span * 0.08, top = 30, bot = 14;
    const Y = (v) => top + (1 - (v - mn) / (mx - mn || 1)) * (H - top - bot);
    const ticks = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(v);
    const P = vals.map((v, i) => [14 + (i / (vals.length - 1)) * (W - 66), Y(v)]);
    const path = smooth(P), last = P[P.length - 1];
    const compact = (v) => (v >= 1000 ? (v / 1000).toFixed(1) + 'K' : String(Math.round(v)));
    const s = svg(W, H, `${d.caption}: ${fmt(vals[0])} to ${fmt(vals[vals.length - 1])}`);
    s.innerHTML = `<defs><linearGradient id="${id}l" x1="0" x2="1"><stop offset="0" stop-color="${ca}"/><stop offset="1" stop-color="${cb}"/></linearGradient>
      <linearGradient id="${id}a" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${cb}" stop-opacity=".22"/><stop offset="1" stop-color="${cb}" stop-opacity="0"/></linearGradient>
      <linearGradient id="${id}m" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>
      <mask id="${id}k"><rect width="${W}" height="${H}" fill="url(#${id}m)"/></mask></defs>
      ${ticks.map((v) => `<line x1="0" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" class="bgrid"/><text x="${W - 10}" y="${Y(v) - 5}" text-anchor="end" font-size="10" class="baxis" style="font-family:${MONO}">${compact(v)}</text>`).join('')}
      <path d="${path}L${last[0]},${H}L${P[0][0]},${H}Z" fill="url(#${id}a)" mask="url(#${id}k)"/>
      <path class="bline" d="${path}" pathLength="1" fill="none" stroke="url(#${id}l)" stroke-width="2.5" stroke-linecap="round" style="stroke-dasharray:1;stroke-dashoffset:${reduced() ? 0 : 1}"/>
      <line class="bhl" x1="0" x2="0" y1="0" y2="${H}" style="opacity:0"/>
      <circle cx="${last[0]}" cy="${last[1]}" r="4.5" fill="${cb}" class="bdot"/>
      <circle class="bhd" r="4.5" fill="${cb}" style="opacity:0"/>
      <rect width="${W}" height="${H}" fill="transparent"/>`;
    box.querySelector('svg')?.remove(); box.appendChild(s);
    requestAnimationFrame(() => requestAnimationFrame(() => { s.querySelector('.bline').style.transition = 'stroke-dashoffset 1.4s cubic-bezier(.3,.8,.2,1) .2s'; s.querySelector('.bline').style.strokeDashoffset = 0; }));
    const hl = s.querySelector('.bhl'), hd = s.querySelector('.bhd');
    s.lastElementChild.addEventListener('pointermove', (e) => {
      const r = s.getBoundingClientRect();
      const i = Math.max(0, Math.min(vals.length - 1, Math.round(((e.clientX - r.left - 14) / (W - 66)) * (vals.length - 1))));
      hl.setAttribute('x1', P[i][0]); hl.setAttribute('x2', P[i][0]); hl.style.opacity = 1; hd.setAttribute('cx', P[i][0]); hd.setAttribute('cy', P[i][1]); hd.style.opacity = 1;
      tip.show(r.left + P[i][0], r.top + P[i][1], { title: d.series[i].label, rows: [{ label: d.tipLabel || d.label, value: fmt(vals[i]) + (d.unit ? ' ' + d.unit : ''), color: cb }] });
    });
    s.lastElementChild.addEventListener('pointerleave', () => { hl.style.opacity = 0; hd.style.opacity = 0; tip.hide(); });
  }

  // ---------- B: two-sided waves ----------
  /** waves = { up:[[current],[prior]...], down:[[...]], labels:{up, down, prior, current}, colors:{up:[a,b], down:[a,b]} } */
  function waveChart(box, d) {
    const W = box.clientWidth, H = box.clientHeight; if (!W) return;
    const id = 'bw' + uid++, n = d.up[0].length, max = Math.max(1, ...d.up.flat(), ...d.down.flat());
    const pad = 18, mid = H / 2, amp = H / 2 - 14, X = (i) => pad + 6 + (i / (n - 1)) * (W - 2 * pad - 12);
    const sets = [...d.up.map((a, k) => ({ a, dir: -1, k, g: 'u' })), ...d.down.map((a, k) => ({ a, dir: 1, k, g: 'd' }))];
    const s = svg(W, H, `${d.labels.up} and ${d.labels.down} by hour`);
    s.innerHTML = `<defs><linearGradient id="${id}u" x1="0" x2="1"><stop offset=".1" stop-color="${d.colors.up[0]}"/><stop offset=".9" stop-color="${d.colors.up[1]}"/></linearGradient>
      <linearGradient id="${id}d" x1="0" x2="1"><stop offset=".15" stop-color="${d.colors.down[0]}"/><stop offset=".85" stop-color="${d.colors.down[1]}"/></linearGradient></defs>
      ${Array.from({ length: 9 }, (_, i) => 10 + ((H - 20) * i) / 8).map((y) => `<line x1="8" x2="14" y1="${y}" y2="${y}" class="btick"/><line x1="${W - 14}" x2="${W - 8}" y1="${y}" y2="${y}" class="btick"/>`).join('')}
      <line x1="${pad + 6}" x2="${W - pad - 6}" y1="${mid}" y2="${mid}" class="bgrid"/>
      ${sets.map((st) => `<path fill="none" stroke="url(#${id}${st.g})" stroke-width="${st.k === 0 ? 2.5 : 1.6}" stroke-linecap="round" opacity="${st.k === 0 ? 1 : st.k === 1 ? 0.55 : 0.3}"/>`).join('')}
      <line class="bhl" y1="4" y2="${H - 4}" style="opacity:0"/><rect width="${W}" height="${H}" fill="transparent"/>`;
    box.querySelector('svg')?.remove(); box.appendChild(s);
    const paths = [...s.querySelectorAll('path')]; const t0 = performance.now(); const rm = reduced();
    const frame = (now) => {
      if (!s.isConnected) return;
      const t = (now - t0) / 1000, grow = rm ? 1 : ease(Math.min(1, t / 1.3));
      sets.forEach((st, j) => {
        const br = rm ? 1 : 1 + Math.sin(t * 1.2 + st.k * 0.9) * 0.035;
        paths[j].setAttribute('d', smooth(st.a.map((v, i) => [X(i), mid + st.dir * (3 + (v / max) * amp * grow * br)])));
      });
      if (!rm) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    const hl = s.querySelector('.bhl');
    s.lastElementChild.addEventListener('pointermove', (e) => {
      const r = s.getBoundingClientRect(); const i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - pad - 6) / (W - 2 * pad - 12)) * (n - 1))));
      hl.setAttribute('x1', X(i)); hl.setAttribute('x2', X(i)); hl.style.opacity = 1;
      tip.show(r.left + X(i), r.top + 12, { title: `${String(i % 24).padStart(2, '0')}:00 · ${d.labels.current}`, rows: [{ label: d.labels.up, value: fmt(d.up[0][i]), color: d.colors.up[1] }, { label: d.labels.down, value: fmt(d.down[0][i]), color: d.colors.down[1] }] });
    });
    s.lastElementChild.addEventListener('pointerleave', () => { hl.style.opacity = 0; tip.hide(); });
  }

  // ---------- C: treemap ----------
  function squarify(items, x, y, w, h) {
    const total = items.reduce((a, b) => a + b.v, 0) || 1, scale = (w * h) / total, out = [];
    let rest = items.map((i) => ({ ...i, a: i.v * scale }));
    const worst = (row, len) => { const s = row.reduce((a, b) => a + b.a, 0), mx = Math.max(...row.map((r) => r.a)), mn = Math.min(...row.map((r) => r.a)); return Math.max((len * len * mx) / (s * s), (s * s) / (len * len * mn)); };
    while (rest.length) {
      const len = Math.min(w, h), row = [rest[0]]; let i = 1;
      while (i < rest.length && worst([...row, rest[i]], len) <= worst(row, len)) row.push(rest[i++]);
      rest = rest.slice(i); const s = row.reduce((a, b) => a + b.a, 0);
      if (w >= h) { const cw = s / h; let cy = y; for (const r of row) { const rh = r.a / cw; out.push({ ...r, x, y: cy, w: cw, h: rh }); cy += rh; } x += cw; w -= cw; }
      else { const rh = s / w; let cx = x; for (const r of row) { const rw = r.a / rh; out.push({ ...r, x: cx, y, w: rw, h: rh }); cx += rw; } y += rh; h -= rh; }
    }
    return out;
  }
  /** treemap = { title, groups:[{id,name,color,ink}], periods:[{label,total,delta,compare}], items:[{name,group,values:[]}], table:{columns, rows:[{label, values}]}, unit } */
  function treemap(box, d, period) {
    const W = box.clientWidth, H = box.clientHeight, G = 6; if (!W) return;
    const items = d.items.map((i) => ({ name: i.name, group: i.group, v: i.values[period] || 0 })).filter((i) => i.v > 0).sort((a, b) => b.v - a.v);
    if (!items.length) { box.innerHTML = '<div class="bempty">No completions in this period yet.</div>'; return; }
    box.querySelector('.bempty')?.remove();
    const total = items.reduce((a, b) => a + b.v, 0) || 1;
    const rects = squarify(items, 0, 0, W + G, H + G);
    const seen = new Set();
    rects.forEach((r) => {
      const g = d.groups.find((x) => x.id === r.group); const w = r.w - G, h = r.h - G;
      const key = r.name.replace(/\W+/g, '-'); seen.add(key);
      let el = box.querySelector(`[data-k="${key}"]`); const fresh = !el;
      if (fresh) { el = document.createElement('div'); el.className = 'btile'; el.dataset.k = key; el.style.cssText = `left:${W / 2}px;top:${H / 2}px;width:0;height:0`; box.appendChild(el); }
      const share = ((r.v / total) * 100).toFixed(1).replace(/\.0$/, '') + '%';
      const chars = fmt(r.v).length; let fs = Math.min(30, (w - 24 - 58) / (chars * 0.62)), showPct = true;
      if (fs < 17) { showPct = false; fs = Math.min(30, (w - 24) / (chars * 0.62)); }
      const tiny = fs < 12 || h < 54 || w < 60, showName = h >= 70 && w >= 96;
      el.style.background = g.color; el.style.color = g.ink === 'light' ? '#fff' : '#0b0b0c';
      el.innerHTML = `<div class="btile-h"><svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true"><rect x="1" y="1" width="12" height="12" rx="4" fill="currentColor" opacity=".9"/><path d="M7 3.6l1 2.4 2.4 1-2.4 1L7 10.4 6 8 3.6 7 6 6z" fill="${g.color}"/></svg>${showName ? `<span>${esc(r.name)}</span>` : ''}</div>
        ${!tiny ? `<div class="btile-f"><span class="btile-v" style="font-size:${fs}px">0</span>${showPct ? `<span class="btile-p">${share}</span>` : ''}</div>` : ''}`;
      const v = el.querySelector('.btile-v'); if (v) countUp(v, r.v, { duration: 900 });
      el.onpointermove = (e) => tip.show(e.clientX, e.clientY, { title: `${d.periods[period].label} · ${g.name}`, rows: [{ label: r.name, value: fmt(r.v) + ' ' + (d.unit || ''), color: g.color }, { label: 'Share', value: share }] });
      el.onpointerleave = () => tip.hide();
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.left = r.x + 'px'; el.style.top = r.y + 'px'; el.style.width = Math.max(0, w) + 'px'; el.style.height = Math.max(0, h) + 'px'; }));
    });
    box.querySelectorAll('.btile').forEach((el) => { if (!seen.has(el.dataset.k)) { el.style.width = '0px'; el.style.height = '0px'; setTimeout(() => el.remove(), 700); } });
  }

  // ---------- D: radar ----------
  /** radar = { title, axis:[...], segments:[{label, values:[], stats:[{label, value, suffix, delta, note}], rows:[{label,value}]}], color } */
  function radar(box, d, seg, state) {
    const w = box.clientWidth; const S = Math.min(w, 400); if (!S) return;
    const values = d.segments[seg].values, N = values.length, R = S / 2 - 34, C = S / 2;
    const ang = (i) => -Math.PI / 2 + (i / N) * Math.PI * 2;
    const norm = (v) => { const lo = Math.min(...v), hi = Math.max(...v); return v.map((x) => 0.42 + ((x - lo) / (hi - lo || 1)) * 0.58); };
    const fit = (v) => {
      const K = Math.min(5, Math.floor(N / 2)), co = [];
      for (let k = 0; k <= K; k++) { let a = 0, b = 0; v.forEach((x, i) => { const th = (i / N) * Math.PI * 2; a += x * Math.cos(k * th); b += x * Math.sin(k * th); }); co.push([(a * (k ? 2 : 1)) / N, (b * (k ? 2 : 1)) / N]); }
      return (th) => co.reduce((r, [a, b], k) => r + a * Math.cos(k * th) + b * Math.sin(k * th), 0);
    };
    const at = (f, th) => { const v = Math.max(0.05, f(th)), a = -Math.PI / 2 + th; return [C + Math.cos(a) * (R * 0.2 + v * R * 0.8), C + Math.sin(a) * (R * 0.2 + v * R * 0.8)]; };
    const shape = (v) => { const f = fit(norm(v)); let p = ''; for (let j = 0; j <= 180; j++) { const q = at(f, (j / 180) * Math.PI * 2); p += (j ? 'L' : 'M') + q[0].toFixed(2) + ',' + q[1].toFixed(2); } return p + 'Z'; };
    const point = (v, i) => at(fit(norm(v)), (i / N) * Math.PI * 2);
    let s = box.querySelector('svg');
    if (!s || Number(s.getAttribute('width')) !== S || Number(s.dataset.n) !== N) {
      box.innerHTML = ''; s = svg(S, S, d.title); s.style.margin = '0 auto'; s.dataset.n = N; const axis = Array.from({ length: N }, (_, i) => d.axis[i] || 'M' + (i + 1));
      s.innerHTML = `${[0.33, 0.66, 1].map((k) => `<circle cx="${C}" cy="${C}" r="${R * k}" fill="none" class="bgrid"/>`).join('')}
        ${axis.map((m, i) => `<line x1="${C + Math.cos(ang(i)) * R * 0.2}" y1="${C + Math.sin(ang(i)) * R * 0.2}" x2="${C + Math.cos(ang(i)) * R}" y2="${C + Math.sin(ang(i)) * R}" class="bgrid"/><text x="${C + Math.cos(ang(i)) * (R + 18)}" y="${C + Math.sin(ang(i)) * (R + 18)}" text-anchor="middle" dominant-baseline="central" font-size="11" class="baxis" style="font-family:${MONO}">${esc(m)}</text>`).join('')}
        <path class="rline" fill="none" stroke-width="2.5" stroke-linejoin="round" stroke="${d.color}"/>
        <circle cx="${C}" cy="${C}" r="${R * 0.2}" class="rcore"/>
        <g transform="translate(${C - 11} ${C - 11})" fill="none" class="ricon" stroke-width="1.4" stroke-linejoin="round"><path d="M11 1.5l8.5 5v9L11 20.5l-8.5-5v-9z M11 1.5v19 M2.5 6.5L19.5 15.5 M19.5 6.5L2.5 15.5"/></g>
        <circle class="rhp" r="4.5" fill="${d.color}" style="opacity:0"/><rect width="${S}" height="${S}" fill="transparent"/>`;
      box.appendChild(s);
    }
    const line = s.querySelector('.rline'), hp = s.querySelector('.rhp');
    const from = state.cur || values.map(() => (Math.min(...values) + Math.max(...values)) / 2), t0 = performance.now(), rm = reduced();
    const step = (now) => { const t = rm ? 1 : ease(Math.min(1, (now - t0) / 900)); state.cur = from.map((v, i) => v + (values[i] - v) * t); line.setAttribute('d', shape(state.cur)); if (t < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    const hit = s.lastElementChild;
    hit.onpointermove = (e) => {
      const r = s.getBoundingClientRect(), x = e.clientX - r.left - C, y = e.clientY - r.top - C;
      if (Math.hypot(x, y) < R * 0.2) { hp.style.opacity = 0; tip.hide(); return; }
      let a = Math.atan2(y, x) + Math.PI / 2; if (a < 0) a += Math.PI * 2;
      const i = Math.round((a / (Math.PI * 2)) * N) % N, p = point(values, i);
      hp.setAttribute('cx', p[0]); hp.setAttribute('cy', p[1]); hp.style.opacity = 1;
      tip.show(r.left + p[0], r.top + p[1], { title: `${d.axisFull ? d.axisFull[seg][i] : d.axis[i]}`, rows: [{ label: d.valueLabel || 'Value', value: fmt(values[i]) + (d.valueSuffix || ''), color: d.color }] });
    };
    hit.onpointerleave = () => { hp.style.opacity = 0; tip.hide(); };
  }

  // ---------- segmented control ----------
  function segmented(host, items, value, onChange) {
    host.innerHTML = `<div class="bseg" role="tablist"><span class="bseg-thumb"></span>${items.map((it, i) => `<button role="tab" type="button" aria-selected="${i === value}" data-i="${i}">${esc(it)}</button>`).join('')}</div>`;
    const place = () => { const b = host.querySelector(`[data-i="${value}"]`), th = host.querySelector('.bseg-thumb'); if (b) { th.style.width = b.offsetWidth + 'px'; th.style.transform = `translateX(${b.offsetLeft - 2}px)`; } host.querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(Number(x.dataset.i) === value))); };
    host.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; value = Number(b.dataset.i); place(); onChange(value); });
    requestAnimationFrame(place);
  }

  // ---------- the bento ----------
  function bento(host, d) {
    host.innerHTML = `<div class="bento">
      <section class="bento-card b5"><div class="bsplit">
        <div class="bkpi"><div class="bl">${esc(d.trend.label)}</div><div class="bv"><span data-c="trend">0</span>${delta(d.trend.delta)}</div>${d.trend.note ? `<div class="bn">${d.trend.note}</div>` : ''}</div>
        <div class="bchart" data-chart="trend">${d.trend.caption ? `<div class="bcap">${esc(d.trend.caption)}</div>` : ''}</div></div></section>
      <section class="bento-card b7"><div class="bsplit">
        <div class="bkpi"><div class="bl">${esc(d.waves.label)}</div><div class="bv"><span data-c="waves">0</span>${delta(d.waves.delta)}</div>${d.waves.note ? `<div class="bn">${d.waves.note}</div>` : ''}
          <div class="blegend"><span><i style="background:linear-gradient(90deg,${d.waves.colors.up[0]},${d.waves.colors.up[1]})"></i>${esc(d.waves.labels.up)}</span><span><i style="background:linear-gradient(90deg,${d.waves.colors.down[0]},${d.waves.colors.down[1]})"></i>${esc(d.waves.labels.down)}</span><span><i class="prior"></i>${esc(d.waves.labels.prior)}</span></div></div>
        <div class="bchart tall" data-chart="waves"></div></div></section>
      <section class="bento-card b7">
        <div class="bhead"><h2>${esc(d.treemap.title)}</h2><div class="blegend">${d.treemap.groups.map((g) => `<span><i class="sq" style="background:${g.color}"></i>${esc(g.name)}</span>`).join('')}</div></div>
        <div class="bperiods">${d.treemap.periods.map((p, i) => `<button type="button" data-p="${i}" aria-pressed="${i === 0}"><div class="bp-l"><i></i>${esc(p.label)}</div><div class="bp-v"><span data-c="p${i}">0</span>${delta(p.delta)}</div><div class="bp-c">${esc(p.compare)}</div></button>`).join('')}</div>
        <div class="btree" data-chart="tree"></div>
        ${d.treemap.table ? `<table class="btable"><thead><tr>${d.treemap.table.columns.map((c, i) => `<th class="${i ? 'r' : ''}">${esc(c)}</th>`).join('')}</tr></thead><tbody>${d.treemap.table.rows.map((r) => `<tr><td>${esc(r.label)}</td>${r.values.map((v) => `<td class="r mono">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : ''}
      </section>
      <section class="bento-card b5">
        <div class="bhead"><h2>${esc(d.radar.title)}</h2><div data-seg></div></div>
        <div class="bradar" data-chart="radar"></div>
        <div class="bstats" data-rstats></div><div data-rrows></div>
      </section>
    </div>`;
    const q = (s) => host.querySelector(s);
    countUp(q('[data-c="trend"]'), d.trend.value, { suffix: d.trend.suffix || '' });
    countUp(q('[data-c="waves"]'), d.waves.value);
    d.treemap.periods.forEach((p, i) => countUp(q(`[data-c="p${i}"]`), p.total));
    let period = 0, seg = 0; const rstate = {};
    const drawRadarSide = () => {
      const S = d.radar.segments[seg];
      q('[data-rstats]').innerHTML = S.stats.map((s) => `<div><div class="bl">${esc(s.label)}</div><div class="bsv"><span data-c>0</span></div><div class="bn">${delta(s.delta)}<span class="mono">${esc(s.note || '')}</span></div></div>`).join('');
      q('[data-rstats]').querySelectorAll('[data-c]').forEach((el, i) => countUp(el, S.stats[i].value, { suffix: S.stats[i].suffix || '' }));
      q('[data-rrows]').innerHTML = S.rows.map((r) => `<div class="brow"><span>${esc(r.label)}</span><span class="mono">${esc(r.value)}</span></div>`).join('');
    };
    segmented(q('[data-seg]'), d.radar.segments.map((s) => s.label), 0, (v) => { seg = v; radar(q('[data-chart="radar"]'), d.radar, seg, rstate); drawRadarSide(); });
    host.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => {
      period = Number(b.dataset.p); host.querySelectorAll('[data-p]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      treemap(q('[data-chart="tree"]'), d.treemap, period);
    }));
    const drawAll = () => {
      trendChart(q('[data-chart="trend"]'), d.trend); waveChart(q('[data-chart="waves"]'), d.waves);
      treemap(q('[data-chart="tree"]'), d.treemap, period); radar(q('[data-chart="radar"]'), d.radar, seg, rstate);
    };
    drawAll(); drawRadarSide();
    let lastW = host.clientWidth;
    const ro = new ResizeObserver(() => { if (Math.abs(host.clientWidth - lastW) > 4) { lastW = host.clientWidth; drawAll(); } });
    ro.observe(host);
    addEventListener('hashchange', () => ro.disconnect(), { once: true });
  }

  IQM.bento = bento;
})(window);
