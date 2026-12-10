(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const ID = "lumicat-floating-root";
  const existing = document.querySelector("#" + ID);
  if (existing) {
    existing.style.display = existing.style.display === "none" ? "block" : "none";
    return;
  }
  let W = 360;
  let H = Math.min(innerHeight - 48, 720);
  const MIN_W = 300, MIN_H = 360;
  let resized = false;
  const host = document.createElement("div");
  host.id = ID;
  host.style.cssText = `position:fixed;top:24px;right:24px;width:${W}px;height:${H}px;z-index:2147483647;border-radius:20px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.28);background:#fff;`;
  const frame = document.createElement("iframe");
  frame.src = api.runtime.getURL("sidepanel.html");
  frame.style.cssText = `display:block;border:0;width:${W}px;height:${H}px;`;
  host.append(frame);
  document.documentElement.append(host);
  const setSize = (w, h) => {
    W = w;
    H = h;
    host.style.width = frame.style.width = W + "px";
    host.style.height = frame.style.height = H + "px";
  };
  addEventListener("resize", () => {
    if (!resized) return setSize(W, Math.min(innerHeight - 48, 720));
    // keep a panel the reader resized inside the window
    const r = host.getBoundingClientRect();
    const w = Math.min(W, innerWidth), h = Math.min(H, innerHeight);
    setSize(w, h);
    host.style.right = "auto";
    host.style.left = Math.max(0, Math.min(r.left, innerWidth - w)) + "px";
    host.style.top = Math.max(0, Math.min(r.top, innerHeight - h)) + "px";
  });

  /* ---------- resize by dragging a corner ---------- */
  const CORNERS = [
    { x: -1, y: -1, css: "top:0;left:0;cursor:nwse-resize" },
    { x: 1, y: -1, css: "top:0;right:0;cursor:nesw-resize" },
    { x: -1, y: 1, css: "bottom:0;left:0;cursor:nesw-resize" },
    { x: 1, y: 1, css: "bottom:0;right:0;cursor:nwse-resize" },
  ];
  CORNERS.forEach((k) => {
    const h = document.createElement("div");
    h.setAttribute("aria-hidden", "true");
    h.style.cssText = `position:absolute;${k.css};width:22px;height:22px;z-index:2;touch-action:none;` +
      (k.x > 0 && k.y > 0 ? "background:linear-gradient(135deg,transparent 52%,rgba(0,0,0,.4) 52% 58%,transparent 58% 70%,rgba(0,0,0,.4) 70% 76%,transparent 76%);" : "");
    let g = null;
    h.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const r = host.getBoundingClientRect();
      g = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height };
      host.style.left = r.left + "px";
      host.style.top = r.top + "px";
      host.style.right = "auto";
      h.setPointerCapture(e.pointerId);
      frame.style.pointerEvents = "none"; // so the page frame never steals the drag
    });
    h.addEventListener("pointermove", (e) => {
      if (!g) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      const right = g.l + g.w, bottom = g.t + g.h;
      const w = k.x < 0 ? Math.max(MIN_W, Math.min(g.w - dx, right)) : Math.max(MIN_W, Math.min(g.w + dx, innerWidth - g.l));
      const hh = k.y < 0 ? Math.max(MIN_H, Math.min(g.h - dy, bottom)) : Math.max(MIN_H, Math.min(g.h + dy, innerHeight - g.t));
      resized = true;
      setSize(w, hh);
      if (k.x < 0) host.style.left = right - w + "px";
      if (k.y < 0) host.style.top = bottom - hh + "px";
    });
    const end = () => {
      g = null;
      frame.style.pointerEvents = "";
    };
    h.addEventListener("pointerup", end);
    h.addEventListener("pointercancel", end);
    host.append(h);
  });

  let start = null;
  const moveTo = (dx, dy) => {
    host.style.left = Math.max(0, Math.min(start.l + dx, innerWidth - W)) + "px";
    host.style.top = Math.min(Math.max(0, start.t + dy), innerHeight - 60) + "px";
    host.style.right = "auto";
  };

  const ours = (n) => !!n && host.contains(n);
  const visible = () => host.style.display !== "none";
  const toPanel = (msg) => frame.contentWindow && frame.contentWindow.postMessage({ cr: true, ...msg }, "*");

  /* ---------- text engine: blocks, sentences, ranges ---------- */
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION", "SVG", "CANVAS", "IFRAME", "BUTTON"]);
  const NO_HOVER = "nav,[role=navigation],button,input,textarea,select,[contenteditable],script,style,svg";
  const NOISE = "nav,header,footer,aside,[role=navigation],[role=banner],[role=complementary],[contenteditable],button,select,textarea,pre,code,label";
  const INLINE = /^(inline|contents|ruby)/;
  const dispCache = new Map();
  const disp = (el) => {
    let v = dispCache.get(el);
    if (v === undefined) {
      v = getComputedStyle(el).display;
      dispCache.set(el, v);
    }
    return v;
  };
  const isInline = (el) => INLINE.test(disp(el));

  /** The nearest block-level element around a node: the "paragraph" that holds it. */
  function containerOf(node) {
    let el = node.nodeType === 1 ? node : node.parentElement;
    for (; el && el !== document.documentElement; el = el.parentElement) {
      if (el === document.body || !isInline(el)) return el;
    }
    return null;
  }

  /** Text nodes that belong directly to a block (nested blocks are their own paragraphs). */
  function ownText(c) {
    const nodes = [];
    let text = "";
    const walk = (el) => {
      for (let n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) {
          nodes.push({ n, start: text.length });
          text += n.nodeValue;
        } else if (n.nodeType === 1) {
          if (SKIP.has(n.tagName.toUpperCase()) || ours(n)) continue;
          const d = disp(n);
          if (d === "none" || !INLINE.test(d)) continue;
          if (n.tagName === "BR") text += "\n";
          walk(n);
        }
      }
    };
    walk(c);
    return { nodes, text };
  }

  const ABBR = /(?:^|[^A-Za-z.])(?:mr|mrs|ms|dr|prof|sr|jr|vs|inc|ltd|fig|e\.g|i\.e)\.$/i;
  /** Sentence boundaries inside a block of text: [{s, e}] (e is exclusive). */
  function sentSpans(t) {
    const out = [];
    let start = 0;
    const push = (a, b) => {
      while (a < b && /\s/.test(t[a])) a++;
      while (b > a && /\s/.test(t[b - 1])) b--;
      if (b > a) out.push({ s: a, e: b });
    };
    const re = /[.!?…]+["'”’)\]]*(?=\s|$)|\n+/g;
    let m;
    while ((m = re.exec(t))) {
      const end = m.index + m[0].length;
      if (m[0][0] !== "\n" && !/[!?]/.test(m[0])) {
        const before = t.slice(Math.max(0, m.index - 12), m.index + 1);
        if (ABBR.test(before) || /(?:^|[\s(])[A-Z]\.$/.test(before)) continue;
        const nx = t.slice(end).match(/^\s*(\S)/);
        if (nx && /[a-z]/.test(nx[1])) continue;
      }
      push(start, end);
      start = end;
    }
    push(start, t.length);
    return out;
  }

  /** A DOM Range covering characters a..b of the block text built by ownText(). */
  function mkRange(nodes, a, b) {
    let sN = null, sO = 0, eN = null, eO = 0;
    for (const o of nodes) {
      const len = o.n.nodeValue.length;
      if (!sN && o.start + len > a) {
        sN = o.n;
        sO = Math.max(0, a - o.start);
      }
      if (o.start < b) {
        eN = o.n;
        eO = Math.min(len, b - o.start);
      }
    }
    if (!sN || !eN) return null;
    try {
      const r = document.createRange();
      r.setStart(sN, sO);
      r.setEnd(eN, eO);
      return r;
    } catch {
      return null;
    }
  }

  function caretAt(x, y) {
    if (document.caretRangeFromPoint) {
      const r = document.caretRangeFromPoint(x, y);
      return r ? { node: r.startContainer, offset: r.startOffset } : null;
    }
    if (document.caretPositionFromPoint) {
      const p = document.caretPositionFromPoint(x, y);
      return p && p.offsetNode ? { node: p.offsetNode, offset: p.offset } : null;
    }
    return null;
  }
  const near = (r, x, y) => {
    for (const q of r.getClientRects()) {
      const tol = Math.max(6, q.height * 0.6);
      if (x >= q.left - 6 && x <= q.right + 6 && y >= q.top - tol && y <= q.bottom + tol) return true;
    }
    return false;
  };

  /** Sentence under a point on ANY page text (original paragraphs, links, list items, divs...). */
  function infoAt(x, y, t) {
    if (t.closest(NO_HOVER)) return null;
    const c = caretAt(x, y);
    if (!c || c.node.nodeType !== 3 || ours(c.node)) return null;
    const cont = containerOf(c.node);
    if (!cont) return null;
    const { nodes, text } = ownText(cont);
    if (text.length > 30000) return null;
    const hit = nodes.find((o) => o.n === c.node);
    if (!hit) return null;
    const idx = hit.start + Math.min(c.offset, c.node.nodeValue.length);
    const spans = sentSpans(text);
    const sp = spans.find((s) => idx >= s.s && idx < s.e) || spans.find((s) => idx >= s.s && idx <= s.e);
    if (!sp) return null;
    const range = mkRange(nodes, sp.s, sp.e);
    if (!range || range.collapsed || !near(range, x, y)) return null;
    return {
      cont, key: sp.s + ":" + sp.e, range,
      before: sp.s > 0 ? mkRange(nodes, 0, sp.s) : null,
      after: sp.e < text.length ? mkRange(nodes, sp.e, text.length) : null,
    };
  }
  /** Same, for a simplified sentence span that Lumicat put on the page. */
  function infoFromSpan(span) {
    const cont = containerOf(span);
    if (!cont) return null;
    const { nodes, text } = ownText(cont);
    const mine = nodes.filter((o) => span.contains(o.n));
    if (!mine.length) return null;
    const a = mine[0].start;
    const last = mine[mine.length - 1];
    const b = last.start + last.n.nodeValue.length;
    const range = document.createRange();
    range.selectNodeContents(span);
    return { cont, key: a + ":" + b, range, before: a > 0 ? mkRange(nodes, 0, a) : null, after: b < text.length ? mkRange(nodes, b, text.length) : null };
  }

  /* ---------- reading the page ---------- */
  const originals = new Map();
  let current = { els: [], texts: [], sel: false };
  let selText = "", selRange = null, selApplied = null;

  document.addEventListener("mousedown", (e) => {
    if (ours(e.target)) return;
    selText = "";
    selRange = null;
  }, true);
  document.addEventListener("selectionchange", () => {
    const s = getSelection();
    if (!s || !s.rangeCount || ours(s.anchorNode)) return;
    const t = s.toString().trim();
    if (t.length > 20) {
      selText = t;
      selRange = s.getRangeAt(0).cloneRange();
    }
  });

  function isLeaf(c) {
    for (const d of c.querySelectorAll("*")) {
      const ds = disp(d);
      if (ds !== "none" && !INLINE.test(ds)) return false;
    }
    return true;
  }

  /** Paragraph-like blocks (p, li, div with text...) that are safe to rewrite. */
  function blocksIn(scope) {
    dispCache.clear();
    const out = [];
    const seen = new Set();
    const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeValue.trim().length > 1 && n.parentElement && !SKIP.has(n.parentElement.tagName.toUpperCase()) && !ours(n) ? 1 : 2),
    });
    let n, guard = 0;
    while ((n = w.nextNode()) && guard++ < 40000) {
      const c = containerOf(n);
      if (!c || seen.has(c)) continue;
      seen.add(c);
      if (c === document.body || /^H[1-6]$/.test(c.tagName) || c.closest(NOISE)) continue;
      if (!c.getClientRects().length || !isLeaf(c)) continue;
      const text = ownText(c).text.replace(/\s+/g, " ").trim();
      if (text.length <= 60) continue;
      let link = 0;
      c.querySelectorAll("a").forEach((a) => (link += a.textContent.length));
      if (link > text.length * 0.6) continue;
      out.push({ el: c, text });
    }
    return out;
  }

  function collect() {
    if (selText && !selApplied) {
      current = { els: [], texts: [selText], sel: true };
      return { text: selText, paras: [selText] };
    }
    if ((originals.size || selApplied) && current.texts.length) return { text: current.texts.join(" "), paras: current.texts };
    const scope = document.querySelector("article") || document.querySelector("main") || document.body;
    let list = blocksIn(scope);
    if (list.length < 2 && scope !== document.body) {
      const all = blocksIn(document.body);
      if (all.length > list.length) list = all;
    }
    let total = 0;
    list = list.filter((b) => (total += b.text.length) < 12000);
    current = { els: list.map((b) => b.el), texts: list.map((b) => b.text), sel: false };
    return { text: current.texts.join(" "), paras: current.texts };
  }

  function restore() {
    originals.forEach((o, el) => (el.innerHTML = o.html));
    originals.clear();
    if (selApplied) {
      selApplied.span.replaceWith(selApplied.frag);
      selApplied = null;
    }
  }

  function apply(html) {
    if (selApplied) {
      selApplied.span.innerHTML = html[0] || "";
      return;
    }
    if (!selRange) return;
    const span = document.createElement("span");
    span.innerHTML = html[0] || "";
    const frag = selRange.extractContents();
    selRange.insertNode(span);
    selApplied = { span, frag };
    selText = "";
  }

  function style(m) {
    let st = document.querySelector("#lumicat-page-style");
    if (m.off) {
      styleOn = false;
      if (!focusOn) untagBlocks();
      return st && st.remove();
    }
    styleOn = true;
    tagBlocks();
    if (m.fontsUrl && !document.querySelector("#lumicat-page-fonts")) {
      const l = document.createElement("link");
      l.id = "lumicat-page-fonts";
      l.rel = "stylesheet";
      l.href = m.fontsUrl;
      document.head.append(l);
    }
    if (!st) {
      st = document.createElement("style");
      st.id = "lumicat-page-style";
      document.documentElement.append(st);
    }
    const n = ":not(#lumicat-floating-root):not(#lumicat-floating-root *)";
    const dys = /OpenDyslexic/.test(m.font)
      ? `@font-face{font-family:'OpenDyslexic';font-weight:400;src:url(${api.runtime.getURL("fonts/opendyslexic-400.woff2")}) format('woff2')}@font-face{font-family:'OpenDyslexic';font-weight:700;src:url(${api.runtime.getURL("fonts/opendyslexic-700.woff2")}) format('woff2')}`
      : "";
    // same exclusions as the text rule below, repeated on the link rule so it out-ranks it (otherwise links get the text colour, never the accent)
    const ex = ":not(img):not(video):not(canvas):not(picture):not(iframe):not(svg):not(svg *):not(.s.on):not(.s.on *)";
    // colours are only forced when the reader picked a Custom theme; with the Default theme the page keeps its own
    const colours = m.bg
      ? `html,body{background:${m.bg}!important;background-image:none!important}
body *:not(img):not(video):not(canvas):not(picture):not(iframe):not(svg):not(svg *):not(.s.on):not(.s.on *)${n}{background-color:transparent!important;color:${m.text}!important}
body a${ex}${n},body a *${ex}${n}{color:${m.accent}!important}
`
      : "";
    st.textContent = dys + colours + `
body .cr-s .s.on{background-color:#ffccbc!important;color:#2b1a14!important}
body p${n},body li${n},body blockquote${n},body dd${n},body td${n}{font-family:${m.font}!important;font-size:${m.size}px!important;line-height:${m.lh}!important;word-spacing:${m.ws}em!important}
body [data-cr-blk]:not(h1,h2,h3,h4,h5,h6,pre,code,kbd,samp)${n}{font-family:${m.font}!important}
body [data-cr-t]${n}{font-size:${m.size}px!important;line-height:${m.lh}!important;word-spacing:${m.ws}em!important}
body :is(p,li,blockquote,dd,td,[data-cr-t]) *${n}{line-height:inherit!important}
body h1${n},body h2${n},body h3${n},body h4${n},body h5${n},body h6${n}{font-family:${m.font}!important}`;
  }

  /* ---------- bionic reading ---------- */
  let bionicOn = false;
  const BIO_SKIP = new Set([...SKIP, "CODE", "PRE"]);
  function undoBionic() {
    document.querySelectorAll("span.cr-bio").forEach((sp) => sp.replaceWith(sp.dataset.o));
    document.body.normalize();
  }
  function doBionic() {
    const nodes = [];
    const walk = (parent) => {
      for (let n = parent.firstChild; n && nodes.length < 20000; n = n.nextSibling) {
        if (n.nodeType === 1) walk(n);
        else if (n.nodeType === 3) {
          const p = n.parentElement;
          if (p && !BIO_SKIP.has(p.tagName.toUpperCase()) && !ours(p) && !p.closest("span.cr-bio,[contenteditable]") && /[A-Za-z]{2}/.test(n.nodeValue)) nodes.push(n);
        }
      }
    };
    walk(document.body);
    nodes.forEach((n) => {
      const t = n.nodeValue;
      const sp = document.createElement("span");
      sp.className = "cr-bio";
      sp.dataset.o = t;
      let last = 0;
      for (const m of t.matchAll(/[A-Za-z][A-Za-z']*/g)) {
        sp.append(t.slice(last, m.index));
        const k = Math.ceil(m[0].length / 2);
        const b = document.createElement("b");
        b.textContent = m[0].slice(0, k);
        sp.append(b, m[0].slice(k));
        last = m.index + m[0].length;
      }
      sp.append(t.slice(last));
      n.replaceWith(sp);
    });
  }
  function runBionic() {
    clearVisual();
    undoBionic();
    if (bionicOn) doBionic();
  }

  /* ---------- sentence highlight: hover, focus and read-aloud ---------- */
  const HAS_HL = typeof Highlight === "function" && typeof CSS !== "undefined" && !!CSS.highlights;
  const hlHover = HAS_HL ? new Highlight() : null;
  const hlDim = HAS_HL ? new Highlight() : null;
  if (HAS_HL) {
    hlHover.priority = 2;
    hlDim.priority = 1;
    CSS.highlights.set("cr-hover", hlHover);
    CSS.highlights.set("cr-dim", hlDim);
  }
  const hlStyle = document.createElement("style");
  hlStyle.id = "lumicat-hl-style";
  hlStyle.textContent = HAS_HL
    ? `::highlight(cr-hover){background-color:#ffe08a;color:#1a1a1a}
::highlight(cr-dim){color:var(--cr-dimc,rgba(110,110,110,.55))}`
    : `body [data-cr-hov]{background-color:#ffe08a!important;color:#1a1a1a!important;border-radius:6px!important}
body .cr-s .s:hover{background-color:#ffe08a!important;color:#1a1a1a!important}`;
  document.documentElement.append(hlStyle);

  let hoverOn = true, focusOn = false, reading = false;
  let curCont = null, curKey = "", curMark = false, lastXY = null, raf = 0;

  function clearVisual() {
    if (HAS_HL) {
      hlHover.clear();
      hlDim.clear();
    }
    if (curCont) {
      curCont.removeAttribute("data-cr-h");
      curCont.removeAttribute("data-cr-hov");
    }
    curCont = null;
    curKey = "";
  }
  function setDimColor(el) {
    const m = getComputedStyle(el).color.match(/[\d.]+/g);
    if (m) document.documentElement.style.setProperty("--cr-dimc", `rgba(${m[0]},${m[1]},${m[2]},.35)`);
  }
  function show(f, mark) {
    if (f.cont === curCont && f.key === curKey && mark === curMark) return;
    clearVisual();
    curCont = f.cont;
    curKey = f.key;
    curMark = mark;
    if (focusOn) f.cont.setAttribute("data-cr-h", "");
    if (HAS_HL) {
      if (mark) hlHover.add(f.range);
      if (focusOn) {
        setDimColor(f.cont);
        f.before && hlDim.add(f.before);
        f.after && hlDim.add(f.after);
      }
    } else if (mark) f.cont.setAttribute("data-cr-hov", "");
  }

  const BLK_TAG = (() => {
    const s = document.createElement("style");
    s.textContent = `html.cr-fdim body [data-cr-blk]:not([data-cr-h]):not(:has([data-cr-h])):not([data-cr-h] *){opacity:.28!important;transition:opacity .15s}
${HAS_HL ? "" : "body [data-cr-h]{background-color:#ffe9a8!important;color:#1a1a1a!important;box-shadow:0 0 0 5px #ffe9a8!important;border-radius:6px!important}\nbody [data-cr-h] *{color:#1a1a1a!important}"}`;
    return s;
  })();
  /** Marks every text block (data-cr-blk) and every prose block (data-cr-t). Focus mode dims by block,
   *  and the Appearance settings reach text that sits in plain divs, not only in p / li. */
  let styleOn = false;
  function tagBlocks() {
    dispCache.clear();
    const seen = new Map();
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeValue.trim().length > 1 && n.parentElement && !SKIP.has(n.parentElement.tagName.toUpperCase()) && !ours(n) ? 1 : 2),
    });
    let n, guard = 0;
    while ((n = w.nextNode()) && guard++ < 40000) {
      const c = containerOf(n);
      if (!c || c === document.body) continue;
      if (!seen.has(c)) c.setAttribute("data-cr-blk", "");
      const len = (seen.get(c) || 0) + n.nodeValue.trim().length;
      seen.set(c, len);
      if (len > 60 && !c.hasAttribute("data-cr-t") && !c.closest(NOISE) && !/^H[1-6]$/.test(c.tagName)) c.setAttribute("data-cr-t", "");
    }
  }
  const untagBlocks = () => document.querySelectorAll("[data-cr-blk],[data-cr-t]").forEach((e) => (e.removeAttribute("data-cr-blk"), e.removeAttribute("data-cr-t")));
  function setFocus(on) {
    focusOn = on;
    clearVisual();
    document.documentElement.classList.toggle("cr-fdim", on && visible());
    if (on) {
      document.head.append(BLK_TAG);
      tagBlocks();
    } else {
      BLK_TAG.remove();
      if (!styleOn) untagBlocks();
    }
  }
  function setHover(on) {
    hoverOn = on;
    if (!on && !focusOn) clearVisual();
  }

  function hoverAt(x, y, t) {
    const vis = visible();
    document.documentElement.classList.toggle("cr-fdim", focusOn && vis);
    if (!vis) return clearVisual();
    if (!hoverOn && !focusOn) return;
    if (reading && focusOn) return; // read-aloud drives the focus
    if (!t || !t.closest || ours(t)) return;
    dispCache.clear();
    const span = t.closest(".cr-s .s");
    const f = span ? infoFromSpan(span) : infoAt(x, y, t);
    if (f) show(f, true);
    else if (!focusOn) clearVisual();
  }
  document.addEventListener("mousemove", (e) => {
    if (!hoverOn && !focusOn) return;
    lastXY = [e.clientX, e.clientY, e.target];
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (lastXY) hoverAt(...lastXY);
    });
  }, true);
  document.addEventListener("scroll", () => {
    if ((!hoverOn && !focusOn) || !lastXY || raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const t = document.elementFromPoint(lastXY[0], lastXY[1]);
      if (t) hoverAt(lastXY[0], lastXY[1], t);
    });
  }, { capture: true, passive: true });
  document.documentElement.addEventListener("mouseleave", () => !focusOn && clearVisual());
  host.addEventListener("mouseenter", () => !focusOn && clearVisual());

  /* ---------- applying changes to the page ---------- */
  let applied = false;
  const escHtml = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  function layoutStyle() {
    let st = document.querySelector("#lumicat-layout-style");
    if (!st) {
      st = document.createElement("style");
      st.id = "lumicat-layout-style";
      document.documentElement.append(st);
    }
    st.textContent = `
.cr-o,.cr-s{display:block!important}
.cr-o{opacity:.6;font-size:.82em!important;margin-bottom:.5em!important}
.cr-side{display:grid!important;grid-template-columns:1fr 1fr;gap:20px}
.cr-side>.cr-o{margin:0!important}
.cr-s .s.on{background:#ffccbc!important;color:#2b1a14!important;border-radius:6px;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.cr-col{max-width:680px!important;margin-left:auto!important;margin-right:auto!important;float:none!important}
.cr-s ul{margin:0;padding-left:1.1em}`;
  }

  function applyLayout(m) {
    layoutStyle();
    document.querySelectorAll(".cr-col").forEach((e) => e.classList.remove("cr-col"));
    if (current.sel) {
      apply([m.simp[0]]);
      applied = true;
    } else {
      current.els.forEach((el, i) => {
        if (m.simp[i] == null) return;
        if (!originals.has(el)) originals.set(el, { html: el.innerHTML });
        const o = escHtml(current.texts[i] || "");
        const s = m.simp[i];
        el.innerHTML =
          m.layout === "side" ? `<div class="cr-side"><div class="cr-o">${o}</div><div class="cr-s">${s}</div></div>`
          : m.layout === "stacked" ? `<div class="cr-o">${o}</div><div class="cr-s">${s}</div>`
          : `<div class="cr-s">${s}</div>`;
      });
      if (m.layout === "focus" && current.els[0]) {
        (current.els[0].closest("article,main") || current.els[0].parentElement).classList.add("cr-col");
      }
      applied = true;
    }
    runBionic();
    if (focusOn || styleOn) tagBlocks();
  }

  function restoreAll() {
    reading = false;
    clearVisual();
    restore();
    document.querySelectorAll(".cr-col").forEach((e) => e.classList.remove("cr-col"));
    applied = false;
    runBionic();
    if (focusOn || styleOn) tagBlocks();
  }

  /* ---------- keep the panel in step when the page changes ---------- */
  let sig = "", moTimer = 0;
  function onMutate() {
    if (focusOn || styleOn) tagBlocks();
    if (originals.size || selApplied || selText) return;
    const d = collect();
    const s = d.paras.length + ":" + d.text.length + ":" + d.text.slice(0, 60);
    if (s !== sig) {
      sig = s;
      toPanel({ type: "text", ...d });
    }
  }
  new MutationObserver(() => {
    clearTimeout(moTimer);
    moTimer = setTimeout(onMutate, 700);
  }).observe(document.body, { childList: true, subtree: true });

  const sendText = () => {
    const d = collect();
    sig = d.paras.length + ":" + d.text.length + ":" + d.text.slice(0, 60);
    toPanel({ type: "text", ...d });
  };

  window.addEventListener("message", (e) => {
    if (e.source !== frame.contentWindow || !e.data || e.data.cr !== true) return;
    const m = e.data;
    if (m.type === "getText") sendText();
    else if (m.type === "compare") {
      if (m.open || applied) applyLayout(m);
    } else if (m.type === "focus") setFocus(!!m.on);
    else if (m.type === "hover") setHover(!!m.on);
    else if (m.type === "restore") restoreAll();
    else if (m.type === "bionic") {
      bionicOn = !!m.on;
      runBionic();
    } else if (m.type === "active") {
      document.querySelectorAll(".cr-s .s.on").forEach((el) => el.classList.remove("on"));
      reading = m.i >= 0;
      const on = reading ? document.querySelector(`.cr-s .s[data-i="${m.i}"]`) : null;
      if (on) {
        on.classList.add("on");
        on.scrollIntoView({ block: "center", behavior: "smooth" });
        if (focusOn && visible()) {
          dispCache.clear();
          const f = infoFromSpan(on);
          if (f) show(f, false);
        }
      } else if (!reading) clearVisual();
    } else if (m.type === "style") style(m);
    else if (m.type === "dragStart") {
      const r = host.getBoundingClientRect();
      start = { l: r.left, t: r.top };
    } else if (m.type === "dragMove" && start) moveTo(m.dx, m.dy);
  });

  document.addEventListener("mouseup", (e) => {
    if (ours(e.target)) return;
    setTimeout(() => {
      if (selText && !selApplied) sendText();
    }, 50);
  });
})();
