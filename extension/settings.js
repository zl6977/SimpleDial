const preferences = $('#preferences');
const feedback = $('#feedback');
let savedImage = '';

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
  const fields = $('#layout').elements;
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
  const field = $('#layout').elements[key];
  const center = $('#layout').elements[key === 'marginLeft' ? 'centeredLayout' : 'centerVertically'];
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

new ResizeObserver(() => {
  if (preferences.open) showMarginDefaults();
}).observe($('main'));
$('#layout').elements.maxWidth.oninput = showMarginDefaults;

window.addEventListener('resize', () => {
  if (preferences.open) showMarginDefaults();
});

const ratioInput = $('#thumbnail-ratio');

function checkRatio() {
  const value = ratioInput.valueAsNumber;
  ratioInput.setCustomValidity(value <= 0 ? msg('positiveRatio') : '');
  // Without a min attribute, the value attribute anchors the native spinner's steps.
  if (Number.isFinite(value) && value > 0) ratioInput.defaultValue = ratioInput.value;
}

ratioInput.oninput = checkRatio;

async function loadSettings() {
  if (previewLayout) { previewLayout = undefined; render(); }
  const config = await readConfig();
  const {image, color} = background(config);
  const layout = layoutSettings(config.preferences);
  const fields = $('#layout').elements;
  for (const key of ['columns','rows','spacing','rowSpacing','maxWidth']) fields[key].value = layout[key];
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

async function localImage(file) {
  if (!file && savedImage.startsWith('data:')) return savedImage;
  if (!file || !/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)) throw Error(msg('imageType'));
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error(msg('readImageFailed')));
    reader.readAsDataURL(file);
  });
}

$('#appearance').onsubmit = async event => {
  event.preventDefault();
  try {
    let image = '';
    if ($('#source').value === 'remote') {
      image = httpsUrl($('#remote').value).href;
      if (!$('#external-images').checked) {
        if (!confirm(msg('allowImages')) || !await setExternalImages(true)) {
          feedback.textContent = msg('blockedThumb');
          return;
        }
        $('#external-images').checked = true;
      }
    }
    if ($('#source').value === 'local') image = await localImage($('#photo').files[0]);
    if (displayImage(image, await externalImagesAllowed())) {
      const probe = new Image();
      probe.src = image;
      try { await probe.decode(); } catch { throw Error(msg('loadImageFailed')); }
    }
    const color = $('#color').value;
    await updateConfig(config => {
      const theme = config.preferences.theme ??= {};
      for (const mode of ['light','dark']) {
        Object.assign(theme[mode] ??= {}, {backgroundColor: color, backgroundImage: image});
      }
      return config;
    });
    savedImage = image;
    feedback.textContent = msg('backgroundSaved');
  } catch (error) {
    feedback.textContent = error.message;
  }
};

$('#import').onclick = () => $('#backup').click();
$('#backup').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const config = validateConfig(JSON.parse(await file.text()));
    if (!confirm(msg('confirmImport', String(config.dials.length)))) return;
    await replaceWithRestorePoint('importFile', () => config);
    await loadSettings();
    feedback.textContent = msg('imported', String(config.dials.length));
  } catch (error) {
    feedback.textContent = msg('importFailed', String(error.message));
  }
};

$('#export').onclick = async () => {
  try {
    const config = await readConfig();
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

function layoutFromForm() {
  const fields = $('#layout').elements;
  const layout = {centeredLayout: fields.centeredLayout.checked, centerVertically: fields.centerVertically.checked,
    thumbnailRatio: fields.thumbnailRatio.valueAsNumber, showTitle: fields.showTitle.checked};
  for (const key of ['columns','rows','spacing','rowSpacing','maxWidth']) layout[key] = fields[key].valueAsNumber;
  for (const key of marginKeys) layout[key] = automaticMargins.has(key) ? null : fields[key].valueAsNumber;
  return layout;
}

let previewFrame;
function queuePreview() {
  cancelAnimationFrame(previewFrame);
  previewFrame = requestAnimationFrame(() => {
    if (!preferences.open || $('#panel-layout').hidden || !$('#layout').checkValidity()) return;
    previewLayout = layoutFromForm();
    render(true);
  });
}
$('#layout').addEventListener('input', queuePreview);
$('#layout').addEventListener('change', queuePreview);
preferences.addEventListener('close', () => {
  cancelAnimationFrame(previewFrame);
  previewLayout = undefined;
  render();
});

$('#layout').onsubmit = async event => {
  event.preventDefault();
  const {thumbnailRatio, showTitle, ...layout} = layoutFromForm();
  try {
    await updateConfig(config => {
      Object.assign(config.preferences, layout);
      for (const key of marginKeys) {
        if (layout[key] === null) delete config.preferences[key];
      }
      Object.assign(config.preferences.bookmarks ??= {}, {thumbnailRatio, showTitle});
      return config;
    });
    showMarginDefaults();
    feedback.textContent = msg('layoutSaved');
  } catch { feedback.textContent = msg('layoutFailed'); }
};

if (location.hash === '#settings') $('#settings').click();

$('#language').onchange = async event => {
  const language = event.target.value;
  try {
    await updateConfig(config => {
      config.preferences.language = language;
      return config;
    });
    await applyLanguage(language);
  } catch { feedback.textContent = msg('saveFailed'); }
};

async function showRestorePoints() {
  const {restorePoints} = await storage.get({restorePoints: []});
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
$('#tab-backup').addEventListener('focus', showRestorePoints);
extensionApi.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.restorePoints && preferences.open) showRestorePoints();
});
$('#delete-point').onclick = async () => {
  const option = $('#points').selectedOptions[0];
  if (!option?.value || !confirm(msg('confirmDeletePoint', option.text))) return;
  try {
    await navigator.locks.request('config', async () => {
      const {restorePoints} = await storage.get({restorePoints: []});
      const remaining = restorePoints.filter(point => point.id !== option.value);
      if (remaining.length === restorePoints.length) throw Error(msg('missingPoint'));
      await storage.set({restorePoints: remaining});
    });
    await showRestorePoints();
    feedback.textContent = msg('pointDeleted');
  } catch (error) { feedback.textContent = error.message; }
};
$('#restore').onclick = async () => {
  const id = $('#points').value;
  if (!id || !confirm(msg('confirmRestore'))) return;
  try {
    await replaceWithRestorePoint('restore', (_, points) => {
      const point = points.find(entry => entry.id === id);
      if (!point) throw Error(msg('missingPoint'));
      return point.config;
    });
    await loadSettings();
    feedback.textContent = msg('restored');
  } catch (error) { feedback.textContent = error.message; }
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
extensionApi.permissions.onAdded.addListener(refreshImageSwitch);
extensionApi.permissions.onRemoved.addListener(refreshImageSwitch);
extensionApi.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.allowExternalImages) refreshImageSwitch();
});

async function saveGeneralToggle(event) {
  const field = event.target;
  const checked = field.checked;
  try {
    await updateConfig(config => {
      config.preferences[field.id] = checked;
      return config;
    });
  } catch {
    field.checked = !checked;
    feedback.textContent = msg('saveFailed');
  }
}
$('#openInNewTab').onchange = saveGeneralToggle;
$('#hidePageActions').onchange = saveGeneralToggle;
