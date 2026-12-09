/*
 * Learning activity — minutes spent learning per day, per learner.
 * Real minutes come from the data: each completed lesson counts its duration, each assessment attempt
 * ~1.5 minutes per question. In demo mode a seeded year of history is added so the heat map is not empty;
 * that sample is clearly labelled in the UI and never added in Supabase mode.
 */
(function (global) {
  'use strict';
  const IQM = global.IQM;
  const DAY = 86400000;
  const key = (iso) => String(iso).slice(0, 10);
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

  /** Real minutes per day for a set of user ids (null = everyone). Returns Map<YYYY-MM-DD, minutes>. */
  function realMinutes(userIds) {
    const repo = IQM.repo; const out = new Map();
    const add = (d, m) => out.set(d, (out.get(d) || 0) + m);
    const lessonMins = new Map(repo.t('lessons').map((l) => [l.id, Number(l.duration_min) || 5]));
    const qCount = new Map(); repo.t('questions').forEach((q) => qCount.set(q.assessment_id, (qCount.get(q.assessment_id) || 0) + 1));
    repo.t('progress').forEach((p) => { if (!userIds || userIds.has(p.user_id)) add(key(p.completed_at), lessonMins.get(p.lesson_id) || 5); });
    repo.t('attempts').forEach((a) => { if (!userIds || userIds.has(a.user_id)) add(key(a.created_at), Math.max(3, Math.round((qCount.get(a.assessment_id) || 3) * 1.5))); });
    return out;
  }

  /** Seeded sample year (demo only): quiet weekends, a couple of busy stretches, mostly short sessions. */
  function sampleMinutes(userId, endMs) {
    const r = IQM.util.rng(hash(userId));
    const out = new Map(); let mood = 0.5;
    const bursts = [0, 1, 2].map(() => ({ at: r(), w: 0.04 + r() * 0.06, g: 0.5 + r() }));
    for (let i = 0; i < 365; i++) {
      const ms = endMs - (364 - i) * DAY; const x = i / 364; const dow = new Date(ms).getUTCDay(); const wknd = dow === 0 || dow === 6;
      let heat = 0.15; bursts.forEach((b) => { heat += b.g * Math.exp(-((x - b.at) ** 2) / (2 * b.w ** 2)); });
      mood = mood * 0.85 + r() * 0.15; heat *= 0.5 + mood;
      if (r() < Math.min(0.85, (wknd ? 0.12 : 0.38) + heat * 0.35)) out.set(new Date(ms).toISOString().slice(0, 10), Math.round(5 + -Math.log(1 - r()) * (8 + heat * 22) * (wknd ? 0.6 : 1)));
    }
    return out;
  }

  /** Daily minutes for one learner as [{date, count}], plus whether sample data is included. */
  function forUser(userId) {
    const repo = IQM.repo;
    const real = realMinutes(new Set([userId]));
    const merged = new Map(real);
    const demo = repo.mode === 'demo';
    if (demo) {
      // sample history stops before the user's first real activity so real data is never overwritten
      const firstReal = [...real.keys()].sort()[0];
      const end = firstReal ? Date.parse(firstReal + 'T00:00:00Z') - DAY : Date.now() - 2 * DAY;
      sampleMinutes(userId, Math.floor(end / DAY) * DAY).forEach((m, d) => merged.set(d, (merged.get(d) || 0) + m));
    }
    return { days: [...merged].map(([date, count]) => ({ date, count })), sample: demo, realTotal: [...real.values()].reduce((a, b) => a + b, 0) };
  }

  /** Org-wide minutes per day for the last `n` days (for dashboards). */
  function orgSeries(n = 30, userIds = null) {
    const repo = IQM.repo;
    const ids = userIds || new Set(repo.learners().map((u) => u.id));
    const map = new Map();
    ids.forEach((id) => forUser(id).days.forEach((d) => map.set(d.date, (map.get(d.date) || 0) + d.count)));
    const today = Math.floor(Date.now() / DAY) * DAY;
    return Array.from({ length: n }, (_, i) => { const ms = today - (n - 1 - i) * DAY; const d = new Date(ms).toISOString().slice(0, 10); return { date: d, value: map.get(d) || 0 }; });
  }

  IQM.activity = { realMinutes, sampleMinutes, forUser, orgSeries };
})(window);
