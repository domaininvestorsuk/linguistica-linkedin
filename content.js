(() => {
  if (window.__linguisticaStarted) return;
  window.__linguisticaStarted = true;
  const LANGS = [["en","English"],["es","Espa\u00f1ol"],["fr","Fran\u00e7ais"],["de","Deutsch"],["ja","\u65e5\u672c\u8a9e"],["ar","\u0627\u0644\u0639\u0631\u0628\u064a\u0629"],["pt","Portugu\u00eas"],["zh","\u4e2d\u6587"],["hi","\u0939\u093f\u0928\u094d\u0926\u0940"],["ru","\u0420\u0443\u0441\u0441\u043a\u0438\u0439"],["it","Italiano"],["ko","\ud55c\uad6d\uc5b4"]];
  let targetLang = "en", enabled = true, showOriginal = false, busy = false;
  const originals = new WeakMap();
  const memory = new Map();
  let watchTimer = 0, observer = null, applying = false;
  function storageGet(cb) {
    if (globalThis.chrome?.storage?.sync) {
      chrome.storage.sync.get(["targetLang", "enabled"], (s) => cb({ targetLang: s.targetLang || "en", enabled: s.enabled !== false }));
      return;
    }
    cb({ targetLang: "en", enabled: true });
  }
  function storageSet(patch) { if (globalThis.chrome?.storage?.sync) chrome.storage.sync.set(patch); }
  function setStatus(text) { const el = document.getElementById("lingua-status"); if (el) el.textContent = text; }
  function textOf(el) { return (el.innerText || el.textContent || "").trim(); }
  function collect(scope) { return globalThis.LinguaRead.collect(scope || document.body, targetLang); }
  function sectionCards() { return globalThis.LinguaRead.cards(document); }
  function translateMany(texts) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: "translateMany", texts, target: targetLang }, (res) => {
          if (chrome.runtime.lastError || !res?.ok) resolve(texts.map(() => ""));
          else resolve(res.texts);
        });
      } catch { resolve(texts.map(() => "")); }
    });
  }
  async function translateNodes(nodes) {
    const list = [];
    nodes.forEach((el) => {
      if (!el.isConnected) return;
      const raw = originals.get(el) || textOf(el).replace(/\s+/g, " ").trim();
      const current = textOf(el).replace(/\s+/g, " ").trim();
      const cached = memory.get(targetLang + "\n" + raw) || memory.get(targetLang + "\n" + current);
      if (cached && current === cached) return;
      if (cached && current !== cached) {
        originals.set(el, originals.get(el) || current);
        applying = true;
        el.dataset.lingua = "1";
        el.classList.add("lingua-t");
        el.title = originals.get(el);
        el.innerText = cached;
        applying = false;
        return;
      }
      list.push(el);
    });
    if (!list.length) return 0;
    const raws = list.map((el) => {
      const current = textOf(el).replace(/\s+/g, " ").trim();
      const raw = originals.get(el) || current;
      originals.set(el, raw);
      return raw;
    });
    const outs = [];
    for (let i = 0; i < raws.length; i += 8) outs.push(...await translateMany(raws.slice(i, i + 8)));
    let done = 0;
    applying = true;
    list.forEach((el, i) => {
      const out = outs[i], raw = raws[i];
      if (!out || out === raw) return;
      memory.set(targetLang + "\n" + raw, out);
      el.dataset.lingua = "1";
      el.classList.add("lingua-t");
      el.title = raw;
      el.innerText = out;
      done += 1;
    });
    applying = false;
    return done;
  }
  function watch() {
    if (observer) return;
    observer = new MutationObserver(() => {
      if (applying || busy || showOriginal) return;
      clearTimeout(watchTimer);
      watchTimer = setTimeout(async () => {
        if (busy || showOriginal) return;
        busy = true;
        try {
          const done = await translateNodes(collect(document.querySelector("main") || document.body));
          if (done) setStatus("Kept up after LinkedIn redrew the page. " + done + " lines.");
        } finally { busy = false; }
      }, 700);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  async function scan() {
    if (busy || !enabled || showOriginal) return;
    busy = true;
    const start = window.scrollY;
    let done = 0;
    try {
      const cards = sectionCards();
      const queue = cards.length ? cards : [document.querySelector("main") || document.body];
      for (let i = 0; i < queue.length; i++) {
        setStatus("Reading section " + (i + 1) + " of " + queue.length + "\u2026");
        queue[i].scrollIntoView({ block: "center" });
        await new Promise((r) => setTimeout(r, 350));
        done += await translateNodes(collect(queue[i]));
      }
      done += await translateNodes(collect(document.querySelector("main") || document.body));
      window.scrollTo(0, start);
      watch();
      setStatus(done ? "Whole page done. " + done + " lines. It will fix lines LinkedIn redraws." : "Nothing new to translate.");
    } finally { busy = false; }
  }
  function restore() {
    document.querySelectorAll("[data-lingua='1']").forEach((el) => {
      const raw = originals.get(el);
      if (raw) el.innerText = raw;
    });
  }
  function bar() {
    if (document.getElementById("lingua-dock")) return;
    const dock = document.createElement("div");
    dock.id = "lingua-dock";
    dock.innerHTML = '<div id="lingua-panel"><div id="lingua-head"><b>Linguistica</b><button id="lingua-close" type="button" aria-label="Close">\u00d7</button></div><div style="font-size:11px;opacity:.75;margin-bottom:8px">No key. Whole page.</div><div id="lingua-status" style="font-size:12px;opacity:.9;margin-bottom:8px">Ready</div><label for="lingua-lang" style="font-size:11px;letter-spacing:.04em;text-transform:uppercase;opacity:.7">Your language</label><select id="lingua-lang"></select><button id="lingua-go" type="button">Translate now</button><button id="lingua-orig" type="button">Show original</button></div><button id="lingua-toggle" type="button" title="Linguistica">Li</button>';
    const sel = dock.querySelector("#lingua-lang");
    LANGS.forEach(([code, name]) => { const opt = document.createElement("option"); opt.value = code; opt.textContent = name; sel.appendChild(opt); });
    sel.value = targetLang;
    const panel = dock.querySelector("#lingua-panel");
    dock.querySelector("#lingua-toggle").onclick = () => { panel.style.display = panel.style.display === "none" ? "block" : "none"; };
    dock.querySelector("#lingua-close").onclick = () => { panel.style.display = "none"; };
    sel.onchange = () => {
      targetLang = sel.value;
      storageSet({ targetLang });
      memory.clear();
      document.querySelectorAll("[data-lingua]").forEach((el) => { const raw = originals.get(el); if (raw) el.innerText = raw; delete el.dataset.lingua; });
    };
    dock.querySelector("#lingua-go").onclick = () => scan();
    dock.querySelector("#lingua-orig").onclick = (ev) => {
      showOriginal = !showOriginal;
      ev.currentTarget.textContent = showOriginal ? "Show translated" : "Show original";
      if (showOriginal) { if (observer) observer.disconnect(); observer = null; restore(); }
      else scan();
    };
    document.body.appendChild(dock);
  }
  storageGet((s) => { targetLang = s.targetLang; enabled = s.enabled; if (!enabled) return; bar(); setStatus("One click reads every section."); });
})();
