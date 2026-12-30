"""draw.py: a record of the game's drawing (rec.c) read back as a tree, and written as HTML.

A node is one call of a C function that drew something: its name, its box, what it holds. A leaf
is one thing drawn: a filled rectangle, a border, a line, a text, a picture. HTML keeps both: a
function is a <div class="NAME">, placed in the one that called it, so a button in a page is the
element the game's m_button drew. css/screen.css has the leaves' few classes."""
import html, json, math

# drawing primitives and the helpers that only pass on to them: their leaves are their caller's
PASS = set('m_quad m_fill m_rrect m_rring m_line m_text_mid draw_at mf_draw mg_draw mi_draw mp_draw mb_draw '
           'ma_contain ma_figure ma_cover ma_cover_part ma_face m_panel rec_out'.split())
LAYOUT = ['wide', 'compact', 'portrait']


class Node:
    def __init__(s, fn, src=''):
        s.fn, s.src, s.kids, s.box = fn, src, [], None


class Leaf:
    def __init__(self, kind, box, **k):
        self.kind, self.box, self.clip = kind, box, None
        self.__dict__.update(k)


def union(a, b):
    if not a or not b:
        return a or b
    x, y = min(a[0], b[0]), min(a[1], b[1])
    return (x, y, max(a[0] + a[2], b[0] + b[2]) - x, max(a[1] + a[3], b[1] + b[3]) - y)


def read(path, symbols):
    """(the tree, the hits, the window's size, its unit)"""
    root = Node('screen')
    st, clip, scale, hits, unit = [root], None, 1, [], 1
    size = (0, 0)

    def add(kind, box, **k):
        lf = Leaf(kind, box, **k)
        if clip:
            x, y, w, h = clip
            bx, by, bw, bh = box
            if bx >= x + w or by >= y + h or bx + bw <= x or by + bh <= y:
                return
            if bx < x - .5 or by < y - .5 or bx + bw > x + w + .5 or by + bh > y + h + .5:
                lf.clip = clip
        st[-1].kids.append(lf)

    def c(v):
        return (v[0] * scale, v[1] * scale, v[2] * scale, v[3])

    for line in open(path):
        r = json.loads(line)
        k = r[0]
        if k == '(':
            name, src, ln = symbols[str(r[1])]
            if name in PASS:
                st.append(st[-1])
            else:
                n = Node(name, f'{src}:{ln}')
                st[-1].kids.append(n)
                st.append(n)
        elif k == ')':
            st.pop()
        elif k == 'shot':
            size = (r[2], r[3])
        elif k == 'unit':
            unit = r[1]
        elif k == 'clip':
            clip = tuple(r[1:]) if len(r) > 1 else None
        elif k == 'scale':
            scale = r[1]
        elif k == 'quad':
            add('quad', tuple(r[1:5]), c=[c(x) for x in r[5:9]])
        elif k == 'rect':
            add('quad', tuple(r[1:5]), r=r[5], c=[c(r[6]), c(r[6]), c(r[7]), c(r[7])])
        elif k == 'ring':
            add('ring', tuple(r[1:5]), r=r[5], w=r[6], c=[c(r[7]), c(r[8])])
        elif k == 'line':
            x0, y0, x1, y1, w = r[1:6]
            add('line', (min(x0, x1) - w / 2, min(y0, y1) - w / 2, abs(x1 - x0) + w, abs(y1 - y0) + w),
                at=[(x0, y0, x1, y1)], w=w, c=[c(r[6])])
        elif k == 'text':
            face, px, x, base, sp, w = r[1:7]
            # a browser rounds the face's ascent (.930): from the baseline, a whole number, up
            add('text', (x, base - int(.930 * px + .5), w, 1.276 * px), face=face, px=px, sp=sp, c=[c(r[7])], s=r[8], glow=[])
        elif k == 'tex':
            add('tex', tuple(r[6]), art=r[1], size=(r[2], r[3]), part=r[4], mod=(*(v * scale for v in r[5][:3]), r[5][3]),
                mode=r[7], plus=r[8], angle=r[9], flip=r[10])
        elif k == 'back':
            add('back', (0, 0, r[2], r[3]), art=r[1])
        elif k in ('hit', 'now'):
            hits.append({'kind': r[1], 'tag': r[2], 'id': r[3], 'box': tuple(r[4:8]), 'label': r[8], 'now': k == 'now',
                         'by': [(symbols[str(f)][0], call) for f, call in r[9]]})
        else:
            raise ValueError(f'{path}: {k}')
    tidy(root)
    root.box = (0, 0, *size)
    return root, hits, size, unit


def tidy(n):
    """what the game draws in many steps made one: scan lines, a glow's copies, a tick's strokes"""
    out = []
    for k in n.kids:
        if isinstance(k, Node):
            tidy(k)
            if k.kids:
                out.append(k)
            continue
        p = out[-1] if out and isinstance(out[-1], Leaf) else None
        if p and p.kind == k.kind and p.clip == k.clip:
            if k.kind == 'text' and p.s == k.s and p.px == k.px and p.face == k.face and abs(p.box[0] - k.box[0]) < 5 and abs(p.box[1] - k.box[1]) < 5:
                k.glow = [(x - k.box[0], y - k.box[1], c) for x, y, c in [(p.box[0] + gx, p.box[1] + gy, gc) for gx, gy, gc in p.glow] + [(p.box[0], p.box[1], p.c[0])]]
                out[-1] = k
                continue
            if k.kind == 'line' and p.w == k.w and p.c == k.c:
                p.at, p.box = p.at + k.at, union(p.box, k.box)
                continue
        out.append(k)
    n.kids = scan(out)
    if n.fn == 'm_glass':
        n.kids = [Leaf('glass', n.kids[0].box, a=n.kids[0].c[0][3] / .9)]
        n.kids[0].clip = None
    n.box = None
    for k in n.kids:
        n.box = union(n.box, k.box if not getattr(k, 'clip', None) else cut(k.box, k.clip))


def cut(b, c):
    x, y = max(b[0], c[0]), max(b[1], c[1])
    return (x, y, min(b[0] + b[2], c[0] + c[2]) - x, min(b[1] + b[3], c[1] + c[3]) - y)


def scan(kids):
    """a run of like thin rows, one under another at the same step: one leaf"""
    out, i = [], 0
    flat = lambda k: isinstance(k, Leaf) and k.kind == 'quad' and k.c[0] == k.c[1] == k.c[2] == k.c[3]
    while i < len(kids):
        j = i
        if flat(kids[i]) and i + 2 < len(kids) and flat(kids[i + 1]):
            a, step = kids[i], kids[i + 1].box[1] - kids[i].box[1]
            while (j + 1 < len(kids) and flat(kids[j + 1]) and kids[j + 1].c == a.c and step > 0
                   and kids[j + 1].box[0] == a.box[0] and kids[j + 1].box[2:] == a.box[2:] and kids[j + 1].clip == a.clip
                   and abs(kids[j + 1].box[1] - kids[j].box[1] - step) < .02):
                j += 1
            if j - i >= 3:
                x, y, w, h = a.box
                lf = Leaf('scan', (x, y, w, kids[j].box[1] + h - y), c=[a.c[0]], step=step, h=h)
                lf.clip = a.clip
                out.append(lf)
                i = j + 1
                continue
        out.append(kids[i])
        i += 1
    return out


class Writer:
    """HTML of nodes and leaves; `tokens` {hex: css name}, `art` NAME of a picture -> its address"""

    def __init__(s, tokens, art):
        s.tokens, s.art, s.used = tokens, art, set()

    def col(s, c):
        r, g, b = (max(0, min(255, round(v * 255))) for v in c[:3])
        h = f'#{r:02x}{g:02x}{b:02x}'
        t = s.tokens.get(h)
        a = max(0, min(1, c[3]))
        if a >= .998:
            return f'var({t})' if t else h
        if a <= .002:
            return '#0000'
        return f'color-mix(in srgb,var({t}) {num(a * 100)}%,#0000)' if t else f'{h}{round(a * 255):02x}'

    def fill(s, c):
        tl, tr, br, bl = c
        if tl == tr == br == bl:
            return s.col(tl)
        if tl == tr and bl == br:
            return f'linear-gradient({s.col(tl)},{s.col(bl)})'
        if tl == bl and tr == br:
            return f'linear-gradient(90deg,{s.col(tl)},{s.col(tr)})'
        mid = tuple((a + b) / 2 for a, b in zip(tr, bl))
        return f'linear-gradient(to bottom right,{s.col(tl)},{s.col(mid)},{s.col(br)})'

    def leaf(s, k, ox, oy):
        x, y, w, h = k.box
        if k.kind == 'quad' and (w < .1 or h < .1):
            return ''
        at = f'left:{num(x - ox)}px;top:{num(y - oy)}px;'
        wh = f'width:{num(w)}px;height:{num(h)}px;'
        extra = ''
        if k.clip:
            cx, cy, cw, ch = k.clip
            extra = 'clip-path:inset(' + ' '.join(num(max(0, v)) + 'px' for v in (cy - y, x + w - cx - cw, y + h - cy - ch, cx - x)) + ');'
        if k.kind == 'quad':
            r = getattr(k, 'r', 0)
            return f'<i style="{at}{wh}background:{s.fill(k.c)};{f"border-radius:{num(min(r, w / 2, h / 2))}px;" if r > .3 else ""}{extra}"></i>'
        if k.kind == 'glass':
            return f'<i class="glass" style="{at}{wh}{f"--a:{num(k.a)};" if abs(k.a - 1) > .01 else ""}{extra}"></i>'
        if k.kind == 'scan':
            c = s.col(k.c[0])
            return f'<i style="{at}{wh}background:repeating-linear-gradient({c} 0 {num(k.h)}px,#0000 {num(k.h)}px {num(k.step)}px);{extra}"></i>'
        if k.kind == 'ring':
            a, b = s.col(k.c[0]), s.col(k.c[1])
            r = f'border-radius:{num(min(k.r, w / 2, h / 2))}px;' if k.r > .3 else ''
            top = f'border-top-color:{a};' if a != b else ''
            return f'<i style="{at}{wh}border:{num(k.w)}px solid {b};{top}{r}{extra}"></i>'
        if k.kind == 'line':
            d = ''.join(f'M{num(a - x)} {num(b - y)}L{num(c - x)} {num(e - y)}' for a, b, c, e in k.at)
            return (f'<svg style="{at}{extra}" width="{num(w)}" height="{num(h)}">'
                    f'<path d="{d}" style="stroke:{s.col(k.c[0])};stroke-width:{num(k.w)}"/></svg>')
        if k.kind == 'text':
            sh = ''
            if k.glow:
                sh = 'text-shadow:' + ','.join(f'{num(gx)}px {num(gy)}px {s.col(c)}' for gx, gy, c in k.glow) + ';'
            sp = f'letter-spacing:{num(k.sp)}px;' if abs(k.sp) > .01 else ''
            f = ['', ' class="f1"', ' class="f2"'][k.face]
            return f'<b{f} style="{at}font-size:{num(k.px)}px;color:{s.col(k.c[0])};{sp}{sh}{extra}">{html.escape(k.s, quote=False)}</b>'
        if k.kind == 'back':
            s.used.add(k.art)
            return f'<img class="back" loading="lazy" alt="" src="{s.art(k.art)}" style="{at}{wh}">'
        # a picture: whole, or a part of it through a window
        s.used.add(k.art)
        r, g, b, a = k.mod
        if a < .998:
            extra += f'opacity:{num(a)};'
        if k.plus:
            extra += 'mix-blend-mode:plus-lighter;'
        t = []
        if k.angle:
            t.append(f'rotate({num(k.angle)}deg)')
        if k.flip & 1:
            t.append('scaleX(-1)')
        if k.flip & 2:
            t.append('scaleY(-1)')
        if t:
            extra += f'transform:{" ".join(t)};'
        src, cls = s.art(k.art), ' class="px"' if k.mode != 1 else ''
        if max(r, g, b) - min(r, g, b) > .02:       # a white shape in a colour
            return f'<i style="{at}{wh}background:{s.col((r, g, b, 1))};-webkit-mask:url({src}) 0 0/100% 100%;mask:url({src}) 0 0/100% 100%;{extra}"></i>'
        if r < .99:
            extra += f'filter:brightness({num(r)});'
        px, py, pw, ph = k.part
        if abs(px) < .05 and abs(py) < .05 and abs(pw - k.size[0]) < .05 and abs(ph - k.size[1]) < .05:
            return f'<img{cls} loading="lazy" alt="" src="{src}" style="{at}{wh}{extra}">'
        kx, ky = w / pw, h / ph
        return (f'<i style="{at}{wh}overflow:hidden;{extra}"><img{cls} loading="lazy" alt="" src="{src}" style="left:{num(-px * kx)}px;'
                f'top:{num(-py * ky)}px;width:{num(k.size[0] * kx)}px;height:{num(k.size[1] * ky)}px"></i>')

    def node(s, n, ox=0, oy=0, pad='', drop=()):
        x, y, w, h = n.box
        x, y = math.floor(x), math.floor(y)
        rows = [f'{pad}<div class="{n.fn}" style="left:{num(x - ox)}px;top:{num(y - oy)}px;width:{num(math.ceil(n.box[0] + w) - x)}px;height:{num(math.ceil(n.box[1] + h) - y)}px">']
        for k in n.kids:
            if isinstance(k, Node):
                if k.fn in drop:
                    continue
                rows.append(s.node(k, x, y, pad + ' '))
            else:
                t = s.leaf(k, x, y)
                if t:
                    rows.append(pad + ' ' + t)
        rows.append(pad + '</div>')
        return '\n'.join(rows)


def num(v):
    t = f'{v:.2f}'.rstrip('0').rstrip('.')
    return '0' if t in ('-0', '') else t
