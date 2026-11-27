(() => {
  if (window.__linguisticaStarted) return;
  window.__linguisticaStarted = true;

  const LANGS = [
    ["en", "English"],
    ["es", "Espa\u00f1ol"],
    ["fr", "Fran\u00e7ais"],
    ["de", "Deutsch"],
    ["ja", "\u65e5\u672c\u8a9e"],
    ["ar", "\u0627\u0644\u0639\u0631\u0628\u064a\u0629"],
    ["pt", "Portugu\u00eas"],
    ["zh", "\u4e2d\u6587"],
    ["hi", "\u0939\u093f\u0928\u094d\u0926\u0940"],
    ["ru", "\u0420\u0443\u0441\u0441\u043a\u0438\u0439"],
    ["it", "Italiano"],
    ["ko", "\ud55c\uad6d\uc5b4"],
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
    if (targetLang === "en" && /^[\x00-\x7F\s\u00b7\u2022,.\-\u2013\u2014/()&+]+$/.test(text)) return false;
    return true;
  }

  const ACTION = /^(follow|following|connect|message|pending|apply|like|comment|repost|send|reply|share|save|more|see more|show more|show all|see all)$/i;

  function cardFromHeading(heading) {
    const section = heading.closest("section");
    if (section) return section;
    let el = heading.parentElement;
    while (el && el.parentElement && el.parentElement !== document.body) {
      const parent = el.parentElement;
      if (parent.tagName === "MAIN" || parent.classList?.contains("scaffold-layout__main")) break;
      if (parent.querySelectorAll("h2").length > 1) break;
      el = parent;
    }
    return el;
  }

  function sectionCards() {
    const cards = [];
    const seen = new Set();
    const add = (el) => {
      if (!(el instanceof HTMLElement) || seen.has(el)) return;
      if (el.closest("#lingua-dock, nav, header.global-nav")) return;
      seen.add(el);
      cards.push(el);
    };
    const top = document.querySelector("main h1, .scaffold-layout__main h1");
    if (top) add(cardFromHeading(top));
    for (const id of SECTION_IDS) {
      const anchor = document.getElementById(id);
      if (!anchor) continue;
      add(anchor.closest("section") || cardFromHeading(anchor) || anchor.parentElement);
    }
    document.querySelectorAll("main section, .scaffold-layout__main section").forEach(add);
    document.querySelectorAll("main h2, .scaffold-layout__main h2").forEach((heading) => {
      add(cardFromHeading(heading));
    });
    return cards;
  }

  function inChromeControl(el) {
    const button = el.closest("button");
    if (!button || button.closest("#lingua-dock")) return Boolean(button);
    const label = (button.innerText || button.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
    return ACTION.test(label);
  }

  function collect(scope) {
    const root = scope || document.querySelector("main") || document.body;
    const selector = [
      "h1",
      "h2",
      "h3",
      "p",
      "span.break-words",
      "span[aria-hidden='true']",
      "a",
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
    const all = [...root.querySelectorAll(selector)].filter((el) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.dataset.lingua === "1") return false;
      if (el.closest("#lingua-dock, nav, header.global-nav, input, textarea, [contenteditable='true'], .visually-hidden")) return false;
      if (inChromeControl(el)) return false;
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
    });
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

  async function translateNodes(nodes) {
    const list = nodes.filter((el) => el.isConnected && el.dataset.lingua !== "1");
    if (!list.length) return 0;
    const raws = list.map((el) => originals.get(el) || textOf(el).replace(/\s+/g, " ").trim());
    list.forEach((el, i) => originals.set(el, raws[i]));
    const outs = [];
    for (let i = 0; i < raws.length; i += 40) {
      const part = await translateMany(raws.slice(i, i + 40));
      outs.push(...part);
    }
    let done = 0;
    list.forEach((el, i) => {
      const out = outs[i];
      const raw = raws[i];
      if (!out || out === raw) return;
      el.dataset.lingua = "1";
      el.classList.add("lingua-t");
      el.title = raw;
      el.innerText = out;
      done += 1;
    });
    return done;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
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
        const card = queue[i];
        setStatus("Reading section " + (i + 1) + " of " + queue.length + "\u2026");
        card.scrollIntoView({ block: "start" });
        await sleep(500);
        done += await translateNodes(collect(card));
        const height = card.getBoundingClientRect().height;
        if (height > window.innerHeight * 1.2) {
          const top = card.getBoundingClientRect().top + window.scrollY;
          const steps = Math.min(6, Math.ceil(height / (window.innerHeight * 0.75)));
          for (let step = 1; step < steps; step++) {
            window.scrollTo(0, top + step * window.innerHeight * 0.75);
            await sleep(400);
            done += await translateNodes(collect(card));
          }
        }
      }
      const main = document.querySelector("main") || document.body;
      done += await translateNodes(collect(main));
      window.scrollTo(0, start);
      setStatus(done ? "Whole page done. " + done + " lines changed." : "Nothing new to translate.");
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
    dock.innerHTML =
      '<div id="lingua-panel">' +
      '<div id="lingua-head"><b>Linguistica</b><button id="lingua-close" type="button" aria-label="Close">\u00d7</button></div>' +
      '<div style="font-size:11px;opacity:.75;margin-bottom:8px">No key. Whole page.</div>' +
      '<div id="lingua-status" style="font-size:12px;opacity:.9;margin-bottom:8px">Ready</div>' +
      '<label for="lingua-lang" style="font-size:11px;letter-spacing:.04em;text-transform:uppercase;opacity:.7">Your language</label>' +
      '<select id="lingua-lang"></select>' +
      '<button id="lingua-go" type="button">Translate now</button>' +
      '<button id="lingua-orig" type="button">Show original</button>' +
      "</div>" +
      '<button id="lingua-toggle" type="button" title="Linguistica">Li</button>';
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
    setStatus("One click reads every section.");
  });
})();
