// Pilot acceptance targets from the project brief, checked against the seed content.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/core/util.js');
const { validateQuestion } = require('../js/core/scoring.js');
const seed = require('../js/core/seed.js');
const c = seed.buildContent();

test('pilot targets: ≥3 learning paths, ≥10 lessons, ≥20 questions, ≥5 test learners', () => {
  assert.ok(c.learning_paths.length >= 3);
  assert.ok(c.lessons.length >= 10);
  assert.ok(c.questions.length >= 20);
  assert.ok(seed.DEMO_USERS.filter((u) => u.role === 'learner').length >= 5);
});
test('ids are unique across all tables', () => {
  const ids = ['teams', 'learning_paths', 'courses', 'modules', 'lessons', 'assessments', 'questions', 'content_assets'].flatMap((t) => c[t].map((r) => r.id));
  assert.equal(new Set(ids).size, ids.length);
});
test('every seeded question is valid and option ids are unique within it', () => {
  c.questions.forEach((q) => {
    assert.equal(validateQuestion(q), null, q.prompt);
    assert.equal(new Set(q.options.map((o) => o.id)).size, q.options.length);
  });
});
test('referential integrity', () => {
  const has = (t, id) => c[t].some((r) => r.id === id);
  c.courses.forEach((x) => assert.ok(has('learning_paths', x.path_id)));
  c.modules.forEach((x) => assert.ok(has('courses', x.course_id)));
  c.lessons.forEach((x) => { assert.ok(has('modules', x.module_id)); if (x.asset_id) assert.ok(has('content_assets', x.asset_id)); });
  c.assessments.forEach((x) => { assert.ok(has('courses', x.course_id)); if (x.module_id) assert.ok(has('modules', x.module_id)); });
  c.questions.forEach((x) => assert.ok(has('assessments', x.assessment_id)));
});
test('every course has a final assessment', () => {
  c.courses.forEach((co) => assert.ok(c.assessments.some((a) => a.course_id === co.id && a.kind === 'final')));
});
