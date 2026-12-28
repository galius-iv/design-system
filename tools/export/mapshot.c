/* mapshot.c: preloaded while the pictures behind the playable screens are taken (backdrops.py).
   The game keeps the map of its last frame, without the panels over it, in a texture the size
   of the window (platform/modern_hud.c, g_snap); beside each `modern shot X.modern.bmp` this
   saves that map as X.map.bmp. */
#define _GNU_SOURCE
#include <SDL3/SDL.h>
#include <dlfcn.h>

#define NEXT(name) static __typeof__(&name) next; if (!next) next = (__typeof__(&name))dlsym(RTLD_NEXT, #name)

static SDL_Texture *was;        /* the texture drawn into before the last change of target */
static SDL_Surface *kept;

bool SDL_SetRenderTarget(SDL_Renderer *ren, SDL_Texture *t)
{
    NEXT(SDL_SetRenderTarget);
    was = SDL_GetRenderTarget(ren);
    return next(ren, t);
}

/* the map, drawn whole into the frame right after it was finished; the finished frame, drawn
   whole on the window itself (no target), is not it */
bool SDL_RenderTexture(SDL_Renderer *ren, SDL_Texture *t, const SDL_FRect *s, const SDL_FRect *d)
{
    NEXT(SDL_RenderTexture);
    static __typeof__(&SDL_SetRenderTarget) target;
    SDL_Texture *now = SDL_GetRenderTarget(ren);
    if (t && t == was && now && !s && !d && t->format == SDL_PIXELFORMAT_XRGB8888) {
        if (!target)
            target = (__typeof__(&SDL_SetRenderTarget))dlsym(RTLD_NEXT, "SDL_SetRenderTarget");
        SDL_DestroySurface(kept);
        target(ren, t);
        kept = SDL_RenderReadPixels(ren, 0);
        target(ren, now);
        was = 0;
    }
    return next(ren, t, s, d);
}

bool SDL_SaveBMP(SDL_Surface *sf, const char *file)
{
    NEXT(SDL_SaveBMP);
    char map[1024];
    const char *end = SDL_strstr(file, ".modern.bmp");
    if (end && kept) {
        SDL_snprintf(map, sizeof map, "%.*s.map.bmp", (int)(end - file), file);
        next(kept, map);
    }
    return next(sf, file);
}
