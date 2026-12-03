#!/usr/bin/env node
/*
 * validate.js: checks the practice questions and the site before publishing.
 * Run from the repo root:  node validate.js
 *
 * Needs the private files that never get committed:
 *   ism3116_final_question_bank.json  (the real bank, gitignored)
 *   review.csv                        (bank-to-practice mapping, gitignored)
 * Exits with code 1 and a loud FAILED banner if any check fails.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const Q = require('./js/quiz-core.js');

const ROOT = __dirname;
const BANK_FILE = 'ism3116_final_question_bank.json';
const REVIEW_FILE = 'review.csv';
const PRACTICE_FILE = path.join('data', 'practice.json');
const EXPECTED = { 5: 43, 6: 44, 10: 41, 11: 43 };
const TOTAL = 171;
const MAX_SHARED_WORDS = 5;
const SHUFFLES = 100;
const FINAL_DRAWS = 2000;

let failures = 0;
let passes = 0;
function check(name, ok, details) {
  if (ok) { passes++; console.log('  PASS  ' + name); }
  else {
    failures++;
    console.log('  FAIL  ' + name);
    (details || []).slice(0, 25).forEach(d => console.log('          - ' + d));
    if (details && details.length > 25) console.log('          ... and ' + (details.length - 25) + ' more');
  }
}
function section(title) { console.log('\n' + title); }
function fatal(msg) {
  console.log('\n' + '!'.repeat(60) + '\n  VALIDATION FAILED: ' + msg + '\n' + '!'.repeat(60));
  process.exit(1);
}

// ---------- helpers ----------
const normalize = s => String(s).toLowerCase()
  .replace(/[‘’']/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();
// "All of the other answers are true" is a required stock phrase; ignore it for overlap.
const AOTA_NORM = normalize(Q.AOTA);
const stripStock = s => (' ' + s + ' ').split(' ' + AOTA_NORM + ' ').join(' | ').trim();
const words = s => stripStock(normalize(s)).split(/\s+/).filter(Boolean);
function ngrams(text, n) {
  const out = [];
  // the '|' marker breaks n-grams so they never span a removed stock phrase
  stripStock(normalize(text)).split('|').forEach(part => {
    const w = part.split(/\s+/).filter(Boolean);
    for (let i = 0; i + n <= w.length; i++) out.push(w.slice(i, i + n).join(' '));
  });
  return out;
}

function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const rows = []; let row = []; let cell = ''; let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') inQ = false;
      else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.length > 1 || r[0] !== '');
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
}

// ---------- load ----------
console.log('ISM 3116 Final Exam Prep: validation');
console.log('='.repeat(60));
for (const f of [BANK_FILE, REVIEW_FILE, PRACTICE_FILE]) {
  if (!fs.existsSync(path.join(ROOT, f))) fatal('missing ' + f + ' (run from the repo root, with the private files present)');
}
const bank = JSON.parse(fs.readFileSync(path.join(ROOT, BANK_FILE), 'utf8')).questions;
const practiceData = JSON.parse(fs.readFileSync(path.join(ROOT, PRACTICE_FILE), 'utf8'));
let practice;
try { practice = Q.parseQuestions(practiceData); }
catch (e) { fatal('data/practice.json is malformed: ' + e.message); }
const reviewRows = parseCsv(fs.readFileSync(path.join(ROOT, REVIEW_FILE), 'utf8'));

// ---------- 1. practice.json structure ----------
section('1. data/practice.json structure');
check('171 practice questions (found ' + practice.length + ')', practice.length === TOTAL);
for (const ch of Object.keys(EXPECTED)) {
  const n = practice.filter(q => q.chapter === Number(ch)).length;
  check('Chapter ' + ch + ': ' + EXPECTED[ch] + ' questions (found ' + n + ')', n === EXPECTED[ch]);
}
const ids = practice.map(q => q.id);
check('IDs are unique', new Set(ids).size === ids.length);
check('IDs use the P<chapter>-<nn> format', ids.every(id => /^P(05|06|10|11)-\d{2}$/.test(id)),
  ids.filter(id => !/^P(05|06|10|11)-\d{2}$/.test(id)));
const badChoices = practice.filter(q => q.choices.length !== 4 || q.choices.some(c => !String(c).trim()) ||
  new Set(q.choices.map(c => normalize(c))).size !== 4).map(q => q.id);
check('Every question has exactly 4 different, non-empty choices', badChoices.length === 0, badChoices);
const badAnswer = practice.filter(q => !Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3).map(q => q.id);
check('Every answer is an index from 0 to 3', badAnswer.length === 0, badAnswer);
const aotaNotLast = practice.filter(q => q.choices.indexOf(Q.AOTA) !== -1 && q.choices.indexOf(Q.AOTA) !== 3).map(q => q.id);
check('"All of the other answers are true" is always the last choice', aotaNotLast.length === 0, aotaNotLast);
const bankIdInPractice = /\b(05|06|10|11)-0\d\d\b/.test(fs.readFileSync(path.join(ROOT, PRACTICE_FILE), 'utf8'));
check('practice.json contains no bank IDs', !bankIdInPractice);

// ---------- 2. review.csv mapping ----------
section('2. review.csv: one practice question per bank question');
const header = reviewRows[0] || [];
const wantHeader = ['bank_id', 'bank_question', 'bank_correct_answer', 'practice_id', 'practice_question', 'practice_correct_answer', 'flag'];
check('review.csv has the expected columns', JSON.stringify(header) === JSON.stringify(wantHeader), [header.join(',')]);
const rows = reviewRows.slice(1).map(r => Object.fromEntries(wantHeader.map((h, i) => [h, r[i]])));
const countBy = (arr, key) => arr.reduce((m, r) => (m[r[key]] = (m[r[key]] || 0) + 1, m), {});
const bankCounts = countBy(rows, 'bank_id');
const pracCounts = countBy(rows, 'practice_id');
const bankMissing = bank.filter(b => !bankCounts[b.id]).map(b => b.id);
const bankDup = Object.keys(bankCounts).filter(k => bankCounts[k] > 1);
const bankUnknown = Object.keys(bankCounts).filter(k => !bank.some(b => b.id === k));
check('Every bank question appears exactly once (' + bank.length + ' bank questions)',
  !bankMissing.length && !bankDup.length && !bankUnknown.length,
  bankMissing.map(x => 'missing ' + x).concat(bankDup.map(x => 'duplicate ' + x), bankUnknown.map(x => 'unknown ' + x)));
const pracMissing = practice.filter(p => !pracCounts[p.id]).map(p => p.id);
const pracDup = Object.keys(pracCounts).filter(k => pracCounts[k] > 1);
const pracUnknown = Object.keys(pracCounts).filter(k => !practice.some(p => p.id === k));
check('Every practice question appears exactly once (' + practice.length + ' practice questions)',
  !pracMissing.length && !pracDup.length && !pracUnknown.length,
  pracMissing.map(x => 'missing ' + x).concat(pracDup.map(x => 'duplicate ' + x), pracUnknown.map(x => 'unknown ' + x)));
const pById = new Map(practice.map(p => [p.id, p]));
const bById = new Map(bank.map(b => [b.id, b]));
const mismatch = [];
rows.forEach(r => {
  const p = pById.get(r.practice_id); const b = bById.get(r.bank_id);
  if (!p || !b) return;
  if (p.question !== r.practice_question) mismatch.push(r.practice_id + ': question text differs from practice.json');
  if (Q.correctText(p) !== r.practice_correct_answer) mismatch.push(r.practice_id + ': correct answer differs from practice.json');
  if (b.question !== r.bank_question || b.choices[b.answer] !== r.bank_correct_answer) mismatch.push(r.bank_id + ': bank text differs from bank file');
  if (p.chapter !== b.chapter) mismatch.push(r.practice_id + ': chapter differs from ' + r.bank_id);
});
check('review.csv text matches practice.json and the bank (and chapters match)', mismatch.length === 0, mismatch);

// ---------- 3. wording overlap ----------
section('3. No practice question shares more than ' + MAX_SHARED_WORDS + ' consecutive words with any bank question');
const N = MAX_SHARED_WORDS + 1;
const bankGrams = new Map(); // gram -> bank id
bank.forEach(b => [b.question].concat(b.choices).forEach(t => ngrams(t, N).forEach(g => { if (!bankGrams.has(g)) bankGrams.set(g, b.id); })));
const overlaps = [];
practice.forEach(p => [p.question].concat(p.choices).forEach(t => ngrams(t, N).forEach(g => {
  if (bankGrams.has(g)) overlaps.push(p.id + ' shares "' + g + '" with bank ' + bankGrams.get(g));
})));
check('Checked stems and all choices of 171 practice questions against all bank stems and choices', overlaps.length === 0, overlaps);

// ---------- 4. published files ----------
section('4. Published files and git');
let tracked = [], untracked = [], ignored = [];
try {
  tracked = git(['ls-files']);
  untracked = git(['ls-files', '--others', '--exclude-standard']);
  ignored = git(['ls-files', '--others', '--ignored', '--exclude-standard', '--directory']);
} catch (e) { fatal('git is not available or this is not a git repo: ' + e.message); }
const published = Array.from(new Set(tracked.concat(untracked)));
const isTracked = f => tracked.includes(f);
check(BANK_FILE + ' is not tracked by git', !isTracked(BANK_FILE));
check(REVIEW_FILE + ' is not tracked by git', !isTracked(REVIEW_FILE));
check(BANK_FILE + ' and ' + REVIEW_FILE + ' are gitignored (cannot be added by accident)',
  ignored.includes(BANK_FILE) && ignored.includes(REVIEW_FILE), ['ignored: ' + ignored.join(', ')]);
const privateLeaks = published.filter(f => f.startsWith('private/') || /question_bank|review\.csv/i.test(f));
check('No private files among the ' + published.length + ' publishable files', privateLeaks.length === 0, privateLeaks);
const textExt = /\.(html?|css|js|mjs|json|md|txt|csv|svg|xml|yml|yaml)$/i;
const leaks = [];
const bankStems = bank.map(b => ({ id: b.id, norm: normalize(b.question) }));
published.filter(f => textExt.test(f)).forEach(f => {
  const raw = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const norm = ' ' + normalize(raw) + ' ';
  bankStems.forEach(s => { if (norm.includes(' ' + s.norm + ' ')) leaks.push(f + ' contains the text of bank ' + s.id); });
  new Set(ngrams(raw, N)).forEach(g => { if (bankGrams.has(g)) leaks.push(f + ' shares "' + g + '" with bank ' + bankGrams.get(g)); });
});
check('No bank question text (or any ' + N + '-word run of it) in publishable files', leaks.length === 0, leaks);
console.log('        publishable files: ' + published.join(', '));

// ---------- 5. shuffling and grading ----------
section('5. Shuffle-and-grade test using the app\'s own functions');
const gradeErrors = [];
let gradeChecks = 0;
practice.forEach((q, qi) => {
  for (let s = 0; s < SHUFFLES; s++) {
    const rng = Q.makeRng(qi * 1000 + s + 1);
    const prepared = Q.prepareQuestion(q, rng);
    if (prepared.choices.length !== 4) { gradeErrors.push(q.id + ': lost choices after shuffle'); continue; }
    const texts = prepared.choices.map(c => c.text).sort();
    if (JSON.stringify(texts) !== JSON.stringify(q.choices.slice().sort())) gradeErrors.push(q.id + ': choices changed by shuffle');
    if (q.choices.includes(Q.AOTA) && prepared.choices[3].text !== Q.AOTA) gradeErrors.push(q.id + ': AOTA not last after shuffle');
    prepared.choices.forEach(c => {
      gradeChecks++;
      const graded = Q.isCorrect(prepared, c);
      const shouldBe = c.text === Q.correctText(q);
      if (graded !== shouldBe) gradeErrors.push(q.id + ' shuffle ' + s + ': "' + c.text + '" graded ' + graded);
    });
  }
});
check('171 questions x ' + SHUFFLES + ' shuffles (' + gradeChecks + ' gradings): correct choice always right, others always wrong',
  gradeErrors.length === 0 && gradeChecks === TOTAL * SHUFFLES * 4, gradeErrors);

// ---------- 6. practice final ----------
section('6. Practice Final draw');
const finalErrors = [];
for (let d = 0; d < FINAL_DRAWS; d++) {
  const exam = Q.pickPracticeFinal(practice, Q.makeRng(d + 7));
  if (exam.length !== 40) finalErrors.push('draw ' + d + ': ' + exam.length + ' questions');
  if (new Set(exam.map(q => q.id)).size !== exam.length) finalErrors.push('draw ' + d + ': repeated question');
  Q.CHAPTERS.forEach(ch => {
    const n = exam.filter(q => q.chapter === ch).length;
    if (n !== 10) finalErrors.push('draw ' + d + ': chapter ' + ch + ' has ' + n);
  });
}
check(FINAL_DRAWS + ' draws: always 40 questions, exactly 10 per chapter, no repeats', finalErrors.length === 0, finalErrors);

// ---------- summary ----------
const flagged = rows.filter(r => r.flag && r.flag.trim());
console.log('\nFlagged for review in review.csv: ' + flagged.length);
flagged.forEach(r => console.log('  ' + r.practice_id + ' (bank ' + r.bank_id + '): ' + r.flag));

console.log('\n' + '='.repeat(60));
if (failures) {
  console.log('!'.repeat(60));
  console.log('  VALIDATION FAILED: ' + failures + ' check(s) failed, ' + passes + ' passed');
  console.log('!'.repeat(60));
  process.exit(1);
}
console.log('  ALL ' + passes + ' CHECKS PASSED');
console.log('='.repeat(60));
