/*
 * IQM Academy — public pages: landing (shader hero with the IQM logo woven into it) and sign-in.
 * The shader is a dependency-free WebGL port of the "ShaderAnimation" component (three.js not required);
 * the logo is sampled as a texture and lit by the same expanding rings, so the animation sweeps across it.
 */
(function (global) {
  'use strict';
  const IQM = global.IQM;
  const { esc } = IQM.util;
  const { icon, bind, toast, modal, formData } = IQM.ui;
  const repo = IQM.repo;
  const V = (IQM.views = IQM.views || {});
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ======================= Shader background =======================
  const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  const FRAG = `
    #define TWO_PI 6.2831853072
    precision highp float;
    uniform vec2 resolution;
    uniform float time;
    uniform sampler2D logo;
    uniform vec2 logoHalf;     // half extents of the logo in shader units
    uniform vec2 logoCenter;   // centre of the logo in shader units
    uniform float hasLogo;
    uniform vec2 ringCenter;   // centre of the "Q" — the light spreads out from here

    void main(void) {
      vec2 uv0 = (gl_FragCoord.xy * 2.0 - resolution.xy) / min(resolution.x, resolution.y);
      vec2 uv = uv0 - ringCenter;   // rings originate at the Q
      float t = time * 0.05;
      float lineWidth = 0.002;

      // Original ring field (unchanged colours: R/G/B channels offset in time)
      vec3 color = vec3(0.0);
      for (int j = 0; j < 3; j++) {
        for (int i = 0; i < 5; i++) {
          color[j] += lineWidth * float(i * i) / abs(fract(t - 0.01 * float(j) + float(i) * 0.01) * 5.0 - length(uv) + mod(uv.x + uv.y, 0.2));
        }
      }

      if (hasLogo > 0.5) {
        // The logo is static; only its lighting responds to the rings passing over it
        vec2 luv = (uv0 - logoCenter) / logoHalf;
        vec2 tc = vec2(luv.x * 0.5 + 0.5, 0.5 - luv.y * 0.5);
        float inside = step(0.0, tc.x) * step(tc.x, 1.0) * step(0.0, tc.y) * step(tc.y, 1.0);
        vec4 L = texture2D(logo, clamp(tc, 0.0, 1.0)) * inside;
        float energy = clamp(dot(color, vec3(0.3333)), 0.0, 1.6);
        vec3 lit = L.rgb * (0.7 + 1.1 * energy);           // logo glows when a ring crosses it
        color = color * (1.0 - 0.45 * L.a) + lit * L.a;        // rings still sweep over the logo
      }
      gl_FragColor = vec4(color, 1.0);
    }`;

  /** Mounts the shader into `container`. Returns a cleanup function. */
  function mountShader(container, opts = {}) {
    const canvas = document.createElement('canvas');
    canvas.className = 'shader-canvas';
    container.appendChild(canvas);
    const gl = canvas.getContext('webgl', { antialias: true, premultipliedAlpha: false });
    if (!gl) { container.classList.add('no-webgl'); return () => canvas.remove(); }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog); gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(prog, n);
    const uRes = U('resolution'), uTime = U('time'), uHalf = U('logoHalf'), uCenter = U('logoCenter'), uHas = U('hasLogo'), uRing = U('ringCenter');
    gl.uniform1f(uHas, 0);

    const logoAspect = 859 / 345;
    if (opts.logo !== false && IQM.LOGO_DATA_URL) {
      const img = new Image();
      img.onload = () => {
        const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.uniform1i(U('logo'), 0); gl.uniform1f(uHas, 1);
      };
      img.src = IQM.LOGO_DATA_URL;
    }

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = container.clientWidth, h = container.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      // logo size/position in shader units (the short side spans -1..1)
      // Place the logo in the free band between the intro copy and the headline (measured from the DOM).
      const m = Math.min(w, h);
      let cy = h * 0.32, bandH = h * 0.22;
      if (opts.band) { const b = opts.band(); if (b && b.bottom - b.top > 40) { cy = (b.top + b.bottom) / 2; bandH = (b.bottom - b.top) * 0.82; } }
      let halfH = bandH / m;                       // half height in shader units
      let halfW = halfH * logoAspect;
      const maxHalfW = (w / m) * 0.36;             // never wider than ~72% of the screen
      if (halfW > maxHalfW) { halfW = maxHalfW; halfH = halfW / logoAspect; }
      gl.uniform2f(uHalf, halfW, halfH);
      const centerY = (h - 2 * cy) / m;
      gl.uniform2f(uCenter, 0, centerY);
      // The Q's centre inside the logo artwork: 33% across, 44% down
      gl.uniform2f(uRing, (0.33 * 2 - 1) * halfW, centerY + (1 - 0.44 * 2) * halfH);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(container); addEventListener('resize', resize);
    let time = 1, raf = 0, running = true;
    const still = reduceMotion();
    const frame = () => {
      time += 0.05; gl.uniform1f(uTime, time); gl.drawArrays(gl.TRIANGLES, 0, 6);
      if (running && !still) raf = requestAnimationFrame(frame);
    };
    if (still) { time = 18; }
    frame();
    // pause when the tab is hidden
    const vis = () => { if (document.hidden) { cancelAnimationFrame(raf); } else if (running && !still) { raf = requestAnimationFrame(frame); } };
    document.addEventListener('visibilitychange', vis);
    return () => { running = false; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('resize', resize); document.removeEventListener('visibilitychange', vis); const ext = gl.getExtension('WEBGL_lose_context'); ext && ext.loseContext(); canvas.remove(); };
  }
  IQM.mountShader = mountShader;

  let cleanup = null;
  V._teardownPublic = () => { if (cleanup) { cleanup(); cleanup = null; } };

  // ======================= Landing =======================
  V.landing = (host) => {
    V._teardownPublic();
    document.title = 'IQM Academy';
    const verticals = [
      { title: 'Political', color: '#FF5959', text: 'How campaigns, committees and agencies buy media across the election cycle — and how IQM helps them win.', topics: ['Campaign structure and lifecycle', 'Programmatic political media', 'Advertising compliance'] },
      { title: 'Public Affairs', color: '#FFA400', text: 'Issue advocacy, the customers who fund it and the policy debates that drive spend all year round.', topics: ['Political vs. Public Affairs', 'Customer segments', 'Industry issues and campaigns'] },
      { title: 'Healthcare', color: '#64CEFB', text: 'Reaching patients, providers and payers with privacy-safe targeting and the right compliance habits.', topics: ['The healthcare buyer', 'Privacy-safe audiences', 'Measuring outcomes'] },
      { title: 'GTM & Sales Operations', color: '#3FD5AE', text: 'The IQM sales lifecycle, CRM hygiene and the operating rhythm that keeps pipeline healthy.', topics: ['Sales lifecycle', 'HubSpot fundamentals', 'Pipeline OS'] },
    ];
    const links = [['#top', 'Home'], ['#about', 'About'], ['#paths', 'Learning paths'], ['#how', 'How it works'], ['#teams', 'Teams']];
    host.innerHTML = `<div class="landing" id="top">
      <section class="hero">
        <div class="hero-bg" id="hero-bg"></div>
        <div class="hero-shade"></div>
        <div class="hero-inner">
          <nav class="lnav">
            <a class="lbrand" href="#/" aria-label="IQM Academy home"><img src="assets/iqm-logo.png" alt="IQM"><span>Academy</span></a>
            <div class="lpill">${links.map(([h, l]) => `<a href="${h}" data-scroll>${l}</a>`).join('')}<a href="#/login" class="lcta">Sign in ${icon('arrowRight', 14)}</a></div>
            <button class="lburger" data-act="menu" aria-label="Open menu">${icon('menu', 22)}</button>
          </nav>
          <div class="lmenu hidden" id="lmenu">${links.map(([h, l]) => `<a href="${h}" data-scroll>${l}</a>`).join('')}<a href="#/login">Sign in ${icon('arrowRight', 14)}</a></div>
          <div class="lcenter">
            <div class="leyebrow">IQM Academy · Sales, Customer Success &amp; GTM</div>
            <h1 class="lh1"><span>Learn the business.</span><span class="shiny">Lead the market.</span></h1>
            <a class="lbtn" href="#/login">Sign in to IQM Academy <span class="lbtn-arrow">${icon('arrowRight', 18)}</span></a>
          </div>
          <a class="lscroll" href="#about" data-scroll aria-label="Scroll down"><span></span></a>
        </div>
      </section>

      <section class="lsec" id="about">
        <div class="lwrap lgrid2">
          <div data-reveal><div class="lkicker">Why IQM Academy</div><h2 class="lh2">One place to learn how IQM sells, serves and wins.</h2></div>
          <div class="lstack" data-reveal>
            <p>Most of what our best sellers know lives in documents, recordings, Slack threads and their own heads. IQM Academy captures it once, keeps it current, and makes it measurable.</p>
            <div class="lfacts">
              <div><b>Self-serve</b><span>Learn at your pace and resume exactly where you stopped.</span></div>
              <div><b>Measured</b><span>Every module ends with a knowledge check and instant feedback.</span></div>
              <div><b>Owned by experts</b><span>Content is written and approved by IQM subject-matter experts.</span></div>
            </div>
          </div>
        </div>
      </section>

      <section class="lsec" id="paths">
        <div class="lwrap">
          <div class="lhead" data-reveal><div class="lkicker">Learning paths</div><h2 class="lh2">Built for every IQM business unit.</h2></div>
          <div class="lcards four">${verticals.map((p, i) => `<article class="lcard" data-reveal style="--d:${i * 90}ms;--c:${p.color}">
            <div class="lcard-bar"></div>
            <div class="lcard-num">0${i + 1}</div>
            <h3>${esc(p.title)}</h3><p>${esc(p.text)}</p>
            <ul>${p.topics.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          </article>`).join('')}</div>
        </div>
      </section>

      <section class="lsec" id="how">
        <div class="lwrap">
          <div class="lhead" data-reveal><div class="lkicker">How it works</div><h2 class="lh2">Learn. Check. Certify. Improve.</h2></div>
          <div class="lsteps">${[
            ['book', 'Learn', 'Short lessons with reading, video, PDFs and slides, organised into modules.'],
            ['quiz', 'Check', 'A knowledge check after each module, with the reasoning behind every answer.'],
            ['award', 'Certify', 'Pass the final assessment to complete the course and earn a certificate.'],
            ['chart', 'Improve', 'Leaders see completion and knowledge gaps by team, and fix them fast.'],
          ].map(([ic, t, d], i) => `<div class="lstep" data-reveal style="--d:${i * 80}ms"><span class="lstep-ic">${icon(ic, 20)}</span><span class="lstep-n">0${i + 1}</span><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
        </div>
      </section>

      <section class="lsec" id="teams">
        <div class="lwrap">
          <div class="lband" data-reveal>
            <div><div class="lkicker">For every team</div><h2 class="lh2">Political. Public Affairs. Healthcare. GTM.</h2><p>New learning paths, courses and assessments are added by the enablement team without engineering work.</p></div>
            <a class="lbtn light" href="#/login">Get started <span class="lbtn-arrow">${icon('arrowRight', 18)}</span></a>
          </div>
        </div>
      </section>
      <footer class="lfoot"><div class="lwrap row-between"><span class="row"><img src="assets/iqm-logo.png" alt="IQM" style="height:16px"> <span>Academy · Internal training platform</span></span><span>© ${new Date().getFullYear()} IQM Corporation</span></div></footer>
    </div>`;

    const heroEl = host.querySelector('.hero');
    cleanup = mountShader(host.querySelector('#hero-bg'), { band: () => {
      const hr = heroEl.getBoundingClientRect(), top = host.querySelector('.lnav').getBoundingClientRect(), mid = host.querySelector('.leyebrow').getBoundingClientRect();
      return { top: top.bottom - hr.top + 28, bottom: mid.top - hr.top - 24 };
    } });
    setTimeout(() => window.dispatchEvent(new Event('resize')), 400); // re-measure once web fonts settle
    host.querySelectorAll('[data-scroll]').forEach((a) => a.addEventListener('click', (e) => {
      const id = a.getAttribute('href'); const el = id === '#top' ? host.querySelector('.landing') : host.querySelector(id);
      if (!el) return; e.preventDefault(); host.querySelector('#lmenu').classList.add('hidden');
      el.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth' });
    }));
    bind(host, { menu: () => host.querySelector('#lmenu').classList.toggle('hidden') });
    IQM.ui.reveal(host);
  };

  // ======================= Sign in =======================
  V.login = (host) => {
    V._teardownPublic();
    document.title = 'Sign in · IQM Academy';
    const cfg = IQM.config; const demo = repo.mode === 'demo';
    host.innerHTML = `<div class="signin">
      <div class="si-cols"><i class="red"></i><i class="yellow"></i><i class="blue"></i></div><div class="si-vignette"></div><div class="si-noise"></div>
      <div class="si-glow top"></div><div class="si-glow bottom"></div><div class="si-spot a"></div><div class="si-spot b"></div>
      <a class="si-back" href="#/">${icon('left', 16)}IQM Academy</a>
      <div class="si-wrap">
        <div class="si-tilt" id="tilt">
          <div class="si-beams" aria-hidden="true"><i class="b1"></i><i class="b2"></i><i class="b3"></i><i class="b4"></i><s class="c1"></s><s class="c2"></s><s class="c3"></s><s class="c4"></s></div>
          <form class="si-card" id="login-form" novalidate>
            <div class="si-pattern"></div>
            <div class="si-head">
              <div class="si-logo"><img src="assets/iqm-logo.png" alt="IQM"></div>
              <h1>Welcome back</h1>
              <p>Sign in to continue to IQM Academy</p>
            </div>
            <label class="si-field"><span class="si-ic">${icon('mail', 16)}</span><input id="email" name="email" type="email" autocomplete="username" placeholder="Work email (name@iqm.com)" required></label>
            <label class="si-field"><span class="si-ic">${icon('lock', 16)}</span><input id="pw" name="password" type="password" autocomplete="current-password" placeholder="Password" required>
              <button type="button" class="si-eye" data-act="eye" aria-label="Show password">${icon('eyeOff', 16)}</button></label>
            <div class="si-row"><label class="si-check"><input type="checkbox" id="remember" checked><span></span>Remember me</label><button type="button" class="si-link" data-act="forgot">Forgot password?</button></div>
            <div class="err-text hidden" id="login-err" role="alert"></div>
            <button class="si-submit" type="submit" id="login-btn"><span class="si-shine"></span><span class="lbl">Sign in ${icon('arrowRight', 14)}</span></button>
            ${demo || cfg.SSO_PROVIDER ? `<div class="si-or"><span>${demo ? 'or continue as' : 'or'}</span></div>` : ''}
            ${!demo && cfg.SSO_PROVIDER ? `<button type="button" class="si-alt" data-act="sso">${icon('shield', 15)}Continue with company SSO</button>` : ''}
            ${demo ? `<div class="si-demo">
              <button type="button" data-act="demo" data-email="admin@iqm.com"><i style="background:var(--coral)"></i>Admin</button>
              <button type="button" data-act="demo" data-email="editor@iqm.com"><i style="background:var(--orange)"></i>Editor</button>
              <button type="button" data-act="demo" data-email="learner@iqm.com"><i style="background:var(--teal)"></i>Learner</button>
            </div>` : `<p class="si-note">New to IQM Academy? <button type="button" class="si-link strong" data-act="signup">Create your account</button></p>`}
          </form>
        </div>
      </div>
    </div>`;

    // 3D tilt (port of the framer-motion rotateX/rotateY effect)
    const tilt = host.querySelector('#tilt');
    if (!reduceMotion()) {
      tilt.addEventListener('mousemove', (e) => {
        const r = tilt.getBoundingClientRect();
        const x = Math.max(-300, Math.min(300, e.clientX - r.left - r.width / 2)), y = Math.max(-300, Math.min(300, e.clientY - r.top - r.height / 2));
        tilt.style.transform = `rotateX(${(-y / 300) * 10}deg) rotateY(${(x / 300) * 10}deg) translateZ(10px)`;
      });
      tilt.addEventListener('mouseleave', () => { tilt.style.transform = ''; });
    }

    const form = host.querySelector('#login-form');
    const err = host.querySelector('#login-err'); const btn = host.querySelector('#login-btn');
    const go = async (email, pw) => {
      err.classList.add('hidden'); btn.disabled = true; btn.classList.add('loading');
      btn.querySelector('.lbl').innerHTML = '<span class="si-spin"></span>';
      try { const me = await repo.signIn(email, pw); toast(`Welcome back, ${me.full_name.split(' ')[0]}`); const next = sessionStorage.getItem('iqm-next'); sessionStorage.removeItem('iqm-next'); location.hash = next || IQM.app.homeFor(me.role); }
      catch (e) { err.textContent = e.message; err.classList.remove('hidden'); form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake'); }
      finally { btn.disabled = false; btn.classList.remove('loading'); btn.querySelector('.lbl').innerHTML = `Sign in ${icon('arrowRight', 14)}`; }
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = form.email.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'Enter a valid work email.'; err.classList.remove('hidden'); return; }
      if (!form.password.value) { err.textContent = 'Enter your password.'; err.classList.remove('hidden'); return; }
      go(email, form.password.value);
    });
    bind(host, {
      eye: (el) => { const pw = form.password; const show = pw.type === 'password'; pw.type = show ? 'text' : 'password'; el.innerHTML = icon(show ? 'eye' : 'eyeOff', 16); el.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); },
      forgot: async () => {
        if (repo.mode === 'demo') return toast('Contact your IQM Academy administrator to reset your password.');
        const email = form.email.value.trim(); if (!email) return toast('Enter your work email first.', 'warn');
        try { const { error } = await repo.backend.client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); if (error) throw error; toast('Check your inbox for a reset link.'); } catch (e) { toast(e.message, 'error'); }
      },
      demo: (el) => { form.email.value = el.dataset.email; form.password.value = IQM.seed.DEMO_PASSWORD; go(el.dataset.email, IQM.seed.DEMO_PASSWORD); },
      sso: async () => { try { await repo.backend.signInWithSSO(); } catch (e) { toast(e.message, 'error'); } },
      signup: () => modal({
        title: 'Create your account', size: 'sm',
        body: `<div class="field"><label>Full name</label><input class="input" name="name" required></div>
          <div class="field"><label>Work email</label><input class="input" name="email" type="email" placeholder="name@iqm.com"></div>
          <div class="field"><label>Password</label><input class="input" name="pw" type="password" minlength="8"><span class="hint">At least 8 characters.</span></div>`,
        actions: [{ label: 'Cancel' }, { label: 'Create account', kind: 'primary', onClick: async (m) => {
          const d = formData(m);
          if (!d.name.trim() || d.pw.length < 8) throw new Error('Enter your name and a password of at least 8 characters.');
          const p = await repo.backend.signUp(d.email.trim(), d.pw, d.name.trim());
          if (p) { repo.me = p; await repo.reload(); location.hash = IQM.app.homeFor(p.role); } else toast('Check your inbox to confirm your email, then sign in.');
        } }],
      }),
    });
  };
})(window);
