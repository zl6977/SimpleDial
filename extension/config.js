const storage = extensionApi.storage.local;
const systemDark = globalThis.matchMedia?.('(prefers-color-scheme: dark)');

function webUrl(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol)) throw Error(msg('webUrl'));
  return url;
}

const firefoxConsent = Boolean(extensionApi.runtime.getManifest().browser_specific_settings?.gecko);

function requestTransfer(categories, origins = []) {
  const permissions = {};
  if (origins.length) permissions.origins = origins;
  if (firefoxConsent && categories.length) permissions.data_collection = categories;
  if (!Object.keys(permissions).length) return Promise.resolve(true);
  return extensionApi.permissions.request(permissions);
}

async function transferAllowed(categories) {
  if (!firefoxConsent) return true;
  const granted = await extensionApi.permissions.getAll();
  return categories.every(category => granted.data_collection?.includes(category));
}

function httpsUrl(value) {
  const url = webUrl(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw Error(msg('httpsRequired'));
  return url;
}

async function setExternalImages(enabled) {
  const allowed = enabled && await requestTransfer(['browsingActivity']);
  await storage.set({allowExternalImages: allowed, externalImagesOptIn: allowed});
  return allowed;
}

async function externalImagesAllowed() {
  const {allowExternalImages, externalImagesOptIn} = await storage.get({
    allowExternalImages: false,
    externalImagesOptIn: false,
  });
  // Older versions could grant Firefox's data permission through the screenshot action.
  return allowExternalImages === true && (!firefoxConsent || externalImagesOptIn === true)
    && await transferAllowed(['browsingActivity']);
}

function displayImage(value, allowExternal) {
  if (/^data:image\/(png|webp|jpeg|gif|avif);base64,/i.test(value)) return value;
  if (allowExternal && /^https:\/\//i.test(value)) {
    try { return httpsUrl(value).href; } catch { return ''; }
  }
  return '';
}

function createDial(config, url, title) {
  const group = config.groups[0].id;
  const highest = field => config.dials.reduce((max, dial) => Math.max(max, dial[field]), 0);
  return {id: highest('id') + 1, position: highest('position') + 1, idgroup: group,
    title, url, thumbnail: '', ts_created: Math.floor(Date.now() / 1000)};
}

async function migrateSimpleDial() {
  await navigator.locks.request('simpledial-upgrade', async () => {
    const {simpleDialMigrated} = await storage.get('simpleDialMigrated');
    if (simpleDialMigrated) return;
    const data = await storage.get(null);
    const config = data.config || legacyConfig(data);
    const patch = {simpleDialMigrated: true};
    if (data.config || config.dials.length) Object.assign(patch, nativeData(config));
    else if (Object.keys(data).length === 0) {
      patch.preferences = {rows: 4, columns: 6};
      patch.allowExternalImages = true;
    }
    await storage.set(patch);
  });
}

// Only settings used by this extension belong in backups and WebDAV files.
function portablePreferences(source = {}) {
  function pick(object, keys) {
    return Object.fromEntries(keys.filter(key => Object.hasOwn(object, key)).map(key => [key, object[key]]));
  }
  const result = pick(source, ['columns','rows','spacing','rowSpacing','maxWidth','centeredLayout','centerVertically','defaultGroupName','orderBy','openInNewTab','hidePageActions','language', ...marginKeys]);
  if (source.bookmarks) result.bookmarks = pick(source.bookmarks, ['thumbnailRatio','showTitle','cardColor']);
  if (source.theme) {
    result.theme = pick(source.theme, ['theme']);
    for (const mode of ['light','dark']) {
      if (source.theme[mode]) result.theme[mode] = pick(source.theme[mode], ['backgroundColor','backgroundImage']);
    }
  }
  return result;
}

function migrateCardColor(config) {
  const defaults = config.preferences.bookmarks;
  if (!defaults || !Object.hasOwn(defaults, 'cardColor')) return config;
  if (/^#[0-9a-f]{6}$/i.test(defaults.cardColor)) {
    for (const item of config.dials) item.cardColor ??= defaults.cardColor;
  }
  delete defaults.cardColor;
  return config;
}

function nativeData(config) {
  migrateCardColor(config);
  const home = config.groups.find(group => group.id === 0);
  const preferences = portablePreferences(config.preferences);
  if (home) preferences.defaultGroupName = home.title;
  return {bookmarks: config.dials, groups: config.groups.filter(group => group.id !== 0), preferences};
}

function legacyConfig(data) {
  const legacy = Object.entries(data).filter(([key]) => key.startsWith('dial-'));
  const initial = {dials: [], groups: [{id: 0, title: 'Home', position: 0}], preferences: {}};
  for (const [, item] of legacy.sort((a,b) => a[1].created - b[1].created)) {
    initial.dials.push(createDial(initial, item.url, item.title));
  }
  return initial;
}

async function readConfig() {
  await migrateSimpleDial();
  const data = await storage.get({bookmarks: [], groups: [], preferences: {}});
  const home = {id: 0, title: data.preferences.defaultGroupName || 'Home', position: 0};
  return migrateCardColor({dials: data.bookmarks, groups: [home, ...data.groups.filter(group => group.id !== 0)], preferences: portablePreferences(data.preferences)});
}

function updateConfig(change) {
  return navigator.locks.request('config', async () => {
    const next = await change(await readConfig());
    await storage.set(nativeData(next));
  });
}

// Replace data and record the previous state in the same storage write.
function replaceWithRestorePoint(reason, replacement) {
  return navigator.locks.request('config', async () => {
    const current = await readConfig();
    const {restorePoints} = await storage.get({restorePoints: []});
    const next = validateConfig(await replacement(current, restorePoints));
    const point = {id: crypto.randomUUID(), time: Date.now(), reason, config: current};
    await storage.set({...nativeData(next), restorePoints: [point, ...restorePoints].slice(0, 5)});
  });
}

function validateConfig(config) {
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  if (!record(config) || !Array.isArray(config.dials) || !Array.isArray(config.groups)
      || !config.groups.length || !record(config.preferences)) throw Error(msg('configFields'));
  const groups = new Set();
  for (const group of config.groups) {
    if (!record(group) || !Number.isSafeInteger(group.id) || groups.has(group.id)) throw Error(msg('invalidGroup'));
    groups.add(group.id);
  }
  const ids = new Set();
  for (const dial of config.dials) {
    if (!record(dial) || !Number.isSafeInteger(dial.id) || ids.has(dial.id)
        || !groups.has(dial.idgroup) || !Number.isSafeInteger(dial.position)
        || typeof dial.title !== 'string') throw Error(msg('invalidSite'));
    webUrl(dial.url);
    ids.add(dial.id);
  }
  const theme = config.preferences.theme;
  if (theme !== undefined && (!record(theme) || ['light','dark'].some(
    mode => theme[mode] !== undefined && !record(theme[mode])))) throw Error(msg('invalidBackground'));
  return config;
}

function background(config) {
  const theme = config.preferences.theme || {};
  const mode = ['light','dark'].includes(theme.theme) ? theme.theme : systemDark.matches ? 'dark' : 'light';
  const settings = theme[mode] || {};
  const color = /^#(?:[a-f\d]{6}|[a-f\d]{8})$/i.test(settings.backgroundColor)
    ? settings.backgroundColor : mode === 'dark' ? '#171b19' : '#f5f6f4';
  const image = String(settings.backgroundImage || '').replace(/^url\((["']?)(.*?)\1\)$/i, '$2');
  return {color, image: /^(?:https?:\/\/|data:image\/(?:png|jpeg|webp|gif|avif);base64,)/i.test(image) ? image : ''};
}

const marginKeys = ['marginTop', 'marginLeft'];

function layoutSettings(p) {
  function number(key, fallback, min, max) {
    const value = Number(p[key]);
    return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
  }
  const ratio = Number(p.bookmarks?.thumbnailRatio);
  const margins = Object.fromEntries(marginKeys.map(key => [key, Number.isSafeInteger(p[key]) && p[key] >= 0 ? p[key] : null]));
  const spacing = number('spacing', 12, 0, 100);
  return {...margins,
    showTitle: Boolean(Number(p.bookmarks?.showTitle ?? true)),
    thumbnailRatio: Number.isFinite(ratio) && ratio > 0 ? ratio : 1.75,
    columns: number('columns', 4, 1, 24), rows: number('rows', 0, 0, 50),
    spacing, rowSpacing: number('rowSpacing', spacing, 0, 100), maxWidth: number('maxWidth', 1120, 200, 6000),
    centerVertically: margins.marginTop === null && Boolean(Number(p.centerVertically)),
    centeredLayout: margins.marginLeft === null && (p.centeredLayout === undefined || Boolean(Number(p.centeredLayout)))};
}

function sortedGroups(config) {
  return config.groups.slice().sort((a, b) => a.position - b.position);
}

function moveToGroup(config, items, group) {
  const slots = groupSlots(config, group);
  for (const [index, card] of slots) card.slotIndex = index;
  let index = 0;
  for (const item of items) {
    while (slots.has(index)) index++;
    item.idgroup = group;
    item.slotIndex = item.position = index++;
  }
}

function orderedGroup(config, group) {
  return config.dials.filter(dial => dial.idgroup === group).sort((a,b) => a.position - b.position);
}

// Older backups use position as a sort key. Only explicit slot indices designate holes.
function groupSlots(config, group) {
  const slots = new Map();
  const unplaced = [];
  for (const item of orderedGroup(config, group)) {
    if (Number.isSafeInteger(item.slotIndex) && item.slotIndex >= 0 &&
        item.slotIndex < Number.MAX_SAFE_INTEGER && !slots.has(item.slotIndex)) {
      slots.set(item.slotIndex, item);
    } else unplaced.push(item);
  }
  let free = 0;
  for (const item of unplaced) {
    while (slots.has(free)) free++;
    slots.set(free++, item);
  }
  return slots;
}

function placeDial(config, item, index, insert = false) {
  const slots = groupSlots(config, item.idgroup);
  if (insert && slots.has(index)) throw Error(msg('slotTaken'));
  const indices = [...slots.keys()].sort((a, b) => a - b);
  const source = indices.find(key => slots.get(key).id === item.id);
  if (source !== undefined && slots.has(index)) {
    // Shift occupied cards in display order, leaving unrelated empty slots in place.
    const between = indices.filter(key => key >= Math.min(source, index) && key <= Math.max(source, index));
    if (source > index) between.reverse();
    for (let n = 0; n + 1 < between.length; n++) slots.set(between[n], slots.get(between[n + 1]));
  } else if (source !== undefined) slots.delete(source);
  slots.set(index, item);
  for (const [key, dial] of slots) {
    dial.slotIndex = key;
    dial.position = key;
  }
  config.preferences.orderBy = 'manual';
}
