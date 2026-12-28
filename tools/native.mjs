#!/usr/bin/env node
// native.mjs check|push|pull [GAME] [--dry-run]: the tokens and components against the game that
// draws them, OpenDeadlock's modern UI (platform/modern*.c). GAME is a checkout of
// galius-iv/opendeadlock (default $OPENDEADLOCK, else ../opendeadlock). No dependencies.
//
//   check   fails when a colour here and in the game differ, when the game has a colour with no
//           token, a font file differs, or a component names a C function that is gone
//   push    writes this repository's colours and fonts into the game's source: the backport.
//           Commits nothing; look at `git diff` there, build, and open its pull request
//   pull    takes the game's colours into tokens/tokens.json, after the game changed first,
//           and notes where the two last met
//
// A token's $extensions.native says how the game spells it: C_NAME its #define in
// platform/modern.h; "literal" the number itself in platform/modern*.c (0x2c7a49), found by the
// value the two last agreed on, tokens/native.lock.json. A colour changed on both sides since
// then is a conflict and nothing is written.
import { readFileSync, writeFileSync, existsSync, readdirSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { components } from './build-docs.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), dry = args.includes('--dry-run');
const [cmd, dir] = args.filter(a => !a.startsWith('--'));
if (!['check', 'push', 'pull'].includes(cmd)) { console.error('usage: native.mjs check|push|pull [GAME] [--dry-run]'); process.exit(2); }
const game = resolve(dir || process.env.OPENDEADLOCK || join(root, '..', 'opendeadlock'));
const platform = join(game, 'platform');
if (!existsSync(join(platform, 'modern.h'))) {
  console.error(`native: no ${join(platform, 'modern.h')} (clone galius-iv/opendeadlock beside this repository, or name its folder)`);
  process.exit(2);
}

const tokensFile = join(root, 'tokens/tokens.json'), lockFile = join(root, 'tokens/native.lock.json');
let tokensText = readFileSync(tokensFile, 'utf8');
const lock = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, 'utf8')) : { colors: {} };
const src = {};
for (const f of readdirSync(platform)) if (/^modern\w*\.[ch]$/.test(f)) src[f] = readFileSync(join(platform, f), 'utf8');

const DEFINE = /^(#define\s+(C_\w+)\s+0x)([0-9a-fA-F]{6})\b/gm;
const defs = {};
for (const m of src['modern.h'].matchAll(DEFINE)) defs[m[2]] = '#' + m[3].toLowerCase();
const uses = v => Object.values(src).reduce((n, t) => n + (t.match(new RegExp('\\b0x' + v.slice(1) + '\\b', 'gi')) || []).length, 0);

const tokens = [];
(function walk(node, path) {
  if (node && typeof node === 'object' && '$value' in node) {
    const nat = node.$extensions?.native;
    if (node.$type === 'color' && (nat === 'literal' || /^C_\w+$/.test(nat || ''))) {
      const t = { path: path.join('.'), value: String(node.$value).toLowerCase(), nat };
      if (!/^#[0-9a-f]{6}$/.test(t.value)) { console.error(`native: ${t.path} is ${t.value}: the game takes #rrggbb`); process.exit(1); }
      tokens.push(t);
    }
    return;
  }
  for (const [k, v] of Object.entries(node || {})) if (!k.startsWith('$')) walk(v, [...path, k]);
})(JSON.parse(tokensText), []);

const bad = [], todo = [];      // todo: tokens whose value here and in the game differ
for (const t of tokens) {
  t.met = lock.colors[t.path];
  if (t.nat !== 'literal') {
    t.game = defs[t.nat];
    if (!t.game) { bad.push(`${t.path}: the game has no ${t.nat} any more`); continue; }
  } else {
    t.game = uses(t.value) ? t.value : t.met && uses(t.met) ? t.met : undefined;
    if (!t.game) { bad.push(`${t.path}: the game's code has neither ${t.value}${t.met ? ' nor ' + t.met : ''} any more: find what it draws instead`); continue; }
  }
  if (t.game !== t.value) todo.push(t);
}
for (const d of Object.keys(defs)) if (!tokens.some(t => t.nat === d)) bad.push(`the game's ${d} (${defs[d]}) has no token`);

const fonts = readdirSync(join(root, 'fonts')).filter(f => f.endsWith('.ttf')
  && !(existsSync(join(platform, 'fonts', f)) && readFileSync(join(root, 'fonts', f)).equals(readFileSync(join(platform, 'fonts', f)))));

for (const c of components()) for (const n of c.native) {
  const [file, fn] = n.split(':');
  const f = join(game, file);
  if (!existsSync(f) || !new RegExp(`^[a-zA-Z][^;\\n]*\\b${fn}\\(`, 'm').test(readFileSync(f, 'utf8')))
    bad.push(`components/${c.id}.html: the game has no ${n}`);
}

for (const t of todo) t.places = uses(t.game) - (t.nat === 'literal' ? 0 : 1);
const say = t => `${t.path}: ${t.value} here, ${t.game} in the game${t.nat === 'literal' ? ` (${t.places} places)` : ` (${t.nat})`}`;
const stop = why => { console.error('native: ' + why); process.exit(1); };
const rev = () => { try { return execFileSync('git', ['-C', game, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return ''; } };

if (cmd === 'check') {
  const all = [...todo.map(say), ...bad, ...fonts.map(f => `fonts/${f} is not the game's platform/fonts/${f}`)];
  if (all.length) stop('this repository and the game differ:\n  ' + all.join('\n  '));
  console.log(`native: ${tokens.length} colours, the fonts and every component's code match ${game}`);
}

if (cmd === 'push') {
  const clash = todo.filter(t => t.nat !== 'literal' && t.game !== t.met);
  if (clash.length) stop('changed in the game too since the two last met; pull or settle these first:\n  ' + clash.map(say).join('\n  '));
  const lits = todo.filter(t => t.nat === 'literal');
  for (const t of lits) {       // a number two tokens share cannot become two numbers
    const twin = tokens.find(o => o !== t && o.nat === 'literal' && o.met === t.met && o.value !== t.value);
    if (twin) stop(`${t.path} and ${twin.path} are the same number in the game (${t.met}): split them there by hand`);
  }
  for (const t of todo.filter(t => t.nat !== 'literal'))
    src['modern.h'] = src['modern.h'].replace(DEFINE, (all, pre, name) => name === t.nat ? pre + t.value.slice(1) : all);
  if (lits.length) {
    const to = Object.fromEntries(lits.map(t => [t.game.slice(1), t.value.slice(1)]));
    const re = new RegExp(`\\b0x(${Object.keys(to).join('|')})\\b`, 'gi');
    for (const f in src) src[f] = src[f].replace(re, (_, v) => '0x' + to[v.toLowerCase()]);
  }
  for (const t of todo) console.log('  ' + say(t));
  for (const f of fonts) console.log(`  fonts/${f}`);
  for (const t of todo.filter(t => t.nat !== 'literal' && t.places))
    console.log(`  note: the game also writes ${t.nat}'s old value ${t.game} as a number in ${t.places} places; left as they are, look at them`);
  if (!todo.length && !fonts.length) console.log('native: the game has it all already');
  else if (dry) console.log('native: --dry-run, nothing written');
  else {
    for (const f in src) if (src[f] !== readFileSync(join(platform, f), 'utf8')) writeFileSync(join(platform, f), src[f]);
    for (const f of fonts) copyFileSync(join(root, 'fonts', f), join(platform, 'fonts', f));
    console.log(`native: written into ${platform}; next, there: git diff, build, python3 tools/ui_check.py`);
  }
  if (bad.length) console.error('native: not covered by push:\n  ' + bad.join('\n  '));
}

if (cmd === 'pull') {
  const clash = todo.filter(t => t.met && t.value !== t.met && t.game !== t.met);
  if (clash.length) stop('changed on both sides since the two last met:\n  ' + clash.map(say).join('\n  '));
  const mine = todo.filter(t => t.met && t.game === t.met);    // changed here only: that is push's
  const take = todo.filter(t => !mine.includes(t));
  for (const t of take) {
    const re = new RegExp(`("\\$value": ")#[0-9a-fA-F]{6}("[^\\n]*"native": "${t.nat}")`);
    tokensText = tokensText.replace(re, (_, a, b) => a + t.game + b);
    console.log('  ' + say(t) + ': taken');
  }
  for (const t of mine) console.log('  ' + say(t) + ': changed here, push it');
  const colors = Object.fromEntries(tokens.map(t => [t.path, mine.includes(t) ? t.met : t.game]).filter(([, v]) => v));
  if (!dry) {
    writeFileSync(tokensFile, tokensText);
    writeFileSync(lockFile, JSON.stringify({ $description: "The game's colours when this repository and OpenDeadlock last met: written by `npm run native:pull`.", game: rev(), colors }, null, 2) + '\n');
    execFileSync(process.execPath, [join(root, 'tools/build-tokens.mjs')], { stdio: 'inherit' });
  }
  if (bad.length) stop('to settle by hand:\n  ' + bad.join('\n  '));
}
