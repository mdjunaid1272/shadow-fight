// Dev tool: inspect gameplay reference videos with headless Chrome (no FFmpeg needed).
//   node scripts/video-tool.mjs meta   <video>
//   node scripts/video-tool.mjs sheet  <video> <out.jpg> <startSec> <endSec> <count> [cols] [tileW]   contact sheet of evenly spaced frames, each labelled with its time
//   node scripts/video-tool.mjs strip  <video> <out.jpg> <t1,t2,...> [cols] [tileW]                    contact sheet of chosen timestamps
//   node scripts/video-tool.mjs frames <video> <outDir> <t1,t2,...>                                    full-resolution frames (jpg)
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [cmd, videoArg, ...rest] = process.argv.slice(2);
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = 9500 + Math.floor(Math.random() * 400);
const dir = mkdtempSync(join(tmpdir(), 'vt-'));
const videoUrl = pathToFileURL(resolve(videoArg)).href;

const html = `<!doctype html><meta charset=utf-8><body style="margin:0;background:#000">
<video id=v muted preload=auto src="${videoUrl}" style="position:absolute;left:0;top:0"></video><canvas id=c style="position:absolute;left:0;top:0"></canvas>
<script>
const v = document.getElementById('v'), c = document.getElementById('c');
window.ready = new Promise((res, rej) => { v.onloadedmetadata = () => res({ duration: v.duration, w: v.videoWidth, h: v.videoHeight }); v.onerror = () => rej(new Error('cannot decode: ' + (v.error && v.error.message))); });
const seek = (t) => new Promise((res) => { const done = () => { v.removeEventListener('seeked', done); setTimeout(res, 120); }; v.addEventListener('seeked', done); v.currentTime = Math.min(Math.max(0, t), v.duration - 0.05); });
window.seek = seek;
window.fps = async () => { await seek(Math.min(30, v.duration / 3)); let n = 0, first = null, last = null; await new Promise((res) => { const cb = (now, md) => { if (first === null) first = md.mediaTime; last = md.mediaTime; n++; if (n < 60) v.requestVideoFrameCallback(cb); else res(); }; v.requestVideoFrameCallback(cb); v.play(); setTimeout(res, 6000); }); v.pause(); return n > 2 ? (n - 1) / (last - first) : null; };
window.sheet = async (times, cols, tw) => {
  const th = Math.round(tw * v.videoHeight / v.videoWidth), rows = Math.ceil(times.length / cols);
  v.style.display = 'none'; c.width = cols * tw; c.height = rows * th; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); v.style.display = 'block'; v.style.visibility = 'hidden';
  for (let i = 0; i < times.length; i++) {
    await seek(times[i]); const x = (i % cols) * tw, y = Math.floor(i / cols) * th;
    g.drawImage(v, x, y, tw, th); g.font = 'bold 15px sans-serif'; const lab = fmt(times[i]); g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x, y, g.measureText(lab).width + 10, 20); g.fillStyle = '#ffe15a'; g.fillText(lab, x + 5, y + 15);
  }
  return { w: c.width, h: c.height };
};
const fmt = (t) => { const m = Math.floor(t / 60), s = (t % 60).toFixed(1); return m + ':' + (s < 10 ? '0' : '') + s; };
</script>`;
const page = join(dir, 'p.html'); writeFileSync(page, html);

const proc = spawn(chrome, ['--headless=new', '--no-sandbox', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files',
  `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--window-size=1400,900', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tabs;
for (let i = 0; i < 40; i++) { try { tabs = await (await fetch(`http://localhost:${port}/json`)).json(); if (tabs.some((t) => t.type === 'page')) break; } catch { /* retry */ } await sleep(250); }
const ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg); pend.delete(msg.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: 590000 }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails)); return r.result.result.value; };
const shot = async (path, w, h, quality = 78) => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } }); writeFileSync(path, Buffer.from(r.result.data, 'base64')); };

try {
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: pathToFileURL(page).href }); await sleep(600);
  const meta = await evalJs('window.ready');
  if (cmd === 'meta') { const fps = await evalJs('window.fps()').catch(() => null); console.log(JSON.stringify({ file: videoArg, ...meta, fps: fps ? Math.round(fps * 100) / 100 : null, minutes: Math.round(meta.duration / 6) / 10 })); }
  else if (cmd === 'sheet' || cmd === 'strip') {
    let times, out, cols, tw;
    if (cmd === 'sheet') { const [o, a, b, n, c = '6', w = '320'] = rest; out = o; const s = +a, e = +b, k = +n; times = Array.from({ length: k }, (_, i) => s + ((e - s) * i) / Math.max(1, k - 1)); cols = +c; tw = +w; }
    else { const [o, ts, c = '6', w = '320'] = rest; out = o; times = ts.split(',').map(Number); cols = +c; tw = +w; }
    mkdirSync(resolve(out, '..'), { recursive: true });
    const sz = await evalJs(`window.sheet(${JSON.stringify(times)}, ${cols}, ${tw})`);
    await send('Emulation.setDeviceMetricsOverride', { width: sz.w, height: sz.h, deviceScaleFactor: 1, mobile: false });
    await sleep(300); await shot(out, sz.w, sz.h, 72); console.log(`wrote ${out} (${sz.w}x${sz.h}, ${times.length} frames)`);
  } else if (cmd === 'frames') {
    const [outDir, ts] = rest; mkdirSync(outDir, { recursive: true });
    await send('Emulation.setDeviceMetricsOverride', { width: meta.w, height: meta.h, deviceScaleFactor: 1, mobile: false });
    await evalJs("document.getElementById('c').style.display='none'");
    for (const t of ts.split(',').map(Number)) { await evalJs(`window.seek(${t})`); await shot(join(outDir, `t${t.toFixed(2).padStart(8, '0')}.jpg`), meta.w, meta.h, 82); }
    console.log(`wrote ${ts.split(',').length} frames to ${outDir}`);
  } else console.log('unknown command');
} catch (e) { console.error('ERROR', e.message); process.exitCode = 1; }
finally { ws.close(); proc.kill(); await sleep(300); try { rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ } }
