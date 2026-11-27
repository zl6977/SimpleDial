const $ = selector => document.querySelector(selector);

const dialog = $('dialog');
const form = $('form');
let editing;
let renderVersion = 0;
let previewLayout;
let lastRenderData;
let groupId;
let page = 0;
let draggedId;
let editorSlot;
let editorGroup;
let visibleSlots = new Map();
let slotCount = 0;

$('#prev').onclick = () => { page--; render(); };
$('#next').onclick = () => { page++; render(); };
$('#group').onchange = event => { groupId = Number(event.target.value); page = 0; render(); };

async function render(useCachedData = false) {
  const version = ++renderVersion;
  try {
    const data = useCachedData === true && lastRenderData ? lastRenderData : await Promise.all([
      readConfig(), externalImagesAllowed(), storage.get('allowExternalImages')
    ]);
    const [config, allowExternal, {allowExternalImages: wanted}] = data;
    if (version !== renderVersion) return;
    lastRenderData = data;
    $('.page-actions').hidden = config.preferences.hidePageActions === true;
    const cards = document.createDocumentFragment();
    const {color, image: source} = background(config);
    $('#pending-images').hidden = !(wanted && !allowExternal &&
      (/^https:\/\//i.test(source) || config.dials.some(item => /^https:\/\//i.test(item.thumbnail))));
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
    const groups = config.groups.slice().sort((a,b) => a.position - b.position);
    $('#group').replaceChildren(...groups.map(group => new Option(group.title, group.id)));
    $('#group').value = groupId;
    $('#group').hidden = groups.length === 1;
    const slots = groupSlots(config, groupId);
    visibleSlots = slots;
    const indices = [...slots.keys()].sort((a,b) => a - b);
    const extent = (indices.at(-1) ?? -1) + 1;
    const capacity = layout.rows ? columns * layout.rows : Math.max(1, slots.size);
    const pages = layout.rows ? Math.max(1, Math.ceil(extent / capacity)) : 1;
    slotCount = layout.rows ? pages * capacity : Math.max(extent, 1);
    page = Math.min(Math.max(page, 0), pages - 1);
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
      if (layout.showTitle) link.append(title, domain);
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
        openEditor(item);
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

function openEditor(item, slot) {
  editorSlot = slot;
  editorGroup = groupId;
  editing = item;
  $('#refresh-thumbnail').hidden = !item;
  form.elements.picture.value = /^https?:/i.test(item?.thumbnail) ? item.thumbnail : '';
  showPictureHelp();
  form.elements.upload.value = '';
  form.elements.clearPicture.checked = false;
  $('#clear-row').hidden = !item?.thumbnail;
  $('#position-row').hidden = !item;
  form.elements.place.max = slotCount;
  form.elements.place.value = item ? [...visibleSlots].find(([, entry]) => entry.id === item.id)[0] + 1 : '';
  form.elements.url.value = item?.url || '';
  form.elements.title.value = item?.title || '';
  form.elements.place.defaultValue = form.elements.place.value;
  $('#heading').dataset.i18n = item ? 'editSite' : 'addSite';
  $('#heading').textContent = msg($('#heading').dataset.i18n);
  $('#remove').hidden = !item;
  $('#error').textContent = '';
  dialog.showModal();
}

$('#refresh-thumbnail').onclick = async event => {
  const button = event.currentTarget;
  const item = editing;
  button.disabled = true;
  try {
    httpsUrl(item.url);
    if (!confirm(msg('refreshDisclosure', item.url))) return;
    if (!await requestTransfer(['browsingActivity'], ['<all_urls>'])) throw Error(msg('thumbPermission'));
    if (editing === item) $('#error').textContent = msg('refreshingThumb');
    const ok = await extensionApi.runtime.sendMessage({type: 'refresh-thumbnail', id: item.id, url: item.url});
    if (!ok) throw Error(msg('captureFailed'));
    if (editing === item) {
      form.elements.picture.value = '';
      form.elements.clearPicture.checked = false;
      $('#clear-row').hidden = false;
      $('#error').textContent = msg('captureOk');
    }
  } catch (error) {
    if (editing === item) $('#error').textContent = error.message;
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
    let thumbnail;
    if (form.elements.clearPicture.checked) thumbnail = '';
    else if (form.elements.upload.files.length) thumbnail = await localImage(form.elements.upload.files[0]);
    else if (form.elements.picture.value && form.elements.picture.value !== editing?.thumbnail) {
      thumbnail = httpsUrl(form.elements.picture.value).href;
    }
    const position = Number(form.elements.place.value);
    await updateConfig(config => {
      const title = form.elements.title.value.trim();
      if (editing) {
        const item = config.dials.find(item => item.id === editing.id);
        if (!item) throw Error();
        Object.assign(item, {title, url: url.href});
        if (thumbnail !== undefined) item.thumbnail = thumbnail;
        if (position && position !== Number(form.elements.place.defaultValue)) placeDial(config, item, position - 1);
      } else {
        const item = createDial(config, url.href, title);
        if (!config.groups.some(group => group.id === editorGroup)) throw Error();
        item.idgroup = editorGroup;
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
$('#grant-images').onclick = async () => {
  try { await setExternalImages(true); }
  catch (error) { $('#status').textContent = error.message; }
};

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
