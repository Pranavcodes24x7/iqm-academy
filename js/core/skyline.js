/*
 * Contribution Skyline — vanilla port of the React component (no framework needed).
 * A year of activity as a GitHub/LeetCode-style heat map that folds up into an isometric skyline.
 * Same maths, camera, wave morph, orbit, hover/keyboard, legend isolation and stats as the original.
 *
 *   IQM.skyline(container, { data:[{date,count}], unit:'minute', defaultView:'2d'|'3d', palette:'github' })
 */
(function (global) {
  'use strict';
  const IQM = (global.IQM = global.IQM || {});

  // ---------- pure maths (unchanged from the component) ----------
  const DAY_MS = 86400000;
  const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOutCubic = (x) => { const t = clamp01(x); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);
  const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const toKey = (ms) => new Date(ms).toISOString().slice(0, 10);
  const dayMs = (v) => {
    if (typeof v === 'number') return Math.floor(v / DAY_MS) * DAY_MS;
    if (typeof v === 'string') { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v); if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]); v = new Date(v); }
    return Date.UTC(v.getFullYear(), v.getMonth(), v.getDate());
  };
  const levelOf = (count, busy) => (count <= 0 ? 0 : busy <= 0 ? 4 : 1 + Math.min(3, Math.floor((count / busy) * 4)));
  function buildGrid(data, endMs, weekStart = 0) {
    const counts = new Map();
    for (const d of data) { if (!d || typeof d.date !== 'string') continue; const ms = dayMs(d.date); const c = Number(d.count); if (!Number.isFinite(ms) || !(c > 0)) continue; const k = toKey(ms); counts.set(k, (counts.get(k) ?? 0) + c); }
    let start = endMs - 364 * DAY_MS; start -= ((new Date(start).getUTCDay() - weekStart + 7) % 7) * DAY_MS;
    const cells = [];
    for (let ms = start, i = 0; ms <= endMs; ms += DAY_MS, i++) { const date = toKey(ms); cells.push({ date, count: counts.get(date) ?? 0, level: 0, week: Math.floor(i / 7), day: i % 7 }); }
    const nz = cells.map((c) => c.count).filter((c) => c > 0).sort((a, b) => a - b);
    const busy = nz.length ? nz[Math.floor(0.95 * (nz.length - 1))] : 0;
    for (const c of cells) c.level = levelOf(c.count, busy);
    return { cells, weeks: cells.length ? cells[cells.length - 1].week + 1 : 0, max: nz.length ? nz[nz.length - 1] : 0 };
  }
  function computeStats(cells) {
    let total = 0, best = 0, bestDate = null, run = 0, runStart = null, longest = { days: 0, start: null, end: null };
    for (const c of cells) {
      total += c.count; if (c.count > best) { best = c.count; bestDate = c.date; }
      if (c.count > 0) { if (run === 0) runStart = c.date; run++; if (run > longest.days) longest = { days: run, start: runStart, end: c.date }; } else run = 0;
    }
    let j = cells.length - 1; if (j >= 0 && cells[j].count === 0) j--;
    const endAt = j; while (j >= 0 && cells[j].count > 0) j--;
    const days = endAt - j;
    const current = days > 0 ? { days, start: cells[j + 1].date, end: cells[endAt].date } : { days: 0, start: null, end: null };
    return { total, first: cells.length ? cells[0].date : null, last: cells.length ? cells[cells.length - 1].date : null, busiest: { count: best, date: bestDate }, longest, current };
  }
  function monthLabels(cells, weeks, locale = 'en-US') {
    const fmt = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }); const out = []; let prev = -1;
    for (let w = 0; w < weeks; w++) { const c = cells[w * 7]; if (!c) break; const m = +c.date.slice(5, 7); if (m !== prev) out.push({ week: w, label: fmt.format(dayMs(c.date)) }); prev = m; }
    if (out.length > 1 && out[1].week - out[0].week < 3) out.shift();
    return out;
  }
  const barHeight = (count, max, scale = 1) => (count > 0 && max > 0 ? 0.4 + Math.pow(count / max, 0.85) * 7.2 * scale : 0.2);
  const WAVE = 0.42;
  const riseAt = (t, week, weeks, day) => { const d = (weeks > 1 ? week / (weeks - 1) : 0) * 0.36 + (day / 6) * 0.06; return easeOutCubic((t - d) / (1 - WAVE)); };
  const YAW_3D = Math.PI / 4, ELEV_3D = (34 * Math.PI) / 180;
  const YAW_RANGE = [(8 * Math.PI) / 180, (82 * Math.PI) / 180], ELEV_RANGE = [(18 * Math.PI) / 180, (62 * Math.PI) / 180];
  const camera = (e, dYaw = 0, dElev = 0) => {
    const yaw = Math.min(YAW_RANGE[1], Math.max(0, lerp(0, YAW_3D + dYaw, e)));
    const elev = lerp(Math.PI / 2, Math.min(ELEV_RANGE[1], Math.max(ELEV_RANGE[0], ELEV_3D + dElev)), e);
    return { cs: Math.cos(yaw), sn: Math.sin(yaw), se: Math.sin(elev), ce: Math.cos(elev) };
  };
  const project = (c, x, y, z) => [x * c.cs - y * c.sn, (x * c.sn + y * c.cs) * c.se - z * c.ce];
  const mixRGB = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const PALETTES = {
    github: { light: ['#c6e48b', '#7bc96f', '#239a3b', '#196127'], dark: ['#0e4429', '#006d32', '#26a641', '#39d353'] },
    iqm: { light: ['#bff3e4', '#7fe3c8', '#3fd5ae', '#0e8f70'], dark: ['#0c3a30', '#13654f', '#22a583', '#3fd5ae'] },
  };
  let probe = null;
  const toRGB = (color, fallback) => {
    if (!probe) { const c = document.createElement('canvas'); c.width = c.height = 1; probe = c.getContext('2d', { willReadFrequently: true }); }
    probe.clearRect(0, 0, 1, 1); probe.fillStyle = 'rgba(0,0,0,0)'; probe.fillStyle = color; probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data; if (d[3] < 8) return fallback; return [d[0], d[1], d[2]];
  };
  const rgbString = (r, g, b) => 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')';
  const pointInQuad = (p, o, x, y) => {
    let sign = 0;
    for (let k = 0; k < 4; k++) {
      const ax = p[o + k * 2], ay = p[o + k * 2 + 1], bx = p[o + ((k + 1) % 4) * 2], by = p[o + ((k + 1) % 4) * 2 + 1];
      const cross = (bx - ax) * (y - ay) - (by - ay) * (x - ax); if (Math.abs(cross) < 1e-9) continue;
      const s = cross > 0 ? 1 : -1; if (sign === 0) sign = s; else if (s !== sign) return false;
    }
    return sign !== 0;
  };
  const quadPath = (ctx, p, o, r) => {
    if (r < 0.3) { ctx.moveTo(p[o], p[o + 1]); ctx.lineTo(p[o + 2], p[o + 3]); ctx.lineTo(p[o + 4], p[o + 5]); ctx.lineTo(p[o + 6], p[o + 7]); ctx.closePath(); return; }
    ctx.moveTo((p[o + 6] + p[o]) / 2, (p[o + 7] + p[o + 1]) / 2);
    for (let k = 0; k < 4; k++) { const b = (k + 1) % 4; ctx.arcTo(p[o + k * 2], p[o + k * 2 + 1], p[o + b * 2], p[o + b * 2 + 1], r); }
    ctx.closePath();
  };

  const GRID_SVG = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1" fill="currentColor"/><rect x="9" y="1.5" width="5.5" height="5.5" rx="1" fill="currentColor"/><rect x="1.5" y="9" width="5.5" height="5.5" rx="1" fill="currentColor"/><rect x="9" y="9" width="5.5" height="5.5" rx="1" fill="currentColor"/></svg>';
  const CUBE_SVG = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1.2 14.2 4.6v6.8L8 14.8 1.8 11.4V4.6Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M1.8 4.6 8 8l6.2-3.4M8 8v6.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';

  function skyline(host, opts = {}) {
    const o = { unit: 'minute', defaultView: '3d', palette: 'github', heightScale: 1, duration: 1300, weekStart: 0, orbit: true, locale: 'en-US', title: null, footnote: '', ...opts };
    const esc = IQM.util.esc;
    const plural = o.unitPlural || o.unit + 's';
    const nf = new Intl.NumberFormat(o.locale);
    const df = new Intl.DateTimeFormat(o.locale, { month: 'short', day: 'numeric', timeZone: 'UTC' });
    const dfy = new Intl.DateTimeFormat(o.locale, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    const dfl = new Intl.DateTimeFormat(o.locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    const noun = (n) => (n === 1 ? o.unit : plural);

    const dates = (o.data || []).map((d) => dayMs(d.date)).filter(Number.isFinite);
    const end = o.endDate ? dayMs(o.endDate) : dayMs(new Date());
    const grid = buildGrid(o.data || [], Math.max(end, dates.length ? 0 : end), o.weekStart);
    const model = { ...grid, stats: computeStats(grid.cells), months: monthLabels(grid.cells, grid.weeks, o.locale) };
    const st = model.stats;
    const range = (a, b, y) => (!a || !b ? '—' : (y ? dfy : df).format(dayMs(a)) + ' — ' + (y ? dfy : df).format(dayMs(b)));
    const blocks = [
      { label: '1 year total', value: nf.format(st.total), unit: noun(st.total), sub: range(st.first, st.last, true) },
      { label: 'Busiest day', value: nf.format(st.busiest.count), unit: noun(st.busiest.count), sub: st.busiest.date ? df.format(dayMs(st.busiest.date)) : '—' },
      { label: 'Longest streak', value: nf.format(st.longest.days), unit: st.longest.days === 1 ? 'day' : 'days', sub: range(st.longest.start, st.longest.end) },
      { label: 'Current streak', value: nf.format(st.current.days), unit: st.current.days === 1 ? 'day' : 'days', sub: range(st.current.start, st.current.end) },
    ];
    let view = o.defaultView;

    host.innerHTML = `<section class="sky">
      <header class="sky-head"><h3>${o.title || `<b>${nf.format(st.total)}</b> ${noun(st.total)} learned in the last year`}</h3>
        <div class="sky-toggle" role="group" aria-label="Chart view"><span class="sky-thumb"></span>
          <button type="button" data-v="2d" aria-label="Flat heat map" title="Flat heat map">${GRID_SVG}</button>
          <button type="button" data-v="3d" aria-label="3D skyline" title="3D skyline">${CUBE_SVG}</button></div></header>
      <div class="sky-frame">
        <div class="sky-pad">
          <div class="sky-stage" style="height:150px">
            <canvas tabindex="0" role="img" aria-label="${esc(nf.format(st.total) + ' ' + noun(st.total) + ' between ' + range(st.first, st.last, true) + '. Use the arrow keys to read individual days.')}"></canvas>
            <div class="sky-corner tr">${statHtml(blocks[0], 'end')}${statHtml(blocks[1], 'end')}</div>
            <div class="sky-corner bl">${statHtml(blocks[2], 'start')}${statHtml(blocks[3], 'start')}</div>
          </div>
          <div class="sky-tip" role="tooltip"></div>
        </div>
        <div class="sky-row"><div class="sky-row-in">${blocks.map((b) => statHtml(b, 'stack')).join('')}</div></div>
        <div class="sky-foot"><span class="sky-hint"></span>
          <div class="sky-legend"><span>Less</span>${[0, 1, 2, 3, 4].map((i) => `<button type="button" data-l="${i}" title="${['No ' + plural, 'Light', 'Moderate', 'Heavy', 'Heaviest'][i]}"></button>`).join('')}<span>More</span></div></div>
      </div>
      ${o.footnote ? `<p class="sky-note">${o.footnote}</p>` : ''}
      <p aria-live="polite" class="sr-only"></p>
    </section>`;
    function statHtml(b, align) {
      return `<div class="sky-stat ${align}"><div class="l">${esc(b.label)}</div><div class="vrow"><span class="v">${esc(b.value)}</span><span class="u">${esc(b.unit)}</span></div><div class="s">${esc(b.sub)}</div></div>`;
    }

    const root = host.querySelector('.sky'), stage = root.querySelector('.sky-stage'), canvas = root.querySelector('canvas'), tip = root.querySelector('.sky-tip');
    const announce = root.querySelector('[aria-live]');
    const ctx = canvas.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    let t = 0, target = 0, entered = false, yaw = 0, elev = 0, yawGoal = 0, elevGoal = 0;
    let W = 0, H2 = 0, H3 = 0, Hmax = 0, lastH = -1, dpr = 1, gutter = 30, labelW = 30, font = '10px sans-serif';
    const col = new Float32Array(15), colGoal = new Float32Array(15);
    let fg = [237, 237, 240], bg = [20, 20, 23], legendLevel = -1;
    const n = model.cells.length, weeks = model.weeks;
    const wk = new Float32Array(n), dy = new Float32Array(n), lv = new Uint8Array(n), hgt = new Float32Array(n), zs = new Float32Array(n), hover = new Float32Array(n), dim = new Float32Array(n), polys = new Float32Array(n * 24), faces = new Uint8Array(n);
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < n; i++) { const c = model.cells[i]; wk[i] = c.week; dy[i] = c.day; lv[i] = c.level; hgt[i] = barHeight(c.count, model.max, o.heightScale); }
    const months = model.months;
    const wf = new Intl.DateTimeFormat(o.locale, { weekday: 'short', timeZone: 'UTC' });
    const weekdayRows = [];
    for (let d = 0; d < 7 && d < n; d++) { const dow = new Date(dayMs(model.cells[d].date)).getUTCDay(); if (dow === 1 || dow === 3 || dow === 5) weekdayRows.push({ day: d, label: wf.format(dayMs(model.cells[d].date)) }); }
    let hovered = -1, pinned = -1, activeIdx = -1, tipW = 0, raf = 0, last = 0;

    const retheme = () => {
      const cs = getComputedStyle(root);
      fg = toRGB(cs.color, fg) || fg; bg = toRGB(cs.getPropertyValue('--sky-bg') || '#141417', bg) || bg;
      font = '400 10px ' + (cs.fontFamily || 'sans-serif');
      const isDark = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255 < 0.45;
      const pal = (PALETTES[o.palette] || PALETTES.github)[isDark ? 'dark' : 'light'];
      const all = [mixRGB(bg, fg, isDark ? 0.11 : 0.075), ...pal.map((c) => toRGB(c, fg))];
      for (let k = 0; k < 5; k++) for (let ch = 0; ch < 3; ch++) colGoal[k * 3 + ch] = all[k][ch];
      col.set(colGoal);
      ctx.font = font;
      labelW = Math.ceil(Math.max(20, ...weekdayRows.map((r) => ctx.measureText(r.label).width))) + 8;
      root.querySelectorAll('.sky-legend button').forEach((b, i) => { b.style.background = rgbString(...all[i]); });
      root.style.setProperty('--sky-accent', rgbString(...all[4]));
    };

    const extent = (cam, e, full) => {
      const w = lerp(0.78, 0.9, e), off = (1 - w) / 2;
      let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
      const add = (x, y, z) => { const p = project(cam, x, y, z); if (p[0] < minx) minx = p[0]; if (p[0] > maxx) maxx = p[0]; if (p[1] < miny) miny = p[1]; if (p[1] > maxy) maxy = p[1]; };
      for (let i = 0; i < n; i++) { const x0 = wk[i] + off, y0 = dy[i] + off, z = full ? hgt[i] * e : zs[i]; add(x0, y0, z); add(x0 + w, y0, z); add(x0, y0 + w, z); add(x0 + w, y0 + w, 0); add(x0, y0 + w, 0); add(x0 + w, y0, 0); }
      add(0, 7 + 1.5 * e, 0); add(weeks, 7 + 1.5 * e, 0);
      return { minx, maxx, miny, maxy };
    };

    const setCorners = () => {
      const corners = W >= 560; const is3d = view === '3d';
      root.classList.toggle('corners', corners); root.classList.toggle('is3d', is3d);
      root.querySelector('.sky-row').classList.toggle('open', !(is3d && corners));
      const big = Math.round(Math.max(30, Math.min(56, W * 0.058)));
      root.querySelectorAll('.sky-corner .v').forEach((v) => { v.style.fontSize = big + 'px'; });
      root.querySelector('.sky-hint').textContent = is3d && o.orbit ? 'Drag to orbit · double-click to reset' : 'Hover a day for details · arrow keys to explore';
      root.querySelectorAll('.sky-toggle button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === view)));
    };

    const relayout = () => {
      const w = Math.round(stage.clientWidth); if (!w || !n) return;
      W = w; gutter = W < 520 ? 0 : labelW; dpr = Math.min(2, window.devicePixelRatio || 1);
      const b2 = extent(camera(0), 0, true); H2 = 24 + ((b2.maxy - b2.miny) / (b2.maxx - b2.minx)) * (W - gutter - 4);
      const b3 = extent(camera(1), 1, true); const natural = ((b3.maxy - b3.miny) / (b3.maxx - b3.minx)) * (W - 40) + 40;
      H3 = Math.max(Math.min(natural, W * 0.72, 620), Math.min(natural, 240)); Hmax = Math.ceil(Math.max(H2, H3));
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hmax * dpr); canvas.style.width = W + 'px'; canvas.style.height = Hmax + 'px';
      lastH = -1; setCorners(); draw();
    };

    const draw = () => {
      if (!W || !n) return;
      const e = easeInOutCubic(t), cam = camera(e, yaw, elev), Hc = lerp(H2, H3, e);
      if (Math.abs(Hc - lastH) > 0.2) { stage.style.height = Hc.toFixed(1) + 'px'; lastH = Hc; }
      for (let i = 0; i < n; i++) zs[i] = riseAt(t, wk[i], weeks, dy[i]) * hgt[i];
      const b = extent(cam, e, false), pad = lerp(2, 20, e), left = pad + gutter * (1 - e), top = pad + 20 * (1 - e);
      const aw = W - left - pad, ah = Hc - top - pad, bw = Math.max(1e-6, b.maxx - b.minx), bh = Math.max(1e-6, b.maxy - b.miny);
      const s = Math.min(aw / bw, ah / bh), ox = left + (aw - bw * s) / 2 - b.minx * s, oy = top + (ah - bh * s) / 2 - b.miny * s;
      const { cs, sn, se, ce } = cam;
      const px = (x, y) => ox + (x * cs - y * sn) * s, py = (x, y, z) => oy + ((x * sn + y * cs) * se - z * ce) * s;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, Hmax);
      order.sort((a, c) => (wk[a] + 0.5) * sn + (dy[a] + 0.5) * cs - ((wk[c] + 0.5) * sn + (dy[c] + 0.5) * cs));
      const w = lerp(0.78, 0.9, e), off = (1 - w) / 2, radius = lerp(0.17, 0.03, e) * s, outline = (1 - e) * 0.07, lift = 0.7 * e;
      const ex = col[0], ey = col[1], ez = col[2];
      for (let k = 0; k < n; k++) {
        const i = order[k], x0 = wk[i] + off, y0 = dy[i] + off, x1 = x0 + w, y1 = y0 + w, z = zs[i] + hover[i] * lift, q = i * 24;
        polys[q] = px(x0, y0); polys[q + 1] = py(x0, y0, z); polys[q + 2] = px(x1, y0); polys[q + 3] = py(x1, y0, z);
        polys[q + 4] = px(x1, y1); polys[q + 5] = py(x1, y1, z); polys[q + 6] = px(x0, y1); polys[q + 7] = py(x0, y1, z);
        polys[q + 8] = px(x0, y1); polys[q + 9] = py(x0, y1, 0); polys[q + 10] = px(x1, y1); polys[q + 11] = py(x1, y1, 0);
        polys[q + 12] = polys[q + 4]; polys[q + 13] = polys[q + 5]; polys[q + 14] = polys[q + 6]; polys[q + 15] = polys[q + 7];
        polys[q + 16] = px(x1, y0); polys[q + 17] = py(x1, y0, 0); polys[q + 18] = polys[q + 10]; polys[q + 19] = polys[q + 11];
        polys[q + 20] = polys[q + 4]; polys[q + 21] = polys[q + 5]; polys[q + 22] = polys[q + 2]; polys[q + 23] = polys[q + 3];
        const tall = z * ce * s; let f = 0; if (tall > 0.35 && w * cs * s > 0.35) f |= 1; if (tall > 0.35 && w * sn * s > 0.35) f |= 2; faces[i] = f;
        const L = lv[i] * 3; let r = col[L], g = col[L + 1], bl = col[L + 2];
        const d = dim[i]; if (d > 0.002) { r += (ex - r) * 0.72 * d; g += (ey - g) * 0.72 * d; bl += (ez - bl) * 0.72 * d; }
        const hv = hover[i]; if (hv > 0.002) { const m = 0.16 * hv; r += (fg[0] - r) * m; g += (fg[1] - g) * m; bl += (fg[2] - bl) * m; }
        if (f & 1) { ctx.beginPath(); quadPath(ctx, polys, q + 8, 0); ctx.fillStyle = rgbString(r * 0.84, g * 0.84, bl * 0.84); ctx.fill(); }
        if (f & 2) { ctx.beginPath(); quadPath(ctx, polys, q + 16, 0); ctx.fillStyle = rgbString(r * 0.68, g * 0.68, bl * 0.68); ctx.fill(); }
        ctx.beginPath(); quadPath(ctx, polys, q, radius); ctx.fillStyle = rgbString(r, g, bl); ctx.fill();
        if (outline > 0.004) { ctx.strokeStyle = `rgba(${fg[0]},${fg[1]},${fg[2]},${outline.toFixed(3)})`; ctx.lineWidth = 1; ctx.stroke(); }
        if (hv > 0.02) { ctx.strokeStyle = `rgba(${fg[0]},${fg[1]},${fg[2]},${(0.85 * hv).toFixed(3)})`; ctx.lineWidth = 1.5; ctx.stroke(); }
      }
      const muted = mixRGB(bg, fg, 0.55); ctx.font = font;
      const a2 = 1 - smoothstep(0, 0.4, e), a3 = smoothstep(0.62, 1, e);
      const mc = (a) => `rgba(${Math.round(muted[0])},${Math.round(muted[1])},${Math.round(muted[2])},${a.toFixed(3)})`;
      if (a2 > 0.004) {
        ctx.fillStyle = mc(a2); ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; let edge = -Infinity;
        for (const m of months) { const x = px(m.week + off, -0.3), tw = ctx.measureText(m.label).width; if (x < edge || x + tw > W) continue; ctx.fillText(m.label, x, py(m.week + off, -0.3, 0) - 3); edge = x + tw + 6; }
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        if (gutter > 0) for (const r of weekdayRows) ctx.fillText(r.label, px(0, r.day + 0.5) - 6, py(0, r.day + 0.5, 0));
      }
      if (a3 > 0.004) {
        ctx.fillStyle = mc(a3); ctx.textAlign = 'left'; ctx.textBaseline = 'top'; let edge = -Infinity;
        for (const m of months) { const x = px(m.week + 0.5, 7.3); if (x < edge || x + ctx.measureText(m.label).width > W) continue; ctx.fillText(m.label, x, py(m.week + 0.5, 7.3, 0) + 2); edge = x + ctx.measureText(m.label).width + 10; }
      }
      if (activeIdx >= 0 && activeIdx < n) {
        const i = activeIdx, z = zs[i] + hover[i] * lift, tx = px(wk[i] + 0.5, dy[i] + 0.5);
        const ty = Math.min(py(wk[i] + off, dy[i] + off, z), py(wk[i] + off + w, dy[i] + off, z), py(wk[i] + off, dy[i] + off + w, z));
        const half = tipW / 2, cx = Math.min(W - half - 2, Math.max(half + 2, tx));
        tip.style.transform = `translate(${(cx - half).toFixed(1)}px,${(ty - 8).toFixed(1)}px) translateY(-100%)`;
        tip.style.setProperty('--arrow', (tx - cx + half).toFixed(1) + 'px');
      }
    };

    const tick = (now) => {
      raf = 0; const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; let moving = false;
      if (t !== target) { const step = reduced ? 1 : (dt * 1000) / Math.max(1, o.duration); t = target > t ? Math.min(target, t + step) : Math.max(target, t - step); moving = true; }
      const ko = reduced ? 1 : 1 - Math.exp(-dt * 12); yaw += (yawGoal - yaw) * ko; elev += (elevGoal - elev) * ko;
      if (Math.abs(yawGoal - yaw) > 1e-4 || Math.abs(elevGoal - elev) > 1e-4) moving = true; else { yaw = yawGoal; elev = elevGoal; }
      const kh = reduced ? 1 : 1 - Math.exp(-dt * 16), kd = reduced ? 1 : 1 - Math.exp(-dt * 10);
      for (let i = 0; i < n; i++) {
        const hg = i === activeIdx ? 1 : 0, dg = legendLevel >= 0 && lv[i] !== legendLevel ? 1 : 0, h = hover[i], d = dim[i];
        if (h !== hg) { hover[i] = Math.abs(hg - h) < 0.003 ? hg : h + (hg - h) * kh; moving = true; }
        if (d !== dg) { dim[i] = Math.abs(dg - d) < 0.003 ? dg : d + (dg - d) * kd; moving = true; }
      }
      draw(); if (moving) raf = requestAnimationFrame(tick);
    };
    const kick = () => { if (raf) return; last = performance.now(); raf = requestAnimationFrame(tick); };

    const describe = (i) => { const c = model.cells[i]; return c ? (c.count ? nf.format(c.count) + ' ' + noun(c.count) : 'No ' + plural) + ' on ' + dfl.format(dayMs(c.date)) : ''; };
    const refreshActive = () => {
      const next = hovered >= 0 ? hovered : pinned; if (next === activeIdx) return; activeIdx = next;
      if (next >= 0) { const c = model.cells[next]; tip.innerHTML = `<strong>${c.count ? nf.format(c.count) + ' ' + noun(c.count) : 'No ' + plural}</strong><span> on ${dfy.format(dayMs(c.date))}</span><i></i>`; tip.classList.add('on'); tipW = tip.offsetWidth; }
      else tip.classList.remove('on');
      kick();
    };
    const hit = (x, y) => { for (let k = n - 1; k >= 0; k--) { const i = order[k], q = i * 24; if (pointInQuad(polys, q, x, y)) return i; if (faces[i] & 1 && pointInQuad(polys, q + 8, x, y)) return i; if (faces[i] & 2 && pointInQuad(polys, q + 16, x, y)) return i; } return -1; };
    const local = (ev) => { const r = canvas.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    let drag = null;
    canvas.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return; const can = o.orbit && target === 1;
      drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, yaw: yawGoal, elev: elevGoal, moved: false, orbit: can, mouse: ev.pointerType === 'mouse' };
      if (can) try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* optional */ }
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (drag && drag.orbit && ev.pointerId === drag.id) {
        const dx = ev.clientX - drag.x, dyy = ev.clientY - drag.y;
        if (drag.moved || Math.hypot(dx, dyy) > 4) {
          drag.moved = true;
          yawGoal = Math.min(YAW_RANGE[1] - YAW_3D, Math.max(YAW_RANGE[0] - YAW_3D, drag.yaw + dx * 0.006));
          if (drag.mouse) elevGoal = Math.min(ELEV_RANGE[1] - ELEV_3D, Math.max(ELEV_RANGE[0] - ELEV_3D, drag.elev + dyy * 0.004));
          canvas.style.cursor = 'grabbing'; hovered = -1; refreshActive(); kick(); return;
        }
      }
      if (ev.pointerType !== 'mouse') return;
      const [x, y] = local(ev); const i = hit(x, y); if (i !== hovered) { hovered = i; refreshActive(); }
      canvas.style.cursor = o.orbit && target === 1 ? 'grab' : i >= 0 ? 'pointer' : 'default';
    });
    canvas.addEventListener('pointerup', (ev) => {
      if (!drag || ev.pointerId !== drag.id) return; const moved = drag.moved; drag = null;
      if (canvas.hasPointerCapture(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
      canvas.style.cursor = o.orbit && target === 1 ? 'grab' : 'default'; if (moved) return;
      const [x, y] = local(ev); const i = hit(x, y); pinned = i === pinned ? -1 : i; if (ev.pointerType !== 'mouse') hovered = -1; refreshActive();
    });
    canvas.addEventListener('pointercancel', () => { drag = null; });
    canvas.addEventListener('pointerleave', () => { if (drag) return; hovered = -1; refreshActive(); });
    canvas.addEventListener('dblclick', () => { yawGoal = 0; elevGoal = 0; kick(); });
    canvas.addEventListener('keydown', (ev) => {
      const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Escape']; if (!keys.includes(ev.key)) return; ev.preventDefault();
      if (ev.key === 'Escape') { pinned = -1; hovered = -1; refreshActive(); return; }
      let i = pinned >= 0 ? pinned : activeIdx >= 0 ? activeIdx : n - 1;
      if (pinned >= 0 || activeIdx >= 0) { if (ev.key === 'ArrowLeft') i -= 7; if (ev.key === 'ArrowRight') i += 7; if (ev.key === 'ArrowUp') i -= 1; if (ev.key === 'ArrowDown') i += 1; if (ev.key === 'Home') i = 0; if (ev.key === 'End') i = n - 1; }
      i = Math.max(0, Math.min(n - 1, i)); pinned = i; hovered = -1; refreshActive(); announce.textContent = describe(i);
    });
    canvas.addEventListener('blur', () => { pinned = -1; refreshActive(); });

    const setTarget = () => {
      const goal = view === '3d' ? 1 : 0; if (!entered || goal === target) return;
      target = goal; if (goal === 0) { yawGoal = 0; elevGoal = 0; }
      canvas.style.cursor = o.orbit && target === 1 ? 'grab' : 'default'; kick();
    };
    root.querySelector('.sky-toggle').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; view = b.dataset.v; setCorners(); setTarget(); });
    const leg = root.querySelector('.sky-legend');
    leg.addEventListener('mouseover', (e) => { const b = e.target.closest('[data-l]'); if (b) { legendLevel = Number(b.dataset.l); kick(); } });
    leg.addEventListener('mouseleave', () => { legendLevel = -1; kick(); });
    leg.addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (b) { const l = Number(b.dataset.l); legendLevel = legendLevel === l ? -1 : l; kick(); } });

    retheme(); relayout();
    // The 3D view rises out of the flat one the first time it is seen.
    const enter = () => { if (entered) return; entered = true; if (reduced) t = view === '3d' ? 1 : 0; setTarget(); };
    const io = new IntersectionObserver((en) => { if (en.some((x) => x.isIntersecting)) { enter(); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(stage);
    const ro = new ResizeObserver(() => { if (Math.round(stage.clientWidth) !== W) relayout(); });
    ro.observe(stage);
    return { destroy: () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); }, stats: st };
  }

  IQM.skyline = skyline;
  IQM.skylineMath = { buildGrid, computeStats, levelOf, barHeight, riseAt, camera, project };
})(window);
