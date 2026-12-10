const api = globalThis.browser ?? globalThis.chrome;
api.action.onClicked.addListener((tab) => {
  if (!tab.id) return;
  api.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] }).catch(() => {});
});
