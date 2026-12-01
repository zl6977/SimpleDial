import {extensionApi, msg} from './i18n.js';
import {validateConfig, storage, readConfig, configStorageKeys, configFromStorage, nativeData, portableConfig} from './config.js';
import {loadSettings, preferences} from './settings.js';
import {$} from './cards.js';

// The replacement supplies a validated config. Save it and its restore point atomically.
export function replaceWithRestorePoint(reason, replacement) {
  return navigator.locks.request('config', async () => {
    const stored = await storage.get([...configStorageKeys, 'restorePoints']);
    const {restorePoints = []} = stored;
    const current = configFromStorage(stored);
    const next = nativeData(portableConfig(replacement(current, restorePoints)));
    for (const card of next.cards) card.id = crypto.randomUUID();
    const point = {id: crypto.randomUUID(), time: Date.now(), reason, config: current};
    await storage.set({...next, restorePoints: [point, ...restorePoints].slice(0, 5)});
  });
}

async function readRestorePoints() {
  const {restorePoints} = await storage.get({restorePoints: []});
  return restorePoints;
}

function deleteRestorePoint(id) {
  return navigator.locks.request('config', async () => {
    const points = await readRestorePoints();
    const remaining = points.filter(point => point.id !== id);
    if (remaining.length === points.length) throw Error(msg('missingPoint'));
    await storage.set({restorePoints: remaining});
  });
}

function restoreConfig(id) {
  return replaceWithRestorePoint('restore', (_, points) => {
    const point = points.find(entry => entry.id === id);
    if (!point) throw Error(msg('missingPoint'));
    return validateConfig(point.config);
  });
}

const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);

function normalizeLegacyPreferences(preferences) {
  if (!isRecord(preferences)) return preferences;
  const {bookmarks, dials = bookmarks, cards = dials, ...rest} = preferences;
  if (cards !== undefined) rest.cards = cards;
  return rest;
}

function normalizeLegacyBackup(config) {
  if (!isRecord(config)) return config;
  const {dials, cards = dials, groups, preferences} = config;
  return {cards, groups, preferences: normalizeLegacyPreferences(preferences)};
}

export function validateImportedConfig(config) {
  return validateConfig(normalizeLegacyBackup(config));
}

export function backupConfig(config) {
  return {...config, cards: config.cards.map((card, index) => ({...card, id: index + 1}))};
}

const feedback = $('#feedback');

let importing = false;
async function importConfig(readText) {
  if (importing) return false;
  importing = true;
  const status = $('#import-status');
  status.textContent = '';
  try {
    const config = validateImportedConfig(JSON.parse((await readText()).trim()));
    if (!confirm(msg('confirmImport', String(config.cards.length)))) return false;
    await replaceWithRestorePoint('importFile', () => config);
    await loadSettings();
    status.textContent = msg('imported', String(config.cards.length));
    return true;
  } catch (error) {
    status.textContent = msg('importFailed', String(error.message));
    return false;
  } finally {
    importing = false;
  }
}

$('#import').onclick = () => $('#backup').click();
$('#backup').onchange = event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (file) return importConfig(() => file.text());
};
$('#import-text').onsubmit = async event => {
  event.preventDefault();
  const field = $('#config-text');
  const text = field.value;
  if (await importConfig(() => text) && field.value === text) field.value = '';
};

$('#export').onclick = async () => {
  try {
    const config = backupConfig(await readConfig());
    const blob = new Blob([JSON.stringify(config, null, 2)], {type: 'application/json'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'SimpleDial-' + new Date().toISOString().slice(0,10) + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  } catch (error) {
    feedback.textContent = msg('exportFailed', String(error.message));
  }
};

function showRestorePoints(restorePoints) {
  const options = restorePoints.map(point => {
    const time = new Date(point.time).toLocaleString(document.documentElement.lang);
    return new Option(time + ' · ' + msg(point.reason), point.id);
  });
  const selected = $('#points').value;
  $('#points').replaceChildren(...(options.length ? options : [new Option(msg('noPoints'), '')]));
  if (restorePoints.some(point => point.id === selected)) $('#points').value = selected;
  $('#restore').disabled = !options.length;
  $('#delete-point').disabled = !options.length;
}
$('#tab-backup').addEventListener('focus', async () => showRestorePoints(await readRestorePoints()));
extensionApi.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.restorePoints && preferences.open) {
    showRestorePoints(changes.restorePoints.newValue ?? []);
  }
});
$('#delete-point').onclick = async () => {
  const option = $('#points').selectedOptions[0];
  if (!option?.value || !confirm(msg('confirmDeletePoint', option.text))) return;
  try {
    await deleteRestorePoint(option.value);
    feedback.textContent = msg('pointDeleted');
  } catch (error) { feedback.textContent = error.message; }
};
$('#restore').onclick = async () => {
  const id = $('#points').value;
  if (!id || !confirm(msg('confirmRestore'))) return;
  try {
    await restoreConfig(id);
    await loadSettings();
    feedback.textContent = msg('restored');
  } catch (error) { feedback.textContent = error.message; }
};
