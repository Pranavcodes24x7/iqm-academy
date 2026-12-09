// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/core/util.js');
const { scoreAttempt, validateQuestion, courseProgress } = require('../js/core/scoring.js');

const single = { id: 'q1', type: 'single', points: 1, options: [{ id: 'a', correct: false }, { id: 'b', correct: true }] };
const multi = { id: 'q2', type: 'multi', points: 1, options: [{ id: 'a', correct: true }, { id: 'b', correct: true }, { id: 'c', correct: false }] };

test('single choice: correct option scores', () => {
  const r = scoreAttempt([single], { q1: ['b'] }, 70);
  assert.equal(r.score, 100); assert.equal(r.passed, true);
});
test('single choice: two selections is wrong even if one is correct', () => {
  assert.equal(scoreAttempt([single], { q1: ['a', 'b'] }, 70).score, 0);
});
test('multi-select is all-or-nothing', () => {
  assert.equal(scoreAttempt([multi], { q2: ['a'] }, 70).score, 0);
  assert.equal(scoreAttempt([multi], { q2: ['a', 'b', 'c'] }, 70).score, 0);
  assert.equal(scoreAttempt([multi], { q2: ['b', 'a'] }, 70).score, 100);
});
test('duplicate selections are ignored', () => {
  assert.equal(scoreAttempt([multi], { q2: ['a', 'a', 'b'] }, 70).score, 100);
});
test('unanswered questions are incorrect; weighted points and pass mark', () => {
  const heavy = { ...single, id: 'q3', points: 3 };
  const r = scoreAttempt([single, heavy], { q3: ['b'] }, 75);
  assert.equal(r.score, 75); assert.equal(r.passed, true);
  assert.equal(scoreAttempt([single, heavy], { q1: ['b'] }, 75).passed, false);
});
test('results expose correct options and explanation for feedback', () => {
  const r = scoreAttempt([{ ...single, explanation: 'Because.' }], { q1: ['a'] }, 50);
  assert.deepEqual(r.results[0].correct_option_ids, ['b']);
  assert.equal(r.results[0].explanation, 'Because.');
});
test('empty assessment scores 0', () => { assert.equal(scoreAttempt([], {}, 0).score, 0); });

test('validateQuestion', () => {
  assert.match(validateQuestion({ type: 'single', prompt: '', options: [] }), /required/);
  assert.match(validateQuestion({ type: 'single', prompt: 'Q', options: [{ text: 'a' }] }), /two/);
  assert.match(validateQuestion({ type: 'single', prompt: 'Q', options: [{ text: 'a' }, { text: 'b' }] }), /correct/);
  assert.match(validateQuestion({ type: 'single', prompt: 'Q', options: [{ text: 'a', correct: true }, { text: 'b', correct: true }] }), /exactly one/);
  assert.equal(validateQuestion({ type: 'multi', prompt: 'Q', options: [{ text: 'a', correct: true }, { text: 'b', correct: true }] }), null);
});

test('courseProgress: final unlocks only after all modules, completion requires final', () => {
  const tree = { modules: [{ id: 'm1', lessons: [{ id: 'l1' }, { id: 'l2' }], quiz: { id: 'qz' } }, { id: 'm2', lessons: [{ id: 'l3' }], quiz: null }], final: { id: 'fin' } };
  let passed = new Set();
  let p = courseProgress(tree, new Set(['l1', 'l2', 'l3']), (id) => passed.has(id));
  assert.equal(p.finalUnlocked, false); assert.equal(p.complete, false);
  passed = new Set(['qz']);
  p = courseProgress(tree, new Set(['l1', 'l2', 'l3']), (id) => passed.has(id));
  assert.equal(p.finalUnlocked, true); assert.equal(p.complete, false); assert.equal(p.percent, 80);
  passed.add('fin');
  p = courseProgress(tree, new Set(['l1', 'l2', 'l3']), (id) => passed.has(id));
  assert.equal(p.complete, true); assert.equal(p.percent, 100);
});
