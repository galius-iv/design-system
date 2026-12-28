#!/usr/bin/env node
// build-tokens.mjs: tokens/tokens.json -> css/tokens.css (the variables) and docs/tokens.js (the
// same list for the docs page, a plain script so it loads from file:// too). No dependencies:
// `node tools/build-tokens.mjs` (or `npm run tokens`). `--check` fails when either is stale.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = JSON.parse(readFileSync(join(root, 'tokens/tokens.json'), 'utf8'));
const out = join(root, 'css/tokens.css');
const outJs = join(root, 'docs/tokens.js');

const lines = [], list = [];
function walk(node, path) {
  if (node && typeof node === 'object' && '$value' in node) {
    const name = '--' + path.slice(1).filter((p, i, a) => !(p === 'default' && i === a.length - 1)).join('-');
    let v = String(node.$value);
    const u = /^(-?[\d.]+)u$/.exec(v);
    if (u) v = `calc(${u[1]} * var(--u))`;
    const desc = node.$description ? ` /* ${node.$description.replace(/\*\//g, '')} */` : '';
    lines.push({ group: path[0], text: `  ${name}: ${v};${desc}` });
    list.push({ group: path[0], name, type: node.$type, value: String(node.$value), css: v, description: node.$description || '',
      native: (node.$extensions && node.$extensions.native) || '' });
    return;
  }
  for (const [k, child] of Object.entries(node)) if (!k.startsWith('$')) walk(child, [...path, k]);
}
walk(src, []);

let css = `/* Design tokens. GENERATED from tokens/tokens.json by tools/build-tokens.mjs: edit the JSON,
   then \`npm run tokens\`. Every size is in --u (the scale): 1px on a web page, the window's
   height times the UI scale in the game. */\n:root {\n`;
let group = null;
for (const l of lines) {
  if (l.group !== group) { if (group) css += '\n'; css += `  /* ${l.group} */\n`; group = l.group; }
  css += l.text + '\n';
}
css += '}\n';

const js = `// GENERATED from tokens/tokens.json by tools/build-tokens.mjs: the tokens for the docs page.\n` +
  `window.DS_TOKENS = ${JSON.stringify(list, null, 1)};\n`;

if (process.argv.includes('--check')) {
  const stale = [[out, css], [outJs, js]].filter(([f, t]) => { try { return readFileSync(f, 'utf8') !== t; } catch { return true; } });
  if (stale.length) { console.error('stale: ' + stale.map(([f]) => f.slice(root.length + 1)).join(', ') + ': run npm run tokens'); process.exit(1); }
  console.log('css/tokens.css and docs/tokens.js are up to date');
} else {
  writeFileSync(out, css);
  writeFileSync(outJs, js);
  console.log(`wrote css/tokens.css and docs/tokens.js (${list.length} tokens)`);
}
