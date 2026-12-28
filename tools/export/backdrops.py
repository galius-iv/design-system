#!/usr/bin/env python3
"""backdrops.py [GAME]: the in-game screenshots behind the playable screens, into art/backdrops/:
the world map and a settlement as the game draws them, without the panels over them
(mapshot.c), and the satellite map. mapshot.txt is the UI script that goes there, from the game's
own demo save. Needs what export.py needs (its first comment)."""
import os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'art', 'backdrops')
MINI = (1625, 672, 1900, 947)       # the satellite map in world.modern.bmp, 1920 x 1080


def main():
    from PIL import Image
    game = os.path.abspath(sys.argv[1] if sys.argv[1:] else os.environ.get('OPENDEADLOCK') or os.path.join(ROOT, '..', 'opendeadlock'))
    with tempfile.TemporaryDirectory() as tmp:
        so, shots = os.path.join(tmp, 'mapshot.so'), os.path.join(tmp, 'shots')
        flags = subprocess.run(['pkg-config', '--cflags', 'sdl3'], capture_output=True, text=True, check=True).stdout.split()
        subprocess.run([os.environ.get('CC', 'cc'), '-shared', '-fPIC', '-O2', '-o', so, os.path.join(HERE, 'mapshot.c'), *flags, '-ldl'], check=True)
        env = dict(os.environ, LD_PRELOAD=so, SDL_VIDEO_DRIVER='offscreen', DISPLAY=os.environ.get('DISPLAY') or ':none')
        env.pop('WAYLAND_DISPLAY', None)
        code = ('import sys, ui_check\n'
                'ui_check.PLATFORM = "linux"; ui_check.EXE = ui_check.default_exe("linux")\n'
                'if ui_check.games_running(): sys.exit("a game is running")\n'
                'ui_check.TESTS = sys.argv[1]\n'
                'sys.exit(ui_check.play("mapshot", 240, out=sys.argv[2]))')
        subprocess.run([sys.executable, '-c', code, HERE, shots], cwd=os.path.join(game, 'tools'), env=env, check=True)
        os.makedirs(OUT, exist_ok=True)
        open_ = lambda n: Image.open(os.path.join(shots, n + '.bmp')).convert('RGB')
        for name, im in (('world', open_('world.map')), ('settlement', open_('settlement.map')),
                         ('minimap', open_('world.modern').crop(MINI))):
            file = os.path.join(OUT, name + '.webp')
            im.save(file, quality=92, method=6)
            print(name, im.size, os.path.getsize(file) // 1024, 'KB')


if __name__ == '__main__':
    main()
