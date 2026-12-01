import {imageSource, readImageFile} from './images.js';
import {extensionApi, msg} from './i18n.js';
import {requireHttpsUrlWithoutCredentials, toAllowedNavigationUrl} from './urls.js';
import {requestTransfer, externalImagesAllowed, setExternalImages} from './permissions.js';
import {updateConfig} from './config.js';

export function addCard(config, url, title, group = config.groups[0].id) {
  const card = {id: crypto.randomUUID(), idgroup: group, title, url, thumbnail: ''};
  config.cards.push(card);
  return card;
}

export function parseCardUrl(value) {
  return toAllowedNavigationUrl(value);
}

export function defaultCardTitle(url, fallback = '') {
  return url?.hostname.replace(/^www\./i, '') || url?.href || fallback;
}

export function saveCardScreenshot(config, page, title, thumbnail) {
  const existing = config.cards.find(card => parseCardUrl(card.url)?.href === page.href);
  const card = existing ?? addCard(config, page.href, title?.trim() || defaultCardTitle(page));
  card.thumbnail = thumbnail;
}

export function reorderGroupCards(config, group, sourceId, targetId) {
  const cards = config.cards.filter(card => card.idgroup === group);
  const from = cards.findIndex(card => card.id === sourceId);
  const to = cards.findIndex(card => card.id === targetId);
  if (from < 0 || to < 0 || from === to) return;
  const [card] = cards.splice(from, 1);
  cards.splice(to, 0, card);
  let index = 0;
  config.cards = config.cards.map(item => item.idgroup === group ? cards[index++] : item);
}

export function moveCardsToGroup(config, items, group) {
  const ids = new Set(items.map(item => item.id));
  for (const item of items) item.idgroup = group;
  config.cards = config.cards.filter(item => !ids.has(item.id)).concat(items);
}

function saveCard(config, {id, url, title, destination, appearance, thumbnail}) {
  title = title.trim() || defaultCardTitle(parseCardUrl(url), url.trim());
  if (!config.groups.some(group => group.id === destination)) throw Error();
  const item = id === undefined ? addCard(config, url, title, destination) : config.cards.find(card => card.id === id);
  if (!item) throw Error();
  Object.assign(item, {url, title});
  for (const [key, value] of Object.entries(appearance)) {
    if (value === undefined) delete item[key];
    else item[key] = value;
  }
  if (thumbnail !== undefined) item.thumbnail = thumbnail;
  if (destination !== item.idgroup) moveCardsToGroup(config, [item], destination);
}

function removeCard(config, id) {
  config.cards = config.cards.filter(item => item.id !== id);
}

export const $ = selector => document.querySelector(selector);

export function makeDialogDraggable(panel) {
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

export function initializeCardEditor() {
  const dialog = $('#site-editor');
  const form = dialog.querySelector('form');
  const {picture, upload} = form.elements;
  const thumbnailStatus = $('#thumbnail-status');
  const removeThumbnail = $('#remove-thumbnail');
  const saveButton = form.querySelector('[type=submit]');

  makeDialogDraggable(dialog);

  let editing;
  let draftThumbnail;
  let uploadRead;
  let editorSession = 0;
  let allowRemoteImages;

  const isCurrentEditor = session => dialog.open && editorSession === session;

  async function showPictureHelp() {
    const url = picture.value.trim();
    const http = /^http:/i.test(url);
    const blocked = /^https:/i.test(url) && !await externalImagesAllowed();
    if (url !== picture.value.trim()) return;
    $('#picture-help').hidden = !http && !blocked;
    $('#picture-note').textContent = http ? msg('httpThumb') : msg('blockedThumb');
    $('#enable-images').hidden = !blocked;
  }

  picture.oninput = showPictureHelp;
  $('#enable-images').onclick = async () => {
    try {
      if (await setExternalImages(true)) {
        await showPictureHelp();
      } else {
        $('#error').textContent = msg('blockedThumb');
      }
    } catch (error) { $('#error').textContent = error.message; }
  };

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

  function readCardAppearance() {
    const {cardColor, siteRatio, siteTitle} = form.elements;
    return {
      cardColor: $('#reset-card-color').disabled ? undefined : cardColor.value,
      thumbnailRatio: siteRatio.value ? siteRatio.valueAsNumber : undefined,
      showTitle: siteTitle.value ? siteTitle.value === 'show' : undefined,
    };
  }

  function openCardEditor(item, groups, groupId, remoteImagesAllowed) {
    allowRemoteImages = remoteImagesAllowed;
    editorSession++;
    draftThumbnail = undefined;
    showThumbnailPreview(item?.thumbnail);
    thumbnailStatus.textContent = '';
    const editorGroup = item?.idgroup ?? groupId;
    form.elements.siteGroup.replaceChildren(...groups.map(group => new Option(group.title, group.id)));
    form.elements.siteGroup.value = String(editorGroup);
    $('#site-group-row').hidden = groups.length <= 1;
    editing = item;
    setCardColor(item?.cardColor);
    form.elements.siteRatio.value = item?.thumbnailRatio ?? '';
    form.elements.siteRatio.placeholder = msg('useDefault');
    validateSiteRatio();
    form.elements.siteTitle.value = typeof item?.showTitle === 'boolean' ? (item.showTitle ? 'show' : 'hide') : '';
    $('#refresh-thumbnail').hidden = !item || parseCardUrl(item.url)?.protocol !== 'https:';
    picture.value = picture.defaultValue = /^https?:/i.test(item?.thumbnail) ? item.thumbnail : '';
    showPictureHelp();
    upload.value = '';
    uploadRead = undefined;
    removeThumbnail.hidden = !item?.thumbnail;
    removeThumbnail.disabled = false;
    form.elements.url.value = item?.url || '';
    form.elements.title.value = item?.title || '';
    $('#heading').dataset.i18n = item ? 'editSite' : 'addSite';
    $('#heading').textContent = msg($('#heading').dataset.i18n);
    $('#remove').hidden = !item;
    $('#error').textContent = '';
    dialog.showModal();
  }

  function setThumbnailDraft(thumbnail, status) {
    draftThumbnail = thumbnail;
    picture.value = picture.defaultValue = '';
    upload.value = '';
    uploadRead = undefined;
    $('#picture-help').hidden = true;
    removeThumbnail.hidden = false;
    removeThumbnail.disabled = !thumbnail;
    showThumbnailPreview(thumbnail);
    thumbnailStatus.textContent = msg(status);
  }

  removeThumbnail.onclick = () => setThumbnailDraft('', 'thumbRemovalPending');

  function showThumbnailPreview(thumbnail) {
    const preview = $('#thumbnail-preview');
    const image = imageSource(thumbnail, false, {allowSvg: true});
    preview.hidden = !image;
    if (image) preview.src = image;
    else preview.removeAttribute('src');
  }

  function readThumbnailUpload(file) {
    if (uploadRead?.file !== file) uploadRead = {file, image: readImageFile(file, {allowSvg: true})};
    return uploadRead.image;
  }

  upload.onchange = async () => {
    uploadRead = undefined;
    const file = upload.files[0];
    const session = editorSession;
    thumbnailStatus.textContent = '';
    showThumbnailPreview(draftThumbnail ?? editing?.thumbnail);
    if (!file) return;
    try {
      const image = await readThumbnailUpload(file);
      if (isCurrentEditor(session) && upload.files[0] === file) showThumbnailPreview(image);
    } catch (error) {
      if (isCurrentEditor(session) && upload.files[0] === file) thumbnailStatus.textContent = error.message;
    }
  };

  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    draftThumbnail = undefined;
    uploadRead = undefined;
    showThumbnailPreview();
  });

  $('#refresh-thumbnail').onclick = async event => {
    const button = event.currentTarget;
    const item = editing;
    if (!item) return;
    const session = editorSession;
    button.disabled = true;
    try {
      requireHttpsUrlWithoutCredentials(item.url.trim());
      if (!allowRemoteImages()) throw Error(msg('enableImagesForScreenshot'));
      if (!await requestTransfer([], ['<all_urls>'])) throw Error(msg('thumbPermission'));
      if (!isCurrentEditor(session)) return;
      thumbnailStatus.textContent = msg('refreshingThumb');
      const thumbnail = await extensionApi.runtime.sendMessage({type: 'refresh-thumbnail', id: item.id, url: item.url});
      if (!thumbnail) throw Error(msg('captureFailed'));
      if (isCurrentEditor(session)) setThumbnailDraft(thumbnail, 'screenshotPending');
    } catch (error) {
      if (isCurrentEditor(session)) thumbnailStatus.textContent = error.message;
    } finally { button.disabled = false; }
  };

  $('#cancel').onclick = () => dialog.close();
  $('#remove').onclick = async () => {
    const id = editing?.id;
    const session = editorSession;
    if (id === undefined || !confirm(msg('confirmRemove'))) return;
    try {
      await updateConfig(config => removeCard(config, id));
      if (isCurrentEditor(session)) dialog.close();
    } catch {
      if (isCurrentEditor(session)) $('#error').textContent = msg('deleteFailed');
    }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (saveButton.disabled) return;
    const session = editorSession;
    const id = editing?.id;
    const url = form.elements.url.value;
    const title = form.elements.title.value;
    const destination = Number(form.elements.siteGroup.value);
    const appearance = readCardAppearance();
    saveButton.disabled = true;
    try {
      let thumbnail = draftThumbnail;
      const file = upload.files[0];
      if (file) thumbnail = await readThumbnailUpload(file);
      else if (picture.value && picture.value !== picture.defaultValue) thumbnail = requireHttpsUrlWithoutCredentials(picture.value).href;
      if (!isCurrentEditor(session)) return;
      await updateConfig(config => saveCard(config, {id, url, title, destination, appearance, thumbnail}));
      if (isCurrentEditor(session)) dialog.close();
    } catch (error) {
      if (isCurrentEditor(session)) $('#error').textContent = error.message || msg('saveFailed');
    } finally {
      saveButton.disabled = false;
    }
  };

  return openCardEditor;
}
