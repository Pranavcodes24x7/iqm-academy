/*
 * Course cover images.
 *  1. An image uploaded by an admin/editor (stored in the content library), or
 *  2. an AI-generated image (Supabase Edge Function `ai-cover`, stored the same way), or
 *  3. a built-in illustrated cover chosen from the course topic (political, public affairs,
 *     healthcare, sales & GTM, data, general) so a card never looks empty.
 * Covers render synchronously as the illustration and are swapped for the stored image once its URL resolves.
 */
(function (global) {
  'use strict';
  const IQM = global.IQM;
  const urlCache = new Map();

  // Order matters: more specific topics first ("Public Affairs" courses often mention politics).
  const TOPICS = [
    ['affairs', /public affairs|advocacy|policy|coalition|government|regulat/i],
    ['health', /health|medical|pharma|patient|clinic|hospital/i],
    ['political', /politic|election|campaign|ballot|voter|candidate/i],
    ['sales', /sales|gtm|pipeline|hubspot|crm|revenue|deal|commercial|account/i],
    ['data', /data|analytic|programmatic|ctv|targeting|measurement|report/i],
  ];
  function topicOf(course) {
    const path = course && IQM.repo.get('learning_paths', course.path_id);
    const text = `${course.title} ${path ? path.title : ''}`; // title + path decide the topic; summaries are too noisy
    const hit = TOPICS.find(([, re]) => re.test(text));
    return hit ? hit[0] : 'general';
  }
  const colorOf = (course) => { const p = course && IQM.repo.get('learning_paths', course.path_id); return (p && p.color) || '#64CEFB'; };
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)); return `rgb(${c.join(',')})`; };

  /** Illustrated cover (inline SVG). */
  function art(course, id) {
    const c = colorOf(course), t = topicOf(course);
    const g = 'cv' + (id || Math.random().toString(36).slice(2, 8));
    const W = 640, H = 320;
    const motif = {
      political: `<g fill="#fff" opacity=".92">
          <rect x="250" y="226" width="200" height="14" rx="2"/><rect x="262" y="214" width="176" height="12" rx="2" opacity=".85"/>
          ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${274 + i * 30}" y="160" width="12" height="54" rx="2" opacity=".9"/>`).join('')}
          <rect x="262" y="148" width="176" height="12" rx="2"/><path d="M276 148 Q350 70 424 148Z"/><rect x="345" y="58" width="10" height="34" rx="3"/><circle cx="350" cy="54" r="7"/></g>
        <g fill="none" stroke="#fff" stroke-width="3" opacity=".75"><rect x="470" y="168" width="78" height="70" rx="6"/><path d="M490 168v-14h38v14M492 198h34"/></g>
        <path d="M499 150l10-24 14 8-10 24z" fill="#fff" opacity=".9"/>`,
      affairs: `<g fill="#fff" opacity=".92"><path d="M250 128 L360 80 L470 128Z"/><rect x="258" y="130" width="204" height="10" rx="2"/>
          ${[0, 1, 2, 3, 4].map((i) => `<rect x="${272 + i * 40}" y="146" width="16" height="74" rx="3" opacity=".9"/>`).join('')}<rect x="250" y="222" width="220" height="16" rx="2"/></g>
        <g fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round" opacity=".8"><path d="M488 92h86a10 10 0 0 1 10 10v36a10 10 0 0 1-10 10h-50l-20 16v-16h-16a10 10 0 0 1-10-10v-36a10 10 0 0 1 10-10z"/><path d="M500 112h60M500 128h40"/></g>`,
      health: `<g fill="#fff" opacity=".95"><rect x="326" y="96" width="48" height="140" rx="10"/><rect x="280" y="142" width="140" height="48" rx="10"/></g>
        <path d="M110 250 H230 L250 210 L272 284 L296 196 L316 250 H560" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" opacity=".7"/>`,
      sales: `<g fill="#fff">${[[250, 60], [300, 96], [350, 132], [400, 170], [450, 214]].map(([x, h], i) => `<rect x="${x}" y="${250 - h}" width="34" height="${h}" rx="5" opacity="${0.55 + i * 0.09}"/>`).join('')}</g>
        <path d="M236 200 L300 150 L352 168 L470 70" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M448 66 L474 66 L474 92" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
      data: `<g stroke="#fff" stroke-width="2.5" opacity=".6"><path d="M260 210 L330 120 L410 170 L470 90 M330 120 L380 230 L410 170 M260 210 L380 230"/></g>
        <g fill="#fff">${[[260, 210, 12], [330, 120, 16], [410, 170, 13], [470, 90, 18], [380, 230, 10]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`,
      general: `<g fill="none" stroke="#fff" stroke-width="3" opacity=".85"><path d="M260 120 L350 80 L440 120 L350 160Z" fill="#fff" fill-opacity=".9"/><path d="M290 136v44c0 14 120 14 120 0v-44"/><path d="M440 120v56"/></g><circle cx="440" cy="182" r="7" fill="#fff"/>`,
    }[t];
    return `<svg class="cover-art" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="${g}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(c, -0.55)}"/><stop offset=".55" stop-color="${shade(c, -0.15)}"/><stop offset="1" stop-color="${shade(c, 0.25)}"/></linearGradient>
        <radialGradient id="${g}r" cx=".78" cy=".1" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#${g}b)"/><rect width="${W}" height="${H}" fill="url(#${g}r)"/>
      <circle cx="90" cy="300" r="150" fill="#fff" opacity=".06"/><circle cx="600" cy="40" r="110" fill="#000" opacity=".08"/>
      <path d="M0 260 Q160 220 320 250 T640 230 V320 H0Z" fill="#000" opacity=".12"/>
      <g opacity=".22"><path d="M40 0h26L-14 320h-26z" fill="#fff"/><path d="M84 0h12L16 320H4z" fill="#fff"/></g>
      ${motif}
    </svg>`;
  }

  /** Cover markup: illustration now, stored image swapped in by hydrate(). */
  function html(course, cls = '') {
    if (!course) return '';
    const asset = course.cover_asset_id ? IQM.repo.get('content_assets', course.cover_asset_id) : null;
    const direct = !asset && course.cover_url ? course.cover_url : '';
    return `<div class="ccover ${cls}" ${asset ? `data-cover-asset="${asset.id}"` : ''}>${direct ? `<img src="${IQM.util.esc(direct)}" alt="" loading="lazy">` : art(course, course.id.slice(0, 8))}</div>`;
  }

  async function hydrate(root) {
    const els = root.querySelectorAll('[data-cover-asset]');
    for (const el of els) {
      const id = el.dataset.coverAsset;
      try {
        let url = urlCache.get(id);
        if (!url) { url = await IQM.repo.fileUrl(IQM.repo.get('content_assets', id)); if (url) urlCache.set(id, url); }
        if (!url) continue;
        const img = new Image(); img.alt = ''; img.decoding = 'async';
        img.onload = () => { el.querySelector('.cover-art')?.remove(); el.prepend(img); img.classList.add('in'); };
        img.src = url;
      } catch (e) { /* keep the illustration */ }
    }
  }
  const forget = (assetId) => urlCache.delete(assetId);

  /** Ask the backend for an AI cover (Supabase only). Resolves to the updated course or null. */
  async function generate(course) {
    const repo = IQM.repo;
    if (repo.mode !== 'supabase') return null;
    const path = repo.get('learning_paths', course.path_id);
    const res = await repo.backend.aiCover({ courseId: course.id, title: course.title, summary: course.summary || '', path: path ? path.title : '' });
    if (!res || !res.asset) return null;
    repo.s.content_assets.push(res.asset);
    const i = repo.s.courses.findIndex((c) => c.id === course.id); if (i >= 0 && res.course) repo.s.courses[i] = res.course;
    return res.course;
  }
  const aiAvailable = () => IQM.repo.mode === 'supabase';

  IQM.covers = { art, html, hydrate, forget, generate, aiAvailable, topicOf };
})(window);
