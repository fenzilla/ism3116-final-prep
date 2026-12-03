/*
 * quiz-core.js: quiz logic shared by the browser app and Node (validate.js).
 * Loading, shuffling, grading and picking questions. No DOM access here.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QuizCore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var AOTA = 'All of the other answers are true';
  var CHAPTERS = [5, 6, 10, 11];
  var PER_CHAPTER_FINAL = 10;

  /** Small seedable PRNG (mulberry32). Returns a function giving [0, 1). */
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Fisher–Yates shuffle. Returns a new array; does not modify the input. */
  function shuffle(list, rng) {
    var r = rng || Math.random;
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  /** Check the data file's shape. Throws on anything malformed. */
  function parseQuestions(data) {
    if (!data || !Array.isArray(data.questions)) throw new Error('Question file has no "questions" array');
    var seen = {};
    data.questions.forEach(function (q, i) {
      var where = 'question #' + (i + 1) + ' (' + (q && q.id) + ')';
      if (!q || typeof q.id !== 'string' || !q.id) throw new Error(where + ': missing id');
      if (seen[q.id]) throw new Error(where + ': duplicate id');
      seen[q.id] = true;
      if (CHAPTERS.indexOf(q.chapter) === -1) throw new Error(where + ': bad chapter');
      if (typeof q.question !== 'string' || !q.question.trim()) throw new Error(where + ': empty question');
      if (!Array.isArray(q.choices) || q.choices.length !== 4) throw new Error(where + ': needs exactly 4 choices');
      q.choices.forEach(function (c) {
        if (typeof c !== 'string' || !c.trim()) throw new Error(where + ': empty choice');
      });
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) throw new Error(where + ': answer must be 0-3');
    });
    return data.questions;
  }

  /**
   * Load the practice file: fetch() in the browser, fs in Node.
   * Resolves to { questions, chapters } after checking the file's shape.
   */
  function loadData(src) {
    var read;
    if (typeof window === 'undefined' && typeof require === 'function') {
      var fs = require('fs');
      read = Promise.resolve().then(function () { return JSON.parse(fs.readFileSync(src, 'utf8')); });
    } else {
      read = fetch(src, { cache: 'no-cache' }).then(function (res) {
        if (!res.ok) throw new Error('Could not load ' + src + ' (' + res.status + ')');
        return res.json();
      });
    }
    return read.then(function (data) {
      return { questions: parseQuestions(data), chapters: data.chapters || {} };
    });
  }
  function loadQuestions(src) {
    return loadData(src).then(function (d) { return d.questions; });
  }

  /** Text of the keyed correct choice. */
  function correctText(q) {
    return q.choices[q.answer];
  }

  /**
   * Shuffle a question's choices for display. Each displayed choice remembers the
   * index it had in the source file (`orig`), so grading follows the choice itself,
   * not its position. "All of the other answers are true" always stays last.
   */
  function prepareQuestion(q, rng) {
    var items = q.choices.map(function (text, orig) { return { text: text, orig: orig }; });
    var pinned = items.filter(function (c) { return c.text === AOTA; });
    var free = items.filter(function (c) { return c.text !== AOTA; });
    return {
      id: q.id,
      chapter: q.chapter,
      question: q.question,
      choices: shuffle(free, rng).concat(pinned),
      source: q
    };
  }

  /** Grade a displayed choice (an element of prepared.choices) against its question. */
  function isCorrect(prepared, choice) {
    var q = prepared.source || prepared;
    return !!choice && choice.orig === q.answer && choice.text === q.choices[q.answer];
  }

  function byChapter(questions, chapter) {
    return questions.filter(function (q) { return q.chapter === chapter; });
  }

  /** Quiz Game: random questions from the selected chapters. count = number or 'all'. */
  function pickQuiz(questions, chapters, count, rng) {
    var pool = questions.filter(function (q) { return chapters.indexOf(q.chapter) !== -1; });
    var picked = shuffle(pool, rng);
    if (count !== 'all') picked = picked.slice(0, Math.min(Number(count), picked.length));
    return picked;
  }

  /** Practice Final: 10 random questions from each chapter, no repeats, chapters mixed. */
  function pickPracticeFinal(questions, rng, perChapter) {
    var n = perChapter || PER_CHAPTER_FINAL;
    var out = [];
    CHAPTERS.forEach(function (ch) {
      var pool = byChapter(questions, ch);
      if (pool.length < n) throw new Error('Chapter ' + ch + ' has only ' + pool.length + ' questions');
      out = out.concat(shuffle(pool, rng).slice(0, n));
    });
    return shuffle(out, rng);
  }

  return {
    AOTA: AOTA,
    CHAPTERS: CHAPTERS,
    PER_CHAPTER_FINAL: PER_CHAPTER_FINAL,
    makeRng: makeRng,
    shuffle: shuffle,
    parseQuestions: parseQuestions,
    loadData: loadData,
    loadQuestions: loadQuestions,
    correctText: correctText,
    prepareQuestion: prepareQuestion,
    isCorrect: isCorrect,
    byChapter: byChapter,
    pickQuiz: pickQuiz,
    pickPracticeFinal: pickPracticeFinal
  };
});
