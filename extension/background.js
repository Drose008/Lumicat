const api = globalThis.browser ?? globalThis.chrome;
const actionApi = api.action ?? api.browserAction;

actionApi.onClicked.addListener(async (tab) => {
  if (!tab || !tab.id) return;

  const url = tab.url || "";
  const title = tab.title || "";
  const readerBase = api.runtime.getURL("pdf-reader.html");

  const isPdf =
    !url.startsWith(readerBase) &&
    (/\.pdf($|\?|#)/i.test(url) || /\.pdf$/i.test(title));

  if (isPdf && url) {
    const targetUrl = `${readerBase}?file=${encodeURIComponent(url)}`;
    try {
      await api.tabs.update(tab.id, { url: targetUrl });
    } catch {}
    return;
  }

  try {
    await api.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"],
    });
  } catch {}
});