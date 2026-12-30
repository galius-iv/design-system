/* rec.c: writes down what OpenDeadlock's modern UI draws, one `modern shot` at a time, as a
   tree: the C functions that drew (their addresses, named by extract.py from the program's
   symbols) and in them each rectangle, text and picture, in the order drawn. Compiled into a
   copy of the game by patch.py; platform/modern*.c are built with -finstrument-functions,
   whose two hooks are at the end. The map and the backdrops (rec_in, rec_out) are kept as one
   picture each. Written beside the shot: SHOT.rec, one JSON array per line; the pictures, by
   their content's hash, in $REC_ART.
   After it each control's states (rec_states): the screen drawn again with the pointer on the
   control, held down on it, and with its work under way, SHOT.N.STATE.rec, without the pictures
   of the backdrops. */
#include <stdio.h>
#include "win.h"
#include "modern.h"
#undef SDL_RenderGeometry
#undef video_render_screen_part
#undef SDL_RenderTexture
#undef SDL_RenderTextureRotated
#undef SDL_SetRenderClipRect
#undef SDL_SetRenderColorScale

static FILE *g_f;
static int g_in;
static SDL_Texture *g_target;           /* the shot's: drawing into another is not the screen's */
static SDL_Renderer *g_ren;
static struct { void *fn; int out, call; } g_st[256];
static int g_n, g_calls;

/* the state a control is drawn in: REC_HOVER, REC_PRESS, REC_BUSY on rec_on, 0 none */
int rec_state;
HIT rec_on;
static struct { SDL_FRect r; int kind, tag, id, n; void *fn[8]; int call[8]; char label[64]; } g_now[32];
static int g_nnow;

static int on(void)
{
    return g_f && !g_in && SDL_GetRenderTarget(g_ren) == g_target;
}

static long long addr(void *fn)
{
    return (long long)((char *)fn - (char *)rec_begin);
}

/* the functions entered since the last thing drawn */
static void open_fns(void)
{
    int i;
    for (i = 0; i < g_n && i < 256; i++)
        if (!g_st[i].out) {
            fprintf(g_f, "[\"(\",%lld]\n", addr(g_st[i].fn));
            g_st[i].out = 1;
        }
}

static void col(SDL_FColor c)
{
    fprintf(g_f, ",[%.4g,%.4g,%.4g,%.4g]", c.r, c.g, c.b, c.a);
}

static void box(const char *k, SDL_FRect b)
{
    open_fns();
    fprintf(g_f, "[\"%s\",%.2f,%.2f,%.2f,%.2f", k, b.x, b.y, b.w, b.h);
}

static void str(const char *s)          /* Latin-1 into JSON */
{
    fputs(",\"", g_f);
    for (; *s; s++) {
        unsigned char c = (unsigned char)*s;
        if (c < 32 || c > 126 || c == '"' || c == '\\')
            fprintf(g_f, "\\u%04x", c);
        else
            fputc(c, g_f);
    }
    fputc('"', g_f);
}

/* the pixels in REC_ART under their hash; the name in out */
static void save(SDL_Surface *s, char *out, size_t size)
{
    Uint64 h = 14695981039346656037ull;
    char path[1024];
    const char *dir = SDL_getenv("REC_ART");
    int x, y;
    SDL_Surface *t = SDL_ConvertSurface(s, SDL_PIXELFORMAT_RGBA32);

    out[0] = 0;
    if (!t || !dir)
        return;
    for (y = 0; y < t->h; y++)
        for (x = 0; x < t->w * 4; x++)
            h = (h ^ ((Uint8 *)t->pixels)[y * t->pitch + x]) * 1099511628211ull;
    h = (h ^ (Uint64)t->w) * 1099511628211ull;
    SDL_snprintf(out, size, "%016llx", (unsigned long long)h);
    SDL_snprintf(path, sizeof path, "%s/%s.bmp", dir, out);
    if (!SDL_GetPathInfo(path, 0))
        SDL_SaveBMP(t, path);
    SDL_DestroySurface(t);
}

/* the part of a texture drawn, whole pixels; `part` its place in what is saved */
static struct { SDL_Texture *t; SDL_FRect src; char name[32]; } g_kept[512];
static int g_nkept;                     /* what is saved already, while one screen's states are drawn */

static int take(SDL_Texture *t, const SDL_FRect *src, SDL_FRect *part, char *out, size_t size)
{
    static const SDL_FRect none = { 0, 0, 0, 0 };
    int i;
    float w, h, r = 1, g = 1, b = 1, a = 1, sc = 1;
    SDL_FRect s, all;
    SDL_Rect cut;
    SDL_BlendMode bm;
    SDL_Texture *tmp, *was = SDL_GetRenderTarget(g_ren);
    SDL_Surface *px;

    for (i = 0; rec_state && i < g_nkept; i++)
        if (g_kept[i].t == t && !SDL_memcmp(&g_kept[i].src, src ? src : &none, sizeof none))
            break;
    SDL_GetTextureSize(t, &w, &h);
    s = src ? *src : (SDL_FRect){ 0, 0, w, h };
    cut.x = (int)SDL_max(0, SDL_floorf(s.x + 0.01f));
    cut.y = (int)SDL_max(0, SDL_floorf(s.y + 0.01f));
    cut.w = (int)SDL_min(w, SDL_ceilf(s.x + s.w - 0.01f)) - cut.x;
    cut.h = (int)SDL_min(h, SDL_ceilf(s.y + s.h - 0.01f)) - cut.y;
    if (cut.w <= 0 || cut.h <= 0)
        return 0;
    if (rec_state && i < g_nkept) {
        SDL_strlcpy(out, g_kept[i].name, size);
        SDL_GetTextureColorModFloat(t, &r, &g, &b);
        SDL_GetTextureAlphaModFloat(t, &a);
        goto known;
    }
    if (!(tmp = SDL_CreateTexture(g_ren, SDL_PIXELFORMAT_RGBA32, SDL_TEXTUREACCESS_TARGET, cut.w, cut.h)))
        return 0;
    SDL_GetTextureColorModFloat(t, &r, &g, &b);
    SDL_GetTextureAlphaModFloat(t, &a);
    SDL_GetTextureBlendMode(t, &bm);
    SDL_GetRenderColorScale(g_ren, &sc);
    SDL_SetTextureColorModFloat(t, 1, 1, 1);
    SDL_SetTextureAlphaModFloat(t, 1);
    SDL_SetTextureBlendMode(t, SDL_BLENDMODE_NONE);
    SDL_SetRenderTarget(g_ren, tmp);
    SDL_SetRenderColorScale(g_ren, 1);
    SDL_RectToFRect(&cut, &all);
    SDL_RenderTexture(g_ren, t, &all, 0);
    if ((px = SDL_RenderReadPixels(g_ren, 0)) != 0) {
        save(px, out, size);
        SDL_DestroySurface(px);
    }
    SDL_SetRenderTarget(g_ren, was);
    SDL_SetRenderColorScale(g_ren, sc);
    SDL_SetTextureBlendMode(t, bm);
    SDL_SetTextureAlphaModFloat(t, a);
    SDL_SetTextureColorModFloat(t, r, g, b);
    SDL_DestroyTexture(tmp);
    if (rec_state && g_nkept < (int)SDL_arraysize(g_kept)) {
        g_kept[g_nkept].t = t, g_kept[g_nkept].src = src ? *src : none;
        SDL_strlcpy(g_kept[g_nkept++].name, out, sizeof g_kept[0].name);
    }
known:
    part->x = s.x - cut.x, part->y = s.y - cut.y, part->w = s.w, part->h = s.h;
    fprintf(g_f, "[\"tex\",\"%s\",%d,%d,[%.2f,%.2f,%.2f,%.2f],[%.4g,%.4g,%.4g,%.4g]", out, cut.w, cut.h,
            part->x, part->y, part->w, part->h, r, g, b, a);
    return 1;
}

static void texture(SDL_Texture *t, const SDL_FRect *src, const SDL_FRect *dst, double angle, int flip)
{
    char name[32] = "";
    SDL_FRect part, d = { 0, 0, 0, 0 };
    SDL_ScaleMode sm = SDL_SCALEMODE_LINEAR;
    SDL_BlendMode bm = SDL_BLENDMODE_BLEND;

    if (!t || !on())
        return;
    open_fns();
    if (!take(t, src, &part, name, sizeof name))
        return;
    if (dst)
        d = *dst;
    else {
        int w, h;
        SDL_GetCurrentRenderOutputSize(g_ren, &w, &h);
        d.w = (float)w, d.h = (float)h;
    }
    SDL_GetTextureScaleMode(t, &sm);
    SDL_GetTextureBlendMode(t, &bm);
    fprintf(g_f, ",[%.2f,%.2f,%.2f,%.2f],%d,%d,%.2f,%d]\n", d.x, d.y, d.w, d.h, (int)sm, bm == SDL_BLENDMODE_ADD, angle, flip);
}

void rec_rrect(SDL_FRect b, float r, SDL_FColor top, SDL_FColor bottom)
{
    if (!on() || b.w <= 0 || b.h <= 0)
        return;
    box("rect", b);
    fprintf(g_f, ",%.2f", r), col(top), col(bottom), fputs("]\n", g_f);
}

void rec_rring(SDL_FRect b, float r, float w, SDL_FColor top, SDL_FColor bottom)
{
    if (!on() || b.w <= 0 || b.h <= 0)
        return;
    box("ring", b);
    fprintf(g_f, ",%.2f,%.2f", r, w), col(top), col(bottom), fputs("]\n", g_f);
}

void rec_quad(SDL_FRect b, SDL_FColor tl, SDL_FColor tr, SDL_FColor br, SDL_FColor bl)
{
    if (!on())
        return;
    box("quad", b);
    col(tl), col(tr), col(br), col(bl), fputs("]\n", g_f);
}

void rec_line(float x0, float y0, float x1, float y1, float w, SDL_FColor c)
{
    if (!on())
        return;
    open_fns();
    fprintf(g_f, "[\"line\",%.2f,%.2f,%.2f,%.2f,%.2f", x0, y0, x1, y1, w), col(c), fputs("]\n", g_f);
}

void rec_text(int face, int px, float x, float base, float sp, float w, const char *s, SDL_FColor c)
{
    if (!on() || !*s || c.a <= 0)
        return;
    open_fns();
    fprintf(g_f, "[\"text\",%d,%d,%.2f,%.2f,%.3f,%.2f", face, px, x, base, sp, w), col(c), str(s), fputs("]\n", g_f);
}

bool rec_geometry(SDL_Renderer *ren, SDL_Texture *t, const SDL_Vertex *v, int n, const int *idx, int k)
{
    int i;
    if (on()) {
        open_fns();
        fprintf(g_f, "[\"geo\",%d,[", t != 0);
        for (i = 0; i < n; i++)
            fprintf(g_f, "%s[%.2f,%.2f,%.4g,%.4g,%.4g,%.4g]", i ? "," : "", v[i].position.x, v[i].position.y,
                    v[i].color.r, v[i].color.g, v[i].color.b, v[i].color.a);
        fputs("],[", g_f);
        for (i = 0; i < (idx ? k : n); i++)
            fprintf(g_f, "%s%d", i ? "," : "", idx ? idx[i] : i);
        fputs("]]\n", g_f);
    }
    return SDL_RenderGeometry(ren, t, v, n, idx, k);
}

bool rec_texture(SDL_Renderer *ren, SDL_Texture *t, const SDL_FRect *src, const SDL_FRect *dst)
{
    texture(t, src, dst, 0, 0);
    return SDL_RenderTexture(ren, t, src, dst);
}

bool rec_rotated(SDL_Renderer *ren, SDL_Texture *t, const SDL_FRect *src, const SDL_FRect *dst, double a,
                 const SDL_FPoint *c, SDL_FlipMode f)
{
    texture(t, src, dst, a, (int)f);
    return SDL_RenderTextureRotated(ren, t, src, dst, a, c, f);
}

/* what was drawn at a place, read back as a picture */
static void part(SDL_FRect at)
{
    SDL_Rect b = { (int)at.x, (int)at.y, (int)at.w, (int)at.h };
    char name[32] = "";
    SDL_Surface *s;

    if (on() && !rec_state && (s = SDL_RenderReadPixels(g_ren, &b)) != 0) {
        open_fns();
        save(s, name, sizeof name);
        fprintf(g_f, "[\"tex\",\"%s\",%d,%d,[0,0,%d,%d],[1,1,1,1],[%d,%d,%d,%d],1,0,0,0]\n", name, s->w, s->h, s->w, s->h, b.x, b.y, b.w, b.h);
        SDL_DestroySurface(s);
    }
}

/* its texture is video.c's */
int rec_screen_part(SDL_Rect r, SDL_FRect at)
{
    int ok = video_render_screen_part(r, at);
    if (ok)
        part(at);
    return ok;
}

void rec_part(SDL_Renderer *ren, SDL_FRect at)
{
    (void)ren;
    if (!--g_in)
        part(at);
}

bool rec_clip(SDL_Renderer *ren, const SDL_Rect *r)
{
    if (on()) {
        if (r)
            fprintf(g_f, "[\"clip\",%d,%d,%d,%d]\n", r->x, r->y, r->w, r->h);
        else
            fputs("[\"clip\"]\n", g_f);
    }
    return SDL_SetRenderClipRect(ren, r);
}

bool rec_scale(SDL_Renderer *ren, float s)
{
    if (on())
        fprintf(g_f, "[\"scale\",%.4g]\n", s);
    return SDL_SetRenderColorScale(ren, s);
}

void rec_in(void)
{
    g_in++;
}

void rec_out(SDL_Renderer *ren)
{
    char name[32] = "";
    SDL_Surface *s;

    if (--g_in || !on() || rec_state)
        return;
    open_fns();
    if ((s = SDL_RenderReadPixels(ren, 0)) != 0) {
        save(s, name, sizeof name);
        fprintf(g_f, "[\"back\",\"%s\",%d,%d]\n", name, s->w, s->h);
        SDL_DestroySurface(s);
    }
}

void rec_begin(SDL_Renderer *ren, const char *shot, int w, int h, float u, int layout)
{
    char path[1024];

    SDL_snprintf(path, sizeof path, "%s.rec", shot);
    if (!SDL_getenv("REC_ART") || !(g_f = fopen(path, "w")))
        return;
    g_ren = ren;
    g_target = SDL_GetRenderTarget(ren);
    g_n = g_in = g_calls = g_nnow = 0;
    fprintf(g_f, "[\"shot\",%d,%d,%d]\n", modern_screen(), w, h);
    (void)u, (void)layout;
}

void rec_unit(float u, int layout)
{
    if (g_f)
        fprintf(g_f, "[\"unit\",%.4f,%d]\n", u, layout);
}

/* the functions a control is made in, the nearest first, with the number of the call: controls
   of one call belong together */
static int within(void **fn, int *call, int max)
{
    int i, n = 0;
    for (i = SDL_min(g_n, 256) - 1; i >= 0 && n < max; i--, n++)
        fn[n] = g_st[i].fn, call[n] = g_st[i].call;
    return n;
}

void rec_hit(HIT *h)
{
    h->nby = g_f ? within(h->by, h->byCall, 8) : 0;
}

/* the one of several that is chosen, which the game makes no target of */
void rec_now(SDL_FRect r, int kind, int tag, int id, const char *label)
{
    if (!g_f || g_nnow == (int)SDL_arraysize(g_now))
        return;
    g_now[g_nnow].r = r, g_now[g_nnow].kind = kind, g_now[g_nnow].tag = tag, g_now[g_nnow].id = id;
    g_now[g_nnow].n = within(g_now[g_nnow].fn, g_now[g_nnow].call, 8);
    SDL_strlcpy(g_now[g_nnow++].label, label, sizeof g_now[0].label);
}

static void target(const char *k, SDL_FRect r, int kind, int tag, int id, const char *label, void *const *fn, const int *call, int n)
{
    int i;
    fprintf(g_f, "[\"%s\",%d,%d,%d,%.2f,%.2f,%.2f,%.2f", k, kind, tag, id, r.x, r.y, r.w, r.h);
    str(label), fputs(",[", g_f);
    for (i = 0; i < n; i++)
        fprintf(g_f, "%s[%lld,%d]", i ? "," : "", addr(fn[i]), call[i]);
    fputs("]]\n", g_f);
}

/* each control of the screen just recorded, its states: `draw` draws the screen again. Of
   those one function makes, the first few */
void rec_states(SDL_Renderer *ren, const char *shot, int w, int h, const HIT *hits, int n, float *mx, float *my, void (*draw)(void *), void *u)
{
    static HIT all[1024];
    char path[1024];
    int i, k, like;
    float x = *mx, y = *my;

    n = SDL_min(n, (int)SDL_arraysize(all));
    SDL_memcpy(all, hits, (size_t)n * sizeof *all);
    g_nkept = 0;
    for (i = 0; i < n; i++) {
        SDL_FRect b = all[i].r;
        if (all[i].kind == H_MAP || !all[i].nby || b.w * b.h > (float)w * (float)h * 0.12f)
            continue;
        for (k = like = 0; k < i; k++)
            like += all[k].nby > 2 && all[i].nby > 2 && all[k].by[1] == all[i].by[1] && all[k].by[2] == all[i].by[2];   /* by[0]: m_hit */
        if (like >= 4)
            continue;
        rec_on = all[i];
        *mx = b.x + b.w / 2, *my = b.y + b.h / 2;
        for (rec_state = REC_HOVER; rec_state <= REC_BUSY; rec_state++) {
            SDL_snprintf(path, sizeof path, "%s.%d.%d", shot, i, rec_state);
            rec_begin(ren, path, w, h, 0, 0);
            draw(u);
            rec_end(ren, hits, 0);
        }
    }
    rec_state = 0;
    *mx = x, *my = y;
}

void rec_end(SDL_Renderer *ren, const HIT *hits, int n)
{
    int i;

    (void)ren;
    if (!g_f)
        return;
    for (i = 0; i < n; i++)
        target("hit", hits[i].r, hits[i].kind, hits[i].tag, hits[i].id, hits[i].label, hits[i].by, hits[i].byCall, hits[i].nby);
    for (i = 0; i < g_nnow && !rec_state; i++)
        target("now", g_now[i].r, g_now[i].kind, g_now[i].tag, g_now[i].id, g_now[i].label, g_now[i].fn, g_now[i].call, g_now[i].n);
    fclose(g_f);
    g_f = 0;
}

/* GCC's, at each function's start and end in the files built with -finstrument-functions */
void __cyg_profile_func_enter(void *fn, void *site);
void __cyg_profile_func_exit(void *fn, void *site);
static SDL_ThreadID g_thread;

void __cyg_profile_func_enter(void *fn, void *site)
{
    (void)site;
    if (!g_f)
        return;
    if (!g_n)
        g_thread = SDL_GetCurrentThreadID();
    else if (SDL_GetCurrentThreadID() != g_thread)
        return;
    if (g_n < 256)
        g_st[g_n].fn = fn, g_st[g_n].out = 0, g_st[g_n].call = ++g_calls;
    g_n++;
}

void __cyg_profile_func_exit(void *fn, void *site)
{
    (void)fn, (void)site;
    if (!g_f || !g_n || SDL_GetCurrentThreadID() != g_thread)
        return;
    g_n--;
    if (g_n < 256 && g_st[g_n].out && g_f)
        fputs("[\")\"]\n", g_f);
}
