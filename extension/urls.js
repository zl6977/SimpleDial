import {msg} from './i18n.js';

const blockedNavigationProtocols = ['javascript:', 'data:', 'vbscript:'];

export function toUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    return new URL(value.trim());
  } catch {
    return null;
  }
}

export function toAllowedNavigationUrl(value) {
  const url = toUrl(value);
  if (url && blockedNavigationProtocols.includes(url.protocol)) return null;
  return url;
}

export function requireHttpOrHttpsUrl(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol)) throw Error(msg('webUrl'));
  return url;
}

export function requireHttpsUrlWithoutCredentials(value) {
  const url = requireHttpOrHttpsUrl(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw Error(msg('httpsRequired'));
  return url;
}
