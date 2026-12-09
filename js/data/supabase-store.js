/*
 * Supabase backend — Postgres + Auth + Storage + Edge Functions.
 * Access control is enforced in the database with Row Level Security (see supabase/schema.sql):
 *  - learners only read published internal content and their own progress / attempts / certificates
 *  - correct answers are never sent to learners (get_assessment_questions RPC)
 *  - attempts are scored inside Postgres (submit_attempt RPC), so scores cannot be forged by the client
 */
(function (global) {
  'use strict';
  const IQM = (global.IQM = global.IQM || {});
  const TABLES = ['roles', 'teams', 'profiles', 'learning_paths', 'courses', 'modules', 'lessons', 'content_assets', 'assessments', 'questions', 'attempts', 'enrollments', 'progress', 'assignments', 'certificates', 'content_versions'];
  const BUCKET = 'course-assets';

  function SupabaseBackend(cfg) {
    if (!global.supabase || !global.supabase.createClient) throw new Error('Supabase client library failed to load. Check your network connection.');
    const sb = global.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
    const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
    const domainOk = (email) => !cfg.ALLOWED_EMAIL_DOMAINS?.length || cfg.ALLOWED_EMAIL_DOMAINS.some((d) => email.toLowerCase().endsWith('@' + d.toLowerCase()));

    async function profileFor(user) {
      if (!user) return null;
      const { data, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (error) throw new Error(error.message);
      if (data && data.deactivated) { await sb.auth.signOut(); throw new Error('This account has been deactivated. Contact an administrator.'); }
      return data;
    }

    return {
      mode: 'supabase',
      client: sb,
      async getSession() { const { data } = await sb.auth.getSession(); return profileFor(data.session && data.session.user); },
      async signIn(email, password) {
        if (!domainOk(email)) throw new Error('Please use your IQM company email.');
        const data = must(await sb.auth.signInWithPassword({ email, password }));
        const p = await profileFor(data.user);
        if (!p) throw new Error('Your profile is still being created. Try again in a moment.');
        return p;
      },
      async signUp(email, password, fullName) {
        if (!domainOk(email)) throw new Error('Please use your IQM company email.');
        const data = must(await sb.auth.signUp({ email, password, options: { data: { full_name: fullName }, emailRedirectTo: location.origin + location.pathname } }));
        return data.session ? profileFor(data.user) : null; // null → confirmation email sent
      },
      async signInWithSSO() {
        must(await sb.auth.signInWithOAuth({ provider: cfg.SSO_PROVIDER, options: { redirectTo: location.origin + location.pathname, scopes: cfg.SSO_PROVIDER === 'azure' ? 'email' : undefined } }));
      },
      async signOut() { await sb.auth.signOut(); },
      onAuthChange(fn) { sb.auth.onAuthStateChange((evt) => fn(evt)); },

      async loadAll() {
        const results = await Promise.all(TABLES.map((t) => sb.from(t).select('*').limit(10000)));
        const out = {};
        results.forEach((r, i) => { if (r.error) console.warn(TABLES[i], r.error.message); out[TABLES[i]] = r.data || []; });
        return out;
      },
      async insert(table, row) { return must(await sb.from(table).insert(row).select().single()); },
      async update(table, id, patch) { return must(await sb.from(table).update(patch).eq('id', id).select().single()); },
      async remove(table, id) { must(await sb.from(table).delete().eq('id', id)); },
      async removeWhere(table, field, value) { must(await sb.from(table).delete().eq(field, value)); },
      async learnerQuestions(assessmentId) { return must(await sb.rpc('get_assessment_questions', { p_assessment_id: assessmentId })); },
      async submitAttempt(assessmentId, answers) {
        const r = must(await sb.rpc('submit_attempt', { p_assessment_id: assessmentId, p_answers: answers }));
        return { attempt: r.attempt, score: r.score, passed: r.passed, results: r.results };
      },
      async issueCertificate(courseId) { return must(await sb.rpc('issue_certificate', { p_course_id: courseId })); },
      async upload(file) {
        const path = `${crypto.randomUUID()}/${file.name.replace(/[^\w.\-]+/g, '_')}`;
        must(await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false }));
        return { storage_path: path, size: file.size, mime: file.type };
      },
      async fileUrl(asset) {
        if (!asset) return null;
        if (asset.storage_path) { const d = must(await sb.storage.from(BUCKET).createSignedUrl(asset.storage_path, 3600)); return d.signedUrl; }
        return asset.url || null;
      },
      async createUser() { throw new Error('In Supabase mode, colleagues join by signing in with their IQM email. You can then set their role and team here.'); },
      async aiGenerate(payload) {
        const { data, error } = await sb.functions.invoke(cfg.AI_QUIZ_FUNCTION, { body: payload });
        if (error) throw new Error(error.message || 'AI generation failed');
        return data;
      },
      async aiAnswer(payload) {
        const { data, error } = await sb.functions.invoke(cfg.AI_ASSISTANT_FUNCTION, { body: payload });
        if (error) throw new Error(error.message || 'Assistant unavailable');
        return data;
      },
      async aiCover(payload) {
        const { data, error } = await sb.functions.invoke(cfg.AI_COVER_FUNCTION || 'ai-cover', { body: payload });
        if (error) throw new Error(error.message || 'Image generation failed');
        return data;
      },
      reset() {},
    };
  }

  IQM.SupabaseBackend = SupabaseBackend;
})(window);
