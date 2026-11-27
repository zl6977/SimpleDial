const extensionApi = globalThis.browser ?? globalThis.chrome;
let messages;
let languageVersion = 0;
const catalogs = new Map();

function msg(key, substitutions) {
  const entry = messages?.[key];
  if (!entry) return extensionApi.i18n.getMessage(key, substitutions);
  return entry.message.replace(/\$value\$/g, () => substitutions ?? '');
}

async function applyLanguage(language) {
  const version = ++languageVersion;
  const custom = ['en', 'zh_CN'].includes(language);
  if (custom && !catalogs.has(language)) {
    const response = await fetch(extensionApi.runtime.getURL('_locales/' + language + '/messages.json'));
    catalogs.set(language, await response.json());
  }
  if (version !== languageVersion) return;
  messages = custom ? catalogs.get(language) : undefined;
  if (typeof document === "undefined" || location.pathname.endsWith("_generated_background_page.html")) {
    await extensionApi.action.setTitle({title: msg("capture")});
  }
  if (typeof document === 'undefined' || !document.documentElement) return;
  document.documentElement.lang = custom ? language.replace('_', '-') : extensionApi.i18n.getUILanguage();
  const selector = document.querySelector('#language');
  if (selector) selector.value = custom ? language : 'auto';
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = msg(element.dataset.i18n);
  }
  for (const [marker, attribute] of [['data-i18n-aria', 'aria-label'], ['data-i18n-title', 'title']]) {
    for (const element of document.querySelectorAll('[' + marker + ']')) {
      element.setAttribute(attribute, msg(element.getAttribute(marker)));
    }
  }
}

extensionApi.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.preferences?.newValue?.language !== changes.preferences?.oldValue?.language) {
    applyLanguage(changes.preferences.newValue?.language);
  }
});
const initialLanguageVersion = languageVersion;
const languageReady = extensionApi.storage.local.get('preferences').then(({preferences}) => {
  if (languageVersion === initialLanguageVersion) return applyLanguage(preferences?.language);
});
