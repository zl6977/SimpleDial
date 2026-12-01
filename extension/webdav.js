import {extensionApi, msg} from './i18n.js';
import {requireHttpsUrlWithoutCredentials} from './urls.js';
import {transferAllowed, requestTransfer} from './permissions.js';
import {storage, readConfig} from './config.js';
import {backupConfig, validateImportedConfig, replaceWithRestorePoint} from './backup.js';
import {loadSettings, preferences} from './settings.js';
import {$} from './cards.js';

async function transferWebDavFile({endpoint, user}, secret, mode, categories) {
  const headers = new Headers();
  if (user || secret) {
    const bytes = new TextEncoder().encode(user + ':' + secret);
    headers.set('Authorization', 'Basic ' + btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')));
  }
  async function request(method, body) {
    if (!await transferAllowed(categories)) throw Error(msg('permission'));
    const response = await fetch(endpoint, {method, body, headers, credentials: 'omit', redirect: 'error',
      cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(45000)});
    if (!response.ok && !(method === 'GET' && response.status === 404)) {
      throw Error(response.status === 412 ? msg('changedRemote') : msg('httpError', String(response.status)));
    }
    return response;
  }
  const local = await readConfig();
  const response = await request('GET');
  const exists = response.status !== 404;
  if (mode === 'pull') {
    if (!exists) throw Error(msg('missingRemote'));
    const remote = validateImportedConfig(await response.json());
    await replaceWithRestorePoint('webdav', current => {
      if (JSON.stringify(current) !== JSON.stringify(local)) throw Error(msg('changedLocal'));
      return remote;
    });
    return msg('downloaded');
  }
  const tag = response.headers.get('ETag');
  // Upload only needs the status and ETag from the preflight GET.
  await response.body?.cancel().catch(() => {});
  if (!exists) headers.set('If-None-Match', '*');
  else if (tag && !tag.startsWith('W/')) headers.set('If-Match', tag);
  headers.set('Content-Type', 'application/json');
  await request('PUT', JSON.stringify(backupConfig(local)));
  return msg('uploaded');
}

const dav = $('#dav');
const davStatus = $('#dav-status');
const davSessionStorage = extensionApi.storage.session;
let davFormVersion = 0;

$('#tab-backup').addEventListener('focus', async () => {
  if (dav.endpoint.value) return;
  const version = ++davFormVersion;
  try {
    const [{davConnection}, {davSessionPassword}] = await Promise.all([
      storage.get('davConnection'),
      davSessionStorage.get('davSessionPassword'),
    ]);
    if (version !== davFormVersion || !davConnection) return;
    dav.endpoint.value = davConnection.endpoint;
    dav.user.value = davConnection.user;
    if (davSessionPassword?.endpoint === davConnection.endpoint && davSessionPassword.user === davConnection.user) {
      dav.secret.value = davSessionPassword.secret;
      dav.rememberSecret.checked = true;
    }
  } catch {
    if (version === davFormVersion) davStatus.textContent = msg('loadSettingsFailed');
  }
});

preferences.addEventListener('close', () => {
  davFormVersion++;
  dav.reset();
});

dav.oninput = event => {
  davFormVersion++;
  if (event.target === dav.endpoint || event.target === dav.user) {
    dav.secret.value = '';
    dav.rememberSecret.checked = false;
  }
};

dav.rememberSecret.onchange = async () => {
  if (dav.rememberSecret.checked) return;
  try {
    await davSessionStorage.remove('davSessionPassword');
  } catch {
    dav.rememberSecret.checked = true;
    davStatus.textContent = msg('forgetDavPasswordFailed');
  }
};

function davCategories(user, secret, mode) {
  const categories = mode === 'pull' ? [] : ['websiteContent'];
  if (user || secret) categories.push('authenticationInfo');
  return categories;
}

dav.onsubmit = async event => {
  event.preventDefault();
  const mode = event.submitter?.value;
  if (mode !== 'pull' && mode !== 'push') return;
  const buttons = [...dav.querySelectorAll('button')];
  const controls = [...buttons, dav.endpoint, dav.user, dav.secret, dav.rememberSecret];
  if (dav.rememberSecret.disabled) return;
  controls.forEach(control => { control.disabled = true; });
  try {
    const url = requireHttpsUrlWithoutCredentials(dav.endpoint.value.trim());
    if (url.hash || url.pathname.endsWith('/')) throw Error(msg('fileUrl'));
    const user = dav.user.value;
    const secret = dav.secret.value;
    const rememberSecret = dav.rememberSecret.checked;
    const origin = url.protocol + '//' + url.hostname + '/*';
    const categories = davCategories(user, secret, mode);
    if (!confirm(msg(mode === 'pull' ? 'confirmPull' : 'confirmPush', url.href))) return;
    if (!await requestTransfer(categories, [origin])) throw Error(msg('permission'));
    davStatus.textContent = msg('davTransferring');
    davStatus.textContent = await navigator.locks.request('webdav', async () => {
      const connection = {endpoint: url.href, user};
      await storage.set({davConnection: connection});
      if (rememberSecret && secret) {
        await davSessionStorage.set({davSessionPassword: {...connection, secret}});
      } else {
        await davSessionStorage.remove('davSessionPassword');
      }
      return transferWebDavFile(connection, secret, mode, categories);
    });
    if (mode === 'pull' && preferences.open) await loadSettings();
  } catch (error) {
    davStatus.textContent = error.message || msg('davTransferFailed');
  } finally {
    controls.forEach(control => { control.disabled = false; });
  }
};
