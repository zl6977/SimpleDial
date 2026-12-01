import {extensionApi, msg} from './i18n.js';
import {requireHttpsUrlWithoutCredentials} from './urls.js';
import {layoutFields, marginKeys, readConfig, updateConfig} from './config.js';
import {externalImagesAllowed, setExternalImages} from './permissions.js';
import {backgroundSettings, layoutSettings, setLayoutPreview} from './new-tab.js';
import {moveCardsToGroup, $, makeDialogDraggable} from './cards.js';
import {decodeImage, imageSource, readImageFile} from './images.js';

function saveBackground(color, image) {
  return updateConfig(config => {
    const theme = config.preferences.theme ??= {};
    for (const mode of ['light','dark']) {
      Object.assign(theme[mode] ??= {}, {backgroundColor: color, backgroundImage: image});
    }
  });
}

function saveLayout({thumbnailRatio, showTitle, ...layout}) {
  return updateConfig(config => {
    Object.assign(config.preferences, layout);
    for (const key of marginKeys) {
      if (layout[key] === null) delete config.preferences[key];
    }
    const cards = config.preferences.cards ??= {};
    Object.assign(cards, {thumbnailRatio, showTitle});
  });
}

function savePreference(key, value) {
  return updateConfig(config => {
    config.preferences[key] = value;
  });
}

async function saveGroup(id, title) {
  const config = await updateConfig(config => {
    if (id === null) {
      id = Math.max(0, ...config.groups.map(group => group.id)) + 1;
      if (!Number.isSafeInteger(id)) throw Error();
      config.groups.push({id, title});
    } else {
      const group = config.groups.find(entry => entry.id === id);
      if (!group) throw Error();
      group.title = title;
    }
  });
  return {config, id};
}

function deleteGroup(id) {
  return updateConfig(config => {
    if (id === 0) throw Error();
    moveCardsToGroup(config, config.cards.filter(item => item.idgroup === id), 0);
    config.groups = config.groups.filter(group => group.id !== id);
  });
}

export const preferences = $('#preferences');
const feedback = $('#feedback');
const layoutForm = $('#layout');
const layoutInputs = layoutForm.elements;
makeDialogDraggable(preferences);
let savedImage = '';
const saveTimers = new Map();

function showSaveStatus(form, message) {
  const status = form.querySelector('.save-actions [role=status]');
  clearTimeout(saveTimers.get(status));
  status.textContent = message ? msg(message) : '';
  if (message) saveTimers.set(status, setTimeout(() => { status.textContent = ''; }, 2000));
}

const settingsTabs = [...preferences.querySelectorAll('[role="tab"]')];

function selectTab(tab) {
  for (const button of settingsTabs) {
    const selected = button === tab;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
    document.getElementById(button.getAttribute('aria-controls')).hidden = !selected;
  }
  feedback.textContent = '';
  tab.focus();
  if (tab.id === 'tab-layout') queuePreview();
}

for (const [index, tab] of settingsTabs.entries()) {
  tab.onclick = () => selectTab(tab);
  tab.onkeydown = event => {
    const count = settingsTabs.length;
    const destinations = {ArrowDown: (index + 1) % count, ArrowUp: (index + count - 1) % count,
      Home: 0, End: count - 1};
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    selectTab(settingsTabs[destinations[event.key]]);
  };
}

function showSource() {
  const source = $('#source').value;
  $('#local-row').hidden = source !== 'local';
  $('#remote-row').hidden = source !== 'remote';
  $('#remote').disabled = source !== 'remote';
}

const automaticMargins = new Set();

function showMarginDefaults() {
  // Resolve the same responsive CSS lengths as the page, including fractional pixels.
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;padding:var(--vertical-inset) var(--horizontal-inset)';
  document.body.append(probe);
  const style = getComputedStyle(probe);
  const fields = layoutInputs;
  for (const key of marginKeys) {
    const side = key.slice('margin'.length);
    let inset = parseFloat(style['padding' + side]);
    if (key === 'marginLeft' && fields.centeredLayout.checked && fields.maxWidth.validity.valid) {
      inset = Math.max(inset, (document.documentElement.clientWidth - fields.maxWidth.valueAsNumber) / 2);
    }
    if (key === 'marginTop' && fields.centerVertically.checked) {
      inset = Math.max(inset, (document.documentElement.clientHeight - $('main').getBoundingClientRect().height) / 2);
    }
    const pixels = String(Math.round(inset));
    const field = fields[key];
    field.placeholder = pixels;
    if (automaticMargins.has(key) && !(document.activeElement === field && field.value === '')) {
      field.value = pixels;
    }
  }
  probe.remove();
}

for (const key of marginKeys) {
  const field = layoutInputs[key];
  const center = layoutInputs[key === 'marginLeft' ? 'centeredLayout' : 'centerVertically'];
  center.onchange = () => {
    if (center.checked) automaticMargins.add(key);
    showMarginDefaults();
  };
  field.oninput = () => {
    if (field.value === '') automaticMargins.add(key);
    else automaticMargins.delete(key);
    center.checked = false;
    showMarginDefaults();
  };
  field.onblur = () => {
    if (automaticMargins.has(key) && field.value === '') field.value = field.placeholder;
  };
}

function refreshMargins() {
  if (preferences.open) showMarginDefaults();
}

new ResizeObserver(refreshMargins).observe($('main'));
window.addEventListener('resize', refreshMargins);
layoutInputs.maxWidth.oninput = showMarginDefaults;

const ratioInput = $('#thumbnail-ratio');

function checkRatio() {
  const value = ratioInput.valueAsNumber;
  ratioInput.setCustomValidity(value <= 0 ? msg('positiveRatio') : '');
  // Without a min attribute, the value attribute anchors the native spinner's steps.
  if (Number.isFinite(value) && value > 0) ratioInput.defaultValue = ratioInput.value;
}

ratioInput.oninput = checkRatio;

export async function loadSettings() {
  setLayoutPreview(undefined);
  const config = await readConfig();
  showGroups(config);
  const {image, color} = backgroundSettings(config);
  const layout = layoutSettings(config.preferences);
  const fields = layoutInputs;
  for (const key of layoutFields) fields[key].value = layout[key];
  automaticMargins.clear();
  for (const key of marginKeys) {
    if (layout[key] === null) automaticMargins.add(key);
    fields[key].value = layout[key] ?? '';
  }
  $('#language').value = config.preferences.language || 'auto';
  $('#hidePageActions').checked = config.preferences.hidePageActions === true;
  $('#openInNewTab').checked = Boolean(Number(config.preferences.openInNewTab));
  fields.showTitle.checked = layout.showTitle;
  fields.thumbnailRatio.value = layout.thumbnailRatio;
  checkRatio();
  fields.centeredLayout.checked = layout.centeredLayout;
  fields.centerVertically.checked = layout.centerVertically;
  showMarginDefaults();
  $('#external-images').checked = await externalImagesAllowed();
  savedImage = image;
  $('#color').value = color.slice(0, 7);
  $('#source').value = image.startsWith('data:') ? 'local' : image ? 'remote' : 'none';
  $('#remote').value = $('#source').value === 'remote' ? image : '';
  $('#photo').value = '';
  showSource();
}

$('#settings').onclick = async () => {
  try {
    await loadSettings();
    feedback.textContent = '';
    preferences.showModal();
    selectTab(settingsTabs[0]);
  } catch {
    $('#status').textContent = msg('loadSettingsFailed');
  }
};
$('#close').onclick = () => preferences.close();
$('#source').onchange = showSource;

$('#appearance').onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  showSaveStatus(form);
  feedback.textContent = '';
  try {
    let image = '';
    if ($('#source').value === 'remote') {
      image = requireHttpsUrlWithoutCredentials($('#remote').value).href;
      if (!$('#external-images').checked) {
        if (!confirm(msg('allowImages')) || !await setExternalImages(true)) {
          feedback.textContent = msg('blockedThumb');
          return;
        }
        $('#external-images').checked = true;
      }
    }
    if ($('#source').value === 'local') {
      const file = $('#photo').files[0];
      image = !file && savedImage.startsWith('data:') ? savedImage : await readImageFile(file);
    }
    const source = imageSource(image, await externalImagesAllowed());
    if (source) await decodeImage(source);
    const color = $('#color').value;
    await saveBackground(color, image);
    savedImage = image;
    showSaveStatus(form, 'backgroundSaved');
  } catch (error) {
    feedback.textContent = error.message;
  }
};

function layoutFromForm() {
  const fields = layoutInputs;
  const layout = {centeredLayout: fields.centeredLayout.checked, centerVertically: fields.centerVertically.checked,
    thumbnailRatio: fields.thumbnailRatio.valueAsNumber, showTitle: fields.showTitle.checked};
  for (const key of layoutFields) layout[key] = fields[key].valueAsNumber;
  for (const key of marginKeys) layout[key] = automaticMargins.has(key) ? null : fields[key].valueAsNumber;
  return layout;
}

let previewFrame;
function queuePreview() {
  cancelAnimationFrame(previewFrame);
  previewFrame = requestAnimationFrame(() => {
    if (!preferences.open || $('#panel-layout').hidden || !layoutForm.checkValidity()) return;
    setLayoutPreview(layoutFromForm());
  });
}
layoutForm.addEventListener('input', queuePreview);
layoutForm.addEventListener('change', queuePreview);
preferences.addEventListener('close', () => {
  cancelAnimationFrame(previewFrame);
  setLayoutPreview(undefined);
});

layoutForm.onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  showSaveStatus(form);
  feedback.textContent = '';
  try {
    await saveLayout(layoutFromForm());
    showMarginDefaults();
    showSaveStatus(form, 'layoutSaved');
  } catch { feedback.textContent = msg('layoutFailed'); }
};

if (location.hash === '#settings') $('#settings').click();

$('#language').onchange = async event => {
  const language = event.target.value;
  try {
    await savePreference('language', language);
  } catch { feedback.textContent = msg('saveFailed'); }
};

$('#external-images').onchange = async event => {
  const field = event.target;
  try {
    field.checked = await setExternalImages(field.checked);
  } catch (error) {
    field.checked = false;
    feedback.textContent = error.message;
  }
};
async function refreshImageSwitch() {
  if (preferences.open) $('#external-images').checked = await externalImagesAllowed();
}
function refreshImagePermission(changes) {
  if (changes.data_collection?.includes('browsingActivity')) return refreshImageSwitch();
}
extensionApi.permissions.onAdded.addListener(refreshImagePermission);
extensionApi.permissions.onRemoved.addListener(refreshImagePermission);
extensionApi.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.allowExternalImages || changes.externalImagesOptIn)) refreshImageSwitch();
});

async function saveGeneralToggle(event) {
  const field = event.target;
  const checked = field.checked;
  try {
    await savePreference(field.id, checked);
  } catch {
    field.checked = !checked;
    feedback.textContent = msg('saveFailed');
  }
}
$('#openInNewTab').onchange = saveGeneralToggle;
$('#hidePageActions').onchange = saveGeneralToggle;

const groupFields = $('#manage-groups').elements;
const groupStatus = $('#group-status');

function showGroups(config, selected = groupFields.selectedGroup.value) {
  groupFields.selectedGroup.replaceChildren(
    new Option(msg('newGroup'), ''),
    ...config.groups.map(group => new Option(group.title, group.id))
  );
  groupFields.selectedGroup.value = config.groups.some(group => String(group.id) === selected) ? selected : '';
  showSelectedGroup();
}

function showSelectedGroup() {
  const selected = groupFields.selectedGroup.selectedOptions[0];
  groupFields.groupName.value = selected.value ? selected.text : '';
  $('#delete-group').disabled = !selected.value || selected.value === '0';
}
groupFields.selectedGroup.onchange = () => {
  showSelectedGroup();
  groupStatus.textContent = '';
};

$('#manage-groups').onsubmit = async event => {
  event.preventDefault();
  const title = groupFields.groupName.value.trim();
  const selected = groupFields.selectedGroup.value;
  if (!title) {
    groupStatus.textContent = msg('groupNameRequired');
    return;
  }
  try {
    const {config, id} = await saveGroup(selected === '' ? null : Number(selected), title);
    showGroups(config, String(id));
    groupStatus.textContent = msg('groupSaved');
  } catch { groupStatus.textContent = msg('saveFailed'); }
};

$('#delete-group').onclick = async () => {
  const id = Number(groupFields.selectedGroup.value);
  if (!id || !confirm(msg('confirmDeleteGroup'))) return;
  try {
    const config = await deleteGroup(id);
    showGroups(config, '0');
    groupStatus.textContent = msg('groupDeleted');
  } catch { groupStatus.textContent = msg('deleteFailed'); }
};
