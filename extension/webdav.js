const dav = $('#dav');
const davStatus = $('#dav-status');

$('#tab-backup').addEventListener('focus', async () => {
  if (dav.endpoint.value) return;
  const {davConnection} = await storage.get('davConnection');
  if (davConnection && !dav.endpoint.value) {
    dav.endpoint.value = davConnection.endpoint;
    dav.user.value = davConnection.user;
  }
});
preferences.addEventListener('close', () => { dav.secret.value = ''; });

async function digest(config) {
  const bytes = new TextEncoder().encode(JSON.stringify(config));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

function davCategories(user, secret, mode) {
  const categories = mode === 'pull' ? [] : ['bookmarksInfo', 'websiteContent'];
  if (user || secret) categories.push('authenticationInfo');
  return categories;
}

async function syncFile(url, user, secret, mode) {
  httpsUrl(url);
  const categories = davCategories(user, secret, mode);
  const headers = new Headers();
  if (user || secret) {
    const bytes = new TextEncoder().encode(user + ':' + secret);
    headers.set('Authorization', 'Basic ' + btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')));
  }
  async function request(method, body) {
    if (!await transferAllowed(categories)) throw Error(msg('permission'));
    const response = await fetch(url, {method, body, headers, credentials: 'omit', redirect: 'error',
      cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(45000)});
    if (!response.ok && !(method === 'GET' && response.status === 404)) {
      throw Error(response.status === 412 ? msg('changedRemote') : msg('httpError', String(response.status)));
    }
    return response;
  }
  const local = await readConfig();
  const localHash = await digest(local);
  const {davState} = await storage.get('davState');
  const baseline = davState?.endpoint === url && davState.user === user ? davState : {};
  const response = await request('GET');
  const exists = response.status !== 404;
  const remote = exists ? validateConfig(await response.json()) : null;
  if (remote) remote.preferences = portablePreferences(remote.preferences);
  const remoteHash = exists ? await digest(remote) : null;
  let result = msg('inSync');
  let agreed = localHash;
  if (mode === 'sync' && localHash !== remoteHash) {
    if (!exists && !baseline.hash) mode = 'push';
    else if (exists && remoteHash === baseline.hash) mode = 'push';
    else if (exists && localHash === baseline.hash) mode = 'pull';
    else throw Error(msg('conflict'));
  }
  if (mode === 'pull') {
    if (!exists) throw Error(msg('missingRemote'));
    await replaceWithRestorePoint('webdav', async current => {
      if (await digest(current) !== localHash) throw Error(msg('changedLocal'));
      return remote;
    });
    agreed = remoteHash;
    result = msg('downloaded');
  }
  if (mode === 'push') {
    if (!exists) headers.set('If-None-Match', '*');
    const tag = response.headers.get('ETag');
    if (exists && tag && !tag.startsWith('W/')) headers.set('If-Match', tag);
    headers.set('Content-Type', 'application/json');
    await request('PUT', JSON.stringify(local));
    result = msg('uploaded');
  }
  await storage.set({davState: {endpoint: url, user, hash: agreed}});
  return result;
}

dav.onsubmit = async event => {
  event.preventDefault();
  const mode = event.submitter?.value || 'sync';
  const buttons = [...dav.querySelectorAll('button')];
  try {
    const url = httpsUrl(dav.endpoint.value.trim());
    if (url.username || url.password || url.hash || url.pathname.endsWith('/')) throw Error(msg('fileUrl'));
    const user = dav.user.value;
    const secret = dav.secret.value;
    const origin = url.protocol + '//' + url.hostname + '/*';
    if (!confirm(msg('confirmDav', url.href))) return;
    if (!await requestTransfer(davCategories(user, secret, mode), [origin])) throw Error(msg('permission'));
    if (mode !== 'sync' && !confirm(mode === 'pull' ? msg('confirmPull') : msg('confirmPush'))) return;
    buttons.forEach(button => { button.disabled = true; });
    davStatus.textContent = msg('syncing');
    await storage.set({davConnection: {endpoint: url.href, user}});
    davStatus.textContent = await navigator.locks.request('webdav', () => syncFile(url.href, user, secret, mode));
    if (preferences.open) await loadSettings();
  } catch (error) {
    davStatus.textContent = error.message || msg('syncFailed');
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
};
