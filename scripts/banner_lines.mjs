// Photographs the animated lines on a transparent ground, frame by frame over their 12 second loop.
// Software drawing on purpose: with the GPU, Chrome never returns a transparent screenshot.
// node scripts/banner_lines.mjs LINES.html OUT_DIR FRAMES[@only] name ...   (names as in the page: day, phone-day ...)
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [page, out, spec, ...names] = process.argv.slice(2);
const [frames, only] = spec.split('@').map(Number);
const port = 9900 + (process.pid % 90);
const profile = mkdtempSync(join(tmpdir(), 'lines-'));
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-color-profile=srgb', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let tab;
for (let i = 0; i < 60 && !tab; i++) { await wait(250); tab = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null); }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const cb = {};
ws.onmessage = (m) => { const d = JSON.parse(m.data); cb[d.id]?.(d); };
const send = (method, params = {}) => new Promise((r, no) => { cb[++id] = (d) => (d.error || d.result.exceptionDetails ? no(new Error(JSON.stringify(d).slice(0, 500))) : r(d.result)); ws.send(JSON.stringify({ id, method, params })); });
const js = (expression) => send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
try {
  await send('Page.enable');
  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await send('Page.navigate', { url: pathToFileURL(resolve(page)).href });
  await wait(900);
  for (const name of names) {
    const [width, height] = name.startsWith('phone-') ? [1064, 784] : [1600, 560];
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await js(`document.querySelector('svg.on')?.classList.remove('on'); document.getElementById('${name}').classList.add('on'); document.body.offsetWidth; window.all = document.getAnimations(); all.forEach((a) => a.pause()); 1`);
    mkdirSync(join(out, name), { recursive: true });
    for (let i = only || 0; i < (only ? only + 1 : frames); i++) {
      await js(`all.forEach((a) => { a.currentTime = 24000 + ${(i * 12000) / frames}; }); 1`);
      writeFileSync(join(out, name, `${String(i).padStart(3, '0')}.png`), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    }
  }
} finally {
  await Promise.race([send('Browser.close'), wait(1500)]).catch(() => {});
  chrome.kill();
  await wait(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold a file */ }
}
process.exit();
