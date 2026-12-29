# OpenDeadlock design system

The tokens, components and screens of [OpenDeadlock](https://github.com/galius-iv/opendeadlock)'s
modern interface, in one place where they can be looked at, discussed and changed without
building the game, and brought back into it.

**[See it live](https://galius-iv.github.io/design-system/)**, or [click through the game's interface](https://galius-iv.github.io/design-system/play/main-menu.html).
Every commit to `main` publishes the site anew.

Open `index.html` (from the disk, or `npm start`): every token, component and screen. Open
`play/main-menu.html` to click through the interface over in-game screenshots.

| Path | What |
| --- | --- |
| `tokens/tokens.json` | The source of every colour, face, size and duration (W3C Design Tokens format). |
| `components/` | The components, a file each: what it is for, its markup, its classes, and the C function of the game that draws it. |
| `play/` | The components put together: a page a screen, plain HTML over an in-game screenshot, joined into one game to click through. |
| `art/` | What the pages show of the original: `icons/` by name, `pictures/` by the game's own resource name, `backdrops/` the in-game screenshots. |
| `screens/` | The game's screens as the game draws them, at three window sizes, with a box in place of each of its pictures. |
| `css/` | `components.css` for any surface, `game.css` the game's own parts, `web.css` a website's, `themes/` the looks: Tactical (the default) and Steel (`core.css`) are the game's, Foundry and Console are drafts. |
| `js/motion.js` | How controls answer: the flash, a refusal with its reason, toasts, counting figures. |
| `fonts/` | Rajdhani, the files the game builds in (SIL OFL). |
| `tools/` | `native.mjs` keeps this and the game in step, `export/` makes `screens/`, `build-*.mjs` the generated files. |

## Use it

```html
<link rel="stylesheet" href="css/index.css">   <!-- the system, in the Tactical look -->
<link rel="stylesheet" href="css/game.css">    <!-- the game's own parts -->
```

There is no build step. Sizes are in `--u`, 1px unless the page sets it: `calc(12 * var(--u))`,
never bare px.

## With the game

The game draws its interface in C (`platform/modern*.c`), not in HTML. So what is changed here
reaches it in two ways ([CONTRIBUTING.md](CONTRIBUTING.md)):

| What | How |
| --- | --- |
| Colours, fonts | `npm run native:push` writes them into a checkout of the game. |
| A component's shape, sizes, motion | By hand, in the function its file names (`native`). |

`npm run native:check` says where the two differ, `npm run native:pull` takes the colours the game changed.

## The original's art

`art/` holds a selection of Deadlock 2's own icons, pictures and in-game screenshots, so that the
interface can be tried out as it looks in the game. They are their rights holder's; whatever licence this
repository gets covers its code and design, not `art/`.

Only what a page here shows goes in, never a whole archive, and no sound, film or program. `art/icons.json`
says which picture of the game each icon is. `screens/` stays without pictures: it is the reference for the interface alone.

## Still open

- Pick a licence for the code and the design: there is none yet. Leave `art/` out of it.
- Some screens show sentences the original's writers wrote (mission briefings, what a building
  is for). Decide whether they stay; what is committed once stays in the history.

## modern-ui

`css/`, `js/`, `fonts/` and `tokens/` began as a copy of galius-iv/modern-ui at `c958b84`. Both
repositories stay, each with its own copy: a change to a shared part that both should have is made in both.
