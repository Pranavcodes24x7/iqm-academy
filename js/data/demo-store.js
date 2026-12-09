/*
 * Demo backend — runs entirely in the browser (localStorage + IndexedDB for uploaded files).
 * Implements the same interface as supabase-store.js so the UI never knows which one it is talking to.
 * NOTE: demo mode is for evaluation only. Real access control is enforced by Postgres RLS in Supabase mode.
 */
(function (global) {
  'use strict';
  const IQM = (global.IQM = global.IQM || {});
  const { uuid, nowIso, sid, rng } = IQM.util;
  const KEY = 'iqm-academy-demo-db-v1';
  const SESSION = 'iqm-academy-demo-session';
  const TABLES = ['roles', 'teams', 'profiles', 'learning_paths', 'courses', 'modules', 'lessons', 'content_assets', 'assessments', 'questions', 'attempts', 'enrollments', 'progress', 'assignments', 'certificates', 'content_versions'];

  // ---------- IndexedDB file store ----------
  const idb = {
    open() {
      return new Promise((res, rej) => {
        const r = indexedDB.open('iqm-academy-files', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('files');
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      });
    },
    async put(key, blob) { const db = await this.open(); return new Promise((res, rej) => { const tx = db.transaction('files', 'readwrite'); tx.objectStore('files').put(blob, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); },
    async get(key) { const db = await this.open(); return new Promise((res, rej) => { const tx = db.transaction('files'); const r = tx.objectStore('files').get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  };

  function seedDatabase() {
    const S = IQM.seed;
    const db = S.buildContent();
    TABLES.forEach((t) => { db[t] = db[t] || []; });
    db.profiles = S.DEMO_USERS.map((u) => ({ ...u }));
    db.credentials = S.DEMO_USERS.map((u) => ({ email: u.email, password: S.DEMO_PASSWORD }));
    const admin = db.profiles.find((p) => p.role === 'admin');
    const day = 86400000;
    db.assignments = S.DEMO_ASSIGNMENTS.map((a, i) => ({
      id: sid('assignment:' + i), target_type: a.target_type, target_id: a.target, item_type: a.item_type, item_id: a.item,
      due_date: new Date(Date.now() + a.due * day).toISOString().slice(0, 10), assigned_by: admin.id, created_at: S.T0,
    }));
    db.content_versions = db.courses.map((c) => ({ id: sid('ver:' + c.id), course_id: c.id, version: 1, note: 'Initial pilot version', created_by: admin.id, created_at: S.T0, snapshot: null }));
    seedActivity(db);
    db.schema_version = 2;
    return db;
  }

  /** Generate believable, deterministic learner activity so reports are meaningful on first open. */
  function seedActivity(db) {
    const { scoreAttempt } = IQM.scoring;
    const learners = db.profiles.filter((p) => p.role === 'learner');
    const plan = { // per learner: [ability, {courseKey: stage}] stage: 0 none, 0.x partial, 1 complete
      learner: [0.8, { 'public-affairs': 0.45, gtm: 0 }],
      sam: [0.9, { political: 1, gtm: 1 }],
      maya: [0.6, { gtm: 0.5 }],
      daniel: [0.75, { gtm: 1, 'public-affairs': 0.2 }],
      nora: [0.55, { 'public-affairs': 1, gtm: 0.35 }],
      ethan: [0.5, { political: 0.6, gtm: 0.2 }],
      lena: [0.85, { gtm: 1, political: 0.3 }],
    };
    const hard = new Set(); // make a few questions systematically harder → knowledge gaps
    db.questions.forEach((q, i) => { if (i % 4 === 1) hard.add(q.id); });
    const day = 86400000;
    const span = 0.35; // days between lessons
    learners.forEach((u, ui) => {
      const key = u.email.startsWith('learner') ? 'learner' : u.email.split('.')[0];
      const [ability, stages] = plan[key] || [0.6, {}];
      const rand = rng(ui * 7919 + 13);
      Object.entries(stages).forEach(([ck, stage]) => {
        if (!stage) return;
        const course = db.courses.find((c) => c.id === sid('course:' + ck));
        const mods = db.modules.filter((m) => m.course_id === course.id).sort((a, b) => a.position - b.position);
        const nMods = stage >= 1 ? mods.length : Math.max(1, Math.round(mods.length * stage));
        let t = Date.now() - (9 + Math.floor(rand() * 8)) * day;
        let lastLesson = null;
        const answerFor = (qs) => {
          const answers = {};
          qs.forEach((q) => {
            const p = hard.has(q.id) ? ability - 0.45 : ability + 0.1;
            const correctIds = q.options.filter((o) => o.correct).map((o) => o.id);
            if (rand() < p) answers[q.id] = correctIds;
            else { const wrong = q.options.filter((o) => !o.correct); answers[q.id] = [wrong[Math.floor(rand() * wrong.length)].id]; }
          });
          return answers;
        };
        const attempt = (a, mustPass) => {
          const qs = db.questions.filter((q) => q.assessment_id === a.id);
          for (let k = 0; k < 3; k++) {
            const answers = answerFor(qs);
            if (mustPass && k === 2) qs.forEach((q) => { answers[q.id] = q.options.filter((o) => o.correct).map((o) => o.id); });
            const r = scoreAttempt(qs, answers, a.passing_score);
            t += day * 0.3;
            db.attempts.push({ id: uuid(), assessment_id: a.id, user_id: u.id, answers, score: r.score, passed: r.passed, results: r.results, created_at: new Date(t).toISOString() });
            if (r.passed || !mustPass) break;
          }
        };
        mods.slice(0, nMods).forEach((m) => {
          db.lessons.filter((l) => l.module_id === m.id).forEach((l) => {
            t += day * (span + rand() * 0.5);
            db.progress.push({ id: uuid(), user_id: u.id, lesson_id: l.id, course_id: course.id, completed_at: new Date(t).toISOString() });
            lastLesson = l.id;
          });
          const quiz = db.assessments.find((a) => a.module_id === m.id);
          if (quiz) attempt(quiz, true);
        });
        const enr = { id: uuid(), user_id: u.id, course_id: course.id, started_at: new Date(Date.now() - 25 * day).toISOString(), last_lesson_id: lastLesson, last_activity_at: new Date(Math.min(t, Date.now() - 3600000)).toISOString(), completed_at: null };
        if (stage >= 1) {
          const final = db.assessments.find((a) => a.course_id === course.id && a.kind === 'final');
          attempt(final, true);
          enr.completed_at = enr.last_activity_at = new Date(Math.min(t, Date.now() - 3600000)).toISOString();
          db.certificates.push({ id: uuid(), user_id: u.id, course_id: course.id, credential_code: 'IQM-' + Math.floor(100000 + rand() * 899999), issued_at: enr.completed_at });
        }
        db.enrollments.push(enr);
      });
    });
  }

  /** Upgrade data saved by earlier versions without touching anyone's progress, attempts or certificates. */
  function migrate(db) {
    const v = db.schema_version || 1;
    if (v < 2) {
      const fresh = IQM.seed.buildContent();
      const lessons = new Map(fresh.lessons.map((l) => [l.id, l]));
      (db.lessons || []).forEach((l) => { const f = lessons.get(l.id); if (f && /> (Sample content|Capability claims)|must be confirmed/i.test(l.body || '')) l.body = f.body; });
      const seedCourses = new Set(fresh.courses.map((c) => c.id));
      (db.courses || []).forEach((c) => { if (seedCourses.has(c.id) && c.sme_review === 'pending') c.sme_review = 'approved'; });
      db.schema_version = 2;
    }
    TABLES.forEach((t) => { db[t] = db[t] || []; });
    return db;
  }

  function load() {
    try { const raw = localStorage.getItem(KEY); if (raw) { const db = migrate(JSON.parse(raw)); save(db); return db; } } catch (e) { console.warn('Saved data unreadable, starting fresh', e); }
    const db = seedDatabase(); save(db); return db;
  }
  function save(db) {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { IQM.ui && IQM.ui.toast('Browser storage is full — large files are kept in IndexedDB, but text data could not be saved.', 'error'); throw e; }
  }

  function DemoBackend() {
    let db = load();
    const listeners = [];
    const api = {
      mode: 'demo',
      async getSession() {
        const id = localStorage.getItem(SESSION);
        return id ? db.profiles.find((p) => p.id === id) || null : null;
      },
      async signIn(email, password) {
        email = String(email || '').trim().toLowerCase();
        const cred = db.credentials.find((c) => c.email === email);
        if (!cred || cred.password !== password) throw new Error('Incorrect email or password.');
        const p = db.profiles.find((x) => x.email === email);
        if (!p) throw new Error('No profile exists for this account.');
        if (p.deactivated) throw new Error('This account has been deactivated. Contact an administrator.');
        localStorage.setItem(SESSION, p.id);
        return p;
      },
      async signUp() { throw new Error('Ask an IQM Academy administrator to create your account.'); },
      async signInWithSSO() { throw new Error('Company SSO is not enabled yet.'); },
      async signOut() { localStorage.removeItem(SESSION); },
      onAuthChange(fn) { listeners.push(fn); },

      async loadAll() {
        const out = {};
        TABLES.forEach((t) => { out[t] = JSON.parse(JSON.stringify(db[t] || [])); });
        return out;
      },
      async insert(table, row) {
        const r = { id: row.id || uuid(), created_at: nowIso(), ...row };
        db[table].push(r); save(db); return { ...r };
      },
      async update(table, id, patch) {
        const r = db[table].find((x) => x.id === id);
        if (!r) throw new Error('Record not found');
        Object.assign(r, patch); save(db); return { ...r };
      },
      async remove(table, id) {
        db[table] = db[table].filter((x) => x.id !== id); save(db);
      },
      async removeWhere(table, field, value) {
        db[table] = db[table].filter((x) => x[field] !== value); save(db);
      },
      /** Learners never receive correct-answer flags (mirrors the get_assessment_questions RPC). */
      async learnerQuestions(assessmentId) {
        return db.questions.filter((q) => q.assessment_id === assessmentId).sort((a, b) => a.position - b.position)
          .map((q) => ({ id: q.id, assessment_id: q.assessment_id, position: q.position, type: q.type, prompt: q.prompt, points: q.points, options: q.options.map((o) => ({ id: o.id, text: o.text })) }));
      },
      /** Scored "server side" (mirrors the submit_attempt RPC). */
      async submitAttempt(assessmentId, answers, userId) {
        const a = db.assessments.find((x) => x.id === assessmentId);
        const qs = db.questions.filter((q) => q.assessment_id === assessmentId);
        const used = db.attempts.filter((x) => x.assessment_id === assessmentId && x.user_id === userId).length;
        if (a.max_attempts && used >= a.max_attempts) throw new Error('No attempts remaining for this assessment.');
        const r = IQM.scoring.scoreAttempt(qs, answers, a.passing_score);
        const row = { id: uuid(), assessment_id: assessmentId, user_id: userId, answers, score: r.score, passed: r.passed, results: r.results, created_at: nowIso() };
        db.attempts.push(row); save(db);
        return { attempt: { ...row }, ...r };
      },
      async issueCertificate(courseId, userId) {
        const cert = { id: uuid(), user_id: userId, course_id: courseId, credential_code: 'IQM-' + Math.random().toString(36).slice(2, 8).toUpperCase(), issued_at: nowIso() };
        db.certificates.push(cert);
        const e = db.enrollments.find((x) => x.user_id === userId && x.course_id === courseId); if (e) e.completed_at = cert.issued_at;
        save(db); return { ...cert };
      },
      async upload(file) {
        const key = uuid();
        await idb.put(key, file);
        return { storage_path: 'idb:' + key, size: file.size, mime: file.type };
      },
      async fileUrl(asset) {
        if (!asset) return null;
        if (asset.storage_path && asset.storage_path.startsWith('idb:')) {
          const blob = await idb.get(asset.storage_path.slice(4));
          return blob ? URL.createObjectURL(blob) : null;
        }
        return asset.url || null;
      },
      async createUser(profile, password) {
        const email = profile.email.trim().toLowerCase();
        if (db.profiles.some((p) => p.email === email)) throw new Error('A user with this email already exists.');
        const p = { id: uuid(), created_at: nowIso(), ...profile, email };
        db.profiles.push(p); db.credentials.push({ email, password: password || IQM.seed.DEMO_PASSWORD }); save(db);
        return { ...p };
      },
      async aiGenerate() { return null; }, // demo uses the local draft generator
      async aiAnswer() { return null; },
      async aiCover() { return null; },
      reset() { localStorage.removeItem(KEY); localStorage.removeItem(SESSION); },
    };
    return api;
  }

  IQM.DemoBackend = DemoBackend;
})(window);
