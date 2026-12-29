# OpenDeadlock design system

The interface of [OpenDeadlock](https://github.com/galius-iv/opendeadlock) as the game draws it: its screens,
its components, its colours. Look at it, click through it, propose a change to it, without building the game.

**[See it live](https://galius-iv.github.io/design-system/)**, or [go straight to the main menu](https://galius-iv.github.io/design-system/screens/modern/menu.html).
Every commit to `main` publishes the site anew. It also opens from the disk: `index.html`.

## Where it comes from

Nothing here is a mockup. The game draws its interface in C (`platform/modern*.c`). `tools/extract` puts a recorder
into a copy of it, plays the game's own test scripts, and writes down every rectangle, line, text and picture with
the C function that drew it. That becomes HTML: a button on a page is the element `m_button` drew, at the same place,
in the same colour. Each page is then compared with the game's own screenshot of the same screen.

| Path | What | |
| --- | --- | --- |
| `screens/` | 64 screens, each at the game's three window shapes, linked to one another. | recorded |
| `components/` | Samples of 42 components, cut from those screens, with the C function that draws each. | recorded |
| `art/ui/` | The game's pictures on those pages, and no others. | recorded |
| `css/components.css`, `markup/` | The commonest components as ordinary HTML and CSS, with the game's numbers, to build new screens with. | by hand |
| `tokens/tokens.json` | Every colour, face, size and duration (W3C Design Tokens format). | by hand, tied to the game's code |
| `tools/extract/` | The recorder and what makes the pages of it. | |

What is recorded is never edited: the next recording replaces it.

## Build with it

```html
<link rel="stylesheet" href="css/tokens.css">
<link rel="stylesheet" href="css/fonts.css">
<link rel="stylesheet" href="css/components.css">

<div class="ds"><button class="btn primary">Select</button></div>
```

No build step. Sizes are in `--u`, the game's own unit, 1px unless the page sets it.

## With the game

| What | How it gets into the game |
| --- | --- |
| Colours, fonts | `npm run native:push` writes them into a checkout of the game. |
| A component's shape and sizes | By hand, in the C function its page names. |

Then the screens are recorded anew, and show the change as the game draws it. [CONTRIBUTING.md](CONTRIBUTING.md) has the steps.

## The original's art

`art/ui/` holds icons, pictures and in-game screenshots of Deadlock II: Shrine Wars (Cyberlore Studios, Accolade, 1998). They are
their owner's; whatever licence this repository gets covers its code and design, not them. Only what a page shows is in
there (`npm run check` fails on more), never an archive, a film or a sound.

## Still open

- A licence for the code and the design: there is none yet.
- The game's other look, Steel (`uitheme=steel`), is not recorded: these are Tactical, its default.
