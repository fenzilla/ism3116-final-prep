# ISM 3116 Final Exam Prep

A static study app for the ISM 3116 (Intro to Business Analytics and Big Data) final exam, covering Chapters 5, 6, 10 and 11.

Practice questions are written from course material. **They are not the exam questions.**

## Modes

- **Study Guide**: browse all practice questions by chapter, with search and a show-answer toggle.
- **Flashcards**: question on the front, answer on the back, sorted into "Got it" and "Review again" piles.
- **Quiz Game**: pick chapters and length (10, 20 or all). Instant feedback, score, streak, a list of missed questions and "Retry missed".
- **Practice Final**: 40 questions, 10 random from each chapter. Score and a full review at the end.

Progress (mastered questions, best scores) stays in the browser's localStorage. The app also works when storage is blocked. It has no backend, no login and no tracking.

## Files

| Path | What it is |
| --- | --- |
| `index.html`, `css/style.css`, `js/app.js` | The site |
| `js/quiz-core.js` | Quiz logic (loading, shuffling, grading, picking questions). Works in the browser and in Node |
| `data/practice.json` | The 171 practice questions (`answer` = 0-based index of the correct choice) |
| `validate.js` | Pre-publish checks (`node validate.js`) |

## Run locally

The app loads `data/practice.json` with `fetch`, so serve the folder rather than double-clicking `index.html`:

```
python -m http.server 8000
```

or

```
npx serve .
```

Then open http://localhost:8000.

## Validate

```
node validate.js
```

This needs the instructor's private files in the repo folder: the question bank JSON and `review.csv`. Both are gitignored and must never be committed.
