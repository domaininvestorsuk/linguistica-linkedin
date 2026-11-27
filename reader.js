/* Reads messy LinkedIn markup. Loaded before content.js. Also used by the DOM tests. */
(function (root) {
  const SKIP_TEXT = /^(like|comment|repost|send|follow|connect|message|apply|pending|home|my network|jobs|messaging|notifications|me|reply|share|more|see more|show more|see all|show all)$/i;
  const ACTION = /^(follow|following|connect|message|pending|apply|like|comment|repost|send|reply|share|save|more|see more|show more|show all|see all)$/i;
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
    "services",
    "activity",
    "featured",
  ];

  function clean(text) {
    return String(text || "").replace(/\s+/g, " ").trim();
  }

  function needsTranslation(text, targetLang) {
    if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0600-\u06ff\u0400-\u04ff\u0900-\u097f]/.test(text)) return true;
    if ((targetLang || "en") === "en" && /^[\x00-\x7F\s\u00b7\u2022,.\-\u2013\u2014/()&+]+$/.test(text)) return false;
    return true;
  }

  function inChromeControl(el) {
    const button = el.closest("button");
    if (!button) return false;
    if (button.closest("#lingua-dock")) return true;
    const label = clean(button.innerText || button.getAttribute("aria-label") || "");
    if (ACTION.test(label)) return true;
    return /^(?:\u2026|\.\.\.)?\s*more$/i.test(label) || /^(see|show)\s+(more|all)$/i.test(label);
  }

  function isLeaf(el) {
    for (const child of el.children) {
      if (!child || child.nodeType !== 1) continue;
      if (child.classList && child.classList.contains("visually-hidden")) continue;
      const hidden = child.getAttribute && child.getAttribute("aria-hidden") === "true";
      const selfHidden = el.getAttribute && el.getAttribute("aria-hidden") === "true";
      if (hidden && selfHidden) continue;
      const text = clean(child.innerText || child.textContent || "");
      if (text.length >= 2) return false;
    }
    return true;
  }

  function collect(scope, targetLang) {
    const rootEl = scope && scope.querySelectorAll ? scope : scope && scope.body;
    if (!rootEl || !rootEl.querySelectorAll) return [];
    const nodes = rootEl.querySelectorAll("h1,h2,h3,h4,p,li,span,a,div,strong,td");
    const out = [];
    const seen = new Set();
    nodes.forEach((el) => {
      if (seen.has(el)) return;
      if (el.dataset && el.dataset.lingua === "1") return;
      if (el.closest("#lingua-dock, nav, header.global-nav, footer, input, textarea, [contenteditable='true'], .visually-hidden")) return;
      if (inChromeControl(el)) return;
      if (!isLeaf(el)) return;
      const raw = clean(el.innerText || el.textContent || "");
      if (raw.length < 2 || raw.length > 1800) return;
      if (SKIP_TEXT.test(raw)) return;
      if (!needsTranslation(raw, targetLang)) return;
      seen.add(el);
      out.push(el);
    });
    return out;
  }

  function cardForAnchor(anchor) {
    const section = anchor.closest("section");
    if (section && clean(section.innerText || "").length > 12) return section;
    const next = anchor.nextElementSibling;
    if (next && clean(next.innerText || "").length > 8) return next;
    return anchor.parentElement || anchor;
  }

  function cards(doc) {
    const list = [];
    const seen = new Set();
    const add = (el) => {
      if (!el || seen.has(el)) return;
      if (el.closest && el.closest("#lingua-dock, nav, header.global-nav")) return;
      seen.add(el);
      list.push(el);
    };
    const main = doc.querySelector("main") || doc.querySelector(".scaffold-layout__main") || doc.body;
    SECTION_IDS.forEach((id) => {
      const anchor = doc.getElementById(id);
      if (anchor) add(cardForAnchor(anchor));
    });
    doc.querySelectorAll("main section, .scaffold-layout__main section, main h2").forEach((el) => {
      add(el.closest("section") || el.parentElement || el);
    });
    if (!list.length && main) add(main);
    return list;
  }

  root.LinguaRead = { collect, cards, needsTranslation, clean };
})(typeof globalThis !== "undefined" ? globalThis : this);
