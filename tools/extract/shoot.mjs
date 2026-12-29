#!/usr/bin/env node
// shoot.mjs OUT [ID,...]: each screen's page as a browser draws it, at the game's three sizes, in
// OUT/SCRIPT/SHOT.SIZE.png, for compare.py. Needs a Chrome or Chromium: $CHROME, else the usual names.
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..'), out = process.argv[2], only = process.argv[3]?.split(',');
const SIZES = { wide: [1600, 900], compact: [1024, 768], portrait: [810, 1080] };
const bin = process.env.CHROME || execSync('command -v chromium google-chrome chrome || true', { shell: '/bin/sh' }).toString().split('\n')[0];
if (!out || !bin) { console.error('shoot: shoot.mjs OUT, with $CHROME'); process.exit(1); }
const prof = mkdtempSync(join(tmpdir(), 'shoot-')), port = 9417;
const chrome = spawn(bin, ['--headless', `--remote-debugging-port=${port}`, '--no-sandbox', '--allow-file-access-from-files', '--hide-scrollbars', `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
const sleep = t => new Promise(r => setTimeout(r, t));
let tab;
for (let i = 0; i < 60 && !tab; i++) { try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'); } catch { await sleep(200); } }
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const wait = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); wait.get(m.id)?.(m); };
const cmd = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async x => (await cmd('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.result?.value;
await cmd('Page.enable');
let bad = 0;
for (const s of JSON.parse(readFileSync(join(root, 'screens/screens.json'))).screens) {
  if (only && !only.includes(s.id)) continue;
  for (const [size, [w, h]] of Object.entries(SIZES)) {
    await cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    const url = pathToFileURL(join(root, 'screens', s.id + '.html')).href + '?size=' + size;
    await cmd('Page.navigate', { url });
    for (let i = 0; i < 100 && !(await js(`document.readyState==='complete' && location.href===${JSON.stringify(url)}`)); i++) await sleep(30);
    const lost = await js(`(async()=>{await document.fonts.ready;const l=[...document.querySelectorAll('.stage[data-size=${size}] img')];l.forEach(i=>i.loading='eager');await Promise.all(l.map(i=>i.decode().catch(()=>0)));return l.filter(i=>!i.naturalWidth).length})()`);
    if (lost) { bad++; console.error(`${s.id}.${size}: ${lost} pictures missing`); }
    const r = await cmd('Page.captureScreenshot', { format: 'png' });
    mkdirSync(dirname(join(out, s.id)), { recursive: true });
    writeFileSync(join(out, `${s.id}.${size}.png`), Buffer.from(r.result.data, 'base64'));
  }
}
ws.close(); chrome.kill(); await sleep(300); rmSync(prof, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
