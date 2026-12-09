/*
 * Repository — the single data API used by every view.
 * Holds an in-memory cache of the tables the signed-in user is allowed to read
 * (Supabase RLS decides what that is) and exposes domain operations.
 */
(function (global) {
  'use strict';
  const IQM = (global.IQM = global.IQM || {});
  const { byPos, nowIso, uuid } = IQM.util;
  const { courseProgress } = IQM.scoring;

  const repo = {
    backend: null,
    me: null,
    s: {}, // state: table name → rows

    async init() {
      const cfg = IQM.config || {};
      const useSupabase = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY;
      this.backend = useSupabase ? IQM.SupabaseBackend(cfg) : IQM.DemoBackend();
      this.me = await this.backend.getSession();
      if (this.me) await this.reload();
      return this.me;
    },
    get mode() { return this.backend ? this.backend.mode : 'demo'; },
    async reload() { this.s = await this.backend.loadAll(); if (this.me) this.me = this.s.profiles.find((p) => p.id === this.me.id) || this.me; },
    async signIn(email, pw) { this.me = await this.backend.signIn(email, pw); await this.reload(); return this.me; },
    async signOut() { await this.backend.signOut(); this.me = null; this.s = {}; },

    // ---------- roles ----------
    get role() { return this.me ? this.me.role : null; },
    isAdmin() { return this.role === 'admin'; },
    isStaff() { return this.role === 'admin' || this.role === 'editor'; },

    // ---------- lookups ----------
    t(table) { return this.s[table] || []; },
    get(table, id) { return this.t(table).find((r) => r.id === id) || null; },
    where(table, field, value) { return this.t(table).filter((r) => r[field] === value); },
    teamName(id) { const t = this.get('teams', id); return t ? t.name : 'No team'; },
    userName(id) { const u = this.get('profiles', id); return u ? u.full_name : 'Unknown user'; },
    learners() { return this.t('profiles').filter((p) => p.role === 'learner' && !p.deactivated); },

    paths() { return this.t('learning_paths').slice().sort(byPos); },
    coursesInPath(pathId) { return this.where('courses', 'path_id', pathId).filter((c) => this.canSeeCourse(c)).sort(byPos); },
    canSeeCourse(c) { return this.isStaff() || (c.status === 'published' && c.visibility === 'internal'); },
    visibleCourses() { return this.t('courses').filter((c) => this.canSeeCourse(c)); },

    /** Full course tree: course → modules → lessons (+ module quiz) and the final assessment. */
    tree(courseId) {
      const course = this.get('courses', courseId);
      if (!course) return null;
      const modules = this.where('modules', 'course_id', courseId).sort(byPos).map((m) => ({
        ...m,
        lessons: this.where('lessons', 'module_id', m.id).sort(byPos),
        quiz: this.t('assessments').find((a) => a.module_id === m.id && a.kind === 'module') || null,
      }));
      const final = this.t('assessments').find((a) => a.course_id === courseId && a.kind === 'final') || null;
      const lessonsFlat = modules.flatMap((m) => m.lessons);
      const minutes = lessonsFlat.reduce((s, l) => s + (Number(l.duration_min) || 0), 0);
      return { course, path: this.get('learning_paths', course.path_id), modules, final, lessonsFlat, minutes };
    },
    questionsFor(assessmentId) { return this.where('questions', 'assessment_id', assessmentId).sort(byPos); },
    courseOfAssessment(a) { return this.get('courses', a.course_id); },

    // ---------- learner progress ----------
    doneLessons(userId) { return new Set(this.t('progress').filter((p) => p.user_id === userId).map((p) => p.lesson_id)); },
    attemptsFor(userId, assessmentId) { return this.t('attempts').filter((a) => a.user_id === userId && a.assessment_id === assessmentId).sort((a, b) => a.created_at.localeCompare(b.created_at)); },
    passed(userId, assessmentId) { return this.t('attempts').some((a) => a.user_id === userId && a.assessment_id === assessmentId && a.passed); },
    bestScore(userId, assessmentId) { const xs = this.attemptsFor(userId, assessmentId); return xs.length ? Math.max(...xs.map((a) => a.score)) : null; },
    progress(userId, courseId) {
      const tree = this.tree(courseId);
      if (!tree) return null;
      return courseProgress(tree, this.doneLessons(userId), (aid) => this.passed(userId, aid));
    },
    enrollment(userId, courseId) { return this.t('enrollments').find((e) => e.user_id === userId && e.course_id === courseId) || null; },
    certificate(userId, courseId) { return this.t('certificates').find((c) => c.user_id === userId && c.course_id === courseId) || null; },

    /** Courses assigned to a user directly, via their team, or to everyone (path assignments expand to their courses). */
    assignmentsFor(user) {
      const out = new Map();
      this.t('assignments').forEach((a) => {
        const applies = a.target_type === 'all' || (a.target_type === 'user' && a.target_id === user.id) || (a.target_type === 'team' && a.target_id === user.team_id);
        if (!applies) return;
        const courses = a.item_type === 'course' ? [this.get('courses', a.item_id)] : this.where('courses', 'path_id', a.item_id);
        courses.filter((c) => c && c.status === 'published' && c.visibility === 'internal').forEach((c) => {
          const prev = out.get(c.id);
          if (!prev || (a.due_date && (!prev.due_date || a.due_date < prev.due_date))) out.set(c.id, { course: c, due_date: a.due_date, assignment: a });
        });
      });
      return [...out.values()];
    },
    /** Where should this learner resume? First incomplete item after their last lesson. */
    nextStep(userId, courseId) {
      const tree = this.tree(courseId); if (!tree) return null;
      const done = this.doneLessons(userId);
      for (const m of tree.modules) {
        for (const l of m.lessons) if (!done.has(l.id)) return { type: 'lesson', id: l.id, title: l.title, module: m };
        if (m.quiz && !this.passed(userId, m.quiz.id)) return { type: 'quiz', id: m.quiz.id, title: m.quiz.title, module: m };
      }
      if (tree.final && !this.passed(userId, tree.final.id)) return { type: 'quiz', id: tree.final.id, title: tree.final.title, final: true };
      return null;
    },

    async touch(courseId, lessonId) {
      const e = this.enrollment(this.me.id, courseId);
      const patch = { last_lesson_id: lessonId || (e && e.last_lesson_id) || null, last_activity_at: nowIso() };
      if (e) Object.assign(e, await this.backend.update('enrollments', e.id, patch));
      else this.s.enrollments.push(await this.backend.insert('enrollments', { id: uuid(), user_id: this.me.id, course_id: courseId, started_at: nowIso(), completed_at: null, ...patch }));
    },
    async completeLesson(courseId, lessonId) {
      if (!this.doneLessons(this.me.id).has(lessonId)) {
        this.s.progress.push(await this.backend.insert('progress', { id: uuid(), user_id: this.me.id, lesson_id: lessonId, course_id: courseId, completed_at: nowIso() }));
      }
      await this.touch(courseId, lessonId);
      return this.checkCompletion(courseId);
    },
    async submitAttempt(assessmentId, answers) {
      const r = await this.backend.submitAttempt(assessmentId, answers, this.me.id);
      this.s.attempts.push(r.attempt);
      const a = this.get('assessments', assessmentId);
      await this.touch(a.course_id, null);
      r.courseCompleted = await this.checkCompletion(a.course_id);
      return r;
    },
    /** Issues a certificate the first time a course is completed. Returns the certificate when newly issued. */
    async checkCompletion(courseId) {
      const p = this.progress(this.me.id, courseId);
      if (!p || !p.complete || this.certificate(this.me.id, courseId)) return null;
      // Issued by the backend (Supabase: issue_certificate RPC re-verifies completion server-side).
      const cert = await this.backend.issueCertificate(courseId, this.me.id);
      if (!cert) return null;
      const e = this.enrollment(this.me.id, courseId); if (e) e.completed_at = cert.issued_at;
      this.s.certificates.push(cert);
      return cert;
    },

    // ---------- generic writes (keep cache in sync) ----------
    async create(table, row) { const r = await this.backend.insert(table, { id: uuid(), ...row }); this.s[table].push(r); return r; },
    async patch(table, id, patch) {
      const r = await this.backend.update(table, id, patch);
      const i = this.s[table].findIndex((x) => x.id === id); if (i >= 0) this.s[table][i] = r;
      return r;
    },
    async destroy(table, id) {
      // Children first (Postgres cascades too; the demo store needs it explicitly).
      const kids = {
        learning_paths: [['courses', 'path_id']],
        courses: [['modules', 'course_id'], ['assessments', 'course_id'], ['enrollments', 'course_id'], ['progress', 'course_id'], ['certificates', 'course_id'], ['content_versions', 'course_id']],
        modules: [['lessons', 'module_id'], ['assessments', 'module_id']],
        assessments: [['questions', 'assessment_id'], ['attempts', 'assessment_id']],
        lessons: [['progress', 'lesson_id']],
        teams: [],
      }[table] || [];
      for (const [childTable, fk] of kids) for (const c of this.where(childTable, fk, id)) await this.destroy(childTable, c.id);
      if (table === 'courses' || table === 'learning_paths') for (const a of this.t('assignments').filter((x) => x.item_id === id)) await this.destroy('assignments', a.id);
      await this.backend.remove(table, id);
      this.s[table] = this.s[table].filter((x) => x.id !== id);
    },
    async touchCourse(courseId) {
      if (!courseId) return;
      await this.patch('courses', courseId, { updated_at: nowIso(), updated_by: this.me.id });
    },

    /** Publish = immutable snapshot in content_versions + version bump. */
    async publishCourse(courseId, note) {
      const tree = this.tree(courseId);
      const snapshot = {
        course: tree.course,
        modules: tree.modules.map((m) => ({ ...m, quiz: m.quiz && { ...m.quiz, questions: this.questionsFor(m.quiz.id) } })),
        final: tree.final && { ...tree.final, questions: this.questionsFor(tree.final.id) },
      };
      const version = (tree.course.version || 0) + 1;
      await this.create('content_versions', { course_id: courseId, version, note: note || 'Published', snapshot, created_by: this.me.id, created_at: nowIso() });
      return this.patch('courses', courseId, { status: 'published', version, updated_at: nowIso(), updated_by: this.me.id });
    },

    async uploadAsset(file, extractedText) {
      const up = await this.backend.upload(file);
      const kind = /pdf/.test(file.type) ? 'pdf' : /video/.test(file.type) ? 'video' : /image/.test(file.type) ? 'image'
        : /presentation|powerpoint|keynote/.test(file.type) || /\.(pptx?|key)$/i.test(file.name) ? 'slides' : 'doc';
      return this.create('content_assets', { name: file.name, kind, url: null, storage_path: up.storage_path, mime: up.mime, size: up.size, extracted_text: extractedText || null, created_by: this.me.id, created_at: nowIso() });
    },
    fileUrl(asset) { return this.backend.fileUrl(asset); },

    /** Global search over paths, courses and lessons the user may see. */
    search(q) {
      q = q.trim().toLowerCase(); if (!q) return [];
      const hit = (...xs) => xs.some((x) => x && String(x).toLowerCase().includes(q));
      const out = [];
      this.paths().forEach((p) => { if (hit(p.title, p.description)) out.push({ type: 'Learning path', title: p.title, sub: p.description, href: `#/path/${p.id}` }); });
      this.visibleCourses().forEach((c) => { if (hit(c.title, c.summary, c.description)) out.push({ type: 'Course', title: c.title, sub: c.summary, href: this.isStaff() ? `#/studio/course/${c.id}` : `#/course/${c.id}` }); });
      this.t('modules').forEach((m) => {
        const c = this.get('courses', m.course_id); if (!c || !this.canSeeCourse(c)) return;
        if (hit(m.title)) out.push({ type: 'Module', title: m.title, sub: c.title, href: this.isStaff() ? `#/studio/course/${c.id}` : `#/course/${c.id}` });
        this.where('lessons', 'module_id', m.id).forEach((l) => {
          if (hit(l.title, l.body)) out.push({ type: 'Lesson', title: l.title, sub: `${c.title} · ${m.title}`, href: this.isStaff() ? `#/studio/course/${c.id}` : `#/learn/${c.id}/${l.id}` });
        });
      });
      return out.slice(0, 30);
    },
  };

  IQM.repo = repo;
})(window);
