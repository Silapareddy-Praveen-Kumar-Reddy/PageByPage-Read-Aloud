async function capture(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["readability.js", "extract.js"] });
  const [out] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => ({ ...globalThis.__pbpExtract(document), url: location.href, selection: String(getSelection()).trim() })
  });
  return out?.result || null;
}

function openPanel(tab) {
  const fallback = () => chrome.tabs.create({ url: chrome.runtime.getURL("index.html") });
  try {
    if (chrome.sidePanel?.open && tab?.id !== undefined) return chrome.sidePanel.open({ tabId: tab.id }).catch(fallback);
    if (globalThis.browser?.sidebarAction?.open) return browser.sidebarAction.open().catch(fallback);
  } catch {}
  return fallback();
}
async function onClick(tab) {
  const opened = openPanel(tab);
  let captured = null;
  if (tab?.id !== undefined && /^https?:/.test(tab.url || "")) { try { captured = await capture(tab.id); } catch {} }
  try { await chrome.storage.session.set({ captured }); } catch {}
  await opened;
}
chrome.action.onClicked.addListener(onClick);
