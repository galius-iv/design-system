#!/usr/bin/env python3
"""export.py [GAME] [--sizes wide,compact,portrait] [--only SCRIPT,...]: the game's screens as
OpenDeadlock draws them, into screens/, with none of the game's pictures in them.

GAME is a checkout of galius-iv/opendeadlock (default $OPENDEADLOCK, else ../opendeadlock) set up
for its UI scripts: its Linux build (`python3 tools/build.py --platform sdl --arch linux`), the
d2-decomp submodule and your own copy of the game in build/link/run (its docs/arch/testing.md).
Linux, with SDL3's development files, a C compiler and Pillow. Nothing there is changed.

It plays the UI scripts (tests/ui/) that reach the screens listed in list.json, through the
game's own tools/ui_shots.py, off the screen (SDL's offscreen driver), with noart.so (noart.c)
loaded in front of SDL: every picture is drawn as a hatched box, so what is exported is the
interface alone. Writes screens/SCRIPT/SHOT.SIZE.png and screens/screens.json, then docs/."""
import argparse, json, os, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SCREENS = os.path.join(ROOT, 'screens')


def play(a, scripts, out):
    """the scripts' shots, as ui_shots.py exports them, in OUT"""
    so = os.path.join(out, 'noart.so')
    flags = subprocess.run(['pkg-config', '--cflags', 'sdl3'], capture_output=True, text=True, check=True).stdout.split()
    subprocess.run([os.environ.get('CC', 'cc'), '-shared', '-fPIC', '-O2', '-o', so, os.path.join(HERE, 'noart.c'), *flags, '-ldl'], check=True)
    exe = subprocess.run([sys.executable, '-c', 'import ui_check; print(ui_check.default_exe("linux"))'],
                         cwd=os.path.join(a.game, 'tools'), capture_output=True, text=True, check=True).stdout.strip()
    if 'libSDL3' not in subprocess.run(['ldd', exe], capture_output=True, text=True).stdout:
        sys.exit(f'export: {exe} is missing or has SDL linked into it: the pictures could not be kept out')
    env = dict(os.environ, LD_PRELOAD=so, SDL_VIDEO_DRIVER='offscreen', DISPLAY=os.environ.get('DISPLAY') or ':none')
    env.pop('WAYLAND_DISPLAY', None)
    code = ('import sys, ui_check, ui_shots\n'
            'ui_check.PLATFORM = "linux"; ui_check.EXE = ui_check.default_exe("linux")\n'
            # ui_shots waits between a shot's sizes but not after the last: a dump on the next line
            # would take its place before it is saved
            'expand, last = ui_shots.expand, "." + sys.argv[sys.argv.index("--sizes") + 1].split(",")[-1] + ".modern.bmp"\n'
            'def waiting(text, sizes):\n'
            '    text, shots = expand(text, sizes)\n'
            '    return "".join(l + "\\n" + ("wait 300\\n" if last in l else "") for l in text.splitlines()), shots\n'
            'ui_shots.expand = waiting\n'
            'sys.exit(ui_shots.main())')
    r = subprocess.run([sys.executable, '-u', '-c', code, *scripts, '--sizes', a.sizes, '--out', os.path.join(out, 'shots')],
                       cwd=os.path.join(a.game, 'tools'), env=env)
    return r.returncode


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('game', nargs='?', default=os.environ.get('OPENDEADLOCK') or os.path.join(ROOT, '..', 'opendeadlock'))
    ap.add_argument('--sizes', default='wide,compact,portrait')
    ap.add_argument('--only', help='these scripts alone; the other screens stay as they are')
    ap.add_argument('--shots', help='take the pictures from this folder, an earlier run\'s, and play nothing')
    a = ap.parse_args()
    a.game = os.path.abspath(a.game)
    from PIL import Image
    want = json.load(open(os.path.join(HERE, 'list.json')))
    only = set(a.only.split(',')) if a.only else None
    scripts = sorted({s['id'].split('/')[0] for s in want} & (only or {s['id'].split('/')[0] for s in want}))
    if not scripts:
        sys.exit('export: no such script in list.json')
    old = os.path.join(SCREENS, 'screens.json')
    before = {s['id']: s for s in json.load(open(old))['screens']} if os.path.exists(old) else {}
    with tempfile.TemporaryDirectory() as tmp:
        if not a.shots:
            if play(a, scripts, tmp):
                print('export: a script stopped early: look at its screens before committing them')
        shots, got, missing = a.shots or os.path.join(tmp, 'shots'), [], []
        for s in want:
            script, name = s['id'].split('/')
            if script not in scripts:
                if s['id'] in before:
                    got.append(dict(before[s['id']], **s))
                continue
            sizes = [z for z in a.sizes.split(',') if os.path.exists(os.path.join(shots, script, f'{name}.{z}.png'))]
            if not sizes:
                missing.append(s['id'])
                continue
            os.makedirs(os.path.join(SCREENS, script), exist_ok=True)
            for z in sizes:         # 128 colours: flat panels and type lose nothing seen, a third of the size
                im = Image.open(os.path.join(shots, script, f'{name}.{z}.png')).convert('RGB')
                im.quantize(128, dither=Image.Dither.NONE).save(os.path.join(SCREENS, script, f'{name}.{z}.png'), optimize=True)
            got.append(dict(s, sizes=sizes))
    if missing:
        sys.exit('export: not drawn, screens.json left as it was: ' + ', '.join(missing))
    keep = {f'{s["id"]}.{z}.png' for s in got for z in s['sizes']}
    for d, _, files in os.walk(SCREENS):
        for f in files:
            if f.endswith('.png') and os.path.relpath(os.path.join(d, f), SCREENS) not in keep:
                os.remove(os.path.join(d, f))
    rev = subprocess.run(['git', '-C', a.game, 'log', '-1', '--format=%h (%cs)'], capture_output=True, text=True).stdout.strip()
    with open(old, 'w') as f:
        json.dump({'game': rev, 'screens': got}, f, indent=1, ensure_ascii=False)
        f.write('\n')
    print(f'export: {len(got)} screens, {len(keep)} pictures')
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'build-docs.mjs')], check=True)


if __name__ == '__main__':
    main()
