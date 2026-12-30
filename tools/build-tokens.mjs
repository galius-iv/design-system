#!/usr/bin/env node
// build-tokens.mjs: tokens/tokens.json -> css/tokens.css, the variables. No dependencies:
// `node tools/build-tokens.mjs` (or `npm run build`). `--check` fails when it is stale.
// tools/build-pages.mjs takes the list of them (`list`) for the site.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = JSON.parse(readFileSync(join(root, 'tokens/tokens.json'), 'utf8'));
const out = join(root, 'css/tokens.css');

const lines = [];
export const list = [];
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
   then \`npm run build\`. Every size is in --u (the scale): 1px on a web page, the window's
   height times the UI scale in the game. */\n:root {\n`;
let group = null;
for (const l of lines) {
  if (l.group !== group) { if (group) css += '\n'; css += `  /* ${l.group} */\n`; group = l.group; }
  css += l.text + '\n';
}
css += '}\n';

function main() {
  if (!process.argv.includes('--check')) {
    writeFileSync(out, css);
    console.log(`wrote css/tokens.css (${list.length} tokens)`);
    return;
  }
  let have = ''; try { have = readFileSync(out, 'utf8'); } catch {}
  if (have !== css) { console.error('stale: css/tokens.css: run npm run build'); process.exit(1); }
  console.log('css/tokens.css is up to date');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
