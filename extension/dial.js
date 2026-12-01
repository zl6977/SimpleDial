const $ = selector => document.querySelector(selector);

const dialog = $('#site-editor');
const form = dialog.querySelector('form');

function makeDialogDraggable(panel) {
  const handle = panel.querySelector('[data-dialog-handle]');
  let x = 0;
  let y = 0;
  let drag;

  function moveTo(rect, left, top) {
    const viewport = document.documentElement;
    const dx = Math.max(0, Math.min(left, viewport.clientWidth - rect.width)) - rect.left;
    const dy = Math.max(0, Math.min(top, viewport.clientHeight - rect.height)) - rect.top;
    if (dx === 0 && dy === 0) return;
    x += dx;
    y += dy;
    panel.style.translate = `${x}px ${y}px`;
  }

  handle.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || event.target.closest('button')) return;
    const rect = panel.getBoundingClientRect();
    handle.setPointerCapture(event.pointerId);
    drag = {id: event.pointerId, x: event.clientX - rect.left, y: event.clientY - rect.top};
  });
  handle.addEventListener('pointermove', event => {
    if (!panel.open || drag?.id !== event.pointerId) return;
    moveTo(panel.getBoundingClientRect(), event.clientX - drag.x, event.clientY - drag.y);
  });
  handle.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) drag = undefined;
  });

  function keepOnScreen() {
    if (!panel.open || !panel.style.translate) return;
    const rect = panel.getBoundingClientRect();
    moveTo(rect, rect.left, rect.top);
  }
  window.addEventListener('resize', keepOnScreen);
  new ResizeObserver(keepOnScreen).observe(panel);
  panel.addEventListener('close', () => {
    if (panel.open) return;
    x = y = 0;
    panel.style.translate = '';
    if (drag && handle.hasPointerCapture(drag.id)) handle.releasePointerCapture(drag.id);
    drag = undefined;
  });
}

makeDialogDraggable(dialog);
makeDialogDraggable($('#preferences'));

let editing;
let draftThumbnail;
let editorSession = 0;
let renderVersion = 0;
let previewLayout;
let lastRenderData;
let groupId;
const groupPages = new Map();
let draggedId;
let editorSlot;
let slotCount = 0;

function turnPage(offset) {
  groupPages.set(groupId, (groupPages.get(groupId) ?? 0) + offset);
  render();
}
$('#prev').onclick = () => turnPage(-1);
$('#next').onclick = () => turnPage(1);
$('#group').onchange = event => { groupId = Number(event.target.value); render(); };

async function render(useCachedData = false) {
  const version = ++renderVersion;
  try {
    const data = useCachedData === true && lastRenderData ? lastRenderData : await Promise.all([
      readConfig(), externalImagesAllowed()
    ]);
    const [config, allowExternal] = data;
    if (version !== renderVersion) return;
    lastRenderData = data;
    $('.page-actions').hidden = config.preferences.hidePageActions === true;
    const cards = document.createDocumentFragment();
    const {color, image: source} = background(config);
    const image = displayImage(source, allowExternal);
    document.body.style.backgroundColor = color;
    document.body.style.backgroundImage = image ? 'url(' + JSON.stringify(image) + ')' : 'none';
    const layout = previewLayout ?? layoutSettings(config.preferences);
    for (const key of marginKeys) {
      const property = '--' + key;
      if (layout[key] === null) document.body.style.removeProperty(property);
      else document.body.style.setProperty(property, layout[key] + 'px');
    }
    const main = $('main');
    document.body.classList.toggle('center-vertically', layout.centerVertically);
    main.style.maxWidth = layout.maxWidth + 'px';
    main.style.marginInline = layout.centeredLayout ? 'auto' : '0';
    const grid = $('#cards');
    const columns = Math.min(layout.columns, Math.max(1, Math.floor((grid.clientWidth + layout.spacing) / (96 + layout.spacing))));
    grid.style.gridTemplateColumns = 'repeat(' + columns + ',minmax(0,1fr))';
    grid.style.columnGap = layout.spacing + 'px';
    grid.style.rowGap = layout.rowSpacing + 'px';
    grid.style.setProperty('--ratio', layout.thumbnailRatio);
    if (!config.groups.some(group => group.id === groupId)) groupId = config.groups[0].id;
    const groups = sortedGroups(config);
    $('#group').replaceChildren(...groups.map(group => new Option(group.title, group.id)));
    $('#group').value = groupId;
    $('#group').hidden = groups.length === 1;
    const slots = groupSlots(config, groupId);
    const indices = [...slots.keys()].sort((a,b) => a - b);
    const extent = (indices.at(-1) ?? -1) + 1;
    const capacity = layout.rows ? columns * layout.rows : Math.max(1, slots.size);
    const pages = layout.rows ? Math.max(1, Math.ceil(extent / capacity)) : 1;
    slotCount = layout.rows ? pages * capacity : Math.max(extent, 1);
    const page = Math.min(Math.max(groupPages.get(groupId) ?? 0, 0), pages - 1);
    groupPages.set(groupId, page);
    $('#pages').hidden = pages === 1;
    $('#page').textContent = (page + 1) + ' / ' + pages;
    $('#prev').disabled = page === 0;
    $('#next').disabled = page === pages - 1;
    const positions = layout.rows
      ? Array.from({length: capacity}, (_, offset) => page * capacity + offset)
      : indices;
    for (const index of positions) {
      const item = slots.get(index);
      if (!item) {
        const slot = document.createElement('button');
        slot.type = 'button';
        slot.className = 'empty-slot';
        slot.title = msg('addAtSlot', String(index + 1));
        slot.setAttribute('aria-label', slot.title);
        slot.onclick = () => openEditor(null, index);
        slot.oncontextmenu = event => {
          event.preventDefault();
          openEditor(null, index);
        };
        attachDrop(slot, groupId, index);
        cards.append(slot);
        continue;
      }
      const card = document.createElement('article');
      applyCardAppearance(card, item);
      const link = document.createElement('a');
      const title = document.createElement('strong');
      const domain = document.createElement('small');
      link.href = item.url;
      if (Number(config.preferences.openInNewTab)) {
        link.target = '_blank';
        link.rel = 'noopener';
      }
      title.textContent = item.title || link.hostname;
      domain.textContent = link.host;
      const preview = document.createElement('span');
      preview.className = 'preview';
      preview.textContent = link.hostname.charAt(0).toUpperCase();
      const thumbnail = displayImage(item.thumbnail, allowExternal);
      if (!thumbnail && /^https?:/i.test(item.thumbnail)) {
        preview.title = msg(/^http:/i.test(item.thumbnail) ? 'httpThumb' : 'blockedThumb');
      }
      if (thumbnail) {
        const img = new Image();
        img.loading = 'lazy';
        img.alt = '';
        img.onerror = () => {
          preview.title = msg('thumbLoadFailed');
          img.remove();
        };
        img.src = thumbnail;
        preview.append(img);
      }
      link.draggable = false;
      link.setAttribute('aria-label', title.textContent);
      link.append(preview);
      if (item.showTitle ?? layout.showTitle) link.append(title, domain);
      card.draggable = true;
      card.ondragstart = event => {
        draggedId = item.id;
        event.dataTransfer.setData('text/plain', String(item.id));
        event.dataTransfer.effectAllowed = 'move';
      };
      card.ondragend = () => { draggedId = undefined; };
      attachDrop(card, groupId, index);
      card.oncontextmenu = event => {
        event.preventDefault();
        link.focus();
        openEditor(item, index);
      };
      card.append(link);
      cards.append(card);
    }
    $('#cards').replaceChildren(cards);
    $('#empty').hidden = layout.rows > 0 || slots.size > 0;
    $('#status').textContent = '';
  } catch {
    $('#status').textContent = msg('readFailed');
  }
}

function attachDrop(target, group, index) {
  target.ondragover = event => { if (draggedId !== undefined) event.preventDefault(); };
  target.ondrop = async event => {
    event.preventDefault();
    const source = draggedId;
    if (source === undefined) return;
    try {
      await updateConfig(config => {
        const moving = config.dials.find(item => item.id === source && item.idgroup === group);
        if (moving) placeDial(config, moving, index);
        return config;
      });
    } catch { $('#status').textContent = msg('moveFailed'); }
  };
}

async function showPictureHelp() {
  const url = form.elements.picture.value.trim();
  const http = /^http:/i.test(url);
  const blocked = /^https:/i.test(url) && !await externalImagesAllowed();
  if (url !== form.elements.picture.value.trim()) return;
  $('#picture-help').hidden = !http && !blocked;
  $('#picture-note').textContent = http ? msg('httpThumb') : msg('blockedThumb');
  $('#enable-images').hidden = !blocked;
}

form.elements.picture.oninput = showPictureHelp;
$('#enable-images').onclick = async () => {
  try {
    if (await setExternalImages(true)) {
      await showPictureHelp();
    } else {
      $('#error').textContent = msg('blockedThumb');
    }
  } catch (error) { $('#error').textContent = error.message; }
};

function applyCardAppearance(card, item) {
  if (Number.isFinite(item.thumbnailRatio) && item.thumbnailRatio > 0) {
    card.style.setProperty('--ratio', item.thumbnailRatio);
  }
  if (/^#[0-9a-f]{6}$/i.test(item.cardColor)) {
    const channels = item.cardColor.slice(1).match(/../g).map(hex => {
      const value = parseInt(hex, 16) / 255;
      return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
    });
    const luminance = .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
    card.style.setProperty('--card-bg', item.cardColor);
    card.style.setProperty('--card-text', luminance > .179 ? '#000' : '#fff');
  }
}

function setCardColor(color) {
  const field = form.elements.cardColor;
  if (color) field.value = color;
  else {
    const rgb = getComputedStyle(dialog).backgroundColor.match(/\d+/g);
    field.value = rgb?.length >= 3
      ? '#' + rgb.slice(0, 3).map(channel => Number(channel).toString(16).padStart(2, '0')).join('')
      : '#ffffff';
  }
  $('#reset-card-color').disabled = !color;
}
form.elements.cardColor.oninput = () => { $('#reset-card-color').disabled = false; };
$('#reset-card-color').onclick = () => setCardColor(null);

function validateSiteRatio() {
  const field = form.elements.siteRatio;
  field.setCustomValidity(field.value && !(field.valueAsNumber > 0) ? msg('positiveRatio') : '');
  field.defaultValue = field.value;
}
form.elements.siteRatio.oninput = validateSiteRatio;

function saveCardAppearance(item) {
  if ($('#reset-card-color').disabled) delete item.cardColor;
  else item.cardColor = form.elements.cardColor.value;
  if (form.elements.siteRatio.value) item.thumbnailRatio = form.elements.siteRatio.valueAsNumber;
  else delete item.thumbnailRatio;
  if (form.elements.siteTitle.value) item.showTitle = form.elements.siteTitle.value === 'show';
  else delete item.showTitle;
}

function openEditor(item, slot) {
  editorSession++;
  draftThumbnail = undefined;
  showThumbnailPreview(item?.thumbnail);
  $('#thumbnail-status').textContent = '';
  editorSlot = slot;
  const config = lastRenderData?.[0];
  const editorGroup = item?.idgroup ?? groupId ?? 0;
  const groups = config ? sortedGroups(config) : [{id: 0, title: 'Home'}];
  form.elements.siteGroup.replaceChildren(...groups.map(group => new Option(group.title, group.id)));
  form.elements.siteGroup.value = String(editorGroup);
  $('#site-group-row').hidden = groups.length <= 1 || (!item && slot !== undefined);
  editing = item;
  setCardColor(item?.cardColor);
  form.elements.siteRatio.value = item?.thumbnailRatio ?? '';
  form.elements.siteRatio.placeholder = msg('useDefault');
  validateSiteRatio();
  form.elements.siteTitle.value = typeof item?.showTitle === 'boolean' ? (item.showTitle ? 'show' : 'hide') : '';
  $('#refresh-thumbnail').hidden = !item;
  form.elements.picture.value = /^https?:/i.test(item?.thumbnail) ? item.thumbnail : '';
  form.elements.picture.defaultValue = form.elements.picture.value;
  showPictureHelp();
  form.elements.upload.value = '';
  $('#remove-thumbnail').hidden = !item?.thumbnail;
  $('#remove-thumbnail').disabled = false;
  $('#position-row').hidden = !item;
  form.elements.place.disabled = !item;
  form.elements.place.max = slotCount;
  form.elements.place.value = item ? slot + 1 : '';
  form.elements.url.value = item?.url || '';
  form.elements.title.value = item?.title || '';
  form.elements.place.defaultValue = form.elements.place.value;
  $('#heading').dataset.i18n = item ? 'editSite' : 'addSite';
  $('#heading').textContent = msg($('#heading').dataset.i18n);
  $('#remove').hidden = !item;
  $('#error').textContent = '';
  dialog.showModal();
}

form.elements.siteGroup.onchange = () => {
  const hidden = !editing || Number(form.elements.siteGroup.value) !== editing.idgroup;
  $('#position-row').hidden = hidden;
  form.elements.place.disabled = hidden;
};

$('#remove-thumbnail').onclick = () => {
  draftThumbnail = '';
  showThumbnailPreview();
  form.elements.picture.value = '';
  form.elements.upload.value = '';
  $('#remove-thumbnail').disabled = true;
  showPictureHelp();
  $('#thumbnail-status').textContent = msg('thumbRemovalPending');
};

function showThumbnailPreview(thumbnail) {
  const preview = $('#thumbnail-preview');
  const image = displayImage(thumbnail, false);
  preview.hidden = !image;
  if (image) preview.src = image;
  else preview.removeAttribute('src');
}

form.elements.upload.onchange = async () => {
  const upload = form.elements.upload;
  const file = upload.files[0];
  const session = editorSession;
  const status = $('#thumbnail-status');
  status.textContent = '';
  showThumbnailPreview(draftThumbnail ?? editing?.thumbnail);
  if (!file) return;
  try {
    const image = await localImage(file);
    if (dialog.open && editorSession === session && upload.files[0] === file) showThumbnailPreview(image);
  } catch (error) {
    if (dialog.open && editorSession === session && upload.files[0] === file) status.textContent = error.message;
  }
};

dialog.addEventListener('close', () => {
  if (dialog.open) return;
  draftThumbnail = undefined;
  showThumbnailPreview();
});

$('#refresh-thumbnail').onclick = async event => {
  const button = event.currentTarget;
  const item = editing;
  const session = editorSession;
  const isCurrentEditor = () => dialog.open && editorSession === session;
  const status = $('#thumbnail-status');
  button.disabled = true;
  try {
    httpsUrl(item.url);
    if (!lastRenderData?.[1]) throw Error(msg('enableImagesForScreenshot'));
    if (!await requestTransfer([], ['<all_urls>'])) throw Error(msg('thumbPermission'));
    if (!isCurrentEditor()) return;
    status.textContent = msg('refreshingThumb');
    const thumbnail = await extensionApi.runtime.sendMessage({type: 'refresh-thumbnail', id: item.id, url: item.url});
    if (!thumbnail) throw Error(msg('captureFailed'));
    if (!isCurrentEditor()) return;
    draftThumbnail = thumbnail;
    const {picture, upload} = form.elements;
    picture.value = picture.defaultValue = '';
    upload.value = '';
    $('#picture-help').hidden = true;
    const removeButton = $('#remove-thumbnail');
    removeButton.hidden = removeButton.disabled = false;
    showThumbnailPreview(thumbnail);
    status.textContent = msg('screenshotPending');
  } catch (error) {
    if (isCurrentEditor()) status.textContent = error.message;
  } finally { button.disabled = false; }
};

$('#add').onclick = () => openEditor(null);
$('#cancel').onclick = () => dialog.close();
$('#remove').onclick = async () => {
  if (!confirm(msg('confirmRemove'))) return;
  try {
    await updateConfig(config => {
      for (const [index, item] of groupSlots(config, editing.idgroup)) item.slotIndex = index;
      config.dials = config.dials.filter(item => item.id !== editing.id);
      return config;
    });
    dialog.close();
  } catch {
    $('#error').textContent = msg('deleteFailed');
  }
};
form.onsubmit = async event => {
  event.preventDefault();
  const input = form.elements.url.value.trim();
  let url;
  try {
    const explicitScheme = /^[a-z][a-z0-9+.-]*:/i.test(input);
    const hostPort = /^[\w.-]+:\d+(?:[/?#]|$)/.test(input);
    url = new URL(explicitScheme && !hostPort ? input : 'https://' + input);
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error();
  } catch {
    $('#error').textContent = msg('invalidUrl');
    return;
  }
  try {
    let thumbnail = draftThumbnail;
    if (form.elements.upload.files.length) thumbnail = await localImage(form.elements.upload.files[0]);
    else if (form.elements.picture.value && (draftThumbnail !== undefined || form.elements.picture.value !== form.elements.picture.defaultValue)) {
      thumbnail = httpsUrl(form.elements.picture.value).href;
    }
    const position = Number(form.elements.place.value);
    const destination = Number(form.elements.siteGroup.value);
    await updateConfig(config => {
      if (!config.groups.some(group => group.id === destination)) throw Error();
      const title = form.elements.title.value.trim();
      if (editing) {
        const item = config.dials.find(item => item.id === editing.id);
        if (!item) throw Error();
        saveCardAppearance(item);
        Object.assign(item, {title, url: url.href});
        if (thumbnail !== undefined) item.thumbnail = thumbnail;
        if (destination !== item.idgroup) {
          for (const [index, card] of groupSlots(config, item.idgroup)) card.slotIndex = index;
          moveToGroup(config, [item], destination);
        } else if (position && position !== Number(form.elements.place.defaultValue)) {
          placeDial(config, item, position - 1);
        }
      } else {
        const item = createDial(config, url.href, title);
        saveCardAppearance(item);
        item.idgroup = destination;
        item.thumbnail = thumbnail || '';
        if (editorSlot !== undefined) placeDial(config, item, editorSlot, true);
        config.dials.push(item);
      }
      return config;
    });
    dialog.close();
  } catch (error) {
    $('#error').textContent = error.message === msg('slotTaken') ? error.message : msg('saveFailed');
  }
};
extensionApi.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') render();
});
render();

systemDark.addEventListener("change", render);

let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(render, 120); });

extensionApi.permissions.onRemoved.addListener(render);
extensionApi.permissions.onAdded.addListener(render);

const pageMenu = $('#page-menu');
document.addEventListener('contextmenu', event => {
  if (event.defaultPrevented || document.querySelector('dialog[open]') ||
      event.target.closest('input, select, textarea, button, a')) return;
  event.preventDefault();
  pageMenu.showPopover();
  pageMenu.style.left = Math.max(0, Math.min(event.clientX, innerWidth - pageMenu.offsetWidth)) + 'px';
  pageMenu.style.top = Math.max(0, Math.min(event.clientY, innerHeight - pageMenu.offsetHeight)) + 'px';
  $('#menu-add').focus();
});
pageMenu.onkeydown = event => {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    (document.activeElement === $('#menu-add') ? $('#menu-settings') : $('#menu-add')).focus();
  } else if (event.key === 'Tab') {
    pageMenu.hidePopover();
  }
};
$('#menu-add').onclick = () => {
  pageMenu.hidePopover();
  openEditor(null);
};
$('#menu-settings').onclick = () => {
  pageMenu.hidePopover();
  $('#settings').click();
};
