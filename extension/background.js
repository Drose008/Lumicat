const api = globalThis.browser ?? globalThis.chrome;

api.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;

  const url = tab.url || "";
  const title = tab.title || "";
  const readerBase = api.runtime.getURL("pdf-reader.html");

  const isPdf =
    !url.startsWith(readerBase) &&
    (/\.pdf($|\?|#)/i.test(url) || /\.pdf$/i.test(title));

  if (isPdf && url) {
    const targetUrl = `${readerBase}?file=${encodeURIComponent(url)}`;
    await api.tabs.update(tab.id, { url: targetUrl });
    return;
  }

  api.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["content.js"],
  }).catch(() => {});
});