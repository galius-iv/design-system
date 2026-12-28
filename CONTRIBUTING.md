# Changing the design

Node 18 or later; nothing to install. `npm run check` must pass.

## A colour, a size, a duration

Edit `tokens/tokens.json`, run `npm run build`, look at `index.html`, commit the JSON and the
generated files. Never edit `css/tokens.css` or `docs/` by hand.

## A component

One file, `components/NAME.html`: a JSON head, then the markup.

```html
<script type="application/json">
{
  "title": "Tag",
  "layer": "system",
  "css": [".tag"],
  "native": ["platform/modern_main.c:draw_choices"],
  "about": "One word after a name: Beta, New.",
  "screens": ["modern/single"]
}
</script>
<span>Planetary Defense<span class="tag">Beta</span></span>
```

`layer` is `system` when a website could use it (its CSS goes into `css/components.css`), `game`
when only the game does (`css/game.css`). `native` is the function that draws it, `screens` where it is
seen. The rules for words and labels are on the page, under Writing.

## Bringing it into the game

With a checkout of galius-iv/opendeadlock beside this one (or named as the argument):

1. `npm run native:push -- --dry-run`, then without it: the colours and fonts, written into the game's source.
2. A component's shape: change the function its `native` names, to match.
3. There: read `git diff`, build, `python3 tools/ui_check.py`, open the pull request.
4. When it is merged, here: `npm run native:pull` (notes that the two met) and `npm run screens`
   (the screens anew), in one commit.

`native:push` commits nothing. A colour changed on both sides since the last pull stops it.

The other way, when the game changed first: `npm run native:pull`, then `npm run native:check` for
what is left to do by hand, then `npm run screens`.

## The screens

`npm run screens` plays the game's own UI scripts and needs Linux, the game's Linux build and your own copy of Deadlock 2
(`tools/export/export.py` says how). Without them, leave `screens/` as it is and say so in the pull
request. A screen is added in `tools/export/list.json`. Look at new pictures before committing them:
none may show the game's art.
