(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const KEY = "lumicat-block";
  let on = true;
  let timer = 0;
  const AD_SEL = [
    "ins.adsbygoogle", '[id^="google_ads"]', '[id^="div-gpt-ad"]', "[data-google-query-id]", "[data-ad]", "[data-ad-slot]",
    'iframe[src*="doubleclick.net"]', 'iframe[src*="googlesyndication"]', 'iframe[src*="adservice"]', 'iframe[src*="adsystem"]', 'iframe[src*="taboola"]', 'iframe[src*="outbrain"]',
    '[class~="ad"]', '[class~="ads"]', '[class~="advert"]', '[class~="advertisement"]', '[class*="adsbox"]', '[class*="ad-banner"]', '[class*="ad-container"]', '[class*="ad-slot"]', '[class*="sponsored"]',
    '[id~="ad"]', '[id*="advert"]', '[id*="ad-container"]', '[aria-label="advertisement" i]', '[aria-label="Ads" i]',
  ].join(",");
  const KW = /modal|popup|pop-up|overlay|dialog|lightbox|interstitial|subscribe|newsletter|consent|cookie|promo|takeover|(^|[\s_-])ads?([\s_-]|$)|advert|sponsor/i;

  const hide = (el) => {
    if (el.dataset.crHidden) return false;
    el.dataset.crHidden = "1";
    el.style.setProperty("display", "none", "important");
    return true;
  };

  function sweep() {
    if (!on || !document.body) return;
    document.documentElement.dataset.crBlock = "1";
    document.querySelectorAll(AD_SEL).forEach((el) => {
      if (!el.closest("#lumicat-floating-root")) hide(el);
    });
    const vw = innerWidth, vh = innerHeight;
    let overlay = false;
    [...document.body.querySelectorAll("div,section,aside,dialog,iframe,ins")].slice(0, 4000).forEach((el) => {
      if (el.dataset.crHidden || el.closest("#lumicat-floating-root")) return;
      const cs = getComputedStyle(el);
      if (cs.position !== "fixed" || cs.display === "none") return;
      const r = el.getBoundingClientRect();
      const ratio = (r.width * r.height) / (vw * vh);
      const key = `${el.id} ${el.className} ${el.role || ""}`;
      const modal = el.matches('[role="dialog"],[aria-modal="true"]') || el.tagName === "DIALOG";
      const backdrop = ratio > 0.8 && !el.textContent.trim() && !el.querySelector("img,video,canvas");
      if ((ratio > 0.12 && (KW.test(key) || modal)) || (ratio <= 0.12 && /advert|sponsor|(^|[\s_-])ads?([\s_-]|$)/i.test(key)) || backdrop) {
        if (hide(el) && ratio > 0.12) overlay = true;
      }
    });
    if (overlay) {
      document.documentElement.style.setProperty("overflow", "auto", "important");
      document.body.style.setProperty("overflow", "auto", "important");
    }
  }

  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(sweep, 250);
  };

  function start() {
    schedule();
    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
    addEventListener("load", schedule);
  }

  try {
    api.storage.local.get(KEY).then((r) => {
      on = r[KEY] !== false;
      document.documentElement.dataset.crBlock = on ? "1" : "0";
      start();
    }).catch(() => start());
    api.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes[KEY]) return;
      on = changes[KEY].newValue !== false;
      document.documentElement.dataset.crBlock = on ? "1" : "0";
      if (on) schedule();
      else document.querySelectorAll("[data-cr-hidden]").forEach((e) => { e.style.removeProperty("display"); delete e.dataset.crHidden; });
    });
  } catch {}
})();
