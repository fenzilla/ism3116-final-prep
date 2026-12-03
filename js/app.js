/* ISM 3116 Final Exam Prep: UI. Quiz logic lives in quiz-core.js. */
(function () {
  'use strict';
  var Q = window.QuizCore;
  var CH = Q.CHAPTERS;
  var LETTERS = ['A', 'B', 'C', 'D'];
  var STORE_KEY = 'ism3116-final-prep-v1';

  // ---------------------------------------------------------------- storage
  var storageOk = true;
  var memoryStore = null;
  function defaultProgress() {
    return { mastered: {}, quizBest: null, finalBest: null, finalHistory: [], theme: null };
  }
  function loadProgress() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      var p = raw ? JSON.parse(raw) : {};
      var d = defaultProgress();
      for (var k in d) if (!(k in p)) p[k] = d[k];
      return p;
    } catch (e) {
      storageOk = false;
      return memoryStore || (memoryStore = defaultProgress());
    }
  }
  function saveProgress(p) {
    memoryStore = p;
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(p)); }
    catch (e) { storageOk = false; showStorageNote(); }
  }
  function update(fn) { var p = loadProgress(); fn(p); saveProgress(p); return p; }
  function showStorageNote() { var n = document.getElementById('storage-note'); if (n) n.hidden = storageOk; }

  // ---------------------------------------------------------------- dom helpers
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), v);
      else if (v === true) node.setAttribute(k, '');
      else node.setAttribute(k, v);
    }
    for (var i = 2; i < arguments.length; i++) append(node, arguments[i]);
    return node;
  }
  function append(node, child) {
    if (child == null || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(node, c); }); return; }
    node.appendChild(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
  }
  function announce(msg) {
    var s = document.getElementById('sr-status');
    s.textContent = '';
    setTimeout(function () { s.textContent = msg; }, 30);
  }
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }
  function chapterName(ch) { return 'Ch ' + ch + ': ' + (chapterTitles[ch] || ''); }
  function focusHeading() {
    var h = view.querySelector('h2');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }

  // ---------------------------------------------------------------- data + routing
  var questions = [];
  var chapterTitles = {};
  var view = document.getElementById('view');
  var keyHandler = null;

  var routes = { home: renderHome, study: renderStudy, flash: renderFlash, quiz: renderQuiz, final: renderFinal };
  function currentRoute() {
    var r = (location.hash || '#home').slice(1);
    return routes[r] ? r : 'home';
  }
  function render(opts) {
    var r = currentRoute();
    document.querySelectorAll('.tabs a').forEach(function (a) {
      if (a.getAttribute('data-route') === r) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    keyHandler = null;
    view.innerHTML = '';
    routes[r]();
    if (!opts || opts.focus !== false) focusHeading();
    window.scrollTo(0, 0);
  }
  function rerender() { render({ focus: false }); }

  document.addEventListener('keydown', function (e) {
    if (!keyHandler || e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    keyHandler(e);
  });

  // ---------------------------------------------------------------- theme
  var themeBtn = document.getElementById('theme-toggle');
  function applyThemeLabel() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    themeBtn.querySelector('.theme-icon').textContent = dark ? '☀' : '☾';
    themeBtn.querySelector('.theme-label').textContent = dark ? 'Light' : 'Dark';
    themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  }
  themeBtn.addEventListener('click', function () {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    update(function (p) { p.theme = next; });
    applyThemeLabel();
  });

  // ---------------------------------------------------------------- shared bits
  function setMastered(id, on) {
    update(function (p) { if (on) p.mastered[id] = true; else delete p.mastered[id]; });
  }
  function chapterChips(selected, multi, onChange, includeAll) {
    var wrap = el('div', { class: 'chips', role: 'group', 'aria-label': 'Chapters' });
    var opts = (includeAll ? ['all'] : []).concat(CH);
    opts.forEach(function (c) {
      var on = multi ? selected.indexOf(c) !== -1 : selected === c;
      wrap.appendChild(el('button', {
        type: 'button', class: 'chip', 'aria-pressed': on ? 'true' : 'false',
        title: c === 'all' ? 'All chapters' : chapterName(c),
        onclick: function () { onChange(c); }
      }, c === 'all' ? 'All chapters' : 'Chapter ' + c));
    });
    return wrap;
  }

  // ================================================================= HOME
  function renderHome() {
    var p = loadProgress();
    var masteredCount = questions.filter(function (q) { return p.mastered[q.id]; }).length;
    var perCh = CH.map(function (ch) {
      var list = Q.byChapter(questions, ch);
      var m = list.filter(function (q) { return p.mastered[q.id]; }).length;
      return { ch: ch, total: list.length, mastered: m };
    });
    function modeCard(href, title, desc) {
      return el('a', { href: href, class: 'card mode-card' }, el('h3', { text: title }), el('p', { text: desc }));
    }
    append(view, [
      el('h2', { text: 'Get ready for the final' }),
      el('p', { class: 'lede', text: questions.length + ' practice questions covering Chapters 5, 6, 10 and 11. Pick a mode to start.' }),
      el('div', { class: 'mode-grid' },
        modeCard('#study', 'Study Guide', 'Browse every practice question by chapter. Search, and reveal answers when you are ready.'),
        modeCard('#flash', 'Flashcards', 'Question on the front, answer on the back. Sort cards into "Got it" and "Review again."'),
        modeCard('#quiz', 'Quiz Game', 'Choose chapters and length. Instant feedback, score and streak.'),
        modeCard('#final', 'Practice Final', '40 questions, 10 from each chapter, like the real exam. Score at the end.')
      ),
      el('section', { class: 'card stack', style: 'margin-top:18px', 'aria-labelledby': 'progress-h' },
        el('h3', { id: 'progress-h', text: 'Your progress' }),
        el('div', { class: 'stats' },
          stat('Mastered', masteredCount + ' / ' + questions.length, pct(masteredCount, questions.length)),
          stat('Best quiz', p.quizBest ? p.quizBest.pct + '% (' + p.quizBest.score + '/' + p.quizBest.total + ')' : '—'),
          stat('Best practice final', p.finalBest ? p.finalBest.pct + '% (' + p.finalBest.score + '/40)' : '—'),
          stat('Finals taken', String((p.finalHistory || []).length))
        ),
        el('div', { class: 'stats' }, perCh.map(function (c) {
          return stat('Chapter ' + c.ch + ' mastered', c.mastered + ' / ' + c.total, pct(c.mastered, c.total));
        })),
        el('p', { class: 'muted small', text: 'A question counts as mastered when you answer it correctly in a quiz or practice final, or mark it "Got it" in Flashcards. Missing it later removes it. Progress is saved only in this browser.' }),
        el('div', { class: 'row' },
          el('button', { type: 'button', class: 'btn btn-danger', onclick: resetProgress }, 'Reset progress')
        )
      )
    ]);
  }
  function stat(label, value, meter) {
    return el('div', { class: 'stat' },
      el('div', { class: 'label', text: label }),
      el('div', { class: 'value', text: value }),
      meter != null ? el('div', { class: 'meter', role: 'img', 'aria-label': meter + '%' }, el('span', { style: 'width:' + meter + '%' })) : null);
  }
  function resetProgress() {
    if (!window.confirm('Reset all saved progress (mastered questions and best scores)? This cannot be undone.')) return;
    var theme = loadProgress().theme;
    var fresh = defaultProgress(); fresh.theme = theme;
    saveProgress(fresh);
    flash = null; quiz = null; finalExam = null;
    announce('Progress reset.');
    rerender();
  }

  // ================================================================= STUDY GUIDE
  var study = { chapter: 'all', term: '', revealAll: false, revealed: {} };
  function renderStudy() {
    var listHost = el('div');
    var countEl = el('p', { class: 'muted small', 'aria-live': 'polite' });
    var search = el('input', {
      type: 'search', placeholder: 'Search questions and answers…', 'aria-label': 'Search questions',
      value: study.term, oninput: function () { study.term = search.value; drawList(); }
    });
    var revealBtn = el('button', {
      type: 'button', class: 'btn btn-secondary', 'aria-pressed': study.revealAll ? 'true' : 'false',
      onclick: function () {
        study.revealAll = !study.revealAll; study.revealed = {};
        revealBtn.setAttribute('aria-pressed', study.revealAll ? 'true' : 'false');
        revealBtn.textContent = study.revealAll ? 'Hide all answers' : 'Show all answers';
        drawList();
      }
    }, study.revealAll ? 'Hide all answers' : 'Show all answers');

    append(view, [
      el('h2', { text: 'Study Guide' }),
      el('p', { class: 'lede', text: 'Browse the practice questions by chapter. Try to answer before you reveal.' }),
      el('div', { class: 'toolbar stack' },
        chapterChips(study.chapter, false, function (c) { study.chapter = c; rerender(); }, true),
        el('div', { class: 'row' }, el('div', { class: 'spacer', style: 'min-width:220px' }, search), revealBtn),
        countEl
      ),
      listHost
    ]);

    function drawList() {
      var term = study.term.trim().toLowerCase();
      var list = questions.filter(function (q) {
        if (study.chapter !== 'all' && q.chapter !== study.chapter) return false;
        if (!term) return true;
        return (q.question + ' ' + q.choices.join(' ')).toLowerCase().indexOf(term) !== -1;
      });
      countEl.textContent = list.length + ' question' + (list.length === 1 ? '' : 's') + (term ? ' match "' + study.term.trim() + '"' : '');
      listHost.innerHTML = '';
      var ul = el('ol', { class: 'q-list' });
      list.forEach(function (q) {
        var isOpen = study.revealAll || !!study.revealed[q.id];
        var li = el('li', { class: 'card q-item' + (isOpen ? ' revealed' : '') });
        var btn = el('button', {
          type: 'button', class: 'btn btn-ghost', 'aria-expanded': isOpen ? 'true' : 'false',
          onclick: function () {
            var open = !li.classList.contains('revealed');
            li.classList.toggle('revealed', open);
            study.revealed[q.id] = open;
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
            btn.textContent = open ? 'Hide answer' : 'Show answer';
            if (open) announce('Answer: ' + Q.correctText(q));
          }
        }, isOpen ? 'Hide answer' : 'Show answer');
        append(li, [
          el('div', { class: 'q-meta', text: q.id + ' · Chapter ' + q.chapter }),
          el('p', { class: 'q-text' }, highlight(q.question, term)),
          el('ul', { class: 'choice-list' }, q.choices.map(function (c, i) {
            return el('li', { class: i === q.answer ? 'is-answer' : '' },
              el('span', { class: 'letter', text: LETTERS[i] + '.' }), highlight(c, term),
              i === q.answer ? el('span', { class: 'answer-tag', text: '✓ Correct answer' }) : null);
          })),
          btn
        ]);
        ul.appendChild(li);
      });
      if (!list.length) listHost.appendChild(el('p', { class: 'card muted', text: 'No questions match your search.' }));
      else listHost.appendChild(ul);
    }
    drawList();
  }
  function highlight(text, term) {
    if (!term) return text;
    var out = []; var lower = text.toLowerCase(); var i = 0; var j;
    while ((j = lower.indexOf(term, i)) !== -1) {
      if (j > i) out.push(text.slice(i, j));
      out.push(el('mark', { text: text.slice(j, j + term.length) }));
      i = j + term.length;
    }
    out.push(text.slice(i));
    return out;
  }

  // ================================================================= FLASHCARDS
  var flash = null; // { chapter, deck:[q], index, flipped, got:[], again:[] }
  function newFlash(chapter, fromList) {
    var pool = fromList || (chapter === 'all' ? questions : Q.byChapter(questions, chapter));
    flash = { chapter: chapter, deck: Q.shuffle(pool), index: 0, flipped: false, got: [], again: [] };
  }
  function renderFlash() {
    if (!flash) newFlash('all');
    var f = flash;
    append(view, [
      el('h2', { text: 'Flashcards' }),
      el('p', { class: 'lede', text: 'Flip the card, then sort it. Cards marked "Review again" can be studied as their own deck.' }),
      el('div', { class: 'stack', style: 'margin-bottom:16px' },
        chapterChips(f.chapter, false, function (c) { newFlash(c); rerender(); }, true))
    ]);
    var wrap = el('div', { class: 'flash-wrap' });
    view.appendChild(wrap);

    if (f.index >= f.deck.length) {
      append(wrap, el('div', { class: 'card stack', style: 'text-align:center' },
        el('h3', { text: 'Deck finished!' }),
        el('p', {}, 'Got it: ', el('strong', { text: String(f.got.length) }), ' · Review again: ', el('strong', { text: String(f.again.length) })),
        el('div', { class: 'row', style: 'justify-content:center' },
          f.again.length ? el('button', { type: 'button', class: 'btn', onclick: function () {
            var again = f.again.slice(); newFlash(f.chapter, again); rerender();
          } }, 'Study "Review again" pile (' + f.again.length + ')') : null,
          el('button', { type: 'button', class: 'btn btn-secondary', onclick: function () { newFlash(f.chapter); rerender(); } }, 'Restart full deck')
        )));
      return;
    }

    var q = f.deck[f.index];
    var card = el('button', {
      type: 'button', class: 'flashcard' + (f.flipped ? ' back' : ''),
      'aria-label': (f.flipped ? 'Answer: ' + Q.correctText(q) : 'Question: ' + q.question) + '. Press to flip.',
      onclick: flip
    },
      el('div', { class: 'side-label', text: (f.flipped ? 'Answer' : 'Question') + ' · Chapter ' + q.chapter }),
      el('div', { class: 'face', text: f.flipped ? Q.correctText(q) : q.question }),
      el('div', { class: 'hint', text: f.flipped ? 'Tap to see the question again' : 'Tap or press Space to flip' })
    );
    var gotBtn = el('button', { type: 'button', class: 'btn btn-ok', onclick: function () { sort(true); } }, '✓ Got it');
    var againBtn = el('button', { type: 'button', class: 'btn btn-secondary', onclick: function () { sort(false); } }, '↻ Review again');
    append(wrap, [
      el('div', { class: 'piles' },
        el('span', {}, 'Card ', el('strong', { text: (f.index + 1) + ' / ' + f.deck.length })),
        el('span', {}, 'Got it: ', el('strong', { text: String(f.got.length) }), ' · Review again: ', el('strong', { text: String(f.again.length) }))),
      el('div', { class: 'progress' }, el('span', { style: 'width:' + pct(f.index, f.deck.length) + '%' })),
      card,
      el('div', { class: 'flash-actions' }, againBtn, gotBtn),
      el('p', { class: 'muted small', style: 'text-align:center;margin-top:12px', text: 'Keyboard: Space flips · ← Review again · → Got it' })
    ]);

    function flip() { f.flipped = !f.flipped; rerender(); var c = view.querySelector('.flashcard'); if (c) c.focus(); }
    function sort(got) {
      (got ? f.got : f.again).push(q);
      setMastered(q.id, got);
      f.index++; f.flipped = false;
      announce(got ? 'Marked got it.' : 'Marked review again.');
      rerender();
      var c = view.querySelector('.flashcard') || view.querySelector('.flash-wrap .btn');
      if (c) c.focus();
    }
    keyHandler = function (e) {
      if (e.key === ' ' && e.target === document.body) { e.preventDefault(); flip(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); sort(true); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); sort(false); }
    };
  }

  // ================================================================= QUIZ GAME
  var quizSetup = { chapters: CH.slice(), count: 10 };
  var quiz = null; // { items:[prepared], index, score, streak, bestStreak, picked:{}, missed:[], done }
  function startQuiz(list) {
    quiz = {
      items: list.map(function (q) { return Q.prepareQuestion(q); }),
      index: 0, score: 0, streak: 0, bestStreak: 0, picked: null, missed: [], done: false
    };
    rerender(); focusHeading();
  }
  function renderQuiz() {
    if (!quiz) return renderQuizSetup();
    if (quiz.done) return renderQuizEnd();
    var z = quiz; var item = z.items[z.index];
    var answered = z.picked !== null;
    var optionsEl = el('div', { class: 'options', role: 'group', 'aria-label': 'Answer choices' });
    item.choices.forEach(function (c, i) {
      var cls = 'option';
      var mark = '';
      if (answered) {
        if (Q.isCorrect(item, c)) { cls += ' correct'; mark = '✓ Correct'; }
        else if (z.picked === i) { cls += ' wrong'; mark = '✗ Your answer'; }
      }
      optionsEl.appendChild(el('button', {
        type: 'button', class: cls, disabled: answered, onclick: function () { choose(i); }
      }, el('span', { class: 'key', 'aria-hidden': 'true', text: String(i + 1) }), el('span', { text: c.text }),
        mark ? el('span', { class: 'mark', text: mark }) : null));
    });
    var feedback = null;
    if (answered) {
      var right = Q.isCorrect(item, item.choices[z.picked]);
      feedback = el('div', { class: 'feedback ' + (right ? 'ok' : 'bad'), role: 'status' },
        right ? 'Correct!' : ['Incorrect. Correct answer: ', el('span', { class: 'answer-text', text: Q.correctText(item.source) })]);
    }
    var last = z.index === z.items.length - 1;
    var nextBtn = answered ? el('button', { type: 'button', class: 'btn btn-lg', id: 'next-btn', onclick: next }, last ? 'See results' : 'Next question →') : null;
    append(view, [
      el('h2', { text: 'Quiz Game' }),
      el('div', { class: 'hud' },
        el('span', {}, 'Question ', el('strong', { text: (z.index + 1) + ' / ' + z.items.length })),
        el('span', {}, 'Score ', el('strong', { text: String(z.score) })),
        el('span', {}, 'Streak ', el('strong', { text: String(z.streak) + (z.streak >= 3 ? ' 🔥' : '') })),
        el('span', {}, 'Best streak ', el('strong', { text: String(z.bestStreak) }))),
      el('div', { class: 'progress' }, el('span', { style: 'width:' + pct(z.index + (answered ? 1 : 0), z.items.length) + '%' })),
      el('div', { class: 'card' },
        el('div', { class: 'q-meta', text: 'Chapter ' + item.chapter }),
        el('p', { class: 'question-title', text: item.question }),
        optionsEl, feedback,
        el('div', { class: 'nav-row' }, nextBtn,
          el('button', { type: 'button', class: 'btn btn-ghost', onclick: function () {
            if (window.confirm('Quit this quiz? Your score so far will not be saved.')) { quiz = null; rerender(); }
          } }, 'Quit quiz'))),
      el('p', { class: 'muted small', style: 'margin-top:10px', text: 'Keyboard: press 1–4 to answer, Enter for next.' })
    ]);
    if (answered) { var nb = document.getElementById('next-btn'); if (nb) nb.focus(); }

    function choose(i) {
      if (z.picked !== null) return;
      z.picked = i;
      var right = Q.isCorrect(item, item.choices[i]);
      if (right) { z.score++; z.streak++; z.bestStreak = Math.max(z.bestStreak, z.streak); }
      else { z.streak = 0; z.missed.push(item.source); }
      setMastered(item.id, right);
      announce(right ? 'Correct!' : 'Incorrect. Correct answer: ' + Q.correctText(item.source));
      rerender();
    }
    function next() {
      if (last) {
        z.done = true;
        update(function (p) {
          var score = { score: z.score, total: z.items.length, pct: pct(z.score, z.items.length), date: new Date().toISOString() };
          if (!p.quizBest || score.pct > p.quizBest.pct || (score.pct === p.quizBest.pct && score.total > p.quizBest.total)) p.quizBest = score;
        });
      } else { z.index++; z.picked = null; }
      rerender(); focusHeading();
    }
    keyHandler = function (e) {
      var n = parseInt(e.key, 10);
      if (!answered && n >= 1 && n <= item.choices.length) { e.preventDefault(); choose(n - 1); }
      else if (answered && e.key === 'Enter' && e.target === document.body) { e.preventDefault(); next(); }
    };
  }
  function renderQuizSetup() {
    var s = quizSetup;
    var poolSize = questions.filter(function (q) { return s.chapters.indexOf(q.chapter) !== -1; }).length;
    var countOpts = [10, 20, 'all'];
    append(view, [
      el('h2', { text: 'Quiz Game' }),
      el('p', { class: 'lede', text: 'Instant feedback after every question. Build a streak!' }),
      el('div', { class: 'card stack' },
        el('fieldset', {}, el('legend', { text: 'Chapters' }),
          chapterChips(s.chapters, true, function (c) {
            var i = s.chapters.indexOf(c);
            if (i === -1) s.chapters.push(c); else s.chapters.splice(i, 1);
            s.chapters.sort(function (a, b) { return a - b; });
            rerender();
          }, false)),
        el('fieldset', {}, el('legend', { text: 'Number of questions' }),
          el('div', { class: 'chips' }, countOpts.map(function (c) {
            var id = 'count-' + c;
            return [el('input', { type: 'radio', name: 'qcount', id: id, class: 'chip-input', checked: s.count === c,
              onchange: function () { s.count = c; rerender(); var r = document.getElementById(id); if (r) r.focus(); } }),
              el('label', { for: id, class: 'chip' }, c === 'all' ? 'All (' + poolSize + ')' : String(c))];
          }))),
        el('div', { class: 'row' },
          el('button', { type: 'button', class: 'btn btn-lg', disabled: !s.chapters.length, onclick: function () {
            startQuiz(Q.pickQuiz(questions, s.chapters, s.count));
          } }, 'Start quiz'),
          !s.chapters.length ? el('span', { class: 'muted small', text: 'Pick at least one chapter.' }) : null)
      )
    ]);
  }
  function renderQuizEnd() {
    var z = quiz; var total = z.items.length;
    var best = loadProgress().quizBest;
    append(view, [
      el('h2', { text: 'Quiz results' }),
      el('div', { class: 'card stack' },
        el('div', { class: 'score-big', text: z.score + ' / ' + total }),
        el('p', { class: 'muted', style: 'margin:0', text: pct(z.score, total) + '% correct · Best streak this quiz: ' + z.bestStreak +
          (best ? ' · Your best quiz: ' + best.pct + '%' : '') }),
        el('div', { class: 'row' },
          z.missed.length ? el('button', { type: 'button', class: 'btn', onclick: function () { startQuiz(Q.shuffle(z.missed)); } }, 'Retry missed (' + z.missed.length + ')') : null,
          el('button', { type: 'button', class: 'btn btn-secondary', onclick: function () { quiz = null; rerender(); } }, 'New quiz'))
      ),
      el('h3', { style: 'margin-top:22px', text: z.missed.length ? 'Questions you missed' : 'Perfect score, nothing missed!' }),
      z.missed.length ? el('ol', { class: 'result-list' }, z.missed.map(function (q) {
        return el('li', { class: 'result-item bad' },
          el('div', { class: 'q-meta', text: q.id + ' · Chapter ' + q.chapter }),
          el('p', { class: 'q-text', text: q.question }),
          el('div', { class: 'line' }, el('span', { class: 'lbl', text: 'Correct answer: ' }), el('span', { class: 'correct-ans', text: Q.correctText(q) })));
      })) : null
    ]);
  }

  // ================================================================= PRACTICE FINAL
  var finalExam = null; // { items:[prepared], answers:[idx|null], index, submitted, score }
  function renderFinal() {
    if (!finalExam) return renderFinalIntro();
    if (finalExam.submitted) return renderFinalResults();
    var x = finalExam; var item = x.items[x.index];
    var answeredCount = x.answers.filter(function (a) { return a !== null; }).length;
    var optionsEl = el('div', { class: 'options', role: 'group', 'aria-label': 'Answer choices' });
    item.choices.forEach(function (c, i) {
      optionsEl.appendChild(el('button', {
        type: 'button', class: 'option', 'aria-pressed': x.answers[x.index] === i ? 'true' : 'false',
        onclick: function () { x.answers[x.index] = i; announce('Selected ' + LETTERS[i]); rerender(); var b = view.querySelectorAll('.option')[i]; if (b) b.focus(); }
      }, el('span', { class: 'key', 'aria-hidden': 'true', text: LETTERS[i] }), el('span', { text: c.text })));
    });
    function go(i) { x.index = i; rerender(); var h = view.querySelector('.question-title'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } }
    append(view, [
      el('h2', { text: 'Practice Final' }),
      el('div', { class: 'hud' },
        el('span', {}, 'Question ', el('strong', { text: (x.index + 1) + ' / ' + x.items.length })),
        el('span', {}, 'Answered ', el('strong', { text: answeredCount + ' / ' + x.items.length }))),
      el('div', { class: 'progress' }, el('span', { style: 'width:' + pct(answeredCount, x.items.length) + '%' })),
      el('div', { class: 'card' },
        el('p', { class: 'question-title', text: item.question }),
        optionsEl,
        el('div', { class: 'nav-row' },
          el('button', { type: 'button', class: 'btn btn-secondary', disabled: x.index === 0, onclick: function () { go(x.index - 1); } }, '← Previous'),
          x.index < x.items.length - 1
            ? el('button', { type: 'button', class: 'btn', onclick: function () { go(x.index + 1); } }, 'Next →')
            : el('button', { type: 'button', class: 'btn btn-ok', onclick: submit }, 'Submit exam')),
        el('nav', { class: 'navigator', 'aria-label': 'Jump to question' }, x.items.map(function (_, i) {
          return el('button', {
            type: 'button', class: x.answers[i] !== null ? 'answered' : '', 'aria-current': i === x.index ? 'true' : null,
            'aria-label': 'Question ' + (i + 1) + (x.answers[i] !== null ? ', answered' : ', not answered'),
            onclick: function () { go(i); }
          }, String(i + 1));
        }))
      ),
      el('div', { class: 'row', style: 'margin-top:14px' },
        el('button', { type: 'button', class: 'btn btn-ok', onclick: submit }, 'Submit exam'),
        el('span', { class: 'spacer' }),
        el('button', { type: 'button', class: 'btn btn-ghost', onclick: function () {
          if (window.confirm('Leave this practice final? Your answers will be lost.')) { finalExam = null; rerender(); }
        } }, 'Quit')),
      el('p', { class: 'muted small', style: 'margin-top:10px', text: 'No feedback until you submit. Keyboard: A–D to choose, ← → to move.' })
    ]);
    function submit() {
      var left = x.items.length - x.answers.filter(function (a) { return a !== null; }).length;
      var msg = left ? 'You have ' + left + ' unanswered question' + (left === 1 ? '' : 's') + '. Submit anyway?' : 'Submit your practice final?';
      if (!window.confirm(msg)) return;
      x.score = 0;
      x.items.forEach(function (it, i) {
        var right = x.answers[i] !== null && Q.isCorrect(it, it.choices[x.answers[i]]);
        if (right) x.score++;
        setMastered(it.id, right);
      });
      x.submitted = true;
      update(function (p) {
        var rec = { score: x.score, pct: pct(x.score, 40), date: new Date().toISOString() };
        p.finalHistory = (p.finalHistory || []).concat([rec]).slice(-20);
        if (!p.finalBest || rec.score > p.finalBest.score) p.finalBest = rec;
      });
      rerender(); focusHeading();
    }
    keyHandler = function (e) {
      var k = e.key.toUpperCase(); var i = LETTERS.indexOf(k);
      if (i !== -1 && i < item.choices.length) { e.preventDefault(); x.answers[x.index] = i; rerender(); }
      else if (e.key === 'ArrowRight' && x.index < x.items.length - 1) { e.preventDefault(); go(x.index + 1); }
      else if (e.key === 'ArrowLeft' && x.index > 0) { e.preventDefault(); go(x.index - 1); }
    };
  }
  function renderFinalIntro() {
    var best = loadProgress().finalBest;
    append(view, [
      el('h2', { text: 'Practice Final' }),
      el('p', { class: 'lede', text: 'Set up like the real exam: 40 multiple-choice questions, 10 drawn at random from each chapter.' }),
      el('div', { class: 'card stack' },
        el('ul', { style: 'margin:0;padding-left:20px' },
          el('li', { text: '40 questions: 10 each from Chapters 5, 6, 10 and 11' }),
          el('li', { text: 'No feedback while you work. Change answers any time before submitting.' }),
          el('li', { text: 'Your score and a full review appear at the end.' })),
        best ? el('p', { class: 'muted', style: 'margin:0', text: 'Your best so far: ' + best.score + '/40 (' + best.pct + '%)' }) : null,
        el('div', {}, el('button', { type: 'button', class: 'btn btn-lg', onclick: function () {
          var items = Q.pickPracticeFinal(questions).map(function (q) { return Q.prepareQuestion(q); });
          finalExam = { items: items, answers: items.map(function () { return null; }), index: 0, submitted: false, score: 0 };
          rerender(); focusHeading();
        } }, 'Start practice final'))
      )
    ]);
  }
  function renderFinalResults() {
    var x = finalExam;
    var byCh = CH.map(function (ch) {
      var idx = x.items.map(function (it, i) { return i; }).filter(function (i) { return x.items[i].chapter === ch; });
      var right = idx.filter(function (i) { return x.answers[i] !== null && Q.isCorrect(x.items[i], x.items[i].choices[x.answers[i]]); }).length;
      return { ch: ch, right: right, total: idx.length };
    });
    var best = loadProgress().finalBest;
    append(view, [
      el('h2', { text: 'Practice Final results' }),
      el('div', { class: 'card stack' },
        el('div', { class: 'score-big', text: x.score + ' / 40' }),
        el('p', { class: 'muted', style: 'margin:0', text: pct(x.score, 40) + '% correct' + (best ? ' · Your best: ' + best.score + '/40' : '') }),
        el('table', { class: 'chapter-table' },
          el('thead', {}, el('tr', {}, el('th', { scope: 'col', text: 'Chapter' }), el('th', { scope: 'col', text: 'Score' }))),
          el('tbody', {}, byCh.map(function (c) {
            return el('tr', {}, el('td', { text: chapterName(c.ch) }), el('td', { text: c.right + ' / ' + c.total }));
          }))),
        el('div', { class: 'row' },
          el('button', { type: 'button', class: 'btn', onclick: function () { finalExam = null; rerender(); } }, 'Take another practice final'))
      ),
      el('h3', { style: 'margin-top:22px', text: 'Review every question' }),
      el('ol', { class: 'result-list' }, x.items.map(function (it, i) {
        var a = x.answers[i];
        var right = a !== null && Q.isCorrect(it, it.choices[a]);
        return el('li', { class: 'result-item ' + (right ? 'ok' : 'bad') },
          el('div', { class: 'q-meta', text: (i + 1) + '. ' + it.id + ' · Chapter ' + it.chapter + ' · ' + (right ? '✓ Correct' : '✗ Incorrect') }),
          el('p', { class: 'q-text', text: it.question }),
          el('div', { class: 'line' }, el('span', { class: 'lbl', text: 'Your answer: ' }),
            el('span', { class: right ? 'correct-ans' : 'yours-bad', text: a === null ? '(no answer)' : it.choices[a].text })),
          right ? null : el('div', { class: 'line' }, el('span', { class: 'lbl', text: 'Correct answer: ' }), el('span', { class: 'correct-ans', text: Q.correctText(it.source) })));
      }))
    ]);
  }

  // ---------------------------------------------------------------- boot
  applyThemeLabel();
  loadProgress(); showStorageNote();
  Q.loadData('data/practice.json')
    .then(function (data) {
      questions = data.questions;
      chapterTitles = data.chapters;
      window.addEventListener('hashchange', function () { render(); });
      render({ focus: false });
    })
    .catch(function (err) {
      view.innerHTML = '';
      append(view, el('div', { class: 'card' },
        el('h2', { text: 'Could not load the questions' }),
        el('p', { text: 'If you opened index.html directly from your computer, run a small local web server instead (see README). Details: ' + err.message })));
    });
})();
