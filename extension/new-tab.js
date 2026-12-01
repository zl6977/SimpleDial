import {extensionApi, msg} from './i18n.js';
import {marginKeys, initializeConfig, readConfig, updateConfig} from './config.js';
import {externalImagesAllowed} from './permissions.js';
import {addCard, parseCardUrl, defaultCardTitle, reorderGroupCards, $, initializeCardEditor} from './cards.js';
import {imageSource, isRasterDataUrl} from './images.js';

const openCardEditor = initializeCardEditor();
const darkModeQuery = globalThis.matchMedia?.('(prefers-color-scheme: dark)');

export function backgroundSettings(config) {
  const theme = config.preferences.theme || {};
  const mode = ['light','dark'].includes(theme.theme) ? theme.theme : darkModeQuery.matches ? 'dark' : 'light';
  const settings = theme[mode] || {};
  const color = /^#(?:[a-f\d]{6}|[a-f\d]{8})$/i.test(settings.backgroundColor)
    ? settings.backgroundColor : mode === 'dark' ? '#171b19' : '#f5f6f4';
  const image = String(settings.backgroundImage || '');
  return {color, image: /^https?:\/\//i.test(image) || isRasterDataUrl(image) ? image : ''};
}

export function layoutSettings(p) {
  function number(key, fallback, min, max) {
    const value = Number(p[key]);
    return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
  }
  const ratio = Number(p.cards?.thumbnailRatio);
  const margins = Object.fromEntries(marginKeys.map(key => [key, Number.isSafeInteger(p[key]) && p[key] >= 0 ? p[key] : null]));
  const spacing = number('spacing', 12, 0, 100);
  return {...margins,
    showTitle: Boolean(Number(p.cards?.showTitle ?? true)),
    thumbnailRatio: Number.isFinite(ratio) && ratio > 0 ? ratio : 1.75,
    columns: number('columns', 4, 1, 24), rows: number('rows', 0, 0, 50),
    spacing, rowSpacing: number('rowSpacing', spacing, 0, 100), maxWidth: number('maxWidth', 1120, 200, 6000),
    centerVertically: margins.marginTop === null && Boolean(Number(p.centerVertically)),
    centeredLayout: margins.marginLeft === null && (p.centeredLayout === undefined || Boolean(Number(p.centeredLayout)))};
}

let renderVersion = 0;
let previewLayout;
let config;
let allowExternal;
let groupId;
const groupPages = new Map();
const cardDragType = 'application/x-simpledial-card';
let draggedCard;

export function setLayoutPreview(layout) {
  if (layout === previewLayout) return;
  previewLayout = layout;
  render();
}

function turnPage(offset) {
  groupPages.set(groupId, (groupPages.get(groupId) ?? 0) + offset);
  render();
}

async function reload(loadConfig = readConfig) {
  const version = ++renderVersion;
  try {
    const data = await Promise.all([loadConfig(), externalImagesAllowed()]);
    if (version !== renderVersion) return;
    [config, allowExternal] = data;
    render();
  } catch {
    if (version === renderVersion) $('#status').textContent = msg('readFailed');
  }
}

function render() {
  if (!config) return;
  try {
    $('.page-actions').hidden = config.preferences.hidePageActions === true;
    const cards = document.createDocumentFragment();
    const {color, image: source} = backgroundSettings(config);
    const image = imageSource(source, allowExternal);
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
    const groups = config.groups;
    $('#group').replaceChildren(...groups.map(group => new Option(group.title, group.id)));
    $('#group').value = groupId;
    $('#group').hidden = groups.length === 1;
    const groupCards = config.cards.filter(item => item.idgroup === groupId);
    const capacity = layout.rows ? columns * layout.rows : Math.max(1, groupCards.length);
    const pages = Math.max(1, Math.ceil(groupCards.length / capacity));
    const page = Math.min(Math.max(groupPages.get(groupId) ?? 0, 0), pages - 1);
    groupPages.set(groupId, page);
    $('#pages').hidden = pages === 1;
    $('#page').textContent = (page + 1) + ' / ' + pages;
    $('#prev').disabled = page === 0;
    $('#next').disabled = page === pages - 1;
    const openInNewTab = Boolean(Number(config.preferences.openInNewTab));
    for (const item of groupCards.slice(page * capacity, (page + 1) * capacity)) {
      cards.append(renderCard(item, layout.showTitle, openInNewTab, allowExternal));
    }
    grid.replaceChildren(cards);
    $('#empty').hidden = groupCards.length > 0;
    $('#status').textContent = '';
  } catch {
    $('#status').textContent = msg('readFailed');
  }
}

function renderCard(item, showTitle, openInNewTab, allowExternal) {
  const card = document.createElement('article');
  applyCardAppearance(card, item);
  const link = document.createElement('a');
  const title = document.createElement('strong');
  const domain = document.createElement('small');
  const url = parseCardUrl(item.url);
  if (url) link.href = url.href;
  if (openInNewTab) {
    link.target = '_blank';
    link.rel = 'noopener';
  }
  const cardTitle = (typeof item.title === 'string' ? item.title.trim() : '') || defaultCardTitle(url, item.url);
  title.textContent = cardTitle.replace(/[\t\n\r\f ]+/g, ' ');
  domain.textContent = url?.host || '';
  const preview = document.createElement('span');
  preview.className = 'preview';
  preview.textContent = cardTitle;
  const thumbnail = imageSource(item.thumbnail, allowExternal, {allowSvg: true});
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
  if (item.showTitle ?? showTitle) link.append(title, domain);
  card.draggable = true;
  card.ondragstart = event => {
    draggedCard = item;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(cardDragType, String(item.id));
  };
  card.ondragend = () => { draggedCard = undefined; };
  setCardDropTarget(card, item);
  card.oncontextmenu = event => {
    event.preventDefault();
    link.focus();
    editCard(item);
  };
  card.append(link);
  return card;
}

function setCardDropTarget(target, item) {
  const canDrop = event => draggedCard?.idgroup === item.idgroup && draggedCard.id !== item.id &&
    event.dataTransfer.types.includes(cardDragType);
  target.ondragover = event => {
    if (!canDrop(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  };
  target.ondrop = async event => {
    if (!canDrop(event)) return;
    event.preventDefault();
    const {id: sourceId} = draggedCard;
    draggedCard = undefined;
    try {
      await updateConfig(config => reorderGroupCards(config, item.idgroup, sourceId, item.id));
    } catch {
      $('#status').textContent = msg('moveFailed');
    }
  };
}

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

function editCard(item) {
  const groups = config?.groups ?? [{id: 0, title: 'Home'}];
  openCardEditor(item, groups, groupId ?? groups[0].id, () => allowExternal);
}

function initializeCardGrid() {
  $('#prev').onclick = () => turnPage(-1);
  $('#next').onclick = () => turnPage(1);
  $('#group').onchange = event => { groupId = Number(event.target.value); render(); };
  $('#add').onclick = () => editCard();
  extensionApi.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes.cards || changes.groups || changes.preferences ||
        changes.allowExternalImages || changes.externalImagesOptIn)) reload();
  });
  reload(() => initializeConfig(config => addCard(config, 'https://example.com/', msg('starterSiteTitle'))));

  darkModeQuery.addEventListener('change', render);

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 120);
  });

  function refreshImagePermission(changes) {
    if (changes.data_collection?.includes('browsingActivity')) reload();
  }
  extensionApi.permissions.onRemoved.addListener(refreshImagePermission);
  extensionApi.permissions.onAdded.addListener(refreshImagePermission);

  const pageMenu = $('#page-menu');
  document.addEventListener('contextmenu', event => {
    if (event.defaultPrevented || $('dialog[open]') ||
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
  for (const action of ['add', 'settings']) {
    $('#menu-' + action).onclick = () => {
      pageMenu.hidePopover();
      $('#' + action).click();
    };
  }
}

initializeCardGrid();
