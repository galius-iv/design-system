# Working on the design system

Read README.md and CONTRIBUTING.md. Then, what is easily got wrong:

- **The game is the only reference.** Never take a look from galius-iv/modern-ui: those are the old mockups, and the game has moved on.
- **Recorded, never edited**: `screens/`, `samples/`, `art/ui/`, `art/icons.json`, `js/menus.js`. Generated: `*.html` and `components/`
  (`tools/build-pages.mjs`), `css/tokens.css`, `tokens/native.lock.json`. To change a recorded page, change the game or `tools/extract/` and record again.
- `css/components.css` takes its numbers from `samples/`, never by eye.
- The recorder goes into a copy of the game, never into a checkout, and the copy never links to a file the game writes
  (its settings, logs, saves): it would write into the user's own game folder.
- Only the art a page shows goes into the repository.
- A button is one plain word and never carries the current choice ("Continue", not "Continue with Modern"). No sub-lines under
  names, no counts that repeat the screen, no decoration that repeats a choice.
