/*
 * IQM Academy — assessment scoring + progress rules.
 * Pure functions: used by the demo store, mirrored by the `submit_attempt` SQL function,
 * and covered by tests/scoring.test.js.
 */
(function (global) {
  'use strict';
  const IQM = (global.IQM = global.IQM || {});

  /**
   * Score an attempt.
   * - single: correct when the one chosen option is the correct option
   * - multi:  all-or-nothing — the chosen set must equal the correct set exactly
   * @param {Array} questions  [{id, type, points, options:[{id, correct}], explanation}]
   * @param {Object} answers   { [questionId]: string[] optionIds }
   * @param {number} passingScore 0..100
   */
  function scoreAttempt(questions, answers, passingScore) {
    let earned = 0, total = 0;
    const results = questions.map((q) => {
      const pts = Number(q.points) > 0 ? Number(q.points) : 1;
      total += pts;
      const chosen = [...new Set((answers && answers[q.id]) || [])].sort();
      const correct = q.options.filter((o) => o.correct).map((o) => o.id).sort();
      const isCorrect = q.type === 'single'
        ? chosen.length === 1 && correct.includes(chosen[0])
        : chosen.length === correct.length && chosen.every((id, i) => id === correct[i]);
      if (isCorrect) earned += pts;
      return { question_id: q.id, correct: isCorrect, chosen, correct_option_ids: correct, explanation: q.explanation || '' };
    });
    const score = total ? Math.round((earned / total) * 100) : 0;
    return { score, passed: score >= (Number(passingScore) || 0), earned, total, results };
  }

  /** Validate a question as authored in the quiz builder. Returns an error string or null. */
  function validateQuestion(q) {
    if (!q.prompt || !q.prompt.trim()) return 'Question text is required.';
    const opts = (q.options || []).filter((o) => o.text && o.text.trim());
    if (opts.length < 2) return 'Add at least two answer options.';
    const nCorrect = opts.filter((o) => o.correct).length;
    if (nCorrect === 0) return 'Mark the correct answer.';
    if (q.type === 'single' && nCorrect !== 1) return 'Multiple choice questions need exactly one correct answer.';
    return null;
  }

  /**
   * Compute a learner's progress through one course.
   * @param {Object} tree  { course, modules:[{...module, lessons:[], quiz}], final }
   * @param {Set} doneLessonIds
   * @param {Function} passedAssessment (assessmentId) => boolean
   */
  function courseProgress(tree, doneLessonIds, passedAssessment) {
    let units = 0, done = 0;
    const modules = tree.modules.map((m) => {
      const lessonsDone = m.lessons.filter((l) => doneLessonIds.has(l.id)).length;
      const quizPassed = m.quiz ? passedAssessment(m.quiz.id) : true;
      units += m.lessons.length + (m.quiz ? 1 : 0);
      done += lessonsDone + (m.quiz && quizPassed ? 1 : 0);
      return { id: m.id, lessonsDone, lessonsTotal: m.lessons.length, quizPassed, complete: lessonsDone === m.lessons.length && quizPassed };
    });
    const modulesComplete = modules.every((m) => m.complete);
    const finalPassed = tree.final ? passedAssessment(tree.final.id) : modulesComplete;
    if (tree.final) { units += 1; if (finalPassed) done += 1; }
    const percent = units ? Math.round((done / units) * 100) : 0;
    return { percent, modules, modulesComplete, finalUnlocked: modulesComplete, finalPassed, complete: modulesComplete && finalPassed, units, done };
  }

  IQM.scoring = { scoreAttempt, validateQuestion, courseProgress };
  if (typeof module !== 'undefined') module.exports = IQM.scoring;
})(typeof window !== 'undefined' ? window : globalThis);
