"""Build and verify one local, offline snapshot from a Veyra worktree.

Run from the engine root. Only tracked files and named outputs are packaged.
Use git add -N on new source files that should be part of the patch.
The original checkout is read only when creating and checking the patch.
"""

import argparse
from datetime import datetime, timezone
from hashlib import sha256
import io
import json
from pathlib import Path, PurePosixPath
import stat
import subprocess
import tarfile
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
BASE = 'f068e70f545b33e67a5d64c3ee269010c63578bd'
REPO = 'engine-scale'
APP = 'Veyra-Engine'
ENTRY = [
    'engines.csv', 'sources.csv', 'Cala-Luma.html',
    *('Veyra-' + x + '.html' for x in (
        'Engine', 'Lab', 'Dispatch', 'Beacon', 'Maker', 'Menu',
        'Garden', 'Match', 'Pair', 'Mosaic', 'Studio', 'Flight'
    )),
    *('Veyra-Editors/' + x + '.html' for x in ('start', 'index', 'play', 'rollback')),
]
EXPORTS = ('Veyra-Native.zip', 'Veyra-Mobile.zip', 'Veyra-Vulkan.zip')


def require(value, message):
    if not value:
        raise ValueError(message)


def git(*args, root=ROOT, data=None):
    return subprocess.check_output(['git', *args], cwd=root, input=data)


def path_ok(name):
    path = PurePosixPath(name)
    require(not path.is_absolute() and path.as_posix() == name and name and
            '..' not in path.parts and not any(s in name for s in '\r\n\\:') and
            not set(path.parts).intersection(('.git', '.tmp', 'node_modules', '.env', '.npmrc')) and
            not any(p.startswith('.env.') or p.startswith('.DS_Store') for p in path.parts) and
            path.suffix not in {'.pem', '.key', '.p12', '.keystore', '.jks', '.mobileprovision'},
            'Unsupported path ' + name)


def get(folder, name):
    path_ok(name)
    file = folder / name
    require(file.is_file() and file.resolve() == file, 'Expected local file ' + name)
    return file.read_bytes()


def verify_payload(z):
    names = z.namelist()
    require(len(names) == len(set(names)), 'Repeated file')
    for name in names:
        path_ok(name)
    expected = set(names) - {'SHA256SUMS'}
    for line in z.read('SHA256SUMS').decode().splitlines():
        digest, file = line.split('  ', 1)
        require(file in expected, file)
        expected.remove(file)
        require(sha256(z.read(file)).hexdigest() == digest, 'Digest mismatch ' + file)
    require(not expected, 'Missing checksums for ' + repr(sorted(expected)[:4]))


def verify_patch(diff, files):
    # A new temporary repository isolates git apply from the user's worktree.
    with TemporaryDirectory(prefix='veyra-check-') as tmp:
        dst = Path(tmp).resolve()
        git('init', '--quiet', root=dst)
        archive = git('archive', '--format=tar', BASE)
        with tarfile.open(fileobj=io.BytesIO(archive), mode='r:') as tar:
            for entry in tar:
                if entry.isdir():
                    continue
                require(entry.isfile(), 'Expected a regular file ' + entry.name)
                path_ok(entry.name)
                target = dst / entry.name
                target.parent.mkdir(exist_ok=True, parents=True)
                target.write_bytes(tar.extractfile(entry).read())
                target.chmod(entry.mode & 0o755)
        args = ['apply', '--binary', '--whitespace=error']
        git(*args, '--check', '-', root=dst, data=diff)
        git(*args, '-', root=dst, data=diff)
        patched = {p.relative_to(dst).as_posix() for p in dst.rglob('*')
                   if p.is_file() and '.git' not in p.relative_to(dst).parts}
        require(patched == set(files), 'Unexpected patch output ' + repr(sorted(patched ^ set(files))[:6]))
        for name, (blob, mode) in files.items():
            require(get(dst, name) == blob, 'Patch differs ' + name)
            require(bool((dst / name).stat().st_mode & 0o100) == bool(mode & 0o100),
                    'Execution bit differs ' + name)
        print('Verified clean patch and byte equality for', len(files), 'source files')


def pack(folder, with_exports):
    require((ROOT.name == REPO and ROOT.parent == folder),
            'Keep the engine-scale/ directory beside the offline report to preserve relative links.')
    require(git('merge-base', BASE, 'HEAD').decode().strip() == BASE,
            'Use a checkout containing the pinned comparison revision.')
    git('diff', '--check', BASE)
    names = [s for s in git('ls-files', '-z').decode().split('\0') if s and (ROOT / s).exists()]
    files = {s: (get(ROOT, s), (ROOT / s).stat().st_mode & 0o755) for s in names}
    diff = git('diff', '--no-color', '--no-ext-diff', '--no-textconv', '--binary', '--full-index',
               '--src-prefix=a/', '--dst-prefix=b/', BASE, '--')
    require(diff.startswith(b'diff --git '), 'Empty patch')
    verify_patch(diff, files)
    blobs = {REPO + '/' + name: part for name, part in files.items()}
    for name in ENTRY:
        blob = get(folder, name)
        if name.endswith(('.html', '.csv')):
            text = blob.decode()
            require('/Users/' not in text and '/private/tmp/' not in text, 'Machine path in ' + name)
        blobs[name] = (blob, 0o644)
    for file in EXPORTS:
        if not with_exports:
            require(file.encode() not in blobs[APP+'.html'][0] or
                    not (folder / file).exists(), 'Request --ports when the report links to ' + file)
            continue
        payload = get(folder, file)
        with ZipFile(io.BytesIO(payload)) as z:
            verify_payload(z)
            key = file[6:-4].lower()
            require(z.read('vulkan.json' if key == 'vulkan' else 'results.json') == get(ROOT, 'research/scale/' + key + '.json'),
                    'Port results differ ' + key)
        blobs[file] = (payload, 0o644)
    blobs['START.md'] = files['research/scale/START.md']
    blobs[APP+'.patch'] = (diff, 0o644)
    blobs['baseline-' + BASE[:7] + '.tar.gz'] = (git(
        'archive', '--format=tar.gz', BASE, 'packages/engine', 'vendor/veyra', 'web/island',
        'LICENSE', 'THIRD_PARTY.md'), 0o644)
    manifest = ''.join(sha256(blob).hexdigest() + '  ' + name + '\n'
                       for name, (blob, _) in sorted(blobs.items()))
    blobs['SHA256SUMS'] = (manifest.encode(), 0o644)
    date = int(git('show', '-s', '--format=%ct', BASE))
    stamp = datetime.fromtimestamp(date, timezone.utc).timetuple()[:6]
    final = folder / (APP + '.zip')
    with TemporaryDirectory(dir=folder) as tmp:
        output = Path(tmp) / final.name
        with ZipFile(output, 'w') as z:
            for name, (blob, mode) in sorted(blobs.items()):
                info = ZipInfo(name, stamp)
                info.create_system = 3
                info.external_attr = (stat.S_IFREG | mode) << 16
                method = ZIP_STORED if name.endswith(('.zip','.gz')) else ZIP_DEFLATED
                z.writestr(info, blob, compress_type=method, compresslevel=7)
        with ZipFile(output) as z:
            verify_payload(z)
        patch = Path(tmp) / (APP + '.patch')
        patch.write_bytes(diff)
        patch.replace(folder / patch.name)
        output.replace(final)
    print('Verified', len(blobs), 'entries in', final, final.stat().st_size, 'bytes')
    print(sha256(final.read_bytes()).hexdigest(), final.name)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--ports', action='store_true', help='verify and include the local export archives')
    cli.add_argument('--use-showcase', action='store_true', help='reuse a freshly built local showcase')
    args = cli.parse_args()
    if not args.use_showcase:
        subprocess.run(['node', 'tools/showcase.mjs', '--out', '..'], check=True, cwd=ROOT)
    pack(ROOT.parent, args.ports)
