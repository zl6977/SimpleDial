extensionApi.action.onClicked.addListener(async tab => {
  if (tab.incognito) return;
  try {
    const url = webUrl(tab.url).href;
    const thumbnail = await extensionApi.tabs.captureVisibleTab(tab.windowId, {format: 'jpeg', quality: 65});
    const [active] = await extensionApi.tabs.query({active: true, windowId: tab.windowId});
    if (active?.id !== tab.id || (await extensionApi.tabs.get(tab.id)).url !== tab.url) throw Error();
    await updateConfig(config => {
      let item = config.dials.find(dial => new URL(dial.url).href === url);
      if (!item) {
        item = createDial(config, url, tab.title || '');
        config.dials.push(item);
      }
      item.thumbnail = thumbnail;
      return config;
    });
    await extensionApi.action.setBadgeText({tabId: tab.id, text: '✓'});
    await extensionApi.action.setTitle({tabId: tab.id, title: msg('captureOk')});
  } catch {
    await extensionApi.action.setBadgeText({tabId: tab.id, text: '!'});
    await extensionApi.action.setTitle({tabId: tab.id, title: msg('captureFailed')});
  }
});

async function refreshThumbnail(id, originalUrl) {
  const site = (await readConfig()).dials.find(item => item.id === id && item.url === originalUrl);
  if (!site) return false;
  if (!await transferAllowed(['browsingActivity'])) return false;
  const url = httpsUrl(site.url).href;
  const backgroundCapture = typeof extensionApi.tabs.captureTab === 'function';
  const tab = backgroundCapture
    ? await extensionApi.tabs.create({url, active: false})
    : (await extensionApi.windows.create({url, type: 'popup', focused: false, width: 1000, height: 700})).tabs[0];
  try {
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      const state = await extensionApi.tabs.get(tab.id);
      if (state.incognito) return false;
      if (state.status === 'complete' && /^https:\/\//i.test(state.url)) {
        const options = {format: 'jpeg', quality: 65};
        if (!backgroundCapture && !state.active) return false;
        const thumbnail = backgroundCapture
          ? await extensionApi.tabs.captureTab(tab.id, options)
          : await extensionApi.tabs.captureVisibleTab(tab.windowId, options);
        const after = await extensionApi.tabs.get(tab.id);
        if (after.url !== state.url || (!backgroundCapture && !after.active)) return false;
        await updateConfig(config => {
          const item = config.dials.find(item => item.id === id && item.url === originalUrl);
          if (!item) throw Error();
          item.thumbnail = thumbnail;
          return config;
        });
        return true;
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
    return storage.set({allowExternalImages: false});
  }
});
