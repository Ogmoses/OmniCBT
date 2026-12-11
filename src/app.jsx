const { useState, useEffect, useRef, useMemo, useCallback } = React;

/* ============================== CONSTANTS ============================== */

const STORAGE_KEY = "omnicbt_state_v1";
const APP_NAME = "OmniCBT";

const SYSTEM_PROMPT = `Extract every multiple-choice question from the past-question text below into this JSON schema:
{
  "title": "Document Title",
  "availableSubjects": ["Subject1", "Subject2"],
  "availableYears": ["2020", "2021"],
  "questions": [
    {
      "id": "q1",
      "year": "2021",
      "subject": "Physics",
      "section": "Section A",
      "passage": "Shared reading passage, comprehension text, or the full sentence containing an underlined word this question depends on — omit if self-contained.",
      "questionText": "Question text (math as LaTeX, e.g. $E=mc^2$)",
      "options": [{"label": "A", "text": "Option 1"}, {"label": "B", "text": "Option 2"}],
      "correctOption": "A",
      "explanation": "Step-by-step answer explanation.",
      "hasDiagram": false
    }
  ]
}
Rules:
- Ignore watermarks, "download more at ...", site URLs, and page numbers entirely — they are not questions and must never appear in your output. If an answer key exists, use it to determine correctOption; otherwise solve each question yourself.
- LaTeX formatting: every "$" you open MUST have a matching closing "$" — never leave one unclosed. Wrap ONLY the actual symbol/expression in "$...$" (e.g. "$x^2$", "$\\theta$", "$\\frac{3}{4}$") — never wrap a full sentence or explanatory prose inside "$...$", and never mix plain English words inside math delimiters. In "explanation" especially, keep math and prose clearly separate: short math spans in "$...$", ordinary sentences outside them.
- Currency and special symbols: write them as the actual character (₦, £, €, °, ×, ÷, ≤, ≥), never as an escape code like \\u20a6 — a backslash-u sequence in your output shows up as broken literal text. Nigerian past questions often have the Naira sign ₦ extracted as a plain "N" or "n" in front of an amount (e.g. "n 7,200" or "N12,500"); when a bare N/n clearly stands for money, write it as ₦.
- The source is often two-column: pages were reordered left-column-top-to-bottom then right-column-top-to-bottom before reaching you, but that reordering can still be imperfect. Use each question's own printed number as the source of truth for grouping its text and options together and for detecting any leftover misordering — never merge two different question numbers' content, and never invent a question number that doesn't appear in the text.
- A question must be understandable on its own: if it depends on a passage, an underlined word, or "the diagram below", copy that context into "passage" (text) or set "hasDiagram": true (a genuine visual figure/graph/circuit/picture only — never for comprehension or lexis-and-structure, those are text, always false for those).
- Keep subject and year names clean and identical every time this document is read in (e.g. always "English Language", never "ENGLISH LANGUAGE" sometimes and "English Language" other times) — you are only seeing one small slice of a larger document, and inconsistent naming across slices fragments one real subject into several.
- A page can contain the tail of one subject/year followed by a new heading followed by the next one's start — split at the real boundary, don't label a whole page with one heading.
- If a heading doesn't repeat on this slice, infer subject/year from context (topic, terminology, numbering continuing from before) rather than leaving it blank. If genuinely undeterminable, use exactly "Unknown" (never "Not Specified"/"N/A"/similar).
- Output ONLY the JSON object — no markdown fences, no commentary.`;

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
  const { savedBanks, bank, ...light } = state;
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
    pagesPerRequest: 2, slowMode: false, sendPageImages: false,
    theme: "light",
    bank: null,
    savedBanks: [],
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
    const swap = (list) => (list || []).map(x => x.id === updated.id ? updated : x);
    const bank = s.bank ? refreshBankMeta({ ...s.bank, questions: swap(s.bank.questions) }) : s.bank;
    const savedBanks = (s.savedBanks || []).map(e => (bank && bank.savedId && e.id === bank.savedId) ? { ...e, bank: { ...bank } } : e);
    const activeTest = s.activeTest ? { ...s.activeTest, questions: swap(s.activeTest.questions) } : s.activeTest;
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
  if(!q.year || q.year === "Unknown") issues.push("Year unknown");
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
  if(!question.hasDiagram) return null;
  const pageNums = question.sourcePages || [];
  const images = pageNums.map(n => bank?.pageThumbs?.[n]).filter(Boolean);
  if(images.length === 0) return null;
  return (
    <div className="mb-5">
      <button onClick={()=>setOpen(v=>!v)}
        className="text-xs font-semibold flex items-center gap-1.5 px-3 py-1.5 rounded-full transition hover:opacity-80"
        style={{ border:"1px solid var(--rule)", color:"var(--ink-soft)" }}>
        <Icon name="image" size={13} />
        {open ? "Hide diagram" : "View diagram"}
      </button>
      {open && (
        <div className="mt-3 space-y-2 rounded-xl p-2 scrollthin overflow-x-auto flex gap-2" style={{ border:"1px solid var(--rule)", background:"var(--paper)" }}>
          {images.map((src,i)=>(
            <img key={i} src={src} alt={`Original page ${pageNums[i]}`} className="rounded-lg max-h-[420px] shrink-0" style={{ border:"1px solid var(--rule)" }} />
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

async function callOpenAI({ apiKey, model, pages, sendImages }){
  const content = [
    { type:"text", text: "Extract all questions from the following past-question page(s) into the JSON schema described in the system prompt:\n\n" + pages.map(p=>`--- Page ${p.pageNumber} ---\n${p.text}`).join("\n\n") }
  ];
  if(sendImages) pages.forEach(p => { if(p.image) content.push({ type:"image_url", image_url:{ url: p.image } }); });
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method:"POST",
    headers:{ "Content-Type":"application/json", "Authorization":`Bearer ${apiKey}` },
    body: JSON.stringify({
      model: model || "gpt-4o-mini",
      response_format: { type:"json_object" },
      messages:[
        { role:"system", content: SYSTEM_PROMPT },
        { role:"user", content }
      ],
      max_tokens: 16000
    })
  });
  if(!res.ok){
    const errText = await res.text().catch(()=> "");
    const err = new Error(`OpenAI API error (${res.status}): ${errText.slice(0,300)}`);
    err.status = res.status;
    err.retryAfter = res.headers.get("retry-after");
    throw err;
  }
  const data = await res.json();
  // A model that runs low on its own output budget can wrap up cleanly with
  // valid-but-incomplete JSON instead of erroring — invisible unless we
  // check for it explicitly. OpenAI flags this via finish_reason.
  if(data?.choices?.[0]?.finish_reason === "length"){
    throw new Error("Response was cut off before finishing (ran out of output space) — try a smaller \"pages read at once\" setting.");
  }
  const text = data?.choices?.[0]?.message?.content;
  if(!text) throw new Error("No content returned from OpenAI.");
  return text;
}

async function callGemini({ apiKey, model, pages, sendImages }){
  const m = model || "gemini-3.6-flash";
  const parts = [
    { text: SYSTEM_PROMPT + "\n\nPage text:\n\n" + pages.map(p=>`--- Page ${p.pageNumber} ---\n${p.text}`).join("\n\n") }
  ];
  if(sendImages) pages.forEach(p => { if(p.image) parts.push({ inline_data: { mime_type: "image/jpeg", data: p.image.split(",")[1] } }); });
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`, {
    method:"POST",
    headers:{ "Content-Type":"application/json" },
    body: JSON.stringify({
      contents:[{ role:"user", parts }],
      generationConfig:{ response_mime_type:"application/json", maxOutputTokens: 16000 }
    })
  });
  if(!res.ok){
    const errText = await res.text().catch(()=> "");
    const err = new Error(`Gemini API error (${res.status}): ${errText.slice(0,300)}`);
    err.status = res.status;
    err.retryAfter = res.headers.get("retry-after");
    throw err;
  }
  const data = await res.json();
  // Same silent-truncation risk as OpenAI — Gemini flags it via
  // finishReason on the candidate instead of failing outright.
  if(data?.candidates?.[0]?.finishReason === "MAX_TOKENS"){
    throw new Error("Response was cut off before finishing (ran out of output space) — try a smaller \"pages read at once\" setting.");
  }
  const text = data?.candidates?.[0]?.content?.parts?.map(p=>p.text).join("");
  if(!text) throw new Error("No content returned from Gemini.");
  return text;
}

async function callAnthropic({ apiKey, model, pages, sendImages }){
  const userContent = [
    { type:"text", text: "Extract all questions from the following past-question page(s) into the JSON schema described in the system prompt:\n\n" + pages.map(p=>`--- Page ${p.pageNumber} ---\n${p.text}`).join("\n\n") }
  ];
  if(sendImages) pages.forEach(p => { if(p.image) userContent.push({ type:"image", source:{ type:"base64", media_type:"image/jpeg", data: p.image.split(",")[1] } }); });
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method:"POST",
    headers:{
      "Content-Type":"application/json",
      "x-api-key": apiKey,
      "anthropic-version":"2023-06-01",
      "anthropic-dangerous-direct-browser-access":"true"
    },
    body: JSON.stringify({
      model: model || "claude-sonnet-4-6",
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      messages:[ { role:"user", content: userContent } ]
    })
  });
  if(!res.ok){
    const errText = await res.text().catch(()=> "");
    const err = new Error(`Claude API error (${res.status}): ${errText.slice(0,300)}`);
    err.status = res.status;
    err.retryAfter = res.headers.get("retry-after");
    throw err;
  }
  const data = await res.json();
  if(data?.stop_reason === "max_tokens"){
    throw new Error("Response was cut off before finishing (ran out of output space) — try a smaller \"pages read at once\" setting.");
  }
  const text = (data?.content || []).map(c=>c.text).filter(Boolean).join("");
  if(!text) throw new Error("No content returned from Claude.");
  return text;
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
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
    if(!res.ok) throw new Error(`Couldn't list Gemini models (${res.status}).`);
    const data = await res.json();
    return (data.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes("generateContent") && m.name.includes("gemini"))
      .map(m => m.name.replace(/^models\//, ""))
      .sort();
  }
}

function parseExtractedJSON(raw){
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^```json/i, "").replace(/^```/, "").replace(/```$/, "").trim();
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if(firstBrace >= 0 && lastBrace > firstBrace) cleaned = cleaned.slice(firstBrace, lastBrace+1);
  const parsed = JSON.parse(cleaned);
  if(!parsed.questions || !Array.isArray(parsed.questions)) throw new Error("Malformed response: missing questions array.");
  parsed.questions = parsed.questions.map((q,i)=>({ id: q.id || `q${i+1}`, ...q }));
  if(!parsed.availableSubjects) parsed.availableSubjects = [...new Set(parsed.questions.map(q=>q.subject).filter(Boolean))];
  if(!parsed.availableYears) parsed.availableYears = [...new Set(parsed.questions.map(q=>q.year).filter(Boolean))];
  return parsed;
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

/* Retry a flaky call before giving up. Rate-limit errors (429) get a real
   wait — often several seconds, using whatever the provider itself says to
   wait — since retrying instantly just hits the same wall again. Anything
   else gets a short pause, since it's more likely a one-off glitch. */
async function withRetry(fn, { retries = 2, baseDelayMs = 1500 } = {}){
  let lastErr;
  for(let attempt=0; attempt <= retries; attempt++){
    try{ return await fn(); }
    catch(e){
      lastErr = e;
      if(attempt < retries){
        const isRateLimit = e.status === 429;
        const serverWait = Number(e.retryAfter) * 1000;
        const wait = isRateLimit
          ? (serverWait > 0 ? serverWait : baseDelayMs * Math.pow(2, attempt + 1))
          : baseDelayMs;
        await new Promise(r => setTimeout(r, wait));
      }
    }
  }
  throw lastErr;
}

/* pdf.js hands back text items in whatever order they sit in the PDF's raw
   content stream — for a two-column exam layout, that's often literally
   "left-column question 1, then right-column question 10, then left-column
   question 2..." interleaved. Naively joining that scrambles the numbering
   the AI is trying to read (and is almost certainly why some questions were
   getting dropped in text-only mode). This buckets items into a left/right
   column by their actual x position, then reads each column top-to-bottom
   on its own, which is what a person actually does with a two-column page. */
function readingOrderText(textContent, pageWidth){
  const items = (textContent.items || [])
    .filter(it => it.str && it.str.trim())
    .map(it => ({ str: it.str, x: it.transform ? it.transform[4] : 0, y: it.transform ? it.transform[5] : 0 }));
  if(items.length === 0) return "";
  const mid = pageWidth / 2;
  const left = items.filter(it => it.x < mid);
  const right = items.filter(it => it.x >= mid);
  // If almost everything is on one side, this isn't really a two-column
  // page — just read it as one column in its natural top-to-bottom order.
  if(left.length < items.length * 0.15 || right.length < items.length * 0.15){
    return cleanExtractedText(items.slice().sort((a,b) => (b.y - a.y) || (a.x - b.x)).map(it=>it.str).join(" "));
  }
  const readTopToBottom = (arr) => arr.slice().sort((a,b) => (b.y - a.y) || (a.x - b.x)).map(it=>it.str).join(" ");
  return cleanExtractedText([readTopToBottom(left), readTopToBottom(right)].filter(Boolean).join(" "));
}

/* Word/MathType-generated PDFs (very common source for these compiled
   past-question documents) often embed a hidden duplicate copy of an
   equation's text right next to the visible one — e.g. the page literally
   contains "log102=0.3010log102=0.3010" for one expression. Left in, this
   garbles math/physics/chemistry content specifically (while plain text
   subjects like English stay clean), confuses the AI, and was very likely
   why entire subjects were failing to extract. This strips the invisible
   markup characters that cause the two copies to not quite byte-match, then
   collapses any exact run that repeats itself back-to-back. */
function cleanExtractedText(text){
  if(!text) return text;
  let cleaned = text.replace(/[\u00AD\u200B\u200C\u200D\u2060\u2061\u2062\u2063\u2064\uFEFF]/g, "");
  cleaned = cleaned.replace(/(.{3,120}?)\1+/g, "$1");
  return cleaned;
}

/* Render PDF pages to base64 JPEG images (and extract their text) using pdf.js.
   Skips the (slow) canvas rendering entirely when images won't be sent anyway. */
/* Fast pass: read every page's text only. No canvas rendering at all, which
   is what made a long document slow before — this is now the only thing
   that runs for the whole document, regardless of length. Keeps the pdf.js
   document open (`pdf`) so specific pages can be rendered later, on demand,
   without re-parsing the file from scratch. */
async function loadPdfPagesText(file, onProgress, maxPages = 200, renderImages = false){
  const arrayBuffer = await file.arrayBuffer();
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const total = Math.min(pdf.numPages, maxPages);
  const pages = [];
  for(let i=1;i<=total;i++){
    const page = await pdf.getPage(i);
    let text = "";
    try{
      const textContent = await page.getTextContent();
      const baseViewport = page.getViewport({ scale: 1 });
      text = readingOrderText(textContent, baseViewport.width);
    }catch(e){ /* best-effort */ }
    let image = null;
    if(renderImages){
      // Optional, off by default: renders and sends a full picture of every
      // page to the AI instead of just its text. Kept available because some
      // documents genuinely need it, but this is the slow, expensive path —
      // text-only has consistently proven both faster and more accurate for
      // typical typed past-question PDFs.
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width; canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      image = canvas.toDataURL("image/jpeg", 0.75);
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

function Header({ state, setState, onOpenSettings, autosaveTick }){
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
    </header>
  );
}

/* ============================== SETTINGS MODAL ============================== */

const modalStack = [];
function Modal({ children, onClose, wide }){
  const idRef = useRef({});
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(()=>{
    const me = idRef.current;
    modalStack.push(me);
    const onKey = (e) => {
      // Only the top-most modal reacts, so Escape in an editor opened from
      // a list closes just the editor.
      if(e.key === "Escape" && modalStack[modalStack.length-1] === me && closeRef.current) closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return ()=>{
      window.removeEventListener("keydown", onKey);
      const i = modalStack.indexOf(me);
      if(i >= 0) modalStack.splice(i, 1);
    };
  }, []);
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" style={{ background:"rgba(15,15,20,0.45)" }} onMouseDown={(e)=>{ if(e.target===e.currentTarget) onClose && onClose(); }}>
      <div role="dialog" aria-modal="true" className={`fade-up card rounded-2xl shadow-2xl w-full ${wide?"max-w-2xl":"max-w-md"} max-h-[88vh] overflow-y-auto scrollthin`}>
        {children}
      </div>
    </div>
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
      passage: String(q.passage || "").trim() ? q.passage : undefined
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
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [editingQ, setEditingQ] = useState(null);
  const rows = bank.questions.map((q, i) => ({ q, number: i + 1, issues: bankIssues(q) }));
  const issueCount = rows.filter(r => r.issues.length > 0).length;
  const needle = query.trim().toLowerCase();
  const shown = rows.filter(r =>
    (!onlyIssues || r.issues.length > 0) &&
    (!needle || `${r.q.questionText} ${r.q.subject} ${r.q.year}`.toLowerCase().includes(needle))
  );
  return (
    <Modal onClose={onClose} wide>
      <div className="p-6">
        <div className="flex items-center justify-between mb-1">
          <h3 className="serif text-lg font-semibold">Review questions</h3>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full flex items-center justify-center hover:opacity-70" style={{ border:"1px solid var(--rule)" }}><Icon name="x" size={14} /></button>
        </div>
        <p className="text-xs mb-4" style={{ color:"var(--ink-soft)" }}>AI can misread a question or pick a wrong answer. Check anything that looks off — fixes are saved with the paper.</p>
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search questions" aria-label="Search questions" className="flex-1 min-w-[160px] rounded-lg px-3 py-2 text-sm" style={inputStyle} />
          <button onClick={()=>setOnlyIssues(v=>!v)} className="text-xs font-medium px-3 py-2 rounded-lg"
            style={ onlyIssues ? { background:"var(--flag-soft)", color:"var(--flag)", border:"1px solid var(--flag)" } : { border:"1px solid var(--rule)" } }>
            Needs a look ({issueCount})
          </button>
        </div>
        <div className="space-y-2 max-h-[52vh] overflow-y-auto scrollthin pr-1">
          {shown.length === 0 && <div className="text-sm text-center py-8" style={{ color:"var(--ink-soft)" }}>Nothing matches.</div>}
          {shown.map(({ q, number, issues })=>(
            <div key={q.id} className="rounded-xl p-3 flex items-start gap-3" style={{ border:"1px solid var(--rule)" }}>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[11px] flex-wrap mb-1" style={{ color:"var(--ink-soft)" }}>
                  <span className="font-semibold" style={{ color:"var(--ink)" }}>Q{number}</span>
                  <span>· {q.subject}</span><span>· {q.year}</span>
                  <span>· Answer: <strong style={{ color:"var(--correct)" }}>{q.correctOption || "?"}</strong></span>
                  {issues.length > 0 && <span className="px-2 py-0.5 rounded-full" style={{ background:"var(--flag-soft)", color:"var(--flag)" }} title={issues.join(" · ")}>{issues[0]}{issues.length>1 ? ` +${issues.length-1}` : ""}</span>}
                </div>
                <div className="text-[13px] leading-snug line-clamp-2">{String(q.questionText || "").replace(/\$/g, "")}</div>
              </div>
              <button onClick={()=>setEditingQ(q)} className="text-xs font-semibold px-3 py-1.5 rounded-lg shrink-0 flex items-center gap-1.5" style={{ border:"1px solid var(--rule)" }}><Icon name="pencil" size={12} /> Edit</button>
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

/* ============================== SCREEN 2: UPLOAD ============================== */

function UploadScreen({ state, setState, push }){
  const [dragOver, setDragOver] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const inputRef = useRef(null);

  const startExtraction = async (file) => {
    if(!state.apiKey){ setError("Add your API key first (top right) — it's needed to read the PDF."); return; }
    setError(""); setProcessing(true);
    try{
      let sendImages = !!state.sendPageImages;
      setStage("Reading PDF pages...");
      let loaded = await loadPdfPagesText(file, (i,total)=> setStage(`Reading page ${i} of ${total}...`), 200, sendImages);
      // A scanned PDF has no text layer, so text extraction comes back
      // (nearly) empty. Fall back to sending the page images to the AI
      // instead of failing — all three providers here can read images.
      const totalChars = loaded.pages.reduce((n, p) => n + (p.text || "").replace(/\s/g, "").length, 0);
      if(!sendImages && totalChars < loaded.pages.length * 40){
        sendImages = true;
        setStage("Looks like a scanned PDF — reading the page images instead...");
        loaded = await loadPdfPagesText(file, (i,total)=> setStage(`Scanning page ${i} of ${total}...`), 200, true);
      }
      const { pdf, pages } = loaded;
      const groupSize = Math.max(1, sendImages ? Math.min(2, Number(state.pagesPerRequest) || 2) : (Number(state.pagesPerRequest) || 2));
      // Start a fresh request right at a detected "PHYSICS 1983"-style
      // section banner instead of blindly cutting every N pages — that was
      // exactly what could split a heading away from its own questions and
      // leave them mislabeled "Unknown".
      const groups = smartChunk(pages, groupSize);
      const skipped = [];

      // Free API keys have real, fairly tight per-minute limits — reading
      // several page-groups at once can blow straight through them. "Go
      // easy" mode reads one group at a time with real waits between
      // retries; otherwise a modest amount of overlap.
      const CONCURRENCY = state.slowMode ? 1 : 3;
      const settled = await runPool(groups, CONCURRENCY, async (group) => {
        return withRetry(async () => {
          const raw = state.provider === "openai"
            ? await callOpenAI({ apiKey: state.apiKey, model: state.model, pages: group, sendImages })
            : state.provider === "anthropic"
            ? await callAnthropic({ apiKey: state.apiKey, model: state.model, pages: group, sendImages })
            : await callGemini({ apiKey: state.apiKey, model: state.model, pages: group, sendImages });
          const parsed = parseExtractedJSON(raw);
          // Tag every question with the real page numbers it came from —
          // driven by our own grouping, not something we have to trust the
          // AI to report accurately — so the original page can be found
          // again later if (and only if) it's actually needed.
          const sourcePages = group.map(p => p.pageNumber);
          parsed.questions = parsed.questions.map(q => ({ ...q, sourcePages }));
          return parsed;
        }, { retries: 3, baseDelayMs: state.slowMode ? 3000 : 1500 });
      }, (done, total) => {
        setStage(total > 1 ? `Reading questions (${done} of ${total} parts done)...` : "Reading questions...");
      });

      const results = [];
      settled.forEach((s, g) => {
        if(s.ok){ results.push(s.value); }
        else{
          console.error(`Pages ${groups[g][0].pageNumber}-${groups[g][groups[g].length-1].pageNumber} failed:`, s.error);
          const pageRange = groups[g].length > 1
            ? `pages ${groups[g][0].pageNumber}–${groups[g][groups[g].length-1].pageNumber}`
            : `page ${groups[g][0].pageNumber}`;
          skipped.push({ range: pageRange, message: s.error?.message || "unknown problem" });
        }
      });

      if(results.length === 0){
        throw new Error(`Couldn't read any pages successfully. First problem: ${skipped[0]?.message || "unknown"}`);
      }
      setStage("Sorting questions by subject and year...");
      const bank = mergeBanks(results);

      // Second, much smaller pass: only now, only for questions that were
      // actually flagged as depending on a real diagram, go back and render
      // just those specific pages — never the whole document, and never a
      // page that reads like an answer key rather than a question. Capped
      // regardless of how many questions get flagged, since an over-eager
      // flag on a long document could otherwise balloon local storage.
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
      if(diagramPages.size > 0){
        setStage(`Capturing ${diagramPages.size} diagram${diagramPages.size>1?"s":""}...`);
        const pageList = [...diagramPages];
        await runPool(pageList, 3, async (pn) => {
          try{ pageThumbs[pn] = await renderPageThumb(pdf, pn); }catch(e){ console.error(`Couldn't render page ${pn}`, e); }
        });
      }
      bank.pageThumbs = pageThumbs;

      const savedId = uid();
      bank.savedId = savedId;
      setState(s=>({ ...s, bank, savedBanks: saveBankToHistory(s.savedBanks, bank, file.name, savedId) }));
      if(skipped.length > 0){
        // Show the real reason, not just which pages — a vague "had
        // trouble" was useless for actually diagnosing what went wrong, and
        // a toast that vanishes in a few seconds isn't much better. Once
        // more than a third of the document failed, this is very unlikely
        // to be "a few bad pages" — put the real error(s) on screen
        // permanently instead of hoping it gets caught in time.
        const failRate = skipped.length / groups.length;
        const uniqueMessages = [...new Set(skipped.map(s2 => s2.message))];
        if(failRate > 0.3){
          const detail = uniqueMessages.slice(0,3).map((m,i)=>`${i+1}. ${m}`).join("\n");
          setError(`${skipped.length} of ${groups.length} parts failed (${bank.questions.length} question${bank.questions.length===1?"":"s"} recovered from the rest). This is a systemic problem, not a few bad pages — the real error(s) seen:\n\n${detail}`);
        }else{
          push(`Found ${bank.questions.length} questions — ${skipped.length} of ${groups.length} parts failed: ${uniqueMessages[0]}`, { tone:"save", duration: 7000 });
        }
      }else{
        push(`Found ${bank.questions.length} questions`, { tone:"save" });
      }
    }catch(e){
      console.error(e);
      setError(e.message || "Extraction failed. Check your API key and try again.");
    }finally{
      setProcessing(false); setStage("");
    }
  };

  const onFile = (file) => {
    if(!file) return;
    if(file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")){
      setError("Please upload a .pdf file."); return;
    }
    startExtraction(file);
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
    setState(s=>({ ...s, savedBanks: (s.savedBanks || []).filter(e => e.id !== id) }));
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
          <div className="font-semibold text-[15px]">{stage}</div>
          <div className="text-xs mt-1.5" style={{ color:"var(--ink-soft)" }}>This can take a minute for longer documents</div>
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

function ConfiguratorScreen({ state, setState, push }){
  const bank = state.bank;
  const [subjects, setSubjects] = useState(["All"]);
  const [years, setYears] = useState(["All"]);
  const [mode, setMode] = useState("exam");
  const [count, setCount] = useState(10);
  const [timerMins, setTimerMins] = useState(10);
  const [showReview, setShowReview] = useState(false);

  const matched = useMemo(()=> filterQuestions(bank, subjects, years), [bank, subjects, years]);
  const maxCount = matched.length;

  useEffect(()=>{
    const n = Math.min(count, Math.max(1, maxCount));
    setCount(n);
    setTimerMins(Math.max(5, n * 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxCount]);

  const start = () => {
    if(maxCount === 0){ push("No questions match this filter"); return; }
    const chosen = shuffle(matched).slice(0, count);
    const activeTest = {
      id: uid(),
      status: "IN_PROGRESS",
      mode,
      config: { subjects, years, count, timerMins },
      questions: chosen,
      answers: {},
      flagged: [],
      currentIndex: 0,
      remainingSeconds: mode === "exam" ? timerMins * 60 : 0,
      elapsedSeconds: 0,
      lastTickAt: Date.now(),
      startedAt: Date.now(),
      submittedAt: null
    };
    setState(s=>({ ...s, activeTest }));
  };

  return (
    <div className="max-w-3xl mx-auto px-5 py-10 fade-up">
      <div className="card rounded-2xl p-6 mb-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="text-xs uppercase tracking-wide font-semibold" style={{ color:"var(--gold)" }}>Question bank ready</div>
            <h2 className="serif text-xl font-semibold mt-1">{bank.title}</h2>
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
        <div className="grid grid-cols-3 gap-3 mt-5">
          {[
            ["Total questions", bank.questions.length],
            ["Subjects", bank.availableSubjects.length],
            ["Years", bank.availableYears.length]
          ].map(([label,val])=>(
            <div key={label} className="rounded-xl px-4 py-3 text-center" style={{ background:"var(--paper)" }}>
              <div className="serif text-2xl font-semibold">{val}</div>
              <div className="text-[11px] mt-0.5" style={{ color:"var(--ink-soft)" }}>{label}</div>
            </div>
          ))}
        </div>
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
            onChange={e=>setCount(Number(e.target.value))} className="w-full accent-current" style={{ color:"var(--gold)" }} disabled={maxCount===0} />
          <div className="flex gap-1.5 mt-2 flex-wrap">
            {[5,10,20,50].filter(n=>n<=maxCount).map(n=>(
              <button key={n} onClick={()=>setCount(n)} className="px-2.5 py-1 rounded-full text-[11px]" style={{ border:"1px solid var(--rule)" }}>{n}</button>
            ))}
            {maxCount>0 && <button onClick={()=>setCount(maxCount)} className="px-2.5 py-1 rounded-full text-[11px]" style={{ border:"1px solid var(--rule)" }}>All ({maxCount})</button>}
          </div>
        </div>

        {mode === "exam" && (
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide mb-2 flex items-center justify-between" style={{ color:"var(--ink-soft)" }}>
              <span>Time limit</span><span className="mono" style={{ color:"var(--ink)" }}>{timerMins} min</span>
            </div>
            <input type="range" min={5} max={180} step={5} value={timerMins} onChange={e=>setTimerMins(Number(e.target.value))} className="w-full" />
          </div>
        )}

        <button onClick={start} disabled={maxCount===0}
          className="w-full py-3.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition hover:opacity-90 disabled:opacity-40"
          style={{ background:"var(--ink)", color:"var(--paper)" }}>
          <Icon name="play" size={15} /> Start CBT exam
        </button>
      {showReview && <BankReviewModal bank={bank} setState={setState} push={push} onClose={()=>setShowReview(false)} />}
      </div>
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
        if(t.mode === "exam"){
          const remaining = Math.max(0, (t.remainingSeconds || 0) - delta);
          return { ...s, activeTest: { ...t, remainingSeconds: remaining, lastTickAt: now } };
        }
        return { ...s, activeTest: { ...t, elapsedSeconds: (t.elapsedSeconds || 0) + delta, lastTickAt: now } };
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
    if(confirmFinish || editing) return;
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
          <div role="timer" aria-label="Time" className="flex items-center gap-1.5 mono text-sm font-semibold px-3 py-1.5 rounded-lg" style={{ color: timeCritical ? "var(--wrong)" : "var(--ink)", background:"var(--paper)" }}>
            <Icon name={test.mode==="exam"?"timer":"clock"} size={14} />
            {timeLabel}
          </div>
          <button onClick={()=>setConfirmFinish(true)} className="text-xs font-semibold px-3.5 py-1.5 rounded-full" style={{ background:"var(--wrong)", color:"#fff" }}>
            Finish
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_260px] gap-5">
        <div>
          <div className="card rounded-2xl p-6 sm:p-7">
            <div className="flex items-center gap-2 mb-4 flex-wrap">
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full" style={{ background:"var(--paper)", color:"var(--ink-soft)", border:"1px solid var(--rule)" }}>{q.subject}</span>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full" style={{ background:"var(--paper)", color:"var(--ink-soft)", border:"1px solid var(--rule)" }}>{q.year}</span>
              {q.section && <span className="text-[11px]" style={{ color:"var(--ink-soft)" }}>{q.section}</span>}
              {test.mode === "study" && (
                <button onClick={()=>setEditing(true)} className="ml-auto text-[11px] font-medium flex items-center gap-1 px-2.5 py-1 rounded-full hover:opacity-80" style={{ border:"1px solid var(--rule)", color:"var(--ink-soft)" }}>
                  <Icon name="pencil" size={11} /> Fix this question
                </button>
              )}
            </div>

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
                </summary>
                <div className="px-4 py-3.5 text-[14px] leading-relaxed" style={{ color:"var(--ink-soft)" }}>
                  <MathText text={q.explanation || "No explanation provided."} />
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
            <button onClick={()=>goto(test.currentIndex+1)} disabled={test.currentIndex===test.questions.length-1}
              className="px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-1.5 disabled:opacity-30" style={{ background:"var(--ink)", color:"var(--paper)" }}>
              Next <Icon name="chevron-right" size={15} />
            </button>
          </div>
        </div>

        <div>
          <NavPalette questions={test.questions} answers={test.answers} flagged={test.flagged} currentIndex={test.currentIndex} mode={test.mode} onJump={goto} />
          <div className="hidden lg:block text-[11px] mt-3 px-1 leading-relaxed" style={{ color:"var(--ink-soft)" }}>
            Shortcuts: <strong>A–E</strong> answer · <strong>←</strong> <strong>→</strong> move · <strong>F</strong> flag
          </div>
        </div>
      </div>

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
    const shuffled = shuffle(questions);
    setState(s=>({ ...s, activeTest: {
      id: uid(), status:"IN_PROGRESS", mode, config: result.config, questions: shuffled, answers:{}, flagged:[],
      currentIndex:0, remainingSeconds: mode==="exam" ? (result.config.timerMins*60) : 0, elapsedSeconds:0, lastTickAt: Date.now(), startedAt: Date.now(), submittedAt:null
    }}));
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
          <div className="col-span-3 pt-3 mt-1 flex items-center justify-center gap-1.5 text-xs" style={{ borderTop:"1px solid var(--rule)", color:"var(--ink-soft)" }}>
            <Icon name="clock" size={12} /> Time taken: {fmtTime(elapsedTotal)}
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
                <span>· {g.subject}</span><span>· {g.year}</span>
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

function App(){
  const [state, setState] = useState(()=> {
    const loaded = loadState() || defaultState();
    // Migrate any model name from an older version of this app that a
    // provider has since retired, so a stale save never silently fails.
    const RETIRED_MODELS = { "gemini-1.5-flash":"gemini-3.6-flash", "gemini-1.5-pro":"gemini-3.6-flash", "gemini-2.5-flash":"gemini-3.6-flash", "gemini-2.5-pro":"gemini-3.6-flash" };
    if(RETIRED_MODELS[loaded.model]) loaded.model = RETIRED_MODELS[loaded.model];
    return loaded;
  });
  const [hydrated, setHydrated] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showResume, setShowResume] = useState(false);
  const [lastResult, setLastResult] = useState(null);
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
        const merged = [...byId.values()].sort((a,b)=>(b.savedAt||0)-(a.savedAt||0));
        prevBanksRef.current = new Map(merged.map(e => [e.id, e]));
        if(!cancelled) setState(s => ({ ...s, savedBanks: merged, bank: currentBank || s.bank || null }));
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
    const historyEntry = {
      id: t.id, date: Date.now(), mode: t.mode, total: t.questions.length, correct: graded,
      pct: t.questions.length ? Math.round(graded/t.questions.length*100) : 0,
      subjects: t.config.subjects, years: t.config.years, timeTaken: elapsedTotal
    };
    setLastResult({ questions: t.questions, answers: t.answers, flagged: t.flagged, mode: t.mode, config: t.config, elapsedTotal });
    // If this fires twice (timer runs out while "Submit" is clicked) the
    // second call finds the test already gone and adds nothing.
    setState(s => s.activeTest ? { ...s, activeTest: null, history: [historyEntry, ...(s.history || [])].slice(0,50) } : s);
  }, []);

  const resume = () => {
    // Time spent away from the app doesn't count against the student.
    setState(s => s.activeTest ? { ...s, activeTest: { ...s.activeTest, lastTickAt: Date.now() } } : s);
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
  } else if(!showResume && state.bank){
    screen = <ConfiguratorScreen state={state} setState={setState} push={push} />;
  } else if(!showResume){
    screen = <UploadScreen state={state} setState={setState} push={push} />;
  } else {
    screen = <div className="max-w-2xl mx-auto px-5 py-24" />;
  }

  return (
    <div className="min-h-screen">
      <Header state={state} setState={setState} onOpenSettings={()=>setShowSettings(true)} autosaveTick={autosaveTick} />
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
