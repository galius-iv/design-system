/* rec.h: the recorder's calls (rec.c), put into a copy of OpenDeadlock by patch.py. Included
   at the end of platform/modern.h, so every drawing file of the modern UI sees the macros. */
#ifndef REC_H
#define REC_H
void rec_begin(SDL_Renderer *ren, const char *shot, int w, int h, float u, int layout);
/* a control's states (rec_states) */
enum { REC_HOVER = 1, REC_PRESS, REC_BUSY };
extern int rec_state;
extern HIT rec_on;
void rec_hit(HIT *h);
void rec_now(SDL_FRect r, int kind, int tag, int id, const char *label);
void rec_states(SDL_Renderer *ren, const char *shot, int w, int h, const HIT *hits, int n, float *mx, float *my, void (*draw)(void *), void *u);
void rec_unit(float u, int layout);
void rec_end(SDL_Renderer *ren, const HIT *hits, int n);
void rec_in(void);                      /* until rec_out: not recorded, one picture instead */
void rec_out(SDL_Renderer *ren);
void rec_part(SDL_Renderer *ren, SDL_FRect at);  /* rec_out, of this part alone */
void rec_rrect(SDL_FRect b, float r, SDL_FColor top, SDL_FColor bottom);
void rec_rring(SDL_FRect b, float r, float w, SDL_FColor top, SDL_FColor bottom);
void rec_quad(SDL_FRect b, SDL_FColor tl, SDL_FColor tr, SDL_FColor br, SDL_FColor bl);
void rec_line(float x0, float y0, float x1, float y1, float w, SDL_FColor c);
void rec_text(int face, int px, float x, float base, float sp, float w, const char *s, SDL_FColor c);
bool rec_geometry(SDL_Renderer *ren, SDL_Texture *t, const SDL_Vertex *v, int n, const int *idx, int k);
bool rec_texture(SDL_Renderer *ren, SDL_Texture *t, const SDL_FRect *src, const SDL_FRect *dst);
bool rec_rotated(SDL_Renderer *ren, SDL_Texture *t, const SDL_FRect *src, const SDL_FRect *dst, double a,
                 const SDL_FPoint *c, SDL_FlipMode f);
int rec_screen_part(SDL_Rect r, SDL_FRect at);     /* a film of the game's own, copied by video.c */
bool rec_clip(SDL_Renderer *ren, const SDL_Rect *r);
bool rec_scale(SDL_Renderer *ren, float s);

/* the primitives' own geometry, written down as the rectangle or line it is */
static inline bool rec_plain(SDL_Renderer *ren, SDL_Texture *t, const SDL_Vertex *v, int n, const int *idx, int k)
{
    return SDL_RenderGeometry(ren, t, v, n, idx, k);
}
#define video_render_screen_part rec_screen_part
#define SDL_RenderGeometry rec_geometry
#define SDL_RenderTexture rec_texture
#define SDL_RenderTextureRotated rec_rotated
#define SDL_SetRenderClipRect rec_clip
#define SDL_SetRenderColorScale rec_scale
#endif
