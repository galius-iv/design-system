#!/usr/bin/env python3
"""run.py [GAME] [--keep DIR]: the screens, components and pictures anew from OpenDeadlock.

GAME is a checkout of galius-iv/opendeadlock (default $OPENDEADLOCK, else ../opendeadlock) with its
d2-decomp submodule; $DEADLOCK2 is the folder of your own copy of Deadlock 2, and $DEADLOCK2_EXE its
unpacked program, DEADLOCK.orig.exe (the game's docs/arch/testing.md), when it is not in there.
Neither is changed: the game is copied, the copy gets the recorder and links to your files. Linux,
with GCC, SDL3's development files, Pillow, Node 22 and a Chrome ($CHROME) for the last check.

  patch.py    the recorder (rec.c) into the copy
  extract.py  plays the game's own UI scripts, off the screen, and keeps what was drawn
  convert.py  writes screens/, components/ and art/ui/
  compare.py  every page in a browser against the game's own screenshot"""
import argparse, glob, os, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WRITES = ('.log', '.ini', '.sav', '.hdd', '.hdx', '.txt', '.prf')     # what the game writes: copied, never linked


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('game', nargs='?', default=os.environ.get('OPENDEADLOCK') or os.path.join(ROOT, '..', 'opendeadlock'))
    ap.add_argument('--keep', help='work here and leave it: a second run is then quick')
    a = ap.parse_args()
    files = os.environ.get('DEADLOCK2') or sys.exit('run: $DEADLOCK2: the folder of your copy of the game')
    orig = os.environ.get('DEADLOCK2_EXE') or os.path.join(files, 'DEADLOCK.orig.exe')
    if not os.path.exists(orig):
        sys.exit(f'run: no {orig}')
    work = os.path.abspath(a.keep or tempfile.mkdtemp(prefix='extract-'))
    copy, rec, pages = (os.path.join(work, d) for d in ('game', 'records', 'pages'))
    py = lambda f, *args, **k: subprocess.run([sys.executable, os.path.join(HERE, f), *args], **k).returncode
    try:
        for f in ('rec.h', 'rec.c'):         # an earlier run's: the game is copied anew over it, and patched
            if os.path.exists(os.path.join(copy, 'platform', f)):
                os.remove(os.path.join(copy, 'platform', f))
        game = os.path.realpath(a.game)
        shutil.copytree(game, copy, symlinks=True, dirs_exist_ok=True, ignore=lambda d, names: [
            n for n in names if n == '.git' or n == 'build' and d in (game, os.path.join(game, 'd2-decomp', 'analysis'))])
        subprocess.run([sys.executable, 'tools/builddir.py'], cwd=copy, check=True)
        run = os.path.join(copy, 'build', 'link', 'run')
        os.makedirs(run, exist_ok=True)
        for f in glob.glob(os.path.join(os.path.abspath(files), '*')):
            to = os.path.join(run, os.path.basename(f))
            if os.path.lexists(to) or f.lower().endswith(('.log', 'opendeadlock.ini')) or not os.path.isfile(f):
                continue
            shutil.copy(f, to) if f.lower().endswith(WRITES) else os.symlink(f, to)
        shutil.copy(orig, os.path.join(run, 'DEADLOCK.orig.exe'))
        subprocess.run([sys.executable, 'd2-decomp/analysis/trace/make_trace_exe.py', 'build/link/run/DEADLOCK.orig.exe', 'build/trace/exe-rebuilt'], cwd=copy, check=True)
        if py('patch.py', copy):
            return 1
        subprocess.run([sys.executable, 'tools/build.py', '--platform', 'sdl', '--arch', 'linux'], cwd=copy, check=True)
        shutil.rmtree(rec, ignore_errors=True)
        shutil.rmtree(pages, ignore_errors=True)
        rev = subprocess.run(['git', '-C', a.game, 'log', '-1', '--format=%h (%cs)'], capture_output=True, text=True).stdout.strip()
        if py('extract.py', copy, '--out', rec) or py('convert.py', rec, '--game', rev):
            return 1
        subprocess.run(['node', os.path.join(ROOT, 'tools', 'build-docs.mjs')], check=True)
        if subprocess.run(['node', os.path.join(HERE, 'shoot.mjs'), pages]).returncode:
            return 1
        return py('compare.py', rec, pages)
    finally:
        if not a.keep:
            shutil.rmtree(work, ignore_errors=True)


if __name__ == '__main__':
    sys.exit(main())
