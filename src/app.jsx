const { useState, useEffect, useRef, useMemo, useCallback } = React;

/* ============================== CONSTANTS ============================== */

const STORAGE_KEY = "omnicbt_state_v1";
const APP_NAME = "OmniCBT";

const SYSTEM_PROMPT = `You convert pages of a past-question paper into JSON. Accuracy matters far more than speed: a question that is quietly changed (a cube root turned into a square root, (α − β)² turned into α² − β²) is much worse than one you flag as hard to read.

Return ONLY this JSON object (no markdown fences, no commentary):
{
  "title": "Document Title",
  "availableSubjects": ["Subject1", "Subject2"],
  "availableYears": ["2020", "2021"],
  "answerKey": { "1": "B", "2": "D" },
  "questions": [
    {
      "number": 12,
      "id": "q1",
      "year": "2021",
      "subject": "Physics",
      "section": "Section A",
      "passage": "ONLY a shared reading passage, or the sentence an underlined word comes from — omit if there is none.",
      "questionText": "Question text (maths as LaTeX inside $...$)",
      "options": [{"label": "A", "text": "Option 1"}, {"label": "B", "text": "Option 2"}],
      "correctOption": "A",
      "explanation": "Short worked solution.",
      "hasDiagram": false,
      "check": []
    }
  ]
}

READING THE PAGE (the most important part)
- Copy every question and option exactly as printed. Never solve, simplify, correct, reword or reorder what the paper says.
- Maths in a PDF is laid out in two dimensions, so the plain text of a maths page is often scrambled. Hints used in that text: ^{x} is raised (a power); _{x} is lowered (a subscript); ^{n}√x is the n-th root of x (so ^{3}√2 is the cube root of 2, written \\\\sqrt[3]{2}); ⟦a ⁄ b⟧ is a stacked fraction, a over b (written \\\\frac{a}{b}).
- When a picture of a page is attached, THE PICTURE IS THE SOURCE OF TRUTH. Read the maths from the picture and use the text only to cross-check it. If they disagree, the picture wins.
- If something is hard to read, give your best reading AND add a short note to "check" (for example "exponent in option C unclear"). Never guess silently.

MATHS FORMAT
- Put ALL maths inside $...$ — in questionText, passage and explanation, and in every option that is a fraction, root, power, expression or set: "$\\\\frac{41}{4}$", "$\\\\sqrt[3]{2}$", "$x \\\\in \\\\{1, 2\\\\}$", "$\\\\ln 2$", "$\\\\alpha^{2}$". A plain number such as 42 may stay plain. Never leave a ^, an _ or a stacked fraction as plain text.
- LaTeX to use: \\\\frac{a}{b}, \\\\sqrt{x}, \\\\sqrt[n]{x}, x^{2}, x_{1}, \\\\alpha, \\\\beta, \\\\leq, \\\\geq, \\\\neq, \\\\in, \\\\cup, \\\\cap, \\\\mathbb{R}, \\\\log_{2}, \\\\ln, \\\\sum_{k=1}^{n}.
- Every "$" you open MUST be closed. Wrap only the actual symbol or expression, never a whole sentence, and never put English words inside the delimiters. In an explanation keep prose outside the $...$.
- This is JSON, so every backslash is doubled (\\\\frac), exactly as in the examples above.

QUESTION NUMBERS AND ANSWERS
- "number" is the question's own printed number, as an integer. Always fill it when a number is printed.
- If a page shows an answer key or marking scheme (a table or list of letters per question number), copy every answer you can read into "answerKey" as {"<number>": "<letter>"}. For a row such as "Q1–Q10  B B A A …" write one entry per number. An answer-key page is NOT a set of questions: never turn its rows into questions.
- "correctOption": if the key is visible, use it. Otherwise work the question out step by step, check the result by substituting back, and only then answer. If you are still not sure, give your best answer anyway — do NOT put a note about your own working in "check" ("check" is only for things you could not READ, or a question that looks wrong).
- "explanation": a short, clean worked solution — at most two short sentences (about 40 words). Never write notes to yourself ("re-checking", "typo?", "hmm"). If the question looks wrong or inconsistent, say so in "check" and keep the explanation to what you can justify.
- "passage": ONLY text shared by several questions (a comprehension passage) or the sentence an underlined word comes from. NEVER copy the question itself, or any part of it, into "passage".

OTHER RULES
- Ignore watermarks, "download more at ...", site URLs and page numbers entirely — they are not questions and must never appear in your output.
- Currency and special symbols: write the actual character (₦, £, €, °, ×, ÷, ≤, ≥), never an escape code like \\\\u20a6. Nigerian past questions often have the Naira sign ₦ extracted as a plain "N" or "n" in front of an amount (e.g. "n 7,200" or "N12,500"); when a bare N/n clearly stands for money, write ₦.
- The source is often two-column: pages are read column by column, which can still be slightly out of order. Use each question's own printed number to keep its text and options together — never merge two different question numbers' content, and never invent a number that isn't printed.
- A question must make sense on its own: if it depends on a passage, an underlined word or "the diagram below", put that context in "passage" (text) or set "hasDiagram": true (a genuine figure, graph, circuit or picture only — never for comprehension or lexis-and-structure questions).
- Keep subject and year names clean and identical every time (always "English Language", never "ENGLISH LANGUAGE" in one slice and "English Language" in another) — you only see a small slice of a larger document.
- A page can hold the tail of one subject/year followed by a new heading and the start of the next — split at the real boundary.
- If a heading doesn't repeat on this slice, infer subject/year from context (topic, terminology, numbering continuing from before). If it genuinely can't be determined, use exactly "Unknown" (never "Not Specified"/"N/A").
- Output ONLY the JSON object.`;

const SAMPLE_BANK = {
  title: "Sample Past Questions — General Science (2019–2021)",
  availableSubjects: ["Physics", "Chemistry", "Biology", "Mathematics"],
  availableYears: ["2019", "2020", "2021"],
  questions: [
    { id:"q1", year:"2021", subject:"Physics", section:"Section A", questionText:"A body of mass 2 kg moves with a velocity of 3 m/s. What is its kinetic energy?", options:[{label:"A",text:"6 J"},{label:"B",text:"9 J"},{label:"C",text:"18 J"},{label:"D",text:"36 J"}], correctOption:"B", explanation:"KE = $\\frac{1}{2}mv^2$ = $\\frac{1}{2}(2)(3)^2$ = 9 J." },
    { id:"q2", year:"2021", subject:"Physics", section:"Section A", questionText:"The SI unit of electric current is the", options:[{label:"A",text:"Volt"},{label:"B",text:"Ohm"},{label:"C",text:"Ampere"},{label:"D",text:"Coulomb"}], correctOption:"C", explanation:"Electric current is measured in Amperes (A), named after André-Marie Ampère." },
    { id:"q3", year:"2020", subject:"Chemistry", section:"Section A", questionText:"Which of the following is a noble gas?", options:[{label:"A",text:"Nitrogen"},{label:"B",text:"Neon"},{label:"C",text:"Chlorine"},{label:"D",text:"Oxygen"}], correctOption:"B", explanation:"Neon (Ne) belongs to Group 18, the noble gases, which have full valence shells." },
    { id:"q4", year:"2020", subject:"Chemistry", section:"Section B", questionText:"What is the pH of a neutral solution at 25°C?", options:[{label:"A",text:"0"},{label:"B",text:"7"},{label:"C",text:"14"},{label:"D",text:"1"}], correctOption:"B", explanation:"A neutral solution has equal H+ and OH- concentrations, giving pH = 7 at 25°C." },
    { id:"q5", year:"2019", subject:"Biology", section:"Section A", questionText:"The powerhouse of the cell is the", options:[{label:"A",text:"Nucleus"},{label:"B",text:"Ribosome"},{label:"C",text:"Mitochondrion"},{label:"D",text:"Golgi body"}], correctOption:"C", explanation:"Mitochondria generate ATP through cellular respiration, earning the nickname 'powerhouse of the cell'." },
    { id:"q6", year:"2019", subject:"Biology", section:"Section A", questionText:"Which blood vessel carries oxygenated blood away from the heart?", options:[{label:"A",text:"Vena cava"},{label:"B",text:"Pulmonary vein"},{label:"C",text:"Aorta"},{label:"D",text:"Pulmonary artery"}], correctOption:"C", explanation:"The aorta is the main artery carrying oxygenated blood from the left ventricle to the body." },
    { id:"q7", year:"2021", subject:"Mathematics", section:"Section A", questionText:"Solve for $x$: $2x + 5 = 17$", options:[{label:"A",text:"5"},{label:"B",text:"6"},{label:"C",text:"7"},{label:"D",text:"8"}], correctOption:"B", explanation:"$2x = 17-5 = 12$, so $x = 6$." },
    { id:"q8", year:"2020", subject:"Mathematics", section:"Section A", questionText:"What is the derivative of $x^3$ with respect to $x$?", options:[{label:"A",text:"$x^2$"},{label:"B",text:"$3x$"},{label:"C",text:"$3x^2$"},{label:"D",text:"$3x^3$"}], correctOption:"C", explanation:"Using the power rule, $\\frac{d}{dx}x^3 = 3x^2$." },
    { id:"q9", year:"2019", subject:"Physics", section:"Section B", questionText:"Sound cannot travel through", options:[{label:"A",text:"Water"},{label:"B",text:"Vacuum"},{label:"C",text:"Steel"},{label:"D",text:"Air"}], correctOption:"B", explanation:"Sound is a mechanical wave and requires a medium; it cannot travel through a vacuum." },
    { id:"q10", year:"2020", subject:"Biology", section:"Section B", questionText:"Photosynthesis mainly occurs in which part of the plant cell?", options:[{label:"A",text:"Mitochondria"},{label:"B",text:"Chloroplast"},{label:"C",text:"Nucleus"},{label:"D",text:"Vacuole"}], correctOption:"B", explanation:"Chloroplasts contain chlorophyll, which captures light energy for photosynthesis." },
    { id:"q11", year:"2021", subject:"Chemistry", section:"Section B", questionText:"The process of a liquid changing directly to a gas at the surface is called", options:[{label:"A",text:"Boiling"},{label:"B",text:"Evaporation"},{label:"C",text:"Condensation"},{label:"D",text:"Sublimation"}], correctOption:"B", explanation:"Evaporation happens at the surface of a liquid below its boiling point." },
    { id:"q12", year:"2019", subject:"Mathematics", section:"Section B", questionText:"What is the value of $\\sin(90°)$?", options:[{label:"A",text:"0"},{label:"B",text:"0.5"},{label:"C",text:"1"},{label:"D",text:"-1"}], correctOption:"C", explanation:"$\\sin(90°) = 1$, the maximum value of the sine function." }
  ]
};

/* ============================== PERSISTENCE ============================== */

/* Small things (settings, history, the test in progress) live in
   localStorage. The big things — extracted papers and their diagram images —
   live in IndexedDB, which has far more room, so saved papers are no longer
   silently dropped when a few MB fills up. If IndexedDB isn't available
   (some private-browsing modes), everything falls back to localStorage. */
const DB_NAME = "omnicbt_db";
let _dbPromise = null;
function openDB(){
  if(_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject)=>{
    if(!window.indexedDB){ reject(new Error("IndexedDB unavailable")); return; }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if(!db.objectStoreNames.contains("banks")) db.createObjectStore("banks", { keyPath:"id" });
      if(!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return _dbPromise;
}
function idbTx(store, mode, fn){
  return openDB().then(db => new Promise((resolve, reject)=>{
    const tx = db.transaction(store, mode);
    const request = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(request ? request.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}
const idbGetAllBanks = () => idbTx("banks", "readonly", st => st.getAll());
const idbPutBank = (entry) => idbTx("banks", "readwrite", st => st.put(entry));
const idbDeleteBank = (id) => idbTx("banks", "readwrite", st => st.delete(id));
const idbGetKV = (key) => idbTx("kv", "readonly", st => st.get(key));
const idbSetKV = (key, val) => idbTx("kv", "readwrite", st => (val == null ? st.delete(key) : st.put(val, key)));

function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return null;
    return JSON.parse(raw);
  }catch(e){ console.error("Failed to load state", e); return null; }
}
function saveState(state){
  // Papers and the current bank go to IndexedDB (see App) — only the light
  // stuff is written here, unless IndexedDB isn't usable.
  const { savedBanks, bank, qstats, ...light } = state;
  const toSave = window.__idbOk ? light : state;
  try{
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    return true;
  }catch(e){
    console.error("Failed to save state:", e);
    return false;
  }
}
function defaultState(){
  return {
    apiKey: "", provider:"openai", model: "gpt-4o-mini",
    pagesPerRequest: 2, slowMode: false, sendPageImages: false, readMode: "auto",
    theme: "light",
    bank: null,
    savedBanks: [],
    qstats: {},
    shuffleOptions: false,
    history: [],
    activeTest: null
  };
}

/* Keep a library of already-extracted papers so a PDF never has to be
   re-read from scratch. Each paper is its own record in IndexedDB. */
function saveBankToHistory(savedBanks, bank, sourceName, id){
  const entry = {
    id: id || uid(),
    savedAt: Date.now(),
    sourceName: sourceName || "Untitled PDF",
    bank: { ...bank }
  };
  return [entry, ...(savedBanks || []).filter(e => e.id !== entry.id)];
}
/* Recompute the subject/year lists after questions were edited or removed. */
function refreshBankMeta(bank){
  const qs = bank.questions || [];
  return {
    ...bank,
    availableSubjects: [...new Set(qs.map(q=>q.subject))].sort(),
    availableYears: [...new Set(qs.map(q=>q.year))].sort()
  };
}
function applyQuestionEdit(setState, updated){
  setState(s=>{
    const bankQ = toBankQuestion(updated);
    const swapBank = (list) => (list || []).map(x => x.id === bankQ.id ? bankQ : x);
    const swapTest = (list) => (list || []).map(x => x.id === updated.id ? updated : x);
    const bank = s.bank ? refreshBankMeta({ ...s.bank, questions: swapBank(s.bank.questions) }) : s.bank;
    const savedBanks = (s.savedBanks || []).map(e => (bank && bank.savedId && e.id === bank.savedId) ? { ...e, bank: { ...bank } } : e);
    const activeTest = s.activeTest ? { ...s.activeTest, questions: swapTest(s.activeTest.questions) } : s.activeTest;
    return { ...s, bank, savedBanks, activeTest };
  });
}
function applyQuestionDelete(setState, qid){
  setState(s=>{
    if(!s.bank) return s;
    const bank = refreshBankMeta({ ...s.bank, questions: s.bank.questions.filter(x => x.id !== qid) });
    const savedBanks = (s.savedBanks || []).map(e => (bank.savedId && e.id === bank.savedId) ? { ...e, bank: { ...bank } } : e);
    return { ...s, bank, savedBanks };
  });
}
function bankIssues(q){
  const issues = [];
  if(!q.questionText || !q.questionText.trim()) issues.push("No question text");
  const opts = q.options || [];
  if(opts.length < 2) issues.push("Fewer than 2 options");
  else if(!opts.some(o => o.label === q.correctOption)) issues.push("Correct answer isn't one of the options");
  if(opts.some(o => !o.text || !String(o.text).trim())) issues.push("Empty option");
  if(!q.subject || q.subject === "Unknown") issues.push("Subject unknown");
  (q.check || []).forEach(c => issues.push(c));
  return issues;
}
function downloadJSON(filename, obj){
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type:"application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 1500);
}
function exportBank(bank, name){
  const { savedId, ...clean } = bank;
  const base = (name || bank.title || "omnicbt-questions").replace(/\.pdf$/i, "").replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "omnicbt-questions";
  downloadJSON(base + ".omnicbt.json", { app:"OmniCBT", version:1, bank: clean });
}
/* ============================== STUDY PROGRESS ============================== */

/* What counts as "studied": a question you ANSWERED in a submitted test.
   Skipped questions and abandoned tests don't count, so they stay "new".
   Every answered question also gets a spaced-repetition schedule (Leitner
   boxes): right answers push it further out, a wrong answer brings it back
   straight away. */
const DAY_MS = 86400000;
const SR_DAYS = [0, 0, 1, 3, 7, 14]; // days until due again, by box 1–5

function paperKeyOf(bank){ return (bank && bank.savedId) || "sample"; }
function annotateQuestions(bank, qs){
  const pk = paperKeyOf(bank);
  return qs.map(q => ({ ...q, sk: `${pk}:${q.id}`, paperId: pk }));
}
function fmtDur(sec){
  sec = Math.max(0, Math.round(sec));
  return sec < 60 ? `${sec}s` : fmtTime(sec);
}

/* --- shuffling answer options --- */
/* Some questions can't be shuffled safely: "all of the above", "both A and
   B", or an explanation that says "option B is correct" would stop making
   sense once the letters move. Those keep their original order. */
function canShuffleOptions(q){
  const opts = q.options || [];
  if(opts.length < 3) return false;
  if(!opts.some(o => o.label === q.correctOption)) return false;
  const texts = opts.map(o => String(o.text || "")).join(" ");
  if(/\b(all|none|neither|both|any)\s+of\s+(the\s+)?(above|these|them|those)\b/i.test(texts)) return false;
  if(/\b(both|either)\s+\(?[A-E]\)?\s*(and|or|&)\s*\(?[A-E]\)?\b/i.test(texts)) return false;
  if(/\babove\b|\bbelow\b/i.test(texts)) return false;
  const prose = `${q.explanation || ""} ${q.questionText || ""}`;
  if(/\b(option|answer|choice|alternative)s?\s*\(?[A-E]\b/i.test(prose)) return false;
  if(/\(\s*[A-E]\s*\)/.test(String(q.explanation || ""))) return false;
  if(/\b[A-E]\s+is\s+(the\s+)?(correct|right|answer)\b/i.test(prose)) return false;
  return true;
}
function shuffleQuestionOptions(q){
  if(!canShuffleOptions(q)) return q;
  const labels = q.options.map(o => o.label);
  const order = shuffle(q.options.map((_, i) => i));
  const options = order.map((idx, pos) => ({ ...q.options[idx], label: labels[pos], orig: q.options[idx].label }));
  const right = options.find(o => o.orig === q.correctOption);
  return { ...q, options, correctOption: right ? right.label : q.correctOption };
}
/* Back to the paper's own option order (each shuffled option remembers its
   original letter in `orig`). */
function unshuffleQ(q){
  if(!(q.options || []).some(o => o.orig)) return q;
  const cur = q.options.find(o => o.label === q.correctOption);
  const options = q.options
    .map(({ orig, ...o }) => ({ ...o, label: orig || o.label }))
    .sort((a, b) => String(a.label).localeCompare(String(b.label)));
  return { ...q, options, correctOption: cur && cur.orig ? cur.orig : q.correctOption };
}
/* What gets saved into a paper: no test-only fields, original option order. */
function toBankQuestion(q){
  const { sk, paperId, ...rest } = unshuffleQ(q);
  return rest;
}

function makeTest({ questions, mode, config }){
  const qs = questions.map(unshuffleQ).map(q => config.shuffleOptions ? shuffleQuestionOptions(q) : q);
  return {
    id: uid(), status: "IN_PROGRESS", mode, config,
    questions: qs, answers: {}, flagged: [], qTimes: {},
    currentIndex: 0,
    remainingSeconds: mode === "exam" ? config.timerMins * 60 : 0,
    elapsedSeconds: 0, lastTickAt: Date.now(), startedAt: Date.now(), submittedAt: null
  };
}

function recordTestStats(prev, t){
  const next = { ...prev };
  const now = Date.now();
  (t.questions || []).forEach(q => {
    if(!q.sk) return;
    const a = t.answers[q.id];
    if(a === undefined) return;
    const right = a === q.correctOption;
    const old = next[q.sk] || { sk:q.sk, paperId:q.paperId, qid:q.id, seen:0, correct:0, box:1, time:0, timeN:0, firstAt:now };
    const box = right ? Math.min(5, (old.box || 1) + 1) : 1;
    const secs = (t.qTimes || {})[q.id] || 0;
    next[q.sk] = {
      ...old, subject: q.subject, year: q.year,
      seen: old.seen + 1, correct: old.correct + (right ? 1 : 0),
      lastCorrect: right, lastAt: now, box,
      due: right ? now + SR_DAYS[box] * DAY_MS : now,
      time: (old.time || 0) + secs, timeN: (old.timeN || 0) + (secs >= 1 ? 1 : 0)
    };
  });
  return next;
}

function paperProgress(bank, qstats){
  const pk = paperKeyOf(bank), now = Date.now();
  let studied = 0, due = 0, wrong = 0, seen = 0, correct = 0;
  const qs = (bank && bank.questions) || [];
  qs.forEach(q => {
    const st = (qstats || {})[`${pk}:${q.id}`];
    if(st && st.seen > 0){
      studied++; seen += st.seen; correct += st.correct;
      if(st.due <= now) due++;
      if(st.lastCorrect === false) wrong++;
    }
  });
  return { total: qs.length, studied, fresh: qs.length - studied, due, wrong, accuracy: seen ? Math.round(correct / seen * 100) : null };
}

/* --- library actions --- */
function renamePaper(setState, id, title){
  const t = String(title || "").trim();
  if(!t) return;
  setState(s => ({
    ...s,
    savedBanks: (s.savedBanks || []).map(e => e.id === id ? { ...e, bank: { ...e.bank, title: t } } : e),
    bank: s.bank && (id ? s.bank.savedId === id : !s.bank.savedId) ? { ...s.bank, title: t } : s.bank
  }));
}
function dropStatsFor(qstats, paperId){
  const out = {};
  Object.entries(qstats || {}).forEach(([k, v]) => { if(!k.startsWith(paperId + ":")) out[k] = v; });
  return out;
}
function deletePaper(setState, id){
  setState(s => ({
    ...s,
    savedBanks: (s.savedBanks || []).filter(e => e.id !== id),
    qstats: dropStatsFor(s.qstats, id),
    bank: s.bank && s.bank.savedId === id ? null : s.bank
  }));
}
function resetPaperProgress(setState, bank){
  const pk = paperKeyOf(bank);
  setState(s => ({ ...s, qstats: dropStatsFor(s.qstats, pk) }));
}

function timeAgo(ts){
  const s = Math.floor((Date.now() - ts) / 1000);
  if(s < 60) return "just now";
  const m = Math.floor(s/60); if(m < 60) return `${m}m ago`;
  const h = Math.floor(m/60); if(h < 24) return `${h}h ago`;
  const d = Math.floor(h/24); if(d < 30) return `${d}d ago`;
  return new Date(ts).toLocaleDateString();
}

/* ============================== HELPERS ============================== */

function uid(){ return Math.random().toString(36).slice(2,10); }
function fmtTime(sec){
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec/3600), m = Math.floor((sec%3600)/60), s = sec%60;
  const pad = n => String(n).padStart(2,"0");
  return h>0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
function gradeFor(pct){
  if(pct>=70) return {label:"A", tone:"var(--correct)"};
  if(pct>=60) return {label:"B", tone:"var(--correct)"};
  if(pct>=50) return {label:"C", tone:"var(--gold)"};
  if(pct>=45) return {label:"D", tone:"var(--gold)"};
  if(pct>=40) return {label:"E", tone:"var(--wrong)"};
  return {label:"F", tone:"var(--wrong)"};
}
function filterQuestions(bank, subjects, years){
  if(!bank) return [];
  return bank.questions.filter(q=>{
    const sOk = subjects.includes("All") || subjects.includes(q.subject);
    const yOk = years.includes("All") || years.includes(q.year);
    return sOk && yOk;
  });
}
function shuffle(arr){
  const a = arr.slice();
  for(let i=a.length-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}

/* A model-written explanation occasionally has malformed LaTeX: either a
   "$...$" span that swallows a long run of plain prose (KaTeX then renders
   the whole thing as "math", silently dropping every space in it — LaTeX
   ignores whitespace outside explicit spacing commands — so a full sentence
   reads as one squished-together word and can blow out the page layout),
   or a "$" that opens but never closes (KaTeX can't find the pair, so it
   gives up and shows the raw LaTeX source — literal backslash-theta,
   caret-2, etc. — instead of rendering anything). Both get repaired here,
   at render time, so this fixes already-saved question banks too, not just
   future ones. */
function latexToPlain(str){
  const superscripts = {"0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹","-":"⁻","+":"⁺"};
  return str
    .replace(/\\left|\\right/g, "")
    .replace(/\\theta/g, "θ").replace(/\\pi/g, "π").replace(/\\alpha/g, "α").replace(/\\beta/g, "β")
    .replace(/\\gamma/g, "γ").replace(/\\delta/g, "δ").replace(/\\lambda/g, "λ").replace(/\\mu/g, "μ")
    .replace(/\\sin/g, "sin").replace(/\\cos/g, "cos").replace(/\\tan/g, "tan").replace(/\\log/g, "log").replace(/\\ln/g, "ln")
    .replace(/\\sqrt\{([^}]*)\}/g, "√($1)")
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "($1)/($2)")
    .replace(/\\times/g, "×").replace(/\\div/g, "÷").replace(/\\pm/g, "±")
    .replace(/\\leq/g, "≤").replace(/\\geq/g, "≥").replace(/\\neq/g, "≠").replace(/\\approx/g, "≈")
    .replace(/\^\{?(-?[0-9]+)\}?/g, (m,p1) => p1.split("").map(c=>superscripts[c]||c).join(""))
    .replace(/[{}\\]/g, "");
}
/* Two separate, well-known ways a currency/special symbol arrives broken:
   1. The AI writes the symbol as an escape code (e.g. the Naira sign as
      "\u20a6") but double-escapes it inside its JSON, so instead of being
      decoded to the real character it survives as literal backslash-u text.
      Any literal \uXXXX left in plain text is safe to decode.
   2. In Nigerian past-question PDFs the Naira sign (₦) very often gets
      extracted as a plain letter "N"/"n" (an old-font encoding quirk), so a
      price reads "n 7,200" instead of "₦7,200". A bare n/N directly in
      front of a comma-grouped number is, in this genre of document,
      essentially always a lost Naira sign — narrow enough not to touch
      things like "n = 5" or "N is the total". */
function fixSymbolGlitches(str){
  if(!str || typeof str !== "string") return str;
  return str
    .replace(/\\u([0-9a-fA-F]{4})/g, (m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/(^|[^A-Za-z0-9])[nN]\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?)\b/g, "$1₦$2");
}
function sanitizeMathText(text){
  if(!text || typeof text !== "string") return text;
  text = fixSymbolGlitches(text);
  const dollarCount = (text.match(/\$/g) || []).length;
  if(dollarCount % 2 !== 0){
    return latexToPlain(text.replace(/\$/g, ""));
  }
  const looksLikeMath = (s) => {
    if(s.length > 120) return false;
    const wordyTokens = s.trim().split(/\s+/).filter(w => /^[a-zA-Z]{3,}$/.test(w) && !/^(sin|cos|tan|log|ln|sqrt)$/i.test(w)).length;
    return wordyTokens <= 6;
  };
  return text
    .replace(/\$\$([\s\S]*?)\$\$/g, (m, inner) => looksLikeMath(inner) ? m : latexToPlain(inner))
    .replace(/\$([^$]*?)\$/g, (m, inner) => looksLikeMath(inner) ? m : latexToPlain(inner));
}

/* Render text possibly containing $...$ / $$...$$ LaTeX using KaTeX auto-render */
function MathText({ text, className }){
  const ref = useRef(null);
  const safeText = sanitizeMathText(text);
  useEffect(()=>{
    if(ref.current && window.renderMathInElement){
      try{
        window.renderMathInElement(ref.current, {
          delimiters:[
            {left:"$$", right:"$$", display:true},
            {left:"$", right:"$", display:false}
          ],
          throwOnError:false
        });
      }catch(e){}
    }
  }, [safeText]);
  return <span ref={ref} className={`${className||""} break-words`}>{safeText}</span>;
}

/* Shows the original scanned page(s) a question came from, collapsed by
   default — this is how a diagram, figure, or hand-drawn equation actually
   gets seen, since the extracted text alone has no way to represent one. */
function PageImageViewer({ question, bank }){
  const [open, setOpen] = useState(false);
  const pageNums = question.sourcePages || [];
  const images = pageNums.map(n => bank?.pageThumbs?.[n]).filter(Boolean);
  if(images.length === 0) return null;
  const isDiagram = !!question.hasDiagram;
  const label = isDiagram ? (open ? "Hide diagram" : "View diagram") : (open ? "Hide original page" : "Compare with original page");
  return (
    <div className="mb-5">
      <button onClick={()=>setOpen(v=>!v)}
        className="text-xs font-semibold flex items-center gap-1.5 px-3 py-1.5 rounded-full transition hover:opacity-80"
        style={{ border:"1px solid var(--rule)", color:"var(--ink-soft)" }}>
        <Icon name="image" size={13} />
        {label}
      </button>
      {open && (
        <div className="mt-3 rounded-xl p-2 scrollthin overflow-auto flex gap-2" style={{ border:"1px solid var(--rule)", background:"var(--paper)", maxHeight:"65vh" }}>
          {/* shown at a readable size — scroll or pinch to move around the page */}
          {images.map((src,i)=>(
            <img key={i} src={src} alt={`Original page ${pageNums[i]}`} className="rounded-lg shrink-0" style={{ border:"1px solid var(--rule)", width:720, maxWidth:"none" }} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================== ICONS ============================== */
function Icon({ name, size=18, className="", strokeWidth=2 }){
  const ref = useRef(null);
  useEffect(()=>{
    if(ref.current && window.lucide && window.lucide.createElement){
      ref.current.innerHTML = "";
      // Lucide's UMD build has exposed icons under different key casings across
      // versions (kebab-case, PascalCase). Try every reasonable form instead of
      // assuming one, so an icon never silently fails to render.
      const iconsMap = window.lucide.icons || {};
      const pascal = name.split("-").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join("");
      const camel = pascal.charAt(0).toLowerCase() + pascal.slice(1);
      let def = iconsMap[name] || iconsMap[pascal] || window.lucide[pascal] || window.lucide[camel] || window.lucide[name];
      if(!def){
        // Last resort: scan all keys and match case-insensitively / ignoring dashes.
        const target = name.replace(/-/g, "").toLowerCase();
        const pool = Object.keys(iconsMap).length ? iconsMap : window.lucide;
        const foundKey = Object.keys(pool).find(k => k.replace(/-/g, "").toLowerCase() === target);
        if(foundKey) def = pool[foundKey];
      }
      if(def){
        const svg = window.lucide.createElement(def);
        svg.setAttribute("width", size); svg.setAttribute("height", size);
        svg.setAttribute("stroke-width", strokeWidth);
        ref.current.appendChild(svg);
      }
    }
  }, [name, size, strokeWidth]);
  return <span ref={ref} className={`inline-flex items-center justify-center ${className}`} style={{lineHeight:0}} />;
}

/* ============================== TOAST ============================== */
function useToasts(){
  const [toasts, setToasts] = useState([]);
  const push = useCallback((msg, opts={})=>{
    const id = uid();
    setToasts(t=>[...t, { id, msg, tone: opts.tone || "default" }]);
    setTimeout(()=> setToasts(t=>t.filter(x=>x.id!==id)), opts.duration || 2200);
  }, []);
  return { toasts, push };
}
function ToastStack({ toasts }){
  return (
    <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 items-end pointer-events-none">
      {toasts.map(t=>(
        <div key={t.id} className="toast-in pointer-events-auto px-4 py-2.5 rounded-lg shadow-lg text-sm flex items-center gap-2 card"
          style={{ color:"var(--ink)" }}>
          <Icon name={t.tone==="save"?"cloud-check":"check-circle-2"} size={15} className="opacity-70" />
          {t.msg}
        </div>
      ))}
    </div>
  );
}

/* ============================== AI CALL ============================== */
/* Text-only by default — proven both faster and more accurate in testing.
   sendImages is an explicit opt-in for documents that genuinely need it. */

/* ============================== TALKING TO THE AI ============================== */

const PROVIDER_NAMES = { openai:"OpenAI", gemini:"Google Gemini", anthropic:"Anthropic (Claude)" };

/* fetch that tells "couldn't reach them at all" apart from "they said no". */
async function apiFetch(url, init){
  try{ return await fetch(url, init); }
  catch(e){ const err = new Error("network"); err.network = true; throw err; }
}

/* Providers cap how much a model may write in one reply, and the cap differs
   per model. When they refuse our request because of it, they say what the
   cap is — read it out so we can just ask again within it. */
function capFromError(txt){
  const m = String(txt || "").match(/at most (\d{3,6})|> (\d{3,6}), which is the maximum|to (\d{3,6}) \(exclusive\)|maximum (?:allowed )?(?:number of )?(?:output )?tokens[^0-9]{0,40}(\d{3,6})/i);
  if(!m) return 0;
  const n = Number(m[1] || m[2] || m[3] || m[4]);
  return m[3] ? n - 1 : n;
}

/* Work out, from what the provider sent back, whether retrying could
   possibly help — and say what is wrong in plain words. A wrong key, a
   model you can't use, or an empty account fails on EVERY page, so there is
   no point discovering that twenty minutes in. */
function apiErrorInfo(err, provider){
  const name = PROVIDER_NAMES[provider] || "The AI provider";
  const status = err && err.status;
  const raw = String((err && err.message) || "");
  const t = raw.toLowerCase();
  if(err && err.network) return { fatal:true, message:`Couldn't reach ${name}. Check your internet connection (and that nothing is blocking it), then try again.` };
  if(status === 401 || /api key not valid|invalid api key|incorrect api key|api_key_invalid|invalid x-api-key|invalid_api_key/.test(t))
    return { fatal:true, message:`${name} rejected your API key. Open Settings, paste the key again (no spaces), and check it really belongs to ${name}.` };
  if(/insufficient_quota|exceeded your current quota|out of credit|credit balance|billing|payment required/.test(t) || status === 402)
    return { fatal:true, message:`Your ${name} account is out of credit or quota. Add credit or check your plan, then try again.` };
  if(status === 403)
    return { fatal:true, message:`${name} says this key isn't allowed to do that (permission denied). Check the key's permissions and that billing is set up.` };
  if(status === 404 || /model.{0,40}(not found|does not exist|not supported|unavailable)|no access to (the )?model|is not found for api version/.test(t))
    return { fatal:true, message:`${name} can't use the model “${(err && err.model) || "selected"}” with this key (not found, or no access). Pick another model in Settings.` };
  if(status === 400 && /image|vision|multimodal|modalit|media|content.?type/.test(t))
    return { fatal:true, message:`This model can't read page images. Pick a vision-capable model in Settings, or switch “How to read pages” to Text only.` };
  if(status === 400)
    return { fatal:true, message:`${name} rejected the request: ${raw.replace(/^.*?\(\d+\):\s*/, "").slice(0, 220)}` };
  if(status === 429 && provider === "gemini" && /limit:\s*0/.test(t))
    return { fatal:true, message:`Your Gemini plan has no quota for this model. Pick another model or enable billing.` };
  if(status === 429) return { fatal:false, message:`${name} is rate-limiting requests — slowing down and retrying.` };
  return { fatal:false, message: raw };
}

async function throwApiError(res, provider, model){
  const errText = await res.text().catch(()=> "");
  const err = new Error(`${PROVIDER_NAMES[provider] || "API"} error (${res.status}): ${errText.slice(0, 300)}`);
  err.status = res.status; err.model = model; err.retryAfter = res.headers.get("retry-after");
  const info = apiErrorInfo(err, provider);
  err.fatal = info.fatal; err.friendly = info.message;
  throw err;
}

/* Send a request; if the provider objects to the output cap (or, for newer
   OpenAI models, to the NAME of the cap), fix that and send it once more. */
async function postJSON(send, makeBody, tokens = 16000){
  let res = await send(makeBody(tokens, false));
  if(res.status === 400){
    const txt = await res.clone().text().catch(()=> "");
    const swap = /max_completion_tokens/.test(txt);
    const cap = capFromError(txt);
    if(swap || (cap && cap < tokens)) res = await send(makeBody(cap && cap < tokens ? cap : tokens, swap));
  }
  return res;
}

async function callOpenAI({ apiKey, model, pages, focus }){
  const send = (body) => apiFetch("https://api.openai.com/v1/chat/completions", {
    method:"POST", headers:{ "Content-Type":"application/json", "Authorization":`Bearer ${apiKey}` }, body: JSON.stringify(body)
  });
  const res = await postJSON(send, (tokens, swap) => ({
    model: model || "gpt-4o-mini",
    response_format: { type:"json_object" },
    messages:[ { role:"system", content: SYSTEM_PROMPT }, { role:"user", content: openAIContent(pages, focus) } ],
    [swap ? "max_completion_tokens" : "max_tokens"]: tokens
  }));
  if(!res.ok) await throwApiError(res, "openai", model);
  const data = await res.json();
  const choice = data && data.choices && data.choices[0];
  const text = choice && choice.message && choice.message.content;
  if(!text) throw new Error("No content returned from OpenAI.");
  // A reply that ran out of room is still mostly good — hand it back flagged
  // so the usable part is kept instead of the whole batch being thrown away.
  return { text, truncated: !!choice && choice.finish_reason === "length" };
}

async function callGemini({ apiKey, model, pages, focus }){
  const m = model || "gemini-3.6-flash";
  const send = (body) => apiFetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
    method:"POST",
    // Key goes in a header, not the web address, so it doesn't end up in browser history or server logs.
    headers:{ "Content-Type":"application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify(body)
  });
  const res = await postJSON(send, (tokens) => ({
    contents:[{ role:"user", parts: geminiParts(pages, focus) }],
    generationConfig:{ response_mime_type:"application/json", maxOutputTokens: tokens, temperature: 0 }
  }));
  if(!res.ok) await throwApiError(res, "gemini", m);
  const data = await res.json();
  const cand = data && data.candidates && data.candidates[0];
  const text = cand && cand.content && cand.content.parts ? cand.content.parts.map(p => p.text).filter(Boolean).join("") : "";
  if(!text) throw new Error("No content returned from Gemini.");
  return { text, truncated: !!cand && cand.finishReason === "MAX_TOKENS" };
}

async function callAnthropic({ apiKey, model, pages, focus }){
  const send = (body) => apiFetch("https://api.anthropic.com/v1/messages", {
    method:"POST",
    headers:{ "Content-Type":"application/json", "x-api-key": apiKey, "anthropic-version":"2023-06-01", "anthropic-dangerous-direct-browser-access":"true" },
    body: JSON.stringify(body)
  });
  const res = await postJSON(send, (tokens) => ({
    model: model || "claude-sonnet-4-6", max_tokens: tokens, temperature: 0, system: SYSTEM_PROMPT,
    messages:[ { role:"user", content: anthropicContent(pages, focus) } ]
  }));
  if(!res.ok) await throwApiError(res, "anthropic", model);
  const data = await res.json();
  const text = (data && data.content ? data.content : []).map(c => c.text).filter(Boolean).join("");
  if(!text) throw new Error("No content returned from Claude.");
  return { text, truncated: !!data && data.stop_reason === "max_tokens" };
}

function callProvider(provider, args){
  return provider === "openai" ? callOpenAI(args) : provider === "anthropic" ? callAnthropic(args) : callGemini(args);
}

/* ---- a tiny test request, so a bad key / model / missing image support is
   found in a couple of seconds instead of after the whole PDF has been tried ---- */
function tinyTestImage(){
  const c = document.createElement("canvas"); c.width = c.height = 16;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 16, 16); g.fillStyle = "#000"; g.fillRect(4, 4, 8, 8);
  return c.toDataURL("image/png");
}
async function pingProvider({ provider, apiKey, model, vision }){
  const img = vision ? tinyTestImage() : null;
  const prompt = "Reply with the single word OK.";
  if(provider === "openai"){
    const content = [{ type:"text", text: prompt }];
    if(img) content.push({ type:"image_url", image_url:{ url: img } });
    const send = (body) => apiFetch("https://api.openai.com/v1/chat/completions", { method:"POST", headers:{ "Content-Type":"application/json", "Authorization":`Bearer ${apiKey}` }, body: JSON.stringify(body) });
    const res = await postJSON(send, (tokens, swap) => ({ model: model || "gpt-4o-mini", messages:[{ role:"user", content }], [swap ? "max_completion_tokens" : "max_tokens"]: 16 }), 16);
    if(!res.ok) await throwApiError(res, "openai", model);
  }else if(provider === "anthropic"){
    const content = [{ type:"text", text: prompt }];
    if(img) content.push({ type:"image", source:{ type:"base64", media_type:"image/png", data: img.split(",")[1] } });
    const send = (body) => apiFetch("https://api.anthropic.com/v1/messages", { method:"POST", headers:{ "Content-Type":"application/json", "x-api-key": apiKey, "anthropic-version":"2023-06-01", "anthropic-dangerous-direct-browser-access":"true" }, body: JSON.stringify(body) });
    const res = await postJSON(send, () => ({ model: model || "claude-sonnet-4-6", max_tokens: 16, messages:[{ role:"user", content }] }), 16);
    if(!res.ok) await throwApiError(res, "anthropic", model);
  }else{
    const m = model || "gemini-3.6-flash";
    const parts = [{ text: prompt }];
    if(img) parts.push({ inline_data:{ mime_type:"image/png", data: img.split(",")[1] } });
    const send = (body) => apiFetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method:"POST", headers:{ "Content-Type":"application/json", "x-goog-api-key": apiKey }, body: JSON.stringify(body) });
    const res = await postJSON(send, () => ({ contents:[{ role:"user", parts }], generationConfig:{ maxOutputTokens: 16 } }), 16);
    if(!res.ok) await throwApiError(res, "gemini", m);
  }
}
/* Only a definite "no" stops the job. A hiccup (rate limit, server blip) is
   not a reason to refuse to start. */
async function checkApiAccess({ provider, apiKey, model, vision }){
  try{ await pingProvider({ provider, apiKey, model, vision }); }
  catch(e){
    const info = apiErrorInfo(e, provider);
    if(info.fatal){ const err = new Error(info.message); err.setup = true; throw err; }
  }
}

/* Retry a flaky call before giving up — but never retry something that will
   fail every time (wrong key, no quota, unknown model). Rate-limit errors
   (429) get a real wait, using whatever the provider says to wait. */
async function withRetry(fn, { retries = 2, baseDelayMs = 1500 } = {}){
  let lastErr;
  for(let attempt = 0; attempt <= retries; attempt++){
    try{ return await fn(); }
    catch(e){
      lastErr = e;
      if(e.fatal || e.cancelled) throw e;
      if(attempt < retries){
        const isRateLimit = e.status === 429;
        const serverWait = Number(e.retryAfter) * 1000;
        const wait = isRateLimit ? (serverWait > 0 ? serverWait : baseDelayMs * Math.pow(2, attempt + 1)) : baseDelayMs;
        await new Promise(r => setTimeout(r, wait));
      }
    }
  }
  throw lastErr;
}

/* ============================== READING THE AI'S REPLY ============================== */

/* Maths is full of backslashes, and JSON only allows a handful of them. The
   AI is told to double every one (\\frac) but now and then writes one
   (\frac, \in, \{). JSON.parse then either throws — losing the WHOLE batch of
   pages — or, worse, silently reads "\frac" as a form-feed + "rac". Put the
   backslash back wherever it is clearly LaTeX, and leave real JSON escapes
   (\n, \", \\ …) alone. */
const LATEX_ESCAPE_CLASH = new Set(("bar beta begin binom bigcap bigcup bigl bigr bigg biggl biggr Bigl Bigr bigoplus bigotimes bigvee bigwedge bf bmod boldsymbol bot because backslash boxed bullet big Big " +
  "frac forall flat fbox fcolorbox ne neq neg nu nabla ni notin not nmid nleq ngeq nless ngtr nsubseteq nsim ncong nparallel nvdash nexists newline nolimits " +
  "rho right rightarrow rightleftharpoons rightharpoonup rangle rfloor rceil ref rm restriction " +
  "text textbf textit textrm textstyle texttt theta times tan tanh to therefore tau tilde top triangle tfrac tbinom thinspace thickspace tiny tag").split(" "));
function repairJSONEscapes(text){
  return String(text).replace(/\\(u[0-9a-fA-F]{4}|[\\"\/]|([bfnrt])([A-Za-z]*)|[\s\S])/g, (m, esc, c, rest) => {
    if(esc.length === 5 && esc[0] === "u") return m;
    if(esc === "\\" || esc === '"' || esc === "/") return m;
    if(c){
      if(LATEX_ESCAPE_CLASH.has(c + rest)) return "\\\\" + c + rest;
      return m;
    }
    return "\\\\" + esc;
  });
}

/* Pull every COMPLETE question object out of a reply that is cut off or
   damaged part-way through, so a reply that ran out of room keeps the
   questions it did finish. */
function salvageQuestions(text){
  const i = text.indexOf('"questions"');
  if(i < 0) return [];
  const start = text.indexOf("[", i);
  if(start < 0) return [];
  const out = [];
  let depth = 0, inStr = false, esc = false, objStart = -1;
  for(let p = start + 1; p < text.length; p++){
    const ch = text[p];
    if(inStr){ if(esc) esc = false; else if(ch === "\\") esc = true; else if(ch === '"') inStr = false; continue; }
    if(ch === '"'){ inStr = true; continue; }
    if(ch === "{"){ if(depth === 0) objStart = p; depth++; }
    else if(ch === "}"){
      depth--;
      if(depth === 0 && objStart >= 0){
        const chunk = text.slice(objStart, p + 1);
        try{ out.push(JSON.parse(repairJSONEscapes(chunk))); }catch(e){ /* skip just this one */ }
        objStart = -1;
      }
    }else if(ch === "]" && depth === 0) break;
  }
  return out;
}

function parseExtractedJSON(raw, { truncated = false } = {}){
  const cleaned = String(raw || "").trim().replace(/^```json/i, "").replace(/^```/, "").replace(/```$/, "").trim();
  const firstBrace = cleaned.indexOf("{"), lastBrace = cleaned.lastIndexOf("}");
  const body = (firstBrace >= 0 && lastBrace > firstBrace) ? cleaned.slice(firstBrace, lastBrace + 1) : cleaned;
  let parsed = null, partial = !!truncated;
  try{ parsed = JSON.parse(body); }
  catch(e1){ try{ parsed = JSON.parse(repairJSONEscapes(body)); }catch(e2){ parsed = null; } }
  if(!parsed || !Array.isArray(parsed.questions)){
    const qs = salvageQuestions(cleaned);
    if(qs.length === 0) throw new Error(truncated ? "The reply ran out of room before the first question was finished." : "The AI's reply wasn't valid JSON and no questions could be recovered from it.");
    const t = cleaned.match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    parsed = { title: t ? t[1] : undefined, questions: qs };
    partial = true;
  }
  parsed.partial = partial;
  parsed.questions = parsed.questions.filter(q => q && typeof q === "object").map((q, i) => cleanQuestion({ id: q.id || `q${i+1}`, ...q }));
  parsed.answerKey = (parsed.answerKey && typeof parsed.answerKey === "object") ? parsed.answerKey : {};
  if(!parsed.availableSubjects) parsed.availableSubjects = [...new Set(parsed.questions.map(q => q.subject).filter(Boolean))];
  if(!parsed.availableYears) parsed.availableYears = [...new Set(parsed.questions.map(q => q.year).filter(Boolean))];
  return parsed;
}

/* Ask the provider what models actually exist right now, instead of us
   guessing a hardcoded name that they might rename or retire at any time. */
async function fetchAvailableModels(provider, apiKey){
  if(provider === "openai"){
    const res = await fetch("https://api.openai.com/v1/models", {
      headers:{ "Authorization":`Bearer ${apiKey}` }
    });
    if(!res.ok) throw new Error(`Couldn't list OpenAI models (${res.status}).`);
    const data = await res.json();
    const exclude = ["audio","realtime","transcribe","tts","embedding","moderation","instruct","image","search","dall-e","whisper","davinci","babbage"];
    return (data.data || [])
      .map(m => m.id)
      .filter(id => (id.startsWith("gpt-") || id.startsWith("o1") || id.startsWith("o3") || id.startsWith("o4")))
      .filter(id => !exclude.some(x => id.includes(x)))
      .sort();
  }else if(provider === "anthropic"){
    const res = await fetch("https://api.anthropic.com/v1/models", {
      headers:{ "x-api-key": apiKey, "anthropic-version":"2023-06-01", "anthropic-dangerous-direct-browser-access":"true" }
    });
    if(!res.ok) throw new Error(`Couldn't list Claude models (${res.status}).`);
    const data = await res.json();
    return (data.data || []).map(m => m.id).sort();
  }else{
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", { headers:{ "x-goog-api-key": apiKey } });
    if(!res.ok) throw new Error(`Couldn't list Gemini models (${res.status}).`);
    const data = await res.json();
    return (data.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes("generateContent") && m.name.includes("gemini"))
      .map(m => m.name.replace(/^models\//, ""))
      .sort();
  }
}


/* Combine the results read from each group of pages into one single
   question bank, and renumber question ids so nothing collides.
   Different page-groups are read independently, so the same subject often
   comes back spelled differently ("ENGLISH LANGUAGE" vs "English Language")
   — collapse those into one canonical label instead of showing near-
   duplicate subjects. */
function titleCase(str){
  return str.replace(/\S+/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}
const UNKNOWN_PLACEHOLDERS = new Set(["unknown","not specified","unspecified","n/a","na","none","not given","not stated","undetermined","tbd","?"]);
function normalizeYear(raw){
  const clean = (raw || "Unknown").toString().trim();
  return UNKNOWN_PLACEHOLDERS.has(clean.toLowerCase()) ? "Unknown" : clean;
}
/* Overlapping page groups, or the same paper read twice, can return the same
   question more than once. Drop exact repeats (same subject, year, wording
   and options) so a test never serves the same question twice. */
function dedupeQuestions(list){
  const seen = new Set();
  return list.filter(q=>{
    const key = [q.subject, q.year, q.questionText, (q.options || []).map(o => o.text).join("|")]
      .join("\u00a6").toLowerCase().replace(/[^\p{L}\p{N}\u00a6|]/gu, "");
    if(seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function mergeBanks(banks){
  const title = banks.find(b=>b.title)?.title || "Extracted question bank";

  const canonicalSubjects = new Map(); // normalized key -> display label
  const canonicalize = (raw) => {
    const clean = (raw || "General").toString().trim().replace(/\s+/g, " ");
    const key = clean.toLowerCase();
    if(!canonicalSubjects.has(key)) canonicalSubjects.set(key, titleCase(clean));
    return canonicalSubjects.get(key);
  };

  const questions = dedupeQuestions(banks.flatMap(b=>b.questions)).map((q,i)=>({
    ...q,
    id: `q${i+1}`,
    subject: canonicalize(q.subject),
    year: normalizeYear(q.year)
  }));

  const availableSubjects = [...new Set(questions.map(q=>q.subject))].sort();
  const availableYears = [...new Set(questions.map(q=>q.year))].sort();
  return { title, availableSubjects, availableYears, questions };
}

function chunk(arr, size){
  const out = [];
  for(let i=0;i<arr.length;i+=size) out.push(arr.slice(i, i+size));
  return out;
}

/* Run several async jobs at once (instead of one after another), capped at
   `limit` in flight at a time, so a 79-page PDF isn't waiting on 20 network
   round-trips in a strict single-file line. `onSettle` fires as each job
   finishes (in whatever order it happens to complete) so progress can update
   live rather than only at the very end. */
async function runPool(items, limit, worker, onSettle){
  const results = new Array(items.length);
  let nextIndex = 0;
  let doneCount = 0;
  async function runner(){
    while(nextIndex < items.length){
      const i = nextIndex++;
      try{
        results[i] = { ok:true, value: await worker(items[i], i) };
      }catch(e){
        results[i] = { ok:false, error:e };
      }
      doneCount++;
      onSettle && onSettle(doneCount, items.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runner));
  return results;
}

/* ============================== PAGE READER ============================== */
/* pdf.js gives back loose pieces of text with x/y positions and font sizes.
   Maths is laid out in two dimensions — a fraction is a numerator sitting
   above a denominator, a cube root has a tiny "3" floating before the √, a
   power is a small raised "2" — and flattening those pieces into one stream
   scrambles them ("6/(3+∛2)" became "3 +63√2"). This rebuilds proper lines
   and marks what it can recover:
     ^{2}  raised (superscript / power)      _{2}  lowered (subscript)
     ^{3}√2  a root with an index (cube root of 2)
     ⟦a ⁄ b⟧  a stacked fraction, a over b                                  */

function pageItems(textContent){
  return (textContent.items || [])
    .filter(it => typeof it.str === "string" && it.str.trim() && it.transform)
    .map(it => ({
      str: it.str,
      x: it.transform[4], y: it.transform[5],
      w: it.width || 0,
      size: Math.hypot(it.transform[2], it.transform[3]) || it.height || 10
    }));
}

/* The font size most of the page's text uses. */
function modalFontSize(items){
  const bins = new Map();
  items.forEach(it => { const k = Math.round(it.size * 2) / 2; bins.set(k, (bins.get(k) || 0) + it.str.length); });
  let best = 10, bestN = -1;
  bins.forEach((n, k) => { if(n > bestN){ bestN = n; best = k; } });
  return best;
}

/* Fold small raised/lowered pieces into the item they belong to, so powers,
   subscripts and root indices stay attached to their base. */
function attachScripts(items){
  const taken = new Set();
  const units = items.map(it => ({ ...it, prefix:"", post:"" }));
  const byRef = new Map(items.map((it, i) => [it, units[i]]));
  // a small piece sitting where a fraction's numerator/denominator would be
  // is NOT a script — fractions have a partner piece on the other side
  const hasMirror = (s, dir) => items.some(d => d !== s &&
    d.x <= s.x + s.w && d.x + d.w >= s.x &&
    dir * (s.y - d.y) >= 0.8 * s.size && dir * (s.y - d.y) <= 2.0 * s.size && d.size >= 0.8 * s.size);

  items.forEach(s => {
    if(s.str.trim().length > 6) return;
    // 1) the index of a root: sits just before a "√…" item and a little higher
    const root = items.find(r => r !== s && /^[√∛∜]/.test(r.str.trimStart()) &&
      Math.abs(r.x - (s.x + s.w)) <= 0.5 * s.size &&
      (s.y - r.y) > 0.05 * s.size && (s.y - r.y) < 0.9 * s.size && s.size < r.size * 0.95);
    if(root){
      const u = units[items.indexOf(root)];
      u.prefix += `^{${s.str.trim()}}`;
      taken.add(s); return;
    }
    // 2) a power or subscript: smaller than the piece just before it, and shifted up/down
    let best = null, bestGap = Infinity;
    items.forEach(n => {
      if(n === s || taken.has(n) || n.size < s.size * 1.08) return;
      const gap = s.x - (n.x + n.w);
      if(gap < -0.3 * s.size || gap > 0.5 * s.size) return;
      const dy = s.y - n.y;
      if(Math.abs(dy) < 0.15 * n.size || Math.abs(dy) > 0.9 * n.size) return;
      if(Math.abs(gap) < bestGap){ best = n; bestGap = Math.abs(gap); }
    });
    if(best){
      const dy = s.y - best.y;
      if(hasMirror(s, dy > 0 ? 1 : -1)) return;
      const u = units[items.indexOf(best)];
      u.post += (dy > 0 ? "^{" : "_{") + s.str.trim() + "}";
      taken.add(s);
    }
  });
  return units.filter((u, i) => !taken.has(items[i]));
}

function clusterLines(items, body){
  const lines = [];
  items.slice().sort((a, b) => (b.y - a.y) || (a.x - b.x)).forEach(it => {
    const tol = 0.45 * Math.min(it.size, body);
    let best = null, bd = Infinity;
    for(const L of lines){ const d = Math.abs(L.y - it.y); if(d <= tol && d < bd){ best = L; bd = d; } }
    if(best){ best.items.push(it); best.y = (best.y * (best.items.length - 1) + it.y) / best.items.length; }
    else lines.push({ y: it.y, items: [it] });
  });
  lines.forEach(measureLine);
  return lines;
}
function measureLine(L){
  L.x0 = Math.min(...L.items.map(i => i.x));
  L.x1 = Math.max(...L.items.map(i => i.x + i.w));
}

function lineText(items){
  const arr = items.slice().sort((a, b) => a.x - b.x);
  let out = "", prevEnd = null, prevSize = 10;
  arr.forEach(it => {
    const t = (it.prefix || "") + it.str + (it.post || "");
    if(prevEnd !== null){
      const gap = it.x - prevEnd;
      if(gap > 0.12 * Math.max(it.size, prevSize) && !/\s$/.test(out) && !/^\s/.test(t)) out += " ";
    }
    out += t; prevEnd = it.x + it.w; prevSize = it.size;
  });
  return out.replace(/[ \t]+/g, " ").trim();
}

/* Split a line into runs separated by wide gaps (e.g. answer options laid
   out side by side), so each fraction in the row can be matched on its own. */
function segmentsOf(L, body){
  const its = L.items.slice().sort((a, b) => a.x - b.x);
  const segs = []; let cur = [its[0]];
  for(let i = 1; i < its.length; i++){
    if(its[i].x - (its[i - 1].x + its[i - 1].w) > 1.5 * body){ segs.push(cur); cur = []; }
    cur.push(its[i]);
  }
  segs.push(cur);
  return segs.map(items => ({ items, line: L, x0: Math.min(...items.map(i => i.x)), x1: Math.max(...items.map(i => i.x + i.w)) }));
}

/* A short piece sitting just above and another just below a gap in a line,
   lined up with each other, is a stacked fraction: numerator over denominator. */
function joinFractions(lines, body, colWidth){
  let changed = true, guard = 0;
  while(changed && guard++ < 300){
    changed = false;
    for(const L of lines){
      if(L.dead || L.items.length === 0) continue;
      const near = (m, up) => !m.dead && m !== L && m.items.length && (up ? m.y > L.y && m.y - L.y <= 1.2 * body : m.y < L.y && L.y - m.y <= 1.2 * body);
      const narrow = s => (s.x1 - s.x0) <= 0.6 * colWidth;
      const us = lines.filter(m => near(m, true)).flatMap(m => segmentsOf(m, body)).filter(narrow);
      const ds = lines.filter(m => near(m, false)).flatMap(m => segmentsOf(m, body)).filter(narrow);
      if(!us.length || !ds.length) continue;
      const its = L.items.slice().sort((a, b) => a.x - b.x);
      const gaps = [[-Infinity, its[0].x]];
      for(let k = 0; k < its.length - 1; k++) gaps.push([its[k].x + its[k].w, its[k + 1].x]);
      gaps.push([its[its.length - 1].x + its[its.length - 1].w, Infinity]);
      let found = null;
      for(const u of us){
        for(const d of ds){
          const overlap = Math.min(u.x1, d.x1) - Math.max(u.x0, d.x0);
          const minW = Math.min(u.x1 - u.x0, d.x1 - d.x0);
          if(overlap < 0.6 * minW) continue;
          const fx0 = Math.min(u.x0, d.x0), fx1 = Math.max(u.x1, d.x1);
          if(gaps.some(([g0, g1]) => fx0 >= g0 - 3 && fx1 <= g1 + 3)){ found = [u, d, fx0, fx1]; break; }
        }
        if(found) break;
      }
      if(found){
        const [u, d, fx0, fx1] = found;
        L.items.push({ str: `⟦${lineText(u.items)} ⁄ ${lineText(d.items)}⟧`, x: fx0, w: fx1 - fx0, size: body, y: L.y, prefix: "", post: "" });
        measureLine(L);
        [u, d].forEach(seg => {
          seg.line.items = seg.line.items.filter(i => !seg.items.includes(i));
          if(seg.line.items.length === 0) seg.line.dead = true; else measureLine(seg.line);
        });
        changed = true;
        break;
      }
    }
  }
}

/* Numerator on the line itself (e.g. "(C) 15") with only a tiny denominator
   directly under it ("8"). Only accepted when the lower line is nothing but
   short maths-looking pieces and sits tight under the line, so a wrapped
   sentence is never mistaken for a fraction. */
function joinInlineFractions(lines, body, colWidth){
  const mathy = t => t.length <= 10 && (t.match(/[A-Za-z]/g) || []).length <= 2;
  const isLabel = i => /^\(?[A-Ea-e][.)]?$/.test(i.str.trim());
  for(const L of lines){
    if(L.dead || !L.items.length) continue;
    for(const D of lines){
      if(D.dead || D === L || !D.items.length || !(D.y < L.y && L.y - D.y <= 1.15 * body)) continue;
      // each lower piece must sit exactly centred under ONE numerator piece, or we leave the line alone
      const plans = D.items.map(den => {
        const dt = lineText([den]);
        if(!mathy(dt) || den.w > 0.15 * colWidth) return null;
        const dc = den.x + den.w / 2;
        const cands = L.items.filter(i => !isLabel(i) && i.str.trim().length <= 12 && !/^[+\-−×=±]/.test(i.str.trim()) && Math.abs((i.x + i.w / 2) - dc) <= 0.2 * Math.max(i.w, den.w, 2) + 1);
        return cands.length === 1 ? { den, dt, num: cands[0] } : null;
      });
      if(plans.some(p => !p) || new Set(plans.map(p => p.num)).size !== plans.length) continue;
      plans.forEach(({ den, dt, num }) => {
        L.items = L.items.filter(i => i !== num);
        L.items.push({ str: `⟦${lineText([num])} ⁄ ${dt}⟧`, x: num.x, w: num.w, size: body, y: L.y, prefix: "", post: "" });
      });
      measureLine(L);
      D.items = []; D.dead = true;
    }
  }
}

/* One column or two? A real second column has (a) nothing running across the
   middle of the page, and (b) its own question numbers all starting at the
   same x. A single-column page with answer options spread out to the right is
   NOT two columns — splitting it in half would cut every long line in two. */
function splitColumns(items, pageWidth){
  const mid = pageWidth / 2;
  const left = items.filter(it => it.x < mid), right = items.filter(it => it.x >= mid);
  const crossing = items.filter(it => it.x < mid - 8 && it.x + it.w > mid + 8).length;
  if(left.length < items.length * 0.15 || right.length < items.length * 0.15 || crossing > items.length * 0.04) return [items];
  const buckets = new Map();
  right.filter(it => /^\(?\d{1,3}[.)](\s|$)/.test(it.str.trim())).forEach(it => {
    const k = Math.round(it.x / 4); buckets.set(k, (buckets.get(k) || 0) + 1);
  });
  return Math.max(0, ...buckets.values()) >= 3 ? [left, right] : [items];
}

function readingOrderText(textContent, pageWidth){
  const items = pageItems(textContent);
  if(items.length === 0) return "";
  const body = modalFontSize(items);
  const cols = splitColumns(items, pageWidth);
  const text = cols.map(col => {
    const lines = clusterLines(attachScripts(col), body);
    const colWidth = pageWidth / cols.length;
    joinFractions(lines, body, colWidth);
    joinInlineFractions(lines, body, colWidth);
    return lines.filter(L => !L.dead).sort((a, b) => b.y - a.y).map(L => lineText(L.items)).filter(Boolean).join("\n");
  }).join("\n");
  return cleanExtractedText(text);
}

/* Word/MathType PDFs sometimes carry a hidden duplicate of an equation right
   next to the visible one ("log102=0.3010log102=0.3010"). Collapse those —
   but only a clear, long repeat that contains real letters or an "=". The old
   rule collapsed ANY repeat, which silently turned recurring decimals such as
   12.345345345… into 12.345…, and "x + x + x" into "x + x". */
function cleanExtractedText(text){
  if(!text) return text;
  let cleaned = text.replace(/[\u00AD\u200B\u200C\u200D\u2060\u2061\u2062\u2063\u2064\uFEFF]/g, "");
  cleaned = cleaned.replace(/(.{6,120}?)\1+/g, (m, unit) => (/[A-Za-z]{2,}/.test(unit) || unit.includes("=")) ? unit : m);
  return cleaned;
}

/* How much maths is on this page? Used to decide whether the page is worth
   sending as a picture (text alone can't carry a stacked fraction reliably). */
function mathSignals(text){
  const m = (text || "").match(/[√∛∜∑∫∏∞≤≥≠≈±∈∉⊂⊆∪∩∅ℝℕℤℚℂΔθαβγδεζηλμπρσφψωΩΣΠ→⇒⇔∂²³⁴⁵⁶⁷⁸⁹]|⟦|\^\{|_\{|\b(?:sin|cos|tan|log|ln|lim)\b/g);
  return m ? m.length : 0;
}

/* The answer key is usually the last page, far from the questions it
   answers, so the AI (which only sees a couple of pages at a time) never
   sees it and ends up solving the questions itself. Read it here instead,
   straight from the text, where there is nothing to misread:
     "Sec A (Q1–Q10)  B B A A A B A B A B"   and   "1. B  2. D  3. A …"  */
function parseAnswerKeyText(text){
  const key = {};
  let rest = String(text || "");
  rest = rest.replace(/\(?\bQ?\s*(\d{1,3})\s*[–—-]\s*Q?\s*(\d{1,3})\)?[\s:]*((?:[A-Ea-e](?=[\s,;]|$)[\s,;]*){2,})/g, (m, a, b, letters) => {
    const from = Number(a), to = Number(b);
    const arr = letters.match(/[A-Ea-e]/g) || [];
    if(to >= from && arr.length === to - from + 1){ arr.forEach((l, i) => { key[from + i] = l.toUpperCase(); }); return " "; }
    return m;
  });
  const pairs = [...rest.matchAll(/(?:^|[\s,;(])(?:Q\.?\s*)?(\d{1,3})\s*[.):\-–—=]?\s*\(?([A-Ea-e])\)?(?=$|[\s,;.)])/gm)];
  if(pairs.length >= 5) pairs.forEach(p => { if(!key[Number(p[1])]) key[Number(p[1])] = p[2].toUpperCase(); });
  return key;
}
function looksLikeExplicitKeyPage(text){
  return /\banswer\s*key\b|\bmark(?:ing)?\s*scheme\b|\banswers?\s+(?:and|&)\s+(?:solutions?|explanations?)\b/i.test(text || "");
}
/* A real key page is short lines (a table / a list), not paragraphs of question text. */
function isMostlyKey(text){
  const lines = String(text || "").split("\n").filter(l => l.trim());
  if(lines.length < 3) return false;
  return lines.filter(l => l.length > 100).length / lines.length <= 0.25;
}

/* ============================== CLEAN-UP AFTER THE AI ============================== */

function parseQNumber(n){
  const m = String(n === undefined || n === null ? "" : n).match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
}

/* The AI sometimes copies the question (or its stem) into "passage" as well,
   so the screen shows the same sentence twice. A passage only earns its box
   if it holds something the question doesn't. */
const normWords = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, " ").split(/\s+/).filter(w => w.length > 1);
function dropEchoedPassage(q){
  if(!q.passage || typeof q.passage !== "string") return q;
  const pw = normWords(q.passage), tw = normWords(q.questionText);
  const { passage, ...rest } = q;
  if(pw.length === 0) return rest;
  if(tw.length === 0) return { ...rest, questionText: q.passage };
  const pSet = new Set(pw);
  const covered = tw.filter(w => pSet.has(w)).length / tw.length;
  const flat = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const contains = flat(q.passage).includes(flat(q.questionText)) || flat(q.questionText).includes(flat(q.passage));
  if(contains || (covered >= 0.7 && pw.length <= 60)){
    // keep whichever of the two says more
    return { ...rest, questionText: pw.length > tw.length ? q.passage : q.questionText };
  }
  return q;
}

/* Short options that are clearly maths but arrived without $...$ (so ^ or
   a LaTeX command would show up as raw symbols). */
function wrapMathOption(text){
  if(typeof text !== "string" || text.includes("$")) return text;
  if(text.length <= 80 && /\\[A-Za-z]+|\^|_\{|\^\{/.test(text)) return `$${text}$`;
  return text;
}
/* If the AI copied a reader hint instead of writing LaTeX, turn it into
   something readable rather than showing stray brackets. */
function scrubHints(t){
  if(typeof t !== "string") return t;
  return t.replace(/⟦\s*([^⟦⟧]*?)\s*⁄\s*([^⟦⟧]*?)\s*⟧/g, "($1)/($2)");
}
const UNSURE_EXPLANATION = /re-?check|re-?read|typo|hmm|\bwait[,. ]|let me (re|try|check)|source text|seems (wrong|incorrect)|not sure|doesn'?t match/i;
/* "answer unverified" is the AI talking about its OWN working, not about a
   misreading — and the answer's source is already labelled on screen — so it
   is not something for a person to go and check. */
const UNVERIFIED_NOTE = /unverif|not (?:fully |entirely )?(?:sure|certain|verified)|(?:couldn'?t|could not|cannot|can'?t) verify|uncertain (?:about )?(?:the )?answer/i;
/* Drop the sentences of an explanation where the AI was thinking out loud
   ("let me re-check…", "typo?") and keep the rest. */
function stripUnsureSentences(text){
  if(typeof text !== "string" || !UNSURE_EXPLANATION.test(text)) return text;
  const cuts = [0]; const re = /[.!?](?=\s+[A-Z$\\(])/g; let m;
  while((m = re.exec(text))) cuts.push(m.index + 1);
  cuts.push(text.length);
  return cuts.slice(0, -1).map((c, i) => text.slice(c, cuts[i + 1]).trim()).filter(x => x && !UNSURE_EXPLANATION.test(x)).join(" ");
}

function cleanQuestion(q){
  let out = { ...q };
  ["questionText", "passage", "explanation"].forEach(k => { if(typeof out[k] === "string") out[k] = scrubHints(out[k]); });
  out.number = parseQNumber(out.number);
  out.options = (Array.isArray(out.options) ? out.options : []).map((o, i) => ({
    label: String((o && o.label) || String.fromCharCode(65 + i)).trim().charAt(0).toUpperCase(),
    text: wrapMathOption(scrubHints(String((o && o.text) === undefined || (o && o.text) === null ? "" : o.text)))
  }));
  out.correctOption = String(out.correctOption || "").trim().charAt(0).toUpperCase();
  out.check = (Array.isArray(out.check) ? out.check : (out.check ? [out.check] : [])).map(x => String(x).trim()).filter(x => x && !UNVERIFIED_NOTE.test(x));
  out = dropEchoedPassage(out);
  out.explanation = stripUnsureSentences(out.explanation);
  if(out.options.length < 2) out.check = [...out.check, "Fewer than two options were read"];
  return out;
}

/* Gather the answer key: straight from the PDF's text where possible (exact),
   then whatever the AI read from a key page for any gaps. */
function collectAnswerKey(pages, results){
  const key = {};
  pages.forEach(p => {
    if(looksLikeExplicitKeyPage(p.text) && isMostlyKey(p.text)){
      Object.entries(parseAnswerKeyText(p.text)).forEach(([n, l]) => { key[n] = l; });
    }
  });
  (results || []).forEach(r => {
    if(!r.hasKeyPage) return;     // only trust an AI-read key from slices that really contained a key page
    Object.entries(r.answerKey || {}).forEach(([k, v]) => {
      const n = parseQNumber(k), L = String(v || "").trim().charAt(0).toUpperCase();
      if(n && /^[A-E]$/.test(L) && !key[n]) key[n] = L;
    });
  });
  return key;
}

/* Put the PDF's own answers on the questions. If the key and the AI's own
   working disagree, the key wins (it is the document's), but the question is
   flagged so a human can look — a key can be wrong too. */
function applyAnswerKey(questions, key){
  const total = Object.keys(key || {}).length;
  const result = { questions, entries: total, matched: 0, differs: 0, skipped: "" };
  if(!total) return result;
  const seen = new Map();
  questions.forEach(q => { const n = parseQNumber(q.number); if(n) seen.set(n, (seen.get(n) || 0) + 1); });
  if([...seen.values()].some(c => c > 1)){
    result.skipped = "question numbers repeat in this PDF, so the answer key can't be matched safely";
    return result;
  }
  result.questions = questions.map(q => {
    const n = parseQNumber(q.number), k = n ? key[n] : null;
    if(!k) return { ...q, answerSource: "ai" };
    if(!(q.options || []).some(o => o.label === k)){
      return { ...q, answerSource: "ai", check: [...(q.check || []), `The answer key gives ${k}, which isn't one of the options read`] };
    }
    result.matched++;
    if(q.correctOption === k || !q.correctOption) return { ...q, correctOption: k, answerSource: "key" };
    result.differs++;
    // The key is the document's own answer. The AI's explanation argued for a
    // DIFFERENT answer, so showing it would teach the wrong thing — drop it.
    return { ...q, correctOption: k, answerSource: "key", aiAnswer: q.correctOption, explanation: "" };
  });
  return result;
}

function shrinkImage(dataUrl, maxEdge = 1000, quality = 0.7){
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxEdge / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/* ============================== WHAT WE SEND THE AI ============================== */
function pagesIntro(pages, focus){
  const pics = pages.some(p => p.image);
  const only = focus && focus.length ? ` IMPORTANT: extract ONLY question number${focus.length > 1 ? "s" : ""} ${focus.join(", ")}. The other questions on these pages have already been read — ignore them. If a question starts on one page and its options continue on the next, include the complete options.` : "";
  return (focus && focus.length ? "Extract the requested question(s) from the page(s) below into the JSON described in your instructions." : "Extract every question from the page(s) below into the JSON described in your instructions.") +
    only +
    (pics ? " Pages marked (picture attached) come with a picture: the picture is the source of truth for the maths, and the text is only a cross-check." : "") +
    "\n\n" + pages.map(p => `--- Page ${p.pageNumber}${p.image ? " (picture attached)" : ""} ---\n${p.text}`).join("\n\n");
}
const imageData = (p) => p.image.split(",")[1];
function openAIContent(pages, focus){
  const c = [{ type:"text", text: pagesIntro(pages, focus) }];
  pages.forEach(p => { if(p.image){ c.push({ type:"text", text:`Picture of page ${p.pageNumber}:` }); c.push({ type:"image_url", image_url:{ url: p.image, detail:"high" } }); } });
  return c;
}
function geminiParts(pages, focus){
  const parts = [{ text: SYSTEM_PROMPT + "\n\n" + pagesIntro(pages, focus) }];
  pages.forEach(p => { if(p.image){ parts.push({ text:`Picture of page ${p.pageNumber}:` }); parts.push({ inline_data:{ mime_type:"image/jpeg", data: imageData(p) } }); } });
  return parts;
}
function anthropicContent(pages, focus){
  const c = [{ type:"text", text: pagesIntro(pages, focus) }];
  pages.forEach(p => { if(p.image){ c.push({ type:"text", text:`Picture of page ${p.pageNumber}:` }); c.push({ type:"image", source:{ type:"base64", media_type:"image/jpeg", data: imageData(p) } }); } });
  return c;
}

/* Fast pass: read every page's text (rebuilt into proper lines — see the page
   reader above). For pages that are mostly maths — where text alone cannot be
   trusted — also render a picture to send alongside the text. Keeps the pdf.js
   document open (`pdf`) so specific pages can be rendered later without
   re-parsing the file.
   imageMode: "none" = text only · "auto" = pictures for maths pages only ·
              "all" = a picture of every page (scans, handwriting). */
async function loadPdfPagesText(file, onProgress, maxPages = 200, imageMode = "none"){
  const arrayBuffer = await file.arrayBuffer();
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const total = Math.min(pdf.numPages, maxPages);
  const pages = [];
  for(let i = 1; i <= total; i++){
    const page = await pdf.getPage(i);
    let text = "";
    try{
      const textContent = await page.getTextContent();
      text = readingOrderText(textContent, page.getViewport({ scale: 1 }).width);
    }catch(e){ /* best-effort */ }
    const wantImage = imageMode === "all" || (imageMode === "auto" && mathSignals(text) >= 3 && !(looksLikeExplicitKeyPage(text) && isMostlyKey(text)));
    let image = null;
    if(wantImage){
      // Long edge ~1568px: sharp enough to read small exponents, and within
      // what every provider accepts without shrinking it further.
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2.5, 1568 / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width; canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      image = canvas.toDataURL("image/jpeg", 0.8);
    }
    pages.push({ pageNumber: i, text, image });
    onProgress && onProgress(i, total);
  }
  return { pdf, pages };
}

/* Targeted pass: render just ONE page, only called afterward for the small
   number of pages a question actually flagged as needing a real diagram —
   never the whole document, and never a page that looks like it's just an
   answer key. */
async function renderPageThumb(pdf, pageNumber){
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1.4 });
  const canvas = document.createElement("canvas");
  canvas.width = viewport.width; canvas.height = viewport.height;
  await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
  const thumbScale = Math.min(1, 700 / canvas.width);
  const thumbCanvas = document.createElement("canvas");
  thumbCanvas.width = Math.round(canvas.width * thumbScale);
  thumbCanvas.height = Math.round(canvas.height * thumbScale);
  thumbCanvas.getContext("2d").drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
  return thumbCanvas.toDataURL("image/jpeg", 0.55);
}

/* Never show a page that's really just an answer key/marking scheme — a
   diagram-flagged question can end up sharing a page-group with one of
   these, and the raw page must never leak into what the student sees. */
function looksLikeAnswerKeyPage(text){
  const flat = (text || "").toLowerCase();
  if(/\bsolution(s)?\s+to\b|\banswer\s*key\b|\bmarking\s*scheme\b|\bcorrect\s*answers?\b\s*[:\-]/i.test(flat)) return true;
  // A long run of "12. B 13. A 14. D ..." with no real question wording is
  // an answer list, not question content.
  const hits = flat.match(/\b\d{1,3}\s*[.)]\s*[a-e]\b/gi) || [];
  return hits.length >= 8;
}

/* A page whose text contains a section banner — e.g. "PHYSICS 1983" or
   "Mathematics 2001" — almost always means a new subject/year is starting
   somewhere on it. Recognizing this lets extraction start a fresh request
   right at that boundary instead of blindly cutting every N pages.
   Real past-question PDFs almost always carry a repeating watermark or
   running header ("Uploaded on www.example.com", a page number, etc.)
   BEFORE the actual heading on every single page — so this scans a wide
   window of the page's text rather than assuming the heading is the very
   first thing on it. */
const KNOWN_SUBJECTS = [
  "Mathematics","Further Mathematics","English Language","Use of English","Physics","Chemistry","Biology",
  "Economics","Government","Geography","Literature in English","Literature","Accounting","Commerce",
  "Agricultural Science","Christian Religious Studies","Islamic Religious Studies","History","Civic Education",
  "Computer Studies","Insurance","Bookkeeping","Music","Fine Art","French","Hausa","Igbo","Yoruba",
  "Technical Drawing","Home Economics","Food and Nutrition"
];
function looksLikeSectionHeading(pageText){
  const text = (pageText || "").replace(/\s+/g, " ").trim();
  const escaped = KNOWN_SUBJECTS.map(s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  // A known subject name immediately followed by a year is such a specific,
  // low-risk pattern that it's safe to search the ENTIRE page for it — the
  // heading can turn up anywhere, including well past a page's first few
  // hundred characters (leftover questions from the previous section,
  // watermarks, etc. can all come before it).
  const knownSubject = new RegExp(`\\b(${escaped.join("|")})\\b\\s+(19|20)\\d{2}\\b`, "i");
  if(knownSubject.test(text)) return true;
  // Fallback for a subject we don't have listed: a short capitalized phrase
  // immediately followed by a 4-digit year. Less specific, so this one stays
  // windowed to the early part of the page to keep false positives rare.
  const generic = /\b[A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){0,3}\s+(19|20)\d{2}\b/;
  return generic.test(text.slice(0, 600));
}

/* Group pages for reading: start a new group right at a detected section
   heading (keeping it together with the questions that follow it), and
   otherwise fall back to a plain page-count cap so no single request ever
   gets too large. */
function smartChunk(pages, targetSize){
  const groups = [];
  let current = [];
  for(let i=0;i<pages.length;i++){
    const p = pages[i];
    const isNewSection = current.length > 0 && looksLikeSectionHeading(p.text);
    if(isNewSection || current.length >= targetSize){
      groups.push(current);
      current = [];
    }
    current.push(p);
  }
  if(current.length) groups.push(current);
  return groups;
}

/* ============================== HEADER ============================== */

function Header({ state, setState, onOpenSettings, autosaveTick, view, onNav }){
  const apiReady = !!state.apiKey;
  const toggleTheme = () => {
    const next = state.theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    setState(s=>({ ...s, theme: next }));
  };
  return (
    <header className="sticky top-0 z-40 border-b rule" style={{ background:"var(--paper)" }}>
      <div className="max-w-6xl mx-auto px-5 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center serif font-bold text-[17px]" style={{ background:"var(--gold)", color:"#fff" }}>
            Ω
          </div>
          <div className="serif font-bold text-[17px] leading-none tracking-tight">{APP_NAME}</div>
        </div>

        <div className="flex items-center gap-2">
          {state.activeTest && state.activeTest.status === "IN_PROGRESS" && (
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-full" style={{ color:"var(--ink-soft)", border:"1px solid var(--rule)" }}>
              <Icon name={autosaveTick ? "cloud-check" : "cloud"} size={12} />
              Auto-Save Enabled
            </div>
          )}
          <button onClick={toggleTheme} className="w-8 h-8 rounded-full flex items-center justify-center hover:opacity-70 transition" style={{ border:"1px solid var(--rule)" }} aria-label="Toggle theme">
            <Icon name={state.theme === "dark" ? "sun" : "moon"} size={14} />
          </button>
          <button onClick={onOpenSettings}
            className="flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1.5 rounded-full transition hover:opacity-85"
            style={{ background: apiReady ? "var(--correct-soft)" : "var(--wrong-soft)", color: apiReady ? "var(--correct)" : "var(--wrong)" }}>
            <Icon name={apiReady ? "shield-check" : "shield-alert"} size={12} />
            {apiReady ? "API Ready" : "Set API Key"}
          </button>
        </div>
      </div>
      {!(state.activeTest && state.activeTest.status === "IN_PROGRESS") && (
        <nav className="max-w-6xl mx-auto px-5 pb-2.5 flex items-center gap-1.5" aria-label="Main">
          {[["home","Study","graduation-cap"],["library","Library","library"],["progress","Progress","bar-chart-3"]].map(([id,label,icon])=>(
            <button key={id} onClick={()=>onNav(id)} aria-current={view===id ? "page" : undefined}
              className="flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1.5 rounded-full transition"
              style={ view===id ? { background:"var(--ink)", color:"var(--paper)" } : { border:"1px solid var(--rule)", color:"var(--ink-soft)" } }>
              <Icon name={icon} size={12} /> {label}
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}

/* ============================== SETTINGS MODAL ============================== */

const modalStack = [];
const isFormField = (el) => !!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);

/* The popup is sized to the part of the screen that is actually visible. When
   the on-screen keyboard opens, the browser shrinks the "visual viewport" but
   not the page, so a popup centred on the page ends up half hidden behind the
   keyboard and you only see what you type after the browser finally scrolls.
   Here the popup follows the visual viewport instead: it sits directly above
   the keyboard, and the field you tapped is scrolled into view straight away. */
function Modal({ children, onClose, wide }){
  const idRef = useRef({});
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const dialogRef = useRef(null);
  const [box, setBox] = useState(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(()=>{
    const me = idRef.current;
    modalStack.push(me);
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      // Only the top-most modal reacts, so Escape in an editor opened from
      // a list closes just the editor.
      if(e.key === "Escape" && modalStack[modalStack.length-1] === me && closeRef.current) closeRef.current();
    };
    window.addEventListener("keydown", onKey);

    const vv = window.visualViewport;
    const reveal = () => {
      const a = document.activeElement;
      if(isFormField(a) && dialogRef.current && dialogRef.current.contains(a)) a.scrollIntoView({ block:"center", behavior:"smooth" });
    };
    const update = () => {
      setBox({ top: vv.offsetTop, left: vv.offsetLeft, width: vv.width, height: vv.height });
      setKeyboardOpen((vv.scale || 1) <= 1.01 && window.innerHeight - vv.height > 120);
      reveal();
    };
    if(vv){
      update();
      vv.addEventListener("resize", update);
      vv.addEventListener("scroll", update);
    }
    return ()=>{
      window.removeEventListener("keydown", onKey);
      if(vv){ vv.removeEventListener("resize", update); vv.removeEventListener("scroll", update); }
      const i = modalStack.indexOf(me);
      if(i >= 0) modalStack.splice(i, 1);
      if(modalStack.length === 0) document.body.style.overflow = "";
    };
  }, []);

  const frame = box ? { top: box.top, left: box.left, width: box.width, height: box.height } : { top:0, left:0, right:0, bottom:0 };
  // Rendered straight onto <body> so no parent (transform, overflow, z-index)
  // can ever move or clip it.
  return ReactDOM.createPortal(
    <div className={`fixed z-[90] flex justify-center p-3 sm:p-4 ${keyboardOpen ? "items-end" : "items-center"}`}
      style={{ ...frame, background:"rgba(15,15,20,0.45)" }}
      onMouseDown={(e)=>{ if(e.target===e.currentTarget) onClose && onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true"
        onFocus={(e)=>{ const el = e.target; if(isFormField(el)) setTimeout(()=>{ try{ el.scrollIntoView({ block:"center", behavior:"smooth" }); }catch(_){} }, 300); }}
        className={`fade-up card rounded-2xl shadow-2xl w-full ${wide?"max-w-2xl":"max-w-md"} overflow-y-auto scrollthin`}
        style={{ maxHeight:"100%" }}>
        {children}
      </div>
    </div>
 ,
    document.body
  );
}

function SettingsModal({ state, setState, onClose, push }){
  const [apiKey, setApiKey] = useState(state.apiKey);
  const modelsFor = (p) => p === "openai" ? ["gpt-4o-mini","gpt-4o"] : p === "anthropic" ? ["claude-sonnet-4-6","claude-haiku-4-5-20251001"] : ["gemini-3.6-flash","gemini-2.5-flash"];

  const [provider, setProvider] = useState(state.provider);
  // If a model saved from an older version of this app (e.g. a retired
  // Gemini model name) is no longer in our list, quietly fall back to the
  // first valid option instead of carrying a broken value forward.
  // Whatever model you saved is kept as-is, even if it isn't on our short
  // built-in list (e.g. one you picked from the live list) — it used to be
  // swapped back to the default here every time Settings reopened.
  const [model, setModel] = useState(state.model || modelsFor(state.provider)[0]);
  const [showHelp, setShowHelp] = useState(false);
  const [pagesPerRequest, setPagesPerRequest] = useState(state.pagesPerRequest || 2);
  const [slowMode, setSlowMode] = useState(!!state.slowMode);
  const [readMode, setReadMode] = useState(state.readMode || (state.sendPageImages ? "images" : "auto"));
  const [confirmWipe, setConfirmWipe] = useState(false);

  // Live model list fetched directly from the provider, so we're never stuck
  // guessing a name they've since renamed or retired.
  const [liveModels, setLiveModels] = useState(null);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState("");

  const checkModels = async (p, key) => {
    if(!key){ setModelsError("Add your API key first, then check."); return; }
    setModelsLoading(true); setModelsError(""); setLiveModels(null);
    try{
      const list = await fetchAvailableModels(p, key);
      if(list.length === 0) throw new Error("No usable models came back.");
      setLiveModels(list);
      // Deliberately NOT auto-swapping the model here anymore — this used to
      // silently overwrite whatever you'd picked (even right after saving
      // it) the moment this list didn't happen to include it, which is
      // exactly why a choice like Gemini 3.5 Flash Lite kept reverting.
      // Your selection is only ever changed by you, from here on.
    }catch(e){
      setModelsError(e.message || "Couldn't check right now.");
    }finally{
      setModelsLoading(false);
    }
  };

  // Auto-check the moment settings open, if a key is already saved — purely
  // informational (shows whether your model is confirmed live), never
  // changes your selection on its own.
  useEffect(()=>{
    if(state.apiKey) checkModels(state.provider, state.apiKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Whatever is currently selected always stays a valid option in the
  // dropdown, even if this particular live check didn't happen to return it.
  const modelOptions = liveModels ? [...new Set([model, ...liveModels])] : [...new Set([model, ...modelsFor(provider)])];
  const modelConfirmedLive = liveModels && liveModels.includes(model);

  const helpFor = (p) => p === "openai"
    ? { url:"https://platform.openai.com/api-keys", host:"platform.openai.com", note:"Requires billing set up on your OpenAI account — usage is billed per request, typically a few cents per PDF." }
    : p === "anthropic"
    ? { url:"https://console.anthropic.com/settings/keys", host:"console.anthropic.com", note:"Requires billing set up (no ongoing free tier like Gemini's) — but a paid key's rate limits are usually far more generous, which can matter a lot for a long document." }
    : { url:"https://aistudio.google.com/apikey", host:"aistudio.google.com", note:"Free to create, no card required, within Google's daily usage limits — the easier option to start with." };

  const storageBytes = (() => {
    try{ return new Blob([localStorage.getItem(STORAGE_KEY) || ""]).size; }catch(e){ return 0; }
  })();
  const storageLabel = storageBytes > 1024 ? `${(storageBytes/1024).toFixed(1)} KB` : `${storageBytes} B`;

  const save = () => {
    const m = model || modelOptions[0];
    setState(s=>({ ...s, apiKey: apiKey.trim(), provider, model: m, pagesPerRequest: Number(pagesPerRequest), slowMode, readMode, sendPageImages: readMode === "images" }));
    push("Settings saved");
    onClose();
  };

  const resetDefaults = () => {
    setPagesPerRequest(2); setSlowMode(false); setReadMode("auto");
    push("Extraction settings reset to defaults");
  };

  const wipeAll = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(defaultState());
    document.documentElement.setAttribute("data-theme", "light");
    setConfirmWipe(false);
    onClose();
    push("All local data wiped");
  };

  return (
    <Modal onClose={onClose}>
      <div className="p-6 pb-4">
        <div className="flex items-center justify-between mb-1">
          <h2 className="serif text-xl font-semibold">API & extraction settings</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center hover:opacity-70 shrink-0" aria-label="Close">
            <Icon name="x" size={16} />
          </button>
        </div>
        <p className="text-sm mb-5" style={{ color:"var(--ink-soft)" }}>
          Calls {provider === "openai" ? "OpenAI" : provider === "anthropic" ? "Anthropic (Claude)" : "Google AI Studio"} from this tab. The key stays on this device and is sent only to that provider.
        </p>
        <p className="text-xs mb-5 px-3 py-2.5 rounded-lg leading-relaxed" style={{ background:"var(--paper)", border:"1px solid var(--rule)", color:"var(--ink-soft)" }}>
          <strong style={{ color:"var(--ink)" }}>Stay safe:</strong> create a key just for this app and set a spending limit with your provider. On a shared or public device, use <em>Wipe all data</em> below when you're done.
        </p>

        <div className="mb-4">
          <label className="text-xs font-semibold uppercase tracking-wide" style={{ color:"var(--ink-soft)" }}>Provider</label>
          <div className="flex gap-2 mt-2">
            {["openai","gemini","anthropic"].map(p=>(
              <button key={p} onClick={()=>{ setProvider(p); setModel(modelsFor(p)[0]); setLiveModels(null); setModelsError(""); if(apiKey) checkModels(p, apiKey); }}
                className="flex-1 px-3 py-2 rounded-lg text-sm font-medium transition"
                style={ provider===p ? { background:"var(--ink)", color:"var(--paper)" } : { border:"1px solid var(--rule)" } }>
                {p === "openai" ? "OpenAI" : p === "anthropic" ? "Claude" : "Google Gemini"}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-4">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wide" style={{ color:"var(--ink-soft)" }}>Model</label>
            <button type="button" onClick={()=>checkModels(provider, apiKey)} disabled={modelsLoading}
              className="text-[11px] font-medium flex items-center gap-1 hover:opacity-70 disabled:opacity-50" style={{ color:"var(--gold)" }}>
              <Icon name={modelsLoading ? "loader-2" : "refresh-cw"} size={11} className={modelsLoading ? "animate-spin" : ""} />
              {modelsLoading ? "Checking..." : "Check what's available"}
            </button>
          </div>
          <select value={model} onChange={e=>setModel(e.target.value)}
            className="mt-2 w-full px-3 py-2.5 rounded-lg text-sm bg-transparent" style={{ border:"1px solid var(--rule)" }}>
            {modelOptions.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
          <p className="text-xs mt-1.5 leading-relaxed" style={{ color:"var(--ink-soft)" }}>
            <strong style={{ color:"var(--ink)" }}>Maths and science papers:</strong> pick a stronger model (for example <em>gpt-4o</em>, a Gemini <em>Pro</em> model, or Claude <em>Sonnet</em>). “Mini”, “flash-lite” and other small models misread formulas far more often.
          </p>
          {liveModels ? (
            modelConfirmedLive ? (
              <p className="text-xs mt-1.5 flex items-center gap-1" style={{ color:"var(--correct)" }}>
                <Icon name="check-circle-2" size={11} /> Confirmed live from {provider === "openai" ? "OpenAI" : "Google"} — this model definitely exists right now.
              </p>
            ) : (
              <p className="text-xs mt-1.5 flex items-center gap-1" style={{ color:"var(--flag)" }}>
                <Icon name="alert-triangle" size={11} /> This model didn't show up in your account's live list — it may still work (some models don't always list), or your key may not have access to it yet. Your choice is kept either way.
              </p>
            )
          ) : modelsError ? (
            <p className="text-xs mt-1.5 flex items-center gap-1" style={{ color:"var(--wrong)" }}>
              <Icon name="alert-triangle" size={11} /> {modelsError} Showing our best guess below — check again once your key is in.
            </p>
          ) : (
            <p className="text-xs mt-1.5" style={{ color:"var(--ink-soft)" }}>Showing common defaults — add your key below and check to see what's actually live.</p>
          )}
        </div>

        <div className="mb-5">
          <div className="flex items-center gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide" style={{ color:"var(--ink-soft)" }}>
              {provider === "openai" ? "OpenAI API key" : provider === "anthropic" ? "Claude API key" : "Gemini API key"}
            </label>
            <button type="button" onClick={()=>setShowHelp(v=>!v)} aria-label="What is this?"
              className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition hover:opacity-70"
              style={{ color: showHelp ? "var(--gold)" : "var(--ink-soft)" }}>
              <Icon name="circle-help" size={14} />
            </button>
          </div>
          {showHelp && (
            <div className="mt-2 mb-2.5 px-3 py-2.5 rounded-lg text-[12.5px] leading-relaxed" style={{ background:"var(--gold-soft)", color:"var(--ink)" }}>
              Don't have a key yet? Get one free at{" "}
              <a href={helpFor(provider).url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">{helpFor(provider).host}</a>.
              {" "}{helpFor(provider).note}
            </div>
          )}
          <input type="password" value={apiKey} onChange={e=>setApiKey(e.target.value)}
            onBlur={()=>{ if(apiKey && !liveModels) checkModels(provider, apiKey); }}
            placeholder={provider === "openai" ? "sk-..." : provider === "anthropic" ? "sk-ant-..." : "AIza..."}
            className="mt-2 w-full px-3 py-2.5 rounded-lg text-sm mono bg-transparent" style={{ border:"1px solid var(--rule)" }} />
        </div>

        <div className="mb-2 pt-4" style={{ borderTop:"1px solid var(--rule)" }}>
          <div className="serif font-bold text-[15px] mb-0.5">Reading settings</div>
          <p className="text-xs mb-4" style={{ color:"var(--ink-soft)" }}>How the app works through your PDF.</p>
        </div>

        <div className="mb-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide" style={{ color:"var(--ink-soft)" }}>How many pages to read at once</label>
          <select value={pagesPerRequest} onChange={e=>setPagesPerRequest(Number(e.target.value))}
            className="mt-2 w-full px-3 py-2.5 rounded-lg text-sm bg-transparent" style={{ border:"1px solid var(--rule)" }}>
            {[1,2,4,6,10,20].map(n => <option key={n} value={n}>{n} page{n>1?"s":""}</option>)}
          </select>
          <p className="text-xs mt-1.5" style={{ color:"var(--ink-soft)" }}>The app sends your PDF to the AI in small groups of pages instead of all at once. A lower number is slower overall, but if one group has a problem, only that small group is affected — not the whole document.</p>
        </div>

        <div className="rounded-xl p-4 mt-4 flex items-start gap-3" style={{ background:"var(--gold-soft)" }}>
          <Icon name="image" size={15} className="mt-0.5 shrink-0" style={{ color:"var(--gold)" }} />
          <span className="text-xs leading-relaxed" style={{ color:"var(--ink)" }}>
            <strong>Diagrams are handled automatically.</strong> The app reads text first and flags questions that genuinely need a picture, then goes back for just those specific pages — never the whole document, and never a page that looks like an answer key.
          </span>
        </div>

        <div className="mt-3">
          <div className="text-xs font-semibold uppercase tracking-wide mb-2 flex items-center gap-1.5" style={{ color:"var(--ink-soft)" }}><Icon name="eye" size={13} /> How to read pages</div>
          <div className="space-y-2" role="radiogroup" aria-label="How to read pages">
            {[
              { id:"auto",   title:"Auto (recommended)", desc:"Reads the text, and also looks at a picture of any page with maths or formulas. Scanned PDFs are detected automatically." },
              { id:"text",   title:"Text only",          desc:"Fastest and cheapest. Fine for plain-text subjects, but maths (fractions, roots, powers) can come out wrong." },
              { id:"images", title:"Pictures of every page", desc:"Slowest and costs most. Best for scans, handwriting and diagram-heavy papers." }
            ].map(o=>(
              <button key={o.id} type="button" role="radio" aria-checked={readMode===o.id} onClick={()=>setReadMode(o.id)}
                className="w-full text-left rounded-xl px-3.5 py-3 transition"
                style={ readMode===o.id ? { border:"1.5px solid var(--gold)", background:"var(--gold-soft)" } : { border:"1px solid var(--rule)" } }>
                <div className="text-sm font-semibold">{o.title}</div>
                <div className="text-xs mt-0.5 leading-relaxed" style={{ color:"var(--ink-soft)" }}>{o.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <button type="button" onClick={()=>setSlowMode(v=>!v)}
          className="w-full text-left rounded-xl p-4 mt-3 flex items-start gap-3 transition"
          style={{ border:"1px solid var(--rule)" }}>
          <span className="w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5"
            style={ slowMode ? { background:"var(--gold)", color:"#fff" } : { border:"1px solid var(--rule)" } }>
            {slowMode && <Icon name="check" size={13} strokeWidth={3} />}
          </span>
          <span>
            <span className="flex items-center gap-1.5 font-semibold text-[14px]">
              <Icon name="turtle" size={14} /> Go easy on rate limits
            </span>
            <span className="block text-xs mt-1 leading-relaxed" style={{ color:"var(--ink-soft)" }}>
              Free API keys usually only allow a small number of requests per minute. Turn this on if a long PDF keeps skipping lots of pages — it reads one small group at a time with real pauses, instead of several at once.
            </span>
          </span>
        </button>

        <div className="rounded-xl p-4 mt-4 flex items-center justify-between flex-wrap gap-2" style={{ border:"1px dashed var(--rule)" }}>
          <div className="flex items-center gap-1.5 text-xs" style={{ color:"var(--ink-soft)" }}>
            <Icon name="hard-drive" size={13} /> {storageLabel} saved on this device
          </div>
          <div className="flex items-center gap-2">
            <button onClick={resetDefaults} className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg" style={{ color:"var(--ink-soft)" }}>
              <Icon name="settings" size={12} /> Reset defaults
            </button>
            {!confirmWipe ? (
              <button onClick={()=>setConfirmWipe(true)} className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg" style={{ background:"var(--wrong)", color:"#fff" }}>
                <Icon name="trash-2" size={12} /> Wipe all data
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="text-xs" style={{ color:"var(--wrong)" }}>Sure?</span>
                <button onClick={wipeAll} className="text-xs font-semibold px-2.5 py-1.5 rounded-lg" style={{ background:"var(--wrong)", color:"#fff" }}>Yes, wipe</button>
                <button onClick={()=>setConfirmWipe(false)} className="text-xs px-2.5 py-1.5 rounded-lg" style={{ border:"1px solid var(--rule)" }}>Cancel</button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 px-6 py-4" style={{ borderTop:"1px solid var(--rule)" }}>
        <button onClick={onClose} className="px-4 py-2.5 rounded-lg text-sm font-medium" style={{ color:"var(--ink-soft)" }}>
          Cancel
        </button>
        <button onClick={save} className="px-6 py-2.5 rounded-lg text-sm font-semibold transition hover:opacity-90" style={{ background:"var(--gold)", color:"#fff" }}>
          Save settings
        </button>
      </div>
    </Modal>
  );
}

/* ============================== QUESTION EDITOR / REVIEW ============================== */

const inputStyle = { border:"1px solid var(--rule)", background:"var(--paper)", color:"var(--ink)" };

function Field({ label, children }){
  return (
    <label className="block mb-3">
      <span className="block text-[11px] font-semibold uppercase tracking-wide mb-1" style={{ color:"var(--ink-soft)" }}>{label}</span>
      {children}
    </label>
  );
}

function QuestionEditor({ question, onSave, onClose, onDelete }){
  const [q, setQ] = useState(()=>({ ...question, options: (question.options || []).map(o => ({ ...o })) }));
  const [confirmDel, setConfirmDel] = useState(false);
  const set = (patch) => setQ(p => ({ ...p, ...patch }));
  const setOpt = (i, text) => setQ(p => ({ ...p, options: p.options.map((o, idx) => idx === i ? { ...o, text } : o) }));
  const save = () => {
    if(!String(q.questionText || "").trim()) return;
    onSave({
      ...q,
      subject: String(q.subject || "").trim() || "General",
      year: String(q.year || "").trim() || "Unknown",
      passage: String(q.passage || "").trim() ? q.passage : undefined,
      check: []            // saving counts as having reviewed it
    });
  };
  return (
    <Modal onClose={onClose} wide>
      <div className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="serif text-lg font-semibold">Fix this question</h3>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center hover:opacity-70" style={{ border:"1px solid var(--rule)" }}><Icon name="x" size={14} /></button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Subject"><input value={q.subject || ""} onChange={e=>set({ subject:e.target.value })} className="w-full rounded-lg px-3 py-2 text-sm" style={inputStyle} /></Field>
          <Field label="Year"><input value={q.year || ""} onChange={e=>set({ year:e.target.value })} className="w-full rounded-lg px-3 py-2 text-sm" style={inputStyle} /></Field>
        </div>
        <Field label="Passage (optional)"><textarea rows={3} value={q.passage || ""} onChange={e=>set({ passage:e.target.value })} className="w-full rounded-lg px-3 py-2 text-sm" style={inputStyle} /></Field>
        <Field label="Question"><textarea rows={3} value={q.questionText || ""} onChange={e=>set({ questionText:e.target.value })} className="w-full rounded-lg px-3 py-2 text-sm" style={inputStyle} /></Field>
        <div className="mb-3">
          <span className="block text-[11px] font-semibold uppercase tracking-wide mb-1" style={{ color:"var(--ink-soft)" }}>Options</span>
          <div className="space-y-2">
            {q.options.map((o, i)=>(
              <div key={i} className="flex items-center gap-2">
                <span className="mono text-xs font-bold w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ background: q.correctOption===o.label ? "var(--correct-soft)" : "var(--paper)", border:"1px solid var(--rule)", color: q.correctOption===o.label ? "var(--correct)" : "var(--ink)" }}>{o.label}</span>
                <input value={o.text || ""} onChange={e=>setOpt(i, e.target.value)} aria-label={`Option ${o.label}`} className="flex-1 rounded-lg px-3 py-2 text-sm" style={inputStyle} />
              </div>
            ))}
          </div>
        </div>
        <Field label="Correct answer">
          <select value={q.correctOption || ""} onChange={e=>set({ correctOption:e.target.value })} className="w-full rounded-lg px-3 py-2 text-sm" style={inputStyle}>
            {!q.options.some(o => o.label === q.correctOption) && <option value={q.correctOption || ""}>{q.correctOption || "— choose —"} (not an option)</option>}
            {q.options.map(o => <option key={o.label} value={o.label}>{o.label}</option>)}
          </select>
        </Field>
        <Field label="Explanation"><textarea rows={3} value={q.explanation || ""} onChange={e=>set({ explanation:e.target.value })} className="w-full rounded-lg px-3 py-2 text-sm" style={inputStyle} /></Field>
        <p className="text-[11px] mb-4" style={{ color:"var(--ink-soft)" }}>Maths goes between dollar signs, e.g. $x^2 + 3$.</p>
        <div className="flex items-center gap-2">
          {onDelete && (confirmDel ? (
            <>
              <button onClick={()=>onDelete(q.id)} className="text-xs font-semibold px-3 py-2 rounded-lg" style={{ background:"var(--wrong)", color:"#fff" }}>Yes, delete</button>
              <button onClick={()=>setConfirmDel(false)} className="text-xs px-3 py-2 rounded-lg" style={{ border:"1px solid var(--rule)" }}>Keep</button>
            </>
          ) : (
            <button onClick={()=>setConfirmDel(true)} className="text-xs font-medium px-3 py-2 rounded-lg flex items-center gap-1.5" style={{ color:"var(--wrong)" }}><Icon name="trash-2" size={13} /> Delete</button>
          ))}
          <div className="flex-1" />
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ border:"1px solid var(--rule)" }}>Cancel</button>
          <button onClick={save} className="px-4 py-2 rounded-lg text-sm font-semibold" style={{ background:"var(--ink)", color:"var(--paper)" }}>Save</button>
        </div>
      </div>
    </Modal>
  );
}

function BankReviewModal({ bank, setState, onClose, push }){
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");            // all | issues | keydiff
  const [editingQ, setEditingQ] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const rows = bank.questions.map((q, i) => ({ q, number: q.number || i + 1, issues: bankIssues(q), keyDiffers: !!q.aiAnswer && q.aiAnswer !== q.correctOption }));
  const issueCount = rows.filter(r => r.issues.length > 0).length;
  const flagged = rows.filter(r => (r.q.check || []).length > 0).length;
  const diffCount = rows.filter(r => r.keyDiffers).length;
  const needle = query.trim().toLowerCase();
  const shown = rows.filter(r =>
    (filter === "all" || (filter === "issues" && r.issues.length > 0) || (filter === "keydiff" && r.keyDiffers)) &&
    (!needle || `${r.q.questionText} ${r.q.subject} ${r.q.year}`.toLowerCase().includes(needle))
  );
  const clearAll = () => {
    setState(s => {
      if(!s.bank) return s;
      const questions = s.bank.questions.map(q => (q.check && q.check.length) ? { ...q, check: [] } : q);
      const nb = { ...s.bank, questions };
      const savedBanks = (s.savedBanks || []).map(e => (nb.savedId && e.id === nb.savedId) ? { ...e, bank: { ...nb } } : e);
      return { ...s, bank: nb, savedBanks };
    });
    setConfirmClear(false);
    push("Flags cleared", { tone:"save" });
  };
  const chip = (id, label) => (
    <button key={id} onClick={()=>setFilter(id)} className="text-xs font-medium px-3 py-2 rounded-lg"
      style={ filter === id ? { background:"var(--flag-soft)", color:"var(--flag)", border:"1px solid var(--flag)" } : { border:"1px solid var(--rule)" } }>{label}</button>
  );
  return (
    <Modal onClose={onClose} wide>
      <div className="p-6">
        <div className="flex items-center justify-between mb-1">
          <h3 className="serif text-lg font-semibold">Review questions</h3>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center hover:opacity-70" style={{ border:"1px solid var(--rule)" }}><Icon name="x" size={14} /></button>
        </div>
        <p className="text-xs mb-3" style={{ color:"var(--ink-soft)" }}>The AI can misread a question. Anything it wasn't sure how to read is listed here with the reason — fixes are saved with the paper.</p>
        {bank.missing && bank.missing.length > 0 && (
          <div className="rounded-xl px-3.5 py-2.5 mb-3 text-[12.5px] leading-snug" style={{ background:"var(--flag-soft)", color:"var(--flag)" }}>
            <strong>Couldn't read {bank.missing.length} question{bank.missing.length === 1 ? "" : "s"}:</strong> Q{bank.missing.join(", Q")}. They're in the PDF but the AI couldn't make them out — re-upload the PDF to try again.
          </div>
        )}
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search questions" aria-label="Search questions" className="flex-1 min-w-[160px] rounded-lg px-3 py-2 text-sm" style={inputStyle} />
        </div>
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          {chip("all", `All (${rows.length})`)}
          {chip("issues", `Needs a look (${issueCount})`)}
          {diffCount > 0 && chip("keydiff", `Key ≠ AI (${diffCount})`)}
          {flagged > 0 && (confirmClear ? (
            <span className="flex items-center gap-1.5 ml-auto text-xs">
              <span>Clear all {flagged} flags?</span>
              <button onClick={clearAll} className="font-semibold px-2.5 py-1.5 rounded-lg" style={{ background:"var(--ink)", color:"var(--paper)" }}>Yes</button>
              <button onClick={()=>setConfirmClear(false)} className="px-2.5 py-1.5 rounded-lg" style={{ border:"1px solid var(--rule)" }}>No</button>
            </span>
          ) : (
            <button onClick={()=>setConfirmClear(true)} className="ml-auto text-xs underline" style={{ color:"var(--ink-soft)" }}>Clear all flags</button>
          ))}
        </div>
        {filter === "keydiff" && <p className="text-[11.5px] mb-2" style={{ color:"var(--ink-soft)" }}>The AI's own working reached a different answer from the PDF's key. The key is used (it's the document's own answer) — these are only worth a glance if you suspect the key is wrong.</p>}
        <div className="space-y-2 max-h-[52vh] overflow-y-auto scrollthin pr-1">
          {shown.length === 0 && <div className="text-sm text-center py-8" style={{ color:"var(--ink-soft)" }}>Nothing matches.</div>}
          {shown.map(({ q, number, issues, keyDiffers })=>(
            <div key={q.id} className="rounded-xl p-3" style={{ border:"1px solid var(--rule)" }}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px] flex-wrap mb-1" style={{ color:"var(--ink-soft)" }}>
                    <span className="font-semibold" style={{ color:"var(--ink)" }}>Q{number}</span>
                    <span>· {q.subject}</span>
                    <span>· Answer: <strong style={{ color:"var(--correct)" }}>{q.correctOption || "?"}</strong>{q.answerSource === "key" ? " (key)" : ""}</span>
                    {keyDiffers && <span className="px-2 py-0.5 rounded-full" style={{ background:"var(--paper)", border:"1px solid var(--rule)" }}>AI got {q.aiAnswer}</span>}
                  </div>
                  <div className="text-[13px] leading-snug line-clamp-2"><MathText text={String(q.questionText || "")} /></div>
                </div>
                <button onClick={()=>setEditingQ(q)} className="text-xs font-semibold px-3 py-1.5 rounded-lg shrink-0 flex items-center gap-1.5" style={{ border:"1px solid var(--rule)" }}><Icon name="pencil" size={12} /> Edit</button>
              </div>
              {issues.length > 0 && (
                <div className="mt-2 flex items-start gap-2">
                  <div className="flex flex-wrap gap-1.5 flex-1">
                    {issues.map((t, i)=><span key={i} className="text-[11px] px-2 py-0.5 rounded-full" style={{ background:"var(--flag-soft)", color:"var(--flag)" }}>{t}</span>)}
                  </div>
                  {(q.check || []).length > 0 && (
                    <button onClick={()=>applyQuestionEdit(setState, { ...q, check: [] })} className="text-[11px] font-semibold px-2.5 py-1 rounded-lg shrink-0" style={{ border:"1px solid var(--rule)" }}>Looks fine</button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      {editingQ && (
        <QuestionEditor question={editingQ}
          onClose={()=>setEditingQ(null)}
          onSave={(u)=>{ applyQuestionEdit(setState, u); setEditingQ(null); push("Question updated", { tone:"save" }); }}
          onDelete={(id)=>{ applyQuestionDelete(setState, id); setEditingQ(null); push("Question deleted", { tone:"save" }); }} />
      )}
    </Modal>
  );
}

/* ============================== RESUME BANNER ============================== */

function ResumeModal({ onResume, onDiscard, activeTest }){
  const remaining = activeTest?.mode === "exam" ? fmtTime(activeTest.remainingSeconds) : fmtTime(activeTest.elapsedSeconds || 0);
  return (
    <Modal>
      <div className="p-7 text-center">
        <div className="w-12 h-12 rounded-full mx-auto flex items-center justify-center mb-4" style={{ background:"var(--flag-soft)", color:"var(--flag)" }}>
          <Icon name="history" size={22} />
        </div>
        <h2 className="serif text-xl font-semibold mb-1.5">Unfinished test found</h2>
        <p className="text-sm mb-5" style={{ color:"var(--ink-soft)" }}>
          You have a {activeTest.mode === "exam" ? "timed exam" : "study session"} in progress —
          question {activeTest.currentIndex + 1} of {activeTest.questions.length}, {activeTest.mode==="exam"?"time left":"time elapsed"} {remaining}.
        </p>
        <div className="flex flex-col gap-2">
          <button onClick={onResume} className="py-2.5 rounded-lg text-sm font-semibold" style={{ background:"var(--ink)", color:"var(--paper)" }}>
            Resume test
          </button>
          <button onClick={onDiscard} className="py-2.5 rounded-lg text-sm font-medium" style={{ border:"1px solid var(--rule)", color:"var(--wrong)" }}>
            Discard & start new
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* Which question numbers does the PDF itself contain? Read from the page
   text (lines that begin "54." / "54)"), so the app can notice when the AI
   hands back fewer questions than the paper really has. */
function detectQuestionNumbers(pages, skipPages){
  const found = new Map();
  pages.forEach(p => {
    if(skipPages && skipPages.has(p.pageNumber)) return;
    String(p.text || "").split("\n").forEach(line => {
      const m = line.match(/^\s*(\d{1,3})\s*(?:[.)]\s+(?=\S)|[.)](?=[A-Za-z(]))/);
      if(m){
        const n = parseInt(m[1], 10);
        if(n >= 1 && n <= 400 && !found.has(n)) found.set(n, p.pageNumber);
      }
    });
  });
  // Only trust it when it looks like real numbering (1, 2, 3 …) — not a few stray list items.
  const nums = [...found.keys()].sort((a, b) => a - b);
  if(nums.length < 5) return new Map();
  const maxN = nums[nums.length - 1];
  if(nums.length < maxN * 0.5) return new Map();
  return found;
}

/* ============================== READING A WHOLE PDF ============================== */

function chunkArray(arr, n){
  const out = [];
  for(let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

/* After the first read, compare the question numbers the PDF contains with
   the ones that actually came back. Anything missing — or read without its
   options because a page break cut it off — is read again, one page at a
   time, with the AI told exactly which question numbers to look for. */
async function recoverQuestions({ pages, results, call, concurrency, update, checkCancel, slow, skipPages }){
  const detected = detectQuestionNumbers(pages, skipPages);
  if(detected.size === 0) return { missing: [], recovered: 0 };

  const complete = (q) => (q.options || []).length >= 2;
  const have = new Set();
  results.forEach(r => r.questions.forEach(q => { const n = parseQNumber(q.number); if(n && complete(q)) have.add(n); }));
  // an incomplete copy would only get in the way of the re-read
  results.forEach(r => { r.questions = r.questions.filter(q => { const n = parseQNumber(q.number); return !(n && detected.has(n) && !complete(q)); }); });

  let targets = [...detected.keys()].filter(n => !have.has(n)).sort((a, b) => a - b).slice(0, 300);   // generous, but never unbounded
  const startCount = targets.length;
  for(let round = 0; round < 2 && targets.length > 0; round++){
    checkCancel();
    const byPage = new Map();
    targets.forEach(n => { const p = detected.get(n); if(!byPage.has(p)) byPage.set(p, []); byPage.get(p).push(n); });
    const jobs = [...byPage.entries()].flatMap(([page, nums]) => chunkArray(nums, 12).map(c => ({ page, nums: c })));
    update({ stage: `Re-reading ${targets.length} question${targets.length === 1 ? "" : "s"} that were missed…` });
    const settled = await runPool(jobs, concurrency, async (job) => {
      checkCancel();
      // the following page too, in case the question carries over onto it
      const group = pages.filter(p => (p.pageNumber === job.page || p.pageNumber === job.page + 1) && !(skipPages && skipPages.has(p.pageNumber)));
      return withRetry(async () => {
        checkCancel();
        const raw = await call(group, job.nums);
        const parsed = parseExtractedJSON(raw.text, { truncated: raw.truncated });
        const sourcePages = group.map(p => p.pageNumber);
        parsed.questions = parsed.questions.filter(q => job.nums.includes(parseQNumber(q.number))).map(q => ({ ...q, sourcePages }));
        return parsed;
      }, { retries: 2, baseDelayMs: slow ? 3000 : 1500 });
    });
    settled.forEach(s => { if(s.ok && s.value.questions.length) results.push(s.value); });
    results.forEach(r => r.questions.forEach(q => { const n = parseQNumber(q.number); if(n && complete(q)) have.add(n); }));
    targets = targets.filter(n => !have.has(n));
  }
  return { missing: targets, recovered: startCount - targets.length };
}

/* One whole PDF → one question bank. Runs independently of whatever screen is
   showing (see the job banner), reports progress through ctx.update, and stops
   early and clearly if the API key / model can't work at all. */
async function runExtraction(file, ctx){
  const { settings, update, isCancelled } = ctx;
  const provider = settings.provider, apiKey = settings.apiKey, model = settings.model;
  const slow = !!settings.slowMode;
  const checkCancel = () => { if(isCancelled()){ const e = new Error("Cancelled"); e.cancelled = true; throw e; } };

  // 1. Is the key / model usable at all? Find out in seconds, not at the end.
  update({ stage: "Checking your API key and model…", done: 0, total: 0 });
  await checkApiAccess({ provider, apiKey, model, vision: false });
  checkCancel();

  // 2. Read the pages. "auto" also sends a picture of any page with maths.
  const readMode = settings.readMode || (settings.sendPageImages ? "images" : "auto");
  let imageMode = readMode === "images" ? "all" : readMode === "text" ? "none" : "auto";
  update({ stage: "Reading PDF pages…" });
  let loaded = await loadPdfPagesText(file, (i, total) => update({ stage: `Reading page ${i} of ${total}…` }), 200, imageMode);
  // A scanned PDF has no text layer, so extraction comes back (nearly) empty:
  // fall back to page pictures — all three providers can read images.
  const totalChars = loaded.pages.reduce((n, p) => n + (p.text || "").replace(/\s/g, "").length, 0);
  if(imageMode !== "all" && totalChars < loaded.pages.length * 40){
    imageMode = "all";
    update({ stage: "Looks like a scanned PDF — reading the page images instead…" });
    loaded = await loadPdfPagesText(file, (i, total) => update({ stage: `Scanning page ${i} of ${total}…` }), 200, "all");
  }
  const { pdf, pages } = loaded;
  checkCancel();
  const picturePages = pages.filter(p => p.image).length;
  const sendImages = picturePages > 0;
  if(sendImages){
    update({ stage: "Checking the model can read page images…" });
    await checkApiAccess({ provider, apiKey, model, vision: true });
    checkCancel();
    if(imageMode === "auto") update({ stage: `${picturePages} page${picturePages > 1 ? "s" : ""} with maths found — reading ${picturePages > 1 ? "them" : "it"} as pictures too…` });
  }

  // 3. The answer key (if there is one) is read straight from the text — exact —
  //    so that page doesn't need to be sent to the AI at all.
  const keyFromText = collectAnswerKey(pages, []);
  const keyPageNums = new Set(pages.filter(p => looksLikeExplicitKeyPage(p.text) && isMostlyKey(p.text)).map(p => p.pageNumber));
  const skipPages = Object.keys(keyFromText).length >= 3 ? keyPageNums : new Set();
  const questionPages = pages.filter(p => !skipPages.has(p.pageNumber));
  if(questionPages.length === 0) throw new Error("This PDF looks like only an answer key — there are no questions to read.");

  // One page per request when pictures are involved: shorter replies that are
  // far less likely to be cut off. (Questions that straddle a page break are
  // caught by the re-read pass below.)
  const wantedGroup = Math.max(1, Number(settings.pagesPerRequest) || 2);
  const groupSize = sendImages ? 1 : wantedGroup;
  const groups = smartChunk(questionPages, groupSize);
  const call = (group, focus) => callProvider(provider, { apiKey, model, pages: group, focus });

  // 4. Read every group of pages. A definite "no" from the provider (bad key,
  //    no quota…) stops everything straight away instead of failing page by page.
  let fatal = null;
  const skipped = [];
  const settled = await runPool(groups, slow ? 1 : 3, async (group) => {
    checkCancel();
    if(fatal) throw fatal;
    try{
      return await withRetry(async () => {
        checkCancel();
        const raw = await call(group);
        const parsed = parseExtractedJSON(raw.text, { truncated: raw.truncated });
        const sourcePages = group.map(p => p.pageNumber);
        parsed.questions = parsed.questions.map(q => ({ ...q, sourcePages }));
        parsed.hasKeyPage = group.some(p => looksLikeExplicitKeyPage(p.text) && isMostlyKey(p.text));
        return parsed;
      }, { retries: 3, baseDelayMs: slow ? 3000 : 1500 });
    }catch(e){ if(e.fatal && !fatal) fatal = e; throw e; }
  }, (done, total) => update({ stage: total > 1 ? `Reading questions (${done} of ${total} parts done)…` : "Reading questions…", done, total }));
  if(fatal) throw new Error(fatal.friendly || fatal.message);
  checkCancel();

  const results = [];
  settled.forEach((s, g) => {
    if(s.ok){ results.push(s.value); }
    else{
      console.error(`Pages ${groups[g][0].pageNumber}-${groups[g][groups[g].length - 1].pageNumber} failed:`, s.error);
      const range = groups[g].length > 1 ? `pages ${groups[g][0].pageNumber}–${groups[g][groups[g].length - 1].pageNumber}` : `page ${groups[g][0].pageNumber}`;
      skipped.push({ range, message: (s.error && (s.error.friendly || s.error.message)) || "unknown problem" });
    }
  });
  if(results.length === 0) throw new Error(`Couldn't read any pages successfully. First problem: ${(skipped[0] && skipped[0].message) || "unknown"}`);

  // 5. Did everything come back? Re-read anything missed or cut short.
  update({ stage: "Checking nothing was missed…", done: 0, total: 0 });
  let rec = { missing: [], recovered: 0 };
  try{
    rec = await recoverQuestions({ pages, results, call, concurrency: slow ? 1 : 3, update, checkCancel, slow, skipPages });
  }catch(e){
    if(e.cancelled) throw e;
    console.error("Re-read pass failed", e);
    rec.error = e.friendly || e.message;
  }
  checkCancel();

  update({ stage: "Sorting questions by subject and year…" });
  const bank = mergeBanks(results);

  // The PDF's own answer key is the best source for the right answer.
  update({ stage: "Checking answers against the answer key…" });
  const keyResult = applyAnswerKey(bank.questions, collectAnswerKey(pages, results));
  bank.questions = keyResult.questions;

  // Diagram pages, plus a readable copy of every page that was sent as a
  // picture, so a student can compare any question with the original.
  const MAX_DIAGRAM_PAGES = 20;
  const diagramPages = new Set();
  for(const q of bank.questions){
    if(diagramPages.size >= MAX_DIAGRAM_PAGES) break;
    if(q.hasDiagram && q.sourcePages){
      for(const pn of q.sourcePages){
        if(diagramPages.size >= MAX_DIAGRAM_PAGES) break;
        const pageInfo = pages.find(p => p.pageNumber === pn);
        if(pageInfo && !looksLikeAnswerKeyPage(pageInfo.text)) diagramPages.add(pn);
      }
    }
  }
  const pageThumbs = {};
  for(const p of pages.filter(pg => pg.image).slice(0, 60)){
    pageThumbs[p.pageNumber] = await shrinkImage(p.image, 1000, 0.7);
    p.image = null;
  }
  if(diagramPages.size > 0){
    update({ stage: `Capturing ${diagramPages.size} diagram${diagramPages.size > 1 ? "s" : ""}…` });
    const pageList = [...diagramPages].filter(pn => !pageThumbs[pn]);
    await runPool(pageList, 3, async (pn) => {
      try{ pageThumbs[pn] = await renderPageThumb(pdf, pn); }catch(e){ console.error(`Couldn't render page ${pn}`, e); }
    });
  }
  bank.pageThumbs = pageThumbs;
  bank.missing = rec.missing || [];
  bank.savedId = uid();

  return {
    bank,
    summary: {
      count: bank.questions.length,
      flagged: bank.questions.filter(q => (q.check || []).length).length,
      keyEntries: keyResult.entries, keyMatched: keyResult.matched, keyDiffers: keyResult.differs, keySkipped: keyResult.skipped,
      skipped, groups: groups.length, missing: rec.missing || [], recovered: rec.recovered || 0, recoveryError: rec.error || ""
    }
  };
}

/* What to tell the user when a job finishes — shown in the banner. */
function summaryLines(s){
  const lines = [];
  lines.push(`${s.count} question${s.count === 1 ? "" : "s"} read${s.recovered ? ` (${s.recovered} recovered on a second look)` : ""}.`);
  if(s.keyEntries) lines.push(s.keySkipped ? `Answer key not applied: ${s.keySkipped}.` : `Answers taken from the PDF's own key for ${s.keyMatched}.`);
  if(s.missing && s.missing.length) lines.push(`Couldn't read: Q${s.missing.slice(0, 12).join(", Q")}${s.missing.length > 12 ? " …" : ""}. Add them under Review & fix, or re-upload.`);
  if(s.skipped && s.skipped.length) lines.push(`${s.skipped.length} of ${s.groups} part${s.groups === 1 ? "" : "s"} failed: ${s.skipped[0].message}`);
  if(s.recoveryError) lines.push(`The second look couldn't finish: ${s.recoveryError}`);
  if(s.flagged) lines.push(`${s.flagged} question${s.flagged === 1 ? "" : "s"} may have been misread — see Review & fix.`);
  return lines;
}

/* Keeps the screen awake while a PDF is being read (phones lock quickly, which
   pauses the tab and breaks the connection to the AI). Best-effort. */
async function requestWakeLock(){
  try{ if("wakeLock" in navigator) return await navigator.wakeLock.request("screen"); }catch(e){ /* not available */ }
  return null;
}

function JobBanner({ job, onCancel, onOpen, onDismiss }){
  const running = job.status === "running";
  const done = job.status === "done";
  const tone = done ? { bg:"var(--correct-soft)", fg:"var(--correct)" } : running ? { bg:"var(--gold-soft)", fg:"var(--ink)" } : { bg:"var(--wrong-soft)", fg:"var(--wrong)" };
  const pct = job.total > 0 ? Math.min(100, Math.round(job.done / job.total * 100)) : null;
  return (
    <div className="max-w-3xl mx-auto px-5 pt-4" role="status" aria-live="polite">
      <div className="rounded-2xl px-4 py-3.5 text-sm" style={{ background: tone.bg, border:`1px solid ${tone.fg}` }}>
        <div className="flex items-start gap-3">
          {running ? (
            <span className="mt-0.5 w-4 h-4 rounded-full animate-spin shrink-0" style={{ border:"2.5px solid var(--rule)", borderTopColor:"var(--gold)" }} />
          ) : (
            <Icon name={done ? "check-circle-2" : "alert-triangle"} size={16} className="mt-0.5 shrink-0" style={{ color: tone.fg }} />
          )}
          <div className="min-w-0 flex-1">
            {running && <>
              <div className="font-semibold truncate">Reading “{job.fileName}”</div>
              <div className="text-xs mt-0.5" style={{ color:"var(--ink-soft)" }}>{job.stage || "Working…"} You can keep using the app.</div>
              {pct !== null && <div className="h-1.5 rounded-full mt-2 overflow-hidden" style={{ background:"var(--paper)" }}><div className="h-full rounded-full" style={{ width:`${pct}%`, background:"var(--gold)" }} /></div>}
            </>}
            {done && <>
              <div className="font-semibold">“{job.title}” is ready</div>
              <ul className="text-xs mt-1 space-y-0.5" style={{ color:"var(--ink)" }}>{summaryLines(job.summary).map((l, i) => <li key={i}>{l}</li>)}</ul>
            </>}
            {job.status === "error" && <>
              <div className="font-semibold">Couldn't read “{job.fileName}”</div>
              <div className="text-xs mt-1 whitespace-pre-wrap">{job.message}</div>
            </>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {running && <button onClick={onCancel} className="text-xs font-semibold px-3 py-1.5 rounded-lg" style={{ border:"1px solid var(--rule)", background:"var(--paper-raised)" }}>Cancel</button>}
            {done && !job.openedAlready && <button onClick={onOpen} className="text-xs font-semibold px-3 py-1.5 rounded-lg" style={{ background:"var(--ink)", color:"var(--paper)" }}>Open</button>}
            {!running && <button onClick={onDismiss} aria-label="Dismiss" className="w-7 h-7 rounded-full flex items-center justify-center hover:opacity-70" style={{ border:"1px solid var(--rule)" }}><Icon name="x" size={13} /></button>}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================== INSTALL TIP ============================== */
/* iPhones can't show an "install" prompt like Android does, so say where the
   option is. Only shown on iOS, only in the browser (not once installed),
   and it stays dismissed after you close it. */
function InstallTip(){
  const KEY = "omnicbt_install_tip_dismissed";
  const [hidden, setHidden] = useState(()=>{ try{ return localStorage.getItem(KEY) === "1"; }catch(e){ return false; } });
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = window.navigator.standalone === true || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  if(!isIOS || installed || hidden) return null;
  const dismiss = () => { try{ localStorage.setItem(KEY, "1"); }catch(e){} setHidden(true); };
  return (
    <div className="mb-5 px-4 py-3 rounded-xl flex items-start gap-3 text-[13px] leading-snug" style={{ background:"var(--gold-soft)", color:"var(--ink)" }}>
      <Icon name="share" size={16} className="mt-0.5 shrink-0" style={{ color:"var(--gold)" }} />
      <span className="flex-1">Add OmniCBT to your Home Screen: tap the <strong>Share</strong> button in Safari, then <strong>Add to Home Screen</strong>.</span>
      <button onClick={dismiss} aria-label="Dismiss tip" className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center hover:opacity-70"><Icon name="x" size={13} /></button>
    </div>
  );
}

/* ============================== SCREEN 2: UPLOAD ============================== */

function UploadScreen({ state, setState, push, job, onStartJob, onCancelJob }){
  const [dragOver, setDragOver] = useState(false);
  // The reading itself runs in the app (see "job"), not in this screen, so it
  // carries on when you switch to the Library or Progress.
  const processing = !!job && job.status === "running";
  const stage = job ? job.stage : "";
  const [error, setError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const inputRef = useRef(null);

  const onFile = (file) => {
    if(!file) return;
    if(file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")){
      setError("Please upload a .pdf file."); return;
    }
    if(!state.apiKey){ setError("Add your API key first (top right) — it's needed to read the PDF."); return; }
    setError("");
    onStartJob(file);
  };

  const useSample = () => {
    setState(s=>({ ...s, bank: SAMPLE_BANK }));
    push("Loaded sample question bank", { tone:"save" });
  };

  const useSavedBank = (entry) => {
    setState(s=>({ ...s, bank: { ...entry.bank, savedId: entry.id } }));
    push(`Loaded "${entry.bank.title}"`, { tone:"save" });
  };
  const importInputRef = useRef(null);
  const importBank = async (file) => {
    if(!file) return;
    setError("");
    try{
      const parsed = JSON.parse(await file.text());
      const data = parsed && parsed.bank ? parsed.bank : parsed;
      if(!data || !Array.isArray(data.questions) || data.questions.length === 0) throw new Error("That file doesn't look like an OmniCBT question bank.");
      const questions = data.questions.map((q, i) => ({ ...q, id: q.id || `q${i+1}`, options: q.options || [], subject: q.subject || "General", year: String(q.year || "Unknown") }));
      const savedId = uid();
      const bank = { ...refreshBankMeta({ ...data, questions }), savedId, title: data.title || file.name.replace(/\.json$/i, "") };
      setState(s=>({ ...s, bank, savedBanks: saveBankToHistory(s.savedBanks, bank, file.name, savedId) }));
      push(`Imported ${questions.length} questions`, { tone:"save" });
    }catch(e){
      setError(e instanceof SyntaxError ? "That file isn't valid JSON." : (e.message || "Couldn't import that file."));
    }
  };
  const deleteSavedBank = (id) => {
    deletePaper(setState, id);
    setConfirmDeleteId(null);
  };

  return (
    <div className="max-w-xl mx-auto px-5 py-12 fade-up">
      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide px-3 py-1.5 rounded-full mb-5"
        style={{ background:"var(--gold-soft)", color:"var(--gold)" }}>
        <Icon name="file-text" size={12} /> PDF in · Exam out
      </div>

      <h1 className="serif text-[36px] sm:text-[42px] leading-[1.08] font-bold tracking-tight mb-4">
        Your past-question PDFs,<br/>rebuilt as a real CBT.
      </h1>
      <p className="text-[15px] leading-relaxed mb-8" style={{ color:"var(--ink-soft)" }}>
        Drop in a past paper and {APP_NAME} lifts out every question, option, answer key and worked explanation — then hands you a timed exam hall with a navigation palette, review flags and a marked script at the end. Everything is written to this browser as you go, so a refresh never costs you a session.
      </p>

      {!processing ? (
        <>
          <div
            onDragOver={e=>{ e.preventDefault(); setDragOver(true); }}
            onDragLeave={()=>setDragOver(false)}
            onDrop={e=>{ e.preventDefault(); setDragOver(false); onFile(e.dataTransfer.files?.[0]); }}
            onClick={()=>inputRef.current?.click()}
            className="rounded-2xl p-12 text-center cursor-pointer transition"
            style={{ border: `2px dashed ${dragOver ? "var(--gold)" : "var(--rule)"}`, background: dragOver ? "var(--gold-soft)" : "var(--paper-raised)" }}>
            <input ref={inputRef} type="file" accept="application/pdf" className="hidden" onChange={e=>onFile(e.target.files?.[0])} />
            <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center mb-4" style={{ background:"var(--gold-soft)", color:"var(--gold)" }}>
              <Icon name="upload" size={24} />
            </div>
            <div className="serif font-bold text-[17px]">Drop a past-question PDF here</div>
            <div className="text-[13px] mt-1.5" style={{ color:"var(--ink-soft)" }}>or click to browse · .pdf only · stays on your device until it's sent off to be read</div>
          </div>

          {error && (
            <div className="mt-4 px-4 py-3 rounded-lg text-sm flex items-start gap-2" style={{ background:"var(--wrong-soft)", color:"var(--wrong)" }}>
              <Icon name="alert-triangle" size={15} className="mt-0.5 shrink-0" /> <span className="whitespace-pre-wrap">{error}</span>
            </div>
          )}

          <button onClick={useSample} className="mt-5 px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition hover:opacity-85" style={{ border:"1px solid var(--rule)", background:"var(--paper-raised)" }}>
            <Icon name="flask-conical" size={15} /> Try with sample data
          </button>

          <input ref={importInputRef} type="file" accept=".json,application/json" className="hidden" onChange={e=>{ importBank(e.target.files?.[0]); e.target.value = ""; }} />
          <button onClick={()=>importInputRef.current?.click()} className="mt-5 ml-2 px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition hover:opacity-85" style={{ border:"1px solid var(--rule)", background:"var(--paper-raised)" }}>
            <Icon name="folder-input" size={15} /> Import question bank
          </button>

          {state.savedBanks && state.savedBanks.length > 0 && (
            <div className="mt-8">
              <div className="text-xs font-semibold uppercase tracking-wide mb-3 flex items-center gap-1.5" style={{ color:"var(--ink-soft)" }}>
                <Icon name="history" size={12} /> Papers you've already read — no need to upload again
              </div>
              <div className="space-y-2">
                {state.savedBanks.map(entry=>(
                  <div key={entry.id} className="card rounded-xl p-3.5 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background:"var(--gold-soft)", color:"var(--gold)" }}>
                      <Icon name="file-check-2" size={15} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-[13.5px] truncate">{entry.bank.title || entry.sourceName}</div>
                      <div className="text-[11.5px] mt-0.5" style={{ color:"var(--ink-soft)" }}>
                        {entry.bank.questions.length} questions · {entry.bank.availableSubjects.length} subjects · {timeAgo(entry.savedAt)}
                      </div>
                    </div>
                    {confirmDeleteId === entry.id ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button onClick={()=>deleteSavedBank(entry.id)} className="text-xs font-semibold px-2.5 py-1.5 rounded-lg" style={{ background:"var(--wrong)", color:"#fff" }}>Delete</button>
                        <button onClick={()=>setConfirmDeleteId(null)} className="text-xs px-2.5 py-1.5 rounded-lg" style={{ border:"1px solid var(--rule)" }}>Cancel</button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button onClick={()=>exportBank(entry.bank, entry.sourceName)} aria-label="Export as file" title="Export as file" className="w-7 h-7 rounded-lg flex items-center justify-center hover:opacity-70" style={{ color:"var(--ink-soft)" }}>
                          <Icon name="download" size={14} />
                        </button>
                        <button onClick={()=>useSavedBank(entry)} className="text-xs font-semibold px-3 py-1.5 rounded-lg" style={{ background:"var(--ink)", color:"var(--paper)" }}>Use</button>
                        <button onClick={()=>setConfirmDeleteId(entry.id)} aria-label="Delete" className="w-7 h-7 rounded-lg flex items-center justify-center hover:opacity-70" style={{ color:"var(--ink-soft)" }}>
                          <Icon name="trash-2" size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl p-14 text-center card">
          <div className="mx-auto w-14 h-14 relative mb-5">
            <div className="absolute inset-0 rounded-full animate-spin" style={{ border:"3px solid var(--rule)", borderTopColor:"var(--gold)" }}></div>
            <Icon name="file-scan" size={22} className="absolute inset-0 m-auto" />
          </div>
          <div className="font-semibold text-[15px]">{stage || "Working…"}</div>
          {job && job.total > 0 && (
            <div className="h-1.5 rounded-full mt-4 mx-auto max-w-xs overflow-hidden" style={{ background:"var(--paper)" }}>
              <div className="h-full rounded-full" style={{ width:`${Math.min(100, Math.round(job.done / job.total * 100))}%`, background:"var(--gold)" }} />
            </div>
          )}
          <div className="text-xs mt-3" style={{ color:"var(--ink-soft)" }}>This can take a minute for longer documents. You can switch to the Library or Progress — it keeps going.</div>
          <button onClick={onCancelJob} className="mt-5 text-xs font-semibold px-4 py-2 rounded-lg" style={{ border:"1px solid var(--rule)" }}>Cancel</button>
        </div>
      )}

      <div className="card rounded-2xl p-6 mt-9">
        <div className="serif font-bold text-[16px] mb-4">What comes out the other side</div>
        <div className="space-y-4">
          {[
            { icon:"timer", title:"Exam Mode", desc:"Countdown clock, palette navigation, answers sealed until you submit, full marked report after." },
            { icon:"book-open-check", title:"Study Mode", desc:"Count-up timer, instant right/wrong, and the worked explanation one tap below each option list." },
            { icon:"layers", title:"Filtered papers", desc:"Pick subjects, pick years, pick how many questions — the engine builds that paper on demand." }
          ].map(f=>(
            <div key={f.title} className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background:"var(--gold-soft)", color:"var(--gold)" }}>
                <Icon name={f.icon} size={16} />
              </div>
              <div>
                <div className="font-semibold text-[14px]">{f.title}</div>
                <div className="text-[13px] mt-0.5 leading-snug" style={{ color:"var(--ink-soft)" }}>{f.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl p-5 mt-5" style={{ border:"1px dashed var(--rule)" }}>
        <div className="flex items-center gap-2 font-semibold text-[13.5px] mb-1.5" style={{ color:"var(--ink-soft)" }}>
          <Icon name="arrow-right" size={13} /> A note on accuracy
        </div>
        <p className="text-[13px] leading-relaxed" style={{ color:"var(--ink-soft)" }}>
          When a paper carries no answer key, the model solves the questions itself. Treat those explanations as a strong first draft, not a marking scheme — Study Mode is the place to sanity-check them.
        </p>
      </div>
    </div>
  );
}

/* ============================== SCREEN 3: CONFIGURATOR ============================== */

function ChipMultiSelect({ options, selected, onChange, icon }){
  const toggle = (opt) => {
    if(opt === "All"){ onChange(["All"]); return; }
    let next = selected.includes("All") ? [] : [...selected];
    if(next.includes(opt)) next = next.filter(x=>x!==opt); else next = [...next, opt];
    if(next.length === 0) next = ["All"];
    onChange(next);
  };
  return (
    <div className="flex flex-wrap gap-1.5">
      {["All", ...options].map(opt=>{
        const active = selected.includes(opt);
        return (
          <button key={opt} onClick={()=>toggle(opt)}
            className="px-3 py-1.5 rounded-full text-[12.5px] font-medium transition flex items-center gap-1.5"
            style={ active ? { background:"var(--ink)", color:"var(--paper)" } : { border:"1px solid var(--rule)", color:"var(--ink-soft)" } }>
            {icon && <Icon name={icon} size={11} />}
            {opt}
          </button>
        );
      })}
    </div>
  );
}

function Collapsible({ title, summary, open, onToggle, children }){
  return (
    <div className="rounded-xl" style={{ border:"1px solid var(--rule)" }}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left">
        <span className="min-w-0">
          <span className="block text-xs font-semibold uppercase tracking-wide" style={{ color:"var(--ink-soft)" }}>{title}</span>
          {!open && <span className="block text-sm mt-0.5 truncate">{summary}</span>}
        </span>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={16} />
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

function Toggle({ checked, onChange, label, desc }){
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={()=>onChange(!checked)}
      className="w-full flex items-start gap-3 text-left rounded-xl p-3.5 transition" style={{ border:"1px solid var(--rule)" }}>
      <span className="mt-0.5 w-9 h-5 rounded-full relative shrink-0 transition" style={{ background: checked ? "var(--gold)" : "var(--rule)" }}>
        <span className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style={{ left: checked ? 18 : 2 }} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block text-xs mt-0.5" style={{ color:"var(--ink-soft)" }}>{desc}</span>
      </span>
    </button>
  );
}

function RenameModal({ title, onSave, onClose }){
  const [value, setValue] = useState(title || "");
  const submit = () => { if(value.trim()) onSave(value.trim()); };
  return (
    <Modal onClose={onClose}>
      <div className="p-6">
        <h3 className="serif text-lg font-semibold mb-3">Rename paper</h3>
        <input autoFocus value={value} onChange={e=>setValue(e.target.value)} onKeyDown={e=>{ if(e.key === "Enter") submit(); }}
          aria-label="Paper name" maxLength={120} className="w-full rounded-lg px-3 py-2.5 text-sm" style={inputStyle} />
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ border:"1px solid var(--rule)" }}>Cancel</button>
          <button onClick={submit} disabled={!value.trim()} className="px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-40" style={{ background:"var(--ink)", color:"var(--paper)" }}>Save</button>
        </div>
      </div>
    </Modal>
  );
}

function ConfiguratorScreen({ state, setState, push, preset }){
  const bank = state.bank;
  const qstats = state.qstats || {};
  const pk = paperKeyOf(bank);
  const progress = useMemo(()=> paperProgress(bank, qstats), [bank, qstats]);
  const initialPool = (preset && preset.pool) || (progress.studied > 0 && progress.fresh > 0 ? "new" : "all");

  const [subjects, setSubjects] = useState(preset && preset.subjects ? preset.subjects : ["All"]);
  const [years, setYears] = useState(["All"]);
  const [mode, setMode] = useState("exam");
  const [pool, setPool] = useState(initialPool);
  const [ordered, setOrdered] = useState(preset && preset.ordered !== undefined ? preset.ordered : (initialPool === "new" && progress.studied > 0));
  const [count, setCount] = useState(10);
  const [timerMins, setTimerMins] = useState(10);
  const [showReview, setShowReview] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [openPool, setOpenPool] = useState(false);
  const [openOrder, setOpenOrder] = useState(false);

  const statOf = (q) => qstats[`${pk}:${q.id}`];
  const now = Date.now();
  const inPool = (q, p) => {
    const st = statOf(q);
    if(p === "new") return !st || !st.seen;
    if(p === "due") return !!st && st.seen > 0 && st.due <= now;
    if(p === "wrong") return !!st && st.seen > 0 && st.lastCorrect === false;
    return true;
  };
  const base = useMemo(()=> filterQuestions(bank, subjects, years), [bank, subjects, years]);
  const counts = {
    all: base.length,
    new: base.filter(q => inPool(q, "new")).length,
    due: base.filter(q => inPool(q, "due")).length,
    wrong: base.filter(q => inPool(q, "wrong")).length
  };
  const matched = useMemo(()=> base.filter(q => inPool(q, pool)), [base, pool, qstats]);
  const maxCount = matched.length;

  useEffect(()=>{
    const n = Math.min(count, Math.max(1, maxCount));
    setCount(n);
    setTimerMins(Math.max(5, n * 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxCount]);

  const pickQuestions = () => {
    if(!ordered) return shuffle(matched).slice(0, count);
    const list = pool === "due" ? matched.slice().sort((a, b) => (statOf(a).due || 0) - (statOf(b).due || 0)) : matched;
    return list.slice(0, count);
  };
  const firstUp = ordered && maxCount > 0 ? bank.questions.indexOf(pickQuestions()[0]) + 1 : 0;

  const start = () => {
    if(maxCount === 0){ push("No questions match this filter"); return; }
    const chosen = pickQuestions();
    const config = { subjects, years, count: chosen.length, timerMins, pool, ordered, shuffleOptions: !!state.shuffleOptions };
    setState(s => ({ ...s, activeTest: makeTest({ questions: annotateQuestions(bank, chosen), mode, config }) }));
  };

  const pools = [
    { id:"new",   title:"New only",       desc:"Not studied yet" },
    { id:"due",   title:"Due for review", desc:"Time to revisit" },
    { id:"wrong", title:"Got wrong",      desc:"Missed last time" },
    { id:"all",   title:"Everything",     desc:"Studied or not" }
  ];

  return (
    <div className="max-w-3xl mx-auto px-5 py-10 fade-up">
      <div className="card rounded-2xl p-6 mb-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <div className="text-xs uppercase tracking-wide font-semibold" style={{ color:"var(--gold)" }}>Question bank ready</div>
            <div className="flex items-center gap-2 mt-1">
              <h2 className="serif text-xl font-semibold break-words">{bank.title}</h2>
              <button onClick={()=>setRenaming(true)} aria-label="Rename paper" title="Rename paper" className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 hover:opacity-70" style={{ border:"1px solid var(--rule)" }}>
                <Icon name="pencil" size={12} />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={()=>setShowReview(true)} className="text-xs font-medium px-3 py-1.5 rounded-full flex items-center gap-1.5" style={{ border:"1px solid var(--rule)" }}>
              <Icon name="list-checks" size={12} /> Review &amp; fix
            </button>
            <button onClick={()=>exportBank(bank)} className="text-xs font-medium px-3 py-1.5 rounded-full flex items-center gap-1.5" style={{ border:"1px solid var(--rule)" }}>
              <Icon name="download" size={12} /> Export
            </button>
            <button onClick={()=>setState(s=>({...s, bank:null}))} className="text-xs font-medium px-3 py-1.5 rounded-full flex items-center gap-1.5" style={{ border:"1px solid var(--rule)" }}>
              <Icon name="rotate-ccw" size={12} /> Upload another
            </button>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2.5 mt-5">
          {[
            ["Questions", progress.total],
            ["Studied", progress.studied],
            ["Left to study", progress.fresh],
            ["Due review", progress.due]
          ].map(([label,val])=>(
            <div key={label} className="rounded-xl px-2 py-3 text-center" style={{ background:"var(--paper)" }}>
              <div className="serif text-2xl font-semibold">{val}</div>
              <div className="text-[11px] mt-0.5" style={{ color:"var(--ink-soft)" }}>{label}</div>
            </div>
          ))}
        </div>
        {progress.total > 0 && (
          <div className="mt-4">
            <div className="h-2 rounded-full overflow-hidden" style={{ background:"var(--paper)" }} role="progressbar" aria-valuenow={progress.studied} aria-valuemin={0} aria-valuemax={progress.total} aria-label="Questions studied">
              <div className="h-full rounded-full" style={{ width: `${progress.studied / progress.total * 100}%`, background:"var(--correct)" }} />
            </div>
            <div className="flex items-center justify-between mt-1.5 text-[11px]" style={{ color:"var(--ink-soft)" }}>
              <span>{progress.studied} of {progress.total} studied{progress.accuracy !== null ? ` · ${progress.accuracy}% right overall` : ""}</span>
              {progress.studied > 0 && (confirmReset ? (
                <span className="flex items-center gap-1.5">
                  <span style={{ color:"var(--wrong)" }}>Clear progress for this paper?</span>
                  <button onClick={()=>{ resetPaperProgress(setState, bank); setConfirmReset(false); setPool("all"); setOrdered(false); push("Progress reset", { tone:"save" }); }} className="font-semibold px-2 py-0.5 rounded-md" style={{ background:"var(--wrong)", color:"#fff" }}>Yes</button>
                  <button onClick={()=>setConfirmReset(false)} className="px-2 py-0.5 rounded-md" style={{ border:"1px solid var(--rule)" }}>No</button>
                </span>
              ) : (
                <button onClick={()=>setConfirmReset(true)} className="underline">Reset progress</button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="card rounded-2xl p-6 space-y-6">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color:"var(--ink-soft)" }}>Subjects</div>
          <ChipMultiSelect options={bank.availableSubjects} selected={subjects} onChange={setSubjects} icon="book-open" />
        </div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color:"var(--ink-soft)" }}>Years</div>
          <ChipMultiSelect options={bank.availableYears} selected={years} onChange={setYears} icon="calendar" />
        </div>

        <Collapsible title="Which questions?" open={openPool} onToggle={()=>setOpenPool(v=>!v)}
          summary={`${(pools.find(p=>p.id===pool)||pools[3]).title} · ${counts[pool]} available`}>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Which questions">
            {pools.map(p=>{
              const n = counts[p.id];
              const disabled = n === 0 && p.id !== "all";
              return (
                <button key={p.id} role="radio" aria-checked={pool===p.id} disabled={disabled} onClick={()=>setPool(p.id)}
                  className="text-left rounded-xl px-3.5 py-3 transition disabled:opacity-40"
                  style={ pool===p.id ? { border:"1.5px solid var(--gold)", background:"var(--gold-soft)" } : { border:"1px solid var(--rule)" } }>
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold"><span>{p.title}</span><span className="mono text-xs">{n}</span></div>
                  <div className="text-[11px] mt-0.5" style={{ color:"var(--ink-soft)" }}>{p.desc}</div>
                </button>
              );
            })}
          </div>
        </Collapsible>

        <div>
          <div className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color:"var(--ink-soft)" }}>Mode</div>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { id:"exam", title:"Exam mode", desc:"Timed, palette navigation, results at the end", icon:"timer" },
              { id:"study", title:"Study mode", desc:"Untimed, instant feedback, explanations as you go", icon:"graduation-cap" }
            ].map(m=>(
              <button key={m.id} onClick={()=>setMode(m.id)}
                className="text-left rounded-xl p-4 transition"
                style={ mode===m.id ? { border:"1.5px solid var(--gold)", background:"var(--gold-soft)" } : { border:"1px solid var(--rule)" } }>
                <div className="flex items-center gap-2 font-semibold text-sm"><Icon name={m.icon} size={15} />{m.title}</div>
                <div className="text-xs mt-1" style={{ color:"var(--ink-soft)" }}>{m.desc}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold uppercase tracking-wide mb-2 flex items-center justify-between" style={{ color:"var(--ink-soft)" }}>
            <span>Number of questions</span><span className="mono" style={{ color:"var(--ink)" }}>{count} / {maxCount}</span>
          </div>
          <input type="range" min={maxCount>0?1:0} max={Math.max(1,maxCount)} value={Math.min(count,Math.max(1,maxCount))}
            onChange={e=>setCount(Number(e.target.value))} className="w-full accent-current" style={{ color:"var(--gold)" }} disabled={maxCount===0} aria-label="Number of questions" />
          <div className="flex gap-1.5 mt-2 flex-wrap">
            {[5,10,15,20,30,50].filter(n=>n<=maxCount).map(n=>(
              <button key={n} onClick={()=>setCount(n)} className="px-2.5 py-1 rounded-full text-[11px]" style={{ border:"1px solid var(--rule)" }}>{n}</button>
            ))}
            {maxCount>0 && <button onClick={()=>setCount(maxCount)} className="px-2.5 py-1 rounded-full text-[11px]" style={{ border:"1px solid var(--rule)" }}>All ({maxCount})</button>}
          </div>
        </div>

        <Collapsible title="Order & options" open={openOrder} onToggle={()=>setOpenOrder(v=>!v)}
          summary={`${ordered ? "Paper order" : "Random order"} · ${state.shuffleOptions ? "Options shuffled" : "Options as in paper"}`}>
          <div className="space-y-2.5">
            <Toggle checked={ordered} onChange={setOrdered} label="Keep paper order"
              desc={ordered ? (firstUp ? `Takes questions in the order they appear in the paper, starting from Q${firstUp}.` : "Takes questions in the order they appear in the paper.") : "Off: picks questions at random."} />
            <Toggle checked={!!state.shuffleOptions} onChange={(v)=>setState(s=>({ ...s, shuffleOptions: v }))} label="Shuffle answer options"
              desc="Mixes up A–D every time, so you learn the answer rather than its letter. Questions with “all of the above” or similar keep their order." />
          </div>
        </Collapsible>

        {mode === "exam" && (
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide mb-2 flex items-center justify-between" style={{ color:"var(--ink-soft)" }}>
              <span>Time limit</span><span className="mono" style={{ color:"var(--ink)" }}>{timerMins} min</span>
            </div>
            <input type="range" min={5} max={180} step={5} value={timerMins} onChange={e=>setTimerMins(Number(e.target.value))} className="w-full" aria-label="Time limit in minutes" />
          </div>
        )}

        <button onClick={start} disabled={maxCount===0}
          className="w-full py-3.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition hover:opacity-90 disabled:opacity-40"
          style={{ background:"var(--ink)", color:"var(--paper)" }}>
          <Icon name="play" size={15} /> {maxCount === 0 ? "No questions in this selection" : `Start ${count} question${count === 1 ? "" : "s"}`}
        </button>
      </div>

      {showReview && <BankReviewModal bank={bank} setState={setState} push={push} onClose={()=>setShowReview(false)} />}
      {renaming && <RenameModal title={bank.title} onClose={()=>setRenaming(false)} onSave={(t)=>{ renamePaper(setState, bank.savedId, t); setRenaming(false); push("Paper renamed", { tone:"save" }); }} />}
    </div>
  );
}

/* ============================== LIBRARY ============================== */

function LibraryScreen({ state, setState, push, onStudy, onAddNew }){
  const [renamingId, setRenamingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [query, setQuery] = useState("");
  const qstats = state.qstats || {};
  const papers = state.savedBanks || [];
  const needle = query.trim().toLowerCase();
  const shown = papers.filter(e => !needle || `${e.bank.title || ""} ${e.sourceName || ""}`.toLowerCase().includes(needle));
  const renaming = papers.find(e => e.id === renamingId);

  return (
    <div className="max-w-3xl mx-auto px-5 py-10 fade-up">
      <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
        <div>
          <h2 className="serif text-2xl font-semibold">Your library</h2>
          <p className="text-xs mt-1" style={{ color:"var(--ink-soft)" }}>Every paper you've extracted, with how far you've got in each.</p>
        </div>
        <button onClick={onAddNew} className="px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2" style={{ background:"var(--ink)", color:"var(--paper)" }}>
          <Icon name="upload" size={14} /> Add new PDF
        </button>
      </div>

      {papers.length > 4 && (
        <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search papers" aria-label="Search papers" className="w-full rounded-lg px-3 py-2.5 text-sm mb-4" style={inputStyle} />
      )}

      {papers.length === 0 && (
        <div className="card rounded-2xl p-8 text-center">
          <div className="serif text-lg font-semibold mb-1">Nothing here yet</div>
          <p className="text-sm mb-4" style={{ color:"var(--ink-soft)" }}>Papers you extract from a PDF are kept here so you never have to upload them again.</p>
          <button onClick={onAddNew} className="px-4 py-2.5 rounded-xl text-sm font-semibold" style={{ background:"var(--ink)", color:"var(--paper)" }}>Upload a PDF</button>
        </div>
      )}
      {papers.length > 0 && shown.length === 0 && <div className="text-sm text-center py-8" style={{ color:"var(--ink-soft)" }}>No papers match.</div>}

      <div className="space-y-3">
        {shown.map(entry=>{
          const p = paperProgress({ ...entry.bank, savedId: entry.id }, qstats);
          const pct = p.total ? p.studied / p.total * 100 : 0;
          return (
            <div key={entry.id} className="card rounded-2xl p-4">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-[15px] leading-snug break-words">{entry.bank.title || entry.sourceName}</div>
                  <div className="text-[11.5px] mt-1" style={{ color:"var(--ink-soft)" }}>
                    {p.total} questions · {(entry.bank.availableSubjects || []).length} subject{(entry.bank.availableSubjects || []).length === 1 ? "" : "s"} · added {timeAgo(entry.savedAt)}
                  </div>
                </div>
                <button onClick={()=>setRenamingId(entry.id)} aria-label="Rename" title="Rename" className="w-8 h-8 rounded-lg flex items-center justify-center hover:opacity-70 shrink-0" style={{ border:"1px solid var(--rule)" }}><Icon name="pencil" size={13} /></button>
              </div>

              <div className="mt-3">
                <div className="h-2 rounded-full overflow-hidden" style={{ background:"var(--paper)" }} role="progressbar" aria-valuenow={p.studied} aria-valuemin={0} aria-valuemax={p.total} aria-label="Questions studied">
                  <div className="h-full rounded-full" style={{ width:`${pct}%`, background:"var(--correct)" }} />
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[11.5px]" style={{ color:"var(--ink-soft)" }}>
                  <span><strong style={{ color:"var(--ink)" }}>{p.studied}</strong> studied · <strong style={{ color:"var(--ink)" }}>{p.fresh}</strong> to go</span>
                  {p.accuracy !== null && <span>{p.accuracy}% right</span>}
                  {p.due > 0 && <span className="px-2 py-0.5 rounded-full font-medium" style={{ background:"var(--flag-soft)", color:"var(--flag)" }}>{p.due} due for review</span>}
                </div>
              </div>

              <div className="flex items-center gap-2 mt-3.5">
                <button onClick={()=>onStudy(entry)} className="flex-1 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2" style={{ background:"var(--ink)", color:"var(--paper)" }}>
                  <Icon name="play" size={13} /> Study
                </button>
                {p.due > 0 && (
                  <button onClick={()=>onStudy(entry, { pool:"due", ordered:false })} className="py-2.5 px-3.5 rounded-xl text-sm font-semibold" style={{ border:"1px solid var(--rule)" }}>Review due</button>
                )}
                <button onClick={()=>exportBank(entry.bank, entry.sourceName)} aria-label="Export as file" title="Export as file" className="w-10 h-10 rounded-xl flex items-center justify-center hover:opacity-70" style={{ border:"1px solid var(--rule)" }}><Icon name="download" size={14} /></button>
                {confirmDeleteId === entry.id ? (
                  <>
                    <button onClick={()=>{ deletePaper(setState, entry.id); setConfirmDeleteId(null); push("Paper deleted", { tone:"save" }); }} className="text-xs font-semibold px-3 h-10 rounded-xl" style={{ background:"var(--wrong)", color:"#fff" }}>Delete</button>
                    <button onClick={()=>setConfirmDeleteId(null)} className="text-xs px-3 h-10 rounded-xl" style={{ border:"1px solid var(--rule)" }}>Keep</button>
                  </>
                ) : (
                  <button onClick={()=>setConfirmDeleteId(entry.id)} aria-label="Delete" title="Delete" className="w-10 h-10 rounded-xl flex items-center justify-center hover:opacity-70" style={{ border:"1px solid var(--rule)", color:"var(--ink-soft)" }}><Icon name="trash-2" size={14} /></button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {renaming && <RenameModal title={renaming.bank.title || renaming.sourceName} onClose={()=>setRenamingId(null)} onSave={(t)=>{ renamePaper(setState, renaming.id, t); setRenamingId(null); push("Paper renamed", { tone:"save" }); }} />}
    </div>
  );
}

/* ============================== PROGRESS ============================== */

function LineChart({ points }){
  if(points.length < 2) return <div className="text-xs py-6 text-center" style={{ color:"var(--ink-soft)" }}>Finish at least two tests to see your trend.</div>;
  const W = 300, H = 120, padX = 22, padY = 16;
  const x = i => padX + (W - 2*padX) * (i / (points.length - 1));
  const y = v => H - padY - (H - 2*padY) * (v / 100);
  const d = points.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Scores over your last ${points.length} tests, from ${points[0]}% to ${points[points.length-1]}%`}>
      {[0, 50, 100].map(v=>(
        <g key={v}>
          <line x1={padX} x2={W-padX} y1={y(v)} y2={y(v)} style={{ stroke:"var(--rule)" }} strokeWidth="1" strokeDasharray={v===50 ? "3 3" : undefined} />
          <text x={padX-5} y={y(v)+3} textAnchor="end" fontSize="8" style={{ fill:"var(--ink-soft)" }}>{v}</text>
        </g>
      ))}
      <path d={d} fill="none" style={{ stroke:"var(--gold)" }} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((v, i)=><circle key={i} cx={x(i)} cy={y(v)} r="3" style={{ fill:"var(--gold)" }} />)}
    </svg>
  );
}

function ProgressScreen({ state, onStudy, goHome }){
  const now = Date.now();
  const stats = Object.values(state.qstats || {}).filter(s => s.seen > 0);
  const history = state.history || [];
  const papers = new Map((state.savedBanks || []).map(e => [e.id, e]));

  const totalSeen = stats.reduce((n, s) => n + s.seen, 0);
  const totalCorrect = stats.reduce((n, s) => n + s.correct, 0);
  const timedN = stats.reduce((n, s) => n + (s.timeN || 0), 0);
  const timeSum = stats.reduce((n, s) => n + (s.time || 0), 0);
  const dueTotal = stats.filter(s => s.due <= now).length;

  const groups = {};
  stats.forEach(s=>{
    const k = `${s.paperId}|${s.subject}`;
    const g = (groups[k] ||= { paperId:s.paperId, subject:s.subject, seen:0, correct:0, time:0, timeN:0, wrong:0 });
    g.seen += s.seen; g.correct += s.correct; g.time += s.time || 0; g.timeN += s.timeN || 0;
    if(s.lastCorrect === false) g.wrong++;
  });
  const paperName = (id) => { const e = papers.get(id); return e ? (e.bank.title || e.sourceName) : (id === "sample" ? "Sample paper" : "Deleted paper"); };
  const topics = Object.values(groups).map(g => ({ ...g, acc: Math.round(g.correct / g.seen * 100), avg: g.timeN ? g.time / g.timeN : null }));
  const weak = topics.filter(t => t.seen >= 3).sort((a, b) => a.acc - b.acc).slice(0, 6);
  const strong = topics.filter(t => t.seen >= 3).sort((a, b) => b.acc - a.acc).slice(0, 1)[0];

  const dueByPaper = (state.savedBanks || [])
    .map(e => ({ e, p: paperProgress({ ...e.bank, savedId: e.id }, state.qstats) }))
    .filter(x => x.p.due > 0);

  const trend = history.slice(0, 15).reverse().map(h => h.pct);
  const hasData = history.length > 0 || stats.length > 0;

  if(!hasData){
    return (
      <div className="max-w-3xl mx-auto px-5 py-10 fade-up">
        <h2 className="serif text-2xl font-semibold mb-4">Your progress</h2>
        <div className="card rounded-2xl p-8 text-center">
          <div className="serif text-lg font-semibold mb-1">No progress yet</div>
          <p className="text-sm mb-4" style={{ color:"var(--ink-soft)" }}>Finish a test and your scores, weak topics and review schedule will show up here.</p>
          <button onClick={goHome} className="px-4 py-2.5 rounded-xl text-sm font-semibold" style={{ background:"var(--ink)", color:"var(--paper)" }}>Start studying</button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-5 py-10 fade-up">
      <h2 className="serif text-2xl font-semibold mb-4">Your progress</h2>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
        {[
          ["Tests taken", history.length],
          ["Answered", totalSeen],
          ["Accuracy", totalSeen ? `${Math.round(totalCorrect / totalSeen * 100)}%` : "–"],
          ["Avg per question", timedN ? fmtDur(timeSum / timedN) : "–"]
        ].map(([label, val])=>(
          <div key={label} className="card rounded-xl px-3 py-3.5 text-center">
            <div className="serif text-2xl font-semibold">{val}</div>
            <div className="text-[11px] mt-0.5" style={{ color:"var(--ink-soft)" }}>{label}</div>
          </div>
        ))}
      </div>

      <div className="card rounded-2xl p-5 mb-5">
        <div className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color:"var(--ink-soft)" }}>Score over your last {Math.min(history.length, 15)} tests</div>
        <LineChart points={trend} />
      </div>

      <div className="card rounded-2xl p-5 mb-5">
        <div className="flex items-center justify-between mb-3">
          <div className="text-xs font-semibold uppercase tracking-wide" style={{ color:"var(--ink-soft)" }}>Weak spots</div>
          {strong && <div className="text-[11px]" style={{ color:"var(--ink-soft)" }}>Strongest: <strong style={{ color:"var(--correct)" }}>{strong.subject}</strong> ({strong.acc}%)</div>}
        </div>
        {weak.length === 0 ? (
          <div className="text-sm" style={{ color:"var(--ink-soft)" }}>Answer at least 3 questions in a subject and your weakest ones will show up here.</div>
        ) : (
          <div className="space-y-3">
            {weak.map(t=>{
              const entry = papers.get(t.paperId);
              const tone = t.acc >= 70 ? "var(--correct)" : t.acc >= 50 ? "var(--gold)" : "var(--wrong)";
              return (
                <div key={`${t.paperId}|${t.subject}`}>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{t.subject}</div>
                      <div className="text-[11px] truncate" style={{ color:"var(--ink-soft)" }}>{paperName(t.paperId)}{t.avg !== null ? ` · avg ${fmtDur(t.avg)} per question` : ""}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="mono text-sm font-semibold" style={{ color: tone }}>{t.acc}%</span>
                      {entry && <button onClick={()=>onStudy(entry, { pool: t.wrong > 0 ? "wrong" : "all", subjects:[t.subject], ordered:false })} className="text-xs font-semibold px-3 py-1.5 rounded-lg" style={{ border:"1px solid var(--rule)" }}>Practise</button>}
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full mt-1.5 overflow-hidden" style={{ background:"var(--paper)" }}>
                    <div className="h-full rounded-full" style={{ width:`${t.acc}%`, background: tone }} />
                  </div>
                  <div className="text-[11px] mt-1" style={{ color:"var(--ink-soft)" }}>{t.correct} right out of {t.seen} attempts{t.wrong > 0 ? ` · ${t.wrong} still wrong` : ""}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card rounded-2xl p-5 mb-5">
        <div className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color:"var(--ink-soft)" }}>Spaced review</div>
        <p className="text-xs mb-3" style={{ color:"var(--ink-soft)" }}>Questions come back after 1, 3, 7 and 14 days while you keep getting them right — and straight away when you get one wrong.</p>
        {dueTotal === 0 ? (
          <div className="text-sm">Nothing due right now. 🎉</div>
        ) : (
          <div className="space-y-2">
            {dueByPaper.map(({ e, p })=>(
              <div key={e.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0 text-sm"><span className="font-semibold">{p.due}</span> due · <span className="truncate" style={{ color:"var(--ink-soft)" }}>{e.bank.title || e.sourceName}</span></div>
                <button onClick={()=>onStudy(e, { pool:"due", ordered:false })} className="text-xs font-semibold px-3 py-1.5 rounded-lg shrink-0" style={{ background:"var(--ink)", color:"var(--paper)" }}>Review</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="card rounded-2xl p-5">
          <div className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color:"var(--ink-soft)" }}>Recent tests</div>
          <div className="space-y-2.5">
            {history.slice(0, 8).map(h=>(
              <div key={h.id} className="flex items-center gap-3 text-sm">
                <span className="mono text-sm font-semibold w-11 shrink-0" style={{ color: gradeFor(h.pct).tone }}>{h.pct}%</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate">{h.paper || "Practice test"}</div>
                  <div className="text-[11px]" style={{ color:"var(--ink-soft)" }}>{h.correct}/{h.total} · {h.mode === "exam" ? "Exam" : "Study"} · {fmtDur(h.timeTaken || 0)} · {timeAgo(h.date)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================== SCREEN 4: EXAM ============================== */

function NavPalette({ questions, answers, flagged, currentIndex, mode, submitted, onJump }){
  const [collapsed, setCollapsed] = useState(false);
  const statusOf = (q, i) => {
    const answered = answers[q.id] !== undefined;
    const isFlagged = flagged.includes(q.id);
    if(mode === "study" && answered){
      return answers[q.id] === q.correctOption ? "correct" : "incorrect";
    }
    if(isFlagged) return "flagged";
    if(answered) return "answered";
    return "unanswered";
  };
  const styles = {
    unanswered: { border:"1px solid var(--rule)", color:"var(--ink-soft)" },
    answered: { background:"var(--ink)", color:"var(--paper)" },
    flagged: { background:"var(--flag-soft)", color:"var(--flag)", border:"1px solid var(--flag)" },
    correct: { background:"var(--correct-soft)", color:"var(--correct)" },
    incorrect: { background:"var(--wrong-soft)", color:"var(--wrong)" }
  };
  return (
    <div className="card rounded-2xl p-4">
      <button onClick={()=>setCollapsed(v=>!v)} className="w-full flex items-center justify-between mb-3">
        <span className="text-xs font-semibold uppercase tracking-wide" style={{ color:"var(--ink-soft)" }}>Questions</span>
        <Icon name={collapsed ? "chevron-down" : "chevron-up"} size={14} className="transition" style={{ color:"var(--ink-soft)" }} />
      </button>
      <div className="grid transition-all duration-300 ease-in-out" style={{ gridTemplateRows: collapsed ? "0fr" : "1fr", opacity: collapsed ? 0 : 1 }}>
        <div className="overflow-hidden">
          <div className="grid grid-cols-6 lg:grid-cols-5 gap-1.5 max-h-[320px] lg:max-h-[420px] overflow-y-auto scrollthin pr-1">
            {questions.map((q,i)=>(
              <button key={q.id} onClick={()=>onJump(i)} aria-label={`Question ${i+1}, ${statusOf(q,i)}`} aria-current={i===currentIndex ? "true" : undefined}
                className="aspect-square rounded-lg text-[12px] font-semibold flex items-center justify-center transition relative"
                style={{ ...styles[statusOf(q,i)], ...(i===currentIndex ? { boxShadow:"0 0 0 2px var(--gold)" } : {}) }}>
                {i+1}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-1.5 text-[11px]" style={{ color:"var(--ink-soft)" }}>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded" style={{ border:"1px solid var(--rule)" }}></span>Unanswered</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded" style={{ background:"var(--ink)" }}></span>Answered</div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded" style={{ background:"var(--flag-soft)", border:"1px solid var(--flag)" }}></span>Flagged</div>
            {mode==="study" && <div className="flex items-center gap-2"><span className="w-3 h-3 rounded" style={{ background:"var(--correct-soft)" }}></span>Correct / <span className="w-3 h-3 rounded inline-block" style={{ background:"var(--wrong-soft)" }}></span> Incorrect</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

function ExamScreen({ state, setState, push, onFinish }){
  const test = state.activeTest;
  const [confirmFinish, setConfirmFinish] = useState(false);
  const q = test.questions[test.currentIndex];
  const selected = test.answers[q.id];
  const [editing, setEditing] = useState(false);

  // Timer. Time is measured against the real clock on every tick (not by
  // counting "one tick = one second"), so it stays accurate when the browser
  // throttles a background tab or the phone sleeps.
  useEffect(()=>{
    const interval = setInterval(()=>{
      setState(s=>{
        if(!s.activeTest || s.activeTest.status !== "IN_PROGRESS") return s;
        const t = s.activeTest;
        const now = Date.now();
        const delta = Math.max(0, (now - (t.lastTickAt || now)) / 1000);
        // A paused study session counts nothing — but keep the "last tick" fresh
        // so no time is added in one lump when it is resumed.
        if(t.mode === "study" && t.paused) return { ...s, activeTest: { ...t, lastTickAt: now } };
        // Time on the question being looked at. Capped per tick so a locked
        // phone doesn't pile minutes onto a single question.
        const cur = t.questions[t.currentIndex];
        const qTimes = cur ? { ...(t.qTimes || {}), [cur.id]: ((t.qTimes || {})[cur.id] || 0) + Math.min(delta, 60) } : (t.qTimes || {});
        if(t.mode === "exam"){
          const remaining = Math.max(0, (t.remainingSeconds || 0) - delta);
          return { ...s, activeTest: { ...t, remainingSeconds: remaining, lastTickAt: now, qTimes } };
        }
        return { ...s, activeTest: { ...t, elapsedSeconds: (t.elapsedSeconds || 0) + delta, lastTickAt: now, qTimes } };
      });
    }, 1000);
    return ()=>clearInterval(interval);
  }, []);

  useEffect(()=>{
    if(test.mode === "exam" && test.remainingSeconds === 0){
      onFinish();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [test.remainingSeconds]);

  const updateTest = (patch) => setState(s=>({ ...s, activeTest: { ...s.activeTest, ...patch } }));

  const selectOption = (label) => {
    if(test.mode === "study" && selected !== undefined) return; // lock after answering in study mode
    updateTest({ answers: { ...test.answers, [q.id]: label } });
  };
  const toggleFlag = () => {
    const has = test.flagged.includes(q.id);
    updateTest({ flagged: has ? test.flagged.filter(x=>x!==q.id) : [...test.flagged, q.id] });
  };
  const goto = (i) => { if(i>=0 && i<test.questions.length) updateTest({ currentIndex: i }); };

  // Keyboard: A–E (or 1–5) answer, ←/→ (or P/N) move, F flags.
  const keyRef = useRef(null);
  keyRef.current = (e) => {
    if(confirmFinish || editing || test.paused) return;
    if(e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || "";
    if(tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const byLabel = q.options.find(o => String(o.label).toLowerCase() === key);
    const byDigit = /^[1-9]$/.test(key) ? q.options[Number(key) - 1] : null;
    const opt = byLabel || byDigit;
    if(opt){ e.preventDefault(); selectOption(opt.label); return; }
    if(key === "ArrowRight" || key === "n"){ e.preventDefault(); goto(test.currentIndex + 1); }
    else if(key === "ArrowLeft" || key === "p"){ e.preventDefault(); goto(test.currentIndex - 1); }
    else if(key === "f"){ e.preventDefault(); toggleFlag(); }
  };
  useEffect(()=>{
    const h = (e) => keyRef.current && keyRef.current(e);
    window.addEventListener("keydown", h);
    return ()=>window.removeEventListener("keydown", h);
  }, []);

  const answeredCount = Object.keys(test.answers).length;
  const timeLabel = test.mode === "exam" ? fmtTime(test.remainingSeconds) : fmtTime(test.elapsedSeconds || 0);
  const timeCritical = test.mode === "exam" && test.remainingSeconds <= 60;

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 fade-up">
      {/* Top bar */}
      <div className="card rounded-2xl px-5 py-3.5 flex items-center justify-between flex-wrap gap-3 mb-5">
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full" style={{ background: test.mode==="exam" ? "var(--flag-soft)":"var(--correct-soft)", color: test.mode==="exam" ? "var(--flag)":"var(--correct)" }}>
            {test.mode === "exam" ? "Exam mode" : "Study mode"}
          </span>
          <span className="text-sm font-medium" style={{ color:"var(--ink-soft)" }}>Question {test.currentIndex+1} of {test.questions.length}</span>
          <span className="hidden sm:inline text-xs" style={{ color:"var(--ink-soft)" }}>· {answeredCount} answered</span>
        </div>
        <div className="flex items-center gap-3">
          <div role="timer" aria-label={test.paused ? "Time (paused)" : "Time"} className="flex items-center gap-1.5 mono text-sm font-semibold px-3 py-1.5 rounded-lg" style={{ color: timeCritical ? "var(--wrong)" : "var(--ink)", background:"var(--paper)", opacity: test.paused ? 0.55 : 1 }}>
            <Icon name={test.mode==="exam"?"timer":"clock"} size={14} />
            {timeLabel}
          </div>
          {test.mode === "study" && !test.paused && (
            <button onClick={()=>updateTest({ paused: true })} className="text-xs font-semibold px-3.5 py-1.5 rounded-full flex items-center gap-1.5" style={{ border:"1px solid var(--rule)" }}>
              <Icon name="pause" size={12} /> Pause
            </button>
          )}
          <button onClick={()=>setConfirmFinish(true)} className="text-xs font-semibold px-3.5 py-1.5 rounded-full" style={{ background:"var(--wrong)", color:"#fff" }}>
            Finish
          </button>
        </div>
      </div>

      {test.paused ? (
        <div className="card rounded-2xl p-8 text-center max-w-lg mx-auto fade-up">
          <div className="w-14 h-14 rounded-full mx-auto flex items-center justify-center mb-4" style={{ background:"var(--gold-soft)" }}><Icon name="pause" size={24} /></div>
          <h2 className="serif text-xl font-semibold">Session paused</h2>
          <p className="text-sm mt-2 leading-relaxed" style={{ color:"var(--ink-soft)" }}>
            Your timer is stopped. Your place is saved — question {test.currentIndex + 1} of {test.questions.length}, {answeredCount} answered — even if you close the app.
          </p>
          <button onClick={()=>updateTest({ paused: false, lastTickAt: Date.now() })} className="mt-6 w-full py-3.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2" style={{ background:"var(--ink)", color:"var(--paper)" }}>
            <Icon name="play" size={15} /> Resume
          </button>
        </div>
      ) : (
      <div className="grid lg:grid-cols-[1fr_260px] gap-5">
        <div>
          <div className="card rounded-2xl p-6 sm:p-7">
            <div className="flex items-center gap-2 mb-4 flex-wrap">
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full" style={{ background:"var(--paper)", color:"var(--ink-soft)", border:"1px solid var(--rule)" }}>{q.subject}</span>
              {q.year && q.year !== "Unknown" && <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full" style={{ background:"var(--paper)", color:"var(--ink-soft)", border:"1px solid var(--rule)" }}>{q.year}</span>}
              {q.section && <span className="text-[11px]" style={{ color:"var(--ink-soft)" }}>{q.section}</span>}
              {test.mode === "study" && (
                <button onClick={()=>setEditing(true)} className="ml-auto text-[11px] font-medium flex items-center gap-1 px-2.5 py-1 rounded-full hover:opacity-80" style={{ border:"1px solid var(--rule)", color:"var(--ink-soft)" }}>
                  <Icon name="pencil" size={11} /> Fix this question
                </button>
              )}
            </div>

            {test.mode === "study" && (q.check || []).length > 0 && (
              <div className="rounded-xl px-3.5 py-2.5 mb-4 text-[12.5px] leading-snug flex items-start gap-2" style={{ background:"var(--flag-soft)", color:"var(--flag)" }}>
                <Icon name="alert-triangle" size={14} className="mt-0.5 shrink-0" />
                <span><strong>This question may have been misread.</strong> {(q.check || []).join(" · ")}. Compare it with the original page, or fix it.</span>
              </div>
            )}

            {q.passage && (
              <div className="rounded-xl p-4 mb-5 text-[14.5px] leading-relaxed" style={{ background:"var(--paper)", border:"1px solid var(--rule)", color:"var(--ink-soft)" }}>
                <div className="text-[10.5px] font-semibold uppercase tracking-wide mb-1.5" style={{ color:"var(--gold)" }}>Reading passage</div>
                <MathText text={q.passage} />
              </div>
            )}

            <PageImageViewer question={q} bank={state.bank} />

            <div className="serif text-[19px] leading-relaxed mb-6">
              <MathText text={q.questionText} />
            </div>

            <div className="space-y-2.5" role="radiogroup" aria-label="Answer options">
              {q.options.map(opt=>{
                const isSelected = selected === opt.label;
                const isCorrectAns = opt.label === q.correctOption;
                let style = { border:"1px solid var(--rule)" };
                let icon = null;
                if(test.mode === "study" && selected !== undefined){
                  if(isCorrectAns){ style = { background:"var(--correct-soft)", border:"1px solid var(--correct)" }; icon="check-circle-2"; }
                  else if(isSelected){ style = { background:"var(--wrong-soft)", border:"1px solid var(--wrong)" }; icon="x-circle"; }
                }else if(isSelected){
                  style = { background:"var(--gold-soft)", border:"1.5px solid var(--gold)" };
                }
                return (
                  <button key={opt.label} onClick={()=>selectOption(opt.label)} role="radio" aria-checked={isSelected}
                    className="w-full text-left rounded-xl px-4 py-3.5 flex items-start gap-3 transition hover:opacity-90"
                    style={style}>
                    <span className="mono text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center shrink-0" style={{ background:"var(--paper)", border:"1px solid var(--rule)" }}>{opt.label}</span>
                    <span className="text-[14.5px] leading-snug pt-0.5 flex-1"><MathText text={opt.text} /></span>
                    {icon && <Icon name={icon} size={17} className="mt-0.5 shrink-0" style={{ color: icon==="check-circle-2" ? "var(--correct)" : "var(--wrong)" }} />}
                  </button>
                );
              })}
            </div>

            {test.mode === "study" && selected !== undefined && (
              <details className="mt-5 rounded-xl overflow-hidden" style={{ border:"1px solid var(--rule)" }} open>
                <summary className="px-4 py-3 text-sm font-semibold cursor-pointer flex items-center gap-2" style={{ background:"var(--paper)" }}>
                  <Icon name="lightbulb" size={14} /> Explanation
                  {q.answerSource && <span className="ml-auto text-[10.5px] font-medium" style={{ color:"var(--ink-soft)" }}>{q.answerSource === "key" ? "Answer from the PDF's key" : "Answer worked out by AI"}</span>}
                </summary>
                <div className="px-4 py-3.5 text-[14px] leading-relaxed" style={{ color:"var(--ink-soft)" }}>
                  <MathText text={q.explanation || (q.answerSource === "key" ? "No worked solution for this one — the answer comes straight from the PDF's own answer key." : "No explanation provided.")} />
                </div>
              </details>
            )}
          </div>

          <div className="flex items-center justify-between mt-4 gap-2">
            <button onClick={()=>goto(test.currentIndex-1)} disabled={test.currentIndex===0}
              className="px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-1.5 disabled:opacity-30" style={{ border:"1px solid var(--rule)" }}>
              <Icon name="chevron-left" size={15} /> Previous
            </button>
            <button onClick={toggleFlag}
              className="px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-1.5"
              style={ test.flagged.includes(q.id) ? { background:"var(--flag-soft)", color:"var(--flag)" } : { border:"1px solid var(--rule)" } }>
              <Icon name="flag" size={14} /> {test.flagged.includes(q.id) ? "Flagged" : "Flag for review"}
            </button>
            {test.currentIndex === test.questions.length - 1 ? (
              // last question: the way forward is to hand it in (same confirmation as the Finish button)
              <button onClick={()=>setConfirmFinish(true)}
                className="px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-1.5" style={{ background:"var(--correct)", color:"#fff" }}>
                Submit <Icon name="check" size={15} />
              </button>
            ) : (
              <button onClick={()=>goto(test.currentIndex+1)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-1.5" style={{ background:"var(--ink)", color:"var(--paper)" }}>
                Next <Icon name="chevron-right" size={15} />
              </button>
            )}
          </div>
        </div>

        <div>
          <NavPalette questions={test.questions} answers={test.answers} flagged={test.flagged} currentIndex={test.currentIndex} mode={test.mode} onJump={goto} />
          <div className="hidden lg:block text-[11px] mt-3 px-1 leading-relaxed" style={{ color:"var(--ink-soft)" }}>
            Shortcuts: <strong>A–E</strong> answer · <strong>←</strong> <strong>→</strong> move · <strong>F</strong> flag
          </div>
        </div>
      </div>
      )}

      {editing && (
        <QuestionEditor question={q}
          onClose={()=>setEditing(false)}
          onSave={(u)=>{ applyQuestionEdit(setState, u); setEditing(false); push("Question updated", { tone:"save" }); }} />
      )}

      {confirmFinish && (
        <Modal onClose={()=>setConfirmFinish(false)}>
          <div className="p-6 text-center">
            <div className="w-12 h-12 rounded-full mx-auto flex items-center justify-center mb-4" style={{ background:"var(--wrong-soft)", color:"var(--wrong)" }}>
              <Icon name="flag-triangle-right" size={20} />
            </div>
            <h3 className="serif text-lg font-semibold mb-1.5">Submit test?</h3>
            <p className="text-sm mb-5" style={{ color:"var(--ink-soft)" }}>
              You've answered {answeredCount} of {test.questions.length} questions. This can't be undone.
            </p>
            <div className="flex gap-2">
              <button onClick={()=>setConfirmFinish(false)} className="flex-1 py-2.5 rounded-lg text-sm font-medium" style={{ border:"1px solid var(--rule)" }}>Keep going</button>
              <button onClick={onFinish} className="flex-1 py-2.5 rounded-lg text-sm font-semibold" style={{ background:"var(--wrong)", color:"#fff" }}>Submit</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ============================== SCREEN 5: RESULTS ============================== */

function ScoreRing({ pct, size=140 }){
  const r = (size-14)/2, c = 2*Math.PI*r;
  const grade = gradeFor(pct);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--rule)" strokeWidth="10" />
      <circle className="progress-ring" cx={size/2} cy={size/2} r={r} fill="none" stroke={grade.tone} strokeWidth="10" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c - (pct/100)*c} transform={`rotate(-90 ${size/2} ${size/2})`} />
      <text x="50%" y="47%" textAnchor="middle" className="serif" style={{ fontSize: size*0.22, fontWeight:700, fill:"var(--ink)" }}>{Math.round(pct)}%</text>
      <text x="50%" y="64%" textAnchor="middle" style={{ fontSize: size*0.09, fill:"var(--ink-soft)" }}>Grade {grade.label}</text>
    </svg>
  );
}

function BreakdownBars({ title, groups }){
  return (
    <div className="card rounded-2xl p-5">
      <div className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color:"var(--ink-soft)" }}>{title}</div>
      <div className="space-y-3">
        {groups.map(g=>(
          <div key={g.name}>
            <div className="flex justify-between text-[12.5px] mb-1">
              <span className="font-medium">{g.name}</span>
              <span style={{ color:"var(--ink-soft)" }}>{g.correct}/{g.total} · {Math.round(g.pct)}%</span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background:"var(--rule)" }}>
              <div className="h-full rounded-full" style={{ width:`${g.pct}%`, background: g.pct>=70?"var(--correct)":g.pct>=40?"var(--gold)":"var(--wrong)" }}></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ResultsScreen({ state, setState, result, push, onExit }){
  const [tab, setTab] = useState("all");
  const [edits, setEdits] = useState({});
  const [editingQ, setEditingQ] = useState(null);
  const { answers, mode, elapsedTotal } = result;
  const questions = result.questions.map(q => edits[q.id] || q);

  const graded = questions.map((q,i)=>({
    ...q, number: i+1, selected: answers[q.id], correct: answers[q.id] === q.correctOption, answered: answers[q.id] !== undefined
  }));
  const numCorrect = graded.filter(g=>g.correct).length;
  const numIncorrect = graded.filter(g=>g.answered && !g.correct).length;
  const numUnanswered = graded.filter(g=>!g.answered).length;
  const pct = questions.length ? (numCorrect/questions.length*100) : 0;

  const qTimes = result.qTimes || {};
  const timed = graded.filter(g => (qTimes[g.id] || 0) >= 1);
  const avgTime = timed.length ? timed.reduce((n, g) => n + qTimes[g.id], 0) / timed.length : null;
  const slowest = timed.reduce((m, g) => (!m || qTimes[g.id] > qTimes[m.id]) ? g : m, null);
  const missed = graded.filter(g => !g.correct);

  const bySubject = useMemo(()=>{
    const map = {};
    graded.forEach(g=>{ (map[g.subject] ||= []).push(g); });
    return Object.entries(map).map(([name, arr])=>({ name, total: arr.length, correct: arr.filter(x=>x.correct).length, pct: arr.length ? arr.filter(x=>x.correct).length/arr.length*100 : 0 }));
  }, [graded]);
  const byYear = useMemo(()=>{
    const map = {};
    graded.forEach(g=>{ (map[g.year] ||= []).push(g); });
    return Object.entries(map).sort().map(([name, arr])=>({ name, total: arr.length, correct: arr.filter(x=>x.correct).length, pct: arr.length ? arr.filter(x=>x.correct).length/arr.length*100 : 0 }));
  }, [graded]);

  const filtered = graded.filter(g => tab==="all" ? true : tab==="incorrect" ? (g.answered && !g.correct) : result.flagged.includes(g.id));

  const retake = () => {
    const list = result.config.ordered ? questions : shuffle(questions);
    setState(s=>({ ...s, activeTest: makeTest({ questions: list, mode, config: result.config }) }));
  };
  // Re-sit only what was wrong or skipped.
  const retryMissed = () => {
    const qs = questions.filter(q => answers[q.id] !== q.correctOption);
    if(qs.length === 0) return;
    const cfg = { ...result.config, count: qs.length, timerMins: Math.max(5, qs.length) };
    setState(s=>({ ...s, activeTest: makeTest({ questions: result.config.ordered ? qs : shuffle(qs), mode, config: cfg }) }));
  };
  const newConfig = () => { onExit(); setState(s=>({ ...s, activeTest: null })); };
  const newUpload = () => { onExit(); setState(s=>({ ...s, activeTest: null, bank: null })); };

  return (
    <div className="max-w-4xl mx-auto px-5 py-10 fade-up">
      <div className="card rounded-2xl p-7 flex flex-col sm:flex-row items-center gap-8 mb-6">
        <ScoreRing pct={pct} />
        <div className="flex-1 grid grid-cols-3 gap-4 w-full">
          {[
            ["Correct", numCorrect, "var(--correct)"],
            ["Incorrect", numIncorrect, "var(--wrong)"],
            ["Unanswered", numUnanswered, "var(--ink-soft)"]
          ].map(([label,val,color])=>(
            <div key={label} className="text-center">
              <div className="serif text-2xl font-semibold" style={{ color }}>{val}</div>
              <div className="text-[11px] mt-0.5" style={{ color:"var(--ink-soft)" }}>{label}</div>
            </div>
          ))}
          <div className="col-span-3 pt-3 mt-1 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-xs" style={{ borderTop:"1px solid var(--rule)", color:"var(--ink-soft)" }}>
            <Icon name="clock" size={12} /> Time taken: {fmtTime(elapsedTotal)}{avgTime !== null && <span> · Avg {fmtDur(avgTime)} per question</span>}{slowest && <span> · Slowest Q{slowest.number} ({fmtDur(qTimes[slowest.id])})</span>}
          </div>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4 mb-6">
        <BreakdownBars title="Accuracy by subject" groups={bySubject} />
        <BreakdownBars title="Accuracy by year" groups={byYear} />
      </div>

      <div className="card rounded-2xl p-5">
        <div className="flex gap-1.5 mb-4">
          {[["all","All questions"],["incorrect","Incorrect only"],["flagged","Flagged"]].map(([id,label])=>(
            <button key={id} onClick={()=>setTab(id)} className="px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition"
              style={ tab===id ? { background:"var(--ink)", color:"var(--paper)" } : { border:"1px solid var(--rule)", color:"var(--ink-soft)" } }>
              {label}
            </button>
          ))}
        </div>
        <div className="space-y-3 max-h-[480px] overflow-y-auto scrollthin pr-1">
          {filtered.length===0 && <div className="text-sm text-center py-8" style={{ color:"var(--ink-soft)" }}>Nothing here.</div>}
          {filtered.map((g,i)=>(
            <div key={g.id} className="rounded-xl p-4" style={{ border:"1px solid var(--rule)" }}>
              <div className="flex items-center gap-2 mb-2 flex-wrap text-[11px]" style={{ color:"var(--ink-soft)" }}>
                <span className="font-semibold" style={{ color:"var(--ink)" }}>Q{g.number}</span>
                <span>· {g.subject}</span><span>· {g.year}</span>{(qTimes[g.id] || 0) >= 1 && <span>· ⏱ {fmtDur(qTimes[g.id])}</span>}
                {g.answered ? (
                  g.correct ? <span className="px-2 py-0.5 rounded-full" style={{ background:"var(--correct-soft)", color:"var(--correct)" }}>Correct</span>
                  : <span className="px-2 py-0.5 rounded-full" style={{ background:"var(--wrong-soft)", color:"var(--wrong)" }}>Incorrect</span>
                ) : <span className="px-2 py-0.5 rounded-full" style={{ background:"var(--paper)" }}>Unanswered</span>}
                <button onClick={()=>setEditingQ(questions.find(x=>x.id===g.id))} className="ml-auto flex items-center gap-1 px-2 py-0.5 rounded-full hover:opacity-80" style={{ border:"1px solid var(--rule)" }}>
                  <Icon name="pencil" size={10} /> Fix
                </button>
              </div>
              {g.passage && (
                <div className="rounded-lg p-3 mb-2 text-[12.5px] leading-relaxed" style={{ background:"var(--paper)", color:"var(--ink-soft)" }}>
                  <MathText text={g.passage} />
                </div>
              )}
              <PageImageViewer question={g} bank={state.bank} />
              <div className="text-sm mb-2 serif"><MathText text={g.questionText} /></div>
              <div className="text-xs space-y-1">
                <div style={{ color:"var(--ink-soft)" }}>Your answer: <span className="font-medium" style={{ color: g.answered ? (g.correct?"var(--correct)":"var(--wrong)") : "var(--ink-soft)" }}>{g.selected ? `${g.selected}. ${g.options.find(o=>o.label===g.selected)?.text||""}` : "—"}</span></div>
                {!g.correct && <div style={{ color:"var(--ink-soft)" }}>Correct answer: <span className="font-medium" style={{ color:"var(--correct)" }}>{g.correctOption}. {g.options.find(o=>o.label===g.correctOption)?.text}</span></div>}
              </div>
              {g.explanation && (
                <details className="mt-2">
                  <summary className="text-xs font-medium cursor-pointer" style={{ color:"var(--gold)" }}>Explanation</summary>
                  <div className="text-xs mt-1.5" style={{ color:"var(--ink-soft)" }}><MathText text={g.explanation} /></div>
                </details>
              )}
            </div>
          ))}
        </div>
      </div>

      {editingQ && (
        <QuestionEditor question={editingQ}
          onClose={()=>setEditingQ(null)}
          onSave={(u)=>{ applyQuestionEdit(setState, u); setEdits(e=>({ ...e, [u.id]: u })); setEditingQ(null); push("Question updated", { tone:"save" }); }} />
      )}

      <div className="flex flex-col sm:flex-row gap-2.5 mt-6">
        {missed.length > 0 && (
          <button onClick={retryMissed} className="sm:flex-1 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap" style={{ background:"var(--gold)", color:"#fff" }}>
            <Icon name="target" size={14} /> Retry {missed.length} missed
          </button>
        )}
        <button onClick={retake} className="sm:flex-1 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap" style={{ background:"var(--ink)", color:"var(--paper)" }}>
          <Icon name="repeat" size={14} /> Retake test
        </button>
        <button onClick={newConfig} className="sm:flex-1 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap" style={{ border:"1px solid var(--rule)" }}>
          <Icon name="sliders-horizontal" size={14} /> Configure new test
        </button>
        <button onClick={newUpload} className="sm:flex-1 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap" style={{ border:"1px solid var(--rule)" }}>
          <Icon name="upload" size={14} /> Upload another PDF
        </button>
      </div>
    </div>
  );
}

/* ============================== APP ============================== */

const isStandalone = () => window.navigator.standalone === true || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);

/* A bar across the top, like the "Open in the GitHub app" one. On Android /
   desktop Chrome the browser hands us an install prompt (captured early in the
   page head) and the button installs the app right there. iPhones don't
   allow that, so there it just says where to tap. */
function InstallBanner({ hide }){
  const KEY = "omnicbt_install_banner_until";
  const [evt, setEvt] = useState(() => window.__installEvent || null);
  const [installed, setInstalled] = useState(() => isStandalone());
  const [until, setUntil] = useState(() => { try{ return Number(localStorage.getItem(KEY) || 0); }catch(e){ return 0; } });
  const [waited, setWaited] = useState(false);
  const ua = navigator.userAgent;
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /android/i.test(ua);
  useEffect(()=>{
    const onReady = () => setEvt(window.__installEvent || null);
    const onDone = () => { setInstalled(true); setEvt(null); };
    window.addEventListener("omnicbt-installable", onReady);
    window.addEventListener("appinstalled", onDone);
    const t = setTimeout(() => setWaited(true), 4000);
    return () => { window.removeEventListener("omnicbt-installable", onReady); window.removeEventListener("appinstalled", onDone); clearTimeout(t); };
  }, []);
  if(hide || installed || Date.now() < until) return null;
  // Android: wait a few seconds for the browser's install prompt; if it never
  // comes, still say where the menu option is.
  const showManualAndroid = isAndroid && !evt && waited;
  if(!evt && !isIOS && !showManualAndroid) return null;
  const dismiss = () => { const t = Date.now() + 7 * 86400000; try{ localStorage.setItem(KEY, String(t)); }catch(e){} setUntil(t); };
  const install = async () => {
    if(!evt) return;
    try{ evt.prompt(); const choice = await evt.userChoice; if(choice && choice.outcome === "accepted") setInstalled(true); }catch(e){ /* user closed it */ }
    window.__installEvent = null; setEvt(null);
  };
  const line = evt ? "Install the app — opens fast and works offline"
    : isIOS ? "Tap Share, then “Add to Home Screen”"
    : "Open the browser menu (⋮) and tap “Install app”";
  return (
    <div className="flex items-center gap-3 px-4 py-3" style={{ background:"var(--ink)", color:"var(--paper)" }} role="region" aria-label="Install the app">
      <img src="icon-192.png" alt="" width="40" height="40" className="rounded-xl shrink-0" style={{ width:40, height:40 }} />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-[15px] leading-tight">OmniCBT</div>
        <div className="text-[12px] leading-snug" style={{ opacity:0.75 }}>{line}</div>
      </div>
      {evt && <button onClick={install} className="px-4 py-2 rounded-full text-sm font-bold shrink-0" style={{ background:"var(--paper)", color:"var(--ink)" }}>Install</button>}
      <button onClick={dismiss} aria-label="Dismiss" className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ opacity:0.7 }}><Icon name="x" size={16} /></button>
    </div>
  );
}

function App(){
  const [state, setState] = useState(()=> {
    const loaded = loadState() || defaultState();
    // Migrate any model name from an older version of this app that a
    // provider has since retired, so a stale save never silently fails.
    // Only models that are genuinely gone. (2.5 used to be listed here, which
    // quietly replaced a model you'd chosen every time the app started.)
    const RETIRED_MODELS = { "gemini-1.5-flash":"gemini-3.6-flash", "gemini-1.5-pro":"gemini-3.6-flash" };
    if(RETIRED_MODELS[loaded.model]) loaded.model = RETIRED_MODELS[loaded.model];
    return loaded;
  });
  const [hydrated, setHydrated] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showResume, setShowResume] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [view, setView] = useState("home");          // home | library | progress
  const [preset, setPreset] = useState(null);        // pre-filled test setup (e.g. "practise this weak topic")
  const [presetNonce, setPresetNonce] = useState(0);
  const [job, setJob] = useState(null);                 // the PDF being read (or just finished) — lives here so it survives switching screens
  const jobRef = useRef({ running:false, cancelled:false });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [autosaveTick, setAutosaveTick] = useState(false);
  const { toasts, push } = useToasts();
  const initialized = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const prevBanksRef = useRef(new Map());

  // apply theme on mount
  useEffect(()=>{
    const theme = state.theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", theme);
  }, []);

  // resume detection on first mount
  useEffect(()=>{
    if(!initialized.current){
      initialized.current = true;
      if(state.activeTest && state.activeTest.status === "IN_PROGRESS"){
        setShowResume(true);
      }
    }
  }, []);

  // Load papers from IndexedDB. Anything an older version left in
  // localStorage (saved papers, the current bank) is moved across first, so
  // nothing is lost in the upgrade.
  useEffect(()=>{
    let cancelled = false;
    (async ()=>{
      try{
        await openDB();
        window.__idbOk = true;
        const stored = await idbGetAllBanks();
        const legacy = stateRef.current.savedBanks || [];
        const byId = new Map();
        [...stored, ...legacy].forEach(e => { if(e && e.id) byId.set(e.id, e); });
        for(const e of legacy){
          if(!stored.some(x => x.id === e.id)) await idbPutBank(e);
        }
        let currentBank = await idbGetKV("currentBank");
        const legacyBank = stateRef.current.bank;
        if(!currentBank && legacyBank){ currentBank = legacyBank; await idbSetKV("currentBank", legacyBank); }
        const storedStats = await idbGetKV("qstats");
        const merged = [...byId.values()].sort((a,b)=>(b.savedAt||0)-(a.savedAt||0));
        prevBanksRef.current = new Map(merged.map(e => [e.id, e]));
        if(!cancelled) setState(s => ({ ...s, savedBanks: merged, bank: currentBank || s.bank || null, qstats: storedStats || s.qstats || {} }));
      }catch(err){
        console.error("IndexedDB unavailable — keeping papers in localStorage instead.", err);
        window.__idbOk = false;
      }
      if(!cancelled) setHydrated(true);
    })();
    return ()=>{ cancelled = true; };
  }, []);

  // Write changed/removed papers to IndexedDB (only the ones that changed).
  useEffect(()=>{
    if(!hydrated || !window.__idbOk) return;
    const prev = prevBanksRef.current;
    const next = new Map();
    (state.savedBanks || []).forEach(e => {
      next.set(e.id, e);
      if(prev.get(e.id) !== e) idbPutBank(e).catch(err => console.error("Couldn't save paper", err));
    });
    prev.forEach((_, id) => { if(!next.has(id)) idbDeleteBank(id).catch(err => console.error("Couldn't remove paper", err)); });
    prevBanksRef.current = next;
  }, [state.savedBanks, hydrated]);
  useEffect(()=>{
    if(!hydrated || !window.__idbOk) return;
    idbSetKV("currentBank", state.bank || null).catch(err => console.error("Couldn't save current bank", err));
  }, [state.bank, hydrated]);

  useEffect(()=>{
    if(!hydrated || !window.__idbOk) return;
    idbSetKV("qstats", state.qstats || {}).catch(err => console.error("Couldn't save progress", err));
  }, [state.qstats, hydrated]);

  // persist the light state on every change (real-time autosave)
  useEffect(()=>{
    if(!hydrated) return;
    saveState(state);
    setAutosaveTick(t=>!t);
  }, [state, hydrated]);

  const finishTest = useCallback(()=>{
    const t = stateRef.current.activeTest;
    if(!t) return;
    const elapsedTotal = Math.round(t.mode === "exam" ? Math.max(0, t.config.timerMins*60 - t.remainingSeconds) : (t.elapsedSeconds || 0));
    const graded = t.questions.filter(q=>q.correctOption===t.answers[q.id]).length;
    const paper = stateRef.current.bank ? stateRef.current.bank.title : undefined;
    const historyEntry = {
      id: t.id, date: Date.now(), mode: t.mode, total: t.questions.length, correct: graded,
      pct: t.questions.length ? Math.round(graded/t.questions.length*100) : 0,
      subjects: t.config.subjects, years: t.config.years, timeTaken: elapsedTotal, paper
    };
    setLastResult({ questions: t.questions, answers: t.answers, flagged: t.flagged, mode: t.mode, config: t.config, elapsedTotal, qTimes: t.qTimes || {} });
    // If this fires twice (timer runs out while "Submit" is clicked) the
    // second call finds the test already gone and adds nothing.
    setState(s => s.activeTest ? {
      ...s, activeTest: null,
      qstats: recordTestStats(s.qstats || {}, s.activeTest),
      history: [historyEntry, ...(s.history || [])].slice(0,50)
    } : s);
  }, []);

  const startJob = async (file) => {
    if(jobRef.current.running) return;
    const st = stateRef.current;
    jobRef.current = { running:true, cancelled:false };
    const fileName = file.name;
    setJob({ status:"running", fileName, stage:"Starting…", done:0, total:0 });
    try{
      const { bank, summary } = await runExtraction(file, {
        settings: { provider: st.provider, apiKey: st.apiKey, model: st.model, pagesPerRequest: st.pagesPerRequest, slowMode: st.slowMode, readMode: st.readMode, sendPageImages: st.sendPageImages },
        update: (patch) => setJob(j => (j && j.status === "running") ? { ...j, ...patch } : j),
        isCancelled: () => jobRef.current.cancelled
      });
      // Only jump straight into the new paper if you're sitting on the upload
      // screen waiting for it — never yank you out of something else.
      const cur = stateRef.current;
      const openNow = !cur.bank && !cur.activeTest && viewRef.current === "home";
      setState(s => ({ ...s, savedBanks: saveBankToHistory(s.savedBanks, bank, fileName, bank.savedId), bank: openNow ? bank : s.bank }));
      setJob({ status:"done", fileName, title: bank.title, savedId: bank.savedId, summary, openedAlready: openNow });
      push(`“${bank.title}” is ready — ${summary.count} question${summary.count === 1 ? "" : "s"}`, { tone:"save", duration: 6000 });
    }catch(e){
      if(e.cancelled){ setJob(null); push("Cancelled"); }
      else{
        console.error(e);
        setJob({ status:"error", fileName, message: e.message || "Extraction failed. Check your API key and try again." });
      }
    }finally{ jobRef.current.running = false; }
  };
  const cancelJob = () => { jobRef.current.cancelled = true; };

  // keep the screen awake and warn before closing the tab while a PDF is being read
  const jobRunning = !!job && job.status === "running";
  useEffect(()=>{
    if(!jobRunning) return;
    let lock = null;
    const getLock = async () => { lock = await requestWakeLock(); };
    getLock();
    const onVis = () => { if(document.visibilityState === "visible") getLock(); };
    const onUnload = (e) => { e.preventDefault(); e.returnValue = ""; };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("beforeunload", onUnload);
      if(lock) lock.release().catch(()=>{});
    };
  }, [jobRunning]);

  const studyPaper = (entry, presetArg) => {
    setState(s => ({ ...s, bank: { ...entry.bank, savedId: entry.id } }));
    setPreset(presetArg || null);
    setPresetNonce(n => n + 1);
    setLastResult(null);
    setView("home");
  };
  const goNav = (id) => { setLastResult(null); if(id === "home") setPreset(null); setView(id); };
  const openJob = () => {
    const entry = (stateRef.current.savedBanks || []).find(e => job && e.id === job.savedId);
    if(entry) studyPaper(entry);
    setJob(null);
  };
  const addNew = () => { setState(s => ({ ...s, bank: null })); setLastResult(null); setView("home"); };

  const resume = () => {
    // Time spent away from the app doesn't count against the student.
    setState(s => s.activeTest ? { ...s, activeTest: { ...s.activeTest, lastTickAt: Date.now(), paused: false } } : s);
    setShowResume(false);
  };
  const discard = () => { setState(s=>({ ...s, activeTest: null })); setShowResume(false); };

  if(!hydrated){
    return <div className="min-h-screen flex items-center justify-center text-sm" style={{ color:"var(--ink-soft)" }}>Loading OmniCBT…</div>;
  }

  let screen;
  if(state.activeTest && state.activeTest.status === "IN_PROGRESS" && !showResume){
    screen = <ExamScreen state={state} setState={setState} push={push} onFinish={finishTest} />;
  } else if(!state.activeTest && lastResult){
    screen = <ResultsScreen state={state} setState={setState} result={lastResult} push={push} onExit={()=>setLastResult(null)} />;
  } else if(!showResume && view === "library"){
    screen = <LibraryScreen state={state} setState={setState} push={push} onStudy={studyPaper} onAddNew={addNew} />;
  } else if(!showResume && view === "progress"){
    screen = <ProgressScreen state={state} onStudy={studyPaper} goHome={()=>goNav("home")} />;
  } else if(!showResume && state.bank){
    screen = <ConfiguratorScreen key={`${state.bank.savedId || "x"}:${presetNonce}`} state={state} setState={setState} push={push} preset={preset} />;
  } else if(!showResume){
    screen = <UploadScreen state={state} setState={setState} push={push} job={job} onStartJob={startJob} onCancelJob={cancelJob} />;
  } else {
    screen = <div className="max-w-2xl mx-auto px-5 py-24" />;
  }

  return (
    <div className="min-h-screen">
      <InstallBanner hide={!!state.activeTest} />
      <Header state={state} setState={setState} onOpenSettings={()=>setShowSettings(true)} autosaveTick={autosaveTick} view={lastResult ? "home" : view} onNav={goNav} />
      {job && !(job.status === "running" && screen.type === UploadScreen) && (
        <JobBanner job={job} onCancel={cancelJob} onOpen={openJob} onDismiss={()=>setJob(null)} />
      )}
      {screen}
      {showSettings && <SettingsModal state={state} setState={setState} onClose={()=>setShowSettings(false)} push={push} />}
      {showResume && state.activeTest && (
        <ResumeModal activeTest={state.activeTest} onResume={resume} onDiscard={discard} />
      )}
      <ToastStack toasts={toasts} />
      <footer className="max-w-6xl mx-auto px-5 py-10 text-center text-[11px]" style={{ color:"var(--ink-soft)" }}>
        {APP_NAME} runs entirely in your browser — your PDF and API key never leave this device except to reach your chosen AI provider.
      </footer>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
