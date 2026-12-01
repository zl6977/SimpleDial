import {addCard, saveCardScreenshot} from './cards.js';
import {extensionApi, msg} from './i18n.js';
import {requireHttpOrHttpsUrl, requireHttpsUrlWithoutCredentials} from './urls.js';
import {initializeConfig, readConfig, updateConfig} from './config.js';
import {externalImagesAllowed, setExternalImages} from './permissions.js';

const screenshotOptions = {format: 'jpeg', quality: 65};

extensionApi.runtime.onInstalled.addListener(async ({reason}) => {
  if (reason === 'install') await initializeConfig(config => addCard(config, 'https://example.com/', msg('starterSiteTitle')));
});

extensionApi.action.onClicked.addListener(async tab => {
  if (tab.incognito) return;
  try {
    const page = requireHttpOrHttpsUrl(tab.url);
    const thumbnail = await extensionApi.tabs.captureVisibleTab(tab.windowId, screenshotOptions);
    const [active] = await extensionApi.tabs.query({active: true, windowId: tab.windowId});
    if (active?.id !== tab.id || (await extensionApi.tabs.get(tab.id)).url !== tab.url) throw Error();
    await updateConfig(config => saveCardScreenshot(config, page, tab.title, thumbnail));
    await extensionApi.action.setBadgeText({tabId: tab.id, text: '✓'});
    await extensionApi.action.setTitle({tabId: tab.id, title: msg('captureOk')});
  } catch {
    await extensionApi.action.setBadgeText({tabId: tab.id, text: '!'});
    await extensionApi.action.setTitle({tabId: tab.id, title: msg('captureFailed')});
  }
});

async function refreshThumbnail(id, originalUrl) {
  const site = (await readConfig()).cards.find(item => item.id === id && item.url === originalUrl);
  if (!site || !await externalImagesAllowed()) return false;
  if (!await extensionApi.permissions.contains({origins: ['<all_urls>']})) return false;
  const url = requireHttpsUrlWithoutCredentials(site.url.trim()).href;
  const backgroundCapture = typeof extensionApi.tabs.captureTab === 'function';
  const tab = backgroundCapture
    ? await extensionApi.tabs.create({url, active: false})
    : (await extensionApi.windows.create({url, type: 'popup', focused: false, width: 1000, height: 700})).tabs[0];
  try {
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      const state = await extensionApi.tabs.get(tab.id);
      if (state.incognito) return false;
      if (state.status === 'complete') {
        if (!/^https:\/\//i.test(state.url) || (!backgroundCapture && !state.active)) return false;
        const thumbnail = backgroundCapture
          ? await extensionApi.tabs.captureTab(tab.id, screenshotOptions)
          : await extensionApi.tabs.captureVisibleTab(tab.windowId, screenshotOptions);
        const after = await extensionApi.tabs.get(tab.id);
        return after.url === state.url && (backgroundCapture || after.active) ? thumbnail : false;
      }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    return false;
  } finally {
    await extensionApi.tabs.remove(tab.id).catch(() => {});
  }
}
extensionApi.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.tab?.incognito || message.type !== 'refresh-thumbnail') return false;
  refreshThumbnail(message.id, message.url).then(respond, () => respond(false));
  return true;
});

extensionApi.permissions.onRemoved.addListener(removed => {
  if (removed.data_collection?.includes('browsingActivity')) {
    return setExternalImages(false);
  }
});
