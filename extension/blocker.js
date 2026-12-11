(() => {
  if (document.contentType === "application/pdf") return;

  const api = globalThis.browser ?? globalThis.chrome;
  const KEY = "lumicat-block";
  let on = true;
  let timer = 0;

  // Explicit ad containers and ad network iframes
  const AD_SEL = [
    "ins.adsbygoogle", '[id^="google_ads"]', '[id^="div-gpt-ad"]', "[data-google-query-id]", "[data-ad]", "[data-ad-slot]",
    'iframe[src*="doubleclick.net"]', 'iframe[src*="googlesyndication"]', 'iframe[src*="adservice"]',
    'iframe[src*="adsystem"]', 'iframe[src*="taboola"]', 'iframe[src*="outbrain"]',
    '[class~="ad"]', '[class~="ads"]', '[class~="advert"]', '[class~="advertisement"]',
    '[class*="adsbox"]', '[class*="ad-banner"]', '[class*="ad-container"]', '[class*="ad-slot"]', '[class*="sponsored"]',
    '[id~="ad"]', '[id*="advert"]', '[id*="ad-container"]', '[aria-label="advertisement" i]', '[aria-label="Ads" i]',
  ].join(",");

  // Only match ad, promo, newsletter, or interstitial keywords — NOT generic UI modals/dialogs
  const AD_OVERLAY_KW = /interstitial|subscribe|newsletter|promo|takeover|(^|[\s_-])ads?([\s_-]|$)|advert|sponsor|adblock/i;

  const isProtectedUI = (el) => {
    if (el.closest("#lumicat-floating-root")) return true;
    // Never hide file upload dialogs, password/login forms, or media players
    if (el.querySelector('input[type="file"], input[type="password"]')) return true;
    return false;
  };

  const hide = (el) => {
    if (el.dataset.crHidden || isProtectedUI(el)) return false;
    el.dataset.crHidden = "1";
    el.style.setProperty("display", "none", "important");
    return true;
  };

  function sweep() {
    if (!on || !document.body) return;
    document.documentElement.dataset.crBlock = "1";

    document.querySelectorAll(AD_SEL).forEach((el) => hide(el));

    const vw = innerWidth, vh = innerHeight;
    let hidOverlay = false;

    [...document.body.querySelectorAll("div,section,aside,dialog,iframe,ins")].slice(0, 4000).forEach((el) => {
      if (el.dataset.crHidden || isProtectedUI(el)) return;
      const cs = getComputedStyle(el);
      if (cs.position !== "fixed" || cs.display === "none") return;

      const r = el.getBoundingClientRect();
      const ratio = (r.width * r.height) / (vw * vh);
      const key = `${el.id} ${typeof el.className === "string" ? el.className : ""} ${el.getAttribute("aria-label") || ""}`;

      // Only hide fixed overlays if they explicitly match ad/promo/newsletter keywords
      if (AD_OVERLAY_KW.test(key) && ratio > 0.05) {
        if (hide(el) && ratio > 0.25) hidOverlay = true;
      }
    });

    if (hidOverlay) {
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
    Promise.resolve(api.storage.local.get(KEY)).then((r) => {
      on = r?.[KEY] !== false;
      document.documentElement.dataset.crBlock = on ? "1" : "0";
      start();
    }).catch(() => start());

    api.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes[KEY]) return;
      on = changes[KEY].newValue !== false;
      document.documentElement.dataset.crBlock = on ? "1" : "0";
      if (on) schedule();
      else {
        document.querySelectorAll("[data-cr-hidden]").forEach((e) => {
          e.style.removeProperty("display");
          delete e.dataset.crHidden;
        });
      }
    });
  } catch {}
})();