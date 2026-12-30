#!/usr/bin/env python3
"""patch.py COPY: puts the recorder (rec.c, rec.h) into a throwaway copy of OpenDeadlock.

Never the checkout you work in: it edits the drawing files. Each edit names the exact text it
expects and stops when the game's source has changed there, so a new version of the game is
followed by reading the place it names."""
import glob, os, re, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
# `if (!on && !off) m_hit(...)`: the chosen one of several is no target; the recorder is told of it
CHOSEN = re.compile(r'^( *)if \((.*)\)( \{)?\n( *)m_hit\((.*)\);(.*)$', re.M)
IS_ON = re.compile(r'!(sel|on|cur|q->sel|rows\[k\]\.sel|\(radio && on\))(?![\w.>\[-])')


def chosen(m):
    pad, cond, brace, pad2, args, rest = m.groups()
    if brace or not IS_ON.search(cond):
        return m[0]
    return f'{pad}if ({cond})\n{pad2}m_hit({args});{rest}\n{pad}else if ({IS_ON.sub(lambda k: k[1], cond)})\n{pad2}rec_now({args});'


def main():
    game = os.path.abspath(sys.argv[1])
    if os.path.exists(os.path.join(game, '.git')):
        sys.exit(f'patch: {game} is a checkout, not a copy')
    P = os.path.join(game, 'platform')
    if os.path.exists(os.path.join(P, 'rec.h')):
        for f in ('rec.c', 'rec.h'):
            shutil.copy(os.path.join(HERE, f), P)
        return print('patch: the recorder brought up to date')

    def edit(name, *subs):
        path = os.path.join(game, name)
        s = open(path, encoding='latin-1').read()
        for a, b in subs:
            if s.count(a) != 1:
                sys.exit(f'patch: {name}: {s.count(a)} of: {a!r}')
            s = s.replace(a, b)
        open(path, 'w', encoding='latin-1').write(s)

    def primitive(s, head, call):
        """`call` at the start of the function, its own SDL_RenderGeometry the plain one"""
        i = s.index(head)
        j = s.index('\n}\n', i)
        body = s[i:j].replace('{\n', '{\n    REC__;\n', 1).replace('REC__;', call + ';', 1)
        body = body.replace('SDL_RenderGeometry(', 'rec_plain(')
        return s[:i] + body + s[j:]

    d = os.path.join(P, 'modern_draw.c')
    s = open(d, encoding='latin-1').read()
    s = primitive(s, 'void m_line(', 'rec_line(x0, y0, x1, y1, w, col)')
    s = primitive(s, 'void m_rrect(', 'rec_rrect(b, r, top, bottom)')
    s = primitive(s, 'void m_rring(', 'rec_rring(b, r, w, top, bottom)')
    s = primitive(s, 'void m_quad(', 'rec_quad(b, tl, tr, br, bl)')
    s = s.replace('void m_backdrop(const CTX *c, float colRight)\n{', 'void (m_backdrop)(const CTX *c, float colRight)\n{')
    open(d, 'w', encoding='latin-1').write(s)
    edit('platform/mfont.c',
         ('    by = (float)(int)(y + mfont_ascent(face, (float)ipx) + 0.5f);\n',
          '    by = (float)(int)(y + mfont_ascent(face, (float)ipx) + 0.5f);\n'
          '    rec_text(face, ipx, x, by, g_sp, mfont_width(face, (float)ipx, s), s, c);\n'),
         ('#include "win.h"\n', '#include "win.h"\n#include "modern.h"\n#undef SDL_RenderGeometry\n'))
    edit('platform/modern_ingame.c', ('void mi_backdrop(const CTX *c, int screen)\n{', 'void (mi_backdrop)(const CTX *c, int screen)\n{'))
    # the pointer's glow and press as they are once they have settled, while states are drawn
    edit('platform/modern_motion.c',
         ('    return g_still ? MO_OFF : level;', '    return rec_state ? MO_REDUCED : g_still ? MO_OFF : level;'),
         ('    float k;\n\n    if (mo_level() == MO_OFF || ms <= 0) {', '    float k;\n\n    if (rec_state)\n        return target;\n    if (mo_level() == MO_OFF || ms <= 0) {'))
    now = 0
    for f in sorted(glob.glob(os.path.join(P, 'modern*.c'))):
        s = open(f, encoding='latin-1').read()
        s, n = CHOSEN.subn(chosen, s)
        now += n
        if n:
            open(f, 'w', encoding='latin-1').write(s)
    if now < 20:
        sys.exit(f'patch: only {now} places where the chosen one of several is left out')
    edit('platform/modern_scr_edterrain.c',          # the terrain, its cells by the hundred
         ('    if (!edter_map(c, mr, count, shaped ? &es : 0) && scr) {', '    rec_in();\n    if (!edter_map(c, mr, count, shaped ? &es : 0) && scr) {'),
         ('        SDL_RenderTexture(c->ren, scr, &src, &mr);\n    }\n    if (g_es.shape && shaped)',
          '        SDL_RenderTexture(c->ren, scr, &src, &mr);\n    }\n    rec_part(c->ren, mr);\n    if (g_es.shape && shaped)'))
    edit('platform/modern_hud.c', ('\n    map_layer(c, scr);\n', '\n    rec_in();\n    map_layer(c, scr);\n    rec_out(c->ren);\n'))
    edit('platform/modern.c',
         # drawn once before: some screens take a size from the drawing before (the lobby's)
         ('        SDL_IOStream *io = dump_begin(g_shotW, g_shotH);\n        draw_at(ren, g_shotW, g_shotH, 1);\n        dump_end(io);',
          '        SDL_IOStream *io;\n        draw_at(ren, g_shotW, g_shotH, 1);\n        io = dump_begin(g_shotW, g_shotH);\n        rec_begin(ren, m_shotPath, g_shotW, g_shotH, 0, 0);\n        draw_at(ren, g_shotW, g_shotH, 1);\n'
          '        rec_end(ren, m_hits, m_nhits);\n        dump_end(io);\n        draw_at(ren, g_shotW, g_shotH, 1);'),
         # the states after the game's picture is saved: a pointer elsewhere shuts what is open
         ('    mo_still(0);\n    shot_save(ren);\n    SDL_SetRenderTarget(ren, 0);',
          '    shot_save(ren);\n    if (g_shotW == 1600 && SDL_getenv("REC_ART"))\n'
          '        rec_states(ren, m_shotPath, g_shotW, g_shotH, m_hits, m_nhits, &m_mx, &m_my, rec_again, ren);\n'
          '    mo_still(0);\n    SDL_SetRenderTarget(ren, 0);'),
         ('/* a shot at its own size:', 'static void rec_again(void *ren)\n{\n    draw_at((SDL_Renderer *)ren, g_shotW, g_shotH, 1);\n}\n\n/* a shot at its own size:'),
         ('m_hits, m_nhits, hover, m_press_index(), m_press_held());', 'm_hits, m_nhits, hover, rec_state == REC_PRESS ? hover : m_press_index(), rec_state == REC_PRESS || m_press_held());'),
         ('{\n    return m_busyNow.on && m_busyNow.hasHit', '{\n    if (rec_state)\n        return rec_state == REC_BUSY && rec_on.kind == kind && rec_on.tag == tag && rec_on.id == id;\n    return m_busyNow.on && m_busyNow.hasHit'),
         ('t = (float)(plat_ui_ticks() % 1100) / 1100.0f;', 't = rec_state ? 0.5f : (float)(plat_ui_ticks() % 1100) / 1100.0f;'),
         ('        m_hits[m_nhits].id = id;\n        m_nhits++;', '        m_hits[m_nhits].id = id;\n        rec_hit(&m_hits[m_nhits]);\n        m_nhits++;'),
         ('    ctx_at(&c, ren, ow, oh, density);\n    /* the mockups', '    ctx_at(&c, ren, ow, oh, density);\n    rec_unit(c.u, c.layout);\n    /* the mockups'))
    h = os.path.join(P, 'modern.h')
    s = open(h, encoding='latin-1').read()
    i = s.rindex('#endif')
    hit = 'typedef struct { SDL_FRect r; int kind, tag, id; char label[48]; } HIT;'
    if s.count(hit) != 1:
        sys.exit('patch: platform/modern.h: HIT has changed')
    s = s[:i] + ('#include "rec.h"\n'
                 '#define m_backdrop(c, x) (rec_in(), (m_backdrop)(c, x), rec_out((c)->ren))\n'
                 '#define mi_backdrop(c, s) (rec_in(), (mi_backdrop)(c, s), rec_out((c)->ren))\n') + s[i:]
    s = s.replace(hit, hit.replace('label[48];', 'label[48]; void *by[8]; int byCall[8], nby;'))
    open(h, 'w', encoding='latin-1').write(s)
    edit('tools/build.py', ("    elif kind == 'platform':\n        cmd = [COMPILERS[arch][0]] + PLAT_FLAGS",
                            "    elif kind == 'platform':\n        cmd = [COMPILERS[arch][0]] + (['-finstrument-functions'] if base.startswith('modern') else []) + PLAT_FLAGS"))
    for f in ('rec.c', 'rec.h'):
        shutil.copy(os.path.join(HERE, f), P)
    print('patch: the recorder is in', game)


if __name__ == '__main__':
    main()
