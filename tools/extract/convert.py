#!/usr/bin/env python3
"""convert.py RECORDS: the design system's pages from the game's drawing (extract.py's --out).

  screens/SCRIPT/SHOT.html   each screen as the game drew it, at its three window sizes, its
                             controls links to the screens they open (routes.json) or marked
                             with what they do on the page (controls.json, js/controls.js)
  screens/SCRIPT/SHOT.webp   its picture for the docs: the game's own screenshot, small;
                             SHOT.compact.webp, SHOT.portrait.webp the other two sizes'
  samples/ID.html            samples of each component of components.json, cut from the screens,
                             and its states: the pointer on it, held down, working, off
  js/menus.js                what the lists of controls.json offer
  art/ui/                    the pictures those pages show, no others

Nothing in them is written by hand: change the game, or tools/extract, and run it again."""
import argparse, html, json, os, re, shutil, sys
import concurrent.futures as cf

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import draw
from draw import num

SIZES = ['wide', 'compact', 'portrait']


def tokens():
    """the game's colours by value: only tokens tied to its code"""
    out = {}

    def walk(t, path):
        if '$value' in t:
            n = t.get('$extensions', {}).get('native')
            if n and str(t['$value']).startswith('#'):
                out.setdefault(t['$value'].lower(), '--' + '-'.join(p for p in path[1:] if p != 'default'))
            return
        for k, v in t.items():
            if not k.startswith('$'):
                walk(v, path + [k])
    walk(json.load(open(os.path.join(ROOT, 'tokens', 'tokens.json'))), [])
    return out


def routes():
    return json.load(open(os.path.join(HERE, 'routes.json')))


def target(R, sid, label):
    """the screen a control of `sid` opens: the screen's own row, its group's, the common ones"""
    own = R['screens'].get(sid, {})
    for t in [own] + [R['sets'][n] for n in own.get('use', [])]:
        if label in t:
            return t[label]
    if label in ('Close', 'Cancel', 'Back', 'OK', 'Done', 'Accept'):
        return own.get('back')
    return None


HELPERS = {'m_hit', 'm_hit_off', 'mh_target', 'info_link'}


class Controls:
    """what each control does on a page, controls.json"""

    def __init__(s, kinds):
        s.C, s.kinds = json.load(open(os.path.join(HERE, 'controls.json'))), kinds
        s.used = set()

    def does(s, h):
        """(what it does, what it belongs together with)"""
        by = [b for b in h['by'] if b[0] not in HELPERS]
        if not by:
            return None, None
        fn, kind = by[0][0], s.kinds[h['kind']]
        if kind in s.C['typed'] or fn in s.C['typed too']:
            return 'text', None
        d = s.C['does'].get(fn)
        if not d or h['label'] in d.get('not', ()) or 'only' in d and h['label'] not in d['only']:
            return None, None
        s.used.add(fn)
        what = d['kinds'].get(kind) if 'kinds' in d else d['kind']
        if what == 'menu':
            return (what, None) if re.sub(r' \d+$', '', h['label']) in s.C['menus'] else (None, None)
        call = by[min(d.get('of', 0), len(by) - 1)][1]
        return what, (fn, call, h['kind'], h['tag'], round(h['box'][3]) if 'split' in d else 0) if what == 'one' else None


def leaves(n):
    for k in n.kids:
        if isinstance(k, draw.Node):
            yield from leaves(k)
        else:
            yield k


def inside(b, a, by=3):
    return b[0] >= a[0] - by and b[1] >= a[1] - by and b[0] + b[2] <= a[0] + a[2] + by and b[1] + b[3] <= a[1] + a[3] + by


def is_radio(root, box):
    """a round ring where a check box has a square one"""
    return any(k.kind == 'ring' and k.r > k.box[2] / 2 - 1 and 12 < k.box[2] < 26 and inside(k.box, box) for k in leaves(root))


def faint(n):
    """drawn off: its texts at four tenths"""
    c = [k.c[0][3] for k in leaves(n) if k.kind == 'text']
    return bool(c) and all(.3 < a < .45 for a in c)


def states(a, sym, drawn, fns, nodes, many):
    """a component's states: [(screen, [(state, node, the overlay drawn on it)])]"""
    out, seen = [], set()
    for z, sid, n in nodes:
        if z != 'wide' or len(out) >= many:
            continue
        hits = drawn[sid, z][1]
        for i, h in enumerate(hits):
            f = lambda st: os.path.join(a.records, 'records', *sid.split('/')) + f'.wide.{i}.{st}.rec'
            if h['now'] or n.fn not in [b[0] for b in h['by']] or not (inside(h['box'], n.box, 12) or inside(n.box, h['box'], 3)) or not os.path.exists(f(1)):
                continue
            own = [k for k in leaves(n)]
            look = (n.fn, tuple(tuple(round(v, 1) for v in k.c[0]) for k in own if k.kind == 'quad')[:3])
            if look in seen:
                break
            seen.add(look)
            row, was = [('rest', n, None)], None
            for st, name in enumerate(('hover', 'press', 'busy'), 1):
                root = draw.read(f(st), sym)[0]
                same, over, walk = None, None, [root]
                while walk:
                    k = walk.pop()
                    if k.fn == n.fn and k.box and (abs(k.box[0] - n.box[0]) + abs(k.box[1] - n.box[1]) < 16 or inside(k.box, h['box'])) and (
                            not same or abs(k.box[2] - n.box[2]) < abs(same.box[2] - n.box[2])):
                        same = k
                    if k.fn == 'mo_overlay':
                        over = k
                    walk += [q for q in k.kids if isinstance(q, draw.Node)]
                if not same:
                    row = []
                    break
                html_ = draw.Writer({}, str).node(same)
                if name == 'busy' and html_ == was:       # it has none: drawn as under the pointer
                    continue
                was = html_
                row.append((name, same, over))
            if row:
                out.append((sid, row))
            break
    off = next(((z, sid, n) for z, sid, n in nodes if z == 'wide' and out and faint(n)), None)
    if off:
        out[0][1].append(('off', off[2], None))
    return out


def page(sid, title, stages, up):
    return f'''<!doctype html>
<html lang="en" data-theme="tactical">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)} - OpenDeadlock</title>
<link rel="stylesheet" href="{up}css/tokens.css">
<link rel="stylesheet" href="{up}css/fonts.css">
<link rel="stylesheet" href="{up}css/components.css">
<link rel="stylesheet" href="{up}css/screen.css">
<link rel="stylesheet" href="{up}css/play.css">
</head>
<body data-screen="{sid}">
{stages}
<script src="{up}js/menus.js"></script>
<script src="{up}js/controls.js"></script>
<script src="{up}js/screen.js"></script>
</body>
</html>
'''


def without(n, drop):
    """the node's box without the functions it is shown without"""
    b = None
    for k in n.kids:
        if not (isinstance(k, draw.Node) and k.fn in drop):
            b = draw.union(b, k.box)
    return b


def name_art(root, hits, names, sid):
    """a picture is called after the control it is drawn on, else after what drew it"""
    todo = [(root, root.fn)]
    slug = lambda t: '-'.join(re.findall(r'[a-z0-9]+', re.sub(r'\(.*?\)', '', t.lower())))[:40]
    while todo:
        n, fn = todo.pop()
        for k in n.kids:
            if isinstance(k, draw.Node):
                todo.append((k, k.fn))
            elif k.kind == 'back':
                names.setdefault(k.art, (0, 'behind-' + slug(sid.split('/')[1])))
            elif k.kind == 'tex':
                x, y, w, h = k.box
                on = [t for t in hits if t['label'] and t['box'][0] <= x + w / 2 <= t['box'][0] + t['box'][2]
                      and t['box'][1] <= y + h / 2 <= t['box'][1] + t['box'][3] and t['box'][2] * t['box'][3] < 90000]
                new = (2, slug(min(on, key=lambda t: t['box'][2] * t['box'][3])['label'])) if on and w * h < 40000 else (1, slug(fn))
                if new[1] and new[0] > names.get(k.art, (-1, ''))[0]:
                    names[k.art] = new


def pick(nodes, n):
    """up to n samples that look different: the leaves' kinds and colours tell them apart"""
    seen, out = set(), []

    def look(k):
        if isinstance(k, draw.Node):
            return (k.fn, tuple(look(x) for x in k.kids))
        c = tuple(tuple(round(v, 1) for v in x) for x in getattr(k, 'c', []))
        return (k.kind, c)
    for size, sid, node in nodes:
        key = look(node)
        if key not in seen:
            seen.add(key)
            out.append((size, sid, node))
    return out[:n]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('records')
    ap.add_argument('--game', required=True, help='the version of the game recorded')
    a = ap.parse_args()
    from PIL import Image
    sym = json.load(open(os.path.join(a.records, 'symbols.json')))
    want = json.load(open(os.path.join(HERE, 'list.json')))
    comps = json.load(open(os.path.join(HERE, 'components.json')))
    kinds = json.load(open(os.path.join(a.records, 'symbols.json')))['kinds']
    ids, R, T, does = {s['id'] for s in want}, routes(), tokens(), Controls(kinds)
    by, got, used, bad, unrouted = {}, [], set(), [], {}
    for sid, own in R['screens'].items():
        for t in [own['back']] if own.get('back') else []:
            if t not in ids:
                bad.append(f'{sid}: {t}')
    names, drawn = {}, {}
    for s in want:
        script, shot = s['id'].split('/')
        for z in SIZES:
            d = drawn[s['id'], z] = draw.read(os.path.join(a.records, 'records', script, f'{shot}.{z}.rec'), sym)
            name_art(d[0], d[1], names, s['id'])
    file = lambda n: f'{names[n][1]}-{n[:6]}.webp'
    if len({file(n) for n in names}) != len(names):
        sys.exit('convert: two pictures of one name')
    shutil.rmtree(os.path.join(ROOT, 'screens'), ignore_errors=True)
    os.makedirs(os.path.join(ROOT, 'screens'))
    for s in want:
        sid = s['id']
        script, shot = sid.split('/')
        os.makedirs(os.path.join(ROOT, 'screens', script), exist_ok=True)
        w, stages = draw.Writer(T, lambda n: '../../art/ui/' + file(n)), []
        for z in SIZES:
            root, hits, size, u = drawn[sid, z]
            walk = [root]
            while walk:
                n = walk.pop()
                by.setdefault(n.fn, []).append((z, sid, n))
                walk += [k for k in reversed(n.kids) if isinstance(k, draw.Node)]
            links = []
            if 'map' in R['screens'].get(sid, {}):      # a click on the map itself, which the game takes
                links.append(f'<a class="hit map" href="../{R["screens"][sid]["map"]}.html" title="The map" style="inset:0;width:100%;height:100%"></a>')
            groups = {}
            for h in hits:
                x, y, ww, hh = h['box']
                what, g = does.does(h)
                if what == 'box' and is_radio(root, h['box']):
                    chain = [b for b in h['by'] if b[0] not in HELPERS]
                    what, g = 'one', (chain[1][1], h['kind'], h['tag'])
                to = target(R, sid, h['label'])
                if to and to not in ids:
                    bad.append(f'{sid}: {h["label"]} -> {to}')
                if h['now'] and what != 'one':
                    continue
                if not to and not what and not h['now']:
                    unrouted.setdefault(sid, {})[h['label']] = 1
                href = f' href="../{to}.html"' if to else f' data-do="{what}"' if what else ''
                if not to and g:
                    href += f' data-g="{groups.setdefault(g, len(groups))}"' + (' data-now' if h['now'] else '')
                links.append(f'<a class="hit"{href} title="{html.escape(h["label"])}" style="left:{num(x)}px;top:{num(y)}px;'
                             f'width:{num(ww)}px;height:{num(hh)}px"></a>')
            body = w.node(root).split('\n')[1:-1]
            stages.append(f'<section class="stage" data-size="{z}" style="width:{size[0]}px;height:{size[1]}px;--u:{num(u)}px">\n'
                          + '\n'.join(body + links) + '\n</section>')
        used |= w.used
        with open(os.path.join(ROOT, 'screens', script, shot + '.html'), 'w') as f:
            f.write(page(sid, s['title'], '\n'.join(stages), '../../'))
        for z, size, ext in (('wide', (640, 360), ''), ('compact', (480, 360), '.compact'), ('portrait', (324, 432), '.portrait')):
            im = Image.open(os.path.join(a.records, 'shots', script, f'{shot}.{z}.png')).convert('RGB')
            im.resize(size, Image.LANCZOS).save(os.path.join(ROOT, 'screens', script, shot + ext + '.webp'), quality=80 if not ext else 74, method=6)
        got.append(dict(s, sizes=SIZES))
    if bad:
        sys.exit('convert: routes.json names no such screen:\n  ' + '\n  '.join(bad))
    json.dump({'game': a.game, 'screens': got}, open(os.path.join(ROOT, 'screens', 'screens.json'), 'w'), indent=1, ensure_ascii=False)

    left = set(does.C['does']) - does.used
    if left:
        sys.exit(f'convert: controls.json: nothing made by {", ".join(sorted(left))}')
    with open(os.path.join(ROOT, 'js', 'menus.js'), 'w') as f:
        f.write('// GENERATED by tools/extract/convert.py from controls.json: what the game\'s lists offer.\n'
                f'window.DS_MENUS = {json.dumps(does.C["menus"], ensure_ascii=False)};\n')

    shutil.rmtree(os.path.join(ROOT, 'samples'), ignore_errors=True)
    os.makedirs(os.path.join(ROOT, 'samples'))
    for c in comps:
        w = draw.Writer(T, lambda n: '../art/ui/' + file(n))
        nodes = [n for fn in c['draws'] for z in SIZES for n in by.get(fn, []) if n[0] == z and n[2].box]
        if 'from' in c:
            nodes = [n for n in nodes if n[1] in c['from']]
        if not nodes:
            sys.exit(f'convert: components.json: {c["id"]}: nothing drew {c["draws"]}')
        rows, src = [], {n.fn: n.src for _, _, n in nodes}
        for z, sid, n in pick(nodes, c.get('samples', 4)):
            x, y, ww, hh = without(n, c.get('drop', ()))
            rows.append(f'<figure data-screen="{sid}" data-size="{z}"><div class="sample" style="width:{num(ww)}px;height:{num(hh)}px;--u:1px">\n'
                        + w.node(n, x, y, drop=c.get('drop', ())) + '\n</div></figure>')
        for sid, row in states(a, sym, drawn, c['draws'], nodes, c.get('states', 0)):
            rows.append(f'<section class="states" data-screen="{sid}">')
            for name, n, over in row:
                x, y, ww, hh = without(n, c.get('drop', ()))
                body = w.node(n, x, y, drop=c.get('drop', ()))
                if over:
                    near = draw.Node('mo_overlay')
                    near.kids = [k for k in over.kids if inside(k.box, (x, y, ww, hh), 12)]
                    if near.kids:
                        near.box = near.kids[0].box
                        body += '\n' + w.node(near, x, y)
                rows.append(f'<figure data-state="{name}"><div class="sample" style="width:{num(ww)}px;height:{num(hh)}px;--u:1px">\n{body}\n</div></figure>')
            rows.append('</section>')
        used |= w.used
        head = {k: c[k] for k in ('title', 'group', 'about')}
        head['native'] = [f'platform/{src[fn].split(":")[0]}:{fn}' for fn in c['draws'] if fn in src]
        head['screens'] = sorted({n[1] for n in nodes})
        with open(os.path.join(ROOT, 'samples', c['id'] + '.html'), 'w') as f:
            f.write('<script type="application/json">\n' + json.dumps(head, ensure_ascii=False) + '\n</script>\n' + '\n'.join(rows) + '\n')

    out = os.path.join(ROOT, 'art', 'ui')
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)

    def picture(n):
        im = Image.open(os.path.join(a.records, 'art', n + '.bmp'))
        im = im.convert('RGBA')
        if im.getextrema()[3][0] == 255:
            im = im.convert('RGB')
        big = im.width * im.height > 250000 and im.mode == 'RGB'
        im.save(os.path.join(out, file(n)), **({'quality': 82, 'method': 6} if big else {'lossless': True, 'method': 6, 'exact': False}))
    with cf.ThreadPoolExecutor(os.cpu_count()) as ex:
        list(ex.map(picture, sorted(used)))
    icons = sorted({file(n): names[n][1] for n in used if names[n][0] == 2 and Image.open(os.path.join(out, file(n))).width <= 140}.items())
    json.dump(dict(icons), open(os.path.join(ROOT, 'art', 'icons.json'), 'w'), indent=1)
    print(f'convert: {len(got)} screens, {len(comps)} components, {len(used)} pictures')
    for sid, l in unrouted.items():
        if os.environ.get('V'):
            print(' ', sid, '|', '; '.join(l))


if __name__ == '__main__':
    main()
