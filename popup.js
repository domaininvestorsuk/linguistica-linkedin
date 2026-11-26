const LANGS = [["en","English"],["es","Español"],["fr","Français"],["de","Deutsch"],["ja","日本語"],["ar","العربية"],["pt","Português"],["zh","中文"],["hi","हिन्दी"],["ru","Русский"],["it","Italiano"],["ko","한국어"]];
const lang = document.getElementById("lang");
const enabled = document.getElementById("enabled");
const ok = document.getElementById("ok");
LANGS.forEach(([code, name]) => {
  const o = document.createElement("option");
  o.value = code;
  o.textContent = name;
  lang.appendChild(o);
});
chrome.storage.sync.get(["targetLang", "enabled"], (s) => {
  lang.value = s.targetLang || "en";
  enabled.checked = s.enabled !== false;
});
function save() {
  chrome.storage.sync.set({ targetLang: lang.value, enabled: enabled.checked }, () => {
    ok.textContent = "Saved. Reload the LinkedIn tab.";
  });
}
lang.onchange = save;
enabled.onchange = save;
