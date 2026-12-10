
let SAMPLE = "";
let PARAS = [];
const FONTS_URL = "https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Lexend:wght@400;500;600;700&family=Inter:wght@400;700&family=Nunito:wght@400;700&family=Open+Sans:wght@400;700&family=Literata:wght@400;700&family=Merriweather:wght@400;700&family=Lora:wght@400;700&family=Source+Serif+4:wght@400;700&family=JetBrains+Mono:wght@400;700&family=IBM+Plex+Mono:wght@400;700&family=Fira+Code:wght@400;700&family=Andika:wght@400;700&family=Comic+Neue:wght@400;700&display=swap";

const FONTS = {
  "Sans-serif": [
    ["Atkinson Hyperlegible", "'Atkinson Hyperlegible', sans-serif"],
    ["Lexend", "'Lexend', sans-serif"],
    ["Inter", "'Inter', sans-serif"],
    ["Nunito", "'Nunito', sans-serif"],
    ["Open Sans", "'Open Sans', sans-serif"],
  ],
  Serif: [
    ["Literata", "'Literata', serif"],
    ["Merriweather", "'Merriweather', serif"],
    ["Lora", "'Lora', serif"],
    ["Source Serif 4", "'Source Serif 4', serif"],
    ["Georgia", "Georgia, serif"],
    ["Times New Roman", "'Times New Roman', Times, serif"],
  ],
  "Dyslexia-friendly": [
    ["OpenDyslexic", "'OpenDyslexic', 'Comic Sans MS', sans-serif"],
    ["Andika", "'Andika', sans-serif"],
    ["Comic Neue", "'Comic Neue', 'Comic Sans MS', sans-serif"],
  ],
  Monospace: [
    ["JetBrains Mono", "'JetBrains Mono', monospace"],
    ["IBM Plex Mono", "'IBM Plex Mono', monospace"],
    ["Fira Code", "'Fira Code', monospace"],
    ["System monospace", "ui-monospace, Menlo, Consolas, monospace"],
  ],
};
const FONT_STACK = Object.fromEntries(Object.values(FONTS).flat());

const THEMES = [
  { id: "sand", name: "Summer Sand", bg: "#F3E3C3", text: "#2B2118", accent: "#B34A12" },
  { id: "mint", name: "Mint Water", bg: "#DCF2E7", text: "#10302A", accent: "#0B6B51" },
  { id: "paper", name: "Warm paper", bg: "#F8F1E4", text: "#33281E", accent: "#9C3F28" },
  { id: "light", name: "Clean light", bg: "#F6F7F9", text: "#14181F", accent: "#2646C8" },
  { id: "night", name: "Night", bg: "#14161C", text: "#F2F2EA", accent: "#FFD54A" },
  { id: "blue", name: "Soft blue", bg: "#DFEBFA", text: "#14243C", accent: "#1F5AA6" },
];

const DEFAULTS = {
  font: "Atkinson Hyperlegible",
  size: 20,
  lh: 1.7,
  ws: 0.05,
  theme: "light",
  useTheme: false, // false = the web page keeps its own colours; true = Lumicat recolours it
};
const CUSTOM_SEED = { bg: "#FFF8E7", text: "#222222", accent: "#C2410C" }; // starting colours of a new theme
const THEME_MAX = 20; // how many themes a reader can save
const NAME_MAX = 30; // longest theme name

/* ---------- what is remembered between sessions ----------
   ONLY the reader's name and their theme settings. Everything else (font, sizes, toggles, speed, voice...)
   starts from its default each time. Kept in the extension's own storage, which is the same on every site
   (a page's localStorage is not: it can differ per site, so a name saved on one site would be missing on the next). */
const STORE_KEY = "lumicat-v2";
const PERSISTED = ["name", "theme", "useTheme", "custom", "savedThemes"];
const extStore = (() => {
  try {
    const s = (globalThis.browser ?? globalThis.chrome)?.storage?.local;
    return s && typeof s.get === "function" ? s : null;
  } catch {
    return null;
  }
})();
const HEX = /^#[0-9a-f]{6}$/i;
const cleanColours = (c, fb) => ({ bg: HEX.test(c?.bg) ? c.bg : fb.bg, text: HEX.test(c?.text) ? c.text : fb.text, accent: HEX.test(c?.accent) ? c.accent : fb.accent });
const cleanName = (n) => String(n ?? "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
function cleanSaved(list) {
  const out = [], ids = new Set();
  for (const x of Array.isArray(list) ? list : []) {
    const name = cleanName(x?.name);
    if (!x || typeof x.id !== "string" || !/^u-[a-z0-9]{3,30}$/.test(x.id) || ids.has(x.id) || !name) continue;
    if (!HEX.test(x.bg) || !HEX.test(x.text) || !HEX.test(x.accent)) continue;
    ids.add(x.id);
    out.push({ id: x.id, name, bg: x.bg, text: x.text, accent: x.accent });
  }
  return out.slice(0, THEME_MAX);
}
/** Keeps only the allowed keys, each checked, so stale or odd stored data can never reach the UI. */
function cleanStored(raw) {
  const o = {};
  if (!raw || typeof raw !== "object") return o;
  if (typeof raw.name === "string") o.name = raw.name.slice(0, 40);
  if (typeof raw.theme === "string") o.theme = raw.theme;
  if (typeof raw.useTheme === "boolean") o.useTheme = raw.useTheme;
  if (raw.custom && typeof raw.custom === "object") o.custom = cleanColours(raw.custom, CUSTOM_SEED);
  o.savedThemes = cleanSaved(raw.savedThemes);
  return o;
}
async function loadSaved() {
  let raw, legacy = null;
  try {
    legacy = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
  } catch {}
  let ok = false;
  if (extStore) {
    try {
      raw = (await extStore.get(STORE_KEY))[STORE_KEY];
      ok = true;
    } catch {}
  }
  if (ok && !raw && legacy) {
    // first run after the upgrade: carry the name and theme over from the old per-site storage
    raw = legacy;
    try {
      await extStore.set({ [STORE_KEY]: cleanStored(legacy) });
    } catch {
      ok = false;
    }
  }
  if (ok) {
    try {
      localStorage.removeItem(STORE_KEY); // the old copy also held settings that are no longer remembered
    } catch {}
  }
  return cleanStored(extStore ? raw : legacy);
}
function writeStored(data) {
  if (extStore) {
    try {
      Promise.resolve(extStore.set({ [STORE_KEY]: data })).catch(() => {});
    } catch {}
  } else {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data)); // plain-page fallback (no extension storage)
    } catch {}
  }
}

/* ---------- colour helpers ---------- */
const toRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (r) => "#" + r.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => {
  const A = toRgb(a), B = toRgb(b);
  return toHex(A.map((v, i) => v * (1 - t) + B[i] * t));
};
const lum = (h) => {
  const [r, g, b] = toRgb(h).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/* ---------- text engine ---------- */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const words = (t) => t.split(/\s+/).filter(Boolean);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const ABBR = /(?:^|[^A-Za-z.])(?:mr|mrs|ms|dr|prof|sr|jr|vs|inc|ltd|fig|e\.g|i\.e)\.$/i;
function splitS(t) {
  t = String(t).replace(/\s+/g, " ").trim();
  const out = [];
  let start = 0;
  const re = /[.!?…]+["'”’)\]]*(?=\s|$)/g;
  let m;
  while ((m = re.exec(t))) {
    const end = m.index + m[0].length;
    if (!/[!?]/.test(m[0])) {
      const before = t.slice(Math.max(0, m.index - 12), m.index + 1);
      if (ABBR.test(before) || /(?:^|[\s(])[A-Z]\.$/.test(before)) continue;
      const nx = t.slice(end).match(/^\s*(\S)/);
      if (nx && /[a-z]/.test(nx[1])) continue;
    }
    out.push(t.slice(start, end).trim());
    start = end;
  }
  if (start < t.length) out.push(t.slice(start).trim());
  return out.filter(Boolean);
}

/* PLACEHOLDER: the 3 modes do not change the text yet. AI (Gemini) will plug in here later. */
const STOP = new Set(("which their there these those where while about would could should because between through that this with from have been were they them what when also into than then other some such more most only over each many much just like will your being does done make made very").split(" "));
function simplify(mode, text = SAMPLE) {
  return { sentences: splitS(text), bullets: false };
}

function simplifyAll(mode) {
  const groups = PARAS.map((p) => simplify(mode, p).sentences);
  return { sentences: groups.flat(), groups, bullets: false };
}

function syllables(w) {
  w = w.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length <= 3) return w ? 1 : 0;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  return (w.match(/[aeiouy]{1,2}/g) || [1]).length;
}
function grade(sentences) {
  const w = words(sentences.join(" "));
  if (!w.length) return 0;
  const syl = w.reduce((n, x) => n + syllables(x), 0);
  return Math.max(0, 0.39 * (w.length / sentences.length) + 11.8 * (syl / w.length) - 15.59);
}
function accuracy(orig, res) {
  const key = [...new Set(words(orig.toLowerCase()).map((x) => x.replace(/[^a-z]/g, "")).filter((x) => x.length > 4 && !STOP.has(x)))];
  const hay = res.toLowerCase();
  const hit = key.filter((k) => hay.includes(k.slice(0, 5))).length;
  return key.length ? Math.round((hit / key.length) * 100) : 0;
}

/* ---------- icons ---------- */
const P = {
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
  pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
  prev: '<path d="M18 5v14L8 12z" fill="currentColor"/><path d="M6 5v14"/>',
  next: '<path d="M6 5v14l10-7z" fill="currentColor"/><path d="M18 5v14"/>',
  home: '<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
  type: '<path d="M4 7V5h16v2M12 5v14M9 19h6"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
const icon = (n, s = 22) =>
  `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

const VIEWS = [
  ["dashboard", "Dashboard", "home"],
  ["simplify", "Simplify", "spark"],
  ["appearance", "Appearance", "type"],
  ["settings", "Settings", "sliders"],
];
const MODES = [
  [1, "Simplify Vocabulary", "Swaps jargon for plain English."],
  [2, "Structured Summary", "Short bullet points."],
  [3, "Explain Like I'm 5", "Maximum clarity."],
];
const LAYOUTS = [
  ["side", "Side by side"],
  ["stacked", "Stacked"],
  ["focus", "Focus column"],
];
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];

/* ---------- mount ---------- */
function mountLumicat(host, saved = {}) {
  const synth = window.speechSynthesis;

  const state = {
    view: "dashboard",
    name: "Carly",
    bionic: false,
    mode: 1,
    loading: false,
    res: { sentences: [], groups: [], bullets: false },
    speed: 1,
    tts: "idle",
    active: -1,
    custom: { ...CUSTOM_SEED },
    savedThemes: [],
    editId: null, // id of the saved theme being edited (null = making a new one)
    draftName: "",
    themeMsg: null, // { t: "ok" | "err", s } shown under the theme buttons
    confirmDel: null, // id of the saved theme waiting for "Delete?" confirmation
    layout: "stacked",
    voice: "",
    eye: false,
    focus: false,
    hover: true,
    scanned: false,
    pageStyle: true,
    block: true,
    ...DEFAULTS,
    ...saved,
  };
  // a saved theme that no longer exists (or an unknown id) falls back to the default theme
  if (state.theme !== "custom" && !THEMES.some((x) => x.id === state.theme) && !state.savedThemes.some((x) => x.id === state.theme)) state.theme = DEFAULTS.theme;
  state.loading = false;
  state.scanned = false;
  state.res = simplifyAll(state.mode);
  state.tts = "idle";
  state.active = -1;

  const persist = () => writeStored(Object.fromEntries(PERSISTED.map((k) => [k, state[k]])));

  host.innerHTML = `
    <div class="cr">
      <header class="top">
        <div class="mark" aria-label="Lumicat"><img src="icons/128.png" alt="" width="40" height="40" /></div>
        <div class="brand"><strong>Lumicat</strong><span class="where"></span></div>
        <nav class="tabs" aria-label="Views"></nav>
      </header>
      <main class="scroll"></main>
      <div class="toast" role="alert" hidden>
        <p><strong>Eye rest.</strong> Look at something 20 feet away for 20 seconds.</p>
        <button data-dismiss>Done</button>
      </div>
    </div>`;
  const root = host.querySelector(".cr");
  const tabs = root.querySelector(".tabs");
  const scroll = root.querySelector(".scroll");
  const toast = root.querySelector(".toast");
  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  };

  let styleTimer = 0;
  const stylePending = () => {
    clearTimeout(styleTimer);
    styleTimer = setTimeout(() => typeof pushStyle === "function" && pushStyle(), 120);
  };

  /* theme + typography */
  const pick = () => (state.theme === "custom" ? state.custom : THEMES.find((x) => x.id === state.theme) || state.savedThemes.find((x) => x.id === state.theme) || THEMES[0]);
  // with "Default theme" the panel itself uses the plain default look and the page is left alone
  const panelTheme = () => (state.useTheme ? pick() : THEMES.find((x) => x.id === DEFAULTS.theme));
  function applyTheme() {
    const t = panelTheme();
    const dark = lum(t.bg) < 0.4;
    const s = root.style;
    s.setProperty("--bg", t.bg);
    s.setProperty("--text", t.text);
    s.setProperty("--accent", t.accent);
    s.setProperty("--surface", dark ? mix(t.bg, "#ffffff", 0.07) : mix(t.bg, "#ffffff", 0.6));
    s.setProperty("--muted", mix(t.text, t.bg, 0.3));
    s.setProperty("--border", mix(t.text, t.bg, 0.8));
    s.setProperty("--soft", mix(t.accent, t.bg, 0.84));
    s.setProperty("--on-accent", lum(t.accent) > 0.4 ? "#14181F" : "#FFFFFF");
    stylePending();
  }
  function applyType() {
    const s = root.style;
    s.setProperty("--rf", FONT_STACK[state.font] || FONT_STACK[DEFAULTS.font]);
    s.setProperty("--rs", state.size + "px");
    s.setProperty("--rl", state.lh);
    s.setProperty("--rw", state.ws + "em");
    stylePending();
  }
  function applyFlags() {
    root.classList.toggle("focus", state.focus);
  }

  /* reader */
  const bionic = (s) =>
    esc(s).replace(/[A-Za-z][A-Za-z']*/g, (w) => {
      const n = Math.ceil(w.length / 2);
      return `<b>${w.slice(0, n)}</b>${w.slice(n)}`;
    });
  function reader(res, live) {
    const sp = res.sentences.map(
      (s, i) => `<span class="s${live && i === state.active ? " on" : ""}" data-i="${i}">${state.bionic ? bionic(s) : esc(s)}</span>`
    );
    const body = res.bullets ? `<ul>${sp.map((x) => `<li>${x}</li>`).join("")}</ul>` : `<p>${sp.join(" ")}</p>`;
    return `<div class="reader"${live ? " data-live" : ""}>${body}</div>`;
  }
  const pending = `<p class="pulse" role="status">Making this easier to read…</p>`;
  const current = () => (state.loading ? pending : reader(state.res, true));
  let orig = { sentences: [], bullets: false };
  const wordCount = () => words(state.res.sentences.join(" ")).length;

  const toggle = (key, label) =>
    `<button class="switch" role="switch" aria-checked="${state[key]}" aria-label="${label}" data-toggle="${key}"></button>`;

  /* views */
  function pageStatus() {
    if (!inFrame) return "";
    const n = PARAS.length;
    const msg = !state.scanned ? "Scanning this page…" : n ? `Found ${n} text block${n === 1 ? "" : "s"} on this page.` : "No readable text found on this page yet.";
    return `<p class="sub" role="status">${msg} <button class="link" data-rescan>Rescan page</button></p>`;
  }
  function dashboard() {
    const h = new Date().getHours();
    const greet = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    const n = wordCount();
    const min = n ? Math.max(1, Math.ceil(n / 200)) : 0;
    const focusLayout = state.layout === "focus";
    return `
      <section class="card">
        <h1 class="h1">${greet}, <span class="nm"><span class="mir"></span><input data-name maxlength="40" value="${esc(state.name)}" placeholder="Your name" aria-label="Your name" autocomplete="off" spellcheck="false" /></span>.</h1>
        <p class="sub">Ready to read?</p>
        ${pageStatus()}
        <div class="row">
          <div><div class="h3">Bionic reading</div><div class="sub">Bold word beginnings</div></div>
          ${toggle("bionic", "Bionic reading")}
        </div>
      </section>
      <section class="card">
        <button class="bigbtn fill" data-go="simplify"><span><span class="t">Simplify and check</span></span>${icon("arrow", 26)}</button>
        <button class="bigbtn" data-go="appearance"><span><span class="t">Appearance</span></span>${icon("arrow", 26)}</button>
      </section>
      <section class="card tts-card${focusLayout ? " narrow" : ""}">
        <div class="tts-row">
          <button class="round" data-tts="prev" aria-label="Previous sentence">${icon("prev")}</button>
          <button class="pill" data-tts="play"></button>
          <button class="round" data-tts="stop" aria-label="Stop"></button>
          <button class="round" data-tts="next" aria-label="Next sentence">${icon("next")}</button>
        </div>
        <div class="label">Playback speed</div>
        <div class="chips">${SPEEDS.map((s) => `<button class="chip" data-speed="${s}" aria-pressed="${s === state.speed}">${s}x</button>`).join("")}</div>
      </section>
      <section class="card time">
        <div class="sq">${icon("clock", 22)}</div>
        <div><div class="label">Estimated reading time</div><div class="rt"><span class="big">${min} min</span><span class="sub">${n} words at 200 wpm</span></div></div>
      </section>`;
  }

  function simplifyView() {
    const before = grade(orig.sentences);
    const after = grade(state.res.sentences);
    const acc = accuracy(SAMPLE, state.res.sentences.join(" "));
    const dim = state.loading ? " pulse" : "";
    return `
      <div><h1 class="title">Choose how much to simplify</h1><p class="sub" style="margin-top:8px">Pick a mode. The result appears right on the web page.</p></div>
      <div class="col" role="radiogroup" aria-label="Simplify mode" style="gap:14px">
        ${MODES.map(
          ([n, t, d]) => `<button class="mode" role="radio" aria-checked="${state.mode === n}" data-mode="${n}"><span class="label">Mode ${n}</span><span class="h3">${t}</span><span class="sub">${d}</span></button>`
        ).join("")}
      </div>
      ${pageStatus()}
      <button class="link" data-original>Show original page</button>
      <section class="card${dim}">
        <div class="label">AI accuracy score</div>
        <div class="score">${acc}%</div>
        <div class="bar" role="progressbar" aria-valuenow="${acc}" aria-valuemin="0" aria-valuemax="100"><div style="width:${acc}%"></div></div>
        <p class="note">Share of key ideas from the original that still appear. Demo estimate until Gemini is connected.</p>
      </section>
      <section class="card${dim}">
        <div class="label">Flesch-Kincaid grade level</div>
        <div class="grades"><span class="muted">${before.toFixed(1)}</span><span class="arrow">→</span><span class="acc">${after.toFixed(1)}</span></div>
        <p class="note">Before and after. A lower grade means easier reading.</p>
      </section>
      <section class="card">
        <div class="label">Preview</div>
        ${state.res.sentences.length || state.loading ? current() : `<p class="sub">Nothing to preview yet.</p>`}
      </section>`;
  }

  function appearanceView() {
    const t = state.theme;
    const swatch = (x) => `<span class="sw" style="background:linear-gradient(135deg, ${x.bg} 50%, ${x.accent} 50%)"></span>`;
    const opts = Object.entries(FONTS)
      .map(
        ([g, list]) =>
          `<optgroup label="${g}">${list.map(([n, st]) => `<option value="${n}" style="font-family:${st}"${n === state.font ? " selected" : ""}>${n}</option>`).join("")}</optgroup>`
      )
      .join("");
    const cu = state.custom;
    const editing = state.editId && state.savedThemes.find((x) => x.id === state.editId);
    const preset = THEMES.some((x) => x.id === t);
    const msg = state.themeMsg ? `<p class="note" role="${state.themeMsg.t === "err" ? "alert" : "status"}">${esc(state.themeMsg.s)}</p>` : "";
    const savedHtml = state.savedThemes.length
      ? `<div class="label">Saved themes</div><div class="saved">${state.savedThemes
          .map((x) =>
            state.confirmDel === x.id
              ? `<div class="srow"><span class="tn">Delete “${esc(x.name)}”?</span><button class="link" data-theme-delyes="${x.id}">Delete</button><button class="link" data-theme-delno>Keep</button></div>`
              : `<div class="srow"><button class="theme" data-theme="${x.id}" aria-pressed="${t === x.id}">${swatch(x)}<span class="tn">${esc(x.name)}</span></button><button class="link" data-theme-edit="${x.id}" aria-label="Edit ${esc(x.name)}">Edit</button><button class="link" data-theme-del="${x.id}" aria-label="Delete ${esc(x.name)}">Delete</button></div>`
          )
          .join("")}</div>`
      : "";
    return `
      <div><h1 class="title">Make it comfortable</h1><p class="sub" style="margin-top:8px">Changes apply everywhere, instantly.</p></div>
      <section class="card sticky"><div class="label">Live preview</div>${reader(state.res, false)}</section>
      <section class="card">
        <label class="h3" for="font">Font type</label>
        <select id="font" class="select" data-font style="font-family:${FONT_STACK[state.font]}">${opts}</select>
      </section>
      <section class="card">
        <div class="h3">Theme</div>
        <div class="seg" role="group" aria-label="Theme type">
          <button class="segbtn" data-tmode="default" aria-pressed="${!state.useTheme}">Default theme</button>
          <button class="segbtn" data-tmode="custom" aria-pressed="${state.useTheme}">Custom theme</button>
        </div>
        ${
          state.useTheme
            ? `<button class="pill wide" data-theme-act="reset">Reset to Original</button>`
            : `<button class="pill wide" data-theme-act="new">New Theme</button>`
        }
        ${msg}
        ${
          state.useTheme
            ? `<div class="themes">
          ${THEMES.map((x) => `<button class="theme" data-theme="${x.id}" aria-pressed="${t === x.id}">${swatch(x)}${x.name}</button>`).join("")}
          <button class="theme" data-theme="custom" aria-pressed="${t === "custom"}">${swatch(cu)}My colours</button>
        </div>
        ${savedHtml}
        ${
          t === "custom"
            ? `<div class="custom">
          <label>Background<input type="color" data-color="bg" value="${cu.bg}" /></label>
          <label>Text<input type="color" data-color="text" value="${cu.text}" /></label>
          <label>Accent<input type="color" data-color="accent" value="${cu.accent}" /></label>
        </div>
        <div class="tsave">
          ${editing ? `<p class="note">Editing “${esc(editing.name)}”. Changes show on the page right away.</p>` : ""}
          <label class="label" for="tname">${editing ? "Theme name" : "Name this theme to save it"}</label>
          <input id="tname" class="tname" data-tname maxlength="${NAME_MAX}" value="${esc(state.draftName)}" placeholder="e.g. Evening reading" autocomplete="off" spellcheck="false" />
          <div class="trow">
            <button class="pill" data-theme-save>${editing ? "Save changes" : "Save theme"}</button>
            ${editing ? `<button class="link" data-theme-cancel>Cancel</button>` : ""}
          </div>
        </div>`
            : preset
              ? `<button class="link" data-theme-copy>Customize these colours</button>`
              : ""
        }`
            : `<p class="note">The web page keeps its own colours and layout still apply. Choose Custom theme to recolour the page.</p>`
        }
      </section>
      <section class="card" style="gap:22px">
        ${slider("size", "Text size", 16, 30, 1, state.size + "px")}
        ${slider("lh", "Line spacing", 1.2, 2.4, 0.1, Number(state.lh).toFixed(1))}
        ${slider("ws", "Word spacing", 0, 0.6, 0.05, Number(state.ws).toFixed(2) + "em")}
      </section>
      <button class="pill wide" data-reset>Reset to default</button>`;
  }
  const slider = (k, label, min, max, step, shown) =>
    `<div class="slider"><div class="row"><label class="h3" for="r-${k}">${label}</label><span data-val="${k}">${shown}</span></div><input id="r-${k}" type="range" data-range="${k}" min="${min}" max="${max}" step="${step}" value="${state[k]}" /></div>`;

  function voices() {
    return synth ? synth.getVoices().filter((v) => /^en/i.test(v.lang)) : [];
  }
  function settingsView() {
    const vs = voices();
    return `
      <div><h1 class="title">Settings</h1></div>
      <section class="card">
        <div><div class="h3">Layout choices</div><p class="sub">How the original and simplified text sit on the web page. Changes apply right away.</p></div>
        ${pageStatus()}
        <div class="opts" role="radiogroup">
          ${LAYOUTS.map(([id, n]) => `<button class="opt" role="radio" aria-checked="${state.layout === id}" data-layout="${id}"><span class="dot"></span>${n}</button>`).join("")}
        </div>
      </section>
      <section class="card">
        <div><div class="h3">AI voice</div><p class="sub">Voices come from your browser.</p></div>
        ${
          vs.length
            ? `<select class="select" data-voice aria-label="AI voice">${vs.map((v) => `<option value="${esc(v.name)}"${v.name === state.voice ? " selected" : ""}>${esc(v.name)} (${esc(v.lang)})</option>`).join("")}</select>`
            : `<div class="empty">No voices found in this browser. The default will be used.</div>`
        }
      </section>
      <section class="card">
        <div class="row"><div><div class="h3">Eye rest notification</div><p class="sub">20-20-20 reminder after 60 minutes of reading</p></div>${toggle("eye", "Eye rest notification")}</div>
        ${state.eye ? `<button class="link" data-remind>Preview reminder</button>` : ""}
      </section>
      <section class="card">
        <div class="row"><div><div class="h3">Highlight sentence on hover</div><p class="sub">Highlights the sentence under your cursor on any page</p></div>${toggle("hover", "Highlight sentence on hover")}</div>
      </section>
      <section class="card">
        <div class="row"><div><div class="h3">Focused text highlighting</div><p class="sub">Highlights one sentence and dims the rest</p></div>${toggle("focus", "Focused text highlighting")}</div>
      </section>
      <section class="card">
        <div class="row"><div><div class="h3">Block ads and pop-ups</div><p class="sub">Hides ad banners and pop-up overlays on every site</p></div>${toggle("block", "Block ads and pop-ups")}</div>
      </section>
      <section class="card">
        <div class="row"><div><div class="h3">Apply changes to the browser</div><p class="sub">Master switch: turn off to undo every change on web pages, including ad blocking, bionic reading, focus and styling</p></div>${toggle("pageStyle", "Apply changes to the browser")}</div>
      </section>`;
  }

  /* render */
  function render() {
    const top = scroll.scrollTop;
    const body = { dashboard, simplify: simplifyView, appearance: appearanceView, settings: settingsView }[state.view]();
    const back = state.view === "dashboard" ? "" : `<button class="back" data-go="dashboard">${icon("arrow", 18).replace("<path", '<path transform="rotate(180 12 12)"')} Back to dashboard</button>`;
    scroll.innerHTML = `<div class="col${state.view === "settings" ? " narrow" : ""}">${back}${body}</div>`;
    scroll.scrollTop = top;
    root.querySelector(".where").textContent = VIEWS.find((v) => v[0] === state.view)[1];
    tabs.innerHTML = state.view !== "settings" ? `<button class="tab" data-go="settings">${icon("sliders", 20)}<span>Settings</span></button>` : "";
    sizeName();
    updateTts();
  }
  function sizeName() {
    const inp = scroll.querySelector("[data-name]");
    if (inp) inp.previousElementSibling.textContent = inp.value || inp.placeholder;
  }

  /* TTS */
  let token = 0;
  function updateTts() {
    const play = scroll.querySelector('[data-tts="play"]');
    if (!play) return;
    play.innerHTML = state.tts === "playing" ? `${icon("pause", 20)}Pause` : state.tts === "paused" ? `${icon("play", 20)}Resume` : `${icon("play", 20)}Play`;
    const stop = scroll.querySelector('[data-tts="stop"]');
    stop.innerHTML = icon("stop", 20);
    stop.disabled = state.tts === "idle";
  }
  function setActive(i, follow) {
    state.active = i;
    ask({ type: "active", i });
    scroll.querySelectorAll("[data-live] .s").forEach((el) => {
      const on = Number(el.dataset.i) === i;
      el.classList.toggle("on", on);
      if (on && follow) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }
  /* Where we are inside the sentence being read, so a speed change can carry on from the same word
     instead of going back to the start. Browsers cannot change the rate of speech that is already playing,
     so we stop and speak the rest of the sentence at the new rate. */
  let cur = null;
  function whereNow() {
    const c = cur;
    if (!c) return 0;
    if (c.hasB) return c.pos; // the voice reports word positions
    // some voices (e.g. Chrome's online ones) never report them: estimate from the time spent speaking (~15 characters/second at 1x)
    const ms = c.acc + (c.t0 ? performance.now() - c.t0 : 0);
    const p = Math.min(c.from + Math.floor((ms / 1000) * 15 * c.rate), c.full.length - 1);
    const sp = c.full.lastIndexOf(" ", p);
    return sp < 0 ? c.from : Math.max(c.from, sp + 1);
  }
  function speak(i, from = 0) {
    const list = state.res.sentences;
    if (!synth || i < 0 || i >= list.length) return stopTts();
    if (!pageApplied) sendCompare(true);
    const my = ++token;
    synth.cancel();
    const full = list[i];
    const c = (cur = { i, from, full, rate: state.speed, pos: from, hasB: false, t0: 0, acc: 0 });
    const u = new SpeechSynthesisUtterance(from > 0 ? full.slice(from) : full);
    u.rate = state.speed;
    u.onstart = () => { c.t0 = performance.now(); };
    u.onboundary = (e) => { c.hasB = true; c.pos = from + e.charIndex; };
    const v = voices().find((x) => x.name === state.voice);
    if (v) u.voice = v;
    u.onend = () => {
      if (my === token && state.tts === "playing") speak(i + 1);
    };
    u.onerror = () => {
      if (my === token && state.tts === "playing") stopTts();
    };
    state.tts = "playing";
    setActive(i, from === 0);
    updateTts();
    synth.speak(u);
  }
  function stopTts() {
    token++;
    if (synth) synth.cancel();
    state.tts = "idle";
    setActive(-1);
    updateTts();
  }
  function step(d) {
    const n = state.res.sentences.length;
    const i = Math.min(n - 1, Math.max(0, (state.active < 0 ? (d > 0 ? -1 : 1) : state.active) + d));
    if (state.tts === "idle") setActive(i, true);
    else speak(i);
  }


  /* page bridge */
  const inFrame = window.parent !== window;
  const ask = (msg) => {
    if (!inFrame) return;
    if (!state.pageStyle) {
      if (msg.type === "compare" || msg.type === "active") return;
      if (msg.type === "bionic" || msg.type === "focus" || msg.type === "hover") msg = { ...msg, on: false };
    }
    window.parent.postMessage({ cr: true, ...msg }, "*");
  };
  const setBlock = () => {
    try { (globalThis.browser ?? globalThis.chrome).storage.local.set({ "lumicat-block": state.pageStyle && state.block }).catch(() => {}); } catch {}
  };
  function syncPage() {
    if (!state.pageStyle) {
      pageApplied = false;
      ask({ type: "restore" });
      ask({ type: "style", off: true });
      ask({ type: "bionic", on: false });
      ask({ type: "focus", on: false });
      ask({ type: "hover", on: false });
    } else {
      ask({ type: "focus", on: state.focus });
      ask({ type: "hover", on: state.hover });
      ask({ type: "bionic", on: state.bionic });
      pushStyle();
    }
    setBlock();
  }
  let pageApplied = false;
  function sendCompare(open) {
    if (!PARAS.length || !state.pageStyle) return;
    if (open) pageApplied = true;
    const r = state.res;
    let n = 0;
    const wrap = (g, fn) => (r.bullets ? `<ul>${g.map((x) => `<li>${fn(x)}</li>`).join("")}</ul>` : g.map(fn).join(" "));
    const simp = r.groups.map((g) => wrap(g, (x) => `<span class="s" data-i="${n++}">${esc(x)}</span>`));
    const g = (k) => root.style.getPropertyValue(k);
    ask({
      type: "compare", open, layout: state.layout, focus: state.focus, orig: PARAS, simp,
      mode: MODES.find((m) => m[0] === state.mode)[1],
      font: FONT_STACK[state.font] || FONT_STACK[DEFAULTS.font], size: state.size, lh: state.lh, ws: state.ws,
      c: { bg: g("--bg"), text: g("--text"), accent: g("--accent"), surface: g("--surface"), muted: g("--muted"), border: g("--border"), soft: g("--soft"), onAccent: g("--on-accent") },
    });
  }
  function pushStyle() {
    sendCompare(false);
    if (!state.pageStyle) return ask({ type: "style", off: true });
    const t = state.useTheme ? pick() : null; // null: do not touch the page's own colours
    ask({ type: "style", fontsUrl: FONTS_URL, font: FONT_STACK[state.font] || FONT_STACK[DEFAULTS.font], size: state.size, lh: state.lh, ws: state.ws, ...(t ? { bg: t.bg, text: t.text, accent: t.accent } : {}) });
  }
  function setSource(d) {
    stopTts();
    state.scanned = true;
    SAMPLE = d.text || "";
    PARAS = d.paras || [];
    orig = { sentences: PARAS.flatMap(splitS), bullets: false };
    state.res = simplifyAll(state.mode);
    render();
    sendCompare(false);
  }
  const onMsg = (e) => {
    if (e.source !== window.parent || !e.data || e.data.cr !== true) return;
    if (e.data.type === "text") setSource(e.data);
  };
  window.addEventListener("message", onMsg);

  /* mode change */
  function pickMode(m) {
    stopTts();
    state.mode = m;
    state.loading = true;
    persist();
    render();
    later(() => {
      state.res = simplifyAll(m);
      state.loading = false;
      if (state.mode === m) {
        render();
        sendCompare(true);
      }
    }, 550);
  }

  /* eye rest */
  let eyeTimer = 0;
  function armEye() {
    clearTimeout(eyeTimer);
    timers.delete(eyeTimer);
    if (state.eye) eyeTimer = later(() => (toast.hidden = false), 60 * 60 * 1000);
  }

  /* saved themes */
  const endEdit = () => {
    state.editId = null;
    state.draftName = "";
    state.confirmDel = null;
    state.themeMsg = null;
  };
  const themeErr = (s) => {
    state.themeMsg = { t: "err", s };
    render();
  };
  function saveTheme() {
    const name = cleanName(state.draftName);
    const id = state.editId && state.savedThemes.some((x) => x.id === state.editId) ? state.editId : null;
    if (!name) return themeErr("Give your theme a name first.");
    if (state.savedThemes.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return themeErr(`You already have a theme called “${name}”. Pick another name.`);
    if (!id && state.savedThemes.length >= THEME_MAX) return themeErr(`You can keep up to ${THEME_MAX} saved themes. Delete one to make room.`);
    const c = cleanColours(state.custom, CUSTOM_SEED);
    let to = id;
    if (id) {
      state.savedThemes = state.savedThemes.map((x) => (x.id === id ? { id, name, ...c } : x));
    } else {
      do to = "u-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      while (state.savedThemes.some((x) => x.id === to));
      state.savedThemes = [...state.savedThemes, { id: to, name, ...c }];
    }
    endEdit();
    state.theme = to; // the saved theme is now the one in use
    state.themeMsg = { t: "ok", s: id ? `Updated “${name}”.` : `Saved “${name}”.` };
    applyTheme();
    persist();
    render();
  }
  function deleteTheme(id) {
    const gone = state.savedThemes.find((x) => x.id === id);
    if (!gone) return;
    state.savedThemes = state.savedThemes.filter((x) => x.id !== id);
    const wasActive = state.theme === id;
    endEdit();
    if (wasActive) {
      // the theme in use is gone: the page goes back to its own colours
      state.theme = DEFAULTS.theme;
      state.useTheme = false;
    }
    state.themeMsg = { t: "ok", s: wasActive ? `Deleted “${gone.name}”. The page is back to its own colours.` : `Deleted “${gone.name}”.` };
    applyTheme();
    persist();
    render();
  }

  /* another open tab changed the saved themes: follow it, so one tab can never overwrite another's list */
  const onStore = (changes, area) => {
    if (area !== "local" || !changes[STORE_KEY]) return;
    const next = cleanSaved(changes[STORE_KEY].newValue?.savedThemes);
    if (JSON.stringify(next) === JSON.stringify(state.savedThemes)) return;
    state.savedThemes = next;
    if (state.editId && !next.some((x) => x.id === state.editId)) {
      state.editId = null;
      state.draftName = "";
    }
    if (state.theme !== "custom" && !THEMES.some((x) => x.id === state.theme) && !next.some((x) => x.id === state.theme)) {
      state.theme = DEFAULTS.theme;
      state.useTheme = false;
    }
    state.confirmDel = null;
    applyTheme();
    render();
  };
  try {
    extStore && (globalThis.browser ?? globalThis.chrome).storage.onChanged.addListener(onStore);
  } catch {}

  /* events */
  root.addEventListener("click", (e) => {
    const t = e.target;
    const q = (sel) => t.closest(sel);
    let el;
    if ((el = q("[data-go]"))) {
      state.view = el.dataset.go;
      scroll.scrollTop = 0;
      return render();
    }
    if (q("[data-original]")) {
      stopTts();
      pageApplied = false;
      return ask({ type: "restore" });
    }
    if (q("[data-rescan]")) {
      stopTts();
      pageApplied = false;
      state.scanned = false;
      ask({ type: "restore" });
      ask({ type: "getText" });
      return render();
    }
    if ((el = q("[data-mode]"))) return pickMode(Number(el.dataset.mode));
    if ((el = q("[data-toggle]"))) {
      const k = el.dataset.toggle;
      state[k] = !state[k];
      if (k === "eye") armEye();
      if (k === "focus") applyFlags();
      if (k === "pageStyle") syncPage();
      if (k === "block") setBlock();
      if (k === "bionic") ask({ type: "bionic", on: state.bionic });
      if (k === "hover") ask({ type: "hover", on: state.hover });
      if (k === "focus") { ask({ type: "focus", on: state.focus }); sendCompare(false); }
      persist();
      return render();
    }
    if ((el = q("[data-speed]"))) {
      state.speed = Number(el.dataset.speed);
      persist();
      if (state.tts === "playing" && cur) speak(cur.i, whereNow()); // carry on from the same word
      return render();
    }
    if ((el = q("[data-tts]"))) {
      const a = el.dataset.tts;
      if (a === "play") {
        if (state.tts === "idle") speak(state.active >= 0 ? state.active : 0);
        else if (state.tts === "playing") {
          if (cur && cur.t0) { cur.acc += performance.now() - cur.t0; cur.t0 = 0; }
          synth.pause();
          state.tts = "paused";
          updateTts();
        } else if (cur && cur.rate !== state.speed) {
          speak(cur.i, whereNow()); // speed was changed while paused
        } else {
          if (cur) cur.t0 = performance.now();
          synth.resume();
          state.tts = "playing";
          updateTts();
        }
      } else if (a === "stop") stopTts();
      else step(a === "next" ? 1 : -1);
      return;
    }
    if ((el = q("[data-tmode]"))) {
      state.useTheme = el.dataset.tmode === "custom";
      endEdit();
      applyTheme();
      persist();
      return render();
    }
    if ((el = q("[data-theme-act]"))) {
      endEdit();
      if (el.dataset.themeAct === "reset") {
        // back to the page's own colours; the colours already made are kept
        state.useTheme = false;
      } else {
        // a fresh theme to design: starting colours, ready to name and save
        state.useTheme = true;
        state.theme = "custom";
        state.custom = { ...CUSTOM_SEED };
      }
      applyTheme();
      persist();
      return render();
    }
    if ((el = q("[data-theme]"))) {
      if (el.dataset.theme === "custom" && state.theme === "custom") return; // already on My colours: keep what is being edited
      endEdit();
      state.theme = el.dataset.theme;
      applyTheme();
      persist();
      return render();
    }
    if (q("[data-theme-copy]")) {
      // start from the colours of the theme in use, then change any of them
      const c = pick();
      endEdit();
      state.custom = { bg: c.bg, text: c.text, accent: c.accent };
      state.theme = "custom";
      applyTheme();
      persist();
      return render();
    }
    if ((el = q("[data-theme-edit]"))) {
      const th = state.savedThemes.find((x) => x.id === el.dataset.themeEdit);
      if (!th) return;
      endEdit();
      state.custom = { bg: th.bg, text: th.text, accent: th.accent };
      state.theme = "custom";
      state.editId = th.id;
      state.draftName = th.name;
      applyTheme();
      persist();
      return render();
    }
    if (q("[data-theme-cancel]")) {
      const id = state.editId;
      endEdit();
      if (id && state.savedThemes.some((x) => x.id === id)) state.theme = id; // back to the saved version
      applyTheme();
      persist();
      return render();
    }
    if (q("[data-theme-save]")) return saveTheme();
    if ((el = q("[data-theme-del]"))) {
      state.confirmDel = el.dataset.themeDel;
      state.themeMsg = null;
      return render();
    }
    if (q("[data-theme-delno]")) {
      state.confirmDel = null;
      return render();
    }
    if ((el = q("[data-theme-delyes]"))) return deleteTheme(el.dataset.themeDelyes);
    if ((el = q("[data-layout]"))) {
      state.layout = el.dataset.layout;
      sendCompare(true);
      persist();
      return render();
    }
    if (q("[data-reset]")) {
      Object.assign(state, DEFAULTS);
      endEdit();
      applyTheme();
      applyType();
      persist();
      return render();
    }
    if (q("[data-remind]")) {
      toast.hidden = false;
      return;
    }
    if (q("[data-dismiss]")) {
      toast.hidden = true;
      armEye();
      return;
    }
    if ((el = q(".s"))) {
      const rd = el.closest(".reader");
      const i = Number(el.dataset.i);
      if ("live" in rd.dataset) {
        if (state.tts !== "idle") return speak(i);
        return setActive(i);
      }
      rd.querySelectorAll(".s.on").forEach((x) => x.classList.remove("on"));
      el.classList.add("on");
    }
  });

  root.addEventListener("input", (e) => {
    const t = e.target;
    if (t.matches("[data-name]")) {
      state.name = t.value;
      sizeName();
      persist();
    } else if (t.matches("[data-tname]")) {
      state.draftName = t.value;
    } else if (t.matches("[data-font]")) {
      state.font = t.value;
      t.style.fontFamily = FONT_STACK[t.value];
      applyType();
      persist();
    } else if (t.matches("[data-range]")) {
      const k = t.dataset.range;
      state[k] = Number(t.value);
      const shown = k === "size" ? state.size + "px" : k === "lh" ? state.lh.toFixed(1) : state.ws.toFixed(2) + "em";
      scroll.querySelector(`[data-val="${k}"]`).textContent = shown;
      applyType();
      persist();
    } else if (t.matches("[data-color]")) {
      state.custom[t.dataset.color] = t.value;
      applyTheme();
      persist();
      const sw = scroll.querySelector('[data-theme="custom"] .sw');
      if (sw) sw.style.background = `linear-gradient(135deg, ${state.custom.bg} 50%, ${state.custom.accent} 50%)`;
    }
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches("[data-tname]")) {
      e.preventDefault();
      saveTheme();
    }
  });
  root.addEventListener("change", (e) => {
    if (e.target.matches("[data-voice]")) {
      state.voice = e.target.value;
      persist();
      if (state.tts === "playing") speak(state.active);
    }
  });

  const onVoices = () => state.view === "settings" && render();
  if (synth) synth.addEventListener?.("voiceschanged", onVoices);

  let drag = null;
  const top = root.querySelector(".top");
  top.style.cursor = inFrame ? "grab" : "";
  top.style.touchAction = "none";
  top.addEventListener("pointerdown", (e) => {
    if (!inFrame || e.target.closest("button,input")) return;
    drag = { x: e.screenX, y: e.screenY };
    top.setPointerCapture(e.pointerId);
    top.style.cursor = "grabbing";
    ask({ type: "dragStart" });
  });
  top.addEventListener("pointermove", (e) => {
    if (drag) ask({ type: "dragMove", dx: e.screenX - drag.x, dy: e.screenY - drag.y });
  });
  const endDrag = () => {
    drag = null;
    top.style.cursor = inFrame ? "grab" : "";
  };
  top.addEventListener("pointerup", endDrag);
  top.addEventListener("pointercancel", endDrag);

  applyTheme();
  applyType();
  applyFlags();
  armEye();
  render();
  later(() => {
    ask({ type: "getText" });
    syncPage();
  }, 300);

  return () => {
    window.removeEventListener("message", onMsg);
    try {
      extStore && (globalThis.browser ?? globalThis.chrome).storage.onChanged.removeListener(onStore);
    } catch {}
    token++;
    if (synth) {
      synth.cancel();
      synth.removeEventListener?.("voiceschanged", onVoices);
    }
    timers.forEach(clearTimeout);
    host.innerHTML = "";
  };
}

loadSaved().then((saved) => mountLumicat(document.querySelector("#app"), saved));
