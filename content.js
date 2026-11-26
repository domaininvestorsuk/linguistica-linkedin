(() => {
  if (window.__linguisticaStarted) return;
  window.__linguisticaStarted = true;

  const LANGS = [
    ["en", "English"],
    ["es", "Español"],
    ["fr", "Français"],
    ["de", "Deutsch"],
    ["ja", "日本語"],
    ["ar", "العربية"],
    ["pt", "Português"],
    ["zh", "中文"],
    ["hi", "हिन्दी"],
    ["ru", "Русский"],
    ["it", "Italiano"],
    ["ko", "한국어"],
  ];

  let targetLang = "en";
  let enabled = true;
  let showOriginal = false;
  let busy = false;
  const originals = new WeakMap();

  function storageGet(cb) {
    if (globalThis.chrome?.storage?.sync) {
      chrome.storage.sync.get(["targetLang", "enabled"], (s) => {
        cb({ targetLang: s.targetLang || "en", enabled: s.enabled !== false });
      });
      return;
    }
    cb({ targetLang: "en", enabled: true });
  }

  function storageSet(patch) {
    if (globalThis.chrome?.storage?.sync) chrome.storage.sync.set(patch);
  }

  function setStatus(text) {
    const el = document.getElementById("lingua-status");
    if (el) el.textContent = text;
  }

  function textOf(el) {
    return (el.innerText || el.textContent || "").trim();
  }

  const SKIP_TEXT = /^(like|comment|repost|send|follow|connect|message|apply|pending|home|my network|jobs|messaging|notifications|me|reply|share|more|see more|show more|see all)$/i;

  function collect() {
    const scope =
      document.querySelector("main") ||
      document.querySelector(".scaffold-layout") ||
      document.body;
    const selector = [
      "h1",
      "h2",
      "h3",
      "p",
      "span.break-words",
      "[class*='update-components-text']",
      "[class*='update-components-actor__name']",
      "[class*='update-components-actor__description']",
      "[class*='entity-result__title-text']",
      "[class*='entity-result__primary-subtitle']",
      "[class*='entity-result__secondary-subtitle']",
      "[class*='job-card-list__title']",
      "[class*='job-card-container__primary-description']",
      "[class*='job-card-container__metadata']",
      "[class*='jobs-unified-top-card__job-title']",
      "[class*='jobs-unified-top-card__company-name']",
      "[class*='jobs-unified-top-card__subtitle']",
      "[class*='msg-s-event-listitem__body']",
      "[class*='comments-comment-item__main-content']",
      "[class*='text-heading']",
    ].join(",");
    const all = [...scope.querySelectorAll(selector)].filter((el) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.closest("#lingua-dock, nav, header.global-nav, button, input, textarea, [contenteditable='true']")) return false;
      const raw = (originals.get(el) || textOf(el)).replace(/\s+/g, " ").trim();
      if (raw.length < 2 || raw.length > 1800) return false;
      if (SKIP_TEXT.test(raw)) return false;
      return true;
    });
    const set = new Set(all);
    return all
      .filter((el) => ![...el.querySelectorAll(selector)].some((child) => set.has(child)))
      .slice(0, 60);
  }

  function translateMany(texts) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: "translateMany", texts, target: targetLang }, (res) => {
          if (chrome.runtime.lastError || !res?.ok) resolve(texts.map(() => null));
          else resolve(res.texts);
        });
      } catch {
        resolve(texts.map(() => null));
      }
    });
  }

  async function scan() {
    if (busy || !enabled || showOriginal) return;
    const nodes = collect();
    if (!nodes.length) {
      setStatus("Nothing on this page to translate.");
      return;
    }
    busy = true;
    setStatus("Translating page, posts, names, and jobs…");
    let done = 0;
    try {
      const raws = nodes.map((el) => originals.get(el) || textOf(el).replace(/\s+/g, " ").trim());
      nodes.forEach((el, i) => originals.set(el, raws[i]));
      const outs = await translateMany(raws);
      nodes.forEach((el, i) => {
        const out = outs[i];
        const raw = raws[i];
        if (!out || out === raw) return;
        el.dataset.lingua = "1";
        el.classList.add("lingua-t");
        el.title = raw;
        el.innerText = out;
        done += 1;
      });
      setStatus(done ? done + " bits of this page are in your language." : "Nothing new to translate.");
    } finally {
      busy = false;
    }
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
    dock.style.cssText =
      "position:fixed;right:12px;bottom:22%;z-index:2147483000;font:13px/1.35 system-ui,sans-serif";
    dock.innerHTML =
      '<button id="lingua-toggle" type="button" style="width:44px;height:44px;border:0;border-radius:14px;background:#0b1f33;color:#fffcf6;font-weight:750;cursor:pointer">Li</button>' +
      '<div id="lingua-panel" style="display:none;position:absolute;right:0;bottom:52px;width:280px;padding:14px;border-radius:16px;background:#0b1f33;color:#fffcf6;box-shadow:0 18px 40px rgb(0 0 0 / .32)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><b>Linguistica</b><button id="lingua-close" type="button" style="background:transparent;color:#fffcf6;border:0;font-size:18px;cursor:pointer">×</button></div>' +
      '<div style="font-size:11px;opacity:.7;margin-bottom:8px">No key. Whole page.</div>' +
      '<div id="lingua-status" style="font-size:12px;opacity:.85;margin-bottom:8px">Ready</div>' +
      '<label for="lingua-lang" style="font-size:11px;letter-spacing:.04em;text-transform:uppercase;opacity:.7">Your language</label>' +
      '<select id="lingua-lang" style="width:100%;height:34px;margin:6px 0 8px;border-radius:8px;border:1px solid rgb(255 255 255 / .18);background:#16324c;color:#fffcf6"></select>' +
      '<button id="lingua-go" type="button" style="width:100%;height:34px;border:0;border-radius:8px;background:#fffcf6;color:#0b1f33;font-weight:700;cursor:pointer">Translate now</button>' +
      '<button id="lingua-orig" type="button" style="width:100%;height:34px;margin-top:8px;border-radius:8px;border:1px solid rgb(255 255 255 / .25);background:transparent;color:#fffcf6;cursor:pointer">Show original</button>' +
      "</div>";
    const sel = dock.querySelector("#lingua-lang");
    LANGS.forEach(([code, name]) => {
      const opt = document.createElement("option");
      opt.value = code;
      opt.textContent = name;
      sel.appendChild(opt);
    });
    sel.value = targetLang;
    const panel = dock.querySelector("#lingua-panel");
    dock.querySelector("#lingua-toggle").onclick = () => {
      panel.style.display = panel.style.display === "none" ? "block" : "none";
    };
    dock.querySelector("#lingua-close").onclick = () => {
      panel.style.display = "none";
    };
    sel.onchange = () => {
      targetLang = sel.value;
      storageSet({ targetLang });
      document.querySelectorAll("[data-lingua]").forEach((el) => {
        const raw = originals.get(el);
        if (raw) el.innerText = raw;
        delete el.dataset.lingua;
      });
    };
    dock.querySelector("#lingua-go").onclick = () => scan();
    dock.querySelector("#lingua-orig").onclick = (ev) => {
      showOriginal = !showOriginal;
      ev.currentTarget.textContent = showOriginal ? "Show translated" : "Show original";
      if (showOriginal) restore();
      else scan();
    };
    document.body.appendChild(dock);
  }

  storageGet((s) => {
    targetLang = s.targetLang;
    enabled = s.enabled;
    if (!enabled) return;
    bar();
    setStatus("Translate posts, names, jobs, and headers.");
  });
})();
