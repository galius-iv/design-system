#!/usr/bin/env python3
"""extract.py COPY: plays OpenDeadlock's UI scripts in COPY, a throwaway copy with the recorder
in it (patch.py) and its game files in build/link/run, and keeps each screen of
list.json as it was drawn: records/SCRIPT/SHOT.SIZE.rec and .png, art/HASH.bmp.
Then convert.py makes the design system's pages of them."""
import argparse, glob, json, os, re, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def symbols(exe, records, out):
    """the names, files and lines of the functions the records count from rec_begin"""
    rows = [l.split() for l in subprocess.run(['nm', exe], capture_output=True, text=True, check=True).stdout.splitlines()]
    at = [(int(r[0], 16), re.sub(r'\..*', '', r[2])) for r in rows if len(r) == 3 and r[1] in 'tT']
    base, name = next(a for a, n in at if n == 'rec_begin'), dict(at)
    used = set()
    for f in glob.glob(os.path.join(records, '*', '*.rec')):
        for l in open(f):
            if l.startswith('["('):
                used.add(int(l[5:-2]))
            elif l.startswith(('["hit', '["now')):
                used |= {fn for fn, _ in json.loads(l)[-1]}
    used = sorted(used)
    lines = subprocess.run(['addr2line', '-e', exe], input='\n'.join(hex(base + u) for u in used),
                           capture_output=True, text=True, check=True).stdout.splitlines()
    out_ = {str(u): [name[base + u], *re.search(r'([^/]*):(\d+)', l).groups()] for u, l in zip(used, lines)}
    h = open(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(exe))), 'platform', 'modern.h'), encoding='latin-1').read()
    out_['kinds'] = re.findall(r'\bH_[A-Z_]+\b', re.sub(r'/\*.*?\*/', '', re.search(r'enum \{\s*(H_ITEM.*?)\};', h, re.S)[1], flags=re.S))
    json.dump(out_, open(out, 'w'), indent=0)


def play(a, script, out):
    """the script's shots, as the game's tools/ui_shots.py takes them, off the screen"""
    env = dict(os.environ, SDL_VIDEO_DRIVER='offscreen', DISPLAY=os.environ.get('DISPLAY') or ':none')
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
    if subprocess.run([sys.executable, '-u', '-c', code, script, '--sizes', a.sizes, '--out', os.path.join(out, 'shots')],
                      cwd=os.path.join(a.game, 'tools'), env=env).returncode:
        print(f'extract: {script} stopped early: look at its screens')


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('game')
    ap.add_argument('--out', required=True, help='a folder for the records, outside the repository')
    ap.add_argument('--sizes', default='wide,compact,portrait')
    ap.add_argument('--only', help='these scripts alone')
    a = ap.parse_args()
    a.game, out = os.path.abspath(a.game), os.path.abspath(a.out)
    os.makedirs(os.path.join(out, 'art'), exist_ok=True)
    want = json.load(open(os.path.join(HERE, 'list.json')))
    scripts = sorted({s['id'].split('/')[0] for s in want} & (set(a.only.split(',')) if a.only else {s['id'].split('/')[0] for s in want}))
    os.environ['REC_ART'] = os.path.join(out, 'art')
    exe = os.path.join(a.game, 'build', 'port-linux-' + os.uname().machine, 'DEADLOCK')
    run, missing = os.path.join(a.game, 'build', 'link', 'run'), []
    for script in scripts:           # one at a time: scripts name their shots alike
        for f in glob.glob(os.path.join(run, '*.rec')):
            os.remove(f)
        play(a, script, out)
        keep = os.path.join(out, 'records', script)
        os.makedirs(keep, exist_ok=True)
        for shot in [s['id'].split('/')[1] for s in want if s['id'].split('/')[0] == script]:
            for size in a.sizes.split(','):
                rec = os.path.join(run, f'{shot}.{size}.modern.bmp.rec')
                if os.path.exists(rec):
                    shutil.copy(rec, os.path.join(keep, f'{shot}.{size}.rec'))
                    for f in glob.glob(os.path.join(run, f'{shot}.{size}.modern.bmp.*.*.rec')):     # its controls' states
                        n, state = f.split('.')[-3:-1]
                        shutil.copy(f, os.path.join(keep, f'{shot}.{size}.{n}.{state}.rec'))
                else:
                    missing.append(f'{script}/{shot}.{size}')
    symbols(exe, os.path.join(out, 'records'), os.path.join(out, 'symbols.json'))
    if missing:
        sys.exit('extract: not drawn: ' + ', '.join(missing))


if __name__ == '__main__':
    main()
