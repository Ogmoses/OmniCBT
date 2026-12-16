# OmniCBT

Turn past-question PDFs into a timed, computer-based test (CBT) you can practise on — in your browser, with no backend.

Upload a PDF → an AI model (OpenAI, Gemini or Claude, using **your own API key**) extracts every question, option, answer and explanation → pick subjects/years → sit it in **Exam mode** (timed) or **Study mode** (instant feedback).

## Using it

Open `index.html` (or host the folder on any static host — GitHub Pages, Netlify, etc.), click **Set API Key**, then drop in a PDF.

- **Scanned PDFs** are detected automatically and read from page images instead of text.
- **Maths papers.** PDF text can't carry two-dimensional maths reliably (a fraction is a numerator floating above a denominator; a cube root has a tiny "3" beside the √). In **Auto** reading mode the app rebuilds each page's lines, marks powers / roots / stacked fractions, and also sends a *picture* of every page that contains maths to the AI (which treats the picture as the source of truth). Choose a stronger model for maths and science (see Settings). Under **Settings → How to read pages** you can switch to *Text only* (cheapest) or *Pictures of every page*.
- **Answer keys.** If the PDF has an answer key (usually the last page), it is read directly from the text and applied to the questions, so answers aren't left to the AI's own working. The explanation box is exact about what it claims: *"working leads to X"* is only ever said about a written working that really ends at X, a rushed first guess is described as exactly that, and where a real working disagrees with the key both are shown side by side (the key's answer stays marked correct). Any question without an explanation can have one written on demand — an *independent* working (the AI is not told the key) or a version that tries to justify the key's answer and says so if it can't.
- **Nothing silently lost.** After reading a PDF the app compares the question numbers it found *in the PDF* with the questions it got back, and re-reads any that are missing or were cut off at a page break. A reply that is cut off part-way keeps the questions it finished, and replies where the AI wrote LaTeX with single backslashes (which strict JSON rejects) are repaired instead of discarded.
- **Fails fast.** Before the long job starts, a tiny test request checks that your key works, the model exists, you have credit, and (for maths pages) that the model can read images — with a plain-English message if not.
- **Runs in the background.** Reading a PDF keeps going if you switch to the Library or Progress; a banner shows progress on every screen, and finishing never pulls you out of what you're doing.
- **Pause (Study mode).** Study sessions have a *Pause* button that stops the stopwatch and per-question timing and hides the question. Exam mode's timer is never paused.
- **Install banner.** On Android/Chrome a banner at the top installs the app with one tap; on iPhone it shows where to tap.
- **Strict, checkable working.** Written explanations follow fixed rules: numbered steps, one per line; every step an *exact equivalence* of the one before it; *one named rule per step* in brackets (e.g. `[distributive law]`); explicit parentheses around every ∩, ∪, − (so grouping never depends on precedence); and a check, before writing, that the last expression is literally the option named. The reply ends with `RESULT:` and `FINAL:` lines the app reads (never shown). If the last expression is exactly one option but the AI named a different letter, the expression wins; if no option matches exactly, the box says so instead of guessing.
- **Compare with the original.** Questions read from a maths page have a *Compare with original page* button, so a doubtful question can be checked against the source.
- **Library** lists every paper you've extracted, with progress, rename, export and delete — no need to hit "Upload another" to find one.
- **Studying a paper in slices.** A question counts as *studied* once you answer it in a finished test (skipped ones stay new). On the setup screen choose **New only** to carry on with what's left, switch on **Keep paper order** to go through the paper in sequence (e.g. 20 today, then 15, then the rest), or pick **Due for review** / **Got wrong**.
- **Shuffle answer options** re-mixes A–D every time you practise. Questions that say "all of the above", "both A and B", or whose explanation names a letter keep their original order.
- **Retry missed** on the results page re-sits only what you got wrong or skipped.
- **Spaced review:** questions you get right come back after 1, 3, 7, then 14 days; a wrong answer comes back straight away.
- **Progress** screen: score trend, weak topics per paper (with a one-tap *Practise*), time per question, and what's due for review.
- **Review & fix** (on the question-bank screen) lets you search every extracted question, spot ones that look wrong, and edit text, options, the correct answer or the explanation. In Study mode and on the results page there is also a **Fix this question** button. Fixes are saved with the paper.
- **Export / Import** a paper as a `.omnicbt.json` file to back it up or move it to another device.
- **Keyboard** (during a test): `A`–`E` or `1`–`5` answer · `←` `→` (or `P` `N`) move · `F` flag.
- **Offline**: once opened over `http(s)` (not `file://`), the app caches itself and its libraries and works without internet. Only extracting a *new* PDF needs a connection.

## Where your data lives

Everything stays in your browser. Settings, history and the test in progress are in `localStorage`; extracted papers and diagram images are in `IndexedDB` (much roomier than `localStorage`, so papers are no longer dropped when space runs low). Your API key is stored in `localStorage` on your device and sent only to the provider you chose.

## Project layout

| File | What it is |
| --- | --- |
| `index.html` | **Built output** — what you open/host. Don't edit by hand. |
| `src/app.jsx` | All the app code (React, JSX). Edit this. |
| `src/index.template.html` | Page shell: styles, CDN scripts, error diagnostics. |
| `build.mjs` | Compiles `app.jsx` and inlines it into `index.html`. |
| `sw.js`, `manifest.webmanifest`, `icon.svg` | Offline support / installable app. |

## Changing the code

```bash
npm install      # once — installs esbuild
npm run build    # rebuilds index.html from src/
```

No in-browser compiler is used any more, so the page starts faster and doesn't depend on a Babel CDN. React, Tailwind, pdf.js, KaTeX and Lucide are still loaded from CDNs (pinned versions) and cached for offline use after the first visit.

If you change `sw.js` or the files it caches, bump `CACHE` at the top of `sw.js` so existing users pick up the update.
