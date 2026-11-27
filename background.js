chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(["targetLang", "enabled"], (s) => {
    chrome.storage.sync.set({
      targetLang: s.targetLang || "en",
      enabled: s.enabled !== false,
    });
  });
});

const cache = new Map();

async function googleChunk(text, target) {
  const url =
    "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&dt=t&tl=" +
    encodeURIComponent(target) +
    "&q=" +
    encodeURIComponent(text);
  const res = await fetch(url);
  if (!res.ok) return "";
  const body = await res.json();
  return Array.isArray(body?.[0])
    ? body[0].map((part) => (Array.isArray(part) ? part[0] || "" : "")).join("")
    : "";
}

async function translateOne(text, target) {
  const raw = String(text || "");
  const key = target + "\n" + raw;
  if (cache.has(key)) return cache.get(key);
  const pieces = raw.length <= 800 ? [raw] : raw.match(/[\s\S]{1,800}/g) || [raw];
  let out = "";
  for (const piece of pieces) {
    out += await googleChunk(piece, target);
  }
  if (out) cache.set(key, out);
  return out;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg) return;
  const target = String(msg.target || "en").slice(0, 8);
  if (msg.type === "translateMany") {
    const texts = (Array.isArray(msg.texts) ? msg.texts : []).slice(0, 20);
    (async () => {
      const out = [];
      for (const text of texts) {
        try {
          out.push(await translateOne(text, target));
        } catch {
          out.push("");
        }
      }
      sendResponse({ ok: true, texts: out });
    })();
    return true;
  }
  if (msg.type !== "translate") return;
  translateOne(msg.text, target)
    .then((out) => sendResponse({ ok: Boolean(out), text: out }))
    .catch(() => sendResponse({ ok: false, text: "" }));
  return true;
});
