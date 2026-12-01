import {extensionApi, msg} from './i18n.js';

export const storage = extensionApi.storage.local;

export const layoutFields = ['columns', 'rows', 'spacing', 'rowSpacing', 'maxWidth'];
export const marginKeys = ['marginTop', 'marginLeft'];

function pickFields(source, keys) {
  return Object.fromEntries(keys.filter(key => Object.hasOwn(source, key)).map(key => [key, source[key]]));
}

function portablePreferences(source = {}) {
  const result = pickFields(source, [...layoutFields, ...marginKeys, 'centeredLayout', 'centerVertically',
    'defaultGroupName', 'openInNewTab', 'hidePageActions', 'language']);
  if (source.cards) result.cards = pickFields(source.cards, ['thumbnailRatio','showTitle']);
  if (source.theme) {
    result.theme = pickFields(source.theme, ['theme']);
    for (const mode of ['light','dark']) {
      if (source.theme[mode]) result.theme[mode] = pickFields(source.theme[mode], ['backgroundColor','backgroundImage']);
    }
  }
  return result;
}

const cardFields = [
  'id', 'idgroup', 'title', 'url', 'thumbnail',
  'thumbnailRatio', 'cardColor', 'showTitle',
];
const portableGroupFields = ['id', 'title'];

export function portableConfig(config) {
  return {
    cards: config.cards.map(card => pickFields(card, cardFields)),
    groups: config.groups.map(group => pickFields(group, portableGroupFields)),
    preferences: portablePreferences(config.preferences),
  };
}

export function nativeData({cards, groups, preferences}) {
  const home = groups.find(group => group.id === 0);
  return {
    cards,
    groups: groups.filter(group => group.id !== 0),
    preferences: home ? {...preferences, defaultGroupName: home.title} : preferences,
  };
}

const initialLayout = {columns: 4, rows: 2};
export const configStorageKeys = ['cards', 'groups', 'preferences'];

export function configFromStorage({cards = [], groups = [], preferences = initialLayout}) {
  const home = {id: 0, title: preferences.defaultGroupName || 'Home'};
  return portableConfig({cards, groups: [home, ...groups.filter(group => group.id !== 0)], preferences});
}

export async function readConfig() {
  return configFromStorage(await storage.get(configStorageKeys));
}

export async function initializeConfig(seedConfig) {
  const stored = await storage.get(configStorageKeys);
  if (stored.cards !== undefined) return configFromStorage(stored);
  return navigator.locks.request('config', async () => {
    const current = await storage.get(configStorageKeys);
    const config = configFromStorage(current);
    if (current.cards === undefined) {
      seedConfig(config);
      await storage.set(nativeData(config));
    }
    return config;
  });
}

export function updateConfig(change) {
  return navigator.locks.request('config', async () => {
    const config = await readConfig();
    change(config);
    await storage.set(nativeData(config));
    return config;
  });
}

export function validateConfig(config) {
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  if (!record(config) || !Array.isArray(config.cards) || !Array.isArray(config.groups)
      || !config.groups.length || !record(config.preferences)) throw Error(msg('configFields'));
  const groups = new Set();
  for (const group of config.groups) {
    if (!record(group) || !Number.isSafeInteger(group.id) || groups.has(group.id)) throw Error(msg('invalidGroup'));
    groups.add(group.id);
  }
  for (const card of config.cards) {
    if (!record(card) || !groups.has(card.idgroup)
        || typeof card.title !== 'string' || typeof card.url !== 'string') throw Error(msg('invalidSite'));
  }
  const theme = config.preferences.theme;
  if (theme !== undefined && (!record(theme) || ['light','dark'].some(
    mode => theme[mode] !== undefined && !record(theme[mode])))) throw Error(msg('invalidBackground'));
  return config;
}
