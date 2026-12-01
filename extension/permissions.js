import {extensionApi} from './i18n.js';
import {storage} from './config.js';

const firefoxConsent = Boolean(extensionApi.runtime.getManifest().browser_specific_settings?.gecko);

export function requestTransfer(categories, origins = []) {
  const permissions = {};
  if (origins.length) permissions.origins = origins;
  if (firefoxConsent && categories.length) permissions.data_collection = categories;
  if (!Object.keys(permissions).length) return Promise.resolve(true);
  return extensionApi.permissions.request(permissions);
}

export async function transferAllowed(categories) {
  if (!firefoxConsent || !categories.length) return true;
  const granted = await extensionApi.permissions.getAll();
  return categories.every(category => granted.data_collection?.includes(category));
}

export async function setExternalImages(enabled) {
  const allowed = enabled && await requestTransfer(['browsingActivity']);
  await storage.set({allowExternalImages: allowed, externalImagesOptIn: allowed});
  return allowed;
}

export async function externalImagesAllowed() {
  const {allowExternalImages, externalImagesOptIn} = await storage.get({
    allowExternalImages: true,
    externalImagesOptIn: false,
  });
  // Firefox also requires the user to enable external images in SimpleDial.
  return allowExternalImages === true && (!firefoxConsent || externalImagesOptIn === true)
    && await transferAllowed(['browsingActivity']);
}
