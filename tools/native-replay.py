"""Run in a clean export folder on Linux or Windows. No display required."""
import argparse
import hashlib
import json
import pathlib
import subprocess
import tempfile


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run():
    args = argparse.ArgumentParser()
    args.add_argument('target', choices=['linux-arm64', 'linux-x64', 'win32-x64', 'win32-arm64'])
    args.add_argument('--out', required=True)
    args.add_argument('--qemu', help='Optional path to qemu-x86_64 for Linux x64.')
    args.add_argument('--wine', help='Absolute path to an optional Wine runner for PE builds.')
    args.add_argument('--loader', help='Optional x64 dynamic loader for translated Linux.')
    args.add_argument('--lib', help='Directory of the matching Linux libraries.')
    options = args.parse_args()
    prefix = []
    if options.loader or options.lib:
        if not (options.loader and options.lib and options.target == 'linux-x64'):
            args.error('Supply --loader and --lib together for Linux x64.')
        prefix = [options.loader, '--library-path', options.lib]
    if options.qemu:
        if options.target != 'linux-x64' or prefix:
            args.error('Use QEMU only with an ordinary Linux x64 invocation.')
        prefix = [str(pathlib.Path(options.qemu).resolve(strict=True))]
    if options.wine:
        if not options.target.startswith('win32'):
            args.error('Wine is only for a Windows build.')
        prefix = [str(pathlib.Path(options.wine).resolve(strict=True))]
    binary = 'Game.exe' if options.target.startswith('win32') else 'Game'
    reference = json.loads(pathlib.Path('evidence.json').read_text(encoding='utf-8'))
    checks = []
    for test in reference:
        project = test['id']
        if not project.isalnum():
            raise ValueError('Invalid project name')
        path = pathlib.Path(project, options.target, binary).resolve(strict=True)
        digest = sha(path)
        if digest != test['binaries'][options.target]:
            raise ValueError('Wrong binary for ' + project)
        def play(*cmd, cwd=None):
            data = subprocess.check_output([*prefix, str(path), *cmd], timeout=90, cwd=cwd)
            return json.loads(data)
        final = play('--verify')
        if final['tick'] != test['ticks'] or final['result'] != 1:
            raise ValueError('Replay mismatch for ' + project)
        with tempfile.TemporaryDirectory() as scratch:
            snap = pathlib.Path(scratch, 'preview.png')
            frame = play('--frame', '30', snap.name, cwd=scratch)
            if frame['tick'] != 30:
                raise ValueError('Wrong preview tick')
            image = sha(snap)
        checks.append(dict(id=project, binary=digest, final=final, at30=frame, png=image))
    with open(options.out, 'x', encoding='utf-8') as output:
        json.dump(dict(target=options.target, loader=bool(options.loader), wine=bool(options.wine),
                       qemu=bool(options.qemu), runs=checks),
                  output, indent=2, allow_nan=False)
        output.write('\n')


if __name__ == '__main__':
    run()
