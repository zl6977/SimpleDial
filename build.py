"""Build Firefox and Chrome store packages using only the Python standard library."""
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parent
source = root / 'extension'
dist = root / 'dist'
dist.mkdir(exist_ok=True)
files = ('new-tab.html', 'new-tab.css', 'config.js', 'urls.js', 'images.js', 'permissions.js', 'i18n.js', 'webdav.js', 'settings.js', 'cards.js', 'new-tab.js', 'backup.js',
         'background.js', '_locales/en/messages.json', '_locales/zh_CN/messages.json')
manifest = json.loads((source / 'manifest.json').read_text())


def package(name, metadata, generated):
    with NamedTemporaryFile(dir=dist, suffix='.tmp', delete=False) as temp:
        staging = Path(temp.name)
    try:
        with ZipFile(staging, 'w', ZIP_DEFLATED) as archive:
            archive.writestr('manifest.json', json.dumps(metadata, indent=2) + '\n')
            for path in (*files, *metadata['icons'].values()):
                archive.write(source / path, path)
            for path, content in generated.items():
                archive.writestr(path, content)
        staging.chmod(0o644)
        staging.replace(dist / name)
    finally:
        staging.unlink(missing_ok=True)


package('SimpleDial.xpi', manifest, {})
chrome = dict(manifest)
del chrome['browser_specific_settings']
chrome.update(background={'service_worker': 'background.js', 'type': 'module'}, minimum_chrome_version='123',
              options_ui={'page': 'open-settings.html', 'open_in_tab': True})
package('SimpleDial-chrome.zip', chrome, {
    'open-settings.html': '<!doctype html><meta charset="utf-8"><title>SimpleDial</title><script src="open-settings.js"></script>',
    'open-settings.js': "location.replace('new-tab.html#settings');\n",
})
