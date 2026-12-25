async function capture(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["readability.js", "extract.js"] });
  const [out] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => ({ ...globalThis.__pbpExtract(document), url: location.href, selection: String(getSelection()).trim() })
  });
  return out?.result || null;
}

async function onClick(tab) {
  let captured = null;
  if (tab?.id !== undefined && /^https?:/.test(tab.url || "")) {
    try { captured = await capture(tab.id); } catch {}
  }
  try { await chrome.storage.session.set({ captured }); } catch {}
  chrome.tabs.create({ url: chrome.runtime.getURL("index.html") });
}

chrome.action.onClicked.addListener(onClick);
