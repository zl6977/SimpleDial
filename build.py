"""Build Firefox and Chrome store packages and a source archive."""
import argparse
import json
import os
import subprocess
from contextlib import contextmanager
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parent
source = root / 'extension'
dist = root / 'dist'
dist.mkdir(exist_ok=True)
files = ('new-tab.html', 'new-tab.css', 'config.js', 'urls.js', 'images.js', 'permissions.js', 'i18n.js', 'webdav.js', 'settings.js', 'cards.js', 'new-tab.js', 'backup.js',
         'background.js', '_locales/en/messages.json', '_locales/zh_CN/messages.json', 'icons/icon.svg')
manifest = json.loads((source / 'manifest.json').read_text())
chrome_icons = {'128': 'icons/128.png'}


@contextmanager
def output_archive(name):
    with NamedTemporaryFile(dir=dist, suffix='.tmp', delete=False) as temp:
        staging = Path(temp.name)
    try:
        with ZipFile(staging, 'w', ZIP_DEFLATED) as archive:
            yield archive
        staging.chmod(0o644)
        staging.replace(dist / name)
    finally:
        staging.unlink(missing_ok=True)


def package(name, metadata, generated):
    with output_archive(name) as archive:
        archive.writestr('manifest.json', json.dumps(metadata, indent=2) + '\n')
        for path in dict.fromkeys((*files, *metadata['icons'].values())):
            archive.write(source / path, path)
        for path, content in generated.items():
            archive.writestr(path, content)


def tracked_source_files():
    tracked = subprocess.check_output(['git', 'ls-files', '-z'], cwd=root)
    for name in sorted(set(tracked.split(b'\0')) - {b''}):
        path = Path(os.fsdecode(name))
        if path.parts[0] != 'dist' and (root / path).is_file():
            yield path


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--no-source', action='store_true', help='Build only the install packages without Git.')
args = parser.parse_args()
source_files = [] if args.no_source else list(tracked_source_files())
if not args.no_source:
    required = {Path('extension') / path for path in ('manifest.json', *files, *manifest['icons'].values(), *chrome_icons.values())}
    missing = required.difference(source_files)
    if missing:
        parser.error('Add these build inputs to Git before packaging source: '
                     + ', '.join(path.as_posix() for path in sorted(missing)))

package('SimpleDial.xpi', manifest, {})
chrome = dict(manifest)
del chrome['browser_specific_settings']
del chrome['chrome_settings_overrides']
chrome.update(background={'service_worker': 'background.js', 'type': 'module'}, minimum_chrome_version='123',
              action={**manifest['action'], 'default_icon': chrome_icons['128']},
              options_ui={'page': 'open-settings.html', 'open_in_tab': True}, icons=chrome_icons)
package('SimpleDial-chrome.zip', chrome, {
    'open-settings.html': '<!doctype html><meta charset="utf-8"><title>SimpleDial</title><script src="open-settings.js"></script>',
    'open-settings.js': "location.replace('new-tab.html#settings');\n",
})

if not args.no_source:
    with output_archive('SimpleDial-source.zip') as archive:
        for path in source_files:
            archive.write(root / path, path.as_posix())
