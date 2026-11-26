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

  const SKIP_TEXT = /^(like|comment|repost|send|follow|connect|message|apply|pending|home|my network|jobs|messaging|notifications|me|reply|share|more|see more|show more|see all|show all)$/i;
  const SECTION_IDS = [
    "about",
    "experience",
    "education",
    "skills",
    "interests",
    "languages",
    "licenses_and_certifications",
    "volunteering_experience",
    "projects",
    "honors_and_awards",
    "publications",
    "courses",
  ];

  function needsTranslation(text) {
    if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0600-\u06ff\u0400-\u04ff\u0900-\u097f]/.test(text)) return true;
    if (targetLang === "en" && /^[\x00-\x7F\s·•,.\-\u2013\u2014/()&+]+$/.test(text)) return false;
    return true;
  }

  function profileRoots() {
    const roots = [];
    for (const id of SECTION_IDS) {
      const anchor = document.getElementById(id);
      const section = anchor?.closest("section") || anchor?.parentElement;
      if (section) roots.push(section);
    }
    document.querySelectorAll("section.artdeco-card, section.pv-profile-card").forEach((section) => {
      if (!roots.includes(section)) roots.push(section);
    });
    return roots;
  }

  function expandSections() {
    profileRoots().forEach((root) => {
      root.querySelectorAll("button.inline-show-more-text__button").forEach((button) => {
        try {
          button.click();
        } catch {
          /* ignore */
        }
      });
    });
  }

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
      "span[aria-hidden='true']",
      ".inline-show-more-text",
      "[data-view-name='profile-component-entity'] .t-bold",
      "[data-view-name='profile-component-entity'] .t-normal",
      "[class*='pvs-entity'] span[aria-hidden='true']",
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
    const profileFirst = [];
    profileRoots().forEach((root) => {
      root.querySelectorAll("span[aria-hidden='true'], .inline-show-more-text").forEach((el) => profileFirst.push(el));
    });
    const all = [...profileFirst, ...scope.querySelectorAll(selector)].filter((el) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.closest("#lingua-dock, nav, header.global-nav, button, input, textarea, [contenteditable='true'], .visually-hidden")) return false;
      if (el.querySelector("span[aria-hidden='true']")) return false;
      const raw = (originals.get(el) || textOf(el)).replace(/\s+/g, " ").trim();
      if (raw.length < 2 || raw.length > 1800) return false;
      if (SKIP_TEXT.test(raw)) return false;
      if (!needsTranslation(raw)) return false;
      return true;
    });
    const seen = new Set();
    return all.filter((el) => {
      if (seen.has(el)) return false;
      seen.add(el);
      return true;
    }).slice(0, 180);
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
    expandSections();
    await new Promise((resolve) => setTimeout(resolve, 350));
    const nodes = collect();
    if (!nodes.length) {
      setStatus("Nothing on this page to translate.");
      return;
    }
    busy = true;
    setStatus("Translating profile, experience, education, and skills…");
    let done = 0;
    try {
      const raws = nodes.map((el) => originals.get(el) || textOf(el).replace(/\s+/g, " ").trim());
      nodes.forEach((el, i) => originals.set(el, raws[i]));
      const outs = [];
      for (let i = 0; i < raws.length; i += 40) {
        const part = await translateMany(raws.slice(i, i + 40));
        outs.push(...part);
      }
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
      setStatus(done ? done + " lines are in your language, including experience." : "Nothing new to translate.");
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
    setStatus("Translate experience, education, and skills too.");
  });
})();
