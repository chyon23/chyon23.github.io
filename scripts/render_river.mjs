// Films studio/river.html in headless Chrome. Needs the dev server on port 5199 and a real GPU.
// VIEW="?tall&person=awake" films the top banner; PHONE=1 also writes a sharp 1064x784 left-hand crop as phone-<name>.
// node scripts/render_river.mjs OUT name=hour[w][,frames[,from,to]] ...   ("w" = rain; frames: 1 = still at t = 0)
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [out, ...jobs] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const port = 9500 + (process.pid % 400);
const profile = mkdtempSync(join(tmpdir(), 'river-'));
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--use-angle=d3d11', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1280,400', 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let tab;
for (let i = 0; i < 40 && !tab; i++) { await wait(250); tab = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null); }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const cb = {};
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.method === 'Runtime.exceptionThrown' || (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error')) console.log(JSON.stringify(d.params).slice(0, 1200));
  cb[d.id]?.(d.result);
};
const send = (method, params = {}) => new Promise((r) => { cb[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const js = (expression) => send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }).then((r) => r.exceptionDetails ? Promise.reject(new Error(JSON.stringify(r.exceptionDetails).slice(0, 600))) : r.result.value);
try {
  await send('Runtime.enable');
  await send('Page.navigate', { url: 'http://localhost:5199/studio/river.html' + (process.env.VIEW || '') });
  for (let k = 0; k < 160 && (await js('document.title')) !== 'ready'; k++) await wait(250);
  if ((await js('document.title')) !== 'ready') throw new Error('the studio did not start');
  await js(`window.shoot = async (t, phone) => { studio.draw(t); const c = document.querySelector('canvas');
    const b = phone ? await createImageBitmap(c, 80, 0, 1520, 1120, { resizeWidth: 1064, resizeHeight: 784, resizeQuality: 'high' })
      : await createImageBitmap(c, { resizeWidth: c.width / 2, resizeHeight: c.height / 2, resizeQuality: 'high' });
    const o = new OffscreenCanvas(b.width, b.height); o.getContext('2d').drawImage(b, 0, 0);
    const f = new FileReader(); const done = new Promise((r) => (f.onload = r)); f.readAsDataURL(await o.convertToBlob({ type: 'image/png' })); await done; return f.result.split(',')[1]; }; 1`);
  for (const job of jobs) {
    const [, name, hour, wet, rest] = job.match(/^([\w-]+)=([\d.]+)(w?)(?:,(.*))?$/);
    const [frames = 1, from = 0, to = frames] = (rest || '').split(',').filter(Boolean).map(Number);
    const t0 = Date.now();
    await js(`studio.setHour(${hour}, ${Boolean(wet)}); 1`);
    for (const phone of process.env.PHONE ? [false, true] : [false]) for (let i = from; i < to; i++) {
      const file = (phone ? 'phone-' : '') + (frames === 1 ? name : `${name}-${String(i).padStart(3, '0')}`);
      writeFileSync(join(out, `${file}.png`), Buffer.from(await js(`shoot(${i} / ${frames} * studio.LOOP, ${phone})`), 'base64'));
    }
    console.log(name, `${Date.now() - t0} ms`);
  }
} finally {
  await Promise.race([send('Browser.close'), wait(1500)]).catch(() => {});
  chrome.kill();
  await wait(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold a file */ }
}
process.exit();
