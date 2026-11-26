chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(["targetLang", "enabled"], (s) => {
    chrome.storage.sync.set({
      targetLang: s.targetLang || "en",
      enabled: s.enabled !== false,
    });
  });
});

async function translateOne(text, target) {
  const url =
    "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t&tl=" +
    encodeURIComponent(target) +
    "&q=" +
    encodeURIComponent(String(text || "").slice(0, 1500));
  const res = await fetch(url);
  const body = await res.json();
  return Array.isArray(body?.[0])
    ? body[0].map((part) => (Array.isArray(part) ? part[0] || "" : "")).join("")
    : "";
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg) return;
  const target = String(msg.target || "en").slice(0, 8);
  if (msg.type === "translateMany") {
    const texts = (Array.isArray(msg.texts) ? msg.texts : []).slice(0, 60);
    Promise.all(
      texts.map((text) =>
        translateOne(text, target).catch(() => ""),
      ),
    )
      .then((out) => sendResponse({ ok: true, texts: out }))
      .catch(() => sendResponse({ ok: false, texts: [] }));
    return true;
  }
  if (msg.type !== "translate") return;
  translateOne(msg.text, target)
    .then((out) => sendResponse({ ok: Boolean(out), text: out }))
    .catch(() => sendResponse({ ok: false, text: "" }));
  return true;
});
