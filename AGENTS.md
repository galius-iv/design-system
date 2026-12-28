# Working on the design system

Read README.md and CONTRIBUTING.md. Then, what is easily got wrong:

- **The game is the reference.** When a component here and OpenDeadlock differ and nobody asked for
  the change, the game is right.
- **Only the art a page shows** goes into `art/`: a chosen few of the game's icons and pictures, never
  an archive, a film or a sound. `screens/` has none: look at every new picture there.
- Generated, never edited: `css/tokens.css`, `docs/tokens.js`, `docs/library.js`, `art/icons.js`, `screens/`,
  `tokens/native.lock.json`.
- Colour means one thing: blue (Tactical: cyan) is selection, green confirms, gold is money, red is loss or destruction.
- A button is one plain word and never carries the current choice ("Continue", not "Continue with
  Modern"). No sub-lines under names, no counts that repeat the screen, no decoration that repeats a choice.
