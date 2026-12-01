import {msg} from './i18n.js';
import {requireHttpsUrlWithoutCredentials} from './urls.js';

export const isRasterDataUrl = value => /^data:image\/(?:png|webp|jpeg|gif|avif);base64,/i.test(value);

export function imageSource(value, allowExternal, {allowSvg = false} = {}) {
  if (isRasterDataUrl(value)) return value;
  if (allowSvg && typeof value === 'string' && /^\s*</.test(value)) {
    try { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(value); } catch { return ''; }
  }
  if (allowExternal && /^https:\/\//i.test(value)) {
    try { return requireHttpsUrlWithoutCredentials(value).href; } catch { return ''; }
  }
  return '';
}

export async function decodeImage(source) {
  const image = new Image();
  image.src = source;
  try { await image.decode(); } catch { throw Error(msg('loadImageFailed')); }
}

export async function readImageFile(file, {allowSvg = false} = {}) {
  if (allowSvg && file && (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name))) {
    return readSvgFile(file);
  }
  if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(file?.type)) {
    throw Error(msg(allowSvg ? 'thumbnailImageType' : 'imageType'));
  }
  return readRasterFile(file);
}

function readRasterFile(file) {
  return readFile(reader => reader.readAsDataURL(file));
}

async function readSvgFile(file) {
  const svg = await readFile(reader => reader.readAsText(file));
  const source = imageSource(svg, false, {allowSvg: true});
  if (!source) throw Error(msg('loadImageFailed'));
  await decodeImage(source);
  return svg;
}

function readFile(startReading) {
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error(msg('readImageFailed')));
    startReading(reader);
  });
}
