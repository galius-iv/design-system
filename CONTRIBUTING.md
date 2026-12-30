# Changing the design

Node 18 or later, nothing to install. `npm run check` must pass.

## Propose a change

1. **A colour, a size, a duration**: edit `tokens/tokens.json`, `npm run build`. The recorded screens use the tokens, so
   a colour shows on all of them at once.
2. **A component**: change it in `css/components.css` and its example in `markup/NAME.html`, `npm run build`. Its page
   (`components/NAME.html`) shows it under what the game draws today.
3. **A new screen or component**: build it with `css/components.css`; put a new component's example into `markup/` once the game draws it.

4. **The site's own pages**: their words and layout are in `tools/build-pages.mjs`, `npm run build`.

`screens/`, `samples/`, `art/ui/`, `js/menus.js`, `css/tokens.css`, `components/` and the pages beside this file are generated: a change made there is lost.

## Bring it into the game

With a checkout of galius-iv/opendeadlock beside this one, or named as the argument:

1. `npm run native:push -- --dry-run`, then without it: the colours and fonts, written into the game's source. It commits nothing.
2. A component: change the C function its page names to match.
3. There: `git diff`, build, `python3 tools/ui_check.py`, the pull request.
4. Here, when it is merged: `npm run native:pull`, `npm run extract`, one commit. The recorded component and the one in
   `css/components.css` should look the same again.

When the game changed first, it is step 4 alone; `npm run native:check` says what differs.

## Record the screens

    DEADLOCK2=/path/to/your/copy/of/the/game npm run extract

Linux, with GCC, SDL3's development files, Python with Pillow, Node 22 and a Chrome (`$CHROME`). It takes about ten minutes,
works in a copy of the game's checkout and changes neither that nor your game files: `tools/extract/run.py` says how.
It ends with the comparison: under 1.5% of a page's 16 x 16 tiles may differ from the game's screenshot.

- Which screens: `tools/extract/list.json`, by the game's UI script and shot (`tests/ui/` there).
- Which component is which C function: `tools/extract/components.json`.
- Which control opens which screen: `tools/extract/routes.json`, by the control's label.
- What a control that opens none does on the page: `tools/extract/controls.json`, by the C function that makes it.
