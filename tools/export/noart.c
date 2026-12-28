/* noart.c: preloaded into OpenDeadlock while its screens are exported (export.py), so that no
   picture of the game's reaches a shot. It stands before SDL3's drawing calls: every texture
   is drawn as a hatched placeholder of the same place and size, except
     - the type: a texture uploaded whole as white pixels with coverage in their alpha, and
     - render targets, which hold only what was already drawn through here.
   So a picture is refused by default: one the game starts drawing tomorrow is a placeholder
   too, with nothing to list. Shapes and gradients (geometry without a texture) are the
   interface's own and pass. Linux; needs a build that links SDL3 as a shared library.

     cc -shared -fPIC -O2 -o noart.so noart.c $(pkg-config --cflags sdl3) -ldl */
#define _GNU_SOURCE
#include <SDL3/SDL.h>
#include <dlfcn.h>

#define NEXT(name) static __typeof__(&name) next; if (!next) next = (__typeof__(&name))dlsym(RTLD_NEXT, #name)
#define TYPE_PROP "noart.type"

static void mark(SDL_Texture *t, bool type)
{
    SDL_SetBooleanProperty(SDL_GetTextureProperties(t), TYPE_PROP, type);
}

/* white everywhere, whatever the alpha: coverage, no picture */
static bool all_white(SDL_Texture *t, const SDL_Rect *r, const void *px, int pitch)
{
    int w = r ? r->w : t->w, h = r ? r->h : t->h, x, y;
    bool some = false;
    if (t->format != SDL_PIXELFORMAT_RGBA32 || r)
        return false;
    for (y = 0; y < h; y++)
        for (x = 0; x < w; x++) {
            const Uint8 *p = (const Uint8 *)px + (size_t)y * pitch + (size_t)x * 4;
            if (p[0] != 255 || p[1] != 255 || p[2] != 255)
                return false;
            some |= p[3] != 0;
        }
    return some;
}

bool SDL_UpdateTexture(SDL_Texture *t, const SDL_Rect *r, const void *px, int pitch)
{
    NEXT(SDL_UpdateTexture);
    if (t && px)
        mark(t, all_white(t, r, px, pitch));
    return next(t, r, px, pitch);
}

bool SDL_LockTexture(SDL_Texture *t, const SDL_Rect *r, void **px, int *pitch)
{
    NEXT(SDL_LockTexture);
    if (t)
        mark(t, false);
    return next(t, r, px, pitch);
}

static bool passes(SDL_Texture *t)
{
    SDL_PropertiesID p = SDL_GetTextureProperties(t);
    return SDL_GetNumberProperty(p, SDL_PROP_TEXTURE_ACCESS_NUMBER, 0) == SDL_TEXTUREACCESS_TARGET
        || SDL_GetBooleanProperty(p, TYPE_PROP, false);
}

/* the place of a picture: slate, a hatch at 45 degrees and an edge; small ones only slate and edge */
static bool placeholder(SDL_Renderer *ren, SDL_Texture *t, SDL_FRect d)
{
    Uint8 r0, g0, b0, a0, am = 255;
    SDL_BlendMode bm;
    float k, step = 14, big = SDL_min(d.w, d.h);
    SDL_GetTextureAlphaMod(t, &am);
    SDL_GetRenderDrawColor(ren, &r0, &g0, &b0, &a0);
    SDL_GetRenderDrawBlendMode(ren, &bm);
    SDL_SetRenderDrawBlendMode(ren, SDL_BLENDMODE_BLEND);
    SDL_SetRenderDrawColor(ren, 0x24, 0x2f, 0x3d, am);
    SDL_RenderFillRect(ren, &d);
    SDL_SetRenderDrawColor(ren, 0x34, 0x42, 0x54, am);
    if (big >= 24)
        for (k = step; k < d.w + d.h; k += step) {      /* x + y = k inside d */
            float x0 = SDL_max(0, k - d.h), x1 = SDL_min(d.w, k);
            SDL_RenderLine(ren, d.x + x0, d.y + (k - x0), d.x + x1, d.y + (k - x1));
        }
    if (big >= 6)
        SDL_RenderRect(ren, &d);
    SDL_SetRenderDrawColor(ren, r0, g0, b0, a0);
    SDL_SetRenderDrawBlendMode(ren, bm);
    return true;
}

static SDL_FRect whole(SDL_Renderer *ren, const SDL_FRect *d)
{
    int w = 0, h = 0;
    if (d)
        return *d;
    SDL_GetCurrentRenderOutputSize(ren, &w, &h);
    return (SDL_FRect){ 0, 0, (float)w, (float)h };
}

bool SDL_RenderTexture(SDL_Renderer *ren, SDL_Texture *t, const SDL_FRect *s, const SDL_FRect *d)
{
    NEXT(SDL_RenderTexture);
    return !t || passes(t) ? next(ren, t, s, d) : placeholder(ren, t, whole(ren, d));
}

bool SDL_RenderTextureRotated(SDL_Renderer *ren, SDL_Texture *t, const SDL_FRect *s, const SDL_FRect *d,
                              double angle, const SDL_FPoint *c, SDL_FlipMode flip)
{
    NEXT(SDL_RenderTextureRotated);
    SDL_FRect b;
    if (!t || passes(t))
        return next(ren, t, s, d, angle, c, flip);
    b = whole(ren, d);
    if (SDL_fmod(SDL_fabs(angle), 180) == 90)
        b = (SDL_FRect){ b.x + (b.w - b.h) / 2, b.y + (b.h - b.w) / 2, b.h, b.w };
    return placeholder(ren, t, b);
}

bool SDL_RenderGeometry(SDL_Renderer *ren, SDL_Texture *t, const SDL_Vertex *v, int nv, const int *ix, int ni)
{
    NEXT(SDL_RenderGeometry);
    SDL_Vertex *f;
    bool ok;
    int i;
    if (!t || passes(t))
        return next(ren, t, v, nv, ix, ni);
    if (!(f = SDL_malloc(sizeof *f * (size_t)nv)))      /* the same shape in slate, no picture on it */
        return false;
    for (i = 0; i < nv; i++) {
        f[i] = v[i];
        f[i].color = (SDL_FColor){ 0x24 / 255.0f, 0x2f / 255.0f, 0x3d / 255.0f, v[i].color.a };
    }
    ok = next(ren, 0, f, nv, ix, ni);
    SDL_free(f);
    return ok;
}

/* the drawing calls the modern UI does not use: nothing is drawn, should it start to */
bool SDL_RenderGeometryRaw(SDL_Renderer *ren, SDL_Texture *t, const float *xy, int xs, const SDL_FColor *c, int cs,
                           const float *uv, int us, int nv, const void *ix, int ni, int si)
{
    NEXT(SDL_RenderGeometryRaw);
    return !t || passes(t) ? next(ren, t, xy, xs, c, cs, uv, us, nv, ix, ni, si) : true;
}
bool SDL_RenderTexture9Grid(SDL_Renderer *ren, SDL_Texture *t, const SDL_FRect *s, float l, float r, float tp, float b,
                            float k, const SDL_FRect *d)
{
    return !t || !d ? false : placeholder(ren, t, *d);
}
bool SDL_RenderTextureTiled(SDL_Renderer *ren, SDL_Texture *t, const SDL_FRect *s, float k, const SDL_FRect *d)
{
    return !t ? false : placeholder(ren, t, whole(ren, d));
}
bool SDL_RenderTextureAffine(SDL_Renderer *ren, SDL_Texture *t, const SDL_FRect *s, const SDL_FPoint *o,
                             const SDL_FPoint *r, const SDL_FPoint *d)
{
    return true;
}
